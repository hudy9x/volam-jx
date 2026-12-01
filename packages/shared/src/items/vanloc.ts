import { MENPAI } from './equip.js';
import type { GoldTier } from './gold.js';
import { DANGLONG_GOLD } from './danglong.gen.js';
import { HUYENVIEN_GOLD } from './huyenvien.gen.js';
import type { ItemDef } from './items.js';
import { KIMO_GOLD } from './kimo.gen.js';
import { MINHPHUONG_GOLD } from './minhphuong.gen.js';
import { TINHSUONG_GOLD } from './tinhsuong.gen.js';
import { VANLOC_GOLD } from './vanloc.gen.js';
import { XICHLAN_GOLD } from './xichlan.gen.js';

export const TRANGBI_LENH_ID = 'trangbi-lenh';
export const TRANGBI_THACH_ID = 'trangbi-thach';

export const VANLOC_LENH_ID = 'vanloc-lenh';
export const VANLOC_THACH_ID = 'vanloc-thach';
export const HUYENVIEN_LENH_ID = 'huyenvien-lenh';
export const HUYENVIEN_THACH_ID = 'huyenvien-thach';
export const KIMO_LENH_ID = 'kimo-lenh';
export const KIMO_THACH_ID = 'kimo-thach';
export const XICHLAN_LENH_ID = 'xichlan-lenh';
export const XICHLAN_THACH_ID = 'xichlan-thach';
export const MINHPHUONG_LENH_ID = 'minhphuong-lenh';
export const MINHPHUONG_THACH_ID = 'minhphuong-thach';
export const DANGLONG_LENH_ID = 'danglong-lenh';
export const DANGLONG_THACH_ID = 'danglong-thach';
export const TINHSUONG_LENH_ID = 'tinhsuong-lenh';
export const TINHSUONG_THACH_ID = 'tinhsuong-thach';

/** Chi phí & công thức ghép / trùng luyện bằng Trang Bị Thạch -> Trang Bị Lệnh (dùng chung mọi bậc). */
export const UNIVERSAL_GOLD_CRAFT = {
  stonesPerToken: 10,
  craftMoney: 500_000,
  reforgeStones: 3,
  reforgeMoney: 200_000,
} as const;

/** Chi phí & công thức đổi / ghép / trùng luyện trang bị Vân Lộc tại Thợ Rèn. */
export const VANLOC_CRAFT = {
  stonesPerToken: 10,
  craftMoney: 200_000,
  reforgeStones: 3,
  reforgeMoney: 100_000,
} as const;

/** Chi phí & công thức đổi / ghép / trùng luyện trang bị Huyền Viên tại Thợ Rèn. */
export const HUYENVIEN_CRAFT = {
  stonesPerToken: 10,
  craftMoney: 300_000,
  reforgeStones: 3,
  reforgeMoney: 150_000,
} as const;

/** Chi phí & công thức đổi / ghép / trùng luyện trang bị Kim Ô tại Thợ Rèn. */
export const KIMO_CRAFT = {
  stonesPerToken: 10,
  craftMoney: 500_000,
  reforgeStones: 3,
  reforgeMoney: 200_000,
} as const;

/** Chi phí & công thức đổi / ghép / trùng luyện trang bị Xích Lân tại Thợ Rèn. */
export const XICHLAN_CRAFT = {
  stonesPerToken: 10,
  craftMoney: 700_000,
  reforgeStones: 3,
  reforgeMoney: 250_000,
} as const;

/** Chi phí & công thức đổi / ghép / trùng luyện trang bị Minh Phượng tại Thợ Rèn. */
export const MINHPHUONG_CRAFT = {
  stonesPerToken: 10,
  craftMoney: 900_000,
  reforgeStones: 3,
  reforgeMoney: 300_000,
} as const;

/** Chi phí & công thức đổi / ghép / trùng luyện trang bị Đằng Long tại Thợ Rèn. */
export const DANGLONG_CRAFT = {
  stonesPerToken: 10,
  craftMoney: 1_200_000,
  reforgeStones: 3,
  reforgeMoney: 400_000,
} as const;

/** Chi phí & công thức đổi / ghép / trùng luyện trang bị Tinh Sương tại Thợ Rèn. */
export const TINHSUONG_CRAFT = {
  stonesPerToken: 10,
  craftMoney: 1_500_000,
  reforgeStones: 3,
  reforgeMoney: 500_000,
} as const;

export const TRANGBI_MATERIALS: ItemDef[] = [
  {
    id: TRANGBI_LENH_ID,
    kind: 'token',
    type: 3998,
    level: 10,
    name: 'Trang Bị Lệnh',
    icon: 'items/canglangling',
    price: 2_000_000,
    tkAccumPrice: 8000,
    maxStack: 500,
    size: [1, 1],
    desc: 'Lệnh bài vạn năng dùng tại Thợ Rèn để đổi 1 món trang bị Hoàng Kim bất kỳ (Vân Lộc, Huyền Viên, Kim Ô, Xích Lân, Minh Phượng, Đằng Long, Tinh Sương).',
    base: [],
    req: [],
  },
  {
    id: TRANGBI_THACH_ID,
    kind: 'token',
    type: 3999,
    level: 10,
    name: 'Trang Bị Thạch',
    icon: 'items/canglangshi',
    price: 300_000,
    tkAccumPrice: 1000,
    maxStack: 500,
    size: [1, 1],
    desc: 'Bảo thạch vạn năng dùng tại Thợ Rèn để ghép Trang Bị Lệnh (10 viên) hoặc trùng luyện mọi bậc trang bị Hoàng Kim (3 viên).',
    base: [],
    req: [],
  },
];

export const VANLOC_MATERIALS: ItemDef[] = [
  {
    id: VANLOC_LENH_ID,
    kind: 'token',
    type: 2362,
    level: 10,
    name: 'Vân Lộc Lệnh',
    icon: 'items/yunluling',
    price: 500_000,
    tkAccumPrice: 3000,
    maxStack: 500,
    size: [1, 1],
    desc: 'Lệnh bài bộ Vân Lộc. Mang đến Thợ Rèn để đổi 1 món trang bị Vân Lộc tùy chọn.',
    base: [],
    req: [],
  },
  {
    id: VANLOC_THACH_ID,
    kind: 'token',
    type: 2720,
    level: 10,
    name: 'Vân Lộc Thạch',
    icon: 'items/yunlushi',
    price: 100_000,
    tkAccumPrice: 350,
    maxStack: 500,
    size: [1, 1],
    desc: 'Bảo thạch dùng tại Thợ Rèn để ghép Vân Lộc Lệnh (10 viên) hoặc trùng luyện trang bị Vân Lộc (3 viên).',
    base: [],
    req: [],
  },
];

export const HUYENVIEN_MATERIALS: ItemDef[] = [
  {
    id: HUYENVIEN_LENH_ID,
    kind: 'token',
    type: 2360,
    level: 10,
    name: 'Huyền Viên Lệnh',
    icon: 'items/xuanyuanling',
    price: 800_000,
    tkAccumPrice: 4500,
    maxStack: 500,
    size: [1, 1],
    desc: 'Lệnh bài bộ Huyền Viên. Mang đến Thợ Rèn để đổi 1 món trang bị Huyền Viên tùy chọn.',
    base: [],
    req: [],
  },
  {
    id: HUYENVIEN_THACH_ID,
    kind: 'token',
    type: 2722,
    level: 10,
    name: 'Huyền Viên Thạch',
    icon: 'items/xuanyuanshi',
    price: 150_000,
    tkAccumPrice: 500,
    maxStack: 500,
    size: [1, 1],
    desc: 'Bảo thạch dùng tại Thợ Rèn để ghép Huyền Viên Lệnh (10 viên) hoặc trùng luyện trang bị Huyền Viên (3 viên).',
    base: [],
    req: [],
  },
];

export const KIMO_MATERIALS: ItemDef[] = [
  {
    id: KIMO_LENH_ID,
    kind: 'token',
    type: 2358,
    level: 10,
    name: 'Kim Ô Lệnh',
    icon: 'items/jinwuling',
    price: 1_200_000,
    tkAccumPrice: 6000,
    maxStack: 500,
    size: [1, 1],
    desc: 'Lệnh bài bộ Kim Ô. Mang đến Thợ Rèn để đổi 1 món trang bị Kim Ô tùy chọn.',
    base: [],
    req: [],
  },
  {
    id: KIMO_THACH_ID,
    kind: 'token',
    type: 3912,
    level: 10,
    name: 'Kim Ô Thạch',
    icon: 'items/jinwushi',
    price: 200_000,
    tkAccumPrice: 700,
    maxStack: 500,
    size: [1, 1],
    desc: 'Bảo thạch dùng tại Thợ Rèn để ghép Kim Ô Lệnh (10 viên) hoặc trùng luyện trang bị Kim Ô (3 viên).',
    base: [],
    req: [],
  },
];

export const XICHLAN_MATERIALS: ItemDef[] = [
  {
    id: XICHLAN_LENH_ID,
    kind: 'token',
    type: 2379,
    level: 10,
    name: 'Xích Lân Lệnh',
    icon: 'items/chilinling',
    price: 1_500_000,
    tkAccumPrice: 7500,
    maxStack: 500,
    size: [1, 1],
    desc: 'Lệnh bài bộ Xích Lân. Mang đến Thợ Rèn để đổi 1 món trang bị Xích Lân tùy chọn.',
    base: [],
    req: [],
  },
  {
    id: XICHLAN_THACH_ID,
    kind: 'token',
    type: 3522,
    level: 10,
    name: 'Xích Lân Thạch',
    icon: 'items/chilinshi',
    price: 250_000,
    tkAccumPrice: 900,
    maxStack: 500,
    size: [1, 1],
    desc: 'Bảo thạch dùng tại Thợ Rèn để ghép Xích Lân Lệnh (10 viên) hoặc trùng luyện trang bị Xích Lân (3 viên).',
    base: [],
    req: [],
  },
];

export const MINHPHUONG_MATERIALS: ItemDef[] = [
  {
    id: MINHPHUONG_LENH_ID,
    kind: 'token',
    type: 2380,
    level: 10,
    name: 'Minh Phượng Lệnh',
    icon: 'items/mingfengling',
    price: 1_800_000,
    tkAccumPrice: 9000,
    maxStack: 500,
    size: [1, 1],
    desc: 'Lệnh bài bộ Minh Phượng. Mang đến Thợ Rèn để đổi 1 món trang bị Minh Phượng tùy chọn.',
    base: [],
    req: [],
  },
  {
    id: MINHPHUONG_THACH_ID,
    kind: 'token',
    type: 3523,
    level: 10,
    name: 'Minh Phượng Thạch',
    icon: 'items/mingfengshi',
    price: 300_000,
    tkAccumPrice: 1100,
    maxStack: 500,
    size: [1, 1],
    desc: 'Bảo thạch dùng tại Thợ Rèn để ghép Minh Phượng Lệnh (10 viên) hoặc trùng luyện trang bị Minh Phượng (3 viên).',
    base: [],
    req: [],
  },
];

export const DANGLONG_MATERIALS: ItemDef[] = [
  {
    id: DANGLONG_LENH_ID,
    kind: 'token',
    type: 2381,
    level: 10,
    name: 'Đằng Long Lệnh',
    icon: 'items/tenglongling',
    price: 2_200_000,
    tkAccumPrice: 11000,
    maxStack: 500,
    size: [1, 1],
    desc: 'Lệnh bài bộ Đằng Long. Mang đến Thợ Rèn để đổi 1 món trang bị Đằng Long tùy chọn.',
    base: [],
    req: [],
  },
  {
    id: DANGLONG_THACH_ID,
    kind: 'token',
    type: 3524,
    level: 10,
    name: 'Đằng Long Thạch',
    icon: 'items/tenglongshi',
    price: 350_000,
    tkAccumPrice: 1300,
    maxStack: 500,
    size: [1, 1],
    desc: 'Bảo thạch dùng tại Thợ Rèn để ghép Đằng Long Lệnh (10 viên) hoặc trùng luyện trang bị Đằng Long (3 viên).',
    base: [],
    req: [],
  },
];

export const TINHSUONG_MATERIALS: ItemDef[] = [
  {
    id: TINHSUONG_LENH_ID,
    kind: 'token',
    type: 2382,
    level: 10,
    name: 'Tinh Sương Lệnh',
    icon: 'items/baihuling',
    price: 2_600_000,
    tkAccumPrice: 13000,
    maxStack: 500,
    size: [1, 1],
    desc: 'Lệnh bài bộ Tinh Sương. Mang đến Thợ Rèn để đổi 1 món trang bị Tinh Sương tùy chọn.',
    base: [],
    req: [],
  },
  {
    id: TINHSUONG_THACH_ID,
    kind: 'token',
    type: 3525,
    level: 10,
    name: 'Tinh Sương Thạch',
    icon: 'items/baihushi',
    price: 400_000,
    tkAccumPrice: 1500,
    maxStack: 500,
    size: [1, 1],
    desc: 'Bảo thạch dùng tại Thợ Rèn để ghép Tinh Sương Lệnh (10 viên) hoặc trùng luyện trang bị Tinh Sương (3 viên).',
    base: [],
    req: [],
  },
];

export const ALL_GOLD_TIER_MATERIALS: ItemDef[] = [
  ...TRANGBI_MATERIALS,
  ...VANLOC_MATERIALS,
  ...HUYENVIEN_MATERIALS,
  ...KIMO_MATERIALS,
  ...XICHLAN_MATERIALS,
  ...MINHPHUONG_MATERIALS,
  ...DANGLONG_MATERIALS,
  ...TINHSUONG_MATERIALS,
];

export interface GoldTierConfig {
  tier: GoldTier;
  label: string;
  tokenId: string;
  tokenName: string;
  stoneId: string;
  stoneName: string;
  stonesPerToken: number;
  craftMoney: number;
  reforgeStones: number;
  reforgeMoney: number;
  items: ItemDef[];
}

export const GOLD_TIERS: readonly GoldTier[] = [
  'vanloc',
  'huyenvien',
  'kimo',
  'xichlan',
  'minhphuong',
  'danglong',
  'tinhsuong',
];

export const GOLD_TIER_CONFIG: Record<GoldTier, GoldTierConfig> = {
  vanloc: {
    tier: 'vanloc',
    label: 'Vân Lộc',
    tokenId: VANLOC_LENH_ID,
    tokenName: 'Vân Lộc Lệnh',
    stoneId: VANLOC_THACH_ID,
    stoneName: 'Vân Lộc Thạch',
    ...VANLOC_CRAFT,
    items: VANLOC_GOLD,
  },
  huyenvien: {
    tier: 'huyenvien',
    label: 'Huyền Viên',
    tokenId: HUYENVIEN_LENH_ID,
    tokenName: 'Huyền Viên Lệnh',
    stoneId: HUYENVIEN_THACH_ID,
    stoneName: 'Huyền Viên Thạch',
    ...HUYENVIEN_CRAFT,
    items: HUYENVIEN_GOLD,
  },
  kimo: {
    tier: 'kimo',
    label: 'Kim Ô',
    tokenId: KIMO_LENH_ID,
    tokenName: 'Kim Ô Lệnh',
    stoneId: KIMO_THACH_ID,
    stoneName: 'Kim Ô Thạch',
    ...KIMO_CRAFT,
    items: KIMO_GOLD,
  },
  xichlan: {
    tier: 'xichlan',
    label: 'Xích Lân',
    tokenId: XICHLAN_LENH_ID,
    tokenName: 'Xích Lân Lệnh',
    stoneId: XICHLAN_THACH_ID,
    stoneName: 'Xích Lân Thạch',
    ...XICHLAN_CRAFT,
    items: XICHLAN_GOLD,
  },
  minhphuong: {
    tier: 'minhphuong',
    label: 'Minh Phượng',
    tokenId: MINHPHUONG_LENH_ID,
    tokenName: 'Minh Phượng Lệnh',
    stoneId: MINHPHUONG_THACH_ID,
    stoneName: 'Minh Phượng Thạch',
    ...MINHPHUONG_CRAFT,
    items: MINHPHUONG_GOLD,
  },
  danglong: {
    tier: 'danglong',
    label: 'Đằng Long',
    tokenId: DANGLONG_LENH_ID,
    tokenName: 'Đằng Long Lệnh',
    stoneId: DANGLONG_THACH_ID,
    stoneName: 'Đằng Long Thạch',
    ...DANGLONG_CRAFT,
    items: DANGLONG_GOLD,
  },
  tinhsuong: {
    tier: 'tinhsuong',
    label: 'Tinh Sương',
    tokenId: TINHSUONG_LENH_ID,
    tokenName: 'Tinh Sương Lệnh',
    stoneId: TINHSUONG_THACH_ID,
    stoneName: 'Tinh Sương Thạch',
    ...TINHSUONG_CRAFT,
    items: TINHSUONG_GOLD,
  },
};

export const goldTierOf = (def: ItemDef | undefined): GoldTier | undefined => def?.gold?.tier;
export const isVanLocItem = (def: ItemDef | undefined): boolean => def?.gold?.tier === 'vanloc';
export const isHuyenVienItem = (def: ItemDef | undefined): boolean => def?.gold?.tier === 'huyenvien';
export const isKimOItem = (def: ItemDef | undefined): boolean => def?.gold?.tier === 'kimo';
export const isXichLanItem = (def: ItemDef | undefined): boolean => def?.gold?.tier === 'xichlan';
export const isMinhPhuongItem = (def: ItemDef | undefined): boolean => def?.gold?.tier === 'minhphuong';
export const isDangLongItem = (def: ItemDef | undefined): boolean => def?.gold?.tier === 'danglong';
export const isTinhSuongItem = (def: ItemDef | undefined): boolean => def?.gold?.tier === 'tinhsuong';
export const isTierGoldItem = (def: ItemDef | undefined): boolean => !!def?.gold?.tier;

export interface VanLocSuiteInfo {
  suite: number;
  name: string;
  faction: string;
  menpai: number;
  pieces: ItemDef[];
}

/** Danh sách 27 bộ theo bậc `tier` (hoặc lọc theo `faction`). */
export function goldTierSuites(tier: GoldTier, faction?: string): VanLocSuiteInfo[] {
  const cfg = GOLD_TIER_CONFIG[tier];
  const bySuite = new Map<number, ItemDef[]>();
  for (const def of cfg.items) {
    const suite = def.gold?.suite;
    if (suite === undefined) continue;
    let list = bySuite.get(suite);
    if (!list) {
      list = [];
      bySuite.set(suite, list);
    }
    list.push(def);
  }
  const out: VanLocSuiteInfo[] = [];
  for (const [suite, pieces] of bySuite) {
    const first = pieces[0];
    const menpai = first?.req.find(r => r[0] === 'requiremenpai')?.[1];
    if (menpai === undefined) continue;
    const fKey = MENPAI[menpai];
    if (!fKey || (faction && fKey !== faction)) continue;
    const words = pieces.map(p => p.name.split(' '));
    const common: string[] = [];
    for (let i = 0; words.every(w => w[i] !== undefined && w[i] === words[0][i]); i++) common.push(words[0][i]);
    out.push({
      suite,
      name: common.join(' ') || first.name,
      faction: fKey,
      menpai,
      pieces,
    });
  }
  return out.sort((a, b) => a.menpai - b.menpai || a.suite - b.suite);
}

/** Danh sách 27 bộ Vân Lộc (hoặc lọc theo `faction`). */
export function vanlocSuites(faction?: string): VanLocSuiteInfo[] {
  return goldTierSuites('vanloc', faction);
}
