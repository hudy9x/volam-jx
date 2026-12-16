import { rollMagicLines } from '../formulas/drops.js';
import { TREMBLE } from '../formulas/tuning.js';
import {
  ITEM_LIST,
  QUALITY,
  createItem,
  itemDef,
  type Item,
  type ItemDef,
} from './items.js';
import {
  MAGIC_KINDS,
  SERIES_NAMES,
  forgeChoices,
  type MagicLine,
} from './magic.js';
import {
  LAM_THUY_TINH_ID,
  LUC_THUY_TINH_ID,
  TU_THUY_TINH_ID,
} from './taytuy.js';

/** 7 ô đặt Thủy Tinh trong cửa sổ Khảm nạm tại Thợ Rèn (giống UiTrembleItem gốc). */
export type TrembleSlot = 'kim' | 'moc' | 'thuy' | 'hoa' | 'tho' | 'upgrade' | 'reroll';

export const TREMBLE_SLOTS: readonly TrembleSlot[] = [
  'kim',
  'moc',
  'thuy',
  'hoa',
  'tho',
  'upgrade',
  'reroll',
] as const;

export const TREMBLE_SLOT_SERIES: Partial<Record<TrembleSlot, number>> = {
  kim: 0,
  moc: 1,
  thuy: 2,
  hoa: 3,
  tho: 4,
};

export const TREMBLE_SLOT_CRYSTAL: Record<TrembleSlot, string> = {
  kim: LAM_THUY_TINH_ID,
  moc: LAM_THUY_TINH_ID,
  thuy: LAM_THUY_TINH_ID,
  hoa: LAM_THUY_TINH_ID,
  tho: LAM_THUY_TINH_ID,
  upgrade: TU_THUY_TINH_ID,
  reroll: LUC_THUY_TINH_ID,
};

export const TREMBLE_SLOT_LABELS: Record<TrembleSlot, string> = {
  kim: 'Đổi hệ Kim',
  moc: 'Đổi hệ Mộc',
  thuy: 'Đổi hệ Thủy',
  hoa: 'Đổi hệ Hỏa',
  tho: 'Đổi hệ Thổ',
  upgrade: 'Nâng +1 cấp (10%)',
  reroll: 'Đổi thuộc tính',
};

const CRYSTAL_NAMES: Record<string, string> = {
  [LAM_THUY_TINH_ID]: 'Lam Thủy Tinh',
  [TU_THUY_TINH_ID]: 'Tử Thủy Tinh',
  [LUC_THUY_TINH_ID]: 'Lục Thủy Tinh',
};

export function isValidTrembleSlot(slot: unknown): slot is TrembleSlot {
  return typeof slot === 'string' && (TREMBLE_SLOTS as readonly string[]).includes(slot);
}

/** Chỉ trang bị trắng hoặc xanh thuộc nhóm MAGIC_KINDS (không phải đồ Hoàng Kim / cố định) mới khảm nạm được. */
export function isTrembleEquip(item: Item | null | undefined): boolean {
  if (!item) return false;
  const def = itemDef(item);
  if (!def || !MAGIC_KINDS.includes(def.kind)) return false;
  if (def.gold || def.fixedMagic) return false;
  return (item.q ?? QUALITY.normal) <= QUALITY.magic;
}

/** Tìm ItemDef cấp kế tiếp (+1 cấp) cùng loại, cùng subtype và cùng giới tính yêu cầu. */
export function findNextLevelDef(def: ItemDef | undefined): ItemDef | undefined {
  if (!def || !MAGIC_KINDS.includes(def.kind) || def.gold || def.fixedMagic) return undefined;
  if (def.level >= TREMBLE.maxLevel) return undefined;
  return ITEM_LIST.find(
    it =>
      it.kind === def.kind &&
      it.type === def.type &&
      (it.sex ?? '') === (def.sex ?? '') &&
      !it.gold &&
      !it.fixedMagic &&
      it.level === def.level + 1,
  );
}

/** Kiểm tra điều kiện khảm nạm; trả về thông báo lỗi tiếng Việt hoặc null nếu hợp lệ. */
export function trembleError(
  item: Item | null | undefined,
  crystal: Item | null | undefined,
  slot: TrembleSlot,
): string | null {
  if (!isValidTrembleSlot(slot)) return 'Ô khảm nạm không hợp lệ.';
  if (!item || !isTrembleEquip(item)) return 'Chỉ có thể khảm nạm trang bị trắng hoặc xanh.';
  if (item.stallPrice && item.stallPrice.price > 0) {
    return 'Hãy gỡ giá bày bán của trang bị trước khi khảm nạm.';
  }
  const needCrystal = TREMBLE_SLOT_CRYSTAL[slot];
  if (!crystal || crystal.def !== needCrystal) {
    return `Ô "${TREMBLE_SLOT_LABELS[slot]}" cần đặt ${CRYSTAL_NAMES[needCrystal]}.`;
  }
  const def = itemDef(item);
  if (!def) return 'Trang bị không hợp lệ.';

  const targetSeries = TREMBLE_SLOT_SERIES[slot];
  if (targetSeries !== undefined) {
    if (item.series === targetSeries) {
      return `Trang bị đã mang hệ ${SERIES_NAMES[targetSeries]}. Hãy chọn ngũ hành khác.`;
    }
    return null;
  }

  if (slot === 'upgrade') {
    if (def.level >= TREMBLE.maxLevel || !findNextLevelDef(def)) {
      return 'Trang bị đã đạt đẳng cấp tối đa, không thể nâng cấp thêm.';
    }
  }
  return null;
}

/** Roll lại toàn bộ dòng ma pháp cho trang bị khi dùng Lam Thủy Tinh hoặc Lục Thủy Tinh (luôn ra ít nhất 1 dòng). */
export function rollTrembleMagic(
  def: ItemDef,
  series: number,
  luck: number,
  rng: () => number = Math.random,
): MagicLine[] {
  let lines = rollMagicLines(def, series, luck, rng);
  for (let attempt = 1; attempt <= 5 && lines.length === 0; attempt++) {
    lines = rollMagicLines(def, series, luck + attempt * 10, rng);
  }
  if (lines.length === 0) {
    const choices = forgeChoices(def, series, 0);
    if (choices.length > 0) {
      const pick = choices[Math.floor(rng() * choices.length)]!;
      const value = pick.min + Math.floor(rng() * (Math.max(pick.min, pick.max) - pick.min + 1));
      lines = [[pick.attr, value]];
    }
  }
  return lines;
}

export interface TrembleOutcome {
  ok: boolean;
  upgraded?: boolean;
  nextDef?: ItemDef;
  item: Item;
  message: string;
}

function cloneMagic(lines: MagicLine[] | undefined): MagicLine[] | undefined {
  return lines?.map(l => (l[2] ? [l[0], l[1], 1] : [l[0], l[1]]) as MagicLine);
}

/** Thực thi kết quả khảm nạm lên một trang bị đã qua `trembleError`. */
export function applyTremble(
  item: Item,
  slot: TrembleSlot,
  rng: () => number = Math.random,
): TrembleOutcome {
  const def = itemDef(item)!;

  if (slot === 'upgrade') {
    const nextDef = findNextLevelDef(def)!;
    if (rng() >= TREMBLE.upgradeSuccessRate) {
      return {
        ok: false,
        upgraded: false,
        item,
        message: 'Nâng cấp trang bị thất bại! Tổn thất 1 Tử Thủy Tinh.',
      };
    }
    const nextItem = createItem(nextDef, item.uid, rng);
    if (item.q !== undefined) nextItem.q = item.q;
    if (item.series !== undefined) nextItem.series = item.series;
    const magic = cloneMagic(item.magic);
    if (magic && magic.length > 0) nextItem.magic = magic;
    return {
      ok: true,
      upgraded: true,
      nextDef,
      item: nextItem,
      message: `Nâng cấp thành công! ${def.name} đã lên ${nextDef.name} (cấp ${nextDef.level}).`,
    };
  }

  const targetSeries = TREMBLE_SLOT_SERIES[slot];
  if (targetSeries !== undefined) {
    const magic = rollTrembleMagic(def, targetSeries, TREMBLE.lamLuck, rng);
    const updated: Item = {
      ...item,
      series: targetSeries,
      q: QUALITY.magic,
      magic,
    };
    return {
      ok: true,
      item: updated,
      message: `Đổi ngũ hành thành công! ${def.name} đã chuyển sang hệ ${SERIES_NAMES[targetSeries]}.`,
    };
  }

  // slot === 'reroll' (Lục Thủy Tinh)
  const series = item.series !== undefined && item.series >= 0 && item.series <= 4
    ? item.series
    : Math.floor(rng() * 5);
  const magic = rollTrembleMagic(def, series, TREMBLE.lucLuck, rng);
  const updated: Item = {
    ...item,
    series,
    q: QUALITY.magic,
    magic,
  };
  return {
    ok: true,
    item: updated,
    message: `Thay đổi thuộc tính ${def.name} thành công!`,
  };
}
