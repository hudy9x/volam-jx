export type DaTauQuestKind = 'kill' | 'exp' | 'money' | 'item' | 'map_find';
export type DaTauRewardChoice = 'exp' | 'money' | 'item' | 'random';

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
    round: number;
    picks: number[];
    claimedRound: number;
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
  | 'datauAccept'
  | 'datauComplete'
  | 'datauCancel'
  | 'datauCancelShxt'
  | 'datauClaimMilestone'
  | 'luckyBet'
  | 'luckyClaim'
  | 'luckyDevDraw'
  | 'pldEnterDock'
  | 'pldBoard'
  | 'pldLeave'
  | 'pldDevStart'
  | 'vuotAiEnter'
  | 'vuotAiLeave'
  | 'vuotAiDevStart';

export interface ActivityActionMsg {
  op: ActivityOp;
  bossId?: number;
  rewardChoice?: DaTauRewardChoice;
  milestone?: number;
  numbers?: number[];
  boatIndex?: number;
}

export type PldPhase = 'closed' | 'boarding' | 'sailing';
export type VuotAiPhase = 'closed' | 'signup' | 'running';

export interface ActivityStateMsg {
  me: CharacterActivities;
  satThuTokens: number;
  shxtPieces: number;
  luckyItems: number;
  lucky: {
    round: number;
    hasResult: boolean;
    results: number[];
    prevRound?: number;
    prevResults?: number[];
    scheduleText: string;
  };
  pld: {
    phase: PldPhase;
    remainSec: number;
    boatMapIds: number[];
    playersOnBoats: number;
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
    luckyNumber: { round: 0, picks: [], claimedRound: 0 },
    phongLangDo: { runsToday: 0, bossKills: 0 },
    vuotAi: { completedToday: 0, totalCleared: 0 },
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
      round: Math.max(0, Math.floor(raw.luckyNumber?.round ?? 0)),
      picks: Array.isArray(raw.luckyNumber?.picks) ? [...raw.luckyNumber.picks] : [],
      claimedRound: Math.max(0, Math.floor(raw.luckyNumber?.claimedRound ?? 0)),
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
  };
}
