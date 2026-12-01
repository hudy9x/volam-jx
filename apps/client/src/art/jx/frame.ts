/** Sprite row for one of our 8 facings (0 = south, clockwise: SW, W, NW, N, NE, E, SE). */
export function spriteRow(dir: number, dirs: number): number {
  if (dirs >= 8) return Math.round((dir * dirs) / 8) % dirs;
  return Math.floor((dir * dirs) / 8);
}

/**
 * Resolve `(row, col)` frame key in the sliced Phaser texture for a paper-doll layer.
 * Some `char/*` SPRs (Kim Ô weapons, Vũ Hồn weapons, 3 horse sheets) have `directions = 1` in the source header
 * while packing all 8 directions sequentially into `perDir = 8 * realPerDir` frames; unpack them per direction.
 */
export function resolveLayerFrame(
  key: string,
  meta: readonly number[],
  dir: number,
  frame: number,
  bodyFrames: number,
): { row: number; col: number } {
  const perDir = meta[4];
  const dirs = meta[5];
  if (key.startsWith('char/') && dirs === 1 && perDir >= 16 && perDir % 8 === 0) {
    const realPerDir = perDir / 8;
    const realRow = spriteRow(dir, 8);
    const f = realPerDir === bodyFrames ? frame : Math.min(realPerDir - 1, Math.floor((frame * realPerDir) / bodyFrames));
    return { row: 0, col: realRow * realPerDir + f };
  }
  const col = perDir === bodyFrames ? frame : Math.min(perDir - 1, Math.floor((frame * perDir) / bodyFrames));
  return { row: spriteRow(dir, dirs), col };
}
