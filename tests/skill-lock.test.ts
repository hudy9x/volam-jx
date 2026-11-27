import assert from 'node:assert/strict';
import test from 'node:test';
import { MapSchema } from '@colyseus/schema';
import { attrOf, getSkill, MAPS, passiveBag, registerNav, SkillEngine, type EnginePort } from '../packages/shared/src/index.js';
import { Actor } from '../apps/server/src/net/schema.js';
import { World } from '../apps/server/src/world/World.js';
import { makeSim } from '../apps/server/src/world/entity.js';
import { effectiveSkills, refreshStats, toggleSkillLock, unlockSkills } from '../apps/server/src/world/progress.js';
import { commandCast } from '../apps/server/src/world/commands.js';
import { addState } from '../apps/server/src/world/systems/status.js';

function makeWorld(): World {
  const mapId = 140;
  const map = MAPS[mapId];
  registerNav(mapId, {
    kind: 'grid',
    columns: 64,
    rows: 64,
    cellSize: { width: map.raw.size.width / 64, height: map.raw.size.height / 64 },
    blockedBase64: Buffer.alloc(512).toString('base64'),
  });
  const w = new World(mapId, new MapSchema<Actor>(), {
    transfer() {}, notify() {}, log() {}, announce() {}, progress() {}, skills() {}, inventory() {},
  });
  w.rules.safe = false;
  return w;
}

function makeHuashanSim(w: World) {
  const a = new Actor();
  Object.assign(a, {
    id: 'p1', kind: 'player', name: 'HoaSon', x: 500, y: 500, dir: 0, anim: 'idle',
    hp: 5000, maxHp: 5000, mp: 2000, maxMp: 2000, faction: 'huashan', camp: 'balance',
    level: 150, series: 'thuy', mounted: false,
  });
  const sim = makeSim('p1', 'player', a, 'thuy');
  sim.hp = 5000;
  sim.mp = 2000;
  sim.progress = {
    series: 'thuy',
    prog: { level: 150, exp: 0, potentialPoints: 0, skillPoints: 0, added: { str: 0, dex: 0, vit: 0, eng: 0 } },
    skillExp: new Map(),
  };
  sim.lockedSkills = new Set();
  unlockSkills(sim);
  sim.skills.set(1349, 20); // Kiếm Tông Tổng Quyết (trừ manareplenish_v -10000)
  sim.skills.set(1364, 20); // Đoạt Mệnh Liên Hoàn Tam Tiên Kiếm (buff -10000)
  sim.skills.set(1365, 20); // Tử Hà Kiếm Khí (rescue 1366)
  w.sims.set(sim.id, sim);
  refreshStats(sim);
  return sim;
}

test('toggleSkillLock disables passive mana drain (1349) and restores it on unlock', () => {
  const w = makeWorld();
  const sim = makeHuashanSim(w);

  assert.equal(attrOf(passiveBag(effectiveSkills(sim), -1), 'manareplenish_v'), -10000);

  assert.equal(toggleSkillLock(w, sim, 1349), true);
  assert.equal(sim.lockedSkills?.has(1349), true);
  assert.equal(effectiveSkills(sim).has(1349), false);
  assert.equal(attrOf(passiveBag(effectiveSkills(sim), -1), 'manareplenish_v'), 0);

  assert.equal(toggleSkillLock(w, sim, 1349), true);
  assert.equal(sim.lockedSkills?.has(1349), false);
  assert.equal(attrOf(passiveBag(effectiveSkills(sim), -1), 'manareplenish_v'), -10000);
});

test('locking active buff (1364) removes active state immediately and blocks commandCast', () => {
  const w = makeWorld();
  const sim = makeHuashanSim(w);

  addState(w, sim, { skill: 1364, kind: 'buff', ms: 60_000, by: sim.id, level: 20 });
  assert.equal(sim.states.has(1364), true);

  assert.equal(toggleSkillLock(w, sim, 1364), true);
  assert.equal(sim.states.has(1364), false);

  sim.pending = undefined;
  commandCast(w, sim, 1364, undefined, 500, 500);
  assert.equal(sim.pending, undefined);
});

test('SkillEngine ignores locked passive trigger (1365) and cannot lock BASIC_SKILL (1)', () => {
  const w = makeWorld();
  const sim = makeHuashanSim(w);
  assert.equal(toggleSkillLock(w, sim, 1), false);

  const casts: number[] = [];
  const port: EnginePort = {
    now: () => 1000,
    random: () => 0,
    combatants: () => [sim],
    get: id => (id === sim.id ? sim : undefined),
    hostile: () => false,
    friendly: () => true,
    stats: () => sim.stats!,
    damage: () => {},
    heal: () => {},
    addState: () => {},
    removeState: () => {},
    emit: ev => { if (ev.t === 'cast') casts.push(ev.skill); },
  };
  const engine = new SkillEngine(port);
  sim.hp = 100; // < 25% of 5000

  toggleSkillLock(w, sim, 1365);
  (engine as unknown as { trigger: (c: unknown, k: string, o: unknown) => void }).trigger(sim, 'rescue', sim);
  assert.equal(casts.length, 0);

  toggleSkillLock(w, sim, 1365);
  (engine as unknown as { trigger: (c: unknown, k: string, o: unknown) => void }).trigger(sim, 'rescue', sim);
  assert.deepEqual(casts, [1366]);
  assert.ok(getSkill(1366));
});
