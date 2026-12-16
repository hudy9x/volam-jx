import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BAG_SIZE,
  ITEM_LIST,
  ITEMS,
  LAM_THUY_TINH_ID,
  LUC_THUY_TINH_ID,
  MAGIC_KINDS,
  QUALITY,
  TU_THUY_TINH_ID,
  createItem,
  findNextLevelDef,
  itemQty,
  trembleError,
  type Item,
} from '../packages/shared/src/index.js';
import { handleTremble } from '../apps/server/src/world/tremble.js';
import type { World } from '../apps/server/src/world/World.js';
import type { Sim } from '../apps/server/src/world/entity.js';

function makeSim(): Sim {
  return {
    id: 'p1',
    kind: 'player',
    dead: false,
    money: 100_000,
    bag: Array.from({ length: BAG_SIZE }, () => null),
    equip: {},
    a: { stallTitle: '', x: 0, y: 0 },
  } as unknown as Sim;
}

function makeWorld(town = true) {
  const notices: { text: string; tone?: string }[] = [];
  const world = {
    meta: { id: town ? 9999 : 9998, safe: town, pvp: false, raw: { entry: { x: 1, y: 1 } } },
    rules: { safe: town, pvp: false },
    hooks: {
      notify(_sim: Sim, text: string, tone?: string) {
        notices.push({ text, tone });
      },
    },
  } as unknown as World;
  return { world, notices };
}

test('findNextLevelDef: toàn bộ 486 trang bị MAGIC_KINDS cấp 1–9 đều tìm được cấp kế tiếp', () => {
  const magicDefs = ITEM_LIST.filter(d => MAGIC_KINDS.includes(d.kind) && !d.gold && !d.fixedMagic);
  let checked = 0;
  for (const d of magicDefs) {
    if (d.level >= 10) continue;
    checked++;
    const next = findNextLevelDef(d);
    assert.ok(next, `Thiếu cấp kế tiếp cho ${d.id}`);
    assert.equal(next.level, d.level + 1);
    assert.equal(next.kind, d.kind);
    assert.equal(next.type, d.type);
    assert.equal(next.sex ?? '', d.sex ?? '');
  }
  assert.equal(checked, 486);
});

test('trembleError: kiểm tra hợp lệ trang bị, loại Thủy Tinh, trùng hệ, cấp tối đa và bày bán', () => {
  const greenSword = {
    ...createItem(ITEMS['melee-0-5'], 'eq-1'),
    q: QUALITY.magic,
    series: 0,
    magic: [['attackspeed_v', 20]],
  } as Item;
  const maxSword = createItem(ITEMS['melee-0-10'], 'eq-max');
  const goldItem = createItem(ITEMS['gold-0'] ?? ITEM_LIST.find(it => it.gold)!, 'eq-gold');
  const lam = createItem(ITEMS[LAM_THUY_TINH_ID], 'c-lam');
  const tu = createItem(ITEMS[TU_THUY_TINH_ID], 'c-tu');
  const luc = createItem(ITEMS[LUC_THUY_TINH_ID], 'c-luc');

  assert.ok(trembleError(goldItem, tu, 'upgrade')?.includes('trắng hoặc xanh'));
  assert.ok(trembleError(maxSword, tu, 'upgrade')?.includes('tối đa'));
  assert.ok(trembleError(greenSword, lam, 'kim')?.includes('Kim'));
  assert.equal(trembleError(greenSword, lam, 'thuy'), null);
  assert.ok(trembleError(greenSword, lam, 'upgrade')?.includes('Tử Thủy Tinh'));
  assert.ok(trembleError(greenSword, tu, 'reroll')?.includes('Lục Thủy Tinh'));
  assert.equal(trembleError(greenSword, luc, 'reroll'), null);

  const priced: Item = { ...greenSword, stallPrice: { price: 1000, currency: 'money' } };
  assert.ok(trembleError(priced, luc, 'reroll')?.includes('bày bán'));
});

test('handleTremble — Tử Thủy Tinh: 10% thành công giữ nguyên dòng, 90% thất bại không mất đồ', () => {
  const { world } = makeWorld(true);
  const sim = makeSim();
  const sword: Item = {
    ...createItem(ITEMS['melee-0-5'], 'eq-sword'),
    q: QUALITY.magic,
    series: 2,
    magic: [
      ['attackspeed_v', 20],
      ['addcolddamage_v', 45, 1],
    ],
  };
  const tu = { ...createItem(ITEMS[TU_THUY_TINH_ID], 'c-tu'), qty: 2 };
  sim.bag![0] = sword;
  sim.bag![10] = tu;

  // Thất bại (rng >= 0.1)
  const failOut = handleTremble(world, sim, { equipBagIndex: 0, crystalBagIndex: 10, slot: 'upgrade' }, () => 0.5);
  assert.equal(failOut.handled, true);
  assert.equal(failOut.result?.ok, false);
  assert.equal(sim.bag![0]?.def, 'melee-0-5');
  assert.deepEqual(sim.bag![0]?.magic, sword.magic);
  assert.equal(itemQty(sim.bag![10]), 1);

  // Thành công (rng < 0.1)
  const okOut = handleTremble(world, sim, { equipBagIndex: 0, crystalBagIndex: 10, slot: 'upgrade' }, () => 0.05);
  assert.equal(okOut.handled, true);
  assert.equal(okOut.result?.ok, true);
  assert.equal(sim.bag![0]?.def, 'melee-0-6');
  assert.equal(sim.bag![0]?.q, QUALITY.magic);
  assert.equal(sim.bag![0]?.series, 2);
  assert.deepEqual(sim.bag![0]?.magic, sword.magic);
  assert.equal(sim.bag![10], null);
});

test('handleTremble — Tử Thủy Tinh: kiểm tra chỗ trống khi nâng cấp làm tăng kích thước ô (1x2 -> 1x3)', () => {
  const { world, notices } = makeWorld(true);
  const sim = makeSim();
  // melee-1-2 (size 1x2) -> melee-1-3 (size 1x3)
  sim.bag![0] = createItem(ITEMS['melee-1-2'], 'eq-blade');
  sim.bag![1] = createItem(ITEMS[TU_THUY_TINH_ID], 'c-tu');
  // Lấp toàn bộ các ô khác trong túi bằng đá 1x1 để không còn chỗ cho đồ 1x3
  for (let i = 2; i < BAG_SIZE; i++) {
    sim.bag![i] = createItem(ITEMS[LAM_THUY_TINH_ID], `fill-${i}`);
  }

  const blocked = handleTremble(world, sim, { equipBagIndex: 0, crystalBagIndex: 1, slot: 'upgrade' }, () => 0.01);
  assert.equal(blocked.handled, false);
  assert.ok(notices.at(-1)?.text.includes('chỗ trống'));
  assert.equal(itemQty(sim.bag![1]), 1); // Không trừ Thủy Tinh khi thiếu chỗ

  // Mở đủ chỗ ở cột 0 hàng 2 (index 12) để đồ 1x3 (0, 6, 12) vừa ngay tại chỗ
  sim.bag![6] = null;
  sim.bag![12] = null;
  const ok = handleTremble(world, sim, { equipBagIndex: 0, crystalBagIndex: 1, slot: 'upgrade' }, () => 0.01);
  assert.equal(ok.handled, true);
  assert.equal(ok.result?.ok, true);
  assert.equal(sim.bag![0]?.def, 'melee-1-3');
});

test('handleTremble — Lam Thủy Tinh đổi ngũ hành và roll lại toàn bộ dòng; Lục Thủy Tinh roll lại dòng giữ hệ', () => {
  const { world } = makeWorld(true);
  const sim = makeSim();
  const armor: Item = {
    ...createItem(ITEMS['armor-0-8'], 'eq-armor'),
    q: QUALITY.magic,
    series: 0,
    magic: [['lifemax_v', 100]],
  };
  sim.bag![0] = armor;
  sim.bag![2] = { ...createItem(ITEMS[LAM_THUY_TINH_ID], 'c-lam'), qty: 1 };
  sim.bag![3] = { ...createItem(ITEMS[LUC_THUY_TINH_ID], 'c-luc'), qty: 1 };

  const lamOut = handleTremble(world, sim, { equipBagIndex: 0, crystalBagIndex: 2, slot: 'hoa' });
  assert.equal(lamOut.handled, true);
  assert.equal(lamOut.result?.ok, true);
  assert.equal(sim.bag![0]?.series, 3);
  assert.equal(sim.bag![0]?.q, QUALITY.magic);
  assert.ok((sim.bag![0]?.magic?.length ?? 0) >= 1);
  assert.equal(sim.bag![2], null);

  const lucOut = handleTremble(world, sim, { equipBagIndex: 0, crystalBagIndex: 3, slot: 'reroll' });
  assert.equal(lucOut.handled, true);
  assert.equal(lucOut.result?.ok, true);
  assert.equal(sim.bag![0]?.series, 3);
  assert.equal(sim.bag![0]?.q, QUALITY.magic);
  assert.ok((sim.bag![0]?.magic?.length ?? 0) >= 1);
  assert.equal(sim.bag![3], null);
});

test('handleTremble — chặn ngoài thành thị, khi chết và khi đang bày bán', () => {
  const sim = makeSim();
  sim.bag![0] = createItem(ITEMS['armor-0-5'], 'eq-1');
  sim.bag![1] = createItem(ITEMS[LUC_THUY_TINH_ID], 'c-luc');

  const outside = makeWorld(false);
  assert.equal(handleTremble(outside.world, sim, { equipBagIndex: 0, crystalBagIndex: 1, slot: 'reroll' }).handled, false);

  const town = makeWorld(true);
  sim.dead = true;
  assert.equal(handleTremble(town.world, sim, { equipBagIndex: 0, crystalBagIndex: 1, slot: 'reroll' }).handled, false);

  sim.dead = false;
  sim.a.stallTitle = 'Bán đồ';
  assert.equal(handleTremble(town.world, sim, { equipBagIndex: 0, crystalBagIndex: 1, slot: 'reroll' }).handled, false);
});
