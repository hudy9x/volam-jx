import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BAG_SIZE,
  C2S,
  DEFAULT_AUTO,
  DEFAULT_BOT_TONGKIM,
  FACTIONS,
  ITEMS,
  MAPS,
  TK_SIGNUP_MAP_ID,
  TOWN_MAP_ID,
  VANLOC_LENH_ID,
  addToBag,
  goldTierSuites,
  type Bag,
  type BotScenario,
  type GoldTier,
  type Item,
  type TkStateMsg,
} from '../packages/shared/src/index.ts';
import { World } from '../apps/server/src/world/World.ts';
import type { Sim } from '../apps/server/src/world/entity.ts';
import { equipItem } from '../apps/server/src/world/inventory.ts';
import { handleVanLoc } from '../apps/server/src/world/vanloc.ts';
import {
  isFullSuiteWorn,
  pickSuiteForBot,
  planNextGoldGearAction,
  selectTargetGoldTier,
  suiteSlotPlan,
} from '../tools/bots/runner/TkGoldGear.ts';
import { TongKimBehavior } from '../tools/bots/runner/TongKimBehavior.ts';

function makeSafeWorld(): World {
  return {
    meta: MAPS[TK_SIGNUP_MAP_ID],
    rules: { safe: true, pvp: false },
    hooks: {
      notify: () => {},
      log: () => {},
    },
  } as unknown as World;
}

function makeSim(faction: string, gender: 'male' | 'female', level: number): Sim {
  const bag: Bag = Array(BAG_SIZE).fill(null);
  return {
    id: 'bot-sim',
    kind: 'player',
    charId: 'char-bot',
    dead: false,
    bag,
    equip: {},
    money: 50_000_000,
    stats: { luck: 5 } as any,
    a: {
      x: 766,
      y: 3035,
      faction,
      gender,
      level,
      hp: 5000,
      maxHp: 5000,
      stallTitle: '',
      passiveFx: [],
    } as any,
    progress: {
      series: FACTIONS[faction]?.element ?? 'metal',
      prog: {
        level,
        exp: 0,
        potentialPoints: 0,
        skillPoints: 0,
        added: { str: 300, dex: 300, vit: 300, eng: 100 },
      },
    } as any,
    skills: new Map(),
    skillBonus: new Map(),
    states: new Map(),
    lockedSkills: new Set(),
  } as unknown as Sim;
}

test('pickSuiteForBot chọn đúng bộ theo tuyến kỹ năng & vũ khí (Võ Đang, Hoa Sơn, Thiếu Lâm, Đường Môn, Vũ Hồn, Tiêu Dao)', () => {
  // Võ Đang: 2 bộ đều dùng kiếm -> phân biệt qua skill (Kiếm #155/#151/#158 vs Khí #153/#152/#164)
  const wdKhi = pickSuiteForBot('vanloc', 'wudang', { 153: 20, 152: 20, 164: 20 });
  const wdKiem = pickSuiteForBot('vanloc', 'wudang', { 155: 20, 151: 20, 158: 20 });
  assert.ok(wdKhi && wdKiem);
  assert.notEqual(wdKhi.suite, wdKiem.suite);
  assert.ok(wdKhi.name.includes('Lưỡng Nghi'));
  assert.ok(wdKiem.name.includes('Thuần Dương'));

  // Hoa Sơn: 2 bộ đều dùng kiếm -> phân biệt qua skill (Khí #1372/#1376 vs Kiếm #1351/#1355)
  const hsKhi = pickSuiteForBot('vanloc', 'huashan', { 1372: 20, 1376: 20 });
  const hsKiem = pickSuiteForBot('vanloc', 'huashan', { 1351: 20, 1355: 20 });
  assert.ok(hsKhi && hsKiem);
  assert.notEqual(hsKhi.suite, hsKiem.suite);
  assert.ok(hsKhi.name.includes('Ngọc'));
  assert.ok(hsKiem.name.includes('Huyền Hư'));

  // Thiếu Lâm: Đao (#19) vs Quyền (#14) vs Côn (#10/#11)
  const slDao = pickSuiteForBot('vanloc', 'shaolin', { 19: 20, 6: 20 });
  const slQuyen = pickSuiteForBot('vanloc', 'shaolin', { 14: 20, 8: 20 });
  assert.ok(slDao && slQuyen);
  assert.ok(slDao.name.includes('Thiền Tâm'));
  assert.ok(slQuyen.name.includes('Định Thiền'));

  // Đường Môn: Phi Tiêu (#47) vs Tụ Tiễn (#54)
  const tmTieu = pickSuiteForBot('vanloc', 'tangmen', { 47: 20, 45: 20 });
  const tmTien = pickSuiteForBot('vanloc', 'tangmen', { 54: 20, 45: 20 });
  assert.ok(tmTieu && tmTien);
  assert.ok(tmTieu.name.includes('Vô'));
  assert.ok(tmTien.name.includes('Mị'));

  // Vũ Hồn: cả 2 nhẫn đều type 0 -> suiteSlotPlan phải gán đúng ring1 và ring2
  const vh = pickSuiteForBot('vanloc', 'vuhontang', { 1972: 20, 1964: 20 });
  assert.ok(vh);
  const vhPlan = suiteSlotPlan(vh);
  assert.equal(vhPlan.length, 10);
  const vhSlots = new Set(vhPlan.map(p => p.slot));
  assert.equal(vhSlots.size, 10);
  assert.ok(vhSlots.has('ring1'));
  assert.ok(vhSlots.has('ring2'));

  // Tiêu Dao không có bộ -> trả null an toàn
  assert.equal(pickSuiteForBot('vanloc', 'xiaoyao', { 1800: 20 }), null);

  // Đang mặc dở 1 món của bộ Thiền Tâm -> giữ nguyên Thiền Tâm dù skill hợp Quyền
  const partialPiece = slDao.pieces[0];
  const keepPartial = pickSuiteForBot('vanloc', 'shaolin', { 14: 20, 8: 20 }, { amulet: { uid: 'p1', def: partialPiece.id, q: 3 } });
  assert.equal(keepPartial?.suite, slDao.suite);
});

test('Tiến trình tuần tự Vân Lộc -> Huyền Viên -> Kim Ô & tương tác thật với handleVanLoc / equipItem', () => {
  assert.equal(MAPS[TK_SIGNUP_MAP_ID].safe, true);
  const w = makeSafeWorld();
  const sim = makeSim('vuhontang', 'male', 150);
  const levels = { 1972: 20, 1964: 20 };
  let tkAccum = 0;

  const runUpgradeCycle = (addAccum: number): { bought: number; crafted: number; exchanged: number; equipped: number } => {
    tkAccum += addAccum;
    const counts = { bought: 0, crafted: 0, exchanged: 0, equipped: 0 };
    for (let guard = 0; guard < 200; guard++) {
      const action = planNextGoldGearAction({
        faction: sim.a.faction,
        gender: sim.a.gender,
        level: sim.a.level,
        levels,
        equip: sim.equip as Partial<Record<string, Item>>,
        bag: sim.bag!,
        tkAccum,
        money: sim.money ?? 0,
      });
      if (!action) break;

      if (action.type === 'buyToken') {
        const def = ITEMS[action.itemId]!;
        const cost = (def.tkAccumPrice ?? 0) * action.count;
        assert.ok(tkAccum >= cost);
        tkAccum -= cost;
        addToBag(sim.bag!, { uid: `tok-${guard}`, def: def.id, q: 0, qty: action.count });
        counts.bought += action.count;
      } else if (action.type === 'craftToken') {
        assert.equal(handleVanLoc(w, sim, { op: 'craftToken', tier: action.tier }), true);
        counts.crafted++;
      } else if (action.type === 'exchange') {
        assert.equal(handleVanLoc(w, sim, { op: 'exchange', tier: action.tier, itemId: action.itemId }), true);
        counts.exchanged++;
      } else {
        assert.equal(equipItem(w, sim, action.bagIndex, action.slot), true);
        counts.equipped++;
      }
    }
    return counts;
  };

  // Trận 1: 9.000 điểm -> mua đúng 3 Vân Lộc Lệnh trong 1 lần, đổi 3 món và mặc 3 món
  const r1 = runUpgradeCycle(9_000);
  assert.deepEqual(r1, { bought: 3, crafted: 0, exchanged: 3, equipped: 3 });
  assert.equal(tkAccum, 0);
  assert.equal(selectTargetGoldTier({
    faction: sim.a.faction, gender: sim.a.gender, level: sim.a.level, levels,
    equip: sim.equip as any, bag: sim.bag!, tkAccum, money: sim.money ?? 0,
  })?.tier, 'vanloc');

  // Trận 2: +21.000 điểm -> mua 7 Vân Lộc Lệnh còn thiếu, mặc đủ 10/10 Vân Lộc (kể cả ring1 & ring2)
  const r2 = runUpgradeCycle(21_000);
  assert.deepEqual(r2, { bought: 7, crafted: 0, exchanged: 7, equipped: 7 });
  const vlSuite = goldTierSuites('vanloc', 'vuhontang').find(s => isFullSuiteWorn(sim.equip as any, s));
  assert.ok(vlSuite, 'Phải mặc full 10/10 Vân Lộc');
  assert.ok(sim.equip!.ring1 && sim.equip!.ring2 && sim.equip!.ring1.def !== sim.equip!.ring2.def);

  // Trận 3: +45.000 điểm -> tự động chuyển sang Huyền Viên và mặc full 10/10 Huyền Viên
  const r3 = runUpgradeCycle(45_000);
  assert.deepEqual(r3, { bought: 10, crafted: 0, exchanged: 10, equipped: 10 });
  const hvSuite = goldTierSuites('huyenvien', 'vuhontang').find(s => isFullSuiteWorn(sim.equip as any, s));
  assert.ok(hvSuite, 'Phải mặc full 10/10 Huyền Viên');

  // Trận 4: +70.000 điểm -> chuyển sang Kim Ô, mặc full 10/10 Kim Ô và giữ lại 10.000 điểm dư
  const r4 = runUpgradeCycle(70_000);
  assert.deepEqual(r4, { bought: 10, crafted: 0, exchanged: 10, equipped: 10 });
  assert.equal(tkAccum, 10_000);
  const koSuite = goldTierSuites('kimo', 'vuhontang').find(s => isFullSuiteWorn(sim.equip as any, s));
  assert.ok(koSuite, 'Phải mặc full 10/10 Kim Ô');

  // Đã full Kim Ô -> không mua thêm nữa
  const r5 = runUpgradeCycle(50_000);
  assert.deepEqual(r5, { bought: 0, crafted: 0, exchanged: 0, equipped: 0 });
});

test('Giới hạn cấp: bot cấp 100 dừng sau khi full Vân Lộc; Hoa Sơn cấp 130 dừng sau khi full Huyền Viên', () => {
  // Bot cấp 100 đã full Vân Lộc -> không nâng lên Huyền Viên (yêu cầu cấp 120)
  const vlSuite = pickSuiteForBot('vanloc', 'shaolin', { 14: 20 })!;
  const vlEquip: Partial<Record<string, Item>> = {};
  for (const { piece, slot } of suiteSlotPlan(vlSuite)) {
    vlEquip[slot] = { uid: `vl-${slot}`, def: piece.id, q: 3 };
  }
  assert.equal(selectTargetGoldTier({
    faction: 'shaolin',
    gender: 'male',
    level: 100,
    levels: { 14: 20 },
    equip: vlEquip,
    bag: Array(BAG_SIZE).fill(null),
    tkAccum: 100_000,
    money: 50_000_000,
  }), null);

  // Bot Hoa Sơn cấp 130 đã full Huyền Viên -> không nâng lên Kim Ô (yêu cầu cấp 140)
  const hvSuite = pickSuiteForBot('huyenvien', 'huashan', { 1372: 20 })!;
  const hvEquip: Partial<Record<string, Item>> = {};
  for (const { piece, slot } of suiteSlotPlan(hvSuite)) {
    hvEquip[slot] = { uid: `hv-${slot}`, def: piece.id, q: 3 };
  }
  assert.equal(selectTargetGoldTier({
    faction: 'huashan',
    gender: 'male',
    level: 130,
    levels: { 1372: 20 },
    equip: hvEquip,
    bag: Array(BAG_SIZE).fill(null),
    tkAccum: 100_000,
    money: 50_000_000,
  }), null);
});

test('TongKimBehavior trên map 323: giãn nhịp dưới 30 gói/giây, không gửi trùng khi chờ server, hoàn tất mua mặc trước khi báo danh', () => {
  const sent: { at: number; type: string; msg: any }[] = [];
  const w = makeSafeWorld();
  const sim = makeSim('shaolin', 'male', 150);
  let tkAccum = 30_000;

  const tkState: TkStateMsg = {
    matchId: 1,
    mode: 1,
    battleMapId: 378,
    phase: 'signup',
    remainSec: 120,
    tongCount: 0,
    kimCount: 0,
    tongScore: 0,
    kimScore: 0,
    marshalSpawned: false,
    tongMarshalAlive: false,
    kimMarshalAlive: false,
    winner: '',
    winReason: '',
    nextSchedule: '',
    devTools: false,
    me: {
      camp: '',
      points: 0,
      rank: 0,
      kills: 0,
      deaths: 0,
      npcKills: 0,
      streak: 0,
      maxStreak: 0,
      accum: tkAccum,
      inCamp: false,
      campRemainSec: 0,
      gateWaitSec: 0,
    },
    towers: [],
    top10: [],
  };

  // Đổ sẵn 50 bình HP/MP để restockPotionsInCamp không chen ngang
  addToBag(sim.bag!, { uid: 'hp-full', def: 'hp-l', q: 0, qty: 50 });
  addToBag(sim.bag!, { uid: 'mp-full', def: 'mp-l', q: 0, qty: 15 });

  const mockBot: any = {
    mapId: TK_SIGNUP_MAP_ID,
    rand: () => 0.1,
    levels: { 14: 20, 8: 20 },
    bonus: {},
    bag: sim.bag,
    equip: sim.equip,
    money: sim.money,
    stats: { faction: 'shaolin', series: 'jin', progress: { level: 150 } },
    tkState,
    invVersion: 1,
    tkStateVersion: 1,
    me: () => sim.a,
    send: (type: string, msg: any) => {
      sent.push({ at: currentNow, type, msg });
      if (type === C2S.buy) {
        const def = ITEMS[msg.item]!;
        tkAccum -= (def.tkAccumPrice ?? 0) * msg.count;
        tkState.me!.accum = tkAccum;
        addToBag(sim.bag!, { uid: `tok-${sent.length}`, def: def.id, q: 0, qty: msg.count });
        mockBot.invVersion++;
        mockBot.tkStateVersion++;
      } else if (type === C2S.vanloc) {
        if (handleVanLoc(w, sim, msg)) {
          mockBot.invVersion++;
        }
      } else if (type === C2S.equip) {
        if (equipItem(w, sim, msg.index, msg.slot)) {
          mockBot.invVersion++;
        }
      }
    },
  };

  const sc: BotScenario = {
    server: 'ws://localhost:2567',
    count: 1,
    behavior: 'tongkim',
    reconnect: false,
    activities: { grind: true, chatLoot: false, sell: false, autoInviteTeam: false, autoAcceptTeam: false },
    auto: DEFAULT_AUTO,
    human: { reactionMs: [0, 0], maxOrdersPerSec: 12 },
    tongkim: DEFAULT_BOT_TONGKIM,
  };

  const behavior = new TongKimBehavior(mockBot, sc, 0);
  let currentNow = 1000;
  behavior.onMap(currentNow);

  // Giả lập gói S2C.inventory và S2C.tkState mới của map 323 tới sau 100ms
  currentNow = 1100;
  mockBot.invVersion++;
  mockBot.tkStateVersion++;

  // Chạy 20 tick/giây (mỗi 50ms) trong 18 giây
  for (let i = 0; i < 360; i++) {
    currentNow += 50;
    behavior.update(currentNow);
  }

  // Phải mua xong 10 Vân Lộc Lệnh + đổi + mặc full 10/10 Vân Lộc trước khi đăng ký
  const vlSuite = goldTierSuites('vanloc', 'shaolin').find(s => isFullSuiteWorn(sim.equip as any, s));
  assert.ok(vlSuite, 'Bot phải mặc đủ 10/10 Vân Lộc trên map 323');

  const buyMsgs = sent.filter(s => s.type === C2S.buy && s.msg?.item === VANLOC_LENH_ID);
  assert.equal(buyMsgs.length, 1, 'Chỉ gửi 1 gói C2S.buy gộp cho cả 10 lệnh bài');
  assert.equal(buyMsgs[0].msg.count, 10);

  const registerIdx = sent.findIndex(s => s.type === C2S.tkAction && s.msg?.op === 'register');
  assert.ok(registerIdx > 0, 'Bot phải báo danh sau khi nâng cấp xong');
  const lastEquipIdx = sent.map(s => s.type).lastIndexOf(C2S.equip);
  assert.ok(registerIdx > lastEquipIdx, 'Chỉ báo danh sau khi đã mặc xong món cuối');

  // Kiểm tra bất biến #8: không bao giờ vượt 30 gói C2S trong mọi cửa sổ 1.000 ms
  for (let i = 0; i < sent.length; i++) {
    const winEnd = sent[i].at + 1000;
    const countInSec = sent.filter(s => s.at >= sent[i].at && s.at < winEnd).length;
    assert.ok(countInSec < 30, `Vượt ngưỡng 30 gói/giây: ${countInSec}`);
  }
});
