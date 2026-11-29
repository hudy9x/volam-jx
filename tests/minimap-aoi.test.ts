import test from 'node:test';
import assert from 'node:assert/strict';
import { Encoder, Decoder, StateView } from '@colyseus/schema';
import { isPointInMinimapWindow } from '../apps/client/src/ui/hud/minimapCulling.js';
import { Actor, Ground, MapState } from '../apps/server/src/net/schema.js';
import {
  AOI_ACTOR_ENTER,
  AOI_ACTOR_LEAVE,
  AoiManager,
  SpatialGrid,
  buildMapMarkersForClient,
  filterFxForClient,
  isAlwaysVisibleActor,
} from '../apps/server/src/world/systems/aoi.js';
import type { FxEvent } from '../packages/shared/src/protocol.js';
import type { Sim } from '../apps/server/src/world/entity.js';
import { syncStates } from '../apps/server/src/world/systems/sync.js';

function makeSim(id: string, x: number, y: number, extra: Partial<Actor> & { kind?: 'player' | 'monster' } = {}): Sim {
  const actor = new Actor();
  actor.kind = extra.kind ?? 'player';
  actor.name = extra.name ?? id;
  actor.x = x;
  actor.y = y;
  actor.hp = extra.hp ?? 100;
  actor.maxHp = 100;
  actor.boss = extra.boss ?? 0;
  actor.tkTower = extra.tkTower ?? 0;
  actor.team = extra.team ?? '';
  actor.enmityTarget = extra.enmityTarget ?? '';
  actor.followTarget = extra.followTarget ?? '';
  return {
    id,
    sessionId: id,
    kind: (extra.kind ?? 'player') as 'player' | 'monster',
    a: actor,
  } as unknown as Sim;
}

test('Mức 1: isPointInMinimapWindow filters points outside window + margin', () => {
  assert.equal(isPointInMinimapWindow(500, 500, 0, 0, 1000, 1000, 20), true);
  assert.equal(isPointInMinimapWindow(-15, 500, 0, 0, 1000, 1000, 20), true);
  assert.equal(isPointInMinimapWindow(-25, 500, 0, 0, 1000, 1000, 20), false);
  assert.equal(isPointInMinimapWindow(1025, 500, 0, 0, 1000, 1000, 20), false);
  assert.equal(isPointInMinimapWindow(500, 1025, 0, 0, 1000, 1000, 20), false);
});

test('Mức 2: SpatialGrid returns only points within radius', () => {
  const grid = new SpatialGrid<{ x: number; y: number }>(500);
  grid.insert('near1', { x: 100, y: 100 });
  grid.insert('near2', { x: 450, y: 450 });
  grid.insert('far', { x: 2000, y: 2000 });
  const out = new Set<string>();
  grid.queryRadius(100, 100, 600, out);
  assert.equal(out.has('near1'), true);
  assert.equal(out.has('near2'), true);
  assert.equal(out.has('far'), false);
});

test('Mức 2: isAlwaysVisibleActor keeps self, Golden Bosses, TK towers, and enmity/follow', () => {
  const viewer = makeSim('p1', 1000, 1000, { enmityTarget: 'p2', followTarget: 'p3' });
  const p2 = makeSim('p2', 8000, 8000);
  const p3 = makeSim('p3', 9000, 9000);
  const boss = makeSim('m1', 12000, 12000, { kind: 'monster', boss: 2 });
  const tower = makeSim('t1', 12000, 12000, { kind: 'monster', tkTower: 1 });
  const farMob = makeSim('m2', 12000, 12000, { kind: 'monster', boss: 0 });
  assert.equal(isAlwaysVisibleActor(viewer, viewer), true);
  assert.equal(isAlwaysVisibleActor(viewer, p2), true);
  assert.equal(isAlwaysVisibleActor(viewer, p3), true);
  assert.equal(isAlwaysVisibleActor(viewer, boss), true);
  assert.equal(isAlwaysVisibleActor(viewer, tower), true);
  assert.equal(isAlwaysVisibleActor(viewer, farMob), false);
});

test('Mức 2: AoiManager enter/leave hysteresis and Colyseus StateView sync', () => {
  const state = new MapState();
  state.mapId = 1;
  const encoder = new Encoder(state);

  const p1 = makeSim('p1', 1000, 1000);
  const p2 = makeSim('p2', 1000 + AOI_ACTOR_ENTER - 50, 1000); // inside enter radius
  const p3 = makeSim('p3', 10000, 10000); // far away
  const dropNear = new Ground();
  dropNear.x = 1200; dropNear.y = 1200; dropNear.def = 'money';
  const dropFar = new Ground();
  dropFar.x = 9500; dropFar.y = 9500; dropFar.def = 'money';

  state.actors.set(p1.id, p1.a);
  state.actors.set(p2.id, p2.a);
  state.actors.set(p3.id, p3.a);
  state.ground.set('gNear', dropNear);
  state.ground.set('gFar', dropFar);

  const fakeWorld = {
    sims: new Map<string, Sim>([[p1.id, p1], [p2.id, p2], [p3.id, p3]]),
    actors: state.actors,
    ground: new Map([['gNear', { x: dropNear.x, y: dropNear.y }], ['gFar', { x: dropFar.x, y: dropFar.y }]]),
    groundSync: state.ground,
  } as any;

  const view1 = new StateView();
  const aoi = new AoiManager();
  aoi.attachClient(p1.id, view1, p1, fakeWorld);

  const decState1 = new MapState();
  const decoder1 = new Decoder(decState1);
  const fullIt = { offset: 0 };
  const shared = encoder.encodeAll(fullIt).slice();
  encoder.sharedBuffer.set(shared);
  const fullBytes = encoder.encodeAllView(view1, shared.byteLength, { offset: shared.byteLength }).slice();
  decoder1.decode(fullBytes);

  assert.equal(decState1.actors.has('p1'), true);
  assert.equal(decState1.actors.has('p2'), true);
  assert.equal(decState1.actors.has('p3'), false);
  assert.equal(decState1.ground.has('gNear'), true);
  assert.equal(decState1.ground.has('gFar'), false);

  const encodePatch = (view: StateView) => {
    const it = { offset: 0 };
    encoder.encode(it, view);
    const sharedOffset = it.offset;
    return encoder.encodeView(view, sharedOffset, it).slice();
  };

  // Move p2 between ENTER and LEAVE radius -> hysteresis must keep p2 visible
  p2.a.x = 1000 + AOI_ACTOR_ENTER + 100;
  aoi.syncAll([{ sessionId: p1.id, view: view1 }], fakeWorld, true);
  decoder1.decode(encodePatch(view1));
  encoder.discardChanges();
  assert.equal(decState1.actors.has('p2'), true);

  // Move p2 beyond LEAVE radius -> p2 must be removed from decoder1
  p2.a.x = 1000 + AOI_ACTOR_LEAVE + 100;
  aoi.syncAll([{ sessionId: p1.id, view: view1 }], fakeWorld, true);
  decoder1.decode(encodePatch(view1));
  encoder.discardChanges();
  assert.equal(decState1.actors.has('p2'), false);
});

test('Mức 2: filterFxForClient and buildMapMarkersForClient', () => {
  const viewer = makeSim('p1', 1000, 1000, { team: 'teamA' });
  const mateFar = makeSim('p2', 8000, 8000, { team: 'teamA' });
  const bossFar = makeSim('b1', 9000, 9000, { kind: 'monster', boss: 2, name: 'Boss' });
  const enemyFar = makeSim('p3', 9500, 9500);

  const markers = buildMapMarkersForClient(viewer, [viewer, mateFar, bossFar, enemyFar]);
  assert.deepEqual(markers.map(m => m.id).sort(), ['b1', 'p2']);

  const events: FxEvent[] = [
    { t: 'cast', id: 'p1', skill: 1, x: 1000, y: 1000 },
    { t: 'cast', id: 'p3', skill: 1, x: 9500, y: 9500 },
    { t: 'hit', id: 'p2', dmg: 50 },
    { t: 'hit', id: 'p3', dmg: 50 },
    { t: 'mend', m: 1, k: 1, x: 1200, y: 1200, c: 1 },
    { t: 'mend', m: 1, k: 1, x: 9500, y: 9500, c: 1 },
  ];
  const visible = new Set(['p1', 'p2']);
  const filtered = filterFxForClient(events, viewer, visible);
  assert.equal(filtered.length, 3);
});

test('Mức 2: syncStates and passiveFx mutate in-place so StateView receives buff updates', () => {
  const state = new MapState();
  state.mapId = 1;
  const encoder = new Encoder(state);

  const p1 = makeSim('p1', 1000, 1000);
  (p1 as any).states = new Map();
  const p2 = makeSim('p2', 5000, 5000);
  (p2 as any).states = new Map([[712, { skill: 712, kind: 'buff', until: 0, by: 'p2', level: 10, attrs: {} }]]);

  state.actors.set(p1.id, p1.a);
  state.actors.set(p2.id, p2.a);
  syncStates(p2);
  p2.a.passiveFx.splice(0, p2.a.passiveFx.length, 173);

  const view1 = new StateView();
  view1.add(p1.a);

  const decState = new MapState();
  const decoder = new Decoder(decState);
  const fullIt = { offset: 0 };
  const shared = encoder.encodeAll(fullIt).slice();
  encoder.sharedBuffer.set(shared);
  decoder.decode(encoder.encodeAllView(view1, shared.byteLength, { offset: shared.byteLength }).slice());
  encoder.discardChanges();

  const encodePatch = () => {
    const it = { offset: 0 };
    encoder.encode(it, view1);
    const sharedOffset = it.offset;
    return encoder.encodeView(view1, sharedOffset, it).slice();
  };

  // 1. Initial joiner gains buffs and passiveFx, then loses a buff
  (p1 as any).states.set(100, { skill: 100, kind: 'buff', until: 2_000_000_000_000, by: 'p1', level: 10, attrs: {} });
  (p1 as any).states.set(109, { skill: 109, kind: 'buff', until: 0, by: 'p1', level: 10, attrs: {} });
  syncStates(p1);
  p1.a.passiveFx.splice(0, p1.a.passiveFx.length, 178);
  decoder.decode(encodePatch());
  encoder.discardChanges();

  assert.deepEqual([...decState.actors.get('p1')!.states], [100, 109]);
  assert.deepEqual([...decState.actors.get('p1')!.passiveFx], [178]);

  (p1 as any).states.delete(100);
  syncStates(p1);
  decoder.decode(encodePatch());
  encoder.discardChanges();
  assert.deepEqual([...decState.actors.get('p1')!.states], [109]);

  // 2. Late AOI-enter actor arrives with existing buffs and updates afterwards
  view1.add(p2.a);
  decoder.decode(encodePatch());
  encoder.discardChanges();
  assert.deepEqual([...decState.actors.get('p2')!.states], [712]);
  assert.deepEqual([...decState.actors.get('p2')!.passiveFx], [173]);

  (p2 as any).states.set(86, { skill: 86, kind: 'buff', until: 0, by: 'p2', level: 20, attrs: {} });
  syncStates(p2);
  decoder.decode(encodePatch());
  encoder.discardChanges();
  assert.deepEqual([...decState.actors.get('p2')!.states], [712, 86]);
});
