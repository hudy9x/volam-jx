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
const BELT_DEF = Object.values(ITEMS).find(d => d.kind === 'belt' && !d.gold)!.id;
const RING_DEF = Object.values(ITEMS).find(d => d.kind === 'ring' && !d.gold)!.id;
const PENDANT_DEF = Object.values(ITEMS).find(d => d.kind === 'pendant' && !d.gold)!.id;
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

  // 2 sao: Giày tốc chạy 30% + SL 120 (chưa có kháng)
  const fairBoot = appraiseEquip({
    uid: 'b-fair',
    def: BOOT_DEF,
    q: QUALITY.magic,
    series: 0,
    magic: [['fastwalkrun_p', 30], ['lifemax_v', 120]],
  });
  assert.equal(fairBoot?.tier, 'fair');
  assert.equal(fairBoot?.stars, 2);
  assert.equal(fairBoot?.label, '2 sao');

  // 3 sao: Dây chuyền Kháng tất cả 12% + Kháng hỏa 12%
  const goodAmulet = appraiseEquip({
    uid: 'a-good',
    def: AMULET_DEF,
    q: QUALITY.magic,
    series: 2,
    magic: [['allres_p', 12], ['fireres_p', 12, 1]],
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
  // Áo Kim (nhánh bù): Phục hồi 40 + Kháng độc 22% + SL 180 -> 5 sao
  const armorKim = appraiseEquip({
    uid: 'ar-kim',
    def: ARMOR_DEF,
    q: QUALITY.magic,
    series: 0,
    magic: [['fasthitrecover_v', 40], ['poisonres_p', 22, 1], ['lifemax_v', 180]],
  });
  assert.equal(armorKim?.tier, 'extreme');

  // Áo Thủy: Phục hồi 40 + Kháng hỏa 22% + Giảm choáng 40% ở dòng 2 & 4 -> 5 sao (mặc định requireSeriesForExtreme = false)
  const armorThuy = appraiseEquip({
    uid: 'ar-thuy',
    def: ARMOR_DEF,
    q: QUALITY.magic,
    series: 2,
    magic: [['fasthitrecover_v', 40], ['fireres_p', 22, 1], ['lifemax_v', 50], ['stuntimereduce_p', 40, 1]],
  });
  assert.equal(armorThuy?.tier, 'extreme');

  // Bật requireSeriesForExtreme = true -> Áo Thủy bị hạ xuống 4 sao do lệch Ngũ hành bộ Thủy
  const strictSeriesRes = appraiseEquip(
    {
      uid: 'ar-thuy-strict',
      def: ARMOR_DEF,
      q: QUALITY.magic,
      series: 2,
      magic: [['fasthitrecover_v', 40], ['fireres_p', 22, 1], ['lifemax_v', 50], ['stuntimereduce_p', 40, 1]],
    },
    { ...APPRAISAL_CONFIG, requireSeriesForExtreme: true },
  );
  assert.equal(strictSeriesRes?.tier, 'superb');
  assert.ok(strictSeriesRes?.notes.some(n => n.includes('lệch Ngũ hành')));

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
    magic: [['lifemax_v', 140], ['fireres_p', 24, 1], ['manamax_v', 110], ['stuntimereduce_p', 40, 1]],
  };
  assert.equal(appraiseEquip(helm)?.tier, 'extreme');
  const strictGateCfg = {
    ...APPRAISAL_CONFIG,
    slotGates: { ...APPRAISAL_CONFIG.slotGates, other: { ...APPRAISAL_CONFIG.slotGates.other, res: [18, 20, 25] as const } },
  };
  assert.equal(appraiseEquip(helm, strictGateCfg)?.tier, 'superb');
});

test('appraiseEquip kẹp trần 2 sao cho các case thực tế thiếu cổng & kiểm chứng bậc 3★/4★/5★ theo dòng 2 & 4', () => {
  // 1) Dây chuyền thiếu Kháng tất cả -> tối đa 2 sao
  const amuletNoAllRes = appraiseEquip({
    uid: 'img-1',
    def: AMULET_DEF,
    q: QUALITY.magic,
    series: 2,
    magic: [['lifemax_v', 37], ['fireres_p', 24, 1], ['manamax_v', 148], ['stuntimereduce_p', 40, 1]],
  });
  assert.equal(amuletNoAllRes?.stars, 2);

  // 2) Áo có Phục hồi 40 nhưng Kháng hỏa chỉ 4% -> tối đa 2 sao
  const armorLowRes = appraiseEquip({
    uid: 'img-2',
    def: ARMOR_DEF,
    q: QUALITY.magic,
    series: 2,
    magic: [['lifemax_v', 83], ['vitality_v', 3, 1], ['manamax_v', 25], ['fireres_p', 4, 1], ['fasthitrecover_v', 40], ['stuntimereduce_p', 20, 1]],
  });
  assert.equal(armorLowRes?.stars, 2);

  // 3) Giày Thiên Tàm Ngoa tốc chạy 24% + Kháng băng 21% + Trúng độc 40% -> tối đa 2 sao
  const bootLowSpeed = appraiseEquip({
    uid: 'img-3',
    def: BOOT_DEF,
    q: QUALITY.magic,
    series: 4,
    magic: [['manamax_v', 19], ['coldres_p', 21, 1], ['lifemax_v', 23], ['poisontimereduce_p', 40, 1], ['fastwalkrun_p', 24]],
  });
  assert.equal(bootLowSpeed?.stars, 2);

  // 4) Đai lưng Hỏa Làm chậm 40% + PTVL 4% + SL 80 + NL 40 -> tối đa 2 sao
  const beltLowRes = appraiseEquip({
    uid: 'img-4',
    def: BELT_DEF,
    q: QUALITY.magic,
    series: 3,
    magic: [['lifemax_v', 80], ['freezetimereduce_p', 40, 1], ['manamax_v', 40], ['physicsres_p', 4, 1]],
  });
  assert.equal(beltLowRes?.stars, 2);

  // 5) Dây chuyền 3★ (10/10), 4★ (15/15 ở dòng 2/4), 5★ (20/20 ở dòng 2/4)
  assert.equal(appraiseEquip({ uid: 'am-3', def: AMULET_DEF, q: QUALITY.magic, series: 2, magic: [['allres_p', 10], ['fireres_p', 10, 1]] })?.stars, 3);
  assert.equal(appraiseEquip({ uid: 'am-4', def: AMULET_DEF, q: QUALITY.magic, series: 2, magic: [['allres_p', 15], ['fireres_p', 15, 1]] })?.stars, 4);
  assert.equal(appraiseEquip({ uid: 'am-5', def: AMULET_DEF, q: QUALITY.magic, series: 2, magic: [['allres_p', 20], ['fireres_p', 20, 1]] })?.stars, 5);

  // 6) Áo 3★ (30+18), 4★ (40+20), 5★ (40+22+40 ở dòng 2 & 4)
  assert.equal(appraiseEquip({ uid: 'ar-3', def: ARMOR_DEF, q: QUALITY.magic, series: 2, magic: [['fasthitrecover_v', 30], ['fireres_p', 18, 1]] })?.stars, 3);
  assert.equal(appraiseEquip({ uid: 'ar-4', def: ARMOR_DEF, q: QUALITY.magic, series: 2, magic: [['fasthitrecover_v', 40], ['fireres_p', 20, 1]] })?.stars, 4);
  assert.equal(appraiseEquip({ uid: 'ar-5', def: ARMOR_DEF, q: QUALITY.magic, series: 2, magic: [['fasthitrecover_v', 40], ['fireres_p', 22, 1], ['lifemax_v', 50], ['stuntimereduce_p', 40, 1]] })?.stars, 5);

  // 7) Giày 3★ (30+16), 4★ (38+20), 5★ (40+24+30 ở dòng 2 & 4)
  assert.equal(appraiseEquip({ uid: 'bt-3', def: BOOT_DEF, q: QUALITY.magic, series: 4, magic: [['fastwalkrun_p', 30], ['coldres_p', 16, 1]] })?.stars, 3);
  assert.equal(appraiseEquip({ uid: 'bt-4', def: BOOT_DEF, q: QUALITY.magic, series: 4, magic: [['fastwalkrun_p', 38], ['coldres_p', 20, 1]] })?.stars, 4);
  assert.equal(appraiseEquip({ uid: 'bt-5', def: BOOT_DEF, q: QUALITY.magic, series: 4, magic: [['fastwalkrun_p', 40], ['coldres_p', 24, 1], ['lifemax_v', 50], ['poisontimereduce_p', 30, 1]] })?.stars, 5);

  // 8) Vị trí dòng 6 (pos = 5): Giảm hiệu ứng tụt xuống dòng 6 không được lên 4★/5★ trên Mũ
  const helmPos6 = appraiseEquip({
    uid: 'hm-pos6',
    def: HELM_DEF,
    q: QUALITY.magic,
    series: 2,
    magic: [['lifemax_v', 120], ['fireres_p', 24, 1], ['manamax_v', 80], ['vitality_v', 10, 1], ['lifereplenish_v', 3], ['stuntimereduce_p', 40, 1]],
  });
  assert.equal(helmPos6?.stars, 3);

  // 9) Nhánh bù: Nhẫn hệ Mộc (May mắn 10 + Kháng lôi 24 dòng 2/4 -> 5★), Ngọc bội Hỏa (SL 150 + Làm chậm 40 dòng 2 -> 4★), Nhẫn Kỹ năng +1 -> 4★
  assert.equal(appraiseEquip({ uid: 'rg-moc', def: RING_DEF, q: QUALITY.magic, series: 1, magic: [['lifemax_v', 50], ['lightingres_p', 24, 1], ['manamax_v', 50], ['lucky_v', 10, 1]] })?.stars, 5);
  assert.equal(appraiseEquip({ uid: 'pd-hoa', def: PENDANT_DEF, q: QUALITY.magic, series: 3, magic: [['lifemax_v', 150], ['freezetimereduce_p', 40, 1]] })?.stars, 4);
  assert.equal(appraiseEquip({ uid: 'rg-sk', def: RING_DEF, q: QUALITY.magic, series: 0, magic: [['allskill_v', 1]] })?.stars, 4);
});
