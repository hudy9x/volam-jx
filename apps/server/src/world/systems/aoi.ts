import type { StateView } from '@colyseus/schema';
import type { FxEvent, MapMarker } from '@vltk/shared';
import type { Sim } from '../entity.js';
import type { World } from '../World.js';

export const AOI_CELL_SIZE = 640;
export const AOI_ACTOR_ENTER = 1850;
export const AOI_ACTOR_LEAVE = 2150;
export const AOI_GROUND_ENTER = 1500;
export const AOI_GROUND_LEAVE = 1750;
export const AOI_FX_RADIUS = 1950;
export const AOI_SYNC_INTERVAL_MS = 200;
export const AOI_STAGGER_BUCKETS = 4;
export const AOI_MOVE_RESYNC_DIST = 256;

/** Uniform spatial hash grid for O(1) neighborhood queries over world coordinates. */
export class SpatialGrid<T extends { x: number; y: number }> {
  private readonly cells = new Map<number, { id: string; item: T }[]>();

  constructor(private readonly cellSize = AOI_CELL_SIZE) {}

  private key(cx: number, cy: number): number {
    return ((cx + 32768) << 16) | ((cy + 32768) & 0xffff);
  }

  clear(): void {
    this.cells.clear();
  }

  insert(id: string, item: T): void {
    const cx = Math.floor(item.x / this.cellSize);
    const cy = Math.floor(item.y / this.cellSize);
    const k = this.key(cx, cy);
    let bucket = this.cells.get(k);
    if (!bucket) {
      bucket = [];
      this.cells.set(k, bucket);
    }
    bucket.push({ id, item });
  }

  queryRadius(cx: number, cy: number, radius: number, out: Set<string>): void {
    const minX = Math.floor((cx - radius) / this.cellSize);
    const maxX = Math.floor((cx + radius) / this.cellSize);
    const minY = Math.floor((cy - radius) / this.cellSize);
    const maxY = Math.floor((cy + radius) / this.cellSize);
    const r2 = radius * radius;
    for (let gx = minX; gx <= maxX; gx++) {
      for (let gy = minY; gy <= maxY; gy++) {
        const bucket = this.cells.get(this.key(gx, gy));
        if (!bucket) continue;
        for (const entry of bucket) {
          const dx = entry.item.x - cx;
          const dy = entry.item.y - cy;
          if (dx * dx + dy * dy <= r2) out.add(entry.id);
        }
      }
    }
  }
}

/** Actors that must remain synced regardless of distance (self, Golden Bosses, TK towers, active enmity/follow). */
export function isAlwaysVisibleActor(viewer: Sim, target: Sim): boolean {
  if (target.id === viewer.id) return true;
  if (target.kind === 'monster' && (target.a.boss >= 2 || target.a.tkTower > 0)) return true;
  if (viewer.a.enmityTarget === target.id || target.a.enmityTarget === viewer.id) return true;
  if (viewer.a.followTarget === target.id) return true;
  return false;
}

/** Filter per-tick visual FX events to those relevant within the viewer's AOI. */
export function filterFxForClient(
  events: readonly FxEvent[],
  viewer: Sim,
  visibleActorIds: ReadonlySet<string> | undefined,
  radius = AOI_FX_RADIUS,
): FxEvent[] {
  const vx = viewer.a.x;
  const vy = viewer.a.y;
  const r2 = radius * radius;
  const near = (x: number, y: number) => {
    const dx = x - vx;
    const dy = y - vy;
    return dx * dx + dy * dy <= r2;
  };
  const hasActor = (id?: string) => !!id && (id === viewer.id || !!visibleActorIds?.has(id));

  const out: FxEvent[] = [];
  for (const e of events) {
    switch (e.t) {
      case 'cast':
        if (hasActor(e.id) || near(e.x, e.y)) out.push(e);
        break;
      case 'msl':
        if (hasActor(e.f) || hasActor(e.o) || near(e.x, e.y) || (e.tx !== undefined && e.ty !== undefined && near(e.tx, e.ty))) {
          out.push(e);
        }
        break;
      case 'mend':
        if (near(e.x, e.y)) out.push(e);
        break;
      case 'die':
        if (hasActor(e.id) || hasActor(e.by)) out.push(e);
        break;
      default:
        if (hasActor(e.id)) out.push(e);
        break;
    }
  }
  return out;
}

/** Build low-cadence map-wide radar markers (teammates and alive Golden Bosses). */
export function buildMapMarkersForClient(viewer: Sim, sims: Iterable<Sim>): MapMarker[] {
  const markers: MapMarker[] = [];
  const team = viewer.a.team;
  for (const other of sims) {
    if (other.id === viewer.id || other.a.hp <= 0) continue;
    if (other.kind === 'monster' && other.a.boss >= 2) {
      markers.push({ id: other.id, x: other.a.x, y: other.a.y, kind: 'boss', name: other.a.name });
    } else if (team && other.kind === 'player' && other.a.team === team) {
      markers.push({ id: other.id, x: other.a.x, y: other.a.y, kind: 'team', name: other.a.name });
    }
  }
  return markers;
}

interface ClientAoiState {
  actors: Set<string>;
  ground: Set<string>;
  lastX: number;
  lastY: number;
}

/**
 * Per-client Area of Interest manager backed by Colyseus StateView.
 * Uses hysteresis (enter < leave) to prevent edge flicker and spatial grids to avoid O(N^2) scans.
 */
export class AoiManager {
  private readonly clients = new Map<string, ClientAoiState>();
  private readonly actorGrid = new SpatialGrid<{ x: number; y: number }>(AOI_CELL_SIZE);
  private readonly groundGrid = new SpatialGrid<{ x: number; y: number }>(AOI_CELL_SIZE);
  private readonly queryScratch = new Set<string>();
  private readonly alwaysVisibleIds: string[] = [];
  private readonly enmityByTarget = new Map<string, string[]>();

  attachClient(sessionId: string, view: StateView, viewer: Sim, world: World): void {
    this.clients.set(sessionId, {
      actors: new Set<string>(),
      ground: new Set<string>(),
      lastX: viewer.a.x,
      lastY: viewer.a.y,
    });
    this.syncClient(sessionId, view, viewer, world, false);
  }

  detachClient(sessionId: string, view?: StateView): void {
    this.clients.delete(sessionId);
    view?.dispose();
  }

  visibleActorsOf(sessionId: string): ReadonlySet<string> | undefined {
    return this.clients.get(sessionId)?.actors;
  }

  private rebuildGrids(world: World): void {
    this.actorGrid.clear();
    this.groundGrid.clear();
    this.alwaysVisibleIds.length = 0;
    this.enmityByTarget.clear();
    for (const sim of world.sims.values()) {
      this.actorGrid.insert(sim.id, sim.a);
      if (sim.kind === 'monster' && (sim.a.boss >= 2 || sim.a.tkTower > 0)) {
        this.alwaysVisibleIds.push(sim.id);
      }
      const targetId = sim.a.enmityTarget;
      if (targetId) {
        let list = this.enmityByTarget.get(targetId);
        if (!list) {
          list = [];
          this.enmityByTarget.set(targetId, list);
        }
        list.push(sim.id);
      }
    }
    for (const [id, drop] of world.ground) {
      this.groundGrid.insert(id, drop);
    }
  }

  syncAll(
    clients: Iterable<{ sessionId: string; view?: StateView }>,
    world: World,
    forceAll = true,
    bucket?: number,
    bucketCount?: number,
  ): void {
    const clientList: { sessionId: string; view: StateView; viewer: Sim }[] = [];
    const staggered = forceAll && bucket !== undefined && !!bucketCount && bucketCount > 1;
    let idx = 0;
    for (const client of clients) {
      if (!client.view) continue;
      const viewer = world.sims.get(client.sessionId);
      if (!viewer) continue;
      const state = this.clients.get(client.sessionId);
      if (!state) continue;
      const shouldForce = forceAll && (!staggered || (idx % bucketCount!) === bucket);
      idx++;
      if (!shouldForce) {
        const dx = viewer.a.x - state.lastX;
        const dy = viewer.a.y - state.lastY;
        if (dx * dx + dy * dy < AOI_MOVE_RESYNC_DIST * AOI_MOVE_RESYNC_DIST) continue;
      }
      clientList.push({ sessionId: client.sessionId, view: client.view, viewer });
    }
    if (!clientList.length) return;

    this.rebuildGrids(world);
    for (const entry of clientList) {
      this.syncClient(entry.sessionId, entry.view, entry.viewer, world, true);
    }
  }

  syncClient(sessionId: string, view: StateView, viewer: Sim, world: World, useGrid: boolean): void {
    const state = this.clients.get(sessionId);
    if (!state) return;
    const vx = viewer.a.x;
    const vy = viewer.a.y;
    state.lastX = vx;
    state.lastY = vy;

    // ---- 1. Actors ----
    const nextActors = new Set<string>();
    const actorLeaveR2 = AOI_ACTOR_LEAVE * AOI_ACTOR_LEAVE;

    if (useGrid) {
      this.queryScratch.clear();
      this.actorGrid.queryRadius(vx, vy, AOI_ACTOR_ENTER, this.queryScratch);
      for (const id of this.queryScratch) nextActors.add(id);
      for (const id of this.alwaysVisibleIds) nextActors.add(id);
      nextActors.add(viewer.id);
      if (viewer.a.enmityTarget) nextActors.add(viewer.a.enmityTarget);
      if (viewer.a.followTarget) nextActors.add(viewer.a.followTarget);
      // Keep actors that are already visible until they exceed AOI_ACTOR_LEAVE, or are mutual enmity targets.
      for (const id of state.actors) {
        if (nextActors.has(id)) continue;
        const target = world.sims.get(id);
        if (!target) continue;
        if (isAlwaysVisibleActor(viewer, target)) {
          nextActors.add(id);
          continue;
        }
        const dx = target.a.x - vx;
        const dy = target.a.y - vy;
        if (dx * dx + dy * dy <= actorLeaveR2) nextActors.add(id);
      }
      // Check any mutual enmity target not yet in state.actors
      const mutual = this.enmityByTarget.get(viewer.id);
      if (mutual) {
        for (let i = 0; i < mutual.length; i++) nextActors.add(mutual[i]);
      }
    } else {
      const actorEnterR2 = AOI_ACTOR_ENTER * AOI_ACTOR_ENTER;
      for (const sim of world.sims.values()) {
        if (isAlwaysVisibleActor(viewer, sim)) {
          nextActors.add(sim.id);
          continue;
        }
        const dx = sim.a.x - vx;
        const dy = sim.a.y - vy;
        const limit = state.actors.has(sim.id) ? actorLeaveR2 : actorEnterR2;
        if (dx * dx + dy * dy <= limit) nextActors.add(sim.id);
      }
    }

    for (const id of state.actors) {
      if (nextActors.has(id)) continue;
      const actor = world.actors.get(id);
      if (actor) view.remove(actor);
    }
    for (const id of nextActors) {
      if (state.actors.has(id)) continue;
      const actor = world.actors.get(id);
      if (actor) view.add(actor);
    }
    state.actors = nextActors;

    // ---- 2. Ground drops ----
    const groundSync = world.groundSync;
    if (!groundSync) {
      state.ground.clear();
      return;
    }

    const nextGround = new Set<string>();
    const groundLeaveR2 = AOI_GROUND_LEAVE * AOI_GROUND_LEAVE;
    if (useGrid) {
      this.queryScratch.clear();
      this.groundGrid.queryRadius(vx, vy, AOI_GROUND_ENTER, this.queryScratch);
      for (const id of this.queryScratch) nextGround.add(id);
      for (const id of state.ground) {
        if (nextGround.has(id)) continue;
        const drop = world.ground.get(id);
        if (!drop) continue;
        const dx = drop.x - vx;
        const dy = drop.y - vy;
        if (dx * dx + dy * dy <= groundLeaveR2) nextGround.add(id);
      }
    } else {
      const groundEnterR2 = AOI_GROUND_ENTER * AOI_GROUND_ENTER;
      for (const [id, drop] of world.ground) {
        const dx = drop.x - vx;
        const dy = drop.y - vy;
        const limit = state.ground.has(id) ? groundLeaveR2 : groundEnterR2;
        if (dx * dx + dy * dy <= limit) nextGround.add(id);
      }
    }

    for (const id of state.ground) {
      if (nextGround.has(id)) continue;
      const item = groundSync.get(id);
      if (item) view.remove(item);
    }
    for (const id of nextGround) {
      if (state.ground.has(id)) continue;
      const item = groundSync.get(id);
      if (item) view.add(item);
    }
    state.ground = nextGround;
  }
}
