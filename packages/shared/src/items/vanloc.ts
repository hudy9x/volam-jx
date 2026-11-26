import { MENPAI } from './equip.js';
import type { ItemDef } from './items.js';
import { VANLOC_GOLD } from './vanloc.gen.js';

export const VANLOC_LENH_ID = 'vanloc-lenh';
export const VANLOC_THACH_ID = 'vanloc-thach';

/** Chi phí & công thức đổi / ghép / trùng luyện trang bị Vân Lộc tại Thợ Rèn. */
export const VANLOC_CRAFT = {
  stonesPerToken: 10,
  craftMoney: 200_000,
  reforgeStones: 3,
  reforgeMoney: 100_000,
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
    maxStack: 50,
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
    maxStack: 50,
    size: [1, 1],
    desc: 'Bảo thạch dùng tại Thợ Rèn để ghép Vân Lộc Lệnh (10 viên) hoặc trùng luyện trang bị Vân Lộc (3 viên).',
    base: [],
    req: [],
  },
];

export const isVanLocItem = (def: ItemDef | undefined): boolean => def?.gold?.tier === 'vanloc';

export interface VanLocSuiteInfo {
  suite: number;
  name: string;
  faction: string;
  menpai: number;
  pieces: ItemDef[];
}

/** Danh sách 27 bộ Vân Lộc (hoặc lọc theo `faction`). */
export function vanlocSuites(faction?: string): VanLocSuiteInfo[] {
  const bySuite = new Map<number, ItemDef[]>();
  for (const def of VANLOC_GOLD) {
    let list = bySuite.get(def.gold.suite);
    if (!list) {
      list = [];
      bySuite.set(def.gold.suite, list);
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
