import test from 'node:test';
import assert from 'node:assert/strict';
import {
  C2S, DEFAULT_BOT_SCENARIO, ITEMS, MAPS, QUALITY, TOWN_MAP_ID, TOWN_NPCS,
  normalizeBotScenario, trainingMapsForLevel, weaponTypeOf,
  type AutoActor, type BotScenario, type Item, type StallDetailMsg, type TrainingMap,
} from '@vltk/shared';
import { resolveTrainingTarget } from '../apps/server/src/net/MapRoom.ts';
import type { Sim } from '../apps/server/src/world/entity.ts';
import { BotStallMarket, type StallMarketHost } from '../tools/bots/runner/BotStallMarket.ts';
import { BotLifecycle, CONTEXT_CHAT_COOLDOWN_MS, ONLINE_SESSION_RANGE_MS, REST_BREAK_RANGE_MS, type LifecycleHost } from '../tools/bots/runner/BotLifecycle.ts';

function fakeSim(id: string, level: number): Sim {
  return {
    id,
    charId: id,
    kind: 'player',
    a: { name: id, kind: 'player' } as Sim['a'],
    progress: { prog: { level } } as Sim['progress'],
  } as Sim;
}

test('Đợt 2.1: trainingMapsForLevel và resolveTrainingTarget phân tán bot sang map ít người nhất', () => {
  const list: TrainingMap[] = [
    { mapId: 53, name: 'Ba Lăng huyện', lo: 1, hi: 9 },
    { mapId: 4, name: 'Kim Quang Động', lo: 20, hi: 29 },
    { mapId: 19, name: 'Kiếm Các Tây Nam', lo: 20, hi: 29 },
    { mapId: 79, name: 'Tương Dương phụ cận', lo: 20, hi: 30 },
    { mapId: 39, name: 'Thục Cương Sơn', lo: 30, hi: 39 },
  ];

  const pool = trainingMapsForLevel(list, 25);
  assert.deepEqual(pool.map(m => m.mapId).sort((a, b) => a - b), [4, 19, 79]);

  // Map 4 đông 12 người, map 79 có 4 người, map 19 chỉ có 1 người -> phải chọn 19
  const pop: Record<number, number> = { 4: 12, 19: 1, 79: 4 };
  const picked = resolveTrainingTarget(fakeSim('char_a', 25), TOWN_MAP_ID, list, id => pop[id] ?? 0);
  assert.equal(picked.alreadyThere, false);
  assert.equal(picked.targetMapId, 19);

  // Nếu bot đã đang ở map 79 (thuộc cùng tầng) thì giữ nguyên, không nhảy map
  const stay = resolveTrainingTarget(fakeSim('char_b', 25), 79, list, id => pop[id] ?? 0);
  assert.equal(stay.alreadyThere, true);
});

test('Đợt 2.2: BotStallMarket tự xuống ngựa, dịch khỏi NPC, định giá và mở sạp đúng nhịp an toàn', () => {
  const sent: { at: number; type: string; msg: any }[] = [];
  const meta = MAPS[TOWN_MAP_ID];
  const npc = TOWN_NPCS[TOWN_MAP_ID]?.[0];
  assert.ok(meta && npc);

  const mePos = {
    x: meta.raw.entry.x + npc.dx + 10,
    y: meta.raw.entry.y + npc.dy + 10,
    hp: 500,
    level: 25,
    faction: 'thienvuong',
    mounted: true,
    stallTitle: '',
  };

  const goldDef = ITEMS['gold-2'];
  assert.ok(goldDef?.gold);
  const goodArmor: Item = {
    uid: 'u1',
    def: 'gold-2',
    q: QUALITY.gold,
    series: 'kim',
    magic: goldDef.gold.lines.map(([a, lo]) => [a, lo[0], 0]),
  };
  const goodHelm: Item = {
    uid: 'u2',
    def: 'gold-2',
    q: QUALITY.gold,
    series: 'kim',
    magic: goldDef.gold.lines.map(([a, lo]) => [a, lo[0], 0]),
  };
  const bag: (Item | null)[] = Array(120).fill(null);
  bag[0] = goodArmor;
  bag[1] = goodHelm;

  const sc: BotScenario = {
    ...DEFAULT_BOT_SCENARIO,
    activities: { ...DEFAULT_BOT_SCENARIO.activities, sell: true },
  };

  const host: StallMarketHost = {
    mapId: TOWN_MAP_ID,
    bag,
    equip: {},
    money: 10_000,
    levels: { 40: 5 },
    stats: { progress: { level: 25 } } as any,
    rand: () => 0.1,
    scenario: sc,
    lastStallDetail: null,
    stallDetailVersion: 0,
    online: true,
    stopped: false,
    safe: () => true,
    me: () => mePos,
    actors: () => [],
    sessionId: () => 'self',
    wearable: () => true,
    send: (type, msg) => {
      sent.push({ at: now, type, msg });
      if (type === C2S.mount) mePos.mounted = false;
      if (type === C2S.move) {
        mePos.x = (msg as any).x;
        mePos.y = (msg as any).y;
      }
      if (type === C2S.stallPrice) {
        const { slot, currency, price } = msg as any;
        if (bag[slot]) bag[slot]!.stallPrice = { currency, price };
      }
      if (type === C2S.stallOpen) mePos.stallTitle = (msg as any).title;
      if (type === C2S.stallClose) mePos.stallTitle = '';
    },
  };

  let now = 0;
  const market = new BotStallMarket(host, 0);
  // Qua cooldown khởi tạo (1 + 0.1*3 = 1.3 phút)
  now = 90_000;
  for (let i = 0; i < 8; i++) {
    market.update(now);
    now += 2000;
  }

  const types = sent.map(s => s.type);
  assert.deepEqual(types, [C2S.mount, C2S.move, C2S.stallPrice, C2S.stallPrice, C2S.stallOpen]);
  assert.ok(mePos.stallTitle.length >= 1 && mePos.stallTitle.length <= 20);
  for (let i = 1; i < sent.length; i++) {
    assert.ok(sent[i].at - sent[i - 1].at >= 1600, 'Nhịp gửi lệnh phải >= 1600 ms (< 30 msg/s)');
  }
});

test('Đợt 2.3: BotStallMarket dạo xem sạp khác, mua đồ nâng cấp giá hợp lý và bỏ qua đồ quá đắt/sai vũ khí', () => {
  const sent: { type: string; msg: any }[] = [];
  let purchased = false;

  const sc: BotScenario = {
    ...DEFAULT_BOT_SCENARIO,
    activities: { ...DEFAULT_BOT_SCENARIO.activities, sell: false },
  };

  const detail: StallDetailMsg = {
    charId: 'seller_1',
    title: 'Sạp người chơi',
    items: Array(120).fill(null),
    prices: {},
  };
  // Ô 0: vũ khí kiếm (sai với Thiên Vương dùng Thương reqWt=3)
  const swordDef = Object.values(ITEMS).find(d => d.kind === 'melee' && weaponTypeOf(d) === 0);
  // Ô 1: áo cấp 2 giá cắt cổ 500_000
  // Ô 2: áo cấp 2 giá hợp lý 4000
  assert.ok(swordDef);
  detail.items[0] = { uid: 's0', def: swordDef.id, q: QUALITY.magic, series: 'kim', magic: [['physicsenhance_p', 50, 0]] };
  detail.prices['0'] = { currency: 'money', price: 3000 };
  detail.items[1] = { uid: 's1', def: 'armor-0-2', q: QUALITY.magic, series: 'kim', magic: [['lifemax_v', 100, 0]] };
  detail.prices['1'] = { currency: 'money', price: 500_000 };
  detail.items[2] = { uid: 's2', def: 'armor-0-2', q: QUALITY.magic, series: 'kim', magic: [['lifemax_v', 80, 0]] };
  detail.prices['2'] = { currency: 'money', price: 4000 };

  let lastDetail: StallDetailMsg | null = null;
  let detailVersion = 0;

  const host: StallMarketHost = {
    mapId: TOWN_MAP_ID,
    bag: Array(120).fill(null),
    equip: {},
    money: 100_000,
    levels: { 40: 5 }, // Thiên Vương Thương Pháp (skill 40 yêu cầu thương detail=3)
    stats: { progress: { level: 30 } } as any,
    rand: () => 0,
    scenario: sc,
    get lastStallDetail() { return lastDetail; },
    get stallDetailVersion() { return detailVersion; },
    online: true,
    stopped: false,
    safe: () => true,
    me: () => ({ x: 1000, y: 1000, hp: 500, level: 30, faction: 'thienvuong', mounted: false, stallTitle: '' }),
    actors: () => [{ id: 'seller_1', x: 1050, y: 1050, isSelf: false, state: { kind: 'player', name: 'PlayerA', hp: 500, stallTitle: 'Sạp người chơi' } } as AutoActor],
    sessionId: () => 'bot_1',
    wearable: () => true,
    send: (type, msg) => {
      sent.push({ type, msg });
      if (type === C2S.stallInspect) {
        lastDetail = detail;
        detailVersion++;
      }
    },
    onStallPurchase: () => { purchased = true; },
  };

  const market = new BotStallMarket(host, 0);
  market.update(30_000);
  assert.equal(sent[0]?.type, C2S.stallInspect);

  market.update(32_000);
  assert.equal(sent[1]?.type, C2S.stallBuy);
  assert.deepEqual(sent[1]?.msg, { charId: 'seller_1', slot: 2 });
  assert.equal(purchased, true);
});

test('Đợt 2.4: BotLifecycle nghỉ giải lao sạch theo chu kỳ và throttle chat ngữ cảnh', () => {
  const sent: { type: string; msg: any }[] = [];
  const breaks: number[] = [];
  let worldChatAt = 0;
  let stalling = false;

  const sc = normalizeBotScenario({
    ...DEFAULT_BOT_SCENARIO,
    activities: { ...DEFAULT_BOT_SCENARIO.activities, socialLifecycle: true },
  });
  assert.equal(sc.activities.socialLifecycle, true);

  const host: LifecycleHost = {
    scenario: sc,
    rand: () => 0.1,
    online: true,
    stopped: false,
    isStalling: () => stalling,
    send: (type, msg) => sent.push({ type, msg }),
    takeBreak: ms => { breaks.push(ms); },
    getWorldChatAt: () => worldChatAt,
    setWorldChatAt: next => { worldChatAt = next; },
  };

  const lc = new BotLifecycle(host, 0);
  lc.onConnected(0);

  // Khi đang mở sạp thì chưa được nghỉ
  stalling = true;
  assert.equal(lc.update(ONLINE_SESSION_RANGE_MS[1] + 1000), false);
  assert.equal(breaks.length, 0);

  // Đóng sạp -> cho nghỉ trong khoảng [5 phút, 15 phút]
  stalling = false;
  assert.equal(lc.update(ONLINE_SESSION_RANGE_MS[1] + 1000), true);
  assert.equal(breaks.length, 1);
  assert.ok(breaks[0] >= REST_BREAK_RANGE_MS[0] && breaks[0] <= REST_BREAK_RANGE_MS[1]);

  // Chat ngữ cảnh tôn trọng cooldown mỗi bot
  const chatNow = 200_000;
  assert.equal(lc.onTeamJoined(chatNow), true);
  assert.equal(lc.onStallPurchased(chatNow + 1000), false);
  assert.equal(lc.onStallPurchased(chatNow + CONTEXT_CHAT_COOLDOWN_MS + 10_000), true);
  assert.equal(sent.length, 2);
});
