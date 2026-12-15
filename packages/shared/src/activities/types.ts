export type DaTauQuestKind = 'kill' | 'exp' | 'money' | 'item' | 'map_find';
export type DaTauRewardChoice = 'exp' | 'money' | 'item' | 'random';
export type LongNguBranch = 'chinh' | 'trung' | 'ta';

export interface LongNguActiveQuest {
  stageId: string;
  branch: LongNguBranch;
  killed: boolean;
}

export interface DaTauQuest {
  id: string;
  kind: DaTauQuestKind;
  title: string;
  desc: string;
  mapId?: number;
  itemId?: string;
  target: number;
  progress: number;
  startExp?: number;
  rewardExp: number;
  rewardMoney: number;
}

export interface VuotAiClearResult {
  clearedAt: number;
  elapsedSec: number;
  totalWaves: number;
  bonusExp: number;
  isNewRecord: boolean;
}

export interface LuckySpinResult {
  spinId: number;
  spunAt: number;
  picks: number[];
  results: number[];
  hits: number;
  money: number;
  exp: number;
  shxtPieces: number;
  usedItem: boolean;
}

export interface CharacterActivities {
  dayKey: string;
  satThu: {
    targetBossId: number | null;
    completedToday: number;
    totalCompleted: number;
  };
  daTau: {
    active: DaTauQuest | null;
    completedToday: number;
    streak: number;
    totalCompleted: number;
    claimedMilestones: number[];
  };
  luckyNumber: {
    spinsToday: number;
    totalSpins: number;
    totalWins: number;
    lastSpin?: LuckySpinResult;
  };
  phongLangDo: {
    runsToday: number;
    bossKills: number;
  };
  vuotAi: {
    completedToday: number;
    totalCleared: number;
    bestSec?: number;
    lastClear?: VuotAiClearResult;
  };
  longNgu: {
    active: LongNguActiveQuest | null;
    branches: Record<LongNguBranch, number>;
  };
}

export interface LuckyNumberDbState {
  round: number;
  dayKey: string;
  hasResult: boolean;
  results: number[];
  prevRound?: number;
  prevResults?: number[];
  drawnAt?: number;
}

export type ActivityOp =
  | 'sync'
  | 'satthuAccept'
  | 'satthuTeleport'
  | 'satthuCancel'
  | 'satthuAssist'
  | 'datauAccept'
  | 'datauComplete'
  | 'datauCancel'
  | 'datauCancelShxt'
  | 'datauClaimMilestone'
  | 'luckySpin'
  | 'pldEnterDock'
  | 'pldBoard'
  | 'pldLeave'
  | 'pldDevStart'
  | 'pldDevSail'
  | 'vuotAiEnter'
  | 'vuotAiLeave'
  | 'vuotAiDevStart'
  | 'longnguAccept'
  | 'longnguTeleport'
  | 'longnguComplete'
  | 'longnguCancel';

export interface ActivityActionMsg {
  op: ActivityOp;
  bossId?: number;
  /** satthuAssist: tên nhân vật đang giữ nhiệm vụ Sát Thủ cần trợ giúp. */
  owner?: string;
  rewardChoice?: DaTauRewardChoice;
  milestone?: number;
  numbers?: number[];
  boatIndex?: number;
  branch?: LongNguBranch;
}

export type PldPhase = 'closed' | 'boarding' | 'sailing' | 'arriving';
export type VuotAiPhase = 'closed' | 'signup' | 'running';

export interface ActivityStateMsg {
  me: CharacterActivities;
  satThuTokens: number;
  shxtPieces: number;
  luckyItems: number;
  pld: {
    phase: PldPhase;
    remainSec: number;
    boatMapIds: number[];
    playersOnBoats: number;
    aliveMobs: number;
    bossSpawned: boolean;
    bossAlive: boolean;
    schedule: string[];
  };
  vuotAi: {
    phase: VuotAiPhase;
    remainSec: number;
    inRoom: boolean;
    roomMapId?: number;
    wave: number;
    totalWaves: number;
    aliveMobs: number;
    schedule: string[];
  };
  devTools?: boolean;
}

export function formatDayKey(now = Date.now()): string {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createDefaultCharacterActivities(dayKey = formatDayKey()): CharacterActivities {
  return {
    dayKey,
    satThu: { targetBossId: null, completedToday: 0, totalCompleted: 0 },
    daTau: { active: null, completedToday: 0, streak: 0, totalCompleted: 0, claimedMilestones: [] },
    luckyNumber: { spinsToday: 0, totalSpins: 0, totalWins: 0 },
    phongLangDo: { runsToday: 0, bossKills: 0 },
    vuotAi: { completedToday: 0, totalCleared: 0 },
    longNgu: { active: null, branches: { chinh: 0, trung: 0, ta: 0 } },
  };
}

export function normalizeCharacterActivities(raw: Partial<CharacterActivities> | undefined, dayKey = formatDayKey()): CharacterActivities {
  const base = createDefaultCharacterActivities(dayKey);
  if (!raw) return base;
  const sameDay = raw.dayKey === dayKey;
  return {
    dayKey,
    satThu: {
      targetBossId: typeof raw.satThu?.targetBossId === 'number' ? raw.satThu.targetBossId : null,
      completedToday: sameDay ? Math.max(0, Math.floor(raw.satThu?.completedToday ?? 0)) : 0,
      totalCompleted: Math.max(0, Math.floor(raw.satThu?.totalCompleted ?? 0)),
    },
    daTau: {
      active: raw.daTau?.active ?? null,
      completedToday: sameDay ? Math.max(0, Math.floor(raw.daTau?.completedToday ?? 0)) : 0,
      streak: Math.max(0, Math.floor(raw.daTau?.streak ?? 0)),
      totalCompleted: Math.max(0, Math.floor(raw.daTau?.totalCompleted ?? 0)),
      claimedMilestones: Array.isArray(raw.daTau?.claimedMilestones) ? [...raw.daTau.claimedMilestones] : [],
    },
    luckyNumber: {
      spinsToday: sameDay ? Math.max(0, Math.floor(raw.luckyNumber?.spinsToday ?? 0)) : 0,
      totalSpins: Math.max(0, Math.floor(raw.luckyNumber?.totalSpins ?? 0)),
      totalWins: Math.max(0, Math.floor(raw.luckyNumber?.totalWins ?? 0)),
      lastSpin: raw.luckyNumber?.lastSpin && Array.isArray(raw.luckyNumber.lastSpin.results)
        ? {
            spinId: Math.max(0, Math.floor(raw.luckyNumber.lastSpin.spinId ?? 0)),
            spunAt: Math.max(0, Math.floor(raw.luckyNumber.lastSpin.spunAt ?? 0)),
            picks: [...(raw.luckyNumber.lastSpin.picks ?? [])],
            results: [...raw.luckyNumber.lastSpin.results],
            hits: Math.max(0, Math.floor(raw.luckyNumber.lastSpin.hits ?? 0)),
            money: Math.max(0, Math.floor(raw.luckyNumber.lastSpin.money ?? 0)),
            exp: Math.max(0, Math.floor(raw.luckyNumber.lastSpin.exp ?? 0)),
            shxtPieces: Math.max(0, Math.floor(raw.luckyNumber.lastSpin.shxtPieces ?? 0)),
            usedItem: Boolean(raw.luckyNumber.lastSpin.usedItem),
          }
        : undefined,
    },
    phongLangDo: {
      runsToday: sameDay ? Math.max(0, Math.floor(raw.phongLangDo?.runsToday ?? 0)) : 0,
      bossKills: Math.max(0, Math.floor(raw.phongLangDo?.bossKills ?? 0)),
    },
    vuotAi: {
      completedToday: sameDay ? Math.max(0, Math.floor(raw.vuotAi?.completedToday ?? 0)) : 0,
      totalCleared: Math.max(0, Math.floor(raw.vuotAi?.totalCleared ?? 0)),
      bestSec: typeof raw.vuotAi?.bestSec === 'number' ? raw.vuotAi.bestSec : undefined,
      lastClear: raw.vuotAi?.lastClear,
    },
    longNgu: {
      active: raw.longNgu?.active && typeof raw.longNgu.active.stageId === 'string'
        ? {
            stageId: raw.longNgu.active.stageId,
            branch: raw.longNgu.active.branch === 'trung' || raw.longNgu.active.branch === 'ta' ? raw.longNgu.active.branch : 'chinh',
            killed: Boolean(raw.longNgu.active.killed),
          }
        : null,
      branches: {
        chinh: Math.min(5, Math.max(0, Math.floor(raw.longNgu?.branches?.chinh ?? 0))),
        trung: Math.min(5, Math.max(0, Math.floor(raw.longNgu?.branches?.trung ?? 0))),
        ta: Math.min(5, Math.max(0, Math.floor(raw.longNgu?.branches?.ta ?? 0))),
      },
    },
  };
}
