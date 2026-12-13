import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BAG_SIZE,
  ITEMS,
  SHOP_ITEMS,
  SHOP_OF,
  STATS,
  activeLuckBuffBonus,
  itemQty,
  newProgress,
  pruneLuckBuffs,
  usableItem,
} from '../packages/shared/src/index.js';
import { buyItem, useItem } from '../apps/server/src/world/inventory.js';
import { refreshStats } from '../apps/server/src/world/progress.js';
import { expireStates } from '../apps/server/src/world/systems/status.js';
import type { World } from '../apps/server/src/world/World.js';
import type { Sim } from '../apps/server/src/world/entity.js';

function makePlayerSim(id: string, name: string, team = '', money = 100_000): Sim {
  const sim = {
    id,
    kind: 'player',
    dead: false,
    money,
    bag: Array.from({ length: BAG_SIZE }, () => null),
    equip: {},
    skills: new Map(),
    states: new Map(),
    stateSig: '',
    hp: 100,
    mp: 100,
    baseDamage: [1, 2],
    weaponType: -1,
    a: {
      id,
      name,
      kind: 'player',
      faction: 'shaolin',
      series: 'kim',
      gender: 'male',
      level: 50,
      mounted: false,
      team,
      battleCamp: '',
      battleRank: 0,
      passiveFx: [],
      states: [],
      stateEnds: [],
      maxHp: 100,
      maxMp: 100,
    },
    progress: {
      series: 'kim',
      prog: newProgress('kim', 50),
      skillExp: new Map(),
    },
  } as unknown as Sim;
  refreshStats(sim, true);
  return sim;
}

function makeWorld(sims: Sim[]): { world: World; notices: Map<string, string[]>; progressCalls: string[] } {
  const notices = new Map<string, string[]>();
  const progressCalls: string[] = [];
  const world = {
    now: Date.now(),
    meta: { id: 999999, safe: true, pvp: false, raw: { entry: { x: 100, y: 100 } } },
    rules: { safe: true, pvp: false },
    sims: new Map(sims.map(s => [s.id, s])),
    hooks: {
      notify(sim: Sim, msg: string) {
        const list = notices.get(sim.id) ?? [];
        list.push(msg);
        notices.set(sim.id, list);
      },
      progress(sim: Sim) {
        progressCalls.push(sim.id);
      },
      log() {},
      inventory() {},
      skills() {},
      equip() {},
      vitals() {},
      states() {},
      transfer() {},
    },
  } as unknown as World;
  return { world, notices, progressCalls };
}

test('Quế Hoa Tửu và Thiên Sơn Bảo Lộ có trong Kỳ Trân Các với đúng giá lượng & thông số', () => {
  const g = ITEMS['guihuajiu'];
  const t = ITEMS['tianshanyulu'];
  assert.ok(g && t);

  assert.equal(g.name, 'Quế Hoa Tửu');
  assert.equal(g.price, 5000);
  assert.equal(g.knbPrice, undefined);
  assert.equal(g.icon, 'items/guihuajiu');
  assert.equal(g.luckElixir?.kind, 'guihuajiu');
  assert.equal(g.luckElixir?.luck, 20);
  assert.equal(g.luckElixir?.durationMs, 30 * 60_000);
  assert.equal(g.luckElixir?.party, true);
  assert.equal(usableItem(g), true);

  assert.equal(t.name, 'Thiên Sơn Bảo Lộ');
  assert.equal(t.price, 10000);
  assert.equal(t.knbPrice, undefined);
  assert.equal(t.icon, 'items/tianshanyulu');
  assert.equal(t.luckElixir?.kind, 'tianshanyulu');
  assert.equal(t.luckElixir?.luck, 10);
  assert.equal(t.luckElixir?.durationMs, 60 * 60_000);
  assert.equal(t.luckElixir?.party, undefined);
  assert.equal(usableItem(t), true);

  assert.equal(SHOP_OF['guihuajiu'], 'kytran');
  assert.equal(SHOP_OF['tianshanyulu'], 'kytran');
  assert.ok(SHOP_ITEMS.kytran.some(it => it.id === 'guihuajiu'));
  assert.ok(SHOP_ITEMS.kytran.some(it => it.id === 'tianshanyulu'));
});

test('mua & dùng Thiên Sơn Bảo Lộ + Quế Hoa Tửu cộng dồn, chia sẻ đồng đội và tự hết hạn', () => {
  const leader = makePlayerSim('p1', 'ĐộiTrưởng', 'team-a', 100_000);
  const mate = makePlayerSim('p2', 'ĐồngĐội', 'team-a', 100_000);
  const outsider = makePlayerSim('p3', 'NgườiNgoài', 'team-b', 100_000);
  const { world, notices } = makeWorld([leader, mate, outsider]);

  assert.equal(leader.stats?.luck, STATS.defaultLuck);
  assert.equal(buyItem(world, leader, 'tianshanyulu', 2), true);
  assert.equal(buyItem(world, leader, 'guihuajiu', 2), true);
  assert.equal(leader.money, 100_000 - 2 * 10_000 - 2 * 5_000);

  // Dùng Thiên Sơn Bảo Lộ: +10 may mắn cho bản thân (5 -> 15).
  const tsSlot = leader.bag!.findIndex(it => it?.def === 'tianshanyulu');
  assert.ok(tsSlot >= 0);
  assert.equal(useItem(world, leader, tsSlot), true);
  assert.equal(itemQty(leader.bag![tsSlot]), 1);
  assert.equal(leader.stats?.luck, STATS.defaultLuck + 10);
  assert.equal(mate.stats?.luck, STATS.defaultLuck);

  // Dùng Quế Hoa Tửu: +20 may mắn cộng dồn (15 -> 35) và áp dụng cho đồng đội cùng team (5 -> 25).
  const ghSlot = leader.bag!.findIndex(it => it?.def === 'guihuajiu');
  assert.ok(ghSlot >= 0);
  assert.equal(useItem(world, leader, ghSlot), true);
  assert.equal(itemQty(leader.bag![ghSlot]), 1);
  assert.equal(leader.stats?.luck, STATS.defaultLuck + 30);
  assert.equal(mate.stats?.luck, STATS.defaultLuck + 20);
  assert.equal(outsider.stats?.luck, STATS.defaultLuck);
  assert.ok(notices.get('p2')?.some(m => m.includes('Quế Hoa Tửu') && m.includes('+20')));

  // Tái sử dụng Thiên Sơn Bảo Lộ không cộng dồn thêm (+10 vẫn là +10, tổng +30).
  assert.equal(useItem(world, leader, tsSlot), true);
  assert.equal(leader.bag![tsSlot], null);
  assert.equal(leader.stats?.luck, STATS.defaultLuck + 30);

  // Hết hạn từng buff: prune & expireStates dọn sạch và trả luck về mặc định.
  const now = Date.now();
  leader.luckBuffs!.guihuajiu!.until = now - 1000;
  world.now = now;
  expireStates(world, leader);
  assert.equal(leader.luckBuffs?.guihuajiu, undefined);
  assert.ok(leader.luckBuffs?.tianshanyulu);
  assert.equal(leader.stats?.luck, STATS.defaultLuck + 10);

  leader.luckBuffs!.tianshanyulu!.until = now - 1000;
  expireStates(world, leader);
  assert.equal(leader.luckBuffs, undefined);
  assert.equal(leader.stats?.luck, STATS.defaultLuck);

  assert.equal(activeLuckBuffBonus({ guihuajiu: { until: now + 5000, luck: 20 }, tianshanyulu: { until: now - 1, luck: 10 } }, now), 20);
  assert.equal(pruneLuckBuffs({ guihuajiu: { until: now - 1, luck: 20 } }, now), undefined);
});
