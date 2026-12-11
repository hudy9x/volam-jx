import {
  C2S, KIND_SLOTS, MAPS, STALL_MIN_LEVEL, STALL_NPC_CLEARANCE, STALL_SIZE,
  TOKEN_ITEM_ID, TOWN_NPCS, TOWN_PORTAL_ID, botTradeReasons, isoDistance, itemDef,
  valueMarketItem, weaponTypeOf,
  type AutoActor, type BotScenario, type EquipSlot, type Item, type ItemDef,
  type StallDetailMsg, type StatsMsg,
} from '@vltk/shared';
import { botItemScore, requiredWeaponType } from './BotProgression.js';

const ACTION_INTERVAL_MS = 1600;
const STALL_TITLE_MAX = 20;
const STALL_NPC_MIN_DIST = STALL_NPC_CLEARANCE + 30;
const STALL_NPC_STEP_DIST = 140;
const MAX_SELL_ITEMS = 5;
const MIN_SELL_ITEMS = 2;
const MIN_SHOP_MONEY = 5000;
const INSPECT_TTL_MS = 3 * 60_000;
const INSPECT_TIMEOUT_MS = 4000;
const MOVE_TIMEOUT_MS = 6000;

const STALL_TITLES = [
  'Đồ xanh giá mềm',
  'Bán đồ nhặt bãi',
  'Xả kho giá rẻ',
  'Đồ ngon vào xem',
  'Thanh lý hành trang',
] as const;

export interface StallMarketHost {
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
  me(): { id?: string; x: number; y: number; hp: number; level?: number; faction?: string; mounted?: boolean; stallTitle?: string } | undefined;
  actors(): AutoActor[];
  sessionId(): string;
  wearable(def: ItemDef): boolean;
  send(type: string, msg: unknown): void;
  onStallPurchase?(itemName: string, sellerName: string): void;
}

type SellPhase = 'dismount' | 'move_away' | 'pricing' | 'open';

interface PendingSellPlan {
  phase: SellPhase;
  items: { slot: number; price: number }[];
  priceCursor: number;
  moveTarget?: { x: number; y: number };
  moveStartedAt?: number;
}

interface PendingInspect {
  charId: string;
  sellerName: string;
  prevVersion: number;
  sentAt: number;
}

/**
 * Tự động hóa bày bán (từ cấp 20) và dạo mua đồ sạp hàng (kể cả sạp người chơi thật)
 * cho bot khi đứng trong vùng an toàn thành thị / thôn trấn.
 * Mọi thao tác được giãn nhịp >= 1600 ms để luôn xa dưới ngưỡng 30 msg/s.
 */
export class BotStallMarket {
  private nextActionAt = 0;
  private nextSellAt: number;
  private nextShopAt: number;
  private stallUntil = 0;
  private sellPlan: PendingSellPlan | null = null;
  private pendingInspect: PendingInspect | null = null;
  private inspectedAt = new Map<string, number>();

  constructor(private bot: StallMarketHost, initNow = 0) {
    this.nextSellAt = initNow + (1 + bot.rand() * 3) * 60_000;
    this.nextShopAt = initNow + (20 + bot.rand() * 40) * 1000;
  }

  reset(): void {
    this.sellPlan = null;
    this.pendingInspect = null;
    this.stallUntil = 0;
  }

  isBusy(): boolean {
    return this.sellPlan !== null || Boolean(this.bot.me()?.stallTitle);
  }

  update(now: number): boolean {
    if (!this.bot.online || this.bot.stopped) return false;
    const me = this.bot.me();
    if (!me || me.hp <= 0) return false;

    const inSafe = this.bot.safe();
    const isOpen = Boolean(me.stallTitle);

    // 1. Đang mở sạp: kiểm tra đóng sạp khi hết giờ hoặc bán hết món
    if (isOpen) {
      if (now < this.nextActionAt) return true;
      const hasPriced = this.hasAnyPricedItem();
      if (!hasPriced || (this.stallUntil > 0 && now >= this.stallUntil) || !inSafe) {
        this.bot.send(C2S.stallClose, {});
        this.stallUntil = 0;
        this.sellPlan = null;
        this.nextActionAt = now + ACTION_INTERVAL_MS;
        this.nextSellAt = now + (8 + this.bot.rand() * 6) * 60_000;
      }
      return true;
    }

    // Nếu không ở vùng an toàn thì hủy luồng chợ tạm thời
    if (!inSafe) {
      if (this.sellPlan || this.pendingInspect) this.reset();
      return false;
    }

    if (now < this.nextActionAt) return this.sellPlan !== null;

    // 2. Hoàn tất quy trình chuẩn bị mở sạp nếu đang dở
    if (this.sellPlan) {
      return this.stepSellPlan(now, me);
    }

    // 3. Nếu đang chờ kết quả stallInspect thì xử lý trước
    if (this.pendingInspect) {
      return this.stepPendingInspect(now, me);
    }

    // 4. Kiểm tra mở sạp bán đồ (cấp >= 20, activities.sell)
    const level = this.bot.stats?.progress.level ?? me.level ?? 1;
    if (this.bot.scenario.activities.sell && level >= STALL_MIN_LEVEL && now >= this.nextSellAt) {
      const picks = this.pickItemsToSell();
      if (picks.length >= MIN_SELL_ITEMS) {
        this.sellPlan = {
          phase: me.mounted ? 'dismount' : 'move_away',
          items: picks,
          priceCursor: 0,
        };
        return this.stepSellPlan(now, me);
      }
      this.nextSellAt = now + 3 * 60_000;
    }

    // 5. Dạo xem & mua đồ từ sạp khác (gồm cả sạp người chơi thật)
    if (this.bot.money >= MIN_SHOP_MONEY && now >= this.nextShopAt) {
      const started = this.tryStartInspect(now);
      if (started) return true;
      this.nextShopAt = now + 60_000 + this.bot.rand() * 45_000;
    }

    return false;
  }

  private stepSellPlan(
    now: number,
    me: NonNullable<ReturnType<StallMarketHost['me']>>,
  ): boolean {
    const plan = this.sellPlan;
    if (!plan) return false;

    if (plan.phase === 'dismount') {
      if (me.mounted) {
        this.bot.send(C2S.mount, { on: false });
        this.nextActionAt = now + ACTION_INTERVAL_MS;
      }
      plan.phase = 'move_away';
      return true;
    }

    if (plan.phase === 'move_away') {
      const clearPos = this.findNpcClearPosition(me.x, me.y);
      if (clearPos) {
        if (!plan.moveTarget) {
          plan.moveTarget = clearPos;
          plan.moveStartedAt = now;
          this.bot.send(C2S.move, clearPos);
          this.nextActionAt = now + ACTION_INTERVAL_MS;
          return true;
        }
        if (now - (plan.moveStartedAt ?? now) < MOVE_TIMEOUT_MS) {
          this.nextActionAt = now + 600;
          return true;
        }
        // Quá giờ vẫn gần NPC -> hoãn phiên bán
        this.sellPlan = null;
        this.nextSellAt = now + 3 * 60_000;
        return false;
      }
      plan.moveTarget = undefined;
      plan.phase = 'pricing';
    }

    if (plan.phase === 'pricing') {
      if (plan.priceCursor < plan.items.length) {
        const entry = plan.items[plan.priceCursor++];
        const item = this.bot.bag[entry.slot];
        if (item) {
          this.bot.send(C2S.stallPrice, {
            slot: entry.slot,
            currency: 'money',
            price: entry.price,
          });
          this.nextActionAt = now + ACTION_INTERVAL_MS;
          return true;
        }
      }
      plan.phase = 'open';
    }

    if (plan.phase === 'open') {
      const title = this.pickStallTitle();
      this.bot.send(C2S.stallOpen, { title });
      this.stallUntil = now + (3 + this.bot.rand() * 3) * 60_000;
      this.sellPlan = null;
      this.nextActionAt = now + ACTION_INTERVAL_MS;
      return true;
    }

    return true;
  }

  private tryStartInspect(now: number): boolean {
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
    this.pendingInspect = {
      charId: target.id,
      sellerName: target.state.name || 'chủ sạp',
      prevVersion: this.bot.stallDetailVersion,
      sentAt: now,
    };
    this.bot.send(C2S.stallInspect, { charId: target.id });
    this.nextActionAt = now + 800;
    return true;
  }

  private stepPendingInspect(
    now: number,
    me: NonNullable<ReturnType<StallMarketHost['me']>>,
  ): boolean {
    const pending = this.pendingInspect;
    if (!pending) return false;

    const detail = this.bot.lastStallDetail;
    const arrived = this.bot.stallDetailVersion !== pending.prevVersion && detail?.charId === pending.charId;
    if (!arrived) {
      if (now - pending.sentAt >= INSPECT_TIMEOUT_MS) {
        this.pendingInspect = null;
        this.nextShopAt = now + 45_000;
        return false;
      }
      this.nextActionAt = now + 500;
      return true;
    }

    this.pendingInspect = null;
    this.nextShopAt = now + 90_000 + this.bot.rand() * 60_000;

    const pick = this.pickBestBuyFromStall(detail, me.faction ?? '');
    if (pick) {
      this.bot.send(C2S.stallBuy, { charId: detail.charId, slot: pick.slot });
      this.bot.onStallPurchase?.(pick.itemName, pending.sellerName);
      this.nextActionAt = now + ACTION_INTERVAL_MS;
      return true;
    }
    return false;
  }

  private pickBestBuyFromStall(
    detail: StallDetailMsg,
    faction: string,
  ): { slot: number; itemName: string } | null {
    const reqWt = requiredWeaponType(faction, this.bot.levels);
    const maxBudget = this.bot.money * 0.6;
    let best: { slot: number; gain: number; itemName: string } | null = null;

    for (let i = 0; i < detail.items.length; i++) {
      const item = detail.items[i];
      const sp = detail.prices[String(i)];
      if (!item || !sp || sp.currency !== 'money' || sp.price <= 0 || sp.price > maxBudget) continue;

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
        best = { slot: i, gain, itemName: def.name };
      }
    }

    return best ? { slot: best.slot, itemName: best.itemName } : null;
  }

  private pickItemsToSell(): { slot: number; price: number }[] {
    const picks: { slot: number; price: number; score: number }[] = [];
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
      picks.push({ slot: i, price, score: rawPrice });
    }
    picks.sort((a, b) => b.score - a.score);
    return picks.slice(0, MAX_SELL_ITEMS).map(({ slot, price }) => ({ slot, price }));
  }

  private hasAnyPricedItem(): boolean {
    const limit = Math.min(STALL_SIZE, this.bot.bag.length);
    for (let i = 0; i < limit; i++) {
      const it = this.bot.bag[i];
      if (it?.stallPrice && it.stallPrice.price > 0) return true;
    }
    return false;
  }

  private findNpcClearPosition(x: number, y: number): { x: number; y: number } | null {
    const meta = MAPS[this.bot.mapId];
    const list = TOWN_NPCS[this.bot.mapId];
    if (!meta || !list?.length) return null;

    let nearest: { x: number; y: number; d: number } | null = null;
    for (const n of list) {
      const nx = meta.raw.entry.x + n.dx;
      const ny = meta.raw.entry.y + n.dy;
      const d = isoDistance(x, y, nx, ny);
      if (d < STALL_NPC_MIN_DIST && (!nearest || d < nearest.d)) {
        nearest = { x: nx, y: ny, d };
      }
    }
    if (!nearest) return null;

    const dx = x - nearest.x;
    const dy = y - nearest.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = len > 1 ? dx / len : 1;
    const uy = len > 1 ? dy / len : 0;
    return {
      x: Math.round(nearest.x + ux * STALL_NPC_STEP_DIST),
      y: Math.round(nearest.y + uy * STALL_NPC_STEP_DIST),
    };
  }

  private pickStallTitle(): string {
    const idx = Math.min(STALL_TITLES.length - 1, Math.floor(this.bot.rand() * STALL_TITLES.length));
    return STALL_TITLES[idx].slice(0, STALL_TITLE_MAX);
  }
}
