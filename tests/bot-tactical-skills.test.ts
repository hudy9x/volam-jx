import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AutoPlay,
  DEFAULT_AUTO,
  autoBuffSkills,
  pickTacticalSkill,
  TACTICAL_GAP_MS,
  TACTICAL_SKILL_IDS,
  type AutoActor,
  type AutoHost,
  type TacticalContext,
} from '../packages/shared/src/index.js';

function baseCtx(overrides: Partial<TacticalContext> = {}): TacticalContext {
  return {
    me: { x: 1000, y: 1000, hp: 10_000, maxHp: 10_000, mounted: false, states: [] },
    target: null,
    enemies: [],
    retreatAnchor: { x: 200, y: 1000 },
    readyIgnoreMount: () => false,
    ...overrides,
  };
}

test('autoBuffSkills loại bỏ 713, 715 và 716 khỏi vòng buff duy trì', () => {
  const buffs = autoBuffSkills([100, 109, 713, 150, 715, 157, 716]);
  assert.deepEqual(buffs, [100, 109, 150, 157]);
});

test('Thiên Nhẫn #715 (Ma Âm Phệ Phách): chỉ kích hoạt khi có địch không phải trụ trong tầm <= 180 px', () => {
  // Không có địch -> không cast
  assert.equal(pickTacticalSkill(baseCtx({ readyIgnoreMount: id => id === 715 })), null);

  // Chỉ có Trụ trong tầm 150 px -> không cast
  const onlyTower = pickTacticalSkill(baseCtx({
    enemies: [{ id: 't1', x: 1120, y: 1000, isTower: true }],
    readyIgnoreMount: id => id === 715,
  }));
  assert.equal(onlyTower, null);

  // Địch ở 220 px (> 180 px) -> không cast
  const tooFar = pickTacticalSkill(baseCtx({
    enemies: [{ id: 'e1', x: 1220, y: 1000, isPlayer: true }],
    readyIgnoreMount: id => id === 715,
  }));
  assert.equal(tooFar, null);

  // Địch ở 150 px -> cast 715
  const hit = pickTacticalSkill(baseCtx({
    enemies: [{ id: 'e1', x: 1150, y: 1000, isPlayer: true }],
    readyIgnoreMount: id => id === 715,
  }));
  assert.equal(hit?.skill, TACTICAL_SKILL_IDS.MA_AM_PHE_PHACH);
  assert.equal(hit?.reason, 'cc');
});

test('Thúy Yên #713 (Ngự Tuyết Ẩn): tàng hình thoát thân khi HP < 50% và tàng hình áp sát người chơi', () => {
  // Thoát thân khi HP < 50% có địch gần + yêu cầu xuống ngựa nếu đang cưỡi
  const escape = pickTacticalSkill(baseCtx({
    me: { x: 1000, y: 1000, hp: 4000, maxHp: 10_000, mounted: true, states: [] },
    enemies: [{ id: 'e1', x: 1300, y: 1000, isPlayer: true }],
    readyIgnoreMount: id => id === 713,
  }));
  assert.equal(escape?.skill, 713);
  assert.equal(escape?.reason, 'escape');
  assert.equal(escape?.needDismount, true);

  // Tàng hình áp sát người chơi ở 240-650 px khi HP >= 50%
  const stealthEngage = pickTacticalSkill(baseCtx({
    target: { id: 'e1', x: 1400, y: 1000, isPlayer: true },
    enemies: [{ id: 'e1', x: 1400, y: 1000, isPlayer: true }],
    readyIgnoreMount: id => id === 713,
  }));
  assert.equal(stealthEngage?.skill, 713);
  assert.equal(stealthEngage?.reason, 'stealth');

  // Đang có state 713 -> không spam lại
  const alreadyHidden = pickTacticalSkill(baseCtx({
    me: { x: 1000, y: 1000, hp: 4000, maxHp: 10_000, states: [713] },
    enemies: [{ id: 'e1', x: 1300, y: 1000, isPlayer: true }],
    readyIgnoreMount: id => id === 713,
  }));
  assert.equal(alreadyHidden, null);
});

test('Võ Đang #716 (Xuất Ứ Bất Nhiễm): giải debuff hoặc bật trong giao tranh nguy hiểm, bỏ qua khi đã có #738 hoặc đứng yên', () => {
  // Đứng yên không có địch -> không spam
  assert.equal(pickTacticalSkill(baseCtx({ readyIgnoreMount: id => id === 716 })), null);

  // Dính debuff (vd 720 Hỗn Thiên Khí Công_Quyết Chú) -> cast 716
  const onDebuff = pickTacticalSkill(baseCtx({
    me: { x: 1000, y: 1000, hp: 9000, maxHp: 10_000, states: [720] },
    readyIgnoreMount: id => id === 716,
  }));
  assert.equal(onDebuff?.skill, 716);
  assert.equal(onDebuff?.reason, 'cleanse');

  // Giao tranh HP < 75% có địch gần -> cast 716
  const inDanger = pickTacticalSkill(baseCtx({
    me: { x: 1000, y: 1000, hp: 7000, maxHp: 10_000, states: [] },
    enemies: [{ id: 'e1', x: 1200, y: 1000, isPlayer: true }],
    readyIgnoreMount: id => id === 716,
  }));
  assert.equal(inDanger?.skill, 716);

  // Đã có buff miễn nhiễm #738 -> không cast
  const immune = pickTacticalSkill(baseCtx({
    me: { x: 1000, y: 1000, hp: 7000, maxHp: 10_000, states: [720, 738] },
    enemies: [{ id: 'e1', x: 1200, y: 1000, isPlayer: true }],
    readyIgnoreMount: id => id === 716,
  }));
  assert.equal(immune, null);
});

test('Đường Môn #710 (Mê Ảnh Tung): lướt về phía retreatAnchor khi bị áp sát hoặc HP < 45%', () => {
  const act = pickTacticalSkill(baseCtx({
    me: { x: 1000, y: 1000, hp: 8000, maxHp: 10_000 },
    enemies: [{ id: 'e1', x: 1120, y: 1000, isPlayer: true }],
    retreatAnchor: { x: 200, y: 1000 },
    readyIgnoreMount: id => id === 710,
  }));
  assert.equal(act?.skill, 710);
  assert.equal(act?.reason, 'escape');
  assert.ok(act!.x < 1000, 'lướt về phía retreatAnchor bên trái');
});

test('Thiên Vương #40 (Đoạn Hồn Thích) & Tiêu Dao #2118 (Táp Đạp Lưu Tinh): lao áp sát và lướt chạy trốn', () => {
  const dash = pickTacticalSkill(baseCtx({
    target: { id: 'e1', x: 1160, y: 1000, isPlayer: true },
    enemies: [{ id: 'e1', x: 1160, y: 1000, isPlayer: true }],
    readyIgnoreMount: id => id === 40,
  }));
  assert.equal(dash?.skill, 40);
  assert.equal(dash?.reason, 'engage');
  assert.equal(dash?.targetId, 'e1');
  assert.equal(dash?.lock, true);

  const xyEngage = pickTacticalSkill(baseCtx({
    me: { x: 1000, y: 1000, hp: 9000, maxHp: 10_000, mounted: true, sp: 3 },
    target: { id: 'e1', x: 1250, y: 1000, isPlayer: true },
    enemies: [{ id: 'e1', x: 1250, y: 1000, isPlayer: true }],
    readyIgnoreMount: id => id === 2118,
  }));
  assert.equal(xyEngage?.skill, 2118);
  assert.equal(xyEngage?.reason, 'engage');
  assert.equal(xyEngage?.needDismount, true);
  assert.ok(xyEngage!.x > 1100 && xyEngage!.x < 1250, 'lướt áp sát về phía mục tiêu');

  const xyEscape = pickTacticalSkill(baseCtx({
    me: { x: 1000, y: 1000, hp: 3000, maxHp: 10_000, sp: 3 },
    enemies: [{ id: 'e1', x: 1180, y: 1000, isPlayer: true }],
    retreatAnchor: { x: 200, y: 1000 },
    readyIgnoreMount: id => id === 2118,
  }));
  assert.equal(xyEscape?.skill, 2118);
  assert.equal(xyEscape?.reason, 'escape');
  assert.ok(xyEscape!.x < 1000, 'lướt thoát về phía retreatAnchor');
});

test('AutoPlay.tactical giãn nhịp TACTICAL_GAP_MS và kích hoạt kỹ năng chiến thuật khi giao tranh', () => {
  const casts: number[] = [];
  const self: AutoActor = {
    id: 'self',
    x: 1000,
    y: 1000,
    isSelf: true,
    state: {
      kind: 'player',
      level: 150,
      hp: 9000,
      maxHp: 10_000,
      mp: 1000,
      maxMp: 1000,
      boss: false,
      sprite: '',
      states: [],
    },
  };
  const enemy: AutoActor = {
    id: 'e1',
    x: 1120,
    y: 1000,
    isSelf: false,
    state: {
      kind: 'player',
      level: 150,
      hp: 5000,
      maxHp: 5000,
      mp: 1000,
      maxMp: 1000,
      boss: false,
      sprite: '',
      pk: 1,
      camp: 'evil',
    },
  };
  const host: AutoHost = {
    learnedSkills: () => [715, 362],
    aura: () => {},
    self: () => self,
    actors: () => [self, enemy],
    safe: () => false,
    hostile: t => t.id === 'e1',
    skillAt: slot => (slot === 'left' ? 362 : null),
    usable: () => true,
    usableIgnoreMount: () => true,
    ready: () => true,
    cost: () => 20,
    range: () => 500,
    melee: () => false,
    cast: skill => { casts.push(skill); },
    move: () => {},
    bag: () => [],
    money: () => 0,
    use: () => {},
    sell: () => {},
    buy: () => {},
    drops: () => [],
    pickup: () => {},
    train: () => {},
    goTown: () => {},
    respawn: () => {},
    notice: () => {},
    stop: () => {},
  };

  const auto = new AutoPlay(host);
  const opts = { ...DEFAULT_AUTO, autoBuff: true, autoPk: true };
  auto.start();
  auto.update(2000, opts);
  auto.update(2000 + TACTICAL_GAP_MS - 100, opts);
  assert.equal(casts.filter(id => id === 715).length, 1, 'không spam #715 trong khoảng giãn nhịp');
});
