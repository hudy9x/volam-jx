import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { Actor } from '../apps/server/src/net/schema.js';
import { makeSim } from '../apps/server/src/world/entity.js';
import { teamOnline, teamOrder } from '../apps/server/src/world/teams.js';
import {
  MAX_PENDING_TEAM_INVITES,
  MAX_VISIBLE_TEAM_INVITES,
  TEAM_INVITE_TTL_MS,
  clearTeamInvites,
  dismissTeamInvite,
  pruneExpiredTeamInvites,
  team,
  teamInvites,
  visibleTeamInvites,
} from '../apps/client/src/state/team.js';
import * as clientTeam from '../apps/client/src/state/team.js';
import type { TeamMsg } from '../packages/shared/src/index.js';

test('accepting one invitation invalidates all old invites, even after leaving; a leader can still recruit', () => {
  const events = new Map<string, { type: string; msg: any }[]>();
  for (const name of ['first', 'second', 'member', 'extra']) {
    const a = new Actor(); Object.assign(a, { name, faction: 'shaolin', hp: 100, maxHp: 100 });
    const sim = makeSim('invite-' + name, 'player', a, 'kim', 100); sim.charId = sim.id;
    const log: { type: string; msg: any }[] = []; events.set(name, log);
    teamOnline(sim.id, { sim, mapId: 140, send: (type, msg) => log.push({ type, msg }), notify: msg => log.push({ type: 'notice', msg }) });
  }
  const order = (name: string, op: string, target = '') => teamOrder('invite-' + name, op, target);
  order('second', 'invite', 'first');
  order('first', 'invite', 'member'); order('second', 'invite', 'member'); order('member', 'accept', 'first');
  order('second', 'invite', 'member'); assert.match(events.get('second')!.at(-1)!.msg, /đã ở trong/);
  order('first', 'invite', 'extra'); assert.equal(events.get('extra')!.at(-1)!.type, 'teamInvite');
  order('member', 'invite', 'extra'); assert.match(events.get('member')!.at(-1)!.msg, /Chỉ đội trưởng/);
  order('member', 'leave'); order('member', 'accept', 'second');
  assert.match(events.get('member')!.at(-1)!.msg, /hết hạn/, 'the other pending invitation must not survive joining and leaving');
  order('first', 'accept', 'second');
  assert.match(events.get('first')!.at(-1)!.msg, /hết hạn/, 'forming a team also invalidates the new leader\'s incoming invitations');
  order('second', 'invite', 'member'); order('member', 'accept', 'second');
  assert.equal(events.get('member')!.at(-1)!.type, 'team', 'a fresh invitation works after leaving');
  order('member', 'leave');
});

test('client clears all pending names on team confirmation, ignores late invites, and accepts new ones after leaving', () => {
  const handlers = clientTeam as typeof clientTeam & {
    receiveTeam(msg: TeamMsg | null): void;
    receiveTeamInvite(msg: { from: string }): void;
  };
  assert.equal(typeof handlers.receiveTeam, 'function');
  assert.equal(typeof handlers.receiveTeamInvite, 'function');
  team.set(null); teamInvites.set([]);
  handlers.receiveTeamInvite({ from: 'A' }); handlers.receiveTeamInvite({ from: 'B' });
  assert.deepEqual(teamInvites.get(), ['B', 'A']);
  const snapshot: TeamMsg = { id: 'team', leader: 'A', members: [] };
  handlers.receiveTeam(snapshot); assert.deepEqual(teamInvites.get(), []);
  handlers.receiveTeamInvite({ from: 'late' }); assert.deepEqual(teamInvites.get(), []);
  handlers.receiveTeam(null); handlers.receiveTeamInvite({ from: 'C' });
  assert.deepEqual(teamInvites.get(), ['C']);
  team.set(null); teamInvites.set([]);
});

test('captain marker follows formation, leadership transfer and dissolution', () => {
  const actors = ['captain-marker-a','captain-marker-b'].map(name => {
    const a=new Actor();Object.assign(a,{name,faction:'shaolin',hp:100,maxHp:100});
    const sim=makeSim(name,'player',a,'kim',100);sim.charId=name;
    teamOnline(name,{sim,mapId:140,send:()=>{},notify:()=>{}});return a;
  });
  assert.equal(actors[0].teamLeader,false);
  teamOrder('captain-marker-a','invite','captain-marker-b');teamOrder('captain-marker-b','accept','captain-marker-a');
  assert.equal(actors[0].teamLeader,true);assert.equal(actors[1].teamLeader,false);
  teamOrder('captain-marker-a','lead','captain-marker-b');
  assert.equal(actors[0].teamLeader,false);assert.equal(actors[1].teamLeader,true);
  teamOrder('captain-marker-b','leave');
  assert.equal(actors[0].teamLeader,false);assert.equal(actors[1].teamLeader,false);
});

test('invite queue shows at most 3 newest-first invites and promotes waiting ones after decline/dismiss', () => {
  team.set(null);
  teamInvites.set([]);
  for (const name of ['A', 'B', 'C', 'D', 'E']) {
    clientTeam.receiveTeamInvite({ from: name });
  }
  assert.equal(MAX_VISIBLE_TEAM_INVITES, 3);
  assert.deepEqual(visibleTeamInvites(), { visible: ['E', 'D', 'C'], waiting: 2 });

  // Duplicate invite from a waiting/lower inviter moves it to the top; re-inviting the top is a no-op.
  clientTeam.receiveTeamInvite({ from: 'A' });
  assert.deepEqual(visibleTeamInvites(), { visible: ['A', 'E', 'D'], waiting: 2 });
  clientTeam.receiveTeamInvite({ from: 'A' });
  assert.deepEqual(visibleTeamInvites(), { visible: ['A', 'E', 'D'], waiting: 2 });
  clientTeam.receiveTeamInvite({ from: 'D' });
  assert.deepEqual(visibleTeamInvites(), { visible: ['D', 'A', 'E'], waiting: 2 });

  // Declining one visible invite advances the next waiting invite in newest-first order.
  dismissTeamInvite('A');
  assert.deepEqual(visibleTeamInvites(), { visible: ['D', 'E', 'C'], waiting: 1 });
  dismissTeamInvite('D');
  assert.deepEqual(visibleTeamInvites(), { visible: ['E', 'C', 'B'], waiting: 0 });

  // Queue cap keeps the newest MAX_PENDING_TEAM_INVITES invitations.
  teamInvites.set([]);
  for (let i = 1; i <= MAX_PENDING_TEAM_INVITES + 5; i += 1) {
    clientTeam.receiveTeamInvite({ from: `P${i}` });
  }
  assert.equal(teamInvites.get().length, MAX_PENDING_TEAM_INVITES);
  assert.deepEqual(visibleTeamInvites().visible, ['P25', 'P24', 'P23']);
  team.set(null);
  teamInvites.set([]);
});

test('clearTeamInvites empties queue and map transfer/join clear pending invites', () => {
  team.set(null);
  teamInvites.set([]);
  clientTeam.receiveTeamInvite({ from: 'A' });
  clientTeam.receiveTeamInvite({ from: 'B' });
  assert.deepEqual(teamInvites.get(), ['B', 'A']);
  clearTeamInvites();
  assert.deepEqual(teamInvites.get(), []);

  const appSrc = fs.readFileSync(path.resolve('apps/client/src/app/App.ts'), 'utf8');
  const transferMatch = appSrc.match(/async function transfer\([^)]*\):[^{]*\{([\s\S]*?)\n  \}/);
  assert.ok(transferMatch, 'transfer function should exist in App.ts');
  assert.ok(transferMatch[1].includes('clearTeamInvites()'), 'App.ts transfer() must clear pending team invites');

  const roomSrc = fs.readFileSync(path.resolve('apps/client/src/net/room.ts'), 'utf8');
  const joinMatch = roomSrc.match(/export async function joinMap\([^)]*\):[^{]*\{([\s\S]*?)\n\}/);
  assert.ok(joinMatch, 'joinMap function should exist in room.ts');
  assert.ok(joinMatch[1].includes('clearTeamInvites()'), 'room.ts joinMap() must clear pending team invites');
});

test('pending team invites auto-hide after 30 seconds and refresh TTL when re-invited', (t) => {
  assert.equal(TEAM_INVITE_TTL_MS, 30_000);
  team.set(null);
  clearTeamInvites();

  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000 });
  try {
    clientTeam.receiveTeamInvite({ from: 'Alice' });
    t.mock.timers.tick(10_000);
    clientTeam.receiveTeamInvite({ from: 'Bob' });
    assert.deepEqual(teamInvites.get(), ['Bob', 'Alice']);

    // At +19.999s (29.999s total), Alice is still visible; at +1ms (30s total), Alice auto-hides while Bob remains.
    t.mock.timers.tick(19_999);
    assert.deepEqual(teamInvites.get(), ['Bob', 'Alice']);
    t.mock.timers.tick(1);
    assert.deepEqual(teamInvites.get(), ['Bob']);

    // Re-inviting Bob at +5s (15s left) resets Bob's 30s timer so Bob stays at +15s and disappears at +30s.
    t.mock.timers.tick(5_000);
    clientTeam.receiveTeamInvite({ from: 'Bob' });
    t.mock.timers.tick(29_999);
    assert.deepEqual(teamInvites.get(), ['Bob']);
    t.mock.timers.tick(1);
    assert.deepEqual(teamInvites.get(), []);
  } finally {
    clearTeamInvites();
    t.mock.timers.reset();
  }

  // Also verify direct pruneExpiredTeamInvites(now) helper behavior.
  clientTeam.receiveTeamInvite({ from: 'Carol' }, 5_000);
  pruneExpiredTeamInvites(5_000 + TEAM_INVITE_TTL_MS - 1);
  assert.deepEqual(teamInvites.get(), ['Carol']);
  pruneExpiredTeamInvites(5_000 + TEAM_INVITE_TTL_MS);
  assert.deepEqual(teamInvites.get(), []);
  clearTeamInvites();
});

test('Hud mounts TeamInviteHud below MinimapPanel and TeamWindow does not auto-open on invite', () => {
  const hudSrc = fs.readFileSync(path.resolve('apps/client/src/ui/hud/Hud.ts'), 'utf8');
  const minimapIdx = hudSrc.indexOf('this.minimap = new MinimapPanel(topRight');
  const inviteHudIdx = hudSrc.indexOf('this.teamInvitesHud = new TeamInviteHud(topRight, ctx)');
  const questIdx = hudSrc.indexOf('this.questTracker = new QuestTrackerHud(topRight');
  assert.ok(minimapIdx > 0 && inviteHudIdx > minimapIdx && questIdx > inviteHudIdx);
  assert.ok(hudSrc.includes('this.teamInvitesHud.hide();'));

  const teamWinSrc = fs.readFileSync(path.resolve('apps/client/src/ui/windows/team.ts'), 'utf8');
  const watchMatch = teamWinSrc.match(/teamInvites\.watch\(list => \{([\s\S]*?)\n\s*\}\);/);
  assert.ok(watchMatch, 'teamInvites.watch handler should exist in TeamWindow');
  assert.equal(watchMatch[1].includes('this.toggle(true)'), false, 'TeamWindow must not pop open on incoming invite');
});
