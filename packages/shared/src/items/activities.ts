import type { ItemDef } from './items.js';

export const SATTHU_GIAN_ID = 'satthu-gian';
export const SHXT_PIECE_ID = 'shxt-piece';
export const PHUQUY_CAMHAP_ID = 'phuquy-camhap';

/** Vật phẩm nhiệm vụ & hoạt động: Sát Thủ Giản, Mảnh Sơn Hà Xã Tắc, Phú Quý Cẩm Hạp. */
export const ACTIVITY_ITEMS: ItemDef[] = [
  {
    id: SATTHU_GIAN_ID,
    kind: 'token',
    type: 0,
    level: 1,
    name: 'Sát Thủ Giản',
    icon: 'items/taskobj106',
    price: 0,
    size: [1, 1],
    maxStack: 500,
    base: [],
    req: [],
    desc: 'Lệnh bài thu được từ Nhiệm vụ Sát Thủ (9x), dùng làm điều kiện tham gia Vượt Ải (Thách Thức Thời Gian).',
  },
  {
    id: SHXT_PIECE_ID,
    kind: 'token',
    type: 0,
    level: 1,
    name: 'Mảnh Sơn Hà Xã Tắc',
    icon: 'items/taskobj400',
    price: 0,
    size: [1, 1],
    maxStack: 999,
    base: [],
    req: [],
    desc: 'Thu thập khi làm nhiệm vụ Dã Tẩu hoặc đánh quái luyện công. Dùng 100 mảnh để hủy nhiệm vụ Dã Tẩu mà không mất chuỗi.',
  },
  {
    id: PHUQUY_CAMHAP_ID,
    kind: 'token',
    type: 0,
    level: 1,
    name: 'Phú Quý Cẩm Hạp',
    icon: 'items/taskobj126',
    price: 10_000,
    size: [1, 1],
    maxStack: 99,
    base: [],
    req: [],
    desc: 'Dùng để ghi 1 kỳ dự đoán Con Số May Mắn tại Thần Tài (Biện Kinh) mà không tốn ngân lượng.',
  },
];
