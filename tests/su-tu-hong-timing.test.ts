import assert from 'node:assert/strict';
import test from 'node:test';
import { MapSchema } from '@colyseus/schema';
import { getSkill, MAPS, registerNav, type FxEvent } from '@vltk/shared';
import { Actor } from '../apps/server/src/net/schema.js';
import { makeSim } from '../apps/server/src/world/entity.js';
import { World } from '../apps/server/src/world/World.js';

function makeWorld(mapId = 140): World {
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
  w.rules.pvp = true;
  w.now = 100_000;
  return w;
}

test('Sư Tử Hống (#20) và Kim Ba (#22): wait = 0 và bung ngay vòng sóng #59 tại mốc kết thúc pose', () => {
  assert.equal(getSkill(20)?.wait, 0, 'Sư Tử Hống (#20) phải có wait = 0');
  assert.equal(getSkill(22)?.wait, 0, 'Kim Ba (#22) phải có wait = 0');

  const w = makeWorld();
  const a = new Actor();
  a.id = 'sl';
  a.name = 'ThieuLam';
  a.kind = 'player';
  a.x = 2000;
  a.y = 2000;
  a.hp = 2000;
  a.maxHp = 2000;
  a.mp = 1000;
  a.maxMp = 1000;
  a.level = 90;
  a.camp = 'justice';
  const sim = makeSim('sl', 'player', a, 'metal');
  sim.hp = 2000;
  sim.mp = 1000;
  sim.speed = 240;
  sim.skills.set(20, 20);
  sim.combat = {
    level: 90, element: 'metal', weapon: [50, 80], basePhys: 50,
    attackRating: 1000, defense: 100, hitRecover: 0,
    resists: { phys: 0, cold: 0, fire: 0, light: 0, poison: 0 },
    resist: { phys: 0, cold: 0, fire: 0, light: 0, poison: 0 },
    resistMax: { phys: 75, cold: 75, fire: 75, light: 75, poison: 75 },
    bag: {}, bonuses: {}, skillBonus: {},
  };
  w.add(sim);

  const fx: FxEvent[] = [];
  const origEmit = (w.engine as unknown as { port: { emit: (e: FxEvent) => void } }).port.emit;
  (w.engine as unknown as { port: { emit: (e: FxEvent) => void } }).port.emit = e => {
    fx.push(e);
    origEmit(e);
  };

  const poseMs = 500;
  const res = w.engine.cast(sim, 20, undefined, { x: 2100, y: 2000 }, poseMs);
  assert.equal(res.rejected, undefined);
  assert.equal(res.ms, poseMs);

  // Ngay trước khi dứt pose: chưa bung Kim Ba (#59)
  w.now += poseMs - 1;
  w.engine.update();
  assert.equal(fx.filter(e => e.t === 'msl' && e.k === 59).length, 0, 'Chưa được bung #59 trước khi dứt pose');

  // Đúng mốc dứt pose: bung ngay toàn bộ 32 tia Kim Ba (#59), không trễ thêm ~111ms / ~389ms
  w.now += 1;
  w.engine.update();
  assert.equal(fx.filter(e => e.t === 'msl' && e.k === 59).length, 32, 'Phải bung đủ 32 tia Kim Ba (#59) ngay tại mốc dứt pose');
});
