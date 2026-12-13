import type { ItemDef } from './items.js';

export type ExpElixirTier = 'normal' | 'special';

export interface ExpElixirEffect {
  tier: ExpElixirTier;
  durationMs: number;
}

export type LuckElixirKind = 'guihuajiu' | 'tianshanyulu';

export interface LuckElixirEffect {
  kind: LuckElixirKind;
  luck: number;
  durationMs: number;
  /** Áp dụng cho cả đồng đội cùng tổ đội trên cùng bản đồ (SHXT Quế Hoa Tửu). */
  party?: boolean;
}

export interface LuckBuffEntry {
  until: number;
  luck: number;
}

export type LuckBuffs = Partial<Record<LuckElixirKind, LuckBuffEntry>>;

const LUCK_ELIXIR_KINDS: readonly LuckElixirKind[] = ['guihuajiu', 'tianshanyulu'];

export function pruneLuckBuffs(buffs: LuckBuffs | undefined, now = Date.now()): LuckBuffs | undefined {
  if (!buffs) return undefined;
  const out: LuckBuffs = {};
  let count = 0;
  for (const kind of LUCK_ELIXIR_KINDS) {
    const entry = buffs[kind];
    if (entry && entry.until > now && entry.luck > 0) {
      out[kind] = { until: entry.until, luck: entry.luck };
      count++;
    }
  }
  return count > 0 ? out : undefined;
}

export function activeLuckBuffBonus(buffs: LuckBuffs | undefined, now = Date.now()): number {
  if (!buffs) return 0;
  let total = 0;
  for (const kind of LUCK_ELIXIR_KINDS) {
    const entry = buffs[kind];
    if (entry && entry.until > now && entry.luck > 0) total += entry.luck;
  }
  return total;
}

export interface ExpElixirConfig {
  /** Hệ số nhân kinh nghiệm của Tiên Thảo Lộ thường (vd: 2, 10, 100). */
  normal: number;
  /** Hệ số nhân kinh nghiệm của Tiên Thảo Lộ đặc biệt (vd: 2, 10, 100). */
  special: number;
}

/** Cấu hình mặc định hệ số nhân kinh nghiệm của Tiên Thảo Lộ (có thể chỉnh trực tiếp ở đây hoặc qua GM Tool). */
export const EXP_ELIXIR: ExpElixirConfig = {
  normal: 2,
  special: 2,
};

let activeConfig: ExpElixirConfig = { ...EXP_ELIXIR };

export function getExpElixirConfig(): ExpElixirConfig {
  return { ...activeConfig };
}

export function setExpElixirConfig(next: Partial<ExpElixirConfig>): ExpElixirConfig {
  const clamp = (v: unknown, fallback: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 1 ? Math.min(10_000, Math.round(n * 100) / 100) : fallback;
  };
  activeConfig = {
    normal: clamp(next.normal, activeConfig.normal),
    special: clamp(next.special, activeConfig.special),
  };
  return getExpElixirConfig();
}

export function getExpElixirMultiplier(tier: ExpElixirTier): number {
  return tier === 'special' ? activeConfig.special : activeConfig.normal;
}

export function formatExpElixirCode(cfg: ExpElixirConfig): string {
  return `export const EXP_ELIXIR: ExpElixirConfig = {\n  normal: ${cfg.normal},\n  special: ${cfg.special},\n};\n`;
}

export const ELIXIR_ITEMS: ItemDef[] = [
  {
    id: 'xiancaolu',
    kind: 'elixir',
    type: 1,
    level: 1,
    name: 'Tiên Thảo Lộ',
    icon: 'items/xiancaolu',
    price: 10000,
    size: [1, 1],
    maxStack: 50,
    desc: 'Nội 1 giờ, nhân kinh nghiệm nhận được khi đánh quái (tái sử dụng làm mới thời gian).',
    base: [],
    req: [],
    elixir: { tier: 'normal', durationMs: 3_600_000 },
  },
  {
    id: 'xiancaolu-sp',
    kind: 'elixir',
    type: 2,
    level: 2,
    name: 'Tiên Thảo Lộ đặc biệt',
    icon: 'items/xiancaolu-sp',
    price: 50000,
    size: [1, 1],
    maxStack: 50,
    desc: 'Nội 8 giờ, nhân kinh nghiệm nhận được khi đánh quái (tái sử dụng làm mới thời gian).',
    base: [],
    req: [],
    elixir: { tier: 'special', durationMs: 8 * 3_600_000 },
  },
  {
    id: 'guihuajiu',
    kind: 'elixir',
    type: 3,
    level: 1,
    name: 'Quế Hoa Tửu',
    icon: 'items/guihuajiu',
    price: 5000,
    size: [1, 1],
    maxStack: 50,
    desc: 'Nội 30 phút, bản thân cùng đồng đội tăng 20 điểm May mắn (tái sử dụng làm mới thời gian, cộng dồn với Thiên Sơn Bảo Lộ).',
    base: [],
    req: [],
    luckElixir: { kind: 'guihuajiu', luck: 20, durationMs: 30 * 60_000, party: true },
  },
  {
    id: 'tianshanyulu',
    kind: 'elixir',
    type: 4,
    level: 2,
    name: 'Thiên Sơn Bảo Lộ',
    icon: 'items/tianshanyulu',
    price: 10000,
    size: [1, 1],
    maxStack: 50,
    desc: 'Nội 1 giờ, tăng 10 điểm May mắn (tái sử dụng làm mới thời gian, cộng dồn với Quế Hoa Tửu).',
    base: [],
    req: [],
    luckElixir: { kind: 'tianshanyulu', luck: 10, durationMs: 3_600_000 },
  },
];
