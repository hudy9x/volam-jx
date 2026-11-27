import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FACTIONS,
  QUALITY,
  characterStats,
  getSkill,
  learnableSkills,
  passiveBag,
  playerCombat,
  skillBonuses,
  skillDamage,
  tuningOf,
  type Equipment,
  type Item,
} from '../packages/shared/src/index.js';
import { equipmentBag } from '../apps/server/src/world/progress.js';

test('skillDamage does not double-count skillBonus on child skills with their own bonus', () => {
  const cuiyan = FACTIONS.cuiyan;
  const ids = learnableSkills('cuiyan');
  const levels = new Map<number, number>();
  for (const id of ids) {
    const s = getSkill(id);
    if (s && !s.inactive) levels.set(id, Math.min(20, s.maxLevel ?? 20));
  }
  const sBonus = skillBonuses(levels);
  assert.ok((sBonus[1063] ?? 0) > 0, 'expected root 1063 to have skillBonus');
  assert.ok((sBonus[1064] ?? 0) > 0, 'expected child 1064 to have its own skillBonus');

  const child = getSkill(1064)!;
  const bag = passiveBag(levels, 1);
  const cs = characterStats({
    series: cuiyan.element,
    level: 150,
    added: { str: 500, dex: 100, vit: 200, eng: 100 },
    bag,
    weapon: { kind: 'melee', min: 36, max: 105 },
  });

  const combWithBoth = playerCombat(cs, 150, cuiyan.element, 1, bag, sBonus);
  const combOnlyChild = playerCombat(cs, 150, cuiyan.element, 1, bag, { 1064: sBonus[1064] });
  const dWithBoth = skillDamage(child, 20, 1063, combWithBoth);
  const dOnlyChild = skillDamage(child, 20, 1063, combOnlyChild);
  assert.deepEqual(dWithBoth, dOnlyChild, 'child 1064 must use only its own skillBonus[1064], not 1063+1064');

  // Child without its own skillBonus still inherits root's skillBonus
  const fakeChild = { ...child, id: 999999 };
  const dInherited = skillDamage(fakeChild, 20, 1063, combWithBoth);
  const combOnlyRoot = playerCombat(cs, 150, cuiyan.element, 1, bag, { 1063: sBonus[1063] });
  const dDirectRoot = skillDamage(fakeChild, 20, 1063, combOnlyRoot);
  assert.deepEqual(dInherited, dDirectRoot, 'child without own bonus must inherit root skillBonus');
});

test('skillDamage does not double-count addphysicsdamage_v for players', () => {
  const shaolin = FACTIONS.shaolin;
  const s = getSkill(321)!; // Vô Tướng Trảm (ngoại công, đao)
  const lvMap = new Map<number, number>([[321, 20]]);
  const baseBag = passiveBag(lvMap, 1);
  const plus50Bag = { ...baseBag, addphysicsdamage_v: [50, 0, 0] as [number, number, number] };

  const cs0 = characterStats({
    series: shaolin.element,
    level: 150,
    added: { str: 500, dex: 100, vit: 200, eng: 100 },
    bag: baseBag,
    weapon: { kind: 'melee', min: 36, max: 105 },
  });
  const cs50 = characterStats({
    series: shaolin.element,
    level: 150,
    added: { str: 500, dex: 100, vit: 200, eng: 100 },
    bag: plus50Bag,
    weapon: { kind: 'melee', min: 36, max: 105 },
  });
  assert.equal(cs50.physMin - cs0.physMin, 50);

  const d0 = skillDamage(s, 20, 321, playerCombat(cs0, 150, shaolin.element, 1, baseBag, {}));
  const d50 = skillDamage(s, 20, 321, playerCombat(cs50, 150, shaolin.element, 1, plus50Bag, {}));
  // Expected delta is exactly 50 * skillPctMultiplier, NOT 50 * skillPctMultiplier + 50
  const expectedDelta = 50 * (100 + 333) / 100;
  assert.ok(Math.abs((d50.phys[0] - d0.phys[0]) - expectedDelta) < 1e-6);
  assert.ok(Math.abs((d50.phys[1] - d0.phys[1]) - expectedDelta) < 1e-6);
});

test('equipmentBag enforces weapon class P3 on gold items while keeping blue P3=6 universal', () => {
  const blade: Item = {
    uid: 'w-blade',
    def: 'melee-1-10',
    q: QUALITY.magic,
    series: 2,
    magic: [['addphysicsdamage_p', [100, -1, 6], 0]],
  };
  const goldSword: Item = {
    uid: 'w-gold-sword',
    def: 'gold-xy-30-1', // Tiêu Dao Kiếm (type=0), line[1] addphysicsdamage_p P3=0 (sword only)
    q: QUALITY.gold,
    series: 1,
    magic: [
      ['attackspeed_v', [30, -1, 0], 0],
      ['addphysicsdamage_p', [150, -1, 0], 0],
    ],
  };
  const goldUniversalBlade: Item = {
    uid: 'w-gold-blade',
    def: 'gold-46', // Tê Hoàng Phụng Nghi đao, line[2] addphysicsdamage_p P3=6 (any weapon)
    q: QUALITY.gold,
    series: 2,
    magic: [
      ['attackspeed_v', [30, -1, 0], 0],
      ['colddamage_v', [50, -1, 50], 0],
      ['addphysicsdamage_p', [120, -1, 6], 0],
    ],
  };

  // Blue blade: always counts
  assert.equal(equipmentBag({ weapon: blade }, 2, true, 1).addphysicsdamage_p?.[0], 100);
  // Gold sword with P3=0: counts when wielding sword (0), ignored when wielding blade (1)
  assert.equal(equipmentBag({ weapon: goldSword }, 1, true, 0).addphysicsdamage_p?.[0], 150);
  assert.equal(equipmentBag({ weapon: goldSword }, 1, true, 1).addphysicsdamage_p?.[0] ?? 0, 0);
  // Gold item with P3=6: counts for any weapon
  assert.equal(equipmentBag({ weapon: goldUniversalBlade }, 2, true, 1).addphysicsdamage_p?.[0], 120);
});

test('Cuiyan 150 Băng Tước Hoạt Kỳ (#1063) is tuned to 0.48 (~5400-6000 single-missile max dmg)', () => {
  assert.equal(tuningOf(1063).damage, 0.48);

  const cuiyan = FACTIONS.cuiyan;
  const ids = learnableSkills('cuiyan');
  const levels = new Map<number, number>();
  for (const id of ids) {
    const s = getSkill(id);
    if (s && !s.inactive) levels.set(id, Math.min(20, s.maxLevel ?? 20));
  }
  const bag = passiveBag(levels, 1);
  const cs = characterStats({
    series: cuiyan.element,
    level: 150,
    added: { str: 500, dex: 100, vit: 200, eng: 100 },
    bag,
    weapon: { kind: 'melee', min: 36, max: 105 },
  });
  const comb = playerCombat(cs, 150, cuiyan.element, 1, bag, skillBonuses(levels));
  const d = skillDamage(getSkill(1063)!, 20, 1063, comb);
  const tunedMax = Math.floor((d.phys[1] + d.cold[1] + d.fire[1] + d.light[1]) * (tuningOf(1063).damage ?? 1));
  assert.ok(tunedMax >= 5400 && tunedMax <= 6000, `expected tuned 1063 max in [5400, 6000], got ${tunedMax}`);
});
