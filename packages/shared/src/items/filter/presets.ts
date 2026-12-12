import type { ItemFilter } from './types.js';

/** Bộ lọc mặc định cân bằng cho `autoKeepValuable`: giữ đồ xanh có giá trị thực tế, tránh giữ đồ cấp thấp lởm. */
export const PRESET_VALUABLE_DEFAULT: ItemFilter = {
  version: 1,
  name: 'Đồ xanh giá trị chuẩn (khuyên dùng)',
  slots: {
    weapon: [
      { id: 'wp-speed', label: 'Vũ khí tốc đánh', tier: 2, tags: ['keep', 'sell'], conditions: [{ attr: 'attackspeed_v', op: '>=', value: 20 }] },
      { id: 'wp-life', label: 'Vũ khí hút sinh lực', tier: 2, tags: ['keep', 'sell'], conditions: [{ attr: 'steallifeenhance_p', op: '>=', value: 5 }] },
      { id: 'wp-mana', label: 'Vũ khí hút nội lực', tier: 2, tags: ['keep', 'sell'], conditions: [{ attr: 'stealmanaenhance_p', op: '>=', value: 5 }] },
      { id: 'wp-phys', label: 'Vũ khí sát thương vật lý %', tier: 2, tags: ['keep', 'sell'], conditions: [{ attr: 'addphysicsdamage_p', op: '>=', value: 60 }] },
      { id: 'wp-cold-in', label: 'Vũ khí băng sát nội công', tier: 2, tags: ['keep', 'sell'], conditions: [{ attr: 'addcoldmagic_v', op: '>=', value: 100 }] },
      { id: 'wp-cold-out', label: 'Vũ khí băng sát ngoại công', tier: 2, tags: ['keep', 'sell'], conditions: [{ attr: 'addcolddamage_v', op: '>=', value: 50 }] },
    ],
    boot: [
      { id: 'boot-speed', label: 'Giày tốc chạy ≥ 30%', tier: 2, tags: ['keep', 'sell'], conditions: [{ attr: 'fastwalkrun_p', op: '>=', value: 30 }] },
    ],
    armor: [
      { id: 'armor-fhr', label: 'Áo phục hồi ≥ 30', tier: 2, tags: ['keep', 'sell'], conditions: [{ attr: 'fasthitrecover_v', op: '>=', value: 30 }] },
    ],
    amulet: [
      { id: 'amulet-allres', label: 'Dây chuyền kháng tất cả ≥ 12', tier: 2, tags: ['keep', 'sell'], conditions: [{ attr: 'allres_p', op: '>=', value: 12 }] },
    ],
    any: [
      { id: 'any-freeze', label: 'Giảm làm chậm ≥ 30%', tier: 1, tags: ['keep'], conditions: [{ attr: 'freezetimereduce_p', op: '>=', value: 30 }] },
      { id: 'any-stun', label: 'Giảm choáng ≥ 30%', tier: 1, tags: ['keep'], conditions: [{ attr: 'stuntimereduce_p', op: '>=', value: 30 }] },
      { id: 'any-poison', label: 'Giảm độc ≥ 30%', tier: 1, tags: ['keep'], conditions: [{ attr: 'poisontimereduce_p', op: '>=', value: 30 }] },
      { id: 'any-hp', label: 'Sinh lực tối đa ≥ 120', tier: 1, tags: ['keep'], conditions: [{ attr: 'lifemax_v', op: '>=', value: 120 }] },
      { id: 'any-mp', label: 'Nội lực tối đa ≥ 120', tier: 1, tags: ['keep'], conditions: [{ attr: 'manamax_v', op: '>=', value: 120 }] },
    ],
  },
};

/** Bộ lọc chặt chỉ giữ đồ cực phẩm (tier cao, dùng cho cấp cao hoặc khi túi chật). */
export const PRESET_HIGH_TIER: ItemFilter = {
  version: 1,
  name: 'Chỉ giữ đồ cực phẩm',
  slots: {
    weapon: [
      {
        id: 'wp-god-speed-phys',
        label: 'Vũ khí tốc đánh + sát thương %',
        tier: 3,
        tags: ['keep', 'sell'],
        conditions: [
          { attr: 'attackspeed_v', op: '>=', value: 25 },
          { attr: 'addphysicsdamage_p', op: '>=', value: 70 },
        ],
      },
      { id: 'wp-high-life', label: 'Vũ khí hút sinh lực ≥ 8%', tier: 3, tags: ['keep', 'sell'], conditions: [{ attr: 'steallifeenhance_p', op: '>=', value: 8 }] },
      { id: 'wp-high-mana', label: 'Vũ khí hút nội lực ≥ 8%', tier: 3, tags: ['keep', 'sell'], conditions: [{ attr: 'stealmanaenhance_p', op: '>=', value: 8 }] },
    ],
    boot: [
      { id: 'boot-40', label: 'Giày tốc chạy 40%', tier: 3, tags: ['keep', 'sell'], conditions: [{ attr: 'fastwalkrun_p', op: '>=', value: 40 }] },
    ],
    armor: [
      { id: 'armor-40', label: 'Áo phục hồi 40', tier: 3, tags: ['keep', 'sell'], conditions: [{ attr: 'fasthitrecover_v', op: '>=', value: 40 }] },
    ],
    amulet: [
      { id: 'amulet-16', label: 'Dây chuyền kháng tất cả ≥ 16', tier: 3, tags: ['keep', 'sell'], conditions: [{ attr: 'allres_p', op: '>=', value: 16 }] },
    ],
    any: [
      { id: 'any-freeze-40', label: 'Giảm làm chậm 40%', tier: 2, tags: ['keep', 'sell'], conditions: [{ attr: 'freezetimereduce_p', op: '>=', value: 40 }] },
      { id: 'any-stun-40', label: 'Giảm choáng 40%', tier: 2, tags: ['keep', 'sell'], conditions: [{ attr: 'stuntimereduce_p', op: '>=', value: 40 }] },
    ],
  },
};

export interface ItemFilterPresetInfo {
  id: string;
  name: string;
  description: string;
  filter: ItemFilter;
}

export const ITEM_FILTER_PRESETS: ItemFilterPresetInfo[] = [
  {
    id: 'valuable-default',
    name: 'Đồ xanh giá trị chuẩn (khuyên dùng)',
    description: 'Giữ vũ khí tốc đánh/hút máu/hút nội lực/sát thương cao, giày ≥30%, áo phục hồi ≥30, kháng tất cả ≥12, giảm khống chế ≥30%.',
    filter: PRESET_VALUABLE_DEFAULT,
  },
  {
    id: 'high-tier',
    name: 'Chỉ giữ đồ cực phẩm',
    description: 'Chỉ giữ đồ có chỉ số gần tối đa (giày 40%, áo 40, hút ≥8%, giảm khống chế 40%, vũ khí tốc+ST cao).',
    filter: PRESET_HIGH_TIER,
  },
];
