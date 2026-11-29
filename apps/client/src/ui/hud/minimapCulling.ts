/** True if world point (x, y) falls inside the current minimap window plus margin (in world px). */
export function isPointInMinimapWindow(
  x: number,
  y: number,
  wx: number,
  wy: number,
  vw: number,
  vh: number,
  margin: number,
): boolean {
  return x >= wx - margin && x <= wx + vw + margin && y >= wy - margin && y <= wy + vh + margin;
}
