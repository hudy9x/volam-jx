import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { MapSchema } from '@colyseus/schema';
import {
  MAPS,
  SkillEngine,
  attrOf,
  getSkill,
  registerNav,
  skillRange,
  type CombatStats,
  type Combatant,
  type EnginePort,
  type FxEvent,
} from '@vltk/shared';
import { Actor } from '../apps/server/src/net/schema.js';
import { commandCast } from '../apps/server/src/world/commands.js';
import { makeSim } from '../apps/server/src/world/entity.js';
import { World } from '../apps/server/src/world/World.js';

function makeActor(id: string, kind: Combatant['kind'], x: number, y: number): Combatant {
  const c: Combatant = {
    id,
    kind,
    a: {
      x,
      y,
      dir: 0,
      maxHp: 5000,
      maxMp: 2000,
      mounted: false,
      boss: 0,
    },
    hp: 5000,
    mp: 2000,
    dead: false,
    element: kind === 'player' ? 'kim' : 'hoa',
    weaponType: 3,
    skills: new Map([[40, 20]]),
    cooldowns: new Map(),
  };
  return c;
}

function makeHarness(caster: Combatant, targets: Combatant[]) {
  let now = 10_000;
  const events: FxEvent[] = [];
  const hits: Array<{ targetId: string; dmg: number }> = [];
  const actors = new Map<string, Combatant>([[caster.id, caster], ...targets.map(t => [t.id, t] as const)]);
  const stats = new Map<string, CombatStats>();
  for (const a of actors.values()) {
    stats.set(a.id, {
      kind: a.kind,
      level: 80,
      series: a.element,
      ar: 2000,
      def: 50,
      resist: { phys: 0, cold: 0, fire: 0, light: 0, poison: 0 },
      resistMax: { phys: 75, cold: 75, fire: 75, light: 75, poison: 75 },
      physMin: 100,
      physMax: 150,
      weaponType: a.weaponType,
      bag: {},
      skillBonus: {},
      hitRecover: 0,
      hurtFrames: 6,
    });
  }

  const port: EnginePort = {
    now: () => now,
    random: () => 0.5,
    get: id => actors.get(id),
    combatants: () => actors.values(),
    hostile: (a, b) => a.id !== b.id && a.kind !== b.kind && !b.dead,
    friendly: (a, b) => a.kind === b.kind,
    damage: (_a, b, hit) => {
      hits.push({ targetId: b.id, dmg: hit.dmg });
      b.hp = Math.max(0, b.hp - hit.dmg);
    },
    stats: c => stats.get(c.id)!,
    heal: () => {},
    addState: () => {},
    removeState: () => {},
    blink: (c, x, y) => {
      c.a.x = Math.round(x);
      c.a.y = Math.round(y);
    },
    emit: e => events.push(e),
  };

  const engine = new SkillEngine(port);
  return {
    engine,
    events,
    hits,
    step(ms: number) {
      now += ms;
      engine.update();
    },
  };
}

test('SkillEngine.cast() với #40 Đoạn Hồn Thích có mục tiêu: lao ngay tới trước mặt (~32 px), phát cast tại gốc và gây sát thương #284', () => {
  const caster = makeActor('tv-1', 'player', 1000, 1000);
  const target = makeActor('mob-1', 'monster', 1300, 1000);
  const h = makeHarness(caster, [target]);

  const res = h.engine.cast(caster, 40, target, { x: target.a.x, y: target.a.y });
  assert.equal(res.rejected, undefined);
  assert.equal(res.ms, 0);

  // Đáp xuống trước mặt mục tiêu ~32 px
  assert.equal(caster.a.x, 1268);
  assert.equal(caster.a.y, 1000);

  // Phát sự kiện cast tại tọa độ gốc để client vẽ tàn ảnh
  const castEvt = h.events.find(e => e.t === 'cast' && e.skill === 40);
  assert.ok(castEvt);
  assert.equal(castEvt.x, 1000);
  assert.equal(castEvt.y, 1000);

  // Bắn đạn con #284 và đánh trúng mục tiêu khi tick
  for (let i = 0; i < 6; i++) h.step(55);
  assert.ok(h.hits.some(hit => hit.targetId === 'mob-1' && hit.dmg > 0), 'Đoạn Hồn Thích phải gây sát thương trúng mục tiêu');
});

test('SkillEngine.cast() với #40 Đoạn Hồn Thích ra đất trống: lao tới giới hạn skillRange (480 px lv20, 352 px lv1)', () => {
  const s40 = getSkill(40)!;
  assert.equal(skillRange(s40, 20), 480);
  assert.equal(skillRange(s40, 1), 352);

  // Lv20
  const c20 = makeActor('tv-20', 'player', 1000, 1000);
  const h20 = makeHarness(c20, []);
  const res20 = h20.engine.cast(c20, 40, undefined, { x: 1600, y: 1000 });
  assert.equal(res20.rejected, undefined);
  assert.equal(c20.a.x, 1480);
  assert.equal(c20.a.y, 1000);
  assert.ok(h20.events.some(e => e.t === 'cast' && e.skill === 40 && e.x === 1000 && e.y === 1000));

  // Lv1
  const c1 = makeActor('tv-1', 'player', 1000, 1000);
  c1.skills.set(40, 1);
  const h1 = makeHarness(c1, []);
  const res1 = h1.engine.cast(c1, 40, undefined, { x: 1600, y: 1000 });
  assert.equal(res1.rejected, undefined);
  assert.equal(c1.a.x, 1352);
  assert.equal(c1.a.y, 1000);
});

test('Tích hợp commandCast + World.update với #40 Đoạn Hồn Thích: lao ra đất trống và áp sát đánh trúng quái', async () => {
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
    transfer() {},
    notify() {},
    log() {},
    announce() {},
    progress() {},
    skills() {},
    inventory() {},
  });
  w.rules.safe = false;
  w.rules.pvp = true;

  const actor = new Actor();
  Object.assign(actor, {
    id: 'tv-world',
    name: 'ThiênVương',
    kind: 'player',
    faction: 'tianwang',
    series: 'kim',
    x: 2000,
    y: 2000,
    dir: 0,
    hp: 5000,
    maxHp: 5000,
    mp: 1000,
    maxMp: 1000,
    level: 80,
    mounted: false,
  });
  const sim = makeSim('tv-world', 'player', actor, 'kim');
  sim.hp = 5000;
  sim.mp = 1000;
  sim.weaponType = 3;
  sim.skills.set(40, 20);
  sim.combat = {
    kind: 'player',
    level: 80,
    series: 'kim',
    ar: 2000,
    def: 100,
    resist: { phys: 0, cold: 0, fire: 0, light: 0, poison: 0 },
    resistMax: { phys: 75, cold: 75, fire: 75, light: 75, poison: 75 },
    physMin: 80,
    physMax: 120,
    weaponType: 3,
    bag: {},
    skillBonus: {},
    hitRecover: 0,
    hurtFrames: 6,
  };
  w.add(sim);

  // 1. Bấm #40 ra đất trống (không có quái) -> lao tới 480 px theo hướng chuột, không bị hủy
  commandCast(w, sim, 40, undefined, 2700, 2000, false);
  w.update(50);
  const freeEvents = w.takeEvents();
  assert.equal(sim.a.x, 2480);
  assert.equal(sim.a.y, 2000);
  assert.ok(freeEvents.some(e => e.t === 'cast' && e.skill === 40 && e.x === 2000 && e.y === 2000));

  // Xóa cooldown để kiểm tra lượt lao thứ 2 vào quái trong cùng test
  sim.cooldowns.clear();

  // 2. Bấm #40 vào quái (cọc gỗ) cách 250 px -> lao áp sát và gây sát thương trúng quái
  const mobActor = new Actor();
  Object.assign(mobActor, {
    id: 'mob-target',
    name: 'Mộc Nhân',
    kind: 'monster',
    faction: '',
    series: 'hoa',
    x: 2730,
    y: 2000,
    dir: 0,
    hp: 5000,
    maxHp: 5000,
    mp: 100,
    maxMp: 100,
    level: 50,
    mounted: false,
  });
  const mob = makeSim('mob-target', 'monster', mobActor, 'hoa');
  mob.def = { dummy: true } as never;
  mob.home = { x: 2730, y: 2000 };
  mob.hp = 5000;
  mob.combat = {
    kind: 'monster',
    level: 50,
    series: 'hoa',
    ar: 100,
    def: 10,
    resist: { phys: 0, cold: 0, fire: 0, light: 0, poison: 0 },
    resistMax: { phys: 75, cold: 75, fire: 75, light: 75, poison: 75 },
    physMin: 10,
    physMax: 20,
    weaponType: -1,
    bag: {},
    skillBonus: {},
    hitRecover: 0,
    hurtFrames: 6,
  };
  w.add(mob);

  commandCast(w, sim, 40, mob.id, mob.a.x, mob.a.y, false);
  w.update(50);
  // Chờ qua wait của #224 (~167ms) và 1–2 tick bay của đạn con #284 theo đồng hồ thực của World
  for (let i = 0; i < 5; i++) {
    await new Promise(r => setTimeout(r, 65));
    w.update(50);
  }
  const hitEvents = w.takeEvents();

  assert.equal(sim.a.x, 2698);
  assert.equal(sim.a.y, 2000);
  assert.ok(mob.hp < 5000 || hitEvents.some(e => e.t === 'hit' && e.id === mob.id), 'Đoạn Hồn Thích phải đánh trúng quái sau khi lao tới');
  assert.ok(attrOf(sim.combat.bag, 'forbit_attack') === 0);
});

test('Effects.ts kích hoạt onBlinkCast cho cả form === 11 (Đoạn Hồn Thích) và form === 13 (Mê Ảnh Tung)', () => {
  const src = fs.readFileSync(path.resolve('apps/client/src/game/fx/Effects.ts'), 'utf8');
  assert.match(src, /castForm === 13 \|\| castForm === 11/);
  assert.match(src, /onBlinkCast\(e\.x,\s*e\.y\)/);
});
