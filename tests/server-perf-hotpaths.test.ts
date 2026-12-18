import test from 'node:test';
import assert from 'node:assert/strict';
import { StateView } from '@colyseus/schema';
import {
  SkillEngine,
  applyInventoryDelta,
  monsterCombat,
  getSkill,
  type Combatant,
  type EnginePort,
  type InventoryMsg,
} from '../packages/shared/src/index.js';
import { Actor, Ground, MapState } from '../apps/server/src/net/schema.js';
import { AOI_STAGGER_BUCKETS, AoiManager } from '../apps/server/src/world/systems/aoi.js';
import type { Sim } from '../apps/server/src/world/entity.js';
import { MONSTER_SLEEP_RADIUS, PlayerSpatialGrid, canMonsterSleep, captureBagKeys, diffBagDelta, type World } from '../apps/server/src/world/World.js';

function makeCombatant(id: string, kind: 'player' | 'monster', x: number, y: number): Combatant {
  return {
    id,
    kind,
    a: { x, y, dir: 0, mounted: false, maxHp: 5000, boss: 0 },
    hp: 5000,
    dead: false,
    element: 'metal',
    mp: 5000,
    baseDamage: [10, 20],
    weaponType: 0,
    skills: new Map([[1, 1]]),
    cooldowns: new Map(),
  };
}

function makePort(list: Combatant[], statsObj = monsterCombat(10, 'metal', 0, 0, {}), hooks: Partial<EnginePort> = {}) {
  let now = 1000;
  const map = new Map(list.map(c => [c.id, c]));
  let hostileCalls = 0;
  let friendlyCalls = 0;
  const damaged: string[] = [];
  const statesAdded: string[] = [];

  const port: EnginePort = {
    now: () => now,
    random: () => 0.5,
    combatants: () => map.values(),
    get: id => map.get(id),
    hostile: (a, b) => {
      hostileCalls++;
      return a.kind !== b.kind;
    },
    friendly: (a, b) => {
      friendlyCalls++;
      return a.kind === b.kind;
    },
    damage: (_a, t) => {
      damaged.push(t.id);
    },
    stats: () => statsObj,
    heal: () => {},
    addState: t => {
      statesAdded.push(t.id);
    },
    removeState: () => {},
    emit: () => {},
    ...hooks,
  };

  return {
    port,
    advance: (ms: number) => { now += ms; },
    get hostileCalls() { return hostileCalls; },
    get friendlyCalls() { return friendlyCalls; },
    damaged,
    statesAdded,
  };
}

test('SkillEngine spatial grid: collide, area, pulseAura hit nearby targets and skip distant combatants', () => {
  const combatants: Combatant[] = [];
  const caster = makeCombatant('p0', 'player', 1000, 1000);
  // Pick a skill with missile + area or single target; basic attack / projectile
  // Find a castable projectile skill with rangeDmg and an aura skill from registry
  const projectileId = 323; // Truy Tinh Trục Nguyệt
  caster.weaponType = getSkill(projectileId)?.weapon ?? -1;
  const auraId = 271; // Bế Nguyệt / aura skill if present
  caster.skills.set(projectileId, 20);
  if (getSkill(auraId)?.aura) caster.skills.set(auraId, 20);
  combatants.push(caster);

  const nearAlly = makeCombatant('p_near', 'player', 1050, 1010);
  const nearMob = makeCombatant('m_near', 'monster', 1080, 1000);
  combatants.push(nearAlly, nearMob);

  // Add 497 distant monsters spread across a 20000x20000 map
  for (let i = 0; i < 497; i++) {
    const x = 3000 + (i % 25) * 700;
    const y = 3000 + Math.floor(i / 25) * 700;
    combatants.push(makeCombatant(`m_far_${i}`, 'monster', x, y));
  }

  const h = makePort(combatants);
  const engine = new SkillEngine(h.port);

  const usedAura = getSkill(auraId)?.aura ? auraId : undefined;
  if (usedAura) {
    const auraRes = engine.cast(caster, usedAura, undefined, { x: 1000, y: 1000 });
    assert.equal(auraRes.rejected, undefined);
  }

  const castRes = engine.cast(caster, projectileId, nearMob, { x: nearMob.a.x, y: nearMob.a.y }, 100);
  assert.equal(castRes.rejected, undefined);

  for (let i = 0; i < 30; i++) {
    h.advance(50);
    engine.update();
  }

  assert.equal(h.damaged.includes('m_near'), true, 'near monster must be hit');
  assert.equal(h.damaged.some(id => id.startsWith('m_far_')), false, 'distant monsters must not be hit');
  if (usedAura) {
    assert.equal(h.statesAdded.includes('p_near'), true, 'near ally must receive aura');
  }
  assert.ok(h.hostileCalls < 200, `expected < 200 hostile calls with spatial grid, got ${h.hostileCalls}`);
  assert.ok(h.friendlyCalls < 50, `expected < 50 friendly calls with spatial grid, got ${h.friendlyCalls}`);
});

test('SkillEngine micro-benchmark: 500 combatants + 100 missiles update stays fast', () => {
  const combatants: Combatant[] = [];
  const projectileId = [93, 94, 318, 323, 353, 1].find(id => !!getSkill(id)?.missile) ?? 1;
  for (let i = 0; i < 100; i++) {
    const p = makeCombatant(`p_${i}`, 'player', 1000 + (i % 10) * 600, 1000 + Math.floor(i / 10) * 600);
    p.skills.set(projectileId, 20);
    combatants.push(p);
  }
  for (let i = 0; i < 400; i++) {
    combatants.push(makeCombatant(`m_${i}`, 'monster', 1060 + (i % 20) * 300, 1000 + Math.floor(i / 20) * 300));
  }

  const h = makePort(combatants);
  const engine = new SkillEngine(h.port);

  for (let i = 0; i < 100; i++) {
    const p = combatants[i];
    const target = combatants[100 + (i % 400)];
    engine.cast(p, projectileId, target, { x: target.a.x, y: target.a.y });
  }

  // Advance past cast pose so missiles are flying
  h.advance(400);
  engine.update();

  const samples: number[] = [];
  for (let i = 0; i < 5; i++) {
    h.advance(50);
    const t0 = performance.now();
    engine.update();
    samples.push(performance.now() - t0);
  }
  const minMs = Math.min(...samples);
  assert.ok(minMs < 25, `expected min update < 25ms for 500 combatants + 100 missiles, got ${minMs.toFixed(2)}ms`);
});

test('AoiManager syncAll keeps mutual enmityTarget visible outside AOI radius via enmityByTarget', () => {
  const state = new MapState();
  state.mapId = 1;
  const sims = new Map<string, Sim>();

  const makeActorSim = (id: string, x: number, y: number, enmityTarget = ''): Sim => {
    const actor = new Actor();
    actor.kind = 'player';
    actor.name = id;
    actor.x = x;
    actor.y = y;
    actor.hp = 100;
    actor.maxHp = 100;
    actor.enmityTarget = enmityTarget;
    state.actors.set(id, actor);
    const sim = { id, sessionId: id, kind: 'player', a: actor } as unknown as Sim;
    sims.set(id, sim);
    return sim;
  };

  makeActorSim('p1', 1000, 1000, '');
  // p2 is 10,000 px away (well outside AOI), but has enmityTarget = 'p1'
  makeActorSim('p2', 11000, 11000, 'p1');
  // p3 is 10,000 px away and unrelated
  makeActorSim('p3', 12000, 12000, '');

  const world = {
    sims,
    actors: state.actors,
    ground: new Map(),
    groundSync: state.ground as unknown as Map<string, Ground>,
  } as unknown as World;

  const aoi = new AoiManager();
  const view1 = new StateView();
  const p1 = sims.get('p1')!;
  aoi.attachClient('p1', view1, p1, world);

  // Force grid sync
  aoi.syncAll([{ sessionId: 'p1', view: view1 }], world, true);
  const visible = aoi.visibleActorsOf('p1');
  assert.ok(visible?.has('p2'), 'mutual enmityTarget p2 outside AOI must be visible');
  assert.equal(visible?.has('p3'), false, 'unrelated distant p3 must remain hidden');
});

test('PlayerSpatialGrid & canMonsterSleep: idle monsters sleep when no player is within MONSTER_SLEEP_RADIUS', () => {
  const grid = new PlayerSpatialGrid(512);
  const p1 = {
    id: 'p1', kind: 'player', dead: false,
    a: { x: 1000, y: 1000 },
  } as unknown as Sim;
  const pDead = {
    id: 'p_dead', kind: 'player', dead: true,
    a: { x: 5000, y: 5000 },
  } as unknown as Sim;
  grid.insert(p1);
  grid.insert(pDead);

  assert.equal(grid.hasAnyWithin(1500, 1100, MONSTER_SLEEP_RADIUS), true);
  assert.equal(grid.hasAnyWithin(5000, 5000, MONSTER_SLEEP_RADIUS), false, 'dead players must not wake monsters');
  const out: Sim[] = [];
  assert.equal(grid.queryRadius(1500, 1100, 800, out).length, 1);
  assert.equal(out[0].id, 'p1');

  const players = new Map<string, Sim>([['p1', p1]]);
  const w = {
    now: 10_000,
    players,
    playerGrid: grid,
  } as unknown as World;

  const makeMob = (x: number, y: number, overrides: Partial<Sim> = {}, aOverrides: Record<string, unknown> = {}): Sim => ({
    id: 'm1',
    kind: 'monster',
    dead: false,
    hp: 1000,
    target: null,
    returning: false,
    path: [],
    states: new Map(),
    castUntil: 0,
    def: { dummy: false, boundedHome: false },
    a: { x, y, maxHp: 1000, boss: 0, battleCamp: '', ...aOverrides },
    ...overrides,
  } as unknown as Sim);

  assert.equal(canMonsterSleep(w, makeMob(6000, 6000)), true, 'distant idle monster sleeps');
  assert.equal(canMonsterSleep(w, makeMob(1200, 1050)), false, 'nearby monster wakes up');
  assert.equal(canMonsterSleep(w, makeMob(6000, 6000, { target: 'p1' })), false, 'monster with target stays awake');
  assert.equal(canMonsterSleep(w, makeMob(6000, 6000, { hp: 800 })), false, 'injured monster stays awake');
  assert.equal(canMonsterSleep(w, makeMob(6000, 6000, {}, { boss: 2 })), false, 'Golden Boss never sleeps');
});

test('AoiManager.syncAll staggers force-sync across buckets and syncs all clients over 1 cycle', () => {
  const state = new MapState();
  state.mapId = 1;
  const sims = new Map<string, Sim>();
  const clients: { sessionId: string; view: StateView }[] = [];
  const aoi = new AoiManager();

  const makeP = (id: string, x: number, y: number): Sim => {
    const actor = new Actor();
    actor.kind = 'player';
    actor.name = id;
    actor.x = x;
    actor.y = y;
    actor.hp = 100;
    actor.maxHp = 100;
    state.actors.set(id, actor);
    const sim = { id, sessionId: id, kind: 'player', a: actor } as unknown as Sim;
    sims.set(id, sim);
    return sim;
  };

  for (let i = 0; i < 4; i++) makeP(`c${i}`, 1000, 1000);
  const world = {
    sims,
    actors: state.actors,
    ground: new Map(),
    groundSync: state.ground as unknown as Map<string, Ground>,
  } as unknown as World;

  for (let i = 0; i < 4; i++) {
    const view = new StateView();
    aoi.attachClient(`c${i}`, view, sims.get(`c${i}`)!, world);
    clients.push({ sessionId: `c${i}`, view });
  }

  // Spawn a new actor nearby without moving any client
  makeP('late_actor', 1050, 1050);

  // Tick bucket 0: only c0 should see late_actor; c1..c3 wait for their buckets
  aoi.syncAll(clients, world, true, 0, AOI_STAGGER_BUCKETS);
  assert.equal(aoi.visibleActorsOf('c0')?.has('late_actor'), true, 'bucket 0 client c0 synced');
  assert.equal(aoi.visibleActorsOf('c1')?.has('late_actor'), false, 'bucket 1 client c1 deferred');

  // Complete remaining buckets 1..3
  for (let b = 1; b < AOI_STAGGER_BUCKETS; b++) {
    aoi.syncAll(clients, world, true, b, AOI_STAGGER_BUCKETS);
  }
  for (let i = 0; i < 4; i++) {
    assert.equal(aoi.visibleActorsOf(`c${i}`)?.has('late_actor'), true, `client c${i} synced after full cycle`);
  }
});

test('applyInventoryDelta & diffBagDelta: delta gọn theo slot/tiền và fallback khi đổi nhiều ô', () => {
  const pot = { uid: 'p1', def: 'potion-hp-1', qty: 5 };
  const cur: InventoryMsg = {
    bag: [pot, null, null],
    equip: { weapon: { uid: 'w1', def: 'melee-1-10' } },
    money: 1000,
    knb: 2,
  };

  // Đổi mỗi tiền: giữ nguyên tham chiếu mảng bag
  const moneyOnly = applyInventoryDelta(cur, { money: 1500 });
  assert.equal(moneyOnly.bag, cur.bag);
  assert.equal(moneyOnly.money, 1500);
  assert.equal(moneyOnly.knb, 2);
  assert.equal(moneyOnly.equip, cur.equip);

  // Đổi 1 ô + mở rộng mảng khi idx vượt chiều dài cũ + gắn pickedUp
  const dropped = { uid: 'eq1', def: 'armor-1-10' };
  const withSlot = applyInventoryDelta(cur, {
    slots: [[0, { ...pot, qty: 4 }], [4, dropped]],
    pickedUp: dropped,
  });
  assert.notEqual(withSlot.bag, cur.bag);
  assert.equal(withSlot.bag[0]?.qty, 4);
  assert.equal(withSlot.bag[4]?.uid, 'eq1');
  assert.equal(withSlot.bag.length, 5);
  assert.equal(withSlot.pickedUp?.uid, 'eq1');

  // diffBagDelta: phát hiện đúng 1 ô đổi qty in-place & fallback null khi vượt maxSlots
  const bag = [{ uid: 'p1', def: 'potion-hp-1', qty: 5 }, null, null];
  const prevKeys = captureBagKeys(bag);
  bag[0]!.qty = 4;
  const delta = diffBagDelta(prevKeys, bag, 1000, 1000, 0, 0);
  assert.ok(delta);
  assert.equal(delta.slots?.length, 1);
  assert.equal(delta.slots?.[0][0], 0);
  assert.equal(delta.slots?.[0][1]?.qty, 4);
  assert.equal(delta.money, undefined);

  const many = Array.from({ length: 20 }, (_, i) => ({ uid: `u${i}`, def: 'potion-hp-1', qty: 1 }));
  assert.equal(diffBagDelta(prevKeys, many, 0, 0, 0, 0, 16), null);
});
