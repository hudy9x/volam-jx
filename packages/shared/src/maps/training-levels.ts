import { SPAWN_LEVEL_BANDS } from './spawn-levels.gen.js';

/** Cấp độ quái chuẩn gốc VLTK 1 (thang 10–100) cho các bãi luyện công + hang động.
 * Phượng Tường (1) là thành thị nên nằm ngoài danh sách này.
 */
export const TRAINING_STAGES: readonly { band: [number, number]; maps: readonly number[] }[] = [
  { band: [10, 19], maps: [2, 3, 19] },
  { band: [20, 29], maps: [21, 70, 4] },
  { band: [30, 39], maps: [90, 92, 43, 167, 5, 22, 24] },
  { band: [40, 49], maps: [41, 122, 14, 74, 195, 23, 6] },
  { band: [50, 59], maps: [125, 163, 26, 27, 179, 193, 68] },
  { band: [60, 69], maps: [9, 56, 28, 38, 7] },
  { band: [70, 79], maps: [319, 123, 39, 50, 40] },
  { band: [80, 89], maps: [224, 320] },
  { band: [90, 100], maps: [321, 322, 225, 226, 227, 75, 124, 93, 336, 340, 341, 342] },
];

export const TRAINING_BANDS = new Map(TRAINING_STAGES.flatMap(s => s.maps.map(id => [id, s.band] as const)));

/** Configured monster levels shown in the map picker; legacy Dược Vương Cốc keeps its existing spawn range. */
export function mapLevelBand(id: number): [number, number] | undefined {
  return TRAINING_BANDS.get(id) ?? (id === 140 ? [3, 7] : SPAWN_LEVEL_BANDS[id]);
}
