// Monster numbers by level. The original computes them per monster with a level script (npcs.txt LevelScript →
// script/npclevelscript/*.lua; docs/combat-formulas.md §8). The most common one, standard.lua, is a broken line per
// 10 levels: y = b + k × (L − (first level of the segment − 1)), with multipliers from level 30. Every monster uses it
// for now (the other 50 scripts and per-monster resists: GP10). Docs: docs/formulas/level.md, damage.md.

/**
 * EXP thực nhận mỗi con quái thường theo từng tầng 10 cấp, khớp volam-3005 (NPCEXP × ExpRate=10):
 * 1..10 (0x) → 91..100 (9x). Từ cấp 101+ bắt đầu ở 24.000 (10x) và tăng +2.500 mỗi 10 cấp.
 */
const TIER_EXP: readonly number[] = [
  1500, 3000, 5000, 7500, 10000, 12500, 15000, 17500, 20000, 22500,
];
const HIGH_TIER_BASE_EXP = 24000;
const HIGH_TIER_STEP_EXP = 2500;

/**
 * Exp a monster of `level` gives (whole kill, before sharing and the level gap).
 * Matches volam-3005 (NPCEXP × 10) for levels 1..100 and scales +2,500 per 10 levels from 101+.
 * Bosses: × `bossMul`.
 */
export function monsterExp(level: number, bossMul = 1): number {
  const L = Math.max(1, Math.floor(level));
  const tier = Math.floor((L - 1) / 10);
  const exp = L <= 100
    ? TIER_EXP[tier]!
    : HIGH_TIER_BASE_EXP + Math.floor((L - 101) / 10) * HIGH_TIER_STEP_EXP;
  return Math.round(exp * bossMul);
}

/** standard.lua columns per 10-level segment (DATA): [first level, Sinh lực b, k, Chính xác b, k, Né b, k, damage b, k]. */
const CURVE: [number, number, number, number, number, number, number, number, number][] = [
  [1, 12, 3, 10, 3, 10, 0, 3, 0.3], [11, 122, 8, 50, 4, 50, 3, 8, 0.3], [21, 270, 30, 100, 5, 100, 5, 13, 0.4],
  [31, 900, 35, 250, 5, 150, 5, 20, 0.5], [41, 1450, 60, 400, 5, 200, 5, 29, 0.5], [51, 2100, 48, 500, 5, 300, 5, 39, 0.6],
  [61, 2950, 54, 600, 5, 400, 5, 50, 0.7], [71, 3500, 58, 700, 5, 500, 5, 65, 0.8], [81, 5050, 11, 800, 5, 600, 5, 85, 0.9],
  [91, 6450, 11, 900, 5, 800, 10, 112, 1],
];
/** standard.lua from level 30: Sinh lực × 5, Chính xác × 1.2, Né × 1.1 (DATA). */
const CURVE_BOOST_FROM = 30;
const BOOST = { life: 5, ar: 1.2, def: 1.1 };

export interface MonsterCurve { life: number; ar: number; def: number; damage: number }

/** Sinh lực, Chính xác, Né tránh and damage (min = max) of an ordinary monster of `level` (standard.lua). */
export function monsterCurve(level: number): MonsterCurve {
  const L = Math.max(1, Math.floor(level));
  const [first, lb, lk, ab, ak, db, dk, mb, mk] = CURVE.filter(([from]) => L >= from).pop()!;
  const x = L - (first - 1);
  const boost = L >= CURVE_BOOST_FROM;
  return {
    life: Math.round((lb + lk * x) * (boost ? BOOST.life : 1)),
    ar: Math.round((ab + ak * x) * (boost ? BOOST.ar : 1)),
    def: Math.round((db + dk * x) * (boost ? BOOST.def : 1)),
    damage: Math.max(1, Math.round(mb + mk * x)),
  };
}
