// Who may attack whom. Damage numbers of skills live in skills/engine/damage.ts. PK modes and camps (USER 2026-11-12):
// docs/pk-and-team.md.

/** Seconds of invulnerability after (re)spawning. */
export const SPAWN_PROTECTION = 3;

/** Countdown (ms) before Cừu sát (enmity 1v1) becomes active, matching original VLTK. */
export const ENMITY_COUNTDOWN_MS = 10_000;

/**
 * Trận doanh (camp) of a character, shown by the colour of its name: tân thủ (no faction yet), chính phái, trung lập,
 * tà phái, xuất sư (free / C_FREE). Each faction's camp: DATA settings/faction/门派设定.ini `Camp=` (C_JUSTICE / C_BALANCE / C_EVIL).
 */
export type Camp = 'new' | 'justice' | 'balance' | 'evil' | 'free';

export const FACTION_CAMPS: Record<string, Camp> = {
  shaolin: 'justice', emei: 'justice', gaibang: 'justice', wudang: 'justice',
  tianwang: 'balance', tangmen: 'balance', cuiyan: 'balance', kunlun: 'balance', huashan: 'balance', xiaoyao: 'balance',
  wudu: 'evil', tianren: 'evil', vuhontang: 'evil',
};
export const campOf = (faction: string, graduated = false): Camp =>
  graduated && faction ? 'free' : (FACTION_CAMPS[faction] ?? 'new');

export const CAMP_NAMES: Record<Camp, string> = {
  new: 'Tân thủ', justice: 'Chính phái', balance: 'Trung lập', evil: 'Tà phái', free: 'Xuất sư',
};
/** Name colours matched to VLTK-SHXT: white (tân thủ), warm gold (chính phái), green (trung lập), purple (tà phái), red (xuất sư). */
export const CAMP_COLORS: Record<Camp, string> = {
  new: '#ffffff', justice: '#e8b878', balance: '#7fe08a', evil: '#d58cff', free: '#ff3333',
};

/**
 * PK mode (original: Luyện công / Chiến đấu / Đồ sát): 0 = no player may be hit; 1 = players of another camp (name colour);
 * 2 = every player. Team mates are never hit, tân thủ neither (their name is white until they join a faction or a team).
 */
export type PkMode = 0 | 1 | 2;
export const PK_MODE_NAMES = ['Luyện công', 'Chiến đấu', 'Đồ sát'] as const;

export interface CombatantInfo {
  kind: 'player' | 'monster';
  id: string;
  dead: boolean;
  /** PK mode (players). */
  pk: number;
  /** Camp shown now: the own one, or the team leader's while in a team. */
  camp: Camp;
  /** Team id ('' = none). */
  team: string;
  /** Chiến trường Tống Kim camp ('' = ngoài chiến trường). */
  battleCamp?: 'tong' | 'kim' | '';
  /** Bang hội id ('' = chưa gia nhập). */
  tongId?: string;
  /** Chế độ chiến trường Công Thành Chiến (cùng bang = đồng minh, khác bang = địch). */
  cityWarMode?: boolean;
  /** Cừu sát (enmity 1v1) opponent session id ('' = none). */
  enmityTarget?: string;
  /** Epoch ms when Cừu sát becomes active (0 = none). */
  enmityAt?: number;
  protectedUntil: number;
}

export interface MapRules {
  safe: boolean;
  pvp: boolean;
}

/** True when two players are in an active Cừu sát (enmity 1v1) pair (countdown finished). */
export function isEnmityActive(
  a: Pick<CombatantInfo, 'kind' | 'id' | 'dead' | 'camp' | 'team' | 'battleCamp' | 'enmityTarget' | 'enmityAt'>,
  b: Pick<CombatantInfo, 'kind' | 'id' | 'dead' | 'camp' | 'team' | 'battleCamp' | 'enmityTarget' | 'enmityAt'>,
  now: number,
): boolean {
  if (a.kind !== 'player' || b.kind !== 'player') return false;
  if (a.id === b.id || a.dead || b.dead) return false;
  if (a.battleCamp || b.battleCamp) return false;
  if (a.camp === 'new' || b.camp === 'new') return false;
  if (a.team && a.team === b.team) return false;
  if (!a.enmityTarget || !b.enmityTarget) return false;
  if (a.enmityTarget !== b.id || b.enmityTarget !== a.id) return false;
  const aAt = a.enmityAt ?? 0;
  const bAt = b.enmityAt ?? 0;
  return aAt > 0 && bAt > 0 && now >= aAt && now >= bAt;
}

/** Single source of truth for "may A hit B". Used by server for validation and by client for targeting hints. */
export function canAttack(a: CombatantInfo, b: CombatantInfo, rules: MapRules, now: number): boolean {
  if (a.id === b.id || a.dead || b.dead) return false;
  if (rules.safe) return false;
  if (b.protectedUntil > now) return false;
  // Trong chiến trường Tống Kim: battleCamp quyết định địch/ta cho cả người chơi lẫn NPC chiến trường.
  if (a.battleCamp || b.battleCamp) {
    if (!a.battleCamp || !b.battleCamp) return false;
    return a.battleCamp !== b.battleCamp;
  }
  // Trong chiến trường Công Thành Chiến: cùng bang là đồng minh, khác bang (hoặc không bang) là địch.
  if (a.cityWarMode || b.cityWarMode) {
    if (!a.cityWarMode || !b.cityWarMode) return false;
    if (a.tongId && a.tongId === b.tongId) return false;
    return true;
  }
  if (a.kind === 'monster') return b.kind === 'player';
  if (b.kind === 'monster') return true;
  // player vs player
  return rules.pvp && (isEnmityActive(a, b, now) || pvpAllowed(a, b));
}

/** PK rule between two players (map rules aside). */
export function pvpAllowed(
  a: Pick<CombatantInfo, 'pk' | 'camp' | 'team' | 'tongId'>,
  b: Pick<CombatantInfo, 'camp' | 'team' | 'tongId'>,
): boolean {
  if (!a.pk) return false;
  if (a.team && a.team === b.team) return false;
  if (a.tongId && a.tongId === b.tongId && a.pk < 2) return false;
  if (a.camp === 'new' || b.camp === 'new') return false;
  return a.pk >= 2 || a.camp !== b.camp;
}
