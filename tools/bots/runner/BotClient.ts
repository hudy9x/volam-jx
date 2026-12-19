import { Client, type Room } from '@colyseus/sdk';
import {
  applyMapRegistry, applyInventoryDelta, attr1, canAttack, combatPairRules, combatRulesAt, BOT_TRADE_RULES, C2S, FACTIONS, JX_TICK_MS, MAPS, MAP_ROOM, S2C, TOWN_MAP_ID, TOWN_PORTAL_ID, castRange, equipError, getDaTauNpcRawPos, getSatThuNpcRawPos, getSmithNpcRawPos, getSkill, isBotSingleSkillGrind, isBotSupportAttack, isCastable, isMelee, isPldBoatMap, isTkBattleMap, isVuotAiMap, itemDef, normalizeAuto, resolveBotFactionProfile, seriesOf, skillCategory, skillResourceCost, canPaySkillCost,
  tuningOf, weaponOk, weaponTypeOf, autoAuraSkill, autoBuffSkills, isoDistance,
  type ActivityStateMsg, type AutoSettings, type AutoActor, type AutoDrop, type AutoHost, type BotBehavior, type BotLogin, type BotProfileDecision, type BotScenario, type Camp, type CharacterAuto, type InventoryDeltaMsg, type InventoryMsg, type Item,
  type SkillDef, type SkillsMsg, type StallClosedMsg, type StallDetailMsg, type StashMsg, type StatsMsg, type TkStateMsg, type TkTier, type TkTierSummary, type TransferMsg, type TeamMsg, type MapMarker,
} from '@vltk/shared';
import { TeamInviter, type TeamCandidate } from './TeamInviter.js';
import { LootAnnouncer } from './LootAnnouncer.js';
import { BotProgression } from './BotProgression.js';
import { BotStallMarket, isStallSellerBot } from './BotStallMarket.js';
import { BotStashManager } from './BotStash.js';
import { BotMailRelay } from './BotMailRelay.js';
import { BotLifecycle } from './BotLifecycle.js';
import { BotNeeds, NEEDS_STATS } from './BotNeeds.js';
import { SATTHU_PARTY_LIMITS, type SatThuBotPeer, type SatThuPartyCoordinator } from './SatThuParty.js';
import { between } from './rng.js';

/** Counters the runner prints (tools/bots/run.ts). Player-simulation only: server measurements are a separate tool. */
export interface RunStats {
  orders: number;
  dropped: number;
  deaths: number;
  rejoins: number;
  transfers: number;
  errors: number;
  lastError: string;
}

/** What a behavior does with its bot (behaviors.ts). */
export interface Behavior {
  readonly kind: BotBehavior;
  /** Entered a map (first join, transfer, rejoin). */
  onMap(now: number): void;
  update(now: number): void;
}

const BASIC_ATTACK = 1;
const REJOIN_MS: [number, number] = [3000, 8000];

/**
 * One simulated player: a real account (made by the bot dev API) in a real room through @colyseus/sdk, sending only the orders
 * a browser sends. It keeps what the server tells the owner (skills, bag, money, stats) and the room state, lays out a skill bar
 * like a first-time player (best attacks on the left hand and keys, bùa lợi / bùa hại after them, a hào quang on the right
 * hand) and offers all that to its behavior — the grinding one runs the client's AutoPlay on it (AutoHost).
 */
export class BotClient {
  room: Room | null = null;
  mapId: number;
  behavior!: Behavior;
  online = false;
  stopped = false;
  nextTick = 0;
  levels: Record<number, number> = {};
  bonus: Record<number, number> = {};
  bag: (Item | null)[] = [];
  stash: (Item | null)[] = [];
  equip: Partial<Record<string, Item>> = {};
  money = 0;
  knb = 0;
  stats: StatsMsg | null = null;
  tkState: TkStateMsg | null = null;
  invVersion = 0;
  tkStateVersion = 0;
  /** Skill bar: left hand + keys 1–9 (skill ids); the hào quang held by the hand slot. */
  left = BASIC_ATTACK;
  keys: (number | null)[] = Array(9).fill(null);
  aura = -1;
  private autoAura: number | null = null;
  private barMounted = false;
  private dismountAt = -Infinity;
  private mountAt = -Infinity;
  private mapEnforceAt = -Infinity;
  readonly host: AutoHost;

  private client: Client;
  private announcer: LootAnnouncer;
  private team: TeamMsg | null | undefined;
  private inviter: TeamInviter;
  private static nextWorldChatAt = 0;
  private cooldowns = new Map<number, number>();
  private sentAt: number[] = [];
  private queueAt = 0;
  private leaving = false;
  private transferring = false;
  private activityState: ActivityStateMsg | null = null;
  private mapMarkers: MapMarker[] = [];
  private actorCache: { at: number; list: AutoActor[] } = { at: -1, list: [] };
  private progression: BotProgression;
  private stallMarket: BotStallMarket;
  private stashManager: BotStashManager;
  private mailRelay: BotMailRelay;
  private lifecycle: BotLifecycle;
  /** Lớp nhu cầu: thiếu đồ gì, đi kiếm tiền hay đi chợ, giữ/bán món nào, đặt giá bao nhiêu (BotNeeds.ts). */
  readonly needs: BotNeeds | null;
  private breakTimer: NodeJS.Timeout | null = null;
  private autoSynced = false;
  private lastSyncedAutoRotate: boolean | null = null;
  private hotAutoOverride: Partial<AutoSettings> | null = null;
  private lastAutoRevision = 0;
  private scavenging = false;
  lastStallDetail: StallDetailMsg | null = null;
  stallDetailVersion = 0;
  satThuParty?: SatThuPartyCoordinator;
  private satThuPeerCache?: SatThuBotPeer;
  tkTier: TkTier | '' = '';
  sharedTkTiers?: () => readonly TkTierSummary[];
  /** Mốc thời gian bot tạm nghỉ mọi nhiệm vụ để luyện công (1 tiếng sau khi hủy nhiệm vụ quá khó / tìm đội quá 3 phút). */
  private questGrindUntil = 0;
  private wasAlive = false;

  isScavenging(): boolean { return this.scavenging; }

  constructor(readonly login: BotLogin, private sc: BotScenario, readonly rand: () => number, private run: RunStats) {
    this.announcer = new LootAnnouncer({
      chat: sc.activities.chat,
      sell: sc.activities.sell && !isStallSellerBot(login.username),
    });
    this.mapId = login.mapId;
    this.inviter = new TeamInviter(
      sc.activities.autoInviteTeam && sc.activities.autoAcceptTeam ? Math.floor(rand() * 6000) : 0,
    );
    this.client = new Client(sc.server);
    this.host = this.makeHost();
    this.progression = new BotProgression(this);
    const initNow = performance.now();
    const selfRef = this;
    // BOT_NEEDS=0: tắt lớp nhu cầu (quay về luật cũ: đếm số dòng, server định giá hộ) — để đo so sánh / tắt khẩn.
    this.needs = process.env.BOT_NEEDS === '0' ? null : new BotNeeds({
      get name() { return selfRef.name; },
      get equip() { return selfRef.equip; },
      get bag() { return selfRef.bag; },
      get money() { return selfRef.money; },
      get knb() { return selfRef.knb; },
      get levels() { return selfRef.levels; },
      get stats() { return selfRef.stats; },
      get rand() { return selfRef.rand; },
      me: () => selfRef.me(),
      profileDecision: () => selfRef.profileDecision(),
      charSeries: () => selfRef.host.charSeries?.() ?? -1,
      wearable: def => selfRef.host.wearable(def),
      grinding: () => selfRef.online && !selfRef.safe() && !selfRef.isStalling() && !selfRef.stallMarket.isShopping(),
      isBossHunting: () => selfRef.isBossHunting(),
    });
    this.stallMarket = new BotStallMarket({
      get name() { return selfRef.name; },
      get mapId() { return selfRef.mapId; },
      get bag() { return selfRef.bag; },
      get stash() { return selfRef.stash; },
      get equip() { return selfRef.equip; },
      get money() { return selfRef.money; },
      get knb() { return selfRef.knb; },
      get needs() { return selfRef.needs; },
      get levels() { return selfRef.levels; },
      get stats() { return selfRef.stats; },
      get rand() { return selfRef.rand; },
      get scenario() { return selfRef.sc; },
      get lastStallDetail() { return selfRef.lastStallDetail; },
      get stallDetailVersion() { return selfRef.stallDetailVersion; },
      get online() { return selfRef.online; },
      get stopped() { return selfRef.stopped; },
      safe: () => selfRef.safe(),
      me: () => selfRef.me(),
      actors: () => selfRef.actors(),
      sessionId: () => selfRef.sessionId(),
      wearable: def => selfRef.host.wearable(def),
      send: (type, msg) => selfRef.send(type, msg),
      onStallPurchase: () => { selfRef.lifecycle.onStallPurchased(performance.now()); },
    }, initNow);
    this.mailRelay = new BotMailRelay({
      get name() { return selfRef.name; },
      get bag() { return selfRef.bag; },
      get scenario() { return selfRef.sc; },
      get autoSettings() { return selfRef.autoSettings; },
      isSelling: () => selfRef.isStalling(),
      isSafe: () => selfRef.safe(),
      closeStall: () => selfRef.send(C2S.stallClose, {}),
      triggerSellSoon: () => selfRef.stallMarket.triggerSellSoon(),
      send: (type, msg) => selfRef.send(type, msg),
    });
    this.stashManager = new BotStashManager({
      safe: () => selfRef.safe(),
      alive: () => (selfRef.me()?.hp ?? 0) > 0,
      isStalling: () => selfRef.isStalling(),
      bag: () => selfRef.bag,
      stash: () => selfRef.stash,
      stallEnabled: () => Boolean(selfRef.sc.activities.sell || isStallSellerBot(selfRef.login.username)),
      activeDaTauItemId: () => {
        const q = selfRef.activityState?.me.daTau.active;
        return q?.kind === 'item' ? (q.itemId ?? null) : null;
      },
      shouldKeepForEquip: item => Boolean(selfRef.needs?.keepForSelf(item)),
      sendBagToStash: from => selfRef.send(C2S.bagToStash, { from }),
    });
    this.lifecycle = new BotLifecycle({
      get scenario() { return selfRef.sc; },
      get rand() { return selfRef.rand; },
      get online() { return selfRef.online; },
      get stopped() { return selfRef.stopped; },
      isStalling: () => selfRef.isStalling(),
      send: (type, msg) => selfRef.send(type, msg),
      takeBreak: ms => selfRef.takeBreak(ms),
      getWorldChatAt: () => BotClient.nextWorldChatAt,
      setWorldChatAt: nextAt => { BotClient.nextWorldChatAt = nextAt; },
    }, initNow);
  }

  get scenario(): BotScenario {
    return this.sc;
  }

  sessionId(): string {
    return this.room?.sessionId ?? '';
  }

  isStalling(): boolean {
    return Boolean(this.me()?.stallTitle) || this.stallMarket.isBusy();
  }

  updateStallMarket(now: number): boolean {
    this.mailRelay.tick(now);
    return this.stallMarket.update(now);
  }

  get currentActivityState(): ActivityStateMsg | null {
    return this.activityState;
  }

  /** Đánh giá nhu cầu (30–60 giây/lần, không gửi lệnh). */
  updateNeeds(now: number): void {
    this.needs?.update(now);
  }

  updateProgression(now: number): boolean {
    this.stashManager.update(now);
    return this.progression.update(now);
  }

  isBossHunting(): boolean {
    return Boolean(this.activityState?.me.satThu?.targetBossId)
      || Boolean(this.satThuParty?.isInParty(this.name))
      || (!this.isInQuestGrindBreak() && Boolean(this.sc.auto.autoSatThu));
  }

  get autoSettings(): AutoSettings {
    const level = this.stats?.progress.level ?? this.me()?.level ?? 1;
    const base = { ...(this.hotAutoOverride ? { ...this.sc.auto, ...this.hotAutoOverride } : this.sc.auto), ...this.needs?.autoOverride() };
    const inGrindBreak = this.isInQuestGrindBreak();
    const me = this.me();
    const hasLuckInBag = this.bag.some(it => it?.def === 'guihuajiu' || it?.def === 'tianshanyulu');
    const huntingSatThu = this.isBossHunting();
    const savingBook90 = Boolean(
      me?.faction
      && level >= 80
      && Object.keys(this.levels).length > 0
      && !this.hasLearnedTier90(me.faction),
    );
    const wantLuckElixir = Boolean(base.autoLuckElixir)
      || (huntingSatThu && (hasLuckInBag || this.money >= 25_000))
      || (this.sc.activities.grind && !this.isScavenging() && !savingBook90 && level >= 50 && (hasLuckInBag || this.money >= 50_000));
    return {
      ...base,
      autoRotate: base.autoRotate && this.autoRotateAllowed(),
      autoBuff: base.autoBuff && this.login.autoBuff !== false,
      autoLuckElixir: wantLuckElixir,
      // Giai đoạn tân thủ (cấp 1–29) tập trung luyện công và ghép tổ đội lên cấp nhanh; từ cấp 30 mới chạy Dã Tẩu.
      autoDaTau: !inGrindBreak && !!base.autoDaTau && level >= 30,
      autoLongNgu: !inGrindBreak && !!base.autoLongNgu && level >= 20,
      autoSatThu: !inGrindBreak && !!base.autoSatThu,
      autoVuotAi: !inGrindBreak && !!base.autoVuotAi,
    };
  }

  private hasLearnedTier90(faction: string): boolean {
    return this.progression.hasLearnedTier90(faction);
  }

  enterQuestGrindBreak(now = performance.now(), durationMs = SATTHU_PARTY_LIMITS.grindBreakMs): void {
    this.questGrindUntil = Math.max(this.questGrindUntil, now + durationMs);
  }

  isInQuestGrindBreak(now = performance.now()): boolean {
    return now < this.questGrindUntil;
  }

  profileDecision(): BotProfileDecision | null {
    const me = this.me();
    const level = this.stats?.progress.level ?? me?.level ?? 1;
    return resolveBotFactionProfile({
      faction: me?.faction,
      level,
      botName: this.name,
      levels: this.levels,
      weaponType: this.weapon(),
    });
  }

  private autoRotateAllowed(): boolean {
    const prof = this.profileDecision();
    if (!prof) return !this.isSingleSkillGrind();
    if (!prof.autoRotate) return false;
    const faction = this.me()?.faction;
    if (faction === 'tianren' && prof.mainSkills.length === 0) {
      return !this.isSingleSkillGrind();
    }
    return true;
  }

  private isSingleSkillGrind(): boolean {
    return isBotSingleSkillGrind(this.me()?.faction, this.levels, this.weapon());
  }

  private orderedFactionAttacks(learned: SkillDef[]): SkillDef[] {
    const attacks = learned.filter(s => s.pack !== 'common' && !s.aura && skillCategory(s) === 'attack');
    const prof = this.profileDecision();

    const picked: SkillDef[] = [];
    const seen = new Set<number>();
    const push = (s: SkillDef | undefined) => {
      if (s && !seen.has(s.id)) {
        seen.add(s.id);
        picked.push(s);
      }
    };

    if (prof?.mainSkills.length) {
      for (const id of prof.mainSkills) {
        push(attacks.find(s => s.id === id));
      }
    }
    for (const s of attacks) {
      if (!isBotSupportAttack(s.id)) push(s);
    }
    for (const s of attacks) {
      push(s);
    }
    return picked;
  }

  private primaryAttackFrom(learned: SkillDef[]): SkillDef | undefined {
    return this.orderedFactionAttacks(learned)[0];
  }

  private isTeamUpLeader(): boolean {
    let hash = 0;
    for (let i = 0; i < this.name.length; i++) hash = (hash * 31 + this.name.charCodeAt(i)) | 0;
    return Math.abs(hash) % 4 === 0;
  }

  get name(): string { return this.login.username; }

  // ======================= connection =======================

  async connect(): Promise<void> {
    if (this.stopped) { this.transferring = false; return; }
    if (this.breakTimer) { clearTimeout(this.breakTimer); this.breakTimer = null; }
    if (!this.transferring) this.stallMarket.reset();
    try {
      const endpoint = this.sc.server.replace(/^ws/, 'http').replace(/\/$/, '');
      const registry = await fetch(`${endpoint}/api/maps`); if (!registry.ok) throw Error('Không tải được danh sách map.');
      applyMapRegistry(await registry.json());
      const enter = await fetch(`${endpoint}/api/enter-map`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.login.token}` }, body: JSON.stringify({ charId: this.login.charId }) });
      if (!enter.ok) throw Error('Không xác định được map vào game.');
      const entered = await enter.json() as { mapId: number; tkTier?: TkTier };
      this.mapId = entered.mapId;
      this.tkTier = entered.tkTier ?? '';
      this.wasAlive = false;
      const room = await this.client.joinOrCreate(MAP_ROOM, { mapId: this.mapId, tkTier: this.tkTier, token: this.login.token, charId: this.login.charId, noFx: true });
      if (this.stopped) { this.transferring = false; await room.leave(true); return; }
      this.wire(room);
    } catch (e) {
      this.transferring = false;
      this.stallMarket.reset();
      this.stashManager.reset();
      this.fail(e);
      this.scheduleRejoin();
    }
  }

  async stop(): Promise<void> {
    this.stopped = true;
    this.leaving = true;
    this.scavenging = false;
    this.satThuParty?.onBotLeave(this.name);
    if (this.breakTimer) { clearTimeout(this.breakTimer); this.breakTimer = null; }
    this.stallMarket.reset();
    this.stashManager.reset();
    this.room?.send(C2S.autoConfig, { enabled: false, settings: this.autoSettings });
    try { await this.room?.leave(true); } catch { /* already gone */ }
    this.online = false;
  }

  async takeBreak(durationMs: number): Promise<void> {
    if (this.stopped) return;
    this.leaving = true;
    this.online = false;
    this.satThuParty?.onBotLeave(this.name);
    this.stallMarket.reset();
    this.stashManager.reset();
    try { await this.room?.leave(true); } catch { /* gone */ }
    this.room = null;
    this.mapMarkers = [];
    if (this.breakTimer) clearTimeout(this.breakTimer);
    this.breakTimer = setTimeout(() => {
      this.breakTimer = null;
      if (!this.stopped) {
        this.run.rejoins++;
        void this.connect();
      }
    }, Math.max(1000, durationMs));
  }

  private wire(room: Room): void {
    this.room = room;
    this.aura = -1;
    this.autoAura = null;
    this.leaving = false;
    this.online = true;
    this.actorCache.at = -1;
    this.team = undefined;
    this.inviter.reset();
    this.lastStallDetail = null;
    this.autoSynced = false;
    this.lastSyncedAutoRotate = null;
    if (this.transferring) {
      this.transferring = false;
      this.stallMarket.onMapChanged(this.mapId);
    } else {
      this.stallMarket.reset();
    }
    this.stashManager.reset();
    room.onMessage(S2C.autoConfig, (msg: CharacterAuto) => {
      if (!this.autoSynced) {
        this.autoSynced = true;
        this.lastAutoRevision = msg?.revision ?? 0;
        const settings = this.autoSettings;
        this.lastSyncedAutoRotate = settings.autoRotate;
        room.send(C2S.autoConfig, { enabled: this.sc.activities.grind, settings });
        return;
      }
      if (msg && typeof msg.revision === 'number' && msg.revision > this.lastAutoRevision) {
        this.lastAutoRevision = msg.revision;
        const norm = normalizeAuto(msg.settings);
        this.hotAutoOverride = {
          autoUseAppraisalFilter: norm.autoUseAppraisalFilter,
          autoAppraisalFilter: norm.autoAppraisalFilter,
          autoScavenge: norm.autoScavenge,
          autoScavengeMinMoney: norm.autoScavengeMinMoney,
          autoScavengeTargetMoney: norm.autoScavengeTargetMoney,
        };
      }
    });
    room.onMessage(S2C.tradePost, () => {});
    room.onMessage(S2C.inventory, (msg: InventoryMsg) => {
      this.bag = msg.bag; this.equip = msg.equip; this.money = msg.money;
      if (typeof msg.knb === 'number') this.knb = msg.knb;
      this.invVersion++;
      this.layoutBar();
      if (msg.pickedUp) this.announcer.pickedUp(msg.pickedUp);
    });
    room.onMessage(S2C.inventoryDelta, (msg: InventoryDeltaMsg) => {
      const next = applyInventoryDelta({ bag: this.bag, equip: this.equip, money: this.money, knb: this.knb }, msg);
      this.bag = next.bag; this.money = next.money;
      if (typeof next.knb === 'number') this.knb = next.knb;
      this.invVersion++;
      this.layoutBar();
      if (next.pickedUp) this.announcer.pickedUp(next.pickedUp);
    });
    room.onMessage(S2C.stash, (msg: StashMsg) => { this.stash = msg.stash; });
    room.onMessage(S2C.skills, (msg: SkillsMsg) => { this.levels = msg.levels; this.bonus = msg.bonus ?? {}; this.layoutBar(); });
    room.onMessage(S2C.stats, (msg: StatsMsg) => { this.stats = msg; });
    room.onMessage(S2C.tkState, (msg: TkStateMsg) => { this.tkState = msg; this.tkStateVersion++; });
    room.onMessage(S2C.activityState, (msg: ActivityStateMsg) => { this.activityState = msg; });
    room.onStateChange(() => {
      const me = this.me();
      if (!me) return;
      if (this.wasAlive && me.hp <= 0) this.run.deaths++;
      this.wasAlive = me.hp > 0;
    });
    room.onMessage(S2C.fx, () => {});
    room.onMessage(S2C.transfer, (msg: TransferMsg) => void this.transfer(msg.mapId, msg.tkTier));
    room.onMessage(S2C.teamInvite, (msg: { from: string }) => {
      const partyAccept = typeof msg?.from === 'string' && !!this.satThuParty?.shouldAcceptTeamInvite(this.name, msg.from);
      const canAccept = partyAccept || this.sc.activities.autoTeamUp || this.sc.activities.autoAcceptTeam;
      if (this.online && !this.stopped && (partyAccept || this.sc.activities.grind) && canAccept && !this.isStalling() && !this.me()?.team && typeof msg?.from === 'string') {
        this.send(C2S.team, { op: 'accept', name: msg.from });
      }
    });
    room.onMessage(S2C.team, (msg: TeamMsg | null) => {
      const wasOut = !this.team;
      this.team = msg;
      if (wasOut && msg) this.lifecycle.onTeamJoined(performance.now());
    });
    room.onMessage(S2C.stallDetail, (msg: StallDetailMsg) => {
      this.lastStallDetail = msg;
      this.stallDetailVersion++;
    });
    room.onMessage(S2C.stallClosed, (msg: StallClosedMsg) => {
      if (this.lastStallDetail?.charId === msg.charId) this.lastStallDetail = null;
    });
    room.onMessage(S2C.mapMarkers, (markers: MapMarker[]) => { this.mapMarkers = markers; });
    room.onMessage(S2C.mailInbox, (msg: import('@vltk/shared').MailInboxMsg) => this.mailRelay.onInbox(msg));
    room.onMessage(S2C.mailResult, (msg: import('@vltk/shared').MailResultMsg) => this.mailRelay.onResult(msg));
    for (const type of [S2C.notice, S2C.chat, S2C.said, S2C.chatReacts, S2C.chatOlder, S2C.log, S2C.online]) {
      room.onMessage(type, () => undefined);
    }
    room.onLeave(() => {
      this.online = false;
      if (this.leaving || this.stopped) return;
      this.stallMarket.reset();
      this.run.errors++;
      this.run.lastError = `${this.name}: mất kết nối`;
      this.scheduleRejoin();
    });
    room.onError((code, message) => this.fail(new Error(`${code} ${message ?? ''}`)));
    const now = performance.now();
    this.lifecycle.onConnected(now);
    this.behavior.onMap(now);
  }

  private async transfer(mapId: number, tkTier?: TkTier): Promise<void> {
    this.run.transfers++;
    this.leaving = true;
    this.transferring = true;
    this.online = false;
    try { await this.room?.leave(true); } catch { /* gone */ }
    this.room = null;
    this.mapMarkers = [];
    this.mapId = mapId;
    this.tkTier = tkTier ?? '';
    await this.connect();
  }

  private scheduleRejoin(): void {
    if (this.stopped || !this.sc.reconnect) return;
    setTimeout(() => { this.run.rejoins++; void this.connect(); }, between(this.rand, ...REJOIN_MS));
  }

  updateSocial(now: number): void {
    if (!this.online || this.stopped) return;
    this.enforceScenarioMaps(now);
    if (this.lifecycle.update(now)) return;
    this.updateTeam(now);
    if (now < BotClient.nextWorldChatAt) return;
    while (this.sentAt.length && now - this.sentAt[0] > 1000) this.sentAt.shift();
    if (this.sentAt.length >= this.sc.human.maxOrdersPerSec) return;
    const message = this.announcer.next(now, this.bag);
    if (message) {
      const item = this.announcer.lastItem;
      // Bot tự định giá trong tool (formulas/pricing); server chỉ kiểm giá hợp lệ, không tính hộ.
      const posting = !!item && this.sc.activities.sell && !isStallSellerBot(this.name);
      const needs = this.needs;
      const quote = posting && needs && !needs.keepForSelf(item!) ? needs.sellPrice(item!) : null;
      if (item && quote) { this.send(C2S.tradePost, { uid: item.uid, currency: quote.currency, price: quote.price, text: message }); NEEDS_STATS.tradePosts++; }
      else if (item && posting && !needs) this.send(C2S.tradePost, { uid: item.uid, currency: 'money', price: 0, text: message, autoPrice: true });
      else this.send(C2S.chat, { text: message });
      BotClient.nextWorldChatAt = now + BOT_TRADE_RULES.fleetGapMs;
    }
  }

  private enforceScenarioMaps(now: number): void {
    const maps = this.sc.maps;
    if (!maps?.length || this.sc.activities.tongkim || (this.sc.behaviors.tongkim ?? 0) > 0) return;
    if (maps.includes(this.mapId) || this.isStalling() || this.satThuParty?.isInParty(this.name)) return;
    if (isVuotAiMap(this.mapId) || isPldBoatMap(this.mapId) || isTkBattleMap(this.mapId)) return;
    if (now - this.mapEnforceAt < 10_000) return;
    const allSafe = maps.every(id => !!MAPS[id]?.safe);
    if (allSafe) {
      this.mapEnforceAt = now;
      this.send(C2S.teleport, { mapId: maps[0] });
      return;
    }
    if (!MAPS[this.mapId]?.safe) {
      this.mapEnforceAt = now;
      this.send(C2S.train, { quiet: true, returnPrevious: false });
    }
  }

  private updateTeam(now: number): void {
    if (!this.sc.activities.grind || !this.room || this.isStalling() || this.isScavenging()) return;
    if (this.satThuParty?.isInParty(this.name)) return;
    const self = this.me();
    if (!self) return;
    const canInvite = this.sc.activities.autoInviteTeam
      || (this.sc.activities.autoTeamUp && (this.team?.leader === self.name || (!self.team && this.isTeamUpLeader())));
    if (!canInvite) return;
    const candidates: TeamCandidate[] = [];
    (this.room.state as any)?.actors?.forEach((a: any, id: string) => {
      if (a.kind === 'player') candidates.push({ id, kind: a.kind, name: a.name, hp: a.hp, team: a.team, x: a.x, y: a.y });
    });
    const target = this.inviter.next(now, { id: this.room.sessionId, kind: self.kind, name: self.name,
      hp: self.hp, team: self.team, x: self.x, y: self.y }, candidates, this.team);
    if (target) this.send(C2S.team, { op: 'invite', name: target });
  }

  private fail(e: unknown): void {
    this.run.errors++;
    this.run.lastError = `${this.name}: ${(e as Error)?.message ?? e}`;
  }

  // ======================= orders =======================

  /**
   * Send an order like a hand would: at most maxOrdersPerSec (the rest dropped), each after a random reaction delay, in order.
   * The setup orders on joining (hào quang) go through here too.
   */
  send(type: string, msg: unknown): void {
    const room = this.room;
    if (!room || !this.online) return;
    const now = performance.now();
    while (this.sentAt.length && now - this.sentAt[0] > 1000) this.sentAt.shift();
    if (this.sentAt.length >= this.sc.human.maxOrdersPerSec) { this.run.dropped++; return; }
    this.sentAt.push(now);
    this.run.orders++;
    const at = Math.max(this.queueAt, now + between(this.rand, ...this.sc.human.reactionMs));
    this.queueAt = at;
    setTimeout(() => { if (this.room === room && this.online) room.send(type, msg); }, at - now);
  }

  /** The own actor in the room state (Actor schema). */
  me(): any {
    return (this.room?.state as any)?.actors?.get(this.room!.sessionId);
  }

  safe(): boolean { const map = MAPS[this.mapId], me = this.me(); return !!map && (me ? combatRulesAt(map, me).safe : map.safe); }

  /** Dead for at least `after` ms: revive (in town when on another map — the server moves us). */
  private diedAt = 0;
  reviveIfDead(now: number, after = 3000): boolean {
    const me = this.me();
    if (!me) return true;
    if (me.hp > 0) { this.diedAt = 0; return false; }
    if (!this.diedAt) this.diedAt = now;
    if (now - this.diedAt > after) { this.diedAt = now + 5000; this.send(C2S.respawn, {}); }
    return true;
  }

  // ======================= skills =======================

  /** Keep travelling mounted, but wait for the server to dismount before using an on-foot skill. */
  prepareCombat(now: number): boolean {
    const me = this.me();
    if (!me?.mounted || me.hp <= 0 || this.host.safe()) return false;
    const allow120 = this.autoSettings.autoSkill120 !== false;
    const learned = this.learnedDefs().filter(s => allow120 || s.reqLevel !== 120);
    const preferred = this.primaryAttackFrom(learned);
    const nearEnemy = this.actors().some(a => !a.isSelf && a.state.hp > 0
      && (a.state.kind === 'monster' || (!!me.battleCamp && !!a.state.battleCamp && a.state.battleCamp !== me.battleCamp))
      && isoDistance(me.x, me.y, a.x, a.y) <= 600);
    const upkeep = this.autoSettings.autoBuff && (autoBuffSkills(learned.map(s => s.id))
      .some(id => getSkill(id)?.noHorse && ![...(me.states ?? [])].includes(id))
      || !!getSkill(autoAuraSkill(learned.map(s => s.id), () => true))?.noHorse);
    if (!(preferred?.noHorse && nearEnemy) && !upkeep) return false;
    if (now - this.dismountAt >= 1000) {
      this.dismountAt = now;
      this.send(C2S.mount, { on: false });
    }
    return true;
  }

  /** Kiểm tra bot có ưu tiên đánh trên ngựa hay không (chiêu chính hợp vũ khí không gắn noHorse và không cần buff dưới đất). */
  prefersMountedCombat(): boolean {
    const me = this.me();
    if (this.autoSettings.autoMount === false || !me?.horse || me.hp <= 0) return false;
    const allow120 = this.autoSettings.autoSkill120 !== false;
    const learned = this.learnedDefs().filter(s => allow120 || s.reqLevel !== 120);
    const preferred = this.primaryAttackFrom(learned);
    if (!preferred || preferred.noHorse) return false;
    const upkeep = this.autoSettings.autoBuff && (autoBuffSkills(learned.map(s => s.id))
      .some(id => getSkill(id)?.noHorse && ![...(me.states ?? [])].includes(id))
      || !!getSkill(autoAuraSkill(learned.map(s => s.id), () => true))?.noHorse);
    return !upkeep;
  }

  /** Gửi lệnh lên ngựa có giãn nhịp >= 1000 ms (tránh spam C2S.mount hoặc lên/xuống liên tục). */
  requestMount(now = performance.now()): boolean {
    const me = this.me();
    if (!me || me.hp <= 0 || !me.horse || me.mounted || this.autoSettings.autoMount === false) return false;
    if (now - this.mountAt < 1000 || now - this.dismountAt < 1000) return false;
    this.mountAt = now;
    this.send(C2S.mount, { on: true });
    return true;
  }

  /** Weapon-compatible learned skills, including those that require dismounting. */
  private learnedDefs(): SkillDef[] {
    const wt = this.weapon();
    return Object.keys(this.levels).map(Number).filter(id => this.levelOf(id) > 0).map(getSkill)
      .filter((s): s is SkillDef => !!s && isCastable(s) && weaponOk(s, wt))
      .sort((a, b) => (b.reqLevel ?? 0) - (a.reqLevel ?? 0)
        || (b.weapon === wt ? 1 : 0) - (a.weapon === wt ? 1 : 0)
        || this.levelOf(b.id) - this.levelOf(a.id));
  }

  levelOf(id: number): number {
    const base = this.levels[id] ?? (id === BASIC_ATTACK ? 1 : 0);
    return base > 0 ? base + (this.bonus[id] ?? 0) : base;
  }

  weapon(): number { return weaponTypeOf(itemDef(this.equip.weapon)); }

  usable(id: number): boolean {
    const s = getSkill(id);
    if (!s || this.levelOf(id) <= 0 || !weaponOk(s, this.weapon())) return false;
    return !(s.noHorse && this.me()?.mounted);
  }

  ready(id: number, now = performance.now()): boolean {
    const s = getSkill(id);
    if (!s || !this.usable(id) || now < (this.cooldowns.get(id) ?? 0)) return false;
    const me = this.me();
    return !!me && canPaySkillCost(skillResourceCost(s, Math.max(1, this.levelOf(id))), me);
  }

  /** Kiểm tra sẵn sàng dùng kỹ năng, bỏ qua điều kiện xuống ngựa (dùng trước khi gọi requestDismount). */
  readyIgnoreMount(id: number, now = performance.now()): boolean {
    const s = getSkill(id);
    if (!s || this.levelOf(id) <= 0 || !weaponOk(s, this.weapon()) || now < (this.cooldowns.get(id) ?? 0)) return false;
    const me = this.me();
    return !!me && canPaySkillCost(skillResourceCost(s, Math.max(1, this.levelOf(id))), me);
  }

  /** Gửi lệnh xuống ngựa có giãn nhịp 1000 ms khi cần dùng chiêu noHorse. */
  requestDismount(now = performance.now()): boolean {
    const me = this.me();
    if (!me?.mounted) return false;
    if (now - this.dismountAt >= 1000) {
      this.dismountAt = now;
      this.send(C2S.mount, { on: false });
    }
    return true;
  }

  range(id: number): number { const s = getSkill(id); return s ? castRange(s, Math.max(1, this.levelOf(id))) : 0; }

  /** Cast like a click: the client's cooldown guess starts (skillbar.startCooldown). */
  cast(skill: number, targetId: string | undefined, x: number, y: number, lock: boolean, reach?: number): void {
    const s = getSkill(skill);
    const level = Math.max(1, this.levelOf(skill));
    const minTime = s ? attr1(s, this.me()?.mounted ? 'skill_mintimepercastonhorse_v' : 'skill_mintimepercast_v', level) : 0;
    const ms = Math.max(s?.cooldown ?? 0, minTime) * JX_TICK_MS + (tuningOf(skill).cooldownMs ?? 0);
    if (ms > 0) this.cooldowns.set(skill, performance.now() + ms);
    this.send(C2S.cast, { skill, targetId, x: Math.round(x), y: Math.round(y), lock, reach });
  }

  /** Attack skills of the bar the bot can use now, strongest first (cấp >= 150 luôn ưu tiên skill 150). */
  attacks(): number[] {
    if (this.barMounted !== !!this.me()?.mounted) this.layoutBar();
    const allow120 = this.autoSettings.autoSkill120 !== false;
    const all = [...new Set([this.left, ...this.keys].filter((id): id is number => id !== null))]
      .filter(id => { const s = getSkill(id); return !!s && (allow120 || s.reqLevel !== 120) && skillCategory(s) === 'attack' && this.usable(id); });
    if ((this.me()?.level ?? 0) >= 150) {
      const tier150 = all.filter(id => (getSkill(id)?.reqLevel ?? 0) >= 150);
      if (tier150.length) return tier150;
    }
    return all;
  }

  /**
   * Bar of a first-time player (state/skillbar.ts fillDefaults, plus what auto-fight looks for): learned attacks that work with
   * the weapon, latest learned first (stronger), on the left hand and keys; then bùa lợi and bùa hại; a hào quang on the right
   * hand is sent once (C2S.aura, the server keeps it on). Buff upkeep reads all learned skills independently of this bar.
   */
  private layoutBar(): void {
    this.barMounted = !!this.me()?.mounted;
    // Luôn giữ chiêu mạnh nhất hợp vũ khí ở ô tay trái/phím, không lọc bỏ chiêu noHorse khi đang cưỡi ngựa
    // để AutoPlay nhận biết đúng kỹ năng chủ lực mà chủ động xuống ngựa đánh thay vì rơi về đánh tay không.
    const learned = this.learnedDefs();
    const of = (cat: string, n: number) => learned.filter(s => !s.aura && skillCategory(s) === cat).slice(0, n).map(s => s.id);
    const orderedFactionAttacks = this.orderedFactionAttacks(learned);
    const attacks = !this.autoRotateAllowed()
      ? (() => {
        const main = orderedFactionAttacks[0]?.id ?? of('attack', 1)[0];
        return main !== undefined ? [main] : [];
      })()
      : (orderedFactionAttacks.length ? orderedFactionAttacks.slice(0, 5).map(s => s.id) : of('attack', 5));
    this.left = attacks[0] ?? BASIC_ATTACK;
    const keys = [...attacks, ...of('buff', 2), ...of('debuff', 2)];
    this.keys = Array.from({ length: 9 }, (_, i) => keys[i] ?? null);
    this.maintainAura(this.autoAura);
    if (this.autoSynced && this.room && this.online) {
      const settings = this.autoSettings;
      if (settings.autoRotate !== this.lastSyncedAutoRotate) {
        this.lastSyncedAutoRotate = settings.autoRotate;
        this.send(C2S.autoConfig, { enabled: this.sc.activities.grind, settings });
      }
    }
  }

  private maintainAura(override: number | null): void {
    this.autoAura = override;
    const allow120 = this.autoSettings.autoSkill120 !== false;
    const aura = override ?? (this.autoSettings.autoBuff ? autoAuraSkill(Object.keys(this.levels).map(Number).filter(id => this.levelOf(id) > 0), id => (allow120 || getSkill(id)?.reqLevel !== 120) && this.usable(id)) : 0);
    if (aura !== this.aura) { this.aura = aura; this.send(C2S.aura, { skill: aura }); }
  }

  // ======================= AutoHost (shared auto/AutoPlay.ts) =======================

  /** Actors of the room as auto-fight sees them (rebuilt at most once per 100 ms). */
  actors(): AutoActor[] {
    const now = performance.now();
    if (now - this.actorCache.at < 100) return this.actorCache.list;
    const list: AutoActor[] = [];
    const self = this.room?.sessionId;
    (this.room?.state as any)?.actors?.forEach((a: any, id: string) => {
      if (id !== self && a.stealth) return;
      list.push({ id, x: a.x, y: a.y, isSelf: id === self, state: a });
    });
    this.actorCache = { at: now, list };
    return list;
  }

  private makeHost(): AutoHost {
    return {
      learnedSkills: () => Object.keys(this.levels).map(Number).filter(id => this.levelOf(id) > 0),
      aura: id => this.maintainAura(id),
      self: () => this.actors().find(a => a.isSelf),
      actors: () => this.actors(),
      safe: () => this.safe(),
      hostile: target => {
        const me = this.me(), map = MAPS[this.mapId];
        if (!me || !map) return false;
        return canAttack(
          {
            kind: 'player', id: this.room?.sessionId ?? '', dead: me.hp <= 0,
            pk: me.pk ?? 0, camp: (me.camp || 'new') as Camp, team: me.team ?? '',
            battleCamp: (me.battleCamp || '') as 'tong' | 'kim' | '',
            enmityTarget: me.enmityTarget ?? '', enmityAt: me.enmityAt ?? 0,
            protectedUntil: me.protectedUntil ?? 0,
          },
          {
            kind: target.state.kind === 'monster' ? 'monster' : 'player', id: target.id, dead: target.state.hp <= 0,
            pk: target.state.pk ?? 0, camp: (target.state.camp || 'new') as Camp, team: target.state.team ?? '',
            battleCamp: (target.state.battleCamp || '') as 'tong' | 'kim' | '',
            enmityTarget: target.state.enmityTarget ?? '', enmityAt: target.state.enmityAt ?? 0,
            protectedUntil: target.state.protectedUntil ?? 0,
          },
          combatPairRules(map, me, target),
          Date.now(),
        );
      },
      prepareCombat: now => this.prepareCombat(now),
      skillAt: slot => {
        if (this.barMounted !== !!this.me()?.mounted) this.layoutBar();
        return slot === 'left' ? this.left : this.keys[slot] ?? null;
      },
      usable: id => this.usable(id),
      usableIgnoreMount: id => { const s = getSkill(id); return !!s && this.levelOf(id) > 0 && weaponOk(s, this.weapon()); },
      ready: id => this.ready(id),
      resourceCost: id => { const s = getSkill(id); return s ? skillResourceCost(s, Math.max(1, this.levelOf(id))) : undefined; },
      cost: id => { const s = getSkill(id); const c = s && skillResourceCost(s, Math.max(1, this.levelOf(id))); return c?.resource === 'mp' ? c.amount : 0; },
      range: id => this.range(id),
      melee: id => { const s = getSkill(id); return !!s && isMelee(s); },
      cast: (skill, target, x, y, lock, reach) => this.cast(skill, target?.id, x, y, lock, reach),
      move: (x, y) => this.send(C2S.move, { x: Math.round(x), y: Math.round(y) }),
      mount: on => this.send(C2S.mount, { on }),
      bag: () => this.bag,
      money: () => this.money,
      keepDaTauAccessories: () => this.sc.mail?.mode === 'sender' && this.sc.mail.sendDaTauAccessories !== false,
      use: index => this.send(C2S.use, { index }),
      sell: index => this.send(C2S.sell, { index }),
      sellBatch: indices => { if (indices.length) this.send(C2S.sell, { indices }); },
      discard: index => this.send(C2S.discard, { index }),
      buy: (item, count) => this.send(C2S.buy, { item, count }),
      sortBag: () => this.send(C2S.bagSort, { page: -1, target: 'bag' }),
      wearable: def => {
        const me = this.me();
        if (!me || !this.stats) return false;
        return !equipError(def, {
          gender: me.gender, faction: me.faction, series: this.stats.series, level: this.stats.progress.level,
          str: this.stats.stats.str, dex: this.stats.stats.dex,
        });
      },
      drops: () => {
        const out: AutoDrop[] = [];
        (this.room?.state as any)?.ground?.forEach((g: any, id: string) => out.push({ id, x: g.x, y: g.y, owner: g.owner, team: g.team, def: g.def, q: g.q }));
        return out;
      },
      pickup: (id, noWalk) => this.send(C2S.pickup, noWalk ? { id, noWalk: true } : { id }),
      train: (quiet, returnPrevious, scavenge, excludeMaps) => this.send(C2S.train, { quiet, returnPrevious, scavenge, excludeMaps }),
      equip: () => this.equip,
      charSeries: () => seriesOf(this.stats?.series ?? FACTIONS[this.me()?.faction ?? '']?.element),
      goTown: () => {
        const portalIdx = this.bag.findIndex(it => it?.def === TOWN_PORTAL_ID);
        if (portalIdx >= 0) this.send(C2S.use, { index: portalIdx });
        else this.send(C2S.teleport, { mapId: TOWN_MAP_ID });
      },
      respawn: () => this.send(C2S.respawn, {}),
      mapId: () => this.mapId,
      activityState: () => this.activityState,
      daTauState: () => this.activityState
        ? { active: this.activityState.me.daTau.active, completedToday: this.activityState.me.daTau.completedToday, shxtPieces: this.activityState.shxtPieces }
        : null,
      daTauNpc: () => getDaTauNpcRawPos(this.mapId),
      smithNpc: () => getSmithNpcRawPos(this.mapId),
      stallInspect: charId => this.send(C2S.stallInspect, { charId }),
      stallBuy: (sellerCharId, uid, price, currency) => this.send(C2S.stallBuy, { sellerCharId, uid, price, currency }),
      stallDetail: () => ({ detail: this.lastStallDetail, version: this.stallDetailVersion }),
      satThuNpc: () => getSatThuNpcRawPos(this.mapId),
      partySatThuBossId: () => this.satThuParty?.getFightBossId(this.name) ?? null,
      teleport: mapId => this.send(C2S.teleport, { mapId }),
      activityAction: msg => {
        if (msg.op === 'datauCancel' || msg.op === 'datauCancelShxt' || msg.op === 'satthuCancel') {
          this.enterQuestGrindBreak();
        }
        this.send(C2S.activityAction, msg);
      },
      teamState: () => this.team,
      teamLeave: () => this.send(C2S.team, { op: 'leave' }),
      scavengeState: active => { this.scavenging = active; this.send(C2S.scavengeState, { active }); },
      luckBuffs: () => this.stats?.luckBuffs,
      shouldKeepEquip: it => Boolean(this.needs?.keepForSelf(it)),
      teamLeaderPos: () => {
        const me = this.me();
        if (!me || me.teamLeader) return null;
        if (me.team) {
          for (const v of this.actors()) {
            if (!v.isSelf && v.state.kind === 'player' && v.state.team === me.team && v.state.teamLeader && v.state.hp > 0) {
              return { x: v.x, y: v.y };
            }
          }
        }
        const leaderName = this.team?.leader;
        if (!leaderName) return null;
        const marker = this.mapMarkers.find(m => m.kind === 'team' && m.name === leaderName);
        return marker ? { x: marker.x, y: marker.y } : null;
      },
      notice: () => undefined,
      stop: () => { this.autoStopped = performance.now(); },
    };
  }

  /** Điều phối đội Sát Thủ qua chat tại chỗ; trả về `true` nếu phiên đang trực tiếp điều khiển hành vi bot. */
  updateSatThuParty(now: number): boolean {
    if (!this.satThuParty || !this.online || this.stopped) return false;
    if (this.isInQuestGrindBreak(now) && !this.satThuParty.isInParty(this.name)) return false;
    const peer = this.asSatThuPeer();
    if (this.satThuParty.updateBot(peer, now)) return true;
    if (this.autoSettings.autoSatThu && !this.satThuParty.isInParty(this.name)) {
      const party = this.satThuParty.maybeStartParty(peer, now);
      if (party) return this.satThuParty.updateBot(peer, now);
      if (this.satThuParty.isSearchingParty(this.name, now)) return true;
    }
    return false;
  }

  asSatThuPeer(): SatThuBotPeer {
    if (this.satThuPeerCache) return this.satThuPeerCache;
    const selfRef = this;
    this.satThuPeerCache = {
      get name() { return selfRef.name; },
      get online() { return selfRef.online; },
      get stopped() { return selfRef.stopped; },
      get mapId() { return selfRef.mapId; },
      safe: () => selfRef.safe(),
      isStalling: () => selfRef.isStalling(),
      isInInstance: () => isVuotAiMap(selfRef.mapId) || isPldBoatMap(selfRef.mapId) || isTkBattleMap(selfRef.mapId),
      me: () => selfRef.me(),
      activityState: () => selfRef.activityState,
      actors: () => selfRef.actors(),
      teamState: () => selfRef.team,
      rand: () => selfRef.rand(),
      say: text => selfRef.send(C2S.say, { text }),
      move: (x, y) => selfRef.send(C2S.move, { x: Math.round(x), y: Math.round(y) }),
      teleport: mapId => selfRef.send(C2S.teleport, { mapId }),
      activityAction: msg => selfRef.send(C2S.activityAction, msg),
      teamInvite: name => selfRef.send(C2S.team, { op: 'invite', name }),
      teamAccept: name => selfRef.send(C2S.team, { op: 'accept', name }),
      teamLeave: () => selfRef.send(C2S.team, { op: 'leave' }),
      onQuestAbandoned: now => selfRef.enterQuestGrindBreak(now, SATTHU_PARTY_LIMITS.grindBreakMs),
    };
    return this.satThuPeerCache;
  }

  /** When AutoPlay last stopped itself (the grinding behavior starts it again after a while). */
  autoStopped = 0;
}
