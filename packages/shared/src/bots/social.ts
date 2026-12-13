import { itemDef, QUALITY, type Item } from '../items/items.js';
import { TOKEN_ITEM_ID, TOWN_PORTAL_ID } from '../items/books.js';
import { MAGIC_KINDS, magicRange } from '../items/magic.js';
import { MAGIC_ATTRIBS } from '../items/magicattrib.gen.js';
import { attrText } from '../items/describe.js';
import { valueMarketItem } from '../formulas/market.js';
import { evaluateItem, PRESET_VALUABLE_DEFAULT, type ItemFilter } from '../items/filter/index.js';
import { CHAT } from '../protocol.js';

/** CHỌN thresholds for the user's "rare or large hidden option" rule, not original gameplay formulas. */
export const BOT_TRADE_RULES = { rareWeight: 1200, largeRatio: 0.9, botGapMs: 60_000, fleetGapMs: 5000, maxPending: 20 } as const;
export function botTradeReasons(item: Item): string[] {
  const def = itemDef(item);
  if (!def || !def.gold && !MAGIC_KINDS.includes(def.kind)) return [];
  const lines = item.magic?.filter(l => l[1] !== 0) ?? [];
  const reasons: string[] = lines.length > 5 ? [`${lines.length} dòng`] : [];
  if (valueMarketItem(item)) reasons.push(def.gold ? 'Hoàng kim' : 'Đạt tiêu chí định giá');
  for (const [index, [attr, value, hidden]] of (item.magic ?? []).entries()) {
    if (!hidden || !value) continue;
    const range = magicRange(attr, false);
    const fixed = def.gold?.lines[index];
    const max = fixed?.[0] === attr ? Math.max(Math.abs(fixed[1][0]), Math.abs(fixed[2][0])) : range ? Math.max(Math.abs(range[0]), Math.abs(range[1])) : 0;
    const rare = MAGIC_ATTRIBS.some(r => !r.prefix && r.attr === attr && r.kinds.includes(def.kind)
      && r.level <= def.level && value >= r.min && value <= r.max && (item.series === undefined || r.series === item.series)
      && (r.weights[def.kind] ?? 0) > 0 && (r.weights[def.kind] ?? 0) <= BOT_TRADE_RULES.rareWeight);
    if (rare || max > 0 && Math.abs(value) >= max * BOT_TRADE_RULES.largeRatio) reasons.push(`ẩn ${attrText(attr, value)}`);
  }
  return reasons;
}
export function botLootMessage(item: Item, selling: boolean): string | null {
  const reasons = botTradeReasons(item);
  if (!reasons.length) return null;
  return `${selling ? 'Rao bán' : 'Vừa nhặt'} [${itemDef(item)!.name}] — ${reasons.slice(0, 3).join('; ')}${selling ? '. Xem vật phẩm để mua ngay.' : '.'}`.slice(0, CHAT.maxLength);
}

/** Trang sức dùng cho nhiệm vụ thu thập Dã Tẩu: Nhẫn, Ngọc bội, Dây chuyền. */
export function isDaTauAccessory(item: Item): boolean {
  const def = itemDef(item);
  if (!def) return false;
  return def.kind === 'ring' || def.kind === 'pendant' || def.kind === 'amulet';
}

export interface MailFarmFilterOpts {
  sendDaTauAccessories?: boolean;
  autoUseItemFilter?: boolean;
  autoItemFilter?: ItemFilter;
}

/**
 * Xác định vật phẩm có nên gửi thư từ bot farm sang bot bán hàng:
 * - Loại bỏ Lệnh bài, Thổ Địa Phù, thuốc/linh dược, bí kíp, ngựa.
 * - Giữ đồ Hoàng Kim, đồ xanh đạt bộ lọc giá trị (`autoItemFilter` / `PRESET_VALUABLE_DEFAULT` / `botTradeReasons` / `> 5` dòng),
 *   và (nếu bật) đồ Dã Tẩu (`ring`, `pendant`, `amulet`).
 */
export function shouldMailFarmItem(item: Item, opts: MailFarmFilterOpts = {}): boolean {
  const def = itemDef(item);
  if (!def) return false;
  if (item.def === TOKEN_ITEM_ID || item.def === TOWN_PORTAL_ID) return false;
  if (def.kind === 'potion' || def.kind === 'elixir' || def.kind === 'book' || def.kind === 'horse' || def.kind === 'token' || def.kind === 'portal') {
    return false;
  }
  const q = item.q ?? QUALITY.normal;
  if (q === QUALITY.gold || q === QUALITY.platinum || def.gold) return true;
  if (opts.sendDaTauAccessories !== false && isDaTauAccessory(item)) return true;
  if (q === QUALITY.magic) {
    if (opts.autoUseItemFilter && opts.autoItemFilter) {
      if (evaluateItem(item, opts.autoItemFilter)) return true;
    } else if (evaluateItem(item, PRESET_VALUABLE_DEFAULT)) {
      return true;
    }
    if (botTradeReasons(item).length > 0) return true;
  }
  return false;
}
