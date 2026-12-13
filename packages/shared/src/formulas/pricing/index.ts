// Định giá theo công sức (docs/research/item-pricing-spec.md mục 4, 6). Hàm thuần dữ liệu, không đụng mạng/DB:
// bot gọi trong tiến trình tool, người chơi gọi trong client (nút "Đề xuất"). Server không cần chạy module này.
import { itemDef, QUALITY, type Item, type ItemDef } from '../../items/items.js';
import { MAGIC_ATTRIBS } from '../../items/magicattrib.gen.js';
import { KNB_PRICE, MAX_MONEY } from '../../items/shops.js';
import { CITY_TAX_RATE } from '../../maps/city-tax.js';
import { getGoldenBossConfig } from '../../bosses/index.js';
import { GOLD_SUITES } from '../../bosses/types.js';
import { ITEMS } from '../../items/items.js';
import { luckFactor, rollMagicLines } from '../drops.js';
import { MARKET_PRICING } from '../tuning.js';
import pricingRaw from '../data/pricing.json' with { type: 'json' };

interface IncomeBand { levelMin: number; levelMax: number; perHour: number; estimate?: boolean }
interface PricingConfig {
  version: number;
  income: { bands: IncomeBand[] };
  ceiling: { playHoursPerDay: number; days: number };
  green: { dropsPerHour: number; kindShare: number; effortDiscount: number; samples: number };
  gold: { hoursPerKill: { bossLevelMax: number; hours: number }[]; killerLuck: number; effortDiscount: number; noBossHours: number };
  market: { confidenceK: number };
}
export const PRICING = pricingRaw as unknown as PricingConfig;

(function validate(): void {
  const pos = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n > 0;
  const c = PRICING;
  const bandsOk = c.income.bands.length > 0 && c.income.bands.every(b => pos(b.perHour) && b.levelMin <= b.levelMax);
  const ok = bandsOk && pos(c.ceiling.playHoursPerDay) && pos(c.ceiling.days)
    && [c.green.dropsPerHour, c.green.kindShare, c.green.effortDiscount, c.green.samples].every(pos)
    && c.gold.hoursPerKill.every(h => pos(h.hours) && pos(h.bossLevelMax)) && pos(c.gold.effortDiscount) && pos(c.gold.noBossHours)
    && pos(c.market.confidenceK);
  if (!ok) throw Error('pricing.json: cấu hình định giá không hợp lệ.');
})();

/** Mốc thu nhập (EconomyRef): mặc định lấy từ pricing.json; tool có thể thay bằng số đo mới (EconomyTracker). */
export interface EconomyRef { version: number; updatedAt: number; bands: IncomeBand[] }
export const DEFAULT_ECONOMY_REF: EconomyRef = { version: PRICING.version, updatedAt: 0, bands: PRICING.income.bands };

export function incomePerHour(level: number, ref: EconomyRef = DEFAULT_ECONOMY_REF): number {
  const lv = Math.max(1, Math.min(200, Math.floor(level)));
  const band = ref.bands.find(b => lv >= b.levelMin && lv <= b.levelMax)
    ?? [...ref.bands].sort((a, b) => Math.abs(a.levelMin - lv) - Math.abs(b.levelMin - lv))[0];
  return band?.perHour ?? 20000;
}

// ---------- Độ hiếm đồ xanh (mô phỏng bằng chính rollMagicLines, có cache) ----------
// Độ hiếm tính theo "điểm hữu dụng" của cả món (trọng số thuộc tính trong market-pricing.json × độ lớn so với tối đa),
// không theo đúng tổ hợp dòng: một dòng vô dụng nhưng hiếm không làm món đắt; dòng không thể có trên loại món bị bỏ.
const scoreCache = new Map<string, Float64Array>();
function seeded(seed: number): () => number {
  let s = (seed % 2147483647) || 1;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}
function hashKey(key: string): number {
  let h = 7;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return Math.abs(h) + 1;
}
function attrWeight(kind: string, attr: string): number {
  const kindW = (MARKET_PRICING.kindAttributes as Record<string, Record<string, number>>)[kind] ?? {};
  return kindW[attr] ?? (MARKET_PRICING.attributes as Record<string, number>)[attr] ?? 0;
}
const maxCache = new Map<string, number>();
function attrMax(def: ItemDef, attr: string): number {
  const key = `${def.kind}|${def.level}|${attr}`;
  let v = maxCache.get(key);
  if (v === undefined) {
    v = Math.max(0, ...MAGIC_ATTRIBS.filter(r => r.attr === attr && r.level <= def.level && (r.weights[def.kind] ?? 0) > 0).map(r => r.max));
    maxCache.set(key, v);
  }
  return v;
}
/** Điểm hữu dụng của một bộ dòng xanh trên `def` (0 = không có dòng giá trị). */
export function greenUsefulScore(def: ItemDef, lines: readonly (readonly [string, number, (1 | undefined)?])[]): number {
  const best = new Map<string, number>();
  for (const [attr, v] of lines) {
    if (!(v > 0)) continue;
    const w = attrWeight(def.kind, attr), max = attrMax(def, attr);
    if (w <= 0 || max <= 0) continue; // dòng vô dụng hoặc không thể có trên loại món này
    best.set(attr, Math.max(best.get(attr) ?? 0, w * Math.min(1, v / max)));
  }
  let total = 0;
  for (const v of best.values()) total += v;
  return total;
}
function sampleScores(def: ItemDef, series: number): Float64Array {
  const key = `${def.id}|${series}`;
  let arr = scoreCache.get(key);
  if (arr) return arr;
  const rng = seeded(hashKey(key));
  arr = new Float64Array(PRICING.green.samples);
  for (let i = 0; i < arr.length; i++) arr[i] = greenUsefulScore(def, rollMagicLines(def, series, 5, rng));
  arr.sort();
  if (scoreCache.size > 600) scoreCache.delete(scoreCache.keys().next().value!);
  scoreCache.set(key, arr);
  return arr;
}

/** Xác suất một món xanh cùng loại/cấp/hệ có điểm hữu dụng ≥ món này (≥ 1/(N+1)). null nếu món không có dòng giá trị. */
export function greenRarity(item: Item): { p: number; score: number } | null {
  const def = itemDef(item);
  if (!def || item.q !== QUALITY.magic || !item.magic?.length) return null;
  const score = greenUsefulScore(def, item.magic);
  if (score <= 0) return null;
  const arr = sampleScores(def, item.series ?? 0);
  let lo = 0, hi = arr.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (arr[mid] < score - 1e-9) lo = mid + 1; else hi = mid; }
  return { p: (arr.length - lo + 1) / (arr.length + 1), score };
}

/** Cấp yêu cầu của món (nhóm người mua thật); món không ghi cấp thì ước theo cấp ma thuật × 10. */
export function itemBuyerLevel(def: ItemDef, fallback: number): number {
  const req = (def.req ?? []).find(([name]) => name === 'requirelevel')?.[1];
  if (req && req > 0) return req;
  return Math.max(1, Math.min(fallback, (def.level ?? 1) * 10));
}

// ---------- Độ hiếm đồ hoàng kim (pool boss + gq) ----------
/** Số lần hạ boss kỳ vọng để rơi đúng món này (pool nhỏ nhất trong các boss đang bật), và cấp boss đó. */
export function goldKillsNeeded(defId: string): { kills: number; bossLevel: number } | null {
  const cfg = getGoldenBossConfig();
  const perKill = Math.max(0.0001, cfg.settings.dropRolls * cfg.settings.goldRatePct / 100);
  let best: { kills: number; bossLevel: number } | null = null;
  for (const boss of cfg.bosses) {
    if (!boss.enabled) continue;
    let pool = (boss.goldDrops ?? []).filter(id => ITEMS[id]);
    if (!pool.length) {
      const suites = new Set(GOLD_SUITES.filter(s => s.faction === boss.faction).map(s => s.suite));
      pool = Object.values(ITEMS).filter(it => it.gold && suites.has(it.gold.suite)).map(it => it.id);
    }
    if (!pool.includes(defId)) continue;
    const kills = pool.length / perKill;
    if (!best || kills < best.kills) best = { kills, bossLevel: boss.level };
  }
  return best;
}
/** Hệ số theo gq: món gq cao đắt hơn theo √(1 / P(gq ≥ g)) với may mắn người hạ boss (createGold). */
export function gqFactor(gq: number, luck = PRICING.gold.killerLuck): number {
  const g = Math.max(0, Math.min(10, Math.floor(gq)));
  const p = Math.max(1 / 11, 1 - g / (11 * luckFactor(luck)));
  return Math.sqrt(1 / p);
}

// ---------- Báo giá ----------
export interface PriceQuoteContext {
  /** Cấp người định giá; chỉ dùng khi món không ghi cấp yêu cầu (thu nhập tính theo cấp yêu cầu của món). */
  level: number;
  economy?: EconomyRef;
  /** Giá thị trường quan sát được của cùng nhóm món (trung vị, số mẫu). */
  market?: { median: number; n: number };
  /** Hệ số nhóm từ bộ lọc nâng cao (tier); mặc định 1. */
  groupFactor?: number;
}
export interface PriceQuote {
  floor: number;
  ceiling: number;
  /** Giá gợi ý theo Ngân lượng (đã làm tròn). */
  suggested: number;
  low: number;
  high: number;
  /** Đơn vị nên dùng để rao và giá theo đơn vị đó. */
  currency: 'money' | 'knb';
  price: number;
  effortHours: number;
  /** 0..1: mức tin cậy (thấp khi chỉ có công thức, tăng khi có giá thị trường). */
  confidence: number;
  netAfterTax: number;
  reasons: string[];
}

const round = (n: number) => Math.max(1, Math.round(n / MARKET_PRICING.currency.moneyStep) * MARKET_PRICING.currency.moneyStep);

/** Báo giá một món: sàn = giá bán NPC, trần = thu nhập ngày × số ngày, giữa là giá công sức trộn giá thị trường. */
export function quoteItem(item: Item, ctx: PriceQuoteContext): PriceQuote | null {
  const def = itemDef(item);
  if (!def) return null;
  // Thu nhập theo nhóm người mua món (cấp yêu cầu của món), không theo cấp người bán.
  const buyerLevel = itemBuyerLevel(def, ctx.level);
  const perHour = incomePerHour(buyerLevel, ctx.economy);
  const floor = Math.max(1, Math.floor((def.price ?? 0) / 4));
  const ceiling = Math.min(MAX_MONEY, Math.max(floor, perHour * PRICING.ceiling.playHoursPerDay * PRICING.ceiling.days));
  const reasons: string[] = [];
  let hours = 0;
  if (def.gold) {
    const need = goldKillsNeeded(def.id);
    const perKill = need
      ? PRICING.gold.hoursPerKill.find(h => need.bossLevel <= h.bossLevelMax)?.hours ?? PRICING.gold.hoursPerKill.at(-1)!.hours
      : 0;
    const base = need ? need.kills * perKill : PRICING.gold.noBossHours;
    const gf = gqFactor(item.gq ?? 0);
    hours = base * gf * PRICING.gold.effortDiscount;
    reasons.push(need
      ? `Hoàng kim: ~${need.kills.toFixed(1)} lần hạ boss cấp ${need.bossLevel} × ${perKill} giờ`
      : 'Hoàng kim không thuộc boss nào: dùng giờ công mặc định');
    if ((item.gq ?? 0) > 0) reasons.push(`Trùng luyện +${item.gq}: ×${gf.toFixed(2)}`);
  } else if (item.q === QUALITY.magic) {
    const r = greenRarity(item);
    if (r) {
      hours = (1 / r.p) / (PRICING.green.dropsPerHour * PRICING.green.kindShare) * PRICING.green.effortDiscount;
      reasons.push(`Đồ xanh: khoảng 1/${Math.round(1 / r.p)} món cùng loại tốt bằng món này`);
    } else reasons.push('Đồ xanh không có dòng giá trị: lấy giá NPC');
  } else reasons.push('Đồ thường: lấy giá NPC');
  const groupFactor = ctx.groupFactor && ctx.groupFactor > 0 ? ctx.groupFactor : 1;
  const effort = hours * perHour * groupFactor;
  let raw = effort, confidence = hours > 0 ? 0.3 : 0.6;
  if (ctx.market && ctx.market.n > 0 && ctx.market.median > 0) {
    const w = ctx.market.n / (ctx.market.n + PRICING.market.confidenceK);
    raw = (1 - w) * effort + w * ctx.market.median;
    confidence = Math.min(0.95, 0.3 + 0.65 * w);
    reasons.push(`Trộn giá thị trường (${ctx.market.n} mẫu, trọng số ${Math.round(w * 100)}%)`);
  }
  const suggested = round(Math.min(ceiling, Math.max(floor, raw)));
  if (raw > ceiling) reasons.push('Chạm giá trần');
  if (raw <= floor) reasons.push('Bằng giá bán NPC');
  const low = round(Math.max(floor, suggested * 0.8));
  const high = round(Math.min(ceiling, suggested * 1.25));
  const knb = Math.round(suggested / KNB_PRICE);
  const useKnb = suggested >= MARKET_PRICING.currency.knbFromMoney && knb >= 1;
  return {
    floor, ceiling, suggested, low, high,
    currency: useKnb ? 'knb' : 'money', price: useKnb ? knb : suggested,
    effortHours: hours, confidence,
    netAfterTax: Math.floor(suggested * (1 - CITY_TAX_RATE)),
    reasons,
  };
}
