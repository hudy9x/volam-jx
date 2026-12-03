import type { Element } from '../characters/factions.js';
import { MAPS } from '../maps/index.js';

export const VUOTAI_CANDIDATE_MAP_IDS = [464, 480, 481, 482, 483, 484, 485, 486, 487, 488, 489] as const;
export const VUOTAI_SCHEDULE = [
  '00:00', '02:00', '08:00', '09:00', '10:00', '11:00',
  '12:00', '13:00', '14:00', '15:00', '16:00', '17:00',
  '18:00', '19:00', '20:10', '21:00', '22:00', '23:00',
];

export const VUOTAI_MIN_LEVEL = 80;
export const VUOTAI_ENTRY_FEE = 30_000;
export const VUOTAI_MAX_PER_DAY = 20;
export const VUOTAI_MAX_TEAM_SIZE = 3;
export const VUOTAI_TOTAL_WAVES = 28;
export const VUOTAI_SIGNUP_SEC = 300;
export const VUOTAI_DURATION_SEC = 1800; // 30 phút
export const VUOTAI_SKILL_LEVEL_90_150 = 20;

export const VUOTAI_ELEMENTS: readonly Element[] = ['kim', 'moc', 'thuy', 'hoa', 'tho'];

/** Ngũ hành tương sinh: Kim sinh Thủy, Thủy sinh Mộc, Mộc sinh Hỏa, Hỏa sinh Thổ, Thổ sinh Kim. */
export const VUOTAI_GENERATING_ELEMENT: Record<Element, Element> = {
  kim: 'thuy',
  thuy: 'moc',
  moc: 'hoa',
  hoa: 'tho',
  tho: 'kim',
};

const WAVE_SPRITES = ['enemy132', 'enemy133', 'enemy134', 'enemy135', 'enemy136', 'enemy137', 'enemy138', 'enemy139', 'enemy140'];

export const VUOTAI_3X_SKILLS: Record<Element, readonly number[]> = {
  kim: [47, 50, 54],
  moc: [64, 68, 82],
  thuy: [105, 113],
  hoa: [138, 140, 141],
  tho: [158, 164, 172],
};

export const VUOTAI_6X_SKILLS: Record<Element, readonly number[]> = {
  kim: [32, 41],
  moc: [58, 71],
  thuy: [88, 91, 108, 111],
  hoa: [142, 148],
  tho: [165],
};

export const VUOTAI_9X_SKILLS: Record<Element, readonly number[]> = {
  kim: [321, 318, 322, 323],
  moc: [302, 353],
  thuy: [336, 380],
  hoa: [357, 362],
  tho: [365, 375],
};

export const VUOTAI_120_SKILLS: readonly number[] = [715, 1220, 1222];
export const VUOTAI_150_SKILLS: readonly number[] = [1055, 1059, 1061, 1063, 1067, 1073, 1075];

export interface VuotAiControlReduction {
  cold: number;
  stun: number;
  poison: number;
}

export interface VuotAiBossSpec {
  count: number;
  name: string;
  hp: number;
  level: number;
  damage: [number, number];
  resist: number;
  attackCooldown: number;
  attackCycleMs: number;
  hitRecover: number;
  controlReduction: VuotAiControlReduction;
  bossTier: 1 | 2;
  uses6x: boolean;
  uses9x: boolean;
  uses120: boolean;
  uses150: boolean;
  sprite: string;
}

export interface VuotAiWaveSpec {
  wave: number;
  count: number;
  name: string;
  hp: number;
  level: number;
  damage: [number, number];
  resist: number;
  attackCooldown: number;
  attackCycleMs: number;
  hitRecover: number;
  controlReduction: VuotAiControlReduction;
  uses3x: boolean;
  uses6x: boolean;
  isBoss: boolean;
  clearExp: number;
  sprite: string;
  boss?: VuotAiBossSpec;
}

export function availableVuotAiMapIds(): number[] {
  const list = VUOTAI_CANDIDATE_MAP_IDS.filter(id => Boolean(MAPS[id]));
  return list.length ? list : [464];
}

export function isVuotAiMap(mapId: number): boolean {
  return (VUOTAI_CANDIDATE_MAP_IDS as readonly number[]).includes(mapId);
}

export function vuotAiWaveExp(wave: number, playerLevel: number): number {
  const base = vuotAiWaveSpec(wave).clearExp;
  const lv = Math.max(1, Math.floor(playerLevel));
  if (lv >= 150) return base * 200;
  if (lv >= 120) return base * 50;
  if (lv >= 100) return base * 20;
  if (lv >= 80) return base * 6;
  return base;
}

export function vuotAiWaveSpec(wave: number): VuotAiWaveSpec {
  const w = Math.max(1, Math.min(VUOTAI_TOTAL_WAVES, Math.floor(wave)));
  const sprite = WAVE_SPRITES[(w - 1) % WAVE_SPRITES.length];

  if (w === VUOTAI_TOTAL_WAVES) {
    return {
      wave: w,
      count: 5,
      name: 'Hộ Vệ Ải Cuối',
      hp: 480_000,
      level: 104,
      damage: [2000, 2800],
      resist: 82,
      attackCooldown: 0.5,
      attackCycleMs: 420,
      hitRecover: 80,
      controlReduction: { cold: 80, stun: 80, poison: 80 },
      uses3x: true,
      uses6x: true,
      isBoss: true,
      clearExp: 500_000,
      sprite,
      boss: {
        count: 1,
        name: 'Thủ Lĩnh Sát Thủ (Ải cuối)',
        hp: 2_500_000,
        level: 110,
        damage: [3400, 4800],
        resist: 85,
        attackCooldown: 0.55,
        attackCycleMs: 400,
        hitRecover: 80,
        controlReduction: { cold: 80, stun: 80, poison: 80 },
        bossTier: 2,
        uses6x: true,
        uses9x: true,
        uses120: true,
        uses150: true,
        sprite: 'enemy140',
      },
    };
  }

  if (w >= 25) {
    const t = w - 24; // 1..3
    return {
      wave: w,
      count: 10,
      name: `Tinh Anh Ải ${w}`,
      hp: 280_000 + t * 60_000,
      level: 98 + t,
      damage: [1350 + t * 220, 1950 + t * 280],
      resist: 70 + t * 4,
      attackCooldown: Number((0.58 - t * 0.03).toFixed(2)),
      attackCycleMs: 440,
      hitRecover: 80,
      controlReduction: { cold: 80, stun: 80, poison: 80 },
      uses3x: true,
      uses6x: true,
      isBoss: true,
      clearExp: 110_000 + t * 25_000,
      sprite,
      boss: {
        count: 1,
        name: `Thủ Lĩnh Ải ${w}`,
        hp: 800_000 + t * 200_000,
        level: 102 + t,
        damage: [2200 + t * 320, 3200 + t * 420],
        resist: 75 + t * 3,
        attackCooldown: 0.62,
        attackCycleMs: 420,
        hitRecover: 80,
        controlReduction: { cold: 80, stun: 80, poison: 80 },
        bossTier: 1,
        uses6x: true,
        uses9x: true,
        uses120: false,
        uses150: false,
        sprite: 'enemy139',
      },
    };
  }

  if (w >= 20) {
    const t = w - 19; // 1..5
    const isGuard = w === 21;
    return {
      wave: w,
      count: 10,
      name: isGuard ? `Hộ Vệ Ải ${w}` : `Sát Thủ Ải ${w}`,
      hp: isGuard ? 280_000 : 120_000 + t * 28_000,
      level: 92 + t,
      damage: isGuard ? [1100, 1600] : [680 + t * 120, 1020 + t * 160],
      resist: isGuard ? 60 : 45 + t * 5,
      attackCooldown: Math.max(0.65, Number((0.96 - t * 0.06).toFixed(2))),
      attackCycleMs: Math.max(460, 680 - t * 40),
      hitRecover: 40,
      controlReduction: { cold: 40, stun: 40, poison: 40 },
      uses3x: true,
      uses6x: true,
      isBoss: isGuard,
      clearExp: isGuard ? 85_000 : 42_000 + t * 6_000,
      sprite,
    };
  }

  const isBoss = w % 7 === 0;
  if (isBoss) {
    return {
      wave: w,
      count: 2,
      name: `Hộ Vệ Ải ${w}`,
      hp: 85_000 + w * 2_500,
      level: 95 + Math.floor(w / 4),
      damage: [250 + w * 8, 380 + w * 10],
      resist: 25,
      attackCooldown: 1.2,
      attackCycleMs: 900,
      hitRecover: 0,
      controlReduction: { cold: 0, stun: 0, poison: 0 },
      uses3x: false,
      uses6x: false,
      isBoss: true,
      clearExp: 45_000 + w * 2_000,
      sprite,
    };
  }
  return {
    wave: w,
    count: 6 + Math.floor(w / 5),
    name: `Sát Thủ Ải ${w}`,
    hp: 28_000 + w * 1_500,
    level: 85 + Math.floor(w / 3),
    damage: [250 + w * 8, 380 + w * 10],
    resist: 25,
    attackCooldown: 1.2,
    attackCycleMs: 900,
    hitRecover: 0,
    controlReduction: { cold: 0, stun: 0, poison: 0 },
    uses3x: false,
    uses6x: false,
    isBoss: false,
    clearExp: 18_000 + w * 1_200,
    sprite,
  };
}
