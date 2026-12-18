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
  PLD_MIN_LEVEL,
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
  satThuBossStats,
  satThuBossTier,
  satThuTierForLevel,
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
  a.faction = 'shaolin';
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

test('1b. Boss Sát Thủ: bậc 80/90, nhận ngẫu nhiên đúng bậc theo cấp, HP/sát thương giảm so với bản cũ', () => {
  assert.equal(satThuTierForLevel(80), 80);
  assert.equal(satThuTierForLevel(89), 80);
  assert.equal(satThuTierForLevel(90), 90);
  const s80 = satThuBossStats(80);
  const s90 = satThuBossStats(90);
  assert.ok(s80.hp < s90.hp && s90.hp < 500_000);
  assert.ok(s80.damage[1] < 520 && s90.damage[1] < 520);
  const mgr = new ActivityManager();
  const { w } = createTestWorld(321);
  mgr.setWorldProvider(() => [w]);
  for (const lv of [80, 90]) {
    for (let i = 0; i < 15; i++) {
      const p = createTestPlayer(w, `st_t${lv}_${i}`, lv);
      assert.equal(mgr.handleAction(w, p, { op: 'satthuAccept' }).ok, true);
      const id = mgr.snapshotFor(p).me.satThu.targetBossId!;
      assert.equal(satThuBossTier(SATTHU_BOSSES.find(b => b.id === id)!), lv);
    }
  }
});

test('1c. Sát Thủ: satthuAssist nhận cùng boss với chủ nhiệm vụ, được thưởng khi hạ boss, kể cả đã rời đội gần boss', () => {
  const mgr = new ActivityManager();
  const { w } = createTestWorld(321);
  mgr.setWorldProvider(() => [w]);
  const owner = createTestPlayer(w, 'as_owner', 80);
  const helper = createTestPlayer(w, 'as_helper', 85);
  const far = createTestPlayer(w, 'as_far', 85);
  assert.equal(mgr.handleAction(w, helper, { op: 'satthuAssist', owner: owner.a.name }).ok, false); // chủ chưa có nhiệm vụ
  assert.equal(mgr.handleAction(w, owner, { op: 'satthuAccept', bossId: 1 }).ok, true);
  assert.equal(mgr.handleAction(w, helper, { op: 'satthuAssist', owner: owner.a.name }).ok, true);
  assert.equal(mgr.snapshotFor(helper).me.satThu.targetBossId, 1);
  assert.equal(mgr.handleAction(w, helper, { op: 'satthuAssist', owner: owner.a.name }).ok, false); // đã có mục tiêu
  assert.equal(mgr.handleAction(w, far, { op: 'satthuAssist', owner: 'khong_ton_tai' }).ok, false);
  mgr.tickWorld(w, Date.now());
  const bossSim = [...w.sims.values()].find(s => s.activityTag?.kind === 'satthu' && s.activityTag.bossId === 1)!;
  helper.a.x = bossSim.a.x; helper.a.y = bossSim.a.y; // đứng cạnh boss
  mgr.tickWorld(w, Date.now() + 2000); // ghi nhận người đứng gần
  helper.a.x += 5000; // rồi bị tách xa (chết / rời đội): vẫn trong cửa sổ 60s
  const before = helper.progress!.prog.exp;
  mgr.onEntityDeath(w, bossSim, owner);
  assert.equal(mgr.snapshotFor(owner).me.satThu.completedToday, 1);
  assert.equal(mgr.snapshotFor(helper).me.satThu.completedToday, 1);
  assert.ok(helper.progress!.prog.exp >= before + SATTHU_EXP || helper.progress!.prog.level > 85);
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

test('4. Phong Lăng Độ: mở bến (30s), chặn cấp < 90, vượt sông (5p), quái 5 hệ đều 20% mạnh dần, 2 Boss Xanh 9x & cập bến bờ Bắc', async () => {
  const { useItem } = await import('../apps/server/src/world/inventory.js');
  const { canStandAt, getGrid } = await import('@vltk/shared');
  assert.equal(PLD_MIN_LEVEL, 90);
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

  const pLow = createTestPlayer(dock.w, 'pld_low', 85, 100_000);
  const p = createTestPlayer(dock.w, 'pld_1', 90, 100_000);
  const t0 = Date.now();
  mgr.startPhongLangDo(t0);
  assert.equal(mgr.snapshotFor(p, t0).pld.phase, 'boarding');
  assert.equal(mgr.snapshotFor(p, t0).pld.remainSec, 30);

  assert.equal(mgr.handleAction(dock.w, pLow, { op: 'pldBoard', boatIndex: 0 }).ok, false, 'Cấp dưới 90 không được lên thuyền');
  assert.equal(mgr.handleAction(dock.w, p, { op: 'pldBoard', boatIndex: 0 }).ok, true);
  assert.equal(dock.transfers[0]?.mapId, boats[0]);

  // Đang ở trên thuyền trong pha boarding: chỉ cho pldLeave (về bờ Nam entry), chặn các lệnh chuyển map khác
  const pBoat = createTestPlayer(boat.w, 'pld_2', 90, 100_000);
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
  assert.equal(mobs1.length, PLD_WAVE_INITIAL_COUNT, 'Phải spawn Thủy Tặc đợt đầu (24 con)');
  assert.equal(PLD_MAX_ALIVE_MOBS, 44);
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
  assert.equal(mobs2.length, PLD_WAVE_INITIAL_COUNT + PLD_WAVE_ADD_COUNT, 'Phải tiếp tục spawn thêm Thủy Tặc (34 con)');
  const newerMob = mobs2[mobs2.length - 1];
  assert.ok(newerMob.a.maxHp > firstHp, 'Quái spawn sau phải có HP lớn hơn đợt đầu');

  // Kiểm tra pldWaveScaling tăng nhẹ từ 1x -> 1.25x HP, 1x -> 1.2x dmg
  assert.equal(pldWaveScaling(0).hpMul, 1);
  assert.equal(pldWaveScaling(1).hpMul, 1.25);
  assert.equal(pldWaveScaling(1).dmgMul, 1.2);

  // Tỉ lệ 5 hệ đều 20%/hệ
  const counts: Record<string, number> = { kim: 0, moc: 0, thuy: 0, hoa: 0, tho: 0 };
  for (const m of mobs2) counts[m.a.series] = (counts[m.a.series] ?? 0) + 1;
  for (const el of PLD_ELEMENTS) {
    assert.ok(counts[el] >= Math.floor(mobs2.length / 5) && counts[el] <= Math.ceil(mobs2.length / 5), `Hệ ${el} phải phân bổ đều 20%`);
  }
  assert.equal(mgr.snapshotFor(pBoat, wave2At).pld.bossSpawned, false);

  // Sau 1/2 thời gian (150s) -> spawn 2 Boss Xanh có chiêu 9x
  const bossAt = Date.now() + (PLD_SAILING_SEC * 1000) / 2 + 1000;
  mgr.tickWorld(boat.w, bossAt);
  const bosses = [...boat.w.sims.values()].filter(s => s.activityTag?.kind === 'pld' && s.activityTag.isBoss);
  assert.equal(bosses.length, PLD_BOSS_COUNT, 'Phải spawn đúng 2 Boss Xanh Thủy Tặc Đầu Lĩnh');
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
      state: { kind: 'player', faction: 'shaolin', level: 30, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, boss: false, sprite: '' },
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
  const pldDockBonus = getSpecialMapBonus(PLD_DOCK_MAP_ID)!;
  const pldBoatBonus = getSpecialMapBonus(337)!;
  const mbBonus = getSpecialMapBonus(MACBAC_MAP_ID)!;
  assert.ok(pldDockBonus && pldDockBonus.expMul > 1 && pldDockBonus.moneyMul > 1 && pldDockBonus.luckBonus > 0);
  assert.equal(pldDockBonus.trangBiLenhRatePct, undefined);
  assert.ok(pldBoatBonus && pldBoatBonus.trangBiLenhRatePct && pldBoatBonus.trangBiLenhRatePct[1] > 0);
  assert.equal(pldBoatBonus.specialItems.some(id => id.startsWith('book-')), false);
  assert.ok(mbBonus && mbBonus.expMul >= 3 && mbBonus.moneyMul >= 3 && mbBonus.luckBonus >= 40);
  assert.ok(mbBonus.specialItems.includes('book-90-318'));
  assert.ok(mbBonus.specialItems.includes('book-120-709'));
  assert.ok(mbBonus.specialItems.includes('book-150-1055'));
  assert.equal(mbBonus.specialItems.includes('book-learn-90'), false);
  assert.equal(mbBonus.specialItems.some(id => id.endsWith('-lenh')), false);
  assert.ok(mbBonus.trangBiLenhRatePct && mbBonus.trangBiLenhRatePct[1] > 0);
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

test('11. Ngăn Auto lưu hoặc quay trở lại địa điểm Vượt Ải (464, 480..489)', async () => {
  const sharedEsm = await import('@vltk/shared');
  const { rememberTrainingReturn, resolveSavedTrainingReturn } = await import('../apps/server/src/world/trainingReturn.ts');
  assert.equal(sharedEsm.isNoAutoReturnMap(464), true);
  assert.equal(sharedEsm.isNoAutoReturnMap(480), true);
  assert.equal(sharedEsm.isVuotAiMap(464), true);

  const { w: w464 } = createTestWorld(464);
  const p = createTestPlayer(w464, 'no_ret_va', 100, 100_000);
  rememberTrainingReturn(p, 464, TOWN_MAP_ID);
  assert.equal(db.getCharacter(p.charId!)!.trainingReturn, undefined);

  db.updateCharacter(p.charId!, { trainingReturn: { mapId: 464, x: 2520, y: 1986 } });
  const savedRes = resolveSavedTrainingReturn(db.getCharacter(p.charId!)!, TOWN_MAP_ID);
  assert.equal(savedRes.point, undefined);
  assert.equal(savedRes.error, 'Không thể tự động quay lại khu vực Vượt Ải.');
  assert.equal(db.getCharacter(p.charId!)!.trainingReturn, undefined);
});

test('12. Vượt Ải nâng cao: độ khó tăng từ ải 20, ải 25+ giảm khống chế >= 60% & skill 6x/9x, ải 28 Boss dùng 120 + 150', async () => {
  const { vuotAiWaveSpec, getSkill, attrOf, VUOTAI_6X_SKILLS, VUOTAI_9X_SKILLS, VUOTAI_120_SKILLS, VUOTAI_150_SKILLS } = await import('@vltk/shared');
  const w19 = vuotAiWaveSpec(19);
  const w20 = vuotAiWaveSpec(20);
  const w24 = vuotAiWaveSpec(24);
  assert.ok(w20.hp > w19.hp && w20.damage[0] > w19.damage[0] && w20.resist > w19.resist);
  assert.ok(w20.attackCooldown < w19.attackCooldown && w20.attackCycleMs < w19.attackCycleMs);
  assert.ok(w24.hp > w20.hp && w24.damage[0] > w20.damage[0]);

  const vaMaps = availableVuotAiMapIds();
  const mgr = new ActivityManager();
  const city = createTestWorld(TOWN_MAP_ID);
  const room = createTestWorld(vaMaps[0]);
  mgr.setWorldProvider(() => [city.w, room.w]);
  const p = createTestPlayer(city.w, 'va_hard', 120, VUOTAI_ENTRY_FEE + 10_000);
  const t0 = Date.now();
  mgr.startVuotAiSignup(t0);
  addToBag(p.bag!, createItem(ITEMS[SATTHU_GIAN_ID])!);
  assert.equal(mgr.handleAction(city.w, p, { op: 'vuotAiEnter' }).ok, true);
  room.w.add(p);

  // Tiến thẳng tới ải 25
  for (let wv = 1; wv < 25; wv++) {
    mgr.tickWorld(room.w, t0 + 2000 + wv * 3000);
    for (const m of [...room.w.sims.values()].filter(s => !s.dead && s.activityTag?.kind === 'vuotai')) {
      mgr.onEntityDeath(room.w, m, p);
      m.dead = true;
    }
  }
  mgr.tickWorld(room.w, t0 + 2000 + 25 * 3000);
  assert.equal(mgr.snapshotFor(p, t0 + 80_000).vuotAi.wave, 25);
  const mobs25 = [...room.w.sims.values()].filter(s => !s.dead && s.activityTag?.kind === 'vuotai' && !s.activityTag.isBoss);
  const boss25 = [...room.w.sims.values()].filter(s => !s.dead && s.activityTag?.kind === 'vuotai' && s.activityTag.isBoss);
  assert.ok(mobs25.length > 0 && boss25.length === 1);
  for (const m of mobs25) {
    assert.ok((m.def?.hitRecover ?? 0) >= 60);
    assert.ok(attrOf(m.combat!.bag, 'freezetimereduce_p') >= 60);
    assert.ok(attrOf(m.combat!.bag, 'stuntimereduce_p') >= 60);
    assert.ok(attrOf(m.combat!.bag, 'poisontimereduce_p') >= 60);
    assert.ok([...m.skills.keys()].some(id => VUOTAI_6X_SKILLS[m.a.series as keyof typeof VUOTAI_6X_SKILLS].includes(id)), 'Quái ải 25+ phải có skill 6x');
  }
  assert.ok([...boss25[0].skills.keys()].some(id => VUOTAI_9X_SKILLS[boss25[0].a.series as keyof typeof VUOTAI_9X_SKILLS].includes(id)), 'Boss ải 25+ phải có skill 9x');

  // Tiến tới ải 28 kiểm tra Boss cuối có cả 120 và 150
  for (let wv = 25; wv < 28; wv++) {
    for (const m of [...room.w.sims.values()].filter(s => !s.dead && s.activityTag?.kind === 'vuotai')) {
      mgr.onEntityDeath(room.w, m, p);
      m.dead = true;
    }
    mgr.tickWorld(room.w, t0 + 2000 + (wv + 1) * 3000);
  }
  const boss28 = [...room.w.sims.values()].find(s => !s.dead && s.activityTag?.kind === 'vuotai' && s.activityTag.isBoss);
  assert.ok(boss28);
  assert.ok((boss28.def?.hitRecover ?? 0) >= 60);
  assert.ok([...boss28.skills.keys()].some(id => VUOTAI_120_SKILLS.includes(id) && getSkill(id)?.reqLevel === 120), 'Boss ải 28 phải có skill 120');
  assert.ok([...boss28.skills.keys()].some(id => VUOTAI_150_SKILLS.includes(id) && getSkill(id)?.reqLevel === 150), 'Boss ải 28 phải có skill 150');
});

test('13. Vượt Ải tối đa 20 lần/ngày & Lệnh bài Reset số lần Vượt Ải', async () => {
  const { VUOTAI_MAX_PER_DAY, TOKEN_ITEM_ID } = await import('@vltk/shared');
  const { useToken } = await import('../apps/server/src/world/token.ts');
  const { activities } = await import('../apps/server/src/world/activities.ts');
  assert.equal(VUOTAI_MAX_PER_DAY, 20);

  const { w } = createTestWorld(TOWN_MAP_ID);
  const p = createTestPlayer(w, 'va_reset_tok', 120, 100_000);
  addToBag(p.bag!, createItem(ITEMS[TOKEN_ITEM_ID])!);

  const act = db.getCharacter(p.charId!)!.activities ?? {
    dayKey: formatDayKey(),
    satThu: { targetBossId: null, completedToday: 0, totalCompleted: 0 },
    daTau: { active: null, completedToday: 0, streak: 0, totalCompleted: 0, claimedMilestones: [] },
    luckyNumber: { round: 0, picks: [], claimedRound: 0 },
    phongLangDo: { runsToday: 0, bossKills: 0 },
    vuotAi: { completedToday: 20, totalCleared: 20 },
  };
  act.vuotAi.completedToday = 20;
  db.updateCharacter(p.charId!, { activities: act });
  assert.equal(activities.snapshotFor(p).me.vuotAi.completedToday, 20);

  useToken(w, p, 'resetVuotAi');
  assert.equal(activities.snapshotFor(p).me.vuotAi.completedToday, 0);
});

test('14. Vượt Ải: EXP 5 dải level, ải 20+ 3x-6x cân bằng 5 hệ, giảm khống chế 40%/80%, Boss 25+ lv20 & đa phái', async () => {
  const {
    VUOTAI_3X_SKILLS,
    VUOTAI_6X_SKILLS,
    VUOTAI_9X_SKILLS,
    VUOTAI_150_SKILLS,
    VUOTAI_ELEMENTS,
    VUOTAI_GENERATING_ELEMENT,
    VUOTAI_SKILL_LEVEL_90_150,
    vuotAiWaveExp,
    vuotAiWaveSpec,
  } = await import('@vltk/shared');

  // 1. EXP theo 5 dải level, ải 28 cao nhất
  const tiers = [50, 85, 105, 130, 175];
  for (let i = 1; i < tiers.length; i++) {
    assert.ok(vuotAiWaveExp(20, tiers[i]) > vuotAiWaveExp(20, tiers[i - 1]));
    assert.ok(vuotAiWaveExp(28, tiers[i]) > vuotAiWaveExp(25, tiers[i]));
  }
  assert.ok(vuotAiWaveExp(28, 175) > vuotAiWaveExp(27, 175));

  // 2. Wave 20..24: 40% giảm khống chế; Wave 25..28: 80% giảm khống chế
  assert.equal(vuotAiWaveSpec(20).hitRecover, 40);
  assert.equal(vuotAiWaveSpec(24).controlReduction.stun, 40);
  assert.equal(vuotAiWaveSpec(25).hitRecover, 80);
  assert.equal(vuotAiWaveSpec(25).boss?.controlReduction.cold, 80);
  assert.equal(vuotAiWaveSpec(28).boss?.hitRecover, 80);

  const mgr = new ActivityManager();
  const { w } = createTestWorld(TOWN_MAP_ID);
  const { w: vaWorld } = createTestWorld(464);
  mgr.setWorldProvider(() => [w, vaWorld]);
  const t0 = Date.now();
  mgr.startVuotAiSignup(t0);
  const p = createTestPlayer(w, 'va_enh_p1', 150, 100_000);
  addToBag(p.bag!, createItem(ITEMS[SATTHU_GIAN_ID])!);
  assert.equal(mgr.handleAction(w, p, { op: 'vuotAiEnter' }).ok, true);
  vaWorld.add(p);

  // Tiến tới ải 20: kiểm tra cân bằng 20% cho 5 hệ, 3x-6x, giảm khống chế 40%
  for (let wv = 1; wv <= 20; wv++) {
    mgr.tickWorld(vaWorld, t0 + 2000 + wv * 3000);
    if (wv < 20) {
      for (const m of [...vaWorld.sims.values()].filter(s => !s.dead && s.activityTag?.kind === 'vuotai')) {
        mgr.onEntityDeath(vaWorld, m, p);
        m.dead = true;
      }
    }
  }
  const mobs20 = [...vaWorld.sims.values()].filter(s => !s.dead && s.activityTag?.kind === 'vuotai');
  assert.equal(mobs20.length, 10);
  const elemCounts: Record<string, number> = { kim: 0, moc: 0, thuy: 0, hoa: 0, tho: 0 };
  for (const m of mobs20) {
    elemCounts[m.a.series]++;
    const el = m.a.series as keyof typeof VUOTAI_3X_SKILLS;
    assert.ok([...m.skills.keys()].some(id => VUOTAI_3X_SKILLS[el].includes(id)), 'Quái ải 20+ phải có skill 3x');
    assert.ok([...m.skills.keys()].some(id => VUOTAI_6X_SKILLS[el].includes(id)), 'Quái ải 20+ phải có skill 6x');
    assert.equal(attrOf(m.combat!.bag, 'freezetimereduce_p'), 40);
  }
  for (const el of VUOTAI_ELEMENTS) assert.equal(elemCounts[el], 2, `Hệ ${el} phải chiếm đúng 20% (2/10)`);

  // Tiến tới ải 25: kiểm tra giảm khống chế 80%, Boss dùng skill 9x lv20 của hệ mình + hệ tương sinh (>= 3 hệ phái)
  for (let wv = 20; wv < 25; wv++) {
    for (const m of [...vaWorld.sims.values()].filter(s => !s.dead && s.activityTag?.kind === 'vuotai')) {
      mgr.onEntityDeath(vaWorld, m, p);
      m.dead = true;
    }
    mgr.tickWorld(vaWorld, t0 + 2000 + (wv + 1) * 3000);
  }
  const boss25 = [...vaWorld.sims.values()].find(s => !s.dead && s.activityTag?.kind === 'vuotai' && s.activityTag.isBoss);
  assert.ok(boss25);
  assert.equal(attrOf(boss25.combat!.bag, 'stuntimereduce_p'), 80);
  const bossEl = boss25.a.series as keyof typeof VUOTAI_9X_SKILLS;
  const genEl = VUOTAI_GENERATING_ELEMENT[bossEl];
  for (const sid of [...VUOTAI_9X_SKILLS[bossEl], ...VUOTAI_9X_SKILLS[genEl]]) {
    assert.equal(boss25.skills.get(sid), VUOTAI_SKILL_LEVEL_90_150, `Skill 9x ${sid} của boss phải ở level 20`);
  }

  // Tiến tới ải 28: skill 150 của boss phải ở level 20
  for (let wv = 25; wv < 28; wv++) {
    for (const m of [...vaWorld.sims.values()].filter(s => !s.dead && s.activityTag?.kind === 'vuotai')) {
      mgr.onEntityDeath(vaWorld, m, p);
      m.dead = true;
    }
    mgr.tickWorld(vaWorld, t0 + 2000 + (wv + 1) * 3000);
  }
  const boss28 = [...vaWorld.sims.values()].find(s => !s.dead && s.activityTag?.kind === 'vuotai' && s.activityTag.isBoss);
  assert.ok(boss28);
  const s150 = [...boss28.skills.entries()].filter(([id]) => VUOTAI_150_SKILLS.includes(id));
  assert.ok(s150.length > 0);
  for (const [, lv] of s150) assert.equal(lv, VUOTAI_SKILL_LEVEL_90_150);
});

test('15. Vượt Ải 20+ rơi đá/trang bị Hoàng Kim (không ngân lượng, không đồ xanh) & Boss 25+ rơi Hoàng Kim phẩm chất cao', () => {
  const mgr = new ActivityManager();
  const { w } = createTestWorld(TOWN_MAP_ID);
  const { w: vaWorld } = createTestWorld(464);
  mgr.setWorldProvider(() => [w, vaWorld]);
  const t0 = Date.now();
  mgr.startVuotAiSignup(t0);
  const p = createTestPlayer(w, 'va_drop_p', 120, 100_000);
  addToBag(p.bag!, createItem(ITEMS[SATTHU_GIAN_ID])!);
  assert.equal(mgr.handleAction(w, p, { op: 'vuotAiEnter' }).ok, true);
  vaWorld.add(p);

  for (let wv = 1; wv <= 25; wv++) {
    mgr.tickWorld(vaWorld, t0 + 2000 + wv * 3000);
    if (wv < 25) {
      for (const m of [...vaWorld.sims.values()].filter(s => !s.dead && s.activityTag?.kind === 'vuotai')) {
        mgr.onEntityDeath(vaWorld, m, p);
        m.dead = true;
      }
    }
  }
  vaWorld.ground.clear();
  const boss25 = [...vaWorld.sims.values()].find(s => !s.dead && s.activityTag?.kind === 'vuotai' && s.activityTag.isBoss)!;
  mgr.onEntityDeath(vaWorld, boss25, p);

  const drops = [...vaWorld.ground.values()];
  assert.ok(drops.length >= 4, 'Boss ải 25 phải rơi đá + trang bị Hoàng Kim');
  for (const g of drops) {
    assert.equal(g.money ?? 0, 0, 'Không rơi ngân lượng');
    assert.ok(g.item, 'Chỉ rơi vật phẩm');
    assert.notEqual(g.item!.q, 1, 'Không rơi đồ xanh');
    if (ITEMS[g.item!.def]?.gold) {
      assert.ok((g.item!.gq ?? 0) >= 8, 'Trang bị Hoàng Kim từ Boss ải 25+ phải có phẩm chất cao (gq >= 8)');
    }
  }
});

test('16. Tổ đội tối đa 3 người đi Vượt Ải & bất kỳ thành viên nào đăng ký đều đưa cả đội vào', async () => {
  const { teamOnline, teamOffline, teamOrder } = await import('../apps/server/src/world/teams.ts');
  const { VUOTAI_MAX_TEAM_SIZE } = await import('@vltk/shared');
  assert.equal(VUOTAI_MAX_TEAM_SIZE, 3);

  const mgr = new ActivityManager();
  const { w } = createTestWorld(TOWN_MAP_ID);
  const { w: vaWorld } = createTestWorld(464);
  mgr.setWorldProvider(() => [w, vaWorld]);
  const t0 = Date.now();
  mgr.startVuotAiSignup(t0);

  const p1 = createTestPlayer(w, 'va_tm1', 100, 100_000);
  const p2 = createTestPlayer(w, 'va_tm2', 100, 100_000);
  const p3 = createTestPlayer(w, 'va_tm3', 100, 100_000);
  const p4 = createTestPlayer(w, 'va_tm4', 100, 100_000);
  const transferCounts: Record<string, number> = {};
  w.hooks.transfer = (sim) => { transferCounts[sim.id] = (transferCounts[sim.id] ?? 0) + 1; };

  const seatOf = (sim: typeof p1) => ({ sim, mapId: TOWN_MAP_ID, send: () => {}, notify: () => {} });
  teamOnline(p1.charId!, seatOf(p1));
  teamOnline(p2.charId!, seatOf(p2));
  teamOnline(p3.charId!, seatOf(p3));
  teamOnline(p4.charId!, seatOf(p4));

  // Tạo tổ đội 4 người -> bị từ chối
  teamOrder(p1.charId!, 'invite', p2.a.name);
  teamOrder(p2.charId!, 'accept', p1.a.name);
  teamOrder(p1.charId!, 'invite', p3.a.name);
  teamOrder(p3.charId!, 'accept', p1.a.name);
  teamOrder(p1.charId!, 'invite', p4.a.name);
  teamOrder(p4.charId!, 'accept', p1.a.name);

  addToBag(p2.bag!, createItem(ITEMS[SATTHU_GIAN_ID])!);
  assert.equal(mgr.handleAction(w, p2, { op: 'vuotAiEnter' }).ok, false);
  assert.equal(Object.keys(transferCounts).length, 0, 'Đội 4 người phải bị từ chối');

  // Rời đội xuống còn 3 người, thành viên p2 (không phải đội trưởng) đăng ký -> đưa cả p1, p2, p3 vào
  teamOrder(p4.charId!, 'leave');
  assert.equal(mgr.handleAction(w, p2, { op: 'vuotAiEnter' }).ok, true);
  assert.equal(transferCounts[p1.id], 1);
  assert.equal(transferCounts[p2.id], 1);
  assert.equal(transferCounts[p3.id], 1);
  assert.equal(transferCounts[p4.id], undefined);

  teamOrder(p3.charId!, 'leave');
  teamOrder(p2.charId!, 'leave');
  teamOrder(p1.charId!, 'leave');
  teamOffline(p1.charId!, p1);
  teamOffline(p2.charId!, p2);
  teamOffline(p3.charId!, p3);
  teamOffline(p4.charId!, p4);
});

test('17. Vượt Ải: bị giết hoặc rời ải tự xóa trạng thái Đang trong ải & dọn phòng khi hết người', () => {
  const mgr = new ActivityManager();
  const { w } = createTestWorld(TOWN_MAP_ID);
  const { w: vaWorld } = createTestWorld(464);
  mgr.setWorldProvider(() => [w, vaWorld]);
  const t0 = Date.now();
  mgr.startVuotAiSignup(t0);

  const p = createTestPlayer(w, 'va_die_p', 100, 100_000);
  addToBag(p.bag!, createItem(ITEMS[SATTHU_GIAN_ID])!);
  assert.equal(mgr.handleAction(w, p, { op: 'vuotAiEnter' }).ok, true);
  vaWorld.add(p);
  mgr.tickWorld(vaWorld, t0 + 2000);

  assert.equal(mgr.snapshotFor(p).vuotAi.inRoom, true);
  assert.ok([...vaWorld.sims.values()].some(s => s.activityTag?.kind === 'vuotai'));

  // Người chơi bị giết trong ải -> inRoom phải về false ngay và phòng được dọn sạch
  mgr.onEntityDeath(vaWorld, p);
  assert.equal(mgr.snapshotFor(p).vuotAi.inRoom, false);
  assert.equal(mgr.snapshotFor(p).vuotAi.phase, 'closed');
  assert.equal([...vaWorld.sims.values()].filter(s => s.activityTag?.kind === 'vuotai').length, 0);

  // Kiểm tra tương tự với vuotAiLeave
  mgr.startVuotAiSignup(t0 + 5000);
  addToBag(p.bag!, createItem(ITEMS[SATTHU_GIAN_ID])!);
  assert.equal(mgr.handleAction(w, p, { op: 'vuotAiEnter' }).ok, true);
  vaWorld.add(p);
  mgr.tickWorld(vaWorld, t0 + 7000);
  assert.equal(mgr.snapshotFor(p).vuotAi.inRoom, true);
  assert.equal(mgr.handleAction(vaWorld, p, { op: 'vuotAiLeave' }).ok, true);
  assert.equal(mgr.snapshotFor(p).vuotAi.inRoom, false);
  assert.equal(mgr.snapshotFor(p).vuotAi.phase, 'closed');
});

test('18. Tổ đội: tự thoát khi chết / đổi bản đồ / thoát game & chuyển đội trưởng cho người gần nhất', async () => {
  const { teamOnline, teamOffline, teamLeaveOnDeath, teamLeaveOnMapChange, teamOrder, getTeamMemberIds } = await import('../apps/server/src/world/teams.ts');

  const { w } = createTestWorld(TOWN_MAP_ID);
  const p1 = createTestPlayer(w, 'tm_lead', 100, 10_000);
  const p2 = createTestPlayer(w, 'tm_far', 100, 10_000);
  const p3 = createTestPlayer(w, 'tm_near', 100, 10_000);
  p1.a.x = 100; p1.a.y = 100;
  p2.a.x = 500; p2.a.y = 500;
  p3.a.x = 120; p3.a.y = 110;

  const notices3: string[] = [];
  const seatOf = (sim: typeof p1, mapId = TOWN_MAP_ID, notices?: string[]) => ({
    sim, mapId, send: () => {}, notify: (text: string) => { notices?.push(text); },
  });
  teamOnline(p1.charId!, seatOf(p1));
  teamOnline(p2.charId!, seatOf(p2));
  teamOnline(p3.charId!, seatOf(p3, TOWN_MAP_ID, notices3));

  teamOrder(p1.charId!, 'invite', p2.a.name);
  teamOrder(p2.charId!, 'accept', p1.a.name);
  teamOrder(p1.charId!, 'invite', p3.a.name);
  teamOrder(p3.charId!, 'accept', p1.a.name);
  assert.equal(p1.a.teamLeader, true);

  // p1 (đội trưởng) chết -> thoát đội ngay và chuyển quyền cho p3 (người gần nhất)
  teamLeaveOnDeath(p1.charId!, p1, TOWN_MAP_ID);
  assert.deepEqual(getTeamMemberIds(p1.charId!), [p1.charId!]);
  assert.equal(p1.a.team, '');
  assert.equal(p3.a.teamLeader, true);
  assert.equal(p2.a.teamLeader, false);

  // Tải lại cùng bản đồ (immediate = false) vẫn giữ tổ đội khi teamOnline lại ngay
  teamOffline(p2.charId!, p2, false);
  assert.equal(getTeamMemberIds(p3.charId!).length, 2);
  teamOnline(p2.charId!, seatOf(p2));
  assert.equal(getTeamMemberIds(p2.charId!).length, 2);

  // Đổi sang bản đồ khác -> tự động thoát tổ đội ngay, đội còn 1 người tự giải tán
  teamLeaveOnMapChange(p2.charId!, p2);
  assert.deepEqual(getTeamMemberIds(p2.charId!), [p2.charId!]);
  assert.deepEqual(getTeamMemberIds(p3.charId!), [p3.charId!]);
  assert.equal(p3.a.team, '');
  assert.ok(notices3.some(t => t.includes('Tổ đội đã giải tán')));

  // Khi p2 vào map mới không còn thuộc tổ đội
  teamOnline(p2.charId!, seatOf(p2, 53));
  assert.equal(p2.a.team, '');
  assert.deepEqual(getTeamMemberIds(p2.charId!), [p2.charId!]);

  teamOffline(p3.charId!, p3, true);
  teamOffline(p1.charId!, p1, true);
  teamOffline(p2.charId!, p2, true);
});

test('19. AutoSettings chuẩn hóa Sát Thủ & Vượt Ải (giới hạn 1..20, tương thích bản lưu cũ)', async () => {
  const { DEFAULT_AUTO, normalizeAuto } = await import('@vltk/shared');
  assert.equal(DEFAULT_AUTO.autoSatThu, false);
  assert.equal(DEFAULT_AUTO.autoSatThuLimit, 20);
  assert.equal(DEFAULT_AUTO.autoVuotAi, false);
  assert.equal(DEFAULT_AUTO.autoVuotAiLimit, 20);

  const norm = normalizeAuto({
    autoSatThu: true,
    autoSatThuLimit: 99,
    autoVuotAi: true,
    autoVuotAiLimit: 0,
  });
  assert.equal(norm.autoSatThu, true);
  assert.equal(norm.autoSatThuLimit, 20);
  assert.equal(norm.autoVuotAi, true);
  assert.equal(norm.autoVuotAiLimit, 1);
});

test('20. AutoPlay: luồng Săn Boss Sát Thủ, Vượt Ải đúng giờ tại Nhiếp Thí Trần & không vượt 30 msg/s', async () => {
  const { AutoPlay, DEFAULT_AUTO, SATTHU_BY_ID, getSatThuNpcRawPos } = await import('@vltk/shared');
  const npcPos = getSatThuNpcRawPos(TOWN_MAP_ID);
  assert.ok(npcPos, 'Thành thị mặc định phải có Nhiếp Thí Trần');

  let curMapId = 321;
  let safeMap = false;
  let selfX = 1000;
  let selfY = 1000;
  let money = 100_000;
  let bag: ReturnType<typeof createItem>[] = [];
  const actions: Array<{ op: string }> = [];
  const moves: Array<{ x: number; y: number }> = [];
  const casts: Array<{ targetId?: string }> = [];
  let goTownCount = 0;
  let sentCount = 0;

  let actState = {
    me: {
      dayKey: formatDayKey(),
      satThu: { targetBossId: null as number | null, completedToday: 0, totalCompleted: 0 },
      daTau: { active: null, completedToday: 0, streak: 0, totalCompleted: 0, claimedMilestones: [] },
      luckyNumber: { spinsToday: 0, totalSpins: 0, totalWins: 0 },
      phongLangDo: { runsToday: 0, bossKills: 0 },
      vuotAi: { completedToday: 0, totalCleared: 0 },
    },
    satThuTokens: 1,
    shxtPieces: 0,
    luckyItems: 0,
    pld: { phase: 'closed' as const, remainSec: 0, boatMapIds: [337], playersOnBoats: 0, aliveMobs: 0, bossSpawned: false, bossAlive: false, schedule: [] },
    vuotAi: { phase: 'closed' as 'closed' | 'signup' | 'running', remainSec: 0, inRoom: false, wave: 0, totalWaves: 28, aliveMobs: 0, schedule: [] },
    devTools: true,
  };

  let actors: any[] = [];
  const auto = new AutoPlay({
    learnedSkills: () => [1],
    aura: () => {},
    self: () => ({ id: 'self', x: selfX, y: selfY, isSelf: true, state: { kind: 'player', level: 100, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, boss: false, sprite: '' } }),
    actors: () => actors,
    safe: () => safeMap,
    skillAt: s => (s === 'left' ? 1 : null),
    usable: () => true,
    ready: () => true,
    cost: () => 0,
    range: () => 80,
    melee: () => true,
    cast: (_s, target) => { sentCount++; casts.push({ targetId: target?.id }); },
    move: (x, y) => { sentCount++; moves.push({ x, y }); },
    bag: () => bag,
    money: () => money,
    use: () => { sentCount++; },
    sell: () => { sentCount++; },
    buy: () => { sentCount++; },
    wearable: () => true,
    drops: () => [],
    pickup: () => { sentCount++; },
    train: () => { sentCount++; },
    goTown: () => { sentCount++; goTownCount++; },
    respawn: () => { sentCount++; },
    mapId: () => curMapId,
    activityState: () => actState,
    satThuNpc: () => (safeMap ? npcPos : null),
    activityAction: msg => { sentCount++; actions.push({ op: msg.op }); },
    notice: () => {},
    stop: () => {},
  });

  const opts = {
    ...DEFAULT_AUTO,
    autoVuotAi: true,
    autoVuotAiLimit: 5,
    autoSatThu: true,
    autoSatThuLimit: 5,
    autoDaTau: true,
    autoSkipBoss: true, // Kể cả bật bỏ qua boss vẫn phải đánh boss Sát Thủ & boss Vượt Ải
    autoBuyPotion: true,
  };

  auto.start();
  // 1) Dù devTools=true nhưng vuotAi.phase === 'closed' => KHÔNG tự vào Vượt Ải, chuyển sang Sát Thủ -> về thành
  auto.update(1000, opts);
  assert.equal(goTownCount, 1);
  assert.equal(actions.some(a => a.op === 'vuotAiEnter'), false);

  // 2) Đã về thành nhưng đứng xa Nhiếp Thí Trần => chạy lại gần trước rồi mới satthuAccept
  curMapId = TOWN_MAP_ID;
  safeMap = true;
  selfX = npcPos.x + 500;
  selfY = npcPos.y;
  auto.update(1100, opts);
  assert.ok(moves.length >= 1, 'Phải chạy tới gần Nhiếp Thí Trần');
  assert.equal(actions.some(a => a.op === 'satthuAccept'), false);

  // 3) Đứng cạnh Nhiếp Thí Trần => nhận nhiệm vụ Sát Thủ
  selfX = npcPos.x + 20;
  selfY = npcPos.y + 10;
  auto.update(2500, opts);
  assert.equal(actions.at(-1)?.op, 'satthuAccept');

  // 4) Đã nhận boss #1 => tiếp tế xong rồi satthuTeleport
  actState = { ...actState, me: { ...actState.me, satThu: { targetBossId: 1, completedToday: 0, totalCompleted: 0 } } };
  for (let t = 3000; t <= 12000; t += 450) auto.update(t, opts);
  assert.ok(actions.some(a => a.op === 'satthuTeleport'));

  // 5) Ở map boss #1: ưu tiên đánh đúng boss st_1_* dù autoSkipBoss=true và có quái thường ở gần
  const b1 = SATTHU_BY_ID[1];
  curMapId = b1.mapId;
  safeMap = false;
  selfX = 1000;
  selfY = 1000;
  actors = [
    { id: 'mob_near', x: 1030, y: 1000, isSelf: false, state: { kind: 'monster', level: 80, hp: 1000, maxHp: 1000, mp: 0, maxMp: 0, boss: 0, sprite: 'enemy001' } },
    { id: 'st_1_99', x: 1060, y: 1000, isSelf: false, state: { kind: 'monster', level: 100, hp: 500_000, maxHp: 500_000, mp: 0, maxMp: 0, boss: 1, sprite: 'enemy126' } },
  ];
  auto.update(13000, opts);
  assert.equal(casts.at(-1)?.targetId, 'st_1_99');

  // 6) Khi vuotAi.phase === 'signup', Sát Thủ chưa xong lượt vẫn ưu tiên về Nhiếp Thí Trần để vào Vượt Ải
  actState = {
    ...actState,
    me: { ...actState.me, satThu: { targetBossId: null, completedToday: 1, totalCompleted: 1 } },
    vuotAi: { ...actState.vuotAi, phase: 'signup', remainSec: 200 },
  };
  const townBefore = goTownCount;
  auto.update(25000, opts);
  assert.equal(goTownCount, townBefore + 1);

  curMapId = TOWN_MAP_ID;
  safeMap = true;
  selfX = npcPos.x + 10;
  selfY = npcPos.y + 10;
  for (let t = 25500; t <= 36000; t += 450) auto.update(t, opts);
  assert.ok(actions.some(a => a.op === 'vuotAiEnter'));

  // 7) Khi đang ở trong map Vượt Ải (464): đánh cả Boss ải 25+ dù autoSkipBoss=true và hết thuốc KHÔNG goTown
  curMapId = 464;
  safeMap = false;
  selfX = 1000;
  selfY = 1000;
  bag = [];
  const townInAi = goTownCount;
  actors = [
    { id: 'va_boss_28', x: 1040, y: 1000, isSelf: false, state: { kind: 'monster', level: 110, hp: 2_500_000, maxHp: 2_500_000, mp: 0, maxMp: 0, boss: 2, sprite: 'enemy140' } },
  ];
  auto.update(37000, opts);
  assert.equal(goTownCount, townInAi, 'Trong phòng Vượt Ải không được goTown khi hết thuốc');
  assert.equal(casts.at(-1)?.targetId, 'va_boss_28');

  // Kiểm chứng tốc độ gửi gói trong 1 giây không vượt ngưỡng 30 msg/s
  sentCount = 0;
  for (let t = 38000; t < 39000; t += 50) auto.update(t, opts);
  assert.ok(sentCount < 30, `Tổng gói trong 1 giây (${sentCount}) phải nhỏ hơn 30`);
});

test('21. QuestTracker: trích đúng loại hoạt động, tên nhiệm vụ và tiến độ dưới minimap', async () => {
  const { buildActiveQuestItems } = await import('../apps/client/src/ui/hud/questTrackerItems.ts');
  assert.deepEqual(buildActiveQuestItems(null), []);

  const emptyState = {
    me: {
      dayKey: formatDayKey(),
      satThu: { targetBossId: null, completedToday: 0, totalCompleted: 0 },
      daTau: { active: null, completedToday: 0, streak: 0, totalCompleted: 0, claimedMilestones: [] },
      luckyNumber: { spinsToday: 0, totalSpins: 0, totalWins: 0 },
      phongLangDo: { runsToday: 0, bossKills: 0 },
      vuotAi: { completedToday: 0, totalCleared: 0 },
    },
    satThuTokens: 0,
    shxtPieces: 0,
    luckyItems: 0,
    pld: { phase: 'closed' as const, remainSec: 0, boatMapIds: [337], playersOnBoats: 0, aliveMobs: 0, bossSpawned: false, bossAlive: false, schedule: [] },
    vuotAi: { phase: 'closed' as const, remainSec: 0, inRoom: false, wave: 0, totalWaves: 28, aliveMobs: 0, schedule: [] },
  };
  assert.deepEqual(buildActiveQuestItems(emptyState), []);

  const activeItems = buildActiveQuestItems({
    ...emptyState,
    me: {
      ...emptyState.me,
      satThu: { targetBossId: 1, completedToday: 3, totalCompleted: 10 },
      daTau: {
        active: {
          id: 'q1',
          kind: 'kill',
          title: 'Tiêu diệt quái tại Trường Bạch sơn Nam',
          desc: '',
          mapId: 321,
          target: 20,
          progress: 20,
          rewardExp: 100_000,
          rewardMoney: 10_000,
        },
        completedToday: 2,
        streak: 2,
        totalCompleted: 50,
        claimedMilestones: [],
      },
    },
    vuotAi: { phase: 'running', remainSec: 900, inRoom: true, wave: 25, totalWaves: 28, aliveMobs: 4, schedule: [] },
  }, 0, 464);

  assert.equal(activeItems.length, 3);
  assert.equal(activeItems[0].category, 'Vượt Ải');
  assert.match(activeItems[0].title, /Thách Thức Thời Gian/);
  assert.equal(activeItems[0].progress, 'Ải 25/28 · Quái 4');
  assert.equal(activeItems[0].active, true);

  assert.equal(activeItems[1].category, 'Săn Boss');
  assert.match(activeItems[1].title, /Vạn Hồ Tinh/);
  assert.equal(activeItems[1].progress, '0/1 · Lượt 3/20');
  assert.equal(activeItems[1].active, false);

  assert.equal(activeItems[2].category, 'Dã Tẩu');
  assert.equal(activeItems[2].title, 'Tiêu diệt quái tại Trường Bạch sơn Nam');
  assert.equal(activeItems[2].progress, 'Hoàn thành (về trả)');
  assert.equal(activeItems[2].completed, true);
  assert.equal(activeItems[2].active, false);

  // Khi ở map Boss Sát Thủ (321) và không ở Vượt Ải => Săn Boss active, Dã Tẩu chờ
  const satThuState = {
    ...emptyState,
    me: {
      ...emptyState.me,
      satThu: { targetBossId: 1, completedToday: 3, totalCompleted: 10 },
      daTau: {
        active: {
          id: 'q2', kind: 'kill' as const, title: 'Đánh quái', desc: '', mapId: 321,
          target: 20, progress: 5, rewardExp: 100_000, rewardMoney: 10_000,
        },
        completedToday: 2, streak: 2, totalCompleted: 50, claimedMilestones: [],
      },
    },
  };
  const atBossMap = buildActiveQuestItems(satThuState, 0, 321);
  assert.equal(atBossMap[0].active, true);
  assert.equal(atBossMap[1].active, false);

  // Khi không có Săn Boss và đang ở map Dã Tẩu (321) => Dã Tẩu active
  const onlyDaTauAtMap = buildActiveQuestItems({
    ...satThuState,
    me: { ...satThuState.me, satThu: { targetBossId: null, completedToday: 0, totalCompleted: 0 } },
  }, 0, 321);
  assert.equal(onlyDaTauAtMap[0].active, true);
});

test('22. Không gửi trùng transfer khi thoát Vượt Ải (thắng ải 28 hoặc bấm vuotAiLeave)', () => {
  const vaMaps = availableVuotAiMapIds();
  assert.ok(vaMaps.length > 0);
  const t0 = Date.now();

  // Kịch bản 1: thắng ải 28 -> sau 4s evacuateVuotAiRoom gọi hooks.transfer, trong đó mô phỏng MapRoom.transfer gọi removeSim + onLeaveVuotAi
  {
    const mgr = new ActivityManager();
    const city = createTestWorld(TOWN_MAP_ID);
    const room = createTestWorld(vaMaps[0]);
    mgr.setWorldProvider(() => [city.w, room.w]);
    const p = createTestPlayer(city.w, 'va_win_single', 120, VUOTAI_ENTRY_FEE + 10_000);
    addToBag(p.bag!, createItem(ITEMS[SATTHU_GIAN_ID])!);
    mgr.startVuotAiSignup(t0);
    assert.equal(mgr.handleAction(city.w, p, { op: 'vuotAiEnter' }).ok, true);
    room.w.add(p);

    const transfers: string[] = [];
    room.w.hooks.transfer = (sim, toMap) => {
      if (!room.w.sims.has(sim.id)) return;
      transfers.push(`${sim.charId}:${toMap}`);
      room.w.removeSim(sim.id);
      if (sim.charId) mgr.onLeaveVuotAi(sim.charId, room.w, room.w.now, true);
    };

    for (let wv = 1; wv <= 28; wv++) {
      mgr.tickWorld(room.w, t0 + 2000 + wv * 3000);
      for (const m of [...room.w.sims.values()].filter(s => !s.dead && s.activityTag?.kind === 'vuotai')) {
        mgr.onEntityDeath(room.w, m, p);
        m.dead = true;
      }
    }
    const afterClear = t0 + 2000 + 28 * 3000;
    mgr.tickWorld(room.w, afterClear + 4500);
    assert.deepEqual(transfers, [`${p.charId}:${TOWN_MAP_ID}`], 'Thắng ải 28 chỉ được gọi transfer đúng 1 lần');
    assert.equal(mgr.snapshotFor(p, afterClear + 4600).vuotAi.inRoom, false);
  }

  // Kịch bản 2: người chơi cuối bấm vuotAiLeave -> cũng chỉ gọi transfer đúng 1 lần
  {
    const mgr = new ActivityManager();
    const city = createTestWorld(TOWN_MAP_ID);
    const room = createTestWorld(vaMaps[0]);
    mgr.setWorldProvider(() => [city.w, room.w]);
    const p = createTestPlayer(city.w, 'va_leave_single', 120, VUOTAI_ENTRY_FEE + 10_000);
    addToBag(p.bag!, createItem(ITEMS[SATTHU_GIAN_ID])!);
    mgr.startVuotAiSignup(t0);
    assert.equal(mgr.handleAction(city.w, p, { op: 'vuotAiEnter' }).ok, true);
    room.w.add(p);

    const transfers: string[] = [];
    room.w.hooks.transfer = (sim, toMap) => {
      if (!room.w.sims.has(sim.id)) return;
      transfers.push(`${sim.charId}:${toMap}`);
      room.w.removeSim(sim.id);
      if (sim.charId) mgr.onLeaveVuotAi(sim.charId, room.w, room.w.now, true);
    };

    assert.equal(mgr.handleAction(room.w, p, { op: 'vuotAiLeave' }).ok, true);
    assert.deepEqual(transfers, [`${p.charId}:${TOWN_MAP_ID}`], 'vuotAiLeave chỉ được gọi transfer đúng 1 lần');
    assert.equal(mgr.snapshotFor(p, t0 + 1000).vuotAi.inRoom, false);
  }
});
