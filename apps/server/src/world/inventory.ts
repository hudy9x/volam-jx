import { moneyText } from '@vltk/shared';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  BAG_SIZE, BUY_MAX, FACTIONS, FORGEABLE_ITEMS, HORSES, ITEMS, MAGIC_SLOTS, MAPS, MAX_BAG_POTIONS, SERIES_KEYS, SMITH_KINDS, STALL_SIZE, STASH_SIZE, SUITES, TOKEN_ITEM_ID, combatRulesAt, isPldBoatMap, isTayTuyMap, isTkBattleMap, nearestTown, KIND_SLOTS, MAX_MONEY, QUALITY, SHOP_OF,
  addToBag, bagPotionCount, bagValid, botGreenLines, createGold, createItem, equipError, factionSuites, findPlace, fitsAt, forgeError, forgePrice, forgedMagic, fortuneRequirement,
  getExpElixirMultiplier, goldTierSuites, isStackablePotion, itemDef, itemQty, lookOf, maxStackOf, moveOrSwapInGrid, overlappingAt, packBag, pruneLuckBuffs, restoreItem, roomFor, sellPrice, seriesPlan, sexOf,
  sortGridPage, splitStackInGrid, starterEquipment, usableItem, weaponTypeOf,
  type Bag, type EquipSlot, type Equipment, type ForgeLines, type GoldTier, type Item, type ItemDef, type Outfit,
} from '@vltk/shared';
import type { Sim } from './entity.js';
import { updateSpeed } from './systems/movement.js';
import { drinkPotion } from './systems/potions.js';
import { refreshStats, useBook, viewerOf } from './progress.js';
import { throwItem } from './systems/drops.js';
import { db } from '../account/db.js';
import { tongKim } from './tongkim.js';
import type { World } from './World.js';
import { MAPS_DIR, devTools } from '../env.js';

// Hành trang / trang bị / tiền túi: server-authoritative; MapRoom sends the owner the new inventory after each change.
// Item data, concrete items, wearing rules, potions, shops and prices: packages/shared/src/items/.

/** Id of a new piece. */
export const newItemUid = () => randomBytes(9).toString('base64url');

/** Make a new piece of table row `defId` (white, base values rolled). */
export function makeItem(defId: string): Item | null {
  const def = ITEMS[defId];
  return def ? createItem(def, newItemUid()) : null;
}

/** Wear the item in bag slot `index`; whatever was worn there goes back into that bag slot. */
export function equipItem(w: World, sim: Sim, index: number, wanted?: string): boolean {
  if (sim.a.stallTitle) return false;
  const item = sim.bag?.[index];
  const def = itemDef(item);
  if (!item || !def || sim.dead) return false;
  const slots = KIND_SLOTS[def.kind];
  if (!slots.length) return false;
  const err = equipError(def, viewerOf(sim));
  if (err) { w.hooks.notify(sim, err); return false; }
  const slot = slots.includes(wanted as EquipSlot) ? wanted as EquipSlot : slots.find(s => !sim.equip![s]) ?? slots[0];
  // What was worn goes back where the new piece was, or wherever it fits in the grid.
  const old = sim.equip![slot];
  const bag = sim.bag!;
  bag[index] = null;
  if (old) {
    const at = fitsAt(bag, itemDef(old), index) ? index : findPlace(bag, itemDef(old));
    if (at < 0) { bag[index] = item; w.hooks.notify(sim, 'Hành trang không đủ chỗ cho món đang mặc.'); return false; }
    bag[at] = old;
  }
  delete item.stallPrice;
  sim.equip![slot] = item;
  applyEquipment(sim);
  return true;
}

/** Take off a worn item into the first free bag slot. */
export function unequipItem(w: World, sim: Sim, slot: string): boolean {
  if (sim.a.stallTitle) return false;
  const item = sim.equip?.[slot as EquipSlot];
  if (!item || sim.dead) return false;
  if (!addToBag(sim.bag!, item)) { w.hooks.notify(sim, 'Hành trang không đủ chỗ.'); return false; }
  delete sim.equip![slot as EquipSlot];
  applyEquipment(sim);
  return true;
}

/**
 * Dev: chuyển trang bị từ Hành trang của GM sang mặc cho nhân vật khác / bot (bỏ qua điều kiện tiềm năng
 * `requirestr`/`requiredex`, giữ nguyên giới tính/môn phái/ngũ hành/cấp/tài phú). Nếu ô mục tiêu đang có đồ,
 * món cũ được tráo về Hành trang của GM. Không ảnh hưởng chỉ số GM ngoài việc mất/tráo món trong túi.
 */
export function devEquipFromGmBag(w: World, gm: Sim, target: Sim, bagIndex: number, wanted?: string): boolean {
  if (gm === target || !gm.bag || !target.equip || !target.progress || gm.a.stallTitle) return false;
  const item = gm.bag[bagIndex];
  const def = itemDef(item);
  if (!item || !def || gm.dead || target.dead) return false;
  const slots = KIND_SLOTS[def.kind];
  if (!slots.length) {
    w.hooks.notify(gm, `${def.name} không phải trang bị.`);
    return false;
  }
  const err = equipError(def, viewerOf(target), { ignorePotentials: true });
  if (err) {
    w.hooks.notify(gm, `${target.a.name}: ${err}`);
    return false;
  }
  const slot = slots.includes(wanted as EquipSlot) ? wanted as EquipSlot : slots.find(s => !target.equip![s]) ?? slots[0];
  const old = target.equip[slot];
  const gmBag = gm.bag;
  gmBag[bagIndex] = null;
  if (old) {
    const oldDef = itemDef(old);
    const at = fitsAt(gmBag, oldDef, bagIndex) ? bagIndex : findPlace(gmBag, oldDef);
    if (at < 0) {
      gmBag[bagIndex] = item;
      w.hooks.notify(gm, 'Hành trang của bạn không đủ chỗ để nhận lại trang bị cũ.');
      return false;
    }
    delete old.stallPrice;
    gmBag[at] = old;
  }
  delete item.stallPrice;
  target.equip[slot] = item;
  applyEquipment(target);
  return true;
}

/**
 * Dev: tháo trang bị từ nhân vật khác / bot về Hành trang của GM (hỗ trợ chỉ định ô đích `to` hoặc trang `page`).
 */
export function devUnequipToGmBag(w: World, gm: Sim, target: Sim, slot: string, to?: number, page?: number): boolean {
  if (gm === target || !gm.bag || !target.equip || !target.progress || gm.a.stallTitle) return false;
  const item = target.equip[slot as EquipSlot];
  const def = itemDef(item);
  if (!item || !def || gm.dead || target.dead) return false;
  const gmBag = gm.bag;
  let dest = -1;
  if (typeof to === 'number' && Number.isInteger(to) && to >= 0 && to < BAG_SIZE && fitsAt(gmBag, def, to)) {
    dest = to;
  } else if (typeof page === 'number' && Number.isInteger(page) && page >= 0) {
    dest = findPlace(gmBag, def, -1, page, BAG_SIZE);
  }
  if (dest < 0) dest = findPlace(gmBag, def, -1, 0, BAG_SIZE);
  if (dest < 0) {
    w.hooks.notify(gm, 'Hành trang của bạn không đủ chỗ.');
    return false;
  }
  delete target.equip[slot as EquipSlot];
  delete item.stallPrice;
  gmBag[dest] = item;
  applyEquipment(target);
  return true;
}

const reqLevelOf = (d: ItemDef): number => d.req.find(r => r[0] === 'requirelevel')?.[1] ?? 0;

/**
 * Dev: đổi toàn bộ trang bị (10 ô MAGIC_SLOTS) của bot / người chơi khác sang Đồ xanh (mapping theo vũ khí),
 * Hoàng Kim môn phái hoặc bậc Hoàng Kim (Vân Lộc → Tinh Sương); xóa trang bị cũ trên các ô đó và giữ nguyên túi GM.
 */
export function devReplaceEquipmentPreset(
  w: World,
  gm: Sim,
  target: Sim,
  preset: 'green' | 'hkmp' | GoldTier,
  suite?: number,
  weaponId?: string,
): boolean {
  if (gm === target || !target.equip || !target.progress || gm.dead || target.dead) return false;
  const faction = target.a.faction;
  const f = FACTIONS[faction];
  if (!faction || !f) {
    w.hooks.notify(gm, `${target.a.name} chưa gia nhập môn phái.`);
    return false;
  }
  const gender = target.a.gender === 'female' ? 'female' : 'male';
  const sx = sexOf(gender);
  const level = target.progress.prog.level;
  const element = SERIES_KEYS.indexOf(f.element);
  const plan = seriesPlan(element, element);
  const outfit = starterEquipment(faction, gender);

  const makeGreenSlot = (slot: EquipSlot, explicitDef?: ItemDef): Item | null => {
    let def = explicitDef;
    if (!def) {
      const base = ITEMS[outfit[slot] ?? ''];
      const baseOk = FORGEABLE_ITEMS.filter(d =>
        KIND_SLOTS[d.kind]?.includes(slot)
        && !equipError(d, { faction, gender, series: f.element, level }, { ignorePotentials: true }),
      );
      const typed = slot !== 'weapon' && base
        ? baseOk.filter(d => d.kind === base.kind && d.type === base.type)
        : baseOk;
      const candidates = typed.length ? typed : baseOk;
      def = candidates.sort((a, b) => reqLevelOf(b) - reqLevelOf(a) || b.level - a.level)[0];
    }
    if (!def) return null;
    const item = makeItem(def.id);
    if (!item) return null;
    item.series = plan.series[slot] ?? element;
    item.magic = forgedMagic(botGreenLines(def, item.series));
    item.q = QUALITY.magic;
    return item;
  };

  const nextSlots: Partial<Record<EquipSlot, Item>> = {};
  const assignGoldPieces = (pieces: ItemDef[]) => {
    for (const def of pieces) {
      const slots = KIND_SLOTS[def.kind];
      if (!slots?.length) continue;
      const slot = slots.find(s => !nextSlots[s]) ?? slots[0];
      nextSlots[slot] = createGold(def, newItemUid(), 5);
    }
  };

  if (preset === 'green') {
    const wDef = weaponId ? ITEMS[weaponId] : undefined;
    if (wDef && KIND_SLOTS[wDef.kind]?.includes('weapon')) {
      const err = equipError(wDef, viewerOf(target), { ignorePotentials: true });
      if (err) {
        w.hooks.notify(gm, `${target.a.name}: ${err}`);
        return false;
      }
      const wItem = makeGreenSlot('weapon', wDef);
      if (wItem) nextSlots.weapon = wItem;
    }
    for (const slot of MAGIC_SLOTS) {
      if (nextSlots[slot]) continue;
      const it = makeGreenSlot(slot);
      if (it) nextSlots[slot] = it;
    }
  } else if (preset === 'hkmp') {
    const suites = factionSuites(faction, gender, false);
    const chosen = (suite !== undefined ? suites.find(s => s.suite === suite) : undefined) ?? suites[0];
    if (!chosen) {
      w.hooks.notify(gm, `Không tìm thấy bộ Hoàng Kim môn phái cho ${f.name}.`);
      return false;
    }
    assignGoldPieces(chosen.pieces);
    for (const slot of MAGIC_SLOTS) {
      if (nextSlots[slot]) continue;
      const it = makeGreenSlot(slot);
      if (it) nextSlots[slot] = it;
    }
  } else {
    const suites = goldTierSuites(preset, faction).filter(s =>
      s.pieces.every(p => !p.sex || p.sex === sx),
    );
    const chosen = (suite !== undefined ? suites.find(s => s.suite === suite) : undefined) ?? suites[0];
    if (!chosen) {
      w.hooks.notify(gm, `Không tìm thấy bộ trang bị bậc ${preset} cho ${f.name}.`);
      return false;
    }
    assignGoldPieces(chosen.pieces);
  }

  if (!Object.keys(nextSlots).length) {
    w.hooks.notify(gm, 'Không tạo được trang bị phù hợp.');
    return false;
  }

  for (const slot of MAGIC_SLOTS) delete target.equip[slot];
  for (const [slot, item] of Object.entries(nextSlots)) {
    if (item) target.equip[slot as EquipSlot] = item;
  }
  applyEquipment(target);
  return true;
}

/**
 * Buy `count` new pieces of a row an NPC shop sells (items/shops.ts), at its table price, in town only.
 * Stackable potions automatically merge into existing stacks and respect MAX_BAG_POTIONS.
 */
export function buyItem(w: World, sim: Sim, defId: string, count = 1): boolean {
  if (sim.a.stallTitle) return false;
  const def = ITEMS[defId];
  if (!def || !SHOP_OF[defId] || sim.dead) return false;
  if (!combatRulesAt(w.meta, sim.a, w.rules).safe) { w.hooks.notify(sim, 'Chỉ mua được đồ trong thành hoặc Hậu doanh.'); return false; }
  const n = Math.max(1, Math.min(BUY_MAX, Math.floor(count) || 1));
  if (def.tkAccumPrice && def.tkAccumPrice > 0) {
    if (!sim.charId) return false;
    const char = db.getCharacter(sim.charId);
    if (!char) return false;
    const cost = def.tkAccumPrice * n;
    const have = Math.max(0, Math.floor(char.tkAccum ?? 0));
    if (cost > have) {
      w.hooks.notify(sim, `Không đủ điểm tích lũy Tống Kim (cần ${cost.toLocaleString('vi-VN')}, hiện có ${have.toLocaleString('vi-VN')}).`);
      return false;
    }
    const room = roomFor(sim.bag!, def, n);
    if (room < n) { w.hooks.notify(sim, room ? `Hành trang chỉ còn chỗ cho ${room} món.` : 'Hành trang không đủ chỗ.'); return false; }
    db.updateCharacter(sim.charId, { tkAccum: have - cost });
    let left = n;
    while (left > 0) {
      const take = Math.min(left, maxStackOf(def));
      const piece = createItem(def, newItemUid());
      if (take > 1) piece.qty = take;
      addToBag(sim.bag!, piece);
      left -= take;
    }
    w.hooks.notify(sim, `Mua ${n > 1 ? `${n} × ` : ''}${def.name} (-${cost.toLocaleString('vi-VN')} điểm tích lũy).`);
    w.hooks.log(sim, 'buy', `Mua ${n > 1 ? `${n} × ` : ''}${def.name} (${cost.toLocaleString('vi-VN')} điểm tích lũy).`);
    return true;
  }
  if (def.knbPrice && def.knbPrice > 0) {
    const reqFortune = fortuneRequirement(def);
    if (reqFortune > 0 && (sim.fortune ?? 0) < reqFortune) {
      w.hooks.notify(sim, `Cần đạt Tài phú binh giáp ${reqFortune.toLocaleString('vi-VN')} để mua ${def.name}.`);
      return false;
    }
    const knbCost = def.knbPrice * n;
    if (knbCost > (sim.knb ?? 0)) {
      w.hooks.notify(sim, `Không đủ Kim nguyên bảo (cần ${knbCost.toLocaleString('vi-VN')} KNB).`);
      return false;
    }
    const room = roomFor(sim.bag!, def, n);
    if (room < n) { w.hooks.notify(sim, room ? `Hành trang chỉ còn chỗ cho ${room} món.` : 'Hành trang không đủ chỗ.'); return false; }
    for (let k = 0; k < n; k++) addToBag(sim.bag!, makeItem(defId)!);
    sim.knb = (sim.knb ?? 0) - knbCost;
    w.hooks.notify(sim, `Mua ${n > 1 ? `${n} ` : ''}${def.name}: ${knbCost.toLocaleString('vi-VN')} KNB.`);
    w.hooks.log(sim, 'buy', `Mua ${n > 1 ? `${n} ` : ''}${def.name}: −${knbCost.toLocaleString('vi-VN')} KNB.`);
    return true;
  }
  const cost = def.price * n;
  // Original NPC line (stringresource.txt 10089).
  if (cost > (sim.money ?? 0)) { w.hooks.notify(sim, 'Khách quan hình như chưa đủ tiền.'); return false; }
  if (isStackablePotion(def)) {
    const can = Math.max(0, MAX_BAG_POTIONS - bagPotionCount(sim.bag!));
    if (n > can) {
      w.hooks.notify(sim, can
        ? `Hành trang chỉ mang tối đa ${MAX_BAG_POTIONS} bình thuốc (còn chứa được ${can} bình).`
        : `Hành trang đã đạt tối đa ${MAX_BAG_POTIONS} bình thuốc.`);
      return false;
    }
  }
  const room = roomFor(sim.bag!, def, n);
  if (room < n) { w.hooks.notify(sim, room ? `Hành trang chỉ còn chỗ cho ${room} món.` : 'Hành trang không đủ chỗ.'); return false; }
  if (SHOP_OF[defId] === 'gold' && !devTools()) return false; // dev-only shop
  for (let k = 0; k < n; k++) {
    const piece = def.gold ? createGold(def, newItemUid(), sim.stats?.luck ?? 5) : makeItem(defId)!;
    if (SHOP_OF[defId] === 'smith' && def.kind !== 'mask') {
      piece.series = Math.floor(Math.random() * 5);
    }
    addToBag(sim.bag!, piece);
  }
  sim.money = (sim.money ?? 0) - cost;
  w.hooks.notify(sim, `Mua ${n > 1 ? `${n} ` : ''}${def.name}: ${moneyText(cost)} lượng.`);
  w.hooks.log(sim, 'buy', `Mua ${n > 1 ? `${n} ` : ''}${def.name}: −${moneyText(cost)} lượng.`);
  return true;
}

/**
 * Thợ rèn "Chế tạo": a new blue piece of a row the smith sells, with the asked ngũ hành and lines (items/magic.ts checks
 * them against magicattrib.txt), base values at their maximum. Town only; costs forgePrice.
 */
export function forgeItem(w: World, sim: Sim, defId: string, series: number, lines: ForgeLines, token = false): boolean {
  if (sim.a.stallTitle) return false;
  const def = ITEMS[defId];
  if (!def || !SMITH_KINDS.includes(def.kind) || def.gold || sim.dead) return false;
  // Lệnh bài "Nhận đồ xanh" (USER 2026-11-13): free, anywhere, while the character carries the lệnh bài.
  const viaToken = token && !!sim.bag?.some(it => it?.def === TOKEN_ITEM_ID);
  if (!w.rules.safe && !viaToken) { w.hooks.notify(sim, 'Chỉ chế tạo được trong thành.'); return false; }
  const err = forgeError(def, series, lines);
  if (err) { w.hooks.notify(sim, err); return false; }
  const cost = viaToken ? 0 : forgePrice(def, lines);
  if (cost > (sim.money ?? 0)) { w.hooks.notify(sim, 'Khách quan hình như chưa đủ tiền.'); return false; }
  const item = createItem(def, newItemUid(), () => 0.999999);
  item.series = series;
  const magic = forgedMagic(lines);
  if (magic.length) { item.magic = magic; item.q = QUALITY.magic; }
  if (!addToBag(sim.bag!, item)) { w.hooks.notify(sim, 'Hành trang không đủ chỗ.'); return false; }
  sim.money = (sim.money ?? 0) - cost;
  w.hooks.notify(sim, viaToken ? `Nhận ${def.name} (Lệnh bài tân thủ).` : `Chế tạo ${def.name}: ${moneyText(cost)} lượng.`);
  w.hooks.log(sim, 'buy', viaToken ? `Nhận ${def.name} (Lệnh bài tân thủ).` : `Chế tạo ${def.name}: −${moneyText(cost)} lượng.`);
  return true;
}

/** Batch forge multiple blue pieces in one C2S.forge message (atomic space & money check, avoids >30 msg/s disconnect). */
export function forgeItems(
  w: World, sim: Sim, orders: Array<{ item: string; series: number; lines: ForgeLines }>, token = false,
): boolean {
  if (sim.a.stallTitle || sim.dead || !sim.bag || !orders.length) return false;
  if (orders.length > 10) { w.hooks.notify(sim, 'Tối đa chế tạo 10 món mỗi lượt.'); return false; }
  const viaToken = token && !!sim.bag.some(it => it?.def === TOKEN_ITEM_ID);
  if (!w.rules.safe && !viaToken) { w.hooks.notify(sim, 'Chỉ chế tạo được trong thành.'); return false; }

  let totalCost = 0;
  const built: Array<{ def: (typeof ITEMS)[string]; item: Item }> = [];
  const copy = [...sim.bag];
  for (const ord of orders) {
    const def = ITEMS[ord.item];
    if (!def || !SMITH_KINDS.includes(def.kind) || def.gold) { w.hooks.notify(sim, 'Món đồ không hợp lệ.'); return false; }
    const err = forgeError(def, ord.series, ord.lines);
    if (err) { w.hooks.notify(sim, `${def.name}: ${err}`); return false; }
    totalCost += viaToken ? 0 : forgePrice(def, ord.lines);
    const item = createItem(def, newItemUid(), () => 0.999999);
    item.series = ord.series;
    const magic = forgedMagic(ord.lines);
    if (magic.length) { item.magic = magic; item.q = QUALITY.magic; }
    const at = findPlace(copy, def);
    if (at < 0) { w.hooks.notify(sim, `Hành trang không đủ chỗ cho ${orders.length} món.`); return false; }
    copy[at] = item;
    built.push({ def, item });
  }
  if (totalCost > (sim.money ?? 0)) { w.hooks.notify(sim, `Chưa đủ tiền (cần ${moneyText(totalCost)} lượng).`); return false; }
  for (const b of built) addToBag(sim.bag, b.item);
  sim.money = (sim.money ?? 0) - totalCost;
  const summary = viaToken
    ? `Nhận ${built.length} trang bị ngũ hành (Lệnh bài tân thủ).`
    : `Chế tạo ${built.length} trang bị ngũ hành: ${moneyText(totalCost)} lượng.`;
  w.hooks.notify(sim, summary);
  w.hooks.log(sim, 'buy', summary);
  return true;
}

/** Move or swap a bag piece so its top-left cell is `to`. */
export function moveBagItem(sim: Sim, from: number, to: number): boolean {
  if (sim.a.stallTitle || !sim.bag) return false;
  const ok = moveOrSwapInGrid(sim.bag, from, to, BAG_SIZE);
  if (ok) {
    for (let i = STALL_SIZE; i < sim.bag.length; i++) {
      if (sim.bag[i]?.stallPrice) delete sim.bag[i]!.stallPrice;
    }
  }
  return ok;
}

/** Sort/compact one page of bag or stash. */
export function sortGrid(grid: Bag, page: number, size: number): boolean {
  return sortGridPage(grid, page, size);
}

/** Split `qty` units from a stacked item in bag or stash into a free slot. */
export function splitGridItem(grid: Bag, from: number, qty: number, size: number, to = -1): boolean {
  return splitStackInGrid(grid, from, qty, newItemUid, to, size);
}

/** Restore an account's shared stash (STASH_SIZE slots). */
export function restoreStash(raw: unknown): Bag {
  const list = Array.isArray(raw) ? raw : [];
  let stash: Bag = Array.from({ length: STASH_SIZE }, (_, i) => restoreItem(list[i], newItemUid));
  if (!bagValid(stash, STASH_SIZE)) {
    stash = packBag(stash.filter((it): it is Item => !!it), STASH_SIZE).bag;
  }
  return stash;
}

/** Move or swap a piece inside the account stash. */
export function moveStashItem(stash: Bag, from: number, to: number): boolean {
  return moveOrSwapInGrid(stash, from, to, STASH_SIZE);
}

/** Transfer a piece between two grids (bag <-> account stash), supporting swap when dropping onto 1 item. */
export function transferBetweenGrids(
  w: World, sim: Sim, src: Bag, srcSize: number, dst: Bag, dstSize: number,
  from: number, to?: number, page?: number, dstName = 'rương',
): boolean {
  if (sim.dead) return false;
  if (!w.rules.safe) { w.hooks.notify(sim, 'Chỉ sử dụng rương chứa đồ trong thành.'); return false; }
  const item = src[from];
  const def = itemDef(item);
  if (!item || !def || from < 0 || from >= srcSize) return false;
  if (dst === sim.bag && src !== sim.bag && isStackablePotion(def)) {
    if (bagPotionCount(dst) + itemQty(item) > MAX_BAG_POTIONS) {
      w.hooks.notify(sim, `Hành trang chỉ mang tối đa ${MAX_BAG_POTIONS} bình thuốc.`);
      return false;
    }
  }

  if (to !== undefined && Number.isInteger(to) && to >= 0 && to < dstSize) {
    if (fitsAt(dst, def, to, -1, undefined, dstSize)) {
      src[from] = null;
      dst[to] = item;
      return true;
    }
    const hits = overlappingAt(dst, def, to, -1, dstSize);
    if (hits && hits.length === 1) {
      const otherIdx = hits[0];
      const other = dst[otherIdx];
      const otherDef = itemDef(other);
      const maxStack = maxStackOf(def);
      if (other && other.def === item.def && maxStack > 1 && itemQty(other) < maxStack) {
        const take = Math.min(itemQty(item), maxStack - itemQty(other));
        other.qty = itemQty(other) + take;
        const rem = itemQty(item) - take;
        if (rem <= 0) src[from] = null; else item.qty = rem;
        return true;
      }
      if (other && otherDef && fitsAt(src, otherDef, from, from, undefined, srcSize)) {
        src[from] = other;
        dst[otherIdx] = null;
        dst[to] = item;
        return true;
      }
    }
    w.hooks.notify(sim, `Vị trí này trong ${dstName} không đủ chỗ.`);
    return false;
  }

  const targetPage = page !== undefined && Number.isInteger(page) && page >= 0 ? page : -1;
  if (targetPage < 0 && maxStackOf(def) > 1) {
    if (!addToBag(dst, item, dstSize)) {
      w.hooks.notify(sim, `${dstName.charAt(0).toUpperCase() + dstName.slice(1)} không đủ chỗ.`);
      return false;
    }
    src[from] = null;
    return true;
  }
  const place = findPlace(dst, def, -1, targetPage, dstSize);
  if (place < 0) {
    w.hooks.notify(sim, `${dstName.charAt(0).toUpperCase() + dstName.slice(1)} không đủ chỗ.`);
    return false;
  }
  src[from] = null;
  dst[place] = item;
  return true;
}

/** Deposit or withdraw money / KNB between a character and the account-shared stash. */
export function transferStashCurrency(
  w: World, sim: Sim, user: { stashMoney?: number; stashKnb?: number },
  op: 'deposit' | 'withdraw', currency: 'money' | 'knb', rawAmount: number,
): boolean {
  if (sim.dead) return false;
  if (!w.rules.safe) { w.hooks.notify(sim, 'Chỉ sử dụng rương chứa đồ trong thành.'); return false; }
  const amount = Math.floor(Number(rawAmount));
  if (!(amount > 0) || !Number.isFinite(amount)) return false;

  const isMoney = currency === 'money';
  const label = isMoney ? 'lượng' : 'Kim nguyên bảo';
  const fmt = (n: number) => (isMoney ? `${moneyText(n)} lượng` : `${n.toLocaleString('vi-VN')} Kim nguyên bảo`);
  const charVal = Math.max(0, Math.floor((isMoney ? sim.money : sim.knb) ?? 0));
  const stashVal = Math.max(0, Math.floor((isMoney ? user.stashMoney : user.stashKnb) ?? 0));

  if (op === 'deposit') {
    if (amount > charVal) { w.hooks.notify(sim, `Không đủ ${label} để gửi.`); return false; }
    if (stashVal + amount > MAX_MONEY) { w.hooks.notify(sim, `${isMoney ? 'Ngân lượng' : 'Kim nguyên bảo'} trong rương đã đạt giới hạn.`); return false; }
    if (isMoney) { sim.money = charVal - amount; user.stashMoney = stashVal + amount; }
    else { sim.knb = charVal - amount; user.stashKnb = stashVal + amount; }
    w.hooks.notify(sim, `Đã gửi ${fmt(amount)} vào rương chứa đồ.`);
    return true;
  }

  if (op === 'withdraw') {
    if (amount > stashVal) { w.hooks.notify(sim, `Trong rương không đủ ${label}.`); return false; }
    if (charVal + amount > MAX_MONEY) { w.hooks.notify(sim, `${isMoney ? 'Ngân lượng' : 'Kim nguyên bảo'} mang theo đã đạt giới hạn.`); return false; }
    if (isMoney) { user.stashMoney = stashVal - amount; sim.money = charVal + amount; }
    else { user.stashKnb = stashVal - amount; sim.knb = charVal + amount; }
    w.hooks.notify(sim, `Đã rút ${fmt(amount)} từ rương chứa đồ.`);
    return true;
  }

  return false;
}

function sellSlot(sim: Sim, index: number): { gain: number; name: string; qty: number } | null {
  if (sim.a.stallTitle || sim.dead || !Number.isInteger(index)) return null;
  const item = sim.bag?.[index];
  const def = itemDef(item);
  if (!item || !def) return null;
  const qty = itemQty(item);
  const gain = sellPrice(def) * qty;
  delete item.stallPrice;
  sim.bag![index] = null;
  addMoney(sim, gain);
  return { gain, name: def.name, qty };
}

/**
 * Sell the piece in bag slot `index` (a quarter of its table price). Anywhere: the hành trang has its own "Bán" button
 * (USER 2026-11-12), not only an NPC shop in town.
 */
export function sellItem(w: World, sim: Sim, index: number): boolean {
  const sold = sellSlot(sim, index);
  if (!sold) return false;
  w.hooks.notify(sim, `Bán ${sold.qty > 1 ? `${sold.qty} ` : ''}${sold.name}: ${moneyText(sold.gain)} lượng.`);
  w.hooks.log(sim, 'sell', `Bán ${sold.qty > 1 ? `${sold.qty} ` : ''}${sold.name}: +${moneyText(sold.gain)} lượng.`);
  return true;
}

/** Sell multiple bag slots in one network message, emitting a single summary notice/log when >= 2 items are sold. */
export function sellItems(w: World, sim: Sim, indices: number[]): boolean {
  const unique = [...new Set(indices.filter(i => Number.isInteger(i)))];
  let count = 0;
  let totalGain = 0;
  let first: { gain: number; name: string; qty: number } | null = null;
  for (const index of unique) {
    const sold = sellSlot(sim, index);
    if (!sold) continue;
    if (!first) first = sold;
    count++;
    totalGain += sold.gain;
  }
  if (!count) return false;
  if (count === 1 && first) {
    w.hooks.notify(sim, `Bán ${first.qty > 1 ? `${first.qty} ` : ''}${first.name}: ${moneyText(first.gain)} lượng.`);
    w.hooks.log(sim, 'sell', `Bán ${first.qty > 1 ? `${first.qty} ` : ''}${first.name}: +${moneyText(first.gain)} lượng.`);
  } else {
    w.hooks.notify(sim, `Bán ${count} món đồ: ${moneyText(totalGain)} lượng.`);
    w.hooks.log(sim, 'sell', `Bán ${count} món đồ: +${moneyText(totalGain)} lượng.`);
  }
  return true;
}

/** Use the piece in bag slot `index` (thuốc: drunk at once, its pumps start; systems/potions.ts). */
export function useItem(w: World, sim: Sim, index: number): boolean {
  if (sim.a.stallTitle) return false;
  const item = sim.bag?.[index];
  const def = itemDef(item);
  if (!item || !def || sim.dead) return false;
  if (!usableItem(def)) { w.hooks.notify(sim, `${def.name} chưa dùng được.`); return false; }
  if (def.kind === 'token') {
    w.hooks.notify(sim, def.id === TOKEN_ITEM_ID ? 'Mở Lệnh bài tân thủ trong hành trang (chuột phải).' : `${def.name} chưa dùng được.`);
    return false;
  }
  if (def.kind === 'portal') { useTownPortal(w, sim); return false; } // vĩnh cửu: never used up
  if (def.tkItem) {
    if (!tongKim.useBattleItem(w, sim, def)) return false;
    const qty = itemQty(item);
    if (qty > 1) item.qty = qty - 1; else sim.bag![index] = null;
    return true;
  }
  if (def.book) {
    if (!useBook(w, sim, def.book)) return false;
    sim.bag![index] = null;
    return true;
  }
  if (def.elixir) {
    const qty = itemQty(item);
    if (qty > 1) item.qty = qty - 1; else sim.bag![index] = null;
    sim.expBuff = { until: Date.now() + def.elixir.durationMs, tier: def.elixir.tier };
    const mul = getExpElixirMultiplier(def.elixir.tier);
    const hours = Math.round((def.elixir.durationMs / 3_600_000) * 10) / 10;
    w.hooks.notify(sim, `Đã dùng ${def.name}: nhân ${mul} lần kinh nghiệm trong ${hours} giờ.`);
    w.hooks.progress(sim);
    return true;
  }
  if (def.luckElixir) {
    const qty = itemQty(item);
    if (qty > 1) item.qty = qty - 1; else sim.bag![index] = null;
    const now = Date.now();
    const eff = def.luckElixir;
    const until = now + eff.durationMs;
    const durLabel = eff.durationMs >= 3_600_000 && eff.durationMs % 3_600_000 === 0
      ? `${eff.durationMs / 3_600_000} giờ`
      : `${Math.round(eff.durationMs / 60_000)} phút`;
    const applyLuck = (target: Sim) => {
      const next = pruneLuckBuffs(target.luckBuffs, now) ?? {};
      next[eff.kind] = { until, luck: eff.luck };
      target.luckBuffs = next;
      if (target.progress) refreshStats(target);
      w.hooks.progress(target);
    };
    applyLuck(sim);
    let partyCount = 0;
    if (eff.party && sim.a.team) {
      for (const other of w.sims.values()) {
        if (other.kind !== 'player' || other === sim || other.dead || other.a.team !== sim.a.team) continue;
        applyLuck(other);
        partyCount++;
        w.hooks.notify(other, `Đồng đội ${sim.a.name} dùng ${def.name}: tăng +${eff.luck} điểm May mắn trong ${durLabel}.`);
      }
    }
    const partyNote = partyCount > 0 ? ` (áp dụng cho cả ${partyCount} đồng đội)` : '';
    w.hooks.notify(sim, `Đã dùng ${def.name}: tăng +${eff.luck} điểm May mắn trong ${durLabel}${partyNote}.`);
    return true;
  }
  if (def.giftBox) {
    const pieces = SUITES[def.giftBox.suite] ?? [];
    if (!pieces.length || !sim.bag) return false;
    const copy = [...sim.bag];
    // Giả lập tiêu thụ 1 lễ bao nếu chỉ còn 1 cái ở ô hiện tại để tính chính xác ô trống.
    const curQty = itemQty(item);
    if (curQty <= 1) copy[index] = null;
    const luck = sim.stats?.luck ?? 5;
    const created: Item[] = [];
    for (const pDef of pieces) {
      const made = createGold(pDef, newItemUid(), luck);
      const at = findPlace(copy, pDef);
      if (at < 0) {
        w.hooks.notify(sim, `Hành trang không đủ chỗ trống để mở ${def.name} (cần ${pieces.length} món).`);
        return false;
      }
      copy[at] = made;
      created.push(made);
    }
    if (curQty > 1) item.qty = curQty - 1; else sim.bag[index] = null;
    for (const made of created) addToBag(sim.bag, made);
    w.hooks.notify(sim, `Đã mở ${def.name}: nhận trọn bộ ${def.giftBox.label} (${created.length} món).`);
    return true;
  }
  const qty = itemQty(item);
  if (qty > 1) item.qty = qty - 1; else sim.bag![index] = null;
  drinkPotion(sim, def);
  return true;
}

/** Thổ Địa Phù: back to the entrance of the nearest city (maps/index.ts nearestTown), Biện Kinh when unknown / not built. */
function useTownPortal(w: World, sim: Sim): void {
  if (isPldBoatMap(w.meta.id)) {
    w.hooks.notify(sim, 'Không thể dùng Thổ Địa Phù khi đang ở trên thuyền Phong Lăng Độ.');
    return;
  }
  if (isTkBattleMap(w.meta.id)) {
    w.hooks.notify(sim, 'Không thể dùng Thổ Địa Phù trong chiến trường Tống Kim.');
    return;
  }
  if (isTayTuyMap(w.meta.id)) {
    w.hooks.notify(sim, 'Không thể dùng Thổ Địa Phù trên Đảo Tẩy Tủy. Hãy gặp Tẩy Tủy Đại Sư để rời đảo.');
    return;
  }
  const town = nearestTown(w.meta.id, id => fs.existsSync(path.join(MAPS_DIR, String(id), 'nav.json')));
  const entry = MAPS[town].raw.entry;
  sim.pending = null;
  sim.path = [];
  w.hooks.notify(sim, `Thổ Địa Phù: về ${MAPS[town].name}.`);
  w.hooks.transfer(sim, town, entry.x, entry.y, { keepTeam: true });
}

/** Add money to the purse, capped at MAX_MONEY (sales, drops, the lệnh bài, the dev button). False for nothing to add. */
export function addMoney(sim: Sim, amount: number): boolean {
  const n = Math.floor(amount);
  if (!(n > 0)) return false;
  sim.money = Math.min(MAX_MONEY, (sim.money ?? 0) + n);
  return true;
}

/** Throw the piece in bag slot `index` on the ground (systems/drops.ts throwItem; the thrower may pick it up again). */
export function discardItem(w: World, sim: Sim, index: number): boolean {
  if (sim.a.stallTitle) return false;
  const item = sim.bag?.[index];
  const def = itemDef(item);
  if (!item || !def || sim.dead) return false;
  delete item.stallPrice;
  sim.bag![index] = null;
  throwItem(w, sim, item);
  w.hooks.notify(sim, `Đã vứt ${def.name} xuống đất.`);
  return true;
}

/** Paper-doll rows, the weapon the skills use and the stats (world/progress.ts refreshStats) from the worn items. */
export function applyEquipment(sim: Sim, fresh = false): void {
  const equip = sim.equip!;
  const look = lookOf(equip);
  sim.a.helm = look.helm;
  sim.a.armor = look.armor;
  sim.a.weapon = look.weapon;
  sim.a.mantle = look.mantle;
  // The horse slot: taking the horse off also dismounts.
  const horse = equip.horse?.def;
  sim.a.horse = horse && HORSES[horse] ? horse : '';
  if (!sim.a.horse && sim.a.mounted) sim.a.mounted = false;
  updateSpeed(sim);
  sim.weaponType = weaponTypeOf(itemDef(equip.weapon));
  refreshStats(sim, fresh);
}

/**
 * Stored hành trang as this build knows it (older builds saved table ids: a fresh piece is made for each). Bags saved
 * before the size grid (one cell per piece) are laid out again; what does not fit waits in `spill` (saved with the
 * character) and goes back in as soon as there is room when the character enters again. Nothing is thrown away.
 */
export function restoreBag(raw: unknown, rawSpill?: unknown): { bag: Bag; spill: Item[] } {
  const list = Array.isArray(raw) ? raw : [];
  let bag: Bag = Array.from({ length: BAG_SIZE }, (_, i) => restoreItem(list[i], newItemUid));
  const spill = (Array.isArray(rawSpill) ? rawSpill : []).map(r => restoreItem(r, newItemUid)).filter((it): it is Item => !!it);
  const waiting: Item[] = [];
  if (!bagValid(bag)) {
    const packed = packBag(bag.filter((it): it is Item => !!it));
    bag = packed.bag;
    waiting.push(...packed.lost);
  }
  for (const item of spill) if (!addToBag(bag, item)) waiting.push(item);
  if (waiting.length) console.warn(`[bag] ${waiting.length} món chờ chỗ trong hành trang lưới (bagSpill): ${waiting.map(it => it.def).join(', ')}`);
  return { bag, spill: waiting };
}

/** Stored worn items this build still knows, each in a slot it fits. */
export function restoreEquipment(raw: unknown): Equipment {
  const out: Equipment = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [slot, value] of Object.entries(raw)) {
    const item = restoreItem(value, newItemUid);
    const def = itemDef(item);
    if (item && def && KIND_SLOTS[def.kind].includes(slot as EquipSlot)) out[slot as EquipSlot] = item;
  }
  return out;
}

/** New pieces for a starter outfit (table rows per slot). */
export function outfitItems(outfit: Outfit): Equipment {
  const out: Equipment = {};
  for (const [slot, defId] of Object.entries(outfit)) {
    const item = defId ? makeItem(defId) : null;
    if (item) out[slot as EquipSlot] = item;
  }
  return out;
}
