import type { ItemDef } from './items.js';

export const TINH_HONG_ID = 'tinhhong-baothach';
export const LAM_THUY_TINH_ID = 'lam-thuytinh';
export const TU_THUY_TINH_ID = 'tu-thuytinh';
export const LUC_THUY_TINH_ID = 'luc-thuytinh';

export const THUY_TINH_IDS = [
  LAM_THUY_TINH_ID,
  TU_THUY_TINH_ID,
  LUC_THUY_TINH_ID,
] as const;

export const TAYTUY_STONE_IDS = [
  TINH_HONG_ID,
  ...THUY_TINH_IDS,
] as const;

/** Tỉ lệ rơi Thủy Tinh (Lam/Tử/Lục) và Tinh Hồng Bảo Thạch từ các nguồn trong game. */
export const TAYTUY_DROP_RATES = {
  blueBoss: 0.01,    // 1% mỗi Boss Xanh
  goldenBoss: 0.15,  // 15% mỗi Boss Hoàng Kim (tung 1 lần độc lập)
  satThu: 0.05,      // 5% mỗi nhiệm vụ Sát Thủ
  daTau: 0.03,       // 3% mỗi lượt Dã Tẩu
} as const;

/** Vật phẩm dùng để lên Đảo Tẩy Tủy (bán ở Kỳ Trân Các, rơi từ Boss và thưởng Dã Tẩu). */
export const TAYTUY_ITEMS: ItemDef[] = [
  {
    id: TINH_HONG_ID,
    kind: 'token',
    type: 0,
    level: 1,
    name: 'Tinh Hồng Bảo Thạch',
    icon: 'items/tinhhong-baothach',
    price: 50_000,
    size: [1, 1],
    maxStack: 99,
    base: [],
    req: [],
    desc: 'Bảo thạch thần bí. Mang đủ 6 viên nộp cho Xa phu tại thất đại thành thị để lên Đảo Tẩy Tủy tẩy điểm tiềm năng.',
  },
  {
    id: LAM_THUY_TINH_ID,
    kind: 'token',
    type: 0,
    level: 1,
    name: 'Lam Thủy Tinh',
    icon: 'items/lam-thuytinh',
    price: 100_000,
    size: [1, 1],
    maxStack: 99,
    base: [],
    req: [],
    desc: 'Thủy tinh quý hiếm. Dùng tại Thợ rèn để đổi ngũ hành & quay lại toàn bộ thuộc tính trang bị xanh/trắng, hoặc nộp đủ 3 viên Thủy Tinh cho Xa phu để lên Đảo Tẩy Tủy.',
  },
  {
    id: TU_THUY_TINH_ID,
    kind: 'token',
    type: 0,
    level: 1,
    name: 'Tử Thủy Tinh',
    icon: 'items/tu-thuytinh',
    price: 100_000,
    size: [1, 1],
    maxStack: 99,
    base: [],
    req: [],
    desc: 'Thủy tinh quý hiếm. Dùng tại Thợ rèn để nâng +1 cấp trang bị xanh/trắng (tối đa cấp 10, giữ nguyên dòng thuộc tính, tỉ lệ 10%), hoặc nộp đủ 3 viên Thủy Tinh cho Xa phu để lên Đảo Tẩy Tủy.',
  },
  {
    id: LUC_THUY_TINH_ID,
    kind: 'token',
    type: 0,
    level: 1,
    name: 'Lục Thủy Tinh',
    icon: 'items/luc-thuytinh',
    price: 100_000,
    size: [1, 1],
    maxStack: 99,
    base: [],
    req: [],
    desc: 'Thủy tinh quý hiếm. Dùng tại Thợ rèn để quay lại toàn bộ dòng thuộc tính của trang bị xanh/trắng, hoặc nộp đủ 3 viên Thủy Tinh cho Xa phu để lên Đảo Tẩy Tủy.',
  },
];
