import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BITMAP_WEBGL_OPTIONS,
  BURST_UPLOADS_PER_FRAME,
  DEFAULT_UPLOADS_PER_FRAME,
  MAX_PARALLEL_DECODE,
  TextureUploadBudget,
  bitmapOptionsForScene,
  isFxInView,
  patchPhaserSetTextureFilter,
} from '../apps/client/src/game/textureQueue.js';
import {
  CROWD_LOD_HEAVY,
  CROWD_LOD_MEDIUM,
  normalizeCrowdFxMode,
  resolveCrowdLod,
} from '../apps/client/src/game/crowdLod.js';

test('TextureUploadBudget deduplicates, caps parallel decodes, and respects per-frame upload budget', () => {
  let now = 1000;
  const inflight: Array<{ key: string; done: (img: string | null) => void }> = [];
  const budget = new TextureUploadBudget<string>(
    (key, _url, done) => { inflight.push({ key, done }); },
    () => now,
  );

  // Enqueue 10 textures (with 1 duplicate and 1 already-existing)
  assert.equal(budget.enqueue('k0', 'u0', true), false);
  for (let i = 1; i <= 10; i++) {
    assert.equal(budget.enqueue(`k${i}`, `u${i}`, false), true);
  }
  assert.equal(budget.enqueue('k1', 'u1', false), false); // duplicate ignored

  // Only MAX_PARALLEL_DECODE (6) should be in-flight at once
  assert.equal(inflight.length, MAX_PARALLEL_DECODE);

  // Settle all 10 decodes
  while (inflight.length > 0) {
    const job = inflight.shift()!;
    job.done(`img:${job.key}`);
  }
  assert.equal(budget.readyCount, 10);

  // Drain frame 1: capped at DEFAULT_UPLOADS_PER_FRAME (3)
  const uploaded: string[] = [];
  const count1 = budget.drain(DEFAULT_UPLOADS_PER_FRAME, key => uploaded.push(key));
  assert.equal(count1, DEFAULT_UPLOADS_PER_FRAME);
  assert.deepEqual(uploaded, ['k1', 'k2', 'k3']);
  assert.equal(budget.readyCount, 7);

  // Enqueue 20 more so readyCount > 20 -> burst budget (4) kicks in
  for (let i = 11; i <= 30; i++) budget.enqueue(`k${i}`, `u${i}`, false);
  while (inflight.length > 0) {
    const job = inflight.shift()!;
    job.done(`img:${job.key}`);
  }
  assert.equal(budget.readyCount, 27);
  const countBurst = budget.drain(DEFAULT_UPLOADS_PER_FRAME, key => uploaded.push(key));
  assert.equal(countBurst, BURST_UPLOADS_PER_FRAME);

  // Failed decode obeys retry cooldown (5000 ms)
  assert.equal(budget.enqueue('fail1', 'uf1', false), true);
  const failJob = inflight.pop()!;
  assert.equal(failJob.key, 'fail1');
  failJob.done(null);
  assert.equal(budget.enqueue('fail1', 'uf1', false), false); // within cooldown
  now += 6000;
  assert.equal(budget.enqueue('fail1', 'uf1', false), true); // after cooldown
});

test('isFxInView culls effects outside camera worldView + margin', () => {
  const view = { x: 1000, y: 1000, right: 2280, bottom: 1800 };
  assert.equal(isFxInView(1500, 1400, view, 160), true);
  assert.equal(isFxInView(850, 1400, view, 160), true);   // within 160px margin
  assert.equal(isFxInView(800, 1400, view, 160), false);  // outside left
  assert.equal(isFxInView(2500, 1400, view, 160), false); // outside right
  assert.equal(isFxInView(1500, 2000, view, 160), false); // outside bottom
  assert.equal(isFxInView(9999, 9999, undefined, 160), true);
});

test('crowdLod resolves auto/full/minimal tiers accurately', () => {
  assert.equal(normalizeCrowdFxMode('full'), 'full');
  assert.equal(normalizeCrowdFxMode('minimal'), 'minimal');
  assert.equal(normalizeCrowdFxMode('invalid'), 'auto');

  const low = resolveCrowdLod('auto', CROWD_LOD_MEDIUM);
  assert.equal(low.level, 0);
  assert.equal(low.hideOtherShadow, false);
  assert.equal(low.hideOtherDecor, false);

  const med = resolveCrowdLod('auto', CROWD_LOD_MEDIUM + 1);
  assert.equal(med.level, 1);
  assert.equal(med.hideOtherShadow, true);
  assert.equal(med.hideOtherDecor, true);
  assert.equal(med.hideOtherMantle, false);
  assert.equal(med.skipFarOtherOneShot, true);

  const high = resolveCrowdLod('auto', CROWD_LOD_HEAVY + 1);
  assert.equal(high.level, 2);
  assert.equal(high.hideOtherMantle, true);
  assert.equal(high.hideOtherFxAll, false);

  const full = resolveCrowdLod('full', 100);
  assert.equal(full.level, 0);
  assert.equal(full.hideOtherShadow, false);

  const min = resolveCrowdLod('minimal', 1);
  assert.equal(min.level, 2);
  assert.equal(min.hideOtherFxAll, true);
  assert.equal(min.maxOtherFlyingFx, 0);
});

test('TextureUploadBudget.drain enforces timeBudgetMs and clear() closes bitmaps', () => {
  let perfNow = 0;
  const inflight: Array<{ key: string; done: (img: { close: () => void } | null) => void }> = [];
  const closed: string[] = [];
  const budget = new TextureUploadBudget<{ close: () => void }>(
    (key, _url, done) => { inflight.push({ key, done }); },
    () => 1000,
    MAX_PARALLEL_DECODE,
    () => perfNow,
  );

  for (let i = 1; i <= 5; i++) budget.enqueue(`t${i}`, `u${i}`, false);
  while (inflight.length > 0) {
    const job = inflight.shift()!;
    job.done({ close: () => closed.push(job.key) });
  }
  assert.equal(budget.readyCount, 5);

  // When 1st upload takes 5 ms (> budget 4 ms), drain stops after 1st upload
  const uploaded: string[] = [];
  const n1 = budget.drain(DEFAULT_UPLOADS_PER_FRAME, key => {
    uploaded.push(key);
    perfNow += 5;
  }, 4);
  assert.equal(n1, 1);
  assert.deepEqual(uploaded, ['t1']);
  assert.equal(budget.readyCount, 4);

  // When each upload takes 1 ms, drain uploads up to DEFAULT_UPLOADS_PER_FRAME (3)
  const n2 = budget.drain(DEFAULT_UPLOADS_PER_FRAME, key => {
    uploaded.push(key);
    perfNow += 1;
  }, 4);
  assert.equal(n2, 3);
  assert.deepEqual(uploaded, ['t1', 't2', 't3', 't4']);
  assert.equal(budget.readyCount, 1);

  // clear() closes remaining queued ImageBitmaps
  budget.clear();
  assert.equal(budget.readyCount, 0);
  assert.deepEqual(closed, ['t5']);
});

test('patchPhaserSetTextureFilter updates texParameteri without calling texture.update()', () => {
  const texParams: Array<[number, number, number]> = [];
  const bound: Array<[unknown, number]> = [];
  const prevTex = { id: 'prev' };
  const targetTex = {
    id: 'target',
    minFilter: 0x2601,
    magFilter: 0x2601,
    update() { throw new Error('must not re-upload pixels via texture.update()'); },
  };
  const renderer = {
    gl: {
      TEXTURE_2D: 0x0de1,
      TEXTURE_MIN_FILTER: 0x2801,
      TEXTURE_MAG_FILTER: 0x2800,
      LINEAR: 0x2601,
      NEAREST: 0x2600,
      texParameteri: (t: number, p: number, v: number) => texParams.push([t, p, v]),
    },
    glTextureUnits: {
      units: [prevTex],
      bind: (tex: unknown, unit: number) => bound.push([tex, unit]),
    },
    setTextureFilter() { throw new Error('original setTextureFilter should be replaced'); },
  };

  assert.equal(patchPhaserSetTextureFilter(renderer), true);
  assert.equal(patchPhaserSetTextureFilter(renderer), false); // idempotent

  (renderer.setTextureFilter as unknown as (t: unknown, f: number) => void)(targetTex, 1);
  assert.equal(targetTex.minFilter, 0x2600);
  assert.equal(targetTex.magFilter, 0x2600);
  assert.deepEqual(texParams, [
    [0x0de1, 0x2801, 0x2600],
    [0x0de1, 0x2800, 0x2600],
  ]);
  assert.deepEqual(bound, [
    [targetTex, 0],
    [prevTex, 0],
  ]);
});

test('bitmapOptionsForScene enables flipY and premultiplyAlpha only for WebGL scenes', () => {
  assert.deepEqual(bitmapOptionsForScene({ game: { renderer: { gl: {} } } }), BITMAP_WEBGL_OPTIONS);
  assert.deepEqual(BITMAP_WEBGL_OPTIONS, { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' });
  assert.equal(bitmapOptionsForScene({ game: { renderer: {} } }), undefined);
  assert.equal(bitmapOptionsForScene(undefined), undefined);
});
