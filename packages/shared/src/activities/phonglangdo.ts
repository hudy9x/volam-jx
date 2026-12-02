import { MAPS } from '../maps/index.js';

export const PLD_DOCK_MAP_ID = 336;
export const PLD_CANDIDATE_BOAT_MAP_IDS = [337, 338, 339] as const;
export const PLD_SCHEDULE = ['00:01', '10:01', '14:01', '16:01', '20:01', '21:01', '21:20', '22:01'];
export const PLD_BOARDING_SEC = 300; // 5 phút lên thuyền
export const PLD_SAILING_SEC = 900;  // 15 phút vượt sông đánh Thủy Tặc

export const PLD_MOB_COUNT = 26;
export const PLD_MOB_HP = 50_000;
export const PLD_MOB_EXP = 1_400;
export const PLD_MOB_SPRITE = 'enemy205';

export const PLD_BOSS_HP = 1_000_000;
export const PLD_BOSS_EXP = 150_000;
export const PLD_BOSS_SPRITE = 'enemy205';

export function availablePldBoatMapIds(): number[] {
  const list = PLD_CANDIDATE_BOAT_MAP_IDS.filter(id => Boolean(MAPS[id]));
  return list.length ? list : [337];
}
