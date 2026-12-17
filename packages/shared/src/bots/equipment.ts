import {
  DISABLED_MAGIC_ATTRS,
  forgeChoices,
  isMagicAttrEnabled,
  magicRange,
  type ForgeLines,
  type MagicLine,
} from '../items/magic.js';
import { MAGIC_ATTRIBS, type MagicAttribRow } from '../items/magicattrib.gen.js';
import type { ItemDef, ItemKind } from '../items/items.js';

/** USER 2026-11-14: every bot's green weapon has both steals at the table-wide maximum.
 * Bot-only option override: these two prefixes may exceed the row allowed by the weapon's tier.
 * Other options still obey the ordinary forge choices. Player crafting is unchanged.
 */
export function botGreenLines(def: ItemDef, series: number): ForgeLines {
  const weapon = def.kind === 'melee' || def.kind === 'range';
  const required = new Map(weapon ? [[0, 'steallifeenhance_p'], [2, 'stealmanaenhance_p']] : []);
  const seen = new Set(required.values());
  return Array.from({ length: 6 }, (_, pos) => {
    const attr = required.get(pos);
    if (attr) {
      const range = magicRange(attr, true);
      if (!range) throw new Error(`Missing mandatory bot weapon option: ${attr}`);
      return [attr, range[1]];
    }
    const choice = forgeChoices(def, series, pos).find(c => !seen.has(c.attr) && c.max > 0);
    if (!choice) return null;
    seen.add(choice.attr); return [choice.attr, choice.max];
  });
}

const globalBoundsCache = new Map<string, { min: number; max: number }>();

function globalMagicBounds(attr: string): { min: number; max: number } | null {
  const cached = globalBoundsCache.get(attr);
  if (cached) return cached;
  let min = Infinity;
  let max = -Infinity;
  for (const r of MAGIC_ATTRIBS) {
    if (r.attr !== attr) continue;
    if (r.min < min) min = r.min;
    if (r.max > max) max = r.max;
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
  const bounds = { min, max };
  globalBoundsCache.set(attr, bounds);
  return bounds;
}

/**
 * Trần 50% giá trị tối đa toàn bảng cho thuộc tính trang bị của 40 bot farm.
 * Các thuộc tính nhị phân (`indestructible_b` hoặc max <= 1) giữ nguyên `1`.
 */
export function halfMaxCap(attr: string): number {
  const bounds = globalMagicBounds(attr);
  if (!bounds) return 1;
  if (attr === 'indestructible_b' || bounds.max <= 1) return 1;
  return Math.max(1, Math.floor(bounds.max * 0.5));
}

function rollIntInclusive(lo: number, hi: number, rng: () => number): number {
  if (hi <= lo) return lo;
  return lo + Math.floor(rng() * (hi - lo + 1));
}

function rollCappedValue(row: { attr: string; min: number; max: number }, rng: () => number): number {
  const cap = halfMaxCap(row.attr);
  if (row.min <= cap) {
    return rollIntInclusive(row.min, Math.min(Math.max(row.min, row.max), cap), rng);
  }
  const gMin = globalMagicBounds(row.attr)?.min ?? 1;
  return rollIntInclusive(Math.min(gMin, cap), cap, rng);
}

function pickWeightedMagicRow(cands: readonly MagicAttribRow[], kind: ItemKind, rng: () => number): MagicAttribRow {
  let total = 0;
  for (const r of cands) total += Math.max(0, r.weights[kind] ?? 0);
  if (total <= 0) return cands[Math.floor(rng() * cands.length)];
  let pick = rng() * total;
  for (const r of cands) {
    pick -= Math.max(0, r.weights[kind] ?? 0);
    if (pick <= 0) return r;
  }
  return cands[cands.length - 1];
}

function magicCandidates(
  def: ItemDef,
  series: number,
  prefix: boolean,
  used: ReadonlySet<string>,
  disabled: ReadonlySet<string> = DISABLED_MAGIC_ATTRS,
): MagicAttribRow[] {
  return MAGIC_ATTRIBS.filter(r =>
    isMagicAttrEnabled(r.attr, disabled)
    && r.prefix === prefix
    && r.level <= def.level
    && !used.has(r.attr)
    && (prefix || r.series === -1 || r.series === series)
    && (r.weights[def.kind] ?? 0) > 0,
  );
}

/** Chọn số dòng thuộc tính cho 40 bot farm: 70% 3 dòng, 20% 4 dòng, 10% 5 dòng. */
export function pickFarmBotLineCount(rng: () => number = Math.random): 3 | 4 | 5 {
  const u = rng();
  if (u < 0.70) return 3;
  if (u < 0.90) return 4;
  return 5;
}

/**
 * Roll 3–5 dòng ngũ hành (70% 3 dòng) cho 9 ô phòng cụ/trang sức của bot farm,
 * tuân thủ chẵn/lẻ hiện-ẩn và chặn trần 50% max toàn bảng.
 */
export function rollFarmBotArmorLines(def: ItemDef, series: number, rng: () => number = Math.random): MagicLine[] {
  const count = pickFarmBotLineCount(rng);
  const out: MagicLine[] = [];
  const used = new Set<string>();
  for (let pos = 0; pos < count; pos++) {
    const prefix = pos % 2 === 0;
    const cands = magicCandidates(def, series, prefix, used);
    if (!cands.length) break;
    const r = pickWeightedMagicRow(cands, def.kind, rng);
    used.add(r.attr);
    const v = rollCappedValue(r, rng);
    out.push(prefix ? [r.attr, v] : [r.attr, v, 1]);
  }
  return out;
}

/**
 * Roll 3–5 dòng (70% 3 dòng) cho vũ khí của bot farm:
 * - Dòng 0 (hiện): tốc độ đánh `20` hoặc `30`.
 * - Dòng 2 (hiện): hút sinh lực `3–5%` riêng cho Thiên Vương (`tianwang`), hút nội lực `3–5%` cho phái khác.
 * - Các dòng ẩn/hiện còn lại roll theo trọng số và chặn trần 50% max toàn bảng.
 */
export function rollFarmBotWeaponLines(
  def: ItemDef,
  series: number,
  faction: string,
  rng: () => number = Math.random,
): MagicLine[] {
  const count = pickFarmBotLineCount(rng);
  const speed = rng() < 0.5 ? 20 : 30;
  const stealAttr = faction === 'tianwang' ? 'steallifeenhance_p' : 'stealmanaenhance_p';
  const stealVal = rollIntInclusive(3, 5, rng);
  const used = new Set<string>(['attackspeed_v', 'steallifeenhance_p', 'stealmanaenhance_p']);
  const slots: MagicLine[] = new Array<MagicLine>(count);
  slots[0] = ['attackspeed_v', speed];
  slots[2] = [stealAttr, stealVal];

  for (let pos = 0; pos < count; pos++) {
    if (pos === 0 || pos === 2) continue;
    const prefix = pos % 2 === 0;
    const cands = magicCandidates(def, series, prefix, used);
    if (!cands.length) {
      // Nếu thiếu ứng viên cho vị trí >= 3, dừng gọn mảng tại đây để giữ nguyên thứ tự chẵn/lẻ
      return slots.slice(0, pos);
    }
    const r = pickWeightedMagicRow(cands, def.kind, rng);
    used.add(r.attr);
    const v = rollCappedValue(r, rng);
    slots[pos] = prefix ? [r.attr, v] : [r.attr, v, 1];
  }
  return slots;
}
