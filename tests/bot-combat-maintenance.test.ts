import assert from 'node:assert/strict';
import test from 'node:test';
import { C2S, DEFAULT_AUTO, getSkill, isBotSingleSkillGrind, normalizeBotScenario, S2C, starterEquipment } from '../packages/shared/src/index.js';
import { BotClient, type RunStats } from '../tools/bots/runner/BotClient.js';
import { makeBehavior } from '../tools/bots/runner/behaviors.js';

function rig(faction = 'shaolin', levels: Record<number, number> = { 1: 1, 2: 1, 53: 1, 319: 20 }) {
  const sc = normalizeBotScenario({ buffVersion: 1, auto: { ...DEFAULT_AUTO, autoMap: false, autoBuff: false,
    autoPickup: false, autoMoney: false, autoHp: 0, autoMp: 0, autoJunk: false } });
  const stats: RunStats = { orders: 0, dropped: 0, deaths: 0, rejoins: 0, transfers: 0, errors: 0, lastError: '' };
  const bot = new BotClient({ username: 'test', token: '', charId: 'test', mapId: 140 }, sc, () => 0, stats);
  const self = { kind: 'player', faction, gender: 'male', level: 150, hp: 10000, maxHp: 10000, mp: 10000, maxMp: 10000,
    mounted: true, states: [] as number[], x: 0, y: 0, boss: 0, sprite: '' };
  const enemy = { ...self, kind: 'monster', mounted: false, x: 100 };
  bot.room = { sessionId: 'self', state: { actors: new Map([['self', self], ['enemy', enemy]]) } } as any;
  bot.online = true; bot.levels = levels;
  const weapon = starterEquipment(faction, 'male').weapon!;
  bot.equip = { weapon: { uid: 'weapon', def: weapon } };
  const sent: { type: string; msg: any }[] = [];
  bot.send = (type, msg) => { sent.push({ type, msg }); };
  bot.host.safe = () => false;
  (bot as any).layoutBar();
  bot.behavior = makeBehavior(bot, sc); bot.behavior.onMap(0);
  return { bot, self, enemy, sent, sc };
}

test('grinding requests dismount, waits for server acknowledgement without attack spam, then uses the learned 90 skill', () => {
  const r = rig(); r.sent.length = 0;
  r.bot.behavior.update(1000);
  assert.deepEqual(r.sent, [{ type: C2S.mount, msg: { on: false } }]);
  r.bot.behavior.update(1250); assert.equal(r.sent.length, 1);
  r.bot.behavior.update(2100); assert.equal(r.sent.filter(x => x.type === C2S.mount).length, 2);
  assert.equal(r.sent.filter(x => x.type === C2S.cast).length, 0);
  r.self.mounted = false; r.bot.behavior.update(2400);
  assert.equal(r.sent.find(x => x.type === C2S.cast)?.msg.skill, 319);
  assert.equal(r.self.mounted, false);
});

test('learned 150 attack works after dismount and basic variants never enter a rotation with faction attacks', () => {
  const r = rig('wudang', { 1: 1, 2: 1, 53: 1, 153: 20, 365: 20, 1079: 20 });
  r.bot.behavior.update(1000); assert.ok(r.sent.some(x => x.type === C2S.mount));
  r.self.mounted = false;
  for (let i = 0; i < 30; i++) r.bot.behavior.update(2000 + i * 1000);
  const ids = r.sent.filter(x => x.type === C2S.cast).map(x => x.msg.skill);
  assert.ok(ids.includes(1079));
  assert.ok(ids.length > 1);
  assert.ok(ids.every(id => getSkill(id)?.pack !== 'common'));
});

test('mounted-compatible combat stays mounted; town, death and social-only activity do not dismount', () => {
  const r = rig('wudu', { 1: 1, 2: 1, 53: 1, 355: 20 });
  r.bot.behavior.update(1000); assert.ok(r.sent.some(x => x.type === C2S.cast && x.msg.skill === 355));
  assert.ok(!r.sent.some(x => x.type === C2S.mount));
  for (const mode of ['town', 'dead', 'social'] as const) {
    const t = rig();
    if (mode === 'town') t.bot.host.safe = () => true;
    if (mode === 'dead') t.self.hp = 0;
    if (mode === 'social') t.bot.behavior = makeBehavior(t.bot, normalizeBotScenario({ activities: { grind: false } }));
    t.sent.length = 0; t.bot.behavior.update(1000);
    assert.ok(!t.sent.some(x => x.type === C2S.mount), mode);
  }
});

test('an unmounted upkeep field can request dismount without an enemy only when auto buff is enabled', () => {
  const r = rig('huashan', { 1: 1, 1376: 20 });
  r.sc.auto.autoBuff = true; (r.bot.room!.state as any).actors.delete('enemy');
  (r.bot as any).actorCache.at = -1; // room-state removal must be visible to this synchronous fixture
  r.sent.length = 0; r.bot.behavior.update(1000);
  assert.ok(r.sent.some(x => x.type === C2S.mount));
  r.self.mounted = false; r.bot.behavior.update(2000);
  assert.ok(r.sent.some(x => x.type === C2S.cast && x.msg.skill === 1376));
  const off = rig('huashan', { 1: 1, 1376: 20 });
  (off.bot.room!.state as any).actors.delete('enemy'); off.bot.behavior.update(1000);
  assert.ok(!off.sent.some(x => x.type === C2S.mount));
});

test('dismount waiting still allows healing and death handling; distant travel keeps the horse', () => {
  const r = rig(); r.sc.auto.autoHp = 50;
  r.self.hp = 10; r.bot.bag = [{ uid: 'potion', def: 'potion-2-5' }];
  r.bot.behavior.update(1000);
  assert.ok(r.sent.some(x => x.type === C2S.use));
  assert.ok(r.sent.some(x => x.type === C2S.mount));
  r.self.hp = 0; r.bot.behavior.update(2000); r.bot.behavior.update(8000);
  assert.ok(r.sent.some(x => x.type === C2S.respawn));
  const travel = rig(); travel.enemy.x = 2000; (travel.bot as any).actorCache.at = -1;
  travel.bot.behavior.update(1000);
  assert.ok(!travel.sent.some(x => x.type === C2S.mount));
});

test('mounted bot keeps strongest noHorse faction attack on bar and dismounts instead of falling back to bare hands', () => {
  const r = rig('tianwang', { 1: 1, 2: 1, 53: 1, 23: 10, 30: 10, 35: 10 });
  r.bot.equip = { weapon: { uid: 'w-spear', def: 'melee-3-1' } };
  (r.bot as any).layoutBar();
  assert.equal(r.bot.left, 35, 'strongest faction attack must stay in left hand even while mounted');

  r.sent.length = 0;
  r.bot.behavior.update(1000);
  assert.deepEqual(r.sent, [{ type: C2S.mount, msg: { on: false } }]);
  assert.equal(r.sent.some(x => x.type === C2S.cast && x.msg.skill === 1), false, 'must never cast bare-hand attack while mounted');

  r.self.mounted = false;
  r.bot.behavior.update(2200);
  assert.equal(r.sent.some(x => x.type === C2S.cast && x.msg.skill === 35), true);
});

test('isBotSingleSkillGrind identifies Thiếu Lâm, Thiên Vương, Thiên Nhẫn Thương pháp and excludes Ma Nhẫn / other factions', () => {
  assert.equal(isBotSingleSkillGrind('shaolin', { 14: 20 }), true);
  assert.equal(isBotSingleSkillGrind('shaolin', { 10: 20, 11: 20 }), true);
  assert.equal(isBotSingleSkillGrind('shaolin', { 19: 20, 321: 20 }), true);
  assert.equal(isBotSingleSkillGrind('tianwang', { 30: 20, 35: 20 }), true);
  assert.equal(isBotSingleSkillGrind('tianwang', { 37: 20, 322: 20 }), true);
  assert.equal(isBotSingleSkillGrind('tianwang', { 29: 20, 325: 20 }), true);
  assert.equal(isBotSingleSkillGrind('tianren', { 132: 20, 141: 20 }, 3), true);
  assert.equal(isBotSingleSkillGrind('tianren', {}, 3), true);
  assert.equal(isBotSingleSkillGrind('tianren', {}), true); // mặc định tân thủ theo tuyến spear
  assert.equal(isBotSingleSkillGrind('tianren', { 131: 20, 145: 20, 148: 20, 362: 20 }), false);
  assert.equal(isBotSingleSkillGrind('tianren', { 136: 20, 391: 20 }), false);
  assert.equal(isBotSingleSkillGrind('wudang', { 153: 20, 365: 20 }), false);
  assert.equal(isBotSingleSkillGrind('emei', { 80: 20 }), false);
});

function rigGrindScenario(
  faction: string,
  levels: Record<number, number>,
  weaponDef: string | null,
  level = 90,
) {
  const sc = normalizeBotScenario({
    buffVersion: 1,
    activities: { grind: true },
    auto: {
      ...DEFAULT_AUTO,
      autoRotate: true,
      autoMap: false,
      autoBuff: false,
      autoPickup: false,
      autoMoney: false,
      autoHp: 0,
      autoMp: 0,
      autoJunk: false,
    },
  });
  const stats: RunStats = { orders: 0, dropped: 0, deaths: 0, rejoins: 0, transfers: 0, errors: 0, lastError: '' };
  const bot = new BotClient({ username: 'bot_single', token: '', charId: 'bot_single', mapId: 140 }, sc, () => 0, stats);
  const self = {
    kind: 'player', faction, gender: 'male', level, hp: 10000, maxHp: 10000, mp: 10000, maxMp: 10000,
    mounted: false, states: [] as number[], x: 0, y: 0, boss: 0, sprite: '',
  };
  const enemy = { ...self, kind: 'monster', level: 50, x: 80 };
  bot.room = { sessionId: 'self', state: { actors: new Map([['self', self], ['enemy', enemy]]) }, send: () => {} } as any;
  bot.online = true;
  bot.levels = levels;
  bot.equip = weaponDef ? { weapon: { uid: 'w-1', def: weaponDef } } : {};
  const sent: { type: string; msg: any }[] = [];
  bot.send = (type, msg) => { sent.push({ type, msg }); };
  bot.host.safe = () => false;
  (bot as any).layoutBar();
  bot.behavior = makeBehavior(bot, sc);
  bot.behavior.onMap(0);
  return { bot, self, enemy, sent, sc };
}

test('Thiếu Lâm, Thiên Vương, Thiên Nhẫn Thương pháp bots only cast 1 main skill (no rotation) even when autoRotate=true', () => {
  const cases: { label: string; faction: string; levels: Record<number, number>; weapon: string | null; level: number; expected: number }[] = [
    { label: 'Thiếu Lâm Quyền lv90', faction: 'shaolin', levels: { 14: 20, 20: 10, 271: 20, 318: 20 }, weapon: null, level: 90, expected: 318 },
    { label: 'Thiếu Lâm Quyền lv45', faction: 'shaolin', levels: { 14: 20, 20: 10 }, weapon: null, level: 45, expected: 14 },
    { label: 'Thiên Vương Thương lv90', faction: 'tianwang', levels: { 30: 20, 35: 20, 40: 10, 41: 20, 323: 20 }, weapon: 'melee-3-1', level: 90, expected: 323 },
    { label: 'Thiên Vương Thương lv45', faction: 'tianwang', levels: { 30: 20, 35: 20, 40: 10 }, weapon: 'melee-3-1', level: 45, expected: 35 },
    { label: 'Thiên Nhẫn Thương lv90', faction: 'tianren', levels: { 132: 20, 135: 20, 141: 20, 142: 20, 361: 20 }, weapon: 'melee-3-1', level: 90, expected: 361 },
  ];

  for (const c of cases) {
    const r = rigGrindScenario(c.faction, c.levels, c.weapon, c.level);
    assert.equal(r.bot.autoSettings.autoRotate, false, `${c.label}: autoRotate must be false`);
    assert.equal(r.bot.left, c.expected, `${c.label}: left skill must be ${c.expected}`);
    assert.deepEqual(r.bot.attacks(), [c.expected], `${c.label}: attacks() must only contain main skill`);
    for (let i = 0; i < 12; i++) r.bot.behavior.update(1000 + i * 1000);
    const castSkills = r.sent.filter(x => x.type === C2S.cast).map(x => x.msg.skill);
    assert.ok(castSkills.length > 0, `${c.label}: expected casts`);
    assert.ok(castSkills.every(id => id === c.expected), `${c.label}: castSkills=${castSkills.join(',')} must all be ${c.expected}`);
  }

  // Thiên Nhẫn Ma Nhẫn (không cầm thương) vẫn xoay chiêu bình thường
  const maNhan = rigGrindScenario('tianren', { 131: 20, 145: 20, 138: 20, 148: 20, 362: 20 }, null, 90);
  assert.equal(maNhan.bot.autoSettings.autoRotate, true);
  assert.ok(maNhan.bot.attacks().length > 1);
  for (let i = 0; i < 20; i++) maNhan.bot.behavior.update(1000 + i * 1000);
  const maNhanCasts = new Set(maNhan.sent.filter(x => x.type === C2S.cast).map(x => x.msg.skill));
  assert.ok(maNhanCasts.size > 1, 'Thiên Nhẫn Ma Nhẫn still rotates skills');
});

test('BotClient syncs C2S.autoConfig once when skills arrive after S2C.autoConfig and flips autoRotate to false', () => {
  const sc = normalizeBotScenario({ buffVersion: 1, auto: { ...DEFAULT_AUTO, autoRotate: true } });
  const stats: RunStats = { orders: 0, dropped: 0, deaths: 0, rejoins: 0, transfers: 0, errors: 0, lastError: '' };
  const bot = new BotClient({ username: 'bot_sync', token: '', charId: 'bot_sync', mapId: 140 }, sc, () => 0, stats);
  const handlers = new Map<string, (msg: any) => void>();
  const directSent: { type: string; msg: any }[] = [];
  const delayedSent: { type: string; msg: any }[] = [];
  const self = {
    kind: 'player', faction: 'tianren', gender: 'male', level: 90, hp: 10000, maxHp: 10000, mp: 10000, maxMp: 10000,
    mounted: false, states: [] as number[], x: 0, y: 0, boss: 0, sprite: '',
  };
  const fakeRoom = {
    sessionId: 'self',
    state: { actors: new Map([['self', self]]) },
    onMessage: (t: string, cb: (m: any) => void) => handlers.set(t, cb),
    onLeave: () => {},
    onError: () => {},
    send: (type: string, msg: any) => directSent.push({ type, msg }),
  } as any;
  bot.behavior = makeBehavior(bot, sc);
  bot.send = (type, msg) => { delayedSent.push({ type, msg }); };
  (bot as any).wire(fakeRoom);

  // Lúc mới nhận S2C.autoConfig chưa có vũ khí/kỹ năng -> nếu Thiên Nhẫn chưa có skill mặc định đã là spear -> autoRotate=false;
  // thử với trường hợp nhận skill Ma Nhẫn rồi đổi sang cầm Thương để kiểm tra sync đúng 1 lần khi đổi trạng thái:
  handlers.get(S2C.skills)?.({ levels: { 131: 20, 145: 20, 148: 20, 362: 20 }, bonus: {} });
  handlers.get(S2C.autoConfig)?.({ enabled: true, settings: { ...DEFAULT_AUTO, autoRotate: true }, revision: 1 });
  assert.equal(directSent.find(x => x.type === C2S.autoConfig)?.msg.settings.autoRotate, true);

  // Nhận thêm vũ khí Thương -> layoutBar() phát hiện autoRotate chuyển sang false và gửi C2S.autoConfig đúng 1 lần
  handlers.get(S2C.inventory)?.({ bag: [], equip: { weapon: { uid: 'w1', def: 'melee-3-1' } }, money: 0 });
  handlers.get(S2C.inventory)?.({ bag: [], equip: { weapon: { uid: 'w1', def: 'melee-3-1' } }, money: 0 });
  const syncMsgs = delayedSent.filter(x => x.type === C2S.autoConfig);
  assert.equal(syncMsgs.length, 1);
  assert.equal(syncMsgs[0].msg.settings.autoRotate, false);
});
