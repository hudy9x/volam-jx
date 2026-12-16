import { attrText } from '../describe.js';
import { KIND_SLOTS, QUALITY, itemDef, type Equipment, type Item } from '../items.js';
import { MAGIC_KINDS, activeHidden, activeLines, type MagicLine } from '../magic.js';
import { PRESET_VALUABLE_DEFAULT } from './presets.js';
import {
  itemKindToFilterSlot,
  type FilterCondition,
  type FilterContext,
  type FilterGroup,
  type FilterMatchedGroup,
  type FilterOp,
  type FilterResult,
  type ItemFilter,
} from './types.js';

function compareOp(actual: number, op: FilterOp, expected: number): boolean {
  switch (op) {
    case '>=': return actual >= expected;
    case '>': return actual > expected;
    case '=': return actual === expected;
    case '<=': return actual <= expected;
    case '<': return actual < expected;
  }
}

function extractLines(item: Item): MagicLine[] {
  if (item.magic?.length) return item.magic;
  const def = itemDef(item);
  if (!def?.gold?.lines?.length) return [];
  return def.gold.lines.map(([attr, minPair, maxPair], idx) => {
    const lo = Array.isArray(minPair) ? minPair[0] : 0;
    const hi = Array.isArray(maxPair) ? maxPair[0] : lo;
    const val = Math.abs(hi) >= Math.abs(lo) ? hi : lo;
    return (idx % 2 === 1 ? [attr, val, 1] : [attr, val]) as MagicLine;
  });
}

function resolveActiveSet(item: Item, lines: MagicLine[], ctx?: FilterContext): Set<number> {
  const def = itemDef(item);
  const slot = ctx?.slot ?? (def ? KIND_SLOTS[def.kind][0] : undefined);
  if (ctx?.equip && slot && ctx.charSeries !== undefined && ctx.charSeries >= 0) {
    const testEquip: Equipment = { ...ctx.equip, [slot]: item };
    return activeLines({ ...item, magic: lines }, activeHidden(testEquip, slot, ctx.charSeries));
  }
  if ((ctx?.unknownActive ?? 'assume-lit') === 'assume-lit') {
    const all = new Set<number>();
    lines.forEach((l, i) => { if (l[2]) all.add(i); });
    return all;
  }
  return new Set<number>();
}

function matchesGroupMeta(item: Item, group: FilterGroup): boolean {
  const m = group.match;
  if (!m) return true;
  const def = itemDef(item);
  if (!def) return false;
  if (m.quality && m.quality !== 'any') {
    const isGold = Boolean(def.gold) || (item.q ?? QUALITY.normal) === QUALITY.gold;
    if (m.quality === 'gold' && !isGold) return false;
    if (m.quality === 'blue' && (isGold || (item.q ?? QUALITY.normal) !== QUALITY.magic)) return false;
  }
  if (m.series?.length) {
    if (item.series === undefined || !m.series.includes(item.series)) return false;
  }
  if (m.level) {
    const [minLv, maxLv] = m.level;
    if (minLv !== null && def.level < minLv) return false;
    if (maxLv !== null && def.level > maxLv) return false;
  }
  return true;
}

function matchCondition(
  cond: FilterCondition,
  lines: MagicLine[],
  activeIdx: Set<number>,
): MagicLine | null {
  const wantLine = cond.line ?? 'any';
  const requireActive = cond.onlyWhenActive !== false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const [attr, value, hidden] = line;
    if (attr !== cond.attr || value === 0) continue;
    if (wantLine === 'visible' && hidden) continue;
    if (wantLine === 'hidden' && !hidden) continue;
    if (hidden && requireActive && !activeIdx.has(i)) continue;
    if (compareOp(value, cond.op, cond.value)) return line;
  }
  return null;
}

/** Đánh giá thuần dữ liệu: món đồ có khớp `filter` hay không, trả các nhóm khớp và lý do tiếng Việt. */
export function evaluateItem(
  item: Item | null | undefined,
  filter: ItemFilter | null | undefined,
  ctx?: FilterContext,
): FilterResult {
  if (!item || !filter?.slots) return { matched: false, groups: [], reasons: [] };
  const def = itemDef(item);
  if (!def) return { matched: false, groups: [], reasons: [] };
  const lines = extractLines(item).filter(l => l[1] !== 0);
  if (!lines.length) return { matched: false, groups: [], reasons: [] };

  const slotKey = itemKindToFilterSlot(def.kind);
  const candidates: FilterGroup[] = [
    ...(slotKey ? (filter.slots[slotKey] ?? []) : []),
    ...(filter.slots.any ?? []),
  ];
  if (!candidates.length) return { matched: false, groups: [], reasons: [] };

  const activeIdx = resolveActiveSet(item, lines, ctx);
  const groups: FilterMatchedGroup[] = [];
  const reasonSet = new Set<string>();
  let best: { id: string; tier?: number } | undefined;

  for (const group of candidates) {
    if (!group.conditions.length || !matchesGroupMeta(item, group)) continue;
    const matchedLines: MagicLine[] = [];
    let allOk = true;
    for (const cond of group.conditions) {
      const hit = matchCondition(cond, lines, activeIdx);
      if (!hit) { allOk = false; break; }
      matchedLines.push(hit);
    }
    if (!allOk) continue;

    groups.push({
      id: group.id,
      ...(group.label ? { label: group.label } : {}),
      ...(group.tier !== undefined ? { tier: group.tier } : {}),
      ...(group.tags?.length ? { tags: group.tags } : {}),
    });
    if (!best || (group.tier ?? 0) > (best.tier ?? 0)) {
      best = { id: group.id, ...(group.tier !== undefined ? { tier: group.tier } : {}) };
    }
    for (const [attr, val] of matchedLines) {
      reasonSet.add(attrText(attr, val));
    }
  }

  return {
    matched: groups.length > 0,
    groups,
    ...(best ? { best } : {}),
    reasons: [...reasonSet],
  };
}

export type EquipQualityTier = 'good' | 'poor';

export interface EquipQualityReport {
  tier: EquipQualityTier;
  source: 'quality' | 'custom-filter' | 'default-filter';
  filterName?: string;
  reasons: string[];
}

/** Phân loại và giải thích lý do trang bị là xịn ('good'), kém ('poor'), hoặc không áp dụng (null). */
export function explainEquipQuality(
  item: Item | null | undefined,
  filter?: ItemFilter | null,
  ctx?: FilterContext,
): EquipQualityReport | null {
  if (!item) return null;
  const def = itemDef(item);
  if (!def || KIND_SLOTS[def.kind].length === 0) return null;
  const q = item.q ?? QUALITY.normal;
  if (q >= QUALITY.purple || Boolean(def.gold) || Boolean(def.fixedMagic)) {
    const label = q === QUALITY.platinum
      ? 'Trang bị Bạch Kim'
      : Boolean(def.gold) || q === QUALITY.gold
        ? 'Trang bị Hoàng Kim'
        : q === QUALITY.purple
          ? 'Trang bị Tím'
          : 'Trang bị thuộc tính cố định';
    return { tier: 'good', source: 'quality', reasons: [label] };
  }
  if (!MAGIC_KINDS.includes(def.kind)) return null;
  if (q === QUALITY.normal) {
    return { tier: 'poor', source: 'quality', reasons: ['Trang bị trắng (không có dòng ma thuật)'] };
  }

  const evalCtx: FilterContext = { ...ctx, unknownActive: 'assume-lit' };
  const lines = (item.magic ?? []).filter(l => l[1] !== 0);
  if (filter) {
    const res = evaluateItem(item, filter, evalCtx);
    const filterName = filter.name ? { filterName: filter.name } : {};
    if (res.matched) {
      return {
        tier: 'good',
        source: 'custom-filter',
        ...filterName,
        reasons: res.reasons.length ? res.reasons : ['Khớp điều kiện bộ lọc tùy chỉnh'],
      };
    }
    const reasons = lines.length === 0
      ? ['Không có dòng thuộc tính']
      : [`Chưa khớp điều kiện nào trong bộ lọc${filter.name ? ` "${filter.name}"` : ' tùy chỉnh'}`];
    return { tier: 'poor', source: 'custom-filter', ...filterName, reasons };
  }

  const res = evaluateItem(item, PRESET_VALUABLE_DEFAULT, evalCtx);
  const filterName = PRESET_VALUABLE_DEFAULT.name;
  if (lines.length > 5) {
    return {
      tier: 'good',
      source: 'default-filter',
      filterName,
      reasons: [`Có ${lines.length} dòng thuộc tính (> 5 dòng)`, ...res.reasons],
    };
  }
  if (res.matched) {
    return {
      tier: 'good',
      source: 'default-filter',
      filterName,
      reasons: res.reasons.length ? res.reasons : ['Đạt ngưỡng dòng giá trị chuẩn'],
    };
  }
  const reasons = lines.length === 0
    ? ['Không có dòng thuộc tính']
    : [`Chỉ có ${lines.length} dòng (≤ 5) và chưa đạt ngưỡng dòng giá trị chuẩn`];
  return { tier: 'poor', source: 'default-filter', filterName, reasons };
}

/** Phân loại trang bị thành xịn ('good'), kém ('poor'), hoặc không áp dụng (null). */
export function classifyEquipQuality(
  item: Item | null | undefined,
  filter?: ItemFilter | null,
  ctx?: FilterContext,
): EquipQualityTier | null {
  return explainEquipQuality(item, filter, ctx)?.tier ?? null;
}
