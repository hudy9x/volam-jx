import { MENPAI } from './equip.js';
import type { GoldTier } from './gold.js';
import { HUYENVIEN_GOLD } from './huyenvien.gen.js';
import type { ItemDef } from './items.js';
import { KIMO_GOLD } from './kimo.gen.js';
import { VANLOC_GOLD } from './vanloc.gen.js';

export const VANLOC_LENH_ID = 'vanloc-lenh';
export const VANLOC_THACH_ID = 'vanloc-thach';
export const HUYENVIEN_LENH_ID = 'huyenvien-lenh';
export const HUYENVIEN_THACH_ID = 'huyenvien-thach';
export const KIMO_LENH_ID = 'kimo-lenh';
export const KIMO_THACH_ID = 'kimo-thach';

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

export const ALL_GOLD_TIER_MATERIALS: ItemDef[] = [
  ...VANLOC_MATERIALS,
  ...HUYENVIEN_MATERIALS,
  ...KIMO_MATERIALS,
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

export const GOLD_TIERS: readonly GoldTier[] = ['vanloc', 'huyenvien', 'kimo'];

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
};

export const goldTierOf = (def: ItemDef | undefined): GoldTier | undefined => def?.gold?.tier;
export const isVanLocItem = (def: ItemDef | undefined): boolean => def?.gold?.tier === 'vanloc';
export const isHuyenVienItem = (def: ItemDef | undefined): boolean => def?.gold?.tier === 'huyenvien';
export const isKimOItem = (def: ItemDef | undefined): boolean => def?.gold?.tier === 'kimo';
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
