import {
  FACTIONS,
  MAPS,
  SATTHU_BY_ID,
  SATTHU_MAX_PER_DAY,
  SATTHU_MIN_LEVEL,
  SAY,
  isoDistance,
  type ActivityActionMsg,
  type ActivityStateMsg,
  type TeamMsg,
} from '@vltk/shared';

export interface SatThuBotPeer {
  readonly name: string;
  readonly online: boolean;
  readonly stopped: boolean;
  readonly mapId: number;
  safe(): boolean;
  isStalling(): boolean;
  isInInstance(): boolean;
  me(): { x: number; y: number; hp: number; level: number; faction: string; team: string; teamLeader?: boolean } | undefined;
  activityState(): ActivityStateMsg | null;
  actors(): Iterable<{ id: string; x: number; y: number; isSelf: boolean; state: { kind: string; hp: number; name?: string } }>;
  teamState(): TeamMsg | null | undefined;
  rand(): number;
  say(text: string): void;
  move(x: number, y: number): void;
  teleport(mapId: number): void;
  activityAction(msg: ActivityActionMsg): void;
  teamInvite(name: string): void;
  teamAccept(name: string): void;
  teamLeave(): void;
  onQuestAbandoned?(now: number, reason: string): void;
}

export const SATTHU_PARTY_LIMITS = {
  minHelpers: 1,
  maxHelpers: 3,
  formationSpacing: 50,
  recruitTimeoutMs: 45_000,
  quickStartAfterMs: 10_000,
  searchTimeoutMs: 3 * 60_000,
  grindBreakMs: 60 * 60_000,
  relaxFactionAfterMs: 20_000,
  recruitCooldownMs: 120_000,
  noPeerCooldownMs: 30_000,
  relocateCooldownMs: 8_000,
  helperWaitReviveMs: 75_000,
  helperMaxDeaths: 2,
  ownerWaitReviveMs: 180_000,
  ownerMaxDeaths: 3,
  sessionTimeoutMs: 15 * 60_000,
  sayGapMs: 1800,
  moveGapMs: 1000,
  actionGapMs: 1500,
} as const;

export type HuntPhase = 'RECRUIT' | 'GATHER' | 'TRAVEL' | 'TEAMING' | 'FIGHT' | 'DONE' | 'ABORT';

export interface HuntMember {
  name: string;
  role: 'owner' | 'helper';
  deaths: number;
  deadSince: number;
  wasDead: boolean;
  dropped: boolean;
  slotIndex: number;
  joinedAt: number;
  lastSayAt: number;
  lastMoveAt: number;
  lastActionAt: number;
  saidJoin: boolean;
  saidReady: boolean;
  saidFactionOk: boolean;
  notifiedDown: boolean;
}

export interface HuntQueueStage {
  owner: string;
  bossId: number;
}

export interface HuntParty {
  id: number;
  createdAt: number;
  phase: HuntPhase;
  phaseAt: number;
  townMapId: number;
  townRelocateCount: number;
  targetHelpers: number;
  wantedFactions: string[];
  factionRelaxed: boolean;
  dialogueStep: number;
  nextDialogueAt: number;
  askedFactions: boolean;
  relaxedNotified: boolean;
  declinedNames: Set<string>;
  members: HuntMember[];
  queue: HuntQueueStage[];
  stage: number;
  assistSent: Set<string>;
  teamedWaitAt: number;
}

const JOIN_REPLIES = ['tôi giúp được', 'boss gì thế', 'tham gia với'] as const;
const READY_REPLIES = ['ok được đấy', 'chiến đi'] as const;
const DONE_REPLIES = ['xong rồi, cảm ơn ae', 'ngon lành, hẹn gặp lại'] as const;

function pickRand<T>(arr: readonly T[], r: () => number): T {
  return arr[Math.min(arr.length - 1, Math.floor(r() * arr.length))]!;
}

/** Tính các vị trí đứng vòng tròn quanh `center` sao cho khoảng cách giữa 2 bot bất kỳ và tới `center` đều >= `minSpacing`. */
export function computeFormationPositions(
  center: { x: number; y: number },
  count: number,
  minSpacing = SATTHU_PARTY_LIMITS.formationSpacing,
): Array<{ x: number; y: number }> {
  if (count <= 0) return [];
  const r = count === 1
    ? minSpacing
    : Math.max(minSpacing, Math.ceil(minSpacing / (2 * Math.sin(Math.PI / count))));
  const out: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i++) {
    const angle = (2 * Math.PI * i) / count - Math.PI / 2;
    out.push({
      x: Math.round(center.x + r * Math.cos(angle)),
      y: Math.round(center.y + r * Math.sin(angle)),
    });
  }
  return out;
}

function bossWorldPos(bossId: number): { mapId: number; x: number; y: number; mapName: string } | null {
  const spec = SATTHU_BY_ID[bossId];
  const meta = spec ? MAPS[spec.mapId] : undefined;
  if (!spec || !meta) return null;
  return {
    mapId: spec.mapId,
    x: Math.round(meta.raw.size.width * spec.rx),
    y: Math.round(meta.raw.size.height * spec.ry),
    mapName: meta.name,
  };
}

/** Điều phối các bot trong cùng tiến trình để hô gọi trợ giúp, xếp đội hình, lập đội và đánh boss Sát Thủ tuần tự. */
export class SatThuPartyCoordinator {
  private peers = new Map<string, SatThuBotPeer>();
  private parties = new Map<number, HuntParty>();
  private botPartyId = new Map<string, number>();
  private recruitCooldownUntil = new Map<string, number>();
  private relocateCooldownUntil = new Map<string, number>();
  private searchStartedAt = new Map<string, { bossId: number; startedAt: number }>();
  private nextPartyId = 1;

  register(peer: SatThuBotPeer): void {
    this.peers.set(peer.name, peer);
  }

  getPartyFor(botName: string): HuntParty | null {
    const id = this.botPartyId.get(botName);
    return id !== undefined ? this.parties.get(id) ?? null : null;
  }

  isInParty(botName: string): boolean {
    const party = this.getPartyFor(botName);
    return !!party && party.phase !== 'DONE' && party.phase !== 'ABORT';
  }

  /** Bot có đang đứng thành chờ tìm đồng đội Sát Thủ (chưa quá 3 phút) hay không. */
  isSearchingParty(botName: string, now: number): boolean {
    const rec = this.searchStartedAt.get(botName);
    return !!rec && now - rec.startedAt < SATTHU_PARTY_LIMITS.searchTimeoutMs;
  }

  private abandonSatThuForGrind(
    peer: SatThuBotPeer,
    now: number,
    reason: string,
    sayText?: string,
    cancelSent = false,
  ): void {
    this.searchStartedAt.delete(peer.name);
    this.recruitCooldownUntil.set(peer.name, now + SATTHU_PARTY_LIMITS.grindBreakMs);
    if (sayText) peer.say(sayText);
    if (!cancelSent && peer.activityState()?.me.satThu.targetBossId) {
      peer.activityAction({ op: 'satthuCancel' });
    }
    peer.onQuestAbandoned?.(now, reason);
  }

  /** Có tự động nhận lời mời tổ đội từ `fromName` không (chỉ nhận trong phạm vi phiên). */
  shouldAcceptTeamInvite(botName: string, fromName: string): boolean {
    const party = this.getPartyFor(botName);
    if (!party || (party.phase !== 'TEAMING' && party.phase !== 'FIGHT')) return false;
    const stage = party.queue[party.stage];
    if (!stage || stage.owner !== fromName) return false;
    return party.members.some(m => m.name === botName && !m.dropped);
  }

  /** Trả về `bossId` cần ưu tiên đánh cho `AutoPlay` khi bot đang trong pha chiến đấu của phiên. */
  getFightBossId(botName: string): number | null {
    const party = this.getPartyFor(botName);
    if (!party || party.phase !== 'FIGHT') return null;
    const member = party.members.find(m => m.name === botName && !m.dropped);
    if (!member) return null;
    const peer = this.peers.get(botName);
    const me = peer?.me();
    const stage = party.queue[party.stage];
    if (!stage || !peer || !me || me.hp <= 0) return null;
    const spec = SATTHU_BY_ID[stage.bossId];
    if (!spec || peer.mapId !== spec.mapId) return null;
    // Nếu chủ giai đoạn hiện tại đang chết và chưa hết lượt chờ, helper đứng giữ vị trí không lao vào đánh một mình.
    const ownerMember = party.members.find(m => m.name === stage.owner);
    if (member.name !== stage.owner && ownerMember?.wasDead) return null;
    return stage.bossId;
  }

  onBotLeave(botName: string): void {
    this.searchStartedAt.delete(botName);
    const party = this.getPartyFor(botName);
    if (!party) return;
    const member = party.members.find(m => m.name === botName);
    if (member) member.dropped = true;
    this.botPartyId.delete(botName);
    party.queue = party.queue.filter((q, idx) => idx <= party.stage || q.owner !== botName);
    const stage = party.queue[party.stage];
    if (stage?.owner === botName) {
      this.advanceOrAbort(party, Date.now());
    } else if (this.activeMemberCount(party) < 2 && party.phase !== 'RECRUIT') {
      this.closeParty(party, 'ABORT', Date.now());
    }
  }

  /**
   * Thử khởi phát một phiên săn Boss Sát Thủ nếu `peer` đang ở trong thành,
   * đã có `targetBossId`, chưa thuộc phiên/đội nào và không bày sạp.
   */
  maybeStartParty(peer: SatThuBotPeer, now: number, wantedFactions: string[] = []): HuntParty | null {
    this.register(peer);
    if (!this.isEligibleBase(peer) || !peer.safe()) return null;
    if (now < (this.recruitCooldownUntil.get(peer.name) ?? 0)) return null;
    const bossId = peer.activityState()?.me.satThu.targetBossId;
    if (!bossId || !SATTHU_BY_ID[bossId]) return null;
    const me = peer.me();
    if (!me || me.team) return null;

    const existingSearch = this.searchStartedAt.get(peer.name);
    const searchRec = existingSearch && existingSearch.bossId === bossId
      ? existingSearch
      : { bossId, startedAt: now };
    this.searchStartedAt.set(peer.name, searchRec);
    if (now - searchRec.startedAt >= SATTHU_PARTY_LIMITS.searchTimeoutMs) {
      this.abandonSatThuForGrind(peer, now, 'satthu_search_timeout', 'quá 3 phút không tìm đủ đội, tôi bỏ nhiệm vụ đi luyện công đây');
      return null;
    }

    // Ưu tiên ghép vào phiên đang tuyển ở cùng thành trước khi tự mở phiên mới (tránh 2 bot cùng làm chủ).
    for (const existing of this.parties.values()) {
      if ((existing.phase === 'RECRUIT' || existing.phase === 'GATHER') && existing.townMapId === peer.mapId) {
        if (this.canJoinAsHelper(peer, existing, now)) {
          this.joinParty(peer, existing, now);
          this.searchStartedAt.delete(peer.name);
          return existing;
        }
      }
    }

    // Nếu thành hiện tại quá ít bot rảnh: chuyển sang thành đông hơn hoặc tiếp tục chờ trong mốc 3 phút.
    const curCount = this.countIdleTownBots(peer.mapId, peer.name);
    if (curCount < SATTHU_PARTY_LIMITS.minHelpers) {
      const bestCity = this.findBestTownMap(peer.mapId, peer.name);
      if (bestCity !== null && bestCity !== peer.mapId && now >= (this.relocateCooldownUntil.get(peer.name) ?? 0)) {
        this.relocateCooldownUntil.set(peer.name, now + SATTHU_PARTY_LIMITS.relocateCooldownMs);
        peer.teleport(bestCity);
      }
      return null;
    }

    const id = this.nextPartyId++;
    const desired = peer.rand() < 0.5 ? 2 : SATTHU_PARTY_LIMITS.maxHelpers;
    const targetHelpers = Math.min(SATTHU_PARTY_LIMITS.maxHelpers, Math.max(SATTHU_PARTY_LIMITS.minHelpers, Math.min(curCount, desired)));
    const party: HuntParty = {
      id,
      createdAt: now,
      phase: 'RECRUIT',
      phaseAt: now,
      townMapId: peer.mapId,
      townRelocateCount: 0,
      targetHelpers,
      wantedFactions: wantedFactions.slice(0, 2),
      factionRelaxed: wantedFactions.length === 0,
      dialogueStep: 0,
      nextDialogueAt: now,
      askedFactions: false,
      relaxedNotified: false,
      declinedNames: new Set(),
      members: [{
        name: peer.name,
        role: 'owner',
        deaths: 0,
        deadSince: 0,
        wasDead: false,
        dropped: false,
        slotIndex: -1,
        joinedAt: now,
        lastSayAt: 0,
        lastMoveAt: 0,
        lastActionAt: 0,
        saidJoin: true,
        saidReady: true,
        saidFactionOk: true,
        notifiedDown: false,
      }],
      queue: [{ owner: peer.name, bossId }],
      stage: 0,
      assistSent: new Set(),
      teamedWaitAt: 0,
    };
    this.parties.set(id, party);
    this.botPartyId.set(peer.name, id);
    return party;
  }

  /**
   * Cập nhật điều phối cho một bot ở mỗi tick.
   * Trả về `true` nếu phiên đang trực tiếp điều khiển bot (hội thoại, đứng đội hình, chuyển map, lập đội, chờ hồi sinh);
   * trả về `false` ở pha `FIGHT` khi bot đang sống để `AutoPlay` chủ động tung chiêu hạ boss.
   */
  updateBot(peer: SatThuBotPeer, now: number): boolean {
    this.register(peer);
    const party = this.getPartyFor(peer.name);
    if (!party) {
      // Nếu là bot đang đứng rảnh trong thành và có phiên đang tuyển, thử tham gia/phản hồi.
      this.tryRespondToRecruit(peer, now);
      return false;
    }
    if (party.phase === 'DONE' || party.phase === 'ABORT') {
      this.botPartyId.delete(peer.name);
      return false;
    }
    if (now - party.createdAt > SATTHU_PARTY_LIMITS.sessionTimeoutMs) {
      this.closeParty(party, 'ABORT', now);
      return false;
    }

    const member = party.members.find(m => m.name === peer.name);
    if (!member || member.dropped) {
      this.botPartyId.delete(peer.name);
      return false;
    }

    switch (party.phase) {
      case 'RECRUIT':
      case 'GATHER':
        this.stepRecruitAndGather(party, peer, member, now);
        return true;
      case 'TRAVEL':
        this.stepTravel(party, peer, member, now);
        return true;
      case 'TEAMING':
        this.stepTeaming(party, peer, member, now);
        return true;
      case 'FIGHT':
        return this.stepFight(party, peer, member, now);
      default:
        return false;
    }
  }

  private isEligibleBase(peer: SatThuBotPeer): boolean {
    if (!peer.online || peer.stopped) return false;
    if (peer.isStalling() || peer.isInInstance()) return false;
    if (this.isInParty(peer.name)) return false;
    const me = peer.me();
    if (!me || me.hp <= 0 || me.level < SATTHU_MIN_LEVEL) return false;
    return true;
  }

  private canJoinAsHelper(peer: SatThuBotPeer, party: HuntParty, now: number): boolean {
    if (!this.isEligibleBase(peer) || !peer.safe()) return false;
    if (peer.mapId !== party.townMapId) return false;
    const me = peer.me()!;
    if (me.team) return false;
    const act = peer.activityState();
    if (!act) return false;
    // Cho phép bot đang có nhiệm vụ Sát Thủ riêng tham gia (sẽ xếp vào queue), trừ khi hết lượt trong ngày và không có quest riêng.
    if (!act.me.satThu.targetBossId && act.me.satThu.completedToday >= SATTHU_MAX_PER_DAY) return false;
    const helpers = party.members.filter(m => m.role === 'helper' && !m.dropped);
    if (helpers.length >= party.targetHelpers) return false;
    if (!party.factionRelaxed && party.wantedFactions.length > 0 && now - party.phaseAt < SATTHU_PARTY_LIMITS.relaxFactionAfterMs) {
      return party.wantedFactions.includes(me.faction);
    }
    return true;
  }

  private countIdleTownBots(mapId: number, excludeName: string): number {
    let n = 0;
    for (const p of this.peers.values()) {
      if (p.name === excludeName) continue;
      if (p.mapId === mapId && p.safe() && this.isEligibleBase(p) && !p.me()?.team) n++;
    }
    return n;
  }

  private findBestTownMap(excludeMapId: number, excludeName: string): number | null {
    const counts = new Map<number, number>();
    for (const p of this.peers.values()) {
      if (p.name === excludeName || p.mapId === excludeMapId) continue;
      if (!p.safe() || !this.isEligibleBase(p) || p.me()?.team) continue;
      counts.set(p.mapId, (counts.get(p.mapId) ?? 0) + 1);
    }
    let bestId: number | null = null;
    let bestCount = 0;
    for (const [mId, c] of counts) {
      if (c > bestCount) { bestCount = c; bestId = mId; }
    }
    return bestCount > 0 ? bestId : null;
  }

  private joinParty(peer: SatThuBotPeer, party: HuntParty, now: number): void {
    const helperCount = party.members.filter(m => m.role === 'helper' && !m.dropped).length;
    const member: HuntMember = {
      name: peer.name,
      role: 'helper',
      deaths: 0,
      deadSince: 0,
      wasDead: false,
      dropped: false,
      slotIndex: helperCount,
      joinedAt: now,
      lastSayAt: 0,
      lastMoveAt: 0,
      lastActionAt: 0,
      saidJoin: false,
      saidReady: false,
      saidFactionOk: false,
      notifiedDown: false,
    };
    party.members.push(member);
    this.botPartyId.set(peer.name, party.id);
    const ownBoss = peer.activityState()?.me.satThu.targetBossId;
    if (ownBoss && SATTHU_BY_ID[ownBoss]) {
      party.queue.push({ owner: peer.name, bossId: ownBoss });
    }
  }

  private tryRespondToRecruit(peer: SatThuBotPeer, now: number): void {
    if (!this.isEligibleBase(peer) || !peer.safe()) return;
    for (const party of this.parties.values()) {
      if (party.phase !== 'RECRUIT' && party.phase !== 'GATHER') continue;
      if (party.townMapId !== peer.mapId) continue;
      if (this.canJoinAsHelper(peer, party, now)) {
        this.joinParty(peer, party, now);
        return;
      }
      // Nếu sai môn phái ở bước hỏi phái, tối đa 2 bot từ chối lịch sự một lần để cuộc trò chuyện tự nhiên.
      const me = peer.me();
      if (
        me && party.askedFactions && !party.factionRelaxed
        && party.wantedFactions.length > 0 && !party.wantedFactions.includes(me.faction)
        && !party.declinedNames.has(peer.name) && party.declinedNames.size < 2
      ) {
        party.declinedNames.add(peer.name);
        peer.say('tiếc quá, tôi không phù hợp');
        return;
      }
    }
  }

  private say(peer: SatThuBotPeer, member: HuntMember, text: string, now: number): boolean {
    if (now - member.lastSayAt < SATTHU_PARTY_LIMITS.sayGapMs) return false;
    member.lastSayAt = now;
    peer.say(text);
    return true;
  }

  private move(peer: SatThuBotPeer, member: HuntMember, x: number, y: number, now: number): void {
    if (now - member.lastMoveAt < SATTHU_PARTY_LIMITS.moveGapMs) return;
    member.lastMoveAt = now;
    peer.move(x, y);
  }

  private stepRecruitAndGather(party: HuntParty, peer: SatThuBotPeer, member: HuntMember, now: number): void {
    const ownerMember = party.members[0]!;
    const ownerPeer = this.peers.get(ownerMember.name);
    const ownerPos = ownerPeer?.me();
    const helpers = party.members.filter(m => m.role === 'helper' && !m.dropped);

    if (member.role === 'owner') {
      if (party.dialogueStep === 0 && now >= party.nextDialogueAt) {
        if (this.say(peer, member, 'ai giúp làm nhiệm vụ sát thủ với', now)) {
          party.dialogueStep = 1;
          party.nextDialogueAt = now + 1800;
        }
        return;
      }
      if (party.dialogueStep === 1 && helpers.length > 0 && now >= party.nextDialogueAt) {
        if (this.say(peer, member, `tôi đang cần ${party.targetHelpers} người`, now)) {
          party.dialogueStep = 2;
          party.nextDialogueAt = now + 1800;
        }
        return;
      }
      if (
        party.wantedFactions.length > 0 && !party.askedFactions
        && helpers.length < party.targetHelpers && party.dialogueStep >= 2 && now >= party.nextDialogueAt
      ) {
        const fNames = party.wantedFactions.map(f => FACTIONS[f]?.name ?? f).join(', ');
        if (this.say(peer, member, `có ai là ${fNames} không?`, now)) {
          party.askedFactions = true;
          party.nextDialogueAt = now + 2000;
        }
        return;
      }
      if (
        !party.factionRelaxed
        && (now - party.phaseAt >= SATTHU_PARTY_LIMITS.relaxFactionAfterMs)
        && helpers.length < party.targetHelpers
      ) {
        party.factionRelaxed = true;
        if (!party.relaxedNotified) {
          party.relaxedNotified = true;
          const need = party.targetHelpers - helpers.length;
          this.say(peer, member, `ok, tôi thiếu ${need} người nữa, bất kì ai cấp 80+ là được`, now);
          party.nextDialogueAt = now + 1800;
        }
      }

      const timedOut = now - party.phaseAt >= SATTHU_PARTY_LIMITS.recruitTimeoutMs;
      const quickReady = helpers.length >= SATTHU_PARTY_LIMITS.minHelpers
        && now - party.phaseAt >= SATTHU_PARTY_LIMITS.quickStartAfterMs
        && this.countIdleTownBots(party.townMapId, peer.name) === 0;
      if (party.dialogueStep >= 2 && now >= party.nextDialogueAt && (helpers.length >= party.targetHelpers || quickReady || (timedOut && helpers.length >= SATTHU_PARTY_LIMITS.minHelpers))) {
        const st0 = party.queue[0]!;
        const bp = bossWorldPos(st0.bossId);
        const rx = bp ? Math.round(bp.x / 100) : 0;
        const ry = bp ? Math.round(bp.y / 100) : 0;
        const mapName = bp?.mapName ?? 'bản đồ boss';
        if (this.say(peer, member, `đủ rồi, đây là tọa độ (${rx},${ry}) tại ${mapName}, ae tới trước đó, tới sẽ tạo tổ đội`, now)) {
          party.phase = 'TRAVEL';
          party.phaseAt = now;
          party.assistSent.clear();
          for (const m of party.members) this.searchStartedAt.delete(m.name);
        }
        return;
      }
      if (timedOut && helpers.length < SATTHU_PARTY_LIMITS.minHelpers) {
        const searchStart = this.searchStartedAt.get(peer.name)?.startedAt ?? party.createdAt;
        if (now - searchStart >= SATTHU_PARTY_LIMITS.searchTimeoutMs) {
          this.closeParty(party, 'ABORT', now);
          this.abandonSatThuForGrind(peer, now, 'satthu_search_timeout', 'quá 3 phút không tìm đủ đội, tôi bỏ nhiệm vụ đi luyện công đây');
          return;
        }
        const nextTown = party.townRelocateCount < 1 ? this.findBestTownMap(party.townMapId, peer.name) : null;
        if (nextTown !== null) {
          party.townRelocateCount++;
          party.townMapId = nextTown;
          party.phaseAt = now;
          peer.teleport(nextTown);
        } else {
          this.closeParty(party, 'ABORT', now);
        }
      }
      return;
    }

    // Helper: phát câu phản hồi và đứng xếp vòng tròn quanh người hô (cách đều >= 50).
    if (!member.saidJoin && now - member.joinedAt >= 500) {
      const hasOwn = !!peer.activityState()?.me.satThu.targetBossId;
      const line = hasOwn
        ? 'tôi cũng đang kẹt nhiệm vụ sát thủ, xong của bạn qua giúp tôi nhé'
        : pickRand(JOIN_REPLIES, peer.rand);
      if (this.say(peer, member, line, now)) member.saidJoin = true;
    } else if (member.saidJoin && !member.saidReady && party.dialogueStep >= 2) {
      const line = party.askedFactions && !party.factionRelaxed ? 'tôi đây' : pickRand(READY_REPLIES, peer.rand);
      if (this.say(peer, member, line, now)) member.saidReady = true;
    }

    if (ownerPos && peer.mapId === party.townMapId) {
      const slots = computeFormationPositions(ownerPos, helpers.length, SATTHU_PARTY_LIMITS.formationSpacing);
      const idx = helpers.findIndex(m => m.name === member.name);
      const slot = slots[idx >= 0 ? idx : 0];
      const me = peer.me();
      if (slot && me && isoDistance(me.x, me.y, slot.x, slot.y) > 16) {
        this.move(peer, member, slot.x, slot.y, now);
      }
    }
  }

  private stepTravel(party: HuntParty, peer: SatThuBotPeer, member: HuntMember, now: number): void {
    const stage = party.queue[party.stage];
    if (!stage) { this.closeParty(party, 'DONE', now); return; }
    const bp = bossWorldPos(stage.bossId);
    if (!bp) { this.advanceOrAbort(party, now); return; }

    const isStageOwner = member.name === stage.owner;
    if (peer.mapId !== bp.mapId) {
      if (now - member.lastActionAt < SATTHU_PARTY_LIMITS.actionGapMs) return;
      if (isStageOwner) {
        member.lastActionAt = now;
        peer.activityAction({ op: 'satthuTeleport' });
        return;
      }
      if (this.tryAssistOwner(party, stage, peer, member, now)) return;
      const ownTarget = peer.activityState()?.me.satThu.targetBossId ?? null;
      member.lastActionAt = now;
      if (ownTarget === stage.bossId) {
        peer.activityAction({ op: 'satthuTeleport' });
      } else {
        peer.teleport(bp.mapId);
      }
      return;
    }

    // Đã tới map boss: đứng xếp quanh tọa độ boss, chờ chủ giai đoạn tới để mời đội.
    const active = party.members.filter(m => !m.dropped && m.name !== stage.owner);
    const idx = active.findIndex(m => m.name === member.name);
    const slots = computeFormationPositions(bp, Math.max(1, active.length), SATTHU_PARTY_LIMITS.formationSpacing);
    const slot = isStageOwner ? bp : (slots[idx >= 0 ? idx : 0] ?? bp);
    const me = peer.me();
    if (me && isoDistance(me.x, me.y, slot.x, slot.y) > 40) {
      this.move(peer, member, slot.x, slot.y, now);
    }

    const ownerPeer = this.peers.get(stage.owner);
    if (ownerPeer && ownerPeer.mapId === bp.mapId) {
      party.phase = 'TEAMING';
      party.phaseAt = now;
      party.teamedWaitAt = now;
    } else if (now - party.phaseAt > 45_000) {
      this.advanceOrAbort(party, now);
    }
  }

  private stepTeaming(party: HuntParty, peer: SatThuBotPeer, member: HuntMember, now: number): void {
    const stage = party.queue[party.stage];
    if (!stage) { this.closeParty(party, 'DONE', now); return; }
    const bp = bossWorldPos(stage.bossId);
    if (!bp) { this.advanceOrAbort(party, now); return; }

    if (peer.mapId !== bp.mapId) {
      this.stepTravel(party, peer, member, now);
      return;
    }
    this.tryAssistOwner(party, stage, peer, member, now);
    if (member.name !== stage.owner) return;

    const team = peer.teamState();
    const inTeamNames = new Set(team?.members.map(m => m.name) ?? []);
    const pendingHelpers = party.members.filter(m => !m.dropped && m.name !== stage.owner && !inTeamNames.has(m.name));
    if (pendingHelpers.length > 0 && now - member.lastActionAt >= SATTHU_PARTY_LIMITS.actionGapMs) {
      for (const h of pendingHelpers) {
        const hp = this.peers.get(h.name);
        if (hp && hp.mapId === bp.mapId && (hp.me()?.hp ?? 0) > 0) {
          member.lastActionAt = now;
          peer.teamInvite(h.name);
          break;
        }
      }
    }
    const joined = (team?.members.length ?? 1) >= 2;
    if (joined || now - party.teamedWaitAt >= 8000) {
      party.phase = 'FIGHT';
      party.phaseAt = now;
    }
  }

  private stepFight(party: HuntParty, peer: SatThuBotPeer, member: HuntMember, now: number): boolean {
    const stage = party.queue[party.stage];
    if (!stage) { this.closeParty(party, 'DONE', now); return false; }

    const ownerPeer = this.peers.get(stage.owner);
    const ownerTarget = ownerPeer?.activityState()?.me.satThu.targetBossId ?? null;
    if (ownerPeer && ownerTarget !== stage.bossId) {
      // Boss của giai đoạn đã bị hạ hoặc bị hủy -> chuyển sang giai đoạn tiếp theo trong hàng đợi.
      this.advanceOrAbort(party, now);
      return false;
    }

    const me = peer.me();
    const isDead = !me || me.hp <= 0;
    if (isDead) {
      if (!member.wasDead) {
        member.wasDead = true;
        member.deaths++;
        member.deadSince = now;
        member.notifiedDown = false;
      }
      if (member.name === stage.owner) {
        if (member.deaths > SATTHU_PARTY_LIMITS.ownerMaxDeaths) {
          this.say(peer, member, 'khó quá, tôi hủy nhiệm vụ đây, cảm ơn ae', now);
          peer.activityAction({ op: 'satthuCancel' });
          this.abandonSatThuForGrind(peer, now, 'satthu_too_hard', undefined, true);
          this.advanceOrAbort(party, now);
          return false;
        }
        if (now - member.deadSince > SATTHU_PARTY_LIMITS.ownerWaitReviveMs) {
          this.advanceOrAbort(party, now);
          return false;
        }
      } else {
        if (member.deaths > SATTHU_PARTY_LIMITS.helperMaxDeaths) {
          this.say(peer, member, 'tôi chịu, các bạn đánh tiếp nhé', now);
          this.dropMember(party, member, peer, now);
          return false;
        }
        if (ownerPeer && !member.notifiedDown) {
          member.notifiedDown = true;
          const om = party.members.find(m => m.name === stage.owner);
          if (om) this.say(ownerPeer, om, `${member.name} ngã rồi, đợi chút`, now);
        }
        if (now - member.deadSince > SATTHU_PARTY_LIMITS.helperWaitReviveMs) {
          this.dropMember(party, member, peer, now);
          return false;
        }
      }
      return true;
    }

    // Đã hồi sinh và còn sống: nếu bị đẩy về thành hoặc rớt đội thì quay lại map boss & nhận đội lại.
    member.wasDead = false;
    const bp = bossWorldPos(stage.bossId);
    if (bp && peer.mapId !== bp.mapId) {
      if (now - member.lastActionAt >= SATTHU_PARTY_LIMITS.actionGapMs) {
        member.lastActionAt = now;
        const ownTarget = peer.activityState()?.me.satThu.targetBossId ?? null;
        if (member.name === stage.owner || ownTarget === stage.bossId) {
          peer.activityAction({ op: 'satthuTeleport' });
        } else {
          peer.teleport(bp.mapId);
        }
      }
      return true;
    }

    this.tryAssistOwner(party, stage, peer, member, now);

    if (member.name === stage.owner && bp) {
      // Mời lại đồng đội vừa hồi sinh quay về map boss.
      const inTeam = new Set(peer.teamState()?.members.map(m => m.name) ?? []);
      if (now - member.lastActionAt >= SATTHU_PARTY_LIMITS.actionGapMs) {
        for (const h of party.members) {
          if (h.dropped || h.name === stage.owner || inTeam.has(h.name)) continue;
          const hp = this.peers.get(h.name);
          if (hp && hp.mapId === bp.mapId && (hp.me()?.hp ?? 0) > 0) {
            member.lastActionAt = now;
            peer.teamInvite(h.name);
            break;
          }
        }
      }
    }

    return false;
  }

  /** Gửi `satthuAssist` nếu helper chưa có nhiệm vụ riêng và đang đứng cùng bản đồ trong tầm nghe với chủ giai đoạn. */
  private tryAssistOwner(party: HuntParty, stage: HuntQueueStage, peer: SatThuBotPeer, member: HuntMember, now: number): boolean {
    if (member.name === stage.owner || party.assistSent.has(peer.name)) return false;
    if (peer.activityState()?.me.satThu.targetBossId) return false;
    if (now - member.lastActionAt < SATTHU_PARTY_LIMITS.actionGapMs) return false;
    const ownerPeer = this.peers.get(stage.owner);
    const op = ownerPeer?.me();
    const me = peer.me();
    if (!ownerPeer || !op || !me || ownerPeer.mapId !== peer.mapId || isoDistance(me.x, me.y, op.x, op.y) > SAY.range) {
      return false;
    }
    party.assistSent.add(peer.name);
    member.lastActionAt = now;
    peer.activityAction({ op: 'satthuAssist', owner: stage.owner });
    return true;
  }

  private dropMember(party: HuntParty, member: HuntMember, peer: SatThuBotPeer, now: number): void {
    member.dropped = true;
    this.botPartyId.delete(member.name);
    if (peer.me()?.team) peer.teamLeave();
    // Bỏ nhiệm vụ riêng của bot rời cuộc khỏi các giai đoạn sau trong hàng đợi (không hủy quest trên server).
    party.queue = party.queue.filter((q, idx) => idx <= party.stage || q.owner !== member.name);
    if (this.activeMemberCount(party) < 2) {
      const stage = party.queue[party.stage];
      const ownerPeer = stage ? this.peers.get(stage.owner) : undefined;
      const om = stage ? party.members.find(m => m.name === stage.owner) : undefined;
      if (ownerPeer && om) this.say(ownerPeer, om, 'ít người quá, tôi hủy nhé, cảm ơn ae', now);
      if (stage && ownerPeer && ownerPeer.activityState()?.me.satThu.targetBossId === stage.bossId) {
        ownerPeer.activityAction({ op: 'satthuCancel' });
        this.abandonSatThuForGrind(ownerPeer, now, 'satthu_too_few_members', undefined, true);
      }
      this.advanceOrAbort(party, now);
    }
  }

  private activeMemberCount(party: HuntParty): number {
    return party.members.filter(m => !m.dropped).length;
  }

  private advanceOrAbort(party: HuntParty, now: number): void {
    while (party.stage + 1 < party.queue.length) {
      party.stage++;
      const nextStage = party.queue[party.stage]!;
      const nextMember = party.members.find(m => m.name === nextStage.owner && !m.dropped);
      const nextPeer = nextMember ? this.peers.get(nextStage.owner) : undefined;
      if (!nextMember || !nextPeer || nextPeer.activityState()?.me.satThu.targetBossId !== nextStage.bossId) continue;
      for (const m of party.members) {
        m.deaths = 0;
        m.wasDead = false;
        m.deadSince = 0;
        m.notifiedDown = false;
      }
      party.assistSent.clear();
      const bp = bossWorldPos(nextStage.bossId);
      this.say(nextPeer, nextMember, `tới lượt tôi rồi ae, qua ${bp?.mapName ?? 'map boss'} nhé`, now);
      party.phase = 'TRAVEL';
      party.phaseAt = now;
      return;
    }
    this.closeParty(party, 'DONE', now);
  }

  private closeParty(party: HuntParty, phase: 'DONE' | 'ABORT', now: number): void {
    party.phase = phase;
    party.phaseAt = now;
    for (const m of party.members) {
      const peer = this.peers.get(m.name);
      if (peer) {
        if (phase === 'DONE' && !m.dropped && m.role === 'owner') {
          this.say(peer, m, pickRand(DONE_REPLIES, peer.rand), now);
        }
        if (peer.me()?.team) peer.teamLeave();
      }
      this.botPartyId.delete(m.name);
    }
    this.parties.delete(party.id);
  }
}
