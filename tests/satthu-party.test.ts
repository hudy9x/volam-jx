import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AutoPlay,
  DEFAULT_AUTO,
  MAPS,
  SATTHU_BY_ID,
  isoDistance,
  type ActivityActionMsg,
  type ActivityStateMsg,
  type AutoActor,
  type AutoHost,
  type TeamMsg,
} from '@vltk/shared';
import {
  SATTHU_PARTY_LIMITS,
  SatThuPartyCoordinator,
  computeFormationPositions,
  type SatThuBotPeer,
} from '../tools/bots/runner/SatThuParty.js';

interface MockPeerState {
  name: string;
  mapId: number;
  x: number;
  y: number;
  hp: number;
  level: number;
  faction: string;
  team: string;
  teamLeader: boolean;
  stalling: boolean;
  inInstance: boolean;
  targetBossId: number | null;
  completedToday: number;
  sayLog: { at: number; text: string }[];
  actionLog: ActivityActionMsg[];
  abandonedAt: number[];
  orderTimestamps: number[];
  peer: SatThuBotPeer;
}

function makeMockPeer(
  allPeers: Map<string, MockPeerState>,
  opts: {
    name: string;
    mapId?: number;
    x?: number;
    y?: number;
    hp?: number;
    level?: number;
    faction?: string;
    stalling?: boolean;
    inInstance?: boolean;
    targetBossId?: number | null;
    randVal?: number;
  },
): MockPeerState {
  let nowRef = 0;
  const st: MockPeerState = {
    name: opts.name,
    mapId: opts.mapId ?? 37,
    x: opts.x ?? 1000,
    y: opts.y ?? 1000,
    hp: opts.hp ?? 1000,
    level: opts.level ?? 85,
    faction: opts.faction ?? 'shaolin',
    team: '',
    teamLeader: false,
    stalling: opts.stalling ?? false,
    inInstance: opts.inInstance ?? false,
    targetBossId: opts.targetBossId ?? null,
    completedToday: 0,
    sayLog: [],
    actionLog: [],
    abandonedAt: [],
    orderTimestamps: [],
    peer: null as unknown as SatThuBotPeer,
  };
  const actState = (): ActivityStateMsg => ({
    me: {
      dayKey: '2026-12-13',
      satThu: { targetBossId: st.targetBossId, completedToday: st.completedToday, totalCompleted: st.completedToday },
      daTau: { active: null, completedToday: 0, streak: 0, totalCompleted: 0, claimedMilestones: [] },
      luckyNumber: { spinsToday: 0, totalSpins: 0, totalWins: 0 },
      phongLangDo: { runsToday: 0, bossKills: 0 },
      vuotAi: { completedToday: 0, totalCleared: 0 },
    },
    satThuTokens: 0,
    shxtPieces: 0,
    luckyRound: 1,
    luckyHasResult: false,
    luckyResults: [],
    luckyPrevRound: 0,
    luckyPrevResults: [],
    pld: { phase: 'closed', remainSec: 0, boatIndex: -1, signupMapId: 336, fee: 0, minLevel: 80, schedule: [] },
    vuotAi: { phase: 'closed', remainSec: 0, currentWave: 0, totalWaves: 28, aliveMobs: 0, fee: 0, minLevel: 80, schedule: [] },
  });

  const recordOrder = () => {
    st.orderTimestamps.push(nowRef);
  };

  st.peer = {
    get name() { return st.name; },
    get online() { return true; },
    get stopped() { return false; },
    get mapId() { return st.mapId; },
    safe: () => Boolean(MAPS[st.mapId]?.safe),
    isStalling: () => st.stalling,
    isInInstance: () => st.inInstance,
    me: () => ({ x: st.x, y: st.y, hp: st.hp, level: st.level, faction: st.faction, team: st.team, teamLeader: st.teamLeader }),
    activityState: () => actState(),
    actors: () => [],
    teamState: (): TeamMsg | null => {
      if (!st.team) return null;
      const members = [...allPeers.values()]
        .filter(p => p.team === st.team)
        .map(p => ({ id: p.name, name: p.name, level: p.level, faction: p.faction, hp: p.hp, maxHp: 1000, mapId: p.mapId }));
      const leader = [...allPeers.values()].find(p => p.team === st.team && p.teamLeader)?.name ?? st.name;
      return { id: st.team, leader, members };
    },
    rand: () => opts.randVal ?? 0.9,
    say: text => { recordOrder(); st.sayLog.push({ at: nowRef, text }); },
    move: (x, y) => { recordOrder(); st.x = x; st.y = y; },
    teleport: mapId => { recordOrder(); st.mapId = mapId; st.team = ''; st.teamLeader = false; },
    activityAction: msg => {
      recordOrder();
      st.actionLog.push(msg);
      if (msg.op === 'satthuAssist' && msg.owner) {
        const owner = allPeers.get(msg.owner);
        if (owner?.targetBossId && !st.targetBossId) st.targetBossId = owner.targetBossId;
      } else if (msg.op === 'satthuTeleport' && st.targetBossId) {
        const b = SATTHU_BY_ID[st.targetBossId];
        if (b) {
          st.mapId = b.mapId;
          st.x = Math.round(MAPS[b.mapId]!.raw.size.width * b.rx);
          st.y = Math.round(MAPS[b.mapId]!.raw.size.height * b.ry);
          st.team = '';
          st.teamLeader = false;
        }
      } else if (msg.op === 'satthuCancel') {
        st.targetBossId = null;
      }
    },
    teamInvite: targetName => {
      recordOrder();
      const t = allPeers.get(targetName);
      if (!t || t.mapId !== st.mapId || t.hp <= 0 || t.team) return;
      if (!st.team) { st.team = `team_${st.name}`; st.teamLeader = true; }
      t.team = st.team;
      t.teamLeader = false;
    },
    teamAccept: () => { recordOrder(); },
    teamLeave: () => { recordOrder(); st.team = ''; st.teamLeader = false; },
    onQuestAbandoned: now => { st.abandonedAt.push(now); },
  };
  (st.peer as unknown as { __setNow(t: number): void }).__setNow = t => { nowRef = t; };
  allPeers.set(st.name, st);
  return st;
}

function tickAll(coord: SatThuPartyCoordinator, peers: Map<string, MockPeerState>, t: number): void {
  for (const st of peers.values()) {
    (st.peer as unknown as { __setNow(t: number): void }).__setNow(t);
    coord.updateBot(st.peer, t);
  }
}

test('1. Giới hạn thành viên (2–3 bot trợ giúp) & lọc bot bày sạp/bãi/instance/cấp < 80', () => {
  const coord = new SatThuPartyCoordinator();
  const peers = new Map<string, MockPeerState>();
  const owner = makeMockPeer(peers, { name: 'owner', level: 85, targetBossId: 1, randVal: 0.9 }); // targetHelpers = 3
  const staller = makeMockPeer(peers, { name: 'staller', level: 85, stalling: true });
  const grinder = makeMockPeer(peers, { name: 'grinder', level: 85, mapId: 321 });
  const inst = makeMockPeer(peers, { name: 'inst', level: 85, inInstance: true });
  const low = makeMockPeer(peers, { name: 'low', level: 79 });
  const helpers = Array.from({ length: 6 }, (_, i) => makeMockPeer(peers, { name: `h${i + 1}`, level: 85 }));

  for (const st of peers.values()) coord.register(st.peer);
  const party = coord.maybeStartParty(owner.peer, 1000);
  assert.ok(party);
  assert.equal(party.targetHelpers, 3);

  for (let t = 1000; t <= 12_000; t += 1000) tickAll(coord, peers, t);

  const joined = party.members.filter(m => m.role === 'helper');
  assert.ok(joined.length >= SATTHU_PARTY_LIMITS.minHelpers && joined.length <= SATTHU_PARTY_LIMITS.maxHelpers);
  assert.equal(joined.length, 3);
  for (const forbidden of [staller.name, grinder.name, inst.name, low.name]) {
    assert.equal(party.members.some(m => m.name === forbidden), false, `${forbidden} không được tham gia`);
  }
  assert.ok(helpers.filter(h => coord.isInParty(h.name)).length === 3);
});

test('2. computeFormationPositions: mọi cặp cách nhau >= 50 và cách tâm >= 50', () => {
  const center = { x: 2000, y: 1500 };
  for (const count of [1, 2, 3, 6]) {
    const pts = computeFormationPositions(center, count, 50);
    assert.equal(pts.length, count);
    for (let i = 0; i < pts.length; i++) {
      assert.ok(Math.hypot(pts[i]!.x - center.x, pts[i]!.y - center.y) >= 49);
      for (let j = i + 1; j < pts.length; j++) {
        assert.ok(Math.hypot(pts[i]!.x - pts[j]!.x, pts[i]!.y - pts[j]!.y) >= 49);
      }
    }
  }
});

test('3. Hội thoại bubble (say) tuần tự & tốc độ gửi tin mỗi bot < 30 msg/s', () => {
  const coord = new SatThuPartyCoordinator();
  const peers = new Map<string, MockPeerState>();
  const owner = makeMockPeer(peers, { name: 'owner', level: 85, targetBossId: 1, randVal: 0.1 }); // 2 helpers
  const h1 = makeMockPeer(peers, { name: 'h1', level: 85 });
  const h2 = makeMockPeer(peers, { name: 'h2', level: 85 });

  for (const st of peers.values()) coord.register(st.peer);
  coord.maybeStartParty(owner.peer, 1000);

  for (let t = 1000; t <= 18_000; t += 500) tickAll(coord, peers, t);

  assert.ok(owner.sayLog.some(l => l.text.includes('ai giúp làm nhiệm vụ sát thủ với')));
  assert.ok(owner.sayLog.some(l => l.text.includes('tôi đang cần')));
  assert.ok(owner.sayLog.some(l => l.text.includes('đủ rồi')));
  assert.ok(h1.sayLog.length >= 1 && h2.sayLog.length >= 1);
  // Kiểm tra cửa sổ trượt 1 giây: mỗi bot << 30 msg/s
  for (const st of peers.values()) {
    for (let i = 0; i < st.orderTimestamps.length; i++) {
      const in1s = st.orderTimestamps.filter(ts => ts >= st.orderTimestamps[i]! && ts < st.orderTimestamps[i]! + 1000).length;
      assert.ok(in1s < 30, `${st.name} vượt 30 msg/s: ${in1s}`);
    }
  }
});

test('4. Hàng đợi tuần tự đổi công: helper có targetBossId riêng được đẩy vào queue và chạy tiếp sau boss đầu', () => {
  const coord = new SatThuPartyCoordinator();
  const peers = new Map<string, MockPeerState>();
  const ownerA = makeMockPeer(peers, { name: 'A', level: 85, targetBossId: 1, randVal: 0.1 });
  const helperB = makeMockPeer(peers, { name: 'B', level: 85, targetBossId: 2 });
  const helperC = makeMockPeer(peers, { name: 'C', level: 85, targetBossId: null });

  for (const st of peers.values()) coord.register(st.peer);
  const party = coord.maybeStartParty(ownerA.peer, 1000)!;
  for (let t = 1000; t <= 16_000; t += 1000) tickAll(coord, peers, t);

  assert.equal(party.queue.length, 2);
  assert.deepEqual(party.queue, [{ owner: 'A', bossId: 1 }, { owner: 'B', bossId: 2 }]);
  assert.equal(party.phase, 'FIGHT');
  assert.equal(coord.getFightBossId('A'), 1);
  assert.equal(coord.getFightBossId('B'), 1);
  assert.equal(coord.getFightBossId('C'), 1);

  // Boss 1 bị hạ -> A mất targetBossId -> chuyển sang giai đoạn 2 của B (boss 2)
  ownerA.targetBossId = null;
  tickAll(coord, peers, 18_000);
  assert.equal(party.stage, 1);
  assert.ok(helperB.sayLog.some(l => l.text.includes('tới lượt tôi rồi ae')));

  for (let t = 20_000; t <= 32_000; t += 1000) tickAll(coord, peers, t);
  assert.equal(party.phase, 'FIGHT');
  assert.equal(coord.getFightBossId('B'), 2);
  assert.equal(coord.getFightBossId('A'), 2);

  // Boss 2 bị hạ -> xong hết queue -> giải tán đội
  helperB.targetBossId = null;
  tickAll(coord, peers, 34_000);
  assert.equal(party.phase, 'DONE');
  assert.equal(coord.isInParty('A'), false);
  assert.equal(coord.isInParty('B'), false);
  assert.equal(coord.isInParty('C'), false);
});

test('5. Xử lý chết: helper chết > 2 lần rời đội, < 2 người còn lại hủy; chủ giai đoạn chết > 3 lần hủy nhiệm vụ', () => {
  // 5a. Helper chết 3 lần (> helperMaxDeaths = 2) -> rời cuộc; còn 2 người vẫn đánh tiếp
  const coord1 = new SatThuPartyCoordinator();
  const peers1 = new Map<string, MockPeerState>();
  const a1 = makeMockPeer(peers1, { name: 'A', level: 85, targetBossId: 1, randVal: 0.9 }); // 3 helpers
  const b1 = makeMockPeer(peers1, { name: 'B', level: 85 });
  makeMockPeer(peers1, { name: 'C', level: 85 });
  makeMockPeer(peers1, { name: 'D', level: 85 });
  for (const st of peers1.values()) coord1.register(st.peer);
  const p1 = coord1.maybeStartParty(a1.peer, 1000)!;
  for (let t = 1000; t <= 20_000; t += 1000) tickAll(coord1, peers1, t);
  assert.equal(p1.phase, 'FIGHT');

  for (let cycle = 0; cycle < 3; cycle++) {
    b1.hp = 0;
    tickAll(coord1, peers1, 22_000 + cycle * 4000);
    if (cycle < 2) {
      b1.hp = 1000;
      tickAll(coord1, peers1, 24_000 + cycle * 4000);
    }
  }
  assert.equal(coord1.isInParty('B'), false);
  assert.equal(p1.phase, 'FIGHT');

  // 5b. Chủ giai đoạn chết > 3 lần (> ownerMaxDeaths = 3) -> gọi satthuCancel & chuyển giai đoạn
  const coord2 = new SatThuPartyCoordinator();
  const peers2 = new Map<string, MockPeerState>();
  const a2 = makeMockPeer(peers2, { name: 'A2', level: 85, targetBossId: 1, randVal: 0.1 });
  const b2 = makeMockPeer(peers2, { name: 'B2', level: 85, targetBossId: 2 });
  makeMockPeer(peers2, { name: 'C2', level: 85 });
  for (const st of peers2.values()) coord2.register(st.peer);
  const p2 = coord2.maybeStartParty(a2.peer, 1000)!;
  for (let t = 1000; t <= 20_000; t += 1000) tickAll(coord2, peers2, t);
  assert.equal(p2.phase, 'FIGHT');

  for (let cycle = 0; cycle < 4; cycle++) {
    a2.hp = 0;
    tickAll(coord2, peers2, 22_000 + cycle * 4000);
    if (cycle < 3) {
      a2.hp = 1000;
      tickAll(coord2, peers2, 24_000 + cycle * 4000);
    }
  }
  assert.ok(a2.actionLog.some(a => a.op === 'satthuCancel'));
  assert.equal(p2.stage, 1);
});

test('6. AutoPlay + partySatThuBossId: khi autoFollowLeader = true vẫn khóa đánh boss Sát Thủ', () => {
  const mapId = SATTHU_BY_ID[1]!.mapId;
  const meta = MAPS[mapId]!;
  const bx = Math.round(meta.raw.size.width * SATTHU_BY_ID[1]!.rx);
  const by = Math.round(meta.raw.size.height * SATTHU_BY_ID[1]!.ry);
  const casts: string[] = [];
  const self: AutoActor = {
    id: 'self', x: bx, y: by, isSelf: true,
    state: { kind: 'player', name: 'Helper', faction: 'shaolin', series: 0, level: 85, hp: 5000, maxHp: 5000, mp: 1000, maxMp: 1000, anim: 'idle', pk: 0, camp: 'new', team: 't1', teamLeader: false },
  };
  const leader: AutoActor = {
    id: 'leader', x: bx + 20, y: by, isSelf: false,
    state: { kind: 'player', name: 'Leader', faction: 'shaolin', series: 0, level: 85, hp: 5000, maxHp: 5000, mp: 1000, maxMp: 1000, anim: 'idle', pk: 0, camp: 'new', team: 't1', teamLeader: true },
  };
  const boss: AutoActor = {
    id: 'st_1_99', x: bx + 60, y: by, isSelf: false,
    state: { kind: 'monster', name: 'Vạn Hồ Tinh (Sát Thủ)', faction: '', series: 0, level: 80, hp: 200_000, maxHp: 245_000, mp: 0, maxMp: 0, anim: 'idle', pk: 0, camp: '', boss: 1 },
  };
  const trash: AutoActor = {
    id: 'm_1', x: bx + 40, y: by, isSelf: false,
    state: { kind: 'monster', name: 'Quái thường', faction: '', series: 0, level: 80, hp: 5000, maxHp: 5000, mp: 0, maxMp: 0, anim: 'idle', pk: 0, camp: '' },
  };
  const host: AutoHost = {
    learnedSkills: () => [1],
    aura: () => {},
    self: () => self,
    actors: () => [self, leader, trash, boss],
    safe: () => false,
    skillAt: slot => (slot === 'left' ? 1 : null),
    usable: () => true,
    ready: () => true,
    cost: () => 0,
    range: () => 120,
    melee: () => true,
    cast: (_sk, target) => { if (target) casts.push(target.id); },
    move: () => {},
    bag: () => [],
    money: () => 0,
    use: () => {},
    sell: () => {},
    buy: () => {},
    wearable: () => false,
    drops: () => [],
    pickup: () => {},
    train: () => {},
    goTown: () => {},
    respawn: () => {},
    mapId: () => mapId,
    partySatThuBossId: () => 1,
    teamLeaderPos: () => ({ x: leader.x, y: leader.y }),
    notice: () => {},
    stop: () => {},
  };

  const auto = new AutoPlay(host);
  const opts = { ...DEFAULT_AUTO, autoFollowLeader: true, autoFollowLeaderRadius: 400, autoSkipBoss: true, autoPriority: 'blue' as const, autoBuff: false, autoPickup: false, autoMoney: false, autoBuyPotion: false };
  auto.start();
  auto.update(1000, opts);
  assert.equal(casts[0], 'st_1_99', 'Phải ưu tiên đánh đúng Boss Sát Thủ dù bật autoFollowLeader & autoSkipBoss');
  assert.ok(isoDistance(self.x, self.y, boss.x, boss.y) >= 0);
});

test('7. Hai bot cùng có targetBossId (lv85 & lv95) ở Phượng Tường ghép thành 1 party duy nhất và xuất phát sang map boss', () => {
  const coord = new SatThuPartyCoordinator();
  const peers = new Map<string, MockPeerState>();
  const bot1 = makeMockPeer(peers, { name: 'botfixed_295', mapId: 1, level: 85, targetBossId: 1, randVal: 0.9 });
  const bot2 = makeMockPeer(peers, { name: 'botfixed_296', mapId: 1, level: 95, targetBossId: 2, randVal: 0.9 });
  for (const st of peers.values()) coord.register(st.peer);

  const p1 = coord.maybeStartParty(bot1.peer, 1000);
  const p2 = coord.maybeStartParty(bot2.peer, 1000);
  assert.ok(p1, 'Bot 1 mở được party');
  assert.equal(p2?.id, p1.id, 'Bot 2 phải ghép vào party của Bot 1, không tạo party thứ 2');
  assert.deepEqual(p1.queue, [{ owner: 'botfixed_295', bossId: 1 }, { owner: 'botfixed_296', bossId: 2 }]);

  for (let t = 1000; t <= 18_000; t += 1000) tickAll(coord, peers, t);

  assert.equal(p1.phase, 'FIGHT');
  assert.equal(bot1.mapId, SATTHU_BY_ID[1]!.mapId);
  assert.equal(bot2.mapId, SATTHU_BY_ID[1]!.mapId);
});

test('8. Một bot đứng một mình ở Phượng Tường chờ tối đa 3 phút rồi hủy NV, gọi onQuestAbandoned để luyện công 1 tiếng', () => {
  const coord = new SatThuPartyCoordinator();
  const peers = new Map<string, MockPeerState>();
  const solo = makeMockPeer(peers, { name: 'botfixed_295', mapId: 1, level: 85, targetBossId: 1 });
  coord.register(solo.peer);

  // Trong vòng 3 phút: giữ trạng thái đang tìm (isSearchingParty = true)
  assert.equal(coord.maybeStartParty(solo.peer, 1000), null);
  assert.equal(coord.isSearchingParty(solo.name, 1000), true);
  assert.equal(coord.isSearchingParty(solo.name, 1000 + SATTHU_PARTY_LIMITS.searchTimeoutMs - 1), true);

  // Đạt mốc 3 phút (180_000 ms): hủy nhiệm vụ, kích hoạt nghỉ 1 tiếng luyện công, nhường quyền cho AutoPlay
  const after3Min = 1000 + SATTHU_PARTY_LIMITS.searchTimeoutMs;
  assert.equal(coord.maybeStartParty(solo.peer, after3Min), null);
  assert.equal(coord.isSearchingParty(solo.name, after3Min), false);
  assert.equal(solo.targetBossId, null);
  assert.ok(solo.actionLog.some(a => a.op === 'satthuCancel'));
  assert.deepEqual(solo.abandonedAt, [after3Min]);
  assert.equal(coord.updateBot(solo.peer, after3Min + 500), false);
});

test('9. Chủ giai đoạn chết > 3 lần hủy nhiệm vụ, nghỉ 1 tiếng không mở lại party; hết 1 tiếng mở lại bình thường', () => {
  const coord = new SatThuPartyCoordinator();
  const peers = new Map<string, MockPeerState>();
  const owner = makeMockPeer(peers, { name: 'A3', level: 85, targetBossId: 1, randVal: 0.1 });
  const b3 = makeMockPeer(peers, { name: 'B3', level: 85 });
  for (const st of peers.values()) coord.register(st.peer);

  const p = coord.maybeStartParty(owner.peer, 1000)!;
  for (let t = 1000; t <= 18_000; t += 1000) tickAll(coord, peers, t);
  assert.equal(p.phase, 'FIGHT');

  for (let cycle = 0; cycle < 4; cycle++) {
    owner.hp = 0;
    tickAll(coord, peers, 20_000 + cycle * 4000);
    if (cycle < 3) {
      owner.hp = 1000;
      tickAll(coord, peers, 22_000 + cycle * 4000);
    }
  }
  assert.equal(owner.abandonedAt.length, 1);
  const abandonAt = owner.abandonedAt[0]!;

  // Về thành và nhận lại NV mới nhưng đang trong 1 tiếng luyện công -> chưa mở party lại
  owner.mapId = 37;
  owner.team = '';
  b3.mapId = 37;
  b3.team = '';
  owner.hp = 1000;
  owner.targetBossId = 3;
  assert.equal(coord.maybeStartParty(owner.peer, abandonAt + 10 * 60_000), null);

  // Sau đủ 1 tiếng -> mở lại party bình thường
  const resumed = coord.maybeStartParty(owner.peer, abandonAt + SATTHU_PARTY_LIMITS.grindBreakMs + 1000);
  assert.ok(resumed, 'Hết 1 tiếng luyện công phải quay lại mở party làm nhiệm vụ');
});
