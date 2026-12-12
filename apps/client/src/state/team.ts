import type { TeamMsg, TeamInviteMsg } from '@vltk/shared';
import { Store } from './store';

/** Maximum invitations displayed at once below the minimap (and in the team window). */
export const MAX_VISIBLE_TEAM_INVITES = 3;
/** Cap on total pending invitations kept in FIFO order without evicting visible ones. */
export const MAX_PENDING_TEAM_INVITES = 20;

/** The own tổ đội as the server last sent it (null = not in a team); net/room.ts writes it. */
export const team = new Store<TeamMsg | null>(null);
/** Pending invitations (inviter names), oldest first (FIFO); answered from the minimap HUD or team window. */
export const teamInvites = new Store<string[]>([]);

/** Visible invitations (at most MAX_VISIBLE_TEAM_INVITES) and how many remain waiting in the queue. */
export function visibleTeamInvites(list = teamInvites.get()): { visible: string[]; waiting: number } {
  return {
    visible: list.slice(0, MAX_VISIBLE_TEAM_INVITES),
    waiting: Math.max(0, list.length - MAX_VISIBLE_TEAM_INVITES),
  };
}

/** Remove one answered/declined invitation from the queue so waiting ones can advance. */
export function dismissTeamInvite(from: string): void {
  const current = teamInvites.get();
  const next = current.filter(name => name !== from);
  if (next.length !== current.length) teamInvites.set(next);
}

/** A confirmed membership invalidates every pending invitation. */
export function receiveTeam(msg: TeamMsg | null): void {
  if (msg) teamInvites.set([]);
  team.set(msg);
}

/** Ignore invitations queued before the server confirmed that we joined a team; keep strict FIFO order. */
export function receiveTeamInvite(msg: TeamInviteMsg): void {
  if (team.get()) return;
  const current = teamInvites.get();
  if (current.includes(msg.from)) return;
  if (current.length >= MAX_PENDING_TEAM_INVITES) return;
  teamInvites.set([...current, msg.from]);
}
