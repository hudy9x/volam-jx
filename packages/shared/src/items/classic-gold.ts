import type { ItemDef } from './items.js';
import { CLASSIC_GOLD_ITEMS, CLASSIC_GOLD_SUITES } from './gold-classic.gen.js';

export const CLASSIC_SUITE_THIENHOANG = CLASSIC_GOLD_SUITES.thienhoang; // 41 (9 món, cấp 20+)
export const CLASSIC_SUITE_KIMPHONG = CLASSIC_GOLD_SUITES.kimphong;     // 42 (9 món, cấp 30..60)
export const CLASSIC_SUITE_HIEPCOT = CLASSIC_GOLD_SUITES.hiepcot;       // 43 (4 món, cấp 35..50)
export const CLASSIC_SUITE_NHUTINH = CLASSIC_GOLD_SUITES.nhutinh;       // 44 (4 món, cấp 35..50)

export const CLASSIC_GIFT_BOX_IDS = {
  thienhoang: 'lebao-thienhoang',
  kimphong: 'lebao-kimphong',
  hiepcot: 'lebao-hiepcot',
  nhutinh: 'lebao-nhutinh',
} as const;

export const CLASSIC_SUITE_LABELS: Record<number, string> = {
  [CLASSIC_SUITE_THIENHOANG]: 'Thiên Hoàng (9 món, cấp 20+)',
  [CLASSIC_SUITE_KIMPHONG]: 'Kim Phong (9 món, cấp 30–60)',
  [CLASSIC_SUITE_HIEPCOT]: 'Hiệp Cốt (4 món, cấp 35–50)',
  [CLASSIC_SUITE_NHUTINH]: 'Nhu Tình (4 món, cấp 35–50)',
};

export const CLASSIC_GIFT_BOXES: ItemDef[] = [
  {
    id: CLASSIC_GIFT_BOX_IDS.thienhoang,
    kind: 'elixir',
    type: 201,
    level: 1,
    name: 'Thiên Hoàng Lễ Bao',
    icon: 'items/zhuanyunbao_big',
    price: 0,
    size: [1, 1],
    desc: 'Lễ bao Hoàng Kim cổ điển. Mở ra nhận trọn bộ 9 món Thiên Hoàng (tăng May Mắn, mặc từ cấp 20).',
    base: [],
    req: [],
    maxStack: 10,
    giftBox: { suite: CLASSIC_SUITE_THIENHOANG, label: 'Thiên Hoàng (9 món)' },
  },
  {
    id: CLASSIC_GIFT_BOX_IDS.kimphong,
    kind: 'elixir',
    type: 202,
    level: 1,
    name: 'Kim Phong Lễ Bao',
    icon: 'items/zhuanyunbao_big',
    price: 0,
    size: [1, 1],
    desc: 'Lễ bao Hoàng Kim cổ điển. Mở ra nhận trọn bộ 9 món Kim Phong.',
    base: [],
    req: [],
    maxStack: 10,
    giftBox: { suite: CLASSIC_SUITE_KIMPHONG, label: 'Kim Phong (9 món)' },
  },
  {
    id: CLASSIC_GIFT_BOX_IDS.hiepcot,
    kind: 'elixir',
    type: 203,
    level: 1,
    name: 'Hiệp Cốt Lễ Bao',
    icon: 'items/zhuanyunbao_big',
    price: 0,
    size: [1, 1],
    desc: 'Lễ bao Hoàng Kim cổ điển. Mở ra nhận trọn bộ 4 món Hiệp Cốt.',
    base: [],
    req: [],
    maxStack: 10,
    giftBox: { suite: CLASSIC_SUITE_HIEPCOT, label: 'Hiệp Cốt (4 món)' },
  },
  {
    id: CLASSIC_GIFT_BOX_IDS.nhutinh,
    kind: 'elixir',
    type: 204,
    level: 1,
    name: 'Nhu Tình Lễ Bao',
    icon: 'items/zhuanyunbao_big',
    price: 0,
    size: [1, 1],
    desc: 'Lễ bao Hoàng Kim cổ điển. Mở ra nhận trọn bộ 4 món Nhu Tình.',
    base: [],
    req: [],
    maxStack: 10,
    giftBox: { suite: CLASSIC_SUITE_NHUTINH, label: 'Nhu Tình (4 món)' },
  },
];

/** Trả về danh sách các món trang bị thuộc bộ cổ điển theo `suite` (41..44). */
export function classicSuitePieces(suite: number): ItemDef[] {
  return CLASSIC_GOLD_ITEMS.filter(it => it.gold.suite === suite);
}

/** Trả về `ItemDef` của Lễ bao tương ứng với `suite` (nếu có). */
export function classicGiftBoxForSuite(suite: number): ItemDef | undefined {
  return CLASSIC_GIFT_BOXES.find(b => b.giftBox?.suite === suite);
}
