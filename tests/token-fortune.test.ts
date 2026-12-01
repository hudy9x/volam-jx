import assert from 'node:assert/strict';
import test from 'node:test';
import { MapSchema } from '@colyseus/schema';
import {
  MAPS,
  PROGRESS_VERSION,
  TOKEN,
  TOKEN_ITEM_ID,
  TOWN_MAP_ID,
  equipmentFortune,
  isMantleActive,
  newProgress,
  registerNav,
  type Equipment,
} from '../packages/shared/src/index.ts';
import type { Actor } from '../apps/server/src/net/schema.ts';
import { World } from '../apps/server/src/world/World.ts';
import { addPlayer } from '../apps/server/src/world/players.ts';
import { useToken } from '../apps/server/src/world/token.ts';

const townMeta = MAPS[TOWN_MAP_ID];
registerNav(TOWN_MAP_ID, {
  kind: 'grid',
  columns: 64,
  rows: 64,
  cellSize: { width: townMeta.raw.size.width / 64, height: townMeta.raw.size.height / 64 },
  blockedBase64: Buffer.alloc(512).toString('base64'),
});

function makeWorld(notices: string[]): { w: World; progressCalls: number[] } {
  const progressCalls: number[] = [];
  const w = new World(TOWN_MAP_ID, new MapSchema<Actor>(), {
    notify: (_s, msg) => notices.push(msg),
    progress: s => progressCalls.push(s.fortune ?? 0),
    skills: () => {},
    inventory: () => {},
    log: () => {},
  });
  return { w, progressCalls };
}

test('Lệnh bài fortune: đặt điểm Tài phú tùy ý, kích hoạt Phi phong và clamp tối đa', () => {
  const notices: string[] = [];
  const { w, progressCalls } = makeWorld(notices);
  const prog = newProgress();
  prog.level = 150;
  const sim = addPlayer(w, 'sess-1', {
    id: 'c-1',
    name: 'TestFortune',
    faction: 'shaolin',
    gender: 'male',
    level: 150,
    x: w.meta.raw.entry.x,
    y: w.meta.raw.entry.y,
    progress: prog,
    progressVersion: PROGRESS_VERSION,
    equip: {
      mantle: 'mantle-10', // Phi phong Vô Cực: yêu cầu 280.000 Tài phú
    } as unknown as Record<string, string>,
  });
  sim.bag![0] = { uid: 'tok-1', def: TOKEN_ITEM_ID };

  // Chưa chỉnh tài phú -> trang bị thật không đủ 280.000 -> mantle-10 chưa kích hoạt
  const baseFortune = equipmentFortune(sim.equip!, 0);
  assert.ok(baseFortune < 280_000);
  assert.equal(sim.fortune, baseFortune);
  assert.equal(isMantleActive(sim.equip!, 0, sim.fortuneOverride), false);
  assert.equal(sim.a.mantle, -1);
  const baseLife = sim.stats!.life;

  // Đặt tài phú = 280.000 -> mantle-10 kích hoạt, cộng sinh lực Phi phong vào stats
  useToken(w, sim, 'fortune', undefined, undefined, 280_000);
  assert.equal(sim.fortuneOverride, 280_000);
  assert.equal(sim.fortune, 280_000);
  assert.equal(isMantleActive(sim.equip!, 0, sim.fortuneOverride), true);
  assert.equal(sim.a.mantle, 9);
  assert.ok(sim.stats!.life > baseLife);
  assert.equal(progressCalls.at(-1), 280_000);

  // Vượt TOKEN.fortuneMax -> clamp về TOKEN.fortuneMax
  useToken(w, sim, 'fortune', undefined, undefined, TOKEN.fortuneMax + 999_999);
  assert.equal(sim.fortuneOverride, TOKEN.fortuneMax);
  assert.equal(sim.fortune, TOKEN.fortuneMax);

  // Trả về mặc định (null) -> tắt mantle-10, trả fortune về theo trang bị
  useToken(w, sim, 'fortune', undefined, undefined, null);
  assert.equal(sim.fortuneOverride, undefined);
  assert.equal(sim.fortune, baseFortune);
  assert.equal(sim.a.mantle, -1);
  assert.equal(sim.stats!.life, baseLife);
});

test('addPlayer khôi phục fortuneOverride đã lưu từ DB', () => {
  const notices: string[] = [];
  const { w } = makeWorld(notices);
  const prog = newProgress();
  prog.level = 150;
  const sim = addPlayer(w, 'sess-2', {
    id: 'c-2',
    name: 'TestRestoreFortune',
    faction: 'shaolin',
    gender: 'male',
    level: 150,
    x: w.meta.raw.entry.x,
    y: w.meta.raw.entry.y,
    progress: prog,
    progressVersion: PROGRESS_VERSION,
    fortuneOverride: 300_000,
    equip: {
      mantle: 'mantle-10',
    } as unknown as Record<string, string>,
  });

  assert.equal(sim.fortuneOverride, 300_000);
  assert.equal(sim.fortune, 300_000);
  assert.equal(sim.a.mantle, 9);
  assert.equal(isMantleActive(sim.equip as Equipment, 0, sim.fortuneOverride), true);
});
