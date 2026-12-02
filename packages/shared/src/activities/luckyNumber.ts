export const LUCKY_DRAW_HOUR = 16;
export const LUCKY_DRAW_MINUTE = 45;
export const LUCKY_RESULT_COUNT = 10;
export const LUCKY_MAX_PICKS = 6;
export const LUCKY_BET_MONEY = 10_000;

/** Thưởng theo số lượng con số trùng khớp (1..6). */
export const LUCKY_REWARD_MONEY: Record<number, number> = {
  0: 0,
  1: 20_000,
  2: 80_000,
  3: 350_000,
  4: 1_500_000,
  5: 6_000_000,
  6: 25_000_000,
};

export const LUCKY_REWARD_EXP: Record<number, number> = {
  0: 0,
  1: 50_000,
  2: 150_000,
  3: 500_000,
  4: 1_500_000,
  5: 4_000_000,
  6: 10_000_000,
};

/** Quay ngẫu nhiên 10 số khác nhau trong [0..99]. */
export function drawLuckyNumbers(rng: () => number = Math.random): number[] {
  const pool = Array.from({ length: 100 }, (_, i) => i);
  const out: number[] = [];
  for (let i = 0; i < LUCKY_RESULT_COUNT; i++) {
    const idx = Math.floor(rng() * pool.length);
    out.push(pool.splice(idx, 1)[0]);
  }
  return out.sort((a, b) => a - b);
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
