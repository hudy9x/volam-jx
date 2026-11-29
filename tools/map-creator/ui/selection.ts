import type { Project, WorldObject } from '../model.js';

export function objectBounds(p: Project, o: WorldObject) {
  const a = p.assets.find(a => a.id === o.asset)!;
  const left = o.x - o.anchorX * o.scale, top = o.y - o.anchorY * o.scale;
  return { left, top, right: left + a.width * o.scale, bottom: top + a.height * o.scale };
}

/** Clamp a whole group's translation once so spacing is preserved at map edges. */
export function groupDelta(p: Pick<Project, 'width' | 'height'>, objects: { x: number; y: number }[], dx: number, dy: number) {
  if (!objects.length) return { dx: 0, dy: 0 };
  return {
    dx: Math.max(-Math.min(...objects.map(o => o.x)), Math.min(p.width - 1 - Math.max(...objects.map(o => o.x)), Math.round(dx))),
    dy: Math.max(-Math.min(...objects.map(o => o.y)), Math.min(p.height - 1 - Math.max(...objects.map(o => o.y)), Math.round(dy))),
  };
}

export function duplicateGroup(p: Project, ids: Set<string>, copies: number): string[] {
  if (!Number.isInteger(copies) || copies < 1 || copies > 100) throw Error('Số bản sao từ 1–100.');
  const originals = p.objects.filter(o => ids.has(o.id));
  if (!originals.length) return [];
  if (p.objects.length + originals.length * copies > 5000) throw Error('Tổng vật thể sau nhân bản vượt 5000.');
  const added: WorldObject[] = [];
  for (let n = 1; n <= copies; n++) {
    const { dx, dy } = groupDelta(p, originals, 32 * n, 16 * n);
    for (const original of originals) {
      const o = structuredClone(original); o.id = crypto.randomUUID(); o.x += dx; o.y += dy; added.push(o);
    }
  }
  p.objects.push(...added);
  return added.map(o => o.id);
}
