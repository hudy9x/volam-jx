import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  AUTO_DATAU_STALL_TIMEOUT_MS, AutoPlay, BAG_SIZE, DATAU_GROUP1_ITEM_PREFIXES, DEFAULT_AUTO, FORGEABLE_ITEMS, ITEMS, MAPS, QUALITY, SHOP_ITEMS,
  getDaTauGroup1Candidates, getDaTauNpcRawPos, rollDaTauQuest,
  type AutoActor, type AutoActorState, type AutoHost, type DaTauQuest, type Item, type StallDetailMsg,
} from '../packages/shared/src/index.js';
import type { Sim } from '../apps/server/src/world/entity.js';
import type { World } from '../apps/server/src/world/World.js';

const TEMP_DB_PATH = join(tmpdir(), `jx-test-datau-${process.pid}-${Date.now()}.json`);
process.env.DB_PATH = TEMP_DB_PATH;

test.after(() => {
  try { rmSync(TEMP_DB_PATH, { force: true }); } catch {}
});

function mockWorld(mapId = 37, safe = true): World {
  return {
    now: Date.now(),
    meta: MAPS[mapId],
    rules: { safe },
    hooks: {
      notify() {},
      log() {},
      announce() {},
      inventory() {},
    },
  } as unknown as World;
}

function mockPlayer(charId: string, level = 50, money = 100_000): Sim {
  return {
    id: `sess-${charId}`,
    charId,
    kind: 'player',
    money,
    bag: Array(BAG_SIZE).fill(null),
    bagSpill: [],
    equip: {},
    stats: { luck: 5 },
    progress: { prog: { level, exp: 0, hp: 500, mp: 500 } },
    a: { name: charId, faction: 'shaolin', level, x: MAPS[37].raw.entry.x, y: MAPS[37].raw.entry.y, stallTitle: '' },
  } as unknown as Sim;
}

test('Thợ Rèn bỏ trang bị cấp 9–10 nhưng FORGEABLE_ITEMS vẫn đủ cấp 1–10', () => {
  assert.ok(SHOP_ITEMS.smith.length > 0);
  assert.equal(SHOP_ITEMS.smith.some(it => it.level >= 9), false, 'SHOP_ITEMS.smith không được chứa đồ cấp 9–10');
  assert.ok(SHOP_ITEMS.smith.some(it => it.id === 'ring-0-8'), 'Đồ cấp 8 vẫn bán ở Thợ Rèn');
  assert.equal(SHOP_ITEMS.smith.some(it => it.id === 'ring-0-9'), false);
  assert.equal(SHOP_ITEMS.smith.some(it => it.id === 'ring-0-10'), false);

  for (const prefix of DATAU_GROUP1_ITEM_PREFIXES) {
    for (let lv = 1; lv <= 10; lv++) {
      assert.ok(FORGEABLE_ITEMS.some(it => it.id === `${prefix}-${lv}`), `FORGEABLE_ITEMS thiếu ${prefix}-${lv}`);
    }
  }
});

test('Mua đồ ở Thợ Rèn gán ngũ hành ngẫu nhiên (0..4) và chặn mua cấp 9–10', async () => {
  const { buyItem } = await import('../apps/server/src/world/inventory.js');
  const w = mockWorld(37, true);
  const sim = mockPlayer('test-buy-series', 50, 500_000);

  assert.equal(buyItem(w, sim, 'ring-0-9', 1), false, 'Không cho mua đồ cấp 9 ở Thợ Rèn');
  assert.equal(buyItem(w, sim, 'ring-0-10', 1), false, 'Không cho mua đồ cấp 10 ở Thợ Rèn');

  const seenSeries = new Set<number>();
  for (let i = 0; i < 40; i++) {
    sim.bag = Array(BAG_SIZE).fill(null);
    assert.equal(buyItem(w, sim, 'ring-0-3', 1), true);
    const bought = sim.bag[0]!;
    assert.ok(bought);
    assert.ok(Number.isInteger(bought.series) && bought.series! >= 0 && bought.series! <= 4, `series=${bought.series} không hợp lệ`);
    seenSeries.add(bought.series!);
  }
  assert.ok(seenSeries.size >= 2, 'Mua nhiều lần phải ra nhiều ngũ hành ngẫu nhiên');
});

test('rollDaTauQuest sinh nhiệm vụ thu thập Nhóm 1 đúng dải cấp', () => {
  const q25 = rollDaTauQuest(25, () => 0.72);
  assert.equal(q25.kind, 'item');
  assert.ok(q25.itemId && q25.itemId.endsWith('-3'), `Cấp 25 phải ra bậc 3, nhận ${q25.itemId}`);

  const cands85 = getDaTauGroup1Candidates(85);
  assert.ok(cands85.some(id => id.endsWith('-9')), 'Cấp 85 phải có trang sức bậc 9');
  assert.equal(cands85.some(id => id.endsWith('-10')), false, 'Cấp 85 chưa ra bậc 10');

  const cands95 = getDaTauGroup1Candidates(95);
  assert.ok(cands95.some(id => id.endsWith('-10')), 'Cấp 95 phải có trang sức bậc 10');
});

test('datauComplete kiểm tra túi và ưu tiên thu hồi trang sức trắng không định giá', async () => {
  const { db } = await import('../apps/server/src/account/db.js');
  const { ActivityManager } = await import('../apps/server/src/world/activities.js');
  const charId = 'test-datau-item-complete';
  const npcPos = getDaTauNpcRawPos(37)!;
  const quest: DaTauQuest = {
    id: 'item-test-1',
    kind: 'item',
    title: 'Tìm Tổ Mẫu Lục Giới Chỉ',
    desc: 'Tìm 1 cái Tổ Mẫu Lục Giới Chỉ giao cho Bạch Bào Tẩu.',
    itemId: 'ring-0-6',
    target: 1,
    progress: 0,
    rewardExp: 50_000,
    rewardMoney: 20_000,
  };
  db.addUser({
    username: 'acc-test',
    salt: 's',
    hash: 'h',
    characters: [],
  });
  db.addCharacter({
    id: charId,
    owner: 'acc-test',
    name: charId,
    gender: 'male',
    faction: 'shaolin',
    mapId: 37,
    x: npcPos.x,
    y: npcPos.y,
    money: 100_000,
    knb: 0,
    progress: { level: 60, exp: 0, hp: 500, mp: 500, potential: 0, skillPts: 0, str: 20, dex: 20, vit: 20, eng: 20 },
    skills: {},
    bag: [],
    equip: {},
    activities: {
      dayKey: new Date().toISOString().slice(0, 10),
      satThu: { targetBossId: null, completedToday: 0, totalCompleted: 0 },
      daTau: { active: quest, completedToday: 0, streak: 0, totalCompleted: 0, claimedMilestones: [] },
      luckyNumber: { spinsToday: 0, totalSpins: 0, totalWins: 0 },
      phongLangDo: { runsToday: 0, bossKills: 0 },
      vuotAi: { completedToday: 0, totalCleared: 0 },
    },
  } as unknown as Parameters<typeof db.addCharacter>[0]);

  try {
    const am = new ActivityManager(() => []);
    const w = mockWorld(37, true);
    const sim = mockPlayer(charId, 60, 100_000);
    sim.a.x = npcPos.x;
    sim.a.y = npcPos.y;

    // Thiếu item -> từ chối
    const failRes = am.handleAction(w, sim, { op: 'datauComplete', rewardChoice: 'money' });
    assert.equal(failRes.ok, false);

    // Có 1 món xanh và 1 món trắng -> ưu tiên xóa món trắng
    sim.bag![0] = { uid: 'blue-1', def: 'ring-0-6', q: QUALITY.magic, magic: [['lifemax_v', 50]] };
    sim.bag![1] = { uid: 'white-1', def: 'ring-0-6', q: QUALITY.normal };
    const okRes = am.handleAction(w, sim, { op: 'datauComplete', rewardChoice: 'money' });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.invChanged, true);
    assert.equal(sim.bag![0]?.uid, 'blue-1', 'Phải giữ lại món xanh');
    assert.equal(sim.bag![1], null, 'Phải tiêu thụ món trắng');
  } finally {
    db.deleteUser('acc-test');
  }
});

test('AutoPlay bảo vệ item Dã Tẩu khi sellJunk và tự mua ở Thợ Rèn / Sạp hàng (< 30 msg/s)', () => {
  const self: AutoActor & { state: AutoActorState } = {
    id: 'self',
    x: 100,
    y: 100,
    isSelf: true,
    state: {
      kind: 'player',
      level: 85,
      hp: 1000,
      maxHp: 1000,
      mp: 1000,
      maxMp: 1000,
      boss: 0,
      sprite: '',
      faction: 'shaolin',
    },
  };
  let bag: (Item | null)[] = [
    { uid: 'keep-quest', def: 'ring-0-3', q: QUALITY.normal },
    { uid: 'sell-other', def: 'armor-0-3', q: QUALITY.normal },
  ];
  let money = 100_000;
  let safe = true;
  let activeQuest: DaTauQuest | null = {
    id: 'q-smith',
    kind: 'item',
    title: 'Tìm Phù Dung Thạch Giới Chỉ',
    desc: '',
    itemId: 'ring-0-3',
    target: 1,
    progress: 0,
    rewardExp: 10_000,
    rewardMoney: 5_000,
  };
  const actors: AutoActor[] = [];
  const sold: number[] = [];
  const bought: Array<{ defId: string; count: number }> = [];
  const inspected: string[] = [];
  const stallBought: Array<{ seller: string; uid: string; price: number }> = [];
  let detailState: { detail: StallDetailMsg | null; version: number } = { detail: null, version: 0 };

  const host: AutoHost = {
    learnedSkills: () => [],
    aura: () => {},
    self: () => self,
    actors: () => actors,
    safe: () => safe,
    skillAt: () => 1,
    usable: () => true,
    ready: () => true,
    cost: () => 0,
    range: () => 100,
    melee: () => true,
    cast: () => {},
    move: (x, y) => { self.x = x; self.y = y; },
    bag: () => bag,
    money: () => money,
    use: () => {},
    sell: i => sold.push(i),
    buy: (defId, count) => { bought.push({ defId, count }); },
    wearable: () => false,
    drops: () => [],
    pickup: () => {},
    train: () => {},
    goTown: () => { safe = true; },
    respawn: () => {},
    mapId: () => 37,
    daTauState: () => ({ active: activeQuest, completedToday: 0, shxtPieces: 0 }),
    daTauNpc: () => ({ x: 0, y: 0 }),
    smithNpc: () => ({ x: 100, y: 100 }),
    stallInspect: charId => {
      inspected.push(charId);
      detailState = {
        version: detailState.version + 1,
        detail: {
          charId,
          sellerName: 'BotShop',
          stallTitle: 'Bán đồ',
          mapId: 37,
          open: true,
          items: [{ uid: 'stall-r9', def: 'ring-0-9', q: QUALITY.normal }],
          prices: { 'stall-r9': { price: 25_000, currency: 'money' } },
        },
      };
    },
    stallBuy: (seller, uid, price) => {
      stallBought.push({ seller, uid, price });
      bag.push({ uid, def: 'ring-0-9', q: QUALITY.normal });
    },
    stallDetail: () => detailState,
    activityAction: () => {},
    notice: () => {},
    stop: () => {},
  };

  const auto = new AutoPlay(host);
  const opts = { ...DEFAULT_AUTO, autoDaTau: true, autoDaTauBuySmith: true, autoDaTauBuyStall: true, autoJunk: true, autoBuff: false };

  // 1. sellJunk bảo vệ ring-0-3 đang làm nhiệm vụ (ngoài thành junkGap = 600_000 ms)
  safe = false;
  activeQuest = {
    id: 'q-keep-test',
    kind: 'item',
    title: 'Tìm Phù Dung Thạch Giới Chỉ',
    desc: '',
    itemId: 'ring-0-3',
    target: 2,
    progress: 0,
    rewardExp: 10_000,
    rewardMoney: 5_000,
  };
  auto.start();
  auto.update(601_000, { ...opts, autoDaTauBuySmith: false, autoDaTauBuyStall: false });
  assert.deepEqual(sold, [1], 'Chỉ được bán armor-0-3, phải giữ lại ring-0-3');

  // 2. Nhiệm vụ chưa có ring-0-3 -> tự mua ở Thợ Rèn
  safe = true;
  activeQuest = {
    id: 'q-smith',
    kind: 'item',
    title: 'Tìm Phù Dung Thạch Giới Chỉ',
    desc: '',
    itemId: 'ring-0-3',
    target: 1,
    progress: 0,
    rewardExp: 10_000,
    rewardMoney: 5_000,
  };
  bag = [];
  auto.update(603_000, opts); // chạy về chỗ Thợ Rèn nếu đang ở xa sau khi roam
  auto.update(605_000, opts);
  assert.deepEqual(bought, [{ defId: 'ring-0-3', count: 1 }]);

  // 3. Nhiệm vụ cần ring-0-9 (Thợ Rèn không bán) -> đi kiểm tra sạp và mua ở sạp
  activeQuest = {
    id: 'q-stall',
    kind: 'item',
    title: 'Tìm Lam Bảo Thạch Giới Chỉ',
    desc: '',
    itemId: 'ring-0-9',
    target: 1,
    progress: 0,
    rewardExp: 50_000,
    rewardMoney: 20_000,
  };
  actors.push({
    id: 'seller-1',
    x: 120,
    y: 120,
    isSelf: false,
    state: {
      kind: 'player',
      level: 80,
      hp: 1000,
      maxHp: 1000,
      mp: 1000,
      maxMp: 1000,
      boss: 0,
      sprite: '',
      stallTitle: 'Bán nhẫn 9',
    },
  });
  auto.update(607_000, opts);
  assert.deepEqual(inspected, ['seller-1']);
  auto.update(609_000, opts);
  assert.deepEqual(stallBought, [{ seller: 'seller-1', uid: 'stall-r9', price: 25_000 }]);

  // Kiểm tra tổng lệnh gửi đi trong vài giây rất nhỏ, an toàn xa dưới 30 msg/s
  assert.ok(bought.length + inspected.length + stallBought.length <= 5);
});

test('AutoPlay Phương án A: nhiệm vụ item dò hết 3 thành không có hàng sẽ tự hủy ngay, không gọi train()', () => {
  for (const shxtPieces of [0, 120]) {
    let curMap = 78;
    const actions: any[] = [];
    let trainCalls = 0;
    const teleports: number[] = [];
    const self: AutoActor = {
      id: 'self', x: 100, y: 100, isSelf: true,
      state: { kind: 'player', faction: 'shaolin', level: 80, hp: 1000, maxHp: 1000, mp: 1000, maxMp: 1000, boss: 0, sprite: '' },
    };
    const q: DaTauQuest = {
      id: `q-item-miss-${shxtPieces}`, kind: 'item', title: 'Tìm Lam Bảo Thạch Giới Chỉ', desc: '',
      itemId: 'ring-0-9', target: 1, progress: 0, rewardExp: 50_000, rewardMoney: 20_000,
    };
    const host: AutoHost = {
      learnedSkills: () => [1], aura: () => {}, self: () => self, actors: () => [self],
      safe: () => true, mapId: () => curMap, prepareCombat: () => false,
      skillAt: () => 1, usable: () => true, ready: () => true, cost: () => 0, range: () => 80, melee: () => true,
      cast: () => {}, move: () => {}, bag: () => [], money: () => 50_000,
      use: () => {}, sell: () => {}, buy: () => {}, wearable: () => false,
      drops: () => [], pickup: () => {},
      train: () => { trainCalls++; },
      teleport: (id) => {
        teleports.push(id);
        curMap = id;
        auto.start(); // mô phỏng chuyển phòng giữa 3 thành phải giữ nguyên daTauStallVisitedCities
      },
      goTown: () => {}, respawn: () => {},
      daTauState: () => ({ active: q, completedToday: 0, streak: 2, totalCompleted: 2, claimedMilestones: [], shxtPieces }),
      daTauNpc: () => ({ x: 100, y: 100 }),
      stallInspect: () => {},
      stallBuy: () => {},
      stallDetail: () => ({ version: 0, detail: null }),
      activityAction: (msg) => actions.push(msg),
      notice: () => {}, stop: () => {},
    };
    const auto = new AutoPlay(host);
    const opts = { ...DEFAULT_AUTO, autoDaTau: true, autoDaTauBuySmith: true, autoDaTauBuyStall: true, autoBuff: false };
    auto.start();
    // 78 -> teleport(37) -> teleport(1) -> duyệt xong 1 -> hủy ngay
    auto.update(10_000, opts);
    auto.update(20_000, opts);
    auto.update(30_000, opts);
    assert.deepEqual(teleports, [37, 1]);
    assert.equal(trainCalls, 0, 'Không được rơi sang train() gây lặp về thành <-> ra bãi');
    assert.deepEqual(actions, [{ op: shxtPieces >= 100 ? 'datauCancelShxt' : 'datauCancel' }]);
  }
});

test('AutoPlay tự hủy Dã Tẩu khi quá lâu không có tiến độ (kill 5 phút, map_find 10 phút)', () => {
  const self: AutoActor = {
    id: 'self', x: 100, y: 100, isSelf: true,
    state: { kind: 'player', faction: 'shaolin', level: 40, hp: 1000, maxHp: 1000, mp: 1000, maxMp: 1000, boss: 0, sprite: '' },
  };
  let curMap = 4;
  let activeQuest: DaTauQuest = {
    id: 'q-kill-stall', kind: 'kill', title: 'Đánh quái', desc: '', mapId: 4, target: 20, progress: 0, rewardExp: 1000, rewardMoney: 100,
  };
  const actions: any[] = [];
  const host: AutoHost = {
    learnedSkills: () => [1], aura: () => {}, self: () => self, actors: () => [self],
    safe: () => false, mapId: () => curMap, prepareCombat: () => false,
    skillAt: () => 1, usable: () => true, ready: () => true, cost: () => 0, range: () => 80, melee: () => true,
    cast: () => {}, move: () => {}, bag: () => [], money: () => 50_000,
    use: () => {}, sell: () => {}, buy: () => {}, wearable: () => false,
    drops: () => [], pickup: () => {}, train: () => {}, teleport: () => {}, goTown: () => {}, respawn: () => {},
    daTauState: () => ({ active: activeQuest, completedToday: 0, streak: 1, totalCompleted: 1, claimedMilestones: [], shxtPieces: 0 }),
    activityAction: (msg) => actions.push(msg),
    notice: () => {}, stop: () => {},
  };
  const auto = new AutoPlay(host);
  const opts = { ...DEFAULT_AUTO, autoDaTau: true, autoBuff: false };
  auto.start();

  // 1. Khởi tạo ở t = 10_000; tới phút thứ 4 tăng tiến độ -> reset đồng hồ không hủy
  auto.update(10_000, opts);
  activeQuest.progress = 1;
  auto.update(10_000 + 4 * 60_000, opts);
  assert.equal(actions.length, 0);

  // Chưa đủ 5 phút kể từ lần tăng tiến độ (t = 10_000 + 8m) -> chưa hủy
  auto.update(10_000 + 8 * 60_000, opts);
  assert.equal(actions.length, 0);

  // Đủ 5 phút kể từ lần tăng tiến độ cuối -> hủy
  auto.update(10_000 + 4 * 60_000 + AUTO_DATAU_STALL_TIMEOUT_MS.kill, opts);
  assert.deepEqual(actions, [{ op: 'datauCancel' }]);

  // 2. map_find có ngưỡng 10 phút: ở phút thứ 6 chưa hủy, đủ 10 phút mới hủy
  actions.length = 0;
  activeQuest = {
    id: 'q-mapfind-stall', kind: 'map_find', title: 'Tìm Địa Đồ Chí', desc: '', mapId: 4, target: 2, progress: 0, rewardExp: 1000, rewardMoney: 100,
  };
  const t0 = 1_000_000;
  auto.update(t0, opts);
  auto.update(t0 + 6 * 60_000, opts);
  assert.equal(actions.length, 0, 'map_find chưa quá 10 phút không được hủy');
  auto.update(t0 + AUTO_DATAU_STALL_TIMEOUT_MS.map_find, opts);
  assert.deepEqual(actions, [{ op: 'datauCancel' }]);
});
