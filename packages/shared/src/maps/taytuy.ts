export const TAYTUY_MAP_ID = 242;
export const TAYTUY_MIN_LEVEL = 50;
export const TAYTUY_COST_SKILLS = 3;
export const TAYTUY_COST_POTENTIAL = 6;

/** Thất đại thành thị có Xa Phu hỗ trợ đưa lên Đảo Tẩy Tủy. */
export const TAYTUY_CITIES = [1, 11, 162, 37, 78, 80, 176] as const;

export const isTayTuyMap = (mapId: number): boolean => mapId === TAYTUY_MAP_ID;
export const isTayTuyCity = (mapId: number): boolean => (TAYTUY_CITIES as readonly number[]).includes(mapId);
