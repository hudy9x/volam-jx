import {
  GOLD_TIER_CONFIG,
  ITEMS,
  KIND_SLOTS,
  equipError,
  findPlace,
  fitsAt,
  getSkill,
  goldTierSuites,
  guessRoute,
  itemDef,
  itemQty,
  roomFor,
  skillCategory,
  weaponOk,
  weaponTypeOf,
  type EquipSlot,
  type GoldTier,
  type Item,
  type ItemDef,
  type VanLocSuiteInfo,
} from '@vltk/shared';

export const GOLD_SLOT_PRIORITY: readonly EquipSlot[] = [
  'weapon',
  'armor',
  'helm',
  'boot',
  'amulet',
  'belt',
  'cuff',
  'pendant',
  'ring1',
  'ring2',
];

export interface TkGoldGearInput {
  faction: string;
  gender: string;
  level: number;
  series?: string;
  levels: Record<number, number>;
  equip: Partial<Record<string, Item>>;
  bag: (Item | null)[];
  tkAccum: number;
  money: number;
}

export type TkGoldGearAction =
  | { type: 'equip'; tier: GoldTier; bagIndex: number; slot: EquipSlot; itemId: string }
  | { type: 'exchange'; tier: GoldTier; itemId: string }
  | { type: 'craftToken'; tier: GoldTier }
  | { type: 'buyToken'; tier: GoldTier; itemId: string; count: number };

function countInBag(bag: (Item | null)[], defId: string): number {
  let total = 0;
  for (const it of bag) {
    if (it?.def === defId) total += itemQty(it);
  }
  return total;
}

function consumeFromBagCopy(bag: (Item | null)[], defId: string, amount: number): (Item | null)[] {
  const copy = bag.map(it => (it ? { ...it } : null));
  let left = amount;
  for (let i = 0; i < copy.length && left > 0; i++) {
    const it = copy[i];
    if (!it || it.def !== defId) continue;
    const q = itemQty(it);
    if (q <= left) {
      copy[i] = null;
      left -= q;
    } else {
      it.qty = q - left;
      left = 0;
    }
  }
  return copy;
}

function countOwnedSuitePieces(
  equip: Partial<Record<string, Item>>,
  bag: (Item | null)[],
  suite: VanLocSuiteInfo,
): number {
  const ownedIds = new Set<string>();
  const pieceIds = new Set(suite.pieces.map(p => p.id));
  for (const it of Object.values(equip)) {
    if (it && pieceIds.has(it.def)) ownedIds.add(it.def);
  }
  for (const it of bag) {
    if (it && pieceIds.has(it.def)) ownedIds.add(it.def);
  }
  return ownedIds.size;
}

/**
 * Lập danh sách ánh xạ từng món trong bộ 10 món vào đúng `EquipSlot` theo thứ tự ưu tiên.
 * Hai chiếc nhẫn được gán lần lượt `ring1` và `ring2` theo thứ tự trong `suite.pieces`.
 */
export function suiteSlotPlan(suite: VanLocSuiteInfo): { piece: ItemDef; slot: EquipSlot }[] {
  let ringCount = 0;
  const entries: { piece: ItemDef; slot: EquipSlot }[] = [];
  for (const piece of suite.pieces) {
    let slot: EquipSlot | undefined;
    if (piece.kind === 'ring') {
      slot = ringCount === 0 ? 'ring1' : 'ring2';
      ringCount++;
    } else {
      slot = KIND_SLOTS[piece.kind]?.[0];
    }
    if (slot) entries.push({ piece, slot });
  }
  const order = new Map<EquipSlot, number>(GOLD_SLOT_PRIORITY.map((s, idx) => [s, idx]));
  return entries.sort((a, b) => (order.get(a.slot) ?? 99) - (order.get(b.slot) ?? 99));
}

/** Kiểm tra nhân vật đã mặc đủ toàn bộ món trong `suite` đúng ô chưa. */
export function isFullSuiteWorn(equip: Partial<Record<string, Item>>, suite: VanLocSuiteInfo): boolean {
  const plan = suiteSlotPlan(suite);
  return plan.length > 0 && plan.every(({ piece, slot }) => equip[slot]?.def === piece.id);
}

/**
 * Chọn bộ trang bị phù hợp nhất trong `tier` cho môn phái và tuyến kỹ năng của bot.
 * Luôn ưu tiên giữ bộ đang có sẵn món trong hành trang / trên người để tránh đổi bộ giữa chừng.
 */
export function pickSuiteForBot(
  tier: GoldTier,
  faction: string,
  levels: Record<number, number>,
  equip: Partial<Record<string, Item>> = {},
  bag: (Item | null)[] = [],
): VanLocSuiteInfo | null {
  const suites = goldTierSuites(tier, faction);
  if (!suites.length) return null;
  if (suites.length === 1) return suites[0];

  const learnedFactionAttacks = Object.keys(levels)
    .map(Number)
    .filter(id => (levels[id] ?? 0) > 0)
    .map(getSkill)
    .filter((s): s is NonNullable<typeof s> => !!s && s.pack !== 'common' && skillCategory(s) === 'attack');

  const equippedWeapon = itemDef(equip.weapon);
  const equippedWt = equippedWeapon ? weaponTypeOf(equippedWeapon) : null;
  const route = guessRoute(faction, levels);

  let best: VanLocSuiteInfo = suites[0];
  let bestScore = -Infinity;

  for (const suite of suites) {
    let score = 0;
    const owned = countOwnedSuitePieces(equip, bag, suite);
    if (owned > 0) score += owned * 1000;

    const weap = suite.pieces.find(p => p.kind === 'melee' || p.kind === 'range');
    if (weap) {
      const suiteWt = weaponTypeOf(weap);
      for (const s of learnedFactionAttacks) {
        score += weaponOk(s, suiteWt) ? 30 : -40;
      }
      if (equippedWt !== null && equippedWt === suiteWt) {
        score += 20;
      }
    }

    const skillIds = new Set<number>();
    for (const piece of suite.pieces) {
      for (const exp of piece.gold?.expand ?? []) {
        if (exp[0] === 'allskill_v' && (exp[1]?.[2] ?? 0) > 0) skillIds.add(exp[1][2]);
      }
      for (const line of piece.gold?.lines ?? []) {
        if (line[0] === 'allskill_v' && (line[1]?.[2] ?? 0) > 0) skillIds.add(line[1][2]);
      }
    }
    for (const sid of skillIds) {
      if ((levels[sid] ?? 0) > 0) score += 15;
      if (route?.skills.includes(sid)) score += 10;
    }

    if (score > bestScore || (score === bestScore && suite.suite < best.suite)) {
      bestScore = score;
      best = suite;
    }
  }

  return best;
}

/**
 * Chọn bậc trang bị mục tiêu tiếp theo theo đúng tiến trình tuần tự:
 * Vân Lộc -> Huyền Viên -> Kim Ô.
 */
export function selectTargetGoldTier(input: TkGoldGearInput): { tier: GoldTier; suite: VanLocSuiteInfo } | null {
  const viewer = {
    faction: input.faction,
    gender: input.gender,
    series: input.series,
    level: input.level,
  };

  const info = {} as Record<GoldTier, {
    suite: VanLocSuiteInfo | null;
    wearable: boolean;
    fullWorn: boolean;
    owned: number;
  }>;

  for (const tier of ['vanloc', 'huyenvien', 'kimo'] as const) {
    const suite = pickSuiteForBot(tier, input.faction, input.levels, input.equip, input.bag);
    const wearable = !!suite && suite.pieces.every(p => !equipError(p, viewer));
    const fullWorn = !!suite && isFullSuiteWorn(input.equip, suite);
    const owned = suite ? countOwnedSuitePieces(input.equip, input.bag, suite) : 0;
    info[tier] = { suite, wearable, fullWorn, owned };
  }

  if (info.kimo.fullWorn) return null;
  if (info.kimo.wearable && !info.kimo.fullWorn && (info.huyenvien.fullWorn || info.kimo.owned > 0)) {
    return { tier: 'kimo', suite: info.kimo.suite! };
  }
  if (info.huyenvien.fullWorn || info.kimo.owned > 0) return null;
  if (info.huyenvien.wearable && !info.huyenvien.fullWorn && (info.vanloc.fullWorn || info.huyenvien.owned > 0)) {
    return { tier: 'huyenvien', suite: info.huyenvien.suite! };
  }
  if (info.vanloc.wearable && !info.vanloc.fullWorn && info.huyenvien.owned === 0) {
    return { tier: 'vanloc', suite: info.vanloc.suite! };
  }
  return null;
}

/**
 * Lập kế hoạch 1 hành động tiếp theo để bot nâng cấp & mặc full bộ trang bị Hoàng Kim:
 * 1. Mặc món thuộc bộ mục tiêu đã có sẵn trong hành trang.
 * 2. Đổi 1 Lệnh bài lấy món còn thiếu.
 * 3. Ghép 10 Bảo thạch + lượng thành 1 Lệnh bài.
 * 4. Mua Lệnh bài bằng điểm tích lũy Tống Kim tại Quân Nhu Quan.
 */
export function planNextGoldGearAction(input: TkGoldGearInput): TkGoldGearAction | null {
  const target = selectTargetGoldTier(input);
  if (!target) return null;

  const plan = suiteSlotPlan(target.suite);
  const cfg = GOLD_TIER_CONFIG[target.tier];

  // 1. Mặc món đang có sẵn trong hành trang
  for (const { piece, slot } of plan) {
    if (input.equip[slot]?.def === piece.id) continue;
    const bagIndex = input.bag.findIndex(it => it?.def === piece.id);
    if (bagIndex < 0) continue;
    const old = input.equip[slot];
    if (old) {
      const oldDef = itemDef(old);
      if (!oldDef) continue;
      const bagWithoutIdx = input.bag.map((it, idx) => (idx === bagIndex ? null : it));
      const canPlaceOld = fitsAt(bagWithoutIdx, oldDef, bagIndex) || findPlace(bagWithoutIdx, oldDef) >= 0;
      if (!canPlaceOld) continue;
    }
    return { type: 'equip', tier: target.tier, bagIndex, slot, itemId: piece.id };
  }

  const missing = plan.filter(({ piece, slot }) =>
    input.equip[slot]?.def !== piece.id && !input.bag.some(it => it?.def === piece.id),
  );
  if (!missing.length) return null;

  const haveTokens = countInBag(input.bag, cfg.tokenId);

  // 2. Đổi Lệnh bài -> món còn thiếu
  if (haveTokens >= 1) {
    const simBag = consumeFromBagCopy(input.bag, cfg.tokenId, 1);
    if (findPlace(simBag, missing[0].piece) >= 0) {
      return { type: 'exchange', tier: target.tier, itemId: missing[0].piece.id };
    }
  }

  // 3. Ghép 10 Bảo thạch -> 1 Lệnh bài
  const tokenDef = ITEMS[cfg.tokenId];
  if (tokenDef && countInBag(input.bag, cfg.stoneId) >= cfg.stonesPerToken && input.money >= cfg.craftMoney) {
    const simBag = consumeFromBagCopy(input.bag, cfg.stoneId, cfg.stonesPerToken);
    if (roomFor(simBag, tokenDef, 1) >= 1) {
      return { type: 'craftToken', tier: target.tier };
    }
  }

  // 4. Mua Lệnh bài bằng điểm tích lũy Tống Kim
  const needTokens = Math.max(0, missing.length - haveTokens);
  const price = tokenDef?.tkAccumPrice ?? 0;
  if (!tokenDef || needTokens <= 0 || price <= 0 || input.tkAccum < price) return null;

  const affordable = Math.floor(input.tkAccum / price);
  const want = Math.min(needTokens, affordable);
  const room = roomFor(input.bag, tokenDef, want);
  const count = Math.min(want, room);
  if (count <= 0) return null;

  return { type: 'buyToken', tier: target.tier, itemId: cfg.tokenId, count };
}
