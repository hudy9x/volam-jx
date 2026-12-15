import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyDisabledMaps, applyMapRegistry, applyNavOverrides, MAPS, mapAssetSuffix, isMapEnabled, isPldBoatMap, isTkBattleMap, PLD_DOCK_MAP_ID, TK_SIGNUP_ENTRY, TK_SIGNUP_MAP_ID, TOWN_MAP_ID, type MapRegistry } from '@vltk/shared';
import { MAPS_DIR } from './env.js';
import { db, type CharacterRecord } from './account/db.js';
import { activities } from './world/activities.js';
import { tongKim } from './world/tongkim.js';
export const MAP_REGISTRY_FILE = path.resolve(process.env.MAP_REGISTRY_FILE ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../packages/shared/src/maps/custom-maps.json'));
export const DISABLED_MAPS_FILE = path.resolve(process.env.MAP_DISABLED_FILE ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../packages/shared/src/maps/disabled-maps.json'));
export const NAV_OVERRIDES_FILE = path.resolve(process.env.MAP_NAV_OVERRIDES_FILE ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../packages/shared/src/maps/nav-overrides.json'));
let lastCheck = 0, lastText = '', lastDisabledText = '', lastNavText = '';
let lastMapMtime = -1, lastDisabledMtime = -1, lastNavMtime = -1;
let snapshot: MapRegistry = { version: 1, maps: {} };
const AVAILABILITY_TTL_MS = 2000;
const availabilityCache = new Map<number, { ok: boolean; at: number }>();

function readIfChanged(file: string, force: boolean, prevMtime: number): { changed: boolean; mtime: number; text?: string } {
  if (!fs.existsSync(file)) {
    return { changed: prevMtime !== -2, mtime: -2, text: undefined };
  }
  const mtime = fs.statSync(file).mtimeMs;
  if (!force && mtime === prevMtime) return { changed: false, mtime };
  return { changed: true, mtime, text: fs.readFileSync(file, 'utf8') };
}

export function registrySnapshot(): MapRegistry {
  return { version: 1, maps: Object.fromEntries(Object.entries(snapshot.maps).map(([id, m]) => [id, { ...m, enabled: m.enabled && mapAvailable(m.id) }])) };
}
export function refreshMapRegistry(force = false): void {
  const now = Date.now();
  if (!force && now - lastCheck < 1000) return;
  lastCheck = now;
  let invalidated = force;
  try {
    const r = readIfChanged(MAP_REGISTRY_FILE, force, lastMapMtime);
    lastMapMtime = r.mtime;
    if (r.changed) {
      const text = r.text ?? '{"version":1,"maps":{}}';
      if (text !== lastText) { const value = JSON.parse(text); applyMapRegistry(value); snapshot = value; lastText = text; invalidated = true; }
    }
  } catch (e) {
    // Fail closed for custom maps if a registry is corrupt; original maps remain available.
    for (const m of Object.values(MAPS)) if (m.customBuild) m.enabled = false;
    for (const m of Object.values(snapshot.maps)) m.enabled = false;
    lastText = ''; lastMapMtime = -1; invalidated = true; console.error('[map registry]', (e as Error).message);
  }
  try {
    const r = readIfChanged(DISABLED_MAPS_FILE, force, lastDisabledMtime);
    lastDisabledMtime = r.mtime;
    if (r.changed) {
      const dText = r.text ?? '{"version":1,"disabled":[]}';
      if (dText !== lastDisabledText) { applyDisabledMaps(JSON.parse(dText)); lastDisabledText = dText; invalidated = true; }
    }
  } catch (e) {
    lastDisabledText = ''; lastDisabledMtime = -1; invalidated = true; console.error('[disabled maps]', (e as Error).message);
  }
  try {
    const r = readIfChanged(NAV_OVERRIDES_FILE, force, lastNavMtime);
    lastNavMtime = r.mtime;
    if (r.changed) {
      const nText = r.text ?? '{"version":1,"maps":{}}';
      if (nText !== lastNavText) { applyNavOverrides(JSON.parse(nText)); lastNavText = nText; invalidated = true; }
    }
  } catch (e) {
    lastNavText = ''; lastNavMtime = -1; invalidated = true; console.error('[nav overrides]', (e as Error).message);
  }
  if (invalidated) availabilityCache.clear();
}
export function mapAvailable(id: number, force = false): boolean {
  refreshMapRegistry(force);
  const now = Date.now();
  if (!force) {
    const cached = availabilityCache.get(id);
    if (cached && now - cached.at < AVAILABILITY_TTL_MS) return cached.ok;
  }
  const ok = isMapEnabled(id) && fs.existsSync(path.join(MAPS_DIR, mapAssetSuffix(id), 'nav.json')) && fs.existsSync(path.join(MAPS_DIR, mapAssetSuffix(id), 'map.json'));
  availabilityCache.set(id, { ok, at: now });
  return ok;
}
export const XIANGYANG_MAP_ID = 78;

export function resolveCharacterMap(char: CharacterRecord): number {
  if (char.trainingReturn && !mapAvailable(char.trainingReturn.mapId, true)) {
    db.updateCharacter(char.id, { trainingReturn: undefined });
  }
  if (isTkBattleMap(char.mapId)) {
    const tier = tongKim.tierOfChar(char.id);
    const match = tier ? tongKim.of(tier) : undefined;
    if (!match || match.currentPhase === 'closed' || char.mapId !== match.battleMapId) {
      if (char.tkCampLast && mapAvailable(TK_SIGNUP_MAP_ID, true)) {
        const pos = TK_SIGNUP_ENTRY[char.tkCampLast];
        db.updateCharacter(char.id, { mapId: TK_SIGNUP_MAP_ID, x: pos.x, y: pos.y });
        return TK_SIGNUP_MAP_ID;
      }
      const fallbackId = mapAvailable(XIANGYANG_MAP_ID, true) ? XIANGYANG_MAP_ID : TOWN_MAP_ID;
      const entry = MAPS[fallbackId].raw.entry;
      db.updateCharacter(char.id, { mapId: fallbackId, x: entry.x, y: entry.y });
      return fallbackId;
    }
  }
  if (isPldBoatMap(char.mapId) && !activities.isOnActivePldBoat(char.id)) {
    const dockId = mapAvailable(PLD_DOCK_MAP_ID, true) ? PLD_DOCK_MAP_ID : TOWN_MAP_ID;
    const entry = MAPS[dockId].raw.entry;
    db.updateCharacter(char.id, { mapId: dockId, x: entry.x, y: entry.y });
    return dockId;
  }
  if (!mapAvailable(char.mapId, true)) {
    const entry = MAPS[TOWN_MAP_ID].raw.entry;
    const clearReturn = char.trainingReturn?.mapId === char.mapId ? { trainingReturn: undefined } : {};
    db.updateCharacter(char.id, { mapId: TOWN_MAP_ID, x: entry.x, y: entry.y, ...clearReturn });
    return TOWN_MAP_ID;
  }
  return char.mapId;
}
