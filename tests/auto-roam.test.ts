import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_ROAM_ARRIVE_DIST,
  AUTO_ROAM_MOVE_GAP_MS,
  AUTO_ROAM_STALL_MS,
  AUTO_ROAM_STEP,
  AutoPlay,
  DEFAULT_AUTO,
  MAPS,
  isoDistance,
  type AutoActor,
  type AutoHost,
} from '../packages/shared/src/index.js';

function makeRig(opts: { mapId?: number; horse?: string; mounted?: boolean; x?: number; y?: number } = {}) {
  const moves: { x: number; y: number; at: number }[] = [];
  const mounts: boolean[] = [];
  const casts: { skill: number; targetId?: string }[] = [];
  let actors: AutoActor[] = [];
  let now = 0;

  const self: AutoActor = {
    id: 'self',
    x: opts.x ?? 5000,
    y: opts.y ?? 3000,
    isSelf: true,
    state: {
      kind: 'player',
      level: 90,
      hp: 1000,
      maxHp: 1000,
      mp: 1000,
      maxMp: 1000,
      boss: 0,
      sprite: '',
      horse: opts.horse ?? '',
      mounted: opts.mounted ?? false,
    },
  };

  const host: AutoHost = {
    learnedSkills: () => [1],
    aura: () => {},
    self: () => self,
    actors: () => actors,
    safe: () => false,
    skillAt: slot => (slot === 'left' ? 1 : null),
    usable: () => true,
    ready: () => true,
    cost: () => 0,
    range: () => 120,
    melee: () => true,
    cast: (skill, target) => { casts.push({ skill, targetId: target?.id }); },
    move: (x, y) => { moves.push({ x, y, at: now }); },
    mount: on => { mounts.push(on); self.state.mounted = on; },
    bag: () => [],
    money: () => 100000,
    use: () => {},
    sell: () => {},
    buy: () => {},
    wearable: () => false,
    drops: () => [],
    pickup: () => {},
    train: () => {},
    goTown: () => {},
    respawn: () => {},
    mapId: opts.mapId !== undefined ? () => opts.mapId! : undefined,
    notice: () => {},
    stop: () => {},
  };

  const auto = new AutoPlay(host);
  auto.start();
  const baseOpts = {
    ...DEFAULT_AUTO,
    autoBuff: false,
    autoCurse: false,
    autoBuyPotion: false,
    autoJunk: false,
    autoHp: 0,
    autoMp: 0,
    autoSeek: true,
  };

  return {
    self,
    auto,
    baseOpts,
    moves,
    mounts,
    casts,
    setActors(list: AutoActor[]) { actors = list; },
    tick(t: number, override = baseOpts) {
      now = t;
      auto.update(t, override);
    },
  };
}

test('auto-roam moves toward a distant waypoint and auto-mounts when no enemies are visible', () => {
  const r = makeRig({ horse: 'horse-1', mounted: false });
  r.tick(1000);
  assert.equal(r.moves.length, 1);
  assert.deepEqual(r.mounts, [true]);
  const dist = isoDistance(r.self.x, r.self.y, r.moves[0].x, r.moves[0].y);
  assert.ok(Math.abs(dist - AUTO_ROAM_STEP) <= 5, `expected ~${AUTO_ROAM_STEP}, got ${dist}`);
});

test('does not roam when autoSeek is false or when both autoMonster and autoPk are off', () => {
  const r1 = makeRig();
  for (let t = 1000; t <= 10000; t += 1000) {
    r1.tick(t, { ...r1.baseOpts, autoSeek: false, autoReturn: true });
  }
  assert.equal(r1.moves.length, 0);

  const r2 = makeRig();
  for (let t = 1000; t <= 10000; t += 1000) {
    r2.tick(t, { ...r2.baseOpts, autoSeek: true, autoMonster: false, autoPk: false });
  }
  assert.equal(r2.moves.length, 0);
});

test('rate limit: 50ms ticks over 10 seconds emit <= 10 move commands (well under 30 msg/s)', () => {
  const r = makeRig();
  for (let t = 1000; t <= 11000; t += 50) {
    r.tick(t);
    // Simulate arriving immediately on each move to stress-test the throttle.
    if (r.moves.length > 0) {
      const last = r.moves[r.moves.length - 1];
      r.self.x = last.x;
      r.self.y = last.y;
    }
  }
  assert.ok(r.moves.length >= 5 && r.moves.length <= 11, `expected 5..11 moves in 10s, got ${r.moves.length}`);
  for (let i = 1; i < r.moves.length; i++) {
    assert.ok(r.moves[i].at - r.moves[i - 1].at >= AUTO_ROAM_MOVE_GAP_MS);
  }
});

test('arrival triggers the next leg in a continuous forward drift', () => {
  const r = makeRig();
  r.tick(1000);
  assert.equal(r.moves.length, 1);
  const first = r.moves[0];

  // Move self within AUTO_ROAM_ARRIVE_DIST of the first waypoint, before gap expires.
  r.self.x = first.x - Math.floor(AUTO_ROAM_ARRIVE_DIST / 2);
  r.self.y = first.y;
  r.tick(1500);
  assert.equal(r.moves.length, 1, 'should respect AUTO_ROAM_MOVE_GAP_MS');

  r.tick(1000 + AUTO_ROAM_MOVE_GAP_MS);
  assert.equal(r.moves.length, 2, 'should issue next leg after gap once arrived');
});

test('stalling at a wall triggers a sharp turn (> 90 degrees)', () => {
  const r = makeRig();
  r.tick(1000);
  assert.equal(r.moves.length, 1);
  const m1 = r.moves[0];
  const h1 = Math.atan2((m1.y - r.self.y) * 2, m1.x - r.self.x);

  // Keep self stationary past AUTO_ROAM_STALL_MS.
  r.tick(1000 + AUTO_ROAM_STALL_MS - 100);
  assert.equal(r.moves.length, 1);

  r.tick(1000 + AUTO_ROAM_STALL_MS + 100);
  assert.equal(r.moves.length, 2);
  const m2 = r.moves[1];
  const h2 = Math.atan2((m2.y - r.self.y) * 2, m2.x - r.self.x);
  const delta = Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1)));
  assert.ok(delta > Math.PI / 2, `expected sharp turn > 90 deg, got ${(delta * 180 / Math.PI).toFixed(1)} deg`);
});

test('map-bounds clamping steers waypoints inside map limits from corners', () => {
  const mapId = 2; // Hoa Sơn (13312 x 12288)
  const { width, height } = MAPS[mapId].raw.size;
  const r = makeRig({ mapId, x: 50, y: 50 });

  for (let t = 1000; t <= 15000; t += 1000) {
    r.tick(t);
    const last = r.moves[r.moves.length - 1];
    assert.ok(last.x >= 0 && last.x <= width, `x=${last.x} out of [0, ${width}]`);
    assert.ok(last.y >= 0 && last.y <= height, `y=${last.y} out of [0, ${height}]`);
    r.self.x = last.x;
    r.self.y = last.y;
  }
});

test('appearing enemy mid-roam immediately stops roaming and attacks the enemy', () => {
  const r = makeRig();
  r.tick(1000);
  assert.equal(r.moves.length, 1);
  assert.equal(r.casts.length, 0);

  r.setActors([{
    id: 'mob-1',
    x: r.self.x + 80,
    y: r.self.y,
    isSelf: false,
    state: { kind: 'monster', level: 50, hp: 500, maxHp: 500, mp: 0, maxMp: 0, boss: 0, sprite: 'mob' },
  }]);

  r.tick(1200);
  assert.equal(r.moves.length, 1, 'should not send another roam move');
  assert.equal(r.casts.length, 1);
  assert.equal(r.casts[0].targetId, 'mob-1');
});
