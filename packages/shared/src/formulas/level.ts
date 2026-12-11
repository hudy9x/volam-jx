// Levels and experience. Rules and sources: docs/formulas/level.md.
import { LEVEL_EXP } from '../characters/player.gen.js';
import { LEVEL } from './tuning.js';

/**
 * Bảng EXP lên cấp đã giảm nhẹ cho giai đoạn tân thủ -> trung cấp (cấp 1..80):
 * đạt cấp 40 sau ~55–60 phút solo, cấp 70 sau ~5g 14p solo; từ cấp 81 trở lên giữ nguyên LEVEL_EXP gốc.
 */
const EARLY_LEVEL_EXP: readonly number[] = [
  50, 150, 250, 350, 400, 500, 700, 900, 1200, 1400,
  1600, 1800, 2000, 2200, 2400, 2600, 2700, 3100, 3600, 4100,
  4300, 4500, 4700, 5500, 6000, 6500, 7500, 8000, 9000, 10000,
  10500, 11500, 13000, 14500, 16000, 17500, 19500, 21500, 24000, 26500,
  29500, 33000, 36500, 40500, 45500, 50000, 56000, 62000, 69000, 76000,
  84000, 93000, 104000, 116000, 130000, 145000, 161000, 180000, 200000, 221000,
  246000, 275000, 308000, 345000, 387000, 434000, 486000, 540000, 610000, 680000,
  760000, 860000, 970000, 1090000, 1240000, 1400000, 1570000, 1770000, 1990000, 2220000,
];

/** Exp needed to go from `level` to the next (EARLY_LEVEL_EXP for 1–80, then level_exp.txt); Infinity at the max level. */
export const expToNext = (level: number): number =>
  level >= LEVEL.max ? Infinity : (EARLY_LEVEL_EXP[level - 1] ?? LEVEL_EXP[level - 1] ?? Infinity);

/**
 * Exp a player gets from `exp` after the level gap to the monster (SRC KPlayer::AddSelfExp): full within 5 levels,
 * (295 − 19 × gap) / 200 up to 15, then 1; at or above a level-100+ monster: − gap / 200.
 */
export function expAfterGap(exp: number, playerLevel: number, monsterLevel: number): number {
  const gap = Math.abs(playerLevel - monsterLevel);
  let out: number;
  if (playerLevel >= monsterLevel && monsterLevel >= 100) out = exp - (exp * gap) / 200;
  else if (gap <= LEVEL.fullExpGap) out = exp;
  else if (gap <= LEVEL.reducedExpGap) out = (exp * (295 - 19 * gap)) / 200;
  else out = 1;
  return Math.max(1, Math.floor(out * LEVEL.rate));
}

/**
 * Each attacker's part of a monster's exp: exp × damage dealt ÷ the monster's max Sinh lực (SRC KNpcDeathCalcExp).
 * `damage` = what each attacker dealt; result in the same order.
 */
export const expShare = (exp: number, maxLife: number, damage: number): number =>
  maxLife > 0 ? Math.floor((exp * Math.min(damage, maxLife)) / maxLife) : 0;

export interface LevelUp { level: number; exp: number; levels: number }

/** Add `gain` exp: new level / leftover exp and how many levels were gained. */
export function addExp(level: number, exp: number, gain: number): LevelUp {
  let l = level, e = exp + Math.max(0, gain), n = 0;
  while (l < LEVEL.max && e >= expToNext(l)) { e -= expToNext(l); l++; n++; }
  if (l >= LEVEL.max) e = 0;
  return { level: l, exp: e, levels: n };
}
