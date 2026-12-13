import type { TeamMsg, TeamInviteMsg } from '@vltk/shared';
import { Store } from './store';

/** Maximum invitations displayed at once below the minimap (and in the team window). */
export const MAX_VISIBLE_TEAM_INVITES = 3;
/** Cap on total pending invitations kept in newest-first order without evicting newer ones. */
export const MAX_PENDING_TEAM_INVITES = 20;
/** Auto-hide a pending invitation if the player does not respond within 30 seconds. */
export const TEAM_INVITE_TTL_MS = 30_000;

/** The own tổ đội as the server last sent it (null = not in a team); net/room.ts writes it. */
export const team = new Store<TeamMsg | null>(null);
/** Pending invitations (inviter names), newest first; answered from the minimap HUD or team window. */
export const teamInvites = new Store<string[]>([]);

const inviteExpiry = new Map<string, number>();
let expiryTimer: ReturnType<typeof setTimeout> | null = null;

function stopExpiryTimer(): void {
  if (expiryTimer !== null) {
    clearTimeout(expiryTimer);
    expiryTimer = null;
  }
}

function scheduleNextExpiry(now = Date.now()): void {
  stopExpiryTimer();
  const current = teamInvites.get();
  if (!current.length) {
    inviteExpiry.clear();
    return;
  }
  const active = new Set(current);
  for (const name of inviteExpiry.keys()) {
    if (!active.has(name)) inviteExpiry.delete(name);
  }
  let earliest = Infinity;
  for (const name of current) {
    const at = inviteExpiry.get(name);
    if (at !== undefined && at < earliest) earliest = at;
  }
  if (!Number.isFinite(earliest)) return;
  expiryTimer = setTimeout(() => pruneExpiredTeamInvites(), Math.max(0, earliest - now));
  (expiryTimer as { unref?: () => void }).unref?.();
}

/** Drop pending invitations whose 30s display window has elapsed. */
export function pruneExpiredTeamInvites(now = Date.now()): void {
  const current = teamInvites.get();
  if (!current.length) {
    inviteExpiry.clear();
    stopExpiryTimer();
    return;
  }
  const next = current.filter(name => {
    const at = inviteExpiry.get(name);
    if (at !== undefined && at <= now) {
      inviteExpiry.delete(name);
      return false;
    }
    return true;
  });
  if (next.length !== current.length) teamInvites.set(next);
  scheduleNextExpiry(now);
}

/** Visible invitations (at most MAX_VISIBLE_TEAM_INVITES) and how many remain waiting in the queue. */
export function visibleTeamInvites(list = teamInvites.get()): { visible: string[]; waiting: number } {
  return {
    visible: list.slice(0, MAX_VISIBLE_TEAM_INVITES),
    waiting: Math.max(0, list.length - MAX_VISIBLE_TEAM_INVITES),
  };
}

/** Remove one answered/declined invitation from the queue so waiting ones can advance. */
export function dismissTeamInvite(from: string): void {
  inviteExpiry.delete(from);
  const current = teamInvites.get();
  const next = current.filter(name => name !== from);
  if (next.length !== current.length) teamInvites.set(next);
  scheduleNextExpiry();
}

/** Clear all pending invitations (e.g. when changing maps or leaving the world). */
export function clearTeamInvites(): void {
  inviteExpiry.clear();
  stopExpiryTimer();
  if (teamInvites.get().length) teamInvites.set([]);
}

/** A confirmed membership invalidates every pending invitation. */
export function receiveTeam(msg: TeamMsg | null): void {
  if (msg) clearTeamInvites();
  team.set(msg);
}

/** Ignore invitations queued before the server confirmed that we joined a team; keep newest invitations on top and hide after 30s. */
export function receiveTeamInvite(msg: TeamInviteMsg, now = Date.now()): void {
  if (team.get()) return;
  const current = teamInvites.get().filter(name => {
    const at = inviteExpiry.get(name);
    if (at !== undefined && at <= now) {
      inviteExpiry.delete(name);
      return false;
    }
    return true;
  });
  inviteExpiry.set(msg.from, now + TEAM_INVITE_TTL_MS);
  if (current[0] === msg.from) {
    if (current.length !== teamInvites.get().length) teamInvites.set(current);
    scheduleNextExpiry(now);
    return;
  }
  const next = [msg.from, ...current.filter(name => name !== msg.from)];
  if (next.length > MAX_PENDING_TEAM_INVITES) {
    for (const dropped of next.slice(MAX_PENDING_TEAM_INVITES)) inviteExpiry.delete(dropped);
    next.length = MAX_PENDING_TEAM_INVITES;
  }
  teamInvites.set(next);
  scheduleNextExpiry(now);
}
