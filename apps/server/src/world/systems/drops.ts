import { moneyText } from '@vltk/shared';
import {
  DROPS,
  GOLDEN_BOSS_SPECIAL_ITEMS,
  ITEMS,
  MACBAC_MAP_ID,
  MAX_BAG_POTIONS,
  TAYTUY_DROP_RATES,
  TAYTUY_STONE_IDS,
  TRANGBI_LENH_ID,
  addToBag,
  bagPotionCount,
  createGold,
  createItem,
  dropTableFor,
  getGoldenBossConfig,
  getSpecialMapBonus,
  isPldBoatMap,
  isPldTeamClusterMap,
  isStackablePotion,
  isoDistance,
  itemDef,
  itemQty,
  nearestWalkable,
  potionTotal,
  resolveDropProfile,
  rollEquipmentFromTable,
  rollGoldenBossItemWithRates,
  rollMajorBossMantle,
  rollMagicLines,
  rollMoneyWithProfile,
  rollWildHorseDrop,
  seriesOf,
  type DropProfile,
  type DropTable,
  type Item,
  type ItemDef,
  type MonsterDropTier,
} from '@vltk/shared';
import { Ground } from '../../net/schema.js';
import type { Sim } from '../entity.js';
import { addMoney, newItemUid } from '../inventory.js';
import { setPath } from './movement.js';
import { sameTeam } from '../teams.js';
import { serverEvent } from '../serverEvent.js';
import type { World } from '../World.js';

// Monster drops on the ground (VT7–VT9). Tables and blue lines: packages/shared/src/formulas/drops.ts; numbers:
// formulas/tuning.ts DROPS (60 s on the ground, 20 s for the killer only — USER 2026-11-12). Docs: docs/formulas/drops.md.

export interface GroundDrop {
  id: string;
  item: Item | null;
  money: number;
  x: number;
  y: number;
  /** Sim id of the killer (first pick), team id of the killer, and until when. */
  owner: string;
  team: string;
  ownerUntil: number;
  until: number;
  g: Ground;
}

let nextDrop = 1;

function isHpMpPotionDef(def: ItemDef | undefined): boolean {
  return Boolean(def && (potionTotal(def, 'hp') > 0 || potionTotal(def, 'mp') > 0));
}

function rollProfileItem(
  tier: 0 | 1 | 2,
  monsterId: number | undefined,
  level: number,
  table: DropTable,
  profile: DropProfile,
  rng: () => number,
  minItemLevel = 0,
): ItemDef | null {
  if (tier >= 2 && monsterId !== undefined) {
    return rollGoldenBossItemWithRates(monsterId, level, profile, rng, minItemLevel);
  }
  const roll = rng() * 100;
  if (roll < profile.specialRatePct) {
    const ids = profile.specialItems !== undefined ? profile.specialItems : GOLDEN_BOSS_SPECIAL_ITEMS;
    const pool = ids.map(id => ITEMS[id]).filter((it): it is ItemDef => !!it);
    if (pool.length > 0) return pool[Math.floor(rng() * pool.length)] ?? null;
  }
  if (roll < profile.specialRatePct + profile.equipRatePct) {
    return rollEquipmentFromTable(table, level, rng, minItemLevel);
  }
  return null;
}

const ELEMENTAL_EQUIP_KINDS = new Set([
  'armor', 'helm', 'melee', 'range', 'amulet', 'ring', 'pendant', 'boot', 'belt', 'cuff',
]);

function buildDroppedItem(
  def: ItemDef,
  magicEnabled: boolean,
  luck: number,
  rng: () => number,
  fixedSeries?: number,
): Item {
  const item = def.gold ? createGold(def, newItemUid(), luck) : createItem(def, newItemUid());
  const hasElementSeries = ELEMENTAL_EQUIP_KINDS.has(def.kind) && !def.gold && !def.stack && !def.fixedMagic;
  if (hasElementSeries) {
    const series = (fixedSeries !== undefined && fixedSeries >= 0 && fixedSeries <= 4)
      ? fixedSeries
      : Math.floor(rng() * 5);
    if (magicEnabled) {
      const lines = rollMagicLines(def, series, luck, rng);
      if (lines.length) {
        item.q = 1;
        item.magic = lines;
      }
    }
    item.series = series;
  }
  return item;
}

/** A monster died to `killer`: roll its table (rolls per kill), put the items / money around the corpse. */
export function dropLoot(w: World, monster: Sim, killer: Sim | undefined): void {
  if (!killer || killer.kind !== 'player' || monster.def?.dummy) return;
  const level = monster.a.level;
  const tier: MonsterDropTier = monster.a.boss >= 2 ? 2 : monster.a.boss === 1 ? 1 : 0;
  const levelTable = dropTableFor(level);
  const t = (tier >= 2 ? dropTableFor(level, monster.def?.dropTable) : undefined) ?? levelTable;
  if (!t) return;
  const luck = killer.stats?.luck ?? 5;
  const bossCfg = getGoldenBossConfig();
  const goldenEntry = tier >= 2 && monster.def ? bossCfg.bosses.find(b => b.id === monster.def!.id) : undefined;
  const baseProfile = resolveDropProfile(tier, monster.def?.id, goldenEntry?.tier, tier >= 2 ? bossCfg.settings : undefined);
  const mapBonus = getSpecialMapBonus(w.meta?.id ?? 0);
  const rawBaseMapProfile: DropProfile = mapBonus
    ? {
        ...baseProfile,
        rolls: baseProfile.rolls + mapBonus.extraRolls[tier],
        specialRatePct: Math.max(baseProfile.specialRatePct, mapBonus.specialRatePct[tier]),
        specialItems: [...mapBonus.specialItems, ...(baseProfile.specialItems ?? [])],
        moneyMul: baseProfile.moneyMul * mapBonus.moneyMul,
        luckBonus: baseProfile.luckBonus + mapBonus.luckBonus,
      }
    : baseProfile;
  const mapId = w.meta?.id ?? 0;
  // Bảo vệ theo map:
  // - Bình máu + mana: chỉ rơi ở Phong Lăng Độ (336, thuyền 337–339) và Mạc Bắc Thảo Nguyên (341).
  // - Bí kíp võ công: chỉ rơi ở Mạc Bắc Thảo Nguyên (341).
  // - Lệnh bài trang bị (*-lenh): không rơi qua specialItems (Trang Bị Lệnh quay 1 lần độc lập bên dưới).
  const allowPotionDrop = isPldTeamClusterMap(mapId);
  const allowBookDrop = mapId === MACBAC_MAP_ID;
  const sourceSpecialItems = rawBaseMapProfile.specialItems ?? GOLDEN_BOSS_SPECIAL_ITEMS;
  const filteredSpecialItems = sourceSpecialItems.filter(id => {
    if (id.endsWith('-lenh')) return false;
    const def = ITEMS[id];
    if (!allowPotionDrop && isHpMpPotionDef(def)) return false;
    if (!allowBookDrop && def?.kind === 'book') return false;
    return true;
  });
  const baseMapProfile = filteredSpecialItems.length === 0
    ? { ...rawBaseMapProfile, specialRatePct: 0, specialItems: [] }
    : { ...rawBaseMapProfile, specialItems: filteredSpecialItems };
  const ev = tier < 2 ? serverEvent.activeBonus() : undefined;
  const maxEquipPct = Math.max(0, 100 - baseMapProfile.specialRatePct - baseMapProfile.goldRatePct);
  const profile: DropProfile = ev?.active
    ? {
        ...baseMapProfile,
        moneyMul: baseMapProfile.moneyMul * ev.moneyMul,
        equipRatePct: Math.min(maxEquipPct, baseMapProfile.equipRatePct * ev.blueDropMul),
        luckBonus: baseMapProfile.luckBonus + ev.luckBonus,
      }
    : baseMapProfile;
  const minItemLevel = mapBonus?.minItemLevel[tier] ?? 0;
  const magicEnabled = Boolean(t.magic || levelTable?.magic || tier >= 2);
  const effectiveLuck = luck + profile.luckBonus;
  const rawSeries = seriesOf(monster.element ?? monster.a.series);
  const monsterSeries = rawSeries >= 0 ? rawSeries : undefined;
  const out: { item: Item | null; money: number }[] = [];

  for (let i = 0; i < profile.rolls; i++) {
    const def = rollProfileItem(tier, monster.def?.id, level, t, profile, Math.random, minItemLevel);
    if (!def) continue;
    out.push({ item: buildDroppedItem(def, magicEnabled, effectiveLuck, Math.random, monsterSeries), money: 0 });
  }
  if (mapBonus && tier >= 2 && baseMapProfile.specialItems && baseMapProfile.specialItems.length > 0 && baseMapProfile.specialRatePct > 0) {
    for (let i = 0; i < 2; i++) {
      if (Math.random() * 100 < mapBonus.specialRatePct[2]) {
        const id = baseMapProfile.specialItems[Math.floor(Math.random() * baseMapProfile.specialItems.length)];
        const def = id ? ITEMS[id] : undefined;
        if (def) out.push({ item: buildDroppedItem(def, magicEnabled, effectiveLuck, Math.random, monsterSeries), money: 0 });
      }
    }
  }
  // Boss Xanh & Boss Hoàng Kim: tỉ lệ rơi Tinh Hồng Bảo Thạch hoặc Thủy Tinh theo TAYTUY_DROP_RATES.
  const tayTuyRate = tier >= 2 ? TAYTUY_DROP_RATES.goldenBoss : tier === 1 ? TAYTUY_DROP_RATES.blueBoss : 0;
  if (tayTuyRate > 0 && Math.random() < tayTuyRate) {
    const id = TAYTUY_STONE_IDS[Math.floor(Math.random() * TAYTUY_STONE_IDS.length)];
    const def = ITEMS[id];
    if (def) out.push({ item: buildDroppedItem(def, false, effectiveLuck, Math.random), money: 0 });
  }
  // Trang Bị Lệnh: chỉ rơi ở Mạc Bắc Thảo Nguyên (341) hoặc Thuyền Phong Lăng Độ (337–339), tung 1 lần độc lập.
  const lenhRatePct = (mapId === MACBAC_MAP_ID || isPldBoatMap(mapId))
    ? (mapBonus?.trangBiLenhRatePct?.[tier] ?? 0)
    : 0;
  if (lenhRatePct > 0 && Math.random() * 100 < lenhRatePct) {
    const def = ITEMS[TRANGBI_LENH_ID];
    if (def) out.push({ item: buildDroppedItem(def, false, effectiveLuck, Math.random), money: 0 });
  }

  // Bảo đảm số món tối thiểu (minItems) cho Boss Xanh / Boss Hoàng Kim nếu các lượt tung bị trượt.
  const equipTable = tier >= 2 ? (dropTableFor(Math.max(90, level)) ?? t) : (levelTable ?? t);
  while (out.length < profile.minItems) {
    const def = rollEquipmentFromTable(equipTable, tier >= 2 ? Math.max(90, level) : level, Math.random, minItemLevel);
    if (!def) break;
    out.push({ item: buildDroppedItem(def, magicEnabled, effectiveLuck, Math.random, monsterSeries), money: 0 });
  }

  const moneyTable = t.moneyRate > 0 ? t : (levelTable ?? t);
  const money = rollMoneyWithProfile(level, moneyTable.moneyScale, profile.moneyRatePct, profile.moneyMul, Math.random);
  if (money) out.push({ item: null, money });
  // Boss Đại Hoàng Kim (tier 'major'): có tỉ lệ rơi Phi phong Hoàng kim (USER 2026-11-19).
  if (goldenEntry?.tier === 'major' && Math.random() < 0.25) {
    const mantleDef = rollMajorBossMantle(Math.random);
    out.push({ item: createItem(mantleDef, newItemUid()), money: 0 });
  }
  // Ngựa hoang (Map 9101, cấp 120–150): đánh hạ có tỉ lệ rơi đúng vật phẩm ngựa tương ứng.
  if (monster.def?.wildHorse) {
    const horseId = rollWildHorseDrop(monster.def, Math.random);
    const horseDef = horseId ? ITEMS[horseId] : undefined;
    if (horseDef) {
      out.push({ item: createItem(horseDef, newItemUid()), money: 0 });
      w.hooks.announce(`${killer.a.name} đã khuất phục và thu được ${horseDef.name} tại ${w.meta.name}!`, 'victory');
    }
  }
  const total = out.length;
  out.forEach((d, i) => put(w, monster.a.x, monster.a.y, i, total, d.item, d.money, killer.id, killer.a?.team ?? ''));
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function dropOffset(i: number, total: number): [number, number] {
  if (total <= 6) {
    const a = (i / 6) * Math.PI * 2 + Math.random() * 0.5;
    const r = i ? 28 + Math.random() * 20 : 0;
    return [Math.cos(a) * r, Math.sin(a) * r * 0.5];
  }
  // Số lượng nhiều (boss): rải đều theo xoắn ốc góc vàng trong phạm vi 200–250 px (isometric Y × 0.5) để tên đồ không đè lên nhau.
  const maxR = Math.min(250, 200 + Math.max(0, total - 8) * 2);
  const r = i === 0 ? 0 : maxR * Math.sqrt((i + 0.5) / total) * (0.9 + Math.random() * 0.2);
  const clampedR = Math.min(250, r);
  const a = i * GOLDEN_ANGLE + (Math.random() - 0.5) * 0.25;
  return [Math.cos(a) * clampedR, Math.sin(a) * clampedR * 0.5];
}

function put(w: World, x: number, y: number, i: number, total: number, item: Item | null, money: number, owner: string, team = ''): void {
  const [dx, dy] = dropOffset(i, total);
  const [sx, sy] = nearestWalkable(w.grid, x + dx, y + dy);
  const id = `d${nextDrop++}`;
  const g = new Ground();
  Object.assign(g, {
    x: Math.round(sx), y: Math.round(sy), def: item ? item.def : 'money', q: item?.q ?? 0, amount: money,
    owner, team, ownerUntil: Math.ceil((w.now + DROPS.ownerMs) / 1000),
  });
  w.ground.set(id, { id, item, money, x: g.x, y: g.y, owner, team, ownerUntil: w.now + DROPS.ownerMs, until: w.now + DROPS.lifeMs, g });
  w.groundSync?.set(id, g);
}

/**
 * Throw a piece of the own bag on the ground at the player's feet (hành trang "Vứt"): it lies there like a monster drop
 * (DROPS.lifeMs) and only its thrower may take it back during DROPS.ownerMs.
 */
export function throwItem(w: World, sim: Sim, item: Item): void {
  put(w, sim.a.x, sim.a.y, 1 + Math.floor(Math.random() * 6), 1, item, 0, sim.id, sim.a.team ?? '');
}

/** Rơi vật phẩm chiến trường Tống Kim (không rơi tiền/trang bị). */
export function dropBattleItem(w: World, x: number, y: number, item: Item, owner: string): void {
  put(w, x, y, 0, 1, item, 0, owner, '');
}

/** Every tick: remove drops whose time is over; open them to everyone after the owner time. */
export function updateDrops(w: World): void {
  for (const [id, d] of w.ground) {
    if (d.until <= w.now) { w.ground.delete(id); w.groundSync?.delete(id); continue; }
    if (d.owner && d.ownerUntil <= w.now) { d.owner = ''; d.g.owner = ''; d.team = ''; d.g.team = ''; }
  }
}

/** Pick up drop `id`: walk there first when far (sim.pickup, unless `noWalk`), then take it into the bag / purse. */
export function pickup(w: World, sim: Sim, id: string, noWalk = false): boolean {
  const d = w.ground.get(id);
  if (!d || sim.dead) return false;
  // The killer and their team mates first (VT7: "người đánh chết quái + tổ đội").
  const inTeam = sameTeam(w.sims.get(d.owner), sim) || (!!d.team && d.team === sim.a.team);
  if (d.owner && d.owner !== sim.id && !inTeam) { w.hooks.notify(sim, 'Vật phẩm này chưa thuộc về bạn.'); return false; }
  if (isoDistance(sim.a.x, sim.a.y, d.x, d.y) > DROPS.pickupRange) {
    if (noWalk) return false;
    sim.pickup = id;
    sim.pending = null;
    setPath(w, sim, { x: d.x, y: d.y });
    return false;
  }
  if (d.item) {
    if (isStackablePotion(itemDef(d.item)) && bagPotionCount(sim.bag!) + itemQty(d.item) > MAX_BAG_POTIONS) {
      w.hooks.notify(sim, `Hành trang đã đạt tối đa ${MAX_BAG_POTIONS} bình thuốc.`);
      return false;
    }
    if (!addToBag(sim.bag!, d.item)) { w.hooks.notify(sim, 'Hành trang không đủ chỗ.'); return false; }
    sim.pickedUp = d.item;
    w.hooks.log(sim, 'item', `Nhặt được ${itemDef(d.item)?.name ?? 'vật phẩm'}.`);
  } else {
    addMoney(sim, d.money);
    w.hooks.notify(sim, `Nhặt được ${moneyText(d.money)} lượng.`);
    w.hooks.log(sim, 'money', `Nhặt được ${moneyText(d.money)} lượng.`);
  }
  w.ground.delete(id);
  w.groundSync?.delete(id);
  sim.pickup = undefined;
  return true;
}

/** A player walking to a drop: take it once in range (returns true when the inventory changed). */
export function updatePickup(w: World, sim: Sim): boolean {
  const id = sim.pickup;
  if (!id) return false;
  const d = w.ground.get(id);
  if (!d) { sim.pickup = undefined; return false; }
  if (isoDistance(sim.a.x, sim.a.y, d.x, d.y) > DROPS.pickupRange) {
    if (!sim.path.length) sim.pickup = undefined; // stopped elsewhere (another order)
    return false;
  }
  return pickup(w, sim, id);
}
