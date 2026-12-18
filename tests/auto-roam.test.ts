import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_FOLLOW_LEADER_ARRIVE_DIST,
  AUTO_FOLLOW_LEADER_EDGE_RATIO,
  AUTO_FOLLOW_LEADER_MOVE_GAP_MS,
  AUTO_ROAM_ARRIVE_DIST,
  AUTO_ROAM_MOVE_GAP_MS,
  AUTO_ROAM_STALL_MS,
  AUTO_ROAM_STEP,
  AUTO_TEAM_INVITE_GAP_MS,
  AUTO_TEAM_INVITE_TARGET_GAP_MS,
  AutoPlay,
  DEFAULT_AUTO,
  MAPS,
  MAX_TEAM,
  isoDistance,
  normalizeAuto,
  type AutoActor,
  type AutoHost,
  type Point,
  type TeamMsg,
} from '../packages/shared/src/index.js';

function makeRig(opts: {
  mapId?: number;
  horse?: string;
  mounted?: boolean;
  x?: number;
  y?: number;
  team?: string;
  teamLeader?: boolean;
  teamLeaderPos?: () => Point | null;
} = {}) {
  const moves: { x: number; y: number; at: number }[] = [];
  const mounts: boolean[] = [];
  const casts: { skill: number; targetId?: string }[] = [];
  let actors: AutoActor[] = [];
  let now = 0;

  const self: AutoActor = {
    id: 'self',
    x: opts.x ?? 5000,
    y: opts.y ?? 3000,
    isSelf: true,
    state: {
      kind: 'player',
      level: 90,
      hp: 1000,
      maxHp: 1000,
      mp: 1000,
      maxMp: 1000,
      boss: 0,
      sprite: '',
      team: opts.team ?? '',
      teamLeader: opts.teamLeader ?? false,
      horse: opts.horse ?? '',
      mounted: opts.mounted ?? false,
    },
  };

  const host: AutoHost = {
    learnedSkills: () => [1],
    aura: () => {},
    self: () => self,
    actors: () => actors,
    safe: () => false,
    skillAt: slot => (slot === 'left' ? 1 : null),
    usable: () => true,
    ready: () => true,
    cost: () => 0,
    range: () => 120,
    melee: () => true,
    cast: (skill, target) => { casts.push({ skill, targetId: target?.id }); },
    move: (x, y) => { moves.push({ x, y, at: now }); },
    mount: on => { mounts.push(on); self.state.mounted = on; },
    bag: () => [],
    money: () => 100000,
    use: () => {},
    sell: () => {},
    buy: () => {},
    wearable: () => false,
    drops: () => [],
    pickup: () => {},
    train: () => {},
    goTown: () => {},
    respawn: () => {},
    mapId: opts.mapId !== undefined ? () => opts.mapId! : undefined,
    teamLeaderPos: opts.teamLeaderPos,
    notice: () => {},
    stop: () => {},
  };

  const auto = new AutoPlay(host);
  auto.start();
  const baseOpts = {
    ...DEFAULT_AUTO,
    autoBuff: false,
    autoCurse: false,
    autoBuyPotion: false,
    autoJunk: false,
    autoHp: 0,
    autoMp: 0,
    autoSeek: true,
  };

  return {
    self,
    auto,
    baseOpts,
    moves,
    mounts,
    casts,
    setActors(list: AutoActor[]) { actors = list; },
    tick(t: number, override = baseOpts) {
      now = t;
      auto.update(t, override);
    },
  };
}

test('auto-roam moves toward a distant waypoint and auto-mounts when no enemies are visible', () => {
  const r = makeRig({ horse: 'horse-1', mounted: false });
  r.tick(1000);
  assert.equal(r.moves.length, 1);
  assert.deepEqual(r.mounts, [true]);
  const dist = isoDistance(r.self.x, r.self.y, r.moves[0].x, r.moves[0].y);
  assert.ok(Math.abs(dist - AUTO_ROAM_STEP) <= 5, `expected ~${AUTO_ROAM_STEP}, got ${dist}`);
});

test('does not roam when autoSeek is false or when both autoMonster and autoPk are off', () => {
  const r1 = makeRig();
  for (let t = 1000; t <= 10000; t += 1000) {
    r1.tick(t, { ...r1.baseOpts, autoSeek: false, autoReturn: true });
  }
  assert.equal(r1.moves.length, 0);

  const r2 = makeRig();
  for (let t = 1000; t <= 10000; t += 1000) {
    r2.tick(t, { ...r2.baseOpts, autoSeek: true, autoMonster: false, autoPk: false });
  }
  assert.equal(r2.moves.length, 0);
});

test('rate limit: 50ms ticks over 10 seconds emit <= 10 move commands (well under 30 msg/s)', () => {
  const r = makeRig();
  for (let t = 1000; t <= 11000; t += 50) {
    r.tick(t);
    // Simulate arriving immediately on each move to stress-test the throttle.
    if (r.moves.length > 0) {
      const last = r.moves[r.moves.length - 1];
      r.self.x = last.x;
      r.self.y = last.y;
    }
  }
  assert.ok(r.moves.length >= 5 && r.moves.length <= 11, `expected 5..11 moves in 10s, got ${r.moves.length}`);
  for (let i = 1; i < r.moves.length; i++) {
    assert.ok(r.moves[i].at - r.moves[i - 1].at >= AUTO_ROAM_MOVE_GAP_MS);
  }
});

test('arrival triggers the next leg in a continuous forward drift', () => {
  const r = makeRig();
  r.tick(1000);
  assert.equal(r.moves.length, 1);
  const first = r.moves[0];

  // Move self within AUTO_ROAM_ARRIVE_DIST of the first waypoint, before gap expires.
  r.self.x = first.x - Math.floor(AUTO_ROAM_ARRIVE_DIST / 2);
  r.self.y = first.y;
  r.tick(1500);
  assert.equal(r.moves.length, 1, 'should respect AUTO_ROAM_MOVE_GAP_MS');

  r.tick(1000 + AUTO_ROAM_MOVE_GAP_MS);
  assert.equal(r.moves.length, 2, 'should issue next leg after gap once arrived');
});

test('stalling at a wall triggers a sharp turn (> 90 degrees)', () => {
  const r = makeRig();
  r.tick(1000);
  assert.equal(r.moves.length, 1);
  const m1 = r.moves[0];
  const h1 = Math.atan2((m1.y - r.self.y) * 2, m1.x - r.self.x);

  // Keep self stationary past AUTO_ROAM_STALL_MS.
  r.tick(1000 + AUTO_ROAM_STALL_MS - 100);
  assert.equal(r.moves.length, 1);

  r.tick(1000 + AUTO_ROAM_STALL_MS + 100);
  assert.equal(r.moves.length, 2);
  const m2 = r.moves[1];
  const h2 = Math.atan2((m2.y - r.self.y) * 2, m2.x - r.self.x);
  const delta = Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1)));
  assert.ok(delta > Math.PI / 2, `expected sharp turn > 90 deg, got ${(delta * 180 / Math.PI).toFixed(1)} deg`);
});

test('map-bounds clamping steers waypoints inside map limits from corners', () => {
  const mapId = 2; // Hoa Sơn (13312 x 12288)
  const { width, height } = MAPS[mapId].raw.size;
  const r = makeRig({ mapId, x: 50, y: 50 });

  for (let t = 1000; t <= 15000; t += 1000) {
    r.tick(t);
    const last = r.moves[r.moves.length - 1];
    assert.ok(last.x >= 0 && last.x <= width, `x=${last.x} out of [0, ${width}]`);
    assert.ok(last.y >= 0 && last.y <= height, `y=${last.y} out of [0, ${height}]`);
    r.self.x = last.x;
    r.self.y = last.y;
  }
});

test('appearing enemy mid-roam immediately stops roaming and attacks the enemy', () => {
  const r = makeRig();
  r.tick(1000);
  assert.equal(r.moves.length, 1);
  assert.equal(r.casts.length, 0);

  r.setActors([{
    id: 'mob-1',
    x: r.self.x + 80,
    y: r.self.y,
    isSelf: false,
    state: { kind: 'monster', level: 50, hp: 500, maxHp: 500, mp: 0, maxMp: 0, boss: 0, sprite: 'mob' },
  }]);

  r.tick(1200);
  assert.equal(r.moves.length, 1, 'should not send another roam move');
  assert.equal(r.casts.length, 1);
  assert.equal(r.casts[0].targetId, 'mob-1');
});

test('normalizeAuto validates autoRoam, autoFollowLeader, and autoFollowLeaderRadius', () => {
  const def = normalizeAuto({});
  assert.equal(def.autoRoam, true);
  assert.equal(def.autoInviteTeam, false);
  assert.equal(def.autoFollowLeader, false);
  assert.equal(def.autoFollowLeaderRadius, 500);

  const custom = normalizeAuto({
    autoRoam: false,
    autoInviteTeam: true,
    autoFollowLeader: true,
    autoFollowLeaderRadius: 9000,
  });
  assert.equal(custom.autoRoam, false);
  assert.equal(custom.autoInviteTeam, true);
  assert.equal(custom.autoFollowLeader, true);
  assert.equal(custom.autoFollowLeaderRadius, 1200);

  const low = normalizeAuto({ autoFollowLeaderRadius: 10 });
  assert.equal(low.autoFollowLeaderRadius, 150);
});

test('autoRoam=false suppresses roaming when idle, but still attacks visible enemies', () => {
  const r = makeRig();
  const opts = { ...r.baseOpts, autoSeek: true, autoRoam: false };
  for (let t = 1000; t <= 5000; t += 1000) {
    r.tick(t, opts);
  }
  assert.equal(r.moves.length, 0);

  r.setActors([{
    id: 'mob-1',
    x: r.self.x + 80,
    y: r.self.y,
    isSelf: false,
    state: { kind: 'monster', level: 50, hp: 500, maxHp: 500, mp: 0, maxMp: 0, boss: 0, sprite: 'mob' },
  }]);
  r.tick(5500, opts);
  assert.equal(r.casts.length, 1);
  assert.equal(r.casts[0].targetId, 'mob-1');
});

test('autoFollowLeader fights inside radius, catches up near edge until <=30, then resumes fighting', () => {
  const followRadius = 400;
  const edge = Math.round(followRadius * AUTO_FOLLOW_LEADER_EDGE_RATIO); // 340
  const r = makeRig({ x: 5000, y: 3000, team: 'team-1', horse: 'horse-1', mounted: false });
  const opts = {
    ...r.baseOpts,
    autoSeek: true,
    autoRoam: true,
    autoFollowLeader: true,
    autoFollowLeaderRadius: followRadius,
  };

  const leader: AutoActor = {
    id: 'leader',
    x: 5100,
    y: 3000,
    isSelf: false,
    state: { kind: 'player', level: 95, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, boss: 0, sprite: '', team: 'team-1', teamLeader: true },
  };
  const mobInside: AutoActor = {
    id: 'mob-in',
    x: 5060,
    y: 3000,
    isSelf: false,
    state: { kind: 'monster', level: 50, hp: 500, maxHp: 500, mp: 0, maxMp: 0, boss: 0, sprite: 'mob' },
  };
  const mobFarOutside: AutoActor = {
    id: 'mob-far',
    x: 5800,
    y: 3000,
    isSelf: false,
    state: { kind: 'monster', level: 50, hp: 500, maxHp: 500, mp: 0, maxMp: 0, boss: 0, sprite: 'mob' },
  };

  // Inside safe range (< edge): fights mobInside, ignores mobFarOutside even when autoSeek=true.
  r.setActors([leader, mobInside, mobFarOutside]);
  r.tick(1000, opts);
  assert.equal(r.casts.length, 1);
  assert.equal(r.casts[0].targetId, 'mob-in');
  assert.equal(r.moves.length, 0);

  // Leader moves away so distance reaches edge (5500 - 5000 = 500 >= 340 and > AUTO_MOUNT_TRAVEL_DIST).
  leader.x = 5500;
  r.tick(1200, opts);
  assert.equal(r.moves.length, 1);
  assert.deepEqual(r.moves[0], { x: 5500, y: 3000, at: 1200 });
  assert.deepEqual(r.mounts, [true]);
  assert.equal(r.casts.length, 1, 'should stop fighting and catch up');

  // Still outside 30 (e.g. distance 60): stays in follow mode without casting.
  r.self.x = 5440;
  r.tick(1200 + AUTO_FOLLOW_LEADER_MOVE_GAP_MS, opts);
  assert.equal(r.moves.length, 2);
  assert.equal(r.casts.length, 1);

  // Arrives within AUTO_FOLLOW_LEADER_ARRIVE_DIST (30): resumes fighting nearby monster in same tick.
  mobInside.x = 5490;
  r.self.x = 5500 - AUTO_FOLLOW_LEADER_ARRIVE_DIST;
  r.tick(1200 + AUTO_FOLLOW_LEADER_MOVE_GAP_MS * 2, opts);
  assert.equal(r.casts.length, 2);
  assert.equal(r.casts[1].targetId, 'mob-in');
});

test('autoFollowLeader ignores self if leader, works via teamLeaderPos outside AOI, and respects move rate limit', () => {
  // Case 1: Self is team leader -> does not follow anyone, roams normally.
  const rLeader = makeRig({ x: 5000, y: 3000, team: 'team-1', teamLeader: true, teamLeaderPos: () => ({ x: 6000, y: 3000 }) });
  rLeader.tick(1000, { ...rLeader.baseOpts, autoSeek: true, autoRoam: true, autoFollowLeader: true, autoFollowLeaderRadius: 200 });
  assert.equal(rLeader.moves.length, 1);
  assert.notDeepEqual({ x: rLeader.moves[0].x, y: rLeader.moves[0].y }, { x: 6000, y: 3000 });

  // Case 2: Leader outside AOI, located via teamLeaderPos, rate-limited >= AUTO_FOLLOW_LEADER_MOVE_GAP_MS (< 30 msg/s).
  let leaderPos: Point = { x: 6500, y: 3000 };
  const rMember = makeRig({ x: 5000, y: 3000, team: 'team-1', teamLeader: false, teamLeaderPos: () => leaderPos });
  const opts = { ...rMember.baseOpts, autoFollowLeader: true, autoFollowLeaderRadius: 400 };
  for (let t = 1000; t <= 4000; t += 50) {
    rMember.tick(t, opts);
  }
  assert.ok(rMember.moves.length >= 6 && rMember.moves.length <= 10, `expected <=10 moves in 3s, got ${rMember.moves.length}`);
  assert.deepEqual({ x: rMember.moves[0].x, y: rMember.moves[0].y }, leaderPos);
  for (let i = 1; i < rMember.moves.length; i++) {
    assert.ok(rMember.moves[i].at - rMember.moves[i - 1].at >= AUTO_FOLLOW_LEADER_MOVE_GAP_MS);
  }
});

test('autoFindQuietSpot né khi đông người ngoài tổ đội & ít quái, giữ nguyên khi nhiều quái hoặc đa phần đồng đội & giữ < 30 msg/s', () => {
  assert.equal(normalizeAuto({}).autoFindQuietSpot, false);
  assert.equal(normalizeAuto({ autoFindQuietSpot: true }).autoFindQuietSpot, true);

  const makeMob = (id: string, x: number, y: number): AutoActor => ({
    id,
    x,
    y,
    isSelf: false,
    state: { kind: 'monster', level: 10, hp: 500, maxHp: 500, mp: 0, maxMp: 0, boss: 0, sprite: 'm' },
  });
  const makeOutsider = (id: string, x: number, y: number, team = 'other'): AutoActor => ({
    id,
    x,
    y,
    isSelf: false,
    state: { kind: 'player', level: 10, hp: 500, maxHp: 500, mp: 100, maxMp: 100, boss: false, sprite: '', team },
  });
  const makeAlly = (id: string, x: number, y: number): AutoActor => ({
    id,
    x,
    y,
    isSelf: false,
    state: { kind: 'player', level: 10, hp: 500, maxHp: 500, mp: 100, maxMp: 100, boss: false, sprite: '', team: 'team-1' },
  });

  const mob1 = makeMob('mob-1', 5080, 3000);
  const outsider1 = makeOutsider('p-out-1', 5120, 3020, 'other');
  const outsider2 = makeOutsider('p-out-2', 5150, 2990, '');
  const outsider3 = makeOutsider('p-out-3', 5180, 3010, 'other-2');

  // Case 1: 3 người lạ (> 0 đồng đội) & chỉ 1 quái (< 3 + 2) -> chạy né ngược hướng đám đông
  const r = makeRig({ x: 5000, y: 3000, team: 'team-1' });
  const opts = { ...r.baseOpts, autoSeek: true, autoRoam: true, autoFindQuietSpot: true };
  r.setActors([mob1, outsider1, outsider2, outsider3]);
  for (let t = 1000; t <= 4000; t += 100) r.tick(t, opts);
  assert.equal(r.casts.length, 0, 'should relocate when crowded and monsters are scarce');
  assert.ok(r.moves.length >= 2 && r.moves.length <= 5, `expected rate-limited roam moves, got ${r.moves.length}`);
  assert.ok(r.moves[0].x < 5000, 'should move away from outsiders on the east');

  // Case 2: Trong thời gian cooldown (25s), gặp lại đám đông ít quái vẫn không né liên tục (tránh lắc qua lại)
  r.tick(6500, opts);
  assert.equal(r.casts.length, 1, 'should fight during 25s relocate cooldown instead of oscillating');

  // Case 3: 3 người lạ nhưng bãi có 5 quái (>= 3 + 2) -> quái dồi dào, ở lại đánh bình thường
  const rAbundant = makeRig({ x: 5000, y: 3000, team: 'team-1' });
  rAbundant.setActors([
    mob1,
    makeMob('mob-2', 5090, 3010),
    makeMob('mob-3', 5070, 2990),
    makeMob('mob-4', 5060, 3020),
    makeMob('mob-5', 5050, 2980),
    outsider1,
    outsider2,
    outsider3,
  ]);
  rAbundant.tick(1000, opts);
  assert.equal(rAbundant.casts.length, 1, 'should stay and fight when monsters are abundant');
  assert.equal(rAbundant.moves.length, 0);

  // Case 4: Đa phần là đồng đội (3 allies >= 3 outsiders) -> ở lại đánh
  const rAllies = makeRig({ x: 5000, y: 3000, team: 'team-1' });
  rAllies.setActors([
    mob1,
    outsider1,
    outsider2,
    outsider3,
    makeAlly('p-ally-1', 5040, 3010),
    makeAlly('p-ally-2', 5020, 2980),
    makeAlly('p-ally-3', 5010, 3020),
  ]);
  rAllies.tick(1000, opts);
  assert.equal(rAllies.casts.length, 1, 'should fight when allies >= outsiders');
});

test('autoFollowLeader keeps party member with leader: skips autoDaTau and autoMap level-up transfer', () => {
  let trainCalls = 0;
  let goTownCalls = 0;
  let daTauActions = 0;
  const self: AutoActor = {
    id: 'self',
    x: 5000,
    y: 3000,
    isSelf: true,
    state: { kind: 'player', level: 40, hp: 1000, maxHp: 1000, mp: 1000, maxMp: 1000, boss: 0, sprite: '', team: 'team-1', teamLeader: false },
  };
  const leader: AutoActor = {
    id: 'leader',
    x: 5350,
    y: 3000,
    isSelf: false,
    state: { kind: 'player', level: 40, hp: 1000, maxHp: 1000, mp: 1000, maxMp: 1000, boss: 0, sprite: '', team: 'team-1', teamLeader: true },
  };
  const moves: Point[] = [];
  const host: AutoHost = {
    learnedSkills: () => [1],
    aura: () => {},
    self: () => self,
    actors: () => [self, leader],
    safe: () => false,
    skillAt: slot => (slot === 'left' ? 1 : null),
    usable: () => true,
    ready: () => true,
    cost: () => 0,
    range: () => 120,
    melee: () => true,
    cast: () => {},
    move: (x, y) => { moves.push({ x, y }); },
    mount: () => {},
    bag: () => [],
    money: () => 100000,
    use: () => {},
    sell: () => {},
    buy: () => {},
    wearable: () => false,
    drops: () => [],
    pickup: () => {},
    train: () => { trainCalls++; },
    goTown: () => { goTownCalls++; },
    respawn: () => {},
    mapId: () => 37,
    daTauState: () => ({ active: null, completedToday: 0, shxtPieces: 0 }),
    activityAction: () => { daTauActions++; },
  };
  const auto = new AutoPlay(host);
  auto.start();
  const opts = {
    ...DEFAULT_AUTO,
    autoFollowLeader: true,
    autoFollowLeaderRadius: 300,
    autoDaTau: true,
    autoMap: true,
    autoSeek: true,
  };
  auto.update(1000, opts);
  self.state.level = 41;
  auto.update(1500, opts);
  assert.equal(goTownCalls, 0, 'party member following leader must not goTown for DaTau');
  assert.equal(daTauActions, 0, 'party member following leader must not run DaTau actions');
  assert.equal(trainCalls, 0, 'party member following leader must not transfer map on level-up');
  assert.ok(moves.length >= 1, 'party member outside 300*0.85=255px edge must move toward leader');
  assert.deepEqual(moves[0], { x: 5350, y: 3000 });
});

test('autoInviteTeam invites nearest living unteamed player, skips non-leaders/stalls/full teams, and rate-limits invites', () => {
  const invited: { name: string; at: number }[] = [];
  let now = 0;
  let teamData: TeamMsg | null = null;
  const self: AutoActor = {
    id: 'self',
    x: 5000,
    y: 3000,
    isSelf: true,
    state: { kind: 'player', name: 'Me', level: 40, hp: 1000, maxHp: 1000, mp: 1000, maxMp: 1000, boss: 0, sprite: '', team: '', teamLeader: false },
  };
  const makePlayer = (id: string, name: string, x: number, extra: Partial<AutoActor['state']> = {}): AutoActor => ({
    id,
    x,
    y: 3000,
    isSelf: false,
    state: { kind: 'player', name, level: 40, hp: 500, maxHp: 500, mp: 100, maxMp: 100, boss: 0, sprite: '', team: '', ...extra },
  });
  let actors: AutoActor[] = [
    self,
    { id: 'mob', x: 5020, y: 3000, isSelf: false, state: { kind: 'monster', level: 10, hp: 100, maxHp: 100, mp: 0, maxMp: 0, boss: 0, sprite: 'm' } },
    makePlayer('dead', 'Dead', 5030, { hp: 0 }),
    makePlayer('teamed', 'Teamed', 5040, { team: 'other-team' }),
    makePlayer('stall', 'Stall', 5050, { stallTitle: 'Sạp' }),
    makePlayer('far', 'Far', 5400),
    makePlayer('near', 'Near', 5100),
  ];
  const host: AutoHost = {
    learnedSkills: () => [1],
    aura: () => {},
    self: () => self,
    actors: () => actors,
    safe: () => false,
    skillAt: slot => (slot === 'left' ? 1 : null),
    usable: () => true,
    ready: () => true,
    cost: () => 0,
    range: () => 120,
    melee: () => true,
    cast: () => {},
    move: () => {},
    mount: () => {},
    bag: () => [],
    money: () => 100000,
    use: () => {},
    sell: () => {},
    buy: () => {},
    wearable: () => false,
    drops: () => [],
    pickup: () => {},
    train: () => {},
    goTown: () => {},
    respawn: () => {},
    teamState: () => teamData,
    teamInvite: name => { invited.push({ name, at: now }); },
  };
  const auto = new AutoPlay(host);
  auto.start();
  const opts = { ...DEFAULT_AUTO, autoInviteTeam: true, autoSeek: false, autoReturn: false };

  now = 10_000;
  auto.update(now, opts);
  assert.deepEqual(invited, [{ name: 'Near', at: 10_000 }]);

  // Rate limited for AUTO_TEAM_INVITE_GAP_MS (5s)
  now = 12_000;
  auto.update(now, opts);
  assert.equal(invited.length, 1);

  // After 5s, invites next eligible ('Far'), skipping 'Near' for 60s
  now = 10_000 + AUTO_TEAM_INVITE_GAP_MS;
  auto.update(now, opts);
  assert.deepEqual(invited.map(x => x.name), ['Near', 'Far']);

  // Non-leader member cannot invite
  self.state.team = 't1';
  self.state.teamLeader = false;
  teamData = { id: 't1', leader: 'Leader', members: [{ name: 'Leader', online: true, level: 40, faction: '', camp: '', mapId: 37, hp: 100, maxHp: 100 }, { name: 'Me', online: true, level: 40, faction: '', camp: '', mapId: 37, hp: 100, maxHp: 100 }] };
  actors = [self, makePlayer('extra', 'Extra', 5060)];
  now = 25_000;
  auto.update(now, opts);
  assert.equal(invited.length, 2);

  // Leader with full team (MAX_TEAM) cannot invite
  self.state.teamLeader = true;
  teamData = {
    id: 't1',
    leader: 'Me',
    members: Array.from({ length: MAX_TEAM }, (_, i) => ({ name: i === 0 ? 'Me' : `M${i}`, online: true, level: 40, faction: '', camp: '', mapId: 37, hp: 100, maxHp: 100 })),
  };
  now = 35_000;
  auto.update(now, opts);
  assert.equal(invited.length, 2);

  // After 60s target cooldown expires when leader has open slot, can re-invite 'Near'
  teamData.members = teamData.members.slice(0, 2);
  actors = [self, makePlayer('near', 'Near', 5100)];
  now = 10_000 + AUTO_TEAM_INVITE_TARGET_GAP_MS;
  auto.update(now, opts);
  assert.equal(invited.length, 3);
  assert.equal(invited[2].name, 'Near');
});

test('autoFindQuietSpot vẫn chạy cho đội trưởng hoặc người chơi solo khi bật autoFollowLeader, chỉ bỏ qua thành viên đang theo đội trưởng', () => {
  const makeMob = (id: string, x: number, y: number): AutoActor => ({
    id, x, y, isSelf: false,
    state: { kind: 'monster', level: 70, hp: 500, maxHp: 500, mp: 0, maxMp: 0, boss: 0, sprite: 'm' },
  });
  const makePlayer = (id: string, x: number, y: number, team: string, teamLeader = false): AutoActor => ({
    id, x, y, isSelf: false,
    state: { kind: 'player', level: 70, hp: 500, maxHp: 500, mp: 100, maxMp: 100, boss: 0, sprite: '', team, teamLeader },
  });

  const mob1 = makeMob('mob-1', 5080, 3000);
  const outsiders = [
    makePlayer('o1', 5120, 3020, 'other-1'),
    makePlayer('o2', 5150, 2990, 'other-2'),
    makePlayer('o3', 5180, 3010, ''),
  ];

  // Đội trưởng có autoFollowLeader=true vẫn né đám đông khi thiếu quái
  const leaderRig = makeRig({ x: 5000, y: 3000, team: 'team-a', teamLeader: true });
  const opts = { ...leaderRig.baseOpts, autoSeek: true, autoRoam: true, autoFindQuietSpot: true, autoFollowLeader: true, autoFollowLeaderRadius: 300 };
  leaderRig.setActors([mob1, ...outsiders]);
  leaderRig.tick(1000, opts);
  assert.equal(leaderRig.casts.length, 0, 'team leader should relocate from crowded spot even when autoFollowLeader is true');
  assert.equal(leaderRig.moves.length, 1);

  // Thành viên đang theo đội trưởng không tự chạy né tách khỏi đội trưởng
  const memberRig = makeRig({ x: 5000, y: 3000, team: 'team-a', teamLeader: false });
  memberRig.setActors([mob1, makePlayer('leader', 5020, 3000, 'team-a', true), ...outsiders]);
  memberRig.tick(1000, opts);
  assert.equal(memberRig.casts.length, 1, 'party member following leader should stay and fight instead of relocating away');
  assert.equal(memberRig.moves.length, 0);
});
