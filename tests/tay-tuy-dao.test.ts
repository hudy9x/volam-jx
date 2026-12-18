import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  BAG_SIZE,
  GOLDEN_BOSS_SPECIAL_ITEMS,
  ITEMS,
  MONSTERS,
  NO_AUTO_RETURN_MAP_IDS,
  SHOP_ITEMS,
  SHOP_OF,
  TAYTUY_DROP_RATES,
  TAYTUY_MAP_ID,
  TAYTUY_STONE_IDS,
  THUY_TINH_IDS,
  TINH_HONG_ID,
  combatRulesAt,
  MAPS,
  findDaTauMilestoneSpec,
  itemQty,
  newProgress,
  pointsAtLevel,
  tierOf,
  createItem,
  type Item,
} from '../packages/shared/src/index.js';
import { handleTayTuy } from '../apps/server/src/world/taytuy.js';
import { refreshStats } from '../apps/server/src/world/progress.js';
import type { World } from '../apps/server/src/world/World.js';
import type { Sim } from '../apps/server/src/world/entity.js';

function bagWith(items: [string, number][]): (Item | null)[] {
  const bag: (Item | null)[] = Array.from({ length: BAG_SIZE }, () => null);
  let i = 0;
  for (const [id, qty] of items) {
    const it = createItem(ITEMS[id], `uid-${id}-${i}`);
    it.qty = qty;
    bag[i++] = it;
  }
  return bag;
}
const count = (sim: Sim, ids: readonly string[]) => (sim.bag as (Item | null)[]).reduce((n, it) => n + (it && ids.includes(it.def) ? itemQty(it) : 0), 0);

function makeSim(level = 60, faction = 'shaolin'): Sim {
  const sim = {
    id: 's1', kind: 'player', dead: false, money: 0, bag: bagWith([]), equip: {}, skills: new Map(), states: new Map(), stateSig: '', hp: 100, mp: 100, baseDamage: [1, 2], weaponType: -1, pending: null, path: [],
    a: { id: 's1', kind: 'player', faction, series: 'kim', gender: 'male', level, mounted: false, team: '', battleCamp: '', battleRank: 0, passiveFx: [], states: [], stateEnds: [], maxHp: 100, maxMp: 100, stallTitle: '' },
    progress: { series: 'kim', prog: { ...newProgress(), level }, skillExp: new Map() },
  } as unknown as Sim;
  refreshStats(sim, true);
  return sim;
}

function makeWorld(mapId: number) {
  const transfers: { map: number }[] = [];
  const world = {
    now: Date.now(), meta: { id: mapId, safe: true, pvp: false, raw: { entry: { x: 1, y: 1 } } }, rules: { safe: true, pvp: false },
    hooks: {
      notify() {}, progress() {}, inventory() {}, skills() {},
      transfer(_s: Sim, map: number) { transfers.push({ map }); },
    },
  } as unknown as World;
  return { world, transfers };
}

test('4 vật phẩm tẩy tủy: mua ở Kỳ Trân Các, không còn trong GOLDEN_BOSS_SPECIAL_ITEMS chung & giảm tỉ lệ rơi', () => {
  for (const id of TAYTUY_STONE_IDS) {
    assert.ok(ITEMS[id], id);
    assert.equal(SHOP_OF[id], 'kytran');
    assert.ok(SHOP_ITEMS.kytran.some(it => it.id === id));
    assert.equal(GOLDEN_BOSS_SPECIAL_ITEMS.includes(id), false);
    assert.ok(fs.existsSync(`apps/client/public/assets/${ITEMS[id].icon}.webp`), `icon ${id}`);
  }
  assert.equal(TAYTUY_DROP_RATES.blueBoss, 0.01);
  assert.equal(TAYTUY_DROP_RATES.goldenBoss, 0.15);
  assert.equal(TAYTUY_DROP_RATES.satThu, 0.05);
  assert.equal(TAYTUY_DROP_RATES.daTau, 0.03);
});

test('Dã Tẩu: mốc 50 / 70 / 100 thưởng kèm đá tẩy tủy đã giảm độ rơi', () => {
  assert.deepEqual(findDaTauMilestoneSpec(50)?.tayTuyStones, { thuyTinh: 0, tinhHong: 1 });
  assert.deepEqual(findDaTauMilestoneSpec(70)?.tayTuyStones, { thuyTinh: 1, tinhHong: 1 });
  assert.deepEqual(findDaTauMilestoneSpec(100)?.tayTuyStones, { thuyTinh: 1, tinhHong: 2 });
});

test('Map 242: không phải bãi luyện, vùng an toàn trung tâm, Cọc gỗ / Mộc nhân / Bao cát là dummy', () => {
  assert.ok(NO_AUTO_RETURN_MAP_IDS.has(TAYTUY_MAP_ID));
  for (const id of [413, 414, 415]) assert.equal(MONSTERS[id]?.dummy, true);
  const entry = MAPS[TAYTUY_MAP_ID].raw.entry;
  assert.equal(combatRulesAt(MAPS[TAYTUY_MAP_ID], entry).safe, true);
  const file = JSON.parse(fs.readFileSync('packages/shared/spawns/242.json', 'utf8'));
  assert.ok(file.auto === false && file.fixed.length >= 60);
  for (const f of file.fixed) assert.equal(combatRulesAt(MAPS[TAYTUY_MAP_ID], f).safe, false);
});

test('Lên đảo: từ chối khi cấp thấp / chưa vào phái / sai thành', () => {
  const low = makeSim(40); const a = makeWorld(78);
  assert.equal(handleTayTuy(a.world, low, { op: 'enter', mode: 'free' }), false);
  const noFac = makeSim(60, ''); assert.equal(handleTayTuy(a.world, noFac, { op: 'enter', mode: 'free' }), false);
  const ok = makeSim(60); const b = makeWorld(5);
  assert.equal(handleTayTuy(b.world, ok, { op: 'enter', mode: 'free' }), false);
  assert.equal(a.transfers.length + b.transfers.length, 0);
});

test('Lên đảo: miễn phí một lần, sau đó tốn đúng đá', () => {
  const sim = makeSim(); const { world, transfers } = makeWorld(78);
  assert.equal(handleTayTuy(world, sim, { op: 'enter', mode: 'free' }), true);
  assert.equal(sim.tayTuyMode, 'both'); assert.equal(sim.tayTuyFreeUsed, true); assert.equal(sim.tayTuyReturnMap, 78);
  assert.equal(transfers.at(-1)?.map, TAYTUY_MAP_ID);
  assert.equal(handleTayTuy(world, sim, { op: 'enter', mode: 'free' }), false);

  sim.bag = bagWith([['lam-thuytinh', 1], ['tu-thuytinh', 1]]);
  assert.equal(handleTayTuy(world, sim, { op: 'enter', mode: 'skills' }), false);
  assert.equal(count(sim, THUY_TINH_IDS), 2);
  sim.bag = bagWith([['lam-thuytinh', 1], ['tu-thuytinh', 1], ['luc-thuytinh', 2]]);
  assert.equal(handleTayTuy(world, sim, { op: 'enter', mode: 'skills' }), true);
  assert.equal(count(sim, THUY_TINH_IDS), 1); assert.equal(sim.tayTuyMode, 'skills');

  sim.bag = bagWith([[TINH_HONG_ID, 7]]);
  assert.equal(handleTayTuy(world, sim, { op: 'enter', mode: 'potential' }), true);
  assert.equal(count(sim, [TINH_HONG_ID]), 1); assert.equal(sim.tayTuyMode, 'potential');

  sim.bag = bagWith([[TINH_HONG_ID, 6], ['lam-thuytinh', 2]]);
  assert.equal(handleTayTuy(world, sim, { op: 'enter', mode: 'both' }), false);
  assert.equal(count(sim, [TINH_HONG_ID]), 6);
  sim.bag = bagWith([[TINH_HONG_ID, 6], ['lam-thuytinh', 3]]);
  assert.equal(handleTayTuy(world, sim, { op: 'enter', mode: 'both' }), true);
  assert.equal(count(sim, [TINH_HONG_ID]) + count(sim, THUY_TINH_IDS), 0);
});

test('Trên đảo: tẩy theo quyền, giữ kỹ năng 90/120/150, cộng nhanh tiềm năng, rời đảo', () => {
  const sim = makeSim(); const { world, transfers } = makeWorld(TAYTUY_MAP_ID);
  const high = Array.from({ length: 3000 }, (_, i) => i + 1).find(id => tierOf('shaolin', id)?.level === 90)!;
  assert.ok(high);
  sim.skills = new Map([[high, 5]]);
  sim.progress!.skillExp.set(high, 123);
  sim.tayTuyMode = 'potential'; sim.tayTuyReturnMap = 37;
  assert.equal(handleTayTuy(world, sim, { op: 'wash', what: 'skills' }), false);

  sim.tayTuyMode = 'skills';
  assert.equal(handleTayTuy(world, sim, { op: 'wash', what: 'skills' }), true);
  assert.equal(sim.skills.get(high), 5);
  assert.equal(sim.progress!.skillExp.get(high), 123);
  assert.equal(sim.progress!.prog.skillPoints, pointsAtLevel(60).skill);

  sim.progress!.prog.potentialPoints = 30;
  assert.equal(handleTayTuy(world, sim, { op: 'addStat', stat: 'str', amount: 20 }), true);
  assert.equal(sim.progress!.prog.potentialPoints, 10);
  assert.equal(handleTayTuy(world, sim, { op: 'addStat', stat: 'dex', amount: 500 }), true);
  assert.equal(sim.progress!.prog.potentialPoints, 0);
  assert.equal(handleTayTuy(world, sim, { op: 'addStat', stat: 'dex', amount: 10 }), false);

  assert.equal(handleTayTuy(world, sim, { op: 'leave' }), true);
  assert.equal(sim.tayTuyMode, null); assert.equal(transfers.at(-1)?.map, 37);
});
