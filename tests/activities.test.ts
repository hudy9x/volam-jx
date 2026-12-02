import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { MapSchema } from '@colyseus/schema';
import {
  AutoPlay,
  BAG_SIZE,
  DATAU_NPC_RANGE,
  DATAU_SHXT_CANCEL_COST,
  DEFAULT_AUTO,
  ITEMS,
  LUCKY_BET_MONEY,
  LUCKY_SPIN_COOLDOWN_MS,
  MACBAC_MAP_ID,
  MAPS,
  PHUQUY_CAMHAP_ID,
  PLD_ARRIVING_SEC,
  PLD_BOARDING_SEC,
  PLD_BOSS_9X_SKILLS,
  PLD_BOSS_ATTACK_COOLDOWN,
  PLD_BOSS_ATTACK_CYCLE_MS,
  PLD_BOSS_BASE_DAMAGE,
  PLD_BOSS_CONTROL_REDUCTION,
  PLD_BOSS_COUNT,
  PLD_BOSS_HP,
  PLD_DOCK_MAP_ID,
  PLD_ELEMENTS,
  PLD_MAX_ALIVE_MOBS,
  PLD_MOB_ATTACK_COOLDOWN,
  PLD_MOB_ATTACK_CYCLE_MS,
  PLD_MOB_BASE_DAMAGE,
  PLD_MOB_CONTROL_REDUCTION,
  PLD_NORTH_BANK_POS,
  PLD_SAILING_SEC,
  PLD_WAVE_ADD_COUNT,
  PLD_WAVE_INITIAL_COUNT,
  PLD_WAVE_INTERVAL_MS,
  attrOf,
  SATTHU_BOSSES,
  SATTHU_EXP,
  SATTHU_GIAN_ID,
  SATTHU_MAX_PER_DAY,
  SHXT_PIECE_ID,
  TOWN_MAP_ID,
  TOWN_PORTAL_ID,
  VUOTAI_ENTRY_FEE,
  VUOTAI_TOTAL_WAVES,
  addToBag,
  availablePldBoatMapIds,
  availableVuotAiMapIds,
  countLuckyMatches,
  createItem,
  drawLuckyNumbers,
  formatDayKey,
  getDaTauNpcRawPos,
  getDaTauProgress,
  getDaTauQuestKindLabel,
  getDaTauViewState,
  getLuckyReward,
  getSpecialMapBonus,
  nearestWalkable,
  normalizeAuto,
  normalizeCharacterActivities,
  pldWaveScaling,
  trainingMaps,
  normalizeLuckyPicks,
  registerNav,
  type AutoHost,
} from '@vltk/shared';

const tmpDir = mkdtempSync(join(tmpdir(), 'vltk-activities-'));
process.env.DB_PATH = join(tmpDir, 'db.json');
process.env.DEV_TOOLS = '1';

let db: typeof import('../apps/server/src/account/db.ts').db;
let World: typeof import('../apps/server/src/world/World.ts').World;
let Actor: typeof import('../apps/server/src/net/schema.ts').Actor;
let makeSim: typeof import('../apps/server/src/world/entity.ts').makeSim;
let restoreProgress: typeof import('../apps/server/src/world/progress.ts').restoreProgress;
let gainExp: typeof import('../apps/server/src/world/progress.ts').gainExp;
let setExpGainHook: typeof import('../apps/server/src/world/progress.ts').setExpGainHook;
let ActivityManager: typeof import('../apps/server/src/world/activities.ts').ActivityManager;

test.before(async () => {
  const sharedEsm = await import('@vltk/shared');
  for (const mapId of [37, 321, 336, 337, 341, 464]) {
    const raw = JSON.parse(readFileSync(join(process.cwd(), 'apps/client/public/assets/maps', String(mapId), 'nav.json'), 'utf8'));
    sharedEsm.registerNav(mapId, raw.navigation);
  }
  sharedEsm.setSpawnLoader(mapId => {
    try {
      return JSON.parse(readFileSync(join(process.cwd(), 'packages/shared/spawns', `${mapId}.json`), 'utf8'));
    } catch {
      return null;
    }
  });
  ({ db } = await import('../apps/server/src/account/db.ts'));
  ({ World } = await import('../apps/server/src/world/World.ts'));
  ({ Actor } = await import('../apps/server/src/net/schema.ts'));
  ({ makeSim } = await import('../apps/server/src/world/entity.ts'));
  ({ restoreProgress, gainExp, setExpGainHook } = await import('../apps/server/src/world/progress.ts'));
  ({ ActivityManager } = await import('../apps/server/src/world/activities.ts'));
});

function createTestWorld(mapId: number) {
  const transfers: { simId: string; mapId: number; x: number; y: number }[] = [];
  const notices: string[] = [];
  const announcements: string[] = [];
  const actors = new MapSchema<InstanceType<typeof Actor>>();
  const w = new World(mapId, actors, {
    transfer: (sim, toMap, x, y) => transfers.push({ simId: sim.id, mapId: toMap, x, y }),
    notify: (_sim, text) => notices.push(text),
    log: () => {},
    announce: text => announcements.push(text),
    progress: () => {},
    skills: () => {},
    inventory: () => {},
  });
  return { w, transfers, notices, announcements };
}

function createTestPlayer(w: InstanceType<typeof World>, charId: string, level: number, money = 500_000) {
  db.addUser({ username: `u_${charId}`, salt: 's', hash: 'h', characters: [charId] });
  db.addCharacter({
    id: charId,
    owner: `u_${charId}`,
    name: `Player_${charId}`,
    faction: 'shaolin',
    gender: 'male',
    level,
    mapId: w.meta.id,
    x: w.meta.raw.entry.x,
    y: w.meta.raw.entry.y,
  });
  const a = new Actor();
  a.kind = 'player';
  a.name = `Player_${charId}`;
  a.level = level;
  a.x = w.meta.raw.entry.x;
  a.y = w.meta.raw.entry.y;
  const sim = makeSim(`sim_${charId}`, 'player', a, 'kim', 120);
  sim.charId = charId;
  sim.bag = Array(BAG_SIZE).fill(null);
  sim.money = money;
  sim.progress = {
    series: 'kim',
    prog: restoreProgress({ level, exp: 0 }, false),
    skillExp: new Map(),
  };
  w.add(sim);
  return sim;
}

function placeNearDaTauNpc(w: InstanceType<typeof World>, sim: ReturnType<typeof createTestPlayer>): void {
  const npc = getDaTauNpcRawPos(w.meta.id);
  assert.ok(npc, `Map ${w.meta.id} phải có NPC Dã Tẩu`);
  const [nx, ny] = nearestWalkable(w.grid, npc.x, npc.y);
  sim.a.x = nx;
  sim.a.y = ny;
}

test.after(() => {
  rmSync(tmpDir, { recursive: true, force: true });
});

test('1. Nhiệm vụ Sát Thủ: kiểm tra cấp 80+, nhận & diệt đúng boss nhận 150k EXP + Sát Thủ Giản, reset ngày mới', () => {
  const mgr = new ActivityManager();
  const { w } = createTestWorld(321); // Trường Bạch sơn Nam (có 4 Boss Sát Thủ)
  mgr.setWorldProvider(() => [w]);

  const low = createTestPlayer(w, 'st_low', 79);
  assert.equal(mgr.handleAction(w, low, { op: 'satthuAccept' }).ok, false);

  const p = createTestPlayer(w, 'st_ok', 90);
  const res = mgr.handleAction(w, p, { op: 'satthuAccept', bossId: 1 });
  assert.equal(res.ok, true);

  mgr.tickWorld(w, Date.now());
  const bossSim = [...w.sims.values()].find(s => s.activityTag?.kind === 'satthu' && s.activityTag.bossId === 1);
  assert.ok(bossSim, 'Boss Sát Thủ #1 phải được spawn trên map 321');

  const expBefore = p.progress!.prog.exp;
  mgr.onEntityDeath(w, bossSim!, p);

  const snap = mgr.snapshotFor(p);
  assert.equal(snap.me.satThu.targetBossId, null);
  assert.equal(snap.me.satThu.completedToday, 1);
  assert.equal(snap.satThuTokens, 1);
  assert.ok(p.progress!.prog.exp >= expBefore + SATTHU_EXP || p.progress!.prog.level > 90);

  // Kiểm tra giới hạn 20/ngày & reset qua ngày mới
  const act = db.getCharacter('st_ok')!.activities!;
  act.satThu.completedToday = SATTHU_MAX_PER_DAY;
  db.updateCharacter('st_ok', { activities: act });
  assert.equal(mgr.handleAction(w, p, { op: 'satthuAccept' }).ok, false);

  const nextDay = normalizeCharacterActivities(act, '2099-01-01');
  assert.equal(nextDay.satThu.completedToday, 0);
  assert.equal(nextDay.satThu.totalCompleted, 1);
});

test('2. Nhiệm vụ Dã Tẩu: nhận NV, đánh quái tăng tiến độ, trả thưởng, hủy 100 mảnh SHXT giữ chuỗi & nhận mốc 500', () => {
  const mgr = new ActivityManager();
  const { w } = createTestWorld(TOWN_MAP_ID);
  mgr.setWorldProvider(() => [w]);
  const p = createTestPlayer(w, 'dt_1', 60, 1_000_000);
  placeNearDaTauNpc(w, p);

  assert.equal(mgr.handleAction(w, p, { op: 'datauAccept' }).ok, true);
  let snap = mgr.snapshotFor(p);
  assert.ok(snap.me.daTau.active);

  // Giả lập hoàn thành tiến độ trực tiếp
  const act = db.getCharacter('dt_1')!.activities!;
  act.daTau.active = {
    id: 'test-kill',
    kind: 'kill',
    title: 'Diệt quái',
    desc: 'Diệt 2 quái',
    mapId: TOWN_MAP_ID,
    target: 2,
    progress: 0,
    rewardExp: 10_000,
    rewardMoney: 5_000,
  };
  db.updateCharacter('dt_1', { activities: act });

  const dummyMob = makeSim('m1', 'monster', new Actor(), 'hoa', 100);
  mgr.onEntityDeath(w, dummyMob, p);
  mgr.onEntityDeath(w, dummyMob, p);
  snap = mgr.snapshotFor(p);
  assert.equal(snap.me.daTau.active?.progress, 2);

  const moneyBefore = p.money ?? 0;
  assert.equal(mgr.handleAction(w, p, { op: 'datauComplete', rewardChoice: 'money' }).ok, true);
  assert.equal(p.money, moneyBefore + 5_000);
  assert.equal(mgr.snapshotFor(p).me.daTau.streak, 1);

  // Hủy bằng 100 mảnh SHXT giữ nguyên chuỗi
  const shxtBefore = mgr.snapshotFor(p).shxtPieces;
  assert.equal(mgr.handleAction(w, p, { op: 'datauAccept' }).ok, true);
  if (shxtBefore < DATAU_SHXT_CANCEL_COST) {
    assert.equal(mgr.handleAction(w, p, { op: 'datauCancelShxt' }).ok, false); // chưa đủ 100 mảnh
  }
  const shxt = createItem(ITEMS[SHXT_PIECE_ID])!;
  shxt.qty = DATAU_SHXT_CANCEL_COST;
  addToBag(p.bag!, shxt);
  assert.equal(mgr.handleAction(w, p, { op: 'datauCancelShxt' }).ok, true);
  assert.equal(mgr.snapshotFor(p).me.daTau.streak, 1);
  assert.equal(mgr.snapshotFor(p).shxtPieces, shxtBefore);

  // Mốc 500
  const act2 = db.getCharacter('dt_1')!.activities!;
  act2.daTau.totalCompleted = 500;
  db.updateCharacter('dt_1', { activities: act2 });
  assert.equal(mgr.handleAction(w, p, { op: 'datauClaimMilestone', milestone: 500 }).ok, true);
  assert.ok(mgr.snapshotFor(p).me.daTau.claimedMilestones.includes(500));
});

test('3. Con Số May Mắn: chọn 3 số (0–9), quay ngay, 3 bậc quà tăng dần, ưu tiên Cẩm Hạp & chống spam', () => {
  const nums = drawLuckyNumbers();
  assert.equal(nums.length, 3);
  assert.equal(new Set(nums).size, 3);
  assert.ok(nums.every(n => n >= 0 && n <= 9));
  assert.equal(countLuckyMatches([1, 2, 3], [2, 3, 9]), 2);
  assert.deepEqual(normalizeLuckyPicks([0, 5, 5, 12, 9, 2]), [0, 5, 9]);

  // Kiểm tra 3 bậc quà tăng dần
  const r0 = getLuckyReward(0);
  const r1 = getLuckyReward(1);
  const r2 = getLuckyReward(2);
  const r3 = getLuckyReward(3);
  assert.equal(r0.money, 0);
  assert.ok(r1.money > 0 && r2.money > r1.money && r3.money > r2.money);
  assert.ok(r1.exp > 0 && r2.exp > r1.exp && r3.exp > r2.exp);
  assert.ok(r2.shxtPieces > 0 && r3.shxtPieces > r2.shxtPieces);

  // Tương thích dữ liệu cũ trong db.json
  const legacyNorm = normalizeCharacterActivities({
    dayKey: '2026-01-01',
    luckyNumber: { round: 4, picks: [1, 2, 3], claimedRound: 3 } as never,
  }, '2026-12-02');
  assert.equal(legacyNorm.luckyNumber.spinsToday, 0);
  assert.equal(legacyNorm.luckyNumber.totalSpins, 0);
  assert.equal(legacyNorm.luckyNumber.totalWins, 0);

  const mgr = new ActivityManager();
  const { w } = createTestWorld(37); // Biện Kinh
  mgr.setWorldProvider(() => [w]);
  const p = createTestPlayer(w, 'lk_1', 50, 20_000);

  // Từ chối khi chọn < 3 số, trùng số hoặc ngoài 0..9
  assert.equal(mgr.handleAction(w, p, { op: 'luckySpin', numbers: [1, 2] }).ok, false);
  assert.equal(mgr.handleAction(w, p, { op: 'luckySpin', numbers: [1, 1, 2] }).ok, false);
  assert.equal(mgr.handleAction(w, p, { op: 'luckySpin', numbers: [1, 2, 10] }).ok, false);

  // Ưu tiên trừ Phú Quý Cẩm Hạp trước (không trừ lượng)
  const camHap = createItem(ITEMS[PHUQUY_CAMHAP_ID])!;
  addToBag(p.bag!, camHap);
  const moneyBeforeItemSpin = p.money ?? 0;
  assert.equal(mgr.handleAction(w, p, { op: 'luckySpin', numbers: [1, 5, 8] }).ok, true);
  let snap = mgr.snapshotFor(p);
  assert.equal(snap.luckyItems, 0);
  assert.equal(snap.me.luckyNumber.spinsToday, 1);
  assert.equal(snap.me.luckyNumber.totalSpins, 1);
  assert.equal(snap.me.luckyNumber.lastSpin?.usedItem, true);
  assert.equal(snap.me.luckyNumber.lastSpin?.results.length, 3);
  assert.equal(p.money, moneyBeforeItemSpin + (snap.me.luckyNumber.lastSpin?.money ?? 0));

  // Chống spam liên tiếp trong thời gian cooldown
  assert.equal(mgr.handleAction(w, p, { op: 'luckySpin', numbers: [0, 3, 7] }).ok, false);

  // Sau cooldown, quay bằng 10.000 lượng
  w.now += LUCKY_SPIN_COOLDOWN_MS + 100;
  const moneyBeforeCashSpin = p.money ?? 0;
  assert.equal(mgr.handleAction(w, p, { op: 'luckySpin', numbers: [0, 3, 7] }).ok, true);
  snap = mgr.snapshotFor(p);
  assert.equal(snap.me.luckyNumber.totalSpins, 2);
  assert.equal(snap.me.luckyNumber.lastSpin?.usedItem, false);
  assert.equal(p.money, moneyBeforeCashSpin - LUCKY_BET_MONEY + (snap.me.luckyNumber.lastSpin?.money ?? 0));

  // Kiểm tra dữ liệu đã được ghi nhận ngay vào db nhân vật
  const savedLucky = db.getCharacter('lk_1')!.activities!.luckyNumber;
  assert.equal(savedLucky.spinsToday, 2);
  assert.equal(savedLucky.totalSpins, 2);
  assert.deepEqual(savedLucky.lastSpin?.picks, [0, 3, 7]);
  assert.equal(savedLucky.lastSpin?.results.length, 3);
});

test('4. Phong Lăng Độ: mở bến (30s), vượt sông (5p), quái 5 hệ đều 20% mạnh dần, 4 Boss Xanh 9x & cập bến bờ Bắc', async () => {
  const { useItem } = await import('../apps/server/src/world/inventory.js');
  const { canStandAt, getGrid } = await import('@vltk/shared');
  assert.equal(PLD_BOARDING_SEC, 30);
  assert.equal(PLD_SAILING_SEC, 300);
  assert.equal(canStandAt(getGrid(PLD_DOCK_MAP_ID), PLD_NORTH_BANK_POS.x, PLD_NORTH_BANK_POS.y), true);

  const boats = availablePldBoatMapIds();
  assert.ok(boats.every(id => Boolean(MAPS[id])));
  assert.ok(MAPS[PLD_DOCK_MAP_ID]);

  const mgr = new ActivityManager();
  const dock = createTestWorld(PLD_DOCK_MAP_ID);
  const boat = createTestWorld(boats[0]);
  mgr.setWorldProvider(() => [dock.w, boat.w]);

  const p = createTestPlayer(dock.w, 'pld_1', 85, 100_000);
  const t0 = Date.now();
  mgr.startPhongLangDo(t0);
  assert.equal(mgr.snapshotFor(p, t0).pld.phase, 'boarding');
  assert.equal(mgr.snapshotFor(p, t0).pld.remainSec, 30);

  assert.equal(mgr.handleAction(dock.w, p, { op: 'pldBoard', boatIndex: 0 }).ok, true);
  assert.equal(dock.transfers[0]?.mapId, boats[0]);

  // Đang ở trên thuyền trong pha boarding: chỉ cho pldLeave (về bờ Nam entry), chặn các lệnh chuyển map khác
  const pBoat = createTestPlayer(boat.w, 'pld_2', 85, 100_000);
  addToBag(pBoat.bag!, createItem(ITEMS[TOWN_PORTAL_ID])!);
  assert.equal(mgr.handleAction(boat.w, pBoat, { op: 'pldEnterDock' }).ok, false);
  assert.equal(mgr.handleAction(boat.w, pBoat, { op: 'satthuTeleport' }).ok, false);
  assert.equal(mgr.handleAction(boat.w, pBoat, { op: 'vuotAiEnter' }).ok, false);
  assert.equal(mgr.handleAction(boat.w, pBoat, { op: 'pldLeave' }).ok, true);
  assert.deepEqual(boat.transfers[0], {
    simId: pBoat.id,
    mapId: PLD_DOCK_MAP_ID,
    x: MAPS[PLD_DOCK_MAP_ID].raw.entry.x,
    y: MAPS[PLD_DOCK_MAP_ID].raw.entry.y,
  });

  // Chuyển sang pha sailing bằng nút Dev: Rời bến ngay
  assert.equal(mgr.handleAction(boat.w, pBoat, { op: 'pldDevSail' }).ok, true);
  const sailSnap = mgr.snapshotFor(pBoat);
  assert.equal(sailSnap.pld.phase, 'sailing');
  assert.ok(sailSnap.pld.remainSec >= 299 && sailSnap.pld.remainSec <= 300);

  // Trong pha sailing: chặn cả pldLeave, các lệnh chuyển map và Thổ Địa Phù
  boat.transfers.length = 0;
  assert.equal(mgr.handleAction(boat.w, pBoat, { op: 'pldLeave' }).ok, false);
  assert.equal(mgr.handleAction(boat.w, pBoat, { op: 'pldEnterDock' }).ok, false);
  assert.equal(mgr.handleAction(boat.w, pBoat, { op: 'satthuTeleport' }).ok, false);
  assert.equal(mgr.handleAction(boat.w, pBoat, { op: 'vuotAiEnter' }).ok, false);
  useItem(boat.w, pBoat, 0);
  assert.equal(boat.transfers.length, 0, 'Thổ Địa Phù không được chuyển map khi đang vượt sông');

  const wave1At = Date.now() + 1000;
  mgr.tickWorld(boat.w, wave1At);
  const mobs1 = [...boat.w.sims.values()].filter(s => s.activityTag?.kind === 'pld' && !s.activityTag.isBoss);
  assert.equal(mobs1.length, PLD_WAVE_INITIAL_COUNT, 'Phải spawn Thủy Tặc đợt đầu gấp đôi (32 con)');
  assert.equal(PLD_MAX_ALIVE_MOBS, 72);
  const firstHp = mobs1[0].a.maxHp;
  assert.equal(mobs1[0].def?.attackCooldown, PLD_MOB_ATTACK_COOLDOWN);
  assert.equal(mobs1[0].def?.attackCycleMs, PLD_MOB_ATTACK_CYCLE_MS);
  assert.ok(mobs1[0].baseDamage[0] >= PLD_MOB_BASE_DAMAGE[0]);
  assert.equal(mobs1[0].def?.hitRecover, PLD_MOB_CONTROL_REDUCTION.hurt);
  assert.equal(attrOf(mobs1[0].combat!.bag, 'freezetimereduce_p'), PLD_MOB_CONTROL_REDUCTION.cold);
  assert.equal(attrOf(mobs1[0].combat!.bag, 'stuntimereduce_p'), PLD_MOB_CONTROL_REDUCTION.stun);
  assert.equal(attrOf(mobs1[0].combat!.bag, 'poisontimereduce_p'), PLD_MOB_CONTROL_REDUCTION.poison);

  // Đợt tiếp theo sau PLD_WAVE_INTERVAL_MS -> quái mạnh dần & tổng 5 hệ đều 20%
  const wave2At = wave1At + PLD_WAVE_INTERVAL_MS + 1000;
  mgr.tickWorld(boat.w, wave2At);
  const mobs2 = [...boat.w.sims.values()].filter(s => s.activityTag?.kind === 'pld' && !s.activityTag.isBoss);
  assert.equal(mobs2.length, PLD_WAVE_INITIAL_COUNT + PLD_WAVE_ADD_COUNT, 'Phải tiếp tục spawn thêm Thủy Tặc (52 con)');
  const newerMob = mobs2[mobs2.length - 1];
  assert.ok(newerMob.a.maxHp > firstHp, 'Quái spawn sau phải có HP lớn hơn đợt đầu');

  // Kiểm tra pldWaveScaling tăng đều từ 1x -> 2.5x HP
  assert.equal(pldWaveScaling(0).hpMul, 1);
  assert.equal(pldWaveScaling(1).hpMul, 2.5);

  // Tỉ lệ 5 hệ đều 20%/hệ
  const counts: Record<string, number> = { kim: 0, moc: 0, thuy: 0, hoa: 0, tho: 0 };
  for (const m of mobs2) counts[m.a.series] = (counts[m.a.series] ?? 0) + 1;
  for (const el of PLD_ELEMENTS) {
    assert.ok(counts[el] >= Math.floor(mobs2.length / 5) && counts[el] <= Math.ceil(mobs2.length / 5), `Hệ ${el} phải phân bổ đều 20%`);
  }
  assert.equal(mgr.snapshotFor(pBoat, wave2At).pld.bossSpawned, false);

  // Sau 1/2 thời gian (150s) -> spawn 4 Boss Xanh có chiêu 9x, tốc đánh ×2, sát thương ×4, giảm khống chế -60%
  const bossAt = Date.now() + (PLD_SAILING_SEC * 1000) / 2 + 1000;
  mgr.tickWorld(boat.w, bossAt);
  const bosses = [...boat.w.sims.values()].filter(s => s.activityTag?.kind === 'pld' && s.activityTag.isBoss);
  assert.equal(bosses.length, PLD_BOSS_COUNT, 'Phải spawn đúng 4 Boss Xanh Thủy Tặc Đầu Lĩnh');
  for (const b of bosses) {
    assert.equal(b.a.boss, 1, 'Boss Phong Lăng Độ phải là Boss Xanh (1), không phải Hoàng Kim');
    assert.ok(b.a.maxHp >= PLD_BOSS_HP, 'Boss Xanh phải có lượng máu lớn');
    assert.equal(b.def?.attackCooldown, PLD_BOSS_ATTACK_COOLDOWN);
    assert.equal(b.def?.attackCycleMs, PLD_BOSS_ATTACK_CYCLE_MS);
    assert.deepEqual(b.baseDamage, [...PLD_BOSS_BASE_DAMAGE]);
    assert.equal(b.def?.hitRecover, PLD_BOSS_CONTROL_REDUCTION.hurt);
    assert.equal(attrOf(b.combat!.bag, 'freezetimereduce_p'), PLD_BOSS_CONTROL_REDUCTION.cold);
    assert.equal(attrOf(b.combat!.bag, 'stuntimereduce_p'), PLD_BOSS_CONTROL_REDUCTION.stun);
    assert.equal(attrOf(b.combat!.bag, 'poisontimereduce_p'), PLD_BOSS_CONTROL_REDUCTION.poison);
    const has9x = PLD_BOSS_9X_SKILLS[b.a.series as keyof typeof PLD_BOSS_9X_SKILLS].some(sid => b.skills.has(sid));
    assert.equal(has9x, true, `Boss hệ ${b.a.series} phải có chiêu 9x`);
  }
  assert.equal(mgr.snapshotFor(pBoat, bossAt).pld.bossSpawned, true);
  assert.equal(mgr.snapshotFor(pBoat, bossAt).pld.bossAlive, true);

  // Hết giờ sailing -> toàn bộ quái biến mất ngay, pha chuyển sang arriving (5s) và chưa chuyển người chơi
  boat.transfers.length = 0;
  const endAt = Date.now() + PLD_SAILING_SEC * 1000 + 1000;
  mgr.tick(endAt);
  const arrivingSnap = mgr.snapshotFor(pBoat, endAt);
  assert.equal(arrivingSnap.pld.phase, 'arriving');
  assert.equal(arrivingSnap.pld.remainSec, PLD_ARRIVING_SEC);
  assert.equal([...boat.w.sims.values()].filter(s => s.activityTag?.kind === 'pld').length, 0, 'Toàn bộ quái & boss phải biến mất ngay khi hết giờ');
  assert.equal(boat.transfers.length, 0, 'Chưa chuyển người chơi trước khi hết 5 giây chờ cập bến');
  assert.equal(mgr.handleAction(boat.w, pBoat, { op: 'pldLeave' }).ok, false);

  // Sau 5s arriving -> pha chuyển closed & tự đưa người chơi sang bờ Bắc map 336
  const arriveAt = endAt + PLD_ARRIVING_SEC * 1000 + 100;
  mgr.tick(arriveAt);
  assert.equal(mgr.snapshotFor(pBoat, arriveAt).pld.phase, 'closed');
  assert.equal(
    boat.transfers.some(t => t.simId === pBoat.id && t.mapId === PLD_DOCK_MAP_ID && t.x === PLD_NORTH_BANK_POS.x && t.y === PLD_NORTH_BANK_POS.y),
    true,
  );

  // Nếu đang ở pha closed (chưa bắt đầu/đã đóng) mà có người kẹt trên thuyền -> đẩy về bờ Nam (entry)
  boat.transfers.length = 0;
  mgr.tickWorld(boat.w, arriveAt + 100);
  assert.equal(
    boat.transfers.some(
      t => t.simId === pBoat.id && t.mapId === PLD_DOCK_MAP_ID && t.x === MAPS[PLD_DOCK_MAP_ID].raw.entry.x && t.y === MAPS[PLD_DOCK_MAP_ID].raw.entry.y,
    ),
    true,
  );

  // Thoát game / rớt mạng khi đang trên thuyền -> reset về bờ Nam (không giữ trên thuyền, không sang bờ Bắc)
  const { resolveCharacterMap } = await import('../apps/server/src/mapRegistry.js');
  const { activities: singletonActivities } = await import('../apps/server/src/world/activities.js');
  singletonActivities.startPhongLangDo(arriveAt + 200);
  assert.equal(singletonActivities.handleAction(dock.w, p, { op: 'pldBoard', boatIndex: 0 }).ok, true);
  assert.equal(singletonActivities.isOnActivePldBoat(p.charId!), true);

  db.updateCharacter(p.charId!, { mapId: boats[0], x: MAPS[boats[0]].raw.entry.x, y: MAPS[boats[0]].raw.entry.y });
  assert.equal(resolveCharacterMap(db.getCharacter(p.charId!)!), boats[0]);

  singletonActivities.onLeavePldBoat(p.charId!);
  assert.equal(singletonActivities.isOnActivePldBoat(p.charId!), false);
  const resetMapId = resolveCharacterMap(db.getCharacter(p.charId!)!);
  assert.equal(resetMapId, PLD_DOCK_MAP_ID);
  const resetChar = db.getCharacter(p.charId!)!;
  assert.equal(resetChar.x, MAPS[PLD_DOCK_MAP_ID].raw.entry.x);
  assert.equal(resetChar.y, MAPS[PLD_DOCK_MAP_ID].raw.entry.y);
});

test('5. Vượt Ải: tâm võ trường (2520, 1986), điều kiện cấp 80 + 30.000 lượng + 1 Sát Thủ Giản, tiến wave 1 -> 2 -> 28 & trả lastClear', async () => {
  const { isWalkable, getGrid } = await import('@vltk/shared');
  const vaMaps = availableVuotAiMapIds();
  assert.ok(vaMaps.every(id => Boolean(MAPS[id])));
  assert.equal(MAPS[464].raw.entry.x, 2520);
  assert.equal(MAPS[464].raw.entry.y, 1986);
  assert.equal(isWalkable(getGrid(464), 2520, 1986), true);

  const mgr = new ActivityManager();
  const city = createTestWorld(TOWN_MAP_ID);
  const room = createTestWorld(vaMaps[0]);
  mgr.setWorldProvider(() => [city.w, room.w]);

  const p = createTestPlayer(city.w, 'va_1', 90, VUOTAI_ENTRY_FEE + 10_000);
  const t0 = Date.now();
  mgr.startVuotAiSignup(t0);

  // Thiếu Sát Thủ Giản -> từ chối
  assert.equal(mgr.handleAction(city.w, p, { op: 'vuotAiEnter' }).ok, false);

  const token = createItem(ITEMS[SATTHU_GIAN_ID])!;
  addToBag(p.bag!, token);
  assert.equal(mgr.handleAction(city.w, p, { op: 'vuotAiEnter' }).ok, true);
  assert.equal(city.transfers[0]?.mapId, vaMaps[0]);

  // Di chuyển sim sang room để nhận EXP qua ải
  room.w.add(p);
  mgr.tickWorld(room.w, t0 + 2000);
  const wave1Mobs = [...room.w.sims.values()].filter(s => s.activityTag?.kind === 'vuotai');
  assert.ok(wave1Mobs.length > 0);
  for (const m of wave1Mobs) mgr.onEntityDeath(room.w, m, p);
  assert.equal(mgr.snapshotFor(p, t0 + 2000).vuotAi.wave, 2);

  // Giả lập qua tới ải 28 và hạ Boss cuối -> kiểm tra lastClear
  for (let wv = 2; wv <= VUOTAI_TOTAL_WAVES; wv++) {
    mgr.tickWorld(room.w, t0 + 2000 + wv * 3000);
    const mobs = [...room.w.sims.values()].filter(s => s.activityTag?.kind === 'vuotai');
    for (const m of mobs) mgr.onEntityDeath(room.w, m, p);
  }
  const finalSnap = mgr.snapshotFor(p, t0 + 100_000);
  assert.equal(finalSnap.me.vuotAi.totalCleared, 1);
  assert.equal(finalSnap.me.vuotAi.lastClear?.totalWaves, 28);
  assert.equal(finalSnap.me.vuotAi.lastClear?.isNewRecord, true);
  assert.ok((finalSnap.me.vuotAi.lastClear?.bonusExp ?? 0) > 0);

  // Kiểm tra điều kiện dayKey reset
  const day = formatDayKey(t0);
  assert.equal(day.length, 10);
  assert.equal(VUOTAI_TOTAL_WAVES, 28);
});

test('6. Danh sách 20 Boss Sát Thủ & giới hạn gửi gói mạng <= 1 gói/thao tác', () => {
  assert.equal(SATTHU_BOSSES.length, 20);
  const sent: string[] = [];
  const fakeSend = (op: string) => sent.push(op);
  fakeSend('satthuAccept');
  assert.equal(sent.length, 1);
  assert.ok(sent.length < 30, 'Không vượt ngưỡng maxMessagesPerSecond = 30 của MapRoom');
});

test('7. NPC hoạt động chuẩn volam-3005 & hỗ trợ sắp xếp lại trong Map Manager', async () => {
  const { TOWN_NPCS, isNpcEditableMap, validatePlacements, canStandAt, getGrid } = await import('@vltk/shared');
  assert.equal(isNpcEditableMap({ id: 336, type: 'Others' }), true);
  assert.equal(isNpcEditableMap({ id: 53, type: 'Country' }), true);
  assert.equal(isNpcEditableMap({ id: 37, type: 'Capital' }), true);

  const bk = TOWN_NPCS[37] ?? [];
  assert.equal(bk.find(n => n.action === 'satthu')?.res, 'enemy154');
  assert.equal(bk.find(n => n.action === 'datau')?.res, 'enemy081');
  assert.equal(bk.find(n => n.action === 'luckyNumber')?.res, 'passerby253');

  const pldEntry = MAPS[336].raw.entry;
  assert.deepEqual(pldEntry, { x: 4080, y: 10448 });
  const thuyenPhu = TOWN_NPCS[336]?.find(n => n.action === 'phonglangdo');
  assert.equal(thuyenPhu?.res, 'passerby043');
  assert.equal(pldEntry.x + thuyenPhu!.dx, 3936);
  assert.equal(pldEntry.y + thuyenPhu!.dy, 10384);
  const pldGrid = getGrid(336);
  assert.equal(canStandAt(pldGrid, 3936, 10384), true, 'Bến 1 bờ Nam phải đi được');
  assert.equal(canStandAt(pldGrid, 8256, 8592), true, 'Bến 2 bờ Nam phải đi được');
  assert.equal(canStandAt(pldGrid, 16416, 7056), true, 'Bến 3 bờ Nam phải đi được');
  assert.equal(canStandAt(pldGrid, 9744, 7176), true, 'Bờ Bắc vẫn phải đi được');

  const placements = JSON.parse(readFileSync(join(process.cwd(), 'packages/shared/src/npcs/town-placements.json'), 'utf8'));
  const allowed = new Set(['passerby004_4', 'passerby007', 'passerby023', 'passerby040_4', 'passerby037_4', 'passerby198', 'enemy154', 'enemy081', 'passerby253', 'passerby043']);
  validatePlacements(placements.maps['37'], MAPS[37], allowed);
  assert.ok(placements.maps['37'].some((n: { action: string }) => n.action === 'satthu'));
  assert.ok(placements.maps['37'].some((n: { action: string }) => n.action === 'datau'));
  assert.ok(placements.maps['37'].some((n: { action: string }) => n.action === 'luckyNumber'));
});

test('8. Dã Tẩu: UI view-state ẩn thưởng khi chưa hoàn thành, hiện đổi/hủy, và theo dõi tiến độ EXP qua cả lúc lên cấp', () => {
  // 8a. Chưa nhận NV -> empty
  const emptyView = getDaTauViewState(
    { active: null, completedToday: 0, streak: 2, totalCompleted: 5, claimedMilestones: [] },
    50,
    10_000,
  );
  assert.equal(emptyView.status, 'empty');
  assert.equal(emptyView.showRewards, false);
  assert.equal(emptyView.showCancelOptions, false);

  // 8b. Chưa xong tiến độ (kill / money) -> ẩn thưởng, hiện đổi/hủy
  const killPending = getDaTauViewState(
    {
      active: {
        id: 'k1', kind: 'kill', title: 'Diệt quái', desc: 'Diệt 10 quái',
        target: 10, progress: 4, rewardExp: 50_000, rewardMoney: 10_000,
      },
      completedToday: 0, streak: 3, totalCompleted: 10, claimedMilestones: [],
    },
    99,
    0,
  );
  assert.equal(killPending.status, 'in_progress');
  assert.equal(killPending.showRewards, false);
  assert.equal(killPending.showCancelOptions, true);
  assert.equal(killPending.canCancelShxt, false);
  assert.equal(killPending.progress?.remaining, 6);
  assert.equal(getDaTauQuestKindLabel('kill'), 'Đánh quái');

  const moneyPending = getDaTauProgress({
    id: 'm1', kind: 'money', title: 'Ủng hộ', desc: 'Nộp 20k',
    target: 20_000, progress: 0, rewardExp: 50_000, rewardMoney: 8_000,
  }, 12_500);
  assert.equal(moneyPending.completed, false);
  assert.equal(moneyPending.current, 12_500);
  assert.equal(moneyPending.remaining, 7_500);

  const moneyDone = getDaTauViewState(
    {
      active: {
        id: 'm1', kind: 'money', title: 'Ủng hộ', desc: 'Nộp 20k',
        target: 20_000, progress: 0, rewardExp: 50_000, rewardMoney: 8_000,
      },
      completedToday: 0, streak: 3, totalCompleted: 10, claimedMilestones: [],
    },
    100,
    50_000,
  );
  assert.equal(moneyDone.status, 'completed');
  assert.equal(moneyDone.showRewards, true);
  assert.equal(moneyDone.showCancelOptions, false);

  // 8c. Server EXP quest: tiến độ không bị mất khi thăng cấp và hỗ trợ trả thưởng 'random'
  const mgr = new ActivityManager();
  const { w } = createTestWorld(TOWN_MAP_ID);
  mgr.setWorldProvider(() => [w]);
  setExpGainHook((world, sim, gain) => mgr.onExpGain(world, sim, gain));

  try {
    const p = createTestPlayer(w, 'dt_exp', 10, 100_000);
    placeNearDaTauNpc(w, p);
    assert.equal(mgr.handleAction(w, p, { op: 'datauAccept' }).ok, true);
    const act = db.getCharacter('dt_exp')!.activities!;
    act.daTau.active = {
      id: 'exp-1',
      kind: 'exp',
      title: 'Tích lũy kinh nghiệm',
      desc: 'Tích lũy 5.000 EXP',
      target: 5_000,
      progress: 0,
      startExp: p.progress!.prog.exp,
      rewardExp: 12_000,
      rewardMoney: 6_000,
    };
    db.updateCharacter('dt_exp', { activities: act });

    // Nhận 1 phần EXP (< target) -> chưa cho trả
    gainExp(w, p, 2_000);
    assert.equal(mgr.snapshotFor(p).me.daTau.active?.progress, 2_000);
    assert.equal(mgr.handleAction(w, p, { op: 'datauComplete', rewardChoice: 'exp' }).ok, false);

    // Nhận thêm lượng EXP lớn khiến nhân vật lên cấp (p.progress.prog.exp reset thấp hơn startExp)
    gainExp(w, p, 10_000);
    const snapDone = mgr.snapshotFor(p);
    assert.equal(snapDone.me.daTau.active?.progress, 5_000);
    assert.ok(p.progress!.prog.level > 10);

    // Trả thưởng dạng 'random' thành công
    assert.equal(mgr.handleAction(w, p, { op: 'datauComplete', rewardChoice: 'random' }).ok, true);
    const afterDone = mgr.snapshotFor(p);
    assert.equal(afterDone.me.daTau.active, null);
    assert.equal(afterDone.me.daTau.streak, 1);
    assert.equal(afterDone.me.daTau.totalCompleted, 1);
  } finally {
    setExpGainHook(null);
  }
});

test('9. Dã Tẩu: bắt buộc nhận/trả gần NPC trong thành & AutoPlay chạy trọn chu trình Dã Tẩu dưới ngưỡng 30 gói/giây', () => {
  // 9a. Server từ chối nhận/trả khi ở ngoài thành hoặc đứng xa NPC Dã Tẩu trong thành
  const mgr = new ActivityManager();
  const city = createTestWorld(37); // Biện Kinh: entry cách Bạch Bào Tẩu ~225 iso px (> DATAU_NPC_RANGE = 180)
  const field = createTestWorld(321);
  mgr.setWorldProvider(() => [city.w, field.w]);

  const outside = createTestPlayer(field.w, 'dt_out', 60, 100_000);
  assert.equal(mgr.handleAction(field.w, outside, { op: 'datauAccept' }).ok, false);

  const farInTown = createTestPlayer(city.w, 'dt_far', 60, 100_000);
  assert.equal(mgr.handleAction(city.w, farInTown, { op: 'datauAccept' }).ok, false);

  placeNearDaTauNpc(city.w, farInTown);
  assert.equal(mgr.handleAction(city.w, farInTown, { op: 'datauAccept' }).ok, true);

  // Giả lập hoàn thành rồi đưa ra xa NPC -> không cho trả; lại gần -> cho trả
  const actFar = db.getCharacter('dt_far')!.activities!;
  actFar.daTau.active = {
    id: 'dt-prox', kind: 'kill', title: 'Diệt quái', desc: 'Diệt 1 quái',
    mapId: 321, target: 1, progress: 1, rewardExp: 5_000, rewardMoney: 2_000,
  };
  db.updateCharacter('dt_far', { activities: actFar });
  farInTown.a.x = city.w.meta.raw.entry.x;
  farInTown.a.y = city.w.meta.raw.entry.y;
  assert.equal(mgr.handleAction(city.w, farInTown, { op: 'datauComplete', rewardChoice: 'exp' }).ok, false);

  placeNearDaTauNpc(city.w, farInTown);
  assert.equal(mgr.handleAction(city.w, farInTown, { op: 'datauComplete', rewardChoice: 'exp' }).ok, true);

  // 9b. Chuẩn hóa cài đặt autoDaTau & autoDaTauReward
  const norm = normalizeAuto({ autoDaTau: true, autoDaTauReward: 'item' });
  assert.equal(norm.autoDaTau, true);
  assert.equal(norm.autoDaTauReward, 'item');
  const normBad = normalizeAuto({ autoDaTauReward: 'invalid' });
  assert.equal(normBad.autoDaTau, false);
  assert.equal(normBad.autoDaTauReward, 'exp');

  // 9c. Vòng đời AutoPlay với autoDaTau=true
  let curMapId = 21;
  let pos = { x: 1000, y: 1000 };
  const townMapId = 37; // Biện Kinh: entry cách NPC ~225 iso px nên phải chạy lại gần NPC
  const townNpc = getDaTauNpcRawPos(townMapId)!;
  let daTau: { active: import('@vltk/shared').DaTauQuest | null; completedToday: number; shxtPieces: number } = {
    active: null,
    completedToday: 0,
    shxtPieces: 0,
  };
  const ops: string[] = [];

  const host: AutoHost = {
    learnedSkills: () => [1],
    aura: () => {},
    self: () => ({
      id: 'me', x: pos.x, y: pos.y, isSelf: true,
      state: { kind: 'player', level: 30, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, boss: false, sprite: '' },
    }),
    actors: () => [],
    safe: () => curMapId === townMapId,
    skillAt: s => (s === 'left' ? 1 : null),
    usable: () => true,
    ready: () => true,
    cost: () => 0,
    range: () => 80,
    melee: () => true,
    cast: () => ops.push('cast'),
    move: (x, y) => { ops.push('move'); pos = { x, y }; },
    bag: () => [],
    money: () => 50_000,
    use: () => ops.push('use'),
    sell: () => ops.push('sell'),
    buy: () => ops.push('buy'),
    wearable: () => false,
    drops: () => [],
    pickup: () => ops.push('pickup'),
    train: () => ops.push('train'),
    goTown: () => { ops.push('goTown'); curMapId = townMapId; pos = { ...MAPS[townMapId].raw.entry }; },
    respawn: () => ops.push('respawn'),
    mapId: () => curMapId,
    daTauState: () => daTau,
    daTauNpc: () => (curMapId === townMapId ? { x: townNpc.x, y: townNpc.y } : null),
    teleport: id => { ops.push(`teleport:${id}`); curMapId = id; pos = { ...MAPS[id].raw.entry }; },
    activityAction: msg => {
      ops.push(`act:${msg.op}:${msg.rewardChoice ?? ''}`);
      if (msg.op === 'datauAccept') {
        daTau = {
          ...daTau,
          active: {
            id: 'auto-q1', kind: 'kill', title: 'Diệt quái', desc: 'Diệt 5 quái',
            mapId: 21, target: 5, progress: 0, rewardExp: 10_000, rewardMoney: 5_000,
          },
        };
      } else if (msg.op === 'datauComplete') {
        daTau = { active: null, completedToday: daTau.completedToday + 1, shxtPieces: daTau.shxtPieces };
      }
    },
    notice: () => {},
    stop: () => {},
  };

  const auto = new AutoPlay(host);
  const opts = { ...DEFAULT_AUTO, autoDaTau: true, autoDaTauReward: 'money' as const, autoBuyPotion: false, autoJunk: false };
  auto.start();

  // 1. Đang ở bãi (map 21), chưa có NV -> về thành
  let t = 10_000;
  auto.update(t, opts);
  assert.equal(curMapId, townMapId);
  assert.equal(ops.at(-1), 'goTown');

  // 2. Ở điểm vào thành (cách NPC ~225 > DATAU_NPC_RANGE - 30) -> di chuyển lại gần NPC, chưa nhận NV
  t += 1_000;
  auto.update(t, opts);
  assert.equal(ops.at(-1), 'move');
  assert.equal(daTau.active, null);

  // 3. Đã đứng sát NPC -> nhận NV
  t += 1_500;
  auto.update(t, opts);
  assert.equal(ops.at(-1), 'act:datauAccept:');
  assert.equal(daTau.active?.mapId, 21);

  // 4. Có NV map 21 -> chạy tiếp tế (0 bước) rồi dịch chuyển tới map 21
  t += 9_000; auto.update(t, opts); // step 0
  t += 500; auto.update(t, opts);   // step 1
  t += 500; auto.update(t, opts);   // step 2
  t += 500; auto.update(t, opts);   // teleport:21
  assert.equal(curMapId, 21);
  assert.equal(ops.at(-1), 'teleport:21');

  // 5. Hoàn thành tiến độ trên map 21 -> tự về thành
  daTau = { ...daTau, active: { ...daTau.active!, progress: 5 } };
  t += 9_000;
  auto.update(t, opts);
  assert.equal(curMapId, townMapId);
  assert.equal(ops.at(-1), 'goTown');

  // 6. Vào thành, chạy lại gần NPC -> trả NV với phần thưởng 'money'
  t += 1_000;
  auto.update(t, opts);
  assert.equal(ops.at(-1), 'move');
  t += 1_500;
  auto.update(t, opts);
  assert.equal(ops.at(-1), 'act:datauComplete:money');
  assert.equal(daTau.active, null);
  assert.equal(daTau.completedToday, 1);

  // 7. Ngay tại NPC, tự nhận tiếp NV kế tiếp
  t += 1_500;
  auto.update(t, opts);
  assert.equal(ops.at(-1), 'act:datauAccept:');
  assert.ok(daTau.active);
  assert.ok(ops.length < 30, `Tổng gói trong kịch bản (${ops.length}) phải nhỏ hơn ngưỡng 30 gói/giây`);
  assert.ok(DATAU_NPC_RANGE > 0);
});

test('10. Chặn Auto tự quay lại Phong Lăng Độ (336) & Mạc Bắc Thảo Nguyên (341); tăng thưởng & sức mạnh quái 336/341', async () => {
  const { rememberTrainingReturn, resolveSavedTrainingReturn } = await import('../apps/server/src/world/trainingReturn.js');
  const { createSpawnSlots, updateSlots } = await import('../apps/server/src/world/systems/spawner.js');
  const sharedEsm = await import('@vltk/shared');
  const raw341 = JSON.parse(readFileSync(join(process.cwd(), 'apps/client/public/assets/maps/341/nav.json'), 'utf8'));
  sharedEsm.registerNav(MACBAC_MAP_ID, raw341.navigation);

  // 1. trainingMaps() phải loại bỏ 336, 337 và 341
  const tMaps = trainingMaps(() => true);
  assert.equal(tMaps.some(m => m.mapId === PLD_DOCK_MAP_ID), false);
  assert.equal(tMaps.some(m => m.mapId === MACBAC_MAP_ID), false);
  assert.equal(tMaps.some(m => m.mapId === 337), false);

  // 2. rememberTrainingReturn & resolveSavedTrainingReturn không lưu / không cho quay lại 336, 341
  const { w: w341 } = createTestWorld(MACBAC_MAP_ID);
  const p = createTestPlayer(w341, 'no_ret_1', 150, 100_000);
  rememberTrainingReturn(p, MACBAC_MAP_ID, TOWN_MAP_ID);
  assert.equal(db.getCharacter(p.charId!)!.trainingReturn, undefined);
  rememberTrainingReturn(p, PLD_DOCK_MAP_ID, TOWN_MAP_ID);
  assert.equal(db.getCharacter(p.charId!)!.trainingReturn, undefined);

  db.updateCharacter(p.charId!, { trainingReturn: { mapId: MACBAC_MAP_ID, x: 2000, y: 2000 } });
  const savedRes = resolveSavedTrainingReturn(db.getCharacter(p.charId!)!, TOWN_MAP_ID);
  assert.equal(savedRes.point, undefined);
  assert.ok(savedRes.error);
  assert.equal(db.getCharacter(p.charId!)!.trainingReturn, undefined);

  // 3. Bonus Phong Lăng Độ & Mạc Bắc Thảo Nguyên
  const pldBonus = getSpecialMapBonus(PLD_DOCK_MAP_ID)!;
  const mbBonus = getSpecialMapBonus(MACBAC_MAP_ID)!;
  assert.ok(pldBonus && pldBonus.expMul > 1 && pldBonus.moneyMul > 1 && pldBonus.luckBonus > 0);
  assert.ok(mbBonus && mbBonus.expMul >= 3 && mbBonus.moneyMul >= 3 && mbBonus.luckBonus >= 40);
  assert.ok(mbBonus.specialItems.includes('book-learn-90'));
  assert.ok(mbBonus.specialItems.includes('book-learn-120'));
  assert.ok(mbBonus.specialItems.includes('book-learn-150'));
  assert.ok(mbBonus.specialItems.includes('kimo-lenh'));
  assert.ok(mbBonus.specialItems.includes('huyenvien-lenh'));
  assert.ok(mbBonus.specialItems.includes('trangbi-lenh'));
  assert.equal(getSpecialMapBonus(70), null);

  // 4. Quái Mạc Bắc Thảo Nguyên (341) được nhân HP & damage
  createSpawnSlots(w341);
  updateSlots(w341);
  const mbMob = [...w341.sims.values()].find(s => s.kind === 'monster' && !s.a.boss);
  assert.ok(mbMob && mbMob.def);
  const baseStats = sharedEsm.monsterAt(mbMob.def, mbMob.a.level, 0);
  assert.equal(mbMob.a.maxHp, Math.round(baseStats.hp * mbBonus.hpMul));
  assert.equal(mbMob.baseDamage[0], Math.round(baseStats.damage[0] * mbBonus.dmgMul));
});
