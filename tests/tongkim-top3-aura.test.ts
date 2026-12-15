import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAPS,
  TK_BATTLE_MAP_ID,
  TK_TOP_AURA_POST_MATCH_MS,
  tkHalfwayReached,
  tkTop3Ranks,
} from '@vltk/shared';
import { Actor } from '../apps/server/src/net/schema.js';
import { makeSim, type Sim } from '../apps/server/src/world/entity.js';
import { tongKim } from '../apps/server/src/world/tongkim.js';
import type { World } from '../apps/server/src/world/World.js';

function makeMockPlayer(charId: string, name: string, level = 120): Sim {
  const a = new Actor();
  a.kind = 'player';
  a.name = name;
  a.faction = 'shaolin';
  a.series = 'kim';
  a.level = level;
  a.hp = 10000;
  a.maxHp = 10000;
  const sim = makeSim(`sess_${charId}`, 'player', a, 'kim', 200);
  sim.charId = charId;
  sim.money = 100_000;
  sim.progress = { series: 'kim', prog: { level, exp: 0, attrPts: 0, skillPts: 0, added: { str: 0, dex: 0, vit: 0, eng: 0 } } } as any;
  return sim;
}

function makeMockWorld(sims: Sim[], mapId = TK_BATTLE_MAP_ID): { world: World; announcements: string[]; notices: string[] } {
  const announcements: string[] = [];
  const notices: string[] = [];
  const simMap = new Map<string, Sim>(sims.map(s => [s.id, s]));
  const meta = MAPS[mapId] ?? Object.values(MAPS)[0];
  const world = {
    meta,
    grid: { w: 400, h: 400, blocked: () => false },
    sims: simMap,
    now: Date.now(),
    nextMonsterId: 1,
    events: [],
    add(sim: Sim) { simMap.set(sim.id, sim); },
    remove(id: string) { simMap.delete(id); },
    hooks: {
      announce(msg: string) { announcements.push(msg); },
      notify(_sim: Sim, msg: string) { notices.push(msg); },
      log() {},
      progress() {},
      skills() {},
      inventory() {},
      transfer() {},
    },
  } as unknown as World;
  return { world, announcements, notices };
}

test('tkHalfwayReached & tkTop3Ranks tính đúng mốc 1/2 thời gian và Top 3', () => {
  assert.equal(tkHalfwayReached(0, 600, 1000), false);
  assert.equal(tkHalfwayReached(10_000, 600, 309_999), false);
  assert.equal(tkHalfwayReached(10_000, 600, 310_000), true);
  assert.equal(tkHalfwayReached(10_000, 600, 500_000), true);

  const ranks = tkTop3Ranks([
    { charId: 'c1', points: 0, kills: 5, deaths: 0 },
    { charId: 'c2', points: 500, kills: 2, deaths: 1 },
    { charId: 'c3', points: 1200, kills: 4, deaths: 2 },
    { charId: 'c4', points: 1200, kills: 6, deaths: 3 },
    { charId: 'c5', points: 900, kills: 3, deaths: 1 },
  ]);
  assert.equal(ranks.size, 3);
  assert.equal(ranks.get('c4'), 1);
  assert.equal(ranks.get('c3'), 2);
  assert.equal(ranks.get('c5'), 3);
  assert.equal(ranks.get('c2'), undefined);
  assert.equal(ranks.get('c1'), undefined);
});

test('Tống Kim Top 3 aura: chỉ bật sau 1/2 thời gian, giữ 1h sau trận, tắt ngay khi mở trận mới', () => {
  tongKim.stopMatch();
  const p1 = makeMockPlayer('tk_aura_p1', 'TopMot');
  const p2 = makeMockPlayer('tk_aura_p2', 'TopHai');
  const p3 = makeMockPlayer('tk_aura_p3', 'TopBa');
  const p4 = makeMockPlayer('tk_aura_p4', 'TopBon');
  const { world: battleWorld, announcements } = makeMockWorld([p1, p2, p3, p4], TK_BATTLE_MAP_ID);
  const { world: townWorld } = makeMockWorld([p1, p2, p3, p4], 78);

  tongKim.setWorldProvider(() => [battleWorld, townWorld]);

  try {
    const startRes = tongKim.startMatch({ mode: 2, signupSec: 10, durationSec: 100, marshalDelaySec: 30, endSec: 10, allowSolo: true });
    assert.equal(startRes.ok, true);
    const tSignup = Date.now();

    assert.equal(tongKim.registerPlayer(p1, 'tong').ok, true);
    assert.equal(tongKim.registerPlayer(p2, 'tong').ok, true);
    assert.equal(tongKim.registerPlayer(p3, 'kim').ok, true);
    assert.equal(tongKim.registerPlayer(p4, 'kim').ok, true);

    // Chuyển sang fighting
    const tFight = tSignup + 15_000;
    battleWorld.now = tFight;
    tongKim.tickBattleWorld(battleWorld, tFight);
    assert.equal(tongKim.currentPhase, 'fighting');

    // Trước 1/2 thời gian (duration = 100s => 50s): giết địch có điểm nhưng CHƯA có hào quang
    battleWorld.now = tFight + 20_000;
    tongKim.onTkKill(battleWorld, p3, p1); // p1 +131
    tongKim.onTkKill(battleWorld, p4, p1); // p1 +132
    tongKim.onTkKill(battleWorld, p1, p3); // p3 +131
    tongKim.onTkKill(battleWorld, p2, p4); // p4 +131
    tongKim.tickBattleWorld(battleWorld, tFight + 20_000);
    assert.equal(p1.a.tkTopAura, 0);
    assert.equal(p3.a.tkTopAura, 0);
    assert.equal(p4.a.tkTopAura, 0);

    // Đúng mốc 1/2 thời gian (tFight + 50_000): bật hào quang Top 3
    battleWorld.now = tFight + 50_000;
    tongKim.tickBattleWorld(battleWorld, tFight + 50_000);
    assert.equal(p1.a.tkTopAura, 1);
    assert.equal(p3.a.tkTopAura, 2);
    assert.equal(p4.a.tkTopAura, 3);
    assert.equal(p2.a.tkTopAura, 0);
    assert.ok(announcements.some(a => a.includes('nửa thời gian')));

    // Đảo chiều thứ hạng sau mốc nửa trận: p2 vượt lên
    battleWorld.now = tFight + 60_000;
    tongKim.onTkKill(battleWorld, p3, p2);
    tongKim.onTkKill(battleWorld, p4, p2);
    tongKim.onTkKill(battleWorld, p3, p2);
    assert.equal(p2.a.tkTopAura, 1);
    assert.equal(p1.a.tkTopAura, 2);

    // Kết thúc trận: hào quang vẫn giữ lại 1h, kể cả khi trận đã sang closed
    const tEnd = tFight + 101_000;
    battleWorld.now = tEnd;
    tongKim.tickBattleWorld(battleWorld, tEnd);
    assert.equal(tongKim.currentPhase, 'ended');
    assert.equal(p2.a.tkTopAura, 1);
    assert.equal(p1.a.tkTopAura, 2);
    assert.equal(p4.a.tkTopAura, 3);
    assert.equal(p3.a.tkTopAura, 0);

    const tClosed = tEnd + 15_000;
    tongKim.tickBattleWorld(battleWorld, tClosed);
    assert.equal(tongKim.currentPhase, 'closed');
    assert.equal(tongKim.getTopAura(p2.charId, tClosed), 1);
    assert.equal(p2.a.tkTopAura, 1);

    // Sau 59 phút vẫn còn
    assert.equal(tongKim.getTopAura(p2.charId, tEnd + TK_TOP_AURA_POST_MATCH_MS - 1000), 1);

    // Bắt đầu trận mới trong khi hào quang 1h còn hạn -> hào quang cũ kết thúc ngay lập tức
    const start2 = tongKim.startMatch({ mode: 1, signupSec: 10, durationSec: 100, marshalDelaySec: 30, endSec: 10, allowSolo: true });
    assert.equal(start2.ok, true);
    assert.equal(tongKim.getTopAura(p2.charId, Date.now()), 0);
    assert.equal(p2.a.tkTopAura, 0);
    assert.equal(p1.a.tkTopAura, 0);
    assert.equal(p3.a.tkTopAura, 0);

    // Kiểm tra hết hạn 1 giờ tự tắt qua tickTopAuras
    tongKim.stopMatch();
    const s2 = tongKim.startMatch({ mode: 2, signupSec: 5, durationSec: 40, marshalDelaySec: 20, endSec: 5, allowSolo: true });
    assert.equal(s2.ok, true);
    tongKim.registerPlayer(p1, 'tong');
    tongKim.registerPlayer(p3, 'kim');
    const tf2 = Date.now() + 6000;
    tongKim.tickBattleWorld(battleWorld, tf2);
    battleWorld.now = tf2 + 25_000;
    tongKim.onTkKill(battleWorld, p3, p1);
    const te2 = tf2 + 41_000;
    tongKim.tickBattleWorld(battleWorld, te2);
    assert.equal(p1.a.tkTopAura, 1);
    tongKim.tickTopAuras(te2 + TK_TOP_AURA_POST_MATCH_MS + 1);
    assert.equal(tongKim.getTopAura(p1.charId, te2 + TK_TOP_AURA_POST_MATCH_MS + 1), 0);
    assert.equal(p1.a.tkTopAura, 0);
  } finally {
    tongKim.stopMatch();
    tongKim.setWorldProvider(() => []);
  }
});
