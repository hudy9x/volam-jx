export type LevelFilterOp = '>' | '<';

/**
 * Kiểm tra một nhân vật có thỏa mãn bộ lọc level (`>` hoặc `<`) hay không.
 * Khi `rawValue` rỗng hoặc không phải số hợp lệ thì không lọc (trả về `true`).
 */
export function matchesLevelFilter(level: number, op: LevelFilterOp, rawValue: string): boolean {
  const trimmed = rawValue.trim();
  if (!trimmed) return true;
  const target = Number(trimmed);
  if (!Number.isFinite(target)) return true;
  return op === '>' ? level > target : level < target;
}
