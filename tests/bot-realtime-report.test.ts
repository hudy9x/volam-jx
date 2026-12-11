import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ITEMS, MAPS, QUALITY, createGold, createItem, expToNext, newProgress,
} from '@vltk/shared';
import { buildBotInspect, buildBotReportEntry } from '../apps/server/src/dev/botAdmin.js';
import type { CharacterRecord } from '../apps/server/src/account/db.js';

function baseChar(overrides: Partial<CharacterRecord> = {}): CharacterRecord {
  const prog = newProgress();
  prog.level = 25;
  prog.exp = 1234;
  return {
    id: 'c-1',
    owner: 'botfixed_219',
    name: 'Thích Minh Tâm',
    faction: 'shaolin',
    gender: 'male',
    series: 'kim',
    level: 25,
    mapId: 53,
    x: MAPS[53]!.raw.entry.x,
    y: MAPS[53]!.raw.entry.y,
    money: 45_000,
    knb: 2,
    progress: prog,
    equip: {},
    bag: Array(60).fill(null),
    ...overrides,
  };
}

test('buildBotReportEntry đọc đúng thông tin offline, EXP, tọa độ & phân loại hoạt động', () => {
  const char = baseChar({
    activities: {
      dayKey: '2026-12-11',
      satThu: { targetBossId: null, completedToday: 0, totalCompleted: 0 },
      daTau: {
        active: {
          id: 'dt-1', kind: 'kill', title: 'Diệt 20 quái', desc: 'Diệt quái',
          mapId: 56, target: 20, progress: 7, rewardExp: 5000, rewardMoney: 1000,
        },
        completedToday: 1,
        streak: 3,
        totalCompleted: 10,
        claimedMilestones: [],
      },
      luckyNumber: { spinsToday: 0, totalSpins: 0, totalWins: 0 },
      phongLangDo: { runsToday: 0, bossKills: 0 },
      vuotAi: { completedToday: 0, totalCleared: 0 },
    },
  });
  const entry = buildBotReportEntry('botfixed_219', char);
  assert.equal(entry.online, false);
  assert.equal(entry.level, 25);
  assert.equal(entry.exp, 1234);
  assert.equal(entry.expToNext, expToNext(25));
  assert.equal(entry.mapId, 53);
  assert.equal(entry.activityKind, 'datau');
  assert.match(entry.questLabel, /Diệt 20 quái \(7\/20\) · Chuỗi 3/);

  const liveSim: any = {
    money: 99_000,
    knb: 5,
    equip: { weapon: createItem(ITEMS['melee-1'] ?? Object.values(ITEMS).find(d => d.kind === 'melee')!, 'u1') },
    progress: { prog: { ...newProgress(), level: 120, exp: 500, added: { str: 100, dex: 50, vit: 50, eng: 20 }, potentialPoints: 10, skillPoints: 2 } },
    a: {
      x: 1234.6,
      y: 5678.2,
      hp: 800,
      maxHp: 1000,
      mp: 400,
      maxMp: 500,
      faction: 'shaolin',
      series: 'kim',
      stallTitle: 'Bán đồ VIP',
    },
  };
  const onlineEntry = buildBotReportEntry('botfixed_219', char, { w: { meta: MAPS[37]! } as any, sim: liveSim });
  assert.equal(onlineEntry.online, true);
  assert.equal(onlineEntry.level, 120);
  assert.equal(onlineEntry.x, 1235);
  assert.equal(onlineEntry.y, 5678);
  assert.equal(onlineEntry.activityKind, 'stall');
  assert.equal(onlineEntry.questLabel, 'Bán đồ VIP');
  assert.equal(onlineEntry.equipCount, 1);

  const deadSim = { ...liveSim, a: { ...liveSim.a, hp: 0 } };
  const deadEntry = buildBotReportEntry('botfixed_219', char, { w: { meta: MAPS[37]! } as any, sim: deadSim });
  assert.equal(deadEntry.activityKind, 'dead');
});

test('buildBotInspect trả về trang bị đang mặc, dòng thuộc tính ẩn/hiện & hành trang', () => {
  const goldDef = Object.values(ITEMS).find(d => d.gold && d.kind === 'melee')!;
  const goldItem = createGold(goldDef, 'u-gold', 5);
  const bag: any[] = Array(60).fill(null);
  const potDef = ITEMS['potion-2-5'] ?? Object.values(ITEMS).find(d => d.kind === 'potion')!;
  bag[0] = { ...createItem(potDef, 'u-pot'), qty: 15 };

  const char = baseChar({
    equip: { weapon: goldItem },
    bag,
  });
  const res = buildBotInspect('botfixed_219', char);
  assert.equal(res.equip.length, 1);
  assert.equal(res.equip[0].defId, goldDef.id);
  assert.equal(res.equip[0].quality, QUALITY.gold);
  assert.ok(res.equip[0].magicLines.length > 0);
  assert.equal(res.bagUsed, 1);
  assert.equal(res.bagItems[0].qty, 15);
});
