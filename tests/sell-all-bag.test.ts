import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  BAG_PAGE_SIZE,
  BAG_SIZE,
  ITEMS,
  QUALITY,
  TOKEN,
  TOKEN_ITEM_ID,
  TOWN_PORTAL_ID,
  appraiseEquip,
  collectSellAllIndices,
  itemQty,
  sellPrice,
  type Bag,
  type Item,
} from '../packages/shared/src/index.js';
import type { World } from '../apps/server/src/world/World.js';
import type { Sim } from '../apps/server/src/world/entity.js';
import { sellItems } from '../apps/server/src/world/inventory.js';

const WEAPON_DEF = Object.values(ITEMS).find(d => d.kind === 'melee' && !d.id.startsWith('melee-5-') && !d.gold)!.id;
const ARMOR_DEF = Object.values(ITEMS).find(d => d.kind === 'armor' && !d.gold)!.id;
const BOOT_DEF = Object.values(ITEMS).find(d => d.kind === 'boot' && !d.gold)!.id;
const AMULET_DEF = Object.values(ITEMS).find(d => d.kind === 'amulet' && !d.gold)!.id;
const GOLD_DEF = Object.values(ITEMS).find(d => Boolean(d.gold))!.id;
const HORSE_DEF = Object.values(ITEMS).find(d => d.kind === 'horse')!.id;
const MASK_DEF = Object.values(ITEMS).find(d => d.kind === 'mask')!.id;

function makeBag(entries: [number, Item][]): Bag {
  const bag: Bag = Array(BAG_SIZE).fill(null);
  for (const [idx, item] of entries) bag[idx] = item;
  return bag;
}

function makeSampleEntries(): [number, Item][] {
  return [
    [0, { uid: 'keep-token', def: TOKEN_ITEM_ID }],
    [1, { uid: 'keep-portal', def: TOWN_PORTAL_ID }],
    [2, { uid: 'white-armor', def: ARMOR_DEF, q: QUALITY.normal }],
    [3, {
      uid: 'blue-1star',
      def: BOOT_DEF,
      q: QUALITY.magic,
      series: 1,
      magic: [['lifemax_v', 180], ['lightingres_p', 25, 1]],
    }],
    [4, {
      uid: 'blue-2star',
      def: BOOT_DEF,
      q: QUALITY.magic,
      series: 0,
      magic: [['fastwalkrun_p', 30], ['lifemax_v', 120]],
    }],
    [5, {
      uid: 'blue-3star',
      def: AMULET_DEF,
      q: QUALITY.magic,
      series: 2,
      magic: [['allres_p', 12], ['fireres_p', 12, 1], ['lifemax_v', 100]],
    }],
    [6, {
      uid: 'blue-4star',
      def: WEAPON_DEF,
      q: QUALITY.magic,
      series: 2,
      magic: [['attackspeed_v', 20], ['addcolddamage_v', 90, 1], ['stealmanaenhance_p', 8]],
    }],
    [7, {
      uid: 'blue-5star',
      def: WEAPON_DEF,
      q: QUALITY.magic,
      series: 2,
      magic: [['attackspeed_v', 30], ['addcolddamage_v', 90, 1], ['stealmanaenhance_p', 8]],
    }],
    [8, { uid: 'gold-item', def: GOLD_DEF, q: QUALITY.gold }],
    [9, { uid: 'purple-item', def: ARMOR_DEF, q: QUALITY.purple }],
    [10, { uid: 'plat-item', def: ARMOR_DEF, q: QUALITY.platinum }],
    [11, { uid: 'potion-stack', def: TOKEN.potionId, qty: 12 }],
    [12, { uid: 'skill-book', def: 'book-learn-90' }],
    [13, { uid: 'horse-item', def: HORSE_DEF }],
    [BAG_PAGE_SIZE * 4 + 3, { uid: 'mask-item', def: MASK_DEF }],
  ];
}

test('sample items match expected appraisal stars 1..5', () => {
  const map = new Map(makeSampleEntries().map(([, it]) => [it.uid, it]));
  assert.equal(appraiseEquip(map.get('white-armor'))?.stars, 1);
  assert.equal(appraiseEquip(map.get('blue-1star'))?.stars, 1);
  assert.equal(appraiseEquip(map.get('blue-2star'))?.stars, 2);
  assert.equal(appraiseEquip(map.get('blue-3star'))?.stars, 3);
  assert.equal(appraiseEquip(map.get('blue-4star'))?.stars, 4);
  assert.equal(appraiseEquip(map.get('blue-5star'))?.stars, 5);
  assert.equal(appraiseEquip(map.get('gold-item'))?.stars, 5);
  assert.equal(appraiseEquip(map.get('purple-item'))?.stars, 5);
  assert.equal(appraiseEquip(map.get('plat-item'))?.stars, 5);
  assert.equal(appraiseEquip(map.get('potion-stack')), null);
  assert.equal(appraiseEquip(map.get('skill-book')), null);
  assert.equal(appraiseEquip(map.get('horse-item')), null);
  assert.equal(appraiseEquip(map.get('mask-item')), null);
});

test('collectSellAllIndices mode "all" sells everything across all 5 pages except Thổ Địa Phù & Lệnh bài GM', () => {
  const entries = makeSampleEntries();
  const bag = makeBag(entries);
  const res = collectSellAllIndices(bag, 'all');

  const expectedEntries = entries.filter(([, it]) => it.def !== TOWN_PORTAL_ID && it.def !== TOKEN_ITEM_ID);
  assert.deepEqual(res.indices, expectedEntries.map(([idx]) => idx));
  assert.equal(res.count, expectedEntries.length);

  const expectedSilver = expectedEntries.reduce(
    (sum, [, it]) => sum + sellPrice(ITEMS[it.def]) * itemQty(it),
    0,
  );
  assert.equal(res.totalSilver, expectedSilver);
});

test('collectSellAllIndices modes star1..star4 filter strictly by appraisal stars and keep 5★, special & non-appraisal items', () => {
  const bag = makeBag(makeSampleEntries());

  assert.deepEqual(collectSellAllIndices(bag, 'star1').indices, [2, 3]);
  assert.deepEqual(collectSellAllIndices(bag, 'star2').indices, [2, 3, 4]);
  assert.deepEqual(collectSellAllIndices(bag, 'star3').indices, [2, 3, 4, 5]);
  assert.deepEqual(collectSellAllIndices(bag, 'star4').indices, [2, 3, 4, 5, 6]);
});

test('sellItems sells >35 items from collectSellAllIndices in one batch call while keeping Thổ Địa Phù & Lệnh bài GM', () => {
  const entries: [number, Item][] = [
    [0, { uid: 'keep-token', def: TOKEN_ITEM_ID }],
    [1, { uid: 'keep-portal', def: TOWN_PORTAL_ID }],
  ];
  for (let i = 2; i < 40; i++) {
    entries.push([i, { uid: `w-${i}`, def: ARMOR_DEF, q: QUALITY.normal }]);
  }
  const bag = makeBag(entries);
  const selection = collectSellAllIndices(bag, 'star1');
  assert.equal(selection.count, 38);

  const notices: string[] = [];
  const logs: string[] = [];
  const sim = {
    id: 'sess-1',
    charId: 'char-1',
    kind: 'player',
    dead: false,
    money: 0,
    bag,
    a: { stallTitle: '' },
  } as unknown as Sim;
  const world = {
    hooks: {
      notify: (_s: Sim, text: string) => { notices.push(text); },
      log: (_s: Sim, _kind: string, text: string) => { logs.push(text); },
    },
  } as unknown as World;

  const ok = sellItems(world, sim, selection.indices);
  assert.equal(ok, true);
  assert.equal(sim.money, selection.totalSilver);
  assert.equal(notices.length, 1);
  assert.equal(logs.length, 1);
  assert.match(notices[0] ?? '', /^Bán 38 món đồ:/);
  assert.equal(sim.bag![0]?.def, TOKEN_ITEM_ID);
  assert.equal(sim.bag![1]?.def, TOWN_PORTAL_ID);
  for (const idx of selection.indices) assert.equal(sim.bag![idx], null);
});

test('InventoryWindow uses sellBatch and avoids native window.confirm()', () => {
  const src = fs.readFileSync(path.resolve('apps/client/src/ui/windows/inventory.ts'), 'utf8');
  assert.equal(/\bconfirm\s*\(/.test(src), false);
  assert.ok(src.includes('sellBatch('), 'InventoryWindow phải gửi batch qua sellBatch()');
  assert.ok(src.includes('id="bag-sell-all"'), 'InventoryWindow phải có nút Bán hết');
});
