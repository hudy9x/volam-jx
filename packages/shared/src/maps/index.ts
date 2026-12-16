import { configuredPortals } from './portals.js';
export * from './taytuy.js';
export * from './series.js';
import customSource from './custom-maps.json';
import disabledSource from './disabled-maps.json' with { type: 'json' };
import navOverridesSource from './nav-overrides.json' with { type: 'json' };
import { customMapMeta, validateMapRegistry, type MapRegistry } from './registry.js';
import { decodeGrid, nearestWalkable } from './nav/grid.js';
import type { GridDefinition, NavigationGrid } from './nav/types.js';
import { MAP_CATALOG } from './catalog.gen.js';
import type { MapMeta } from './types.js';
import type { Element } from '../characters/factions.js';

export const TOWN_MAP_ID = 37;

/** 8 Tân Thủ Thôn chuẩn VLTK để người chơi/bot cấp 1 xuất phát. */
export const STARTER_VILLAGE_IDS = [53, 20, 153, 101, 121, 99, 100, 174] as const;

/** Thôn trấn mặc định gần khu vực môn phái của từng hệ Ngũ hành. */
export const DEFAULT_VILLAGE_BY_SERIES: Record<Element, number> = {
  kim: 53,   // Ba Lăng huyện
  moc: 20,   // Giang Tân Thôn
  thuy: 153, // Thạch Cổ trấn
  hoa: 101,  // Đạo Hương thôn
  tho: 121,  // Long Môn trấn
};

export function defaultStarterVillage(series: Element): number {
  return DEFAULT_VILLAGE_BY_SERIES[series] ?? 53;
}

/** Maps whose type makes them towns (no fighting, regen). */
const TOWN_TYPES = new Set(['City', 'Capital']);

/**
 * City of each maplist.ini region (Thổ Địa Phù, items/books.ts): Tây Bắc Phượng Tường, Tây Nam Thành Đô, Hoa Bắc Biện Kinh,
 * Trung Nguyên + Lưỡng Hồ Tương Dương, Giang Nam Lâm An. The region → city choice is ours (CHỌN: the original server script
 * that picks the town is not in the client); anything else (Đông Bắc, Đặc thù…) goes to Biện Kinh.
 */
const REGION_TOWN: Record<string, number> = {
  'Tây Bắc': 1, 'Tây Nam': 11, 'Hoa Bắc': 37, 'Trung Nguyên': 78, 'Lưỡng Hồ': 78, 'Giang Nam': 176,
};

/** Nearest city for map `mapId` (itself when it is a city); `has` = whether a map can be entered here (its grid exists). */
export function nearestTown(mapId: number, has: (id: number) => boolean = () => true): number {
  const m = MAP_CATALOG.find(c => c.id === mapId);
  const town = m && TOWN_TYPES.has(m.type) ? m.id : REGION_TOWN[m?.region ?? ''] ?? TOWN_MAP_ID;
  return has(town) ? town : TOWN_MAP_ID;
}

/**
 * Hand-made parts of some maps: portals on the original exit traps. Everything else (name, type, region, size,
 * entry) comes from the generated catalog; monsters come from packages/shared/spawns/<id>.json (spawns.ts).
 */
const EXTRA: Record<number, Partial<MapMeta>> = {
  37: {
    music: 'assets/music/music130.mp3',
    safe: true,
    pvp: false,
    portals: [
      { id: 'to-140', label: 'Dược Vương Cốc', x: 20368, y: 15704, radius: 40, toMap: 140, toX: 5280, toY: 9600 },
    ],
  },
  140: {
    safe: false,
    pvp: true,
    portals: [
      { id: 'to-37', label: 'Biện Kinh', x: 4720, y: 10040, radius: 40, toMap: 37, toX: 20600, toY: 15860 },
    ],
  },
  323: {
    safe: true,
    pvp: false,
  },
  242: {
    music: 'assets/music/music130.mp3',
    safe: false,
    pvp: true,
  },
  378: {
    safe: false,
    pvp: true,
    portals: [
      { id: 'tk-tong-out', label: 'Ra chiến trường (Tống)', x: 3088, y: 9072, radius: 64, toMap: 378, toX: 5648, toY: 7472 },
      { id: 'tk-tong-back', label: 'Về Hậu doanh (Tống)', x: 4592, y: 8080, radius: 64, toMap: 378, toX: 2808, toY: 9248 },
      { id: 'tk-kim-out', label: 'Ra chiến trường (Kim)', x: 16480, y: 1904, radius: 64, toMap: 378, toX: 13168, toY: 3560 },
      { id: 'tk-kim-back', label: 'Về Hậu doanh (Kim)', x: 14088, y: 3088, radius: 64, toMap: 378, toX: 17168, toY: 1504 },
    ],
  },
};

export const DEFAULT_MAP_PORTALS = Object.fromEntries(Object.entries(EXTRA).map(([id, m]) => [id, (m.portals ?? []).map(p => ({ ...p }))]));
export * from './portals.js';

/**
 * Every map rendered from the original client (apps/client/tools/gen-maps.ts → catalog.gen.ts). Maps are drawn
 * from assets/maps/<id>/ and walked on the grid in its nav.json (loadNav). Towns are safe; elsewhere PK is allowed.
 */
export const MAPS: Record<number, MapMeta> = Object.fromEntries(MAP_CATALOG.map(m => {
  const town = TOWN_TYPES.has(m.type);
  const meta: MapMeta = {
    id: m.id, name: m.name, type: m.type, region: m.region ?? '', assets: `assets/maps/${m.id}`,
    safe: town, pvp: !town, raw: { size: m.size, entry: m.entry },
    ...EXTRA[m.id], portals: configuredPortals(m.id, EXTRA[m.id]?.portals ?? []),
  };
  return [m.id, meta];
}));

/** Runtime registry shared by the game and admin tools. Generated catalog stays untouched. */
const originalIds = new Set(MAP_CATALOG.map(m => m.id));
const disabledMapIds = new Set<number>();

export interface DisabledMapsConfig {
  version: 1;
  disabled: number[];
}

export function applyDisabledMaps(value: unknown): void {
  const cfg = value as Partial<DisabledMapsConfig> | null;
  if (!cfg || cfg.version !== 1 || !Array.isArray(cfg.disabled)) throw Error('disabled-maps.json không hợp lệ.');
  disabledMapIds.clear();
  for (const rawId of cfg.disabled) {
    const id = Math.round(Number(rawId));
    if (Number.isInteger(id) && id > 0 && id !== TOWN_MAP_ID) disabledMapIds.add(id);
  }
  for (const m of Object.values(MAPS)) {
    if (originalIds.has(m.id)) {
      m.enabled = !disabledMapIds.has(m.id);
    } else if (disabledMapIds.has(m.id)) {
      m.enabled = false;
    }
  }
}

export function applyMapRegistry(value: unknown): void {
  validateMapRegistry(value, originalIds);
  const registry = value as MapRegistry;
  for (const id of Object.keys(MAPS).map(Number)) if (!originalIds.has(id) && !registry.maps[String(id)]) { delete MAPS[id]; clearMapNavigation(id); }
  for (const m of Object.values(registry.maps)) {
    if (MAPS[m.id]?.customBuild !== m.build) clearMapNavigation(m.id);
    const meta = customMapMeta(m);
    if (disabledMapIds.has(m.id)) meta.enabled = false;
    MAPS[m.id] = { ...meta, portals: configuredPortals(m.id, []) };
  }
}
export const isMapEnabled = (id: number) => !!MAPS[id] && MAPS[id].enabled !== false && !disabledMapIds.has(id);
export function isStarterVillage(mapId: number): boolean {
  return (STARTER_VILLAGE_IDS as readonly number[]).includes(mapId) && isMapEnabled(mapId);
}
export const mapAssetSuffix = (id: number) => `${id}${MAPS[id]?.customBuild ? '/' + MAPS[id].customBuild : ''}`;
export * from './registry.js';

// ======================= navigation grids (loaded on demand) =======================

export interface MapNavOverride {
  unblock?: number[];
  block?: number[];
}

export interface NavOverridesConfig {
  version: 1;
  maps: Record<string, MapNavOverride>;
}

const navOverrides = new Map<number, { unblock: number[]; block: number[] }>();

export function applyNavOverrides(value: unknown): void {
  const cfg = value as Partial<NavOverridesConfig> | null;
  if (!cfg || cfg.version !== 1 || !cfg.maps || typeof cfg.maps !== 'object' || Array.isArray(cfg.maps)) {
    throw Error('nav-overrides.json không hợp lệ.');
  }
  const changed = new Set<number>(navOverrides.keys());
  navOverrides.clear();
  for (const [k, raw] of Object.entries(cfg.maps)) {
    const id = Number(k);
    if (!Number.isInteger(id) || id <= 0 || !raw || typeof raw !== 'object') continue;
    const unblock = Array.isArray(raw.unblock) ? raw.unblock.filter(n => Number.isInteger(n) && n >= 0) : [];
    const block = Array.isArray(raw.block) ? raw.block.filter(n => Number.isInteger(n) && n >= 0) : [];
    if (unblock.length || block.length) {
      navOverrides.set(id, { unblock, block });
      changed.add(id);
    }
  }
  for (const id of changed) grids.delete(id);
}

function encodeBase64Bytes(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(out);
}

export function applyMapNavOverride(def: GridDefinition, mapId: number): GridDefinition {
  const ov = navOverrides.get(mapId);
  if (!ov || (!ov.unblock.length && !ov.block.length)) return def;
  const raw = atob(def.blockedBase64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const maxCells = bytes.length * 8;
  for (const idx of ov.unblock) {
    if (idx >= 0 && idx < maxCells) bytes[idx >> 3] &= ~(1 << (idx & 7));
  }
  for (const idx of ov.block) {
    if (idx >= 0 && idx < maxCells) bytes[idx >> 3] |= (1 << (idx & 7));
  }
  return { ...def, blockedBase64: encodeBase64Bytes(bytes) };
}

let navLoader: ((mapId: number) => GridDefinition | null) | null = null;
const navDefs = new Map<number, GridDefinition>();
const grids = new Map<number, NavigationGrid>();
export function clearMapNavigation(id: number): void { navDefs.delete(id); grids.delete(id); }
applyDisabledMaps(disabledSource);
applyNavOverrides(navOverridesSource);
applyMapRegistry(customSource);

/** Where grids come from: the server reads assets/maps/<id>/nav.json from disk. */
export function setNavLoader(loader: (mapId: number) => GridDefinition | null): void {
  navLoader = loader;
}

/** Hand over an already fetched grid (client tools). */
export function registerNav(mapId: number, nav: GridDefinition): void {
  navDefs.set(mapId, nav);
  grids.delete(mapId);
}

/** Is the grid of this map available without the loader (registered or already decoded)? */
export function hasNav(mapId: number): boolean {
  return navDefs.has(mapId) || grids.has(mapId);
}

/** Decoded navigation grid (largest walkable component only), cached per map. */
export function getGrid(mapId: number): NavigationGrid {
  let grid = grids.get(mapId);
  if (!grid) {
    const meta = MAPS[mapId];
    if (!meta) throw new Error(`Unknown map ${mapId}`);
    const def = navDefs.get(mapId) ?? navLoader?.(mapId);
    if (!def) throw new Error(`No navigation grid for map ${mapId} (run npm run gen:maps -w @vltk/client -- ${mapId})`);
    grid = decodeGrid(applyMapNavOverride(def, mapId), meta.raw.size);
    grids.set(mapId, grid);
  }
  return grid;
}

/** Snap any point onto a standable cell of the map. */
export function snapToMap(mapId: number, x: number, y: number): [number, number] {
  return nearestWalkable(getGrid(mapId), x, y);
}

/** Names of the map types for the map list. */
export const MAP_TYPE_NAMES: Record<string, string> = {
  City: 'Thành thị', Capital: 'Thành thị', Field: 'Luyện công', Country: 'Thôn trấn', Cave: 'Hang động',
  Tong: 'Môn phái', Battlefield: 'Chiến trường', Others: 'Khác', '': 'Khác',
};

/** Display category for a map (splits Đơn đấu maps out of Chiến trường into their own tab). */
export function mapTypeLabel(m: Pick<MapMeta, 'type' | 'name'>): string {
  if (m.type === 'Battlefield' && /^Đơn đấu\b/i.test(m.name.trim())) return 'Đơn đấu';
  return MAP_TYPE_NAMES[m.type] ?? 'Khác';
}

export type { MapMeta, MapCatalogEntry, NavFile, Portal, RawMapData } from './types.js';
export * from './spawns.js';
export * from './training.js';

export * from './training-levels.js';
export * from './city-tax.js';
