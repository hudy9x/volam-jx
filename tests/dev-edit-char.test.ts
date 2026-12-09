import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BAG_SIZE, ITEMS, MAGIC_SLOTS, QUALITY, SHOP_ITEMS, equipError, pointsAtLevel,
  type Item, type ItemDef,
} from '@vltk/shared';
import { devEquipFromGmBag, devReplaceEquipmentPreset, devUnequipToGmBag } from '../apps/server/src/world/inventory.js';
import { rankingSnapshot, rankCharacters } from '../apps/server/src/account/rankings.js';
import type { CharacterRecord } from '../apps/server/src/account/db.js';
import { addPotential, applySuggestion, learnHighTierSkills, raiseSkill, refreshStats, setLevelDirect, unlockSkills, washPoints } from '../apps/server/src/world/progress.js';
import { Actor } from '../apps/server/src/net/schema.js';
import { makeSim } from '../apps/server/src/world/entity.js';
import type { Sim } from '../apps/server/src/world/entity.js';
import type { World } from '../apps/server/src/world/World.js';

function createPlayerSim(opts: {
  id: string;
  faction: string;
  series: 'kim' | 'moc' | 'thuy' | 'hoa' | 'tho';
  gender: 'male' | 'female';
  level: number;
  bag?: (Item | null)[];
  equip?: Partial<Record<string, Item>>;
}): Sim {
  const a = new Actor();
  a.kind = 'player';
  a.name = opts.id;
  a.faction = opts.faction;
  a.gender = opts.gender;
  a.level = opts.level;
  a.series = opts.series;
  const sim = makeSim(opts.id, 'player', a, opts.series, 200);
  const pts = pointsAtLevel(opts.level);
  sim.progress = {
    series: opts.series,
    prog: {
      level: opts.level,
      exp: 0,
      potentialPoints: pts.potential,
      skillPoints: pts.skill,
      added: { str: 0, dex: 0, vit: 0, eng: 0 },
    },
    skillExp: new Map(),
  };
  sim.bag = opts.bag ?? Array(BAG_SIZE).fill(null);
  sim.equip = opts.equip ?? {};
  unlockSkills(sim);
  refreshStats(sim, true);
  return sim;
}

function makeWorld(notices: string[]): World {
  return {
    events: [],
    hooks: {
      notify: (_s: Sim, text: string) => { notices.push(text); },
      log: () => {},
      skills: () => {},
      progress: () => {},
    },
  } as unknown as World;
}

test('equipError với ignorePotentials: true chỉ bỏ qua Sức mạnh/Thân pháp, giữ nguyên điều kiện khác', () => {
  const def: ItemDef = {
    id: 'test-blade',
    name: 'Test Đao',
    kind: 'melee',
    genre: 0,
    detail: 0,
    particular: 0,
    level: 10,
    series: 0,
    width: 1,
    height: 2,
    sex: 'm',
    req: [
      ['requirestr', 999],
      ['requiredex', 999],
      ['requirelevel', 80],
      ['requiremenpai', 0], // shaolin
      ['requireseries', 0], // kim
      ['require_fortune_value', 1000],
    ],
    base: [],
    magic: [],
    hidden: [],
  };

  const okViewer = { gender: 'male', faction: 'shaolin', series: 'kim', level: 80, str: 20, dex: 20, fortune: 1000 };
  assert.equal(equipError(def, okViewer), 'Cần 999 Sức mạnh.');
  assert.equal(equipError(def, okViewer, { ignorePotentials: true }), null);

  assert.equal(equipError(def, { ...okViewer, level: 79 }, { ignorePotentials: true }), 'Cần đạt cấp 80.');
  assert.equal(equipError(def, { ...okViewer, faction: 'tianwang' }, { ignorePotentials: true }), 'Môn phái không phù hợp.');
  assert.equal(equipError(def, { ...okViewer, series: 'hoa' }, { ignorePotentials: true }), 'Ngũ hành không phù hợp.');
  assert.equal(equipError(def, { ...okViewer, gender: 'female' }, { ignorePotentials: true }), 'Chỉ nhân vật nam mặc được.');
  assert.ok(equipError(def, { ...okViewer, fortune: 500 }, { ignorePotentials: true })?.includes('Tài phú binh giáp'));
});

test('devEquipFromGmBag & devUnequipToGmBag: tráo đồ qua lại túi GM, bỏ qua tiềm năng, giữ nguyên chỉ số GM', () => {
  const notices: string[] = [];
  const w = makeWorld(notices);

  // Tìm một món trang bị có yêu cầu str/dex hoặc tạo áo giáp không giới hạn môn phái
  const armorId = Object.keys(ITEMS).find(id => ITEMS[id]?.kind === 'armor' && (!ITEMS[id].req.some(([k]) => k === 'requiremenpai' || k === 'requireseries' || k === 'require_fortune_value'))) ?? 'armor-0-1';
  const oldArmor: Item = { uid: 'old-armor', def: armorId, q: 1 };
  const newArmor: Item = { uid: 'new-armor', def: armorId, q: 2, stallPrice: { price: 1000, currency: 'money' } };

  const gm = createPlayerSim({ id: 'gm-1', faction: 'emei', series: 'thuy', gender: 'female', level: 150 });
  gm.bag![0] = newArmor;
  const gmStrBefore = gm.stats!.str;
  const gmPotBefore = gm.progress!.prog.potentialPoints;

  const bot = createPlayerSim({
    id: 'bot-1',
    faction: 'shaolin',
    series: 'kim',
    gender: 'male',
    level: 150,
    equip: { armor: oldArmor },
  });

  // 1. Không cho tự chỉnh chính mình
  assert.equal(devEquipFromGmBag(w, gm, gm, 0), false);

  // 2. Chuyển áo từ túi GM sang bot -> áo cũ của bot tráo về túi GM[0], mất stallPrice
  assert.equal(devEquipFromGmBag(w, gm, bot, 0, 'armor'), true);
  assert.equal(bot.equip!.armor?.uid, 'new-armor');
  assert.equal(bot.equip!.armor?.stallPrice, undefined);
  assert.equal(gm.bag![0]?.uid, 'old-armor');
  assert.equal(gm.stats!.str, gmStrBefore, 'Chỉ số GM không đổi');
  assert.equal(gm.progress!.prog.potentialPoints, gmPotBefore, 'Điểm tiềm năng GM không đổi');

  // 3. Tháo áo từ bot về ô chỉ định trong túi GM
  assert.equal(devUnequipToGmBag(w, gm, bot, 'armor', 10, 0), true);
  assert.equal(bot.equip!.armor, undefined);
  assert.equal(gm.bag![10]?.uid, 'new-armor');

  // 4. Bỏ qua điều kiện tiềm năng nhưng vẫn chặn sai cấp / môn phái
  const highReqItem = Object.values(ITEMS).find(d => d.kind === 'melee' && d.req.some(([k, v]) => k === 'requirelevel' && v >= 90));
  if (highReqItem) {
    gm.bag![20] = { uid: 'high-w', def: highReqItem.id };
    const lowBot = createPlayerSim({ id: 'bot-low', faction: 'shaolin', series: 'kim', gender: 'male', level: 10 });
    assert.equal(devEquipFromGmBag(w, gm, lowBot, 20), false);
    assert.equal(gm.bag![20]?.uid, 'high-w', 'Món đồ vẫn còn nguyên trong túi GM khi không đủ điều kiện');
    assert.ok(notices.length > 0);
  }

  // 5. Túi GM đầy không nhận được đồ tráo về thì hủy giao dịch an toàn
  gm.bag!.fill({ uid: 'filler', def: 'potion-0-5', qty: 1 });
  gm.bag![5] = newArmor;
  bot.equip!.armor = oldArmor;
  assert.equal(devEquipFromGmBag(w, gm, bot, 5, 'armor'), false);
  assert.equal(gm.bag![5]?.uid, 'new-armor');
  assert.equal(bot.equip!.armor?.uid, 'old-armor');
});

test('Chỉnh Tiềm năng & Kỹ năng mục tiêu: nút +, Gợi ý và Tẩy điểm', () => {
  const notices: string[] = [];
  const w = makeWorld(notices);
  const bot = createPlayerSim({ id: 'bot-2', faction: 'shaolin', series: 'kim', gender: 'male', level: 100 });
  const initPot = bot.progress!.prog.potentialPoints;
  const initSkill = bot.progress!.prog.skillPoints;

  assert.equal(addPotential(w, bot, 'str', 25), true);
  assert.equal(bot.progress!.prog.added.str, 25);
  assert.equal(bot.progress!.prog.potentialPoints, initPot - 25);

  assert.equal(applySuggestion(w, bot, 'potential'), true);
  assert.equal(bot.progress!.prog.potentialPoints, 0);

  assert.equal(washPoints(w, bot, 'potential'), true);
  assert.equal(bot.progress!.prog.potentialPoints, initPot);
  assert.equal(bot.progress!.prog.added.str, 0);

  assert.equal(applySuggestion(w, bot, 'skills'), true);
  assert.ok(bot.progress!.prog.skillPoints < initSkill, 'Gợi ý kỹ năng phải tiêu điểm kỹ năng');

  assert.equal(washPoints(w, bot, 'skills'), true);
  assert.equal(bot.progress!.prog.skillPoints, initSkill);

  // Cộng +1 điểm vào một kỹ năng cấp 10 của Thiếu Lâm (#10 Kim Cang Phục Ma)
  assert.equal(raiseSkill(w, bot, 10), true);
  assert.equal(bot.skills.get(10), 1);
  assert.equal(bot.progress!.prog.skillPoints, initSkill - 1);
});

test('rankingSnapshot & rankCharacters giữ đúng trạng thái isBot và online', () => {
  const records: CharacterRecord[] = [
    { id: 'c-bot', name: 'BotA', owner: 'u1', faction: 'shaolin', series: 'kim', gender: 'male', level: 120, mapId: 53, x: 0, y: 0, money: 50_000, bot: true },
    { id: 'c-off', name: 'PlayerOff', owner: 'u2', faction: 'emei', series: 'thuy', gender: 'female', level: 90, mapId: 53, x: 0, y: 0, money: 20_000 },
  ];
  const snap = rankingSnapshot(records, [
    { id: 'c-bot', name: 'BotA', faction: 'shaolin', level: 125, exp: 500, money: 80_000 },
  ]);
  const ranked = rankCharacters(snap, 'level');
  assert.equal(ranked.length, 2);
  assert.deepEqual(ranked[0], { id: 'c-bot', name: 'BotA', faction: 'shaolin', level: 125, exp: 500, money: 80_000, isBot: true, online: true });
  assert.deepEqual(ranked[1], { id: 'c-off', name: 'PlayerOff', faction: 'emei', level: 90, exp: 0, money: 20_000, isBot: false, online: false });
});

test('setLevelDirect: tăng trực tiếp 147 -> 156, EXP về 0%, bù đủ tiềm năng/kỹ năng & fortuneOverride', () => {
  const notices: string[] = [];
  const w = makeWorld(notices);
  const bot = createPlayerSim({ id: 'bot-lv', faction: 'shaolin', series: 'kim', gender: 'male', level: 147 });
  bot.progress!.prog.exp = 123_456;
  const potBefore = bot.progress!.prog.potentialPoints;
  const skillBefore = bot.progress!.prog.skillPoints;

  assert.equal(setLevelDirect(w, bot, 147), false);
  assert.equal(setLevelDirect(w, bot, 100), false);

  assert.equal(setLevelDirect(w, bot, 156), true);
  assert.equal(bot.progress!.prog.level, 156);
  assert.equal(bot.a.level, 156);
  assert.equal(bot.progress!.prog.exp, 0);
  assert.equal(bot.progress!.prog.potentialPoints, potBefore + 45);
  assert.equal(bot.progress!.prog.skillPoints, skillBefore + 9);

  assert.equal(setLevelDirect(w, bot, 250), true);
  assert.equal(bot.progress!.prog.level, 200);
  assert.equal(setLevelDirect(w, bot, 201), false);

  bot.fortuneOverride = (bot.fortune ?? 0) + 5000;
  refreshStats(bot);
  assert.equal(bot.fortune, 5000);

  // Học & max cấp 20 toàn bộ kỹ năng 90/120/150 của Thiếu Lâm
  assert.equal(learnHighTierSkills(w, bot), true);
  for (const id of [318, 319, 321, 709, 1055, 1056]) {
    assert.equal(bot.skills.get(id), 20, `Kỹ năng #${id} phải đạt cấp 20`);
  }
  assert.equal(learnHighTierSkills(w, bot), false, 'Đã max tất cả thì không thay đổi nữa');
});

test('devReplaceEquipmentPreset: đổi sang Đồ xanh (mapping theo vũ khí), HKMP & bậc Hoàng Kim, xóa đồ cũ', () => {
  const notices: string[] = [];
  const w = makeWorld(notices);
  const gm = createPlayerSim({ id: 'gm-gear', faction: 'emei', series: 'thuy', gender: 'female', level: 150 });
  const bot = createPlayerSim({
    id: 'bot-gear',
    faction: 'shaolin',
    series: 'kim',
    gender: 'male',
    level: 150,
    equip: {
      armor: { uid: 'stale-armor', def: 'armor-0-1' },
      weapon: { uid: 'stale-weapon', def: 'melee-0-1' },
      horse: { uid: 'keep-horse', def: 'horse-60' },
    },
  });

  // 1. Đồ xanh theo vũ khí được chọn
  const staff = SHOP_ITEMS.smith.find(d => d.kind === 'melee' && d.type === 2) ?? SHOP_ITEMS.smith.find(d => d.kind === 'melee')!;
  assert.equal(devReplaceEquipmentPreset(w, gm, bot, 'green', undefined, staff.id), true);
  assert.equal(bot.equip!.weapon?.def, staff.id);
  assert.notEqual(bot.equip!.armor?.uid, 'stale-armor', 'Trang bị cũ phải bị xóa');
  for (const slot of MAGIC_SLOTS) {
    assert.equal(bot.equip![slot]?.q, QUALITY.magic, `Ô ${slot} phải là đồ xanh`);
  }
  assert.equal(bot.equip!.horse?.uid, 'keep-horse', 'Ngựa vẫn được giữ nguyên');

  // 2. Hoàng Kim môn phái
  assert.equal(devReplaceEquipmentPreset(w, gm, bot, 'hkmp'), true);
  assert.ok(Object.values(bot.equip!).some(it => it?.q === QUALITY.gold), 'Phải có trang bị Hoàng Kim môn phái');

  // 3. Bậc Vân Lộc & Tinh Sương
  assert.equal(devReplaceEquipmentPreset(w, gm, bot, 'vanloc'), true);
  assert.equal(ITEMS[bot.equip!.armor?.def ?? '']?.gold?.tier, 'vanloc');
  assert.equal(devReplaceEquipmentPreset(w, gm, bot, 'tinhsuong'), true);
  assert.equal(ITEMS[bot.equip!.armor?.def ?? '']?.gold?.tier, 'tinhsuong');
});

test('TongKimBehavior: không tự mặc đè trang bị khi bot có manualGear = true', async () => {
  const { TK_SIGNUP_MAP_ID, DEFAULT_BOT_SCENARIO } = await import('@vltk/shared');
  const { TongKimBehavior } = await import('../tools/bots/runner/TongKimBehavior.js');

  const sent: { type: string; msg: any }[] = [];
  const fakeBot: any = {
    name: 'bot-manual',
    mapId: TK_SIGNUP_MAP_ID,
    invVersion: 2,
    tkStateVersion: 2,
    money: 10_000_000,
    levels: { 10: 20 },
    bag: [{ uid: 'vl-1', def: 'vanloc-lenh', qty: 10 }],
    equip: {},
    sc: DEFAULT_BOT_SCENARIO,
    rand: () => 0.5,
    stats: {
      faction: 'shaolin',
      series: 'kim',
      manualGear: true,
      progress: { level: 150 },
    },
    tkState: {
      phase: 'closed',
      me: { camp: '', accum: 100_000 },
    },
    me: () => ({ id: 'bot-manual', faction: 'shaolin', gender: 'male', x: 4000, y: 4000, hp: 10000, maxHp: 10000, mp: 5000, maxMp: 5000, mounted: false, state: {} }),
    send: (type: string, msg: any) => { sent.push({ type, msg }); },
  };
  const behavior = new TongKimBehavior(fakeBot);
  behavior.onMap(0);
  fakeBot.invVersion = 3;
  fakeBot.tkStateVersion = 3;
  behavior.update(5000);

  const gearMsgs = sent.filter(m => m.type === 'equip' || m.type === 'vanloc' || m.type === 'buy');
  assert.equal(gearMsgs.length, 0, 'Bot có manualGear=true không được tự mua/đổi/mặc đè trang bị');
});
