import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { MapSchema } from '@colyseus/schema';
import {
  BOT_DUAL_POTION, BOT_ROSTER, FACTIONS, FORGEABLE_ITEMS, HORSES, ITEMS, KIND_SLOTS,
  MAPS, PROGRESS_VERSION, QUALITY, SERIES_KEYS, botHorsePool,
  equipError, getSkill, mapAssetSuffix, normalizeBotScenario, rollFarmBotArmorLines, rollFarmBotWeaponLines, seriesPlan, setNavLoader, skillCategory,
  skillRoutes, starterEquipment, weaponOk, weaponTypeOf,
  type BotTemplate, type EquipSlot, type ItemDef, type NavFile,
} from '@vltk/shared';

const DEFAULT_REAL_DB = path.resolve('apps/server/data/db.json');
const isCustomDb = Boolean(process.env.DB_PATH);
if (!process.env.DB_PATH) {
  process.env.DB_PATH = DEFAULT_REAL_DB;
}

const FARM_MAPS = [167, 77, 194, 24] as const;
const STALL_CITIES = [78, 1] as const;

async function isPortOpen(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const sock = net.createConnection({ host: '127.0.0.1', port });
    sock.setTimeout(500);
    sock.on('connect', () => { sock.destroy(); resolve(true); });
    sock.on('error', () => resolve(false));
    sock.on('timeout', () => { sock.destroy(); resolve(false); });
  });
}

function pickStrongestHorse70(): string {
  const pool = botHorsePool(70);
  return pool
    .map(id => HORSES[id])
    .filter(Boolean)
    .sort((a, b) => b.speedPct - a.speedPct || b.level - a.level)[0]?.id ?? 'horse-48';
}

function pickWeaponDefForLevel70(faction: string): ItemDef {
  const routes = skillRoutes(faction);
  const route = routes[0];
  const outfit = starterEquipment(faction, 'male');
  const baseW = ITEMS[outfit.weapon ?? ''];
  const atks = (route?.skills ?? []).map(id => getSkill(id)).filter((s): s is NonNullable<typeof s> => !!s && skillCategory(s) === 'attack');
  const cands = FORGEABLE_ITEMS.filter(d =>
    KIND_SLOTS[d.kind]?.includes('weapon') &&
    d.level === 7 &&
    (!atks.length || atks.every(s => weaponOk(s, weaponTypeOf(d)))),
  );
  return cands.find(d => baseW && d.kind === baseW.kind && d.type === baseW.type) ?? cands[0] ?? ITEMS['melee-3-7'];
}

// Giữ helper chỉ dùng riêng cho squad 40 bot farm: roll 3–5 dòng (70% 3 dòng), trần 50% max (trừ tốc đánh vũ khí 20–30).

async function main(): Promise<void> {
  if (!isCustomDb && await isPortOpen(2567)) {
    console.error('Server cổng :2567 đang chạy! Vui lòng dừng server trước khi chạy script này để tránh server ghi đè db.json từ RAM.');
    process.exit(1);
  }

  const { db } = await import('../../apps/server/src/account/db.js');
  const { World } = await import('../../apps/server/src/world/World.js');
  const { Actor } = await import('../../apps/server/src/net/schema.js');
  const { addPlayer } = await import('../../apps/server/src/world/players.js');
  const { applyBotSetup, ensurePotentialForEquip } = await import('../../apps/server/src/world/botSetup.js');
  const { configureBotBuffs } = await import('../../apps/server/src/world/botBuffs.js');
  const { applyEquipment, makeItem } = await import('../../apps/server/src/world/inventory.js');
  const { refreshStats } = await import('../../apps/server/src/world/progress.js');

  const assignPath = path.resolve('tools/bots/data/.assignments.json');
  const assign: Record<string, string> = fs.existsSync(assignPath)
    ? JSON.parse(fs.readFileSync(assignPath, 'utf8'))
    : {};

  const charByOwner = new Map(db.allCharacters().map(c => [c.owner, c]));
  const rosterById = new Map(BOT_ROSTER.map(b => [b.id, b]));
  const farmScPath = path.resolve('tools/bots/data/farm-4-map-gui-thu.json');
  const sellerScPath = path.resolve('tools/bots/data/thuong-nhan-bay-ban.json');

  let farmBots = fs.existsSync(farmScPath)
    ? ((JSON.parse(fs.readFileSync(farmScPath, 'utf8')).bots?.usernames ?? []) as string[])
        .map(id => rosterById.get(id))
        .filter((b): b is NonNullable<typeof b> => !!b)
    : [];
  let sellerBots = fs.existsSync(sellerScPath)
    ? ((JSON.parse(fs.readFileSync(sellerScPath, 'utf8')).bots?.usernames ?? []) as string[])
        .map(id => rosterById.get(id))
        .filter((b): b is NonNullable<typeof b> => !!b)
    : [];

  if (farmBots.length < 40 || sellerBots.length < 30) {
    const unassignedLv1 = BOT_ROSTER.filter(
      b => (charByOwner.get(b.id)?.level ?? 0) < 10 && (!assign[b.id] || assign[b.id] === 'farm-4-map-gui-thu' || assign[b.id] === 'thuong-nhan-bay-ban'),
    );
    const sanBossLv1 = BOT_ROSTER.filter(b => (charByOwner.get(b.id)?.level ?? 0) < 10 && assign[b.id] === 'san-boss');
    const pool = [...unassignedLv1, ...sanBossLv1].slice(0, 70);

    if (pool.length < 70) {
      console.error(`Không đủ 70 bot cấp < 10 (chỉ tìm thấy ${pool.length}).`);
      process.exit(1);
    }

    // Ưu tiên đưa toàn bộ Thiên Nhẫn & Thiên Vương vào nhóm 40 bot farm
    const priorityFarm = pool.filter(b => b.faction === 'tianren' || b.faction === 'tianwang');
    const others = pool.filter(b => b.faction !== 'tianren' && b.faction !== 'tianwang');
    farmBots = [...priorityFarm, ...others].slice(0, 40);
    const farmIds = new Set(farmBots.map(b => b.id));
    sellerBots = pool.filter(b => !farmIds.has(b.id)).slice(0, 30);
  }

  const horse70 = pickStrongestHorse70();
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

  for (let idx = 0; idx < farmBots.length; idx++) {
    const bot = farmBots[idx];
    const existing = charByOwner.get(bot.id);
    if (!existing) throw new Error(`Thiếu nhân vật trong DB cho ${bot.id}`);

    const mapId = FARM_MAPS[idx % FARM_MAPS.length];
    const entry = MAPS[mapId]?.raw.entry ?? { x: 1600, y: 1600 };
    const setup: BotTemplate = {
      title: 'Farm 4 map gửi thư (Lv70)',
      prefix: 'botfixed',
      password: 'botpass',
      faction: bot.faction,
      gender: bot.gender,
      level: [70, 70],
      potential: 'suggest',
      skills: 'suggest',
      tiers: false,
      autoBuff: true,
      gear: 'green',
      ring: false,
      horse: horse70,
      money: 500_000,
      hpPotion: BOT_DUAL_POTION,
      hpCount: 50,
      mpPotion: BOT_DUAL_POTION,
      mpCount: 50,
      map: { mode: 'list', maps: [...FARM_MAPS], radius: 200 },
    };

    const freshChar = {
      ...existing,
      faction: '',
      level: 1,
      mapId,
      x: entry.x,
      y: entry.y,
      equip: {},
      skills: {},
      progress: undefined,
      progressVersion: PROGRESS_VERSION,
      manualGear: true,
      bot: { template: '', setup, level: 70, faction: bot.faction, pending: false },
    };

    const sim = addPlayer(world, `setup_${bot.id}`, freshChar);
    applyBotSetup(world, sim, setup, 70, bot.faction);
    configureBotBuffs(world, sim, setup);

    // Trang bị vũ khí cấp 7 tốc 20–30 + 9 ô ngũ hành 3–5 dòng (70% 3 dòng), trần 50% max
    const element = SERIES_KEYS.indexOf(FACTIONS[bot.faction].element);
    const plan = seriesPlan(element, element);
    for (const slot of ['helm', 'armor', 'belt', 'cuff', 'amulet', 'ring1', 'ring2', 'pendant'] as EquipSlot[]) {
      const cur = sim.equip?.[slot];
      if (!cur) continue;
      const def = ITEMS[cur.def];
      if (!def) continue;
      cur.series = plan.series[slot] ?? element;
      cur.magic = rollFarmBotArmorLines(def, cur.series);
      cur.q = QUALITY.magic;
    }

    const wDef = pickWeaponDefForLevel70(bot.faction);
    const wItem = makeItem(wDef.id);
    if (wItem) {
      wItem.series = plan.series.weapon ?? element;
      wItem.magic = rollFarmBotWeaponLines(wDef, wItem.series, bot.faction);
      wItem.q = QUALITY.magic;
      sim.equip!.weapon = wItem;
    }

    const bootDef = FORGEABLE_ITEMS.find(d => d.id === 'boot-0-7')
      ?? FORGEABLE_ITEMS.filter(d => d.kind === 'boot' && d.level === 7 && !equipError(d, { faction: bot.faction, gender: bot.gender, level: 70 }))[0];
    if (bootDef) {
      const bItem = makeItem(bootDef.id);
      if (bItem) {
        bItem.series = plan.series.boot ?? element;
        bItem.magic = rollFarmBotArmorLines(bootDef, bItem.series);
        bItem.q = QUALITY.magic;
        sim.equip!.boot = bItem;
      }
    }

    const horseItem = makeItem(horse70);
    if (horseItem) {
      sim.equip!.horse = horseItem;
      sim.a.horse = horse70;
      sim.a.mounted = true;
    }

    ensurePotentialForEquip(sim.progress!.prog, sim.progress!.series, bot.faction, bot.gender, sim.equip!);
    applyEquipment(sim);
    refreshStats(sim, true);

    db.replaceCharacter({
      ...freshChar,
      faction: sim.a.faction,
      series: FACTIONS[bot.faction].element,
      level: sim.progress!.prog.level,
      progress: sim.progress!.prog,
      progressVersion: PROGRESS_VERSION,
      skills: Object.fromEntries(sim.skills),
      equip: sim.equip,
      bag: sim.bag,
      money: 500_000,
      horse: horse70,
      mounted: true,
      manualGear: true,
      trainingReturn: { mapId, x: entry.x, y: entry.y },
      bot: { template: '', setup, level: 70, faction: bot.faction, pending: false },
    });
    world.sims.delete(sim.id);
  }

  for (let idx = 0; idx < sellerBots.length; idx++) {
    const bot = sellerBots[idx];
    const existing = charByOwner.get(bot.id);
    if (!existing) throw new Error(`Thiếu nhân vật trong DB cho ${bot.id}`);

    const mapId = STALL_CITIES[idx % STALL_CITIES.length];
    const entry = MAPS[mapId]?.raw.entry ?? { x: 1600, y: 1600 };
    const setup: BotTemplate = {
      title: 'Thương nhân bày bán (Lv20)',
      prefix: 'botfixed',
      password: 'botpass',
      faction: bot.faction,
      gender: bot.gender,
      level: [20, 20],
      potential: 'suggest',
      skills: 'suggest',
      tiers: false,
      autoBuff: true,
      gear: 'green',
      ring: false,
      horse: 'random',
      money: 100_000,
      hpPotion: BOT_DUAL_POTION,
      hpCount: 20,
      mpPotion: BOT_DUAL_POTION,
      mpCount: 20,
      map: { mode: 'list', maps: [...STALL_CITIES], radius: 150 },
    };

    const freshChar = {
      ...existing,
      faction: '',
      level: 1,
      mapId,
      x: entry.x,
      y: entry.y,
      equip: {},
      skills: {},
      progress: undefined,
      progressVersion: PROGRESS_VERSION,
      bot: { template: '', setup, level: 20, faction: bot.faction, pending: false },
    };

    const sim = addPlayer(world, `setup_${bot.id}`, freshChar);
    applyBotSetup(world, sim, setup, 20, bot.faction);
    configureBotBuffs(world, sim, setup);

    db.replaceCharacter({
      ...freshChar,
      faction: sim.a.faction,
      series: FACTIONS[bot.faction].element,
      level: sim.progress!.prog.level,
      progress: sim.progress!.prog,
      progressVersion: PROGRESS_VERSION,
      skills: Object.fromEntries(sim.skills),
      equip: sim.equip,
      bag: sim.bag,
      money: 100_000,
      horse: sim.a.horse ?? null,
      mounted: false,
      bot: { template: '', setup, level: 20, faction: bot.faction, pending: false },
    });
    world.sims.delete(sim.id);
  }

  db.flush();

  if (!isCustomDb || process.env.WRITE_SCENARIOS === '1') {
    const farmScenario = normalizeBotScenario({
      version: 1,
      title: '40 Bot Farm 4 Map gửi thư',
      note: '40 bot cấp 70 farm 4 map cố định, giữ đồ tốt + nhẫn/ngọc bội/dây chuyền Dã Tẩu gửi thư cho 30 thương nhân.',
      activities: { grind: true, chat: false, sell: false, tongkim: false, autoAcceptTeam: true, autoInviteTeam: true },
      bots: { prefix: 'bot', count: 0, usernames: farmBots.map(b => b.id) },
      joinPerSecond: 3,
      behaviors: { grind: 100 },
      auto: {
        autoMap: false,
        autoReturnTraining: true,
        autoPickup: true,
        autoMoney: true,
        autoLootPriority: true,
        autoSellBlue: true,
        autoSellAllBlue: false,
        autoKeepValuable: true,
        autoDaTau: false,
        autoSatThu: false,
        autoVuotAi: false,
        autoScavenge: false,
      },
      buffVersion: 1,
      mail: {
        mode: 'sender',
        recipients: sellerBots.map(b => charByOwner.get(b.id)?.name ?? b.name),
        sendMinItems: 4,
        sendDaTauAccessories: true,
        checkIntervalSec: 25,
      },
    });

    const sellerScenario = normalizeBotScenario({
      version: 1,
      title: '30 Bot Thương nhân bày bán',
      note: '30 bot cấp 20 đứng 2 thành Tương Dương & Phượng Tường nhận thư đồ tốt & đồ Dã Tẩu để bày sạp.',
      activities: { grind: false, chat: false, sell: true, tongkim: false, autoAcceptTeam: false, autoInviteTeam: false },
      bots: { prefix: 'bot', count: 0, usernames: sellerBots.map(b => b.id) },
      joinPerSecond: 3,
      behaviors: { idle: 100 },
      auto: {
        autoMap: false,
        autoReturnTraining: false,
        autoPickup: false,
        autoDaTau: false,
        autoSatThu: false,
        autoVuotAi: false,
      },
      buffVersion: 1,
      mail: {
        mode: 'receiver',
        forceStallSeller: true,
        stallCities: [...STALL_CITIES],
        checkIntervalSec: 30,
      },
    });

    fs.writeFileSync(path.resolve('tools/bots/data/farm-4-map-gui-thu.json'), JSON.stringify(farmScenario, null, 2) + '\n');
    fs.writeFileSync(path.resolve('tools/bots/data/thuong-nhan-bay-ban.json'), JSON.stringify(sellerScenario, null, 2) + '\n');
    for (const b of farmBots) assign[b.id] = 'farm-4-map-gui-thu';
    for (const b of sellerBots) assign[b.id] = 'thuong-nhan-bay-ban';
    fs.writeFileSync(assignPath, JSON.stringify(assign, null, 2) + '\n');
  }

  console.log(`Đã thiết lập xong: ${farmBots.length} bot farm (lv 70) + ${sellerBots.length} bot bán hàng (lv 20) vào ${process.env.DB_PATH}`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
