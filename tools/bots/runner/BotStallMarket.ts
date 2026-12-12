import {
  C2S, KIND_SLOTS, MAPS, STALL_MIN_LEVEL, STALL_NPC_CLEARANCE, STALL_SIZE,
  TOKEN_ITEM_ID, TOWN_NPCS, TOWN_PORTAL_ID, botTradeReasons, combatRulesAt,
  isPldBoatMap, isTkBattleMap, isVuotAiMap, itemDef, valueMarketItem,
  weaponTypeOf,
  type AutoActor, type BotScenario, type EquipSlot, type Item, type ItemDef,
  type StallBuyMsg, type StallDetailMsg, type StallPriceMsg, type StatsMsg,
  type TradeCurrency,
} from '@vltk/shared';
import { botItemScore, isBotFocusingSkillMastery, requiredWeaponType } from './BotProgression.js';

export const STALL_CITY_IDS = [78, 37, 1] as const;
export const STALL_DURATION_RANGE_MS: readonly [number, number] = [
  3 * 60 * 60_000,
  4 * 60 * 60_000,
];
export const STALL_NPC_MIN_DIST = 140;
export const STALL_SPACING_MIN = 150;
export const STALL_ACTUAL_SPACING_MIN = 130;
export const STALL_RING_RADII = [180, 300, 420, 540, 660, 780] as const;
export const STALL_FLEET_MAX_RATIO = 0.25;

const ACTION_INTERVAL_MS = 1600;
const STALL_TITLE_MAX = 20;
const MAX_SELL_ITEMS = 5;
const MIN_SELL_ITEMS = 2;
const MIN_SHOP_MONEY = 5000;
const INSPECT_TTL_MS = 3 * 60_000;
const INSPECT_TIMEOUT_MS = 4000;
const MOVE_TIMEOUT_MS = 8000;
const SHOP_MOVE_TIMEOUT_MS = 6000;
const TELEPORT_TIMEOUT_MS = 10_000;
const MAX_SPOT_RETRIES = 3;

const STALL_TITLES = [
  'Đồ xanh giá mềm',
  'Bán đồ nhặt bãi',
  'Xả kho giá rẻ',
  'Đồ ngon vào xem',
  'Thanh lý hành trang',
] as const;

export interface StallAnchor {
  id: string;
  x: number;
  y: number;
}

export interface StallMarketHost {
  readonly name: string;
  readonly mapId: number;
  readonly bag: (Item | null)[];
  readonly equip: Partial<Record<string, Item>>;
  readonly money: number;
  readonly levels: Record<number, number>;
  readonly stats: StatsMsg | null;
  readonly rand: () => number;
  readonly scenario: BotScenario;
  readonly lastStallDetail: StallDetailMsg | null;
  readonly stallDetailVersion: number;
  readonly online: boolean;
  readonly stopped: boolean;
  safe(): boolean;
  me(): {
    id?: string;
    x: number;
    y: number;
    hp: number;
    level?: number;
    faction?: string;
    mounted?: boolean;
    stallTitle?: string;
    team?: string;
    teamLeader?: boolean;
  } | undefined;
  actors(): AutoActor[];
  sessionId(): string;
  wearable(def: ItemDef): boolean;
  send(type: string, msg: unknown): void;
  onStallPurchase?(itemName: string, sellerName: string): void;
}

interface ReservationEntry {
  mapId: number;
  x: number;
  y: number;
  zoneId: string;
  updatedAt: number;
}

/**
 * Bộ điều phối sạp hàng dùng chung cho runner (và có thể inject riêng khi test):
 * - Giới hạn trần tỷ lệ bot mở sạp đồng thời để bãi train không bị trống.
 * - Phân bố đều về 3 thành chính (Tương Dương 78, Biện Kinh 37, Phượng Tường 1) và các khu vực (2 khu ở Phượng Tường).
 * - Ghi nhớ tọa độ đặt chỗ để bot không đứng đè lên nhau.
 */
export class StallCoordinator {
  private registeredBots = new Set<string>();
  private reservations = new Map<string, ReservationEntry>();

  register(botId: string): void {
    if (botId) this.registeredBots.add(botId);
  }

  unregister(botId: string): void {
    this.registeredBots.delete(botId);
    this.reservations.delete(botId);
  }

  release(botId: string): void {
    this.reservations.delete(botId);
  }

  maxConcurrentStalls(): number {
    return Math.max(3, Math.ceil(this.registeredBots.size * STALL_FLEET_MAX_RATIO));
  }

  activeCount(): number {
    return this.reservations.size;
  }

  canClaimSlot(botId: string): boolean {
    if (this.reservations.has(botId)) return true;
    return this.reservations.size < this.maxConcurrentStalls();
  }

  reserveSpot(
    botId: string,
    mapId: number,
    x: number,
    y: number,
    zoneId: string,
    now: number,
  ): void {
    this.registeredBots.add(botId);
    this.reservations.set(botId, { mapId, x, y, zoneId, updatedAt: now });
  }

  reservedSpots(mapId: number, excludeBotId?: string): { x: number; y: number }[] {
    const out: { x: number; y: number }[] = [];
    for (const [id, r] of this.reservations) {
      if (id !== excludeBotId && r.mapId === mapId) {
        out.push({ x: r.x, y: r.y });
      }
    }
    return out;
  }

  pickLeastCrowdedCity(rand: () => number, cities: readonly number[] = STALL_CITY_IDS): number {
    const counts = new Map<number, number>(cities.map(c => [c, 0]));
    for (const r of this.reservations.values()) {
      if (counts.has(r.mapId)) counts.set(r.mapId, (counts.get(r.mapId) ?? 0) + 1);
    }
    let min = Infinity;
    let best: number[] = [];
    for (const c of cities) {
      const n = counts.get(c) ?? 0;
      if (n < min) {
        min = n;
        best = [c];
      } else if (n === min) {
        best.push(c);
      }
    }
    if (!best.length) return cities[0] ?? 78;
    return best[Math.min(best.length - 1, Math.floor(rand() * best.length))];
  }

  pickLeastCrowdedAnchor(
    mapId: number,
    anchors: readonly StallAnchor[],
    rand: () => number,
  ): StallAnchor | null {
    if (!anchors.length) return null;
    const counts = new Map<string, number>(anchors.map(a => [a.id, 0]));
    for (const r of this.reservations.values()) {
      if (r.mapId === mapId && counts.has(r.zoneId)) {
        counts.set(r.zoneId, (counts.get(r.zoneId) ?? 0) + 1);
      }
    }
    let min = Infinity;
    let best: StallAnchor[] = [];
    for (const a of anchors) {
      const n = counts.get(a.id) ?? 0;
      if (n < min) {
        min = n;
        best = [a];
      } else if (n === min) {
        best.push(a);
      }
    }
    return best[Math.min(best.length - 1, Math.floor(rand() * best.length))] ?? anchors[0];
  }
}

export const defaultStallCoordinator = new StallCoordinator();

function nameHash(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

/**
 * Chia 90% bot bán đồ sang bày bán sạp hàng, 10% giữ rao kênh Mua bán (tất định theo tên bot).
 */
export function isStallSellerBot(name: string): boolean {
  return nameHash(name) % 10 !== 0;
}

/**
 * Lấy danh sách NPC mốc cho khu vực bày bán ở 3 đại thành chính:
 * - Tương Dương (78): Dã Tẩu
 * - Biện Kinh (37): Dã Tẩu
 * - Phượng Tường (1): cả 2 Chủ dược điếm
 */
export function getStallAnchors(mapId: number): StallAnchor[] {
  const meta = MAPS[mapId];
  const list = TOWN_NPCS[mapId];
  if (!meta || !list?.length) return [];
  const targetAction = mapId === 1 ? 'drug' : 'datau';
  const anchors = list
    .filter(n => n.action === targetAction)
    .map(n => ({
      id: n.id,
      x: meta.raw.entry.x + n.dx,
      y: meta.raw.entry.y + n.dy,
    }));
  if (anchors.length) return anchors;
  return [{ id: 'entry', x: meta.raw.entry.x, y: meta.raw.entry.y }];
}

function isStallCity(mapId: number): boolean {
  return (STALL_CITY_IDS as readonly number[]).includes(mapId);
}

type SellPhase = 'travel_city' | 'dismount' | 'move_to_spot' | 'pricing' | 'open';

interface PendingSellPlan {
  phase: SellPhase;
  targetMapId: number;
  items: { slot: number; uid: string; price: number }[];
  priceCursor: number;
  teleportSentAt?: number;
  moveTarget?: { x: number; y: number; zoneId: string };
  moveStartedAt?: number;
  lastPos?: { x: number; y: number };
  spotRetries: number;
  rejectedSpots: { x: number; y: number }[];
}

interface PendingShop {
  phase: 'walk' | 'browse' | 'inspect';
  targetId: string;
  sellerName: string;
  targetX: number;
  targetY: number;
  moveSent: boolean;
  moveStartedAt: number;
  browseUntil?: number;
  prevVersion: number;
  sentAt: number;
}

/**
 * Tự động hóa bày bán sạp hàng tại 3 đại thành chính (Tương Dương 78, Biện Kinh 37, Phượng Tường 1)
 * và dạo mua đồ sạp hàng (kể cả sạp người chơi thật).
 * Mọi gói tin được giãn nhịp >= 1600 ms để luôn xa dưới ngưỡng 30 msg/s.
 */
export class BotStallMarket {
  private nextActionAt = 0;
  private nextSellAt: number;
  private nextShopAt: number;
  private stallUntil = 0;
  private sellPlan: PendingSellPlan | null = null;
  private pendingShop: PendingShop | null = null;
  private inspectedAt = new Map<string, number>();

  constructor(
    private bot: StallMarketHost,
    initNow = 0,
    private coordinator: StallCoordinator = defaultStallCoordinator,
  ) {
    this.coordinator.register(bot.name);
    this.nextSellAt = initNow + (1 + bot.rand() * 3) * 60_000;
    this.nextShopAt = initNow + (20 + bot.rand() * 40) * 1000;
  }

  reset(): void {
    this.sellPlan = null;
    this.pendingShop = null;
    this.stallUntil = 0;
    this.coordinator.release(this.bot.name);
  }

  onMapChanged(newMapId: number): void {
    this.pendingShop = null;
    this.inspectedAt.clear();
    if (this.sellPlan) {
      if (this.sellPlan.phase === 'travel_city' && newMapId === this.sellPlan.targetMapId) {
        this.sellPlan.phase = this.bot.me()?.mounted ? 'dismount' : 'move_to_spot';
        this.sellPlan.teleportSentAt = undefined;
      } else if (newMapId !== this.sellPlan.targetMapId) {
        this.sellPlan = null;
        this.coordinator.release(this.bot.name);
      }
    }
  }

  isBusy(): boolean {
    return this.sellPlan !== null || Boolean(this.bot.me()?.stallTitle);
  }

  update(now: number): boolean {
    if (!this.bot.online || this.bot.stopped) return false;
    const me = this.bot.me();
    if (!me || me.hp <= 0) {
      if (this.sellPlan) {
        this.sellPlan = null;
        this.coordinator.release(this.bot.name);
      }
      this.pendingShop = null;
      return false;
    }

    const inSafe = this.bot.safe();
    const isOpen = Boolean(me.stallTitle);

    // 1. Đang mở sạp: kiểm tra đóng sạp khi bán hết món, hết giờ (3-4h) hoặc rời vùng an toàn
    if (isOpen) {
      if (now < this.nextActionAt) return true;
      const hasPriced = this.hasAnyPricedItem();
      if (!hasPriced || (this.stallUntil > 0 && now >= this.stallUntil) || !inSafe) {
        this.bot.send(C2S.stallClose, {});
        this.stallUntil = 0;
        this.sellPlan = null;
        this.coordinator.release(this.bot.name);
        this.nextActionAt = now + ACTION_INTERVAL_MS;
        this.nextSellAt = now + (10 + this.bot.rand() * 10) * 60_000;
      }
      return true;
    }

    // Nếu đang thực hiện sellPlan (kể cả đang teleport từ bãi train về 3 thành) thì xử lý ưu tiên
    if (this.sellPlan) {
      if (now < this.nextActionAt) return true;
      return this.stepSellPlan(now, me);
    }

    // Ngoài vùng an toàn: kiểm tra đủ điều kiện đi bày bán ở 3 thành chính chưa; không dạo chợ ngoài thành
    if (!inSafe) {
      if (this.pendingShop) this.pendingShop = null;
      if (now >= this.nextActionAt && this.tryStartSellPlan(now, me)) {
        return true;
      }
      return false;
    }

    if (now < this.nextActionAt) return false;

    // 2. Xử lý luồng dạo chợ / mua sạp đang dở
    if (this.pendingShop) {
      return this.stepPendingShop(now, me);
    }

    // 3. Kiểm tra mở sạp bán đồ (90% bot activities.sell, cấp >= 20, có slot trong trần đồng thời)
    if (this.tryStartSellPlan(now, me)) {
      return true;
    }

    // 4. Dạo xem & mua đồ từ sạp khác (chỉ trong vùng an toàn, gồm cả sạp người chơi thật)
    const level = this.bot.stats?.progress.level ?? me.level ?? 1;
    if (!isBotFocusingSkillMastery(me.faction ?? '', level, this.bot.levels) && this.bot.money >= MIN_SHOP_MONEY && now >= this.nextShopAt) {
      const started = this.tryStartShop(now, me);
      if (started) return true;
      this.nextShopAt = now + 60_000 + this.bot.rand() * 45_000;
    }

    return false;
  }

  private tryStartSellPlan(
    now: number,
    me: NonNullable<ReturnType<StallMarketHost['me']>>,
  ): boolean {
    if (!this.bot.scenario.activities.sell) return false;
    if (me.team && !me.teamLeader && this.bot.scenario.auto.autoFollowLeader) return false;
    if (!isStallSellerBot(this.bot.name)) return false;
    const level = this.bot.stats?.progress.level ?? me.level ?? 1;
    if (isBotFocusingSkillMastery(me.faction ?? '', level, this.bot.levels)) return false;
    if (level < STALL_MIN_LEVEL || now < this.nextSellAt) return false;
    if (isTkBattleMap(this.bot.mapId) || isPldBoatMap(this.bot.mapId) || isVuotAiMap(this.bot.mapId)) {
      return false;
    }
    if (!this.coordinator.canClaimSlot(this.bot.name)) {
      this.nextSellAt = now + 2 * 60_000;
      return false;
    }

    const picks = this.pickItemsToSell();
    if (picks.length < MIN_SELL_ITEMS) {
      this.nextSellAt = now + 3 * 60_000;
      return false;
    }

    const targetMapId = isStallCity(this.bot.mapId)
      ? this.bot.mapId
      : this.coordinator.pickLeastCrowdedCity(this.bot.rand);

    this.coordinator.reserveSpot(this.bot.name, targetMapId, me.x, me.y, 'pending', now);
    this.sellPlan = {
      phase: this.bot.mapId === targetMapId
        ? (me.mounted ? 'dismount' : 'move_to_spot')
        : 'travel_city',
      targetMapId,
      items: picks,
      priceCursor: 0,
      spotRetries: 0,
      rejectedSpots: [],
    };
    return this.stepSellPlan(now, me);
  }

  private stepSellPlan(
    now: number,
    me: NonNullable<ReturnType<StallMarketHost['me']>>,
  ): boolean {
    const plan = this.sellPlan;
    if (!plan) return false;

    if (plan.phase === 'travel_city') {
      if (this.bot.mapId === plan.targetMapId) {
        plan.phase = me.mounted ? 'dismount' : 'move_to_spot';
        plan.teleportSentAt = undefined;
      } else {
        if (!plan.teleportSentAt) {
          plan.teleportSentAt = now;
          this.bot.send(C2S.teleport, { mapId: plan.targetMapId });
          this.nextActionAt = now + ACTION_INTERVAL_MS;
          return true;
        }
        if (now - plan.teleportSentAt < TELEPORT_TIMEOUT_MS) {
          this.nextActionAt = now + 600;
          return true;
        }
        this.abortSellPlan(now, 3 * 60_000);
        return false;
      }
    }

    if (plan.phase === 'dismount') {
      if (me.mounted) {
        this.bot.send(C2S.mount, { on: false });
        this.nextActionAt = now + ACTION_INTERVAL_MS;
        plan.phase = 'move_to_spot';
        return true;
      }
      plan.phase = 'move_to_spot';
    }

    if (plan.phase === 'move_to_spot') {
      if (!plan.moveTarget) {
        const spot = this.findSpaciousStallSpot(plan.targetMapId, plan.rejectedSpots);
        if (!spot) {
          this.abortSellPlan(now, 3 * 60_000);
          return false;
        }
        plan.moveTarget = spot;
        plan.moveStartedAt = now;
        plan.lastPos = { x: me.x, y: me.y };
        this.coordinator.reserveSpot(this.bot.name, plan.targetMapId, spot.x, spot.y, spot.zoneId, now);
        this.bot.send(C2S.move, { x: spot.x, y: spot.y });
        this.nextActionAt = now + ACTION_INTERVAL_MS;
        return true;
      }

      const distToTarget = Math.hypot(me.x - plan.moveTarget.x, me.y - plan.moveTarget.y);
      const movedSinceLast = plan.lastPos ? Math.hypot(me.x - plan.lastPos.x, me.y - plan.lastPos.y) : Infinity;
      plan.lastPos = { x: me.x, y: me.y };
      const timedOut = now - (plan.moveStartedAt ?? now) >= MOVE_TIMEOUT_MS;
      const stoppedEarly = now - (plan.moveStartedAt ?? now) >= 1500 && movedSinceLast < 3;

      if (distToTarget > 45 && !timedOut && !stoppedEarly) {
        this.nextActionAt = now + 600;
        return true;
      }

      // Kiểm tra vị trí thực tế có bị sát NPC hoặc đè lên sạp khác không
      if (!this.isPositionClearForStall(plan.targetMapId, me.x, me.y)) {
        plan.rejectedSpots.push({ x: plan.moveTarget.x, y: plan.moveTarget.y });
        plan.moveTarget = undefined;
        plan.spotRetries++;
        if (plan.spotRetries >= MAX_SPOT_RETRIES) {
          this.abortSellPlan(now, 3 * 60_000);
          return false;
        }
        this.nextActionAt = now + ACTION_INTERVAL_MS;
        return true;
      }

      this.coordinator.reserveSpot(this.bot.name, plan.targetMapId, me.x, me.y, plan.moveTarget.zoneId, now);
      plan.phase = 'pricing';
    }

    if (plan.phase === 'pricing') {
      while (plan.priceCursor < plan.items.length) {
        const entry = plan.items[plan.priceCursor++];
        const item = this.bot.bag[entry.slot];
        if (item && item.uid === entry.uid) {
          const msg: StallPriceMsg = {
            uid: item.uid,
            price: entry.price,
            currency: 'money',
          };
          this.bot.send(C2S.stallPrice, msg);
          this.nextActionAt = now + ACTION_INTERVAL_MS;
          return true;
        }
      }
      plan.phase = 'open';
    }

    if (plan.phase === 'open') {
      const title = this.pickStallTitle();
      this.bot.send(C2S.stallOpen, { title });
      const [minDur, maxDur] = STALL_DURATION_RANGE_MS;
      this.stallUntil = now + minDur + this.bot.rand() * (maxDur - minDur);
      this.sellPlan = null;
      this.nextActionAt = now + ACTION_INTERVAL_MS;
      return true;
    }

    return true;
  }

  private abortSellPlan(now: number, retryDelayMs: number): void {
    this.sellPlan = null;
    this.coordinator.release(this.bot.name);
    this.nextSellAt = now + retryDelayMs;
  }

  private isPositionClearForStall(mapId: number, x: number, y: number): boolean {
    const meta = MAPS[mapId];
    if (!meta || !combatRulesAt(meta, { x, y }).safe) return false;

    const npcs = TOWN_NPCS[mapId] ?? [];
    for (const n of npcs) {
      const nx = meta.raw.entry.x + n.dx;
      const ny = meta.raw.entry.y + n.dy;
      if (Math.hypot(x - nx, y - ny) <= STALL_NPC_CLEARANCE + 20) {
        return false;
      }
    }

    const selfId = this.bot.sessionId();
    for (const a of this.bot.actors()) {
      if (a.state.kind !== 'player' || a.id === selfId || !a.state.stallTitle) continue;
      if (Math.hypot(x - a.x, y - a.y) < STALL_ACTUAL_SPACING_MIN) {
        return false;
      }
    }

    return true;
  }

  findSpaciousStallSpot(
    mapId: number,
    rejected: readonly { x: number; y: number }[] = [],
  ): { x: number; y: number; zoneId: string } | null {
    const meta = MAPS[mapId];
    if (!meta) return null;
    const anchors = getStallAnchors(mapId);
    if (!anchors.length) return null;

    const primary = this.coordinator.pickLeastCrowdedAnchor(mapId, anchors, this.bot.rand);
    const orderedAnchors = primary
      ? [primary, ...anchors.filter(a => a.id !== primary.id)]
      : anchors;

    const npcs = TOWN_NPCS[mapId] ?? [];
    const selfId = this.bot.sessionId();
    const openStalls = this.bot
      .actors()
      .filter(a => a.state.kind === 'player' && a.id !== selfId && Boolean(a.state.stallTitle));
    const reserved = this.coordinator.reservedSpots(mapId, this.bot.name);
    const phaseOffset = (nameHash(this.bot.name) % 16) * ((Math.PI * 2) / 16);

    for (const anchor of orderedAnchors) {
      for (const radius of STALL_RING_RADII) {
        for (let k = 0; k < 16; k++) {
          const ang = phaseOffset + (k / 16) * Math.PI * 2;
          const cx = Math.round(anchor.x + Math.cos(ang) * radius);
          const cy = Math.round(anchor.y + Math.sin(ang) * radius);

          if (!combatRulesAt(meta, { x: cx, y: cy }).safe) continue;
          if (rejected.some(r => Math.hypot(cx - r.x, cy - r.y) < 60)) continue;

          let tooCloseNpc = false;
          for (const n of npcs) {
            const nx = meta.raw.entry.x + n.dx;
            const ny = meta.raw.entry.y + n.dy;
            if (Math.hypot(cx - nx, cy - ny) < STALL_NPC_MIN_DIST) {
              tooCloseNpc = true;
              break;
            }
          }
          if (tooCloseNpc) continue;

          let tooCloseStall = false;
          for (const s of openStalls) {
            if (Math.hypot(cx - s.x, cy - s.y) < STALL_SPACING_MIN) {
              tooCloseStall = true;
              break;
            }
          }
          if (tooCloseStall) continue;

          for (const r of reserved) {
            if (Math.hypot(cx - r.x, cy - r.y) < STALL_SPACING_MIN) {
              tooCloseStall = true;
              break;
            }
          }
          if (tooCloseStall) continue;

          return { x: cx, y: cy, zoneId: anchor.id };
        }
      }
    }

    return null;
  }

  private tryStartShop(
    now: number,
    me: NonNullable<ReturnType<StallMarketHost['me']>>,
  ): boolean {
    const selfId = this.bot.sessionId();
    const candidates = this.bot.actors().filter(a => {
      if (a.state.kind !== 'player' || a.id === selfId || !a.state.stallTitle) return false;
      const last = this.inspectedAt.get(a.id) ?? -Infinity;
      return now - last >= INSPECT_TTL_MS;
    });
    if (!candidates.length) return false;
    const idx = Math.min(candidates.length - 1, Math.floor(this.bot.rand() * candidates.length));
    const target = candidates[idx];
    this.inspectedAt.set(target.id, now);

    // Chọn điểm đứng cách chủ sạp ~80 px về phía bot để chạy lại gần xem hàng
    const dx = me.x - target.x;
    const dy = me.y - target.y;
    const dist = Math.hypot(dx, dy);
    const standDist = 80;
    const approachX = dist > standDist ? Math.round(target.x + (dx / dist) * standDist) : me.x;
    const approachY = dist > standDist ? Math.round(target.y + (dy / dist) * standDist) : me.y;

    this.pendingShop = {
      phase: dist <= 130 ? 'browse' : 'walk',
      targetId: target.id,
      sellerName: target.state.name || 'chủ sạp',
      targetX: approachX,
      targetY: approachY,
      moveSent: false,
      moveStartedAt: now,
      browseUntil: dist <= 130 ? now + 1200 + Math.round(this.bot.rand() * 600) : undefined,
      prevVersion: this.bot.stallDetailVersion,
      sentAt: now,
    };
    return this.stepPendingShop(now, me);
  }

  private stepPendingShop(
    now: number,
    me: NonNullable<ReturnType<StallMarketHost['me']>>,
  ): boolean {
    const pending = this.pendingShop;
    if (!pending) return false;

    if (pending.phase === 'walk') {
      if (!pending.moveSent) {
        pending.moveSent = true;
        pending.moveStartedAt = now;
        this.bot.send(C2S.move, { x: pending.targetX, y: pending.targetY });
        this.nextActionAt = now + ACTION_INTERVAL_MS;
        return true;
      }
      const dist = Math.hypot(me.x - pending.targetX, me.y - pending.targetY);
      if (dist > 60 && now - pending.moveStartedAt < SHOP_MOVE_TIMEOUT_MS) {
        this.nextActionAt = now + 500;
        return true;
      }
      pending.phase = 'browse';
      pending.browseUntil = now + 1200 + Math.round(this.bot.rand() * 600);
      this.nextActionAt = now + ACTION_INTERVAL_MS;
      return true;
    }

    if (pending.phase === 'browse') {
      if (now < (pending.browseUntil ?? 0)) {
        this.nextActionAt = now + 500;
        return true;
      }
      pending.phase = 'inspect';
      pending.prevVersion = this.bot.stallDetailVersion;
      pending.sentAt = now;
      this.bot.send(C2S.stallInspect, { charId: pending.targetId });
      this.nextActionAt = now + ACTION_INTERVAL_MS;
      return true;
    }

    const detail = this.bot.lastStallDetail;
    const arrived = this.bot.stallDetailVersion !== pending.prevVersion
      && detail?.charId === pending.targetId
      && detail.open
      && detail.mapId === this.bot.mapId;

    if (!arrived) {
      if (now - pending.sentAt >= INSPECT_TIMEOUT_MS) {
        this.pendingShop = null;
        this.nextShopAt = now + 45_000;
        return false;
      }
      this.nextActionAt = now + 500;
      return true;
    }

    this.pendingShop = null;
    this.nextShopAt = now + 90_000 + this.bot.rand() * 60_000;

    const pick = this.pickBestBuyFromStall(detail, me.faction ?? '');
    if (pick) {
      const msg: StallBuyMsg = {
        sellerCharId: detail.charId,
        uid: pick.uid,
        price: pick.price,
        currency: pick.currency,
      };
      this.bot.send(C2S.stallBuy, msg);
      this.bot.onStallPurchase?.(pick.itemName, pending.sellerName);
      this.nextActionAt = now + ACTION_INTERVAL_MS;
      return true;
    }
    return false;
  }

  private pickBestBuyFromStall(
    detail: StallDetailMsg,
    faction: string,
  ): { uid: string; price: number; currency: TradeCurrency; itemName: string } | null {
    const reqWt = requiredWeaponType(faction, this.bot.levels);
    const maxBudget = this.bot.money * 0.6;
    let best: {
      uid: string;
      price: number;
      currency: TradeCurrency;
      gain: number;
      itemName: string;
    } | null = null;

    for (let i = 0; i < detail.items.length; i++) {
      const item = detail.items[i];
      if (!item) continue;
      const sp = detail.prices[item.uid];
      if (!sp || sp.currency !== 'money' || sp.price <= 0 || sp.price > maxBudget) continue;

      const def = itemDef(item);
      if (!def || !this.bot.wearable(def)) continue;
      const slots: readonly EquipSlot[] | undefined = KIND_SLOTS[def.kind];
      if (!slots?.length) continue;

      if ((def.kind === 'melee' || def.kind === 'range') && (reqWt === null || weaponTypeOf(def) !== reqWt)) {
        continue;
      }

      const refMoney = Math.max(5000, valueMarketItem(item)?.money ?? def.price ?? 5000);
      if (sp.price > refMoney * 1.35) continue;

      const candidateScore = botItemScore(item, def);
      let lowestCur = Infinity;
      let canUpgrade = false;
      for (const slot of slots) {
        const cur = this.bot.equip[slot];
        const curDef = cur ? itemDef(cur) : undefined;
        const mismatchWeapon = slot === 'weapon' && reqWt !== null && (!curDef || weaponTypeOf(curDef) !== reqWt);
        const curScore = !mismatchWeapon && cur && curDef ? botItemScore(cur, curDef) : -1;
        if (candidateScore > curScore && curScore < lowestCur) {
          lowestCur = curScore;
          canUpgrade = true;
        }
      }
      if (!canUpgrade) continue;

      const gain = candidateScore - lowestCur;
      if (!best || gain > best.gain) {
        best = {
          uid: item.uid,
          price: sp.price,
          currency: sp.currency,
          gain,
          itemName: def.name,
        };
      }
    }

    return best
      ? { uid: best.uid, price: best.price, currency: best.currency, itemName: best.itemName }
      : null;
  }

  private pickItemsToSell(): { slot: number; uid: string; price: number }[] {
    const picks: { slot: number; uid: string; price: number; score: number }[] = [];
    const limit = Math.min(STALL_SIZE, this.bot.bag.length);
    for (let i = 0; i < limit; i++) {
      const it = this.bot.bag[i];
      if (!it) continue;
      if (it.def === TOKEN_ITEM_ID || it.def === TOWN_PORTAL_ID) continue;
      const def = itemDef(it);
      if (!def || def.kind === 'potion' || def.kind === 'book' || def.kind === 'portal' || def.kind === 'token') continue;
      const valuation = valueMarketItem(it);
      const reasons = botTradeReasons(it);
      if (!valuation && reasons.length === 0) continue;
      const rawPrice = valuation?.money ?? Math.max(3000, def.price ?? 5000);
      if (rawPrice < 3000 && reasons.length === 0) continue;
      const price = Math.max(2000, Math.round(rawPrice / 100) * 100);
      picks.push({ slot: i, uid: it.uid, price, score: rawPrice });
    }
    picks.sort((a, b) => b.score - a.score);
    return picks.slice(0, MAX_SELL_ITEMS).map(({ slot, uid, price }) => ({ slot, uid, price }));
  }

  private hasAnyPricedItem(): boolean {
    const limit = Math.min(STALL_SIZE, this.bot.bag.length);
    for (let i = 0; i < limit; i++) {
      const it = this.bot.bag[i];
      if (it?.stallPrice && it.stallPrice.price > 0) return true;
    }
    return false;
  }

  private pickStallTitle(): string {
    const idx = Math.min(STALL_TITLES.length - 1, Math.floor(this.bot.rand() * STALL_TITLES.length));
    return STALL_TITLES[idx].slice(0, STALL_TITLE_MAX);
  }
}
