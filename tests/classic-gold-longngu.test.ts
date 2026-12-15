import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  AutoPlay,
  BAG_SIZE,
  CLASSIC_GIFT_BOXES,
  CLASSIC_GOLD_ITEMS,
  CLASSIC_GOLD_SUITES,
  DEFAULT_AUTO,
  ITEMS,
  LONGNGU_STAGES,
  MAPS,
  SUITES,
  addToBag,
  combatRulesAt,
  createDefaultCharacterActivities,
  createItem,
  findDaTauMilestoneSpec,
  nextLongNguStage,
  pickNextAutoLongNguBranch,
  suiteSizeOf,
  type ActivityActionMsg,
  type ActivityStateMsg,
  type Bag,
} from '@vltk/shared';
import { ACTIVITY_NPC_SHEETS } from '../apps/client/src/art/jx/activity-npcs.gen.js';
import { JX_PARTS, JX_SHEETS } from '../apps/client/src/art/jx/data.gen.js';
import { useItem } from '../apps/server/src/world/inventory.js';
import type { Sim } from '../apps/server/src/world/entity.js';
import type { World } from '../apps/server/src/world/World.js';

const PUB = path.resolve(process.cwd(), 'apps/client/public/assets');

test('26 món trang bị cổ điển: đủ 4 bộ (41..44), Thiên Hoàng cấp 20+, không trùng suite cũ', () => {
  assert.equal(CLASSIC_GOLD_ITEMS.length, 26);
  assert.equal(suiteSizeOf(CLASSIC_GOLD_SUITES.thienhoang), 9);
  assert.equal(suiteSizeOf(CLASSIC_GOLD_SUITES.kimphong), 9);
  assert.equal(suiteSizeOf(CLASSIC_GOLD_SUITES.hiepcot), 4);
  assert.equal(suiteSizeOf(CLASSIC_GOLD_SUITES.nhutinh), 4);

  const thienHoang = SUITES[CLASSIC_GOLD_SUITES.thienhoang] ?? [];
  assert.equal(thienHoang.length, 9);
  for (const piece of thienHoang) {
    const reqLv = piece.req.find(([a]) => a === 'requirelevel')?.[1];
    assert.equal(reqLv, 20, `${piece.id} phải yêu cầu cấp 20`);
  }
});

test('100% icon túi đồ và sprite ngoại hình mặc (look 10,11,13,14) tồn tại trên đĩa', () => {
  for (const it of [...CLASSIC_GOLD_ITEMS, ...CLASSIC_GIFT_BOXES]) {
    const iconFile = path.join(PUB, `${it.icon}.webp`);
    assert.equal(fs.existsSync(iconFile), true, `Thiếu icon ${iconFile}`);
  }
  const looks = [10, 11, 13, 14];
  for (const sex of ['m', 'f'] as const) {
    for (const look of looks) {
      const parts = (look === 11 || look === 14) ? [0, 5, 6, 7] : [5, 6, 7];
      for (const p of parts) {
        const entry = JX_PARTS[sex]?.[p]?.[look];
        assert.ok(entry, `Thiếu JX_PARTS[${sex}][${p}][${look}]`);
        for (const act of ['FreeStand1', 'FreeAttack', 'MeleeWStand', 'RideStand']) {
          const key = entry[act];
          assert.ok(key && JX_SHEETS[key], `Thiếu JX_SHEETS[${key}]`);
          assert.equal(fs.existsSync(path.join(PUB, `${key}.webp`)), true, `Thiếu file ${key}.webp`);
        }
      }
    }
  }
});

test('Mở 4 Lễ bao trang bị: thành công khi đủ chỗ và từ chối giữ nguyên lễ bao khi đầy túi', () => {
  const notices: string[] = [];
  const fakeWorld = { hooks: { notify: (_s: Sim, msg: string) => notices.push(msg) } } as unknown as World;

  for (const boxDef of CLASSIC_GIFT_BOXES) {
    const bag: Bag = Array(BAG_SIZE).fill(null);
    const boxItem = createItem(boxDef, 'uid-box-1');
    addToBag(bag, boxItem);
    const sim = { bag, dead: false, a: { stallTitle: '' }, stats: { luck: 5 } } as unknown as Sim;
    const ok = useItem(fakeWorld, sim, 0);
    assert.equal(ok, true, `Mở ${boxDef.id} phải thành công`);
    assert.equal(bag.some(it => it?.uid === 'uid-box-1'), false, 'Lễ bao phải được tiêu thụ');
    const expectedCount = SUITES[boxDef.giftBox!.suite]!.length;
    const gotCount = bag.filter(Boolean).length;
    assert.equal(gotCount, expectedCount, `${boxDef.id} phải cho đúng ${expectedCount} món`);
  }

  // Trường hợp túi đầy
  const fullBag: Bag = Array(BAG_SIZE).fill(null);
  const filler = ITEMS['potion-2-5']!;
  for (let i = 0; i < BAG_SIZE; i++) fullBag[i] = createItem(filler, `fill-${i}`);
  const thBox = createItem(ITEMS['lebao-thienhoang']!, 'uid-box-full');
  fullBag[0] = thBox;
  const fullSim = { bag: fullBag, dead: false, a: { stallTitle: '' }, stats: { luck: 5 } } as unknown as Sim;
  const okFull = useItem(fakeWorld, fullSim, 0);
  assert.equal(okFull, false, 'Túi đầy không được mở lễ bao');
  assert.equal(fullBag[0]?.def, 'lebao-thienhoang', 'Túi đầy phải giữ nguyên lễ bao');
});

test('Mốc thưởng Dã Tẩu 50/70/100/150/170/200/500 trả đúng trang bị cổ điển', () => {
  assert.equal(findDaTauMilestoneSpec(50)?.classicSuite, CLASSIC_GOLD_SUITES.hiepcot);
  assert.equal(findDaTauMilestoneSpec(70)?.classicSuite, CLASSIC_GOLD_SUITES.nhutinh);
  assert.equal(findDaTauMilestoneSpec(100)?.classicSuite, CLASSIC_GOLD_SUITES.thienhoang);
  assert.equal(findDaTauMilestoneSpec(150)?.classicSuite, CLASSIC_GOLD_SUITES.hiepcot);
  assert.equal(findDaTauMilestoneSpec(170)?.classicSuite, CLASSIC_GOLD_SUITES.nhutinh);
  assert.equal(findDaTauMilestoneSpec(200)?.classicSuite, CLASSIC_GOLD_SUITES.thienhoang);
  const m500 = findDaTauMilestoneSpec(500);
  assert.equal(m500?.horseId, 'horse012');
  assert.equal(m500?.classicSuite, CLASSIC_GOLD_SUITES.thienhoang);
});

test('Chuỗi Long Ngũ: 15 chặng, bản đồ/tọa độ gốc hợp lệ (ngoài vùng an toàn), đủ 14 sprite boss & thưởng 9 Kim Phong + 3 Thiên Hoàng', () => {
  assert.equal(LONGNGU_STAGES.length, 15);
  const kpIds = new Set<string>();
  let thCount = 0;
  for (const stg of LONGNGU_STAGES) {
    const map = MAPS[stg.mapId];
    assert.ok(map && map.enabled !== false, `Map ${stg.mapId} (${stg.id}) phải tồn tại và bật`);
    assert.ok(stg.x >= 0 && stg.x < map.raw.size.width, `${stg.id} x=${stg.x} ngoài biên`);
    assert.ok(stg.y >= 0 && stg.y < map.raw.size.height, `${stg.id} y=${stg.y} ngoài biên`);
    assert.equal(combatRulesAt(map, { x: stg.x, y: stg.y }).safe, false, `${stg.id} phải đứng ngoài vùng an toàn`);
    const sheetMap = ACTIVITY_NPC_SHEETS[stg.sprite];
    assert.ok(sheetMap, `Thiếu ACTIVITY_NPC_SHEETS[${stg.sprite}]`);
    for (const act of ['stand', 'run', 'attack1', 'wound', 'die'] as const) {
      const key = sheetMap[act];
      assert.ok(key, `Thiếu action ${act} cho ${stg.sprite}`);
      assert.equal(fs.existsSync(path.join(PUB, `${key}.webp`)), true, `Thiếu file ${key}.webp`);
    }
    if (stg.rewardItemId) {
      assert.ok(ITEMS[stg.rewardItemId], `Thiếu vật phẩm ${stg.rewardItemId}`);
      kpIds.add(stg.rewardItemId);
    }
    if (stg.rewardRandomSuite === CLASSIC_GOLD_SUITES.thienhoang) thCount++;
  }
  assert.equal(kpIds.size, 9, '3 nhánh phải thưởng đủ 9 món Kim Phong khác nhau');
  assert.equal(thCount, 3, '3 nhánh mốc 60 phải thưởng 3 lượt Thiên Hoàng');

  const branches = { chinh: 0, trung: 0, ta: 0 };
  assert.equal(pickNextAutoLongNguBranch(branches, 19), null);
  assert.equal(pickNextAutoLongNguBranch(branches, 20), 'chinh');
  assert.equal(pickNextAutoLongNguBranch(branches, 20, new Set(['chinh-20'])), 'trung');
  branches.chinh = 1;
  assert.equal(nextLongNguStage(branches, 'chinh')?.reqLevel, 30);
  assert.equal(pickNextAutoLongNguBranch(branches, 25), 'trung');
});

test('AutoPlay Long Ngũ: nhận → dịch chuyển → ưu tiên boss ln_ → trả nhiệm vụ, < 30 msg/s', () => {
  const sent: ActivityActionMsg[] = [];
  const casts: string[] = [];
  const npcPos = { x: MAPS[162].raw.entry.x, y: MAPS[162].raw.entry.y };
  let mapId = 162; // Đứng ngay trong vùng an toàn thành Đại Lý (cùng map với Boss Mạc Sầu ngoại thành)
  let inSafe = true;
  const actState: ActivityStateMsg = {
    me: createDefaultCharacterActivities('2026-12-15'),
    satThuTokens: 0,
    shxtPieces: 0,
    luckyItems: 0,
    pld: { phase: 'closed', remainSec: 0, boatMapIds: [], playersOnBoats: 0, aliveMobs: 0, bossSpawned: false, bossAlive: false, schedule: [] },
    vuotAi: { phase: 'closed', remainSec: 0, inRoom: false, wave: 0, totalWaves: 28, aliveMobs: 0, schedule: [] },
  };

  const bossActor = {
    id: 'ln_chinh-20_1',
    isSelf: false,
    x: 14528,
    y: 2144,
    state: { kind: 'monster', level: 20, hp: 5000, maxHp: 5000, mp: 0, maxMp: 0, boss: 1, sprite: 'enemy173', name: 'Boss Mạc Sầu (Long Ngũ)', faction: '', team: '', teamLeader: false, anim: 'idle', pk: 0, camp: '', mounted: false, series: 2 },
  };

  const self = {
    id: 'p1',
    isSelf: true,
    x: npcPos.x,
    y: npcPos.y,
    state: { kind: 'player', level: 25, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, boss: false, sprite: 'man', name: 'Tester', faction: 'shaolin', team: '', teamLeader: false, anim: 'idle', pk: 0, camp: 'zheng', mounted: false, series: 0 },
  };

  const auto = new AutoPlay({
    self: () => self as never,
    actors: () => (mapId === 162 && !inSafe ? [bossActor as never] : []),
    drops: () => [],
    bag: () => Array(BAG_SIZE).fill(null),
    learnedSkills: () => new Set([1]),
    usable: () => true,
    skillAt: () => 1,
    ready: () => true,
    cost: () => 0,
    range: () => 200,
    melee: () => false,
    equip: () => ({}),
    money: () => 10_000,
    safe: () => inSafe,
    mapId: () => mapId,
    longNguNpc: () => (inSafe ? npcPos : null),
    activityState: () => actState,
    activityAction: (msg) => {
      sent.push(msg);
      if (msg.op === 'longnguAccept') {
        const b = msg.branch ?? 'chinh';
        const next = nextLongNguStage(actState.me.longNgu.branches, b);
        if (next) actState.me.longNgu.active = { stageId: next.id, branch: b, killed: false };
      }
      if (msg.op === 'longnguTeleport') {
        const cur = actState.me.longNgu.active;
        const stg = cur ? LONGNGU_STAGES.find(s => s.id === cur.stageId) : undefined;
        mapId = stg?.mapId ?? 162;
        self.x = stg?.x ?? 14528;
        self.y = stg?.y ?? 2144;
        inSafe = false;
      }
      if (msg.op === 'longnguComplete') {
        const cur = actState.me.longNgu.active;
        if (cur) actState.me.longNgu.branches[cur.branch]++;
        actState.me.longNgu.active = null;
      }
    },
    move: () => {},
    cast: (_s, target) => { if (target) casts.push(target.id); },
    pickup: () => {},
    buy: () => {},
    use: () => {},
    sell: () => {},
    sellBatch: () => {},
    sort: () => {},
    goTown: () => { mapId = 162; inSafe = true; self.x = npcPos.x; self.y = npcPos.y; },
    train: () => {},
    respawn: () => {},
    mount: () => {},
    aura: () => {},
    stop: () => {},
    notice: () => {},
  });

  const opts = { ...DEFAULT_AUTO, autoLongNgu: true, autoSkipBoss: true, autoPriority: 'blue' as const };
  auto.start();
  let t = 1000;
  for (let i = 0; i < 40; i++) {
    t += 500;
    auto.update(t, opts);
    if (casts.length && actState.me.longNgu.active) {
      actState.me.longNgu.active.killed = true;
      mapId = 162;
      inSafe = true;
      self.x = npcPos.x;
      self.y = npcPos.y;
    }
  }

  assert.equal(sent[0]?.op, 'longnguAccept');
  assert.ok(sent.some(m => m.op === 'longnguTeleport'));
  assert.ok(casts.includes('ln_chinh-20_1'), 'Phải ưu tiên đánh boss Long Ngũ dù bật autoSkipBoss & blue');
  assert.ok(sent.some(m => m.op === 'longnguComplete'));
  assert.equal(actState.me.longNgu.branches.chinh, 1);
  assert.ok(sent.length < 10, `Gói tin gửi (${sent.length}) phải xa dưới ngưỡng 30 msg/s`);
});
