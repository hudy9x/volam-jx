import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BALANCED_MAP_SERIES,
  SERIES,
  decodeGrid,
  formatMapSeriesRates,
  isElementalMap,
  itemDef,
  mapSeriesRates,
  mulberry32,
  rollMapElement,
  seriesOf,
  type Element,
} from '@vltk/shared';
import type { Sim } from '../apps/server/src/world/entity.js';
import type { World } from '../apps/server/src/world/World.js';
import { dropLoot } from '../apps/server/src/world/systems/drops.js';

test('mapSeriesRates & isElementalMap classify elemental vs balanced maps accurately', () => {
  assert.equal(isElementalMap(9), true);
  assert.deepEqual(mapSeriesRates(9), [0.1, 0, 0, 0.6, 0.3]);

  assert.equal(isElementalMap(90), true);
  assert.deepEqual(mapSeriesRates(90), [0.8, 0, 0.2, 0, 0]);

  assert.equal(isElementalMap(21), true);
  assert.deepEqual(mapSeriesRates(21), [0.2, 0, 0, 0, 0.8]);

  for (const id of [321, 340, 2, 53]) {
    assert.equal(isElementalMap(id), false, `map ${id} must be balanced`);
    assert.deepEqual(mapSeriesRates(id), BALANCED_MAP_SERIES);
  }
});

test('formatMapSeriesRates uses decimal notation without % and sorts elemental maps descending', () => {
  const elemental = formatMapSeriesRates(9);
  assert.deepEqual(
    elemental.map(r => r.text),
    ['Hỏa 0.6', 'Thổ 0.3', 'Kim 0.1'],
  );
  assert.ok(elemental.every(r => !r.text.includes('%')));

  const balanced = formatMapSeriesRates(340);
  assert.deepEqual(
    balanced.map(r => r.text),
    ['Kim 0.2', 'Mộc 0.2', 'Thủy 0.2', 'Hỏa 0.2', 'Thổ 0.2'],
  );
  assert.ok(balanced.every(r => !r.text.includes('%')));
});

test('rollMapElement follows map series probabilities across 5000 deterministic rolls', () => {
  const rng1 = mulberry32(20261216);
  const counts90: Record<Element, number> = { kim: 0, moc: 0, thuy: 0, hoa: 0, tho: 0 };
  for (let i = 0; i < 5000; i++) counts90[rollMapElement(90, rng1)]++;
  assert.equal(counts90.moc, 0);
  assert.equal(counts90.hoa, 0);
  assert.equal(counts90.tho, 0);
  assert.ok(counts90.kim > 3800 && counts90.kim < 4200, `kim expected ~4000, got ${counts90.kim}`);
  assert.ok(counts90.thuy > 800 && counts90.thuy < 1200, `thuy expected ~1000, got ${counts90.thuy}`);

  const rng2 = mulberry32(987654);
  const counts340: Record<Element, number> = { kim: 0, moc: 0, thuy: 0, hoa: 0, tho: 0 };
  for (let i = 0; i < 5000; i++) counts340[rollMapElement(340, rng2)]++;
  for (const el of SERIES) {
    assert.ok(counts340[el] > 850 && counts340[el] < 1150, `balanced map 340 ${el} expected ~1000, got ${counts340[el]}`);
  }
});

test('dropLoot drops equipment matching the killed monster element', () => {
  const grid = decodeGrid(
    {
      kind: 'grid',
      cellSize: { width: 32, height: 32 },
      columns: 16,
      rows: 16,
      blockedBase64: Buffer.alloc((16 * 16) / 8, 0).toString('base64'),
    },
    { width: 16 * 32, height: 16 * 32 },
  );
  const fakeWorld = {
    now: 10_000,
    grid,
    ground: new Map(),
  } as unknown as World;

  const killer = {
    id: 'p1',
    kind: 'player',
    stats: { luck: 25 },
  } as unknown as Sim;

  for (const el of SERIES) {
    const expectedSeries = seriesOf(el);
    const monster = {
      id: `m-${el}`,
      kind: 'monster',
      element: el,
      a: { level: 90, boss: 1, series: el, x: 128, y: 128 },
      def: { id: 100, dummy: false },
    } as unknown as Sim;

    let checkedEquip = 0;
    for (let run = 0; run < 20; run++) {
      fakeWorld.ground.clear();
      dropLoot(fakeWorld, monster, killer);
      for (const drop of fakeWorld.ground.values()) {
        const it = drop.item;
        if (!it) continue;
        const def = itemDef(it);
        if (!def || def.gold || def.stack || def.fixedMagic || !['armor', 'helm', 'melee', 'range', 'amulet', 'ring', 'pendant', 'boot', 'belt', 'cuff'].includes(def.kind)) {
          continue;
        }
        assert.equal(it.series, expectedSeries, `Dropped item ${def.id} must match monster element ${el}`);
        checkedEquip++;
      }
    }
    assert.ok(checkedEquip >= 20, `Expected >= 20 dropped equipment items for element ${el}, got ${checkedEquip}`);
  }
});
