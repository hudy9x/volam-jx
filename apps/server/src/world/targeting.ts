import { attrOf, combatPairRules, canAttack, clearSegment, isoDistance, type Camp, type CombatantInfo } from '@vltk/shared';
import type { Sim } from './entity.js';
import { combatOf } from './systems/effects.js';
import type { World } from './World.js';

// Who may hit whom on this map (shared canAttack + training dummies never fight) and nearest-enemy searches.

export const isHidden = (sim: Sim): boolean => !!sim.a.stealth || attrOf(combatOf(sim).bag, 'hide') > 0;
export const isConfused = (sim: Sim): boolean => attrOf(combatOf(sim).bag, 'randmove') > 0;

const _infoA: CombatantInfo = {
  kind: 'player', id: '', dead: false, pk: 0, camp: 'new', team: '',
  tongId: '', battleCamp: '', enmityTarget: '', enmityAt: 0, protectedUntil: 0,
};
const _infoB: CombatantInfo = {
  kind: 'player', id: '', dead: false, pk: 0, camp: 'new', team: '',
  tongId: '', battleCamp: '', enmityTarget: '', enmityAt: 0, protectedUntil: 0,
};

function fillInfo(dst: CombatantInfo, sim: Sim, deadOverride?: boolean): CombatantInfo {
  dst.kind = sim.kind;
  dst.id = sim.id;
  dst.dead = deadOverride ?? sim.dead;
  dst.pk = sim.a.pk;
  dst.camp = (sim.a.camp || 'new') as Camp;
  dst.team = sim.a.team;
  dst.tongId = sim.a.tongId || '';
  dst.battleCamp = (sim.a.battleCamp || '') as 'tong' | 'kim' | '';
  dst.enmityTarget = sim.a.enmityTarget || '';
  dst.enmityAt = sim.a.enmityAt || 0;
  dst.protectedUntil = sim.a.protectedUntil;
  return dst;
}

/**
 * Allies for bùa lợi / hào quang / healing of skills: the same kind, not attackable, and for players the same team or the
 * same camp (name colour) — USER 2026-11-12. Trong Tống Kim: cùng battleCamp là đồng minh.
 */
export function friendly(w: World, a: Sim, b: Sim): boolean {
  if (b.dead) return false;
  if (a.a.battleCamp || b.a.battleCamp) {
    return !!a.a.battleCamp && a.a.battleCamp === b.a.battleCamp;
  }
  if (a.kind !== b.kind) return false;
  if (a === b || a.kind === 'monster') return true;
  if (attackable(w, a, b)) return false;
  return (!!a.a.team && a.a.team === b.a.team) || (a.a.camp || 'new') === (b.a.camp || 'new');
}

export function attackable(w: World, attacker: Sim, target: Sim, allowDeadAttacker = false): boolean {
  if (attacker.id === target.id || (!allowDeadAttacker && attacker.dead) || target.dead) return false;
  if (attacker.def?.dummy || target.a.tkTower === 4) return false;
  if (target.a.protectedUntil > w.now) return false;
  if (isHidden(target)) return false;
  return canAttack(
    fillInfo(_infoA, attacker, allowDeadAttacker ? false : undefined),
    fillInfo(_infoB, target),
    combatPairRules(w.meta, attacker.a, target.a, w.rules),
    w.now,
  );
}

/** Closest Sim `sim` may hit within `radius` of x,y that also passes `ok`. */
function nearest(
  w: World,
  sim: Sim,
  x: number,
  y: number,
  radius: number,
  ok: (other: Sim) => boolean = () => true,
  pool: Iterable<Sim> = w.sims.values(),
): Sim | undefined {
  let best: Sim | undefined, bestDist = radius;
  for (const other of pool) {
    if (other === sim || other.dead) continue;
    if (Math.abs(other.a.x - x) > bestDist) continue;
    if (Math.abs(other.a.y - y) * 2 > bestDist) continue;
    const d = isoDistance(x, y, other.a.x, other.a.y);
    if (d > bestDist) continue;
    if (!attackable(w, sim, other)) continue;
    if (!ok(other)) continue;
    best = other;
    bestDist = d;
  }
  return best;
}

/** Closest enemy of `sim` around a point (melee click on the ground). */
export const nearestHostile = (w: World, sim: Sim, x: number, y: number, radius: number) => nearest(w, sim, x, y, radius);

const _nearPlayersScratch: Sim[] = [];

/** Closest player a monster can see (line of sight). */
export const nearestPlayer = (w: World, sim: Sim, radius: number) => {
  if (w.players.size === 0) return undefined;
  const pool = w.playerGridReady
    ? w.playerGrid.queryRadius(sim.a.x, sim.a.y, radius, _nearPlayersScratch)
    : w.players.values();
  if (w.playerGridReady && _nearPlayersScratch.length === 0) return undefined;
  return nearest(w, sim, sim.a.x, sim.a.y, radius, other => clearSegment(w.grid, sim.a, other.a, false), pool);
};

/** Closest enemy (player or opposing battlefield NPC) a Tống Kim NPC can see. */
export const nearestBattleEnemy = (w: World, sim: Sim, radius: number) =>
  nearest(w, sim, sim.a.x, sim.a.y, radius, other => clearSegment(w.grid, sim.a, other.a, false));
