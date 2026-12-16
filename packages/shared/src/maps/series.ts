import { ELEMENT_NAMES, type Element } from '../characters/factions.js';
import mapSeriesRaw from './map-series.json' with { type: 'json' };

/** Tỉ lệ 5 hệ trên bản đồ theo thứ tự [Kim, Mộc, Thủy, Hỏa, Thổ], dạng thập phân (vd 0.2, 0.6). */
export type MapSeriesRates = readonly [number, number, number, number, number];

export const MAP_SERIES_ORDER: readonly Element[] = ['kim', 'moc', 'thuy', 'hoa', 'tho'];

export const BALANCED_MAP_SERIES: MapSeriesRates = [0.2, 0.2, 0.2, 0.2, 0.2];

export type MapSeriesFilter = 'all' | 'balanced' | 'elemental' | Element;

export interface FormattedMapSeriesRate {
  element: Element;
  label: string;
  rate: number;
  text: string;
}

const rawEntries = Object.entries(mapSeriesRaw as unknown as Record<string, MapSeriesRates>).map(([id, rates]) => [Number(id), rates] as const);

/** Bản đồ thuộc nhóm ngũ hành đặc thù (khác phân bổ đều 0.2 cho 5 hệ). */
export const MAP_SERIES_RATES: Readonly<Record<number, MapSeriesRates>> = Object.fromEntries(rawEntries);

export function mapSeriesRates(mapId: number): MapSeriesRates {
  return MAP_SERIES_RATES[mapId] ?? BALANCED_MAP_SERIES;
}

export function isElementalMap(mapId: number): boolean {
  return Object.prototype.hasOwnProperty.call(MAP_SERIES_RATES, mapId);
}

export function mapElementRate(mapId: number, el: Element): number {
  const idx = MAP_SERIES_ORDER.indexOf(el);
  return idx >= 0 ? (mapSeriesRates(mapId)[idx] ?? 0) : 0;
}

/** Chọn ngẫu nhiên 1 hệ ngũ hành cho quái dựa trên tỉ lệ của bản đồ. */
export function rollMapElement(mapId: number, rng: () => number = Math.random): Element {
  const rates = mapSeriesRates(mapId);
  let total = 0;
  for (let i = 0; i < rates.length; i++) total += Math.max(0, rates[i]);
  if (total <= 0) return MAP_SERIES_ORDER[Math.floor(rng() * MAP_SERIES_ORDER.length)] ?? 'kim';
  let roll = rng() * total;
  for (let i = 0; i < rates.length; i++) {
    const w = Math.max(0, rates[i]);
    if (w <= 0) continue;
    if (roll < w) return MAP_SERIES_ORDER[i];
    roll -= w;
  }
  return MAP_SERIES_ORDER[rates.findIndex(w => w > 0)] ?? 'kim';
}

export function formatMapSeriesDecimal(rate: number): string {
  return String(Number(rate.toFixed(2)));
}

/**
 * Chuẩn hóa danh sách tỉ lệ ngũ hành để hiển thị trên dialog Xa phu.
 * - Nhóm cân bằng: hiện đủ 5 hệ (Kim 0.2 · Mộc 0.2 ...).
 * - Nhóm ngũ hành: chỉ hiện các hệ > 0, sắp xếp giảm dần theo tỉ lệ.
 */
export function formatMapSeriesRates(mapId: number): FormattedMapSeriesRate[] {
  const rates = mapSeriesRates(mapId);
  const elemental = isElementalMap(mapId);
  const items: FormattedMapSeriesRate[] = [];
  for (let i = 0; i < MAP_SERIES_ORDER.length; i++) {
    const rate = rates[i] ?? 0;
    if (elemental && rate <= 0) continue;
    const element = MAP_SERIES_ORDER[i];
    const label = ELEMENT_NAMES[element];
    items.push({
      element,
      label,
      rate,
      text: `${label} ${formatMapSeriesDecimal(rate)}`,
    });
  }
  if (elemental) {
    items.sort((a, b) => b.rate - a.rate || MAP_SERIES_ORDER.indexOf(a.element) - MAP_SERIES_ORDER.indexOf(b.element));
  }
  return items;
}

export function matchesMapSeriesFilter(mapId: number, filter: MapSeriesFilter, hasCombatMonsters = true): boolean {
  if (filter === 'all') return true;
  if (!hasCombatMonsters) return false;
  if (filter === 'balanced') return !isElementalMap(mapId);
  if (filter === 'elemental') return isElementalMap(mapId);
  return isElementalMap(mapId) && mapElementRate(mapId, filter) > 0;
}
