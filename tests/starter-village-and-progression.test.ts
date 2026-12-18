import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { MapSchema } from '@colyseus/schema';
import {
  AutoPlay, BOT_ROSTER, C2S, DEFAULT_AUTO, DEFAULT_VILLAGE_BY_SERIES, ITEMS, LEVEL, MAPS, SHOP_ITEMS,
  STARTER_VILLAGE_IDS, TOWN_NPCS, TOWN_PORTAL_ID, VILLAGE_SAFE_RADIUS,
  combatRulesAt, createGold, createItem, defaultStarterVillage, expToNext, factionAllowsGender,
  getDaTauNpcRawPos, guessRoute, isStarterVillage, monsterCurve, monsterExp, newProgress, normalizeBotScenario, planPotential, planSkills,
  registerNav, rollDaTauQuest, setSpawnLoader, spawnFileError, weaponTypeOf,
} from '@vltk/shared';
import { SPAWN_LEVEL_BANDS } from '../packages/shared/src/maps/spawn-levels.gen.js';
import { ActivityManager } from '../apps/server/src/world/activities.js';
import { World } from '../apps/server/src/world/World.js';
import { createSpawnSlots } from '../apps/server/src/world/systems/spawner.js';
import { resolveSavedTrainingReturn } from '../apps/server/src/world/trainingReturn.js';
import { BotClient, type RunStats } from '../tools/bots/runner/BotClient.js';
import { BotProgression, isBotFocusingSkillMastery, requiredWeaponType, tierSkillsForFaction } from '../tools/bots/runner/BotProgression.js';

function makeSim(opts: { id: string; x: number; y: number; level: number; faction: string; series?: string }) {
  const prog = newProgress();
  prog.level = opts.level;
  return {
    id: opts.id,
    kind: 'player' as const,
    charId: opts.id,
    dead: false,
    money: 100_000,
    bag: Array(60).fill(null),
    bagSpill: [],
    equip: {},
    skills: new Map(),
    progress: { prog },
    a: {
      id: opts.id,
      name: `P-${opts.id}`,
      kind: 'player' as const,
      x: opts.x,
      y: opts.y,
      hp: 1000,
      maxHp: 1000,
      mp: 500,
      maxMp: 500,
      level: opts.level,
      faction: opts.faction,
      series: opts.series ?? 'kim',
      gender: 'male',
    },
  } as any;
}

test('Thôn trấn khởi đầu mặc định theo 5 hệ Ngũ hành & vùng an toàn khu vực NPC', () => {
  assert.equal(defaultStarterVillage('kim'), 53);
  assert.equal(defaultStarterVillage('moc'), 20);
  assert.equal(defaultStarterVillage('thuy'), 153);
  assert.equal(defaultStarterVillage('hoa'), 101);
  assert.equal(defaultStarterVillage('tho'), 121);
  for (const id of STARTER_VILLAGE_IDS) {
    assert.equal(isStarterVillage(id), true, `Expected map ${id} to be starter village`);
  }
  assert.equal(Object.keys(DEFAULT_VILLAGE_BY_SERIES).length, 5);

  const village = MAPS[53]!;
  assert.equal(village.type, 'Country');
  const inside = combatRulesAt(village, village.raw.entry);
  assert.equal(inside.safe, true);
  assert.equal(inside.pvp, false);

  const outside = combatRulesAt(village, {
    x: village.raw.entry.x + VILLAGE_SAFE_RADIUS + 120,
    y: village.raw.entry.y,
  });
  assert.equal(outside.safe, false);
  assert.equal(outside.pvp, true);
});

test('Chủ tiệm tạp hóa bán Thổ Địa Phù & tất cả thôn trấn đều có đủ NPC tân thủ', () => {
  const portal = SHOP_ITEMS.grocer.find(it => it.id === TOWN_PORTAL_ID);
  assert.ok(portal, 'SHOP_ITEMS.grocer must include TOWN_PORTAL_ID');
  assert.equal(portal.price, 500);

  const countries = Object.values(MAPS).filter(m => m.type === 'Country');
  assert.ok(countries.length >= 8);
  for (const m of countries) {
    const npcs = TOWN_NPCS[m.id] ?? [];
    const actions = new Set(npcs.map(n => n.action));
    for (const req of ['grocer', 'shop', 'drug', 'travel', 'stash', 'datau'] as const) {
      assert.ok(actions.has(req), `Map ${m.id} (${m.name}) missing NPC action ${req}`);
    }
  }
});

test('Dã Tẩu yêu cầu cấp >= 10 và đã gia nhập môn phái; nhận được tại thôn trấn', () => {
  const rawNav = JSON.parse(readFileSync(join(process.cwd(), 'apps/client/public/assets/maps/53/nav.json'), 'utf8'));
  registerNav(53, rawNav.navigation);
  const w = new World(53, new MapSchema(), {
    notify: () => undefined,
    announce: () => undefined,
    log: () => undefined,
    inventory: () => undefined,
    stats: () => undefined,
    skills: () => undefined,
    transfer: () => undefined,
    states: () => undefined,
    activityState: () => undefined,
  } as any);
  const mgr = new ActivityManager();
  const datauNpc = TOWN_NPCS[53]!.find(n => n.action === 'datau')!;
  const nx = MAPS[53]!.raw.entry.x + datauNpc.dx;
  const ny = MAPS[53]!.raw.entry.y + datauNpc.dy;

  const noFaction = makeSim({ id: 'p1', x: nx, y: ny, level: 10, faction: '' });
  const r1 = mgr.handleAction(w, noFaction, { op: 'datauAccept' });
  assert.equal(r1.ok, false);

  const withFaction = makeSim({ id: 'p2', x: nx, y: ny, level: 10, faction: 'shaolin' });
  const r2 = mgr.handleAction(w, withFaction, { op: 'datauAccept' });
  assert.equal(r2.ok, true);
});

test('BOT_ROSTER >= 318 danh tính hợp lệ, không trùng tên/ID và hợp giới tính phái', () => {
  assert.ok(BOT_ROSTER.length >= 318);
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const b of BOT_ROSTER) {
    assert.equal(ids.has(b.id), false, `Duplicate id ${b.id}`);
    assert.equal(names.has(b.name), false, `Duplicate name ${b.name}`);
    ids.add(b.id);
    names.add(b.name);
    assert.equal(factionAllowsGender(b.faction, b.gender), true, `${b.id} invalid gender ${b.gender} for ${b.faction}`);
  }
});

test('BotProgression tự gia nhập phái ở cấp 10, cộng điểm, mua Thổ Địa Phù, mặc đồ & dưới 30 msg/s', () => {
  const sent: { type: string; msg: any; at: number }[] = [];
  const goldArmor = createGold(Object.values(ITEMS).find(d => d.gold && d.kind === 'armor')!, 'u-gold', 5);
  const bag: any[] = Array(60).fill(null);
  bag[0] = createItem(ITEMS['melee-6-1']!, 'u-weak');
  bag[1] = goldArmor;

  const mockBot: any = {
    name: 'botfixed_219',
    online: true,
    stopped: false,
    money: 50_000,
    bag,
    equip: {},
    levels: {},
    stats: {
      series: 'kim',
      progress: { level: LEVEL.factionJoin, potentialPoints: 5, skillPoints: 1 },
    },
    currentActivityState: null,
    me: () => ({ hp: 500, level: LEVEL.factionJoin, faction: '', gender: 'male' }),
    safe: () => true,
    host: { wearable: () => true },
    send: (type: string, msg: any) => sent.push({ type, msg, at: sent.length }),
  };

  const prog = new BotProgression(mockBot);
  // 1. Gia nhập phái
  assert.equal(prog.update(1000), true);
  assert.equal(sent.at(-1)?.type, C2S.joinFaction);
  assert.equal(sent.at(-1)?.msg.faction, 'shaolin');

  // 2. Cộng Tiềm năng (giãn nhịp < 1500 ms bị chặn)
  assert.equal(prog.update(1500), false);
  mockBot.me = () => ({ hp: 500, level: LEVEL.factionJoin, faction: 'shaolin', gender: 'male' });
  assert.equal(prog.update(2600), true);
  assert.equal(sent.at(-1)?.type, C2S.suggest);
  assert.equal(sent.at(-1)?.msg.kind, 'potential');

  // 3. Cộng Kỹ năng
  mockBot.stats.progress.potentialPoints = 0;
  assert.equal(prog.update(4200), true);
  assert.equal(sent.at(-1)?.type, C2S.suggest);
  assert.equal(sent.at(-1)?.msg.kind, 'skills');

  // 4. Mặc đồ tốt hơn trong túi
  mockBot.stats.progress.skillPoints = 0;
  assert.equal(prog.update(5800), true);
  assert.equal(sent.at(-1)?.type, C2S.equip);
  assert.equal(sent.at(-1)?.msg.index, 1);

  // 5. Mua Thổ Địa Phù trong vùng an toàn
  assert.equal(prog.update(7400), true);
  assert.equal(sent.at(-1)?.type, C2S.buy);
  assert.equal(sent.at(-1)?.msg.item, TOWN_PORTAL_ID);

  // Kiểm tra rate-limit: tổng 5 gói trong 6.4s => < 1 msg/s << 30 msg/s
  assert.ok(sent.length / 6.4 < 30);
});

test('spawnFileError chấp nhận mật độ cao (200 con/khu, 300 khu) & createSpawnSlots nhân mật độ quái', () => {
  const err = spawnFileError({
    map: 53,
    zones: Array.from({ length: 300 }, () => ({ monsters: [[38, 5]], count: 200, respawn: 10 })),
  }, () => true);
  assert.equal(err, null);

  const rawNav = JSON.parse(readFileSync(join(process.cwd(), 'apps/client/public/assets/maps/53/nav.json'), 'utf8'));
  registerNav(53, rawNav.navigation);
  const spawn53 = JSON.parse(readFileSync(join(process.cwd(), 'packages/shared/spawns/53.json'), 'utf8'));
  setSpawnLoader(id => (id === 53 ? spawn53 : null));
  const wDefault = new World(53, new MapSchema(), {
    notify: () => undefined, announce: () => undefined, log: () => undefined,
    inventory: () => undefined, stats: () => undefined, skills: () => undefined,
    transfer: () => undefined, states: () => undefined, activityState: () => undefined,
  } as any);
  const baseCount = spawn53.zones.reduce((s: number, z: any) => s + z.count, 0);
  assert.equal(wDefault.slots.length, baseCount);
  assert.ok(wDefault.slots.length >= 100, `Expected >= 100 slots on map 53, got ${wDefault.slots.length}`);
  assert.ok(wDefault.slots.every(s => s.respawnMs <= 15_000));

  process.env.SPAWN_MULTIPLIER = '2';
  try {
    const wScaled = new World(53, new MapSchema(), {
      notify: () => undefined, announce: () => undefined, log: () => undefined,
      inventory: () => undefined, stats: () => undefined, skills: () => undefined,
      transfer: () => undefined, states: () => undefined, activityState: () => undefined,
    } as any);
    assert.equal(wScaled.slots.length, baseCount * 2);
  } finally {
    delete process.env.SPAWN_MULTIPLIER;
  }

  const savedInVillage = resolveSavedTrainingReturn({ id: 'c1', mapId: 53 } as any, 53);
  assert.deepEqual(savedInVillage, {});
});

test('Thiếu Lâm mặc định bắt đầu với Quyền pháp, chỉ đổi nhánh khi học kỹ năng cấp 90', () => {
  assert.equal(guessRoute('shaolin', {})?.id, 'fist');
  const plan = planSkills('shaolin', undefined, { 273: 0, 8: 0, 14: 0, 4: 0, 6: 0 }, 10, 2);
  assert.equal(plan.route?.id, 'fist');
  assert.ok(plan.rows.some(r => (r.id === 8 || r.id === 14) && r.to > 0), 'must spend points on fist skills');
  assert.equal(guessRoute('shaolin', { 319: 1 })?.id, 'staff');
  assert.equal(guessRoute('shaolin', { 321: 1 })?.id, 'blade');
});

test('Dã Tẩu chia dải cấp độ chuẩn (thấp hơn 15–20 cấp từ lv30+) và hỗ trợ NPC tại Thôn trấn', () => {
  assert.ok(getDaTauNpcRawPos(53), 'Da Tau NPC pos must be available in starter village 53');
  for (const lv of [10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 150, 200]) {
    for (let i = 0; i < 20; i++) {
      const q = rollDaTauQuest(lv, () => (i * 0.049) % 0.55); // luôn rơi vào kill hoặc map_find
      if (q.mapId) {
        const band = SPAWN_LEVEL_BANDS[q.mapId];
        assert.ok(band, `Map ${q.mapId} missing from SPAWN_LEVEL_BANDS`);
        assert.ok(band[0] <= lv, `Lv ${lv} got over-leveled map ${q.mapId} (${band[0]}..${band[1]})`);
        if (lv >= 30) {
          const mid = (band[0] + band[1]) / 2;
          assert.ok(mid <= lv - 15, `Lv ${lv} Da Tau map ${q.mapId} (${band[0]}..${band[1]}, mid=${mid}) exceeds lv - 15`);
        }
      }
    }
  }
});

test('requiredWeaponType theo skill hiện tại: Thiếu Lâm Hàng Long Bất Vũ không dùng vũ khí, Thiên Vương dùng Thương/Chùy', () => {
  assert.equal(requiredWeaponType('shaolin', {}), null);
  assert.equal(requiredWeaponType('shaolin', { 14: 5 }), null); // Hàng Long Bất Vũ -> không cần vũ khí
  assert.equal(requiredWeaponType('shaolin', { 321: 1 }), 1);   // Vô Tướng Trảm -> Đao
  assert.equal(requiredWeaponType('tianwang', { 30: 5 }), 3);   // Hồi Phong Lạc Nhạn -> Thương
  assert.equal(requiredWeaponType('tianwang', { 30: 20, 35: 20, 40: 10 }), 3); // Đoạn Hồn Thích (lv40) không làm sai lệch Thương
  assert.equal(requiredWeaponType('tianwang', { 29: 5 }), 4);   // Trảm Long Quyết -> Chùy
  assert.equal(requiredWeaponType('emei', { 80: 5 }), null);    // Phiêu Tuyết Xuyên Vân -> Chưởng, không cần vũ khí

  // Thiếu Lâm đang dùng Hàng Long Bất Vũ: nếu lỡ cầm vũ khí -> tháo ra; nếu tay không và có vũ khí trong túi -> không mặc/không mua
  const sent: { type: string; msg: any }[] = [];
  const bag: any[] = Array(60).fill(null);
  bag[0] = createItem(ITEMS['melee-6-1']!, 'fist-1');
  bag[1] = createItem(ITEMS['melee-0-1']!, 'sword-1');
  const mockShaolin: any = {
    name: 'botfixed_219',
    online: true,
    stopped: false,
    money: 20_000,
    bag,
    equip: { weapon: createItem(ITEMS['melee-0-1']!, 'worn-sword') },
    levels: { 14: 5 },
    stats: { series: 'kim', progress: { level: 15, potentialPoints: 0, skillPoints: 0 } },
    currentActivityState: null,
    me: () => ({ hp: 500, level: 15, faction: 'shaolin', gender: 'male' }),
    safe: () => true,
    host: { wearable: () => true },
    send: (type: string, msg: any) => sent.push({ type, msg }),
  };

  const prog = new BotProgression(mockShaolin);
  assert.equal(prog.update(1000), true);
  assert.equal(sent.at(-1)?.type, C2S.unequip);
  assert.equal(sent.at(-1)?.msg.slot, 'weapon');

  mockShaolin.equip = {};
  prog.update(3000);
  // Có thể mua Thổ Địa Phù / áo cơ bản, nhưng tuyệt đối không equip hay buy vũ khí
  assert.equal(sent.some(s => s.type === C2S.equip && s.msg.slot === 'weapon'), false);
  assert.equal(sent.some(s => s.type === C2S.buy && (ITEMS[s.msg.item]?.kind === 'melee' || ITEMS[s.msg.item]?.kind === 'range')), false);
});

test('Mọi phái yêu cầu vũ khí đều có vũ khí tương ứng ở Thợ rèn và BotProgression tự về thành mua/mặc vũ khí', () => {
  const factions = [
    'shaolin', 'tianwang', 'tangmen', 'wudu', 'emei', 'cuiyan',
    'gaibang', 'tianren', 'wudang', 'kunlun', 'huashan', 'xiaoyao', 'vuhontang',
  ];
  for (const f of factions) {
    const wt = requiredWeaponType(f, {});
    if (wt !== null) {
      const hasWeapon = SHOP_ITEMS.smith.some(it => (it.kind === 'melee' || it.kind === 'range') && weaponTypeOf(it) === wt && it.level <= 2);
      assert.ok(hasWeapon, `Faction ${f} requires weaponType=${wt} but smith has no low-level weapon`);
    }
  }

  let isSafe = false;
  const sent: { type: string; msg: any }[] = [];
  const mockBot: any = {
    name: 'botfixed_220',
    online: true,
    stopped: false,
    money: 20_000,
    invVersion: 1,
    bag: Array(60).fill(null),
    equip: {},
    // Mô phỏng đúng case Thiên Vương lv10 còn dư 7 skillPoints nhưng skill lv10 (23, 30) đã chạm levelCap (=1)
    levels: { 23: 1, 30: 1 },
    stats: {
      series: 'kim',
      progress: { level: 10, potentialPoints: 0, skillPoints: 7 },
    },
    currentActivityState: null,
    me: () => ({ hp: 500, level: 10, faction: 'tianwang', gender: 'male' }),
    safe: () => isSafe,
    host: { wearable: (def: any) => def.level <= 2 },
    send: (type: string, msg: any) => sent.push({ type, msg }),
  };

  const prog = new BotProgression(mockBot);
  // 1. Không bị kẹt ở C2S.suggest dù skillPoints=7, lập tức về thành mua vũ khí
  assert.equal(prog.update(1000), true);
  assert.equal(sent.at(-1)?.type, C2S.teleport);

  // 2. Vào thành -> mua Thương phù hợp
  isSafe = true;
  assert.equal(prog.update(3000), true);
  assert.equal(sent.at(-1)?.type, C2S.buy);
  const boughtId = sent.at(-1)?.msg.item as string;
  assert.equal(weaponTypeOf(ITEMS[boughtId]), 3);

  // 3. Thương vào túi (kèm 1 thanh Kiếm sai loại) -> ưu tiên mặc ngay Thương đúng loại
  mockBot.bag[0] = createItem(ITEMS['melee-0-1']!, 'wrong-sword');
  mockBot.bag[1] = createItem(ITEMS[boughtId]!, 'spear-1');
  mockBot.invVersion = 2;
  assert.equal(prog.update(5000), true);
  assert.equal(sent.at(-1)?.type, C2S.equip);
  assert.equal(sent.at(-1)?.msg.index, 1);
  assert.ok(sent.length / 4 < 30);

  // 4. BotClient cấp 15 tắt Dã Tẩu để tập trung luyện công, cấp 30 bật lại
  const sc = normalizeBotScenario({ activities: { autoTeamUp: true }, auto: { autoDaTau: true } });
  const run: RunStats = { orders: 0, dropped: 0, deaths: 0, rejoins: 0, transfers: 0, errors: 0, lastError: '' };
  const botClient = new BotClient({ username: 'botfixed_220', token: 't', charId: 'c1', mapId: 53 }, sc, () => 0, run);
  botClient.stats = { progress: { level: 15 } } as any;
  assert.equal(botClient.autoSettings.autoDaTau, false);
  botClient.stats = { progress: { level: 30 } } as any;
  assert.equal(botClient.autoSettings.autoDaTau, true);
});

test('Dã Tẩu tự động hủy & đổi nhiệm vụ khác khi trọng thương 3 lần và tránh map vừa hủy', () => {
  // 1. rollDaTauQuest tránh giao lại map vừa hủy khi dải cấp có nhiều hơn 1 map
  const first = rollDaTauQuest(40, () => 0.1);
  assert.ok(first.mapId);
  for (let i = 0; i < 15; i++) {
    const next = rollDaTauQuest(40, () => (i * 0.03) % 0.34, first.mapId);
    assert.notEqual(next.mapId, first.mapId);
  }

  // 2. AutoPlay chết 3 lần trên map nhiệm vụ (có gọi lại auto.start() sau hồi sinh) -> tự hủy để đổi nhiệm vụ
  for (const shxtPieces of [0, 120]) {
    const actions: any[] = [];
    let isSafe = false;
    let mapId = 4;
    const self: any = {
      id: 'self', x: 1000, y: 1000, isSelf: true,
      state: { kind: 'player', faction: 'tianwang', level: 25, hp: 500, maxHp: 500, mp: 100, maxMp: 100, boss: false, sprite: '' },
    };
    let activeQuest: any = {
      id: 'kill-hard-1', kind: 'kill', title: 'Đánh quái khó', desc: '', mapId: 4, target: 20, progress: 0, rewardExp: 1000, rewardMoney: 100,
    };
    const host: any = {
      learnedSkills: () => [1], aura: () => {}, self: () => self, actors: () => [],
      safe: () => isSafe, skillAt: () => 1, usable: () => true, ready: () => true, cost: () => 0,
      range: () => 120, melee: () => true, cast: () => {}, move: () => {}, bag: () => [],
      money: () => 1000, use: () => {}, sell: () => {}, buy: () => {}, wearable: () => false,
      drops: () => [], pickup: () => {}, train: () => {}, goTown: () => {}, respawn: () => { isSafe = true; mapId = 53; self.state.hp = 500; },
      mapId: () => mapId,
      daTauState: () => ({ active: activeQuest, completedToday: 0, shxtPieces }),
      activityAction: (msg: any) => { actions.push(msg); if (msg.op === 'datauCancel' || msg.op === 'datauCancelShxt') activeQuest = null; },
      notice: () => {}, stop: () => {},
    };

    const auto = new AutoPlay(host);
    const opts = { ...DEFAULT_AUTO, autoBuff: false, autoBuyPotion: false, autoJunk: false, autoDaTau: true, autoRevive: true };
    auto.start();

    let t = 1000;
    for (let death = 1; death <= 3; death++) {
      isSafe = false;
      mapId = 4;
      self.state.hp = 0;
      auto.update(t, opts);
      t += 4000;
      // Hồi sinh & về thành -> host gọi auto.start() như WorldScene/BotClient
      isSafe = true;
      mapId = 53;
      self.state.hp = 500;
      auto.start();
      t += 1500;
      auto.update(t, opts);
      t += 1500;
    }

    const expectedOp = shxtPieces >= 100 ? 'datauCancelShxt' : 'datauCancel';
    assert.equal(actions.some(a => a.op === expectedOp), true, `Expected ${expectedOp} after 3 deaths`);
    assert.ok(actions.length <= 4, `Rate limit check: actions=${actions.length}`);
  }
});

test('Quái cấp 1–10 có HP từ 15, thôn trấn chỉ có 3 loài chuẩn volam-3005 (Kim Miêu/Hươu Đốm/Heo trắng) & tân thủ lv1–9 tự cộng tiềm năng', () => {
  assert.equal(monsterCurve(1).life, 15);
  assert.equal(monsterCurve(10).life, 42);
  assert.equal(monsterCurve(11).life, 130);

  const allowedCountry = new Set([31, 42, 43]);
  for (const mapId of [20, 53, 101, 121, 153]) {
    const sp = JSON.parse(readFileSync(join(process.cwd(), `packages/shared/spawns/${mapId}.json`), 'utf8'));
    for (const z of sp.zones) {
      for (const [mId] of z.monsters) {
        assert.equal(allowedCountry.has(mId), true, `Map ${mapId} has unexpected monster ${mId}`);
      }
    }
  }

  const potPlan = planPotential('', undefined, {}, { str: 0, dex: 0, vit: 0, eng: 0 }, { str: 20, dex: 20 }, { str: 0, dex: 0 }, 10);
  assert.equal(potPlan.spent, 10);
  assert.ok(potPlan.add.str > potPlan.add.eng, 'lv1-9 potential must favor str over eng');

  const sent: { type: string; msg: any }[] = [];
  const botLv3: any = {
    name: 'botfixed_219', online: true, stopped: false, money: 10_000, bag: Array(60).fill(null), equip: {}, levels: {},
    stats: { series: 'kim', progress: { level: 3, potentialPoints: 10, skillPoints: 2 } },
    currentActivityState: null,
    me: () => ({ hp: 200, level: 3, faction: '', gender: 'male' }),
    safe: () => true, host: { wearable: () => true },
    send: (type: string, msg: any) => sent.push({ type, msg }),
  };
  const prog = new BotProgression(botLv3);
  assert.equal(prog.update(1000), true);
  assert.equal(sent.at(-1)?.type, C2S.suggest);
  assert.equal(sent.at(-1)?.msg.kind, 'potential');
});

test('expToNext sử dụng bảng LEVEL_EXP gốc (level_exp.txt) cho toàn bộ cấp 1–200', () => {
  assert.equal(expToNext(1), 100);
  assert.equal(expToNext(10), 10_900);
  assert.equal(expToNext(40), 311_400);
  assert.equal(expToNext(70), 3_561_400);
  assert.equal(expToNext(80), 8_891_400);
  assert.equal(expToNext(90), 21_878_400);
  assert.equal(expToNext(100), 50_000_000);
  assert.equal(expToNext(200), Infinity);
  for (let lv = 2; lv <= 100; lv++) {
    assert.ok(expToNext(lv) >= expToNext(lv - 1), `expToNext(${lv}) must be >= expToNext(${lv - 1})`);
  }
});

test('monsterExp khớp bảng tầng volam-3005 (NPCEXP × 10) và mở rộng +2.500/tầng từ 101–200', () => {
  const cases: Array<[number, number]> = [
    [1, 1500], [10, 1500],
    [11, 3000], [20, 3000],
    [21, 5000], [30, 5000],
    [31, 7500], [40, 7500],
    [41, 10000], [50, 10000],
    [51, 12500], [60, 12500],
    [61, 15000], [70, 15000],
    [71, 17500], [80, 17500],
    [81, 20000], [90, 20000],
    [91, 22500], [100, 22500],
    [101, 24000], [110, 24000],
    [111, 26500], [120, 26500],
    [191, 46500], [200, 46500],
  ];
  for (const [lv, expected] of cases) {
    assert.equal(monsterExp(lv), expected, `monsterExp(${lv})`);
  }
  assert.equal(monsterExp(90, 5), 100_000);
});

test('planSkills ưu tiên kỹ năng chính theo mốc 5 level (skill-milestones.json), không rải điểm vào phụ trợ khi chưa max chính', () => {
  const levels = { 23: 0, 30: 0, 35: 0, 33: 0, 40: 0, 42: 0, 36: 0, 41: 0 };
  const plan = planSkills('tianwang', 'spear', levels, 45, 44);
  const toOf = (id: number) => plan.rows.find(r => r.id === id)?.to ?? 0;
  assert.equal(toOf(23), 20);
  assert.equal(toOf(30), 20);
  assert.equal(toOf(35), 4);
  assert.equal(toOf(33), 0);
  assert.equal(toOf(40), 0);
});

test('Giá bí kíp lĩnh ngộ giảm còn 10 vạn, BotProgression ưu tiên về thành mua/học bí kíp 90 và isBotFocusingSkillMastery', () => {
  assert.equal(ITEMS['book-learn-90']?.price, 100_000);
  assert.equal(ITEMS['book-learn-120']?.price, 100_000);
  assert.equal(ITEMS['book-learn-150']?.price, 100_000);
  assert.equal(ITEMS['book-master-90']?.price, 1_000_000);

  const shaolin90 = tierSkillsForFaction('shaolin', 90);
  assert.ok(shaolin90.length >= 3);
  assert.equal(isBotFocusingSkillMastery('shaolin', 79, {}), false);
  assert.equal(isBotFocusingSkillMastery('shaolin', 80, {}), true);

  const allLearnedLv15 = Object.fromEntries(shaolin90.map(id => [id, 15]));
  assert.equal(isBotFocusingSkillMastery('shaolin', 80, allLearnedLv15), true);

  const attack16 = { ...allLearnedLv15, [shaolin90[0]]: 16 };
  assert.equal(isBotFocusingSkillMastery('shaolin', 80, attack16), false);

  // 1. Đang ở ngoài bãi cấp 80, đủ 10 vạn -> chủ động về thành mua bí kíp
  const fieldSent: { type: string; msg: any }[] = [];
  const bagWithPortal: any[] = Array(60).fill(null);
  bagWithPortal[0] = { uid: 'tp-1', def: 'townportal-forever' };
  const botField: any = {
    name: 'bot_book_field', online: true, stopped: false, money: 120_000, bag: bagWithPortal,
    equip: {}, levels: {},
    stats: { series: 'kim', progress: { level: 80, potentialPoints: 0, skillPoints: 0 } },
    currentActivityState: null,
    me: () => ({ hp: 1000, level: 80, faction: 'shaolin', gender: 'male' }),
    safe: () => false, host: { wearable: () => true },
    send: (type: string, msg: any) => fieldSent.push({ type, msg }),
  };
  const progField = new BotProgression(botField);
  assert.equal(progField.update(1000), true);
  assert.equal(fieldSent.at(-1)?.type, C2S.use);
  assert.equal(fieldSent.at(-1)?.msg.index, 0);

  // 2. Ở thành cấp 80, đủ 10 vạn -> ưu tiên mua bí kíp 90 đầu tiên của Thiếu Lâm (book-90-318)
  const townSent: { type: string; msg: any }[] = [];
  const botTown: any = {
    ...botField,
    name: 'bot_book_town',
    safe: () => true,
    send: (type: string, msg: any) => townSent.push({ type, msg }),
  };
  const progTown = new BotProgression(botTown);
  assert.equal(progTown.update(1000), true);
  assert.equal(townSent.at(-1)?.type, C2S.buy);
  assert.equal(townSent.at(-1)?.msg.item, `book-90-${shaolin90[0]}`);

  // 3. Ở thành cấp 80, chưa đủ 10 vạn -> giữ tiền, không mua ngựa/giáp làm hụt tiền bí kíp
  const lowMoneySent: { type: string; msg: any }[] = [];
  const botSaving: any = {
    ...botTown,
    money: 50_000,
    send: (type: string, msg: any) => lowMoneySent.push({ type, msg }),
  };
  const progSaving = new BotProgression(botSaving);
  assert.equal(progSaving.update(1000), false);
  assert.equal(lowMoneySent.length, 0);

  // 4. Có sẵn bí kíp 90 Thiếu Lâm trong túi -> tự dùng để học
  const bagWithBook = [...bagWithPortal];
  bagWithBook[1] = { uid: 'bk-1', def: `book-90-${shaolin90[0]}` };
  const useSent: { type: string; msg: any }[] = [];
  const botUse: any = {
    ...botTown,
    bag: bagWithBook,
    send: (type: string, msg: any) => useSent.push({ type, msg }),
  };
  const progUse = new BotProgression(botUse);
  assert.equal(progUse.update(1000), true);
  assert.equal(useSent.at(-1)?.type, C2S.use);
  assert.equal(useSent.at(-1)?.msg.index, 1);
});
