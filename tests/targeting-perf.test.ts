import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { MapSchema } from '@colyseus/schema';
import { MAPS, isWalkable, registerNav, setSpawnLoader } from '@vltk/shared';
import { Actor } from '../apps/server/src/net/schema.js';
import { World } from '../apps/server/src/world/World.js';
import { updateMonster } from '../apps/server/src/world/ai/monster.js';
import { nearestPlayer } from '../apps/server/src/world/targeting.js';

function createTestWorld(mapId = 53): World {
  const rawNav = JSON.parse(readFileSync(join(process.cwd(), `apps/client/public/assets/maps/${mapId}/nav.json`), 'utf8'));
  registerNav(mapId, rawNav.navigation);
  const spawn = JSON.parse(readFileSync(join(process.cwd(), `packages/shared/spawns/${mapId}.json`), 'utf8'));
  setSpawnLoader(id => (id === mapId ? spawn : null));
  return new World(mapId, new MapSchema<Actor>(), {
    notify: () => undefined,
    announce: () => undefined,
    log: () => undefined,
    inventory: () => undefined,
    stats: () => undefined,
    skills: () => undefined,
    transfer: () => undefined,
    states: () => undefined,
    activityState: () => undefined,
  } as any);
}

function makeActor(id: string, kind: 'player' | 'monster', x: number, y: number): Actor {
  const a = new Actor();
  a.id = id;
  a.kind = kind;
  a.name = id;
  a.x = x;
  a.y = y;
  a.hp = 1000;
  a.maxHp = 1000;
  a.mp = 500;
  a.maxMp = 500;
  a.level = 10;
  return a;
}

function makeMonsterSim(id: string, x: number, y: number) {
  return {
    id,
    kind: 'monster' as const,
    a: makeActor(id, 'monster', x, y),
    element: 'kim' as const,
    speed: 100,
    hp: 1000,
    mp: 0,
    dead: false,
    path: [],
    pending: null,
    castUntil: 0,
    skills: new Map([[1, 1]]),
    cooldowns: new Map(),
    baseDamage: [10, 20] as [number, number],
    weaponType: 0,
    animUntil: 0,
    states: new Map(),
    stateSig: '',
    lastDamagedAt: 0,
    lastAttackAt: 0,
    home: { x, y },
    def: {
      id: 38,
      name: 'TestMob',
      sprite: 'mob',
      level: 10,
      hp: 1000,
      damage: [10, 20] as [number, number],
      vision: 300,
      leash: 600,
      attackCooldown: 1,
      skills: [[1, 1]],
    },
  } as any;
}

function makePlayerSim(id: string, x: number, y: number, dead = false) {
  const a = makeActor(id, 'player', x, y);
  if (dead) a.hp = 0;
  return {
    id,
    kind: 'player' as const,
    a,
    element: 'kim' as const,
    speed: 140,
    hp: dead ? 0 : 1000,
    mp: 500,
    dead,
    path: [],
    pending: null,
    castUntil: 0,
    skills: new Map([[1, 1]]),
    cooldowns: new Map(),
    baseDamage: [10, 20] as [number, number],
    weaponType: 0,
    animUntil: 0,
    states: new Map(),
    stateSig: '',
    lastDamagedAt: 0,
    lastAttackAt: 0,
  } as any;
}

test('World.players đồng bộ với add/removeSim và nearestPlayer chỉ chọn player sống gần nhất trong tầm', () => {
  const w = createTestWorld(53);
  const slot = w.slots.find(s => !MAPS[53] || Math.hypot(s.x - MAPS[53]!.raw.entry.x, s.y - MAPS[53]!.raw.entry.y) > 750) ?? w.slots[0]!;
  const origin = { x: slot.x, y: slot.y };
  const mob = makeMonsterSim('mob-watcher', origin.x, origin.y);
  w.add(mob);

  // Không có player -> trả undefined ngay (O(1))
  assert.equal(w.players.size, 0);
  assert.equal(nearestPlayer(w, mob, 300), undefined);

  const pickWalkable = (dx: number, dy: number) =>
    isWalkable(w.grid, origin.x + dx, origin.y + dy) ? { x: origin.x + dx, y: origin.y + dy } : origin;
  const nearPos = pickWalkable(24, 0);
  const midPos = pickWalkable(48, 0);
  const deadP = makePlayerSim('p-dead', nearPos.x, nearPos.y, true);
  const farP = makePlayerSim('p-far', origin.x + 420, origin.y);
  const midP = makePlayerSim('p-mid', midPos.x, midPos.y);
  const nearP = makePlayerSim('p-near', nearPos.x, nearPos.y);
  w.add(deadP);
  w.add(farP);
  w.add(midP);
  w.add(nearP);
  assert.equal(w.players.size, 4);

  const picked = nearestPlayer(w, mob, 300);
  assert.equal(picked?.id, 'p-near');

  w.removeSim('p-near');
  assert.equal(w.players.size, 3);
  assert.equal(nearestPlayer(w, mob, 300)?.id, 'p-mid');

  w.removeSim('p-mid');
  w.removeSim('p-far');
  w.removeSim('p-dead');
  assert.equal(w.players.size, 0);
});

test('updateMonster giãn nhịp quét tầm nhìn khi đứng yên (~250–350 ms) nhưng vẫn giữ target khi đã khóa', () => {
  const w = createTestWorld(53);
  const slot = w.slots.find(s => !MAPS[53] || Math.hypot(s.x - MAPS[53]!.raw.entry.x, s.y - MAPS[53]!.raw.entry.y) > 750) ?? w.slots[0]!;
  const origin = { x: slot.x, y: slot.y };
  const mob = makeMonsterSim('mob-idle', origin.x, origin.y);
  w.add(mob);
  w.random = () => 0; // nextVisionAt = now + 250

  w.now = 1000;
  updateMonster(w, mob, 0.05);
  assert.equal(mob.target, null);
  assert.equal(mob.nextVisionAt, 1250);

  // Player xuất hiện ở tick t=1100 (chưa tới nextVisionAt = 1250) -> chưa quét lại ngay
  const p = makePlayerSim('p-1', origin.x, origin.y);
  w.add(p);
  w.now = 1100;
  updateMonster(w, mob, 0.05);
  assert.equal(mob.target, null);

  // Tới t=1250 -> quét và khóa mục tiêu
  w.now = 1250;
  updateMonster(w, mob, 0.05);
  assert.equal(mob.target, 'p-1');
  assert.equal(mob.nextVisionAt, 1500);
});
