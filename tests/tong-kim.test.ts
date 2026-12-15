import test from 'node:test';
import assert from 'node:assert/strict';
import {
  C2S,
  DEFAULT_BOT_SCENARIO,
  ITEMS,
  MAPS,
  SHOP_ITEMS,
  SHOP_OF,
  TK_BATTLE_MAP_ID,
  TK_MAP_LAYOUT,
  TK_POINTS,
  TK_SIGNUP_ENTRY,
  TK_SIGNUP_MAP_ID,
  canAttack,
  combatPairRules,
  combatRulesAt,
  decodeGrid,
  isInTkSafeCamp,
  isWalkable,
  maxStackOf,
  normalizeBotScenario,
  resolveTkSignupCamp,
  tkBotRewardMultiplier,
  tkHomeCampAt,
  tkKillPlayerPoints,
  tkRankForPoints,
  tkTitleOf,
  usableItem,
  type CombatantInfo,
} from '@vltk/shared';
import { tongKim } from '../apps/server/src/world/tongkim.js';
import { resolveCharacterMap } from '../apps/server/src/mapRegistry.js';
import { rememberTrainingReturn, resolveSavedTrainingReturn } from '../apps/server/src/world/trainingReturn.js';
import { db } from '../apps/server/src/account/db.js';
import { Actor } from '../apps/server/src/net/schema.js';
import { makeSim } from '../apps/server/src/world/entity.js';
import { TongKimBehavior } from '../tools/bots/runner/TongKimBehavior.js';

test('Tống Kim: công thức điểm PK + Liên trảm và 5 cấp quân hàm theo volam-3005', () => {
  // Binh sĩ (rank 1), liên trảm 1: kill = 60 + 60*1 = 120, streak = 10 + 1 = 11 -> 131
  assert.deepEqual(tkKillPlayerPoints(1, 1), { killPts: 120, streakPts: 11, total: 131 });
  // Đại tướng (rank 5), liên trảm 4: kill = 60 + 300 = 360, streak = 14 -> 374
  assert.deepEqual(tkKillPlayerPoints(5, 4), { killPts: 360, streakPts: 14, total: 374 });

  assert.equal(tkRankForPoints(0), 1);
  assert.equal(tkRankForPoints(999), 1);
  assert.equal(tkRankForPoints(1000), 2);
  assert.equal(tkRankForPoints(3000), 3);
  assert.equal(tkRankForPoints(6000), 4);
  assert.equal(tkRankForPoints(10000), 5);
  assert.equal(tkTitleOf('tong', 5), 'Tống Đại tướng');
  assert.equal(tkTitleOf('kim', 2), 'Kim Hiệu úy');
});

test('Tống Kim: canAttack ưu tiên battleCamp cho cả player và NPC chiến trường', () => {
  const now = 1000;
  const rules = { safe: false, pvp: true };
  const pTong: CombatantInfo = { kind: 'player', id: 'p1', dead: false, pk: 0, camp: 'justice', team: 't1', battleCamp: 'tong', protectedUntil: 0 };
  const pTong2: CombatantInfo = { kind: 'player', id: 'p2', dead: false, pk: 2, camp: 'evil', team: '', battleCamp: 'tong', protectedUntil: 0 };
  const pKim: CombatantInfo = { kind: 'player', id: 'p3', dead: false, pk: 0, camp: 'justice', team: 't1', battleCamp: 'kim', protectedUntil: 0 };
  const npcTong: CombatantInfo = { kind: 'monster', id: 'm1', dead: false, pk: 0, camp: 'new', team: '', battleCamp: 'tong', protectedUntil: 0 };
  const npcKim: CombatantInfo = { kind: 'monster', id: 'm2', dead: false, pk: 0, camp: 'new', team: '', battleCamp: 'kim', protectedUntil: 0 };

  // Cùng phe Tống không đánh nhau (dù PK=2 hay player vs NPC Tống)
  assert.equal(canAttack(pTong, pTong2, rules, now), false);
  assert.equal(canAttack(pTong2, pTong, rules, now), false);
  assert.equal(canAttack(pTong, npcTong, rules, now), false);
  assert.equal(canAttack(npcTong, pTong, rules, now), false);

  // Khác phe luôn đánh được nhau (kể cả cùng team cũ / PK=0 / NPC vs NPC khác phe)
  assert.equal(canAttack(pTong, pKim, rules, now), true);
  assert.equal(canAttack(pTong, npcKim, rules, now), true);
  assert.equal(canAttack(npcTong, pKim, rules, now), true);
  assert.equal(canAttack(npcTong, npcKim, rules, now), true);
});

test('Tống Kim: vùng an toàn Hậu doanh trên map 378 bảo vệ 2 chiều', () => {
  const meta = MAPS[TK_BATTLE_MAP_ID];
  assert.ok(meta, 'Map 378 phải tồn tại trong MAPS');
  const tongBase = TK_MAP_LAYOUT.tong.spawn;
  const kimBase = TK_MAP_LAYOUT.kim.spawn;
  const mid = { x: 9744, y: 5384 };

  assert.equal(tkHomeCampAt(TK_BATTLE_MAP_ID, tongBase.x, tongBase.y), 'tong');
  assert.equal(tkHomeCampAt(TK_BATTLE_MAP_ID, kimBase.x, kimBase.y), 'kim');
  assert.equal(tkHomeCampAt(TK_BATTLE_MAP_ID, mid.x, mid.y), null);
  assert.equal(isInTkSafeCamp(TK_BATTLE_MAP_ID, tongBase.x, tongBase.y), true);

  assert.equal(combatRulesAt(meta, tongBase).safe, true);
  assert.equal(combatRulesAt(meta, mid).safe, false);
  // Đánh từ ngoài vào trong Hậu doanh phải bị chặn (safe = true)
  assert.equal(combatPairRules(meta, mid, tongBase).safe, true);
  assert.equal(combatPairRules(meta, tongBase, mid).safe, true);
  assert.equal(combatPairRules(meta, mid, { x: 9600, y: 5400 }).safe, false);
});

test('Tống Kim: đăng ký kiểm cấp >= 60, phí 3.000 lượng, cân bằng phe và không đổi phe', () => {
  tongKim.stopMatch();
  const started = tongKim.startMatch({ mode: 1, signupSec: 60, durationSec: 300, allowSolo: true });
  assert.equal(started.ok, true);

  const mkPlayer = (charId: string, level: number, money: number) => {
    const a = new Actor();
    a.kind = 'player';
    a.name = charId;
    a.level = level;
    const sim = makeSim(charId, 'player', a, 'kim', 200);
    sim.charId = charId;
    sim.money = money;
    return sim;
  };

  // Cấp < 60 bị từ chối
  const low = mkPlayer('tk_test_low', 59, 10000);
  assert.equal(tongKim.registerPlayer(low, 'tong').ok, false);

  // Thiếu tiền (< 3000) bị từ chối
  const poor = mkPlayer('tk_test_poor', 120, 2999);
  assert.equal(tongKim.registerPlayer(poor, 'tong').ok, false);

  // Hợp lệ: trừ 3000 lượng
  const p1 = mkPlayer('tk_test_p1', 120, 10000);
  const r1 = tongKim.registerPlayer(p1, 'tong');
  assert.equal(r1.ok, true);
  assert.equal(p1.money, 7000);

  // Vào lại cùng phe không trừ thêm phí
  const r1Again = tongKim.registerPlayer(p1, 'tong');
  assert.equal(r1Again.ok, true);
  assert.equal(p1.money, 7000);

  // Đổi sang phe Kim giữa trận bị chặn
  assert.equal(tongKim.registerPlayer(p1, 'kim').ok, false);

  // Cân bằng phe (BALANCE_MEM = 2): thêm p2, p3 vào Tống (3 vs 0 -> ok vì trước khi vào 2 <= 0 + 2)
  assert.equal(tongKim.registerPlayer(mkPlayer('tk_test_p2', 120, 10000), 'tong').ok, true);
  assert.equal(tongKim.registerPlayer(mkPlayer('tk_test_p3', 120, 10000), 'tong').ok, true);
  // Người thứ 4 vào Tống (3 > 0 + 2) phải bị chặn!
  assert.equal(tongKim.registerPlayer(mkPlayer('tk_test_p4', 120, 10000), 'tong').ok, false);
  // Nhưng vào Kim thì được
  assert.equal(tongKim.registerPlayer(mkPlayer('tk_test_p4', 120, 10000), 'kim').ok, true);

  tongKim.stopMatch();
});

test('Tống Kim: tọa độ Nguyên Soái 720/469 (Tống) & 1677/224 (Kim), và Bot TongKimBehavior không vượt ngưỡng 30 msg/s', () => {
  assert.deepEqual(TK_MAP_LAYOUT.tong.marshal, { x: 5760, y: 7504 });
  assert.deepEqual(TK_MAP_LAYOUT.kim.marshal, { x: 13416, y: 3584 });

  const sent: { type: string; msg: unknown }[] = [];
  const sc = normalizeBotScenario({
    ...DEFAULT_BOT_SCENARIO,
    activities: { ...DEFAULT_BOT_SCENARIO.activities, grind: false, tongkim: true },
  });
  let meObj = { x: 2000, y: 2000, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, battleCamp: 'tong', states: [] as number[] };
  const fakeBot = {
    mapId: 37,
    rand: () => 0.2,
    bag: [],
    levels: { 1: 1 },
    bag: [] as unknown[],
    money: 0,
    autoSettings: sc.auto,
    tkState: {
      matchId: 1, mode: 1 as const, phase: 'fighting' as const, remainSec: 200,
      tongCount: 1, kimCount: 2, tongScore: 0, kimScore: 0,
      marshalSpawned: false, tongMarshalAlive: false, kimMarshalAlive: false, top10: [],
      me: { camp: 'tong' as const, points: 0, rank: 1, kills: 0, deaths: 0, npcKills: 0, streak: 0, maxStreak: 0, accum: 0, inCamp: true, campRemainSec: 170, gateWaitSec: 0 },
    },
    me: () => meObj,
    actors: () => [{ id: 'enemy1', isSelf: false, x: 9700, y: 5380, state: { kind: 'player', hp: 500, maxHp: 500, boss: 0, level: 80, mp: 100, maxMp: 100, sprite: '' } }],
    room: { state: { actors: new Map([['enemy1', { battleCamp: 'kim' }]]) } },
    host: { aura: () => {}, drops: () => [] as unknown[] },
    prepareCombat: () => false,
    attacks: () => [1],
    ready: () => true,
    range: () => 120,
    levelOf: () => 1,
    usable: () => true,
    cast: (skill: number, targetId: string | undefined, x: number, y: number) => sent.push({ type: C2S.cast, msg: { skill, targetId, x, y } }),
    send: (type: string, msg: unknown) => sent.push({ type, msg }),
    reviveIfDead: () => false,
  };

  const beh = new TongKimBehavior(fakeBot as never, sc, 0);
  // 1. Ở map 37 -> gửi teleport 323 đúng 1 lần dù update 20 lần trong 1 giây
  for (let t = 0; t < 1000; t += 50) beh.update(t);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0], { type: C2S.teleport, msg: { mapId: TK_SIGNUP_MAP_ID } });

  // 2. Sang map 323 -> gửi register (chọn phe ít hơn = 'tong')
  sent.length = 0;
  fakeBot.mapId = TK_SIGNUP_MAP_ID;
  for (let t = 1000; t < 2000; t += 50) beh.update(t);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0], { type: C2S.tkAction, msg: { op: 'register', camp: 'tong' } });

  // 3. Sang map 378 ngoài tiền tuyến giao tranh -> tổng gói gửi trong 1s luôn <= 10 (dưới ngưỡng 30 msg/s)
  sent.length = 0;
  fakeBot.mapId = TK_BATTLE_MAP_ID;
  meObj = { ...meObj, x: 9600, y: 5380 };
  fakeBot.tkState.me.inCamp = false;
  for (let t = 2000; t < 3000; t += 50) beh.update(t);
  assert.ok(sent.length > 0 && sent.length <= 10, `expected 1..10 msg/s, got ${sent.length}`);
});

test('Tống Kim: Quân Nhu Quan có đủ 29 vật phẩm (Càn Khôn Đan, Chiến Cổ, Lệnh Bài, Hiệu Phù, 18 Hoàn, 5 Lệnh Bẫy) và Bí Bảo', () => {
  assert.equal(SHOP_ITEMS.tongkim.length, 29);
  for (const def of SHOP_ITEMS.tongkim) {
    assert.equal(SHOP_OF[def.id], 'tongkim');
    assert.ok((def.tkAccumPrice ?? 0) > 0, `${def.id} phải có giá điểm tích lũy`);
    assert.equal(maxStackOf(def), 50);
    assert.equal(usableItem(def), true);
  }
  assert.ok(ITEMS['tk-bibao']);
  assert.equal(usableItem(ITEMS['tk-bibao']), true);
  assert.equal(maxStackOf(ITEMS['tk-bibao']), 50);
});

test('Tống Kim: kẹt ở map 378 sau khi trận đóng tự chuyển về 323 (Tống/Kim) hoặc Tương Dương (78)', () => {
  tongKim.stopMatch();
  const prevUpdate = db.updateCharacter;
  const updates: { id: string; patch: Record<string, unknown> }[] = [];
  (db as { updateCharacter: typeof db.updateCharacter }).updateCharacter = (id, patch) => {
    updates.push({ id, patch: patch as Record<string, unknown> });
    return undefined;
  };
  try {
    const withKim = { id: 'c1', owner: 'u', name: 'A', faction: 'wudang', gender: 'male' as const, level: 90, mapId: TK_BATTLE_MAP_ID, x: 1000, y: 1000, tkCampLast: 'kim' as const };
    const r1 = resolveCharacterMap(withKim);
    assert.equal(r1, TK_SIGNUP_MAP_ID);
    assert.deepEqual(updates.at(-1)?.patch, { mapId: TK_SIGNUP_MAP_ID, x: 2693, y: 1163 });

    const noCamp = { id: 'c2', owner: 'u', name: 'B', faction: 'wudang', gender: 'male' as const, level: 90, mapId: TK_BATTLE_MAP_ID, x: 1000, y: 1000 };
    const r2 = resolveCharacterMap(noCamp);
    assert.equal(r2, 78);
    assert.equal(updates.at(-1)?.patch.mapId, 78);
  } finally {
    (db as { updateCharacter: typeof db.updateCharacter }).updateCharacter = prevUpdate;
  }
});

test('Tống Kim: không lưu và không quay lại map 378 làm điểm nhớ bãi luyện công', () => {
  const prevUpdate = db.updateCharacter;
  const updates: { id: string; patch: Record<string, unknown> }[] = [];
  (db as { updateCharacter: typeof db.updateCharacter }).updateCharacter = (id, patch) => {
    updates.push({ id, patch: patch as Record<string, unknown> });
    return undefined;
  };
  try {
    const sim = { a: { x: 1200, y: 800 }, charId: 'c3' } as never;
    rememberTrainingReturn(sim, TK_BATTLE_MAP_ID, TK_SIGNUP_MAP_ID);
    assert.equal(updates.length, 0);

    const charWith378 = {
      id: 'c3',
      owner: 'u',
      name: 'C',
      faction: 'wudang',
      gender: 'male' as const,
      level: 90,
      mapId: TK_SIGNUP_MAP_ID,
      x: 2693,
      y: 1163,
      trainingReturn: { mapId: TK_BATTLE_MAP_ID, x: 1200, y: 800 },
    };
    const resolved = resolveSavedTrainingReturn(charWith378, TK_SIGNUP_MAP_ID);
    assert.deepEqual(resolved, {});
    assert.equal(updates.length, 1);
    assert.deepEqual(updates[0], { id: 'c3', patch: { trainingReturn: undefined } });
  } finally {
    (db as { updateCharacter: typeof db.updateCharacter }).updateCharacter = prevUpdate;
  }
});

test('Tống Kim: Bot TongKimBehavior tự uống Càn Khôn Tạo Hóa Đan, mua thuốc ở Hậu doanh và nhặt vật phẩm Tống Kim', async () => {
  const { TongKimBehavior } = await import('../tools/bots/runner/TongKimBehavior.js');
  const sc = normalizeBotScenario(DEFAULT_BOT_SCENARIO);
  const sent: { type: string; msg: unknown }[] = [];
  const meObj = { id: 'bot1', x: 9600, y: 5380, hp: 200, maxHp: 1000, mp: 100, maxMp: 500, battleCamp: 'tong', states: [] };
  const fakeBot = {
    mapId: TK_BATTLE_MAP_ID,
    rand: () => 0.1,
    levels: { 1: 1 },
    bag: [{ uid: 'u1', def: 'tk-zaohua-s', qty: 3 }, null, null, null] as unknown[],
    money: 50_000,
    autoSettings: sc.auto,
    tkState: {
      matchId: 1, mode: 1 as const, phase: 'fighting' as const, remainSec: 200,
      tongCount: 1, kimCount: 1, tongScore: 0, kimScore: 0,
      marshalSpawned: false, tongMarshalAlive: false, kimMarshalAlive: false, top10: [],
      me: { camp: 'tong' as const, points: 0, rank: 1, kills: 0, deaths: 0, npcKills: 0, streak: 0, maxStreak: 0, accum: 0, inCamp: false, campRemainSec: 0, gateWaitSec: 0 },
    },
    me: () => meObj,
    actors: () => [],
    room: { state: { actors: new Map() } },
    host: {
      aura: () => {},
      drops: () => [{ id: 'd-bibao', x: 9610, y: 5385, owner: '', team: '', def: 'tk-bibao', q: 1 }],
    },
    prepareCombat: () => false,
    attacks: () => [1],
    ready: () => true,
    range: () => 120,
    levelOf: () => 1,
    usable: () => true,
    cast: (skill: number, targetId: string | undefined, x: number, y: number) => sent.push({ type: C2S.cast, msg: { skill, targetId, x, y } }),
    send: (type: string, msg: unknown) => sent.push({ type, msg }),
    reviveIfDead: () => false,
  };

  const beh = new TongKimBehavior(fakeBot as never, sc, 0);
  beh.update(1000);
  assert.ok(sent.some(s => s.type === C2S.use && (s.msg as { index: number }).index === 0), 'bot phải uống Càn Khôn Tạo Hóa Đan');
  assert.ok(sent.some(s => s.type === C2S.pickup && (s.msg as { id: string }).id === 'd-bibao'), 'bot phải nhặt Tống Kim Bí Bảo trong tầm');

  // Về Hậu doanh khi thiếu thuốc -> tự mua thêm bình máu
  sent.length = 0;
  fakeBot.bag = [null, null, null, null];
  fakeBot.tkState.me.inCamp = true;
  beh.update(5000);
  assert.ok(sent.some(s => s.type === C2S.buy), 'bot ở Hậu doanh thiếu máu phải mua thuốc');
});

test('Tống Kim: AutoPlay tự nhặt vật phẩm Tống Kim kể cả khi chỉ lọc Đồ xanh (magic)', async () => {
  const { AutoPlay, DEFAULT_AUTO } = await import('@vltk/shared');
  const picked: string[] = [];
  const bag = Array.from({ length: 10 }, () => null);
  const auto = new AutoPlay({
    self: () => ({ id: 'p1', isSelf: true, x: 1000, y: 1000, state: { kind: 'player', hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, boss: 0, level: 80, sprite: '' } }),
    actors: () => [],
    skills: () => [1],
    skillAt: () => 1,
    learnedSkills: () => [1],
    aura: () => {},
    ready: () => true,
    cost: () => 0,
    range: () => 120,
    melee: () => true,
    cast: () => {},
    move: () => {},
    bag: () => bag,
    money: () => 0,
    use: () => {},
    sell: () => {},
    buy: () => {},
    wearable: () => false,
    drops: () => [{ id: 'drop-tk-1', x: 1010, y: 1005, owner: '', team: '', def: 'tk-bibao', q: 0 }],
    pickup: id => picked.push(id),
    train: () => {},
    goTown: () => {},
    respawn: () => {},
    notice: () => {},
    safe: () => false,
    usable: () => true,
  } as never);
  auto.start();
  auto.update(1000, { ...DEFAULT_AUTO, autoPickup: true, autoLoot: 'magic', autoMoney: true });
  assert.deepEqual(picked, ['drop-tk-1']);
});

test('Tống Kim: Bot TongKimBehavior bơm máu 3 lớp (80% / 50% / 30% bơm liên tục 2 bình)', async () => {
  const { TongKimBehavior } = await import('../tools/bots/runner/TongKimBehavior.js');
  const sc = normalizeBotScenario(DEFAULT_BOT_SCENARIO);
  const sent: { type: string; msg: unknown }[] = [];
  const meObj = { id: 'bot1', x: 9600, y: 5380, hp: 750, maxHp: 1000, mp: 500, maxMp: 500, battleCamp: 'tong', states: [] };
  const fakeBot = {
    mapId: TK_BATTLE_MAP_ID,
    rand: () => 0.1,
    levels: { 1: 1 },
    bag: [
      { uid: 'p-small', def: 'potion-0-2', qty: 5 },
      { uid: 'p-big', def: 'tk-zaohua-b', qty: 5 },
      null,
    ] as unknown[],
    money: 50_000,
    autoSettings: sc.auto,
    tkState: {
      matchId: 1, mode: 1 as const, phase: 'fighting' as const, remainSec: 200,
      tongCount: 1, kimCount: 1, tongScore: 0, kimScore: 0,
      marshalSpawned: false, tongMarshalAlive: false, kimMarshalAlive: false, top10: [],
      me: { camp: 'tong' as const, points: 0, rank: 1, kills: 0, deaths: 0, npcKills: 0, streak: 0, maxStreak: 0, accum: 0, inCamp: false, campRemainSec: 0, gateWaitSec: 0 },
    },
    me: () => meObj,
    actors: () => [],
    room: { state: { actors: new Map() } },
    host: { aura: () => {}, drops: () => [] },
    prepareCombat: () => false,
    attacks: () => [1],
    ready: () => true,
    range: () => 120,
    levelOf: () => 1,
    usable: () => true,
    cast: () => {},
    send: (type: string, msg: unknown) => sent.push({ type, msg }),
    reviveIfDead: () => false,
  };

  const beh = new TongKimBehavior(fakeBot as never, sc, 0);
  // Lớp 1 (< 80%): bơm 1 bình
  beh.update(1000);
  assert.equal(sent.filter(s => s.type === C2S.use).length, 1);

  // Tụt sang lớp 2 (< 50%) ngay sau 100ms: vượt cooldown lớp 1, bơm ngay 1 bình lớn
  sent.length = 0;
  meObj.hp = 450;
  beh.update(1100);
  const tier2Uses = sent.filter(s => s.type === C2S.use);
  assert.equal(tier2Uses.length, 1);
  assert.equal((tier2Uses[0].msg as { index: number }).index, 1);

  // Tụt sang lớp 3 (< 30%) ngay sau 100ms: bơm liên tục 2 bình
  sent.length = 0;
  meObj.hp = 250;
  beh.update(1200);
  const tier3Uses = sent.filter(s => s.type === C2S.use);
  assert.equal(tier3Uses.length, 2);
});

test('Tống Kim: giết NPC chiến trường không có slot sau khi trận đóng không gây crash TypeError', async () => {
  const { kill } = await import('../apps/server/src/world/systems/combat.js');
  tongKim.stopMatch();
  const a = new Actor();
  a.id = 'tk-npc-dead';
  a.kind = 'monster';
  a.res = 'enemy029';
  a.level = 80;
  a.hp = 100;
  a.maxHp = 100;
  a.battleCamp = 'kim';
  const target = makeSim(a.id, 'monster', a, 'wood', 120);
  const w = {
    now: 5000,
    meta: MAPS[TK_BATTLE_MAP_ID],
    grid: null,
    sims: new Map([[target.id, target]]),
    events: [] as unknown[],
    engine: { cancel: () => {}, onDeath: () => {} },
    hooks: { progress: () => {}, announce: () => {}, notify: () => {} },
  };
  assert.doesNotThrow(() => kill(w as never, target));
  assert.equal(target.dead, true);
  assert.ok((target.removeAt ?? 0) > 5000);
});

test('Bot Manager & Chiến thuật Tống Kim: dải cấp 150–200 dùng Hoàng Kim + skill 150, và bot chia 3 cánh gọng kìm', async () => {
  const { BOT_LEVEL_BANDS, normalizeBotTemplate } = await import('@vltk/shared');
  assert.ok(BOT_LEVEL_BANDS.some(([lo, hi]) => lo === 150 && hi === 200), 'phải có dải cấp 150–200');
  const norm = normalizeBotTemplate({ level: [150, 200], gear: 'green', tiers: false });
  assert.deepEqual(norm.level, [150, 200]);
  assert.equal(norm.gear, 'gold');
  assert.equal(norm.tiers, true);

  const { TongKimBehavior } = await import('../tools/bots/runner/TongKimBehavior.js');
  const sc = normalizeBotScenario(DEFAULT_BOT_SCENARIO);
  const destinations: { x: number; y: number }[] = [];
  for (let idx = 0; idx < 3; idx++) {
    const sent: { type: string; msg: unknown }[] = [];
    const fakeBot = {
      mapId: TK_BATTLE_MAP_ID,
      rand: () => 0.5,
      levels: { 1: 1 },
      bag: [],
      money: 0,
      autoSettings: sc.auto,
      tkState: {
        matchId: 1, mode: 1 as const, phase: 'fighting' as const, remainSec: 200,
        tongCount: 3, kimCount: 3, tongScore: 0, kimScore: 0,
        marshalSpawned: false, tongMarshalAlive: false, kimMarshalAlive: false, top10: [],
        me: { camp: 'tong' as const, points: 0, rank: 1, kills: 0, deaths: 0, npcKills: 0, streak: 0, maxStreak: 0, accum: 0, inCamp: false, campRemainSec: 0, gateWaitSec: 0 },
      },
      me: () => ({ id: `b${idx}`, x: 5648, y: 7472, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, battleCamp: 'tong', states: [] }),
      actors: () => [],
      room: { state: { actors: new Map() } },
      host: { aura: () => {}, drops: () => [] },
      prepareCombat: () => false,
      attacks: () => [1],
      ready: () => true,
      range: () => 120,
      levelOf: () => 1,
      usable: () => true,
      cast: () => {},
      send: (type: string, msg: unknown) => sent.push({ type, msg }),
      reviveIfDead: () => false,
    };
    const beh = new TongKimBehavior(fakeBot as never, sc, idx);
    beh.update(1000);
    const mv = sent.find(s => s.type === C2S.move);
    assert.ok(mv, `bot ${idx} phải gửi lệnh di chuyển`);
    destinations.push(mv.msg as { x: number; y: number });
  }
  // 3 bot chia 3 cánh khác nhau nên tọa độ y đích khác biệt rõ rệt
  const ys = destinations.map(d => d.y);
  assert.ok(new Set(ys).size === 3, `3 cánh phải có 3 tọa độ y khác nhau: ${ys.join(', ')}`);
});

test('Tống Kim: hạ 1 Nguyên Soái trận vẫn tiếp tục tới hết giờ, phe còn Soái thắng, dọn NPC và đóng sau <= 10s', () => {
  tongKim.stopMatch();
  tongKim.startMatch({ mode: 1, signupSec: 10, durationSec: 300, marshalDelaySec: 5, endSec: 60, allowSolo: true });
  const now = Date.now();
  const p = new Actor();
  p.id = 'p-win';
  p.name = 'AnhHung';
  p.kind = 'player';
  p.level = 120;
  p.pk = 1;
  p.battleCamp = 'tong';
  const pSim = makeSim(p.id, 'player', p, 'metal', 120);
  pSim.charId = 'char-win';
  tongKim.registerPlayer(pSim, 'tong');

  const k = new Actor();
  k.id = 'p-lose';
  k.name = 'KimPlayer';
  k.kind = 'player';
  k.level = 120;
  k.battleCamp = 'kim';
  const kSim = makeSim(k.id, 'player', k, 'wood', 120);
  kSim.charId = 'char-lose';
  tongKim.registerPlayer(kSim, 'kim');

  const m = new Actor();
  m.id = 'kim-marshal';
  m.name = 'Kim Nguyên Soái';
  m.kind = 'monster';
  m.res = 'enemy031';
  m.level = 100;
  m.battleCamp = 'kim';
  const mSim = makeSim(m.id, 'monster', m, 'wood', 120);
  mSim.tkCamp = 'kim';
  mSim.tkRole = 'marshal';

  const removed: string[] = [];
  const transferred: { id: string; mapId: number }[] = [];
  const notified: { id: string; text: string; tone?: string }[] = [];
  const w = {
    now,
    meta: MAPS[TK_BATTLE_MAP_ID],
    sims: new Map([[pSim.id, pSim], [kSim.id, kSim], [mSim.id, mSim]]),
    removeSim: (id: string) => { removed.push(id); w.sims.delete(id); },
    hooks: {
      announce: () => {},
      notify: (sim: { id: string }, text: string, tone?: string) => notified.push({ id: sim.id, text, tone }),
      log: () => {},
      transfer: (sim: { id: string }, mapId: number) => transferred.push({ id: sim.id, mapId }),
    },
  };

  // Đẩy sang fighting rồi giết Nguyên Soái Kim -> trận tiếp tục đánh (không dừng ngay)
  tongKim.tickBattleWorld(undefined, now + 15_000);
  assert.equal(tongKim.snapshotFor('char-win', now + 15_000).phase, 'fighting');
  const caoMatch = tongKim.of('cao') as any;
  caoMatch.npcsSpawned = true;
  caoMatch.marshalSpawned = true;
  caoMatch.tongMarshalId = 'tong-marshal';
  caoMatch.kimMarshalId = mSim.id;

  w.now = now + 20_000;
  tongKim.onTkKill(w as never, mSim, pSim);
  assert.deepEqual(
    notified.find(n => n.id === pSim.id),
    { id: pSim.id, text: 'Nguyên soái quân địch đã bị giết.', tone: 'victory' },
  );
  assert.deepEqual(
    notified.find(n => n.id === kSim.id),
    { id: kSim.id, text: 'Nguyên soái quân ta đã bị ám sát. Tổng tấn công phe địch', tone: 'danger' },
  );
  const midSnap = tongKim.snapshotFor('char-win', now + 20_000);
  assert.equal(midSnap.phase, 'fighting', 'giết 1 Nguyên Soái không dừng trận ngay');
  assert.equal(midSnap.tongMarshalAlive, true);
  assert.equal(midSnap.kimMarshalAlive, false);

  // Hết giờ (sau 300s fighting) -> phe còn Nguyên Soái (Tống) thắng, dọn NPC & tắt PK ngay
  const endAt = now + 315_000;
  w.now = endAt;
  tongKim.tickBattleWorld(w as never, endAt);
  const endSnap = tongKim.snapshotFor('char-win', endAt);
  assert.equal(endSnap.phase, 'ended');
  assert.equal(endSnap.winner, 'tong');
  assert.equal(pSim.a.pk, 0);
  assert.ok(removed.includes(mSim.id), 'phải dọn NPC chiến trường khi trận kết thúc');

  // Sau 10s -> tự đóng trận và chuyển toàn bộ người chơi về 323
  tongKim.tickBattleWorld(w as never, endAt + 10_500);
  assert.equal(tongKim.snapshotFor(undefined, endAt + 10_500).phase, 'closed');
  assert.ok(transferred.some(t => t.id === pSim.id && t.mapId === TK_SIGNUP_MAP_ID));
});

test('PvP ngũ hành: khắc hệ (Kim đánh Mộc) nhân 0.4, không khắc (Kim đánh Thổ/Hỏa) nhân 0.2', async () => {
  const { resolveHit } = await import('@vltk/shared');
  const makeTarget = (series: 'kim' | 'moc' | 'tho' | 'hoa') => ({
    series,
    level: 90,
    def: 0,
    resist: { phys: 0, cold: 0, fire: 0, light: 0, poison: 0 },
    resistMax: { phys: 75, cold: 75, fire: 75, light: 75, poison: 75 },
    bag: {},
  });
  const attacker = { series: 'kim' as const, level: 90, ar: 9999, bag: {} };
  const skill = { id: 1, name: 'Test', useAR: false, pack: 'common', series: -1 } as never;
  const parts = { phys: [1000, 1000] as [number, number], cold: [0, 0] as [number, number], fire: [0, 0] as [number, number], light: [0, 0] as [number, number], poison: null };

  const vsWood = resolveHit(parts, { attacker, target: makeTarget('moc'), skill, level: 1, targetLife: 10000, pvp: true } as never, () => 0.5);
  const vsEarth = resolveHit(parts, { attacker, target: makeTarget('tho'), skill, level: 1, targetLife: 10000, pvp: true } as never, () => 0.5);
  const vsFire = resolveHit(parts, { attacker, target: makeTarget('hoa'), skill, level: 1, targetLife: 10000, pvp: true } as never, () => 0.5);

  assert.equal(vsWood.dmg, 400);
  assert.equal(vsEarth.dmg, 200);
  assert.equal(vsFire.dmg, 200);
});

test('Tống Kim: Bot TongKimBehavior Khinh công thoát vây (>= 3 địch / mất máu 2s), chạy về mua máu và dùng vật phẩm TK', async () => {
  const { TongKimBehavior } = await import('../tools/bots/runner/TongKimBehavior.js');
  const sc = normalizeBotScenario(DEFAULT_BOT_SCENARIO);
  const sent: { type: string; msg: unknown }[] = [];
  const casts: { skill: number; x: number; y: number }[] = [];

  const meObj: any = { id: 'bot1', x: 9600, y: 5380, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, battleCamp: 'tong', states: [], mounted: false, ctl: 0, jumpMs: 0, anim: 'idle' };
  const enemyActors = [
    { id: 'e1', isSelf: false, x: 9680, y: 5390, state: { hp: 500, kind: 'player', boss: 0 } },
    { id: 'e2', isSelf: false, x: 9650, y: 5440, state: { hp: 500, kind: 'player', boss: 0 } },
    { id: 'e3', isSelf: false, x: 9540, y: 5420, state: { hp: 500, kind: 'player', boss: 0 } },
  ];
  const rawActors = new Map([
    ['e1', { battleCamp: 'kim', attackTarget: 'bot1' }],
    ['e2', { battleCamp: 'kim', attackTarget: 'bot1' }],
    ['e3', { battleCamp: 'kim', attackTarget: '' }],
  ]);

  const fakeBot = {
    mapId: TK_BATTLE_MAP_ID,
    rand: () => 0.1,
    levels: { 1: 1, 210: 1 },
    bag: [
      { uid: 'p1', def: 'potion-0-2', qty: 5 },
      { uid: 'tk1', def: 'tk-bibao', qty: 1 },
      { uid: 'tk2', def: 'tk-chienco', qty: 1 },
      null,
    ] as unknown[],
    money: 50_000,
    autoSettings: sc.auto,
    tkState: {
      matchId: 1, mode: 1 as const, phase: 'fighting' as const, remainSec: 200,
      tongCount: 1, kimCount: 1, tongScore: 0, kimScore: 0,
      marshalSpawned: false, tongMarshalAlive: false, kimMarshalAlive: false, top10: [],
      me: { camp: 'tong' as const, points: 0, rank: 1, kills: 0, deaths: 0, npcKills: 0, streak: 0, maxStreak: 0, accum: 0, inCamp: false, campRemainSec: 0, gateWaitSec: 0 },
    },
    me: () => meObj,
    actors: () => enemyActors,
    room: { state: { actors: rawActors } },
    host: { aura: () => {}, drops: () => [] },
    prepareCombat: () => false,
    attacks: () => [1],
    ready: () => true,
    range: () => 120,
    levelOf: () => 1,
    usable: () => true,
    cast: (skill: number, _tid: string | undefined, x: number, y: number) => { casts.push({ skill, x, y }); },
    send: (type: string, msg: unknown) => sent.push({ type, msg }),
    reviveIfDead: () => {},
  };

  const beh = new TongKimBehavior(fakeBot as never, sc, 0);
  // 1. Có >= 3 địch gần -> dùng Khinh công (210) và tự mở vật phẩm Tống Kim trong túi
  beh.update(1000);
  assert.ok(casts.some(c => c.skill === 210), 'phải dùng Khinh công (210) khi có >= 3 địch áp sát');
  assert.ok(sent.some(s => s.type === C2S.use && (s.msg as any).index === 1), 'phải tự dùng vật phẩm Tống Kim (tk-bibao) trong túi');

  // 2. Chỉ còn 1 địch nhưng mất máu liên tục trong 2s -> nhảy Khinh công lần nữa sau cooldown
  enemyActors.length = 1;
  meObj.hp = 900;
  beh.update(8000);
  meObj.hp = 850;
  beh.update(8700);
  meObj.hp = 800;
  beh.update(9400);
  meObj.hp = 760;
  beh.update(10100);
  assert.equal(casts.filter(c => c.skill === 210).length, 2, 'phải nhảy Khinh công khi mất máu liên tục >= 2s');

  // 3. Ít bình máu (<= 2) -> chạy về cổng Hậu doanh (4592, 8080) mua máu
  fakeBot.bag[0] = { uid: 'p1', def: 'potion-0-2', qty: 2 };
  sent.length = 0;
  enemyActors.length = 0;
  beh.update(12000);
  const moveMsg = sent.find(s => s.type === C2S.move);
  assert.ok(moveMsg, 'phải gửi lệnh di chuyển về cổng Hậu doanh');
  assert.deepEqual(moveMsg.msg, { x: 4592, y: 8080 });
});

test('Thưởng kết thúc Tống Kim cho bot: 200 vạn + 50M EXP & hệ số Top 1/3/5/10', () => {
  assert.equal(TK_POINTS.botBaseMoney, 2_000_000);
  assert.equal(TK_POINTS.botBaseExp, 50_000_000);
  assert.equal(tkBotRewardMultiplier(1, 100), 5);
  assert.equal(tkBotRewardMultiplier(2, 100), 3.5);
  assert.equal(tkBotRewardMultiplier(3, 100), 3.5);
  assert.equal(tkBotRewardMultiplier(4, 100), 3);
  assert.equal(tkBotRewardMultiplier(5, 100), 3);
  assert.equal(tkBotRewardMultiplier(6, 100), 2);
  assert.equal(tkBotRewardMultiplier(10, 100), 2);
  assert.equal(tkBotRewardMultiplier(11, 100), 1);
  assert.equal(tkBotRewardMultiplier(0, 100), 1);
  assert.equal(tkBotRewardMultiplier(1, 0), 1);
});

test('Đa map Tống Kim: cấu hình nhiều map, startMatch/register chuyển đúng battleMapId & vùng an toàn', async () => {
  const {
    TK_MAPS, applyTkMaps, isTkBattleMap, isInTkSafeCamp, tkHomeCampAt,
    TK_BATTLE_MAP_ID, TK_SIGNUP_MAP_ID, MAPS,
  } = await import('../packages/shared/src/index.js');
  const { tongKim } = await import('../apps/server/src/world/tongkim.js');

  const snapshotOriginal = structuredClone(TK_MAPS);
  try {
    applyTkMaps({
      version: 1,
      maps: {
        ...snapshotOriginal,
        '381': {
          id: 381,
          name: 'Thâm lâm (sơ cấp)',
          tong: {
            spawn: { x: 2000, y: 10000 },
            safeRadius: 800,
            gateExit: { x: 4000, y: 8000 },
            marshal: { x: 4200, y: 7800 },
            frontlines: [{ x: 8000, y: 6000 }],
            npcSpawns: [],
          },
          kim: {
            spawn: { x: 16000, y: 2000 },
            safeRadius: 800,
            gateExit: { x: 13000, y: 4000 },
            marshal: { x: 12800, y: 4200 },
            frontlines: [{ x: 9000, y: 6000 }],
            npcSpawns: [],
          },
        },
      },
    });

    assert.equal(isTkBattleMap(378), true);
    assert.equal(isTkBattleMap(381), true);
    assert.equal(tkHomeCampAt(381, 2000, 10000), 'tong');
    assert.equal(tkHomeCampAt(381, 16000, 2000), 'kim');
    assert.equal(isInTkSafeCamp(381, 8000, 6000), false);

    const mgr = tongKim;
    mgr.stopMatch();
    const bad = mgr.startMatch({ battleMapId: 999999 });
    assert.equal(bad.ok, false);

    const okStart = mgr.startMatch({ mode: 1, battleMapId: 381, signupSec: 20, durationSec: 300, allowSolo: true });
    assert.equal(okStart.ok, true);
    assert.equal(mgr.battleMapId, 381);
    assert.equal(mgr.snapshotFor().battleMapId, 381);

    const fakeSim: any = {
      charId: 'tk-multi-1',
      a: { name: 'Tester', faction: 'shaolin', level: 120 },
      progress: { prog: { level: 120 } },
      money: 50000,
    };
    const fakeWorld: any = {
      meta: MAPS[TK_SIGNUP_MAP_ID],
      hooks: { notify: () => {} },
    };
    const reg = mgr.handleAction(fakeWorld, fakeSim, { op: 'register', camp: 'tong' });
    assert.deepEqual(reg.transfer, { mapId: 381, tkTier: 'cao', x: 2000, y: 10000 });
    mgr.stopMatch();
    assert.equal(TK_BATTLE_MAP_ID, 378);
  } finally {
    applyTkMaps({ version: 1, maps: snapshotOriginal });
  }
});

test('TkMapStore & PortalStore.replaceTkPortals: lưu atomic, chống stale revision và giữ portal khác', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { MAPS, DEFAULT_MAP_PORTALS } = await import('../packages/shared/src/index.js');
  const { TkMapStore } = await import('../tools/map-manager/TkMapStore.js');
  const { PortalStore } = await import('../tools/map-manager/PortalStore.js');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tk-map-store-'));
  const tkFile = path.join(tmpDir, 'tk-maps.json');
  const portalFile = path.join(tmpDir, 'map-portals.json');
  try {
    const tkStore = new TkMapStore(tkFile, MAPS, () => true);
    const pStore = new PortalStore(portalFile, MAPS, DEFAULT_MAP_PORTALS, () => true);

    const init = await tkStore.read(381);
    assert.equal(init.configured, false);

    const saved = await tkStore.save(381, {
      id: 381,
      tong: { spawn: { x: 2000, y: 10000 }, safeRadius: 900, gateExit: { x: 4000, y: 8000 }, marshal: { x: 4100, y: 7900 }, frontlines: [], npcSpawns: [] },
      kim: { spawn: { x: 16000, y: 2000 }, safeRadius: 900, gateExit: { x: 13000, y: 4000 }, marshal: { x: 12900, y: 4100 }, frontlines: [], npcSpawns: [] },
    }, init.revision);
    assert.equal(saved.configured, true);

    await assert.rejects(() => tkStore.save(381, saved.config, init.revision), /đổi ở tab khác/);

    // Giữ nguyên portal khác khi replaceTkPortals
    const pInit = await pStore.read(381);
    await pStore.save(381, [{ id: 'custom-other', label: 'Khác', x: 1000, y: 1000, radius: 40, toMap: 323, toX: 1500, toY: 1500 }], pInit.revision);
    const replaced = await pStore.replaceTkPortals(381, [
      { id: 'tk-tong-out', label: 'Ra chiến trường (Tống)', x: 2400, y: 9600, radius: 64, toMap: 381, toX: 4000, toY: 8000 },
      { id: 'tk-tong-back', label: 'Về Hậu doanh (Tống)', x: 3200, y: 8800, radius: 64, toMap: 381, toX: 2000, toY: 10000 },
    ]);
    assert.equal(replaced.portals.some(p => p.id === 'custom-other'), true);
    assert.equal(replaced.portals.some(p => p.id === 'tk-tong-out'), true);
    assert.equal(replaced.portals.some(p => p.id === 'tk-tong-back'), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Chiến thuật Bot Tống Kim: chuẩn hóa kịch bản, tách 3 cánh đa-map và RunManager.setTkTactic', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { normalizeBotScenario, isoDistance } = await import('../packages/shared/src/index.js');
  const { buildTacticalLanes } = await import('../tools/bots/runner/TkTactics.js');
  const { RunManager } = await import('../tools/bots/RunManager.js');

  const legacy = normalizeBotScenario({ version: 1, activities: { tongkim: true } });
  assert.equal(legacy.tongkim?.tactic, 'charge');

  for (const tactic of ['charge', 'flank', 'tactical', 'defend', 'random'] as const) {
    const parsed = normalizeBotScenario({ version: 1, tongkim: { tactic } });
    assert.equal(parsed.tongkim?.tactic, tactic);
  }
  const invalid = normalizeBotScenario({ version: 1, tongkim: { tactic: 'unknown' } });
  assert.equal(invalid.tongkim?.tactic, 'charge');

  // Map ngoài 378 phải tách rõ 3 cánh (không còn bóp hẹp ±550px như cũ)
  for (const mapId of [329, 384, 868]) {
    const lanes = buildTacticalLanes(mapId, 'tong');
    assert.equal(lanes.length, 3);
    assert.ok(lanes[1].length >= 3 && lanes[2].length >= 3);
    const leftMid = lanes[1][1];
    const rightMid = lanes[2][1];
    assert.ok(isoDistance(leftMid.x, leftMid.y, rightMid.x, rightMid.y) >= 1200, `Map ${mapId} phải tách rõ cánh trái/phải`);
  }

  // RunManager.setTkTactic đổi nóng & chặn giá trị sai
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tk-tactic-mgr-'));
  try {
    const mgr = new RunManager(path.resolve('tools/bots'), tmpDir);
    mgr.setTkTactic('tactical', 'all');
    assert.equal(mgr.status().tkTactics.all, 'tactical');
    mgr.setTkTactic('defend', 'kim');
    assert.equal(mgr.status().tkTactics.kim, 'defend');
    mgr.setTkTactic('default', 'all');
    assert.equal(mgr.status().tkTactics.all, null);
    assert.equal(mgr.status().tkTactics.kim, null);
    assert.throws(() => mgr.setTkTactic('bad-tactic', 'all'), /không hợp lệ/);
    assert.throws(() => mgr.setTkTactic('flank', 'neutral'), /không hợp lệ/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Chiến thuật Bot Tống Kim: tactical (cứu Soái, kiting, khắc hệ), defend, đổi nóng & không vượt 30 msg/s', async () => {
  const { DEFAULT_BOT_SCENARIO, TK_MAP_LAYOUT, C2S, isoDistance } = await import('../packages/shared/src/index.js');
  const { TongKimBehavior } = await import('../tools/bots/runner/TongKimBehavior.js');
  const { TkCampDirector } = await import('../tools/bots/runner/TkTactics.js');

  const director = new TkCampDirector();
  const sent: { type: string; payload: any; at: number }[] = [];
  let castCalls: { skill: number; targetId?: string }[] = [];
  const rawActors = new Map<string, any>();
  let actorList: any[] = [];
  const meState: any = {
    id: 'bot-t1',
    x: 9000,
    y: 5500,
    hp: 4000,
    maxHp: 4000,
    mp: 1500,
    maxMp: 1500,
    battleCamp: 'tong',
    faction: 'tangmen',
    series: 'moc',
    states: [],
    mounted: false,
    jumpMs: 0,
    anim: 'stand',
  };
  let rngState = 12345;
  const fakeBot: any = {
    name: 'bot-t1',
    mapId: 378,
    bag: [{ uid: 'p1', def: 'potion-0-5', qty: 10 }],
    money: 100000,
    levels: { 339: 20 },
    stats: { faction: 'tangmen', series: 'moc' },
    autoSettings: { autoBuff: false },
    tkState: { phase: 'fighting', mode: 1, battleMapId: 378, tongCount: 10, kimCount: 10, me: { camp: 'tong', inCamp: false, gateWaitSec: 0 } },
    room: { state: { actors: rawActors } },
    host: { drops: () => [], aura: () => {} },
    me: () => meState,
    actors: () => actorList,
    rand: () => { rngState = (rngState * 1664525 + 1013904223) >>> 0; return rngState / 0x100000000; },
    send: (type: string, payload: any) => { sent.push({ type, payload, at: now }); },
    prepareCombat: () => false,
    attacks: () => [339],
    range: () => 420,
    ready: () => true,
    usable: () => true,
    levelOf: () => 20,
    cast: (skill: number, targetId?: string) => { castCalls.push({ skill, targetId }); sent.push({ type: C2S.cast, payload: { skill, targetId }, at: now }); },
    reviveIfDead: () => {},
  };

  let now = 10_000;
  const sc = { ...DEFAULT_BOT_SCENARIO, tongkim: { ...DEFAULT_BOT_SCENARIO.tongkim!, tactic: 'tactical' as const } };
  const beh = new TongKimBehavior(fakeBot, sc, 6, director);

  // 1. Ưu tiên mục tiêu bị khắc hệ (Mộc khắc Thổ) & máu thấp thay vì chỉ gần hơn 40px
  rawActors.set('enemy-kim', { battleCamp: 'kim', series: 'kim', maxHp: 4000 });
  rawActors.set('enemy-tho', { battleCamp: 'kim', series: 'tho', maxHp: 4000 });
  actorList = [
    { id: 'enemy-kim', isSelf: false, x: 9260, y: 5500, state: { hp: 3800, maxHp: 4000, kind: 'player', boss: 0 } },
    { id: 'enemy-tho', isSelf: false, x: 9300, y: 5500, state: { hp: 1200, maxHp: 4000, kind: 'player', boss: 0 } },
  ];
  beh.update(now);
  assert.equal(castCalls.at(-1)?.targetId, 'enemy-tho', 'Chiến thuật tổng hợp phải ưu tiên mục tiêu khắc hệ + máu thấp');

  // 2. Kiting khi địch áp sát phái tầm xa (< 185px)
  const movesBeforeKite = sent.filter(s => s.type === C2S.move).length;
  actorList = [
    { id: 'enemy-tho', isSelf: false, x: 9080, y: 5500, state: { hp: 3000, maxHp: 4000, kind: 'player', boss: 0 } },
  ];
  now += 1500;
  beh.update(now);
  const kiteMoves = sent.filter(s => s.type === C2S.move);
  assert.equal(kiteMoves.length, movesBeforeKite + 1, 'Phái tầm xa phải lùi kiting khi địch áp sát');
  assert.ok(kiteMoves.at(-1)!.payload.x < meState.x, 'Kiting phải lùi ra xa địch ở bên phải');

  // 3. Phản ứng cứu Nguyên Soái nhà khi có cảnh báo trên TkCampDirector
  actorList = [];
  meState.x = 6800;
  meState.y = 6900;
  now += 1500;
  director.reportMarshalThreat(378, 'tong', { x: TK_MAP_LAYOUT.tong.marshal.x, y: TK_MAP_LAYOUT.tong.marshal.y, hpRatio: 0.7, enemyCount: 2, at: now });
  beh.update(now);
  const rescueMove = sent.filter(s => s.type === C2S.move).at(-1)!.payload;
  assert.ok(isoDistance(rescueMove.x, rescueMove.y, TK_MAP_LAYOUT.tong.marshal.x, TK_MAP_LAYOUT.tong.marshal.y) < 400, 'Phải chạy về cứu Nguyên Soái nhà khi có cảnh báo');

  // 4. Đổi nóng sang `defend` -> giữ quanh sân nhà, không lao sang Nguyên Soái Kim
  director.clear();
  beh.setLiveTactic('defend', 'tong');
  assert.equal(beh.effectiveTactic(378, 'tong'), 'defend');
  now += 1500;
  beh.update(now);
  const defendMove = sent.filter(s => s.type === C2S.move).at(-1)!.payload;
  assert.ok(
    isoDistance(defendMove.x, defendMove.y, TK_MAP_LAYOUT.tong.marshal.x, TK_MAP_LAYOUT.tong.marshal.y) <
    isoDistance(defendMove.x, defendMove.y, TK_MAP_LAYOUT.kim.marshal.x, TK_MAP_LAYOUT.kim.marshal.y),
    'Chế độ defend phải giữ vị trí phía sân nhà',
  );

  // 5. Đổi nóng sang `flank` & mô phỏng 5 giây (nhịp 150ms) kiểm chứng không vượt ngưỡng 30 msg/s
  beh.setLiveTactic('flank');
  const startCount = sent.length;
  const startAt = now;
  for (let i = 0; i < 34; i++) {
    now += 150;
    beh.update(now);
  }
  const perSec = (sent.length - startCount) / ((now - startAt) / 1000);
  assert.ok(perSec < 15, `Nhịp gửi lệnh phải thấp hơn rất nhiều so với 30 msg/s (thực tế: ${perSec.toFixed(2)}/s)`);
});

test('Chiến lược Nguyên Soái (thủ Soái vs 70% tổng lực diệt Soái bỏ qua bot) & Binh Sĩ Hiệu Phù 70/20/10', async () => {
  const { DEFAULT_BOT_SCENARIO, TK_MAP_LAYOUT, C2S, isoDistance, rollClarionNpcRole } = await import('../packages/shared/src/index.js');
  const { TongKimBehavior } = await import('../tools/bots/runner/TongKimBehavior.js');
  const { TkCampDirector, resolveMarshalEndgame } = await import('../tools/bots/runner/TkTactics.js');

  // 1. Kiểm chứng tỉ lệ Binh Sĩ Hiệu Phù: 70% Binh sĩ / 20% Hiệu úy / 10% Thống lĩnh
  const counts = { soldier: 0, captain: 0, commander: 0 };
  for (let i = 0; i < 100; i++) {
    counts[rollClarionNpcRole(() => (i + 0.5) / 100)]++;
  }
  assert.equal(counts.soldier, 70);
  assert.equal(counts.captain, 20);
  assert.equal(counts.commander, 10);

  // 2. Kiểm chứng phân bổ 70% quân tổng lực khi phe mình mất Nguyên Soái
  const lostState = { mode: 1, marshalSpawned: true, tongMarshalAlive: false, kimMarshalAlive: true };
  let rushers = 0;
  for (let i = 0; i < 20; i++) {
    if (resolveMarshalEndgame(lostState, 'tong', i) === 'rush_enemy_marshal') rushers++;
    assert.equal(resolveMarshalEndgame(lostState, 'kim', i), 'defend_marshal');
  }
  assert.equal(rushers, 14, 'Phải có đúng 70% (14/20) bot phe mất Soái lao thẳng diệt Soái địch');

  // 3. Kiểm chứng bot thuộc 70% phe mất Soái bỏ qua bot địch dọc đường, lao thẳng tới Nguyên Soái Kim & đánh Nguyên Soái khi vào tầm
  const director = new TkCampDirector();
  const moves: { x: number; y: number }[] = [];
  const casts: string[] = [];
  const rawActors = new Map<string, any>();
  let actorList: any[] = [];
  const meState: any = {
    id: 'bot-rush',
    x: 9000,
    y: 5500,
    hp: 4000,
    maxHp: 4000,
    mp: 1500,
    maxMp: 1500,
    battleCamp: 'tong',
    faction: 'shaolin',
    series: 'kim',
    states: [],
    mounted: false,
    jumpMs: 0,
    anim: 'stand',
  };
  let now = 20_000;
  const fakeBot: any = {
    name: 'bot-rush',
    mapId: 378,
    bag: [{ uid: 'p1', def: 'potion-0-5', qty: 10 }],
    money: 100000,
    levels: { 318: 20 },
    stats: { faction: 'shaolin', series: 'kim' },
    autoSettings: { autoBuff: false },
    tkState: { phase: 'fighting', mode: 1, battleMapId: 378, marshalSpawned: true, tongMarshalAlive: false, kimMarshalAlive: true, tongCount: 10, kimCount: 10, me: { camp: 'tong', inCamp: false, gateWaitSec: 0 } },
    room: { state: { actors: rawActors } },
    host: { drops: () => [], aura: () => {} },
    me: () => meState,
    actors: () => actorList,
    rand: () => 0.5,
    send: (type: string, payload: any) => { if (type === C2S.move) moves.push(payload); },
    prepareCombat: () => false,
    attacks: () => [318],
    range: () => 180,
    ready: () => true,
    usable: () => true,
    levelOf: () => 20,
    cast: (_skill: number, targetId?: string) => { if (targetId) casts.push(targetId); },
    reviveIfDead: () => {},
  };

  const sc = { ...DEFAULT_BOT_SCENARIO, tongkim: { ...DEFAULT_BOT_SCENARIO.tongkim!, tactic: 'tactical' as const } };
  const rushBeh = new TongKimBehavior(fakeBot, sc, 0, director); // index 0 -> thuộc nhóm 70%

  // 3a. Trước khi xuất kích: còn đồng đội nhóm 70% ở xa -> bot phải chạy về tập trung tại điểm Nguyên Soái phe mình vừa chết
  director.reportBot(378, 'tong', {
    id: 'bot-rush-2',
    x: 8500,
    y: 5900,
    lane: 0,
    role: 'vanguard',
    exitedAt: 1000,
    seenAt: now,
    isRusher: true,
  });
  rawActors.set('kim-bot-1', { battleCamp: 'kim', series: 'moc', maxHp: 4000 });
  actorList = [{ id: 'kim-bot-1', isSelf: false, x: 9120, y: 5500, state: { hp: 3000, maxHp: 4000, kind: 'player', boss: 0 } }];
  rushBeh.update(now);
  assert.equal(casts.length, 0, 'Đang tập kết về điểm Nguyên Soái phe mình phải bỏ qua bot phe địch');
  assert.ok(moves.length >= 1);
  assert.ok(
    isoDistance(moves.at(-1)!.x, moves.at(-1)!.y, TK_MAP_LAYOUT.tong.marshal.x, TK_MAP_LAYOUT.tong.marshal.y) < 350,
    'Chưa đủ 100% quân -> phải tập trung về điểm Nguyên Soái phe mình trước',
  );

  // 3b. Khi đủ 100% nhóm 70% có mặt tại điểm Nguyên Soái phe mình -> kích hoạt Wave 1 (cánh Trái lane=1)
  meState.x = TK_MAP_LAYOUT.tong.marshal.x + 60;
  meState.y = TK_MAP_LAYOUT.tong.marshal.y;
  now += 1500;
  director.reportBot(378, 'tong', {
    id: 'bot-rush-2',
    x: TK_MAP_LAYOUT.tong.marshal.x - 80,
    y: TK_MAP_LAYOUT.tong.marshal.y,
    lane: 0,
    role: 'vanguard',
    exitedAt: 1000,
    seenAt: now,
    isRusher: true,
    siegeRole: 'slayer',
  });
  // `bot-rush` (Thiếu Lâm, index 0) là `breacher` (Mở đường) -> chủ động đánh bot địch chắn đường
  actorList = [{ id: 'kim-bot-1', isSelf: false, x: meState.x + 120, y: meState.y, state: { hp: 3000, maxHp: 4000, kind: 'player', boss: 0 } }];
  rushBeh.update(now);
  assert.equal(casts.at(-1), 'kim-bot-1', 'Tiểu đội Mở đường (breacher) phải chủ động đánh bot địch chắn đường');
  const wave1 = director.getSiegeWave(378, 'tong', TK_MAP_LAYOUT.kim.marshal, now);
  assert.equal(wave1.waveNumber, 1);
  assert.equal(wave1.lane, 1, 'Đợt 1 phải bọc sườn theo Cánh Trái (lane 1)');
  assert.equal(wave1.leaderId, 'bot-rush', 'Đội trưởng phải ưu tiên breacher (Thiếu Lâm)');

  // 3c. Tiểu đội Sát thủ Soái (`slayer`, Đường Môn, index 3): bỏ qua bot địch ở xa 300px, bám Đội trưởng nếu chạy vọt lên trước, và đánh Nguyên Soái khi vào tầm
  const slayerMoves: { x: number; y: number }[] = [];
  const slayerCasts: string[] = [];
  const slayerMe: any = { ...meState, id: 'bot-slayer', faction: 'tangmen', x: 9800, y: 5000 };
  const slayerBot: any = {
    ...fakeBot,
    name: 'bot-slayer',
    stats: { faction: 'tangmen', series: 'moc' },
    me: () => slayerMe,
    actors: () => [
      { id: 'kim-bot-far', isSelf: false, x: slayerMe.x + 300, y: slayerMe.y, state: { hp: 3000, maxHp: 4000, kind: 'player', boss: 0 } },
    ],
    send: (type: string, payload: any) => { if (type === C2S.move) slayerMoves.push(payload); },
    cast: (_skill: number, targetId?: string) => { if (targetId) slayerCasts.push(targetId); },
  };
  rawActors.set('kim-bot-far', { battleCamp: 'kim', series: 'moc', maxHp: 4000 });
  const slayerBeh = new TongKimBehavior(slayerBot, sc, 3, director);
  slayerBeh.update(now);
  assert.equal(slayerCasts.length, 0, 'Sát thủ Soái (slayer) phải bỏ qua bot địch ở xa 300px');
  assert.ok(
    slayerMoves.length >= 1 && isoDistance(slayerMoves.at(-1)!.x, slayerMoves.at(-1)!.y, meState.x, meState.y) < 300,
    'Sát thủ Soái chạy vọt quá xa Đội trưởng phải quay về bám Đội trưởng',
  );

  // Khi Nguyên Soái Kim ở trong tầm -> phải tấn công Nguyên Soái Kim ngay
  rawActors.set('kim-marshal', { battleCamp: 'kim', series: 'hoa', maxHp: 5_000_000 });
  slayerBot.actors = () => [
    { id: 'kim-bot-far', isSelf: false, x: slayerMe.x + 300, y: slayerMe.y, state: { hp: 3000, maxHp: 4000, kind: 'player', boss: 0 } },
    { id: 'kim-marshal', isSelf: false, x: slayerMe.x + 200, y: slayerMe.y, state: { hp: 4_000_000, maxHp: 5_000_000, kind: 'monster', boss: 2 } },
  ];
  now += 1000;
  slayerBeh.update(now);
  assert.equal(slayerCasts.at(-1), 'kim-marshal', 'Phải đánh Nguyên Soái địch ngay khi vào tầm');

  // 3d. Khi Wave 1 bị đánh tan sau >= 12s (các bot hồi sinh về sân nhà) -> tự gom Wave 2 và đổi sang Cánh Phải (lane 2)
  now += 13_000;
  director.reportBot(378, 'tong', { id: 'bot-rush', x: TK_MAP_LAYOUT.tong.marshal.x, y: TK_MAP_LAYOUT.tong.marshal.y, lane: 1, role: 'vanguard', exitedAt: now, seenAt: now, isRusher: true, siegeRole: 'breacher' });
  director.reportBot(378, 'tong', { id: 'bot-slayer', x: TK_MAP_LAYOUT.tong.marshal.x + 50, y: TK_MAP_LAYOUT.tong.marshal.y, lane: 1, role: 'vanguard', exitedAt: now, seenAt: now, isRusher: true, siegeRole: 'slayer' });
  assert.equal(director.resolveMarshalEndgame(378, 'tong', fakeBot.tkState, 0, TK_MAP_LAYOUT.tong.marshal, now), 'rally_for_rush', 'Wave 1 tan vỡ -> phải chuyển về gom Wave 2');
  assert.equal(director.resolveMarshalEndgame(378, 'tong', fakeBot.tkState, 0, TK_MAP_LAYOUT.tong.marshal, now + 500), 'rush_enemy_marshal', 'Đủ 100% ở điểm tập kết -> xuất kích Wave 2');
  const wave2 = director.getSiegeWave(378, 'tong', TK_MAP_LAYOUT.kim.marshal, now + 500);
  assert.equal(wave2.waveNumber, 2);
  assert.equal(wave2.lane, 2, 'Đợt 2 phải đổi sang bọc sườn Cánh Phải (lane 2)');

  // 4. Phe đang thắng (Tống còn Soái, Kim mất Soái): dưới 30s CHƯA co về thủ Soái, sau 30s MỚI dồn về bảo vệ Nguyên Soái nhà
  director.clear();
  fakeBot.tkState.matchId = 99;
  fakeBot.tkState.tongMarshalAlive = true;
  fakeBot.tkState.kimMarshalAlive = false;
  meState.x = 9000;
  meState.y = 5500;
  actorList = [];
  now += 2000;
  assert.equal(
    director.resolveMarshalEndgame(378, 'tong', fakeBot.tkState, 0, TK_MAP_LAYOUT.tong.marshal, now),
    'none',
    'Ngay khi vừa hạ Soái địch (0s) chưa co về thủ Soái',
  );
  assert.equal(
    director.resolveMarshalEndgame(378, 'tong', fakeBot.tkState, 0, TK_MAP_LAYOUT.tong.marshal, now + 29_000),
    'none',
    'Ở 29s (< 30s) vẫn chưa co về thủ Soái',
  );
  now += 30_500;
  assert.equal(
    director.resolveMarshalEndgame(378, 'tong', fakeBot.tkState, 0, TK_MAP_LAYOUT.tong.marshal, now),
    'defend_marshal',
    'Sau 30s phe đang thắng phải chuyển sang bảo vệ Nguyên Soái nhà',
  );
  rushBeh.update(now);
  assert.ok(
    isoDistance(moves.at(-1)!.x, moves.at(-1)!.y, TK_MAP_LAYOUT.tong.marshal.x, TK_MAP_LAYOUT.tong.marshal.y) < 450,
    'Sau 30s phe còn Nguyên Soái phải dồn về bảo vệ Nguyên Soái phe mình',
  );
});

test('Chế độ Tàng hình kiểm thử (devStealth): ẩn với quái/boss/bot/người chơi khác và bật/tắt qua Dialog `', async () => {
  const { attackable, isHidden } = await import('../apps/server/src/world/targeting.js');
  const { DEFAULT_BOT_SCENARIO } = await import('../packages/shared/src/index.js');
  const { TongKimBehavior } = await import('../tools/bots/runner/TongKimBehavior.js');

  const tester = new Actor();
  tester.id = 'tester-1';
  tester.name = 'Tester';
  tester.kind = 'player';
  tester.level = 120;
  tester.hp = 5000;
  tester.maxHp = 5000;
  tester.battleCamp = 'tong';
  tester.pk = 1;
  const testerSim = makeSim(tester.id, 'player', tester, 'kim', 120);
  testerSim.charId = 'char-tester-stealth';

  const boss = new Actor();
  boss.id = 'boss-1';
  boss.name = 'Boss';
  boss.kind = 'monster';
  boss.level = 100;
  boss.boss = 2;
  boss.hp = 100000;
  boss.maxHp = 100000;
  boss.battleCamp = 'kim';
  const bossSim = makeSim(boss.id, 'monster', boss, 'hoa', 120);

  const enemyPlayer = new Actor();
  enemyPlayer.id = 'enemy-p';
  enemyPlayer.name = 'Dich';
  enemyPlayer.kind = 'player';
  enemyPlayer.level = 120;
  enemyPlayer.hp = 5000;
  enemyPlayer.maxHp = 5000;
  enemyPlayer.battleCamp = 'kim';
  enemyPlayer.pk = 1;
  const enemySim = makeSim(enemyPlayer.id, 'player', enemyPlayer, 'moc', 120);

  const fakeWorld = {
    now: Date.now(),
    meta: MAPS[TK_BATTLE_MAP_ID],
    hooks: { announce: () => {}, notify: () => {}, log: () => {}, transfer: () => {} },
  };

  // Trước khi bật -> có thể bị đánh
  assert.equal(isHidden(testerSim), false);
  assert.equal(attackable(fakeWorld as never, bossSim, testerSim), true);
  assert.equal(attackable(fakeWorld as never, enemySim, testerSim), true);

  // Bật devStealth -> ẩn hoàn toàn với boss, quái, người chơi khác và bot
  tongKim.handleAction(fakeWorld as never, testerSim, { op: 'devStealth' });
  assert.equal(testerSim.a.stealth, true);
  assert.equal(isHidden(testerSim), true);
  assert.equal(tongKim.snapshotFor(testerSim.charId, Date.now()).me?.stealth, true);
  assert.equal(attackable(fakeWorld as never, bossSim, testerSim), false);
  assert.equal(attackable(fakeWorld as never, enemySim, testerSim), false);

  // Bot Tống Kim không target người chơi đang stealth
  const casts: string[] = [];
  const rawActors = new Map<string, any>([['tester-1', { battleCamp: 'tong', stealth: true, maxHp: 5000 }]]);
  const fakeBot: any = {
    name: 'kim-bot',
    mapId: 378,
    bag: [{ uid: 'p1', def: 'potion-0-5', qty: 10 }],
    money: 50000,
    levels: { 318: 20 },
    stats: { faction: 'shaolin', series: 'kim' },
    autoSettings: { autoBuff: false },
    tkState: { phase: 'fighting', mode: 1, battleMapId: 378, tongCount: 5, kimCount: 5, me: { camp: 'kim', inCamp: false, gateWaitSec: 0 } },
    room: { state: { actors: rawActors } },
    host: { drops: () => [], aura: () => {} },
    me: () => ({ id: 'kim-bot', x: 9000, y: 5500, hp: 4000, maxHp: 4000, mp: 1000, maxMp: 1000, battleCamp: 'kim', states: [] }),
    actors: () => [{ id: 'tester-1', isSelf: false, x: 9100, y: 5500, state: { hp: 5000, maxHp: 5000, kind: 'player', boss: 0, stealth: true } }],
    rand: () => 0.5,
    send: () => {},
    prepareCombat: () => false,
    attacks: () => [318],
    range: () => 200,
    ready: () => true,
    usable: () => true,
    levelOf: () => 20,
    cast: (_s: number, targetId?: string) => { if (targetId) casts.push(targetId); },
    reviveIfDead: () => {},
  };
  const beh = new TongKimBehavior(fakeBot, DEFAULT_BOT_SCENARIO, 0);
  beh.update(10_000);
  assert.equal(casts.length, 0, 'Bot không được phát hiện hoặc tấn công người chơi đang bật Tàng hình');

  // Tắt lại -> trở về bình thường
  tongKim.handleAction(fakeWorld as never, testerSim, { op: 'devStealth' });
  assert.equal(testerSim.a.stealth, false);
  assert.equal(isHidden(testerSim), false);
});

test('Nguyên Soái Tống Kim quay về home (returning) không reset đầy máu; NPC khác vẫn reset bình thường', async () => {
  const { updateMonster } = await import('../apps/server/src/world/ai/monster.js');

  const makeNpc = (id: string, tkRole: 'marshal' | 'soldier', maxHp: number, curHp: number) => {
    const a = new Actor();
    a.id = id;
    a.kind = 'monster';
    a.x = 5760;
    a.y = 7504;
    a.hp = curHp;
    a.maxHp = maxHp;
    a.battleCamp = 'tong';
    const sim = makeSim(id, 'monster', a, 'hoa', 160);
    sim.hp = curHp;
    sim.home = { x: 5760, y: 7504 };
    sim.tkCamp = 'tong';
    sim.tkRole = tkRole;
    sim.returning = true;
    sim.path = [];
    sim.combat = { bag: {} } as never;
    sim.def = {
      id: 9006, name: id, sprite: 'enemy004', level: 100, element: 'hoa',
      hp: maxHp, damage: [100, 200], resist: 0, speed: 160, vision: 800, leash: 1000,
      attackCooldown: 1, boundedHome: tkRole === 'marshal',
    };
    return sim;
  };

  const w = { now: 1000, sims: new Map(), events: [], meta: MAPS[TK_BATTLE_MAP_ID] } as never;

  const marshal = makeNpc('tong-marshal', 'marshal', 5_000_000, 1_234_567);
  updateMonster(w, marshal, 0.05);
  assert.equal(marshal.returning, false);
  assert.equal(marshal.hp, 1_234_567, 'Nguyên Soái không được reset đầy HP khi kết thúc returning');
  assert.equal(marshal.a.hp, 1_234_567);

  const soldier = makeNpc('tong-soldier', 'soldier', 36_000, 10_000);
  updateMonster(w, soldier, 0.05);
  assert.equal(soldier.returning, false);
  assert.equal(soldier.hp, 36_000, 'NPC khác vẫn reset đầy HP khi kết thúc returning');
});

test('5 Lệnh Bẫy Ngũ Hành cấp 20 (khắc hệ lớn trong Tống Kim) & cấu hình thưởng 50× Phi Tốc + ngẫu nhiên cho bot', async () => {
  const { ITEMS, TK_BOT_REWARD_DEFAULT_ITEM, TK_BOT_REWARD_POOL, TK_BOT_REWARD_QTY, getSkill, resolveHit } = await import('@vltk/shared');

  const traps: [string, number][] = [
    ['tk-trap-phys', 343],
    ['tk-trap-poison', 303],
    ['tk-trap-cold', 345],
    ['tk-trap-fire', 347],
    ['tk-trap-light', 349],
  ];
  for (const [id, skillId] of traps) {
    const def = ITEMS[id];
    assert.ok(def && def.tkItem?.kind === 'trap', `${id} phải là vật phẩm bẫy`);
    assert.equal(def.tkItem.skillId, skillId);
    assert.equal(def.tkItem.level, 20);
    assert.ok(getSkill(skillId), `Skill bẫy #${skillId} phải tồn tại`);
  }

  // Kiểm chứng sát thương bẫy cấp 20 (vd Lôi Kích Thuật 349 hệ Thổ) khắc hệ (đánh Thủy) lớn hơn rõ rệt so với không khắc (đánh Hỏa)
  const lightTrap = getSkill(349)!;
  const attacker = { series: 'kim' as const, level: 100, ar: 9999, bag: {} };
  const makeTarget = (series: 'thuy' | 'hoa') => ({
    series,
    level: 100,
    def: 0,
    resist: { phys: 50, cold: 50, fire: 50, light: 50, poison: 50 },
    resistMax: { phys: 75, cold: 75, fire: 75, light: 75, poison: 75 },
    bag: {},
  });
  const parts = { phys: [0, 0] as [number, number], cold: [0, 0] as [number, number], fire: [0, 0] as [number, number], light: [1500, 1500] as [number, number], poison: null };
  const counterDmg = resolveHit(parts, { attacker, target: makeTarget('thuy'), skill: lightTrap, level: 20, targetLife: 10000, pvp: true } as never, () => 0.5).dmg;
  const normalDmg = resolveHit(parts, { attacker, target: makeTarget('hoa'), skill: lightTrap, level: 20, targetLife: 10000, pvp: true } as never, () => 0.5).dmg;
  assert.ok(counterDmg > normalDmg * 2, `Sát thương bẫy khắc hệ (${counterDmg}) phải lớn hơn gấp >2× không khắc (${normalDmg})`);

  // Xuyên Tâm Thích (#343/#344) có hiệu ứng co giật 100% và sát thương vật lý cấp 20 = 1600
  const physTrap = getSkill(343)!;
  const physExplode = getSkill(344)!;
  assert.equal(physTrap.doHurt, 100);
  assert.equal(physExplode.doHurt, 100);

  // Kiểm chứng thưởng vật phẩm bot kết thúc trận
  assert.equal(TK_BOT_REWARD_QTY, 50);
  assert.equal(TK_BOT_REWARD_DEFAULT_ITEM, 'tk-pill-190');
  assert.ok(TK_BOT_REWARD_POOL.includes('tk-wardrum'));
  assert.ok(TK_BOT_REWARD_POOL.includes('tk-pill-178'));
  assert.ok(TK_BOT_REWARD_POOL.includes('tk-pill-180'));
  assert.ok(TK_BOT_REWARD_POOL.includes('tk-pill-179'));
  assert.ok(TK_BOT_REWARD_POOL.includes('tk-trap-light'));
});

test('Binh Sĩ Hiệu Phù triệu hồi không tái sinh khi chết (vẫn cộng điểm/rơi đồ); NPC thường vẫn tái sinh', async () => {
  const { ITEMS } = await import('@vltk/shared');
  const { tongKim } = await import('../apps/server/src/world/tongkim.js');

  tongKim.stopMatch();
  const now = Date.now();
  const prevMatch = tongKim.startMatch({ mode: 1, battleMapId: TK_BATTLE_MAP_ID, signupSec: 1, durationSec: 600, marshalDelaySec: 300, endSec: 5, allowSolo: true });
  assert.equal(prevMatch.ok, true);

  const added: any[] = [];
  const drops: any[] = [];
  const sims = new Map<string, any>();
  const fakeWorld: any = {
    now: now + 2_000,
    nextMonsterId: 1,
    meta: MAPS[TK_BATTLE_MAP_ID],
    grid: null,
    sims,
    ground: new Map(),
    groundSync: new Map(),
    add(sim: any) { sims.set(sim.id, sim); added.push(sim); },
    removeSim(id: string) { sims.delete(id); },
    hooks: {
      notify() {},
      log() {},
      announce() {},
      progress() {},
      inventory() {},
      transfer() {},
      dropAdded(d: any) { drops.push(d); },
    },
  };

  try {
    // Đăng ký 1 Tống (dùng Hiệu Phù) và 1 Kim (giết lính triệu hồi)
    const makePlayer = (id: string, camp: 'tong' | 'kim') => {
      const a = new Actor();
      a.id = id;
      a.kind = 'player';
      a.name = id;
      a.level = 120;
      a.x = 7000;
      a.y = 6000;
      a.battleCamp = camp;
      const sim = makeSim(id, 'player', a, 'kim', 200);
      sim.charId = `char-${id}`;
      sim.money = 100_000;
      sim.bag = Array(60).fill(null);
      return sim;
    };
    const tongP = makePlayer('p-tong-clarion', 'tong');
    const kimP = makePlayer('p-kim-clarion', 'kim');
    tongKim.registerPlayer(tongP, 'tong');
    tongKim.registerPlayer(kimP, 'kim');
    sims.set(tongP.id, tongP);
    sims.set(kimP.id, kimP);

    // Chuyển sang pha fighting (signupSec tối thiểu 10s)
    const fightAt = now + 15_000;
    fakeWorld.now = fightAt;
    tongKim.tickBattleWorld(fakeWorld, fightAt);
    const beforeCount = added.length;

    // Dùng Binh Sĩ Hiệu Phù -> gọi 2 lính có tkSummoned = true
    const clarionDef = ITEMS['tk-clarion'];
    assert.ok(clarionDef);
    const ok = tongKim.useBattleItem(fakeWorld, tongP, clarionDef);
    assert.equal(ok, true);
    const summoned = added.slice(beforeCount);
    assert.equal(summoned.length, 2);
    for (const s of summoned) {
      assert.equal(s.tkSummoned, true, 'Lính gọi từ Binh Sĩ Hiệu Phù phải có tkSummoned = true');
    }

    // Kim hạ 2 lính triệu hồi -> vẫn được cộng điểm, nhưng không đưa vào hàng chờ respawn
    const caoM = tongKim.of('cao') as any;
    const respawnsBefore = (caoM.npcRespawns as any[]).length;
    for (const s of summoned) {
      const handled = tongKim.onTkKill(fakeWorld, s, kimP);
      assert.equal(handled, true);
    }
    const respawnsAfterSummonKill = (caoM.npcRespawns as any[]).length;
    assert.equal(respawnsAfterSummonKill, respawnsBefore, 'Lính triệu hồi từ Hiệu Phù chết không được đưa vào npcRespawns');
    const kimEntry = caoM.entries.get(kimP.charId);
    assert.ok(kimEntry.points > 0, 'Hạ lính triệu hồi vẫn phải cộng điểm tích lũy bình thường');

    // Kiểm chứng NPC chiến trường bình thường chết vẫn được xếp hàng tái sinh
    const normalNpc = added.find(s => s.kind === 'monster' && s.tkCamp === 'tong' && !s.tkSummoned && s.tkRole === 'soldier');
    assert.ok(normalNpc, 'Phải có lính thường trực phe Tống');
    tongKim.onTkKill(fakeWorld, normalNpc, kimP);
    assert.equal((caoM.npcRespawns as any[]).length, respawnsBefore + 1, 'NPC thường trực chết vẫn phải tái sinh bình thường');
  } finally {
    tongKim.stopMatch(fakeWorld);
  }
});

test('Đứng quá 60s trong điểm tập trung Hậu doanh tự động đẩy ra ngoài điểm đáp (không đá về báo danh)', async () => {
  const { TK_CAMP_KICK_SEC, TK_MAP_LAYOUT, isInTkSafeCamp } = await import('@vltk/shared');
  const { tongKim } = await import('../apps/server/src/world/tongkim.js');

  assert.equal(TK_CAMP_KICK_SEC, 60);

  tongKim.stopMatch();
  const now = Date.now();
  const started = tongKim.startMatch({ mode: 1, battleMapId: TK_BATTLE_MAP_ID, signupSec: 1, durationSec: 600, marshalDelaySec: 300, endSec: 5, allowSolo: true });
  assert.equal(started.ok, true);

  const transfers: any[] = [];
  const notifies: string[] = [];
  const sims = new Map<string, any>();
  const fakeWorld: any = {
    now: now + 2_000,
    nextMonsterId: 1,
    meta: MAPS[TK_BATTLE_MAP_ID],
    grid: null,
    sims,
    add(sim: any) { sims.set(sim.id, sim); },
    removeSim(id: string) { sims.delete(id); },
    hooks: {
      notify(_sim: any, msg: string) { notifies.push(msg); },
      log() {},
      announce() {},
      progress() {},
      inventory() {},
      transfer(sim: any, mapId: number, x: number, y: number) { transfers.push({ id: sim.id, mapId, x, y }); },
    },
  };

  try {
    const a = new Actor();
    a.id = 'p-camp-idle';
    a.kind = 'player';
    a.name = 'CampIdle';
    a.level = 120;
    a.x = TK_MAP_LAYOUT.tong.spawn.x;
    a.y = TK_MAP_LAYOUT.tong.spawn.y;
    a.battleCamp = 'tong';
    const sim = makeSim(a.id, 'player', a, 'kim', 200);
    sim.charId = 'char-camp-idle';
    sim.money = 100_000;
    tongKim.registerPlayer(sim, 'tong');
    sims.set(sim.id, sim);

    // Khai chiến tại t = now + 15_000 (signupSec tối thiểu 10s)
    const fightAt = now + 15_000;
    fakeWorld.now = fightAt;
    tongKim.tickBattleWorld(fakeWorld, fightAt);
    // Sau 59s: vẫn ở trong doanh trại
    fakeWorld.now = fightAt + 59_000;
    tongKim.tickBattleWorld(fakeWorld, fightAt + 59_000);
    assert.equal(isInTkSafeCamp(TK_BATTLE_MAP_ID, sim.a.x, sim.a.y), true, 'Chưa đủ 60s vẫn ở trong doanh trại');
    assert.equal(transfers.length, 0);

    // Đủ 60s (t = fightAt + 60_000): tự động đẩy ra ngoài cổng, không transfer về 323
    fakeWorld.now = fightAt + 60_000;
    tongKim.tickBattleWorld(fakeWorld, fightAt + 60_000);
    assert.equal(transfers.length, 0, 'Không được chuyển về điểm báo danh 323');
    assert.equal(isInTkSafeCamp(TK_BATTLE_MAP_ID, sim.a.x, sim.a.y), false, 'Phải được đẩy ra khỏi vùng an toàn Hậu doanh');
    assert.equal(sim.a.pk, 1);
    assert.equal((tongKim.of('cao') as any).entries.get(sim.charId).inCamp, false);
    assert.ok(notifies.some(m => m.includes('60 giây') && m.includes('ngoài cổng')));
  } finally {
    tongKim.stopMatch(fakeWorld);
  }
});

test('Nguyên Soái mất >= 20% HP: cắt cử đúng 30% về bảo vệ + điều Nga Mi về buff Từ Hàng Phổ Độ (#93), cân bằng 70/70 & 30/30 hai phe', async () => {
  const { DEFAULT_BOT_SCENARIO, TK_MAP_LAYOUT, C2S, isoDistance } = await import('../packages/shared/src/index.js');
  const { TongKimBehavior } = await import('../tools/bots/runner/TongKimBehavior.js');
  const { TkCampDirector, isMarshalRusherSlot, isMarshalDefenseReserve } = await import('../tools/bots/runner/TkTactics.js');

  // 1. Cân bằng tuyệt đối giữa Tống (botIndex chẵn) và Kim (botIndex lẻ)
  let tongRush = 0, kimRush = 0, tongDef = 0, kimDef = 0;
  for (let i = 0; i < 20; i++) {
    if (i % 2 === 0) {
      if (isMarshalRusherSlot(i)) tongRush++;
      if (isMarshalDefenseReserve(i)) tongDef++;
    } else {
      if (isMarshalRusherSlot(i)) kimRush++;
      if (isMarshalDefenseReserve(i)) kimDef++;
    }
  }
  assert.equal(tongRush, 7, 'Phe Tống (10 bot chẵn) phải có đúng 70% (7/10) rusher');
  assert.equal(kimRush, 7, 'Phe Kim (10 bot lẻ) phải có đúng 70% (7/10) rusher');
  assert.equal(tongDef, 3, 'Phe Tống phải có đúng 30% (3/10) dự bị bảo vệ Soái');
  assert.equal(kimDef, 3, 'Phe Kim phải có đúng 30% (3/10) dự bị bảo vệ Soái');

  // 2. Khi Nguyên Soái Tống mất 22% HP (còn 78% <= 80%) trong lúc cả 2 Soái đều sống
  const director = new TkCampDirector();
  const now = 50_000;
  const bothAlive = { matchId: 77, mode: 1, marshalSpawned: true, tongMarshalAlive: true, kimMarshalAlive: true };
  // Trước khi báo mất 20% -> chưa ai phải về
  assert.equal(director.resolveMarshalEndgame(378, 'tong', bothAlive, 0, TK_MAP_LAYOUT.tong.marshal, now, 'shaolin'), 'none');

  director.reportOwnMarshalHp(378, 'tong', 0.78, now);
  let defenders = 0;
  for (let i = 0; i < 20; i += 2) {
    if (director.resolveMarshalEndgame(378, 'tong', bothAlive, i, TK_MAP_LAYOUT.tong.marshal, now, 'shaolin') === 'support_hurt_marshal') {
      defenders++;
    }
  }
  assert.equal(defenders, 3, 'Đúng 30% (3/10) bot thường phe Tống về bảo vệ khi Soái mất >= 20% máu');
  // Nga Mi dù ở slot ngoài 30% (vd index 18 -> 9 % 10 >= 3) vẫn được điều về buff máu cho Soái
  assert.equal(director.resolveMarshalEndgame(378, 'tong', bothAlive, 18, TK_MAP_LAYOUT.tong.marshal, now, 'emei'), 'support_hurt_marshal');

  // 3. Bot Nga Mi chạy về gần Nguyên Soái và chủ động cast Từ Hàng Phổ Độ (#93) lên Nguyên Soái
  const moves: { x: number; y: number }[] = [];
  const casts: { skill: number; targetId?: string }[] = [];
  const emeiMe: any = { id: 'emei-1', x: 9000, y: 5500, hp: 4000, maxHp: 4000, mp: 2000, maxMp: 2000, battleCamp: 'tong', faction: 'emei', states: [] };
  const rawActors = new Map<string, any>([['tong-marshal', { battleCamp: 'tong', maxHp: 5_000_000 }]]);
  let actorList: any[] = [];
  const emeiBot: any = {
    name: 'emei-1',
    mapId: 378,
    bag: [{ uid: 'p1', def: 'potion-0-5', qty: 10 }],
    money: 100000,
    levels: { 93: 20, 328: 20 },
    stats: { faction: 'emei', series: 'thuy' },
    autoSettings: { autoBuff: false },
    tkState: { ...bothAlive, phase: 'fighting', battleMapId: 378, tongCount: 10, kimCount: 10, me: { camp: 'tong', inCamp: false, gateWaitSec: 0 } },
    room: { state: { actors: rawActors } },
    host: { drops: () => [], aura: () => {} },
    me: () => emeiMe,
    actors: () => actorList,
    rand: () => 0.5,
    send: (type: string, payload: any) => { if (type === C2S.move) moves.push(payload); },
    prepareCombat: () => false,
    attacks: () => [328],
    range: () => 360,
    ready: () => true,
    usable: () => true,
    levelOf: (id: number) => (id === 93 || id === 328 ? 20 : 0),
    cast: (skill: number, targetId?: string) => { casts.push({ skill, targetId }); },
    reviveIfDead: () => {},
  };
  const sc = { ...DEFAULT_BOT_SCENARIO, tongkim: { ...DEFAULT_BOT_SCENARIO.tongkim!, tactic: 'tactical' as const } };
  const emeiBeh = new TongKimBehavior(emeiBot, sc, 18, director);

  // Khi đang ở xa (9000, 5500) -> chạy về sát Nguyên Soái Tống
  emeiBeh.update(now + 100);
  assert.ok(moves.length >= 1 && isoDistance(moves.at(-1)!.x, moves.at(-1)!.y, TK_MAP_LAYOUT.tong.marshal.x, TK_MAP_LAYOUT.tong.marshal.y) < 300, 'Nga Mi phải chạy về sát Nguyên Soái nhà');

  // Khi đã áp sát trong tầm 380px -> cast Từ Hàng Phổ Độ (#93) lên Nguyên Soái
  emeiMe.x = TK_MAP_LAYOUT.tong.marshal.x + 120;
  emeiMe.y = TK_MAP_LAYOUT.tong.marshal.y;
  actorList = [{ id: 'tong-marshal', isSelf: false, x: TK_MAP_LAYOUT.tong.marshal.x, y: TK_MAP_LAYOUT.tong.marshal.y, state: { hp: 3_900_000, maxHp: 5_000_000, kind: 'monster', boss: 2 } }];
  emeiBeh.update(now + 1000);
  assert.deepEqual(casts.at(-1), { skill: 93, targetId: 'tong-marshal' }, 'Nga Mi phải cast Từ Hàng Phổ Độ (#93) lên Nguyên Soái đang mất máu');
});

test('Điểm báo danh 323 & Điểm tập trung Hậu doanh 2 phe: rải ngẫu nhiên quanh tâm để tránh trùng vị trí', async () => {
  const { scatterTkPoint } = await import('../apps/server/src/world/tongkim.js');
  const { TK_SIGNUP_ENTRY, isoDistance } = await import('../packages/shared/src/index.js');

  const center = TK_SIGNUP_ENTRY.tong;
  const pts = new Set<string>();
  for (let i = 0; i < 20; i++) {
    const p = scatterTkPoint(center, 60, 240);
    const d = isoDistance(center.x, center.y, p.x, p.y);
    assert.ok(d >= 55 && d <= 250, `Điểm rải (${p.x},${p.y}) phải nằm trong bán kính 60..240px quanh tâm (thực tế ${d.toFixed(1)})`);
    pts.add(`${p.x},${p.y}`);
  }
  assert.ok(pts.size >= 15, '20 lần rải phải tạo nhiều tọa độ khác nhau, không đứng chồng 1 điểm');
});

test('Chế độ Phá Trụ (Mode 3): thông số dùng chung, scale HP, hồi sinh tăng dần & map 378 walkable', async () => {
  const {
    TK_MODE_NAMES,
    TK_SIEGE,
    TK_MAPS,
    tkTowerHpScale,
    tkRespawnDelayMs,
    tkTowerSkillForElement,
    tkTowerSpriteFor,
  } = await import('../packages/shared/src/index.js');

  assert.equal(TK_MODE_NAMES[3], 'Phá Trụ');
  assert.equal(TK_SIEGE.towerRange, 750, 'Tầm bắn trụ phải > 600px (chiêu xa nhất) để chống góc lag');
  assert.deepEqual(TK_SIEGE.towerBaseHp, { outer: 5_000_000, guard: 5_000_000, nexus: 5_000_000 });
  assert.equal(TK_SIEGE.towerLevel, 150);
  assert.equal(TK_SIEGE.towerDamagePercent, 200);
  assert.equal(TK_SIEGE.towerAttackSpeed, 240);
  assert.equal(TK_SIEGE.towerAttackMs, 357);
  assert.equal(TK_SIEGE.towerMaxMultiTargets, 1);
  assert.equal(tkTowerHpScale(10), 1);
  assert.ok(tkTowerHpScale(50) > 3, 'Sĩ số đông phải nhân HP trụ lên');
  assert.equal(tkRespawnDelayMs(3, 1), 30_000);
  assert.equal(tkRespawnDelayMs(3, 2), 60_000);
  assert.equal(tkRespawnDelayMs(3, 3), 90_000);
  assert.equal(tkRespawnDelayMs(3, 5), 90_000);
  assert.equal(tkRespawnDelayMs(3, 1, [15, 40]), 15_000);
  assert.equal(tkRespawnDelayMs(3, 2, [15, 40]), 40_000);
  assert.equal(tkRespawnDelayMs(1, 3), 5000);

  assert.equal(tkTowerSpriteFor('tong', 'nexus', 'hoa'), 'enemy190');
  assert.equal(tkTowerSpriteFor('kim', 'nexus', 'hoa'), 'enemy191');
  assert.equal(tkTowerSpriteFor('tong', 'outer', 'hoa'), 'enemy227');
  assert.equal(tkTowerSkillForElement('hoa'), 362);

  const cfg378 = TK_MAPS[378];
  assert.equal(cfg378.tong.siege?.towers.length, 6);
  assert.equal(cfg378.kim.siege?.towers.length, 6);
  assert.ok(cfg378.tong.siege?.lanes.top.length && cfg378.tong.siege?.lanes.mid.length && cfg378.tong.siege?.lanes.bot.length);
});

test('Chế độ Phá Trụ (Mode 3): Backdoor Protection, DPS Cap, cấm hồi máu, tách sát thương Lính/Người & Call for Help', async () => {
  const { TK_BATTLE_MAP_ID, TK_SIEGE, MAPS } = await import('../packages/shared/src/index.js');
  const { applyHit, heal, towerHitDamage } = await import('../apps/server/src/world/systems/combat.js');
  const { updateMonster } = await import('../apps/server/src/world/ai/monster.js');
  const { makeSim } = await import('../apps/server/src/world/entity.js');
  const { Actor } = await import('../apps/server/src/net/schema.js');

  const sims = new Map<string, any>();
  const events: any[] = [];
  const w: any = {
    now: 10_000,
    sims,
    events,
    meta: MAPS[TK_BATTLE_MAP_ID],
    rules: {},
    random: () => 0.5,
    engine: {
      ready: () => true,
      cancel: () => {},
      onDeath: () => {},
      cast: (caster: any, skillId: number, target: any) => {
        events.push({ t: 'engineCast', id: caster.id, skill: skillId, targetId: target?.id });
        applyHit(w, caster, target, { dmg: 1, crit: false, skill: skillId });
      },
    },
    hooks: { notify: () => {}, announce: () => {}, inventory: () => {}, log: () => {}, transfer: () => {} },
  };

  const makeActorSim = (id: string, kind: 'player' | 'monster', camp: 'tong' | 'kim', x: number, y: number, maxHp: number) => {
    const a = new Actor();
    a.kind = kind;
    a.name = id;
    a.battleCamp = camp;
    a.x = x;
    a.y = y;
    a.hp = maxHp;
    a.maxHp = maxHp;
    a.pk = 1;
    const s = makeSim(id, kind, a, 'hoa', kind === 'monster' ? 0 : 200);
    s.combat = { level: 100, series: 'hoa', ar: 500, def: 100, lifeMax: maxHp, manaMax: 5000, attackSpeed: 0, castSpeed: 0, runSpeed: 1, resist: { phys: 0, cold: 0, fire: 0, light: 0, poison: 0 }, resistMax: { phys: 75, cold: 75, fire: 75, light: 75, poison: 75 }, bag: {} } as any;
    sims.set(id, s);
    return s;
  };

  const tower = makeActorSim('kim-mid', 'monster', 'kim', 11000, 4800, 3_000_000);
  tower.tkCamp = 'kim';
  tower.tkTowerId = 'kim-mid';
  tower.tkTowerTier = 'outer';
  tower.tkTowerInvuln = false;
  tower.def = { id: 9201, name: 'Kim Trụ Giữa', sprite: 'enemy227', level: 100, element: 'hoa', hp: 3_000_000, damage: [1000, 1200], resist: 0, speed: 0, vision: 750, leash: 0, attackCooldown: 1.2, skills: [[362, 20]], scale: 1, expOverride: 0 };

  const player = makeActorSim('p-tong', 'player', 'tong', 10700, 4800, 10_000);
  const allyKim = makeActorSim('p-kim', 'player', 'kim', 10850, 4800, 10_000);

  // 1. Cấm hồi máu cho trụ
  tower.hp = 2_000_000;
  heal(w, tower, 500_000);
  assert.equal(tower.hp, 2_000_000, 'Trụ không được nhận hồi máu');

  // 2. Bất tử khi tkTowerInvuln = true
  tower.tkTowerInvuln = true;
  applyHit(w, player, tower, { dmg: 100_000, crit: false, skill: 1 });
  assert.equal(tower.hp, 2_000_000, 'Trụ đang bất tử không được mất máu');
  tower.tkTowerInvuln = false;

  // 3. Backdoor Protection + DPS Cap 1.5%/s khi không có lính địch trong tầm
  applyHit(w, player, tower, { dmg: 1_000_000, crit: false, skill: 1 });
  const expectedBackdoorCap = Math.floor(3_000_000 * TK_SIEGE.towerDpsCapPct.backdoor); // 45,000
  assert.equal(2_000_000 - tower.hp, expectedBackdoorCap, 'Không có lính -> bị giới hạn trần DPS Backdoor 1.5%/s');

  // 4. Có lính địch trong tầm -> DPS Cap nâng lên 5%/s (150,000)
  w.now += 1100;
  const minion = makeActorSim('m-tong', 'monster', 'tong', 10800, 4800, 60_000);
  minion.tkCamp = 'tong';
  minion.tkMinionType = 'melee';
  applyHit(w, player, tower, { dmg: 1_000_000, crit: false, skill: 1 });
  assert.equal(2_000_000 - expectedBackdoorCap - tower.hp, Math.floor(3_000_000 * TK_SIEGE.towerDpsCapPct.withMinion), 'Có lính -> trần DPS là 5%/s');

  // 5. Tách sát thương trụ lên lính (đơn mục tiêu cố định 2%–5% maxHP) vs lên người chơi (không còn % maxHP)
  assert.equal(towerHitDamage(w, tower, minion), Math.floor(60_000 * 0.04), 'Lính cận chiến chịu 4% maxHP');
  const minion2 = makeActorSim('m-tong-2', 'monster', 'tong', 10820, 4800, 60_000);
  minion2.tkCamp = 'tong';
  minion2.tkMinionType = 'ranged';
  assert.equal(towerHitDamage(w, tower, minion2), Math.floor(60_000 * 0.05), 'Lính tầm xa chịu 5% maxHP');
  minion2.tkMinionType = 'siege';
  assert.equal(towerHitDamage(w, tower, minion2), Math.floor(60_000 * 0.03), 'Phó tướng chịu 3% maxHP');
  minion2.tkMinionType = 'super';
  assert.equal(towerHitDamage(w, tower, minion2), Math.floor(60_000 * 0.02), 'Lính siêu cấp chịu 2% maxHP');
  // Trụ đang khóa minion -> con lính thứ 2 dính AoE không bị sát thương chùm
  tower.a.tkTarget = minion.id;
  w.now += 1000;
  applyHit(w, tower, minion2, { dmg: 1, crit: false, skill: 362 });
  assert.equal(minion2.hp, 60_000, 'AoE 90/150 của trụ không được gây sát thương chùm lên lính không bị khóa');
  assert.equal(towerHitDamage(w, tower, player), 0, 'Trụ không còn gây sát thương % maxHP lên người chơi');

  // 5b. Đòn trụ lên người chơi là sát thương chiêu thức bình thường (khiên nội lực hấp thụ như thường), và Lính giảm 50% dmg từ người chơi
  player.hp = 10_000;
  player.dead = false;
  player.shieldHp = 5000;
  player.combat.bag = { manashield_p: 80 };
  tower.tkTowerHitMap?.clear();
  w.now += 1000;
  const hpBeforeNormalHit = player.hp;
  applyHit(w, tower, player, { dmg: 1200, crit: false, skill: 362 });
  assert.equal(hpBeforeNormalHit - player.hp, 0, 'Đòn trụ 1200 phải bị khiên nội lực 5000 hấp thụ hoàn toàn');
  assert.equal(player.shieldHp, 3800, 'Khiên nội lực phải trừ đúng 1200 sát thương');
  player.hp = 10_000;
  player.dead = false;
  player.shieldHp = 0;
  player.combat.bag = {};

  const minionHpBefore = minion.hp;
  applyHit(w, player, minion, { dmg: 1000, crit: false, skill: 1 });
  assert.equal(minionHpBefore - minion.hp, 500, 'Lính đẩy đường giảm 50% sát thương nhận từ người chơi');

  // 6. Call for Help + chiêu cố định 90/150 (TK_TOWER_SKILLS) + không còn Sóng Xung Chấn mốc 75% HP
  applyHit(w, player, allyKim, { dmg: 100, crit: false, skill: 1 });
  tower.nextAttack = 0;
  w.now += 1000;
  updateMonster(w, tower, 0.05);
  assert.equal(tower.a.tkTarget, player.id, 'Call for Help phải khiến trụ khóa ngay kẻ đánh đồng minh');
  assert.ok(events.some(e => e.t === 'engineCast' && e.id === tower.id && [362, 1076, 365, 1078, 375, 1081].includes(e.skill)), 'Trụ phải dùng chiêu 90/150 nội công cố định qua SkillEngine');

  // Kiểm tra không còn Sóng Xung Chấn mốc 75% HP trụ
  player.hp = 10_000;
  player.dead = false;
  tower.tkTowerPulseStage = 0;
  tower.hp = 2_260_000; // > 75%
  w.now += 1100;
  applyHit(w, player, tower, { dmg: 50_000, crit: false, skill: 1 });
  assert.equal(player.hp, 10_000, 'Không còn Sóng Xung Chấn gây 40% maxHP khi trụ tụt mốc 75% HP');
  assert.ok((player.effects?.stunUntil ?? 0) <= w.now, 'Không còn gây choáng 1.5s từ Sóng Xung Chấn');
});

test('Toàn bộ skill bẫy Đường Môn (gồm 90 #351/#352 và 150 #1110/#1113) không gây phản đòn hoặc phản độc', async () => {
  const { TK_BATTLE_MAP_ID, MAPS, isTangmenTrapSkill } = await import('../packages/shared/src/index.js');
  const { applyHit } = await import('../apps/server/src/world/systems/combat.js');
  const { makeSim } = await import('../apps/server/src/world/entity.js');
  const { Actor } = await import('../apps/server/src/net/schema.js');

  for (const id of [303, 304, 343, 344, 345, 346, 347, 348, 349, 350, 351, 352, 1110, 1113]) {
    assert.equal(isTangmenTrapSkill(id), true, `Skill bẫy #${id} phải được nhận diện`);
  }
  assert.equal(isTangmenTrapSkill(249), false);

  const sims = new Map<string, any>();
  const w: any = {
    now: 1000, sims, events: [], meta: MAPS[TK_BATTLE_MAP_ID], rules: {},
    random: () => 0.5,
    engine: { cancel: () => {}, onDeath: () => {} },
    hooks: { notify: () => {}, announce: () => {}, inventory: () => {}, log: () => {}, transfer: () => {} },
  };
  const makeP = (id: string, camp: 'tong' | 'kim', bag: Record<string, number>) => {
    const a = new Actor();
    a.kind = 'player'; a.name = id; a.battleCamp = camp; a.x = 5000; a.y = 5000; a.hp = 10_000; a.maxHp = 10_000; a.pk = 1;
    const s = makeSim(id, 'player', a, 'moc', 200);
    s.combat = { level: 150, series: 'moc', ar: 500, def: 100, lifeMax: 10_000, manaMax: 5000, attackSpeed: 0, castSpeed: 0, runSpeed: 1, resist: { phys: 0, cold: 0, fire: 0, light: 0, poison: 0 }, resistMax: { phys: 75, cold: 75, fire: 75, light: 75, poison: 75 }, bag } as any;
    sims.set(id, s);
    return s;
  };
  const trapper = makeP('tm', 'tong', {});
  const tank = makeP('sl', 'kim', { meleedamagereturn_p: 80, rangedamagereturn_p: 80, poisondamagereturn_p: 80 });

  for (const trapSkill of [343, 344, 303, 304, 351, 352, 1110, 1113]) {
    applyHit(w, trapper, tank, { dmg: 1000, crit: false, skill: trapSkill });
    applyHit(w, trapper, tank, { dmg: 500, crit: false, dot: true, skill: trapSkill });
  }
  assert.equal(trapper.hp, 10_000, 'Người đặt bẫy Đường Môn không bị phản đòn trực tiếp hoặc phản độc');
});

test('Chế độ Phá Trụ (Mode 3): Bot chia 3 đường, chờ lính ngoài tầm trụ & lùi ra khi bị tkTarget', async () => {
  const { TongKimBehavior } = await import('../tools/bots/runner/TongKimBehavior.js');
  const { DEFAULT_BOT_SCENARIO, TK_BATTLE_MAP_ID, TK_MAPS } = await import('../packages/shared/src/index.js');

  const moves: { x: number; y: number }[] = [];
  const casts: { skill: number; targetId?: string }[] = [];
  const kimOuter = TK_MAPS[TK_BATTLE_MAP_ID].kim.siege!.towers.find(t => t.lane === 'mid')!;
  const me: any = { x: kimOuter.x - 650, y: kimOuter.y, hp: 10000, maxHp: 10000, mp: 5000, maxMp: 5000, battleCamp: 'tong', kind: 'player', pk: 1 };
  const bot: any = {
    name: 'bot-1',
    mapId: TK_BATTLE_MAP_ID,
    bag: [],
    learned: [],
    autoSettings: { autoBuff: false },
    stats: { faction: 'gaibang' },
    tkState: {
      matchId: 1, battleMapId: TK_BATTLE_MAP_ID, mode: 3, phase: 'fighting', remainSec: 600,
      tongCount: 1, kimCount: 1, tongScore: 0, kimScore: 0, marshalSpawned: false, tongMarshalAlive: false, kimMarshalAlive: false,
      me: { camp: 'tong', points: 0, rank: 1, kills: 0, deaths: 0, npcKills: 0, streak: 0, maxStreak: 0, accum: 0, inCamp: false, campRemainSec: 0, gateWaitSec: 0 },
      towers: TK_MAPS[TK_BATTLE_MAP_ID].tong.siege!.towers.map(t => ({ ...t, camp: 'tong', hp: 3_000_000, maxHp: 3_000_000, alive: true, invuln: t.tier !== 'outer' })),
      top10: [],
    },
    self: () => ({ id: 'bot-1', isSelf: true, x: me.x, y: me.y, state: me }),
    me: () => me,
    actors: () => [
      { id: 'bot-1', isSelf: true, x: me.x, y: me.y, state: me },
      { id: kimOuter.id, isSelf: false, x: kimOuter.x, y: kimOuter.y, state: { hp: 3_000_000, maxHp: 3_000_000, kind: 'monster', battleCamp: 'kim', tkTower: 1, tkInvuln: false, tkTarget: 'bot-1' } },
    ],
    send: (_op: number, msg: any) => { if (msg?.x !== undefined) moves.push(msg); },
    prepareCombat: () => false,
    attacks: () => [357],
    range: () => 400,
    ready: () => true,
    cast: (skill: number, targetId?: string) => { casts.push({ skill, targetId }); },
    reviveIfDead: () => {},
  };

  // Đầy máu dù bị tkTarget vẫn chủ động đánh trụ, chỉ lùi khi máu xuống < 45%
  const beh = new TongKimBehavior(bot, { ...DEFAULT_BOT_SCENARIO, tongkim: { ...DEFAULT_BOT_SCENARIO.tongkim!, tactic: 'tactical' } }, 2);
  beh.update(10_000);
  assert.equal(casts.length, 1, 'Còn đầy máu bot phải chủ động công trụ ngay không chờ lính');
  assert.equal(casts[0].targetId, kimOuter.id);

  me.hp = 3000; // < 45% của 10000
  beh.update(10_500);
  assert.equal(casts.length, 1, 'Khi bị trụ khóa và máu < 45%, bot phải ngừng đánh và lùi ra');
  assert.ok(moves.length === 1, 'Bot phải gửi lệnh lùi về phía nhà mình khi bị trụ khóa lúc máu thấp');

  // Tiến một chiều dọc waypoint: botIndex=2 -> mid lane; qua wps[1] phải tiến tới wps[2] chứ không quay ngược về wps[1]
  const midWps = TK_MAPS[TK_BATTLE_MAP_ID].tong.siege!.lanes.mid;
  let actorList: any[] = [];
  const moves2: { x: number; y: number }[] = [];
  const casts2: { skill: number; targetId?: string }[] = [];
  const me2: any = { x: midWps[1].x, y: midWps[1].y, hp: 10000, maxHp: 10000, mp: 5000, maxMp: 5000, battleCamp: 'tong', kind: 'player', pk: 1 };
  const bot2: any = {
    ...bot,
    name: 'bot-2',
    self: () => ({ id: 'bot-2', isSelf: true, x: me2.x, y: me2.y, state: me2 }),
    me: () => me2,
    actors: () => [{ id: 'bot-2', isSelf: true, x: me2.x, y: me2.y, state: me2 }, ...actorList],
    send: (_op: number, msg: any) => { if (msg?.x !== undefined) moves2.push(msg); },
    cast: (skill: number, targetId?: string) => { casts2.push({ skill, targetId }); },
  };
  const beh2 = new TongKimBehavior(bot2, { ...DEFAULT_BOT_SCENARIO, tongkim: { ...DEFAULT_BOT_SCENARIO.tongkim!, tactic: 'tactical' } }, 2);
  beh2.update(10_000);
  const m1 = moves2.at(-1)!;
  assert.ok(Math.hypot(m1.x - midWps[2].x, m1.y - midWps[2].y) < 100, 'Qua Trụ Đường phe mình phải tiến tới điểm giữa đường wps[2]');

  // Bước ra khỏi wps[1] > 300px -> tuyệt đối không quay ngược về wps[1]
  me2.x = midWps[1].x + 350;
  me2.y = midWps[1].y - 170;
  beh2.update(11_500);
  const m2 = moves2.at(-1)!;
  assert.ok(Math.hypot(m2.x - midWps[2].x, m2.y - midWps[2].y) < 100, 'Sau khi rời Trụ Đường phe mình không được quay ngược lại trụ mình');

  // Cách trụ địch 1000px (ngoài scanRadius 850 nhưng trong 1200px) và không có lính -> vẫn phát hiện và công trụ ngay
  me2.x = kimOuter.x - 1000;
  me2.y = kimOuter.y;
  actorList = [
    { id: kimOuter.id, isSelf: false, x: kimOuter.x, y: kimOuter.y, state: { hp: 3_000_000, maxHp: 3_000_000, kind: 'monster', battleCamp: 'kim', tkTower: 1, tkInvuln: false } },
  ];
  beh2.update(13_000);
  assert.equal(casts2.at(-1)?.targetId, kimOuter.id, 'Không cần lính tank, bot vẫn chủ động công trụ địch mở trong tầm 1200px');
});

test('Chế độ Phá Trụ (Mode 3): Lính đẩy đường chỉ nhắm Trụ mở, bỏ qua lính & người chơi/bot địch', async () => {
  const { TK_BATTLE_MAP_ID, MAPS } = await import('../packages/shared/src/index.js');
  const { updateMonster } = await import('../apps/server/src/world/ai/monster.js');
  const { makeSim } = await import('../apps/server/src/world/entity.js');
  const { Actor } = await import('../apps/server/src/net/schema.js');

  const sims = new Map<string, any>();
  const castedTargets: string[] = [];
  const w: any = {
    now: 20_000,
    sims,
    events: [],
    meta: MAPS[TK_BATTLE_MAP_ID],
    rules: {},
    random: () => 0.5,
    engine: {
      ready: () => true,
      check: () => ({ ok: true }),
      cancel: () => {},
      onDeath: () => {},
      cast: (_caster: any, _skillId: number, target: any) => { castedTargets.push(target?.id ?? ''); },
    },
    hooks: { notify: () => {}, announce: () => {}, inventory: () => {}, log: () => {}, transfer: () => {} },
  };

  const spawnActor = (id: string, kind: 'player' | 'monster', camp: 'tong' | 'kim', x: number, y: number) => {
    const a = new Actor();
    a.kind = kind;
    a.name = id;
    a.battleCamp = camp;
    a.x = x;
    a.y = y;
    a.hp = 100_000;
    a.maxHp = 100_000;
    a.pk = 1;
    const s = makeSim(id, kind, a, 'hoa', 160);
    s.combat = { level: 90, series: 'hoa', ar: 500, def: 100, lifeMax: 100_000, manaMax: 1000, attackSpeed: 0, castSpeed: 0, runSpeed: 1, resist: { phys: 0, cold: 0, fire: 0, light: 0, poison: 0 }, resistMax: { phys: 75, cold: 75, fire: 75, light: 75, poison: 75 }, bag: {} } as any;
    sims.set(id, s);
    return s;
  };

  const minion = spawnActor('tong-minion', 'monster', 'tong', 10000, 5000);
  minion.tkCamp = 'tong';
  minion.tkMinionType = 'melee';
  minion.tkWaypoints = [{ x: 10000, y: 5000 }, { x: 10300, y: 5000 }];
  minion.tkWaypointIdx = 1;
  minion.skills.set(1, 1);
  minion.def = { id: 9210, name: 'Lính Tống', sprite: 'enemy001', level: 85, element: 'hoa', hp: 100_000, damage: [100, 120], resist: 0, speed: 160, vision: 600, leash: 0, attackCooldown: 1, skills: [[1, 1]], scale: 1, expOverride: 0 };

  const enemyPlayer = spawnActor('kim-player', 'player', 'kim', 10050, 5000);
  const enemyMinion = spawnActor('kim-minion', 'monster', 'kim', 10120, 5000);
  enemyMinion.tkCamp = 'kim';
  enemyMinion.tkMinionType = 'melee';
  const enemyTower = spawnActor('kim-tower', 'monster', 'kim', 10200, 5000);
  enemyTower.tkCamp = 'kim';
  enemyTower.tkTowerTier = 'outer';
  enemyTower.tkTowerInvuln = false;

  updateMonster(w, minion, 0.05);
  assert.equal(minion.target, enemyTower.id, 'Dù người chơi và lính địch đứng gần hơn, lính vẫn chỉ nhắm Trụ mở');

  enemyTower.a.hp = 0;
  enemyTower.dead = true;
  minion.target = null;
  updateMonster(w, minion, 0.05);
  assert.equal(minion.target, null, 'Khi không có trụ mở trong tầm, lính bỏ qua lính & người chơi/bot địch để tiếp tục hành quân');
});

test('Chế độ Phá Trụ (Mode 3): Bot tách quân bỏ địch công trụ khi áp đảo cục bộ (10 vs 3)', async () => {
  const { TK_BATTLE_MAP_ID, TK_MAPS, DEFAULT_BOT_SCENARIO } = await import('../packages/shared/src/index.js');
  const { TongKimBehavior } = await import('../tools/bots/runner/TongKimBehavior.js');

  const kimOuter = TK_MAPS[TK_BATTLE_MAP_ID].kim.siege!.towers.find(t => t.tier === 'outer' && t.lane === 'mid')!;
  const me: any = { x: kimOuter.x - 420, y: kimOuter.y, hp: 10000, maxHp: 10000, mp: 5000, maxMp: 5000, battleCamp: 'tong', kind: 'player', pk: 1 };

  const allies = Array.from({ length: 9 }, (_, i) => ({
    id: `ally-${i}`, isSelf: false, x: kimOuter.x - 450 + i * 10, y: kimOuter.y + 10,
    state: { hp: 10000, maxHp: 10000, kind: 'player', battleCamp: 'tong' },
  }));
  const enemies = Array.from({ length: 3 }, (_, i) => ({
    id: `enemy-${i}`, isSelf: false, x: kimOuter.x - 360 + i * 15, y: kimOuter.y,
    state: { hp: 10000, maxHp: 10000, kind: 'player', battleCamp: 'kim' },
  }));
  const towerActor = {
    id: kimOuter.id, isSelf: false, x: kimOuter.x, y: kimOuter.y,
    state: { hp: 3_000_000, maxHp: 3_000_000, kind: 'monster', battleCamp: 'kim', tkTower: 1, tkInvuln: false },
  };

  const makeBot = (botIndex: number) => {
    const casts: { skill: number; targetId?: string }[] = [];
    const bot: any = {
      name: `bot-${botIndex}`,
      mapId: TK_BATTLE_MAP_ID,
      bag: [],
      learned: [],
      autoSettings: { autoBuff: false },
      stats: { faction: 'gaibang' },
      tkState: {
        matchId: 1, battleMapId: TK_BATTLE_MAP_ID, mode: 3, phase: 'fighting', remainSec: 600,
        tongCount: 10, kimCount: 3, tongScore: 0, kimScore: 0, marshalSpawned: false, tongMarshalAlive: false, kimMarshalAlive: false,
        me: { camp: 'tong', points: 0, rank: 1, kills: 0, deaths: 0, npcKills: 0, streak: 0, maxStreak: 0, accum: 0, inCamp: false, campRemainSec: 0, gateWaitSec: 0 },
        towers: TK_MAPS[TK_BATTLE_MAP_ID].tong.siege!.towers.map(t => ({ ...t, camp: 'tong', hp: 3_000_000, maxHp: 3_000_000, alive: true, invuln: t.tier !== 'outer' })),
        top10: [],
      },
      self: () => ({ id: `bot-${botIndex}`, isSelf: true, x: me.x, y: me.y, state: me }),
      me: () => me,
      actors: () => [{ id: `bot-${botIndex}`, isSelf: true, x: me.x, y: me.y, state: me }, ...allies, ...enemies, towerActor],
      send: () => {},
      prepareCombat: () => false,
      attacks: () => [357],
      range: () => 400,
      ready: () => true,
      cast: (skill: number, targetId?: string) => { casts.push({ skill, targetId }); },
      reviveIfDead: () => {},
    };
    const beh = new TongKimBehavior(bot, { ...DEFAULT_BOT_SCENARIO, tongkim: { ...DEFAULT_BOT_SCENARIO.tongkim!, tactic: 'tactical' } }, botIndex);
    beh.update(10_000);
    return casts;
  };

  // botIndex = 1 (% 3 !== 0): nhóm công trụ -> bỏ địch lao thẳng vào trụ
  const siegeCasts = makeBot(1);
  assert.equal(siegeCasts[0]?.targetId, kimOuter.id, 'Nhóm công trụ (2/3 quân) phải bỏ qua địch để đánh thẳng Trụ khi áp đảo cục bộ');

  // botIndex = 3 (% 3 === 0): nhóm chặn địch -> giữ chân bot địch
  const holdCasts = makeBot(3);
  assert.ok(holdCasts[0]?.targetId?.startsWith('enemy-'), 'Nhóm chặn địch (1/3 quân) phải giữ chân bot địch trong lúc đồng đội phá trụ');
});

test('Chế độ Phá Trụ (Mode 3): Sát thương trụ bằng 2x Boss Đại Hoàng Kim, máu 5 triệu & tốc độ đánh 240', async () => {
  const { TK_BATTLE_MAP_ID, TK_SIEGE, MAPS, monsterDamage, SkillEngine, tkTowerDamageScale } = await import('../packages/shared/src/index.js');
  const { applyHit } = await import('../apps/server/src/world/systems/combat.js');
  const { refreshMonsterCombat } = await import('../apps/server/src/world/systems/effects.js');
  const { makeSim } = await import('../apps/server/src/world/entity.js');
  const { Actor } = await import('../apps/server/src/net/schema.js');
  const { tongKim } = await import('../apps/server/src/world/tongkim.js');

  for (const alive of [6, 5, 4, 3, 1]) {
    assert.equal(tkTowerDamageScale(alive), 0, `tkTowerDamageScale(${alive}) phải bằng 0 (bỏ % maxHP)`);
  }

  // Kiểm chứng spawnSiegeTowers tạo trụ 5 triệu HP, cấp 150, damagePercent 200, attackCycleMs 357
  const addedTowers: any[] = [];
  const fakeWorld: any = {
    grid: null,
    nextMonsterId: 1,
    sims: new Map(),
    add: (s: any) => { addedTowers.push(s); fakeWorld.sims.set(s.id, s); },
  };
  const caoM = tongKim.of('cao') as any;
  const prevMode = caoM.mode;
  const prevBattleMapId = caoM.currentBattleMapId;
  const prevTowers = new Map(caoM.siegeTowers);
  try {
    caoM.mode = 3;
    caoM.currentBattleMapId = TK_BATTLE_MAP_ID;
    caoM.spawnSiegeTowers(fakeWorld);
    assert.equal(addedTowers.length, 12);
    for (const tw of addedTowers) {
      assert.equal(tw.a.maxHp, 5_000_000, `${tw.a.name} phải có 5.000.000 HP`);
      assert.equal(tw.def.level, 150);
      assert.equal(tw.def.damagePercent, 200);
      assert.equal(tw.def.attackCycleMs, 357);
      assert.equal(tw.combat.outgoingDamageMultiplier, 2);
    }
  } finally {
    caoM.mode = prevMode;
    caoM.currentBattleMapId = prevBattleMapId;
    caoM.siegeTowers = prevTowers;
  }

  // Kiểm chứng sát thương trụ qua SkillEngine bằng đúng 2x Boss Đại Hoàng Kim (damagePercent 200 vs 100)
  const runSkillHit = (damagePercent: number) => {
    const hits: number[] = [];
    let now = 10_000;
    let atkSim: any;
    let defSim: any;
    const engine = new SkillEngine({
      now: () => now,
      random: () => 0.5,
      get: (id: string) => id === 'atk' ? atkSim : id === 'def' ? defSim : undefined,
      combatants: () => [atkSim, defSim],
      hostile: () => true,
      stats: (c: any) => c.combat,
      damage: (_a, _t, hit) => { hits.push(hit.dmg); },
      heal: () => {},
      addState: () => {},
      removeState: () => {},
      emit: () => {},
      onSpChanged: () => {},
    });
    const atkActor = new Actor();
    atkActor.kind = 'monster';
    atkActor.level = 150;
    atkActor.boss = 2;
    atkActor.x = 10000;
    atkActor.y = 5000;
    atkSim = makeSim('atk', 'monster', atkActor, 'hoa', 0);
    atkSim.def = {
      id: 9201, name: 'Test', sprite: 'enemy227', level: 150, element: 'hoa',
      hp: 5_000_000, damage: monsterDamage(150), damagePercent, resist: 0.25,
      speed: 0, vision: 750, leash: 0, attackCooldown: 0.357, attackCycleMs: 357,
      skills: [[362, 20]], scale: 1, boss: 2,
    };
    atkSim.skills.set(362, 20);
    refreshMonsterCombat(atkSim);

    const defActor = new Actor();
    defActor.kind = 'player';
    defActor.x = 10120;
    defActor.y = 5000;
    defActor.hp = 100_000;
    defActor.maxHp = 100_000;
    defSim = makeSim('def', 'player', defActor, 'tho', 200);
    defSim.combat = {
      level: 150, series: 'tho', ar: 500, def: 100, lifeMax: 100_000, manaMax: 5000,
      attackSpeed: 0, castSpeed: 0, runSpeed: 1,
      resist: { phys: 0, cold: 0, fire: 0, light: 0, poison: 0 },
      resistMax: { phys: 75, cold: 75, fire: 75, light: 75, poison: 75 }, bag: {},
    } as any;

    engine.cast(atkSim, 362, defSim, { x: defActor.x, y: defActor.y }, TK_SIEGE.towerAttackMs);
    for (let step = 0; step < 40; step++) { now += 50; engine.update(now); }
    return hits[0] ?? 0;
  };
  const bossDmg = runSkillHit(100);
  const towerDmg = runSkillHit(TK_SIEGE.towerDamagePercent);
  assert.ok(bossDmg > 0, 'Boss Đại Hoàng Kim phải gây sát thương > 0');
  assert.equal(towerDmg, bossDmg * 2, 'Sát thương trụ phải bằng đúng 2x Boss Đại Hoàng Kim');

  const sims = new Map<string, any>();
  const w: any = {
    now: 30_000,
    sims,
    events: [],
    meta: MAPS[TK_BATTLE_MAP_ID],
    rules: {},
    random: () => 0.5,
    engine: { ready: () => true, cancel: () => {}, onDeath: () => {}, cast: () => {} },
    hooks: { notify: () => {}, announce: () => {}, inventory: () => {}, log: () => {}, transfer: () => {} },
  };
  const makeActorSim = (id: string, kind: 'player' | 'monster', camp: 'tong' | 'kim', maxHp: number) => {
    const a = new Actor();
    a.kind = kind; a.name = id; a.battleCamp = camp; a.x = 10000; a.y = 5000; a.hp = maxHp; a.maxHp = maxHp; a.pk = 1;
    const s = makeSim(id, kind, a, 'hoa', 200);
    s.combat = { level: 100, series: 'hoa', ar: 500, def: 100, lifeMax: maxHp, manaMax: 5000, attackSpeed: 0, castSpeed: 0, runSpeed: 1, resist: { phys: 0, cold: 0, fire: 0, light: 0, poison: 0 }, resistMax: { phys: 75, cold: 75, fire: 75, light: 75, poison: 75 }, bag: {} } as any;
    sims.set(id, s);
    return s;
  };
  const tower = makeActorSim('kim-tower', 'monster', 'kim', 5_000_000);
  tower.tkCamp = 'kim';
  tower.tkTowerTier = 'outer';
  tower.tkCampAliveTowers = 6;
  const p = makeActorSim('p-6', 'player', 'tong', 10_000);
  p.shieldHp = 500;
  applyHit(w, tower, p, { dmg: 1200, crit: false, skill: 362 });
  assert.equal(10_000 - p.hp, 700, 'Còn 6 trụ vẫn dùng sát thương chiêu thức thường (1200 - 500 khiên = 700)');
  assert.equal(p.shieldHp, 0, 'Khiên nội lực hấp thụ đòn trụ như bình thường');
});

test('Chế độ Phá Trụ (Mode 3): Hết giờ phân định thắng thua theo tổng HP 6 trụ, bỏ qua điểm tích lũy', async () => {
  const { tongKim } = await import('../apps/server/src/world/tongkim.js');

  const caoRef: any = tongKim.of('cao');
  const bf: any = new (caoRef.constructor as any)('cao', () => ({ durationSec: 900, marshalDelaySec: 300, bossDamagePercent: 100 }), () => [], () => false, () => '');
  bf.mode = 3;
  bf.phase = 'fighting';
  bf.phaseEndsAt = 1000;
  bf.entries.set('c-tong', { charId: 'c-tong', name: 'TongA', camp: 'tong', points: 100, rank: 1, kills: 0, deaths: 0, npcKills: 0, streak: 0, maxStreak: 0, accum: 0, inCamp: false, campRemainSec: 0, gateWaitSec: 0 });
  bf.entries.set('c-kim', { charId: 'c-kim', name: 'KimA', camp: 'kim', points: 99_999, rank: 5, kills: 10, deaths: 0, npcKills: 0, streak: 10, maxStreak: 10, accum: 0, inCamp: false, campRemainSec: 0, gateWaitSec: 0 });

  bf.siegeTowers.set('t1', { spec: { id: 't1', tier: 'outer' }, camp: 'tong', simId: 'st1', hp: 1_400_000, maxHp: 1_500_000, alive: true, invuln: false });
  bf.siegeTowers.set('k1', { spec: { id: 'k1', tier: 'outer' }, camp: 'kim', simId: 'sk1', hp: 600_000, maxHp: 1_500_000, alive: true, invuln: false });

  bf.tickBattleWorld(undefined, 2000);
  const snap = bf.snapshotFor('c-tong');
  assert.equal(snap.winner, 'tong', 'Tống ít điểm tích lũy hơn (100 vs 99.999) nhưng tổng HP trụ cao hơn vẫn phải thắng');
  assert.ok(snap.winReason.includes('tổng HP công trình'), 'Lý do thắng phải nêu rõ dựa trên tổng HP công trình');
});

test('Chế độ Phá Trụ (Mode 3): Long Trụ 5M HP (trần 10%/s), buff +10%/trụ (tối đa +30%) & Bot không kẹt ở trụ trống', async () => {
  const { TK_BATTLE_MAP_ID, TK_MAPS, MAPS, tkTowerKillDamageMul, DEFAULT_BOT_SCENARIO } = await import('../packages/shared/src/index.js');
  const { tongKim } = await import('../apps/server/src/world/tongkim.js');
  const { applyHit } = await import('../apps/server/src/world/systems/combat.js');
  const { makeSim } = await import('../apps/server/src/world/entity.js');
  const { Actor } = await import('../apps/server/src/net/schema.js');
  const { TongKimBehavior } = await import('../tools/bots/runner/TongKimBehavior.js');

  assert.equal(tkTowerKillDamageMul(0), 1);
  assert.equal(tkTowerKillDamageMul(1), 1.1);
  assert.equal(tkTowerKillDamageMul(2), 1.2);
  assert.equal(tkTowerKillDamageMul(3), 1.3);
  assert.equal(tkTowerKillDamageMul(5), 1.3);

  const caoM = tongKim.of('cao') as any;
  const prevMode = caoM.mode;
  const prevPhase = caoM.phase;
  const prevTowers = new Map(caoM.siegeTowers);

  try {
    caoM.mode = 3;
    caoM.phase = 'fighting';
    caoM.siegeTowers.clear();
    caoM.siegeTowers.set('k1', { spec: { id: 'k1', tier: 'outer' }, camp: 'kim', simId: 'k1', hp: 0, maxHp: 1_500_000, alive: false, invuln: false });
    caoM.siegeTowers.set('k2', { spec: { id: 'k2', tier: 'outer' }, camp: 'kim', simId: 'k2', hp: 0, maxHp: 1_500_000, alive: false, invuln: false });
    caoM.siegeTowers.set('k3', { spec: { id: 'k3', tier: 'outer' }, camp: 'kim', simId: 'k3', hp: 0, maxHp: 1_500_000, alive: false, invuln: false });
    caoM.siegeTowers.set('k4', { spec: { id: 'k4', tier: 'guard' }, camp: 'kim', simId: 'k4', hp: 0, maxHp: 2_250_000, alive: false, invuln: false });

    const sims = new Map<string, any>();
    const w: any = {
      now: 10_000, sims, events: [], meta: MAPS[TK_BATTLE_MAP_ID], rules: {}, random: () => 0.5,
      engine: { ready: () => true, cancel: () => {}, onDeath: () => {}, cast: () => {} },
      hooks: { notify: () => {}, announce: () => {}, inventory: () => {}, log: () => {}, transfer: () => {} },
    };
    const makeActor = (id: string, kind: 'player' | 'monster', camp: 'tong' | 'kim', x: number, y: number, maxHp: number) => {
      const a = new Actor();
      a.kind = kind; a.name = id; a.battleCamp = camp; a.x = x; a.y = y; a.hp = maxHp; a.maxHp = maxHp; a.pk = 1;
      const s = makeSim(id, kind, a, 'hoa', 200);
      s.combat = { level: 100, series: 'hoa', ar: 500, def: 100, lifeMax: maxHp, manaMax: 5000, attackSpeed: 0, castSpeed: 0, runSpeed: 1, resist: { phys: 0, cold: 0, fire: 0, light: 0, poison: 0 }, resistMax: { phys: 75, cold: 75, fire: 75, light: 75, poison: 75 }, bag: {} } as any;
      sims.set(id, s);
      return s;
    };

    const pTong = makeActor('p-tong', 'player', 'tong', 10000, 5000, 10_000);
    const pKim = makeActor('p-kim', 'player', 'kim', 10050, 5000, 10_000);
    applyHit(w, pTong, pKim, { dmg: 1000, crit: false, skill: 1 });
    assert.equal(10_000 - pKim.hp, 1300, 'Phá 4 trụ địch vẫn cap tối đa +30% sát thương (1000 -> 1300)');

    const nexus = makeActor('kim-nexus', 'monster', 'kim', 10100, 5000, 5_000_000);
    nexus.tkCamp = 'kim'; nexus.tkTowerTier = 'nexus'; nexus.tkTowerInvuln = false;
    const minion = makeActor('m-tong', 'monster', 'tong', 10150, 5000, 100_000);
    minion.tkCamp = 'tong'; minion.tkMinionType = 'melee';
    applyHit(w, pTong, nexus, { dmg: 2_000_000, crit: false, skill: 1 });
    assert.equal(5_000_000 - nexus.hp, 500_000, 'Long Trụ 5M HP có trần mất máu 10%/s khi có lính (500.000/s)');
  } finally {
    caoM.mode = prevMode;
    caoM.phase = prevPhase;
    caoM.siegeTowers = prevTowers;
  }

  // Bot không được tụm lại đứng giữ Trụ Bảo Vệ bị tụt máu (<85%) khi xung quanh trụ không có địch
  const tongGuard = TK_MAPS[TK_BATTLE_MAP_ID].tong.siege!.towers.find(t => t.tier === 'guard')!;
  const me: any = { x: tongGuard.x + 250, y: tongGuard.y, hp: 10000, maxHp: 10000, mp: 5000, maxMp: 5000, battleCamp: 'tong', kind: 'player', pk: 1 };
  const moves: { x: number; y: number }[] = [];
  const bot: any = {
    name: 'bot-guard', mapId: TK_BATTLE_MAP_ID, bag: [], learned: [], autoSettings: { autoBuff: false }, stats: { faction: 'gaibang' },
    tkState: {
      matchId: 77, battleMapId: TK_BATTLE_MAP_ID, mode: 3, phase: 'fighting', remainSec: 600,
      tongCount: 10, kimCount: 10, tongScore: 0, kimScore: 0, marshalSpawned: false, tongMarshalAlive: false, kimMarshalAlive: false,
      me: { camp: 'tong', points: 0, rank: 1, kills: 0, deaths: 0, npcKills: 0, streak: 0, maxStreak: 0, accum: 0, inCamp: false, campRemainSec: 0, gateWaitSec: 0 },
      towers: TK_MAPS[TK_BATTLE_MAP_ID].tong.siege!.towers.map(t => ({
        ...t, camp: 'tong', hp: t.id === tongGuard.id ? 1_000_000 : 1_500_000, maxHp: 2_250_000, alive: true, invuln: false,
      })),
      top10: [],
    },
    self: () => ({ id: 'bot-guard', isSelf: true, x: me.x, y: me.y, state: me }),
    me: () => me,
    actors: () => [{ id: 'bot-guard', isSelf: true, x: me.x, y: me.y, state: me }],
    send: (_op: number, msg: any) => { if (msg?.x !== undefined) moves.push(msg); },
    prepareCombat: () => false, attacks: () => [357], range: () => 400, ready: () => true, cast: () => {}, reviveIfDead: () => {},
  };
  const beh = new TongKimBehavior(bot, { ...DEFAULT_BOT_SCENARIO, tongkim: { ...DEFAULT_BOT_SCENARIO.tongkim!, tactic: 'tactical' } }, 2);
  beh.update(10_000);
  assert.ok(moves.length >= 1, 'Trụ Bảo Vệ mất máu nhưng không có địch -> bot phải tiếp tục tiến lên đẩy đường thay vì đứng tụm giữ trụ');
});

test('Tống Kim: cài đặt thời gian trận đấu & sát thương Boss 2 phe lưu DB và áp dụng tức thì', async () => {
  const { TK_DEFAULT_SETTINGS, TK_SIEGE, normalizeTkSettings } = await import('../packages/shared/src/index.js');

  assert.deepEqual(normalizeTkSettings(), TK_DEFAULT_SETTINGS);
  assert.deepEqual(normalizeTkSettings({ durationSec: 10, marshalDelaySec: 1, bossDamagePercent: 1 }), { durationSec: 60, marshalDelaySec: 5, bossDamagePercent: 10 });
  assert.deepEqual(normalizeTkSettings({ durationSec: 99999, marshalDelaySec: 99999, bossDamagePercent: 99999 }), { durationSec: 7200, marshalDelaySec: 3600, bossDamagePercent: 10000 });
  assert.deepEqual(normalizeTkSettings({ durationSec: Number.NaN, bossDamagePercent: 250.6 }), {
    durationSec: TK_DEFAULT_SETTINGS.durationSec,
    marshalDelaySec: TK_DEFAULT_SETTINGS.marshalDelaySec,
    bossDamagePercent: 251,
  });

  const prevSaved = db.getTongKimConfig();
  const prevSettings = tongKim.getSettings();
  try {
    tongKim.stopMatch();
    const notices: string[] = [];
    const sims = new Map<string, any>();
    const meta = MAPS[TK_BATTLE_MAP_ID];
    const fakeWorld: any = {
      now: 10_000,
      nextMonsterId: 1,
      sims,
      meta,
      grid: null,
      hooks: {
        notify: (_sim: any, msg: string) => notices.push(msg),
        announce: () => {},
        inventory: () => {},
        log: () => {},
        transfer: () => {},
      },
      add: (sim: any) => sims.set(sim.id, sim),
      removeSim: (id: string) => sims.delete(id),
    };
    tongKim.setWorldProvider(() => [fakeWorld]);

    const gmActor = new Actor();
    gmActor.kind = 'player';
    gmActor.name = 'GMTest';
    const gmSim = makeSim('gm_tk_cfg', 'player', gmActor, 'kim', 200);
    gmSim.charId = 'gm_tk_cfg';

    // Lưu cài đặt qua C2S.tkAction (op: 'devConfig') -> lưu DB & snapshotFor trả về đúng config
    tongKim.handleAction(fakeWorld, gmSim, { op: 'devConfig', durationSec: 1200, marshalDelaySec: 180, bossDamagePercent: 250 });
    assert.deepEqual(db.getTongKimConfig(), { durationSec: 1200, marshalDelaySec: 180, bossDamagePercent: 250 });
    assert.deepEqual(tongKim.snapshotFor().config, { durationSec: 1200, marshalDelaySec: 180, bossDamagePercent: 250 });
    assert.ok(notices.some(m => m.includes('20 phút') && m.includes('phút 3') && m.includes('250%')));

    // Giả lập reload từ DB (như khi khởi động lại server)
    assert.deepEqual(tongKim.reloadSettings(), { durationSec: 1200, marshalDelaySec: 180, bossDamagePercent: 250 });

    // Mở trận qua devStart không truyền durationSec / marshalDelaySec -> phải dùng cấu hình đã lưu trong DB
    tongKim.handleAction(fakeWorld, gmSim, { op: 'devStart', tier: 'cao', mode: 1, signupSec: 10 });
    const caoM = tongKim.of('cao') as any;
    assert.equal(caoM.timing.durationSec, 1200);
    assert.equal(caoM.timing.marshalDelaySec, 180);

    // Chuyển sang fighting và spawn Nguyên Soái + Đại Tướng 2 phe -> damagePercent === 250 & outgoingDamageMultiplier === 2.5
    caoM.phaseEndsAt = 0;
    tongKim.tickBattleWorld(fakeWorld, 20_000);
    assert.equal(tongKim.currentPhase, 'fighting');
    caoM.spawnMarshals(fakeWorld);

    const bosses = [...sims.values()].filter(
      s => s.kind === 'monster' && s.tkCamp && (s.tkRole === 'marshal' || s.tkRole === 'general'),
    );
    assert.ok(bosses.length >= 2, 'Phải có Nguyên Soái / Đại Tướng 2 phe');
    for (const b of bosses) {
      assert.equal(b.def.damagePercent, 250);
      assert.equal(b.combat.outgoingDamageMultiplier, 2.5);
    }

    // Cập nhật live bossDamagePercent -> boss đang sống phải cập nhật ngay outgoingDamageMultiplier
    tongKim.handleAction(fakeWorld, gmSim, { op: 'devConfig', durationSec: 1500, bossDamagePercent: 180 });
    for (const b of bosses) {
      assert.equal(b.def.damagePercent, 180);
      assert.equal(b.combat.outgoingDamageMultiplier, 1.8);
    }

    // Kiểm tra Mode 3 Phá Trụ nhân tỉ lệ bossDamagePercent lên towerDamagePercent
    tongKim.stopMatch(fakeWorld);
    tongKim.startMatch({ mode: 3, signupSec: 10, allowSolo: true });
    const caoM2 = tongKim.of('cao') as any;
    assert.equal(caoM2.timing.durationSec, 1500);
    caoM2.spawnSiegeTowers(fakeWorld);
    const towers = [...sims.values()].filter(s => s.kind === 'monster' && s.tkTowerId);
    assert.ok(towers.length > 0);
    const expectedTowerPct = Math.round(TK_SIEGE.towerDamagePercent * 1.8);
    for (const tw of towers) {
      assert.equal(tw.def.damagePercent, expectedTowerPct);
      assert.equal(tw.combat.outgoingDamageMultiplier, expectedTowerPct / 100);
    }
    tongKim.stopMatch(fakeWorld);
  } finally {
    tongKim.stopMatch();
    tongKim.setWorldProvider(() => []);
    db.setTongKimConfig(prevSaved ?? prevSettings);
    tongKim.reloadSettings();
  }
});

test('Điểm báo danh map 323: phân biệt trại Tống / trại Kim & hỗ trợ teleport sang phe Kim', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');

  assert.equal(resolveTkSignupCamp(TK_SIGNUP_ENTRY.tong.x, TK_SIGNUP_ENTRY.tong.y), 'tong');
  assert.equal(resolveTkSignupCamp(TK_SIGNUP_ENTRY.kim.x, TK_SIGNUP_ENTRY.kim.y), 'kim');
  assert.notEqual(
    resolveTkSignupCamp(TK_SIGNUP_ENTRY.tong.x, TK_SIGNUP_ENTRY.tong.y),
    resolveTkSignupCamp(TK_SIGNUP_ENTRY.kim.x, TK_SIGNUP_ENTRY.kim.y),
  );

  const navPath = path.join(process.cwd(), 'apps/client/public/assets/maps/323/nav.json');
  if (fs.existsSync(navPath)) {
    const raw = JSON.parse(fs.readFileSync(navPath, 'utf8'));
    const grid = decodeGrid(raw.navigation, raw.size);
    assert.equal(isWalkable(grid, TK_SIGNUP_ENTRY.tong.x, TK_SIGNUP_ENTRY.tong.y), true);
    assert.equal(isWalkable(grid, TK_SIGNUP_ENTRY.kim.x, TK_SIGNUP_ENTRY.kim.y), true);
  }

  const travelSrc = fs.readFileSync(path.join(process.cwd(), 'apps/client/src/ui/windows/travel.ts'), 'utf8');
  assert.match(travelSrc, /Phe Tống/);
  assert.match(travelSrc, /Phe Kim/);
  assert.match(travelSrc, /teleport\(m\.id,\s*tkCamp\)/);

  const mapRoomSrc = fs.readFileSync(path.join(process.cwd(), 'apps/server/src/net/MapRoom.ts'), 'utf8');
  assert.match(mapRoomSrc, /switchTkSignupCamp/);
  assert.match(mapRoomSrc, /TK_SIGNUP_ENTRY\[tkCamp\]/);
});

test('Bot Thiếu Lâm Đao & Thiên Nhẫn Kích ưu tiên đánh trên ngựa, tự lên ngựa lại trong Tống Kim và giãn nhịp < 30 msg/s', async () => {
  const { BotClient } = await import('../tools/bots/runner/BotClient.js');

  function makeFakeBotClient(opts: {
    faction: 'shaolin' | 'tianren';
    weaponDef: string;
    levels: Record<number, number>;
    mounted?: boolean;
  }) {
    const sent: Array<{ type: string; msg: any }> = [];
    const actor = {
      id: 'bot-1',
      x: 3000,
      y: 9000,
      hp: 10000,
      maxHp: 10000,
      mp: 5000,
      maxMp: 5000,
      level: 160,
      faction: opts.faction,
      horse: 'horse-290',
      mounted: !!opts.mounted,
      battleCamp: 'tong',
      states: [],
      ctl: 0,
      jumpMs: 0,
      anim: 'idle',
    };
    const client = new BotClient(
      { username: 'bot-test', password: '1', mapId: TK_BATTLE_MAP_ID, autoBuff: true, faction: opts.faction } as any,
      { ...DEFAULT_BOT_SCENARIO, scenario: 'tongkim' } as any,
    );
    (client as any).levels = { ...opts.levels };
    (client as any).equip = { weapon: { def: opts.weaponDef } };
    (client as any).room = {
      sessionId: 'bot-1',
      state: { actors: new Map([['bot-1', actor]]) },
    };
    (client as any).send = (type: string, msg: any) => {
      sent.push({ type, msg });
    };
    (client as any).layoutBar();
    return { client, actor, sent };
  }

  // 1. Thiếu Lâm Đao (weapon=1, 1057/321/19 noHorse=false, 10 noHorse=true) -> prefersMountedCombat = true
  const tlDao = makeFakeBotClient({
    faction: 'shaolin',
    weaponDef: 'gold-ko-2081',
    levels: { 1057: 20, 321: 20, 19: 20, 10: 20 },
    mounted: false,
  });
  assert.equal(tlDao.client.prefersMountedCombat(), true);

  // 2. Thiếu Lâm Côn (weapon=2, 1056/319/11 noHorse=true) -> prefersMountedCombat = false
  const tlCon = makeFakeBotClient({
    faction: 'shaolin',
    weaponDef: 'gold-ko-2071',
    levels: { 1056: 20, 319: 20, 11: 20 },
    mounted: false,
  });
  assert.equal(tlCon.client.prefersMountedCombat(), false);

  // 3. Thiên Nhẫn Kích (weapon=3, 1075/361 noHorse=false, 1076/362 noHorse=true) -> prefersMountedCombat = true
  const trKich = makeFakeBotClient({
    faction: 'tianren',
    weaponDef: 'gold-ko-2101',
    levels: { 1075: 20, 1076: 20, 361: 20, 362: 20, 142: 20 },
    mounted: false,
  });
  assert.equal(trKich.client.prefersMountedCombat(), true);

  // Giãn nhịp requestMount >= 1000ms (< 30 msg/s)
  assert.equal(trKich.client.requestMount(10_000), true);
  assert.equal(trKich.client.requestMount(10_500), false);
  assert.equal(trKich.client.requestMount(11_100), true);
  assert.equal(trKich.sent.filter(s => s.type === C2S.mount && s.msg?.on === true).length, 2);

  // Khi mounted = true, attacks() tự cập nhật bar và loại bỏ chiêu noHorse (1076, 362)
  trKich.actor.mounted = true;
  const mountedAttacks = trKich.client.attacks();
  assert.ok(mountedAttacks.includes(1075));
  assert.equal(mountedAttacks.includes(1076), false);
  assert.equal(mountedAttacks.includes(362), false);

  // 4. TongKimBehavior.step() tự gọi requestMount khi bot Thiếu Lâm Đao đang đi bộ
  tlDao.client.mapId = TK_BATTLE_MAP_ID;
  (tlDao.client as any).tkState = {
    phase: 'fighting',
    mode: 1,
    battleMapId: TK_BATTLE_MAP_ID,
    me: { camp: 'tong', inCamp: true, gateWaitSec: 15 },
  };
  const behavior = new TongKimBehavior(tlDao.client, { ...DEFAULT_BOT_SCENARIO, scenario: 'tongkim' } as any, 0);
  (behavior as any).ensureBattleMount(tlDao.actor, 20_000);
  assert.equal(tlDao.sent.filter(s => s.type === C2S.mount && s.msg?.on === true).length, 1);
});

test('Tống Kim 3 tầng: phân tầng theo cấp (60–89 Sơ, 90–119 Trung, 120+ Cao), chạy song song & scale NPC/thưởng', async () => {
  const { tkTierForLevel, TK_TIER_SPECS, TK_SCHEDULE } = await import('@vltk/shared');
  assert.equal(tkTierForLevel(59), null);
  assert.equal(tkTierForLevel(60), 'so');
  assert.equal(tkTierForLevel(89), 'so');
  assert.equal(tkTierForLevel(90), 'trung');
  assert.equal(tkTierForLevel(119), 'trung');
  assert.equal(tkTierForLevel(120), 'cao');
  assert.equal(tkTierForLevel(200), 'cao');

  tongKim.stopMatch('all');
  const startAll = tongKim.startMatch({ tier: 'all', mode: 1, signupSec: 60, durationSec: 300, allowSolo: true });
  assert.equal(startAll.ok, true);
  assert.equal(tongKim.of('so').currentPhase, 'signup');
  assert.equal(tongKim.of('trung').currentPhase, 'signup');
  assert.equal(tongKim.of('cao').currentPhase, 'signup');

  const mkChar = (charId: string, level: number, money: number) => {
    const a = new Actor();
    a.kind = 'player';
    a.name = charId;
    a.level = level;
    const sim = makeSim(charId, 'player', a, 'kim', 200);
    sim.charId = charId;
    sim.money = money;
    return sim;
  };

  // Cấp 59 bị từ chối
  assert.equal(tongKim.registerPlayer(mkChar('t3_59', 59, 10000), 'tong').ok, false);

  // Cấp 75 tự vào Sơ cấp (trừ 2.000 lượng)
  const pSo = mkChar('t3_75', 75, 10000);
  const rSo = tongKim.registerPlayer(pSo, 'tong');
  assert.equal(rSo.ok, true);
  assert.equal(rSo.tier, 'so');
  assert.equal(pSo.money, 8000);

  // Cấp 100 tự vào Trung cấp (trừ 3.000 lượng)
  const pTrung = mkChar('t3_100', 100, 10000);
  const rTrung = tongKim.registerPlayer(pTrung, 'tong');
  assert.equal(rTrung.ok, true);
  assert.equal(rTrung.tier, 'trung');
  assert.equal(pTrung.money, 7000);

  // Cấp 150 tự vào Cao cấp (trừ 3.000 lượng)
  const pCao = mkChar('t3_150', 150, 10000);
  const rCao = tongKim.registerPlayer(pCao, 'tong');
  assert.equal(rCao.ok, true);
  assert.equal(rCao.tier, 'cao');
  assert.equal(pCao.money, 7000);

  // Đóng riêng Sơ cấp không ảnh hưởng Trung & Cao
  tongKim.stopMatch('so');
  assert.equal(tongKim.of('so').currentPhase, 'closed');
  assert.equal(tongKim.of('trung').currentPhase, 'signup');
  assert.equal(tongKim.of('cao').currentPhase, 'signup');

  // Kiểm tra hệ số scale giữa 3 tầng
  assert.ok(TK_TIER_SPECS.so.npcHpMul < TK_TIER_SPECS.trung.npcHpMul && TK_TIER_SPECS.trung.npcHpMul < TK_TIER_SPECS.cao.npcHpMul);
  assert.ok(TK_TIER_SPECS.so.top1Exp < TK_TIER_SPECS.trung.top1Exp && TK_TIER_SPECS.trung.top1Exp < TK_TIER_SPECS.cao.top1Exp);

  // Lịch tự động mở đồng thời cả 3 tầng
  tongKim.stopMatch('all');
  const slot = TK_SCHEDULE[0];
  const d = new Date();
  d.setHours(slot.hour, slot.minute, 0, 0);
  tongKim.tickSchedule(d.getTime());
  assert.equal(tongKim.of('so').currentPhase, 'signup');
  assert.equal(tongKim.of('trung').currentPhase, 'signup');
  assert.equal(tongKim.of('cao').currentPhase, 'signup');
  tongKim.stopMatch('all');
});

test('HybridGrindTongKim: chỉ chuyển sang Tống Kim khi đúng tầng cấp độ của bot mở', async () => {
  const { HybridGrindTongKim } = await import('../tools/bots/runner/behaviors.js');
  const sc = normalizeBotScenario({
    ...DEFAULT_BOT_SCENARIO,
    activities: { ...DEFAULT_BOT_SCENARIO.activities, grind: true, tongkim: true },
  });
  let tiers: any[] = [
    { tier: 'so', name: 'Sơ cấp', minLevel: 60, maxLevel: 89, matchId: 1, battleMapId: 378, mode: 1, phase: 'closed', remainSec: 0, tongCount: 0, kimCount: 0 },
    { tier: 'trung', name: 'Trung cấp', minLevel: 90, maxLevel: 119, matchId: 1, battleMapId: 378, mode: 1, phase: 'signup', remainSec: 120, tongCount: 0, kimCount: 0 },
    { tier: 'cao', name: 'Cao cấp', minLevel: 120, maxLevel: 200, matchId: 0, battleMapId: 378, mode: 1, phase: 'closed', remainSec: 0, tongCount: 0, kimCount: 0 },
  ];
  const sent: { type: string; msg: unknown }[] = [];
  const fakeBot: any = {
    name: 'bot-hybrid-1',
    mapId: 78,
    rand: () => 0.5,
    autoStopped: 0,
    autoSettings: sc.auto,
    host: { aura: () => {}, drops: () => [], me: () => ({ id: 'b1', x: 1000, y: 1000, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, level: 75, states: [] }), actors: () => [], mapId: () => 78, send: () => {}, log: () => {} },
    me: () => ({ id: 'b1', x: 1000, y: 1000, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, level: 75, states: [] }),
    isStalling: () => false,
    sharedTkTiers: () => tiers,
    updateNeeds: () => {},
    updateStallMarket: () => false,
    updateSatThuParty: () => false,
    updateProgression: () => {},
    reviveIfDead: () => false,
    send: (type: string, msg: unknown) => sent.push({ type, msg }),
  };

  const hybrid = new HybridGrindTongKim(fakeBot, sc, 0);
  // Bot lv 75 (Sơ cấp) khi chỉ Trung cấp mở -> vẫn giữ grind, chưa teleport sang 323
  hybrid.update(1000);
  assert.equal(sent.some(s => s.type === C2S.teleport && (s.msg as any)?.mapId === TK_SIGNUP_MAP_ID), false);

  // Mở Sơ cấp -> bot tự chuyển sang TongKimBehavior và teleport tới 323
  tiers = tiers.map(t => (t.tier === 'so' ? { ...t, phase: 'signup', remainSec: 120 } : t));
  hybrid.update(2000);
  assert.equal(sent.some(s => s.type === C2S.teleport && (s.msg as any)?.mapId === TK_SIGNUP_MAP_ID), true);
});
