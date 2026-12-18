import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  ALL_GOLD_TIER_MATERIALS,
  BAG_SIZE,
  DANGLONG_CRAFT,
  DANGLONG_GOLD,
  DANGLONG_LENH_ID,
  DANGLONG_THACH_ID,
  GOLD_TIERS,
  GOLD_TIER_CONFIG,
  GOLDEN_BOSS_SPECIAL_ITEMS,
  ITEMS,
  MAX_GOLD_QUALITY,
  MENPAI,
  MINHPHUONG_CRAFT,
  MINHPHUONG_GOLD,
  MINHPHUONG_LENH_ID,
  MINHPHUONG_THACH_ID,
  SHOP_ITEMS,
  TINHSUONG_CRAFT,
  TINHSUONG_GOLD,
  TINHSUONG_LENH_ID,
  TINHSUONG_THACH_ID,
  TOKEN,
  TOKEN_ITEM_ID,
  TRANGBI_LENH_ID,
  TRANGBI_THACH_ID,
  UNIVERSAL_GOLD_CRAFT,
  XICHLAN_CRAFT,
  XICHLAN_GOLD,
  XICHLAN_LENH_ID,
  XICHLAN_THACH_ID,
  createItem,
  describeItem,
  factionAllowsGender,
  goldTierSuites,
  itemDisplayName,
  suiteSizeOf,
  type Bag,
} from '../packages/shared/src/index.ts';
import { World } from '../apps/server/src/world/World.ts';
import type { Sim } from '../apps/server/src/world/entity.ts';
import { handleVanLoc } from '../apps/server/src/world/vanloc.ts';
import { useToken } from '../apps/server/src/world/token.ts';
import { JX_ASSOC, JX_PARTS, JX_SHEETS } from '../apps/client/src/art/jx/data.gen.ts';
import { XIAOYAO_ASSOC, XIAOYAO_PARTS, XIAOYAO_SHEETS } from '../apps/client/src/art/jx/xiaoyao.gen.ts';
import { VUHON_ASSOC, VUHON_PARTS, VUHON_SHEETS } from '../apps/client/src/art/jx/vuhon.gen.ts';
import { KIMO_ASSOC, KIMO_PARTS, KIMO_SHEETS } from '../apps/client/src/art/jx/kimo.gen.ts';
import { HIGH_GOLD_ASSOC, HIGH_GOLD_PARTS, HIGH_GOLD_SHEETS } from '../apps/client/src/art/jx/high-gold.gen.ts';

function makeWorld(notices: string[]): World {
  return {
    meta: { id: 999999 },
    rules: { safe: true },
    hooks: {
      notify: (_s: Sim, msg: string) => notices.push(msg),
      log: () => {},
    },
  } as unknown as World;
}

function makePlayer(id: string, bag: Bag, money: number): Sim {
  return {
    id,
    kind: 'player',
    dead: false,
    progress: { prog: { level: 150 } },
    a: { x: 100, y: 100, stallTitle: '' },
    bag,
    money,
    stats: { luck: 10 },
  } as unknown as Sim;
}

test('4 bậc mới (Xích Lân, Minh Phượng, Đằng Long, Tinh Sương): đủ 290 món / 29 bộ / 13 phái và needToActive = [4, 7]', () => {
  for (const [tier, items] of [
    ['xichlan', XICHLAN_GOLD],
    ['minhphuong', MINHPHUONG_GOLD],
    ['danglong', DANGLONG_GOLD],
    ['tinhsuong', TINHSUONG_GOLD],
  ] as const) {
    assert.equal(items.length, 290, `${tier} phải có 290 món`);
    const suites = goldTierSuites(tier);
    assert.equal(suites.length, 29, `${tier} phải có 29 bộ`);
    for (const s of suites) {
      assert.equal(s.pieces.length, 10);
      assert.equal(suiteSizeOf(s.suite), 10);
      for (const p of s.pieces) {
        assert.ok(ITEMS[p.id], `Thiếu ${p.id} trong ITEMS`);
        assert.equal(p.gold?.tier, tier);
        assert.deepEqual(p.gold?.needToActive, [4, 7], `${p.id} phải có needToActive [4, 7]`);
      }
    }
    assert.equal(goldTierSuites(tier, 'huashan').length, 2);
    assert.equal(goldTierSuites(tier, 'vuhontang').length, 2);
    assert.equal(goldTierSuites(tier, 'xiaoyao').length, 2);
  }
});

test('Toàn bộ icon .webp của 4 bậc mới và Trang Bị Lệnh/Thạch tồn tại trên đĩa', () => {
  const checked = new Set<string>();
  for (const def of [...XICHLAN_GOLD, ...MINHPHUONG_GOLD, ...DANGLONG_GOLD, ...TINHSUONG_GOLD, ...ALL_GOLD_TIER_MATERIALS]) {
    if (checked.has(def.icon)) continue;
    checked.add(def.icon);
    const p = path.resolve('apps/client/public/assets', `${def.icon}.webp`);
    assert.equal(fs.existsSync(p), true, `Thiếu file icon ${p}`);
  }
});

test('Quân Nhu Quan (tongkim) chỉ bán Trang Bị Lệnh/Thạch; GOLDEN_BOSS_SPECIAL_ITEMS không chứa lệnh/thạch theo bậc', () => {
  for (const mat of ALL_GOLD_TIER_MATERIALS) {
    assert.equal(mat.maxStack, 500, `${mat.id} phải xếp chồng tối đa 500`);
  }
  for (const id of [TRANGBI_LENH_ID, TRANGBI_THACH_ID]) {
    assert.ok(SHOP_ITEMS.tongkim.some(it => it.id === id), `${id} phải có trong Quân Nhu Quan`);
    assert.equal(GOLDEN_BOSS_SPECIAL_ITEMS.includes(id), false, `${id} không nằm trong GOLDEN_BOSS_SPECIAL_ITEMS`);
  }
  for (const id of [
    XICHLAN_LENH_ID,
    XICHLAN_THACH_ID,
    MINHPHUONG_LENH_ID,
    MINHPHUONG_THACH_ID,
    DANGLONG_LENH_ID,
    DANGLONG_THACH_ID,
    TINHSUONG_LENH_ID,
    TINHSUONG_THACH_ID,
  ]) {
    assert.equal(SHOP_ITEMS.tongkim.some(it => it.id === id), false, `${id} không còn trong Quân Nhu Quan`);
    assert.equal(GOLDEN_BOSS_SPECIAL_ITEMS.includes(id), false, `${id} không còn trong GOLDEN_BOSS_SPECIAL_ITEMS`);
  }
});

test('Trang Bị Thạch ghép thành Trang Bị Lệnh, đổi & trùng luyện được TẤT CẢ 7 bậc Hoàng Kim (Vân Lộc -> Tinh Sương)', () => {
  const notices: string[] = [];
  const w = makeWorld(notices);
  const bag: Bag = Array(BAG_SIZE).fill(null);
  const stones = createItem(ITEMS[TRANGBI_THACH_ID], 'tb-thach');
  stones.qty = 100;
  bag[0] = stones;

  const startMoney = 20_000_000;
  const sim = makePlayer('p-universal', bag, startMoney);

  // Ghép 7 Trang Bị Lệnh từ 70 Trang Bị Thạch
  for (let i = 0; i < GOLD_TIERS.length; i++) {
    assert.equal(handleVanLoc(w, sim, { op: 'craftToken', universal: true }), true, notices.join(' | '));
  }
  assert.equal(bag[0]?.qty, 100 - GOLD_TIERS.length * UNIVERSAL_GOLD_CRAFT.stonesPerToken);
  assert.equal(bag.filter(it => it?.def === TRANGBI_LENH_ID).reduce((s, it) => s + (it?.qty ?? 0), 0), GOLD_TIERS.length);

  // Đổi & trùng luyện mỗi bậc 1 món bằng Trang Bị Lệnh + Trang Bị Thạch
  for (const tier of GOLD_TIERS) {
    const targetId = goldTierSuites(tier, 'shaolin')[0].pieces[0].id;
    assert.equal(handleVanLoc(w, sim, { op: 'exchange', itemId: targetId, tier }), true, `Đổi ${tier} thất bại: ${notices.join(' | ')}`);
    const idx = bag.findIndex(it => it?.def === targetId);
    assert.ok(idx >= 0, `Không thấy ${targetId} trong túi`);
    bag[idx]!.gq = 5;
    const oldUid = bag[idx]!.uid;
    assert.equal(handleVanLoc(w, sim, { op: 'reforge', bagIndex: idx, tier }), true, `Trùng luyện ${tier} thất bại`);
    assert.equal(bag[idx]!.uid, oldUid);
  }
});

test('Lệnh & Thạch riêng từng bậc mới vẫn hoạt động và trùng luyện ưu tiên trừ Thạch riêng trước Trang Bị Thạch', () => {
  for (const [tier, lenhId, thachId, craft] of [
    ['xichlan', XICHLAN_LENH_ID, XICHLAN_THACH_ID, XICHLAN_CRAFT],
    ['minhphuong', MINHPHUONG_LENH_ID, MINHPHUONG_THACH_ID, MINHPHUONG_CRAFT],
    ['danglong', DANGLONG_LENH_ID, DANGLONG_THACH_ID, DANGLONG_CRAFT],
    ['tinhsuong', TINHSUONG_LENH_ID, TINHSUONG_THACH_ID, TINHSUONG_CRAFT],
  ] as const) {
    const notices: string[] = [];
    const w = makeWorld(notices);
    const bag: Bag = Array(BAG_SIZE).fill(null);
    const specStones = createItem(ITEMS[thachId], 'sp-st');
    specStones.qty = 11;
    bag[0] = specStones;
    const uniStones = createItem(ITEMS[TRANGBI_THACH_ID], 'uni-st');
    uniStones.qty = 5;
    bag[1] = uniStones;

    const sim = makePlayer(`p-${tier}`, bag, 10_000_000);
    const targetId = goldTierSuites(tier, 'shaolin')[0].pieces[0].id;

    // 1. Ghép 10 Thạch riêng -> 1 Lệnh riêng (còn 1 Thạch riêng)
    assert.equal(handleVanLoc(w, sim, { op: 'craftToken', tier }), true);
    assert.equal(bag[0]?.qty, 1);
    assert.equal(bag.some(it => it?.def === lenhId), true);

    // 2. Đổi 1 Lệnh riêng -> 1 món
    assert.equal(handleVanLoc(w, sim, { op: 'exchange', itemId: targetId, tier }), true);
    assert.equal(bag.some(it => it?.def === lenhId), false);
    const idx = bag.findIndex(it => it?.def === targetId);
    assert.ok(idx >= 0);
    bag[idx]!.gq = 4;

    // 3. Trùng luyện cần 3 Thạch -> trừ hết 1 Thạch riêng trước rồi bù 2 Trang Bị Thạch
    assert.equal(handleVanLoc(w, sim, { op: 'reforge', bagIndex: idx, tier }), true);
    assert.equal(bag[0], null);
    assert.equal(bag[1]?.qty, 3);
    assert.equal(sim.money, 10_000_000 - craft.craftMoney - craft.reforgeMoney);
  }
});

test('Lệnh bài nhân vật: nút trangbiThach cấp cả Trang Bị Lệnh & Trang Bị Thạch và UI Lệnh bài bỏ các nút nguyên liệu bậc cũ', () => {
  const notices: string[] = [];
  const w = makeWorld(notices);
  const bag: Bag = Array(BAG_SIZE).fill(null);
  bag[0] = { uid: 'tok-1', def: TOKEN_ITEM_ID };
  const sim = makePlayer('p-token', bag, 0);

  assert.equal(useToken(w, sim, 'trangbiThach'), true);
  assert.equal(bag.find(it => it?.def === TRANGBI_LENH_ID)?.qty, TOKEN.trangbiLenhQty);
  assert.equal(bag.find(it => it?.def === TRANGBI_THACH_ID)?.qty, TOKEN.trangbiThachQty);

  const tokenUiSrc = fs.readFileSync(path.resolve('apps/client/src/ui/windows/token.ts'), 'utf8');
  assert.ok(tokenUiSrc.includes("'trangbiThach'"), 'token.ts phải có nút trangbiThach');
  for (const oldOp of ['vanlocMaterials', 'huyenvienMaterials', 'kimoMaterials']) {
    assert.equal(tokenUiSrc.includes(oldOp), false, `token.ts không được còn nút ${oldOp}`);
  }
});

test('Ngoại hình mặc (mũ, áo, vũ khí) của 4 bậc mới đều có sprite hợp lệ trên đĩa', () => {
  for (const key of Object.keys(HIGH_GOLD_SHEETS)) {
    const p = path.resolve('apps/client/public/assets', `${key}.webp`);
    assert.equal(fs.existsSync(p), true, `Thiếu spritesheet ${p}`);
  }

  const hasSheet = (key: string | undefined) =>
    !!(key && (JX_SHEETS[key] || XIAOYAO_SHEETS[key] || VUHON_SHEETS[key] || KIMO_SHEETS[key] || HIGH_GOLD_SHEETS[key]));
  const partMap = (sx: 'm' | 'f', part: number, row: number) =>
    JX_PARTS[sx][part]?.[row]
    ?? XIAOYAO_PARTS[sx][part]?.[row]
    ?? VUHON_PARTS[sx][part]?.[row]
    ?? KIMO_PARTS[sx][part]?.[row]
    ?? HIGH_GOLD_PARTS[sx][part]?.[row];
  const assocOf = (sx: 'm' | 'f', w: number) =>
    JX_ASSOC[sx][w] ?? XIAOYAO_ASSOC[sx][w] ?? VUHON_ASSOC[sx][w] ?? KIMO_ASSOC[sx][w] ?? HIGH_GOLD_ASSOC[sx][w];

  for (const [tier, items] of [
    ['xichlan', XICHLAN_GOLD],
    ['minhphuong', MINHPHUONG_GOLD],
    ['danglong', DANGLONG_GOLD],
    ['tinhsuong', TINHSUONG_GOLD],
  ] as const) {
    const allowedSexes = (look: number, kinds: string[]) => {
      const sexes = new Set<'m' | 'f'>();
      for (const it of items) {
        if (!kinds.includes(it.kind) || it.look !== look) continue;
        const mp = it.req.find(r => r[0] === 'requiremenpai')?.[1];
        const fKey = mp !== undefined ? MENPAI[mp] : undefined;
        if (!fKey) continue;
        if (factionAllowsGender(fKey, 'male')) sexes.add('m');
        if (factionAllowsGender(fKey, 'female')) sexes.add('f');
      }
      return sexes;
    };

    const helms = [...new Set(items.filter(i => i.kind === 'helm' && i.look !== undefined).map(i => i.look!))];
    const armors = [...new Set(items.filter(i => i.kind === 'armor' && i.look !== undefined).map(i => i.look!))];
    const weapons = [...new Set(items.filter(i => (i.kind === 'melee' || i.kind === 'range') && i.look !== undefined).map(i => i.look!))];

    for (const h of helms) {
      for (const sx of allowedSexes(h, ['helm'])) {
        const head = partMap(sx, 0, h);
        assert.ok(head && Object.values(head).some(hasSheet), `${tier} ${sx} thiếu sprite mũ ${h}`);
      }
    }
    for (const a of armors) {
      for (const sx of allowedSexes(a, ['armor'])) {
        const body = partMap(sx, 5, a);
        assert.ok(body && Object.values(body).some(hasSheet), `${tier} ${sx} thiếu sprite áo ${a}`);
      }
    }
    for (const w of weapons) {
      for (const sx of allowedSexes(w, ['melee', 'range'])) {
        const assoc = assocOf(sx, w);
        assert.ok(assoc, `${tier} ${sx} vũ khí ${w} thiếu trong ASSOC`);
        for (const key of ['stand', 'attack1'] as const) {
          const act = assoc[0]?.[key];
          assert.ok(act, `${tier} ${sx} vũ khí ${w} thiếu action ${key}`);
          const s8 = partMap(sx, 8, w)?.[act];
          const s9 = partMap(sx, 9, w)?.[act];
          assert.ok(hasSheet(s8) || hasSheet(s9), `${tier} ${sx} thiếu sprite vũ khí ${w} (${act})`);
        }
      }
    }
  }
});

test('Chặn trùng luyện khi đã đạt tối đa (+10) và hiển thị +gq ở cuối tên trang bị', () => {
  const notices: string[] = [];
  const w = makeWorld(notices);
  const bag: Bag = Array(BAG_SIZE).fill(null);
  const def = goldTierSuites('tinhsuong', 'shaolin')[0].pieces[0];
  const item = createItem(def, 'ts-max');
  item.q = 3;
  item.gq = MAX_GOLD_QUALITY;
  bag[0] = item;
  const stones = createItem(ITEMS[TRANGBI_THACH_ID], 'tb-st');
  stones.qty = 10;
  bag[1] = stones;

  const sim = makePlayer('p-max-reforge', bag, 5_000_000);
  assert.equal(handleVanLoc(w, sim, { op: 'reforge', bagIndex: 0, tier: 'tinhsuong' }), false);
  assert.equal(bag[0]?.gq, MAX_GOLD_QUALITY);
  assert.equal(bag[1]?.qty, 10);
  assert.equal(sim.money, 5_000_000);
  assert.ok(notices.some(n => n.includes('tối đa (+10)')));

  assert.equal(itemDisplayName(def), def.name);
  assert.equal(itemDisplayName(def, { uid: 'u0', def: def.id, q: 3, gq: 0 }), def.name);
  assert.equal(itemDisplayName(def, { uid: 'u1', def: def.id, q: 3, gq: 1 }), `${def.name} +1`);
  assert.equal(itemDisplayName(def, { uid: 'u4', def: def.id, q: 3, gq: 4 }), `${def.name} +4`);
  assert.equal(itemDisplayName(def, { uid: 'u10', def: def.id, q: 3, gq: 10 }), `${def.name} +10`);
  assert.equal(describeItem(def, { uid: 'u4', def: def.id, q: 3, gq: 4 }).name[0].text, `${def.name} +4`);
});

test('Server handleVanLoc exchangeSuite đổi cả bộ 10 món atomic (gộp Lệnh riêng + Trang Bị Lệnh)', () => {
  const notices: string[] = [];
  const w = makeWorld(notices);
  const bag: Bag = Array(BAG_SIZE).fill(null);
  const specTokens = createItem(ITEMS[DANGLONG_LENH_ID], 'dl-lenh');
  specTokens.qty = 3;
  bag[0] = specTokens;
  const uniTokens = createItem(ITEMS[TRANGBI_LENH_ID], 'tb-lenh');
  uniTokens.qty = 10;
  bag[1] = uniTokens;

  const suite = goldTierSuites('danglong', 'wudu')[0];
  const sim = makePlayer('p-suite', bag, 0);

  // Đủ 3 Đằng Long Lệnh + 10 Trang Bị Lệnh -> trừ 3 Đằng Long Lệnh trước và 7 Trang Bị Lệnh, nhận đủ 10 món
  assert.equal(handleVanLoc(w, sim, { op: 'exchangeSuite', suite: suite.suite, tier: 'danglong' }), true, notices.join(' | '));
  assert.equal(bag.some(it => it?.def === DANGLONG_LENH_ID), false);
  assert.equal(bag.find(it => it?.def === TRANGBI_LENH_ID)?.qty, 3);
  for (const piece of suite.pieces) {
    assert.ok(bag.some(it => it?.def === piece.id), `Thiếu món ${piece.id} sau khi Nhận cả bộ`);
  }

  // Thiếu lệnh (chỉ còn 3 < 10) -> từ chối
  assert.equal(handleVanLoc(w, sim, { op: 'exchangeSuite', suite: suite.suite, tier: 'danglong' }), false);
  assert.equal(bag.find(it => it?.def === TRANGBI_LENH_ID)?.qty, 3);

  // Đầy túi (cấp thêm 10 lệnh nhưng lấp đầy túi) -> từ chối không trừ lệnh
  const tbLenh = bag.find(it => it?.def === TRANGBI_LENH_ID)!;
  tbLenh.qty = 10;
  for (let i = 0; i < BAG_SIZE; i++) {
    if (!bag[i]) bag[i] = createItem(ITEMS[TRANGBI_THACH_ID], `fill-${i}`);
  }
  assert.equal(handleVanLoc(w, sim, { op: 'exchangeSuite', suite: suite.suite, tier: 'danglong' }), false);
  assert.equal(tbLenh.qty, 10);
});
