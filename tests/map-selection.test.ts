import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { blankProject, validateProject } from '../tools/map-creator/model.js';
import { groupDelta, duplicateGroup } from '../tools/map-creator/ui/selection.js';
import { ProjectStore } from '../tools/map-creator/Store.js';

test('group movement clamps as one unit and clone retains spacing and independent colliders', () => {
  const p = blankProject(923451, 'Group'); p.width = 128; p.height = 64;
  p.assets = [{ id: 'a'.repeat(64), name: 'Tree', width: 100, height: 100 }];
  p.objects = [10, 30].map((x, i) => ({ id: String(i), asset: p.assets[0].id, name: 'Tree', x, y: x,
    scale: .05, anchorX: 50, anchorY: 100, depthOffset: 0, collider: { enabled: true, rx: 5, ry: 3, ox: 0, oy: 0 } }));
  assert.deepEqual(groupDelta(p, p.objects, -500, 500), { dx: -10, dy: 33 });
  const originals = structuredClone(p.objects);
  const ids = duplicateGroup(p, new Set(['0', '1']), 3);
  assert.equal(ids.length, 6); assert.equal(new Set(ids).size, 6);
  assert.deepEqual(p.objects.slice(0, 2), originals);
  for (let i = 2; i < p.objects.length; i += 2) {
    assert.equal(p.objects[i + 1].x - p.objects[i].x, 20);
    assert.equal(p.objects[i + 1].y - p.objects[i].y, 20);
    assert.equal(p.objects[i].scale, .05);
  }
  p.objects[2].collider.rx = 99; assert.equal(p.objects[0].collider.rx, 5);
  const before = JSON.stringify(p); assert.throws(() => duplicateGroup(p, new Set(['0']), 101)); assert.equal(JSON.stringify(p), before);
  p.objects = Array.from({ length: 4999 }, (_, i) => ({ ...originals[0], id: String(i) }));
  assert.throws(() => duplicateGroup(p, new Set(['0', '1']), 1), /5000/); assert.equal(p.objects.length, 4999);
});

test('per-image default scale persists with project; older projects remain valid', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'jx-scale-'));
  try {
    const store = new ProjectStore(root); let p = await store.create(923451, 'Scale'); validateProject(p);
    const a = await store.upload(p.id, await sharp({ create: { width: 64, height: 64, channels: 4, background: '#567843' } }).png().toBuffer(), 'Tree');
    a.defaultScale = .05; p.assets.push(a); p = await store.save(p.id, p);
    assert.equal((await store.read(p.id)).assets[0].defaultScale, .05);
    for (const scale of [0, .009, 4.01, NaN, '0.2']) {
      (p.assets[0] as any).defaultScale = scale; assert.throws(() => validateProject(p));
    }
    delete p.assets[0].defaultScale; validateProject(p);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
