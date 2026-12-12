// Bãi luyện công for auto-play (USER 2026-11-13: "tự động chọn bản đồ như jx-web-main"). jx-web-main's rule (systems/
// activities-and-stash-06.js Ue / Wo): the training zone is the last one whose lowest monster level is ≤ the character's
// level, and it changes on level up. Its zone table does not fit the monster levels of this game's spawn files (e.g. map 56
// "60–70" holds level 39–50 monsters here), so the candidates come from the spawn files (non-boss monster levels).
import { isNoAutoReturnMap } from '../activities/phonglangdo.js';
import { MAPS } from './index.js';
import { spawnsOf } from './spawns.js';

export interface TrainingMap { mapId: number; name: string; lo: number; hi: number }

/** Khoảng chênh cấp mục tiêu khi Auto tự chọn bãi luyện công: quái thấp hơn nhân vật 5–10 cấp. */
export const TRAINING_LEVEL_GAP_MIN = 5;
export const TRAINING_LEVEL_GAP_MAX = 10;

const mapMidLevel = (t: TrainingMap): number => (t.lo + t.hi) / 2;
const compareMapOrder = (a: TrainingMap, b: TrainingMap): number =>
  (a.hi - a.lo) - (b.hi - b.lo) || a.mapId - b.mapId;

/** Maps with monsters, outside towns, with their non-boss level range (from the spawn files; server side). */
export function trainingMaps(available: (mapId: number) => boolean = () => true): TrainingMap[] {
  const out: TrainingMap[] = [];
  for (const m of Object.values(MAPS)) {
    if (m.enabled === false || m.safe || isNoAutoReturnMap(m.id) || !available(m.id)) continue;
    const file = spawnsOf(m.id);
    const levels = (file?.zones ?? []).filter(z => !z.boss).flatMap(z => z.monsters.map(([, lv]) => lv));
    if (levels.length < 3) continue;
    out.push({ mapId: m.id, name: m.name, lo: Math.min(...levels), hi: Math.max(...levels) });
  }
  return out.sort((a, b) => a.lo - b.lo || a.hi - b.hi || a.mapId - b.mapId);
}

/**
 * Tất cả bản đồ luyện công phù hợp cùng tầng với `level`: ưu tiên các map có cấp trung bình quái
 * thấp hơn `level` ít nhất `TRAINING_LEVEL_GAP_MIN` (5–10 cấp); khi chưa có map nào đủ thấp (cấp 1–9),
 * phân tán qua các map có cấp trung bình thấp nhất (`<= minMid + 2`).
 */
export function trainingMapsForLevel(list: TrainingMap[], level: number): TrainingMap[] {
  if (!list.length) return [];
  const fit = list.filter(t => mapMidLevel(t) <= level - TRAINING_LEVEL_GAP_MIN);
  if (!fit.length) {
    const minMid = Math.min(...list.map(mapMidLevel));
    return list
      .filter(t => mapMidLevel(t) <= minMid + 2)
      .sort((a, b) => mapMidLevel(a) - mapMidLevel(b) || compareMapOrder(a, b));
  }
  const top = Math.max(...fit.map(mapMidLevel));
  return fit
    .filter(t => mapMidLevel(t) >= top - 2)
    .sort(compareMapOrder);
}

/**
 * The map to train on at `level`: among maps whose average monster level is at least `TRAINING_LEVEL_GAP_MIN` (5)
 * below `level`, pick the highest average level (then narrower range, then lower id); below every map, the easiest one.
 */
export function bestTrainingMap(list: TrainingMap[], level: number): TrainingMap | undefined {
  if (!list.length) return undefined;
  const fit = list.filter(t => mapMidLevel(t) <= level - TRAINING_LEVEL_GAP_MIN);
  if (!fit.length) {
    return [...list].sort((a, b) => mapMidLevel(a) - mapMidLevel(b) || compareMapOrder(a, b))[0];
  }
  const top = Math.max(...fit.map(mapMidLevel));
  return fit.filter(t => mapMidLevel(t) === top).sort(compareMapOrder)[0];
}
