import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { MapSchema } from '@colyseus/schema';
import {
  FACTIONS, FORGEABLE_ITEMS, ITEMS, KIND_SLOTS, MAGIC_SLOTS, QUALITY, SERIES_KEYS,
  equipError, halfMaxCap, mapAssetSuffix, rollFarmBotArmorLines, rollFarmBotWeaponLines,
  seriesPlan, setNavLoader, starterEquipment,
  type EquipSlot, type Equipment, type ItemDef, type NavFile,
} from '@vltk/shared';

const DEFAULT_REAL_DB = path.resolve('apps/server/data/db.json');
const isCustomDb = Boolean(process.env.DB_PATH);
if (!process.env.DB_PATH) {
  process.env.DB_PATH = DEFAULT_REAL_DB;
}

const ARMOR_SLOTS: readonly EquipSlot[] = MAGIC_SLOTS.filter(s => s !== 'weapon');

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function isPortOpen(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const sock = net.createConnection({ host: '127.0.0.1', port });
    sock.setTimeout(500);
    sock.on('connect', () => { sock.destroy(); resolve(true); });
    sock.on('error', () => resolve(false));
    sock.on('timeout', () => { sock.destroy(); resolve(false); });
  });
}

function fallbackArmorDef(slot: EquipSlot, faction: string, gender: string, level: number): ItemDef | undefined {
  const outfit = starterEquipment(faction, gender);
  const base = ITEMS[outfit[slot] ?? ''];
  const cands = FORGEABLE_ITEMS.filter(d =>
    KIND_SLOTS[d.kind]?.includes(slot)
    && !equipError(d, { faction, gender, level }),
  );
  const typed = base ? cands.filter(d => d.kind === base.kind && d.type === base.type) : cands;
  const pool = typed.length ? typed : cands;
  return pool.sort((a, b) => b.level - a.level)[0];
}

async function main(): Promise<void> {
  if (!isCustomDb && await isPortOpen(2567)) {
    console.error('Server cổng :2567 đang chạy! Vui lòng dừng server trước khi chạy script này để tránh ghi đè db.json từ RAM.');
    process.exit(1);
  }

  const scenPath = path.resolve('tools/bots/data/farm-4-map-gui-thu.json');
  const scen = JSON.parse(fs.readFileSync(scenPath, 'utf8')) as { bots?: { usernames?: string[] } };
  const usernames = scen.bots?.usernames ?? [];
  if (usernames.length !== 40) {
    throw new Error(`Kịch bản farm-4-map-gui-thu.json không đủ 40 bot (có ${usernames.length}).`);
  }

  const seedEnv = process.env.SEED;
  const rng = seedEnv !== undefined ? mulberry32(Number(seedEnv) || 1) : Math.random;

  const { db } = await import('../../apps/server/src/account/db.js');
  const { World } = await import('../../apps/server/src/world/World.js');
  const { Actor } = await import('../../apps/server/src/net/schema.js');
  const { addPlayer } = await import('../../apps/server/src/world/players.js');
  const { ensurePotentialForEquip } = await import('../../apps/server/src/world/botSetup.js');
  const { applyEquipment, makeItem } = await import('../../apps/server/src/world/inventory.js');
  const { refreshStats } = await import('../../apps/server/src/world/progress.js');

  const mapsDir = path.resolve('apps/client/public/assets/maps');
  setNavLoader(mapId => {
    const file = path.join(mapsDir, mapAssetSuffix(mapId), 'nav.json');
    return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as NavFile).navigation : null;
  });

  const hooks = {
    transfer: () => {},
    notify: () => {},
    log: () => {},
    announce: () => {},
    progress: () => {},
    skills: () => {},
    inventory: () => {},
  };
  const world = new World(78, new MapSchema<InstanceType<typeof Actor>>(), hooks);

  const charByOwner = new Map(db.allCharacters().map(c => [c.owner, c]));
  const armorCounts: Record<number, number> = { 3: 0, 4: 0, 5: 0 };
  const weaponCounts: Record<number, number> = { 3: 0, 4: 0, 5: 0 };
  let overCapCount = 0;
  let weaponTotal = 0;
  let twLifeSteal = 0;
  let twManaSteal = 0;
  let otherLifeSteal = 0;
  let otherManaSteal = 0;
  let resetCount = 0;

  for (const owner of usernames) {
    const existing = charByOwner.get(owner);
    if (!existing) throw new Error(`Không tìm thấy nhân vật trong DB cho ${owner}`);

    const f = FACTIONS[existing.faction];
    if (!f) throw new Error(`Môn phái không hợp lệ ở ${owner}: ${existing.faction}`);
    const element = SERIES_KEYS.indexOf(f.element);
    const plan = seriesPlan(element, element);

    const oldEquip = existing.equip as Record<string, string | { def?: string } | undefined> | undefined;
    const defIdOf = (slot: EquipSlot): string | undefined => {
      const raw = oldEquip?.[slot];
      if (!raw) return undefined;
      return typeof raw === 'string' ? raw : raw.def;
    };

    const newEquip: Equipment = {};
    const horseRaw = oldEquip?.horse;
    if (horseRaw) {
      const h = typeof horseRaw === 'string' ? makeItem(horseRaw) : horseRaw;
      if (h && 'def' in h && h.def) newEquip.horse = h as Equipment['horse'];
    }
    const mantleRaw = oldEquip?.mantle;
    if (mantleRaw) {
      const m = typeof mantleRaw === 'string' ? makeItem(mantleRaw) : mantleRaw;
      if (m && 'def' in m && m.def) newEquip.mantle = m as Equipment['mantle'];
    }

    for (const slot of ARMOR_SLOTS) {
      const oldDefId = defIdOf(slot);
      const def = (oldDefId ? ITEMS[oldDefId] : undefined)
        ?? fallbackArmorDef(slot, existing.faction, existing.gender, existing.level);
      if (!def) continue;
      const item = makeItem(def.id);
      if (!item) continue;
      item.series = plan.series[slot] ?? element;
      item.magic = rollFarmBotArmorLines(def, item.series, rng);
      item.q = QUALITY.magic;
      newEquip[slot] = item;

      const n = item.magic.length;
      armorCounts[n] = (armorCounts[n] ?? 0) + 1;
      for (const [attr, val] of item.magic) {
        if (val > halfMaxCap(attr)) overCapCount++;
      }
    }

    const oldWeaponDefId = defIdOf('weapon');
    if (oldWeaponDefId) {
      const wDef = ITEMS[oldWeaponDefId];
      if (wDef) {
        const wItem = makeItem(wDef.id);
        if (wItem) {
          wItem.series = plan.series.weapon ?? element;
          wItem.magic = rollFarmBotWeaponLines(wDef, wItem.series, existing.faction, rng);
          wItem.q = QUALITY.magic;
          newEquip.weapon = wItem;

          weaponTotal++;
          const n = wItem.magic.length;
          weaponCounts[n] = (weaponCounts[n] ?? 0) + 1;
          for (const [attr, val] of wItem.magic) {
            if (attr === 'attackspeed_v') continue;
            if (val > halfMaxCap(attr)) overCapCount++;
          }
          const hasLife = wItem.magic.some(([a]) => a === 'steallifeenhance_p');
          const hasMana = wItem.magic.some(([a]) => a === 'stealmanaenhance_p');
          if (existing.faction === 'tianwang') {
            if (hasLife) twLifeSteal++;
            if (hasMana) twManaSteal++;
          } else {
            if (hasLife) otherLifeSteal++;
            if (hasMana) otherManaSteal++;
          }
        }
      }
    }

    const sim = addPlayer(world, `reset_${owner}`, { ...existing, equip: newEquip });
    ensurePotentialForEquip(sim.progress!.prog, sim.progress!.series, existing.faction, existing.gender, sim.equip!);
    applyEquipment(sim);
    refreshStats(sim, true);

    db.replaceCharacter({
      ...existing,
      progress: sim.progress!.prog,
      equip: sim.equip,
    });
    world.sims.delete(sim.id);
    resetCount++;
  }

  db.flush();

  const armorTotal = Object.values(armorCounts).reduce((a, b) => a + b, 0);
  const pct3Armor = armorTotal > 0 ? ((armorCounts[3] ?? 0) * 100 / armorTotal).toFixed(1) : '0.0';
  const pct3Weapon = weaponTotal > 0 ? ((weaponCounts[3] ?? 0) * 100 / weaponTotal).toFixed(1) : '0.0';
  console.log(`Đã reset trang bị cho ${resetCount}/${usernames.length} bot trong ${process.env.DB_PATH}`);
  console.log(`- 9 ô ngũ hành (${armorTotal} món): 3 dòng=${armorCounts[3]} (${pct3Armor}%), 4 dòng=${armorCounts[4]}, 5 dòng=${armorCounts[5]}`);
  console.log(`- Vũ khí (${weaponTotal} món): 3 dòng=${weaponCounts[3]} (${pct3Weapon}%), 4 dòng=${weaponCounts[4]}, 5 dòng=${weaponCounts[5]}`);
  console.log(`- Thiên Vương hút SL=${twLifeSteal}, hút NL=${twManaSteal} | Phái khác hút SL=${otherLifeSteal}, hút NL=${otherManaSteal}`);
  console.log(`- Số dòng vượt trần 50% (ngoài attackspeed_v): ${overCapCount}`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
