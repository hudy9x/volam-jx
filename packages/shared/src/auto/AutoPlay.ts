import {
  DATAU_MAX_PER_DAY, DATAU_MIN_LEVEL, DATAU_NPC_RANGE, DATAU_SHXT_CANCEL_COST,
  LONGNGU_MIN_LEVEL, LONGNGU_NPC_RANGE, LONGNGU_STAGE_BY_ID,
  SATTHU_BY_ID, SATTHU_MAX_PER_DAY, SATTHU_MIN_LEVEL, SATTHU_NPC_RANGE,
  VUOTAI_ENTRY_FEE, VUOTAI_MAX_PER_DAY, VUOTAI_MIN_LEVEL,
  countDaTauItemInBag, getDaTauProgress, getLongNguNpcRawPos, getSatThuNpcRawPos, isPldBoatMap, isVuotAiMap, pickNextAutoLongNguBranch,
  type ActivityActionMsg, type ActivityStateMsg, type DaTauQuest,
} from '../activities/index.js';
import { isTkBattleMap } from '../battle/tongkim.js';
import { canAttack, isEnmityActive, type Camp } from '../combat/rules.js';
import { DROPS } from '../formulas/tuning.js';
import { isoDistance } from '../geometry.js';
import { MAPS } from '../maps/index.js';
import type { Point } from '../maps/nav/types.js';
import {
  ITEMS, KIND_SLOTS, MAX_BAG_POTIONS, QUALITY, SHOP_ITEMS, SHOP_OF,
  appraiseEquip, bagPotionCount, evaluateItem, isAppraisalTierAtLeast, isStackablePotion, itemDef, itemQty, potionMs, potionTotal, roomFor, sortGridPage,
  type Equipment, type FilterContext, type Item, type ItemDef, type LuckBuffs, type LuckElixirKind, type PotionStat,
} from '../items/index.js';
import { MAX_TEAM, type StallDetailMsg, type TeamMsg, type TradeCurrency } from '../protocol.js';
import { MONSTERS } from '../monsters/index.js';
import { getSkill, isCastable, skillCategory, canPaySkillCost, skillHpReserve, type SkillResourceCost } from '../skills/index.js';
import { CLOSE_REACH, approachDistance, type AutoSettings } from './settings.js';
import { autoAuraSkill, autoBuffSkills } from './buffs.js';
import { pickTacticalSkill, TACTICAL_DASH_RETRY_MS, TACTICAL_GAP_MS, TACTICAL_SKILL_IDS, type TacticalEnemy } from './tactical.js';

type Settings = AutoSettings;

/** A drop on the ground as auto-fight sees it (`owner` '' = anyone may take it; `team` = team id of the killer; `def` 'money' for money). */
export interface AutoDrop { id: string; x: number; y: number; owner: string; team?: string; def: string; q: number }

/**
 * What auto-fight reads of an actor: the fields of the room's `Actor` schema it needs (the client's decoded ActorState and
 * the bot's room state both fit).
 */
export interface AutoActorState {
  kind: string;
  level: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  boss: boolean | number;
  /** Monsters: original npc res name (training dummies are skipped by it). */
  sprite: string;
  /** Players: name, faction, team id ('' = none), teamLeader flag. */
  name?: string;
  faction?: string;
  team?: string;
  teamLeader?: boolean;
  /** Players: PK mode, camp, Tống Kim battleCamp. */
  pk?: number;
  camp?: string;
  battleCamp?: string;
  enmityTarget?: string;
  enmityAt?: number;
  protectedUntil?: number;
  /** Bùa lợi / bùa hại (skill ids) on it. */
  states?: Iterable<number>;
  /** Target of the latest attack actually started by the server (not a queued approach). */
  attackTarget?: string;
  anim?: string;
  actionMs?: number;
  ctl?: number;
  /** Ngựa đang mặc, trạng thái đang cưỡi và tên sạp (đang bày bán không thể lên/xuống ngựa). */
  horse?: string;
  mounted?: boolean;
  stallTitle?: string;
  scavenging?: boolean;
  tkTower?: number;
  tkInvuln?: boolean;
  tkTarget?: string;
  sp?: number;
}

/** An actor as auto-fight sees it (the client's actor views and the bot's room actors fit this). */
export interface AutoActor {
  id: string;
  x: number;
  y: number;
  isSelf: boolean;
  state: AutoActorState;
}

/**
 * What auto-fight needs from the world scene and the interface. It only sends the same orders a player's clicks send —
 * it is one more source of input, next to the mouse, the keyboard and (later) touch.
 */
export interface AutoHost {
  /** Only learned skills with effective level > 0, not the shortcut bar. */
  learnedSkills(): Iterable<number>;
  /** Auto override; null restores the manually selected hand aura. */
  aura(skill: number | null): void;
  self(): AutoActor | undefined;
  actors(): Iterable<AutoActor>;
  /** Town / safe map: no fighting. */
  safe(): boolean;
  /** Optional host-authoritative hostility check (safe zones, battleCamp, PK rules). */
  hostile?(target: AutoActor): boolean;
  /** Optional bot preparation (e.g. awaiting dismount); vitals and emergency travel still run first. */
  prepareCombat?(now: number): boolean;
  /** Skill in a bar slot ('left' or key 0–8), null if empty / unknown. */
  skillAt(slot: 'left' | number): number | null;
  /** The worn weapon can use that skill and it is learned. */
  usable(skill: number): boolean;
  /** Learned + weapon-compatible skill ignoring mount state (for auto mount/dismount decisions). */
  usableIgnoreMount?(skill: number): boolean;
  /** Off cooldown and enough of the skill resource (including HP reserve). */
  ready(skill: number): boolean;
  /** Resource-aware hosts; legacy hosts expose only MP cost below. */
  resourceCost?(skill: number): SkillResourceCost | undefined;
  /** Nội lực one use costs (zero for HP skills). */
  cost(skill: number): number;
  /** How far the skill reaches at its level (shared castRange), and whether it is a close-combat one. */
  range(skill: number): number;
  melee(skill: number): boolean;
  /** `reach`: walk this close before casting (CastMsg.reach). */
  cast(skill: number, target: AutoActor | undefined, x: number, y: number, lock: boolean, reach?: number): void;
  move(x: number, y: number): void;
  mount?(on: boolean): void;
  /** The own hành trang, money, and orders on it. */
  bag(): readonly (Item | null)[];
  money(): number;
  /** Giữ lại nhẫn/ngọc bội/dây chuyền khi bán rác NPC (dùng cho bot farm gửi thư đồ Dã Tẩu). */
  keepDaTauAccessories?(): boolean;
  use(index: number): void;
  sell(index: number): void;
  sellBatch?(indices: number[]): void;
  buy(defId: string, count: number): void;
  sortBag?(): void;
  /** The own character may wear this row (sex, faction, level, potentials). */
  wearable(def: ItemDef): boolean;
  /** Drops on the ground of this map and picking one up (the server walks there first). */
  drops(): Iterable<AutoDrop>;
  pickup(id: string, noWalk?: boolean): void;
  /** Travel: level-based bãi or saved departure point (server resolves), town, revive. */
  train(quiet: boolean, returnPrevious?: boolean, scavenge?: boolean, excludeMaps?: number[]): void;
  goTown(): void;
  respawn(): void;
  equip?(): Equipment;
  charSeries?(): number;
  /** Optional hooks for automated quests (Dã Tẩu, Sát Thủ, Vượt Ải). */
  mapId?(): number;
  activityState?(): ActivityStateMsg | null;
  daTauState?(): { active: DaTauQuest | null; completedToday: number; shxtPieces: number } | null;
  daTauNpc?(): Point | null;
  longNguNpc?(): Point | null;
  smithNpc?(): Point | null;
  stallInspect?(charId: string): void;
  stallBuy?(sellerCharId: string, uid: string, price: number, currency: TradeCurrency): void;
  stallDetail?(): { detail: StallDetailMsg | null; version: number };
  satThuNpc?(): Point | null;
  /** Boss Sát Thủ đang được đội phối hợp săn (kể cả khi đang bám đội trưởng). */
  partySatThuBossId?(): number | null;
  teleport?(mapId: number): void;
  activityAction?(msg: ActivityActionMsg): void;
  /** Optional fallback to locate the team leader on the same map when outside AOI (e.g. mapMarkers). */
  teamLeaderPos?(): Point | null;
  teamState?(): TeamMsg | null | undefined;
  teamInvite?(name: string): void;
  teamLeave?(): void;
  scavengeState?(active: boolean): void;
  /** Trạng thái buff May mắn hiện tại từ server (Quế Hoa Tửu, Thiên Sơn Bảo Lộ). */
  luckBuffs?(): LuckBuffs | undefined;
  /** Đồng hồ epoch thực (ms) dùng để đối chiếu `until` của luckBuffs (mặc định `Date.now()`). */
  wallNow?(): number;
  /** Giữ lại món đồ trong túi khi `sellJunk` chạy (vd. bot đang muốn mặc để nâng cấp). */
  shouldKeepEquip?(item: Item): boolean;
  notice(text: string): void;
  stop(why: string): void;
}

const TICK_MS = 50;
/** Recovery heartbeat for an unreceived / rejected order; server-held intent resumes without waiting for it. */
const RELOCK_MS = 2000;
/** With rotation: next skill of the bar this often. */
const ROTATE_MS = 1200;
/** One buff per this long, and the same buff not again within BUFF_RETRY_MS when its state cannot be seen. */
const BUFF_GAP_MS = 350;
const BUFF_RETRY_MS = 15000;
/** Bùa hại: the same curse on the same target not again within this long; only on bosses or with this many monsters near. */
const CURSE_RETRY_MS = 10000;
const CURSE_RANGE = 420;
const CURSE_CROWD = 3;
const RETURN_GAP_MS = 1500;
/** After an auto potion: wait until it has pumped (+ this) before the next one, unless the bar is below half the threshold. */
const POTION_SLACK_MS = 300;
const POTION_RUSH_GAP_MS = 500;
export const POTION_BURST_GAP_MS = 150;
const STAT_NAMES: Record<PotionStat, string> = { hp: 'Sinh lực', mp: 'Nội lực' };
const BASIC_ATTACK = 1;
/** USER: boss rank only competes inside this moving neighbourhood first. */
export const AUTO_NEAR_RADIUS = 600;
/** USER 2026-11-20: priority loot mode detects and prioritizes drops within this isometric radius over all combat. */
export const AUTO_LOOT_PRIORITY_RADIUS = 1200;
/** Auto-mount when travelling further than this isometric distance, and wait for dismount inside AUTO_DISMOUNT_DIST. */
export const AUTO_MOUNT_TRAVEL_DIST = 450;
/** Directional patrol/roam when autoSeek (or Dã Tẩu) is active and no targets are visible within AOI. */
export const AUTO_ROAM_STEP = 1100;
export const AUTO_ROAM_ARRIVE_DIST = 140;
export const AUTO_ROAM_STALL_MS = 1800;
export const AUTO_ROAM_LEG_MAX_MS = 6500;
export const AUTO_ROAM_MOVE_GAP_MS = 1000;
/** Team leader follow thresholds: trigger near boundary, stop within 30 iso px. */
export const AUTO_FOLLOW_LEADER_ARRIVE_DIST = 30;
export const AUTO_FOLLOW_LEADER_EDGE_RATIO = 0.85;
export const AUTO_FOLLOW_LEADER_MOVE_GAP_MS = 350;
export const AUTO_TEAM_INVITE_GAP_MS = 5000;
export const AUTO_TEAM_INVITE_TARGET_GAP_MS = 60_000;
const AUTO_DISMOUNT_DIST = 300;
const MOUNT_GAP_MS = 1000;
/**
 * Approach (how close: state/settings.ts approachDistance): targets further than WALK_BEYOND are walked to first (the
 * server gives a lock up beyond 1600), the walk re-sent every WALK_GAP_MS.
 */
const WALK_BEYOND = 1200;
const WALK_GAP_MS = 300;
/**
 * Stuck ("điểm kẹt"): we should be walking to the target but have not moved STALL_STEP in STALL_MS (no path, wall, cliff),
 * with no action/control/resource wait; only an unengaged destination is left alone for BAN_MS. Two stalls
 * within NUDGE_WINDOW_MS: step NUDGE_STEP aside to get off the stuck spot.
 */
const STALL_MS = 2500;
const STALL_STEP = 12;
const BAN_MS = 10000;
const NUDGE_WINDOW_MS = 8000;
const NUDGE_STEP = 240;
/** Loot (jx-web-main equipment-02.js hp): with a live target only drops this near; give up a drop after a try. */
const LOOT_NEAR = 260;
const PICKUP_WAIT_MS = 1500;
const PICKUP_RETRY_MS = 6000;
const PICKUP_TRIES = 2;
const PICKUP_BURST_MAX = 2;
const PICKUP_IN_RANGE_GAP_MS = 120;
const FULL_NOTICE_MS = 60000;
const SORT_GAP_MS = 1500;
/** Selling junk (jx-web-main every 30 s, or every 5 s when bag >= 70% full) and the town round. */
const JUNK_GAP_MS = 30000;
const JUNK_CROWDED_GAP_MS = 5000;
const JUNK_CROWDED_RATIO = 0.7;
const TOWN_STEP_MS = 400;
const TRAVEL_GAP_MS = 8000;
const REVIVE_AFTER_MS = 3000;
/** Tự động hủy nhiệm vụ Dã Tẩu nếu bị quái đánh trọng thương nhiều lần liên tiếp ở bản đồ nhiệm vụ. */
export const AUTO_DATAU_MAX_DEATHS = 3;
export const AUTO_SCAVENGE_BAG_FULL_RATIO = 0.8;
const AUTO_SCAVENGE_CROWD_MOVE_GAP_MS = 1200;
export const AUTO_SCAVENGE_ROTATE_MS = 45_000;
export const AUTO_SCAVENGE_MAX_STAY_MS = 120_000;
const AUTO_SCAVENGE_VISITED_LIMIT = 6;
const AUTO_SCAVENGE_TEAM_LEAVE_GAP_MS = 2_000;

const isPureMpPotion = (def: ItemDef | undefined): boolean =>
  Boolean(def && potionTotal(def, 'mp') > 0 && potionTotal(def, 'hp') === 0);

const freeBagCells = (bag: readonly (Item | null)[]): number =>
  bag.reduce((n, it) => n + (it ? 0 : 1), 0);

const slotAlreadyEquipped = (kind: ItemDef['kind'], equip: Equipment | undefined): boolean => {
  const slots = KIND_SLOTS[kind];
  if (!equip || !slots.length) return false;
  return slots.every(slot => Boolean(equip[slot]));
};

/** Đánh giá món đồ xanh có nên giữ lại khi `sellJunk` chạy hay không (ưu tiên `autoItemFilter`, sau đó dùng Giám định giữ từ hạng Xịn trở lên). */
export function shouldKeepBlueItem(
  item: Item,
  opts: Pick<Settings, 'autoSellAllBlue' | 'autoKeepValuable' | 'autoUseItemFilter' | 'autoItemFilter'>,
  ctx?: FilterContext,
): boolean {
  if (opts.autoSellAllBlue) return false;
  if (opts.autoUseItemFilter && opts.autoItemFilter) {
    return evaluateItem(item, opts.autoItemFilter, { ...ctx, unknownActive: 'assume-lit' }).matched;
  }
  if (opts.autoKeepValuable) {
    const res = appraiseEquip(item);
    return Boolean(res && isAppraisalTierAtLeast(res.tier, 'good'));
  }
  return false;
}
/** Thời gian tối đa không tăng tiến độ trước khi tự hủy nhiệm vụ Dã Tẩu theo từng loại. */
export const AUTO_DATAU_STALL_TIMEOUT_MS = {
  kill: 5 * 60_000,
  exp: 5 * 60_000,
  money: 5 * 60_000,
  item: 5 * 60_000,
  map_find: 10 * 60_000,
} as const;
/** Potions bought in town: this many of each, the best tier that costs at most POTION_BUDGET of the money (jx-web-main J9). */
const POTION_BUY = { hp: 15, mp: 10 };
const POTION_BUDGET = 0.2;
/** Thuốc tăng May mắn (Kỳ Trân Các): Quế Hoa Tửu (30 phút, +20) & Thiên Sơn Bảo Lộ (1 giờ, +10). */
export const LUCK_ELIXIR_ORDER: readonly LuckElixirKind[] = ['guihuajiu', 'tianshanyulu'];
export const LUCK_ELIXIR_TARGET: Record<LuckElixirKind, number> = { guihuajiu: 2, tianshanyulu: 1 };
export const LUCK_ELIXIR_MIN_RESERVE = 10_000;
export const LUCK_ELIXIR_RETRY_MS = 5_000;
export const LUCK_ELIXIR_USE_GAP_MS = 500;
export const LUCK_ELIXIR_TOWN_TRIP_GAP_MS = 60_000;
/** Tìm bãi vắng: kiểm tra đám đông người lạ và lượng quái quanh bãi để né khi quá chật. */
const AUTO_QUIET_CHECK_RADIUS = 750;
const AUTO_QUIET_MIN_OUTSIDERS = 3;
const AUTO_QUIET_RELOCATE_MS = 4500;
const AUTO_QUIET_COOLDOWN_MS = 25000;
/** Training dummies (Cọc gỗ) never die: not worth a lock. */
const DUMMY_SPRITES = new Set(Object.values(MONSTERS).filter(d => d.dummy).map(d => d.sprite));
/** Trên Đảo Tẩy Tủy, Cọc gỗ / Mộc nhân / Bao cát chính là mục tiêu luyện công: Auto được phép đánh. */
const TAYTUY_MAP = 242;

/**
 * Tự động đánh, after jx-web-main's auto-play (docs/auto-play.md):
 *  - drinks potions under the chosen % (and Nội lực under twice the skill's cost), buys them in town when the bag has none;
 *  - maintains learned beneficial buffs and a suitable aura, puts the hotkey bùa hại on bosses / crowds;
 *  - picks by rank inside 600px first, can replace a travel destination, finishes confirmed combat in all modes; locks near
 *    ones with an approach distance (close combat right up to it, ranged skills a % of their range — approachDistance);
 *  - temporarily skips blocked travel destinations, retries an engaged enemy without abandoning it, and steps off a stuck spot;
 *    with rotation, cycles the attack skills of keys 1–9 (including bosses);
 *  - picks up between kills what it may take (quality filter), sells white pieces it cannot wear;
 *  - looks for monsters further away when none is left (autoSeek), else walks back;
 *  - changes bãi luyện công with the level (autoMap; the server picks the map), revives and goes back after dying.
 * Runs like a player's hand — on the client (phím Z, game/WorldScene.ts) and as the bots' brain (apps/server/src/dev/bots/,
 * docs/bots.md); the server checks every order as usual. It stays on across maps.
 */
export class AutoPlay {
  private running = false;
  private anchor: Point | null = null;
  /** Selected enemy, independent of the last cast/lock interrupted by buffs or curses. */
  private focus: string | null = null;
  /** Explicit mouse selection wins over automatic priority until released or gone. */
  private manualFocus: string | null = null;
  /** Latched only after a server-confirmed attack against the selected target. */
  private engaged: string | null = null;
  private requestedTargets = new Set<string>();
  private focusPriority: Settings['autoPriority'] | null = null;
  private lootAfterKill = false;
  private target: string | null = null;
  private lockedAt = 0;
  private skillUsed = 0;
  private rotateIdx = 0;
  private nextTick = 0;
  private lastBuff = -Infinity;
  /** Do not overwrite a queued buff / curse before the server has applied it. */
  private utility: { skill: number; target?: string; until: number; startedAt: number; actionMs: number; seenBusy: boolean } | null = null;
  private buffTried = new Map<number, number>();
  private curseTried = new Map<string, number>();
  private lastTactical = -Infinity;
  private tacticalTried = new Map<number, number>();
  private lastReturn = -Infinity;
  private lastMountAt = -Infinity;
  private lastTeamInviteAt = -Infinity;
  private invitedPlayers = new Map<string, number>();
  private lastAutoMount = true;
  private manualPauseAt = -Infinity;
  private manualMoving = false;
  private bans = new Map<string, number>();
  /** Movement and uninterrupted approach windows, independent of enemy HP. */
  private moved = { x: 0, y: 0, at: 0 };
  private pursuit = { id: '', at: 0 };
  private stalls: number[] = [];
  private lastWalk = -Infinity;
  private picking: { id: string; until: number } | null = null;
  private pickTried = new Map<string, { n: number; at: number }>();
  private fullNoticeAt = -Infinity;
  private lastSort = -Infinity;
  private lastInRangePick = -Infinity;
  private lastJunk = 0;
  private level = 0;
  private townStep = 0;
  private townNext = 0;
  private townBlockedWarned = false;
  private nextTravel = 0;
  private diedAt = 0;
  private roam: { x: number; y: number; startedAt: number; until: number } | null = null;
  private roamHeading: number | null = null;
  private lastRoamMove = -Infinity;
  private roamTurnSign = 1;
  private quietRelocateUntil = 0;
  private quietCooldownUntil = 0;
  private followingLeader = false;
  private lastFollowLeaderMove = -Infinity;
  private scavenging = false;
  private scavengeTownSold = false;
  private lastScavengeMove = -Infinity;
  private scavengeVisitedMaps: number[] = [];
  private scavengeMapId = 0;
  private scavengeMapEnteredAt = 0;
  private scavengeLastLootAt = 0;
  private lastScavengeTeamLeave = -Infinity;
  private lastDaTauSync = -Infinity;
  private lastDaTauAction = -Infinity;
  private lastDaTauMove = -Infinity;
  private daTauCapNotified = false;
  private lastQuestAction = -Infinity;
  private lastQuestMove = -Infinity;
  private satThuCapNotified = false;
  private vuotAiNoticeKey = '';
  private activeSatThuBossId: number | null = null;
  private activeLongNguStageId: string | null = null;
  private inVuotAiCombat = false;
  private longNguDeaths = { stageId: '', count: 0 };
  private longNguPausedStages = new Set<string>();
  private daTauDeaths = { questId: '', count: 0 };
  private daTauProgress = { questId: '', progress: -1, lastAt: 0 };
  private daTauStallQuestId = '';
  private daTauInspectedStalls = new Map<string, number>();
  private daTauPendingStall: { sellerId: string; prevVersion: number; sentAt: number } | null = null;
  private daTauStallVisitedCities = new Set<number>();
  private lastDaTauBuy = -Infinity;
  /** Per stat: until when the last auto potion pumps, when it was drunk, "out of potions" already said. */
  private potion = {
    hp: { until: 0, at: -Infinity, warned: false, burst: 0 },
    mp: { until: 0, at: -Infinity, warned: false, burst: 0 },
  };
  private luckElixirTried: Record<LuckElixirKind, number> = { guihuajiu: -Infinity, tianshanyulu: -Infinity };
  private lastLuckElixirUse = -Infinity;
  private lastLuckElixirTownTrip = -Infinity;

  constructor(private host: AutoHost) {}

  start(): void {
    const self = this.host.self();
    this.running = true;
    this.townBlockedWarned = false;
    this.manualPauseAt = -Infinity;
    this.manualMoving = false;
    // Started before the own character is known (new map): the spot is taken on the first update.
    this.anchor = self ? { x: self.x, y: self.y } : null;
    this.target = null;
    this.focus = null;
    this.engaged = null;
    this.requestedTargets.clear();
    this.lootAfterKill = false;
    this.pursuit = { id: '', at: 0 };
    this.moved = { x: self?.x ?? 0, y: self?.y ?? 0, at: 0 };
    this.lastWalk = -Infinity;
    this.lastMountAt = -Infinity;
    this.buffTried.clear();
    this.lastBuff = -Infinity;
    this.tacticalTried.clear();
    this.lastTactical = -Infinity;
    this.utility = null;
    this.pickTried.clear();
    this.lastInRangePick = -Infinity;
    this.bans.clear();
    this.picking = null;
    this.nextTick = 0;
    this.level = self?.state.level ?? 0;
    this.townStep = 0;
    this.roam = null;
    this.roamHeading = null;
    this.quietRelocateUntil = 0;
    this.quietCooldownUntil = 0;
    this.lastRoamMove = -Infinity;
    this.followingLeader = false;
    this.lastFollowLeaderMove = -Infinity;
    this.lastDaTauSync = -Infinity;
    this.lastDaTauAction = -Infinity;
    this.lastDaTauMove = -Infinity;
    this.daTauCapNotified = false;
    this.daTauPendingStall = null;
    this.lastDaTauBuy = -Infinity;
    this.lastQuestAction = -Infinity;
    this.lastQuestMove = -Infinity;
    this.satThuCapNotified = false;
    this.vuotAiNoticeKey = '';
    this.activeSatThuBossId = null;
    this.activeLongNguStageId = null;
    this.inVuotAiCombat = false;
    this.potion.hp.burst = 0;
    this.potion.mp.burst = 0;
    this.luckElixirTried = { guihuajiu: -Infinity, tianshanyulu: -Infinity };
    this.lastLuckElixirUse = -Infinity;
    this.lastLuckElixirTownTrip = -Infinity;
    if (this.scavenging) this.host.scavengeState?.(true);
  }

  stop(): void {
    this.host.aura(null);
    this.running = false;
    this.anchor = null;
    this.target = null;
    this.focus = null;
    this.engaged = null;
    this.requestedTargets.clear();
    this.lootAfterKill = false;
    this.picking = null;
    this.utility = null;
    this.roam = null;
    this.roamHeading = null;
    this.quietRelocateUntil = 0;
    this.quietCooldownUntil = 0;
    this.daTauDeaths = { questId: '', count: 0 };
    this.daTauProgress = { questId: '', progress: -1, lastAt: 0 };
    this.daTauStallQuestId = '';
    this.daTauInspectedStalls.clear();
    this.daTauPendingStall = null;
    this.daTauStallVisitedCities.clear();
    this.followingLeader = false;
    this.lastFollowLeaderMove = -Infinity;
    this.setScavenging(false);
    this.lastScavengeMove = -Infinity;
  }

  private setScavenging(on: boolean, now?: number): void {
    if (this.scavenging === on) return;
    this.scavenging = on;
    this.host.scavengeState?.(on);
    this.scavengeTownSold = false;
    this.scavengeVisitedMaps = [];
    this.scavengeMapId = 0;
    this.scavengeMapEnteredAt = on ? (now ?? 0) : 0;
    this.scavengeLastLootAt = on ? (now ?? 0) : 0;
    if (on) this.followingLeader = false;
  }

  isScavenging(): boolean {
    return this.scavenging;
  }

  /** The player clicked / cast by hand: let them finish moving, then carry on. */
  pause(now: number, targetId?: string | null): void {
    // undefined: a temporary skill / pickup; null: explicit movement releases the enemy.
    if (targetId !== undefined) this.manualFocus = targetId;
    this.manualPauseAt = now;
    this.manualMoving = targetId === null;
    this.utility = null;
    this.target = null;
    this.focus = null;
    this.engaged = null;
    this.requestedTargets.clear();
    this.lootAfterKill = false;
    this.roam = null;
    this.followingLeader = false;
    this.lastFollowLeaderMove = -Infinity;
  }

  update(now: number, opts: Settings): void {
    this.lastAutoMount = opts.autoMount !== false;
    if (!this.running) {
      if (this.manualFocus && (this.host.self()?.state.hp ?? 0) <= 0) this.manualFocus = null;
      return;
    }
    if (now < this.nextTick) return;
    this.nextTick = now + TICK_MS;
    const self = this.host.self();
    if (!self) return;
    this.anchor ??= { x: self.x, y: self.y };
    if (isoDistance(self.x, self.y, this.moved.x, this.moved.y) >= STALL_STEP) this.moved = { x: self.x, y: self.y, at: now };
    if (self.state.hp <= 0) {
      if (!opts.autoRevive) { this.host.stop('Trọng thương: đã dừng tự động đánh.'); return; }
      if (!this.diedAt) {
        this.diedAt = now;
        this.focus = this.engaged = this.target = null;
        this.manualFocus = null;
        this.roam = null;
        this.followingLeader = false;
        this.lastFollowLeaderMove = -Infinity;
        this.requestedTargets.clear();
        this.buffTried.clear();
        this.lastBuff = -Infinity;
        this.utility = null;
        this.potion.hp.burst = 0;
        this.potion.mp.burst = 0;
        if (opts.autoDaTau) {
          const activeDaTau = this.getDaTauState()?.active;
          const deathMapId = this.host.mapId?.() ?? 0;
          if (activeDaTau && !this.host.safe() && (!activeDaTau.mapId || activeDaTau.mapId === deathMapId)) {
            if (this.daTauDeaths.questId !== activeDaTau.id) {
              this.daTauDeaths = { questId: activeDaTau.id, count: 1 };
            } else {
              this.daTauDeaths.count++;
            }
          }
        }
        if (opts.autoLongNgu) {
          const activeLn = this.host.activityState?.()?.me.longNgu?.active;
          const stg = activeLn ? LONGNGU_STAGE_BY_ID[activeLn.stageId] : undefined;
          const deathMapId = this.host.mapId?.() ?? 0;
          if (activeLn && !activeLn.killed && stg && stg.mapId === deathMapId) {
            if (this.longNguDeaths.stageId !== activeLn.stageId) {
              this.longNguDeaths = { stageId: activeLn.stageId, count: 1 };
            } else {
              this.longNguDeaths.count++;
            }
          }
        }
      }
      if (now - this.diedAt > REVIVE_AFTER_MS && now >= this.nextTravel) { this.nextTravel = now + TRAVEL_GAP_MS; this.host.respawn(); }
      return;
    }
    this.diedAt = 0;
    const learned = [...this.host.learnedSkills()];
    this.host.aura(opts.autoBuff ? autoAuraSkill(learned, id => this.skillAllowed(id, opts) && this.host.usable(id)) : null);
    const curMapId = this.host.mapId?.() ?? 0;
    const inInstance = Boolean(curMapId && (isVuotAiMap(curMapId) || isPldBoatMap(curMapId) || isTkBattleMap(curMapId)));
    if (!inInstance && this.handleScavenge(now, self, opts)) return;
    if (!this.host.safe()) {
      const main = this.mainSkill(opts);
      const resource = this.host.resourceCost?.(main);
      const hpNeed = resource?.resource === 'hp' && opts.autoHp > 0
        ? skillHpReserve(resource, self.state.maxHp) + resource.amount : 0;
      this.drink(now, self, 'hp', opts.autoHp, opts, 0, hpNeed);
      this.drink(now, self, 'mp', opts.autoMp, opts, resource?.resource === 'hp' ? 0 : this.costOf(main));
    }
    this.inVuotAiCombat = Boolean(curMapId && isVuotAiMap(curMapId));
    this.activeSatThuBossId = null;
    this.activeLongNguStageId = null;
    const leaderPos = opts.autoFollowLeader ? this.resolveTeamLeaderPos(self) : null;
    const partyBossId = this.host.partySatThuBossId?.() ?? null;
    let daTau = { handled: false, activeQuest: false };
    if (partyBossId !== null && SATTHU_BY_ID[partyBossId]) {
      this.activeSatThuBossId = partyBossId;
      if (curMapId === SATTHU_BY_ID[partyBossId]!.mapId && this.walkToSatThuBossIfHidden(now, self, partyBossId)) {
        return;
      }
    } else if (!leaderPos && !this.inVuotAiCombat && !(curMapId && (isPldBoatMap(curMapId) || isTkBattleMap(curMapId)))) {
      if (this.handleVuotAi(now, self, opts).handled) return;
      if (this.handleLongNgu(now, self, opts).handled) return;
      if (this.activeLongNguStageId === null) {
        if (this.handleSatThu(now, self, opts).handled) return;
        if (this.activeSatThuBossId === null) {
          daTau = this.handleDaTau(now, self, opts);
          if (daTau.handled) return;
        }
      }
    }
    if (this.host.safe()) { this.town(now, opts); return; }
    this.townStep = 0;
    const canGoTownForLuck = !this.inVuotAiCombat
      && !leaderPos
      && this.activeSatThuBossId === null
      && this.activeLongNguStageId === null
      && !daTau.activeQuest
      && !(curMapId && (isPldBoatMap(curMapId) || isTkBattleMap(curMapId)))
      && (opts.autoMap || opts.autoReturnTraining);
    if (this.maintainLuckElixirs(now, self, opts, canGoTownForLuck)) return;
    if (opts.autoInviteTeam && !self.state.battleCamp) this.maybeInviteTeam(now, self);

    // Level up: the bãi luyện công of the new level (jx-web-main Xe on level up).
    if (self.state.level !== this.level) {
      const leveledUp = this.level > 0 && self.state.level > this.level;
      this.level = self.state.level;
      const keepQuestMap = this.inVuotAiCombat || this.activeLongNguStageId !== null || this.activeSatThuBossId !== null || (daTau.activeQuest && Boolean(this.getDaTauState()?.active?.mapId));
      if (leveledUp && opts.autoMap && !keepQuestMap && !leaderPos && now >= this.nextTravel) { this.nextTravel = now + TRAVEL_GAP_MS; this.host.train(true); return; }
    }
    // Parallel non-blocking pickup: immediately take any eligible drop already in pickupRange, regardless of combat/cast/pause.
    if (opts.autoPickup || opts.autoMoney) this.pickInRange(now, self, opts);
    if (now - this.manualPauseAt < opts.autoManualPauseMs) return;
    if (this.manualMoving) {
      if (self.state.anim === 'run') return;
      this.manualMoving = false;
    }
    if (opts.autoJunk || opts.autoSellBlue || opts.autoSellAllBlue) {
      const bag = this.host.bag();
      const used = bag.reduce((n, it) => n + (it ? 1 : 0), 0);
      const junkGap = bag.length > 0 && used / bag.length >= JUNK_CROWDED_RATIO ? JUNK_CROWDED_GAP_MS : JUNK_GAP_MS;
      if (now - this.lastJunk > junkGap) { this.lastJunk = now; this.sellJunk(opts); }
    }
    const followRadius = Math.max(150, opts.autoFollowLeaderRadius || 500);
    if (!leaderPos) {
      this.followingLeader = false;
    } else {
      const edgeTrigger = Math.max(AUTO_FOLLOW_LEADER_ARRIVE_DIST + 20, Math.round(followRadius * AUTO_FOLLOW_LEADER_EDGE_RATIO));
      const leaderDist = isoDistance(self.x, self.y, leaderPos.x, leaderPos.y);
      this.anchor = { x: leaderPos.x, y: leaderPos.y };
      if (!this.followingLeader && leaderDist >= edgeTrigger) {
        this.followingLeader = true;
        this.target = null;
        this.focus = null;
        this.engaged = null;
        this.requestedTargets.clear();
        this.roam = null;
        this.picking = null;
      } else if (this.followingLeader && leaderDist <= AUTO_FOLLOW_LEADER_ARRIVE_DIST) {
        this.followingLeader = false;
      }
      if (this.followingLeader) {
        if (leaderDist > AUTO_MOUNT_TRAVEL_DIST) this.ensureMount(now, self, true);
        if (now - this.lastFollowLeaderMove >= AUTO_FOLLOW_LEADER_MOVE_GAP_MS) {
          this.lastFollowLeaderMove = now;
          this.host.move(leaderPos.x, leaderPos.y);
        }
        return;
      }
    }
    // Priority loot mode (USER 2026-11-20): detect drops within 1200 and prioritize looting over all combat/bosses/buffs.
    if (opts.autoLootPriority && (opts.autoPickup || opts.autoMoney)) {
      const lootRadius = leaderPos ? Math.min(AUTO_LOOT_PRIORITY_RADIUS, followRadius) : AUTO_LOOT_PRIORITY_RADIUS;
      if (this.pick(now, self, lootRadius, true, opts)) {
        this.target = null;
        this.focus = null;
        this.engaged = null;
        this.roam = null;
        return;
      }
    }
    if (
      opts.autoFindQuietSpot && !leaderPos && !this.inVuotAiCombat
      && this.activeLongNguStageId === null && this.activeSatThuBossId === null && !(curMapId && (isPldBoatMap(curMapId) || isTkBattleMap(curMapId)))
    ) {
      const crowd = this.countNearbyCrowd(self);
      const isCrowded = crowd.outsiders >= AUTO_QUIET_MIN_OUTSIDERS
        && crowd.outsiders > crowd.allies
        && crowd.mobs < crowd.outsiders + 2;
      const relocating = now < this.quietRelocateUntil && isCrowded;
      const shouldStart = !this.engaged && now >= this.quietCooldownUntil && isCrowded;
      if (relocating || shouldStart) {
        if (shouldStart && !relocating) {
          this.roamHeading = Math.atan2(self.y - crowd.avgY, self.x - crowd.avgX) + (Math.random() - 0.5) * (Math.PI / 3);
          this.quietRelocateUntil = now + AUTO_QUIET_RELOCATE_MS;
          this.quietCooldownUntil = now + AUTO_QUIET_COOLDOWN_MS;
        }
        this.target = null;
        this.focus = null;
        this.engaged = null;
        this.requestedTargets.clear();
        this.roamForTargets(now, self);
        return;
      }
      if (this.quietRelocateUntil > 0) {
        this.quietRelocateUntil = 0;
        this.anchor = { x: self.x, y: self.y };
        this.roam = null;
      }
    } else {
      this.quietRelocateUntil = 0;
    }
    if (this.host.prepareCombat?.(now)) return;

    const acknowledged = self.state.attackTarget;
    if (!this.engaged && acknowledged && this.requestedTargets.has(acknowledged)) {
      const confirmed = this.find(acknowledged);
      if (confirmed && (confirmed.id === this.manualFocus || this.candidate(confirmed, opts, now))) {
        // The acknowledgement may arrive after choosing another travel destination. The real fight wins.
        this.focus = this.engaged = acknowledged;
        this.requestedTargets.clear();
      }
    }
    const previous = this.focus ? this.find(this.focus) : undefined;
    if (this.focus && (!previous || previous.state.hp <= 0)) this.lootAfterKill = true;
    const radius = leaderPos
      ? followRadius
      : (opts.autoSeek || daTau.activeQuest || this.inVuotAiCombat) ? Infinity : opts.autoRadius;
    const target = this.pickTarget(now, self, radius, opts);
    // Walk-to-loot for out-of-range drops between kills (or while idle); in-range drops were already picked in parallel above.
    if ((opts.autoPickup || opts.autoMoney) && (!target || this.lootAfterKill)) {
      const near = target ? LOOT_NEAR : leaderPos ? followRadius : opts.autoSeek ? 600 : opts.autoRadius;
      if (this.pick(now, self, near, !!target, opts)) { this.target = null; this.roam = null; return; }
    }
    this.lootAfterKill = false;
    if (this.focus !== (target?.id ?? null)) this.engaged = null;
    this.focus = target?.id ?? null;
    if (this.waitForUtility(now, self)) return;
    if (opts.autoBuff && this.buff(now, self, learned, opts)) return;
    if (opts.autoBuff && this.tactical(now, self, target ?? null, learned, opts)) return;
    if (target) {
      this.roam = null;
      if (!leaderPos && opts.autoSeek) this.anchor = { x: target.x, y: target.y };
      if (this.stuck(now, self, target, opts)) return;
      const dist = isoDistance(self.x, self.y, target.x, target.y);
      const planned = this.plannedAttackSkill(opts);
      const plannedDef = getSkill(planned);
      const plannedReach = this.reachOf(planned, opts);
      if (dist > Math.max(AUTO_MOUNT_TRAVEL_DIST, plannedReach + 120)) {
        this.ensureMount(now, self, true);
        if (dist > WALK_BEYOND || (plannedDef?.noHorse && dist > Math.max(plannedReach + 80, AUTO_DISMOUNT_DIST))) {
          this.walkTo(now, target);
          return;
        }
      } else if (dist > WALK_BEYOND) {
        this.walkTo(now, target);
        return;
      }
      if (opts.autoCurse && this.curse(now, self, target, opts)) return;
      this.attack(now, target, opts);
      return;
    }
    this.target = null;
    const canRoam = opts.autoRoam !== false
      && !leaderPos
      && (opts.autoSeek || daTau.activeQuest || this.inVuotAiCombat)
      && this.activeLongNguStageId === null
      && this.activeSatThuBossId === null
      && (opts.autoMonster !== false || !!opts.autoPk);
    if (canRoam) {
      this.roamForTargets(now, self);
      return;
    }
    this.roam = null;
    const anchorDist = isoDistance(self.x, self.y, this.anchor.x, this.anchor.y);
    if (opts.autoReturn && !opts.autoSeek && !leaderPos && anchorDist > 60 && now - this.lastReturn > RETURN_GAP_MS) {
      if (anchorDist > AUTO_MOUNT_TRAVEL_DIST) this.ensureMount(now, self, true);
      this.lastReturn = now;
      this.host.move(this.anchor.x, this.anchor.y);
    }
  }

  /** Invite the nearest living unteamed player on the same map when unteamed or acting as team leader with open slots. */
  private maybeInviteTeam(now: number, self: AutoActor): void {
    if (!this.host.teamInvite || self.state.hp <= 0 || self.state.stallTitle || self.state.battleCamp) return;
    if (now - this.lastTeamInviteAt < AUTO_TEAM_INVITE_GAP_MS) return;
    const team = this.host.teamState ? this.host.teamState() : undefined;
    if (self.state.team) {
      if (!self.state.teamLeader) return;
      if (team !== undefined && (!team || team.id !== self.state.team || team.members.length >= MAX_TEAM)) return;
    } else if (team && team.members.length >= MAX_TEAM) {
      return;
    }
    for (const [name, until] of this.invitedPlayers) {
      if (until <= now) this.invitedPlayers.delete(name);
    }
    const members = new Set(team?.members.map(m => m.name) ?? []);
    const outstanding = [...this.invitedPlayers.keys()].filter(name => !members.has(name)).length;
    if ((team?.members.length ?? 1) + outstanding >= MAX_TEAM) return;

    let best: { name: string; dist: number } | null = null;
    for (const v of this.host.actors()) {
      const name = v.state.name;
      if (
        v.isSelf || v.state.kind !== 'player' || v.state.hp <= 0 || v.state.team
        || v.state.stallTitle || v.state.battleCamp || !name || name === self.state.name
        || members.has(name) || this.invitedPlayers.has(name)
      ) continue;
      const dist = isoDistance(self.x, self.y, v.x, v.y);
      if (!best || dist < best.dist || (dist === best.dist && name.localeCompare(best.name) < 0)) {
        best = { name, dist };
      }
    }
    if (!best) return;
    this.lastTeamInviteAt = now;
    this.invitedPlayers.set(best.name, now + AUTO_TEAM_INVITE_TARGET_GAP_MS);
    this.host.teamInvite(best.name);
  }

  /** Locate the alive team leader on the current map (AOI actors first, then optional mapMarkers fallback). */
  private resolveTeamLeaderPos(self: AutoActor): Point | null {
    if (self.state.teamLeader) return null;
    const teamId = self.state.team;
    if (teamId) {
      for (const v of this.host.actors()) {
        if (!v.isSelf && v.state.kind === 'player' && v.state.team === teamId && v.state.teamLeader && v.state.hp > 0) {
          return { x: v.x, y: v.y };
        }
      }
    }
    return this.host.teamLeaderPos?.() ?? null;
  }

  /**
   * Directional patrol/roam when `autoSeek` (or an active Dã Tẩu quest) is enabled and no targets are currently visible
   * within AOI. Keeps a steady heading with gentle drift, turns sharply when stalled, and steers back inside map bounds.
   */
  private roamForTargets(now: number, self: AutoActor): void {
    this.anchor = { x: self.x, y: self.y };
    const prev = this.roam;
    let stalled = false;
    if (prev) {
      const arrived = isoDistance(self.x, self.y, prev.x, prev.y) <= AUTO_ROAM_ARRIVE_DIST;
      stalled = now - Math.max(this.moved.at, prev.startedAt) >= AUTO_ROAM_STALL_MS;
      const expired = now >= prev.until;
      if (!arrived && !stalled && !expired) return;
    }
    if (now - this.lastRoamMove < AUTO_ROAM_MOVE_GAP_MS) return;

    if (this.roamHeading === null) {
      this.roamHeading = Math.random() * Math.PI * 2 - Math.PI;
    } else if (prev && stalled) {
      this.roamTurnSign = -this.roamTurnSign;
      this.roamHeading += this.roamTurnSign * (Math.PI * 0.6 + Math.random() * Math.PI * 0.35);
    } else {
      this.roamHeading += (Math.random() - 0.5) * (Math.PI / 3);
    }

    const mapId = this.host.mapId?.();
    const map = mapId ? MAPS[mapId] : undefined;
    let step = AUTO_ROAM_STEP;
    let destX: number;
    let destY: number;

    if (map) {
      const { width, height } = map.raw.size;
      step = Math.min(AUTO_ROAM_STEP, Math.max(300, Math.min(width, height * 2) * 0.35));
      const marginX = Math.min(256, width * 0.1);
      const marginY = Math.min(128, height * 0.1);
      let rx = self.x + Math.cos(this.roamHeading) * step;
      let ry = self.y + (Math.sin(this.roamHeading) * step) / 2;
      if (rx < marginX || rx > width - marginX || ry < marginY || ry > height - marginY) {
        const toCenter = Math.atan2((height / 2 - self.y) * 2, width / 2 - self.x);
        this.roamHeading = toCenter + (Math.random() - 0.5) * (Math.PI / 3);
        rx = self.x + Math.cos(this.roamHeading) * step;
        ry = self.y + (Math.sin(this.roamHeading) * step) / 2;
      }
      destX = Math.round(Math.max(marginX, Math.min(width - marginX, rx)));
      destY = Math.round(Math.max(marginY, Math.min(height - marginY, ry)));
    } else {
      destX = Math.round(self.x + Math.cos(this.roamHeading) * step);
      destY = Math.round(self.y + (Math.sin(this.roamHeading) * step) / 2);
    }

    this.roamHeading = Math.atan2(Math.sin(this.roamHeading), Math.cos(this.roamHeading));
    if (isoDistance(self.x, self.y, destX, destY) > AUTO_MOUNT_TRAVEL_DIST) {
      this.ensureMount(now, self, true);
    }
    this.roam = { x: destX, y: destY, startedAt: now, until: now + AUTO_ROAM_LEG_MAX_MS };
    this.lastRoamMove = now;
    this.moved = { x: self.x, y: self.y, at: now };
    this.host.move(destX, destY);
  }

  private countNearbyCrowd(self: AutoActor): { allies: number; outsiders: number; mobs: number; avgX: number; avgY: number } {
    let allies = 0;
    let outsiders = 0;
    let mobs = 0;
    let sumX = 0;
    let sumY = 0;
    const myTeam = self.state.team ?? '';
    for (const a of this.host.actors()) {
      if (a.isSelf || a.state.hp <= 0) continue;
      if (isoDistance(self.x, self.y, a.x, a.y) > AUTO_QUIET_CHECK_RADIUS) continue;
      if (a.state.kind === 'monster') {
        if (!DUMMY_SPRITES.has(a.state.sprite)) mobs++;
        continue;
      }
      if (a.state.kind !== 'player') continue;
      if (myTeam && a.state.team === myTeam) {
        allies++;
      } else {
        outsiders++;
        sumX += a.x;
        sumY += a.y;
      }
    }
    return {
      allies,
      outsiders,
      mobs,
      avgX: outsiders > 0 ? sumX / outsiders : self.x,
      avgY: outsiders > 0 ? sumY / outsiders : self.y,
    };
  }

  // ======================= town round =======================

  /**
   * In town (revived, out of potions, or started there): buy potions, sell junk, then return to the saved field point (autoReturnTraining), else choose a level-based field (autoMap)
   * — one step every TOWN_STEP_MS. With both travel options off, wait in town while retaining the enabled preference.
   */
  private town(now: number, opts: Settings): void {
    this.roam = null;
    const canSell = opts.autoJunk || opts.autoSellBlue || opts.autoSellAllBlue;
    if (!opts.autoMap && !opts.autoReturnTraining) {
      if (canSell && now - this.lastJunk > JUNK_GAP_MS) { this.lastJunk = now; this.sellJunk(opts); }
      return;
    }
    if (now < this.townNext) return;
    this.townNext = now + TOWN_STEP_MS;
    switch (this.townStep++) {
      case 0: if (canSell) this.sellJunk(opts); return;
      case 1: if (opts.autoBuyPotion) this.buyPotions('hp'); return;
      case 2: if (opts.autoBuyPotion) this.buyPotions('mp'); return;
      case 3: if (opts.autoLuckElixir && this.buyLuckElixirs()) return;
      default:
        if (opts.autoBuyPotion && this.potionCount('hp') === 0 && !this.canBuyHpPotion(opts)) {
          if (!this.townBlockedWarned) {
            this.townBlockedWarned = true;
            this.host.notice('Túi đầy hoặc không đủ điều kiện mua bình máu, tạm chờ trong thành.');
          }
          return;
        }
        this.townBlockedWarned = false;
        if (now >= this.nextTravel) { this.nextTravel = now + TRAVEL_GAP_MS; this.host.train(false, !!opts.autoReturnTraining); }
    }
  }

  /** Chạy một bước tiếp tế trong thành (bán đồ trước rồi mua thuốc), trả true nếu còn đang tiếp tế. */
  private townResupplyStep(now: number, opts: Settings): boolean {
    if (this.townStep >= 4 || (this.townStep >= 3 && !(opts.autoLuckElixir && this.needBuyLuckElixir()))) return false;
    if (now < this.townNext) return true;
    this.townNext = now + TOWN_STEP_MS;
    const canSell = opts.autoJunk || opts.autoSellBlue || opts.autoSellAllBlue;
    switch (this.townStep++) {
      case 0: if (canSell) this.sellJunk(opts); return true;
      case 1: if (opts.autoBuyPotion) this.buyPotions('hp'); return true;
      case 2: if (opts.autoBuyPotion) this.buyPotions('mp'); return true;
      case 3: if (opts.autoLuckElixir) this.buyLuckElixirs(); return true;
      default: return false;
    }
  }

  private getDaTauState(): { active: DaTauQuest | null; completedToday: number; shxtPieces: number } | null {
    const direct = this.host.daTauState?.();
    if (direct !== undefined) return direct;
    const st = this.host.activityState?.();
    return st ? { active: st.me.daTau.active, completedToday: st.me.daTau.completedToday, shxtPieces: st.shxtPieces } : null;
  }

  private syncActivities(now: number): void {
    if (now - this.lastDaTauSync >= 3000) {
      this.lastDaTauSync = now;
      this.host.activityAction?.({ op: 'sync' });
    }
  }

  /** Di chuyển về thành tới đứng cạnh NPC chỉ định; trả true nếu vẫn đang trên đường đi. */
  private walkToTownNpc(now: number, self: AutoActor, npc: Point | null, range: number): boolean {
    if (!this.host.safe() || !npc) {
      if (now >= this.nextTravel) {
        this.nextTravel = now + TRAVEL_GAP_MS;
        this.host.goTown();
      }
      return true;
    }
    const dist = isoDistance(self.x, self.y, npc.x, npc.y);
    if (dist > range - 30) {
      if (dist > AUTO_MOUNT_TRAVEL_DIST) this.ensureMount(now, self, true);
      if (now - this.lastQuestMove >= 800) {
        this.lastQuestMove = now;
        this.host.move(npc.x, npc.y);
      }
      return true;
    }
    return false;
  }

  private notifyVuotAiOnce(key: string, text: string): void {
    if (this.vuotAiNoticeKey === key) return;
    this.vuotAiNoticeKey = key;
    this.host.notice(text);
  }

  /**
   * Tự động báo danh & vào Vượt Ải (chỉ chạy đúng khung giờ `phase === 'signup'`, kể cả trong môi trường dev):
   * Về thành đứng cạnh Nhiếp Thí Trần → tiếp tế đầy đủ → gửi `vuotAiEnter`.
   */
  private handleVuotAi(now: number, self: AutoActor, opts: Settings): { handled: boolean } {
    if (!opts.autoVuotAi || !this.host.activityAction) return { handled: false };
    if (self.state.level < VUOTAI_MIN_LEVEL) return { handled: false };

    const st = this.host.activityState?.() ?? null;
    if (!st) {
      this.syncActivities(now);
      return { handled: true };
    }
    const limit = Math.min(VUOTAI_MAX_PER_DAY, Math.max(1, Math.round(opts.autoVuotAiLimit || VUOTAI_MAX_PER_DAY)));
    if (st.me.vuotAi.completedToday >= limit) {
      this.notifyVuotAiOnce('cap', `Auto Vượt Ải đã đạt giới hạn ${limit} lượt hôm nay.`);
      return { handled: false };
    }
    // Luôn tuân thủ đúng khung giờ báo danh (không tự bỏ qua giờ khi devTools bật).
    if (st.vuotAi.phase !== 'signup') {
      this.vuotAiNoticeKey = '';
      return { handled: false };
    }
    if (this.host.money() < VUOTAI_ENTRY_FEE) {
      this.notifyVuotAiOnce('money', `Auto Vượt Ải cần tối thiểu ${VUOTAI_ENTRY_FEE.toLocaleString('vi-VN')} lượng.`);
      return { handled: false };
    }
    if (st.satThuTokens < 1) {
      this.notifyVuotAiOnce('token', 'Auto Vượt Ải cần có 1 Sát Thủ Giản trong hành trang.');
      return { handled: false };
    }
    this.vuotAiNoticeKey = '';

    const curMapId = this.host.mapId?.() ?? 0;
    const npc = this.host.satThuNpc?.() ?? (curMapId ? getSatThuNpcRawPos(curMapId) : null);
    if (this.walkToTownNpc(now, self, npc, SATTHU_NPC_RANGE)) return { handled: true };
    if (this.townResupplyStep(now, opts)) return { handled: true };
    if (now - this.lastQuestAction >= 2000 && now >= this.nextTravel) {
      this.lastQuestAction = now;
      this.nextTravel = now + TRAVEL_GAP_MS;
      this.host.activityAction({ op: 'vuotAiEnter' });
    }
    return { handled: true };
  }

  /**
   * Tự động săn Boss Sát Thủ:
   * - Chưa nhận lệnh → về thành đứng cạnh Nhiếp Thí Trần nhận nhiệm vụ (`satthuAccept`).
   * - Đã có lệnh → tiếp tế, đứng cạnh Nhiếp Thí Trần dịch chuyển tới map (`satthuTeleport`), chạy tới tọa độ boss và tiêu diệt.
   */
  private handleLongNgu(now: number, self: AutoActor, opts: Settings): { handled: boolean } {
    if (!opts.autoLongNgu || !this.host.activityAction) return { handled: false };
    if (self.state.level < LONGNGU_MIN_LEVEL || !self.state.faction) return { handled: false };

    const st = this.host.activityState?.() ?? null;
    if (!st) {
      this.syncActivities(now);
      return { handled: true };
    }
    const ln = st.me.longNgu;
    if (!ln) {
      this.syncActivities(now);
      return { handled: true };
    }
    const active = ln.active ?? null;
    const curMapId = this.host.mapId?.() ?? 0;

    if (!active) {
      this.longNguDeaths = { stageId: '', count: 0 };
      const branch = pickNextAutoLongNguBranch(ln.branches, self.state.level, this.longNguPausedStages);
      if (!branch) return { handled: false };
      const npc = this.host.longNguNpc?.() ?? (curMapId ? getLongNguNpcRawPos(curMapId) : null);
      if (this.walkToTownNpc(now, self, npc, LONGNGU_NPC_RANGE)) return { handled: true };
      if (now - this.lastQuestAction >= 1200) {
        this.lastQuestAction = now;
        this.host.activityAction({ op: 'longnguAccept', branch });
      }
      return { handled: true };
    }

    if (this.longNguDeaths.stageId === active.stageId && this.longNguDeaths.count >= 3) {
      if (now - this.lastQuestAction >= 1200) {
        this.lastQuestAction = now;
        this.longNguPausedStages.add(active.stageId);
        this.longNguDeaths = { stageId: '', count: 0 };
        this.host.activityAction({ op: 'longnguCancel' });
        this.host.notice('Trọng thương 3 lần ở chặng Long Ngũ: tạm hủy để tiếp tục luyện công.');
      }
      return { handled: true };
    }

    if (active.killed) {
      const npc = this.host.longNguNpc?.() ?? (curMapId ? getLongNguNpcRawPos(curMapId) : null);
      if (this.walkToTownNpc(now, self, npc, LONGNGU_NPC_RANGE)) return { handled: true };
      if (opts.autoJunk || opts.autoSellBlue || opts.autoSellAllBlue) {
        const bag = this.host.bag();
        const used = bag.reduce((n, it) => n + (it ? 1 : 0), 0);
        if (bag.length > 0 && used / bag.length >= JUNK_CROWDED_RATIO) {
          this.sellJunk(opts);
        }
      }
      if (now - this.lastQuestAction >= 1200) {
        this.lastQuestAction = now;
        this.host.activityAction({ op: 'longnguComplete' });
      }
      return { handled: true };
    }

    const stage = LONGNGU_STAGE_BY_ID[active.stageId];
    if (!stage) return { handled: false };

    if (curMapId !== stage.mapId || this.host.safe()) {
      if (this.host.safe() && this.townResupplyStep(now, opts)) return { handled: true };
      if (now - this.lastQuestAction >= 2000 && now >= this.nextTravel) {
        this.lastQuestAction = now;
        this.nextTravel = now + TRAVEL_GAP_MS;
        this.host.activityAction({ op: 'longnguTeleport' });
      }
      return { handled: true };
    }

    this.activeLongNguStageId = stage.id;
    if (this.walkToLongNguBossIfHidden(now, self, stage.id)) return { handled: true };
    return { handled: false };
  }

  private walkToLongNguBossIfHidden(now: number, self: AutoActor, stageId: string): boolean {
    const stage = LONGNGU_STAGE_BY_ID[stageId];
    if (!stage) return false;
    const prefix = `ln_${stageId}_`;
    for (const v of this.host.actors()) {
      if (v.state.kind === 'monster' && v.state.hp > 0 && v.id.startsWith(prefix)) return false;
    }
    const sx = stage.x;
    const sy = stage.y;
    const dist = isoDistance(self.x, self.y, sx, sy);
    if (dist <= 350) return false;
    if (dist > AUTO_MOUNT_TRAVEL_DIST) this.ensureMount(now, self, true);
    if (now - this.lastQuestMove >= 1000) {
      this.lastQuestMove = now;
      this.host.move(sx, sy);
    }
    return true;
  }

  private handleSatThu(now: number, self: AutoActor, opts: Settings): { handled: boolean } {
    if (!opts.autoSatThu || !this.host.activityAction) return { handled: false };
    if (self.state.level < SATTHU_MIN_LEVEL) return { handled: false };

    const st = this.host.activityState?.() ?? null;
    if (!st) {
      this.syncActivities(now);
      return { handled: true };
    }
    const limit = Math.min(SATTHU_MAX_PER_DAY, Math.max(1, Math.round(opts.autoSatThuLimit || SATTHU_MAX_PER_DAY)));
    const bossId = st.me.satThu.targetBossId;
    if (!bossId && st.me.satThu.completedToday >= limit) {
      if (!this.satThuCapNotified) {
        this.satThuCapNotified = true;
        this.host.notice(`Auto Sát Thủ đã đạt giới hạn ${limit} lượt hôm nay.`);
      }
      return { handled: false };
    }
    this.satThuCapNotified = false;

    const curMapId = this.host.mapId?.() ?? 0;
    if (!bossId) {
      const npc = this.host.satThuNpc?.() ?? (curMapId ? getSatThuNpcRawPos(curMapId) : null);
      if (this.walkToTownNpc(now, self, npc, SATTHU_NPC_RANGE)) return { handled: true };
      if (now - this.lastQuestAction >= 1200) {
        this.lastQuestAction = now;
        this.host.activityAction({ op: 'satthuAccept' });
      }
      return { handled: true };
    }

    const boss = SATTHU_BY_ID[bossId];
    if (!boss) return { handled: false };

    if (curMapId !== boss.mapId) {
      const npc = this.host.satThuNpc?.() ?? (curMapId ? getSatThuNpcRawPos(curMapId) : null);
      if (this.walkToTownNpc(now, self, npc, SATTHU_NPC_RANGE)) return { handled: true };
      if (this.townResupplyStep(now, opts)) return { handled: true };
      if (now - this.lastQuestAction >= 2000 && now >= this.nextTravel) {
        this.lastQuestAction = now;
        this.nextTravel = now + TRAVEL_GAP_MS;
        this.host.activityAction({ op: 'satthuTeleport' });
      }
      return { handled: true };
    }

    this.activeSatThuBossId = bossId;
    if (this.walkToSatThuBossIfHidden(now, self, bossId)) return { handled: true };
    return { handled: false };
  }

  private walkToSatThuBossIfHidden(now: number, self: AutoActor, bossId: number): boolean {
    const boss = SATTHU_BY_ID[bossId];
    if (!boss) return false;
    const prefix = `st_${bossId}_`;
    for (const v of this.host.actors()) {
      if (v.state.kind === 'monster' && v.state.hp > 0 && v.id.startsWith(prefix)) return false;
    }
    const meta = MAPS[boss.mapId];
    if (!meta) return false;
    const sx = Math.round(meta.raw.size.width * boss.rx);
    const sy = Math.round(meta.raw.size.height * boss.ry);
    const dist = isoDistance(self.x, self.y, sx, sy);
    if (dist <= 350) return false;
    if (dist > AUTO_MOUNT_TRAVEL_DIST) this.ensureMount(now, self, true);
    if (now - this.lastQuestMove >= 1000) {
      this.lastQuestMove = now;
      this.host.move(sx, sy);
    }
    return true;
  }

  /**
   * Tự động làm nhiệm vụ Dã Tẩu:
   * - Cần nhận mới hoặc đã hoàn thành tiến độ → về thành, đi tới sát NPC Dã Tẩu để nhận / trả.
   * - Đang làm nhiệm vụ → tiếp tế trong thành (nếu đang ở thành) rồi dịch chuyển tới map nhiệm vụ (hoặc bãi luyện).
   */
  private cancelDaTauQuest(now: number, shxtPieces: number, reason: string): void {
    if (now - this.lastDaTauAction < 1200) return;
    this.lastDaTauAction = now;
    if (shxtPieces >= DATAU_SHXT_CANCEL_COST) {
      this.host.activityAction?.({ op: 'datauCancelShxt' });
      this.host.notice(`${reason}: dùng ${DATAU_SHXT_CANCEL_COST} Mảnh SHXT hủy giữ chuỗi để đổi nhiệm vụ khác.`);
    } else {
      this.host.activityAction?.({ op: 'datauCancel' });
      this.host.notice(`${reason}: tự động hủy để đổi nhiệm vụ khác.`);
    }
  }

  private handleDaTau(now: number, self: AutoActor, opts: Settings): { handled: boolean; activeQuest: boolean } {
    if (!opts.autoDaTau || !this.host.activityAction) return { handled: false, activeQuest: false };
    if (self.state.level < DATAU_MIN_LEVEL || !self.state.faction) return { handled: false, activeQuest: false };
    const curMapId = this.host.mapId?.() ?? 0;
    if (curMapId && (isPldBoatMap(curMapId) || isTkBattleMap(curMapId))) return { handled: false, activeQuest: false };

    const dt = this.getDaTauState();
    if (!dt) {
      this.syncActivities(now);
      return { handled: true, activeQuest: false };
    }
    if (!dt.active && dt.completedToday >= DATAU_MAX_PER_DAY) {
      if (!this.daTauCapNotified) {
        this.daTauCapNotified = true;
        this.host.notice(`Đã hoàn thành tối đa ${DATAU_MAX_PER_DAY} nhiệm vụ Dã Tẩu hôm nay.`);
      }
      return { handled: false, activeQuest: false };
    }
    this.daTauCapNotified = false;

    const q = dt.active;
    if (!q) {
      this.daTauDeaths = { questId: '', count: 0 };
      this.daTauProgress = { questId: '', progress: -1, lastAt: 0 };
      this.daTauStallQuestId = '';
      this.daTauInspectedStalls.clear();
      this.daTauPendingStall = null;
      this.daTauStallVisitedCities.clear();
    } else {
      if (this.daTauDeaths.questId !== q.id) this.daTauDeaths = { questId: q.id, count: 0 };
      if (this.daTauStallQuestId !== q.id) {
        this.daTauStallQuestId = q.id;
        this.daTauInspectedStalls.clear();
        this.daTauPendingStall = null;
        this.daTauStallVisitedCities.clear();
      }
    }
    const bagItemQty = q?.kind === 'item' ? countDaTauItemInBag(this.host.bag(), q.itemId) : undefined;
    const prog = q ? getDaTauProgress(q, this.host.money(), bagItemQty) : null;
    if (q && prog) {
      if (this.daTauProgress.questId !== q.id) {
        this.daTauProgress = { questId: q.id, progress: prog.current, lastAt: now };
      } else if (prog.current > this.daTauProgress.progress) {
        this.daTauProgress.progress = prog.current;
        this.daTauProgress.lastAt = now;
      }
    }
    if (q && !prog?.completed && this.daTauDeaths.questId === q.id && this.daTauDeaths.count >= AUTO_DATAU_MAX_DEATHS) {
      this.cancelDaTauQuest(now, dt.shxtPieces, `Nhiệm vụ Dã Tẩu quá khó (trọng thương ${AUTO_DATAU_MAX_DEATHS} lần)`);
      return { handled: true, activeQuest: false };
    }
    if (q && !prog?.completed) {
      const limit = AUTO_DATAU_STALL_TIMEOUT_MS[q.kind] ?? 5 * 60_000;
      if (this.daTauProgress.questId === q.id && now - this.daTauProgress.lastAt >= limit) {
        this.cancelDaTauQuest(now, dt.shxtPieces, 'Nhiệm vụ Dã Tẩu quá lâu không có tiến độ');
        return { handled: true, activeQuest: false };
      }
    }
    const needsNpc = !q || Boolean(prog?.completed);

    if (needsNpc) {
      const npc = this.host.daTauNpc?.() ?? null;
      if (!this.host.safe() || !npc) {
        if (now >= this.nextTravel) {
          this.nextTravel = now + TRAVEL_GAP_MS;
          this.host.goTown();
        }
        return { handled: true, activeQuest: false };
      }
      const dist = isoDistance(self.x, self.y, npc.x, npc.y);
      if (dist > DATAU_NPC_RANGE - 30) {
        if (dist > AUTO_MOUNT_TRAVEL_DIST) this.ensureMount(now, self, true);
        if (now - this.lastDaTauMove >= 800) {
          this.lastDaTauMove = now;
          this.host.move(npc.x, npc.y);
        }
        return { handled: true, activeQuest: false };
      }
      if (now - this.lastDaTauAction >= 1200) {
        this.lastDaTauAction = now;
        if (!q) {
          this.host.activityAction({ op: 'datauAccept' });
        } else {
          this.host.activityAction({ op: 'datauComplete', rewardChoice: opts.autoDaTauReward ?? 'exp' });
        }
      }
      return { handled: true, activeQuest: false };
    }

    if (q && q.kind === 'item' && q.itemId && !prog?.completed) {
      const itemId = q.itemId;
      // 1. Mua tại Thợ Rèn nếu bật tùy chọn, Thợ Rèn có bán và đủ ngân lượng
      if (opts.autoDaTauBuySmith && SHOP_OF[itemId] === 'smith') {
        const def = ITEMS[itemId];
        if (def && this.host.money() >= def.price) {
          const smith = this.host.smithNpc?.() ?? null;
          if (!this.host.safe() || !smith) {
            if (now >= this.nextTravel) {
              this.nextTravel = now + TRAVEL_GAP_MS;
              this.host.goTown();
            }
            return { handled: true, activeQuest: false };
          }
          const dist = isoDistance(self.x, self.y, smith.x, smith.y);
          if (dist > DATAU_NPC_RANGE - 30) {
            if (dist > AUTO_MOUNT_TRAVEL_DIST) this.ensureMount(now, self, true);
            if (now - this.lastDaTauMove >= 800) {
              this.lastDaTauMove = now;
              this.host.move(smith.x, smith.y);
            }
            return { handled: true, activeQuest: false };
          }
          if (now - this.lastDaTauBuy >= 1500) {
            this.lastDaTauBuy = now;
            this.host.buy(itemId, 1);
          }
          return { handled: true, activeQuest: false };
        }
      }

      // 2. Tìm mua tại sạp hàng người chơi / bot khác trong thành
      if (opts.autoDaTauBuyStall && this.host.stallInspect && this.host.stallBuy && this.host.stallDetail) {
        const pending = this.daTauPendingStall as { sellerId: string; prevVersion: number; sentAt: number } | null;
        if (pending) {
          const st = this.host.stallDetail();
          const detail = st.detail;
          if (st.version !== pending.prevVersion && detail && detail.charId === pending.sellerId && detail.open) {
            this.daTauPendingStall = null;
            let pick: { uid: string; price: number; currency: TradeCurrency } | null = null;
            const maxMoney = this.host.money();
            for (const it of detail.items) {
              if (!it || it.def !== itemId) continue;
              const sp = detail.prices[it.uid];
              if (!sp || sp.currency !== 'money' || sp.price <= 0 || sp.price > maxMoney) continue;
              if (!pick || sp.price < pick.price) {
                pick = { uid: it.uid, price: sp.price, currency: sp.currency };
              }
            }
            if (pick && now - this.lastDaTauBuy >= 1500) {
              this.lastDaTauBuy = now;
              this.host.stallBuy(detail.charId, pick.uid, pick.price, pick.currency);
            }
            return { handled: true, activeQuest: false };
          }
          if (now - pending.sentAt >= 4000) {
            this.daTauPendingStall = null;
          } else {
            return { handled: true, activeQuest: false };
          }
        }

        if (!this.host.safe()) {
          if (now >= this.nextTravel) {
            this.nextTravel = now + TRAVEL_GAP_MS;
            this.host.goTown();
          }
          return { handled: true, activeQuest: false };
        }

        let nearestStall: AutoActor | null = null;
        let nearestDist = Infinity;
        for (const a of this.host.actors()) {
          if (a.state.kind !== 'player' || a.id === self.id || !a.state.stallTitle) continue;
          const inspectedAt = this.daTauInspectedStalls.get(a.id) ?? -Infinity;
          if (now - inspectedAt < 60_000) continue;
          const d = isoDistance(self.x, self.y, a.x, a.y);
          if (d < nearestDist) {
            nearestDist = d;
            nearestStall = a;
          }
        }

        if (nearestStall) {
          if (nearestDist > 140) {
            if (nearestDist > AUTO_MOUNT_TRAVEL_DIST) this.ensureMount(now, self, true);
            if (now - this.lastDaTauMove >= 800) {
              this.lastDaTauMove = now;
              this.host.move(nearestStall.x, nearestStall.y);
            }
            return { handled: true, activeQuest: false };
          }
          if (now - this.lastDaTauBuy >= 1500) {
            this.lastDaTauBuy = now;
            this.daTauInspectedStalls.set(nearestStall.id, now);
            this.daTauPendingStall = {
              sellerId: nearestStall.id,
              prevVersion: this.host.stallDetail().version,
              sentAt: now,
            };
            this.host.stallInspect(nearestStall.id);
          }
          return { handled: true, activeQuest: false };
        }

        if (this.host.teleport && this.host.money() > 0) {
          if (curMapId) this.daTauStallVisitedCities.add(curMapId);
          const stallCities = [78, 1];
          const nextCity = stallCities.find(id => !this.daTauStallVisitedCities.has(id));
          if (nextCity) {
            if (now >= this.nextTravel) {
              this.nextTravel = now + TRAVEL_GAP_MS;
              this.host.teleport(nextCity);
            }
            return { handled: true, activeQuest: false };
          }
        }
        // Phương án A: không mua được ở Thợ Rèn lẫn sạp hàng các thành -> tự hủy ngay để tránh lặp về thành <-> ra bãi
        this.cancelDaTauQuest(now, dt.shxtPieces, `Không tìm mua được ${ITEMS[itemId]?.name ?? itemId} tại Thợ Rèn và sạp hàng`);
        return { handled: true, activeQuest: false };
      }
    }

    if (q.mapId) {
      if (curMapId !== q.mapId) {
        if (this.host.safe() && this.townResupplyStep(now, opts)) return { handled: true, activeQuest: true };
        if (now >= this.nextTravel) {
          this.nextTravel = now + TRAVEL_GAP_MS;
          this.host.teleport?.(q.mapId);
        }
        return { handled: true, activeQuest: true };
      }
      return { handled: false, activeQuest: true };
    }

    if (this.host.safe()) {
      if (this.townResupplyStep(now, opts)) return { handled: true, activeQuest: true };
      if (now >= this.nextTravel) {
        this.nextTravel = now + TRAVEL_GAP_MS;
        this.host.train(false, !!opts.autoReturnTraining);
      }
      return { handled: true, activeQuest: true };
    }
    return { handled: false, activeQuest: true };
  }

  /** Chế độ Nhặt rác khi nghèo: tiếp quản luồng Auto, sang bãi đông nhặt mọi thứ rồi về thành bán cho tới khi đủ tiền mục tiêu. */
  private handleScavenge(now: number, self: AutoActor, opts: Settings): boolean {
    if (!opts.autoScavenge) {
      this.setScavenging(false);
      return false;
    }
    const money = this.host.money();
    if (!this.scavenging) {
      if (money >= opts.autoScavengeMinMoney) return false;
      if (this.potionCount('hp') > 0) return false;
      this.setScavenging(true, now);
      this.focus = this.engaged = this.target = null;
      this.roam = null;
      this.requestedTargets.clear();
      this.host.notice(`Ngân lượng thấp: kích hoạt chế độ Nhặt rác (mục tiêu ${opts.autoScavengeTargetMoney} lượng).`);
    } else if (money >= opts.autoScavengeTargetMoney) {
      this.setScavenging(false);
      this.townStep = 0;
      this.host.notice('Đạt mục tiêu ngân lượng: quay lại luyện công.');
      return false;
    }

    // Khi đang Nhặt rác, không đi theo đội trưởng và tự rời tổ đội nếu mình là đội trưởng.
    this.followingLeader = false;
    const tm = this.host.teamState?.();
    const isTeamLeader = Boolean(self.state.teamLeader || (tm && self.state.name && tm.leader === self.state.name));
    if (isTeamLeader && now - this.lastScavengeTeamLeave >= AUTO_SCAVENGE_TEAM_LEAVE_GAP_MS) {
      this.lastScavengeTeamLeave = now;
      this.host.teamLeave?.();
    }

    if (this.host.safe()) {
      if (now < this.townNext) return true;
      this.townNext = now + TOWN_STEP_MS;
      if (!this.scavengeTownSold) {
        this.sellJunk({ ...opts, autoJunk: true, autoSellBlue: true });
        this.scavengeTownSold = true;
        return true;
      }
      if (now >= this.nextTravel) {
        this.nextTravel = now + TRAVEL_GAP_MS;
        this.host.train(false, false, true, this.scavengeVisitedMaps.length ? [...this.scavengeVisitedMaps] : undefined);
      }
      return true;
    }

    this.scavengeTownSold = false;
    const curMapId = this.host.mapId?.() ?? 0;
    if (curMapId && curMapId !== this.scavengeMapId) {
      this.scavengeMapId = curMapId;
      this.scavengeMapEnteredAt = now;
      this.scavengeLastLootAt = now;
      this.scavengeVisitedMaps = [...this.scavengeVisitedMaps.filter(id => id !== curMapId), curMapId].slice(-AUTO_SCAVENGE_VISITED_LIMIT);
    } else if (this.scavengeMapEnteredAt === 0) {
      this.scavengeMapEnteredAt = now;
      this.scavengeLastLootAt = now;
    }

    // Nếu vẫn còn bình máu dự phòng trong túi thì vẫn uống khi thấp, nhưng không goTown() vì hết máu.
    if (this.potionCount('hp') > 0) this.drink(now, self, 'hp', opts.autoHp, { ...opts, autoBuyPotion: false });

    const bag = this.host.bag();
    const used = bag.reduce((n, it) => n + (it ? 1 : 0), 0);
    if (bag.length > 0 && used / bag.length >= AUTO_SCAVENGE_BAG_FULL_RATIO && now >= this.nextTravel) {
      this.nextTravel = now + TRAVEL_GAP_MS;
      this.host.notice('Túi đầy: về thành bán đồ nhặt rác.');
      this.host.goTown();
      return true;
    }

    this.ensureMount(now, self, true);
    const scavengeOpts: Settings = { ...opts, autoPickup: true, autoMoney: true, autoLoot: 'all' };
    const prevInRangePick = this.lastInRangePick;
    this.pickInRange(now, self, scavengeOpts);
    if (this.lastInRangePick !== prevInRangePick) this.scavengeLastLootAt = now;
    if (this.pick(now, self, AUTO_LOOT_PRIORITY_RADIUS, false, scavengeOpts)) {
      this.scavengeLastLootAt = now;
      return true;
    }

    // Đảo sang bãi đông người khác nếu quá lâu không nhặt được gì hoặc ở 1 map quá 2 phút.
    if (
      now >= this.nextTravel
      && (now - this.scavengeLastLootAt >= AUTO_SCAVENGE_ROTATE_MS || now - this.scavengeMapEnteredAt >= AUTO_SCAVENGE_MAX_STAY_MS)
    ) {
      this.nextTravel = now + TRAVEL_GAP_MS;
      this.scavengeLastLootAt = now;
      this.scavengeMapEnteredAt = now;
      const exclude = curMapId
        ? [...this.scavengeVisitedMaps.filter(id => id !== curMapId), curMapId].slice(-AUTO_SCAVENGE_VISITED_LIMIT)
        : [...this.scavengeVisitedMaps];
      this.host.train(true, false, true, exclude.length ? exclude : undefined);
      return true;
    }

    // Ưu tiên chạy lại gần cụm người chơi đang đánh quái (bỏ qua người đang Nhặt rác) để nhặt đồ rơi bỏ lại.
    let nearestPlayer: AutoActor | undefined;
    let nearestDist = Infinity;
    for (const v of this.host.actors()) {
      if (v.isSelf || v.state.kind !== 'player' || v.state.hp <= 0 || v.state.scavenging) continue;
      const d = isoDistance(self.x, self.y, v.x, v.y);
      if (d < nearestDist) { nearestPlayer = v; nearestDist = d; }
    }
    if (nearestPlayer && nearestDist > 350) {
      if (now - this.lastScavengeMove >= AUTO_SCAVENGE_CROWD_MOVE_GAP_MS) {
        this.lastScavengeMove = now;
        this.host.move(nearestPlayer.x, nearestPlayer.y);
      }
      return true;
    }

    this.roamForTargets(now, self);
    return true;
  }

  private potionCount(stat: PotionStat): number {
    return this.host.bag().reduce((n, it) => n + (potionTotal(itemDef(it), stat) > 0 ? itemQty(it) : 0), 0);
  }

  /**
   * Mua bình hồi phục phù hợp với lượng máu/nội lực tối đa và ngân sách; khi thiếu tiền sẽ tự hạ bậc
   * và hạ dần số lượng `n` để tránh rơi về 0 bình trong túi.
   */
  private buyPotions(stat: PotionStat): void {
    const have = this.potionCount(stat);
    if (have >= POTION_BUY[stat]) return;
    const bag = [...this.host.bag()];
    const potionRoom = Math.max(0, MAX_BAG_POTIONS - bagPotionCount(bag));
    const need = Math.min(POTION_BUY[stat] - have, potionRoom);
    if (need <= 0) return;
    const money = this.host.money();
    const budget = money * POTION_BUDGET;
    const pool = SHOP_ITEMS.drug
      .filter(d => potionTotal(d, stat) > 0 && potionTotal(d, stat === 'hp' ? 'mp' : 'hp') === 0)
      .sort((a, b) => potionTotal(a, stat) - potionTotal(b, stat));
    if (!pool.length) return;

    const self = this.host.self();
    const maxPool = self ? (stat === 'hp' ? self.state.maxHp : self.state.maxMp) : 0;
    let capIdx = pool.length - 1;
    if (maxPool > 0) {
      const targetHeal = Math.max(200, maxPool * 0.45);
      const fitIdx = pool.findIndex(d => potionTotal(d, stat) >= targetHeal);
      if (fitIdx >= 0) capIdx = fitIdx;
    }

    for (let i = capIdx; i >= 0; i--) {
      const item = pool[i];
      const room = roomFor(bag, item, need);
      if (room <= 0) continue;
      const qty = Math.min(need, room);
      if (item.price * qty <= budget) {
        this.host.buy(item.id, qty);
        return;
      }
    }

    const cheapest = pool[0];
    const room = roomFor(bag, cheapest, need);
    if (room <= 0) {
      this.host.notice(`Hành trang đầy, không thể mua thêm thuốc ${STAT_NAMES[stat]}.`);
      return;
    }
    const maxNeed = Math.min(need, room);
    let qty = Math.min(maxNeed, Math.floor(budget / cheapest.price));
    if (qty === 0 && have === 0 && money >= cheapest.price) {
      qty = Math.min(maxNeed, 5, Math.floor(money / cheapest.price));
    }
    if (qty > 0) {
      this.host.buy(cheapest.id, qty);
      return;
    }
    this.host.notice(`Không đủ ngân lượng mua thuốc ${STAT_NAMES[stat]}.`);
  }

  private reservedPotionCells(opts: Settings): number {
    if (!opts.autoBuyPotion) return 0;
    return (this.potionCount('hp') === 0 ? 1 : 0) + (this.potionCount('mp') === 0 ? 1 : 0);
  }

  private canBuyHpPotion(opts: Settings): boolean {
    const hpPool = SHOP_ITEMS.drug
      .filter(d => potionTotal(d, 'hp') > 0 && potionTotal(d, 'mp') === 0)
      .sort((a, b) => a.price - b.price);
    const cheapestHp = hpPool[0];
    if (!cheapestHp || this.host.money() < cheapestHp.price) return false;
    const bag = [...this.host.bag()];
    if (roomFor(bag, cheapestHp, 1) > 0) return true;
    return this.collectJunkIndices(opts, true).length > 0;
  }

  private itemCount(defId: string): number {
    return this.host.bag().reduce((n, it) => n + (it?.def === defId ? itemQty(it) : 0), 0);
  }

  private hasFreeBagCell(): boolean {
    return this.host.bag().some(it => !it);
  }

  private isLuckBuffActive(kind: LuckElixirKind, wallNow: number): boolean {
    const entry = this.host.luckBuffs?.()?.[kind];
    return Boolean(entry && entry.until > wallNow && entry.luck > 0);
  }

  private needBuyLuckElixir(): boolean {
    const money = this.host.money();
    const hasFree = this.hasFreeBagCell();
    for (const kind of LUCK_ELIXIR_ORDER) {
      const def = ITEMS[kind];
      if (!def || def.price <= 0) continue;
      const have = this.itemCount(kind);
      if (have >= LUCK_ELIXIR_TARGET[kind]) continue;
      if (have === 0 && !hasFree) continue;
      if (money >= def.price + LUCK_ELIXIR_MIN_RESERVE) return true;
    }
    return false;
  }

  private buyLuckElixirs(): boolean {
    let remainingMoney = this.host.money();
    let freeCells = this.host.bag().reduce((n, it) => n + (it ? 0 : 1), 0);
    let boughtAny = false;
    for (const kind of LUCK_ELIXIR_ORDER) {
      const def = ITEMS[kind];
      if (!def || def.price <= 0) continue;
      const have = this.itemCount(kind);
      const need = LUCK_ELIXIR_TARGET[kind] - have;
      if (need <= 0) continue;
      if (have === 0 && freeCells <= 0) continue;
      const affordable = Math.floor((remainingMoney - LUCK_ELIXIR_MIN_RESERVE) / def.price);
      const qty = Math.min(need, affordable);
      if (qty <= 0) continue;
      this.host.buy(def.id, qty);
      remainingMoney -= qty * def.price;
      if (have === 0) freeCells--;
      boughtAny = true;
    }
    return boughtAny;
  }

  private maintainLuckElixirs(now: number, self: AutoActor, opts: Settings, canGoTown: boolean): boolean {
    if (!opts.autoLuckElixir || self.state.hp <= 0 || self.state.stallTitle || this.host.safe()) return false;
    const curMapId = this.host.mapId?.() ?? 0;
    if (curMapId && isTkBattleMap(curMapId)) return false;

    const wallNow = this.host.wallNow?.() ?? Date.now();
    let missingInBag = false;
    for (const kind of LUCK_ELIXIR_ORDER) {
      if (this.isLuckBuffActive(kind, wallNow)) continue;
      const idx = this.host.bag().findIndex(it => it?.def === kind);
      if (idx >= 0) {
        if (now - this.lastLuckElixirUse >= LUCK_ELIXIR_USE_GAP_MS && now - this.luckElixirTried[kind] >= LUCK_ELIXIR_RETRY_MS) {
          this.lastLuckElixirUse = now;
          this.luckElixirTried[kind] = now;
          this.host.use(idx);
        }
        return false;
      }
      missingInBag = true;
    }

    if (
      missingInBag
      && canGoTown
      && now >= this.nextTravel
      && now - this.lastLuckElixirTownTrip >= LUCK_ELIXIR_TOWN_TRIP_GAP_MS
      && this.needBuyLuckElixir()
    ) {
      this.nextTravel = now + TRAVEL_GAP_MS;
      this.lastLuckElixirTownTrip = now;
      this.host.notice('Về thành mua thuốc tăng May mắn (Thiên Sơn Bảo Lộ / Quế Hoa Tửu).');
      this.host.goTown();
      return true;
    }
    return false;
  }

  // ======================= potions =======================

  /**
   * Drink a potion for `stat` when it is under `pct` % (Nội lực also under twice `need`, the main skill's cost) and the last
   * one has finished pumping (or the bar is under half of `pct`). The smallest potion that fills what is missing, else the
   * biggest. None left: back to town for more (autoBuyPotion + either travel option).
   */
  private drink(now: number, self: AutoActor, stat: PotionStat, pct: number, opts: Settings, need = 0, minimum = 0): void {
    const cur = stat === 'hp' ? self.state.hp : self.state.mp;
    const max = stat === 'hp' ? self.state.maxHp : self.state.maxMp;
    const p = this.potion[stat];
    if (now >= p.until) p.burst = 0;
    const low = (pct && cur * 100 < max * pct) || (need > 0 && cur < need * 2) || cur < minimum;
    if (!low || max <= 0) return;
    const rush = cur * 100 < max * pct / 2 && now - p.at >= POTION_RUSH_GAP_MS;
    const burstMax = stat === 'hp' && opts.autoHpMode === 'burst'
      ? Math.max(2, Math.min(3, Math.round(opts.autoHpBurstCount || 2)))
      : 1;
    const burstNext = burstMax > 1 && p.burst < burstMax && now - p.at >= POTION_BURST_GAP_MS;
    if (now < p.until && !burstNext && !rush) return;
    const missing = max - cur;
    let best = -1, bestTotal = 0;
    this.host.bag().forEach((it, i) => {
      const total = potionTotal(itemDef(it), stat);
      if (total <= 0) return;
      const better = best < 0 || (total >= missing ? bestTotal < missing || total < bestTotal : bestTotal < missing && total > bestTotal);
      if (better) { best = i; bestTotal = total; }
    });
    if (best < 0) {
      const curMapId = this.host.mapId?.() ?? 0;
      const lockedInInstance = Boolean(curMapId && (isVuotAiMap(curMapId) || isPldBoatMap(curMapId)));
      const wantTown = stat === 'hp' && opts.autoBuyPotion && !lockedInInstance
        && (opts.autoMap || opts.autoReturnTraining || opts.autoDaTau || opts.autoSatThu);
      if (wantTown && !this.canBuyHpPotion(opts)) {
        if (!p.warned) {
          p.warned = true;
          this.host.notice('Hết thuốc Sinh lực nhưng túi đầy hoặc không đủ ngân lượng để mua thêm.');
        }
        return;
      }
      if (!p.warned) this.host.notice(`Hết thuốc ${STAT_NAMES[stat]} trong hành trang.`);
      p.warned = true;
      if (wantTown && now >= this.nextTravel) {
        this.nextTravel = now + TRAVEL_GAP_MS;
        this.host.notice('Về thành mua thuốc.');
        this.host.goTown();
      }
      return;
    }
    p.burst = now >= p.until ? 1 : p.burst + 1;
    p.warned = false;
    p.at = now;
    p.until = now + potionMs(itemDef(this.host.bag()[best])) + POTION_SLACK_MS;
    this.host.use(best);
  }

  // ======================= skills =======================

  private waitForUtility(now: number, self: AutoActor): boolean {
    const pending = this.utility;
    if (!pending) return false;
    const actor = pending.target ? this.find(pending.target) : self;
    const skill = getSkill(pending.skill);
    const active = new Set(actor?.state.states ?? []);
    const applied = [pending.skill, skill?.events?.start, skill?.child].some(id => id !== undefined && active.has(id));
    if (self.state.anim && self.state.anim !== 'idle') pending.seenBusy = true;
    const poseDone = (pending.seenBusy && self.state.anim === 'idle')
      || (pending.actionMs > 0 && now - pending.startedAt >= pending.actionMs + 200);
    if (!actor || actor.state.hp <= 0 || applied || poseDone || now >= pending.until) { this.utility = null; return false; }
    return true;
  }

  private waitForApplied(now: number, self: AutoActor, skill: number, target?: string): void {
    // Allow the current action to finish and the queued utility to reach its release frame, without stalling full 3s after idle.
    const actionMs = self.state.actionMs ?? 0;
    this.utility = {
      skill, target, startedAt: now, actionMs, seenBusy: false,
      until: now + Math.max(3000, 2 * actionMs + 1000),
    };
  }

  private canUseIgnoringMount(id: number): boolean {
    return this.host.usableIgnoreMount ? this.host.usableIgnoreMount(id) : this.host.usable(id);
  }

  /**
   * Ensure mount state matches `wantMounted` with a 1s command throttle.
   * Returns true when we must wait for dismount confirmation before casting an on-foot skill.
   */
  private ensureMount(now: number, self: AutoActor, wantMounted: boolean): boolean {
    if (!this.host.mount || self.state.hp <= 0 || self.state.stallTitle) return false;
    if (wantMounted) {
      if (!this.lastAutoMount) return false;
      if (!self.state.horse || self.state.mounted) return false;
      if (now - this.lastMountAt >= MOUNT_GAP_MS) {
        this.lastMountAt = now;
        this.host.mount(true);
      }
      return false;
    }
    if (!self.state.mounted) return false;
    if (now - this.lastMountAt >= MOUNT_GAP_MS) {
      this.lastMountAt = now;
      this.host.mount(false);
    }
    return true;
  }

  private skillAllowed(id: number, opts: Settings): boolean {
    return opts.autoSkill120 !== false || (getSkill(id)?.reqLevel ?? 0) !== 120;
  }

  /** Preferred attack skill ignoring mount state, so mounted players/bots know to dismount for an on-foot skill. */
  private plannedAttackSkill(opts: Settings): number {
    const s = this.host.skillAt('left') ?? BASIC_ATTACK;
    const primary = getSkill(s);
    if (primary && this.skillAllowed(s, opts) && this.canUseIgnoringMount(s) && skillCategory(primary) === 'attack' && !primary.aura) return s;
    for (let key = 0; key < 9; key++) {
      const id = this.host.skillAt(key);
      const skill = id !== null ? getSkill(id) : undefined;
      if (skill && this.skillAllowed(skill.id, opts) && isCastable(skill) && skillCategory(skill) === 'attack' && this.canUseIgnoringMount(skill.id)) return skill.id;
    }
    return BASIC_ATTACK;
  }

  private mainSkill(opts: Settings): number {
    const s = this.host.skillAt('left') ?? BASIC_ATTACK;
    // A hào quang on the left hand is on by itself (C2S.aura), it is not the attack.
    const primary = getSkill(s);
    if (primary && this.skillAllowed(s, opts) && this.host.usable(s) && skillCategory(primary) === 'attack' && !primary.aura) return s;
    for (let key = 0; key < 9; key++) {
      const id = this.host.skillAt(key);
      const skill = id !== null ? getSkill(id) : undefined;
      if (skill && this.skillAllowed(skill.id, opts) && isCastable(skill) && skillCategory(skill) === 'attack' && this.host.usable(skill.id)) return skill.id;
    }
    return BASIC_ATTACK;
  }

  private costOf(id: number): number {
    return this.host.cost(id);
  }

  /** Attack skills of keys 1–9 + the left one, usable with the worn weapon (rotation list). */
  private attackSkills(opts: Settings): number[] {
    const out = new Set<number>([this.mainSkill(opts)]);
    for (let key = 0; key < 9; key++) {
      const id = this.host.skillAt(key);
      const s = id !== null ? getSkill(id) : undefined;
      if (s && this.skillAllowed(s.id, opts) && isCastable(s) && skillCategory(s) === 'attack' && this.host.usable(s.id)) out.add(s.id);
    }
    return [...out].filter(id => id !== BASIC_ATTACK || out.size === 1);
  }

  /** Lock the target with the main skill, or (rotation, including bosses) the next ready attack skill of the bar. */
  private attack(now: number, target: AutoActor, opts: Settings): void {
    const self = this.host.self();
    const planned = this.plannedAttackSkill(opts);
    if (getSkill(planned)?.noHorse && self?.state.mounted) {
      if (this.ensureMount(now, self, false)) return;
    }
    let skill = this.mainSkill(opts);
    const cost = this.host.resourceCost?.(skill);
    // Wait for recovery rather than evade a life-cost reserve with free basic attacks.
    if (cost?.resource === 'hp' && self && !canPaySkillCost(cost, self.state)) return;
    if (opts.autoRotate) {
      const list = this.attackSkills(opts).filter(id => this.host.ready(id));
      if (list.length > 1 && target.id === this.target && now - this.lockedAt > ROTATE_MS) {
        const curIdx = list.indexOf(this.skillUsed);
        this.rotateIdx = ((curIdx >= 0 ? curIdx : this.rotateIdx) + 1) % list.length;
        skill = list[this.rotateIdx];
      } else if (list.length) {
        this.rotateIdx = 0;
        skill = target.id === this.target && list.includes(this.skillUsed) ? this.skillUsed : list[0];
      }
      if (!this.host.ready(skill)) skill = this.attackSkills(opts).find(id => id !== BASIC_ATTACK && this.host.ready(id)) ?? BASIC_ATTACK;
    } else if (!this.host.ready(skill)) {
      // With rotation off: strictly wait for the main skill's cooldown / resource (e.g. [Âm Luật]) rather than switching skills.
      return;
    }
    if (self) {
      if (getSkill(skill)?.noHorse) {
        if (this.ensureMount(now, self, false)) return;
      } else {
        this.ensureMount(now, self, true);
      }
    }
    if (target.id !== this.target || skill !== this.skillUsed || now - this.lockedAt > RELOCK_MS) {
      if (!this.engaged) {
        this.requestedTargets.add(target.id);
        if (this.requestedTargets.size > 32) this.requestedTargets.delete(this.requestedTargets.values().next().value!);
      }
      this.host.cast(skill, target, target.x, target.y, true, this.reachOf(skill, opts));
      this.target = target.id;
      this.skillUsed = skill;
      this.lockedAt = now;
    }
  }

  private reachOf(skill: number, opts: Settings): number {
    return approachDistance(this.host.range(skill), this.host.melee(skill), opts);
  }

  /** A far target: walk towards it (the server finds the way round obstacles), the lock comes once it is near. */
  private walkTo(now: number, target: AutoActor): void {
    if (target.id !== this.target) { this.target = target.id; this.skillUsed = 0; this.lastWalk = -Infinity; }
    if (now - this.lastWalk < WALK_GAP_MS) return;
    this.lastWalk = now;
    this.lockedAt = -Infinity; // lock again as soon as we are near
    this.host.move(target.x, target.y);
  }

  /**
   * No movement outside reach for an uninterrupted approach window: retry the path, with a nudge after repeated stalls.
   * Only destinations not yet fought may be temporarily skipped. Confirmed combat remains locked.
   */
  private stuck(now: number, self: AutoActor, target: AutoActor, opts: Settings): boolean {
    if (this.pursuit.id !== target.id) {
      this.pursuit = { id: target.id, at: now };
      this.moved = { x: self.x, y: self.y, at: now };
    }
    const skill = (this.skillUsed && this.skillAllowed(this.skillUsed, opts)) ? this.skillUsed : this.mainSkill(opts);
    const busy = !!((self.state.ctl ?? 0) & 1) || ['attack', 'attack2', 'cast', 'hurt', 'jump'].includes(self.state.anim ?? '');
    const near = isoDistance(self.x, self.y, target.x, target.y) <= this.reachOf(skill, opts) + CLOSE_REACH;
    // Standing still to cast, wait for mana/cooldown or suffer control is not a failed path.
    // Unchanged HP is never grounds for abandoning an enemy: misses, slow attacks and shields are legitimate.
    if (near || busy || !this.host.ready(skill)) {
      this.moved.at = this.pursuit.at = now;
      return false;
    }
    if (now - this.moved.at <= STALL_MS || now - Math.max(this.pursuit.at, this.manualPauseAt) <= STALL_MS) return false;

    if (this.engaged !== target.id && this.manualFocus !== target.id) {
      this.ban(now, target.id);
      this.focus = this.engaged = null;
    }
    // An engaged enemy stays locked even when chasing it stalls; retry the path to the same enemy.
    this.target = null;
    this.pursuit.at = this.moved.at = now;
    this.lastWalk = -Infinity;
    this.stalls = this.stalls.filter(at => now - at < NUDGE_WINDOW_MS);
    this.stalls.push(now);
    if (this.stalls.length >= 2) {
      this.stalls = [];
      const a = Math.atan2(self.y - target.y, self.x - target.x) + (Math.random() - 0.5) * Math.PI;
      this.host.move(self.x + Math.cos(a) * NUDGE_STEP, self.y + Math.sin(a) * NUDGE_STEP / 2);
    }
    return true;
  }

  private ban(now: number, id: string): void {
    this.bans.set(id, now + BAN_MS);
    if (this.bans.size > 50) for (const [k, until] of this.bans) if (until <= now) this.bans.delete(k);
  }

  /** Maintain learned beneficial states; aura upkeep uses its own server path. */
  private buff(now: number, self: AutoActor, learned: number[], opts: Settings): boolean {
    const active = new Set(self.state.states ?? []);
    // An acknowledged buff may expire sooner than the retry guard. Reapply when it actually ends.
    for (const id of this.buffTried.keys()) {
      const s = getSkill(id);
      if ([id, s?.events?.start, s?.child].some(k => k !== undefined && active.has(k))) this.buffTried.delete(id);
    }
    if (now - this.lastBuff < BUFF_GAP_MS) return false;
    for (const id of autoBuffSkills(learned)) {
      if (!this.skillAllowed(id, opts)) continue;
      const s = getSkill(id)!;
      if (!this.canUseIgnoringMount(id)) continue;
      const carriers = [s.id, s.events?.start, s.child].filter((k): k is number => !!k);
      if (carriers.some(k => active.has(k))) continue;
      if (now - (this.buffTried.get(s.id) ?? -Infinity) < BUFF_RETRY_MS) continue;
      if (s.noHorse && self.state.mounted) {
        if (this.ensureMount(now, self, false)) return true;
      }
      if (!this.host.usable(id) || !this.host.ready(id)) continue;
      this.buffTried.set(s.id, now);
      this.lastBuff = now;
      this.target = null;
      this.pursuit.at = now; this.moved.at = now;
      this.waitForApplied(now, self, s.id);
      this.host.cast(s.id, undefined, self.x, self.y, false);
      return true;
    }
    return false;
  }

  private readyIgnoreMount(now: number, self: AutoActor, id: number): boolean {
    if (!this.canUseIgnoringMount(id)) return false;
    if (now < (this.tacticalTried.get(id) ?? -Infinity)) return false;
    const s = getSkill(id);
    if (!self.state.mounted || !s?.noHorse) return this.host.ready(id);
    const cost = this.host.resourceCost?.(id);
    return cost ? canPaySkillCost(cost, self.state) : self.state.mp >= this.host.cost(id);
  }

  private tactical(now: number, self: AutoActor, target: AutoActor | null, learned: number[], opts: Settings): boolean {
    if (now - this.lastTactical < TACTICAL_GAP_MS) return false;
    const learnedSet = new Set(learned);
    const enemies: TacticalEnemy[] = [];
    for (const v of this.host.actors()) {
      if (!this.candidate(v, opts, now)) continue;
      if (isoDistance(self.x, self.y, v.x, v.y) > 550) continue;
      enemies.push({
        id: v.id,
        x: v.x,
        y: v.y,
        isPlayer: v.state.kind === 'player',
        isTower: (v.state.tkTower ?? 0) >= 1,
      });
    }
    const tacticalTarget: TacticalEnemy | null = target
      ? { id: target.id, x: target.x, y: target.y, isPlayer: target.state.kind === 'player', isTower: (target.state.tkTower ?? 0) >= 1 }
      : null;
    const action = pickTacticalSkill({
      me: {
        x: self.x,
        y: self.y,
        hp: self.state.hp,
        maxHp: self.state.maxHp,
        mounted: self.state.mounted,
        states: self.state.states,
        sp: self.state.sp,
      },
      target: tacticalTarget,
      enemies,
      retreatAnchor: this.anchor,
      readyIgnoreMount: id => learnedSet.has(id) && this.skillAllowed(id, opts) && this.readyIgnoreMount(now, self, id),
    });
    if (!action) return false;
    if (action.needDismount && this.ensureMount(now, self, false)) return true;
    if (!this.host.usable(action.skill) || !this.host.ready(action.skill)) return false;
    this.lastTactical = now;
    this.tacticalTried.set(
      action.skill,
      now + (action.skill === TACTICAL_SKILL_IDS.DOAN_HON_THICH ? TACTICAL_DASH_RETRY_MS : TACTICAL_GAP_MS),
    );
    const castTarget = action.targetId ? (target?.id === action.targetId ? target : this.find(action.targetId)) : undefined;
    this.host.cast(action.skill, castTarget, action.x, action.y, Boolean(action.lock), action.reach);
    return true;
  }

  /** A bùa hại from keys 1–9 on the target when it is a player, a boss, or many monsters are around (jx-web-main A6). */
  private curse(now: number, self: AutoActor, target: AutoActor, opts: Settings): boolean {
    if (isoDistance(self.x, self.y, target.x, target.y) > CURSE_RANGE) return false;
    if (!target.state.boss && target.state.kind !== 'player') {
      let crowd = 0;
      for (const v of this.host.actors()) if (v.state.kind === 'monster' && v.state.hp > 0 && isoDistance(target.x, target.y, v.x, v.y) < CURSE_RANGE) crowd++;
      if (crowd < CURSE_CROWD) return false;
    }
    const on = new Set(target.state.states ?? []);
    for (let key = 0; key < 9; key++) {
      const id = this.host.skillAt(key);
      const s = id !== null ? getSkill(id) : undefined;
      if (!s || s.aura || !this.skillAllowed(s.id, opts) || !isCastable(s) || skillCategory(s) !== 'debuff' || !this.canUseIgnoringMount(s.id)) continue;
      if (on.has(s.id) || (s.child && on.has(s.child))) continue;
      const k = `${s.id}|${target.id}`;
      if (now - (this.curseTried.get(k) ?? -Infinity) < CURSE_RETRY_MS) continue;
      if (s.noHorse && self.state.mounted) {
        if (this.ensureMount(now, self, false)) return true;
      }
      if (!this.host.usable(s.id) || !this.host.ready(s.id)) continue;
      this.curseTried.set(k, now);
      if (this.curseTried.size > 200) this.curseTried.clear();
      this.waitForApplied(now, self, s.id, target.id);
      this.host.cast(s.id, target, target.x, target.y, false);
      this.pursuit.at = now; this.moved.at = now;
      this.target = null;
      return true;
    }
    return false;
  }

  // ======================= targets =======================

  private find(id: string): AutoActor | undefined {
    for (const v of this.host.actors()) if (v.id === id) return v;
    return undefined;
  }

  private isEnmityOpponent(v: AutoActor, self: AutoActor | undefined): boolean {
    if (!self || v.state.kind !== 'player') return false;
    return isEnmityActive(
      {
        kind: 'player', id: self.id, dead: self.state.hp <= 0,
        camp: (self.state.camp || 'new') as Camp, team: self.state.team ?? '',
        battleCamp: (self.state.battleCamp || '') as 'tong' | 'kim' | '',
        enmityTarget: self.state.enmityTarget ?? '', enmityAt: self.state.enmityAt ?? 0,
      },
      {
        kind: 'player', id: v.id, dead: v.state.hp <= 0,
        camp: (v.state.camp || 'new') as Camp, team: v.state.team ?? '',
        battleCamp: (v.state.battleCamp || '') as 'tong' | 'kim' | '',
        enmityTarget: v.state.enmityTarget ?? '', enmityAt: v.state.enmityAt ?? 0,
      },
      Date.now(),
    );
  }

  private isHostilePlayer(v: AutoActor, self: AutoActor | undefined): boolean {
    if (this.host.hostile) return this.host.hostile(v);
    if (!self) return false;
    return canAttack(
      {
        kind: 'player', id: self.id, dead: self.state.hp <= 0,
        pk: self.state.pk ?? 0, camp: (self.state.camp || 'new') as Camp,
        team: self.state.team ?? '', battleCamp: (self.state.battleCamp || '') as 'tong' | 'kim' | '',
        enmityTarget: self.state.enmityTarget ?? '', enmityAt: self.state.enmityAt ?? 0,
        protectedUntil: self.state.protectedUntil ?? 0,
      },
      {
        kind: 'player', id: v.id, dead: v.state.hp <= 0,
        pk: v.state.pk ?? 0, camp: (v.state.camp || 'new') as Camp,
        team: v.state.team ?? '', battleCamp: (v.state.battleCamp || '') as 'tong' | 'kim' | '',
        enmityTarget: v.state.enmityTarget ?? '', enmityAt: v.state.enmityAt ?? 0,
        protectedUntil: v.state.protectedUntil ?? 0,
      },
      { safe: this.host.safe(), pvp: true },
      Date.now(),
    );
  }

  private isTargetSatThuBoss(v: AutoActor): boolean {
    return this.activeSatThuBossId !== null && v.state.kind === 'monster' && v.id.startsWith(`st_${this.activeSatThuBossId}_`);
  }

  private isTargetLongNguBoss(v: AutoActor): boolean {
    return this.activeLongNguStageId !== null && v.state.kind === 'monster' && v.id.startsWith(`ln_${this.activeLongNguStageId}_`);
  }

  private candidate(v: AutoActor, opts: Settings, now: number, self = this.host.self()): boolean {
    if (v.isSelf || v.state.hp <= 0 || (DUMMY_SPRITES.has(v.state.sprite) && this.host.mapId?.() !== TAYTUY_MAP)) return false;
    if ((this.bans.get(v.id) ?? 0) > now) return false;
    if (v.state.kind === 'player') {
      return (this.isEnmityOpponent(v, self) || !!opts.autoPk) && this.isHostilePlayer(v, self);
    }
    if (v.state.kind !== 'monster' || opts.autoMonster === false) return false;
    if (self?.state.battleCamp && v.state.battleCamp && self.state.battleCamp === v.state.battleCamp) return false;
    const mustKill = this.inVuotAiCombat || this.isTargetSatThuBoss(v) || this.isTargetLongNguBoss(v);
    if (!mustKill && opts.autoSkipBoss && v.state.boss) return false;
    if (!mustKill && opts.autoPriority === 'blue' && Number(v.state.boss) >= 2) return false;
    return true;
  }

  /** Rank nearby enemies first (enemy players outrank all monsters/bosses when autoPk is on). */
  private pickTarget(now: number, self: AutoActor, radius: number, opts: Settings): AutoActor | undefined {
    if (this.focusPriority !== opts.autoPriority) {
      this.focus = this.engaged = null;
      this.requestedTargets.clear();
      this.focusPriority = opts.autoPriority;
    }
    if (this.manualFocus) {
      const manual = this.find(this.manualFocus);
      const validManual = manual && !manual.isSelf && manual.state.hp > 0
        && (manual.state.kind === 'monster' || (manual.state.kind === 'player' && this.isHostilePlayer(manual, self)));
      if (validManual) return manual;
      this.manualFocus = null;
    }
    const anchor = this.anchor!;
    let cur = this.focus ? this.find(this.focus) : undefined;
    if (cur && !this.candidate(cur, opts, now, self)) cur = undefined;
    if (cur && radius !== Infinity && isoDistance(anchor.x, anchor.y, cur.x, cur.y) > radius * 1.5) cur = undefined;
    if (!cur) this.engaged = null;
    if (cur && this.engaged === cur.id) return cur;
    let local: AutoActor | undefined, localD = Infinity, localRank = -1;
    let far: AutoActor | undefined, farD = Infinity, farRank = -1;
    for (const v of this.host.actors()) {
      if (!this.candidate(v, opts, now, self)) continue;
      if (radius !== Infinity && isoDistance(anchor.x, anchor.y, v.x, v.y) > radius) continue;
      const d = isoDistance(self.x, self.y, v.x, v.y);
      // Đánh người có độ ưu tiên (10) cao hơn Boss Sát Thủ mục tiêu (5) và quái & boss thường (0..2).
      const rank = v.state.kind === 'player' ? 10 : (this.isTargetSatThuBoss(v) || this.isTargetLongNguBoss(v)) ? 5 : opts.autoPriority === 'near' ? 0 : Number(v.state.boss);
      if (d <= AUTO_NEAR_RADIUS) {
        if (rank > localRank || rank === localRank && d < localD) { local = v; localD = d; localRank = rank; }
      } else if (rank > farRank || rank === farRank && d < farD) { far = v; farD = d; farRank = rank; }
    }
    // Keep a distant destination stable until encountering a local enemy, rather than zigzagging between far bosses.
    return local ?? cur ?? far;
  }

  // ======================= loot =======================

  private canFitOrSort(def: ItemDef | undefined, opts: Settings): { fits: boolean; needsSort: boolean } {
    if (!def) return { fits: false, needsSort: false };
    const bag = this.host.bag();
    if (isStackablePotion(def)) {
      const total = bagPotionCount(bag);
      if (total >= MAX_BAG_POTIONS) return { fits: false, needsSort: false };
      if (isPureMpPotion(def)) {
        const hpReserve = Math.max(0, POTION_BUY.hp - this.potionCount('hp'));
        if (total >= MAX_BAG_POTIONS - hpReserve) return { fits: false, needsSort: false };
      }
    }
    const reserveCells = !isStackablePotion(def) && !def.tkItem && bag.length > 0 ? this.reservedPotionCells(opts) : 0;
    const itemCells = def.size[0] * def.size[1];
    const copy = [...bag];
    if (roomFor(copy, def, 1) > 0 && (bag.length === 0 || freeBagCells(bag) - itemCells >= reserveCells)) {
      return { fits: true, needsSort: false };
    }
    if (opts.autoSort && this.host.sortBag) {
      const sorted = bag.map(it => (it ? { ...it } : null));
      if (sortGridPage(sorted, -1) && roomFor(sorted, def, 1) > 0 && (sorted.length === 0 || freeBagCells(sorted) - itemCells >= reserveCells)) {
        return { fits: true, needsSort: true };
      }
    }
    return { fits: false, needsSort: false };
  }

  private wanted(d: AutoDrop, opts: Settings): boolean {
    if (d.def === 'money') return opts.autoMoney;
    if (!opts.autoPickup) return false;
    const def = itemDef({ def: d.def, uid: d.id });
    const dq = opts.autoDaTau ? this.getDaTauState()?.active : null;
    const isNeededDaTauItem = Boolean(
      dq?.kind === 'item'
      && dq.itemId
      && d.def === dq.itemId
      && countDaTauItemInBag(this.host.bag(), dq.itemId) < Math.max(1, Math.floor(dq.target)),
    );
    // Vật phẩm Tống Kim (Hoàn, Chiến Cổ, Lệnh Bài, Bí Bảo...) hoặc vật phẩm Dã Tẩu đang cần vẫn nhặt bất kể lọc đồ xanh/tiền.
    if (!def?.tkItem && !isNeededDaTauItem) {
      if (opts.autoLoot === 'money') return false;
      if (opts.autoLoot === 'magic' && d.q < QUALITY.magic) return false;
    }
    return this.canFitOrSort(def, opts).fits;
  }

  private canTake(d: AutoDrop, self: AutoActor): boolean {
    if (!d.owner || d.owner === self.id) return true;
    const myTeam = self.state.team;
    if (!myTeam) return false;
    if (d.team && d.team === myTeam) return true;
    return this.find(d.owner)?.state.team === myTeam;
  }

  /** Parallel instant pickup: take eligible drops within pickupRange in throttled bursts to stay well under server rate limits. */
  private pickInRange(now: number, self: AutoActor, opts: Settings): void {
    if (now - this.lastInRangePick < PICKUP_IN_RANGE_GAP_MS) return;
    let sent = 0;
    for (const d of this.host.drops()) {
      if (!this.canTake(d, self) || !this.wanted(d, opts)) continue;
      if (isoDistance(self.x, self.y, d.x, d.y) > DROPS.pickupRange) continue;
      const tried = this.pickTried.get(d.id);
      if (tried && (tried.n >= PICKUP_TRIES || now - tried.at < PICKUP_RETRY_MS)) continue;
      if (d.def !== 'money') {
        const check = this.canFitOrSort(itemDef({ def: d.def, uid: d.id }), opts);
        if (check.needsSort) {
          if (now - this.lastSort >= SORT_GAP_MS) {
            this.lastSort = now;
            this.host.sortBag?.();
            sent++;
          }
          continue;
        }
      }
      this.pickTried.set(d.id, { n: (tried?.n ?? 0) + 1, at: now });
      if (this.pickTried.size > 200) this.pickTried.clear();
      this.host.pickup(d.id, true);
      if (++sent >= PICKUP_BURST_MAX) break;
    }
    if (sent > 0) this.lastInRangePick = now;
  }

  /**
   * Walk to / take the nearest drop we may take within `near` (of us while fighting, of the spot otherwise); the server walks
   * there. True while busy with one. A drop that stays (bag full, someone else's) is left after PICKUP_TRIES.
   */
  private pick(now: number, self: AutoActor, near: number, fighting: boolean, opts: Settings): boolean {
    const exists = (id: string) => { for (const d of this.host.drops()) if (d.id === id) return true; return false; };
    if (this.picking) {
      if (now < this.picking.until && exists(this.picking.id)) return true;
      const failed = exists(this.picking.id);
      this.picking = null;
      if (failed && now - this.fullNoticeAt > FULL_NOTICE_MS) {
        this.fullNoticeAt = now;
        this.host.notice('Không nhặt được đồ (hành trang đầy hoặc chưa tới lượt): bỏ qua.');
      }
    }
    const from = fighting ? self : this.anchor!;
    let best: AutoDrop | undefined, bestD = Infinity;
    for (const d of this.host.drops()) {
      if (!this.canTake(d, self) || !this.wanted(d, opts)) continue;
      const tried = this.pickTried.get(d.id);
      if (tried && (tried.n >= PICKUP_TRIES || now - tried.at < PICKUP_RETRY_MS)) continue;
      if (near !== Infinity && isoDistance(from.x, from.y, d.x, d.y) > near) continue;
      const dist = isoDistance(self.x, self.y, d.x, d.y);
      if (dist < bestD) { best = d; bestD = dist; }
    }
    if (!best) return false;
    if (best.def !== 'money') {
      const check = this.canFitOrSort(itemDef({ def: best.def, uid: best.id }), opts);
      if (check.needsSort) {
        if (now - this.lastSort >= SORT_GAP_MS) {
          this.lastSort = now;
          this.host.sortBag?.();
        }
        return true;
      }
    }
    const tried = this.pickTried.get(best.id);
    this.pickTried.set(best.id, { n: (tried?.n ?? 0) + 1, at: now });
    if (this.pickTried.size > 200) this.pickTried.clear();
    if (bestD > AUTO_MOUNT_TRAVEL_DIST) this.ensureMount(now, self, true);
    this.picking = { id: best.id, until: now + PICKUP_WAIT_MS };
    this.host.pickup(best.id);
    return true;
  }

  /** Tự bán đồ thừa: đồ trắng (không mặc được, hoặc mọi đồ trắng khi đang Nhặt rác) và đồ xanh không thuộc nhóm bảo vệ/ItemFilter. */
  private collectJunkIndices(opts: Settings, allowSellExcessMp = this.host.safe()): number[] {
    const dq = opts.autoDaTau ? this.getDaTauState()?.active : null;
    const protectDef = dq?.kind === 'item' ? dq.itemId : undefined;
    let protectLeft = protectDef ? Math.max(1, Math.floor(dq!.target)) : 0;
    const equip = this.host.equip?.();
    const filterCtx: FilterContext = {
      equip,
      charSeries: this.host.charSeries?.(),
    };
    const selfLevel = this.host.self()?.state.level ?? 0;
    const protectAccessories = this.host.keepDaTauAccessories?.() === true;
    const bag = this.host.bag();
    const indices: number[] = [];
    bag.forEach((it, i) => {
      const def = itemDef(it);
      if (!it || !def || !KIND_SLOTS[def.kind].length || def.kind === 'horse') return;
      if (protectAccessories && (def.kind === 'ring' || def.kind === 'pendant' || def.kind === 'amulet')) {
        return;
      }
      if (protectDef && it.def === protectDef && protectLeft > 0) {
        protectLeft -= Math.max(1, Math.floor(it.qty ?? 1));
        return;
      }
      if (this.host.shouldKeepEquip?.(it)) return;
      if ((it.q ?? QUALITY.normal) === QUALITY.magic) {
        if (opts.autoSellAllBlue || (opts.autoSellBlue && !shouldKeepBlueItem(it, opts, filterCtx))) indices.push(i);
      } else if (
        opts.autoJunk
        && (it.q ?? QUALITY.normal) === QUALITY.normal
        && (this.scavenging || !this.host.wearable(def) || selfLevel >= 20 || slotAlreadyEquipped(def.kind, equip))
      ) {
        indices.push(i);
      }
    });
    // Giải kẹt tổng 60 bình: khi trong thành, 0 bình máu và suất còn lại < POTION_BUY.hp do quá nhiều bình MP thuần, bán stack MP thuần lớn nhất.
    if (allowSellExcessMp && opts.autoBuyPotion && this.potionCount('hp') === 0 && (MAX_BAG_POTIONS - bagPotionCount(bag)) < POTION_BUY.hp) {
      let bestMpIdx = -1;
      let bestMpQty = 0;
      bag.forEach((it, i) => {
        if (!it || indices.includes(i)) return;
        const def = itemDef(it);
        if (!isPureMpPotion(def)) return;
        const q = itemQty(it);
        if (q > bestMpQty) { bestMpQty = q; bestMpIdx = i; }
      });
      if (bestMpIdx >= 0) indices.push(bestMpIdx);
    }
    return indices;
  }

  private sellJunk(opts: Settings): void {
    const indices = this.collectJunkIndices(opts, this.host.safe());
    if (!indices.length) return;
    if (this.host.sellBatch) this.host.sellBatch(indices);
    else for (const i of indices) this.host.sell(i);
    if (opts.autoSort) this.host.sortBag?.();
  }
}
