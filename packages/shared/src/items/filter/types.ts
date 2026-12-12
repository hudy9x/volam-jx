import type { EquipSlot, Equipment, ItemKind } from '../items.js';
import { MAGIC_KINDS } from '../magic.js';

export const FILTER_VERSION = 1 as const;

export const FILTER_LIMITS = {
  maxSlots: 12,
  maxGroupsPerSlot: 8,
  maxConditionsPerGroup: 8,
} as const;

export type FilterSlotKey =
  | 'weapon'
  | 'armor'
  | 'helm'
  | 'boot'
  | 'belt'
  | 'cuff'
  | 'amulet'
  | 'ring'
  | 'pendant'
  | 'any';

export const FILTER_SLOT_KEYS: FilterSlotKey[] = [
  'weapon',
  'armor',
  'helm',
  'boot',
  'belt',
  'cuff',
  'amulet',
  'ring',
  'pendant',
  'any',
];

export const FILTER_SLOT_LABELS: Record<FilterSlotKey, string> = {
  weapon: 'Vũ khí',
  armor: 'Áo',
  helm: 'Mũ',
  boot: 'Giày',
  belt: 'Đai lưng',
  cuff: 'Bao tay',
  amulet: 'Dây chuyền',
  ring: 'Nhẫn',
  pendant: 'Ngọc bội',
  any: 'Mọi loại đồ',
};

export type FilterOp = '>=' | '>' | '=' | '<=' | '<';
export const FILTER_OPS: FilterOp[] = ['>=', '>', '=', '<=', '<'];

export type FilterLineScope = 'any' | 'visible' | 'hidden';

export interface FilterCondition {
  attr: string;
  op: FilterOp;
  value: number;
  line?: FilterLineScope;
  onlyWhenActive?: boolean;
}

export interface FilterMatch {
  series?: number[];
  level?: [number | null, number | null];
  quality?: 'blue' | 'gold' | 'any';
}

export interface FilterGroup {
  id: string;
  label?: string;
  tier?: number;
  tags?: string[];
  match?: FilterMatch;
  conditions: FilterCondition[];
}

export interface ItemFilter {
  version: 1;
  name?: string;
  slots: Partial<Record<FilterSlotKey, FilterGroup[]>>;
}

export interface FilterContext {
  charSeries?: number;
  equip?: Equipment;
  slot?: EquipSlot;
  unknownActive?: 'assume-lit' | 'assume-dark';
}

export interface FilterMatchedGroup {
  id: string;
  label?: string;
  tier?: number;
  tags?: string[];
}

export interface FilterResult {
  matched: boolean;
  groups: FilterMatchedGroup[];
  best?: { id: string; tier?: number };
  reasons: string[];
}

export function itemKindToFilterSlot(kind: ItemKind): FilterSlotKey | null {
  if (kind === 'melee' || kind === 'range') return 'weapon';
  if ((FILTER_SLOT_KEYS as string[]).includes(kind)) return kind as FilterSlotKey;
  return null;
}

export function filterSlotToItemKinds(slot: FilterSlotKey): ItemKind[] {
  if (slot === 'any') return [...MAGIC_KINDS];
  if (slot === 'weapon') return ['melee', 'range'];
  return [slot as ItemKind];
}
