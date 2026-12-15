import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { MapSchema } from '@colyseus/schema';
import {
  BAG_SIZE,
  C2S,
  MACBAC_MAP_ID,
  MAPS,
  PLD_ARRIVING_SEC,
  PLD_DOCK_MAP_ID,
  PLD_SAILING_SEC,
  TOWN_MAP_ID,
  TOWN_PORTAL_ID,
  addToBag,
  createItem,
  isPldTeamClusterMap,
  isPldTeamClusterTransition,
} from '@vltk/shared';

const tmpDir = mkdtempSync(join(tmpdir(), 'vltk-team-transfer-'));
process.env.DB_PATH = join(tmpDir, 'db.json');

let db: typeof import('../apps/server/src/account/db.ts').db;
let World: typeof import('../apps/server/src/world/World.ts').World;
let Actor: typeof import('../apps/server/src/net/schema.ts').Actor;
let makeSim: typeof import('../apps/server/src/world/entity.ts').makeSim;
let restoreProgress: typeof import('../apps/server/src/world/progress.ts').restoreProgress;
let shareKillExp: typeof import('../apps/server/src/world/progress.ts').shareKillExp;
let useItem: typeof import('../apps/server/src/world/inventory.ts').useItem;
let checkPortals: typeof import('../apps/server/src/world/systems/portals.ts').checkPortals;
let teams: typeof import('../apps/server/src/world/teams.ts');

test.before(async () => {
  const sharedEsm = await import('@vltk/shared');
  for (const mapId of [37, 53, 336, 337, 341]) {
    const raw = JSON.parse(readFileSync(join(process.cwd(), 'apps/client/public/assets/maps', String(mapId), 'nav.json'), 'utf8'));
    sharedEsm.registerNav(mapId, raw.navigation);
  }
  ({ db } = await import('../apps/server/src/account/db.ts'));
  ({ World } = await import('../apps/server/src/world/World.ts'));
  ({ Actor } = await import('../apps/server/src/net/schema.ts'));
  ({ makeSim } = await import('../apps/server/src/world/entity.ts'));
  ({ restoreProgress, shareKillExp } = await import('../apps/server/src/world/progress.ts'));
  ({ useItem } = await import('../apps/server/src/world/inventory.ts'));
  ({ checkPortals } = await import('../apps/server/src/world/systems/portals.ts'));
  teams = await import('../apps/server/src/world/teams.ts');
});

test.after(() => {
  rmSync(tmpDir, { recursive: true, force: true });
});

function createTestWorld(mapId: number) {
  const transfers: { simId: string; mapId: number; x: number; y: number; opts?: { keepTeam?: boolean } }[] = [];
  const actors = new MapSchema<InstanceType<typeof Actor>>();
  const w = new World(mapId, actors, {
    transfer: (sim, toMap, x, y, opts) => transfers.push({ simId: sim.id, mapId: toMap, x, y, opts }),
    notify: () => {},
    log: () => {},
    announce: () => {},
    progress: () => {},
    skills: () => {},
    inventory: () => {},
  });
  return { w, transfers };
}

function createTestPlayer(w: InstanceType<typeof World>, charId: string, level = 50) {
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
  a.hp = 2000;
  a.maxHp = 2000;
  a.mp = 1000;
  a.maxMp = 1000;
  const sim = makeSim(`sim_${charId}`, 'player', a, 'kim', 120);
  sim.charId = charId;
  sim.bag = Array(BAG_SIZE).fill(null);
  sim.equip = {};
  sim.money = 10_000;
  sim.progress = {
    series: 'kim',
    prog: restoreProgress({ level, exp: 0 }, false),
    skillExp: new Map(),
  };
  w.add(sim);
  return sim;
}

test('1. Thổ Địa Phù truyền keepTeam: true và chu trình về thành / quay lại bãi giữ nguyên tổ đội', () => {
  const { w, transfers } = createTestWorld(53);
  const p1 = createTestPlayer(w, 'tdp_1', 60);
  const p2 = createTestPlayer(w, 'tdp_2', 60);

  const seatOf = (sim: typeof p1, mapId: number) => ({
    sim, mapId, send: () => {}, notify: () => {},
  });
  teams.teamOnline(p1.charId!, seatOf(p1, 53));
  teams.teamOnline(p2.charId!, seatOf(p2, 53));
  teams.teamOrder(p1.charId!, 'invite', p2.a.name);
  teams.teamOrder(p2.charId!, 'accept', p1.a.name);

  const portalItem = { uid: 'tdp-test-1', def: TOWN_PORTAL_ID, qty: 1 };
  assert.equal(addToBag(p1.bag!, portalItem), true);
  const slot = p1.bag!.findIndex(it => it?.def === TOWN_PORTAL_ID);
  assert.ok(slot >= 0);

  useItem(w, p1, slot);
  assert.equal(transfers.length, 1);
  assert.equal(transfers[0].opts?.keepTeam, true);
  assert.equal(MAPS[transfers[0].mapId]?.safe, true);

  // Mô phỏng MapRoom.transfer với keepTeam = true (immediate = false) -> vào thành -> trở lại bãi
  teams.teamOffline(p1.charId!, p1, false, 'đã chuyển bản đồ');
  assert.deepEqual(teams.getTeamMemberIds(p1.charId!), [p1.charId!, p2.charId!]);

  teams.teamOnline(p1.charId!, seatOf(p1, TOWN_MAP_ID));
  assert.ok(p1.a.team);
  assert.equal(p1.a.teamLeader, true);
  assert.deepEqual(teams.getTeamMemberIds(p1.charId!), [p1.charId!, p2.charId!]);

  // Trở lại bãi luyện công (keepTeam = true)
  teams.teamOffline(p1.charId!, p1, false, 'đã chuyển bản đồ');
  teams.teamOnline(p1.charId!, seatOf(p1, 53));
  assert.ok(p1.a.team);
  assert.deepEqual(teams.getTeamMemberIds(p1.charId!), [p1.charId!, p2.charId!]);

  teams.teamOffline(p1.charId!, p1, true);
  teams.teamOffline(p2.charId!, p2, true);
});

test('2. Bước vào Portal (khác map hoặc cùng map) đều tự động rời tổ đội', () => {
  const { w, transfers } = createTestWorld(53);
  const p1 = createTestPlayer(w, 'ptl_1', 60);
  const p2 = createTestPlayer(w, 'ptl_2', 60);

  const notices2: string[] = [];
  const seatOf = (sim: typeof p1, notices?: string[]) => ({
    sim, mapId: 53, send: () => {}, notify: (text: string) => { notices?.push(text); },
  });
  teams.teamOnline(p1.charId!, seatOf(p1));
  teams.teamOnline(p2.charId!, seatOf(p2, notices2));
  teams.teamOrder(p1.charId!, 'invite', p2.a.name);
  teams.teamOrder(p2.charId!, 'accept', p1.a.name);
  assert.ok(p1.a.team);

  // Tạm chèn portal cùng map để test nhánh same-map portal
  const origPortals = w.meta.portals;
  w.meta.portals = [
    { x: p1.a.x, y: p1.a.y, radius: 100, toMap: 53, toX: p1.a.x + 200, toY: p1.a.y + 200, name: 'TestSameMap' },
  ];
  try {
    checkPortals(w, p1);
    assert.equal(p1.a.team, '');
    assert.equal(p2.a.team, '');
    assert.deepEqual(teams.getTeamMemberIds(p1.charId!), [p1.charId!]);
    assert.ok(notices2.some(t => t.includes('Tổ đội đã giải tán')));

    // Seat vẫn còn online nên có thể lập lại tổ đội ngay trong cùng map
    teams.teamOrder(p1.charId!, 'invite', p2.a.name);
    teams.teamOrder(p2.charId!, 'accept', p1.a.name);
    assert.ok(p1.a.team);

    // Portal khác map gọi transfer không có keepTeam
    w.meta.portals = [
      { x: p1.a.x, y: p1.a.y, radius: 100, toMap: TOWN_MAP_ID, toX: 100, toY: 100, name: 'TestOtherMap' },
    ];
    checkPortals(w, p1);
    assert.equal(transfers.length, 1);
    assert.equal(transfers[0].mapId, TOWN_MAP_ID);
    assert.equal(transfers[0].opts?.keepTeam, undefined);
  } finally {
    w.meta.portals = origPortals;
    teams.teamOffline(p1.charId!, p1, true);
    teams.teamOffline(p2.charId!, p2, true);
  }
});

test('3. Chia sẻ EXP trong tổ đội chỉ áp dụng khi thành viên ở cùng 1 bản đồ', () => {
  const { w: fieldWorld } = createTestWorld(53);
  const { w: townWorld } = createTestWorld(TOWN_MAP_ID);

  const killer = createTestPlayer(fieldWorld, 'exp_killer', 50);
  const allySameMap = createTestPlayer(fieldWorld, 'exp_same', 50);
  const allyOtherMap = createTestPlayer(townWorld, 'exp_other', 50);

  // Đặt cả 3 cùng tọa độ (x, y) nhưng allyOtherMap nằm ở World khác (thành thị)
  const mx = fieldWorld.meta.raw.entry.x;
  const my = fieldWorld.meta.raw.entry.y;
  killer.a.x = mx; killer.a.y = my;
  allySameMap.a.x = mx; allySameMap.a.y = my;
  allyOtherMap.a.x = mx; allyOtherMap.a.y = my;

  teams.teamOnline(killer.charId!, { sim: killer, mapId: 53, send: () => {}, notify: () => {} });
  teams.teamOnline(allySameMap.charId!, { sim: allySameMap, mapId: 53, send: () => {}, notify: () => {} });
  teams.teamOnline(allyOtherMap.charId!, { sim: allyOtherMap, mapId: TOWN_MAP_ID, send: () => {}, notify: () => {} });

  teams.teamOrder(killer.charId!, 'invite', allySameMap.a.name);
  teams.teamOrder(allySameMap.charId!, 'accept', killer.a.name);
  teams.teamOrder(killer.charId!, 'invite', allyOtherMap.a.name);
  teams.teamOrder(allyOtherMap.charId!, 'accept', killer.a.name);

  const mobActor = new Actor();
  mobActor.kind = 'monster';
  mobActor.name = 'Heo Rừng';
  mobActor.level = 50;
  mobActor.x = mx;
  mobActor.y = my;
  mobActor.hp = 0;
  mobActor.maxHp = 500;
  const mob = makeSim('mob_exp_test', 'monster', mobActor, 'tho', 120);

  const beforeKiller = killer.progress!.prog.exp;
  const beforeSame = allySameMap.progress!.prog.exp;
  const beforeOther = allyOtherMap.progress!.prog.exp;

  shareKillExp(fieldWorld, mob, killer);

  assert.ok(killer.progress!.prog.exp > beforeKiller, 'Người giết quái phải nhận EXP');
  assert.ok(allySameMap.progress!.prog.exp > beforeSame, 'Đồng đội cùng map phải nhận EXP chia sẻ');
  assert.equal(allyOtherMap.progress!.prog.exp, beforeOther, 'Đồng đội khác map tuyệt đối không được nhận EXP');

  teams.teamOffline(killer.charId!, killer, true);
  teams.teamOffline(allySameMap.charId!, allySameMap, true);
  teams.teamOffline(allyOtherMap.charId!, allyOtherMap, true);
});

test('4. Kiểm tra wiring MapRoom, BotClient, BotProgression và WorldScene', () => {
  const mapRoomSrc = readFileSync(join(process.cwd(), 'apps/server/src/net/MapRoom.ts'), 'utf8');
  assert.ok(
    mapRoomSrc.includes('this.transfer(sim, mapId, x, y, { keepTeam: true }); return;'),
    'C2S.train returnPrevious phải truyền keepTeam: true',
  );
  assert.ok(
    mapRoomSrc.includes("const keepTeam = !!opts?.keepTeam;\n    teamOffline(sim.charId!, sim, !keepTeam, 'đã chuyển bản đồ');"),
    'MapRoom.transfer chỉ giữ tổ đội khi keepTeam = true; mọi trường hợp khác (kể cả cùng map) đều thoát tổ đội',
  );
  assert.ok(
    mapRoomSrc.includes('isPldTeamClusterTransition(this.state.mapId, mapId) ? { keepTeam: true } : undefined'),
    'C2S.travel trong cụm PLD phải truyền keepTeam: true',
  );
  assert.ok(
    mapRoomSrc.includes('if (isPldTeamClusterMap(this.state.mapId) && sim.charId)'),
    'C2S.respawn trong cụm PLD phải xóa trainingReturn',
  );

  const botClientSrc = readFileSync(join(process.cwd(), 'tools/bots/runner/BotClient.ts'), 'utf8');
  assert.ok(
    botClientSrc.includes('this.bag.findIndex(it => it?.def === TOWN_PORTAL_ID)'),
    'BotClient.goTown phải ưu tiên dùng Thổ Địa Phù trong túi trước khi fallback Xa phu',
  );

  const botProgSrc = readFileSync(join(process.cwd(), 'tools/bots/runner/BotProgression.ts'), 'utf8');
  assert.ok(
    botProgSrc.includes('this.bot.bag.findIndex(it => it?.def === TOWN_PORTAL_ID)'),
    'BotProgression khi về thành mua vũ khí phải ưu tiên dùng Thổ Địa Phù',
  );

  const worldSceneSrc = readFileSync(join(process.cwd(), 'apps/client/src/game/WorldScene.ts'), 'utf8');
  assert.ok(
    worldSceneSrc.includes('inventory.get().bag.findIndex(it => it?.def === TOWN_PORTAL_ID)'),
    'WorldScene.goTown phải ưu tiên dùng Thổ Địa Phù trong túi',
  );
});

test('5. Cụm Phong Lăng Độ (336) ↔ Thuyền (337..339) ↔ Mạc Bắc (341): giữ tổ đội khi di chuyển trong cụm, rời đội & không lưu bãi khi chết hoặc rời cụm', async () => {
  const { ActivityManager } = await import('../apps/server/src/world/activities.ts');
  const { rememberTrainingReturn } = await import('../apps/server/src/world/trainingReturn.ts');

  // 1. Helper cụm bản đồ
  assert.equal(isPldTeamClusterMap(PLD_DOCK_MAP_ID), true);
  assert.equal(isPldTeamClusterMap(337), true);
  assert.equal(isPldTeamClusterMap(MACBAC_MAP_ID), true);
  assert.equal(isPldTeamClusterMap(TOWN_MAP_ID), false);

  assert.equal(isPldTeamClusterTransition(336, 337), true);
  assert.equal(isPldTeamClusterTransition(337, 336), true);
  assert.equal(isPldTeamClusterTransition(336, 341), true);
  assert.equal(isPldTeamClusterTransition(341, 336), true);
  assert.equal(isPldTeamClusterTransition(336, 121), false);
  assert.equal(isPldTeamClusterTransition(341, 319), false);
  assert.equal(isPldTeamClusterTransition(336, 78), false);
  assert.equal(isPldTeamClusterTransition(78, 336), false);

  // 2. Tạo tổ đội ở bờ Nam (336) -> lên thuyền (337) -> cập bến bờ Bắc (336) -> giữ nguyên tổ đội
  const dock = createTestWorld(PLD_DOCK_MAP_ID);
  const boat = createTestWorld(337);
  const mgr = new ActivityManager();
  mgr.setWorldProvider(() => [dock.w, boat.w]);

  const p1 = createTestPlayer(dock.w, 'pld_team_1', 95);
  const p2 = createTestPlayer(dock.w, 'pld_team_2', 95);
  const p1Boat = createTestPlayer(boat.w, 'pld_team_1_b', 95);
  p1Boat.charId = p1.charId;
  p1Boat.a.name = p1.a.name;
  const p2Boat = createTestPlayer(boat.w, 'pld_team_2_b', 95);
  p2Boat.charId = p2.charId;
  p2Boat.a.name = p2.a.name;

  teams.teamOnline(p1.charId!, { sim: p1, mapId: PLD_DOCK_MAP_ID, send: () => {}, notify: () => {} });
  teams.teamOnline(p2.charId!, { sim: p2, mapId: PLD_DOCK_MAP_ID, send: () => {}, notify: () => {} });
  teams.teamOrder(p1.charId!, 'invite', p2.a.name);
  teams.teamOrder(p2.charId!, 'accept', p1.a.name);
  const teamId = p1.a.team;
  assert.ok(teamId);

  const t0 = Date.now();
  mgr.startPhongLangDo(t0);
  assert.equal(mgr.handleAction(dock.w, p1, { op: 'pldBoard', boatIndex: 0 }).ok, true);
  assert.equal(dock.transfers[0]?.mapId, 337);
  assert.equal(dock.transfers[0]?.opts?.keepTeam, true, 'Lên thuyền phải giữ tổ đội');

  // Chuyển sang thuyền với keepTeam = true (immediate = false) -> teamOnline ở thuyền vẫn giữ tổ đội
  teams.teamOffline(p1.charId!, p1, false);
  teams.teamOffline(p2.charId!, p2, false);
  teams.teamOnline(p1Boat.charId!, { sim: p1Boat, mapId: 337, send: () => {}, notify: () => {} });
  teams.teamOnline(p2Boat.charId!, { sim: p2Boat, mapId: 337, send: () => {}, notify: () => {} });
  assert.equal(p1Boat.a.team, teamId);
  assert.equal(p2Boat.a.team, teamId);

  // Hết chuyến -> cập bến bờ Bắc (336) vẫn giữ tổ đội
  assert.equal(mgr.handleAction(boat.w, p1Boat, { op: 'pldDevSail' }).ok, true);
  boat.transfers.length = 0;
  const endAt = Date.now() + PLD_SAILING_SEC * 1000 + 1000;
  mgr.tick(endAt);
  mgr.tick(endAt + PLD_ARRIVING_SEC * 1000 + 100);
  assert.equal(boat.transfers.length, 2);
  assert.equal(boat.transfers[0]?.opts?.keepTeam, true, 'Cập bến bờ Bắc phải giữ tổ đội');
  assert.equal(boat.transfers[1]?.opts?.keepTeam, true, 'Cập bến bờ Bắc phải giữ tổ đội');

  // 3. Portal 336 <-> 341 giữ tổ đội; Portal rời cụm (336 -> 121) không giữ tổ đội
  teams.teamOffline(p1Boat.charId!, p1Boat, false);
  teams.teamOnline(p1.charId!, { sim: p1, mapId: PLD_DOCK_MAP_ID, send: () => {}, notify: () => {} });

  const origDockPortals = dock.w.meta.portals;
  dock.w.meta.portals = [
    { x: p1.a.x, y: p1.a.y, radius: 100, toMap: MACBAC_MAP_ID, toX: 1000, toY: 1000, name: 'Test336To341' },
  ];
  dock.transfers.length = 0;
  try {
    checkPortals(dock.w, p1);
    assert.equal(dock.transfers[0]?.mapId, MACBAC_MAP_ID);
    assert.equal(dock.transfers[0]?.opts?.keepTeam, true, 'Portal 336 -> 341 phải giữ tổ đội');

    dock.w.meta.portals = [
      { x: p1.a.x, y: p1.a.y, radius: 100, toMap: 121, toX: 1000, toY: 1000, name: 'Test336To121' },
    ];
    dock.transfers.length = 0;
    checkPortals(dock.w, p1);
    assert.equal(dock.transfers[0]?.mapId, 121);
    assert.equal(dock.transfers[0]?.opts?.keepTeam, undefined, 'Portal rời cụm (336 -> 121) không giữ tổ đội');
  } finally {
    dock.w.meta.portals = origDockPortals;
  }

  const macbac = createTestWorld(MACBAC_MAP_ID);
  const p1Mb = createTestPlayer(macbac.w, 'pld_team_1_mb', 95);
  p1Mb.charId = p1.charId;
  p1Mb.a.name = p1.a.name;
  teams.teamOffline(p1.charId!, p1, false);
  teams.teamOnline(p1Mb.charId!, { sim: p1Mb, mapId: MACBAC_MAP_ID, send: () => {}, notify: () => {} });
  const origMbPortals = macbac.w.meta.portals;
  macbac.w.meta.portals = [
    { x: p1Mb.a.x, y: p1Mb.a.y, radius: 100, toMap: PLD_DOCK_MAP_ID, toX: 1000, toY: 1000, name: 'Test341To336' },
  ];
  try {
    checkPortals(macbac.w, p1Mb);
    assert.equal(macbac.transfers[0]?.mapId, PLD_DOCK_MAP_ID);
    assert.equal(macbac.transfers[0]?.opts?.keepTeam, true, 'Portal 341 -> 336 phải giữ tổ đội');
  } finally {
    macbac.w.meta.portals = origMbPortals;
  }

  // 4. Chết trong cụm PLD -> mất tổ đội ngay và không lưu trainingReturn
  rememberTrainingReturn(p1Mb, MACBAC_MAP_ID, TOWN_MAP_ID);
  assert.equal(db.getCharacter(p1Mb.charId!)!.trainingReturn, undefined);

  teams.teamLeaveOnDeath(p1Mb.charId!, p1Mb, MACBAC_MAP_ID);
  assert.equal(p1Mb.a.team, '', 'Chết trong Mạc Bắc phải rời tổ đội ngay');
  assert.equal(p2Boat.a.team, '', 'Đội còn 1 người tự giải tán');
});
