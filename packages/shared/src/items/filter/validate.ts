import { attrText } from '../describe.js';
import { isMagicAttrEnabled } from '../magic.js';
import { MAGIC_ATTRIBS } from '../magicattrib.gen.js';
import {
  FILTER_LIMITS,
  FILTER_OPS,
  FILTER_SLOT_KEYS,
  FILTER_SLOT_LABELS,
  FILTER_VERSION,
  filterSlotToItemKinds,
  type FilterCondition,
  type FilterGroup,
  type FilterLineScope,
  type FilterMatch,
  type FilterOp,
  type FilterSlotKey,
  type ItemFilter,
} from './types.js';

export interface AttrChoice {
  attr: string;
  label: string;
  min: number;
  max: number;
  prefix: boolean;
  suffix: boolean;
}

const VALID_SLOT_SET = new Set<string>(FILTER_SLOT_KEYS);
const VALID_OP_SET = new Set<string>(FILTER_OPS);
const VALID_LINE_SET = new Set<string>(['any', 'visible', 'hidden']);

/** Danh sách thuộc tính hợp lệ cho `slot` (tổng hợp trực tiếp từ MAGIC_ATTRIBS, không hardcode khoảng). */
export function attrChoicesForSlot(slot: FilterSlotKey): AttrChoice[] {
  const kinds = new Set(filterSlotToItemKinds(slot));
  const map = new Map<string, { min: number; max: number; prefix: boolean; suffix: boolean }>();
  for (const r of MAGIC_ATTRIBS) {
    if (!isMagicAttrEnabled(r.attr)) continue;
    if (!r.kinds.some(k => kinds.has(k))) continue;
    const cur = map.get(r.attr);
    if (!cur) {
      map.set(r.attr, { min: r.min, max: r.max, prefix: r.prefix, suffix: !r.prefix });
    } else {
      cur.min = Math.min(cur.min, r.min);
      cur.max = Math.max(cur.max, r.max);
      if (r.prefix) cur.prefix = true;
      else cur.suffix = true;
    }
  }
  return [...map.entries()]
    .map(([attr, info]) => ({
      attr,
      label: attrText(attr, info.max).replace(new RegExp(`${info.max}`, 'g'), 'X'),
      min: info.min,
      max: info.max,
      prefix: info.prefix,
      suffix: info.suffix,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'vi'));
}

/** Khoảng giá trị `[min, max]` hợp lệ của `attr` trên `slot` và `line`. */
export function attrRangeForSlot(
  attr: string,
  slot: FilterSlotKey,
  line: FilterLineScope = 'any',
): [number, number] | undefined {
  const kinds = new Set(filterSlotToItemKinds(slot));
  let lo = Infinity;
  let hi = -Infinity;
  for (const r of MAGIC_ATTRIBS) {
    if (r.attr !== attr) continue;
    if (!r.kinds.some(k => kinds.has(k))) continue;
    if (line === 'visible' && !r.prefix) continue;
    if (line === 'hidden' && r.prefix) continue;
    if (r.min < lo) lo = r.min;
    if (r.max > hi) hi = r.max;
  }
  return lo <= hi ? [lo, hi] : undefined;
}

function normalizeMatch(raw: unknown): FilterMatch | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const v = raw as Record<string, unknown>;
  const out: FilterMatch = {};
  if (Array.isArray(v.series)) {
    const series = [...new Set(v.series.filter((s): s is number => Number.isInteger(s) && s >= 0 && s <= 4))];
    if (series.length) out.series = series;
  }
  if (Array.isArray(v.level) && v.level.length >= 2) {
    const lo = typeof v.level[0] === 'number' && Number.isFinite(v.level[0]) ? Math.max(0, Math.floor(v.level[0])) : null;
    const hi = typeof v.level[1] === 'number' && Number.isFinite(v.level[1]) ? Math.max(0, Math.floor(v.level[1])) : null;
    if (lo !== null || hi !== null) out.level = [lo, hi];
  }
  if (v.quality === 'blue' || v.quality === 'gold' || v.quality === 'any') {
    out.quality = v.quality;
  }
  return Object.keys(out).length ? out : undefined;
}

export function validateFilter(raw: unknown): { ok: true; filter: ItemFilter } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { ok: false, errors: ['Bộ lọc phải là một đối tượng JSON hợp lệ.'] };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.version !== FILTER_VERSION) {
    errors.push(`Phiên bản bộ lọc phải là ${FILTER_VERSION}.`);
  }
  if (!obj.slots || typeof obj.slots !== 'object' || Array.isArray(obj.slots)) {
    errors.push('Thiếu danh sách ô trang bị (slots).');
    return { ok: false, errors };
  }

  const slotEntries = Object.entries(obj.slots as Record<string, unknown>);
  if (slotEntries.length > FILTER_LIMITS.maxSlots) {
    errors.push(`Số loại ô vượt giới hạn tối đa ${FILTER_LIMITS.maxSlots}.`);
  }

  const cleanSlots: Partial<Record<FilterSlotKey, FilterGroup[]>> = {};

  for (const [slotKey, rawGroups] of slotEntries) {
    if (!VALID_SLOT_SET.has(slotKey)) {
      errors.push(`Loại ô không hợp lệ: ${slotKey}.`);
      continue;
    }
    const slot = slotKey as FilterSlotKey;
    const slotName = FILTER_SLOT_LABELS[slot];
    if (!Array.isArray(rawGroups)) {
      errors.push(`${slotName}: danh sách nhóm phải là mảng.`);
      continue;
    }
    if (rawGroups.length > FILTER_LIMITS.maxGroupsPerSlot) {
      errors.push(`${slotName}: tối đa ${FILTER_LIMITS.maxGroupsPerSlot} nhóm.`);
      continue;
    }

    const cleanGroups: FilterGroup[] = [];
    rawGroups.forEach((rawGroup, gi) => {
      if (!rawGroup || typeof rawGroup !== 'object') {
        errors.push(`${slotName} · Nhóm ${gi + 1}: dữ liệu không hợp lệ.`);
        return;
      }
      const g = rawGroup as Record<string, unknown>;
      const id = typeof g.id === 'string' && g.id.trim() ? g.id.trim().slice(0, 64) : `${slot}-${gi + 1}`;
      const label = typeof g.label === 'string' && g.label.trim() ? g.label.trim().slice(0, 80) : undefined;
      const tier = typeof g.tier === 'number' && Number.isInteger(g.tier) && g.tier >= 1 && g.tier <= 5 ? g.tier : undefined;
      const tags = Array.isArray(g.tags)
        ? [...new Set(g.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).map(t => t.trim().slice(0, 32)))]
        : undefined;
      const match = normalizeMatch(g.match);

      if (!Array.isArray(g.conditions) || g.conditions.length === 0) {
        errors.push(`${slotName} · ${label ?? `Nhóm ${gi + 1}`}: không được để trống điều kiện.`);
        return;
      }
      if (g.conditions.length > FILTER_LIMITS.maxConditionsPerGroup) {
        errors.push(`${slotName} · ${label ?? `Nhóm ${gi + 1}`}: tối đa ${FILTER_LIMITS.maxConditionsPerGroup} điều kiện.`);
        return;
      }

      const cleanConds: FilterCondition[] = [];
      g.conditions.forEach((rawCond, ci) => {
        if (!rawCond || typeof rawCond !== 'object') {
          errors.push(`${slotName} · ${label ?? `Nhóm ${gi + 1}`} · ĐK ${ci + 1}: điều kiện không hợp lệ.`);
          return;
        }
        const c = rawCond as Record<string, unknown>;
        const attr = typeof c.attr === 'string' ? c.attr.trim() : '';
        const op = typeof c.op === 'string' && VALID_OP_SET.has(c.op) ? (c.op as FilterOp) : null;
        const line: FilterLineScope = typeof c.line === 'string' && VALID_LINE_SET.has(c.line)
          ? (c.line as FilterLineScope)
          : 'any';
        const value = typeof c.value === 'number' && Number.isFinite(c.value) ? c.value : NaN;

        if (!attr) {
          errors.push(`${slotName} · ${label ?? `Nhóm ${gi + 1}`} · ĐK ${ci + 1}: thiếu thuộc tính.`);
          return;
        }
        if (!op) {
          errors.push(`${slotName} · ${label ?? `Nhóm ${gi + 1}`} · ĐK ${ci + 1}: toán tử không hợp lệ.`);
          return;
        }
        const range = attrRangeForSlot(attr, slot, line);
        if (!range) {
          errors.push(`${slotName} · ${label ?? `Nhóm ${gi + 1}`} · ĐK ${ci + 1}: thuộc tính "${attr}" không có trên ${slotName.toLowerCase()} (${line}).`);
          return;
        }
        if (!Number.isFinite(value)) {
          errors.push(`${slotName} · ${label ?? `Nhóm ${gi + 1}`} · ĐK ${ci + 1}: giá trị không hợp lệ.`);
          return;
        }
        if (value < range[0] || value > range[1]) {
          errors.push(`${slotName} · ${label ?? `Nhóm ${gi + 1}`} · ĐK ${ci + 1}: giá trị ${value} ngoài khoảng [${range[0]}–${range[1]}].`);
          return;
        }
        const cleanCond: FilterCondition = { attr, op, value };
        if (line !== 'any') cleanCond.line = line;
        if (typeof c.onlyWhenActive === 'boolean') cleanCond.onlyWhenActive = c.onlyWhenActive;
        cleanConds.push(cleanCond);
      });

      const cleanGroup: FilterGroup = { id, conditions: cleanConds };
      if (label) cleanGroup.label = label;
      if (tier !== undefined) cleanGroup.tier = tier;
      if (tags?.length) cleanGroup.tags = tags;
      if (match) cleanGroup.match = match;
      cleanGroups.push(cleanGroup);
    });

    if (cleanGroups.length) cleanSlots[slot] = cleanGroups;
  }

  if (errors.length) return { ok: false, errors };
  const filter: ItemFilter = {
    version: FILTER_VERSION,
    slots: cleanSlots,
  };
  if (typeof obj.name === 'string' && obj.name.trim()) {
    filter.name = obj.name.trim().slice(0, 80);
  }
  return { ok: true, filter };
}
