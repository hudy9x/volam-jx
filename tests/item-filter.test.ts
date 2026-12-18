import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AutoPlay,
  DEFAULT_AUTO,
  ITEMS,
  PRESET_VALUABLE_DEFAULT,
  QUALITY,
  classifyEquipQuality,
  describeFilter,
  evaluateItem,
  explainEquipQuality,
  normalizeAuto,
  shouldKeepBlueItem,
  validateFilter,
  type AutoHost,
  type Item,
  type ItemFilter,
} from '../packages/shared/src/index.js';

const WEAPON_DEF = Object.values(ITEMS).find(d => d.kind === 'melee' && !d.gold)!.id;
const ARMOR_DEF = Object.values(ITEMS).find(d => d.kind === 'armor' && !d.gold)!.id;
const BOOT_DEF = Object.values(ITEMS).find(d => d.kind === 'boot' && !d.gold)!.id;
const GOLD_DEF = Object.values(ITEMS).find(d => !!d.gold)!.id;

test('validateFilter từ chối vượt magicRange, sai ô, nhóm rỗng, vượt giới hạn', () => {
  const overMax = validateFilter({
    version: 1,
    slots: {
      boot: [{ id: 'g1', conditions: [{ attr: 'fastwalkrun_p', op: '>=', value: 999 }] }],
    },
  });
  assert.equal(overMax.ok, false);

  const wrongSlot = validateFilter({
    version: 1,
    slots: {
      boot: [{ id: 'g1', conditions: [{ attr: 'attackspeed_v', op: '>=', value: 20 }] }],
    },
  });
  assert.equal(wrongSlot.ok, false);

  const emptyGroup = validateFilter({
    version: 1,
    slots: { weapon: [{ id: 'g1', conditions: [] }] },
  });
  assert.equal(emptyGroup.ok, false);

  const valid = validateFilter({
    version: 1,
    name: 'Test filter',
    slots: {
      weapon: [
        {
          id: 'wp1',
          label: 'Tốc + hút',
          tier: 2,
          conditions: [
            { attr: 'attackspeed_v', op: '>=', value: 20 },
            { attr: 'steallifeenhance_p', op: '>=', value: 5 },
          ],
        },
      ],
    },
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.filter.slots.weapon?.length, 1);
    assert.ok(describeFilter(valid.filter).length >= 1);
  }
});

test('evaluateItem: AND trong group, OR giữa group, không cộng gộp nhiều dòng cùng attr', () => {
  const filter: ItemFilter = {
    version: 1,
    slots: {
      weapon: [
        {
          id: 'g-and',
          tier: 3,
          conditions: [
            { attr: 'attackspeed_v', op: '>=', value: 20 },
            { attr: 'steallifeenhance_p', op: '>=', value: 5 },
          ],
        },
        {
          id: 'g-or',
          tier: 1,
          conditions: [{ attr: 'addphysicsdamage_p', op: '>=', value: 60 }],
        },
      ],
    },
  };

  // Không cộng gộp hai dòng 10 + 10 thành 20
  const twoSmallSpeeds: Item = {
    uid: 'i1',
    def: WEAPON_DEF,
    q: QUALITY.magic,
    magic: [['attackspeed_v', 10], ['attackspeed_v', 10], ['steallifeenhance_p', 5]],
  };
  assert.equal(evaluateItem(twoSmallSpeeds, filter).matched, false);

  // Khớp group OR
  const hitOr: Item = {
    uid: 'i2',
    def: WEAPON_DEF,
    q: QUALITY.magic,
    magic: [['addphysicsdamage_p', 65]],
  };
  const r2 = evaluateItem(hitOr, filter);
  assert.equal(r2.matched, true);
  assert.equal(r2.best?.id, 'g-or');

  // Khớp group AND tier cao hơn
  const hitAnd: Item = {
    uid: 'i3',
    def: WEAPON_DEF,
    q: QUALITY.magic,
    magic: [['attackspeed_v', 25], ['steallifeenhance_p', 6], ['addphysicsdamage_p', 70]],
  };
  const r3 = evaluateItem(hitAnd, filter);
  assert.equal(r3.matched, true);
  assert.equal(r3.best?.tier, 3);
});

test('evaluateItem: xử lý dòng ẩn ngũ hành (assume-lit vs assume-dark vs activeHidden)', () => {
  const filter: ItemFilter = {
    version: 1,
    slots: {
      armor: [
        {
          id: 'stun',
          conditions: [{ attr: 'stuntimereduce_p', op: '>=', value: 30, line: 'hidden', onlyWhenActive: true }],
        },
      ],
    },
  };
  // Áo hệ Mộc (1), ẩn dòng 2 là stuntimereduce_p 40
  const armorWood: Item = {
    uid: 'a1',
    def: ARMOR_DEF,
    q: QUALITY.magic,
    series: 1,
    magic: [['lifemax_v', 50], ['stuntimereduce_p', 40, 1]],
  };

  // Không có equip: assume-lit sáng, assume-dark tối
  assert.equal(evaluateItem(armorWood, filter, { unknownActive: 'assume-lit' }).matched, true);
  assert.equal(evaluateItem(armorWood, filter, { unknownActive: 'assume-dark' }).matched, false);

  // Nhân vật hệ Thủy (2) sinh Mộc (1) -> sáng dòng ẩn đầu tiên
  assert.equal(evaluateItem(armorWood, filter, { charSeries: 2, equip: {}, slot: 'armor' }).matched, true);
  // Nhân vật hệ Kim (0) không sinh Mộc (1) và không có đồ kích hoạt -> tối
  assert.equal(evaluateItem(armorWood, filter, { charSeries: 0, equip: {}, slot: 'armor' }).matched, false);
});

test('evaluateItem: đồ trắng trả false, đồ Hoàng Kim đọc def.gold.lines', () => {
  const white: Item = { uid: 'w1', def: WEAPON_DEF, q: QUALITY.normal };
  assert.equal(evaluateItem(white, PRESET_VALUABLE_DEFAULT).matched, false);

  const goldFilter: ItemFilter = {
    version: 1,
    slots: {
      any: [{ id: 'gold-any', match: { quality: 'gold' }, conditions: [{ attr: 'lifemax_v', op: '>=', value: 1 }] }],
    },
  };
  const goldItem: Item = { uid: 'g1', def: GOLD_DEF, q: QUALITY.gold };
  const goldDefLines = ITEMS[GOLD_DEF]?.gold?.lines ?? [];
  const hasLifeMax = goldDefLines.some(([a]) => a === 'lifemax_v');
  assert.equal(evaluateItem(goldItem, goldFilter).matched, hasLifeMax);
});

test('PRESET_VALUABLE_DEFAULT giữ đồ xanh ngon và loại bỏ đồ xanh cấp thấp lởm (ca Tuệ Năng Sư)', () => {
  const lowJunkArmor: Item = {
    uid: 'j1',
    def: ARMOR_DEF,
    q: QUALITY.magic,
    series: 3,
    magic: [['lifemax_v', 20], ['damage2addmana_p', 3, 1]],
  };
  assert.equal(
    shouldKeepBlueItem(lowJunkArmor, { ...DEFAULT_AUTO, autoKeepValuable: true, autoSellAllBlue: false }),
    false,
  );

  const goodBoot: Item = {
    uid: 'b1',
    def: BOOT_DEF,
    q: QUALITY.magic,
    series: 2,
    magic: [['fastwalkrun_p', 32], ['fireres_p', 18, 1]],
  };
  assert.equal(
    shouldKeepBlueItem(goodBoot, { ...DEFAULT_AUTO, autoKeepValuable: true, autoSellAllBlue: false }),
    true,
  );
});

test('Round-trip normalizeAuto + tích hợp AutoPlay.sellJunk gộp 1 gói sellBatch', () => {
  const norm = normalizeAuto({
    autoUseItemFilter: true,
    autoItemFilter: PRESET_VALUABLE_DEFAULT,
    autoScavenge: true,
    autoScavengeMinMoney: 4000,
    autoScavengeTargetMoney: 25000,
  });
  assert.equal(norm.autoUseItemFilter, true);
  assert.ok(norm.autoItemFilter);
  assert.equal(norm.autoScavengeTargetMoney, 25000);

  const bag: (Item | null)[] = [
    { uid: 'keep-boot', def: BOOT_DEF, q: QUALITY.magic, series: 2, magic: [['fastwalkrun_p', 32], ['fireres_p', 18, 1]] },
    { uid: 'sell-armor', def: ARMOR_DEF, q: QUALITY.magic, magic: [['lifemax_v', 15], ['damage2addmana_p', 3, 1]] },
    { uid: 'sell-armor-2', def: ARMOR_DEF, q: QUALITY.magic, magic: [['manamax_v', 10]] },
  ];
  const soldBatches: number[][] = [];
  const host: AutoHost = {
    learnedSkills: () => [1],
    aura: () => {},
    self: () => ({ id: 's', x: 100, y: 100, isSelf: true, state: { kind: 'player', level: 75, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, boss: 0, sprite: '' } }),
    actors: () => [],
    safe: () => true,
    skillAt: () => null,
    usable: () => true,
    ready: () => true,
    cost: () => 0,
    range: () => 60,
    melee: () => true,
    cast: () => {},
    move: () => {},
    bag: () => bag,
    money: () => 50_000,
    use: () => {},
    sell: () => {},
    sellBatch: indices => { soldBatches.push(indices); },
    buy: () => {},
    wearable: () => true,
    drops: () => [],
    pickup: () => {},
    train: () => {},
    goTown: () => {},
    respawn: () => {},
    notice: () => {},
    stop: () => {},
  };

  const auto = new AutoPlay(host);
  auto.start();
  auto.update(1000, {
    ...norm,
    autoSellBlue: true,
    autoBuyPotion: false,
    autoMap: true,
  });

  // Bước 0 trong thành là sellJunk -> chỉ bán 2 món không khớp trong 1 gói sellBatch
  assert.deepEqual(soldBatches, [[1, 2]]);
});

test('classifyEquipQuality phân biệt trang bị xịn, trang bị kém và vật phẩm không áp dụng', () => {
  const potionDef = Object.values(ITEMS).find(d => d.kind === 'potion')!.id;
  const horseDef = Object.values(ITEMS).find(d => d.kind === 'horse')!.id;

  assert.equal(classifyEquipQuality(null), null);
  assert.equal(classifyEquipQuality({ uid: 'p1', def: potionDef }), null);
  assert.equal(classifyEquipQuality({ uid: 'h1', def: horseDef }), null);

  // Trang bị trắng -> kém
  assert.equal(classifyEquipQuality({ uid: 'w1', def: ARMOR_DEF, q: QUALITY.normal }), 'poor');

  // Hoàng kim & Tím -> xịn
  assert.equal(classifyEquipQuality({ uid: 'g1', def: GOLD_DEF, q: QUALITY.gold }), 'good');
  assert.equal(classifyEquipQuality({ uid: 'pu1', def: ARMOR_DEF, q: QUALITY.purple }), 'good');

  // Đồ xanh không đạt PRESET_VALUABLE_DEFAULT -> kém
  const poorBlue: Item = {
    uid: 'b-poor',
    def: BOOT_DEF,
    q: QUALITY.magic,
    magic: [['fastwalkrun_p', 10], ['lifemax_v', 40]],
  };
  assert.equal(classifyEquipQuality(poorBlue), 'poor');

  // Đồ xanh đạt PRESET_VALUABLE_DEFAULT (kể cả dòng ẩn) -> xịn
  const goodBluePreset: Item = {
    uid: 'b-good',
    def: BOOT_DEF,
    q: QUALITY.magic,
    magic: [['fastwalkrun_p', 30, 1]],
  };
  assert.equal(classifyEquipQuality(goodBluePreset), 'good');

  // Đồ xanh > 5 dòng -> xịn
  const sixLinesBlue: Item = {
    uid: 'b-6',
    def: ARMOR_DEF,
    q: QUALITY.magic,
    magic: [
      ['lifemax_v', 20],
      ['manamax_v', 20, 1],
      ['allres_p', 2],
      ['fasthitrecover_v', 10, 1],
      ['lifereplenish_v', 2],
      ['coldres_p', 5, 1],
    ],
  };
  assert.equal(classifyEquipQuality(sixLinesBlue), 'good');

  // Custom filter ghi đè đánh giá đồ xanh
  const customFilter: ItemFilter = {
    version: 1,
    slots: {
      boot: [{ id: 'boot-40', conditions: [{ attr: 'fastwalkrun_p', op: '>=', value: 40 }] }],
    },
  };
  assert.equal(classifyEquipQuality(goodBluePreset, customFilter), 'poor');
  assert.equal(classifyEquipQuality({ uid: 'b-40', def: BOOT_DEF, q: QUALITY.magic, magic: [['fastwalkrun_p', 40]] }, customFilter), 'good');
});

test('explainEquipQuality trả đầy đủ lý do cho Đồ xịn và Đồ kém', () => {
  const potionDef = Object.values(ITEMS).find(d => d.kind === 'potion')!.id;
  const horseDef = Object.values(ITEMS).find(d => d.kind === 'horse')!.id;

  assert.equal(explainEquipQuality(null), null);
  assert.equal(explainEquipQuality({ uid: 'p1', def: potionDef }), null);
  assert.equal(explainEquipQuality({ uid: 'h1', def: horseDef }), null);

  const gold = explainEquipQuality({ uid: 'g1', def: GOLD_DEF, q: QUALITY.gold });
  assert.deepEqual(gold, { tier: 'good', source: 'quality', reasons: ['Trang bị Hoàng Kim'] });

  const purple = explainEquipQuality({ uid: 'pu1', def: ARMOR_DEF, q: QUALITY.purple });
  assert.deepEqual(purple, { tier: 'good', source: 'quality', reasons: ['Trang bị Tím'] });

  const white = explainEquipQuality({ uid: 'w1', def: ARMOR_DEF, q: QUALITY.normal });
  assert.deepEqual(white, { tier: 'poor', source: 'quality', reasons: ['Trang bị trắng (không có dòng ma thuật)'] });

  const goodPreset = explainEquipQuality({
    uid: 'b-good',
    def: BOOT_DEF,
    q: QUALITY.magic,
    magic: [['fastwalkrun_p', 30, 1]],
  });
  assert.equal(goodPreset?.tier, 'good');
  assert.equal(goodPreset?.source, 'default-filter');
  assert.ok(goodPreset?.reasons.some(r => r.includes('30')));

  const sixLines = explainEquipQuality({
    uid: 'b-6',
    def: ARMOR_DEF,
    q: QUALITY.magic,
    magic: [
      ['lifemax_v', 20],
      ['manamax_v', 20, 1],
      ['allres_p', 2],
      ['fasthitrecover_v', 10, 1],
      ['lifereplenish_v', 2],
      ['coldres_p', 5, 1],
    ],
  });
  assert.equal(sixLines?.tier, 'good');
  assert.equal(sixLines?.source, 'default-filter');
  assert.ok(sixLines?.reasons[0]?.includes('> 5 dòng'));

  const poorPreset = explainEquipQuality({
    uid: 'b-poor',
    def: BOOT_DEF,
    q: QUALITY.magic,
    magic: [['fastwalkrun_p', 10], ['lifemax_v', 40]],
  });
  assert.equal(poorPreset?.tier, 'poor');
  assert.equal(poorPreset?.source, 'default-filter');
  assert.ok((poorPreset?.reasons.length ?? 0) > 0);

  const customFilter: ItemFilter = {
    version: 1,
    name: 'Bộ lọc giày 40',
    slots: {
      boot: [{ id: 'boot-40', conditions: [{ attr: 'fastwalkrun_p', op: '>=', value: 40 }] }],
    },
  };
  const customPoor = explainEquipQuality(
    { uid: 'b-30', def: BOOT_DEF, q: QUALITY.magic, magic: [['fastwalkrun_p', 30]] },
    customFilter,
  );
  assert.equal(customPoor?.tier, 'poor');
  assert.equal(customPoor?.source, 'custom-filter');
  assert.equal(customPoor?.filterName, 'Bộ lọc giày 40');
  assert.ok(customPoor?.reasons[0]?.includes('Bộ lọc giày 40'));

  const customGood = explainEquipQuality(
    { uid: 'b-40', def: BOOT_DEF, q: QUALITY.magic, magic: [['fastwalkrun_p', 40]] },
    customFilter,
  );
  assert.equal(customGood?.tier, 'good');
  assert.equal(customGood?.source, 'custom-filter');
  assert.equal(customGood?.filterName, 'Bộ lọc giày 40');
  assert.ok(customGood?.reasons.some(r => r.includes('40')));
});
