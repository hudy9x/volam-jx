import { attrText } from '../describe.js';
import { SERIES_NAMES } from '../magic.js';
import {
  FILTER_SLOT_KEYS,
  FILTER_SLOT_LABELS,
  type FilterCondition,
  type FilterGroup,
  type FilterSlotKey,
  type ItemFilter,
} from './types.js';

const OP_TEXT: Record<FilterCondition['op'], string> = {
  '>=': '≥',
  '>': '>',
  '=': '=',
  '<=': '≤',
  '<': '<',
};

export function describeCondition(cond: FilterCondition): string {
  const sample = attrText(cond.attr, cond.value);
  const lineTag = cond.line === 'hidden' ? ' (dòng ẩn)' : cond.line === 'visible' ? ' (dòng hiện)' : '';
  return `${sample} [${OP_TEXT[cond.op]} ${cond.value}]${lineTag}`;
}

export function describeGroup(group: FilterGroup, slot?: FilterSlotKey): string {
  const parts: string[] = [];
  if (group.match?.series?.length) {
    parts.push(`Hệ ${group.match.series.map(s => SERIES_NAMES[s] ?? s).join('/')}`);
  }
  if (group.match?.level) {
    const [lo, hi] = group.match.level;
    if (lo !== null && hi !== null) parts.push(`Cấp ${lo}–${hi}`);
    else if (lo !== null) parts.push(`Cấp ≥ ${lo}`);
    else if (hi !== null) parts.push(`Cấp ≤ ${hi}`);
  }
  const condText = group.conditions.map(describeCondition).join(' VÀ ');
  const prefix = slot ? `${FILTER_SLOT_LABELS[slot]}: ` : '';
  const meta = parts.length ? `[${parts.join(', ')}] ` : '';
  const title = group.label ? `${group.label} — ` : '';
  return `${prefix}${title}${meta}${condText}`;
}

export function describeFilter(filter: ItemFilter | null | undefined): string[] {
  if (!filter?.slots) return [];
  const lines: string[] = [];
  for (const slot of FILTER_SLOT_KEYS) {
    const groups = filter.slots[slot];
    if (!groups?.length) continue;
    for (const g of groups) lines.push(describeGroup(g, slot));
  }
  return lines;
}
