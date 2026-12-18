import {
  DROPS,
  MAPS,
  MONSTERS,
  MONSTER_RESPAWN,
  bossTierOf,
  canStandAt,
  getGoldenBossConfig,
  getSkill,
  getSpecialMapBonus,
  goldenBossesForMap,
  isoDistance,
  maxLevelOf,
  monsterAt,
  mulberry32,
  nearestWalkable,
  nextGoldenBossSpawnDelayMs,
  rollMapElement,
  spawnsOf,
  type Point,
} from '@vltk/shared';
import { Actor } from '../../net/schema.js';
import { BASIC_ATTACK, makeSim } from '../entity.js';
import { refreshMonsterCombat } from './effects.js';
import type { World } from '../World.js';

// Monster slots from packages/shared/spawns/<map>.json (zones around a point, random camps, fixed spots)
// + Golden Boss slots from packages/shared/src/bosses/config.ts (tools/boss).

export function createSpawnSlots(w: World): void {
  const file = spawnsOf(w.meta.id);
  const g = w.grid;
  const known = (id: number) => !!MONSTERS[id];
  if (file) {
    const rng = mulberry32((w.meta.id * 7919) ^ Date.now());
    const avoidEntry = w.meta.raw.entry;
    const avoidPortals: Point[] = [...w.meta.portals, ...w.meta.portals.map(p => ({ x: p.toX, y: p.toY }))];
    for (const f of file.fixed ?? []) {
      if (!known(f.monster)) continue;
      const [x, y] = nearestWalkable(g, f.x, f.y);
      w.slots.push({ monsterId: f.monster, level: f.level, x, y, respawnMs: 3000, respawnAt: 0, simId: null, boss: 0, fixed: true, hp: f.hp, element: f.element, name: f.name });
    }
    const camps: Point[] = [];
    const randomCamp = (): Point | null => {
      for (let tries = 0; tries < 20000; tries++) {
        const cell = Math.floor(rng() * g.gw * g.gh);
        if (!g.ok[cell]) continue;
        const x = (cell % g.gw + 0.5) * g.cw, y = (Math.floor(cell / g.gw) + 0.5) * g.ch;
        if (!canStandAt(g, x, y)) continue;
        if (camps.some(c => isoDistance(c.x, c.y, x, y) < 380)) continue;
        if (isoDistance(avoidEntry.x, avoidEntry.y, x, y) < 450) continue;
        if (avoidPortals.some(c => isoDistance(c.x, c.y, x, y) < 600)) continue;
        camps.push({ x, y });
        return { x, y };
      }
      return null;
    };
    const rawMult = Number(process.env.SPAWN_MULTIPLIER ?? 1);
    const densityMult = Number.isFinite(rawMult) ? Math.max(1, Math.min(5, Math.round(rawMult))) : 1;
    const isTrainingOrVillage = ['Country', 'Field', 'Cave'].includes(w.meta.type);
    const isTrainingField = !w.meta.safe && w.meta.type !== 'Country';

    for (const z of file.zones) {
      // Golden Bosses (boss === 2) are now managed centrally via packages/shared/src/bosses/config.ts
      const zoneTier = bossTierOf(z.boss);
      if (zoneTier >= 2) continue;
      const monsters = z.monsters.filter(([id]) => known(id));
      if (!monsters.length) continue;
      const centres = z.x !== undefined && z.y !== undefined ? [{ x: z.x, y: z.y }]
        : Array.from({ length: Math.max(1, z.camps ?? 1) }, randomCamp).filter((c): c is Point => !!c);
      const r = z.r ?? 120;
      const applyDensity = isTrainingOrVillage && zoneTier === 0;
      const spawnCount = applyDensity ? Math.min(300, z.count * densityMult) : z.count;
      const spreadR = applyDensity && densityMult > 1 ? Math.max(r, 260) : r;
      const rawRespawnMs = z.respawn * 1000;
      const baseRespawnMs = isTrainingField && zoneTier === 0
        ? (rawRespawnMs >= MONSTER_RESPAWN.trainingMinMs
            ? rawRespawnMs
            : Math.min(
                MONSTER_RESPAWN.trainingMaxMs,
                Math.max(MONSTER_RESPAWN.trainingMinMs, Math.round(rawRespawnMs * MONSTER_RESPAWN.trainingMultiplier)),
              ))
        : rawRespawnMs;
      const respawnMs = applyDensity
        ? Math.max(isTrainingField ? 20_000 : 5000, Math.round(baseRespawnMs / Math.min(densityMult, 2)))
        : baseRespawnMs;
      for (const c of centres) {
        for (let i = 0; i < spawnCount; i++) {
          const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * spreadR;
          const [x, y] = nearestWalkable(g, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * 0.5);
          const [monsterId, level] = monsters[Math.floor(rng() * monsters.length)];
          const defTier = bossTierOf(MONSTERS[monsterId].boss);
          const boss: 0 | 1 | 2 = zoneTier || (defTier === 1 ? 1 : 0);
          w.slots.push({
            monsterId, level, x, y, respawnMs, respawnAt: 0, simId: null,
            boss, fixed: false,
          });
        }
      }
    }
  }

  // Add Golden Boss slots configured for this map in packages/shared/src/bosses/config.ts
  const bossCfg = getGoldenBossConfig();
  for (const gb of goldenBossesForMap(w.meta.id)) {
    if (!known(gb.id)) continue;
    const [x, y] = nearestWalkable(g, gb.x, gb.y);
    const delayMs = nextGoldenBossSpawnDelayMs(w.now, bossCfg.settings, true);
    w.slots.push({
      monsterId: gb.id,
      level: gb.level,
      x,
      y,
      respawnMs: Math.max(1, bossCfg.settings.continuousRespawnSec || 10) * 1000,
      respawnAt: w.now + delayMs,
      simId: null,
      boss: 2,
      fixed: true,
    });
  }
}

/** Dev tool saved new spawns: remove every monster of this map and spawn again. */
export function reloadSpawns(w: World): void {
  for (const [id, sim] of w.sims) {
    if (sim.kind !== 'monster') continue;
    w.engine.cancel(id);
    w.sims.delete(id);
    w.actors.delete(id);
  }
  w.slots = [];
  createSpawnSlots(w);
}

/** Spawn the monster of every empty slot whose respawn time has come. */
export function updateSlots(w: World): void {
  for (const slot of w.slots) {
    if (slot.simId || w.now < slot.respawnAt) continue;
    const def = MONSTERS[slot.monsterId];
    if (!def) continue;
    // Ordinary monster slots in training zones have a chance (AutoGoldenNpc / blueBossChance) to spawn as a Boss Xanh (1).
    const bossTier: 0 | 1 | 2 = def.wildHorse
      ? (slot.boss || bossTierOf(def.boss))
      : (slot.boss || (!slot.fixed && !def.dummy && Math.random() < DROPS.blueBossChance ? 1 : 0));
    const baseStats = monsterAt(def, slot.level, bossTier);
    const slotHp = slot.hp && slot.hp > 0 ? slot.hp : baseStats.hp;
    const keepFixedElement = slot.fixed || def.dummy || def.wildHorse || bossTier >= 2;
    const slotElement = slot.element ?? (keepFixedElement ? def.element : rollMapElement(w.meta.id));
    const slotName = slot.name || def.name;
    const mapBonus = getSpecialMapBonus(w.meta.id);
    const stats = mapBonus && (mapBonus.hpMul !== 1 || mapBonus.dmgMul !== 1)
      ? {
          ...baseStats,
          hp: Math.round(slotHp * mapBonus.hpMul),
          damage: [Math.round(baseStats.damage[0] * mapBonus.dmgMul), Math.round(baseStats.damage[1] * mapBonus.dmgMul)] as [number, number],
        }
      : { ...baseStats, hp: slotHp };
    // Skills this build knows (others: the basic attack), at most their max level.
    const skills = stats.skills.filter(([sid]) => getSkill(sid)).map(([sid, lvl]) => [sid, Math.min(lvl, maxLevelOf(getSkill(sid)!))] as [number, number]);
    if (!skills.length && !def.dummy) skills.push([BASIC_ATTACK, 1]);
    const id = `m${w.nextMonsterId++}`;
    const a = new Actor();
    Object.assign(a, {
      kind: 'monster', name: slotName, sprite: def.sprite, faction: '', series: slotElement, level: stats.level,
      x: Math.round(slot.x), y: Math.round(slot.y), dir: def.dummy ? 1 : Math.floor(Math.random() * 8), anim: 'idle', animSeq: 0, jumpMs: 0, moveScale: 1,
      hp: stats.hp, maxHp: stats.hp, mp: 0, maxMp: 0, pk: 0, camp: '', team: '', boss: bossTier, scale: def.scale, protectedUntil: 0, mantle: -1,
    });
    const sim = makeSim(id, 'monster', a, slotElement, def.speed);
    sim.hp = stats.hp;
    sim.def = def;
    sim.skills = new Map(skills);
    sim.baseDamage = stats.damage;
    sim.home = { x: slot.x, y: slot.y };
    sim.slot = slot;
    sim.target = null;
    sim.nextAttack = 0;
    sim.wanderAt = w.now + 2000 + Math.random() * 4000;
    slot.simId = id;
    refreshMonsterCombat(sim);
    w.add(sim);
    if (bossTier >= 2) {
      w.hooks.announce(`Boss Hoàng Kim ${def.name} đã xuất hiện tại ${w.meta.name}!`, 'danger', true);
    }
  }
}

/**
 * Chọn ngẫu nhiên tọa độ một cụm quái thường trên bãi luyện công cho bot khi mới vào bản đồ
 * thay vì để toàn bộ bot đổ vào đúng 1 điểm `entry`. Trả về `entry` với thành thị/thôn trấn hoặc map không có cụm cố định.
 */
export function pickBotTrainingSpawn(mapId: number, rng: () => number = Math.random): Point {
  const meta = MAPS[mapId];
  if (!meta) return { x: 0, y: 0 };
  if (meta.safe || meta.type === 'Country') return { ...meta.raw.entry };
  const zones = spawnsOf(mapId)?.zones.filter(
    z => bossTierOf(z.boss) === 0 && z.x !== undefined && z.y !== undefined,
  );
  if (!zones?.length) return { ...meta.raw.entry };
  const picked = zones[Math.floor(rng() * zones.length)];
  return { x: Math.round(picked.x!), y: Math.round(picked.y!) };
}
