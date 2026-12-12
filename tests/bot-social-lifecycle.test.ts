import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BAG_SIZE, C2S, DEFAULT_BOT_SCENARIO, ITEMS, MAPS, QUALITY, S2C, TOWN_MAP_ID, TOWN_NPCS,
  combatRulesAt, normalizeBotScenario, trainingMapsForLevel, weaponTypeOf,
  type AutoActor, type BotScenario, type Item, type StallDetailMsg, type TrainingMap,
} from '@vltk/shared';
import { resolveTrainingTarget } from '../apps/server/src/net/MapRoom.ts';
import type { Sim } from '../apps/server/src/world/entity.ts';
import {
  inspectStall, resetStallsForTest, stallBuy, stallClose, stallOnline, stallOpen,
  stallSetPrice, type StallSeat,
} from '../apps/server/src/world/stalls.ts';
import { tierSkillsForFaction } from '../tools/bots/runner/BotProgression.ts';
import {
  BotStallMarket, STALL_CITY_IDS, STALL_DURATION_RANGE_MS, STALL_NPC_MIN_DIST,
  STALL_SPACING_MIN, StallCoordinator, getStallAnchors, isStallSellerBot,
  type StallMarketHost,
} from '../tools/bots/runner/BotStallMarket.ts';
import {
  BotLifecycle, CONTEXT_CHAT_COOLDOWN_MS, ONLINE_SESSION_RANGE_MS, REST_BREAK_RANGE_MS,
  type LifecycleHost,
} from '../tools/bots/runner/BotLifecycle.ts';

function fakeSim(id: string, level: number): Sim {
  return {
    id,
    charId: id,
    kind: 'player',
    a: { name: id, kind: 'player' } as Sim['a'],
    progress: { prog: { level } } as Sim['progress'],
  } as Sim;
}

function makeStallSim(
  charId: string,
  name: string,
  mapId: number,
  opts: {
    money?: number;
    level?: number;
    faction?: string;
    mounted?: boolean;
    x?: number;
    y?: number;
    bag?: (Item | null)[];
  } = {},
) {
  const bag: (Item | null)[] = opts.bag ?? Array(BAG_SIZE).fill(null);
  const meta = MAPS[mapId];
  const npcs = (TOWN_NPCS[mapId] ?? []).map(n => ({
    x: meta.raw.entry.x + n.dx,
    y: meta.raw.entry.y + n.dy,
  }));
  const sim = {
    id: `sess-${charId}`,
    charId,
    kind: 'player',
    a: {
      name,
      kind: 'player',
      camp: 'justice',
      level: opts.level ?? 30,
      hp: 500,
      mounted: opts.mounted ?? false,
      attackTarget: '',
      stallTitle: '',
      faction: opts.faction ?? 'thienvuong',
      x: opts.x ?? meta.raw.entry.x,
      y: opts.y ?? meta.raw.entry.y,
    },
    bag,
    bagSpill: [] as Item[],
    money: opts.money ?? 100_000,
    knb: 0,
  } as unknown as Sim;
  const messages: { type: string; msg: unknown }[] = [];
  const seat: StallSeat = {
    sim,
    actorId: `sess-${charId}`,
    mapId,
    send: (type, msg) => messages.push({ type, msg }),
    notify: () => undefined,
    syncAndSave: () => undefined,
    npcPositions: () => npcs,
  };
  stallOnline(charId, seat);
  return { sim, seat, messages, npcs };
}

test('Đợt 2.1: trainingMapsForLevel và resolveTrainingTarget phân tán bot sang map ít người nhất (chênh 15–20 cấp)', () => {
  const list: TrainingMap[] = [
    { mapId: 53, name: 'Ba Lăng huyện', lo: 1, hi: 9 },
    { mapId: 4, name: 'Kim Quang Động', lo: 20, hi: 29 },
    { mapId: 19, name: 'Kiếm Các Tây Nam', lo: 20, hi: 29 },
    { mapId: 79, name: 'Tương Dương phụ cận', lo: 20, hi: 30 },
    { mapId: 39, name: 'Thục Cương Sơn', lo: 30, hi: 39 },
  ];

  // Cấp 35: map 20–29 (mid 24.5) > 35 - 15 (20) -> vẫn chọn bãi 1–9 (mid 5)
  const pool35 = trainingMapsForLevel(list, 35);
  assert.deepEqual(pool35.map(m => m.mapId), [53]);

  // Cấp 40: map 20–29 / 20–30 (mid 24.5..25 <= 40 - 15) -> phân tán qua [4, 19, 79]
  const pool40 = trainingMapsForLevel(list, 40);
  assert.deepEqual(pool40.map(m => m.mapId).sort((a, b) => a - b), [4, 19, 79]);

  const pop: Record<number, number> = { 4: 12, 19: 1, 79: 4 };
  const picked = resolveTrainingTarget(fakeSim('char_a', 40), TOWN_MAP_ID, list, id => pop[id] ?? 0);
  assert.equal(picked.alreadyThere, false);
  assert.equal(picked.targetMapId, 19);

  const stay = resolveTrainingTarget(fakeSim('char_b', 40), 79, list, id => pop[id] ?? 0);
  assert.equal(stay.alreadyThere, true);
});

test('Phân nhóm 90% bot bày bán sạp hàng / 10% bot rao kênh Mua bán (tất định)', () => {
  let stallCount = 0;
  for (let i = 1; i <= 100; i++) {
    const name = `botfixed_${String(i).padStart(3, '0')}`;
    const first = isStallSellerBot(name);
    assert.equal(first, isStallSellerBot(name));
    if (first) stallCount++;
  }
  assert.ok(stallCount >= 85 && stallCount <= 95, `Expected ~90% stall sellers, got ${stallCount}%`);
});

test('Đợt 2.2: BotStallMarket tự teleport về thành chính, tìm chỗ thoáng, định giá theo uid và mở sạp 3-4h (tích hợp stalls.ts)', () => {
  resetStallsForTest();
  const coordinator = new StallCoordinator();
  const sent: { at: number; type: string; msg: any }[] = [];

  const goldDef = ITEMS['gold-2'];
  assert.ok(goldDef?.gold);
  const bag: (Item | null)[] = Array(BAG_SIZE).fill(null);
  bag[0] = {
    uid: 'u1',
    def: 'gold-2',
    q: QUALITY.gold,
    series: 'kim',
    magic: goldDef.gold.lines.map(([a, lo]) => [a, lo[0], 0]),
  };
  bag[1] = {
    uid: 'u2',
    def: 'gold-2',
    q: QUALITY.gold,
    series: 'kim',
    magic: goldDef.gold.lines.map(([a, lo]) => [a, lo[0], 0]),
  };

  // Chọn tên bot thuộc nhóm 90% bày bán
  const botName = Array.from({ length: 20 }, (_, i) => `botfixed_${i + 1}`).find(isStallSellerBot)!;
  let curMapId = 4; // Đang ở Kim Quang Động (bãi train)
  const mePos = {
    x: 1000,
    y: 1000,
    hp: 500,
    level: 25,
    faction: 'thienvuong',
    mounted: true,
    stallTitle: '',
  };
  let serverSim: Sim | null = null;
  let market!: BotStallMarket;
  let now = 0;

  const sc: BotScenario = {
    ...DEFAULT_BOT_SCENARIO,
    activities: { ...DEFAULT_BOT_SCENARIO.activities, sell: true },
  };

  const host: StallMarketHost = {
    name: botName,
    get mapId() { return curMapId; },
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
    safe: () => curMapId === 78 || curMapId === 37 || curMapId === 1,
    me: () => mePos,
    actors: () => [],
    sessionId: () => `sess-${botName}`,
    wearable: () => true,
    send: (type, msg) => {
      sent.push({ at: now, type, msg });
      if (type === C2S.teleport) {
        curMapId = (msg as any).mapId;
        assert.ok((STALL_CITY_IDS as readonly number[]).includes(curMapId));
        const meta = MAPS[curMapId];
        mePos.x = meta.raw.entry.x;
        mePos.y = meta.raw.entry.y;
        const created = makeStallSim(botName, botName, curMapId, {
          level: 25,
          mounted: mePos.mounted,
          x: mePos.x,
          y: mePos.y,
          bag,
        });
        serverSim = created.sim;
        market.onMapChanged(curMapId);
      }
      if (type === C2S.mount) {
        mePos.mounted = Boolean((msg as any).on);
        if (serverSim) serverSim.a.mounted = mePos.mounted;
      }
      if (type === C2S.move) {
        mePos.x = (msg as any).x;
        mePos.y = (msg as any).y;
        if (serverSim) {
          serverSim.a.x = mePos.x;
          serverSim.a.y = mePos.y;
        }
      }
      if (type === C2S.stallPrice) {
        const { uid, price, currency } = msg as any;
        assert.equal(typeof uid, 'string');
        assert.equal(stallSetPrice(botName, uid, price, currency), true);
      }
      if (type === C2S.stallOpen) {
        assert.equal(stallOpen(botName, (msg as any).title), true);
        mePos.stallTitle = serverSim!.a.stallTitle;
      }
      if (type === C2S.stallClose) {
        assert.equal(stallClose(botName), true);
        mePos.stallTitle = serverSim!.a.stallTitle;
      }
    },
  };

  market = new BotStallMarket(host, 0, coordinator);
  now = 90_000;
  for (let i = 0; i < 10; i++) {
    market.update(now);
    now += 2000;
  }

  const types = sent.map(s => s.type);
  assert.deepEqual(types, [
    C2S.teleport,
    C2S.mount,
    C2S.move,
    C2S.stallPrice,
    C2S.stallPrice,
    C2S.stallOpen,
  ]);
  assert.ok(mePos.stallTitle.length >= 1 && mePos.stallTitle.length <= 20);
  for (let i = 1; i < sent.length; i++) {
    assert.ok(sent[i].at - sent[i - 1].at >= 1600, 'Nhịp gửi lệnh phải >= 1600 ms (< 30 msg/s)');
  }

  // Kiểm tra thời lượng 3-4h: chưa tới 3h vẫn mở, qua 4h tự đóng sạp
  const openAt = sent[sent.length - 1].at;
  assert.equal(market.update(openAt + STALL_DURATION_RANGE_MS[0] - 5000), true);
  assert.ok(mePos.stallTitle.length > 0);
  assert.equal(market.update(openAt + STALL_DURATION_RANGE_MS[1] + 5000), true);
  assert.equal(mePos.stallTitle, '');
});

test('Đợt 2.3: BotStallMarket chạy lại gần sạp, gọi stallInspect & stallBuy đúng schema thật (tích hợp stalls.ts)', () => {
  resetStallsForTest();
  const coordinator = new StallCoordinator();
  const sent: { type: string; msg: any }[] = [];
  let purchased = false;

  const mapId = 78; // Tương Dương
  const meta = MAPS[mapId];
  const sellerX = meta.raw.entry.x + 250;
  const sellerY = meta.raw.entry.y + 250;

  // Chuẩn bị sạp thật trên server
  const swordDef = Object.values(ITEMS).find(d => d.kind === 'melee' && weaponTypeOf(d) === 0);
  assert.ok(swordDef);
  const sellerBag: (Item | null)[] = Array(BAG_SIZE).fill(null);
  sellerBag[0] = { uid: 's0', def: swordDef.id, q: QUALITY.magic, series: 'kim', magic: [['physicsenhance_p', 50, 0]] };
  sellerBag[1] = { uid: 's1', def: 'armor-0-2', q: QUALITY.magic, series: 'kim', magic: [['lifemax_v', 100, 0]] };
  sellerBag[2] = { uid: 's2', def: 'armor-0-2', q: QUALITY.magic, series: 'kim', magic: [['lifemax_v', 80, 0]] };

  const seller = makeStallSim('seller_1', 'PlayerA', mapId, {
    money: 10_000,
    level: 40,
    x: sellerX,
    y: sellerY,
    bag: sellerBag,
  });
  assert.equal(stallSetPrice('seller_1', 's0', 3000, 'money'), true);
  assert.equal(stallSetPrice('seller_1', 's1', 500_000, 'money'), true);
  assert.equal(stallSetPrice('seller_1', 's2', 4000, 'money'), true);
  assert.equal(stallOpen('seller_1', 'Sạp người chơi'), true);

  // Bot mua đứng cách xa 400 px trên cùng map Tương Dương
  const buyerBag: (Item | null)[] = Array(BAG_SIZE).fill(null);
  const buyerServer = makeStallSim('bot_buyer', 'bot_buyer', mapId, {
    money: 100_000,
    level: 30,
    x: sellerX - 400,
    y: sellerY,
    bag: buyerBag,
  });

  const mePos = {
    x: sellerX - 400,
    y: sellerY,
    hp: 500,
    level: 30,
    faction: 'thienvuong',
    mounted: false,
    stallTitle: '',
  };
  let lastDetail: StallDetailMsg | null = null;
  let detailVersion = 0;

  const sc: BotScenario = {
    ...DEFAULT_BOT_SCENARIO,
    activities: { ...DEFAULT_BOT_SCENARIO.activities, sell: false },
  };

  const host: StallMarketHost = {
    name: 'bot_buyer',
    mapId,
    bag: buyerBag,
    equip: {},
    get money() { return buyerServer.sim.money ?? 0; },
    levels: { 40: 5 },
    stats: { progress: { level: 30 } } as any,
    rand: () => 0,
    scenario: sc,
    get lastStallDetail() { return lastDetail; },
    get stallDetailVersion() { return detailVersion; },
    online: true,
    stopped: false,
    safe: () => true,
    me: () => mePos,
    actors: () => [{
      id: 'seller_1',
      x: sellerX,
      y: sellerY,
      isSelf: false,
      state: { kind: 'player', name: 'PlayerA', hp: 500, stallTitle: seller.sim.a.stallTitle },
    } as AutoActor],
    sessionId: () => 'sess-bot_buyer',
    wearable: () => true,
    send: (type, msg) => {
      sent.push({ type, msg });
      if (type === C2S.move) {
        mePos.x = (msg as any).x;
        mePos.y = (msg as any).y;
        buyerServer.sim.a.x = mePos.x;
        buyerServer.sim.a.y = mePos.y;
      }
      if (type === C2S.stallInspect) {
        inspectStall('bot_buyer', (msg as any).charId);
        const detailMsg = buyerServer.messages.filter(m => m.type === S2C.stallDetail).pop()?.msg as StallDetailMsg | undefined;
        if (detailMsg) {
          lastDetail = detailMsg;
          detailVersion++;
        }
      }
      if (type === C2S.stallBuy) {
        const { sellerCharId, uid, price, currency } = msg as any;
        assert.equal(stallBuy('bot_buyer', sellerCharId, uid, price, currency), true);
      }
    },
    onStallPurchase: () => { purchased = true; },
  };

  const market = new BotStallMarket(host, 0, coordinator);
  // Bước 1: chọn sạp và chạy lại gần (C2S.move)
  market.update(30_000);
  assert.equal(sent[0]?.type, C2S.move);
  assert.ok(Math.hypot(mePos.x - sellerX, mePos.y - sellerY) <= 100);

  // Bước 2: tới gần -> chuyển sang browse
  market.update(32_000);
  // Bước 3: hết thời gian browse -> gửi stallInspect
  market.update(34_000);
  assert.equal(sent[1]?.type, C2S.stallInspect);

  // Bước 4: nhận stallDetail với prices[item.uid] -> gửi stallBuy đúng schema
  market.update(36_000);
  assert.equal(sent[2]?.type, C2S.stallBuy);
  assert.deepEqual(sent[2]?.msg, {
    sellerCharId: 'seller_1',
    uid: 's2',
    price: 4000,
    currency: 'money',
  });
  assert.equal(purchased, true);
  assert.equal(buyerServer.sim.money, 96_000);
  // Thuế Thành thị 5%: 4000 - 200 = 3800
  assert.equal(seller.sim.money, 13_800);
  assert.equal(buyerBag.find(it => it?.uid === 's2')?.def, 'armor-0-2');
});

test('Không đè vị trí & rải đều 2 khu Chủ dược điếm tại Phượng Tường (map 1)', () => {
  const coordinator = new StallCoordinator();
  // Đăng ký 60 bot để trần 25% = 15 sạp
  for (let i = 0; i < 60; i++) coordinator.register(`fleet_${i}`);

  const anchors = getStallAnchors(1);
  assert.equal(anchors.length, 2);

  const meta = MAPS[1];
  const npcs = TOWN_NPCS[1] ?? [];
  const placed: { x: number; y: number; zoneId: string }[] = [];

  for (let i = 0; i < 12; i++) {
    const botId = `fleet_${i}`;
    const sc: BotScenario = { ...DEFAULT_BOT_SCENARIO };
    const host: StallMarketHost = {
      name: botId,
      mapId: 1,
      bag: Array(BAG_SIZE).fill(null),
      equip: {},
      money: 0,
      levels: {},
      stats: null,
      rand: () => ((i * 7) % 13) / 13,
      scenario: sc,
      lastStallDetail: null,
      stallDetailVersion: 0,
      online: true,
      stopped: false,
      safe: () => true,
      me: () => ({ x: meta.raw.entry.x, y: meta.raw.entry.y, hp: 500, stallTitle: '' }),
      actors: () => placed.map((p, idx) => ({
        id: `actor_${idx}`,
        x: p.x,
        y: p.y,
        isSelf: false,
        state: { kind: 'player', name: `fleet_${idx}`, hp: 500, stallTitle: 'Bán đồ' },
      } as AutoActor)),
      sessionId: () => `sess_${botId}`,
      wearable: () => true,
      send: () => undefined,
    };

    const market = new BotStallMarket(host, 0, coordinator);
    const spot = market.findSpaciousStallSpot(1);
    assert.ok(spot, `Bot ${i} phải tìm được vị trí thoáng`);
    assert.equal(combatRulesAt(meta, { x: spot.x, y: spot.y }).safe, true);

    for (const n of npcs) {
      const nx = meta.raw.entry.x + n.dx;
      const ny = meta.raw.entry.y + n.dy;
      assert.ok(Math.hypot(spot.x - nx, spot.y - ny) >= STALL_NPC_MIN_DIST);
    }
    for (const prev of placed) {
      assert.ok(Math.hypot(spot.x - prev.x, spot.y - prev.y) >= STALL_SPACING_MIN);
    }

    coordinator.reserveSpot(botId, 1, spot.x, spot.y, spot.zoneId, 0);
    placed.push(spot);
  }

  const zones = new Set(placed.map(p => p.zoneId));
  assert.equal(zones.size, 2, 'Phải phân bổ sạp ra cả 2 khu Chủ dược điếm ở Phượng Tường');
});

test('Trần đồng thời StallCoordinator giữ bãi train không bị trống', () => {
  const coordinator = new StallCoordinator();
  for (let i = 0; i < 20; i++) coordinator.register(`b_${i}`);
  // 20 * 0.25 = 5 sạp đồng thời tối đa
  assert.equal(coordinator.maxConcurrentStalls(), 5);
  for (let i = 0; i < 5; i++) {
    assert.equal(coordinator.canClaimSlot(`b_${i}`), true);
    coordinator.reserveSpot(`b_${i}`, 78, 1000 + i * 200, 1000, 'npc-datau', 0);
  }
  assert.equal(coordinator.canClaimSlot('b_5'), false);
  coordinator.release('b_0');
  assert.equal(coordinator.canClaimSlot('b_5'), true);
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

  stalling = true;
  assert.equal(lc.update(ONLINE_SESSION_RANGE_MS[1] + 1000), false);
  assert.equal(breaks.length, 0);

  stalling = false;
  assert.equal(lc.update(ONLINE_SESSION_RANGE_MS[1] + 1000), true);
  assert.equal(breaks.length, 1);
  assert.ok(breaks[0] >= REST_BREAK_RANGE_MS[0] && breaks[0] <= REST_BREAK_RANGE_MS[1]);

  const chatNow = 200_000;
  assert.equal(lc.onTeamJoined(chatNow), true);
  assert.equal(lc.onStallPurchased(chatNow + 1000), false);
  assert.equal(lc.onStallPurchased(chatNow + CONTEXT_CHAT_COOLDOWN_MS + 10_000), true);
  assert.equal(sent.length, 2);
});

test('BotStallMarket tạm hoãn bày sạp và dạo chợ khi chưa học xong / chưa đạt skill 90 cấp 16, mở lại khi đạt cấp 16', () => {
  let botName = 'botfixed_001';
  for (let i = 0; i < 50; i++) {
    const candidate = `botfixed_${String(i).padStart(3, '0')}`;
    if (isStallSellerBot(candidate)) { botName = candidate; break; }
  }
  const coordinator = new StallCoordinator();
  const goldDef = ITEMS['gold-2'];
  assert.ok(goldDef?.gold);
  const bag: (Item | null)[] = Array(60).fill(null);
  bag[0] = { uid: 'eq-1', def: 'gold-2', q: QUALITY.gold, series: 'kim', magic: goldDef.gold.lines.map(([a, lo]) => [a, lo[0], 0]) };
  bag[1] = { uid: 'eq-2', def: 'gold-2', q: QUALITY.gold, series: 'kim', magic: goldDef.gold.lines.map(([a, lo]) => [a, lo[0], 0]) };

  const shaolin90 = tierSkillsForFaction('shaolin', 90);
  const levels: Record<number, number> = {};
  const sent: string[] = [];
  const sc = normalizeBotScenario({
    ...DEFAULT_BOT_SCENARIO,
    activities: { ...DEFAULT_BOT_SCENARIO.activities, sell: true },
    auto: { ...DEFAULT_BOT_SCENARIO.auto, autoFollowLeader: false },
  });

  const host: StallMarketHost = {
    name: botName,
    mapId: 78,
    bag,
    equip: {},
    money: 50_000,
    levels,
    stats: { progress: { level: 85, exp: 0, potentialPoints: 0, skillPoints: 0 }, series: 'kim', fortune: 0 } as any,
    rand: () => 0.1,
    scenario: sc,
    lastStallDetail: null,
    stallDetailVersion: 0,
    online: true,
    stopped: false,
    safe: () => true,
    me: () => ({ id: botName, x: 1000, y: 1000, hp: 1000, level: 85, faction: 'shaolin', mounted: false }),
    actors: () => [{ id: 'other_stall', x: 1100, y: 1100, isSelf: false, state: { kind: 'player', level: 85, hp: 100, maxHp: 100, mp: 100, maxMp: 100, boss: 0, sprite: '', stallTitle: 'Bán đồ' } }],
    sessionId: () => botName,
    wearable: () => true,
    send: type => { sent.push(type); },
  };

  const market = new BotStallMarket(host, 0, coordinator);
  // Chưa học skill 90 -> không mở sạp, không đi xem sạp
  assert.equal(market.update(300_000), false);
  assert.equal(sent.length, 0);

  // Đã học hết skill 90 nhưng mới cấp 15 -> vẫn tạm hoãn
  for (const id of shaolin90) levels[id] = 15;
  assert.equal(market.update(310_000), false);
  assert.equal(sent.length, 0);

  // Đã luyện skill 90 tấn công lên cấp 16 -> được phép mở sạp bình thường
  levels[shaolin90[0]] = 16;
  assert.equal(market.update(320_000), true);
  assert.ok(sent.includes(C2S.move) || sent.includes(C2S.stallPrice));
});
