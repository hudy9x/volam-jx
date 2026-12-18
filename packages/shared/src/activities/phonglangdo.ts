import type { Element } from '../characters/factions.js';
import { SKILL_BOOK_IDS } from '../items/books.js';
import { MAPS } from '../maps/index.js';
import { VUOTAI_CANDIDATE_MAP_IDS } from './vuotai.js';

export const PLD_DOCK_MAP_ID = 336;
export const PLD_MIN_LEVEL = 90;
export const MACBAC_MAP_ID = 341;
export const PLD_NORTH_BANK_POS = { x: 10112, y: 7792 } as const; // Bờ Bắc map 336 (volam-3005 task03.lua: 1340*32, 2855*32)
export const PLD_CANDIDATE_BOAT_MAP_IDS = [337, 338, 339] as const;
export const NO_AUTO_RETURN_MAP_IDS = new Set<number>([242, PLD_DOCK_MAP_ID, MACBAC_MAP_ID, ...PLD_CANDIDATE_BOAT_MAP_IDS, ...VUOTAI_CANDIDATE_MAP_IDS]);
export const PLD_SCHEDULE = ['00:01', '10:01', '14:01', '16:01', '20:01', '21:01', '21:20', '22:01'];
export const PLD_BOARDING_SEC = 30;  // 30 giây chờ lên thuyền
export const PLD_SAILING_SEC = 300;  // 5 phút vượt sông đánh Thủy Tặc
export const PLD_ARRIVING_SEC = 5;   // 5 giây sau khi hết giờ & xóa quái mới chuyển sang bờ Bắc

export const PLD_MOB_COUNT = 44;
export const PLD_WAVE_INTERVAL_MS = 35_000;
export const PLD_WAVE_INITIAL_COUNT = 24;
export const PLD_WAVE_ADD_COUNT = 10;
export const PLD_MAX_ALIVE_MOBS = 44;
export const PLD_MOB_HP = 32_000;
export const PLD_MOB_EXP = 1_400;
export const PLD_MOB_SPRITE = 'enemy205';
export const PLD_MOB_BASE_DAMAGE: readonly [number, number] = [120, 160];
export const PLD_MOB_ATTACK_COOLDOWN = 1.1;
export const PLD_MOB_ATTACK_CYCLE_MS = 850;
export const PLD_MOB_CONTROL_REDUCTION = { hurt: 25, cold: 20, stun: 20, poison: 20 } as const;

export const PLD_BOSS_COUNT = 2;
export const PLD_BOSS_HP = 350_000;
export const PLD_BOSS_EXP = 150_000;
export const PLD_BOSS_SPRITE = 'enemy205';
export const PLD_BOSS_BASE_DAMAGE: readonly [number, number] = [260, 380];
export const PLD_BOSS_ATTACK_COOLDOWN = 1.1;
export const PLD_BOSS_ATTACK_CYCLE_MS = 800;
export const PLD_BOSS_CONTROL_REDUCTION = { hurt: 50, cold: 40, stun: 40, poison: 40 } as const;

export const PLD_ELEMENTS: readonly Element[] = ['kim', 'moc', 'thuy', 'hoa', 'tho'] as const;

export const PLD_BOSS_9X_SKILLS: Record<Element, readonly number[]> = {
  kim: [321, 318],
  moc: [302, 353],
  thuy: [336, 380],
  hoa: [357, 362],
  tho: [365, 375],
};

export interface SpecialMapBonus {
  hpMul: number;
  dmgMul: number;
  expMul: number;
  moneyMul: number;
  luckBonus: number;
  extraRolls: Record<0 | 1 | 2, number>;
  specialRatePct: Record<0 | 1 | 2, number>;
  specialItems: readonly string[];
  /** Xác suất (%) rơi 1 Trang Bị Lệnh mỗi lần hạ quái/boss (tung 1 lần độc lập, không nhân theo `rolls`). */
  trangBiLenhRatePct?: Record<0 | 1 | 2, number>;
  /** Sàn cấp trang bị xanh rơi (thu hẹp dải `npcdroprate`); 0 = không đổi. */
  minItemLevel: Record<0 | 1 | 2, number>;
}

const MACBAC_BONUS: SpecialMapBonus = {
  hpMul: 2.2,
  dmgMul: 1.6,
  expMul: 3.0,
  moneyMul: 3.5,
  luckBonus: 45,
  extraRolls: { 0: 1, 1: 3, 2: 5 },
  specialRatePct: { 0: 1.5, 1: 8, 2: 20 },
  specialItems: [
    ...SKILL_BOOK_IDS,
    'book-master-90',
    'book-master-120',
    'book-master-150',
  ],
  trangBiLenhRatePct: { 0: 0.3, 1: 5, 2: 25 },
  minItemLevel: { 0: 9, 1: 9, 2: 10 },
};

const PLD_DOCK_BONUS: SpecialMapBonus = {
  hpMul: 1,
  dmgMul: 1,
  expMul: 1.8,
  moneyMul: 2.0,
  luckBonus: 20,
  extraRolls: { 0: 0, 1: 2, 2: 2 },
  specialRatePct: { 0: 3, 1: 15, 2: 30 },
  specialItems: [
    'shxt-piece',
  ],
  // Chuẩn bị theo dải 3 cấp (map thường 8–10): Boss trên thuyền rơi 9–10, quái thường 8–10.
  minItemLevel: { 0: 8, 1: 9, 2: 9 },
};

const PLD_BOAT_BONUS: SpecialMapBonus = {
  ...PLD_DOCK_BONUS,
  trangBiLenhRatePct: { 0: 0.2, 1: 4, 2: 20 },
};

export function availablePldBoatMapIds(): number[] {
  const list = PLD_CANDIDATE_BOAT_MAP_IDS.filter(id => Boolean(MAPS[id]));
  return list.length ? list : [337];
}

export function isPldBoatMap(mapId: number): boolean {
  return (PLD_CANDIDATE_BOAT_MAP_IDS as readonly number[]).includes(mapId);
}

export const PLD_TEAM_CLUSTER_MAP_IDS = new Set<number>([
  PLD_DOCK_MAP_ID,
  ...PLD_CANDIDATE_BOAT_MAP_IDS,
  MACBAC_MAP_ID,
]);

export function isPldTeamClusterMap(mapId: number): boolean {
  return PLD_TEAM_CLUSTER_MAP_IDS.has(mapId);
}

export function isPldTeamClusterTransition(fromMapId: number, toMapId: number): boolean {
  return PLD_TEAM_CLUSTER_MAP_IDS.has(fromMapId) && PLD_TEAM_CLUSTER_MAP_IDS.has(toMapId);
}

export function isNoAutoReturnMap(mapId: number): boolean {
  return NO_AUTO_RETURN_MAP_IDS.has(mapId);
}

export function pldWaveScaling(progress01: number): { hpMul: number; dmgMul: number; expMul: number } {
  const p = Math.max(0, Math.min(1, progress01));
  return {
    hpMul: 1 + 0.25 * p,
    dmgMul: 1 + 0.2 * p,
    expMul: 1 + 0.5 * p,
  };
}

export function getSpecialMapBonus(mapId: number): SpecialMapBonus | null {
  if (mapId === MACBAC_MAP_ID) return MACBAC_BONUS;
  if (isPldBoatMap(mapId)) return PLD_BOAT_BONUS;
  if (mapId === PLD_DOCK_MAP_ID) return PLD_DOCK_BONUS;
  return null;
}
