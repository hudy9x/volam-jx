import type { Camp } from '../combat/rules.js';

/** Trận doanh bang hội hợp lệ (Chính phái / Trung lập / Tà phái). */
export type TongCamp = Extract<Camp, 'justice' | 'balance' | 'evil'>;

/** 3 cấp chức vụ tối giản trong Bang hội. */
export type TongRole = 'leader' | 'elder' | 'member';

export const TONG_ROLE_NAMES: Record<TongRole, string> = {
  leader: 'Bang chủ',
  elder: 'Trưởng lão',
  member: 'Thành viên',
};

export const TONG_CAMPS: readonly TongCamp[] = ['justice', 'balance', 'evil'] as const;

/**
 * Ngưỡng cấu hình Bang hội tối giản:
 * đặt ở mức cơ bản / thấp nhất để bang mới lập đạt >= 20 thành viên có thể tham gia mọi hoạt động & Công Thành.
 */
export const TONG_CONFIG = {
  minCreateLevel: 20,
  createFee: 100_000,
  requireFaction: true,
  nameMinLen: 2,
  nameMaxLen: 16,
  noticeMaxLen: 120,
  maxMembers: 200,
  maxElders: 5,
  minActivityMembers: 20,
  cityWarSignUpFee: 100_000,
  minFundTransfer: 10_000,
  cityTaxShareRate: 1.0,
  inviteTtlMs: 30_000,
} as const;

export interface TongMemberRecord {
  charId: string;
  name: string;
  role: TongRole;
  faction: string;
  level: number;
  joinedAt: number;
  online?: boolean;
  mapId?: number;
}

export interface TongJoinRequest {
  charId: string;
  name: string;
  faction: string;
  level: number;
  at: number;
}

export interface TongRecord {
  id: string;
  name: string;
  camp: TongCamp;
  leaderCharId: string;
  fund: number;
  createdAt: number;
  notice?: string;
  occupyCityIds: number[];
  cityWarRegisteredCities?: number[];
  members: TongMemberRecord[];
  requests: TongJoinRequest[];
}

export interface TongSummary {
  id: string;
  name: string;
  camp: TongCamp;
  leaderName: string;
  memberCount: number;
  fund: number;
  occupyCityIds: number[];
  canJoinCityWar: boolean;
}

export interface TongSnapshotMsg {
  id: string;
  name: string;
  camp: TongCamp;
  leaderCharId: string;
  myRole: TongRole;
  fund: number;
  createdAt: number;
  notice: string;
  occupyCityIds: number[];
  cityWarRegisteredCities: number[];
  canJoinCityWar: boolean;
  minActivityMembers: number;
  members: TongMemberRecord[];
  requests: TongJoinRequest[];
}

export interface TongInviteMsg {
  tongId: string;
  tongName: string;
  camp: TongCamp;
  fromName: string;
  at: number;
}

export interface TongResultMsg {
  ok: boolean;
  op: string;
  error?: string;
  message?: string;
}

export type TongActionMsg =
  | { op: 'create'; name: string; camp: TongCamp }
  | { op: 'list' }
  | { op: 'apply'; tongId: string }
  | { op: 'approve'; charId: string; accept: boolean }
  | { op: 'invite'; targetName: string }
  | { op: 'acceptInvite'; tongId: string; accept: boolean }
  | { op: 'leave' }
  | { op: 'kick'; charId: string }
  | { op: 'setRole'; charId: string; role: 'elder' | 'member' }
  | { op: 'transferLeader'; charId: string }
  | { op: 'disband' }
  | { op: 'deposit'; amount: number }
  | { op: 'withdraw'; amount: number }
  | { op: 'setNotice'; notice: string }
  | { op: 'registerCityWar'; cityId: number }
  | { op: 'claimCityTax'; cityId: number };

export function tongRoleRank(role: TongRole): number {
  return role === 'leader' ? 3 : role === 'elder' ? 2 : 1;
}

export function canManageMembers(role: TongRole): boolean {
  return role === 'leader' || role === 'elder';
}

export function canRegisterCityWar(role: TongRole): boolean {
  return role === 'leader' || role === 'elder';
}

export function isTongCamp(v: unknown): v is TongCamp {
  return v === 'justice' || v === 'balance' || v === 'evil';
}

export function normalizeTongName(raw: unknown): string {
  return String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function isTongNameValid(raw: unknown): boolean {
  const name = normalizeTongName(raw);
  return name.length >= TONG_CONFIG.nameMinLen && name.length <= TONG_CONFIG.nameMaxLen;
}

export function formatTongTitle(tongName?: string, role?: TongRole | string): string {
  if (!tongName) return '';
  const roleName = role === 'leader' || role === 'elder' || role === 'member'
    ? TONG_ROLE_NAMES[role]
    : '';
  return roleName ? `${tongName} · ${roleName}` : tongName;
}
