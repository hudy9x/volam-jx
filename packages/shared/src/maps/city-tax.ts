import { MAPS } from './index.js';

/** Thuế giao dịch sạp hàng tại Thành thị (5%) và Thôn trấn trực thuộc (10%, gấp đôi Thành thị). */
export const CITY_TAX_RATE = 0.05;
export const VILLAGE_TAX_RATE = 0.10;

/** 7 đại thành thị có kho ngân sách thuế & chức danh Thái Thú (chủ thành sau Công Thành Chiến). */
export const TAX_CITY_IDS = [1, 11, 37, 78, 80, 162, 176] as const;

/** Ánh xạ mỗi thôn trấn (Country) về thành thị chủ quản để tập trung tiền thuế. */
export const VILLAGE_TO_CITY: Record<number, number> = {
  99: 1,   // Vĩnh Lạc trấn -> Phượng Tường
  121: 1,  // Long Môn trấn -> Phượng Tường
  20: 11,  // Giang Tân Thôn -> Thành Đô
  100: 37, // Chu Tiên trấn -> Biện Kinh
  53: 78,  // Ba Lăng huyện -> Tương Dương
  54: 78,  // Nam Nhạc trấn -> Tương Dương
  101: 80, // Đạo Hương thôn -> Dương Châu
  153: 162, // Thạch Cổ trấn -> Đại Lý phủ
  174: 176, // Long Tuyền thôn -> Lâm An
  175: 176, // Tây Sơn thôn -> Lâm An
};

export interface CityTaxContribution {
  money: number;
  knb: number;
  txCount: number;
}

/** Bản ghi ngân khố & chức danh Thái Thú (trống cho tới Công Thành Chiến) của từng thành thị. */
export interface CityTreasuryRecord {
  cityId: number;
  /** Thái Thú (Bang chủ chiếm thành sau Công Thành Chiến); null khi chưa mở Công Thành Chiến. */
  governorTongId?: string | null;
  governorCharId: string | null;
  governorName: string | null;
  governorGuild: string | null;
  taxMoney: number;
  taxKnb: number;
  txCount: number;
  updatedAt: number;
  byMap?: Record<string, CityTaxContribution>;
}

/** Gói tin S2C gửi từ Quan Thuế để hiển thị kho thuế thành thị & thôn trực thuộc. */
export interface CityTreasuryMsg {
  cityId: number;
  cityName: string;
  mapId: number;
  mapName: string;
  isVillage: boolean;
  cityTaxRate: number;
  villageTaxRate: number;
  governorTongId?: string | null;
  governorCharId: string | null;
  governorName: string | null;
  governorGuild: string | null;
  taxMoney: number;
  taxKnb: number;
  txCount: number;
  updatedAt: number;
  villages: {
    id: number;
    name: string;
    taxMoney: number;
    taxKnb: number;
    txCount: number;
  }[];
}

export function resolveTaxJurisdiction(mapId: number): { cityId: number; taxRate: number; isVillage: boolean } | null {
  const meta = MAPS[mapId];
  if (!meta) return null;
  if (meta.type === 'Country') {
    const cityId = VILLAGE_TO_CITY[mapId] ?? 37;
    return { cityId, taxRate: VILLAGE_TAX_RATE, isVillage: true };
  }
  if (meta.type === 'City' || meta.type === 'Capital') {
    const cityId = (TAX_CITY_IDS as readonly number[]).includes(mapId) ? mapId : 37;
    return { cityId, taxRate: CITY_TAX_RATE, isVillage: false };
  }
  return null;
}

export function villagesOfCity(cityId: number): number[] {
  return Object.entries(VILLAGE_TO_CITY)
    .filter(([, cid]) => cid === cityId)
    .map(([vid]) => Number(vid))
    .sort((a, b) => a - b);
}

export function calculateStallTax(
  mapId: number,
  price: number,
): { cityId: number; taxRate: number; isVillage: boolean; tax: number; net: number } | null {
  const jur = resolveTaxJurisdiction(mapId);
  if (!jur || price <= 0) return null;
  const tax = Math.floor(price * jur.taxRate);
  return {
    ...jur,
    tax,
    net: Math.max(0, price - tax),
  };
}
