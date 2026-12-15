import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AUTO_SCAVENGE_ROTATE_MS,
  AutoPlay,
  DEFAULT_AUTO,
  ITEMS,
  QUALITY,
  SHOP_ITEMS,
  type AutoActor,
  type AutoDrop,
  type AutoHost,
  type Item,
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

  // Có đủ 100.000 + BOT_SHOP_RESERVE_MONEY -> mua bình thường
  const progOk = new BotProgression(makeBot(100_000 + BOT_SHOP_RESERVE_MONEY));
  assert.equal(progOk.update(2000), true);
  assert.equal(sent[0]?.msg?.item, 'book-learn-90');
});
