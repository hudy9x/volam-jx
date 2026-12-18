import type { MapSchema } from '@colyseus/schema';
import { MAPS, SkillEngine, attrOf, getGrid, itemQty, type EnginePort, type FxEvent, type InventoryDeltaMsg, type Item, type LogKind, type MapMeta, type MapRules, type NavigationGrid, type NoticeTone, type TkTier } from '@vltk/shared';
import type { Actor, Ground } from '../net/schema.js';
import { updateMonster } from './ai/monster.js';
import type { Sim, SpawnSlot } from './entity.js';
import { regen, updatePlayer } from './players.js';
import { tongKim } from './tongkim.js';
import { activities } from './activities.js';
import { resolveAnim } from './systems/anim.js';
import { applyHit, blink, dash, heal } from './systems/combat.js';
import { startJump, updateJump } from './systems/jump.js';
import { combatOf, updateEffects } from './systems/effects.js';
import { updateDrops, updatePickup, type GroundDrop } from './systems/drops.js';
import { updatePotions } from './systems/potions.js';
import { snapPortals } from './systems/portals.js';
import { createSpawnSlots, updateSlots } from './systems/spawner.js';
import { addState, expireStates, removeState } from './systems/status.js';
import { attackable, friendly } from './targeting.js';
import { clearEnmity, clearFollow } from './commands.js';

// One map's simulation (server-authoritative, TICK_RATE per second). This class only holds the shared state and
// runs the tick in order; the work is in the files next to it:
//   entity.ts      Sim (players, monsters, bosses, dummies)      players.ts   enter, revive, regen, queued orders
//   commands.ts    player orders (move, cast, PK, horse…)       inventory.ts hành trang / trang bị
//   targeting.ts   who may hit whom, nearest enemy              ai/          monster + boss behaviour
//   systems/       movement, combat (hits, death), jump (Khinh công), status (bùa), spawner, portals, anim, sync

export interface WorldHooks {
  /** Transfer hook options support keepTeam + optional tkTier. */
  transfer(sim: Sim, mapId: number, x: number, y: number, opts?: { keepTeam?: boolean; tkTier?: TkTier }): void;
  /** Private message to one player. */
  notify(sim: Sim, text: string, tone?: NoticeTone, banner?: boolean): void;
  /** Owner-only line of the Hệ thống channel (kills, exp, pick-ups, buying / selling). */
  log(sim: Sim, kind: LogKind, text: string): void;
  /** Message to everyone in the room. */
  announce(text: string, tone?: NoticeTone, banner?: boolean): void;
  /** Owner-only: level / exp / points / stats changed (world/progress.ts). */
  progress(sim: Sim): void;
  /** Owner-only: learned skills or their levels changed. */
  skills(sim: Sim): void;
  /** Owner-only: bag / money changed by the world (picking up). */
  inventory(sim: Sim, delta?: InventoryDeltaMsg): void;
}

const MAX_ASTAR_PER_TICK = 6;
const PLAYER_GRID_CELL = 512;
export const MONSTER_SLEEP_RADIUS = 2200;

/** Uniform spatial hash grid over live players for O(1) monster aggro & sleep-region checks. */
export class PlayerSpatialGrid {
  private readonly cells = new Map<number, Sim[]>();
  private readonly used: Sim[][] = [];

  constructor(private readonly cellSize = PLAYER_GRID_CELL) {}

  private key(cx: number, cy: number): number {
    return ((cx + 32768) << 16) | ((cy + 32768) & 0xffff);
  }

  clear(): void {
    for (let i = 0; i < this.used.length; i++) this.used[i].length = 0;
    this.used.length = 0;
  }

  insert(sim: Sim): void {
    const cx = Math.floor(sim.a.x / this.cellSize);
    const cy = Math.floor(sim.a.y / this.cellSize);
    const k = this.key(cx, cy);
    let bucket = this.cells.get(k);
    if (!bucket) {
      bucket = [];
      this.cells.set(k, bucket);
    }
    if (bucket.length === 0) this.used.push(bucket);
    bucket.push(sim);
  }

  hasAnyWithin(x: number, y: number, radius: number): boolean {
    const minX = Math.floor((x - radius) / this.cellSize);
    const maxX = Math.floor((x + radius) / this.cellSize);
    const yHalf = radius * 0.5;
    const minY = Math.floor((y - yHalf) / this.cellSize);
    const maxY = Math.floor((y + yHalf) / this.cellSize);
    for (let gx = minX; gx <= maxX; gx++) {
      for (let gy = minY; gy <= maxY; gy++) {
        const bucket = this.cells.get(this.key(gx, gy));
        if (!bucket || bucket.length === 0) continue;
        for (let i = 0; i < bucket.length; i++) {
          const p = bucket[i];
          if (p.dead) continue;
          if (Math.abs(p.a.x - x) <= radius && Math.abs(p.a.y - y) * 2 <= radius) return true;
        }
      }
    }
    return false;
  }

  queryRadius(x: number, y: number, radius: number, out: Sim[]): Sim[] {
    out.length = 0;
    const minX = Math.floor((x - radius) / this.cellSize);
    const maxX = Math.floor((x + radius) / this.cellSize);
    const yHalf = radius * 0.5;
    const minY = Math.floor((y - yHalf) / this.cellSize);
    const maxY = Math.floor((y + yHalf) / this.cellSize);
    for (let gx = minX; gx <= maxX; gx++) {
      for (let gy = minY; gy <= maxY; gy++) {
        const bucket = this.cells.get(this.key(gx, gy));
        if (!bucket || bucket.length === 0) continue;
        for (let i = 0; i < bucket.length; i++) {
          const p = bucket[i];
          if (p.dead) continue;
          if (Math.abs(p.a.x - x) <= radius && Math.abs(p.a.y - y) * 2 <= radius) out.push(p);
        }
      }
    }
    return out;
  }
}

/** True when an idle monster has no players within MONSTER_SLEEP_RADIUS and no active combat/status work. */
export function canMonsterSleep(w: World, sim: Sim): boolean {
  if (sim.kind !== 'monster' || sim.dead) return false;
  if (sim.target || sim.returning || sim.path.length > 0) return false;
  if (sim.def?.dummy || sim.def?.boundedHome) return false;
  if (sim.tkTowerTier || sim.tkMinionType || sim.a.battleCamp || sim.a.boss >= 2) return false;
  if (sim.hp < sim.a.maxHp || sim.states.size > 0 || w.now < sim.castUntil) return false;
  const e = sim.effects;
  if (e && (e.poison || e.stunUntil > w.now || e.slowUntil > w.now)) return false;
  if (w.players.size === 0) return true;
  return !w.playerGrid.hasAnyWithin(sim.a.x, sim.a.y, MONSTER_SLEEP_RADIUS);
}

/** Chụp chữ ký ngắn của từng ô hành trang để phát hiện các ô đổi khi phát gói `S2C.inventoryDelta`. */
export function captureBagKeys(bag: (Item | null)[] | undefined): string[] {
  if (!bag) return [];
  return bag.map(it => (it ? `${it.uid}|${itemQty(it)}|${it.stallPrice?.price ?? ''}|${it.stallPrice?.currency ?? ''}` : ''));
}

/** Tính gói `InventoryDeltaMsg` gọn giữa hai trạng thái túi đồ; trả `null` nếu đổi quá `maxSlots` ô để fallback full snapshot. */
export function diffBagDelta(
  prevKeys: readonly string[],
  bag: (Item | null)[] | undefined,
  prevMoney: number,
  money: number,
  prevKnb: number,
  knb: number,
  maxSlots = 16,
): InventoryDeltaMsg | null {
  const curBag = bag ?? [];
  const len = Math.max(prevKeys.length, curBag.length);
  const slots: [number, Item | null][] = [];
  for (let i = 0; i < len; i++) {
    const curItem = curBag[i] ?? null;
    const curKey = curItem
      ? `${curItem.uid}|${itemQty(curItem)}|${curItem.stallPrice?.price ?? ''}|${curItem.stallPrice?.currency ?? ''}`
      : '';
    if ((prevKeys[i] ?? '') !== curKey) {
      slots.push([i, curItem]);
      if (slots.length > maxSlots) return null;
    }
  }
  const delta: InventoryDeltaMsg = {};
  if (slots.length > 0) delta.slots = slots;
  if (money !== prevMoney) delta.money = money;
  if (knb !== prevKnb) delta.knb = knb;
  return delta;
}

export class World {
  readonly meta: MapMeta;
  readonly grid: NavigationGrid;
  readonly rules: MapRules;
  readonly sims = new Map<string, Sim>();
  readonly players = new Map<string, Sim>();
  /** Fx events of this tick, drained by MapRoom (takeEvents). */
  readonly events: FxEvent[] = [];
  readonly engine: SkillEngine;
  /** Server time of the current tick (ms). */
  now = Date.now();
  random = Math.random;
  /** A* searches left this tick (systems/movement.ts). */
  astarBudget = 0;
  /** Monster places of the map (systems/spawner.ts). */
  slots: SpawnSlot[] = [];
  nextMonsterId = 1;

  /** Items / money on the ground (systems/drops.ts) and their synced copies (MapState.ground, set by MapRoom). */
  readonly ground = new Map<string, GroundDrop>();
  groundSync: MapSchema<Ground> | null = null;

  readonly tkTier?: TkTier;
  readonly playerGrid = new PlayerSpatialGrid(PLAYER_GRID_CELL);
  playerGridReady = false;

  constructor(mapId: number, readonly actors: MapSchema<Actor>, readonly hooks: WorldHooks, tkTier?: TkTier) {
    this.tkTier = tkTier;
    this.meta = MAPS[mapId];
    if (!this.meta) throw new Error(`Unknown map ${mapId}`);
    this.grid = getGrid(mapId);
    this.rules = { safe: this.meta.safe, pvp: this.meta.pvp };
    snapPortals(this);
    // What the shared skill engine may read and change in this world.
    const port: EnginePort = {
      now: () => this.now,
      random: () => this.random(),
      combatants: () => this.sims.values(),
      get: id => this.sims.get(id),
      // A Khinh công jumper in flight, stealthed (`hide`, Ngự Tuyết Ẩn 713), or untargetable/invincible caster (2130) cannot be hit.
      hostile: (a, b) => {
        const target = b as Sim;
        if (target.jump) return false;
        const bag = combatOf(target).bag;
        if (target.a.stealth || attrOf(bag, 'invincibility') > 0 || attrOf(bag, 'hidebodyunlock') > 0 || attrOf(bag, 'hide') > 0) return false;
        return attackable(this, a as Sim, target, true);
      },
      friendly: (a, b) => friendly(this, a as Sim, b as Sim),
      damage: (a, b, hit) => applyHit(this, a as Sim, b as Sim, hit),
      stats: c => combatOf(c as Sim),
      heal: (_a, b, v) => heal(this, b as Sim, v),
      addState: (t, st) => addState(this, t as Sim, st),
      removeState: (t, skill) => removeState(this, t as Sim, skill),
      dash: (a, b) => dash(this, a as Sim, b as Sim),
      blink: (a, x, y) => blink(this, a as Sim, x, y),
      jump: (a, x, y) => startJump(this, a as Sim, x, y),
      onSpChanged: c => {
        const sim = c as Sim;
        sim.a.sp = Math.max(0, Math.min(255, sim.sp ?? 0));
        sim.a.spMax = Math.max(0, Math.min(255, sim.spMax ?? 0));
      },
      emit: e => this.events.push(e),
    };
    this.engine = new SkillEngine(port);
    createSpawnSlots(this);
  }

  /** Put a new Sim into the world (and its Actor into the synced state). */
  add(sim: Sim): void {
    this.sims.set(sim.id, sim);
    if (sim.kind === 'player') this.players.set(sim.id, sim);
    this.actors.set(sim.id, sim.a);
  }

  removeSim(id: string): void {
    const sim = this.sims.get(id);
    if (sim && sim.kind === 'player') {
      clearFollow(this, sim);
      clearEnmity(this, sim, undefined, `${sim.a.name} đã rời bản đồ, trạng thái cừu sát kết thúc.`);
    }
    this.engine.cancel(id);
    this.sims.delete(id);
    this.players.delete(id);
    this.actors.delete(id);
  }

  update(dtMs: number): void {
    this.now = Date.now();
    const dt = Math.min(dtMs, 200) / 1000;
    this.astarBudget = MAX_ASTAR_PER_TICK;

    updateSlots(this);
    if (this.tkTier && this.meta.id === tongKim.battleMapIdOf(this.tkTier)) tongKim.tickBattleWorld(this, this.now);
    activities.tickWorld(this, this.now);
    updateDrops(this);
    this.playerGrid.clear();
    for (const p of this.players.values()) {
      if (!p.dead) this.playerGrid.insert(p);
    }
    this.playerGridReady = true;
    try {
      for (const sim of this.sims.values()) {
        if (sim.dead) {
          if (sim.removeAt && this.now >= sim.removeAt) this.removeSim(sim.id);
          continue;
        }
        if (sim.states.size) expireStates(this, sim);
        if (sim.kind === 'player') regen(this, sim, dt);
        if (sim.potions) updatePotions(this, sim);
        if (sim.dead) continue;
        if (sim.jump) updateJump(this, sim);
        if (sim.effects) updateEffects(this, sim, (by, dmg, skill) => applyHit(this, by ?? sim, sim, { dmg, crit: false, dot: true, skill }));
        if (sim.dead) continue;
        if (sim.kind === 'player') {
          updatePlayer(this, sim, dt);
          if (sim.pickup) {
            const drop = this.ground.get(sim.pickup);
            if (!drop?.item) {
              if (updatePickup(this, sim)) this.hooks.inventory(sim, { money: sim.money ?? 0 });
            } else {
              const prevKeys = captureBagKeys(sim.bag);
              const prevMoney = sim.money ?? 0;
              const prevKnb = sim.knb ?? 0;
              if (updatePickup(this, sim)) {
                const delta = diffBagDelta(prevKeys, sim.bag, prevMoney, sim.money ?? 0, prevKnb, sim.knb ?? 0);
                this.hooks.inventory(sim, delta ?? undefined);
              }
            }
          }
        }
        else {
          if (canMonsterSleep(this, sim)) {
            if (sim.a.anim !== 'idle') sim.a.anim = 'idle';
            continue;
          }
          updateMonster(this, sim, dt);
        }
        resolveAnim(this, sim);
      }
    } finally {
      this.playerGridReady = false;
    }
    this.engine.update();
  }

  /** Drain the fx events gathered during this tick. */
  takeEvents(): FxEvent[] {
    return coalesceHitEvents(this.events.splice(0, this.events.length));
  }
}

/** Merge multiple non-miss damage `hit` events targeting the same actor and damage kind within a single tick. */
export function coalesceHitEvents(events: FxEvent[]): FxEvent[] {
  if (events.length <= 1) return events;
  const out: FxEvent[] = [];
  const hitIndex = new Map<string, Extract<FxEvent, { t: 'hit' }>>();
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.t === 'hit' && !e.miss && e.dmg > 0) {
      const kind = e.dot ? 2 : e.crit ? 1 : 0;
      const key = `${e.id}:${kind}`;
      const prev = hitIndex.get(key);
      if (prev) {
        prev.dmg += e.dmg;
        if (e.fatal) prev.fatal = true;
        continue;
      }
      const copy: Extract<FxEvent, { t: 'hit' }> = { ...e };
      hitIndex.set(key, copy);
      out.push(copy);
      continue;
    }
    out.push(e);
  }
  return out;
}
