import assert from 'node:assert/strict';
import test from 'node:test';
import { AutoPlay, DEFAULT_AUTO, DEFAULT_BOT_TEMPLATE, MAPS, bestTrainingMap, botMapIds, isMapEnabled, isTrainingMapTooHard, mapLevelBand, normalizeBotScenario, trainingMapsForLevel, type AutoHost, type AutoActor, type TrainingMap } from '../packages/shared/src/index.js';
import { Actor } from '../apps/server/src/net/schema.js';
import { makeSim, type Sim } from '../apps/server/src/world/entity.js';
import { resolveTrainingTarget } from '../apps/server/src/net/MapRoom.js';
import { shouldBypassSavedTrainingReturn } from '../apps/server/src/world/trainingReturn.js';
import { syncBotMaps } from '../apps/server/src/dev/botAdmin.js';
import { db, type CharacterRecord } from '../apps/server/src/account/db.js';

test('AutoPlay does not trigger train on initial level sync; only triggers on real level up', () => {
  const trainCalls: boolean[] = [];
  const selfActor: AutoActor = {
    id: 'bot_1', x: 100, y: 100, isSelf: true,
    state: { kind: 'player', level: 125, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, boss: 0, sprite: '' },
  };
  const host: AutoHost = {
    learnedSkills: () => [1],
    aura: () => {},
    self: () => selfActor,
    actors: () => [selfActor],
    safe: () => false,
    prepareCombat: () => false,
    skillAt: () => 1,
    usable: () => true,
    ready: () => true,
    cost: () => 0,
    range: () => 100,
    melee: () => true,
    cast: () => {},
    move: () => {},
    bag: () => [],
    money: () => 10000,
    use: () => {},
    sell: () => {},
    buy: () => {},
    wearable: () => false,
    drops: () => [],
    pickup: () => {},
    train: quiet => trainCalls.push(quiet),
    goTown: () => {},
    respawn: () => {},
    notice: () => {},
    stop: () => {},
  };

  const auto = new AutoPlay(host);
  const opts = { ...DEFAULT_AUTO, autoMap: true };

  // 1. Initial start when state might not be synced yet (this.level = 0)
  (auto as any).level = 0;
  auto.start();

  // 2. First update with level 125: must sync level but NOT call train
  auto.update(1000, opts);
  assert.equal(trainCalls.length, 0, 'Initial level sync must not trigger train()');

  // 3. Subsequent update with same level: no train
  auto.update(1050, opts);
  assert.equal(trainCalls.length, 0, 'Same level update must not trigger train()');

  // 4. Real level up: from 125 to 126
  selfActor.state.level = 126;
  auto.update(20000, opts);
  assert.equal(trainCalls.length, 1, 'Real level up must trigger train()');
  assert.equal(trainCalls[0], true);
});

test('resolveTrainingTarget confines bots to their configured setup.map.maps', () => {
  const dummyTrainingList: TrainingMap[] = [
    { mapId: 2, name: 'Hoa Sơn', lo: 10, hi: 19 },
    { mapId: 19, name: 'Kiếm Các Tây Nam', lo: 20, hi: 29 },
    { mapId: 140, name: 'Dược Vương Cốc', lo: 50, hi: 60 },
    { mapId: 26, name: 'Trúc Tơ Động tầng 1', lo: 110, hi: 119 },
    { mapId: 179, name: 'La Tiêu Sơn', lo: 120, hi: 129 },
    { mapId: 68, name: 'Thanh Loa Đảo', lo: 130, hi: 139 },
  ];

  const charId = 'test_bot_char_confinement';
  const charRecord: CharacterRecord = {
    id: charId,
    owner: 'test_bot_owner',
    name: 'TestBot',
    faction: 'shaolin',
    gender: 'male',
    level: 125,
    mapId: 140,
    x: 1000,
    y: 1000,
    bot: {
      template: 'test_tpl',
      level: 125,
      faction: 'shaolin',
      pending: false,
      setup: {
        prefix: 'botfixed', password: 'pass', faction: 'shaolin', gender: 'male', level: [110, 150],
        potential: 'suggest', skills: 'suggest', tiers: true, autoBuff: true, gear: 'gold', ring: false,
        horse: 'random', money: 10000, hpPotion: 'potion-2-5', hpCount: 20, mpPotion: 'potion-2-5', mpCount: 20,
        map: { mode: 'training', maps: [140], radius: 200 },
      },
    },
  };
  db.addCharacter(charRecord);

  const actor = new Actor();
  Object.assign(actor, { kind: 'player', name: 'TestBot', level: 125, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500 });
  const sim = makeSim('test_sess', 'player', actor, 'kim', 100);
  sim.charId = charId;
  sim.progress = { series: 'kim', prog: { level: 125, exp: 0, potential: 0, skillPoints: 0 }, skillExp: new Map() };

  // Case 1: Bot is in map 140 (which is in its allowed maps and non-safe): stays in 140
  const r1 = resolveTrainingTarget(sim, 140, dummyTrainingList);
  assert.equal(r1.alreadyThere, true);
  assert.equal(r1.targetMapId, undefined);

  // Case 2: Bot is in town 37 (after reviving or buying potions): goes to 140, NEVER 179 (La Tiêu Sơn)
  const r2 = resolveTrainingTarget(sim, 37, dummyTrainingList);
  assert.equal(r2.alreadyThere, false);
  assert.equal(r2.targetMapId, 140, 'Bot must return to map 140, not level 125 bãi 179');

  // Case 3: Bot was wrongly in map 179 (La Tiêu Sơn): redirects back to 140
  const r3 = resolveTrainingTarget(sim, 179, dummyTrainingList);
  assert.equal(r3.alreadyThere, false);
  assert.equal(r3.targetMapId, 140, 'Bot in unapproved map 179 must redirect to allowed map 140');

  // Case 4: Bot has multiple allowed maps [2 (10-19), 19 (20-29)]: selects map 15–20 levels below current level
  charRecord.bot!.setup.map.maps = [2, 19];
  db.replaceCharacter(charRecord);

  // Bot level 30 in town: chooses map 2 (10-19, mid 14.5 <= 30 - 15) instead of 19 (20-29, mid 24.5)
  sim.progress.prog.level = 30;
  const r4 = resolveTrainingTarget(sim, 37, dummyTrainingList);
  assert.equal(r4.alreadyThere, false);
  assert.equal(r4.targetMapId, 2);

  // Bot level 40 in town: chooses map 19 (20-29, mid 24.5 <= 40 - 15)
  sim.progress.prog.level = 40;
  const r4b = resolveTrainingTarget(sim, 37, dummyTrainingList);
  assert.equal(r4b.alreadyThere, false);
  assert.equal(r4b.targetMapId, 19);

  // Bot level 30 already in map 2 (allowed map): stays in map 2
  sim.progress.prog.level = 30;
  const r5 = resolveTrainingTarget(sim, 2, dummyTrainingList);
  assert.equal(r5.alreadyThere, true);

  // Case 5: Ordinary player (no bot record) chooses map 30–35 levels below when level >= 50
  const playerActor = new Actor();
  Object.assign(playerActor, { kind: 'player', name: 'Player', level: 130, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500 });
  const playerSim = makeSim('player_sess', 'player', playerActor, 'kim', 100);
  playerSim.progress = { series: 'kim', prog: { level: 130, exp: 0, potential: 0, skillPoints: 0 }, skillExp: new Map() };

  // Level 130 -> Dược Vương Cốc (50-60, mid 55 <= 130 - 30)
  const r6 = resolveTrainingTarget(playerSim, 37, dummyTrainingList);
  assert.equal(r6.alreadyThere, false);
  assert.equal(r6.targetMapId, 140, 'Level 130 should train in map 140 (50-60), >= 30 levels below');

  // Level 145 -> Trúc Tơ Động tầng 1 (110-119, mid 114.5 <= 145 - 30)
  playerSim.progress.prog.level = 145;
  const r7 = resolveTrainingTarget(playerSim, 37, dummyTrainingList);
  assert.equal(r7.alreadyThere, false);
  assert.equal(r7.targetMapId, 26, 'Level 145 should train in map 26 (110-119), 30–35 levels below');

  // Level 155 -> La Tiêu Sơn (120-129, mid 124.5 <= 155 - 30)
  playerSim.progress.prog.level = 155;
  const r8 = resolveTrainingTarget(playerSim, 37, dummyTrainingList);
  assert.equal(r8.alreadyThere, false);
  assert.equal(r8.targetMapId, 179, 'Level 155 should train in map 179 (120-129), 30–35 levels below');
});

test('trainingMapsForLevel and bestTrainingMap pick maps 15–20 below (< 50) and 30–35 below (>= 50)', () => {
  const maps: TrainingMap[] = [
    { mapId: 53, name: 'Ba Lăng huyện', lo: 1, hi: 11 }, // mid 6
    { mapId: 54, name: 'Nam Nhạc trấn', lo: 1, hi: 10 }, // mid 5.5
    { mapId: 175, name: 'Tây Sơn thôn', lo: 2, hi: 8 }, // mid 5
    { mapId: 2, name: 'Hoa Sơn', lo: 10, hi: 18 }, // mid 14
    { mapId: 4, name: 'Kim Quang động', lo: 20, hi: 29 }, // mid 24.5
    { mapId: 43, name: 'Kiếm Các Trung Nguyên', lo: 30, hi: 39 }, // mid 34.5
    { mapId: 26, name: 'Trúc Tơ động tầng 1', lo: 110, hi: 119 }, // mid 114.5
  ];

  // Cấp 1..28: chưa có map > TRAINING_STARTER_MAX_MID (6.5) thỏa <= level - 15 -> phân tán qua bãi tân thủ [53, 54, 175]
  for (const lv of [1, 5, 9, 25, 28]) {
    assert.deepEqual(trainingMapsForLevel(maps, lv).map(m => m.mapId).sort((a, b) => a - b), [53, 54, 175]);
  }
  assert.equal(bestTrainingMap(maps, 1)?.mapId, 175);

  // Biên cấp 29: Hoa Sơn mid = 14 <= 29 - 15 (14) -> chọn Hoa Sơn
  assert.deepEqual(trainingMapsForLevel(maps, 29).map(m => m.mapId), [2]);
  assert.equal(bestTrainingMap(maps, 29)?.mapId, 2);

  // Biên cấp 39: Kim Quang động mid = 24.5 > 39 - 15 (24) -> vẫn ở Hoa Sơn (10-18)
  assert.equal(bestTrainingMap(maps, 39)?.mapId, 2);

  // Biên cấp 40: Kim Quang động mid = 24.5 <= 40 - 15 (25) -> chuyển sang Kim Quang động (20-29)
  assert.equal(bestTrainingMap(maps, 40)?.mapId, 4);

  // Biên cấp 50: chuyển sang chênh 30–35 cấp (mid <= 50 - 30 = 20) -> chọn Hoa Sơn (mid 14)
  assert.equal(bestTrainingMap(maps, 50)?.mapId, 2);

  // Biên cấp 55: Kim Quang động mid = 24.5 <= 55 - 30 (25) -> chuyển sang 4 (20-29)
  assert.equal(bestTrainingMap(maps, 55)?.mapId, 4);

  // Biên cấp 65: Kiếm Các Trung Nguyên mid = 34.5 <= 65 - 30 (35) -> chuyển sang 43 (30-39)
  assert.equal(bestTrainingMap(maps, 65)?.mapId, 43);

  // Cấp 145: Trúc Tơ động (110-119, mid 114.5 <= 145 - 30)
  assert.equal(bestTrainingMap(maps, 145)?.mapId, 26);

  assert.deepEqual(trainingMapsForLevel([], 30), []);
  assert.equal(bestTrainingMap([], 30), undefined);
});

test('isTrainingMapTooHard và shouldBypassSavedTrainingReturn giải kẹt bãi quá mạnh khi bật autoMap', () => {
  const list: TrainingMap[] = [
    { mapId: 53, name: 'Ba Lăng huyện', lo: 1, hi: 11 },
    { mapId: 4, name: 'Kim Quang động', lo: 20, hi: 29 },
    { mapId: 43, name: 'Kiếm Các Trung Nguyên', lo: 30, hi: 39 },
    { mapId: 75, name: 'Khoa Phụ', lo: 60, hi: 70 },
  ];

  assert.equal(isTrainingMapTooHard({ lo: 1, hi: 11 }, 5), false);
  assert.equal(isTrainingMapTooHard({ lo: 60, hi: 70 }, 30), true);
  assert.equal(isTrainingMapTooHard({ lo: 20, hi: 29 }, 40), false);
  assert.equal(isTrainingMapTooHard({ lo: 20, hi: 29 }, 35), true);
  assert.equal(isTrainingMapTooHard({ lo: 20, hi: 29 }, 50), true);
  assert.equal(isTrainingMapTooHard({ lo: 20, hi: 29 }, 55), false);

  const autoOnChar = { auto: { enabled: true, settings: { ...DEFAULT_AUTO, autoMap: true } } };
  const autoOffChar = { auto: { enabled: true, settings: { ...DEFAULT_AUTO, autoMap: false } } };
  const botVillage = {
    ...autoOnChar,
    bot: {
      template: 't', level: 35, faction: 'shaolin', pending: false,
      setup: {
        prefix: 'b', password: 'p', faction: 'shaolin', gender: 'male' as const, level: [1, 200] as [number, number],
        potential: 'suggest' as const, skills: 'suggest' as const, tiers: true, autoBuff: true, gear: 'blue' as const, ring: false,
        horse: 'random' as const, money: 0, hpPotion: 'p', hpCount: 1, mpPotion: 'p', mpCount: 1,
        map: { mode: 'village' as const, maps: [], radius: 200 },
      },
    },
  };
  const botLocked = {
    ...botVillage,
    bot: { ...botVillage.bot, setup: { ...botVillage.bot.setup, map: { mode: 'training' as const, maps: [75], radius: 200 } } },
  };

  // Khi bật autoMap và map lưu quá mạnh (lv 35 lưu map 75 hoặc map 4 quái 20-29) -> bypass để đổi bãi
  assert.equal(shouldBypassSavedTrainingReturn(autoOnChar, 75, 35, list), true);
  assert.equal(shouldBypassSavedTrainingReturn(botVillage, 4, 35, list), true);
  // Khi map lưu đã phù hợp (lv 40 lưu map 4 quái 20-29, mid 24.5 <= 25) -> không bypass
  assert.equal(shouldBypassSavedTrainingReturn(autoOnChar, 4, 40, list), false);
  // Khi tắt autoMap hoặc bot bị khóa map cố định -> giữ nguyên trainingReturn
  assert.equal(shouldBypassSavedTrainingReturn(autoOffChar, 75, 35, list), false);
  assert.equal(shouldBypassSavedTrainingReturn(botLocked, 75, 35, list), false);
});

test('normalizeBotScenario giữ maps hợp lệ, khử trùng và bỏ maps khi rỗng', () => {
  const scWithMaps = normalizeBotScenario({ maps: [167, 77, 167, 999999, '194', -1] });
  assert.deepEqual(scWithMaps.maps, [167, 77, 194]);

  const scEmpty = normalizeBotScenario({ maps: [] });
  assert.equal('maps' in scEmpty, false);

  const scInvalidOnly = normalizeBotScenario({ maps: [999999, -5] });
  assert.equal('maps' in scInvalidOnly, false);
});

test('syncBotMaps cập nhật map cho bot, thoát village, xóa trainingReturn cũ và giữ nguyên cấp/đồ/tiền', () => {
  const u1 = 'test_sync_maps_bot_1';
  const u2 = 'test_sync_maps_bot_2';
  const c1Id = 'test_sync_maps_char_1';
  const c2Id = 'test_sync_maps_char_2';

  const makeChar = (id: string, owner: string, mapId: number, mode: 'village' | 'training'): CharacterRecord => ({
    id,
    owner,
    name: `Bot_${id.slice(-1)}`,
    faction: 'shaolin',
    series: 'kim',
    gender: 'male',
    level: 70,
    mapId,
    x: 1000,
    y: 1000,
    money: 123_456,
    equip: { weapon: { uid: 'w1', def: 'melee-3-7', q: 1 } },
    bag: [{ uid: 'b1', def: 'potion-2-5', q: 0, qty: 20 }],
    trainingReturn: { mapId: 140, x: 500, y: 500 },
    progress: { level: 70, exp: 999, potentialPoints: 10, skillPoints: 5 } as any,
    bot: {
      template: 'custom',
      level: 70,
      faction: 'shaolin',
      pending: false,
      setup: { ...DEFAULT_BOT_TEMPLATE, map: { mode, maps: [140], radius: 200 } },
    },
  });

  db.addUser({ username: u1, salt: 's', hash: 'h', characters: [], bot: true });
  db.addUser({ username: u2, salt: 's', hash: 'h', characters: [], bot: true });
  db.addCharacter(makeChar(c1Id, u1, 53, 'village'));
  db.addCharacter(makeChar(c2Id, u2, 77, 'training'));

  try {
    const res = syncBotMaps([u1, u2], [167, 77], { hasNav: () => true });
    assert.deepEqual(res.validMaps, [167, 77]);
    assert.equal(res.updated, 2);
    assert.equal(res.relocated, 1);

    const ch1 = db.getCharacter(c1Id)!;
    assert.equal(ch1.mapId, 167);
    assert.equal(ch1.bot?.setup.map.mode, 'training');
    assert.deepEqual(ch1.bot?.setup.map.maps, [167, 77]);
    assert.equal(ch1.trainingReturn, undefined);
    // Bảo toàn cấp, tiền, trang bị, túi đồ, điểm tiến trình
    assert.equal(ch1.level, 70);
    assert.equal(ch1.money, 123_456);
    assert.equal(ch1.equip?.weapon?.uid, 'w1');
    assert.equal(ch1.bag?.[0]?.uid, 'b1');
    assert.equal(ch1.progress?.exp, 999);

    // Bot 2 đang đứng sẵn ở map 77 (nằm trong [167, 77]) -> giữ nguyên vị trí, vẫn xóa trainingReturn cũ (140)
    const ch2 = db.getCharacter(c2Id)!;
    assert.equal(ch2.mapId, 77);
    assert.equal(ch2.x, 1000);
    assert.equal(ch2.y, 1000);
    assert.equal(ch2.trainingReturn, undefined);
    assert.deepEqual(ch2.bot?.setup.map.maps, [167, 77]);
  } finally {
    db.deleteUser(u1);
    db.deleteUser(u2);
  }
});

test('botMapIds bao gồm Trường Bạch sơn Nam/Bắc, toàn bộ bãi luyện công có spawn và map tự dựng', () => {
  const town = new Set(botMapIds('town'));
  const training = new Set(botMapIds('training'));
  const both = new Set(botMapIds('both'));

  for (const id of [321, 322, 225, 226, 227, 124, 194, 55, 9100, 9101]) {
    assert.ok(training.has(id), `botMapIds('training') phải chứa map ${id} (${MAPS[id]?.name})`);
    assert.ok(both.has(id), `botMapIds('both') phải chứa map ${id} (${MAPS[id]?.name})`);
    assert.equal(town.has(id), false, `Map ${id} không phải thành thị`);
  }

  for (const m of Object.values(MAPS)) {
    if (!isMapEnabled(m.id) || m.safe || m.type === 'Country') continue;
    if (mapLevelBand(m.id)) {
      assert.ok(training.has(m.id), `Bãi luyện công có spawn ${m.id} (${m.name}) bị thiếu khỏi botMapIds('training')`);
      assert.ok(both.has(m.id), `Bãi luyện công có spawn ${m.id} (${m.name}) bị thiếu khỏi botMapIds('both')`);
    }
  }
});
