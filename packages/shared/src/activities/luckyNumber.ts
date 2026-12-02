export const LUCKY_MIN_NUMBER = 0;
export const LUCKY_MAX_NUMBER = 9;
export const LUCKY_PICK_COUNT = 3;
export const LUCKY_RESULT_COUNT = 3;
export const LUCKY_BET_MONEY = 10_000;
export const LUCKY_SPIN_COOLDOWN_MS = 1_200;

export interface LuckyRewardTier {
  hits: 0 | 1 | 2 | 3;
  label: string;
  money: number;
  exp: number;
  shxtPieces: number;
}

/** 3 bậc quà tăng dần theo số lượng con số trùng khớp (1 / 2 / 3 số). */
export const LUCKY_REWARD_TIERS: Record<0 | 1 | 2 | 3, LuckyRewardTier> = {
  0: { hits: 0, label: 'Chưa trúng', money: 0, exp: 0, shxtPieces: 0 },
  1: { hits: 1, label: 'Trúng 1 số', money: 20_000, exp: 50_000, shxtPieces: 0 },
  2: { hits: 2, label: 'Trúng 2 số — Quà lớn', money: 100_000, exp: 250_000, shxtPieces: 2 },
  3: { hits: 3, label: 'Trúng 3 số — Độc Đắc', money: 1_000_000, exp: 2_000_000, shxtPieces: 10 },
};

/** Lấy phần thưởng theo số lượng con số trùng khớp (kẹp trong 0..3). */
export function getLuckyReward(hits: number): LuckyRewardTier {
  const clamped = Math.max(0, Math.min(LUCKY_PICK_COUNT, Math.floor(hits))) as 0 | 1 | 2 | 3;
  return LUCKY_REWARD_TIERS[clamped];
}

/** Lọc số nguyên hợp lệ trong [0..9], loại trùng và giữ tối đa 3 số. */
export function normalizeLuckyPicks(numbers: readonly number[]): number[] {
  const out: number[] = [];
  const seen = new Set<number>();
  for (const raw of numbers) {
    const n = Math.floor(Number(raw));
    if (!Number.isInteger(n) || n < LUCKY_MIN_NUMBER || n > LUCKY_MAX_NUMBER) continue;
    if (seen.has(n)) continue;
    seen.add(n);
    out.push(n);
    if (out.length >= LUCKY_PICK_COUNT) break;
  }
  return out;
}

/** Quay ngẫu nhiên 3 số khác nhau trong [0..9], giữ nguyên thứ tự rút ngẫu nhiên. */
export function drawLuckyNumbers(rng: () => number = Math.random): number[] {
  const pool = Array.from({ length: LUCKY_MAX_NUMBER - LUCKY_MIN_NUMBER + 1 }, (_, i) => LUCKY_MIN_NUMBER + i);
  const out: number[] = [];
  for (let i = 0; i < LUCKY_RESULT_COUNT; i++) {
    const idx = Math.floor(rng() * pool.length);
    out.push(pool.splice(idx, 1)[0]);
  }
  return out;
}

/** Đếm số lượng số người chơi chọn trùng với kết quả quay. */
export function countLuckyMatches(picks: readonly number[], results: readonly number[]): number {
  const resSet = new Set(results);
  let matches = 0;
  for (const n of new Set(picks)) {
    if (resSet.has(n)) matches++;
  }
  return matches;
}
