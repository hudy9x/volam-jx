import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DETAIL_KINDS,
  ITEMS,
  applyDropConfigToGoldenSettings,
  decodeGrid,
  dropTableFor,
  getDropConfig,
  getSpecialMapBonus,
  groundObjSprite,
  itemLevelRange,
  resetDropConfig,
  resolveDropProfile,
  rollEquipmentFromTable,
  rollMagicLines,
  rollMoneyWithProfile,
  setDropConfig,
  syncGoldenSettingsToDropConfig,
  validateDropConfig,
} from '../packages/shared/src/index.js';
import { dropLoot } from '../apps/server/src/world/systems/drops.js';
import type { World } from '../apps/server/src/world/World.js';
import type { Sim } from '../apps/server/src/world/entity.js';

test('drop-config.json is valid and resolves profiles by tier and overrides', () => {
  const cfg = getDropConfig();
  assert.equal(validateDropConfig(cfg), null);

  const normal = resolveDropProfile(0);
  assert.equal(normal.rolls, cfg.profiles.normal.rolls);
  assert.equal(normal.minItems, cfg.profiles.normal.minItems);
  assert.equal(normal.equipRatePct, cfg.profiles.normal.equipRatePct);
  assert.equal(normal.moneyRatePct, cfg.profiles.normal.moneyRatePct);

  const blue = resolveDropProfile(1);
  assert.equal(blue.rolls, cfg.profiles.blueBoss.rolls);
  assert.equal(blue.minItems, cfg.profiles.blueBoss.minItems);
  assert.equal(blue.moneyRatePct, cfg.profiles.blueBoss.moneyRatePct);
  assert.equal(blue.moneyMul, cfg.profiles.blueBoss.moneyMul);

  const major = resolveDropProfile(2, 740, 'major', { dropRolls: 30, blueRatePct: 73.6, specialRatePct: 19.9, goldRatePct: 3.4 });
  assert.equal(major.rolls, cfg.profiles.goldenBoss.byTier?.major?.rolls ?? 30);
  assert.equal(major.minItems, cfg.profiles.goldenBoss.byTier?.major?.minItems ?? cfg.profiles.goldenBoss.default.minItems);
  assert.equal(major.moneyMul, cfg.profiles.goldenBoss.byTier?.major?.moneyMul ?? cfg.profiles.goldenBoss.default.moneyMul);
  assert.equal(major.goldRatePct, cfg.profiles.goldenBoss.byTier?.major?.goldRatePct ?? 3.4);

  const custom = structuredClone(cfg);
  custom.overrides = { '740': { rolls: 16, moneyMul: 8 } };
  setDropConfig(custom);
  try {
    const overridden = resolveDropProfile(2, 740, 'major');
    assert.equal(overridden.rolls, 16);
    assert.equal(overridden.moneyMul, 8);
    assert.equal(overridden.minItems, 4);
  } finally {
    resetDropConfig();
  }
});

test('validateDropConfig rejects invalid sums and minItems > rolls', () => {
  const badSum = structuredClone(getDropConfig());
  badSum.profiles.normal.equipRatePct = 80;
  badSum.profiles.normal.specialRatePct = 30;
  assert.ok(validateDropConfig(badSum)?.includes('100%'));

  const badMin = structuredClone(getDropConfig());
  badMin.profiles.blueBoss.minItems = badMin.profiles.blueBoss.rolls + 1;
  assert.ok(validateDropConfig(badMin)?.includes('minItems'));
});

test('rollEquipmentFromTable and rollMoneyWithProfile apply profile rates', () => {
  const table = dropTableFor(25);
  assert.ok(table);
  for (let i = 0; i < 20; i++) {
    const def = rollEquipmentFromTable(table, 25, Math.random);
    assert.ok(def, 'should always pick an equipment item');
    assert.equal(def.gold, undefined);
  }

  assert.equal(rollMoneyWithProfile(25, 50, 0, 3, () => 0.1), 0);
  const m1 = rollMoneyWithProfile(25, 50, 100, 1, () => 0.5);
  const m3 = rollMoneyWithProfile(25, 50, 100, 3, () => 0.5);
  assert.equal(m3, m1 * 3);
});

test('dropLoot guarantees at least minItems equipment and money for Blue Boss', () => {
  const grid = decodeGrid(
    {
      kind: 'grid',
      cellSize: { width: 32, height: 32 },
      columns: 16,
      rows: 16,
      blockedBase64: Buffer.alloc((16 * 16) / 8, 0).toString('base64'),
    },
    { width: 16 * 32, height: 16 * 32 },
  );
  const fakeWorld = {
    now: 10_000,
    grid,
    ground: new Map(),
  } as unknown as World;

  const killer = {
    id: 'p1',
    kind: 'player',
    stats: { luck: 5 },
  } as unknown as Sim;

  const blueBoss = {
    id: 'm1',
    kind: 'monster',
    a: { level: 30, boss: 1, x: 128, y: 128 },
    def: { id: 100, dummy: false },
  } as unknown as Sim;

  for (let run = 0; run < 20; run++) {
    fakeWorld.ground.clear();
    dropLoot(fakeWorld, blueBoss, killer);
    const drops = Array.from(fakeWorld.ground.values());
    const itemDrops = drops.filter(d => d.item !== null);
    const moneyDrops = drops.filter(d => d.money > 0);
    const minExpected = getDropConfig().profiles.blueBoss.minItems;
    assert.ok(itemDrops.length >= minExpected, `Blue Boss must drop >= ${minExpected} items (got ${itemDrops.length})`);
    assert.equal(moneyDrops.length, 1, 'Blue Boss must drop 1 money pile');
  }
});

test('bidirectional sync between drop-config and tools/boss golden settings', () => {
  const cfg = getDropConfig();
  const synced = syncGoldenSettingsToDropConfig(cfg, {
    dropRolls: 3,
    blueRatePct: 60,
    specialRatePct: 25,
    goldRatePct: 8,
  });
  assert.equal(validateDropConfig(synced), null);
  assert.equal(synced.profiles.goldenBoss.default.rolls, 3);
  assert.equal(synced.profiles.goldenBoss.default.minItems, 3);
  assert.equal(synced.profiles.goldenBoss.default.equipRatePct, 60);
  assert.equal(synced.profiles.goldenBoss.default.specialRatePct, 25);
  assert.equal(synced.profiles.goldenBoss.default.goldRatePct, 8);
  assert.equal(synced.profiles.goldenBoss.byTier?.major?.minItems, 3);

  const goldenSettings = applyDropConfigToGoldenSettings(synced, {
    dropRolls: 99,
    blueRatePct: 0,
    specialRatePct: 0,
    goldRatePct: 0,
  });
  assert.deepEqual(goldenSettings, {
    dropRolls: 3,
    blueRatePct: 60,
    specialRatePct: 25,
    goldRatePct: 8,
  });
});

test('dropLoot spreads large boss drops across 200-250 radius', () => {
  const grid = decodeGrid(
    {
      kind: 'grid',
      cellSize: { width: 32, height: 32 },
      columns: 32,
      rows: 32,
      blockedBase64: Buffer.alloc((32 * 32) / 8, 0).toString('base64'),
    },
    { width: 32 * 32, height: 32 * 32 },
  );
  const fakeWorld = { now: 10_000, grid, ground: new Map() } as unknown as World;
  const killer = { id: 'p1', kind: 'player', stats: { luck: 5 } } as unknown as Sim;
  const custom = structuredClone(getDropConfig());
  custom.profiles.blueBoss.rolls = 25;
  custom.profiles.blueBoss.minItems = 25;
  setDropConfig(custom);
  try {
    const boss = {
      id: 'm2',
      kind: 'monster',
      a: { level: 90, boss: 1, x: 512, y: 512 },
      def: { id: 100, dummy: false },
    } as unknown as Sim;
    dropLoot(fakeWorld, boss, killer);
    const drops = Array.from(fakeWorld.ground.values());
    assert.ok(drops.length >= 25);
    const maxDx = Math.max(...drops.map(d => Math.hypot(d.x - 512, (d.y - 512) * 2)));
    assert.ok(maxDx >= 175 && maxDx <= 255, `Expected spread radius near 200-250, got ${maxDx.toFixed(1)}`);
  } finally {
    resetDropConfig();
  }
});

test('groundObjSprite resolves ground sprites for equipment, potions, gold items and money tiers', () => {
  assert.equal(groundObjSprite('money', 100), 'obj-items/obj_money_01');
  assert.equal(groundObjSprite('money', 1000), 'obj-items/obj_money_02');
  assert.equal(groundObjSprite('money', 5000), 'obj-items/obj_money_03');
  assert.equal(groundObjSprite('money', 10000), 'obj-items/obj_money_04');
  assert.equal(groundObjSprite('money', 50000), 'obj-items/obj_money_05');
  assert.ok(groundObjSprite('armor-0-1')?.startsWith('obj-items/'));
  assert.ok(groundObjSprite('melee-0-1')?.startsWith('obj-items/'));
  assert.ok(groundObjSprite('potion-0-5')?.startsWith('obj-items/'));
  assert.ok(groundObjSprite('gold-1')?.startsWith('obj-items/'));
});

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('rollEquipmentFromTable distributes equipment slots uniformly (~10% each across 10 kinds) and keeps glove melee drops', () => {
  const rolls = 20_000;
  for (const [lv, seed] of [[90, 20261212], [25, 20261213]] as const) {
    const table = dropTableFor(lv);
    assert.ok(table, `Expected drop table for level ${lv}`);
    const rng = mulberry32(seed);
    const counts = new Map<string, number>();
    let gloveCount = 0;

    for (let i = 0; i < rolls; i++) {
      const def = rollEquipmentFromTable(table, lv, rng);
      assert.ok(def, `Roll ${i} at lv ${lv} should return an ItemDef`);
      counts.set(def.kind, (counts.get(def.kind) ?? 0) + 1);
      if (def.id.startsWith('melee-6-')) gloveCount++;
    }

    for (const kind of DETAIL_KINDS) {
      const pct = ((counts.get(kind) ?? 0) / rolls) * 100;
      assert.ok(pct >= 8.5 && pct <= 11.5, `lv ${lv} ${kind} rate ${pct.toFixed(2)}% out of [8.5%, 11.5%]`);
    }
    assert.ok(gloveCount > 0, `lv ${lv} should still drop melee-6-* (Triền Thủ)`);
  }
});

test('rollMagicLines keeps line parity, unique attrs, and monotonic rare-attribute scaling with luck', () => {
  const def = ITEMS['melee-0-10'];
  assert.ok(def);

  for (const luck of [0, 5, 25, 45, 60]) {
    const rng = mulberry32(777 + luck);
    for (let i = 0; i < 200; i++) {
      const lines = rollMagicLines(def, 2, luck, rng);
      const seen = new Set<string>();
      for (let idx = 0; idx < lines.length; idx++) {
        const [attr, , hidden] = lines[idx];
        assert.equal(hidden, idx % 2 === 0 ? undefined : 1, `parity mismatch at idx ${idx} (luck=${luck})`);
        assert.ok(!seen.has(attr), `duplicate attr ${attr} at luck=${luck}`);
        seen.add(attr);
      }
    }
  }

  const samples = 20_000;
  const stats = new Map<number, { spd: number; steal: number; coldExt: number; coldInt: number; allSkill: number }>();
  for (const luck of [5, 25, 45, 60]) {
    const rng = mulberry32(12345);
    let spd = 0, steal = 0, coldExt = 0, coldInt = 0, allSkill = 0;
    for (let i = 0; i < samples; i++) {
      const lines = rollMagicLines(def, 2, luck, rng);
      if (lines.some(([a, v]) => a === 'attackspeed_v' && v >= 20)) spd++;
      if (lines.some(([a, v]) => (a === 'steallifeenhance_p' || a === 'stealmanaenhance_p') && v >= 6)) steal++;
      if (lines.some(([a, v]) => a === 'addcolddamage_v' && v >= 70)) coldExt++;
      if (lines.some(([a, v]) => a === 'addcoldmagic_v' && v >= 140)) coldInt++;
      if (lines.some(([a]) => a === 'allskill_v')) allSkill++;
    }
    stats.set(luck, { spd, steal, coldExt, coldInt, allSkill });
  }

  const s5 = stats.get(5)!;
  const s25 = stats.get(25)!;
  const s45 = stats.get(45)!;
  const s60 = stats.get(60)!;

  assert.ok(s5.allSkill <= 5, `expected rare allskill_v at luck=5 (<=5), got ${s5.allSkill}`);
  for (const key of ['spd', 'steal', 'coldExt', 'coldInt'] as const) {
    assert.ok(s25[key] > s5[key], `expected ${key} at luck=25 (${s25[key]}) > luck=5 (${s5[key]})`);
    assert.ok(s45[key] > s5[key], `expected ${key} at luck=45 (${s45[key]}) > luck=5 (${s5[key]})`);
    assert.ok(s60[key] > s45[key], `expected ${key} at luck=60 (${s60[key]}) > luck=45 (${s45[key]})`);
    assert.ok(s45[key] >= s25[key], `expected ${key} at luck=45 (${s45[key]}) >= luck=25 (${s25[key]})`);
  }
});

test('Thu hẹp dải cấp trang bị rơi theo dải 3 cấp (hi - 2 .. hi) trên toàn bộ bản đồ và sàn map đặc biệt', () => {
  assert.deepEqual(itemLevelRange(dropTableFor(25)!, 25), [1, 2]);
  assert.deepEqual(itemLevelRange(dropTableFor(60)!, 60), [4, 6]);
  assert.deepEqual(itemLevelRange(dropTableFor(75)!, 75), [5, 7]);
  assert.deepEqual(itemLevelRange(dropTableFor(80)!, 80), [6, 8]);

  const t90 = dropTableFor(92)!;
  const t100 = dropTableFor(100)!;
  assert.deepEqual(itemLevelRange(t90, 92), [8, 10]);
  assert.deepEqual(itemLevelRange(t100, 100), [8, 10]);
  assert.deepEqual(itemLevelRange(t100, 100, 9), [9, 10]);

  const rng92 = mulberry32(20261215);
  let sawLv10 = false;
  for (let i = 0; i < 500; i++) {
    const def = rollEquipmentFromTable(t90, 92, rng92);
    assert.ok(def);
    assert.ok(def.level >= 8 && def.level <= 10, `lv 92 got ${def.level}`);
    if (def.level === 10) sawLv10 = true;
  }
  assert.equal(sawLv10, true, 'Quái 9x phải rơi được đồ cấp 10');

  const rng100 = mulberry32(20261216);
  for (let i = 0; i < 500; i++) {
    const def = rollEquipmentFromTable(t100, 100, rng100, 9);
    assert.ok(def);
    assert.ok(def.level >= 9 && def.level <= 10, `lv 100 minItemLevel=9 got ${def.level}`);
  }

  assert.deepEqual(getSpecialMapBonus(336)?.minItemLevel, { 0: 8, 1: 9, 2: 9 });
  assert.deepEqual(getSpecialMapBonus(337)?.minItemLevel, { 0: 8, 1: 9, 2: 9 });
  assert.deepEqual(getSpecialMapBonus(341)?.minItemLevel, { 0: 9, 1: 9, 2: 10 });
});

test('chỉ rơi bình máu + mana ở Phong Lăng Độ (336/337) và Mạc Bắc Thảo Nguyên (341)', () => {
  const grid = decodeGrid(
    {
      kind: 'grid',
      cellSize: { width: 32, height: 32 },
      columns: 16,
      rows: 16,
      blockedBase64: Buffer.alloc((16 * 16) / 8, 0).toString('base64'),
    },
    { width: 16 * 32, height: 16 * 32 },
  );
  const killer = { id: 'p1', kind: 'player', stats: { luck: 20 } } as unknown as Sim;
  const blueBoss = {
    id: 'm1',
    kind: 'monster',
    a: { level: 90, boss: 1, x: 128, y: 128 },
    def: { id: 100, dummy: false },
  } as unknown as Sim;

  const isPotionDefId = (defId: string) => /^potion-(0|1|2|8)-/.test(defId);

  // Map thường (319 Lâm Du Quan): tuyệt đối không rơi bình máu/mana và không fallback sang GOLDEN_BOSS_SPECIAL_ITEMS
  const normalWorld = {
    now: 10_000,
    meta: { id: 319, name: 'Lâm Du Quan' },
    grid,
    ground: new Map(),
  } as unknown as World;
  for (let run = 0; run < 150; run++) {
    normalWorld.ground.clear();
    dropLoot(normalWorld, blueBoss, killer);
    for (const d of normalWorld.ground.values()) {
      assert.equal(isPotionDefId(d.g.def), false, `Map 319 không được rơi bình thuốc (${d.g.def})`);
      assert.equal(d.g.def.startsWith('book-'), false, `Map 319 Blue Boss không được fallback sang đồ đặc biệt Hoàng Kim (${d.g.def})`);
    }
  }

  // Phong Lăng Độ (336) và Mạc Bắc Thảo Nguyên (341): vẫn rơi bình máu/mana từ Blue Boss
  for (const mapId of [336, 337, 341]) {
    const specialWorld = {
      now: 10_000,
      meta: { id: mapId, name: `Map ${mapId}` },
      grid,
      ground: new Map(),
    } as unknown as World;
    let sawPotion = false;
    for (let run = 0; run < 150 && !sawPotion; run++) {
      specialWorld.ground.clear();
      dropLoot(specialWorld, blueBoss, killer);
      for (const d of specialWorld.ground.values()) {
        if (isPotionDefId(d.g.def)) sawPotion = true;
      }
    }
    assert.equal(sawPotion, true, `Map ${mapId} phải rơi được bình máu/mana`);
  }
});

test('rollMagicLines không ép ra allskill_v trên nhẫn hoặc allres_p trên dây chuyền khi ít prefix', () => {
  const ring = ITEMS['ring-0-10'];
  const amulet = ITEMS['amulet-0-10'];
  assert.ok(ring && amulet);

  const samples = 10_000;
  for (const luck of [5, 20, 50]) {
    const rng = mulberry32(20261218 + luck);
    let allSkillCount = 0;
    for (let i = 0; i < samples; i++) {
      const lines = rollMagicLines(ring, i % 5, luck, rng);
      const seen = new Set<string>();
      for (let idx = 0; idx < lines.length; idx++) {
        const [attr, , hidden] = lines[idx];
        assert.equal(hidden, idx % 2 === 0 ? undefined : 1, `ring parity mismatch at idx ${idx} (luck=${luck})`);
        assert.ok(!seen.has(attr), `ring duplicate attr ${attr} at luck=${luck}`);
        seen.add(attr);
        if (attr === 'allskill_v') allSkillCount++;
      }
    }
    assert.ok(
      allSkillCount <= 5,
      `ring-0-10 tại luck=${luck} không được ép ra allskill_v (kỳ vọng <= 5/${samples}, nhận ${allSkillCount})`,
    );
  }

  const rngAmulet = mulberry32(20261219);
  let allResCount = 0;
  for (let i = 0; i < samples; i++) {
    const lines = rollMagicLines(amulet, i % 5, 20, rngAmulet);
    if (lines.some(([attr]) => attr === 'allres_p')) allResCount++;
  }
  assert.ok(
    allResCount < samples * 0.2,
    `amulet-0-10 tại luck=20 không được ép ra allres_p (kỳ vọng < 20%, nhận ${((allResCount / samples) * 100).toFixed(2)}%)`,
  );
});

test('Bí kíp chỉ rơi ở Mạc Bắc Thảo Nguyên (341); Trang Bị Lệnh chỉ rơi ở 341 & Thuyền PLĐ (337); không rơi lệnh bậc cũ', () => {
  const grid = decodeGrid(
    {
      kind: 'grid',
      cellSize: { width: 32, height: 32 },
      columns: 16,
      rows: 16,
      blockedBase64: Buffer.alloc((16 * 16) / 8, 0).toString('base64'),
    },
    { width: 16 * 32, height: 16 * 32 },
  );
  const killer = { id: 'p1', kind: 'player', stats: { luck: 20 } } as unknown as Sim;
  const blueBoss = {
    id: 'm1',
    kind: 'monster',
    a: { level: 90, boss: 1, x: 128, y: 128 },
    def: { id: 100, dummy: false },
  } as unknown as Sim;
  const goldenBoss = {
    id: 'm2',
    kind: 'monster',
    a: { level: 95, boss: 2, x: 128, y: 128 },
    def: { id: 740, dummy: false },
  } as unknown as Sim;

  const TIER_LENH_IDS = new Set([
    'vanloc-lenh',
    'huyenvien-lenh',
    'kimo-lenh',
    'xichlan-lenh',
    'minhphuong-lenh',
    'danglong-lenh',
    'tinhsuong-lenh',
  ]);

  const dropSetFor = (mapId: number, boss: Sim, runs: number) => {
    const world = {
      now: 10_000,
      meta: { id: mapId, name: `Map ${mapId}` },
      grid,
      ground: new Map(),
    } as unknown as World;
    const seen = new Set<string>();
    for (let i = 0; i < runs; i++) {
      world.ground.clear();
      dropLoot(world, boss, killer);
      for (const d of world.ground.values()) {
        seen.add(d.g.def);
        assert.equal(TIER_LENH_IDS.has(d.g.def), false, `Map ${mapId} không được rơi lệnh bậc cũ (${d.g.def})`);
      }
    }
    return seen;
  };

  // Map thường (319) & Bến PLĐ (336): tuyệt đối không rơi book-* hay trangbi-lenh
  for (const mapId of [319, 336]) {
    for (const boss of [blueBoss, goldenBoss]) {
      const seen = dropSetFor(mapId, boss, 120);
      assert.equal([...seen].some(id => id.startsWith('book-')), false, `Map ${mapId} không được rơi bí kíp`);
      assert.equal(seen.has('trangbi-lenh'), false, `Map ${mapId} không được rơi trangbi-lenh`);
    }
  }

  // Thuyền PLĐ (337): rơi được trangbi-lenh từ Boss, tuyệt đối không rơi bí kíp
  const boatSeen = dropSetFor(337, goldenBoss, 200);
  assert.equal([...boatSeen].some(id => id.startsWith('book-')), false, 'Thuyền PLĐ (337) không được rơi bí kíp');
  assert.equal(boatSeen.has('trangbi-lenh'), true, 'Thuyền PLĐ (337) phải rơi được trangbi-lenh');

  // Mạc Bắc Thảo Nguyên (341): rơi được cả bí kíp lẫn trangbi-lenh
  const mbSeen = dropSetFor(341, goldenBoss, 200);
  assert.equal([...mbSeen].some(id => id.startsWith('book-')), true, 'Mạc Bắc (341) phải rơi được bí kíp');
  assert.equal(mbSeen.has('trangbi-lenh'), true, 'Mạc Bắc (341) phải rơi được trangbi-lenh');
});

test('Độ hiếm Thủy Tinh & Tinh Hồng Bảo Thạch trên Boss Xanh (1%) và Boss Hoàng Kim (15%)', () => {
  const grid = decodeGrid(
    {
      kind: 'grid',
      cellSize: { width: 32, height: 32 },
      columns: 16,
      rows: 16,
      blockedBase64: Buffer.alloc((16 * 16) / 8, 0).toString('base64'),
    },
    { width: 16 * 32, height: 16 * 32 },
  );
  const killer = { id: 'p1', kind: 'player', stats: { luck: 5 } } as unknown as Sim;
  const world = { now: 10_000, meta: { id: 319, name: 'Lâm Du Quan' }, grid, ground: new Map() } as unknown as World;
  const stoneIds = new Set(['tinhhong-baothach', 'lam-thuytinh', 'tu-thuytinh', 'luc-thuytinh']);

  const blueBoss = { id: 'm1', kind: 'monster', a: { level: 90, boss: 1, x: 128, y: 128 }, def: { id: 100, dummy: false } } as unknown as Sim;
  const goldenBoss = { id: 'm2', kind: 'monster', a: { level: 95, boss: 2, x: 128, y: 128 }, def: { id: 740, dummy: false } } as unknown as Sim;

  let blueHits = 0;
  const blueRuns = 1000;
  for (let i = 0; i < blueRuns; i++) {
    world.ground.clear();
    dropLoot(world, blueBoss, killer);
    for (const d of world.ground.values()) if (stoneIds.has(d.g.def)) blueHits++;
  }
  assert.ok(blueHits >= 1 && blueHits <= 30, `Boss Xanh 1% trong ${blueRuns} lần kỳ vọng ~10, nhận ${blueHits}`);

  let goldHits = 0;
  const goldRuns = 400;
  for (let i = 0; i < goldRuns; i++) {
    world.ground.clear();
    dropLoot(world, goldenBoss, killer);
    for (const d of world.ground.values()) if (stoneIds.has(d.g.def)) goldHits++;
  }
  assert.ok(goldHits >= 35 && goldHits <= 90, `Boss Hoàng Kim 15% trong ${goldRuns} lần kỳ vọng ~60, nhận ${goldHits}`);
});
