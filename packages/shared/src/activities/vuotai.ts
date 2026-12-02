import { MAPS } from '../maps/index.js';

export const VUOTAI_CANDIDATE_MAP_IDS = [464, 480, 481, 482, 483, 484, 485, 486, 487, 488, 489] as const;
export const VUOTAI_SCHEDULE = [
  '00:00', '02:00', '08:00', '09:00', '10:00', '11:00',
  '12:00', '13:00', '14:00', '15:00', '16:00', '17:00',
  '18:00', '19:00', '20:10', '21:00', '22:00', '23:00',
];

export const VUOTAI_MIN_LEVEL = 80;
export const VUOTAI_ENTRY_FEE = 30_000;
export const VUOTAI_MAX_PER_DAY = 2;
export const VUOTAI_TOTAL_WAVES = 28;
export const VUOTAI_SIGNUP_SEC = 300;
export const VUOTAI_DURATION_SEC = 1800; // 30 phút

const WAVE_SPRITES = ['enemy132', 'enemy133', 'enemy134', 'enemy135', 'enemy136', 'enemy137', 'enemy138', 'enemy139', 'enemy140'];

export interface VuotAiWaveSpec {
  wave: number;
  count: number;
  name: string;
  hp: number;
  level: number;
  isBoss: boolean;
  clearExp: number;
  sprite: string;
}

export function availableVuotAiMapIds(): number[] {
  const list = VUOTAI_CANDIDATE_MAP_IDS.filter(id => Boolean(MAPS[id]));
  return list.length ? list : [464];
}

export function vuotAiWaveSpec(wave: number): VuotAiWaveSpec {
  const w = Math.max(1, Math.min(VUOTAI_TOTAL_WAVES, Math.floor(wave)));
  const isBoss = w === VUOTAI_TOTAL_WAVES || w % 7 === 0;
  const sprite = WAVE_SPRITES[(w - 1) % WAVE_SPRITES.length];
  if (w === VUOTAI_TOTAL_WAVES) {
    return {
      wave: w,
      count: 1,
      name: 'Thủ Lĩnh Sát Thủ (Ải cuối)',
      hp: 350_000,
      level: 105,
      isBoss: true,
      clearExp: 250_000,
      sprite: 'enemy140',
    };
  }
  if (isBoss) {
    return {
      wave: w,
      count: 2,
      name: `Hộ Vệ Ải ${w}`,
      hp: 85_000 + w * 2_500,
      level: 95 + Math.floor(w / 4),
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
    isBoss: false,
    clearExp: 18_000 + w * 1_200,
    sprite,
  };
}
