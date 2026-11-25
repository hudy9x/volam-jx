import test from 'node:test';
import assert from 'node:assert/strict';
import { MapSchema } from '@colyseus/schema';
import {
  FACTIONS, MENPAI, ITEMS, WEAPON_NAMES, MAPS, registerNav, campOf,
  SkillEngine, getSkill, getMissile, learnTiers,
  passiveBag, skillBonuses, playerCombat, characterStats,
  weaponTypeOf, weaponClass, specialPointLabel, canPaySkillCost, skillResourceCost,
  factionSuites, suggestForgeLines, describeSkill, triggersOf,
  type Combatant, type EnginePort, type FxEvent,
} from '../packages/shared/src/index.js';
import { World } from '../apps/server/src/world/World.js';
import { Actor } from '../apps/server/src/net/schema.js';
import { makeSim } from '../apps/server/src/world/entity.js';
import { applyHit, heal } from '../apps/server/src/world/systems/combat.js';
import { addState, expireStates } from '../apps/server/src/world/systems/status.js';

function makeFighter(overrides: Partial<Combatant> = {}): Combatant {
  return {
    id: 'p1',
    kind: 'player',
    a: { x: 100, y: 100, dir: 0, mounted: false, maxHp: 5000 },
    hp: 5000,
    mp: 1000,
    dead: false,
    element: 'hoa',
    baseDamage: [80, 120],
    weaponType: 7,
    skills: new Map(),
    cooldowns: new Map(),
    sp: 0,
    spMax: 0,
    states: new Map(),
    ...overrides,
  };
}

function makeHarness(fighters: Combatant[]) {
  let now = 1000;
  const events: FxEvent[] = [];
  const addedStates: Array<{ id: string; skill: number; level?: number }> = [];
  const hits: Array<{ attacker: string; target: string; dmg: number }> = [];
  const dashed: Array<{ id: string; to: string }> = [];
  const byId = new Map(fighters.map(f => [f.id, f]));

  const port: EnginePort = {
    now: () => now,
    random: () => 0.1,
    combatants: () => byId.values(),
    get: id => byId.get(id),
    hostile: (a, b) => a.id !== b.id && !b.dead,
    friendly: (a, b) => a.id === b.id,
    damage: (a, b, hit) => {
      hits.push({ attacker: a.id, target: b.id, dmg: hit.dmg });
      b.hp = Math.max(0, b.hp - hit.dmg);
    },
    stats: c => {
      const bag = passiveBag(c.skills, c.weaponType);
      const cs = characterStats({
        series: c.element,
        level: 100,
        added: { str: 100, dex: 50, vit: 100, eng: 100 },
        bag,
        weapon: { kind: 'melee', min: c.baseDamage[0], max: c.baseDamage[1] },
      });
      return playerCombat(cs, 100, c.element, c.weaponType, bag, skillBonuses(c.skills));
    },
    heal: (_a, b, v) => { b.hp = Math.min(b.a.maxHp, b.hp + v); },
    addState: (t, st) => {
      addedStates.push({ id: t.id, skill: st.skill, level: st.level });
      t.states?.set(st.skill, { skill: st.skill, kind: st.kind, until: st.ms > 0 ? now + st.ms : 0, by: st.by, level: st.level } as any);
    },
    removeState: (t, sk) => { t.states?.delete(sk); },
    dash: (c, t) => { dashed.push({ id: c.id, to: t.id }); c.a.x = t.a.x; c.a.y = t.a.y; },
    emit: e => events.push(e),
  };

  return {
    engine: new SkillEngine(port),
    advance(ms: number) { now += ms; },
    events, addedStates, hits, dashed,
  };
}

test('Vũ Hồn: đăng ký phái, ngũ hành, vũ khí 7/8, weaponClass 11/12 & kỹ năng', () => {
  assert.equal(FACTIONS.vuhontang?.name, 'Vũ Hồn');
  assert.equal(FACTIONS.vuhontang?.element, 'hoa');
  assert.equal(MENPAI[11], 'vuhontang');
  assert.equal(campOf('vuhontang'), 'evil');
  assert.equal(WEAPON_NAMES[7], 'Đao Thuẫn');
  assert.equal(WEAPON_NAMES[8], 'Thuẫn Đao');
  assert.equal(specialPointLabel('vuhontang'), 'Nộ');
  assert.equal(specialPointLabel(1976), 'Nộ');

  const blade = ITEMS['melee-7-10'];
  const shield = ITEMS['melee-8-10'];
  assert.ok(blade && shield);
  assert.equal(weaponTypeOf(blade), 7);
  assert.equal(weaponTypeOf(shield), 8);
  assert.equal(weaponClass(7), 11);
  assert.equal(weaponClass(8), 12);

  // Bị động 1975 (Đao, P3=11) chỉ cộng khi cầm Đao Thuẫn, 1964 (Thuẫn, P3=12) chỉ cộng khi cầm Thuẫn Đao
  const skills = new Map<number, number>([[1975, 20], [1964, 20]]);
  const bagBlade = passiveBag(skills, 7);
  const bagShield = passiveBag(skills, 8);
  assert.equal(bagBlade.addphysicsdamage_p?.[0], 150);
  assert.equal(bagShield.addphysicsdamage_p?.[0], 215);

  const tiers = learnTiers('vuhontang');
  assert.ok(tiers.some(t => t.skills.includes(1982)));
  assert.ok(getSkill(1985) && getSkill(1969));
  assert.equal(getSkill(1986)?.inactive, true);
  assert.ok(getMissile(523) && getMissile(580));
});

test('Vũ Hồn: tích lũy [Nộ] qua 1976 -> 1989 và kiểm tra cost_sp', () => {
  const p = makeFighter({
    skills: new Map([[1976, 20], [1977, 20], [1965, 20], [1982, 20]]),
  });
  const h = makeHarness([p]);
  h.engine.update();
  assert.equal(p.spMax, 5);
  assert.equal(p.sp, 2);

  // Hám Sơn Kích (1977) tốn 2 tầng [Nộ]
  const cost1977 = skillResourceCost(getSkill(1977)!, 20);
  assert.equal(cost1977.sp, 2);
  assert.equal(canPaySkillCost(cost1977, { hp: p.hp, mp: p.mp, maxHp: p.a.maxHp, sp: p.sp }), true);
  assert.equal(canPaySkillCost(skillResourceCost(getSkill(1965)!, 20), { hp: p.hp, mp: p.mp, maxHp: p.a.maxHp, sp: p.sp }), false);

  h.advance(3100);
  h.engine.update();
  assert.equal(p.sp, 4);

  const res = h.engine.cast(p, 1977, makeFighter({ id: 'e1', a: { x: 200, y: 100, dir: 0, mounted: false, maxHp: 5000 } }), { x: 200, y: 100 });
  assert.equal(res.rejected, undefined);
  assert.equal(p.sp, 2);
});

test('Vũ Hồn: Trí Dũng Siêu Luân (1971) phản đòn 1973 từ buff chủ động (bit 1<<24)', () => {
  const s1971 = getSkill(1971)!;
  const triggers = triggersOf(s1971, 20);
  assert.equal(triggers.length, 1);
  assert.equal(triggers[0].kind, 'reply');
  assert.equal(triggers[0].skill, 1973);
  assert.equal(triggers[0].level, 20);

  const attacker = makeFighter({ id: 'a1', a: { x: 100, y: 100, dir: 0, mounted: false, maxHp: 5000 }, skills: new Map([[1734, 20]]) });
  const defender = makeFighter({ id: 'd1', weaponType: 8, a: { x: 115, y: 100, dir: 0, mounted: false, maxHp: 5000 }, skills: new Map([[1971, 20]]) });
  const h = makeHarness([attacker, defender]);
  // Bật buff 1971 lên defender
  const buffRes = h.engine.cast(defender, 1971, defender, { x: 115, y: 100 });
  assert.equal(buffRes.rejected, undefined);
  h.advance(1500);
  h.engine.update();
  assert.ok(defender.states?.has(1971));

  // Attacker đánh trúng defender -> kích hoạt 1973 lên attacker
  h.engine.cast(attacker, 1734, defender, { x: 115, y: 100 });
  for (let i = 0; i < 40; i++) { h.advance(100); h.engine.update(); }
  assert.ok(h.addedStates.some(s => s.id === 'a1' && s.skill === 1973));
});

test('Vũ Hồn: Vũ Mục Di Thư (1982) khóa máu lock_life & hết buff tự hồi máu 1991 theo cấp 1984 + giảm hồi phục 1988', () => {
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

  const makePlayerSim = (id: string, maxHp: number) => {
    const a = new Actor();
    Object.assign(a, {
      id, name: id, kind: 'player', faction: 'vuhontang', series: 'hoa',
      x: 100, y: 100, dir: 0, hp: maxHp, maxHp, mp: 1000, maxMp: 1000, level: 120, mounted: false,
    });
    const sim = makeSim(id, 'player', a, 'hoa');
    sim.hp = maxHp;
    sim.mp = 1000;
    sim.progress = {
      series: 'hoa',
      prog: { level: 120, exp: 0, money: 0, potential: 0, skillPoints: 0, added: { str: 50, dex: 50, vit: 500, eng: 50 } },
      equip: {}, bag: [], box: [],
    } as any;
    w.actors.set(id, a);
    w.sims.set(id, sim);
    return sim;
  };

  const sim = makePlayerSim('vh-1', 10000);
  sim.skills.set(1982, 20);
  sim.skills.set(1984, 20);
  sim.hp = 3000;

  // Bật 1982 (lock_life = 1500, duration 2500ms)
  addState(w, sim, { skill: 1982, kind: 'buff', ms: 2500, by: sim.id, level: 20 });
  const atk = makePlayerSim('atk-1', 10000);
  applyHit(w, atk, sim, { dmg: 5000, crit: false });
  assert.equal(sim.dead, false);
  assert.equal(sim.hp, 1500);

  // Khi 1982 hết hạn -> tự kích hoạt 1991 hồi 35% MaxHP
  const expectedGain = Math.floor(sim.a.maxHp * 35 / 100);
  w.now += 3000;
  expireStates(w, sim);
  assert.equal(sim.states.has(1982), false);
  assert.equal(sim.hp, Math.min(sim.a.maxHp, 1500 + expectedGain));

  // Gắn debuff 1988 (giảm 25% hồi phục ở lv28) và kiểm tra heal giảm tương ứng
  const hpBeforeHeal = sim.hp;
  addState(w, sim, { skill: 1988, kind: 'debuff', ms: 5000, by: atk.id, level: 28 });
  heal(w, sim, 1000);
  assert.equal(sim.hp, Math.min(sim.a.maxHp, hpBeforeHeal + 750));
});

test('Vũ Hồn: 4 bộ HKMP Nam/Nữ (suite 33..36), mô tả tiếng Việt & chế tạo đồ xanh', () => {
  const maleSuites = factionSuites('vuhontang', 'male');
  const femaleSuites = factionSuites('vuhontang', 'female');
  assert.deepEqual(maleSuites.map(s => s.suite).sort((a, b) => a - b), [33, 34]);
  assert.deepEqual(femaleSuites.map(s => s.suite).sort((a, b) => a - b), [35, 36]);

  const tip = describeSkill(getSkill(1977)!, 20, 20).current.map(l => l.map(span => span.text).join('')).join('\n');
  assert.ok(tip.includes('[Nộ]'));

  const forged = suggestForgeLines(ITEMS['melee-7-10']!, 3);
  assert.equal(forged.filter(Boolean).length, 6);

  // 1A: cả 4 bộ HKMP (suite 33..36) đều có dòng hút nội lực stealmanaenhance_p
  for (const s of [...maleSuites, ...femaleSuites]) {
    const pieces = Object.values(ITEMS).filter(it => it.gold?.suite === s.suite);
    const hasManaSteal = pieces.some(it => it.gold?.lines.some(([attr]) => attr === 'stealmanaenhance_p'));
    assert.equal(hasManaSteal, true, `suite ${s.suite} missing stealmanaenhance_p`);
  }

  // 2A: toàn bộ chiêu chủ động Vũ Hồn bỏ trễ WaitTime (wait === 0)
  for (const id of [1733, 1734, 1963, 1965, 1967, 1969, 1970, 1977, 1978, 1979, 1981, 1983, 1985]) {
    assert.equal(getSkill(id)?.wait ?? 0, 0, `skill ${id} wait should be 0`);
  }
});
