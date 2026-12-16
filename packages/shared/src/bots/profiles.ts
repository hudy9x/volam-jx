import { FACTION_IDS } from '../characters/factions.js';
import { guessRoute, skillRoutes } from '../characters/suggest.js';
import { getSkill, learnableSkills, learnTiers } from '../skills/core/registry.js';
import { isCastable } from '../skills/core/info.js';
import { skillGrowth } from '../skills/core/learning.js';
import { skillCategory } from '../skills/core/category.js';
import defaultProfilesRaw from './faction-profiles.json' with { type: 'json' };

export type BotMountMode = 'auto' | 'prefer_mounted';
export type BotWeaponMode = 'auto' | 'none';
export type BotTrainingStage = 'train' | 'mastered';

/** Cấp thục luyện chiêu 9x cần đạt trước khi lên Đảo Tẩy Tủy chuyển sang build đích. */
export const BOT_TIER90_MASTER_LEVEL = 20;

export interface BotFactionPhase {
  minLevel: number;
  maxLevel: number;
  routes: string[];
  mainSkills: number[];
  autoRotate: boolean;
  mountMode: BotMountMode;
  weaponMode: BotWeaponMode;
}

export interface BotFactionProfile {
  phases: BotFactionPhase[];
}

export interface BotFactionProfilesFile {
  version: number;
  factions: Record<string, BotFactionProfile>;
}

export interface BotProfileDecision {
  phase: BotFactionPhase;
  routeId: string | undefined;
  targetRouteId?: string;
  stage: BotTrainingStage;
  mainSkills: number[];
  autoRotate: boolean;
  mountMode: BotMountMode;
  weaponMode: BotWeaponMode;
}

function clampLevel(v: unknown, fallback: number): number {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(200, n));
}

function normalizePhase(faction: string, raw: unknown, fallback?: BotFactionPhase): BotFactionPhase {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const validRoutes = skillRoutes(faction).map(rt => rt.id);
  const validRouteSet = new Set(validRoutes);
  const learnableAttacks = new Set(
    learnableSkills(faction)
      .map(getSkill)
      .filter((s): s is NonNullable<typeof s> => !!s && !s.aura && isCastable(s) && skillCategory(s) === 'attack')
      .map(s => s.id),
  );

  const minLevel = clampLevel(r.minLevel, fallback?.minLevel ?? 1);
  const maxLevel = Math.max(minLevel, clampLevel(r.maxLevel, fallback?.maxLevel ?? 200));

  const rawRoutes = Array.isArray(r.routes)
    ? [...new Set(r.routes.filter((x): x is string => typeof x === 'string' && validRouteSet.has(x)))]
    : [];
  const routes = rawRoutes.length
    ? rawRoutes
    : (fallback?.routes.filter(x => validRouteSet.has(x)) ?? (validRoutes.length ? [validRoutes[0]] : []));

  const mainSkills = Array.isArray(r.mainSkills)
    ? [...new Set(r.mainSkills.map(Number).filter(id => Number.isFinite(id) && learnableAttacks.has(id)))]
    : [...(fallback?.mainSkills ?? [])];

  const autoRotate = typeof r.autoRotate === 'boolean' ? r.autoRotate : (fallback?.autoRotate ?? true);
  const mountMode: BotMountMode = r.mountMode === 'prefer_mounted' || r.mountMode === 'auto'
    ? r.mountMode
    : (fallback?.mountMode ?? 'auto');
  const weaponMode: BotWeaponMode = r.weaponMode === 'none' || r.weaponMode === 'auto'
    ? r.weaponMode
    : (fallback?.weaponMode ?? 'auto');

  return { minLevel, maxLevel, routes, mainSkills, autoRotate, mountMode, weaponMode };
}

export function normalizeBotFactionProfile(faction: string, raw: unknown, fallback?: BotFactionProfile): BotFactionProfile {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawPhases = Array.isArray(r.phases) ? r.phases : [];
  const fbPhases = fallback?.phases ?? [];
  const phases = rawPhases.length
    ? rawPhases.map((p, i) => normalizePhase(faction, p, fbPhases[i] ?? fbPhases[0]))
    : (fbPhases.length
      ? fbPhases.map(p => normalizePhase(faction, p, p))
      : [normalizePhase(faction, {})]);
  phases.sort((a, b) => a.minLevel - b.minLevel || a.maxLevel - b.maxLevel);
  return { phases };
}

function buildDefaults(): BotFactionProfilesFile {
  const raw = defaultProfilesRaw as { version?: number; factions?: Record<string, unknown> };
  const factions: Record<string, BotFactionProfile> = {};
  for (const fid of FACTION_IDS) {
    factions[fid] = normalizeBotFactionProfile(fid, raw.factions?.[fid]);
  }
  return { version: 1, factions };
}

export const DEFAULT_BOT_FACTION_PROFILES: BotFactionProfilesFile = buildDefaults();

export function normalizeBotFactionProfiles(raw: unknown): BotFactionProfilesFile {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawFactions = (r.factions && typeof r.factions === 'object' ? r.factions : {}) as Record<string, unknown>;
  const factions: Record<string, BotFactionProfile> = {};
  for (const fid of FACTION_IDS) {
    const fb = DEFAULT_BOT_FACTION_PROFILES.factions[fid];
    factions[fid] = normalizeBotFactionProfile(fid, rawFactions[fid] ?? fb, fb);
  }
  return { version: 1, factions };
}

let activeProfiles: BotFactionProfilesFile = normalizeBotFactionProfiles(DEFAULT_BOT_FACTION_PROFILES);

export function getActiveBotFactionProfiles(): BotFactionProfilesFile {
  return activeProfiles;
}

export function setActiveBotFactionProfiles(raw: unknown): BotFactionProfilesFile {
  activeProfiles = normalizeBotFactionProfiles(raw);
  return activeProfiles;
}

export function resetActiveBotFactionProfiles(): BotFactionProfilesFile {
  activeProfiles = normalizeBotFactionProfiles(DEFAULT_BOT_FACTION_PROFILES);
  return activeProfiles;
}

/** Chia đều tất định theo tên bot trên danh sách nhánh hợp lệ. */
export function pickBotProfileRoute(botName: string, routes: readonly string[]): string | undefined {
  if (!routes.length) return undefined;
  if (routes.length === 1) return routes[0];
  let hash = 0;
  for (let i = 0; i < botName.length; i++) hash = (hash * 31 + botName.charCodeAt(i)) | 0;
  return routes[Math.abs(hash) % routes.length];
}

function findPhase(phases: readonly BotFactionPhase[], level: number): BotFactionPhase | undefined {
  if (!phases.length) return undefined;
  const lv = Math.max(1, Math.min(200, Math.floor(level || 1)));
  const exact = phases.find(p => lv >= p.minLevel && lv <= p.maxLevel);
  if (exact) return exact;
  let best = phases[0];
  let bestDist = Infinity;
  for (const p of phases) {
    const d = lv < p.minLevel ? p.minLevel - lv : lv > p.maxLevel ? lv - p.maxLevel : 0;
    if (d < bestDist) { bestDist = d; best = p; }
  }
  return best;
}

/** Kiểm tra bot đã luyện chiêu 9x chính đạt cấp 20 (hoặc đã học hết nếu phái không có chiêu thục luyện). */
export function hasMasteredTier90(
  faction: string,
  levels: Record<number, number>,
  targetLevel = BOT_TIER90_MASTER_LEVEL,
): boolean {
  if (!faction) return true;
  const skills = learnTiers(faction)
    .filter(t => t.level === 90 && t.label.startsWith('Cấp'))
    .flatMap(t => t.skills)
    .filter(id => !!getSkill(id));
  if (!skills.length) return true;
  const practiceSkills = skills.filter(id => {
    const s = getSkill(id);
    return !!s && skillGrowth(s) === 'practice';
  });
  if (!practiceSkills.length) return skills.every(id => (levels[id] ?? 0) > 0);
  const attackPractice = practiceSkills.filter(id => {
    const s = getSkill(id)!;
    return isCastable(s) && skillCategory(s) === 'attack';
  });
  const tracked = attackPractice.length ? attackPractice : practiceSkills;
  return tracked.some(id => (levels[id] ?? 0) >= targetLevel);
}

/** Xác định giai đoạn luyện cấp (`train`: cấp < 90 hoặc chưa max 9x cấp 20) hay đã thành tài (`mastered`). */
export function resolveBotStage(
  faction: string,
  level: number,
  levels?: Record<number, number>,
): BotTrainingStage {
  if (level < 90) return 'train';
  if (levels && Object.keys(levels).length > 0 && !hasMasteredTier90(faction, levels)) {
    return 'train';
  }
  return 'mastered';
}

/** Tuyến đích dài hạn (giai đoạn `90–200`) của bot theo tên. */
export function resolveBotTargetRoute(
  faction: string,
  botName: string,
  profiles?: BotFactionProfilesFile,
): string | undefined {
  if (!faction) return undefined;
  const file = profiles ?? activeProfiles;
  const profile = file.factions[faction];
  if (!profile?.phases.length) return undefined;
  const endgame = findPhase(profile.phases, 200);
  return endgame ? pickBotProfileRoute(botName || faction, endgame.routes) : undefined;
}

export function resolveBotFactionProfile(opts: {
  faction?: string;
  level: number;
  botName?: string;
  levels?: Record<number, number>;
  weaponType?: number;
  profiles?: BotFactionProfilesFile;
}): BotProfileDecision | null {
  const faction = opts.faction || '';
  if (!faction) return null;
  const file = opts.profiles ?? activeProfiles;
  const profile = file.factions[faction];
  if (!profile?.phases.length) return null;
  const stage = resolveBotStage(faction, opts.level, opts.levels);
  const phase = findPhase(profile.phases, opts.level);
  if (!phase) return null;
  const targetRouteId = resolveBotTargetRoute(faction, opts.botName || faction, file);

  let routeId: string | undefined;
  if (phase.routes.length === 1) {
    routeId = phase.routes[0];
  } else if (phase.routes.length > 1) {
    const levels = opts.levels ?? {};
    const guessed = guessRoute(faction, levels);
    const routeList = skillRoutes(faction);
    const guessedObj = guessed ? routeList.find(r => r.id === guessed.id) : undefined;
    const guessedPoints = guessedObj
      ? guessedObj.skills.reduce((sum, id) => sum + (levels[id] ?? 0), 0)
      : 0;
    // Nếu bot đã có điểm ở nhánh nằm trong danh sách cho phép (và không phải nhánh mặc định 0 điểm), giữ nguyên nhánh đó.
    const hasExplicitPoints = Object.values(levels).some(v => v > 0) && guessed && phase.routes.includes(guessed.id) && guessedPoints > 0;
    if (hasExplicitPoints && !(faction === 'shaolin' && guessed!.id === 'fist' && (levels[271] ?? 0) === 0 && (levels[318] ?? 0) === 0 && (levels[1055] ?? 0) === 0 && opts.level >= 90)) {
      routeId = guessed!.id;
    } else {
      routeId = pickBotProfileRoute(opts.botName || faction, phase.routes);
    }
  }

  return {
    phase,
    routeId,
    targetRouteId,
    stage,
    mainSkills: phase.mainSkills,
    autoRotate: phase.autoRotate,
    mountMode: phase.mountMode,
    weaponMode: phase.weaponMode,
  };
}
