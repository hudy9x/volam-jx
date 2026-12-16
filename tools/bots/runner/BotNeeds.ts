import {
  KNB_PRICE, KIND_SLOTS, NEED_SLOTS, bestSlotFor, buildKindOf, evaluateNeeds, incomePerHour, isClassicGoldItem, itemDef, quoteItem, resolveBotStage, weaponTypeOf,
  type AutoSettings, type BotProfileDecision, type EquipSlot, type Item, type ItemDef, type NeedsInput, type NeedsReport,
  type PriceQuote, type StatsMsg,
} from '@vltk/shared';
import { requiredWeaponType } from './BotProgression.js';
import { economyTracker } from './EconomyTracker.js';

export type NeedsMode = 'earn' | 'shop' | 'content';

/** Bộ đếm hành vi của lớp nhu cầu trong tiến trình runner (in ở dòng trạng thái của run.ts). */
export const NEEDS_STATS = { buys: 0, knbExchanges: 0, stallPrices: 0, shopTrips: 0, tradePosts: 0, equips: 0 };

/** CHỌN: độ hài lòng ≥ mức này thì bot coi bộ đồ là đủ, không đi tìm đồ nữa. */
export const NEEDS_CONTENT = 0.9;
/** CHỌN: có trong túi ≥ thu nhập bao nhiêu giờ luyện công thì mới đi chợ mua. */
export const SHOP_BUDGET_HOURS = 2;
/** CHỌN: món phải tăng độ hài lòng ít nhất mức này mới đáng mặc / mua / giữ lại. */
export const MIN_GAIN = 0.004;
/** CHỌN: chỉ chi tối đa tỉ lệ này của tổng tài sản cho một món. */
export const MAX_SPEND_RATIO = 0.6;
/** CHỌN: chấp nhận trả cao hơn giá gợi ý tối đa tỉ lệ này. */
export const OVERPAY_RATIO = 1.25;
const EVAL_MS: readonly [number, number] = [30_000, 60_000];

export interface NeedsHost {
  readonly name: string;
  readonly equip: Partial<Record<string, Item>>;
  readonly bag: (Item | null)[];
  readonly money: number;
  readonly knb: number;
  readonly levels: Record<number, number>;
  readonly stats: StatsMsg | null;
  readonly rand: () => number;
  me(): { level?: number; faction?: string; hp: number } | undefined;
  profileDecision(): BotProfileDecision | null;
  charSeries(): number;
  wearable(def: ItemDef): boolean;
  /** Đang đánh quái ngoài thành (để đo thu nhập). */
  grinding(): boolean;
  /** Đang săn Boss (Boss Sát Thủ / săn Boss) để ưu tiên đồ May mắn. */
  isBossHunting?(): boolean;
}

/**
 * Bộ não nhu cầu của một bot, chạy trong tiến trình tool (không thêm việc cho server, không tự gửi lệnh).
 * Mỗi 30–60 giây đánh giá bộ đồ đang mặc, chọn chế độ:
 *  - `earn`   : thiếu đồ nhưng chưa đủ tiền → luyện công, giữ đồ đáng bán để bày sạp.
 *  - `shop`   : thiếu đồ và đủ tiền → ưu tiên đi chợ mua đúng món thiếu.
 *  - `content`: bộ đồ đã đủ tốt → luyện công bình thường.
 * BotProgression / BotStallMarket / BotClient hỏi lớp này để chọn đồ, quyết định mua, giữ, bán và đặt giá.
 */
export class BotNeeds {
  report: NeedsReport | null = null;
  mode: NeedsMode = 'content';
  private nextAt = 0;

  constructor(private bot: NeedsHost) {}

  level(): number { return this.bot.stats?.progress.level ?? this.bot.me()?.level ?? 1; }
  wealth(): number { return this.bot.money + this.bot.knb * KNB_PRICE; }
  budget(): number { return incomePerHour(this.level(), economyTracker().ref()) * SHOP_BUDGET_HOURS; }

  update(now: number): void {
    if (now < this.nextAt) return;
    this.nextAt = now + EVAL_MS[0] + this.bot.rand() * (EVAL_MS[1] - EVAL_MS[0]);
    const me = this.bot.me();
    if (!me || me.hp <= 0) return;
    economyTracker().observe(this.bot.name, now, this.bot.money, this.level(), this.bot.grinding());
    this.refresh();
  }

  refresh(): NeedsReport | null {
    const input = this.input();
    if (!input) { this.report = null; this.mode = 'content'; return null; }
    this.report = evaluateNeeds(input);
    this.mode = this.report.satisfaction >= NEEDS_CONTENT ? 'content' : this.wealth() >= this.budget() ? 'shop' : 'earn';
    return this.report;
  }

  input(): NeedsInput | null {
    const me = this.bot.me();
    if (!me?.faction) return null;
    const level = this.level();
    const prof = this.bot.profileDecision();
    const wt = requiredWeaponType(me.faction, this.bot.levels, level, this.bot.name);
    return {
      equip: this.bot.equip,
      charSeries: this.bot.charSeries(),
      kind: buildKindOf(me.faction, prof?.routeId, this.bot.levels),
      level,
      faction: me.faction,
      purpose: this.bot.isBossHunting?.() ? 'boss_hunt' : 'combat',
      stage: prof?.stage ?? resolveBotStage(me.faction, level, this.bot.levels),
      weaponOk: def => wt !== null && weaponTypeOf(def) === wt,
      ...(wt === null ? { skipSlots: ['weapon'] as EquipSlot[] } : {}),
    };
  }

  /** Ô và mức tăng độ hài lòng nếu mặc `item`; null nếu không mặc được / không hợp. */
  gainOf(item: Item): { slot: EquipSlot; gain: number } | null {
    const def = itemDef(item);
    if (!def || !KIND_SLOTS[def.kind]?.some(s => NEED_SLOTS.includes(s)) || !this.bot.wearable(def)) return null;
    const input = this.input();
    if (!input) return null;
    return bestSlotFor(input, item, this.report ?? undefined);
  }

  /** Món đáng giữ để mặc (bot không bán); luôn giữ đồ Hoàng Kim cổ điển và đồ cực phẩm cho build đích sau Tẩy Tủy. */
  keepForSelf(item: Item): boolean {
    const def = itemDef(item);
    if (isClassicGoldItem(def)) return true;
    if ((this.gainOf(item)?.gain ?? 0) >= MIN_GAIN) return true;
    const me = this.bot.me();
    const prof = this.bot.profileDecision();
    if (me?.faction && prof?.stage === 'train' && prof.targetRouteId && prof.targetRouteId !== prof.routeId && def && this.bot.wearable(def)) {
      const targetInput: NeedsInput = {
        equip: this.bot.equip,
        charSeries: this.bot.charSeries(),
        kind: buildKindOf(me.faction, prof.targetRouteId, {}),
        level: this.level(),
        faction: me.faction,
        purpose: this.bot.isBossHunting?.() ? 'boss_hunt' : 'combat',
        stage: 'mastered',
      };
      if ((bestSlotFor(targetInput, item)?.gain ?? 0) >= 0.03) return true;
    }
    return false;
  }

  /** Món tốt nhất trong túi để mặc lên (tăng độ hài lòng nhiều nhất). */
  bestEquipFromBag(): { index: number; slot: EquipSlot } | null {
    const input = this.input();
    if (!input) return null;
    const base = evaluateNeeds(input);
    let best: { index: number; slot: EquipSlot; gain: number } | null = null;
    this.bot.bag.forEach((item, index) => {
      if (!item) return;
      const def = itemDef(item);
      if (!def || !KIND_SLOTS[def.kind]?.some(s => NEED_SLOTS.includes(s)) || !this.bot.wearable(def)) return;
      const pick = bestSlotFor(input, item, base);
      if (pick && pick.gain >= MIN_GAIN && (!best || pick.gain > best.gain)) best = { index, ...pick };
    });
    return best ? { index: (best as { index: number }).index, slot: (best as { slot: EquipSlot }).slot } : null;
  }

  /** Báo giá dùng chung với người chơi (formulas/pricing), mốc thu nhập lấy từ số đo của runner. */
  quote(item: Item): PriceQuote | null {
    return quoteItem(item, { level: this.level(), economy: economyTracker().ref() });
  }

  /** Giá bot đặt khi bán: đang cần tiền thì đặt mức thấp để bán nhanh, nhưng không dưới giá NPC. */
  sellPrice(item: Item): { currency: 'money' | 'knb'; price: number } | null {
    const q = this.quote(item);
    if (!q) return null;
    const money = this.mode === 'earn' ? q.low : q.suggested;
    if (q.currency === 'knb') return { currency: 'knb', price: Math.max(1, Math.round(money / KNB_PRICE)) };
    return { currency: 'money', price: Math.max(q.floor, money) };
  }

  /** Tối đa bot chịu trả cho `item` (tính theo lượng); 0 = không mua. */
  maxPayMoney(item: Item): number {
    const q = this.quote(item);
    if (!q) return 0;
    return Math.min(q.high * OVERPAY_RATIO, this.wealth() * MAX_SPEND_RATIO);
  }

  /** Thiết lập Auto bổ sung theo chế độ: khi kiếm tiền thì giữ đồ đáng bán để bày sạp thay vì bán NPC. */
  autoOverride(): Partial<AutoSettings> {
    return this.mode === 'earn' ? { autoKeepValuable: true, autoSellAllBlue: false } : {};
  }

  summary(): string {
    const r = this.report;
    if (!r) return `${this.bot.name}: chưa đánh giá`;
    const worst = r.worst ? `${r.worst.slot} (${r.worst.missing.slice(0, 2).join(', ') || 'thiếu'})` : '-';
    return `${this.bot.name}: ${this.mode} · hài lòng ${Math.round(r.satisfaction * 100)}% · thiếu nhất ${worst}`;
  }
}
