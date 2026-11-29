import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BURST_UPLOADS_PER_FRAME,
  DEFAULT_UPLOADS_PER_FRAME,
  MAX_PARALLEL_DECODE,
  TextureUploadBudget,
  isFxInView,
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
