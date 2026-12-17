import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DISABLED_MAGIC_ATTRS,
  FILTER_SLOT_KEYS,
  ITEMS,
  MAGIC_ATTRIBS,
  MAGIC_KINDS,
  attrChoicesForSlot,
  attrRangeForSlot,
  enabledMagicAttribs,
  forgeChoices,
  forgeError,
  isMagicAttrEnabled,
  magicRange,
  rollFarmBotArmorLines,
  rollFarmBotWeaponLines,
  rollMagicLines,
  rollTrembleMagic,
  suggestForgeLines,
  type ItemKind,
} from '../packages/shared/src/index.js';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SAMPLE_BY_KIND: Record<ItemKind, string> = {
  melee: 'melee-0-10',
  range: 'range-0-10',
  armor: 'armor-0-10',
  ring: 'ring-0-10',
  amulet: 'amulet-0-10',
  boot: 'boot-0-10',
  belt: 'belt-0-10',
  helm: 'helm-0-10',
  cuff: 'cuff-0-10',
  pendant: 'pendant-0-10',
};

test('DISABLED_MAGIC_ATTRS chứa đúng 4 thuộc tính và isMagicAttrEnabled / enabledMagicAttribs lọc chính xác', () => {
  assert.deepEqual(
    [...DISABLED_MAGIC_ATTRS].sort(),
    ['ignoredefense_p', 'indestructible_b', 'staminamax_v', 'staminareplenish_v'],
  );

  for (const attr of DISABLED_MAGIC_ATTRS) {
    assert.equal(isMagicAttrEnabled(attr), false);
    assert.equal(isMagicAttrEnabled(attr, new Set()), true);
  }
  assert.equal(isMagicAttrEnabled('lifemax_v'), true);

  const enabled = enabledMagicAttribs();
  assert.ok(enabled.length > 0 && enabled.length < MAGIC_ATTRIBS.length);
  assert.ok(enabled.every(r => !DISABLED_MAGIC_ATTRS.has(r.attr)));
  assert.equal(enabledMagicAttribs(new Set()).length, MAGIC_ATTRIBS.length);
});

test('rollMagicLines không bao giờ sinh ra thuộc tính đã disable trên mọi loại trang bị', () => {
  const rng = mulberry32(20261217);
  for (const kind of MAGIC_KINDS) {
    const def = ITEMS[SAMPLE_BY_KIND[kind]];
    assert.ok(def, `Thiếu ItemDef mẫu cho ${kind}`);
    for (const luck of [0, 5, 60]) {
      for (let i = 0; i < 400; i++) {
        const series = i % 5;
        const lines = rollMagicLines(def, series, luck, rng);
        for (const [attr] of lines) {
          assert.ok(
            !DISABLED_MAGIC_ATTRS.has(attr),
            `${kind} (luck=${luck}) không được roll ra thuộc tính disable ${attr}`,
          );
        }
      }
    }
  }
});

test('khi enable trở lại (disabled rỗng), rollMagicLines và forgeChoices dùng lại bình thường', () => {
  const emptyDisabled = new Set<string>();
  const rng = mulberry32(991122);
  const seenWeapon = new Set<string>();
  const seenArmor = new Set<string>();
  const seenRing = new Set<string>();
  const weapon = ITEMS['melee-0-10']!;
  const armor = ITEMS['armor-0-10']!;
  const ring = ITEMS['ring-0-10']!;

  for (let i = 0; i < 3000; i++) {
    for (const [attr] of rollMagicLines(weapon, i % 5, 40, rng, emptyDisabled)) {
      seenWeapon.add(attr);
    }
    for (const [attr] of rollMagicLines(armor, i % 5, 40, rng, emptyDisabled)) {
      seenArmor.add(attr);
    }
    for (const [attr] of rollMagicLines(ring, i % 5, 40, rng, emptyDisabled)) {
      seenRing.add(attr);
    }
  }

  assert.ok(seenWeapon.has('ignoredefense_p'), 'Khi enable lại, vũ khí phải roll được ignoredefense_p');
  assert.ok(seenArmor.has('staminamax_v'), 'Khi enable lại, áo phải roll được staminamax_v');
  assert.ok(seenRing.has('staminareplenish_v'), 'Khi enable lại, nhẫn phải roll được staminareplenish_v');

  // Kiểm tra cả 4 thuộc tính xuất hiện lại trong forgeChoices và được forgeError chấp nhận khi enable lại
  const weaponChoicesReenabled = forgeChoices(weapon, 0, 0, emptyDisabled);
  const armorChoicesReenabled = forgeChoices(armor, 0, 0, emptyDisabled);
  const ringChoicesReenabled = forgeChoices(ring, 0, 0, emptyDisabled);
  for (const attr of ['ignoredefense_p', 'indestructible_b']) {
    const c = weaponChoicesReenabled.find(x => x.attr === attr);
    assert.ok(c, `Khi enable lại, forgeChoices vũ khí phải có ${attr}`);
    assert.equal(forgeError(weapon, 0, [[attr, c.max], null, null, null, null, null], emptyDisabled), null);
  }
  for (const attr of ['staminamax_v', 'indestructible_b']) {
    const c = armorChoicesReenabled.find(x => x.attr === attr);
    assert.ok(c, `Khi enable lại, forgeChoices áo phải có ${attr}`);
    assert.equal(forgeError(armor, 0, [[attr, c.max], null, null, null, null, null], emptyDisabled), null);
  }
  {
    const c = ringChoicesReenabled.find(x => x.attr === 'staminareplenish_v');
    assert.ok(c, 'Khi enable lại, forgeChoices nhẫn phải có staminareplenish_v');
    assert.equal(forgeError(ring, 0, [['staminareplenish_v', c.max], null, null, null, null, null], emptyDisabled), null);
  }
});

test('forgeChoices, forgeError và suggestForgeLines chặn 4 thuộc tính đã disable', () => {
  const weapon = ITEMS['melee-0-10']!;
  const armor = ITEMS['armor-0-10']!;
  const ring = ITEMS['ring-0-10']!;

  for (let pos = 0; pos < 6; pos++) {
    for (const c of forgeChoices(weapon, 0, pos)) {
      assert.ok(!DISABLED_MAGIC_ATTRS.has(c.attr));
    }
    for (const c of forgeChoices(armor, 0, pos)) {
      assert.ok(!DISABLED_MAGIC_ATTRS.has(c.attr));
    }
    for (const c of forgeChoices(ring, 0, pos)) {
      assert.ok(!DISABLED_MAGIC_ATTRS.has(c.attr));
    }
  }

  assert.ok(forgeError(weapon, 0, [['ignoredefense_p', 1], null, null, null, null, null]) !== null);
  assert.ok(forgeError(weapon, 0, [['indestructible_b', 1], null, null, null, null, null]) !== null);
  assert.ok(forgeError(armor, 0, [['staminamax_v', 100], null, null, null, null, null]) !== null);
  assert.ok(forgeError(ring, 0, [['staminareplenish_v', 10], null, null, null, null, null]) !== null);

  for (const kind of MAGIC_KINDS) {
    const def = ITEMS[SAMPLE_BY_KIND[kind]];
    assert.ok(def);
    for (let series = 0; series < 5; series++) {
      const lines = suggestForgeLines(def, series);
      assert.equal(forgeError(def, series, lines), null);
      for (const l of lines) {
        if (l) assert.ok(!DISABLED_MAGIC_ATTRS.has(l[0]), `suggestForgeLines(${kind}) không được gợi ý ${l[0]}`);
      }
    }
  }
});

test('rollTrembleMagic và rollFarmBot*Lines không sinh ra thuộc tính đã disable', () => {
  const rng = mulberry32(556677);
  for (const kind of MAGIC_KINDS) {
    const def = ITEMS[SAMPLE_BY_KIND[kind]];
    assert.ok(def);
    for (let i = 0; i < 150; i++) {
      const series = i % 5;
      for (const [attr] of rollTrembleMagic(def, series, 35, rng)) {
        assert.ok(!DISABLED_MAGIC_ATTRS.has(attr), `rollTrembleMagic(${kind}) không được ra ${attr}`);
      }
      if (kind === 'melee' || kind === 'range') {
        for (const [attr] of rollFarmBotWeaponLines(def, series, 'tianwang', rng)) {
          assert.ok(!DISABLED_MAGIC_ATTRS.has(attr), `rollFarmBotWeaponLines(${kind}) không được ra ${attr}`);
        }
      } else {
        for (const [attr] of rollFarmBotArmorLines(def, series, rng)) {
          assert.ok(!DISABLED_MAGIC_ATTRS.has(attr), `rollFarmBotArmorLines(${kind}) không được ra ${attr}`);
        }
      }
    }
  }
});

test('attrChoicesForSlot ẩn thuộc tính đã disable nhưng attrRangeForSlot và magicRange vẫn giữ cho đồ/bộ lọc cũ', () => {
  for (const slot of FILTER_SLOT_KEYS) {
    const choices = attrChoicesForSlot(slot);
    for (const c of choices) {
      assert.ok(!DISABLED_MAGIC_ATTRS.has(c.attr), `attrChoicesForSlot(${slot}) không được chứa ${c.attr}`);
    }
  }

  assert.ok(attrRangeForSlot('ignoredefense_p', 'weapon', 'visible') !== undefined);
  assert.ok(attrRangeForSlot('staminamax_v', 'armor', 'visible') !== undefined);
  assert.ok(magicRange('indestructible_b', true) !== undefined);
  assert.ok(magicRange('staminareplenish_v', true) !== undefined);
});
