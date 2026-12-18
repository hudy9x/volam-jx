import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  ALL_GOLD_TIER_MATERIALS,
  BAG_SIZE,
  GOLD_TIER_CONFIG,
  GOLDEN_BOSS_SPECIAL_ITEMS,
  HUYENVIEN_CRAFT,
  HUYENVIEN_GOLD,
  HUYENVIEN_LENH_ID,
  HUYENVIEN_THACH_ID,
  ITEMS,
  KIMO_CRAFT,
  KIMO_GOLD,
  KIMO_LENH_ID,
  KIMO_THACH_ID,
  SHOP_ITEMS,
  TOKEN,
  TOKEN_ITEM_ID,
  VANLOC_LENH_ID,
  createItem,
  factionSuites,
  goldTierSuites,
  suiteSizeOf,
  type Bag,
} from '../packages/shared/src/index.ts';
import { World } from '../apps/server/src/world/World.ts';
import type { Sim } from '../apps/server/src/world/entity.ts';
import { handleVanLoc } from '../apps/server/src/world/vanloc.ts';
import { useToken } from '../apps/server/src/world/token.ts';
import { JX_ASSOC, JX_PARTS, JX_SHEETS } from '../apps/client/src/art/jx/data.gen.ts';
import { VUHON_ASSOC, VUHON_PARTS, VUHON_SHEETS } from '../apps/client/src/art/jx/vuhon.gen.ts';
import { KIMO_ASSOC, KIMO_PARTS, KIMO_SHEETS } from '../apps/client/src/art/jx/kimo.gen.ts';

test('HUYENVIEN_GOLD và KIMO_GOLD: đủ 270 món / 27 bộ / 12 phái (0 Tiêu Dao, 2 Hoa Sơn, 2 Vũ Hồn) và needToActive = [4, 7]', () => {
  for (const [tier, items] of [
    ['huyenvien', HUYENVIEN_GOLD],
    ['kimo', KIMO_GOLD],
  ] as const) {
    assert.equal(items.length, 270, `${tier} phải có 270 món`);
    const suites = goldTierSuites(tier);
    assert.equal(suites.length, 27, `${tier} phải có 27 bộ`);
    for (const s of suites) {
      assert.equal(s.pieces.length, 10);
      assert.equal(suiteSizeOf(s.suite), 10);
      for (const p of s.pieces) {
        assert.ok(ITEMS[p.id], `Thiếu ${p.id} trong ITEMS`);
        assert.equal(p.gold?.tier, tier);
        assert.deepEqual(p.gold?.needToActive, [4, 7], `${p.id} phải có needToActive [4, 7]`);
      }
    }
    assert.equal(goldTierSuites(tier, 'xiaoyao').length, 0);
    assert.equal(goldTierSuites(tier, 'huashan').length, 2);
    assert.equal(goldTierSuites(tier, 'vuhontang').length, 2);
  }
});

test('Toàn bộ icon .webp của Huyền Viên, Kim Ô và 4 nguyên liệu đều tồn tại trên đĩa', () => {
  const checked = new Set<string>();
  for (const def of [...HUYENVIEN_GOLD, ...KIMO_GOLD, ...ALL_GOLD_TIER_MATERIALS]) {
    if (checked.has(def.icon)) continue;
    checked.add(def.icon);
    const p = path.resolve('apps/client/public/assets', `${def.icon}.webp`);
    assert.equal(fs.existsSync(p), true, `Thiếu file icon ${p}`);
  }
});

test('Nguyên liệu Huyền Viên & Kim Ô có maxStack 500 nhưng không còn bán ở Quân Nhu Quan hay rơi trong GOLDEN_BOSS_SPECIAL_ITEMS', () => {
  for (const mat of ALL_GOLD_TIER_MATERIALS) {
    assert.equal(mat.maxStack, 500, `${mat.id} phải xếp chồng tối đa 500`);
  }
  for (const id of [HUYENVIEN_LENH_ID, HUYENVIEN_THACH_ID, KIMO_LENH_ID, KIMO_THACH_ID]) {
    assert.equal(SHOP_ITEMS.tongkim.some(it => it.id === id), false, `${id} không còn bán ở Quân Nhu Quan`);
    assert.equal(GOLDEN_BOSS_SPECIAL_ITEMS.includes(id), false, `${id} không còn nằm trong GOLDEN_BOSS_SPECIAL_ITEMS`);
  }
});

test('Server handleVanLoc hỗ trợ ghép Lệnh, đổi trang bị và trùng luyện cho cả Huyền Viên và Kim Ô', () => {
  for (const [tier, lenhId, thachId, craft] of [
    ['huyenvien', HUYENVIEN_LENH_ID, HUYENVIEN_THACH_ID, HUYENVIEN_CRAFT],
    ['kimo', KIMO_LENH_ID, KIMO_THACH_ID, KIMO_CRAFT],
  ] as const) {
    const notices: string[] = [];
    const w = {
      meta: { id: 999999 },
      rules: { safe: true },
      hooks: {
        notify: (_s: Sim, msg: string) => notices.push(msg),
        log: () => {},
      },
    } as unknown as World;
    const bag: Bag = Array(BAG_SIZE).fill(null);
    const stones = createItem(ITEMS[thachId], 'st-1');
    stones.qty = 15;
    bag[0] = stones;
    // Thêm 1 Vân Lộc Lệnh để kiểm chứng không thể dùng Lệnh khác bậc để đổi
    bag[1] = createItem(ITEMS[VANLOC_LENH_ID], 'vl-wrong');

    const startMoney = 1_000_000;
    const sim = {
      id: `p-${tier}`,
      kind: 'player',
      dead: false,
      a: { x: 100, y: 100, stallTitle: '' },
      bag,
      money: startMoney,
      stats: { luck: 10 },
    } as unknown as Sim;

    const targetId = goldTierSuites(tier, 'shaolin')[0].pieces[0].id;
    // Chưa có Lệnh đúng bậc -> từ chối dù có Vân Lộc Lệnh
    assert.equal(handleVanLoc(w, sim, { op: 'exchange', itemId: targetId, tier }), false);

    // 1. Ghép 10 Thạch + craftMoney -> 1 Lệnh đúng bậc
    assert.equal(handleVanLoc(w, sim, { op: 'craftToken', tier }), true, notices.join(' | '));
    assert.equal(sim.money, startMoney - craft.craftMoney);
    assert.equal(bag[0]?.qty, 5);
    assert.equal(bag.some(it => it?.def === lenhId), true);

    // 2. Đổi 1 Lệnh -> 1 món đúng bậc
    assert.equal(handleVanLoc(w, sim, { op: 'exchange', itemId: targetId, tier }), true);
    assert.equal(bag.some(it => it?.def === lenhId), false);
    const pieceIdx = bag.findIndex(it => it?.def === targetId);
    assert.ok(pieceIdx >= 0);

    // 3. Trùng luyện sai tier -> từ chối
    const otherTier = tier === 'huyenvien' ? 'kimo' : 'huyenvien';
    assert.equal(handleVanLoc(w, sim, { op: 'reforge', bagIndex: pieceIdx, tier: otherTier }), false);

    // 4. Trùng luyện đúng tier (3 Thạch + reforgeMoney) -> giữ uid, trừ đá & tiền
    bag[pieceIdx]!.gq = 5;
    const oldUid = bag[pieceIdx]!.uid;
    assert.equal(handleVanLoc(w, sim, { op: 'reforge', bagIndex: pieceIdx, tier }), true);
    assert.equal(bag[pieceIdx]!.uid, oldUid);
    assert.equal(bag[0]?.qty, 2);
    assert.equal(sim.money, startMoney - craft.craftMoney - craft.reforgeMoney);

    // 5. Thiếu đá (còn 2 < 3) -> từ chối
    bag[pieceIdx]!.gq = 5;
    assert.equal(handleVanLoc(w, sim, { op: 'reforge', bagIndex: pieceIdx, tier }), false);
    assert.ok(notices.some(n => n.includes('Cần 3 Trang Bị Thạch')));
  }
});

test('useToken huyenvienMaterials & kimoMaterials và factionSuites lọc đúng tier', () => {
  const notices: string[] = [];
  const w = {
    meta: { id: 999999 },
    rules: { safe: true },
    hooks: {
      notify: (_s: Sim, msg: string) => notices.push(msg),
      log: () => {},
    },
  } as unknown as World;
  const bag: Bag = Array(BAG_SIZE).fill(null);
  bag[0] = { uid: 'tok-1', def: TOKEN_ITEM_ID };
  const sim = {
    id: 'p-tok',
    kind: 'player',
    dead: false,
    progress: { prog: { level: 100 } },
    a: { x: 100, y: 100, stallTitle: '' },
    bag,
    money: 0,
    stats: { luck: 5 },
  } as unknown as Sim;

  assert.equal(useToken(w, sim, 'huyenvienMaterials'), true);
  assert.equal(TOKEN.huyenvienLenhQty, 100);
  assert.equal(TOKEN.huyenvienThachQty, 100);
  assert.equal(TOKEN.kimoLenhQty, 100);
  assert.equal(TOKEN.kimoThachQty, 100);
  assert.equal(bag.find(it => it?.def === HUYENVIEN_LENH_ID)?.qty, 100);
  assert.equal(bag.find(it => it?.def === HUYENVIEN_THACH_ID)?.qty, 100);

  assert.equal(useToken(w, sim, 'kimoMaterials'), true);
  assert.equal(bag.find(it => it?.def === KIMO_LENH_ID)?.qty, 100);
  assert.equal(bag.find(it => it?.def === KIMO_THACH_ID)?.qty, 100);

  const hkmpOnly = factionSuites('shaolin', 'male', false);
  assert.equal(hkmpOnly.some(s => s.pieces[0]?.gold?.tier), false);
  const allShaolin = factionSuites('shaolin', 'male', true);
  assert.equal(allShaolin.filter(s => s.pieces[0]?.gold?.tier === 'huyenvien').length, 3);
  assert.equal(allShaolin.filter(s => s.pieces[0]?.gold?.tier === 'kimo').length, 3);
});

test('Ngoại hình mặc (mũ, áo, vũ khí) của Huyền Viên & Kim Ô đều có sprite hợp lệ trên đĩa', () => {
  for (const key of Object.keys(KIMO_SHEETS)) {
    const p = path.resolve('apps/client/public/assets', `${key}.webp`);
    assert.equal(fs.existsSync(p), true, `Thiếu spritesheet ${p}`);
  }

  const hasSheet = (key: string | undefined) => !!(key && (JX_SHEETS[key] || VUHON_SHEETS[key] || KIMO_SHEETS[key]));
  const partMap = (sx: 'm' | 'f', part: number, row: number) =>
    JX_PARTS[sx][part]?.[row] ?? VUHON_PARTS[sx][part]?.[row] ?? KIMO_PARTS[sx][part]?.[row];
  const assocOf = (sx: 'm' | 'f', w: number) =>
    JX_ASSOC[sx][w] ?? VUHON_ASSOC[sx][w] ?? KIMO_ASSOC[sx][w];

  for (const [tier, items] of [['huyenvien', HUYENVIEN_GOLD], ['kimo', KIMO_GOLD]] as const) {
    const helms = [...new Set(items.filter(i => i.kind === 'helm' && i.look !== undefined).map(i => i.look!))];
    const armors = [...new Set(items.filter(i => i.kind === 'armor' && i.look !== undefined).map(i => i.look!))];
    const weapons = [...new Set(items.filter(i => (i.kind === 'melee' || i.kind === 'range') && i.look !== undefined).map(i => i.look!))];

    for (const sx of ['m', 'f'] as const) {
      for (const h of helms) {
        const head = partMap(sx, 0, h);
        assert.ok(head && Object.values(head).some(hasSheet), `${tier} ${sx} thiếu sprite mũ ${h}`);
      }
      for (const a of armors) {
        const body = partMap(sx, 5, a);
        assert.ok(body && Object.values(body).some(hasSheet), `${tier} ${sx} thiếu sprite áo ${a}`);
      }
      for (const w of weapons) {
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
