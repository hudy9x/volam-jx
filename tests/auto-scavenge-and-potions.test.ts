import test from 'node:test';
import assert from 'node:assert/strict';
import {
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
import { resolveScavengeTarget } from '../apps/server/src/net/MapRoom.js';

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
