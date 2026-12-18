import { appraiseEquip } from './appraisal.js';
import type { AppraisalConfig } from './appraisal-config.js';
import { TOKEN_ITEM_ID, TOWN_PORTAL_ID } from './books.js';
import { itemDef, itemQty, type Bag } from './items.js';
import { sellPrice } from './shops.js';

export type SellAllMode = 'all' | 'star4' | 'star3' | 'star2' | 'star1';

export interface SellAllOption {
  mode: SellAllMode;
  label: string;
  desc: string;
  maxStars?: 1 | 2 | 3 | 4;
}

export const SELL_ALL_OPTIONS: readonly SellAllOption[] = [
  { mode: 'all', label: 'Bán hết toàn bộ', desc: 'Giữ lại Thổ Địa Phù & Lệnh bài GM' },
  { mode: 'star4', label: 'Bán đồ chất lượng ≤ 4 sao', desc: 'Đồ trắng & trang bị xanh từ 1★ đến 4★', maxStars: 4 },
  { mode: 'star3', label: 'Bán đồ chất lượng ≤ 3 sao', desc: 'Đồ trắng & trang bị xanh từ 1★ đến 3★', maxStars: 3 },
  { mode: 'star2', label: 'Bán đồ chất lượng ≤ 2 sao', desc: 'Đồ trắng & trang bị xanh từ 1★ đến 2★', maxStars: 2 },
  { mode: 'star1', label: 'Bán đồ trắng + 1 sao', desc: 'Đồ trắng & trang bị xanh 1★', maxStars: 1 },
];

export interface SellAllSelection {
  indices: number[];
  count: number;
  totalSilver: number;
}

const OPTION_BY_MODE = new Map<SellAllMode, SellAllOption>(SELL_ALL_OPTIONS.map(o => [o.mode, o]));

/**
 * Gom danh sách ô hành trang cần bán theo chế độ `SellAllMode`.
 * Luôn giữ lại Thổ Địa Phù (`TOWN_PORTAL_ID`) và Lệnh bài GM (`TOKEN_ITEM_ID`).
 * Với các chế độ theo sao, chỉ bán trang bị được `appraiseEquip()` chấm `<= maxStars`
 * (đồ trắng mặc định 1 sao; Hoàng Kim/Tím/Bạch Kim là 5 sao; thuốc/bí kíp/ngựa trả `null` nên được giữ lại).
 */
export function collectSellAllIndices(
  bag: Bag,
  mode: SellAllMode,
  cfg?: AppraisalConfig,
): SellAllSelection {
  const opt = OPTION_BY_MODE.get(mode);
  const maxStars = opt?.maxStars;
  const indices: number[] = [];
  let totalSilver = 0;

  for (let i = 0; i < bag.length; i++) {
    const item = bag[i];
    const def = itemDef(item);
    if (!item || !def) continue;
    if (item.def === TOWN_PORTAL_ID || item.def === TOKEN_ITEM_ID) continue;

    if (mode !== 'all') {
      const ap = appraiseEquip(item, cfg);
      if (!ap || maxStars === undefined || ap.stars > maxStars) continue;
    }

    indices.push(i);
    totalSilver += sellPrice(def) * itemQty(item);
  }

  return { indices, count: indices.length, totalSilver };
}
