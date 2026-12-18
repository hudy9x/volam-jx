import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BAG_SIZE,
  GOLDEN_BOSS_SPECIAL_ITEMS,
  ITEMS,
  MAPS,
  SHOP_ITEMS,
  TOKEN,
  TOKEN_ITEM_ID,
  TOWN_MAP_ID,
  VANLOC_CRAFT,
  VANLOC_GOLD,
  VANLOC_LENH_ID,
  VANLOC_THACH_ID,
  characterStats,
  createGold,
  createItem,
  equipSkillBonus,
  expandActive,
  fullSuite,
  getSkill,
  playerCombat,
  resolveHit,
  skillDamage,
  suiteSizeOf,
  vanlocSuites,
  type Bag,
  type Equipment,
} from '../packages/shared/src/index.ts';
import { World } from '../apps/server/src/world/World.ts';
import type { Sim } from '../apps/server/src/world/entity.ts';
import { handleVanLoc } from '../apps/server/src/world/vanloc.ts';
import { useToken } from '../apps/server/src/world/token.ts';

test('VANLOC_GOLD có đủ 270 món across 27 bộ và 12 môn phái (0 cho Tiêu Dao)', () => {
  assert.equal(VANLOC_GOLD.length, 270);
  const suites = vanlocSuites();
  assert.equal(suites.length, 27);
  for (const s of suites) {
    assert.equal(s.pieces.length, 10);
    assert.equal(suiteSizeOf(s.suite), 10);
    assert.ok(ITEMS[s.pieces[0].id]);
  }
  assert.equal(vanlocSuites('xiaoyao').length, 0);
  assert.equal(vanlocSuites('vuhontang').length, 2);
  assert.equal(vanlocSuites('huashan').length, 2);
});

test('suiteSizeOf phân biệt bộ HKMP 5 món và bộ Vân Lộc 10 món; expandActive kích hoạt ở 4 món', () => {
  // HKMP suite 1 = 5 món
  assert.equal(suiteSizeOf(1), 5);
  // Vân Lộc Thiếu Lâm Quyền suite 106 = 10 món
  const vlSuite = vanlocSuites('shaolin')[0];
  assert.equal(suiteSizeOf(vlSuite.suite), 10);

  const slots = ['amulet', 'helm', 'ring1', 'cuff', 'belt', 'armor', 'weapon', 'boot', 'pendant', 'ring2'] as const;
  const equip3: Equipment = {};
  for (let i = 0; i < 3; i++) {
    equip3[slots[i]] = createGold(vlSuite.pieces[i], `u${i}`, 10, () => 0.9);
  }
  assert.equal(fullSuite(equip3, vlSuite.suite), false);
  assert.equal(expandActive(equip3, vlSuite.suite, 0), false);
  assert.equal(equipSkillBonus(equip3, 0).per[14] ?? 0, 0);

  // Thêm món thứ 4 -> kích hoạt ExpandMagic1 (+1 skill #14 ở món 1)
  equip3[slots[3]] = createGold(vlSuite.pieces[3], 'u3', 10, () => 0.9);
  assert.equal(expandActive(equip3, vlSuite.suite, 0), true);
  assert.equal(equipSkillBonus(equip3, 0).per[14], 1);
  assert.equal(fullSuite(equip3, vlSuite.suite), false);

  // Mặc đủ 10 món -> fullSuite = true
  for (let i = 4; i < 10; i++) {
    equip3[slots[i]] = createGold(vlSuite.pieces[i], `u${i}`, 10, () => 0.9);
  }
  assert.equal(fullSuite(equip3, vlSuite.suite), true);
});

test('Công thức volam-3005: *_yan_* cộng vào sinh/nội lực, kháng, phục hồi và sorbdamage_yan_p', () => {
  const baseStats = characterStats({
    series: 'kim',
    level: 100,
    added: { str: 0, dex: 0, vit: 0, eng: 0 },
    bag: {},
    weapon: { kind: 'melee', min: 100, max: 200 },
  });
  const yanStats = characterStats({
    series: 'kim',
    level: 100,
    added: { str: 0, dex: 0, vit: 0, eng: 0 },
    bag: {
      lifemax_yan_v: [300, 0, 0],
      manamax_yan_v: [250, 0, 0],
      allres_yan_p: [18, 0, 0],
      fireres_yan_p: [25, 0, 0],
    },
    weapon: { kind: 'melee', min: 100, max: 200 },
  });
  assert.equal(yanStats.life, baseStats.life + 300);
  assert.equal(yanStats.mana, baseStats.mana + 250);
  assert.equal(yanStats.resist.cold, baseStats.resist.cold + 18);
  assert.equal(yanStats.resist.fire, baseStats.resist.fire + 18 + 25);

  const atk = playerCombat(baseStats, 100, 'kim', 0, {}, {});
  const defPlain = playerCombat(baseStats, 100, 'tho', 0, {}, {});
  const defSorb = playerCombat(baseStats, 100, 'tho', 0, { sorbdamage_yan_p: [30, 0, 0], fasthitrecover_yan_v: [40, 0, 0] }, {});
  assert.equal(defSorb.hitRecover, defPlain.hitRecover + 40);

  const sk = getSkill(1)!;
  const parts = skillDamage(sk, 1, sk.id, atk);
  const hitPlain = resolveHit(parts, { skill: sk, level: 1, attacker: atk, target: defPlain, targetLife: 5000, pvp: false }, () => 0.5);
  const hitSorb = resolveHit(parts, { skill: sk, level: 1, attacker: atk, target: defSorb, targetLife: 5000, pvp: false }, () => 0.5);
  assert.ok(hitPlain.dmg > 30);
  assert.equal(hitSorb.dmg, Math.max(1, hitPlain.dmg - 30));

  // anti_sorbdamage_yan_p triệt tiêu sorbdamage_yan_p
  const atkAnti = playerCombat(baseStats, 100, 'kim', 0, { anti_sorbdamage_yan_p: [30, 0, 0] }, {});
  const hitAnti = resolveHit(parts, { skill: sk, level: 1, attacker: atkAnti, target: defSorb, targetLife: 5000, pvp: false }, () => 0.5);
  assert.equal(hitAnti.dmg, hitPlain.dmg);
});

test('VANLOC_MATERIALS không còn bán trong Quân Nhu Quan (tongkim) hoặc GOLDEN_BOSS_SPECIAL_ITEMS (chỉ giữ tương thích ngược)', () => {
  assert.equal(SHOP_ITEMS.tongkim.some(it => it.id === VANLOC_LENH_ID), false);
  assert.equal(SHOP_ITEMS.tongkim.some(it => it.id === VANLOC_THACH_ID), false);
  assert.equal(GOLDEN_BOSS_SPECIAL_ITEMS.includes(VANLOC_LENH_ID), false);
  assert.equal(GOLDEN_BOSS_SPECIAL_ITEMS.includes(VANLOC_THACH_ID), false);
});

test('Server handleVanLoc: ghép Vân Lộc Lệnh, đổi trang bị Vân Lộc và trùng luyện', () => {
  const notices: string[] = [];
  const w = {
    meta: { id: 999999 },
    rules: { safe: true },
    hooks: {
      notify: (_s: Sim, msg: string) => notices.push(msg),
      log: () => {},
    },
  } as unknown as World;
  const bag: Bag = Array(BAG_SIZE).fill(null);
  const stones = createItem(ITEMS[VANLOC_THACH_ID], 'st-1');
  stones.qty = 15;
  bag[0] = stones;

  const sim = {
    id: 'p1',
    kind: 'player',
    dead: false,
    a: { x: 100, y: 100, stallTitle: '' },
    bag,
    money: 500_000,
    stats: { luck: 10 },
  } as unknown as Sim;

  // 1. Ghép 10 Vân Lộc Thạch + 20 vạn -> 1 Vân Lộc Lệnh
  assert.equal(handleVanLoc(w, sim, { op: 'craftToken' }), true, notices.join(' | '));
  assert.equal(sim.money, 500_000 - VANLOC_CRAFT.craftMoney);
  assert.equal(bag[0]?.qty, 5);
  assert.equal(bag.some(it => it?.def === VANLOC_LENH_ID), true);

  // 2. Đổi 1 Vân Lộc Lệnh -> 1 món Vân Lộc
  const targetId = vanlocSuites('shaolin')[0].pieces[0].id;
  assert.equal(handleVanLoc(w, sim, { op: 'exchange', itemId: targetId }), true);
  assert.equal(bag.some(it => it?.def === VANLOC_LENH_ID), false);
  const vlIdx = bag.findIndex(it => it?.def === targetId);
  assert.ok(vlIdx >= 0);

  // 3. Trùng luyện 3 Vân Lộc Thạch + 10 vạn -> vẫn giữ uid, trừ đá và tiền
  bag[vlIdx]!.gq = 5;
  const oldUid = bag[vlIdx]!.uid;
  assert.equal(handleVanLoc(w, sim, { op: 'reforge', bagIndex: vlIdx }), true);
  assert.equal(bag[vlIdx]!.uid, oldUid);
  assert.equal(bag[0]?.qty, 2);
  assert.equal(sim.money, 500_000 - VANLOC_CRAFT.craftMoney - VANLOC_CRAFT.reforgeMoney);

  // 4. Thiếu đá (còn 2 < 3) -> từ chối
  bag[vlIdx]!.gq = 5;
  assert.equal(handleVanLoc(w, sim, { op: 'reforge', bagIndex: vlIdx }), false);
  assert.ok(notices.some(n => n.includes('Cần 3 Trang Bị Thạch')));
});

test('Lệnh bài useToken vanlocMaterials: nhận 100 Vân Lộc Lệnh và 100 Vân Lộc Thạch', () => {
  const notices: string[] = [];
  const w = {
    meta: { id: 999999 },
    rules: { safe: true },
    hooks: {
      notify: (_s: Sim, msg: string) => notices.push(msg),
      log: () => {},
    },
  } as unknown as World;
  const bag: Bag = Array(BAG_SIZE).fill(null);
  bag[0] = { uid: 'tok-1', def: TOKEN_ITEM_ID };
  const sim = {
    id: 'p2',
    kind: 'player',
    dead: false,
    progress: { prog: { level: 100 } },
    a: { x: 100, y: 100, stallTitle: '' },
    bag,
    money: 0,
    stats: { luck: 5 },
  } as unknown as Sim;

  assert.equal(useToken(w, sim, 'vanlocMaterials'), true);
  const lenh = bag.find(it => it?.def === VANLOC_LENH_ID);
  const thach = bag.find(it => it?.def === VANLOC_THACH_ID);
  assert.equal(lenh?.qty, TOKEN.vanlocLenhQty);
  assert.equal(thach?.qty, TOKEN.vanlocThachQty);
  assert.ok(notices.some(n => n.includes('Vân Lộc Lệnh') && n.includes('Vân Lộc Thạch')));
});
