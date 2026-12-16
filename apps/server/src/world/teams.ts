import { randomBytes } from 'node:crypto';
import { MAX_TEAM, campOf, type Camp, type TeamMsg } from '@vltk/shared';
import { db } from '../account/db.js';
import type { Sim } from './entity.js';

// Tổ đội (USER 2026-11-12; like jx-web-main's party: invite by name, accept / refuse, leave, kick, pass the lead).
// Teams live in the server process: a member automatically leaves the team upon dying, changing maps (except Thổ Địa Phù / Trở lại bãi luyện công), stepping into any portal, or disconnecting.
// While in a team every member shows the leader's camp (name colour) and team mates never hit each other (shared combat/rules.ts). Docs: docs/pk-and-team.md.

/** What a map room offers for one online character. */
export interface TeamSeat {
  sim: Sim;
  mapId: number;
  send(type: string, msg: unknown): void;
  notify(text: string): void;
}

interface Team { id: string; leader: string; members: string[] }

const seats = new Map<string, TeamSeat>();        // charId -> online seat
const names = new Map<string, string>();          // charId -> name (kept while in a team, also offline)
const teamOf = new Map<string, Team>();           // charId -> team
const invites = new Map<string, Map<string, number>>(); // invited charId -> inviter charId -> expiry ms
const leaving = new Map<string, NodeJS.Timeout>(); // charId -> removal timer after going offline
const INVITE_MS = 60_000;
/** A member offline this long (logout, crash) leaves the team; map travel reconnects within it. */
const OFFLINE_GRACE_MS = 30_000;

const charByName = (name: string): string | undefined => {
  const low = name.trim().toLowerCase();
  for (const [id, seat] of seats) if (seat.sim.a.name.toLowerCase() === low) return id;
  return undefined;
};

/** A character entered a map (login or travel). */
export function teamOnline(charId: string, seat: TeamSeat): void {
  seats.set(charId, seat);
  names.set(charId, seat.sim.a.name);
  const t = leaving.get(charId);
  if (t) { clearTimeout(t); leaving.delete(charId); }
  refreshCamp(seat.sim);
  const team = teamOf.get(charId);
  if (team) broadcast(team); else seat.send('team', null);
}

/** A character left a map: leaves immediately on disconnect, death, or map change; otherwise stays for OFFLINE_GRACE_MS. */
export function teamOffline(charId: string, sim: Sim, immediate = false, reason = 'đã thoát game'): void {
  const seat = seats.get(charId);
  if (seat?.sim !== sim) return;
  const origin: TeamPos = { mapId: seat.mapId, x: sim.a.x, y: sim.a.y };
  seats.delete(charId);
  invites.delete(charId);
  const existing = leaving.get(charId);
  if (existing) { clearTimeout(existing); leaving.delete(charId); }
  const team = teamOf.get(charId);
  if (!team) return;
  if (immediate) {
    removeMember(charId, reason, origin);
    return;
  }
  leaving.set(charId, setTimeout(() => { leaving.delete(charId); if (!seats.has(charId)) removeMember(charId, 'đã rời game', origin); }, OFFLINE_GRACE_MS));
  broadcast(team);
}

/** A character changed maps: immediately leave their team. */
export function teamLeaveOnMapChange(charId: string, sim: Sim): void {
  teamOffline(charId, sim, true, 'đã chuyển bản đồ');
}

/** A character triggered a same-map portal or reload without leaving the room: immediately leave their team while keeping the online seat. */
export function teamLeaveInPlace(charId: string, sim: Sim, mapId: number, reason = 'đã chuyển bản đồ'): void {
  if (!teamOf.has(charId)) return;
  const existing = leaving.get(charId);
  if (existing) { clearTimeout(existing); leaving.delete(charId); }
  removeMember(charId, reason, { mapId, x: sim.a.x, y: sim.a.y });
}

/** A player died: immediately leave their team and pass leadership to the nearest teammate if needed. */
export function teamLeaveOnDeath(charId: string, sim: Sim, mapId: number): void {
  if (!teamOf.has(charId)) return;
  const existing = leaving.get(charId);
  if (existing) { clearTimeout(existing); leaving.delete(charId); }
  removeMember(charId, 'đã tử vong', { mapId, x: sim.a.x, y: sim.a.y });
}

function ownCampOf(sim: Sim): Camp {
  const tongCamp = sim.charId ? db.getTongByChar(sim.charId)?.camp : undefined;
  return tongCamp ?? campOf(sim.a.faction, !!sim.graduated);
}

/** Camp and team id shown on the actor: the leader's camp while in a team (online or last known). */
export function refreshCamp(sim: Sim): void {
  const charId = sim.charId;
  const ownCamp = ownCampOf(sim);
  const team = charId ? teamOf.get(charId) : undefined;
  sim.a.teamLeader = !!team && team.leader === charId;
  if (!team) { sim.a.team = ''; sim.a.camp = ownCamp; return; }
  sim.a.team = team.id;
  if (team.leader === charId) {
    lastCamp.set(charId, ownCamp);
    sim.a.camp = ownCamp;
    for (const id of team.members) {
      if (id === charId) continue;
      const s = seats.get(id);
      if (s) s.sim.a.camp = ownCamp;
    }
    broadcast(team);
    return;
  }
  const leader = seats.get(team.leader)?.sim;
  sim.a.camp = leader ? ownCampOf(leader) : (lastCamp.get(team.leader) ?? ownCamp);
}
const lastCamp = new Map<string, Camp>();

/** Trả về danh sách charId của tổ đội chứa `charId` (hoặc `[charId]` nếu đi một mình). */
export function getTeamMemberIds(charId: string): string[] {
  const team = teamOf.get(charId);
  return team ? [...team.members] : [charId];
}

/** One order of the team window. Returns nothing; tells the players what happened. */
export function teamOrder(charId: string, op: string, name = ''): void {
  const me = seats.get(charId);
  if (!me) return;
  const team = teamOf.get(charId);
  switch (op) {
    case 'invite': {
      const target = charByName(name);
      if (!target) { me.notify(`Không tìm thấy "${name}" đang trực tuyến.`); return; }
      if (target === charId) return;
      if (team && team.leader !== charId) { me.notify('Chỉ đội trưởng mới mời được người vào đội.'); return; }
      if (team && team.members.length >= MAX_TEAM) { me.notify(`Tổ đội đã đủ ${MAX_TEAM} người.`); return; }
      if (teamOf.has(target)) { me.notify(`${names.get(target)} đã ở trong một tổ đội khác.`); return; }
      let list = invites.get(target);
      if (!list) invites.set(target, list = new Map());
      list.set(charId, Date.now() + INVITE_MS);
      seats.get(target)!.send('teamInvite', { from: me.sim.a.name });
      me.notify(`Đã mời ${names.get(target)} vào tổ đội.`);
      return;
    }
    case 'accept':
    case 'decline': {
      const from = charByName(name);
      const at = from ? invites.get(charId)?.get(from) : undefined;
      if (!from || !at || at < Date.now()) { me.notify('Lời mời đã hết hạn.'); invites.get(charId)?.delete(from ?? ''); return; }
      invites.get(charId)!.delete(from);
      const inviter = seats.get(from)!;
      if (op === 'decline') { inviter.notify(`${me.sim.a.name} từ chối vào tổ đội.`); return; }
      if (team) { me.notify('Bạn đã ở trong một tổ đội.'); return; }
      let t = teamOf.get(from);
      if (t && t.leader !== from) { me.notify(`${inviter.sim.a.name} không còn là đội trưởng.`); return; }
      if (!t) {
        t = { id: randomBytes(6).toString('base64url'), leader: from, members: [from] };
        teamOf.set(from, t);
      }
      if (t.members.length >= MAX_TEAM) { me.notify(`Tổ đội đã đủ ${MAX_TEAM} người.`); return; }
      t.members.push(charId);
      teamOf.set(charId, t);
      for (const id of t.members) {
        invites.delete(id);
        const s = seats.get(id);
        if (s) { refreshCamp(s.sim); s.notify(`${me.sim.a.name} đã vào tổ đội.`); }
      }
      broadcast(t);
      return;
    }
    case 'leave':
      if (team) removeMember(charId, 'rời tổ đội');
      return;
    case 'disband': {
      if (!team || team.leader !== charId) return;
      for (const id of [...team.members]) {
        teamOf.delete(id);
        const s = seats.get(id);
        if (s) { refreshCamp(s.sim); s.send('team', null); s.notify('Đội trưởng đã giải tán tổ đội.'); }
      }
      return;
    }
    case 'kick': {
      if (!team || team.leader !== charId) return;
      const target = team.members.find(id => (names.get(id) ?? '').toLowerCase() === name.trim().toLowerCase());
      if (target && target !== charId) { seats.get(target)?.notify('Bạn đã bị mời ra khỏi tổ đội.'); removeMember(target, 'bị mời ra khỏi tổ đội'); }
      return;
    }
    case 'lead': {
      if (!team || team.leader !== charId) return;
      const target = team.members.find(id => (names.get(id) ?? '').toLowerCase() === name.trim().toLowerCase());
      if (!target || target === charId) return;
      team.leader = target;
      for (const id of team.members) { const s = seats.get(id); if (s) { refreshCamp(s.sim); s.notify(`${names.get(target)} trở thành đội trưởng.`); } }
      broadcast(team);
      return;
    }
  }
}

interface TeamPos { mapId: number; x: number; y: number }

function pickNearestLeader(members: string[], origin?: TeamPos): string {
  if (origin) {
    let bestId = '';
    let bestDist = Infinity;
    for (const id of members) {
      const s = seats.get(id);
      if (!s || s.mapId !== origin.mapId) continue;
      const d = Math.hypot(s.sim.a.x - origin.x, s.sim.a.y - origin.y);
      if (d < bestDist) { bestDist = d; bestId = id; }
    }
    if (bestId) return bestId;
  }
  return members.find(id => seats.has(id)) ?? members[0];
}

function removeMember(charId: string, why: string, lastPos?: TeamPos): void {
  const team = teamOf.get(charId);
  if (!team) return;
  const seat = seats.get(charId);
  const origin = lastPos ?? (seat ? { mapId: seat.mapId, x: seat.sim.a.x, y: seat.sim.a.y } : undefined);
  teamOf.delete(charId);
  team.members = team.members.filter(id => id !== charId);
  if (seat) { refreshCamp(seat.sim); seat.send('team', null); }
  const name = names.get(charId) ?? '';
  if (team.members.length <= 1) {
    // One left: the team ends.
    for (const id of team.members) { teamOf.delete(id); const s = seats.get(id); if (s) { refreshCamp(s.sim); s.send('team', null); s.notify('Tổ đội đã giải tán.'); } }
    return;
  }
  const wasLeader = team.leader === charId;
  if (wasLeader) team.leader = pickNearestLeader(team.members, origin);
  const leadSuffix = wasLeader ? ` ${names.get(team.leader)} trở thành đội trưởng.` : '';
  for (const id of team.members) { const s = seats.get(id); if (s) { refreshCamp(s.sim); s.notify(`${name} ${why}.${leadSuffix}`); } }
  broadcast(team);
}

function teamMsg(team: Team): TeamMsg {
  return {
    id: team.id,
    leader: names.get(team.leader) ?? '',
    members: team.members.map(id => {
      const s = seats.get(id);
      const a = s?.sim.a;
      return {
        name: names.get(id) ?? '', online: !!s, level: a?.level ?? 0, faction: a?.faction ?? '', camp: a?.camp ?? '',
        mapId: s?.mapId ?? 0, hp: a?.hp ?? 0, maxHp: a?.maxHp ?? 0,
      };
    }),
  };
}

function broadcast(team: Team): void {
  const msg = teamMsg(team);
  for (const id of team.members) seats.get(id)?.send('team', msg);
}

// Members' Sinh lực / map in the team window: refreshed every 2 s.
setInterval(() => {
  const done = new Set<Team>();
  for (const t of teamOf.values()) if (!done.has(t)) { done.add(t); broadcast(t); }
}, 2000).unref();

/** Whether two characters (sim ids of this process) are team mates — drops, exp. */
export const sameTeam = (a: Sim | undefined, b: Sim | undefined): boolean => !!a?.a.team && a.a.team === b?.a.team;
