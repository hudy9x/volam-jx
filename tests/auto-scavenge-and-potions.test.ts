import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AUTO_SCAVENGE_ROTATE_MS,
  AutoPlay,
  BAG_SIZE,
  DEFAULT_AUTO,
  ITEMS,
  LUCK_ELIXIR_MIN_RESERVE,
  LUCK_ELIXIR_RETRY_MS,
  LUCK_ELIXIR_TOWN_TRIP_GAP_MS,
  LUCK_ELIXIR_USE_GAP_MS,
  MAX_BAG_POTIONS,
  QUALITY,
  SHOP_ITEMS,
  appraiseEquip,
  normalizeAuto,
  shouldKeepBlueItem,
  type AutoActor,
  type AutoDrop,
  type AutoHost,
  type Item,
  type LuckBuffs,
} from '../packages/shared/src/index.js';
import { resolveScavengeTarget, SCAVENGE_MAX_PER_MAP, scavengeCapForActive } from '../apps/server/src/net/MapRoom.js';
import { BOT_SHOP_RESERVE_MONEY, BotProgression } from '../tools/bots/runner/BotProgression.js';

const ARMOR_DEF = Object.values(ITEMS).find(d => d.kind === 'armor' && !d.gold)!.id;
const SMALL_HP_ID = SHOP_ITEMS.drug.find(d => d.id === 'potion-0-1')!.id;

test('Thứ tự trong thành: sellJunk chạy bước 0 trước buyPotions (bot 0 lượng bán đồ đủ tiền mua thuốc)', () => {
  const bag: (Item | null)[] = [
    { uid: 'j1', def: ARMOR_DEF, q: QUALITY.normal },
  ];
  let money = 0;
  const events: string[] = [];
  const buys: { id: string; count: number }[] = [];

  const host: AutoHost = {
    learnedSkills: () => [1],
    aura: () => {},
    self: () => ({ id: 's', x: 100, y: 100, isSelf: true, state: { kind: 'player', level: 30, hp: 500, maxHp: 500, mp: 300, maxMp: 300, boss: 0, sprite: '' } }),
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
    money: () => money,
    use: () => {},
    sell: i => { events.push('sell'); bag[i] = null; money += 2000; },
    sellBatch: indices => { events.push('sell'); for (const i of indices) { bag[i] = null; money += 2000; } },
    buy: (id, count) => { events.push(`buy:${id}:${count}`); buys.push({ id, count }); money -= 50 * count; },
    wearable: () => false,
    drops: () => [],
    pickup: () => {},
    train: () => { events.push('train'); },
    goTown: () => {},
    respawn: () => {},
    notice: () => {},
    stop: () => {},
  };

  const auto = new AutoPlay(host);
  auto.start();
  auto.update(1000, { ...DEFAULT_AUTO, autoJunk: true, autoBuyPotion: true, autoMap: true });
  auto.update(1500, { ...DEFAULT_AUTO, autoJunk: true, autoBuyPotion: true, autoMap: true });
  auto.update(2000, { ...DEFAULT_AUTO, autoJunk: true, autoBuyPotion: true, autoMap: true });

  assert.equal(events[0], 'sell');
  assert.ok(buys.length >= 1, 'Sau khi bán đồ phải mua được thuốc');
  assert.ok(buys.some(b => b.id === SMALL_HP_ID && b.count > 0));
});

test('buyPotions fallback hạ số lượng khi tiền dưới 3.750 lượng (không rơi về 0 bình)', () => {
  const buys: { id: string; count: number }[] = [];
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
    bag: () => [],
    money: () => 400, // Ngân sách 20% = 80 lượng -> vẫn mua được ít nhất 1 bình 50 lượng
    use: () => {},
    sell: () => {},
    buy: (id, count) => { buys.push({ id, count }); },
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
  auto.update(1000, { ...DEFAULT_AUTO, autoJunk: false, autoBuyPotion: true, autoMap: true });
  auto.update(1500, { ...DEFAULT_AUTO, autoJunk: false, autoBuyPotion: true, autoMap: true });

  assert.equal(buys.length, 1);
  assert.equal(buys[0].id, SMALL_HP_ID);
  assert.equal(buys[0].count, 1);
});

test('Chế độ Nhặt rác (autoScavenge): kích hoạt khi nghèo, bỏ đánh quái, nhặt mọi thứ, đầy túi về bán và thoát khi đạt mục tiêu', () => {
  let safe = false;
  let money = 1000;
  let mounted = false;
  const bag: (Item | null)[] = new Array(10).fill(null);
  const drops: AutoDrop[] = [
    { id: 'd1', x: 110, y: 100, owner: '', def: 'money', q: 0 },
    { id: 'd2', x: 300, y: 100, owner: '', def: ARMOR_DEF, q: QUALITY.normal },
  ];
  const actors: AutoActor[] = [
    { id: 'm1', x: 130, y: 100, isSelf: false, state: { kind: 'monster', level: 20, hp: 500, maxHp: 500, mp: 0, maxMp: 0, boss: 0, sprite: 'm' } },
  ];
  const casts: number[] = [];
  const pickups: string[] = [];
  const trainCalls: { scavenge?: boolean }[] = [];
  let goTownCount = 0;

  const host: AutoHost = {
    learnedSkills: () => [1],
    aura: () => {},
    self: () => ({
      id: 's', x: 100, y: 100, isSelf: true,
      state: { kind: 'player', level: 50, hp: 400, maxHp: 1000, mp: 500, maxMp: 500, boss: 0, sprite: '', horse: 'horse-1', mounted },
    }),
    actors: () => actors,
    safe: () => safe,
    skillAt: () => null,
    usable: () => true,
    ready: () => true,
    cost: () => 0,
    range: () => 60,
    melee: () => true,
    cast: skill => { casts.push(skill); },
    move: () => {},
    mount: on => { mounted = on; },
    bag: () => bag,
    money: () => money,
    use: () => {},
    sell: i => { bag[i] = null; money += 3000; },
    sellBatch: indices => { for (const i of indices) { bag[i] = null; money += 3000; } },
    buy: () => {},
    wearable: () => true,
    drops: () => drops,
    pickup: id => { pickups.push(id); },
    train: (_q, _r, scavenge) => { trainCalls.push({ scavenge }); },
    goTown: () => { goTownCount++; safe = true; },
    respawn: () => {},
    notice: () => {},
    stop: () => {},
  };

  const opts = {
    ...DEFAULT_AUTO,
    autoScavenge: true,
    autoScavengeMinMoney: 5000,
    autoScavengeTargetMoney: 10000,
    autoBuyPotion: true,
    autoMap: true,
  };

  const auto = new AutoPlay(host);
  auto.start();
  auto.update(1000, opts);

  assert.equal(auto.isScavenging(), true);
  assert.equal(casts.length, 0, 'Đang Nhặt rác không tự đánh quái');
  assert.equal(goTownCount, 0, 'Hết máu không tự về thành vì chế độ Nhặt rác tiếp quản');
  assert.ok(pickups.includes('d1') || pickups.includes('d2'));

  // Làm đầy 80% túi -> về thành bán và gọi train(false, false, true)
  for (let i = 0; i < 8; i++) bag[i] = { uid: `f${i}`, def: ARMOR_DEF, q: QUALITY.normal };
  auto.update(10_000, opts);
  assert.equal(goTownCount, 1);

  auto.update(11_000, opts); // bán đồ trong thành (3000 * 8 = 24000 -> vượt mục tiêu 10000)
  assert.ok(money >= 10000);

  // Tick tiếp theo thấy đủ tiền -> thoát Nhặt rác, quay lại luồng chuẩn
  auto.update(12_000, opts);
  assert.equal(auto.isScavenging(), false);
  assert.equal(trainCalls.some(c => c.scavenge), false);
});

test('resolveScavengeTarget chọn map đông người nhất có cấp quái an toàn', () => {
  const sim = { charId: 'c1', id: 's1', progress: { prog: { level: 50 } } } as any;
  const list = [
    { mapId: 10, name: 'Map 30-40', lo: 30, hi: 40 },
    { mapId: 20, name: 'Map 40-50', lo: 40, hi: 50 },
    { mapId: 30, name: 'Map 70-80', lo: 70, hi: 80 },
  ];
  const pop = (id: number) => (id === 30 ? 50 : id === 20 ? 12 : 3);
  const res = resolveScavengeTarget(sim, 1, list, pop);
  assert.equal(res.targetMapId, 20);
});

test('Nhặt rác: tự thoát tổ đội nếu là đội trưởng, giữ đội & không đi theo đội trưởng nếu là thành viên, đồng bộ scavengeState', () => {
  let teamLeaveCalls = 0;
  const scavengeStates: boolean[] = [];
  const moves: { x: number; y: number }[] = [];
  let isLeader = true;
  let teamId = 't1';

  const makeHost = (selfState: Partial<AutoActor['state']>): AutoHost => ({
    self: () => ({
      id: 'me', x: 100, y: 100, isSelf: true,
      state: {
        kind: 'player', level: 40, hp: 500, maxHp: 500, mp: 100, maxMp: 100,
        boss: 0, sprite: '', name: 'BotA', team: teamId, teamLeader: isLeader, ...selfState,
      },
    }),
    actors: () => [],
    teamLeaderPos: () => ({ x: 5000, y: 5000 }),
    safe: () => false,
    learnedSkills: () => [1],
    aura: () => {},
    usable: () => true,
    ready: () => true,
    cost: () => 0,
    range: () => 100,
    melee: () => true,
    cast: () => {},
    move: (x, y) => moves.push({ x, y }),
    bag: () => [null, null, null, null, null],
    money: () => 1000,
    use: () => {},
    sell: () => {},
    buy: () => {},
    wearable: () => false,
    drops: () => [],
    pickup: () => {},
    train: () => {},
    goTown: () => {},
    respawn: () => {},
    teamState: () => (teamId ? { id: teamId, leader: isLeader ? 'BotA' : 'LeaderB', members: [] } : null),
    teamLeave: () => { teamLeaveCalls++; teamId = ''; isLeader = false; },
    scavengeState: active => scavengeStates.push(active),
    notice: () => {},
    stop: () => {},
  });

  // 1) Đội trưởng bật Nhặt rác -> tự rời đội & bật scavengeState(true); stop() -> scavengeState(false)
  const autoLeader = new AutoPlay(makeHost({}));
  const opts = { ...DEFAULT_AUTO, autoScavenge: true, autoScavengeMinMoney: 5000, autoScavengeTargetMoney: 20000, autoFollowLeader: true };
  autoLeader.start();
  autoLeader.update(1000, opts);
  assert.equal(autoLeader.isScavenging(), true);
  assert.equal(teamLeaveCalls, 1);
  assert.deepEqual(scavengeStates, [true]);
  autoLeader.stop();
  assert.deepEqual(scavengeStates, [true, false]);

  // 2) Thành viên thường (không phải đội trưởng) -> KHÔNG rời đội và KHÔNG đi theo đội trưởng ở xa
  isLeader = false;
  teamId = 't1';
  teamLeaveCalls = 0;
  moves.length = 0;
  const autoMember = new AutoPlay(makeHost({ teamLeader: false }));
  autoMember.start();
  autoMember.update(2000, opts);
  assert.equal(autoMember.isScavenging(), true);
  assert.equal(teamLeaveCalls, 0, 'Thành viên thường không tự rời tổ đội');
  // Không chạy về phía LeaderB (5000, 5000) qua follow-leader
  assert.equal(moves.some(m => m.x === 5000 && m.y === 5000), false);
});

test('Nhặt rác đa bản đồ: AutoPlay xoay vòng qua các map đông người khi không có đồ nhặt & resolveScavengeTarget xoay map', () => {
  const trainCalls: { quiet: boolean; scavenge?: boolean; excludeMaps?: number[] }[] = [];
  let curMap = 10;
  const auto = new AutoPlay({
    self: () => ({
      id: 'me', x: 100, y: 100, isSelf: true,
      state: { kind: 'player', level: 50, hp: 500, maxHp: 500, mp: 100, maxMp: 100, boss: 0, sprite: '' },
    }),
    actors: () => [],
    safe: () => false,
    mapId: () => curMap,
    learnedSkills: () => [1],
    aura: () => {},
    usable: () => true,
    ready: () => true,
    cost: () => 0,
    range: () => 100,
    melee: () => true,
    cast: () => {},
    move: () => {},
    bag: () => [null, null, null, null, null],
    money: () => 500,
    use: () => {},
    sell: () => {},
    buy: () => {},
    wearable: () => false,
    drops: () => [],
    pickup: () => {},
    train: (quiet, _ret, scavenge, excludeMaps) => {
      trainCalls.push({ quiet, scavenge, excludeMaps });
      curMap = 20;
    },
    goTown: () => {},
    respawn: () => {},
    notice: () => {},
    stop: () => {},
  });

  const opts = { ...DEFAULT_AUTO, autoScavenge: true, autoScavengeMinMoney: 5000, autoScavengeTargetMoney: 20000 };
  auto.start();
  auto.update(1000, opts);
  assert.equal(trainCalls.length, 0);

  // Sau AUTO_SCAVENGE_ROTATE_MS không nhặt được gì -> gọi train với excludeMaps=[10]
  auto.update(1000 + AUTO_SCAVENGE_ROTATE_MS + 100, opts);
  assert.equal(trainCalls.length, 1);
  assert.equal(trainCalls[0].scavenge, true);
  assert.deepEqual(trainCalls[0].excludeMaps, [10]);

  // Kiểm tra resolveScavengeTarget loại trừ map đã đi và xoay vòng khi đi hết
  const sim = { charId: 'c1', id: 's1', progress: { prog: { level: 50 } } } as any;
  const list = [
    { mapId: 10, name: 'Map A', lo: 30, hi: 40 },
    { mapId: 20, name: 'Map B', lo: 40, hi: 50 },
  ];
  const pop = (id: number) => (id === 10 ? 15 : 8);
  const next1 = resolveScavengeTarget(sim, 10, list, pop, [10]);
  assert.equal(next1.targetMapId, 20);
  // Khi cả 10 và 20 đều nằm trong excludeMaps, từ 20 vẫn xoay về 10 (không kẹt tại 20)
  const next2 = resolveScavengeTarget(sim, 20, list, pop, [10, 20]);
  assert.equal(next2.targetMapId, 10);
});

test('ActorView hiển thị hậu tố [Nhặt rác] khi s.scavenging bật', () => {
  const src = fs.readFileSync(path.resolve(import.meta.dirname, '../apps/client/src/game/actors/ActorView.ts'), 'utf8');
  assert.match(src, /s\.scavenging\s*\?\s*' \[Nhặt rác\]'\s*:\s*''/);
});

test('resolveScavengeTarget: giới hạn trần bot nhặt rác theo số người đánh thật & fallback khi bão hòa', () => {
  const sim = { charId: 'c1', id: 's1', a: { scavenging: true }, progress: { prog: { level: 50 } } } as any;
  const list = [
    { mapId: 10, name: 'Map A', lo: 30, hi: 40 },
    { mapId: 20, name: 'Map B', lo: 40, hi: 50 },
  ];
  assert.equal(scavengeCapForActive(2), 1);
  assert.equal(scavengeCapForActive(6), SCAVENGE_MAX_PER_MAP);

  // Map B có 6 người đánh thật nhưng đã đủ 3 bot nhặt rác -> bỏ qua Map B, chọn Map A (4 người đánh, 0 nhặt rác)
  const pop = (id: number) => (id === 20 ? 6 : 4);
  const scav = (id: number) => (id === 20 ? 3 : 0);
  const res = resolveScavengeTarget(sim, 1, list, pop, undefined, scav);
  assert.equal(res.targetMapId, 10);

  // Khi cả 2 map đều đã đạt trần bot nhặt rác -> fallback về resolveTrainingTarget (vẫn trả map hợp lệ chứ không dồn vô hạn)
  const fullScav = (id: number) => (id === 20 ? 3 : 2);
  const fallback = resolveScavengeTarget(sim, 1, list, pop, undefined, fullScav);
  assert.ok(fallback.targetMapId === 10 || fallback.targetMapId === 20);
});

test('Nhặt rác: ở thành còn bình máu không bật Nhặt rác; bỏ qua người đang scavenging và không bị kẹt xoay map', () => {
  let safe = true;
  const moves: { x: number; y: number }[] = [];
  const trains: { excludeMaps?: number[] }[] = [];
  const bag: (Item | null)[] = [{ uid: 'hp1', def: SMALL_HP_ID, q: QUALITY.normal, qty: 2 }];
  const actors: AutoActor[] = [
    { id: 'scav1', x: 600, y: 100, isSelf: false, state: { kind: 'player', level: 50, hp: 500, maxHp: 500, mp: 100, maxMp: 100, boss: 0, sprite: '', scavenging: true } },
    { id: 'grind1', x: 1200, y: 100, isSelf: false, state: { kind: 'player', level: 50, hp: 500, maxHp: 500, mp: 100, maxMp: 100, boss: 0, sprite: '', scavenging: false } },
  ];
  const auto = new AutoPlay({
    self: () => ({ id: 'me', x: 100, y: 100, isSelf: true, state: { kind: 'player', level: 50, hp: 500, maxHp: 500, mp: 100, maxMp: 100, boss: 0, sprite: '' } }),
    actors: () => actors,
    safe: () => safe,
    mapId: () => 10,
    learnedSkills: () => [1],
    aura: () => {},
    usable: () => true,
    ready: () => true,
    cost: () => 0,
    range: () => 100,
    melee: () => true,
    cast: () => {},
    move: (x, y) => moves.push({ x, y }),
    bag: () => bag,
    money: () => 1000,
    use: () => {},
    sell: () => {},
    buy: () => {},
    wearable: () => false,
    drops: () => [],
    pickup: () => {},
    train: (_q, _r, scavenge, excludeMaps) => { if (scavenge) trains.push({ excludeMaps }); },
    goTown: () => {},
    respawn: () => {},
    notice: () => {},
    stop: () => {},
  });

  const opts = { ...DEFAULT_AUTO, autoScavenge: true, autoScavengeMinMoney: 5000, autoScavengeTargetMoney: 20000 };
  auto.start();
  auto.update(1000, opts);
  assert.equal(auto.isScavenging(), false, 'Đang ở thành nhưng vẫn còn bình máu -> không kích hoạt Nhặt rác');

  // Hết bình máu và ra bãi -> bật Nhặt rác, bỏ qua scav1 (scavenging=true) để chạy tới grind1
  bag[0] = null;
  safe = false;
  auto.update(2000, opts);
  assert.equal(auto.isScavenging(), true);
  assert.deepEqual(moves, [{ x: 1200, y: 100 }]);

  // Quá AUTO_SCAVENGE_ROTATE_MS vẫn phải xoay map dù grind1 đang đứng cách > 350px
  auto.update(2000 + AUTO_SCAVENGE_ROTATE_MS + 100, opts);
  assert.equal(trains.length, 1);
  assert.deepEqual(trains[0].excludeMaps, [10]);
});

test('BotProgression chừa quỹ BOT_SHOP_RESERVE_MONEY trước khi mua bí kíp / ngựa', () => {
  const sent: { type: string; msg: any }[] = [];
  const makeBot = (money: number): any => ({
    name: 'bot_reserve_test',
    online: true,
    stopped: false,
    money,
    bag: [{ uid: 'tp', def: 'townportal-forever' }, ...Array(59).fill(null)],
    equip: {},
    levels: {},
    stats: { series: 'kim', progress: { level: 80, potentialPoints: 0, skillPoints: 0 } },
    currentActivityState: null,
    me: () => ({ hp: 1000, level: 80, faction: 'shaolin', gender: 'male' }),
    safe: () => true,
    host: { wearable: () => true },
    send: (type: string, msg: any) => sent.push({ type, msg }),
  });

  // Có đúng 100.000 lượng -> chưa mua book-learn-90 để chừa quỹ mua thuốc
  const progLow = new BotProgression(makeBot(100_000));
  assert.equal(progLow.update(1000), false);
  assert.equal(sent.length, 0);

  // Có đủ 100.000 + BOT_SHOP_RESERVE_MONEY -> mua đúng bí kíp 90 đầu tiên của Thiếu Lâm
  const progOk = new BotProgression(makeBot(100_000 + BOT_SHOP_RESERVE_MONEY));
  assert.equal(progOk.update(2000), true);
  assert.equal(sent[0]?.msg?.item, 'book-90-318');
});

test('normalizeAuto chuẩn hóa autoLuckElixir (mặc định false)', () => {
  assert.equal(DEFAULT_AUTO.autoLuckElixir, false);
  assert.equal(normalizeAuto(undefined).autoLuckElixir, false);
  assert.equal(normalizeAuto({ autoLuckElixir: true }).autoLuckElixir, true);
  assert.equal(normalizeAuto({ autoLuckElixir: 'yes' }).autoLuckElixir, false);
});

test('autoLuckElixir trong thành: mua đúng 2 Quế Hoa Tửu + 1 Thiên Sơn Bảo Lộ, chừa quỹ 10.000 và tôn trọng ô trống', () => {
  const makeTownHost = (initMoney: number, freeCells: number) => {
    const bag: (Item | null)[] = Array.from({ length: Math.max(1, freeCells) }, (_, i) => (
      i < freeCells ? null : { uid: `x${i}`, def: ARMOR_DEF, q: QUALITY.normal }
    ));
    let money = initMoney;
    const buys: { id: string; count: number }[] = [];
    const trains: number[] = [];
    const host: AutoHost = {
      learnedSkills: () => [1],
      aura: () => {},
      self: () => ({ id: 's', x: 100, y: 100, isSelf: true, state: { kind: 'player', level: 80, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, boss: 0, sprite: '' } }),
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
      money: () => money,
      use: () => {},
      sell: () => {},
      buy: (id, count) => {
        buys.push({ id, count });
        money -= ITEMS[id]!.price * count;
      },
      wearable: () => false,
      drops: () => [],
      pickup: () => {},
      train: () => { trains.push(1); },
      goTown: () => {},
      respawn: () => {},
      notice: () => {},
      stop: () => {},
    };
    return { host, buys, trains };
  };

  // Đủ tiền (50.000): bước 0..2 bỏ qua (tắt sell/potion), bước 3 mua đủ 2 guihuajiu + 1 tianshanyulu, bước 4 mới train.
  const full = makeTownHost(50_000, 5);
  const autoFull = new AutoPlay(full.host);
  autoFull.start();
  const opts = { ...DEFAULT_AUTO, autoJunk: false, autoBuyPotion: false, autoMap: true, autoLuckElixir: true };
  autoFull.update(1000, opts);
  autoFull.update(1500, opts);
  autoFull.update(2000, opts);
  assert.equal(full.buys.length, 0);
  autoFull.update(2500, opts);
  assert.deepEqual(full.buys, [
    { id: 'guihuajiu', count: 2 },
    { id: 'tianshanyulu', count: 1 },
  ]);
  assert.equal(full.trains.length, 0);
  autoFull.update(3000, opts);
  assert.equal(full.trains.length, 1);

  // Có 16.000 lượng (trừ quỹ dự phòng 10.000 còn 6.000 -> chỉ mua 1 guihuajiu giá 5.000).
  const tight = makeTownHost(LUCK_ELIXIR_MIN_RESERVE + 6_000, 5);
  const autoTight = new AutoPlay(tight.host);
  autoTight.start();
  for (const t of [1000, 1500, 2000, 2500]) autoTight.update(t, opts);
  assert.deepEqual(tight.buys, [{ id: 'guihuajiu', count: 1 }]);

  // Tắt autoLuckElixir hoặc túi 0 ô trống -> không mua.
  const off = makeTownHost(50_000, 5);
  const autoOff = new AutoPlay(off.host);
  autoOff.start();
  for (const t of [1000, 1500, 2000, 2500]) autoOff.update(t, { ...opts, autoLuckElixir: false });
  assert.equal(off.buys.length, 0);

  const noSpace = makeTownHost(50_000, 0);
  const autoNoSpace = new AutoPlay(noSpace.host);
  autoNoSpace.start();
  for (const t of [1000, 1500, 2000, 2500]) autoNoSpace.update(t, opts);
  assert.equal(noSpace.buys.length, 0);
});

test('autoLuckElixir ngoài bãi: tự uống từng loại, không uống đúp trong 5s và uống lại khi hết hạn', () => {
  const bag: (Item | null)[] = [
    { uid: 'g1', def: 'guihuajiu', q: QUALITY.normal, qty: 2 },
    { uid: 't1', def: 'tianshanyulu', q: QUALITY.normal, qty: 2 },
  ];
  let luckBuffs: LuckBuffs | undefined;
  let wallNow = 1_700_000_000_000;
  const uses: number[] = [];

  const host: AutoHost = {
    learnedSkills: () => [1],
    aura: () => {},
    self: () => ({ id: 's', x: 100, y: 100, isSelf: true, state: { kind: 'player', level: 80, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, boss: 0, sprite: '' } }),
    actors: () => [],
    safe: () => false,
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
    use: idx => {
      uses.push(idx);
      const it = bag[idx];
      if (!it) return;
      if ((it.qty ?? 1) > 1) it.qty = (it.qty ?? 1) - 1;
      else bag[idx] = null;
      if (it.def === 'guihuajiu') luckBuffs = { ...(luckBuffs ?? {}), guihuajiu: { until: wallNow + 30 * 60_000, luck: 20 } };
      if (it.def === 'tianshanyulu') luckBuffs = { ...(luckBuffs ?? {}), tianshanyulu: { until: wallNow + 60 * 60_000, luck: 10 } };
    },
    sell: () => {},
    buy: () => {},
    wearable: () => false,
    drops: () => [],
    pickup: () => {},
    train: () => {},
    goTown: () => {},
    respawn: () => {},
    luckBuffs: () => luckBuffs,
    wallNow: () => wallNow,
    notice: () => {},
    stop: () => {},
  };

  const opts = { ...DEFAULT_AUTO, autoLuckElixir: true, autoRoam: false };
  const auto = new AutoPlay(host);
  auto.start();

  // Uống Quế Hoa Tửu trước (index 0)
  auto.update(1000, opts);
  assert.deepEqual(uses, [0]);

  // Ngay sau 100 ms (< LUCK_ELIXIR_USE_GAP_MS) -> chưa uống tiếp
  auto.update(1100, opts);
  assert.deepEqual(uses, [0]);

  // Sau LUCK_ELIXIR_USE_GAP_MS -> uống Thiên Sơn Bảo Lộ (index 1)
  auto.update(1000 + LUCK_ELIXIR_USE_GAP_MS, opts);
  assert.deepEqual(uses, [0, 1]);

  // Khi cả 2 buff đều còn hạn -> không uống thêm
  auto.update(10_000, opts);
  assert.deepEqual(uses, [0, 1]);

  // Mô phỏng lag sync stats: xóa luckBuffs trước khi hết LUCK_ELIXIR_RETRY_MS -> không uống đúp trong 5s
  luckBuffs = undefined;
  auto.update(1000 + LUCK_ELIXIR_USE_GAP_MS + 1000, opts);
  assert.deepEqual(uses, [0, 1]);

  // Khi buff hết hạn thực sự (wallNow >= until) và quá retry (now > 10_000) -> uống lại
  wallNow += 61 * 60_000;
  auto.update(10_000 + LUCK_ELIXIR_RETRY_MS + 1000, opts);
  assert.deepEqual(uses, [0, 1, 0]);
});

test('autoLuckElixir hết bình ngoài bãi tự về thành mua (trừ Vượt Ải / Tống Kim / bám đội trưởng / thiếu tiền)', () => {
  const makeFieldHost = (mapId: number, money: number, leaderInAoi = false) => {
    const goTownCalls: number[] = [];
    const actors: AutoActor[] = leaderInAoi
      ? [{ id: 'leader', x: 150, y: 100, isSelf: false, state: { kind: 'player', level: 80, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, boss: 0, sprite: '', team: 't1', teamLeader: true } }]
      : [];
    const host: AutoHost = {
      learnedSkills: () => [1],
      aura: () => {},
      self: () => ({ id: 's', x: 100, y: 100, isSelf: true, state: { kind: 'player', level: 80, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, boss: 0, sprite: '', team: leaderInAoi ? 't1' : undefined } }),
      actors: () => actors,
      safe: () => false,
      skillAt: () => null,
      usable: () => true,
      ready: () => true,
      cost: () => 0,
      range: () => 60,
      melee: () => true,
      cast: () => {},
      move: () => {},
      bag: () => [null, null],
      money: () => money,
      use: () => {},
      sell: () => {},
      buy: () => {},
      wearable: () => false,
      drops: () => [],
      pickup: () => {},
      train: () => {},
      goTown: () => { goTownCalls.push(1); },
      respawn: () => {},
      mapId: () => mapId,
      luckBuffs: () => undefined,
      wallNow: () => 1_700_000_000_000,
      notice: () => {},
      stop: () => {},
    };
    return { host, goTownCalls };
  };

  const opts = { ...DEFAULT_AUTO, autoLuckElixir: true, autoMap: true, autoRoam: false };

  // Bãi thường, đủ tiền -> gọi goTown 1 lần, không spam trong 60s
  const normal = makeFieldHost(7, 50_000);
  const autoNormal = new AutoPlay(normal.host);
  autoNormal.start();
  autoNormal.update(1000, opts);
  autoNormal.update(5000, opts);
  assert.equal(normal.goTownCalls.length, 1);
  autoNormal.update(1000 + LUCK_ELIXIR_TOWN_TRIP_GAP_MS + 100, opts);
  assert.equal(normal.goTownCalls.length, 2);

  // Vượt Ải (map 464), Tống Kim (map 378), bám đội trưởng, hoặc thiếu tiền -> không goTown
  for (const [m, money, follow] of [
    [464, 50_000, false],
    [378, 50_000, false],
    [7, 50_000, true],
    [7, 12_000, false],
  ] as const) {
    const blocked = makeFieldHost(m, money, follow);
    const a = new AutoPlay(blocked.host);
    a.start();
    a.update(1000, { ...opts, autoFollowLeader: follow });
    assert.equal(blocked.goTownCalls.length, 0, `map=${m} money=${money} follow=${follow} không được về thành`);
  }
});

test('autoLuckElixir không gửi quá 30 msg/s khi tick liên tục 2 giây', () => {
  const bag: (Item | null)[] = [
    { uid: 'g1', def: 'guihuajiu', q: QUALITY.normal, qty: 1 },
    { uid: 't1', def: 'tianshanyulu', q: QUALITY.normal, qty: 1 },
  ];
  let sent = 0;
  let luckBuffs: LuckBuffs | undefined;
  const wallNow = 1_700_000_000_000;
  const host: AutoHost = {
    learnedSkills: () => [1],
    aura: () => {},
    self: () => ({ id: 's', x: 100, y: 100, isSelf: true, state: { kind: 'player', level: 80, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, boss: 0, sprite: '' } }),
    actors: () => [],
    safe: () => false,
    skillAt: () => null,
    usable: () => true,
    ready: () => true,
    cost: () => 0,
    range: () => 60,
    melee: () => true,
    cast: () => { sent++; },
    move: () => { sent++; },
    bag: () => bag,
    money: () => 50_000,
    use: idx => {
      sent++;
      const it = bag[idx];
      if (!it) return;
      bag[idx] = null;
      luckBuffs = { ...(luckBuffs ?? {}), [it.def]: { until: wallNow + 1_800_000, luck: 10 } };
    },
    sell: () => { sent++; },
    buy: () => { sent++; },
    wearable: () => false,
    drops: () => [],
    pickup: () => { sent++; },
    train: () => { sent++; },
    goTown: () => { sent++; },
    respawn: () => { sent++; },
    luckBuffs: () => luckBuffs,
    wallNow: () => wallNow,
    notice: () => {},
    stop: () => {},
  };

  const auto = new AutoPlay(host);
  auto.start();
  const opts = { ...DEFAULT_AUTO, autoLuckElixir: true, autoRoam: false };
  for (let t = 1000; t <= 3000; t += 50) auto.update(t, opts);
  assert.ok(sent <= 5, `Tổng số gói gửi trong 2s phải rất thấp (thực tế ${sent})`);
});

test('Quản lý suất 60 bình HP+MP, chừa ô trống và chặn vòng lặp goTown/train khi túi đầy cứng', () => {
  // 1) Không nhặt thêm MP thuần khi đã chạm trần dự phòng 15 suất cho HP (0 HP + 45 MP = 45/60)
  const bag1: (Item | null)[] = Array(BAG_SIZE).fill(null);
  bag1[0] = { uid: 'mp-45', def: 'potion-1-5', qty: 45 };
  const pickups: string[] = [];
  const makeTestHost = (
    bag: (Item | null)[],
    extra: Partial<AutoHost> = {},
  ): AutoHost => ({
    learnedSkills: () => [1],
    aura: () => {},
    self: () => ({ id: 'me', x: 100, y: 100, isSelf: true, state: { kind: 'player', level: 84, hp: 1000, maxHp: 3000, mp: 500, maxMp: 500, boss: 0, sprite: '' } }),
    actors: () => [],
    safe: () => false,
    skillAt: () => null,
    usable: () => true,
    ready: () => true,
    cost: () => 0,
    range: () => 60,
    melee: () => true,
    cast: () => {},
    move: () => {},
    bag: () => bag,
    money: () => 100_000,
    use: () => {},
    sell: idx => { bag[idx] = null; },
    sellBatch: indices => { for (const idx of indices) bag[idx] = null; },
    buy: () => {},
    wearable: () => true,
    drops: () => [],
    pickup: id => { pickups.push(id); },
    train: () => {},
    goTown: () => {},
    respawn: () => {},
    notice: () => {},
    stop: () => {},
    ...extra,
  });

  const auto1 = new AutoPlay(makeTestHost(bag1, {
    drops: () => [
      { id: 'drop-mp', def: 'potion-1-5', q: 0, owner: '', x: 110, y: 100 },
      { id: 'drop-hp', def: 'potion-0-5', q: 0, owner: '', x: 115, y: 100 },
      { id: 'drop-dual', def: 'potion-2-5', q: 0, owner: '', x: 120, y: 100 },
    ],
  }));
  auto1.start();
  auto1.update(1000, { ...DEFAULT_AUTO, autoPickup: true, autoRoam: false });
  assert.equal(pickups.includes('drop-mp'), false, 'Không nhặt thêm MP thuần làm chiếm suất 15 bình máu');
  assert.equal(pickups.includes('drop-hp'), true, 'Vẫn nhặt bình HP');

  // 2) Chừa tối thiểu 2 ô trống cho thuốc HP + MP khi autoBuyPotion bật
  const bag2: (Item | null)[] = Array(BAG_SIZE).fill(null);
  // Lấp 298/300 ô (chừa đúng 2 ô trống ở cuối)
  for (let i = 0; i < BAG_SIZE - 2; i++) bag2[i] = { uid: `fill-${i}`, def: 'shxt-piece', qty: 1 };
  const pickups2: string[] = [];
  const armor1x1Like = Object.values(ITEMS).find(d => d.kind === 'ring' && !d.gold)!;
  const auto2 = new AutoPlay(makeTestHost(bag2, {
    drops: () => [{ id: 'drop-ring', def: armor1x1Like.id, q: QUALITY.magic, owner: '', x: 110, y: 100 }],
    pickup: id => { pickups2.push(id); },
  }));
  auto2.start();
  auto2.update(1000, { ...DEFAULT_AUTO, autoPickup: true, autoBuyPotion: true, autoRoam: false });
  assert.deepEqual(pickups2, [], 'Phải chừa 2 ô trống cho bình HP + MP chưa có trong túi');

  // 3) Kẹt 57 bình MP + 0 bình HP trong thành: sellJunk tự bán stack MP lớn nhất để giải phóng suất mua đủ 15 HP
  const bag3: (Item | null)[] = Array(BAG_SIZE).fill(null);
  bag3[0] = { uid: 'mp-50', def: 'potion-1-5', qty: 50 };
  bag3[1] = { uid: 'mp-7', def: 'potion-1-5', qty: 7 };
  const bought: Array<{ id: string; count: number }> = [];
  const auto3 = new AutoPlay(makeTestHost(bag3, {
    safe: () => true,
    buy: (id, count) => { bought.push({ id, count }); },
  }));
  auto3.start();
  const opts3 = { ...DEFAULT_AUTO, autoBuyPotion: true, autoMap: true, autoReturnTraining: true };
  auto3.update(1000, opts3); // step 0: sellJunk -> bán stack 50 MP
  assert.equal(bag3[0], null);
  assert.equal(bag3[1]?.qty, 7);
  auto3.update(2000, opts3); // step 1: buyPotions('hp') -> mua đủ 15 bình HP
  assert.equal(bought.length, 1);
  assert.equal(bought[0].count, 15);
  assert.ok(bought[0].count <= MAX_BAG_POTIONS);

  // 4) Túi đầy cứng toàn đồ được bảo vệ (không bán được món nào) + 0 bình máu -> chặn goTown() và chặn train()
  const bag4: (Item | null)[] = Array.from({ length: BAG_SIZE }, (_, i) => ({ uid: `prot-${i}`, def: 'shxt-piece', qty: 1 }));
  let goTownCalls = 0;
  let trainCalls = 0;
  let isSafe = false;
  const auto4 = new AutoPlay(makeTestHost(bag4, {
    safe: () => isSafe,
    goTown: () => { goTownCalls++; },
    train: () => { trainCalls++; },
  }));
  auto4.start();
  const opts4 = { ...DEFAULT_AUTO, autoHp: 50, autoBuyPotion: true, autoReturnTraining: true, autoRoam: false };
  auto4.update(1000, opts4);
  assert.equal(goTownCalls, 0, 'Túi đầy cứng không bán được gì -> không gọi goTown()');

  isSafe = true;
  for (let t = 2000; t <= 8000; t += 1000) auto4.update(t, opts4);
  assert.equal(trainCalls, 0, 'Trong thành vẫn 0 bình máu & túi đầy cứng -> không gọi train() tạo vòng lặp');
});

test('sellJunk bán đồ trắng mặc được ở cấp >= 20 và shouldKeepBlueItem không giữ mù đồ xanh 6 dòng rác', () => {
  const whiteRange = Object.values(ITEMS).find(d => d.kind === 'range' && !d.gold)!;
  const junkSixLines: Item = {
    uid: 'junk-6',
    def: ARMOR_DEF,
    q: QUALITY.magic,
    series: 3,
    magic: [
      ['lifemax_v', 10],
      ['manamax_v', 10, 1],
      ['staminamax_v', 10],
      ['lifereplenish_v', 1, 1],
      ['manareplenish_v', 1],
      ['damage2addmana_p', 1, 1],
    ],
  };
  assert.equal(
    shouldKeepBlueItem(junkSixLines, { ...DEFAULT_AUTO, autoKeepValuable: true, autoSellAllBlue: false }),
    false,
    'Đồ xanh 6 dòng chỉ số thấp không đạt PRESET_VALUABLE_DEFAULT phải bị bán',
  );

  const bag: (Item | null)[] = [
    { uid: 'w-1', def: whiteRange.id, q: QUALITY.normal },
    junkSixLines,
  ];
  const sold: number[] = [];
  const auto = new AutoPlay({
    learnedSkills: () => [1],
    aura: () => {},
    self: () => ({ id: 'me', x: 100, y: 100, isSelf: true, state: { kind: 'player', level: 84, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, boss: 0, sprite: '' } }),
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
    money: () => 10_000,
    use: () => {},
    sell: i => { sold.push(i); },
    sellBatch: indices => { sold.push(...indices); },
    buy: () => {},
    wearable: () => true,
    drops: () => [],
    pickup: () => {},
    train: () => {},
    goTown: () => {},
    respawn: () => {},
    notice: () => {},
    stop: () => {},
  });
  auto.start();
  auto.update(1000, { ...DEFAULT_AUTO, autoJunk: true, autoSellBlue: true, autoKeepValuable: true });
  assert.deepEqual(sold, [0, 1]);
});

test('shouldKeepBlueItem dùng Giám định (appraiseEquip): bán Kém/Khá, giữ Xịn/Tuyệt/Cực', () => {
  const bootDef = Object.values(ITEMS).find(d => d.kind === 'boot' && !d.gold)!.id;
  const meleeDef = Object.values(ITEMS).find(d => d.kind === 'melee' && !d.gold && !d.id.startsWith('melee-5-'))!.id;
  const opts = { ...DEFAULT_AUTO, autoKeepValuable: true, autoSellAllBlue: false };

  // Kém (giày không có tốc chạy)
  const poorBoot: Item = { uid: 'p1', def: bootDef, q: QUALITY.magic, magic: [['fireres_p', 20]] };
  assert.equal(appraiseEquip(poorBoot)?.tier, 'poor');
  assert.equal(shouldKeepBlueItem(poorBoot, opts), false);

  // Khá (28–47đ): áo phục hồi 20 + SL 80
  const fairArmor: Item = {
    uid: 'f1',
    def: ARMOR_DEF,
    q: QUALITY.magic,
    magic: [['fasthitrecover_v', 20], ['lifemax_v', 80, 1]],
  };
  assert.equal(appraiseEquip(fairArmor)?.tier, 'fair');
  assert.equal(shouldKeepBlueItem(fairArmor, opts), false);

  // Xịn (3 sao): giày tốc chạy 32% + kháng hỏa 17%
  const goodBoot: Item = { uid: 'g1', def: bootDef, q: QUALITY.magic, series: 2, magic: [['fastwalkrun_p', 32], ['fireres_p', 17, 1]] };
  assert.equal(appraiseEquip(goodBoot)?.tier, 'good');
  assert.equal(shouldKeepBlueItem(goodBoot, opts), true);

  // Giày chỉ có tốc chạy 40% nhưng thiếu kháng -> bị giữ ở Khá (2 sao) và tự bán
  const speedOnlyBoot: Item = { uid: 'f2', def: bootDef, q: QUALITY.magic, series: 2, magic: [['fastwalkrun_p', 40]] };
  assert.equal(appraiseEquip(speedOnlyBoot)?.tier, 'fair');
  assert.equal(shouldKeepBlueItem(speedOnlyBoot, opts), false);

  // Tuyệt: vũ khí tốc đánh + băng sát ngoại + hút NL (lệch Ngũ hành)
  const superbWeapon: Item = {
    uid: 's1',
    def: meleeDef,
    q: QUALITY.magic,
    series: 0,
    magic: [
      ['attackspeed_v', 25],
      ['addcolddamage_v', 150, 1],
      ['stealmanaenhance_p', 7],
    ],
  };
  assert.equal(appraiseEquip(superbWeapon)?.tier, 'superb');
  assert.equal(shouldKeepBlueItem(superbWeapon, opts), true);

  // Cực: vũ khí Thủy MAX tốc đánh + băng sát ngoại + hút NL
  const extremeWeapon: Item = {
    uid: 'e1',
    def: meleeDef,
    q: QUALITY.magic,
    series: 2,
    magic: [
      ['attackspeed_v', 30],
      ['addcolddamage_v', 180, 1],
      ['stealmanaenhance_p', 9],
    ],
  };
  assert.equal(appraiseEquip(extremeWeapon)?.tier, 'extreme');
  assert.equal(shouldKeepBlueItem(extremeWeapon, opts), true);
});
