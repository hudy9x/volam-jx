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
  dismissTeamInvite,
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
  assert.deepEqual(teamInvites.get(), ['A', 'B']);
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

test('invite queue shows at most 3 FIFO invites and promotes waiting ones only after decline/dismiss', () => {
  team.set(null);
  teamInvites.set([]);
  for (const name of ['A', 'B', 'C', 'D', 'E']) {
    clientTeam.receiveTeamInvite({ from: name });
  }
  assert.equal(MAX_VISIBLE_TEAM_INVITES, 3);
  assert.deepEqual(visibleTeamInvites(), { visible: ['A', 'B', 'C'], waiting: 2 });

  // Duplicate invites must not reorder or evict visible entries.
  clientTeam.receiveTeamInvite({ from: 'A' });
  clientTeam.receiveTeamInvite({ from: 'D' });
  assert.deepEqual(visibleTeamInvites(), { visible: ['A', 'B', 'C'], waiting: 2 });

  // Declining one visible invite advances the next waiting invite in FIFO order.
  dismissTeamInvite('B');
  assert.deepEqual(visibleTeamInvites(), { visible: ['A', 'C', 'D'], waiting: 1 });
  dismissTeamInvite('A');
  assert.deepEqual(visibleTeamInvites(), { visible: ['C', 'D', 'E'], waiting: 0 });

  // Queue cap ignores excess invites without dropping older visible ones.
  teamInvites.set([]);
  for (let i = 1; i <= MAX_PENDING_TEAM_INVITES + 5; i += 1) {
    clientTeam.receiveTeamInvite({ from: `P${i}` });
  }
  assert.equal(teamInvites.get().length, MAX_PENDING_TEAM_INVITES);
  assert.deepEqual(visibleTeamInvites().visible, ['P1', 'P2', 'P3']);
  team.set(null);
  teamInvites.set([]);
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
