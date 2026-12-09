import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  BAG_PAGE_SIZE, BAG_SIZE, CANKHON_RING_ID, ITEMS, MAX_BAG_POTIONS, QUALITY, TOKEN, TOKEN_ITEM, TOKEN_ITEM_ID,
  TOWN_PORTAL_ID, bagPotionCount, isoDistance, itemQty, sellPrice,
  type Item,
} from '@vltk/shared';
import { db } from '../apps/server/src/account/db.js';
import { arrangeVisibleBots, useToken } from '../apps/server/src/world/token.js';
import type { Sim } from '../apps/server/src/world/entity.js';
import type { World } from '../apps/server/src/world/World.js';

function makeSim(bagEntries: [number, Item][] = []): { sim: Sim; notices: string[]; world: World } {
  const bag: (Item | null)[] = Array(BAG_SIZE).fill(null);
  bag[0] = { uid: 'u-token', def: TOKEN_ITEM_ID };
  for (const [idx, it] of bagEntries) bag[idx] = it;
  const notices: string[] = [];
  const sim = {
    id: 'sess-1',
    charId: 'char-1',
    kind: 'player',
    dead: false,
    money: 0,
    bag,
    equip: { weapon: { uid: 'eq-w', def: 'melee-0-1' } },
    progress: { prog: { level: 150, exp: 0 } },
    a: { faction: 'shaolin', gender: 'male', stallTitle: '' },
    skills: new Map(),
  } as unknown as Sim;
  const world = {
    hooks: {
      notify: (_s: Sim, text: string) => { notices.push(text); },
      log: () => {},
      skills: () => {},
      progress: () => {},
    },
  } as unknown as World;
  return { sim, notices, world };
}

test('horse150 gives one random horse from Bôn Tiêu, Phiên Vũ, Dương Sa', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const { sim, notices, world } = makeSim();
    const changed = useToken(world, sim, 'horse150');
    assert.equal(changed, true);
    const horse = sim.bag!.find((it, idx) => idx > 0 && it !== null);
    assert.ok(horse, 'horse item should be added to bag');
    assert.ok((TOKEN.horsePool as readonly string[]).includes(horse.def), `unexpected horse ${horse.def}`);
    seen.add(horse.def);
    assert.match(notices[0] ?? '', new RegExp(`Nhận được ngựa ${ITEMS[horse.def]?.name}`));
  }
  assert.ok(seen.size >= 2, 'random horse pool should pick multiple horses across runs');
});

test('horse150 fails cleanly when bag has no 2x3 room', () => {
  const fillers: [number, Item][] = [];
  for (let i = 1; i < BAG_SIZE; i++) fillers.push([i, { uid: `fill-${i}`, def: 'potion-0-1', qty: 1 }]);
  const { sim, notices, world } = makeSim(fillers);
  assert.equal(useToken(world, sim, 'horse150'), false);
  assert.equal(notices[0], 'Hành trang không đủ chỗ.');
});

test('potionMax fills Ngũ Hoa Ngọc Lộ Hoàn up to MAX_BAG_POTIONS (60)', () => {
  const { sim, notices, world } = makeSim();
  assert.equal(useToken(world, sim, 'potionMax'), true);
  assert.equal(bagPotionCount(sim.bag!), MAX_BAG_POTIONS);
  const totalDual = sim.bag!.reduce((sum, it) => sum + (it?.def === TOKEN.potionId ? itemQty(it) : 0), 0);
  assert.equal(totalDual, 60);
  assert.equal(notices[0], `Nhận được 60 × ${ITEMS[TOKEN.potionId]?.name}.`);

  // Already at max -> refuses
  assert.equal(useToken(world, sim, 'potionMax'), false);
  assert.equal(notices[1], `Hành trang đã đạt tối đa ${MAX_BAG_POTIONS} bình thuốc.`);
});

test('potionMax only tops up remaining room up to 60 when other potions exist', () => {
  const { sim, notices, world } = makeSim([[1, { uid: 'p1', def: 'potion-0-5', qty: 25 }]]);
  assert.equal(useToken(world, sim, 'potionMax'), true);
  assert.equal(bagPotionCount(sim.bag!), 60);
  const added = sim.bag!.reduce((sum, it) => sum + (it?.def === TOKEN.potionId ? itemQty(it) : 0), 0);
  assert.equal(added, 35);
  assert.equal(notices[0], `Nhận được 35 × ${ITEMS[TOKEN.potionId]?.name}.`);
});

test('TOKEN_ITEM is named Lệnh bài tân thủ while tk-token keeps Lệnh Bài Chiến Trường', () => {
  assert.equal(TOKEN_ITEM.name, 'Lệnh bài tân thủ');
  assert.equal(ITEMS[TOKEN_ITEM_ID]?.name, 'Lệnh bài tân thủ');
  assert.equal(ITEMS['tk-token']?.name, 'Lệnh Bài Chiến Trường');
});

test('sellAllEquip sells all equipment across bag pages in one call and keeps non-equipment & worn gear', () => {
  const goldDef = Object.values(ITEMS).find(d => d.gold && d.kind === 'armor');
  assert.ok(goldDef, 'expected a gold armor def');
  const maskDef = Object.values(ITEMS).find(d => d.kind === 'mask');
  assert.ok(maskDef, 'expected a mask def');

  const equipEntries: [number, Item][] = [
    [1, { uid: 'eq-white', def: 'armor-0-1' }],
    [2, { uid: 'eq-blue', def: 'melee-0-2', q: QUALITY.magic, stallPrice: { price: 5000, currency: 'money' } }],
    [3, { uid: 'eq-gold', def: goldDef.id, q: QUALITY.gold }],
    [4, { uid: 'eq-horse', def: 'horse-60' }],
    [5, { uid: 'eq-mask', def: maskDef.id }],
    [BAG_PAGE_SIZE + 5, { uid: 'eq-ring', def: CANKHON_RING_ID, q: QUALITY.gold }],
  ];
  const keepEntries: [number, Item][] = [
    [10, { uid: 'k-portal', def: TOWN_PORTAL_ID }],
    [11, { uid: 'k-potion', def: TOKEN.potionId, qty: 10 }],
    [12, { uid: 'k-book', def: 'book-learn-90' }],
    [13, { uid: 'k-tktoken', def: 'tk-token', qty: 2 }],
  ];

  const { sim, notices, world } = makeSim([...equipEntries, ...keepEntries]);
  const expectedGain = equipEntries.reduce((sum, [, it]) => sum + sellPrice(ITEMS[it.def]), 0);

  const changed = useToken(world, sim, 'sellAllEquip');
  assert.equal(changed, true);
  assert.equal(sim.money, expectedGain);
  assert.equal(notices.length, 1);
  assert.match(notices[0] ?? '', new RegExp(`^Bán ${equipEntries.length} món đồ:`));

  for (const [idx] of equipEntries) assert.equal(sim.bag![idx], null);
  assert.equal(sim.bag![0]?.def, TOKEN_ITEM_ID);
  for (const [idx, it] of keepEntries) assert.equal(sim.bag![idx]?.uid, it.uid);
  assert.equal(sim.equip?.weapon?.uid, 'eq-w');
});

test('sellAllEquip handles empty equipment bag, >30 items in 1 call, and blocks while stalling', () => {
  const { sim, notices, world } = makeSim([[1, { uid: 'k-potion', def: TOKEN.potionId, qty: 5 }]]);
  assert.equal(useToken(world, sim, 'sellAllEquip'), false);
  assert.equal(notices[0], 'Không có trang bị nào trong hành trang để bán.');

  // >30 items sold in a single TokenOp call (safe under 30 msg/s rate limit)
  const many: [number, Item][] = [];
  for (let i = 1; i <= 35; i++) many.push([i, { uid: `m-${i}`, def: 'armor-0-1' }]);
  const batch = makeSim(many);
  assert.equal(useToken(batch.world, batch.sim, 'sellAllEquip'), true);
  assert.equal(batch.notices.length, 1);
  assert.match(batch.notices[0] ?? '', /^Bán 35 món đồ:/);

  // Refuses while stalling
  const stalling = makeSim([[1, { uid: 'eq-1', def: 'armor-0-1' }]]);
  stalling.sim.a.stallTitle = 'Đang bán';
  assert.equal(useToken(stalling.world, stalling.sim, 'sellAllEquip'), false);
  assert.equal(stalling.notices[0], 'Hãy ngưng bày bán trước khi bán trang bị.');
  assert.ok(stalling.sim.bag![1]);
});

test('sellAllEquipAndTk clears Vân Lộc/Huyền Viên equipment and Tống Kim items while keeping essentials', () => {
  const vanloc = Object.values(ITEMS).find(d => d.gold?.tier === 'vanloc');
  const huyenvien = Object.values(ITEMS).find(d => d.gold?.tier === 'huyenvien');
  assert.ok(vanloc && huyenvien);

  const sellEntries: [number, Item][] = [
    [1, { uid: 'vl-1', def: vanloc.id, q: QUALITY.gold }],
    [2, { uid: 'hv-1', def: huyenvien.id, q: QUALITY.gold }],
    [3, { uid: 'tk-1', def: 'tk-token', qty: 3 }],
    [4, { uid: 'tk-2', def: 'tk-wardrum', qty: 2 }],
    [5, { uid: 'tk-3', def: 'tk-zaohua-b', qty: 5 }],
  ];
  const keepEntries: [number, Item][] = [
    [10, { uid: 'k-portal', def: TOWN_PORTAL_ID }],
    [11, { uid: 'k-potion', def: TOKEN.potionId, qty: 10 }],
    [12, { uid: 'k-book', def: 'book-learn-90' }],
  ];

  const { sim, notices, world } = makeSim([...sellEntries, ...keepEntries]);
  const changed = useToken(world, sim, 'sellAllEquipAndTk');
  assert.equal(changed, true);
  assert.equal(notices.length, 1);
  assert.match(notices[0] ?? '', /^Bán 5 món đồ:/);
  for (const [idx] of sellEntries) assert.equal(sim.bag![idx], null);
  assert.equal(sim.bag![0]?.def, TOKEN_ITEM_ID);
  for (const [idx, it] of keepEntries) assert.equal(sim.bag![idx]?.uid, it.uid);
  assert.equal(sim.equip?.weapon?.uid, 'eq-w');
});

test('TokenWindow does not rely on native window.confirm() which fails silently in Tauri WKWebView', () => {
  const src = fs.readFileSync(path.resolve('apps/client/src/ui/windows/token.ts'), 'utf8');
  assert.equal(/\bconfirm\s*\(/.test(src), false);
  assert.ok(src.includes("itemBtn('arrangeBots'"), 'TokenWindow phải có nút Sắp xếp bot');
  assert.ok(src.includes("itemBtn('vanloc'"), 'TokenWindow phải có nút Mở tiệm rèn Hoàng Kim');
});

test('arrangeVisibleBots: xếp gọn bot trong tầm nhìn, không đè nhau & tránh xa portal', () => {
  const origGet = db.getCharacter.bind(db);
  const origUpdate = db.updateCharacter.bind(db);
  const botIds = new Set(['bot-1', 'bot-2', 'bot-3', 'bot-far']);
  const dbUpdates: { id: string; x: number; y: number }[] = [];
  (db as any).getCharacter = (id: string) => (botIds.has(id) ? { id, bot: true } : undefined);
  (db as any).updateCharacter = (id: string, patch: { x?: number; y?: number }) => {
    if (patch.x !== undefined && patch.y !== undefined) dbUpdates.push({ id, x: patch.x, y: patch.y });
  };

  try {
    const notices: string[] = [];
    const portal = { x: 5200, y: 5000, radius: 96, toMap: 78, toX: 1000, toY: 1000 };
    const mkPlayer = (id: string, charId: string, x: number, y: number) => ({
      id,
      charId,
      kind: 'player',
      dead: false,
      bag: Array(BAG_SIZE).fill(null),
      progress: { prog: { level: 150, exp: 0 } },
      path: [{ x: 1, y: 1 }],
      a: { x, y, faction: 'shaolin', gender: 'male', stallTitle: '' },
    }) as unknown as Sim;

    const owner = mkPlayer('s-owner', 'owner-1', 5000, 5000);
    owner.bag![0] = { uid: 'u-tk', def: TOKEN_ITEM_ID };
    const b1 = mkPlayer('s-b1', 'bot-1', 5000, 5000);
    const b2 = mkPlayer('s-b2', 'bot-2', 5005, 5002);
    const b3 = mkPlayer('s-b3', 'bot-3', 5010, 5005);
    const bFar = mkPlayer('s-far', 'bot-far', 9500, 9500);
    const otherPlayer = mkPlayer('s-p', 'player-2', 5000, 5000);

    const sims = new Map<string, Sim>([
      [owner.id, owner],
      [b1.id, b1],
      [b2.id, b2],
      [b3.id, b3],
      [bFar.id, bFar],
      [otherPlayer.id, otherPlayer],
    ]);
    const world = {
      sims,
      grid: null,
      meta: { id: 53, portals: [portal] },
      hooks: {
        notify: (_s: Sim, text: string) => { notices.push(text); },
        log: () => {},
        skills: () => {},
        progress: () => {},
      },
    } as unknown as World;

    const changed = useToken(world, owner, 'arrangeBots');
    assert.equal(changed, false);
    assert.equal(dbUpdates.length, 3, 'Chỉ sắp xếp 3 bot trong tầm nhìn');
    assert.equal(bFar.a.x, 9500, 'Bot ngoài tầm nhìn không bị di chuyển');
    assert.equal(otherPlayer.a.x, 5000, 'Người chơi thường không bị di chuyển');

    const bots = [b1, b2, b3];
    for (let i = 0; i < bots.length; i++) {
      assert.equal(bots[i].path.length, 0);
      assert.ok(isoDistance(bots[i].a.x, bots[i].a.y, owner.a.x, owner.a.y) >= 96, 'Bot không đè lên người chơi');
      assert.ok(isoDistance(bots[i].a.x, bots[i].a.y, portal.x, portal.y) > Math.max(portal.radius, 64) + 260, 'Bot phải tránh xa portal');
      for (let j = i + 1; j < bots.length; j++) {
        assert.ok(isoDistance(bots[i].a.x, bots[i].a.y, bots[j].a.x, bots[j].a.y) >= 96, 'Các bot không được đứng đè lên nhau');
      }
    }
    assert.match(notices[0] ?? '', /Đã sắp xếp lại 3\/3 bot/);
  } finally {
    (db as any).getCharacter = origGet;
    (db as any).updateCharacter = origUpdate;
  }
});
