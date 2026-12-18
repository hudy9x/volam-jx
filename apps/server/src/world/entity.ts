import type { ActiveStates, CharacterStats, CombatStats, Bag, Element, Equipment, Item, LuckBuffs, MonsterDef, Point, TkCamp, TkLaneId, TkMinionType, TkNpcRole, TkTowerTier } from '@vltk/shared';
import type { PlayerProgress } from './progress.js';
import type { Effects } from './systems/effects.js';
import type { Actor } from '../net/schema.js';

// ---------------------------------------------------------------------------
// Server-side simulation objects. Players, monsters, bosses and training dummies are all one `Sim`; what differs
// is their data and the optional parts below. The synced `Actor` schema only carries what clients draw;
// everything else (paths, cooldowns, AI) stays here.
// ---------------------------------------------------------------------------

/** Every player (and a monster without known skills) can also swing plainly (Công kích vật lý). */
export const BASIC_ATTACK = 1;

/**
 * `lock`: keep attacking the target (left click on an enemy) until it dies or another order comes.
 * `reach`: walk this close to the target before casting (auto-fight), capped by the skill's range; `engaged`: the lock has
 * struck once, so the target may step a little out of `reach` (REACH_SLACK) before we walk after it again.
 */
export interface PendingCast {
  skill: number; targetId?: string; x: number; y: number; repathAt: number; lock?: boolean; reach?: number; engaged?: boolean;
}

/** One monster place of the map (systems/spawner.ts): who spawns there, and when again after dying. */
export interface SpawnSlot { monsterId: number; level: number; x: number; y: number; respawnMs: number; respawnAt: number; simId: string | null; boss: 0 | 1 | 2; fixed: boolean; hp?: number; element?: Element; name?: string }

export interface Sim {
  /** One-shot ground-pickup metadata, consumed by sendInventory; never persisted. */
  pickedUp?: Item;
  id: string;
  kind: 'player' | 'monster';
  a: Actor;
  element: Element;
  speed: number;
  hp: number;
  mp: number;
  /** Faction special resource stacks (e.g. Tiêu Dao [Âm Luật]). */
  sp?: number;
  spMax?: number;
  /** Static magic shield pool (staticmagicshield_p, e.g. Tiêu Dao Vũ 2139 / Phất Y_Thuẫn 2134). */
  shieldHp?: number;
  dead: boolean;
  path: Point[];
  /** Click-move queued while a cast pose is still finishing (world/commands.ts). */
  queuedMove?: Point;
  pending: PendingCast | null;
  /** Persistent offensive intent, separate from the action interrupted by control or temporary skills. */
  lockedAttack?: PendingCast;
  /** Skill pose: no moving / casting until then. */
  castUntil: number;
  /** Learned skills (id -> level); monsters: their MonsterDef skills. */
  skills: Map<number, number>;
  lockedSkills?: Set<number>;
  /** Levels worn pieces add (allskill_v; world/progress.ts refreshStats). */
  skillBonus?: Map<number, number>;
  cooldowns: Map<number, number>;
  /** Ngoại công base damage (weapon / monster damage). */
  baseDamage: [number, number];
  weaponType: number;
  /** One-shot animation (attack/hurt/die) locked until this time. */
  animUntil: number;
  /** Bùa lợi / bùa hại by skill id (recorded only; until 0 = while refreshed). Synced as Actor.states / stateEnds. */
  states: ActiveStates;
  stateSig: string;
  lastDamagedAt: number;
  lastAttackAt: number;
  /** Combat stats from the shared formulas (players: world/progress.ts; monsters: systems/effects.ts). */
  combat?: CombatStats;
  /** Choáng / chậm / độc running on it (systems/effects.ts). */
  effects?: Effects;
  /** Movement factor: fastwalkrun_p of items / bùa, slows (systems/effects.ts refreshMoveScale). */
  moveScale?: number;
  /** Next timestamp to pick a new random direction while confused (`randmove`). */
  randMoveAt?: number;
  /** Origin position recorded when `randmove` started (bounds wandering within EFFECTS.randMove.maxRadius). */
  randMoveOrigin?: Point;
  /** Dev-override for testing run speed percentage live. */
  devRunPercent?: number;
  /** Dev-override for testing attack speed percentage live. */
  devAttackPercent?: number;
  /** Fractional cold position retained behind integer network coordinates. */
  coldPosition?: { x: number; y: number; syncedX: number; syncedY: number };
  /** Khinh công in flight (systems/jump.ts): from, to, start time, length (ms). No damage taken meanwhile. */
  jump?: { fx: number; fy: number; tx: number; ty: number; start: number; ms: number };
  // players
  charId?: string;
  owner?: string;
  /** Xuất sư (camp 'free', red name colour). */
  graduated?: boolean;
  /** Hào quang on a hand slot of the skill bar (C2S.aura): kept on by world/players.ts holdSlotAura. */
  slotAura?: number;
  /** Drop the player is walking to pick up (systems/drops.ts). */
  pickup?: string;
  /** Player currently being followed on this map (commands.ts / players.ts). */
  follow?: { targetId: string; repathAt: number };
  /** Active or counting-down Cừu sát (enmity 1v1) state (commands.ts / players.ts). */
  enmity?: { targetId: string; activeAt: number; announcedActive: boolean };
  /** Hệ, level / exp / points, practice exp (world/progress.ts). */
  progress?: PlayerProgress;
  /** Derived stats from the shared formulas (formulas/character.ts). */
  stats?: CharacterStats;
  /** Tài phú Binh giáp hiện tại tính từ trang bị đang mặc (formulas/fortune.ts). */
  fortune?: number;
  /** Điểm Tài phú tùy chỉnh từ Lệnh bài (undefined = tính theo trang bị). */
  fortuneOverride?: number;
  /** Bot/nhân vật đã được Dev chỉnh trang bị tay: không tự mặc đè lại đồ mặc định. */
  manualGear?: boolean;
  sessionId?: string;
  /** Hành trang (BAG_SIZE slots) and worn items; server-authoritative, sent to the owner only. */
  bag?: Bag;
  /** Pieces waiting for room in the bag (restoreBag); saved with the character, not shown. */
  bagSpill?: Item[];
  equip?: Equipment;
  /** Tiền túi (lượng); sent with the inventory. */
  money?: number;
  knb?: number;
  /** Thuốc being pumped (systems/potions.ts): points per pulse, pulses left, time of the next one. */
  potions?: { stat: 'hp' | 'mp'; per: number; left: number; next: number }[];
  /** Active Tiên Thảo Lộ EXP buff (wall-clock expiry). */
  expBuff?: { until: number; tier: 'normal' | 'special' };
  /** Active Quế Hoa Tửu / Thiên Sơn Bảo Lộ luck buffs (wall-clock expiry). */
  luckBuffs?: LuckBuffs;
  tayTuyFreeUsed?: boolean;
  tayTuyMode?: import('@vltk/shared').TayTuyMode | null;
  tayTuyReturnMap?: number;
  // monsters (ai/monster.ts)
  def?: MonsterDef;
  /** Damage each player dealt (exp is shared by it when the monster dies). */
  dmgBy?: Map<string, number>;
  home?: Point;
  slot?: SpawnSlot;
  target?: string | null;
  /** Skill the monster is closing in to use, and its range. */
  plan?: { id: number; range: number } | null;
  nextAttack?: number;
  repathAt?: number;
  wanderAt?: number;
  nextVisionAt?: number;
  returning?: boolean;
  removeAt?: number;
  // Tống Kim battlefield runtime fields
  tkCamp?: TkCamp;
  tkRole?: TkNpcRole;
  tkSummoned?: boolean;
  tkRespawnAt?: number;
  // Tống Kim Phá Trụ (Mode 3)
  tkTowerId?: string;
  tkTowerTier?: TkTowerTier;
  tkLane?: TkLaneId;
  tkTowerInvuln?: boolean;
  tkCampAliveTowers?: number;
  tkTowerHitMap?: Map<string, { count: number; lastAt: number }>;
  tkTowerCallForHelp?: { attackerId: string; until: number };
  tkTowerSecAt?: number;
  tkTowerSecDmg?: number;
  tkTowerPulseStage?: number;
  tkMinionType?: TkMinionType;
  tkWaypoints?: Point[];
  tkWaypointIdx?: number;
  /** Thẻ gắn cho quái/boss sinh bởi ActivityManager (Sát Thủ, Phong Lăng Độ, Vượt Ải). */
  activityTag?: { kind: 'satthu' | 'pld' | 'vuotai' | 'longngu'; bossId?: number; stageId?: string; isBoss?: boolean; wave?: number; boatMapId?: number };
  /** Quái/boss được gọi qua Lệnh bài GM (không gắn slot hồi sinh, chết vẫn chia EXP và rơi đồ). */
  gmSummoned?: boolean;
}

export function makeSim(id: string, kind: Sim['kind'], a: Actor, element: Element, speed: number): Sim {
  return {
    id, kind, a, element, speed, hp: a.hp, mp: a.mp, dead: false, path: [], pending: null,
    castUntil: 0, skills: new Map(), lockedSkills: new Set(), cooldowns: new Map(), baseDamage: [10, 20], weaponType: -1,
    animUntil: 0, states: new Map(), stateSig: '', lastDamagedAt: 0, lastAttackAt: 0,
  };
}
