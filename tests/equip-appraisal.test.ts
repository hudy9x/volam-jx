import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPRAISAL_CONFIG,
  ITEMS,
  QUALITY,
  appraiseEquip,
  type Item,
} from '../packages/shared/src/index.js';

const WEAPON_DEF = Object.values(ITEMS).find(d => d.kind === 'melee' && !d.id.startsWith('melee-5-') && !d.gold)!.id;
const DUAL_BLADE_DEF = Object.values(ITEMS).find(d => d.id.startsWith('melee-5-') && d.level === 10)!.id;
const ARMOR_DEF = Object.values(ITEMS).find(d => d.kind === 'armor' && !d.gold)!.id;
const BOOT_DEF = Object.values(ITEMS).find(d => d.kind === 'boot' && !d.gold)!.id;
const AMULET_DEF = Object.values(ITEMS).find(d => d.kind === 'amulet' && !d.gold)!.id;
const HELM_DEF = Object.values(ITEMS).find(d => d.kind === 'helm' && !d.gold)!.id;
const GOLD_DEF = Object.values(ITEMS).find(d => Boolean(d.gold))!.id;
const POTION_DEF = Object.values(ITEMS).find(d => d.kind === 'potion')!.id;
const HORSE_DEF = Object.values(ITEMS).find(d => d.kind === 'horse')!.id;

test('appraiseEquip bỏ qua vật phẩm không áp dụng, xử lý đồ trắng và đồ Hoàng Kim / Tím', () => {
  assert.equal(appraiseEquip(null), null);
  assert.equal(appraiseEquip({ uid: 'p1', def: POTION_DEF }), null);
  assert.equal(appraiseEquip({ uid: 'h1', def: HORSE_DEF }), null);

  const white = appraiseEquip({ uid: 'w1', def: ARMOR_DEF, q: QUALITY.normal });
  assert.equal(white?.tier, 'poor');
  assert.equal(white?.stars, 1);
  assert.equal(white?.label, '1 sao');
  assert.equal(white?.score, 0);

  const gold = appraiseEquip({ uid: 'g1', def: GOLD_DEF, q: QUALITY.gold });
  assert.equal(gold?.tier, 'extreme');
  assert.equal(gold?.stars, 5);
  assert.equal(gold?.label, '5 sao');
  assert.equal(gold?.special, true);
  assert.ok(gold?.notes[0]?.includes('Hoàng Kim'));

  const purple = appraiseEquip({ uid: 'pu1', def: ARMOR_DEF, q: QUALITY.purple });
  assert.equal(purple?.tier, 'extreme');
  assert.equal(purple?.stars, 5);
  assert.equal(purple?.label, '5 sao');
  assert.equal(purple?.special, true);
  assert.ok(purple?.notes[0]?.includes('Tím'));
});

test('appraiseEquip phân loại đúng 5 cấp độ (1 sao – 5 sao) và MAX 100%', () => {
  // 1 sao: Giày thiếu tốc chạy bị kẹp trần
  const slowBoot = appraiseEquip({
    uid: 'b-slow',
    def: BOOT_DEF,
    q: QUALITY.magic,
    series: 1,
    magic: [['lifemax_v', 180], ['lightingres_p', 25, 1]],
  });
  assert.equal(slowBoot?.tier, 'poor');
  assert.equal(slowBoot?.stars, 1);
  assert.equal(slowBoot?.label, '1 sao');
  assert.ok((slowBoot?.score ?? 99) < APPRAISAL_CONFIG.fairMin);

  // 2 sao: Giày tốc chạy 30% + SL vừa
  const fairBoot = appraiseEquip({
    uid: 'b-fair',
    def: BOOT_DEF,
    q: QUALITY.magic,
    series: 0,
    magic: [['fastwalkrun_p', 30], ['lifemax_v', 60]],
  });
  assert.equal(fairBoot?.tier, 'fair');
  assert.equal(fairBoot?.stars, 2);
  assert.equal(fairBoot?.label, '2 sao');

  // 3 sao: Dây chuyền Kháng tất cả cao + SL cao nhưng chưa đủ bộ 2 dòng
  const goodAmulet = appraiseEquip({
    uid: 'a-good',
    def: AMULET_DEF,
    q: QUALITY.magic,
    series: 2,
    magic: [['allres_p', 18], ['lifemax_v', 180]],
  });
  assert.equal(goodAmulet?.tier, 'good');
  assert.equal(goodAmulet?.stars, 3);
  assert.equal(goodAmulet?.label, '3 sao');

  // 4 sao: Vũ khí Thủy Tốc 20 (chưa MAX 30) + Băng sát 90 + Hút NL 8%
  const superbWeapon = appraiseEquip({
    uid: 'wp-sup',
    def: WEAPON_DEF,
    q: QUALITY.magic,
    series: 2,
    magic: [['attackspeed_v', 20], ['addcolddamage_v', 90, 1], ['stealmanaenhance_p', 8]],
  });
  assert.equal(superbWeapon?.tier, 'superb');
  assert.equal(superbWeapon?.stars, 4);
  assert.equal(superbWeapon?.label, '4 sao');

  // 5 sao: Vũ khí Thủy Tốc 30 MAX + Băng sát 90 + Hút NL 8%
  const extremeWeapon = appraiseEquip({
    uid: 'wp-ext',
    def: WEAPON_DEF,
    q: QUALITY.magic,
    series: 2,
    magic: [['attackspeed_v', 30], ['addcolddamage_v', 90, 1], ['stealmanaenhance_p', 8]],
  });
  assert.equal(extremeWeapon?.tier, 'extreme');
  assert.equal(extremeWeapon?.stars, 5);
  assert.equal(extremeWeapon?.label, '5 sao');
});

test('appraiseEquip kiểm tra Ngũ hành bộ Thủy, Song Đao và config tùy chỉnh', () => {
  // Áo Kim (đúng bộ Thủy): Phục hồi 40 MAX + Kháng độc 22% + SL 140 -> Cực
  const armorKim = appraiseEquip({
    uid: 'ar-kim',
    def: ARMOR_DEF,
    q: QUALITY.magic,
    series: 0,
    magic: [['fasthitrecover_v', 40], ['poisonres_p', 22, 1], ['lifemax_v', 140]],
  });
  assert.equal(armorKim?.tier, 'extreme');

  // Áo Thủy (lệch bộ Thủy) dù MAX hết -> dừng ở Tuyệt
  const armorThuy = appraiseEquip({
    uid: 'ar-thuy',
    def: ARMOR_DEF,
    q: QUALITY.magic,
    series: 2,
    magic: [['fasthitrecover_v', 40], ['fireres_p', 24, 1], ['stuntimereduce_p', 40, 1]],
  });
  assert.equal(armorThuy?.tier, 'superb');
  assert.ok(armorThuy?.notes.some(n => n.includes('lệch Ngũ hành')));

  // Song Đao có Băng sát ngoại bị giảm điểm
  const dualBlade: Item = {
    uid: 'db-1',
    def: DUAL_BLADE_DEF,
    q: QUALITY.magic,
    series: 2,
    magic: [['attackspeed_v', 30], ['addcolddamage_v', 90, 1], ['stealmanaenhance_p', 8]],
  };
  const dbRes = appraiseEquip(dualBlade);
  assert.ok(dbRes?.notes.some(n => n.includes('Song Đao')));
  assert.notEqual(dbRes?.tier, 'extreme');

  // Tùy chỉnh APPRAISAL_CONFIG thay đổi ngay kết quả
  const helm: Item = {
    uid: 'hm-1',
    def: HELM_DEF,
    q: QUALITY.magic,
    series: 2,
    magic: [['lifemax_v', 140], ['fireres_p', 22, 1], ['stuntimereduce_p', 40, 1]],
  };
  assert.equal(appraiseEquip(helm)?.tier, 'extreme');
  const strictCfg = { ...APPRAISAL_CONFIG, extremeSimplePct: 90 };
  assert.equal(appraiseEquip(helm, strictCfg)?.tier, 'superb');
});
