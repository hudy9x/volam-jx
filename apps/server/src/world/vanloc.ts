import {
  ITEMS,
  VANLOC_CRAFT,
  VANLOC_LENH_ID,
  VANLOC_THACH_ID,
  addToBag,
  combatRulesAt,
  createGold,
  createItem,
  findPlace,
  isVanLocItem,
  itemDef,
  itemQty,
  moneyText,
  roomFor,
  type Bag,
  type VanLocMsg,
} from '@vltk/shared';
import type { Sim } from './entity.js';
import { newItemUid } from './inventory.js';
import type { World } from './World.js';

function countInBag(bag: Bag, defId: string): number {
  let n = 0;
  for (const it of bag) if (it?.def === defId) n += itemQty(it);
  return n;
}

function consumeFromBag(bag: Bag, defId: string, amount: number): boolean {
  if (countInBag(bag, defId) < amount) return false;
  let left = amount;
  for (let i = 0; i < bag.length && left > 0; i++) {
    const it = bag[i];
    if (!it || it.def !== defId) continue;
    const q = itemQty(it);
    if (q <= left) {
      bag[i] = null;
      left -= q;
    } else {
      it.qty = q - left;
      left = 0;
    }
  }
  return left === 0;
}

/**
 * Xử lý giao dịch Vân Lộc tại Thợ Rèn (chỉ trong thành / vùng an toàn):
 *  - craftToken: 10 Vân Lộc Thạch + 20 vạn lượng -> 1 Vân Lộc Lệnh
 *  - exchange: 1 Vân Lộc Lệnh -> 1 món trang bị Vân Lộc tùy chọn
 *  - reforge: 3 Vân Lộc Thạch + 10 vạn lượng -> trùng luyện lại phẩm chất (gq 0–10) món Vân Lộc trong hành trang
 */
export function handleVanLoc(w: World, sim: Sim, msg: VanLocMsg): boolean {
  if (!sim.bag || sim.dead || sim.a.stallTitle) return false;
  if (!combatRulesAt(w.meta, sim.a, w.rules).safe) {
    w.hooks.notify(sim, 'Chỉ giao dịch Vân Lộc được trong thành hoặc vùng an toàn.');
    return false;
  }

  switch (msg?.op) {
    case 'craftToken': {
      const needStones = VANLOC_CRAFT.stonesPerToken;
      const needMoney = VANLOC_CRAFT.craftMoney;
      const haveStones = countInBag(sim.bag, VANLOC_THACH_ID);
      if (haveStones < needStones) {
        w.hooks.notify(sim, `Cần ${needStones} Vân Lộc Thạch (hiện có ${haveStones}).`);
        return false;
      }
      if ((sim.money ?? 0) < needMoney) {
        w.hooks.notify(sim, `Cần ${moneyText(needMoney)} lượng để ghép Vân Lộc Lệnh.`);
        return false;
      }
      const tokenDef = ITEMS[VANLOC_LENH_ID];
      if (!tokenDef) return false;
      // Kiểm tra chỗ trống trước (hoặc nếu stack hiện có chứa được / ô trống sau khi trừ đá)
      const simBagCopy = sim.bag.map(it => (it ? { ...it } : null));
      consumeFromBag(simBagCopy, VANLOC_THACH_ID, needStones);
      if (roomFor(simBagCopy, tokenDef, 1) < 1) {
        w.hooks.notify(sim, 'Hành trang không đủ chỗ.');
        return false;
      }
      consumeFromBag(sim.bag, VANLOC_THACH_ID, needStones);
      sim.money = (sim.money ?? 0) - needMoney;
      addToBag(sim.bag, createItem(tokenDef, newItemUid()));
      w.hooks.notify(sim, `Ghép thành công 1 Vân Lộc Lệnh (-${needStones} Vân Lộc Thạch, -${moneyText(needMoney)} lượng).`);
      w.hooks.log(sim, 'buy', `Ghép 1 Vân Lộc Lệnh (-${needStones} Vân Lộc Thạch, -${moneyText(needMoney)} lượng).`);
      return true;
    }

    case 'exchange': {
      const def = ITEMS[String(msg.itemId ?? '')];
      if (!def || !isVanLocItem(def)) {
        w.hooks.notify(sim, 'Trang bị Vân Lộc không hợp lệ.');
        return false;
      }
      if (countInBag(sim.bag, VANLOC_LENH_ID) < 1) {
        w.hooks.notify(sim, 'Cần 1 Vân Lộc Lệnh để đổi trang bị Vân Lộc.');
        return false;
      }
      const simBagCopy = sim.bag.map(it => (it ? { ...it } : null));
      consumeFromBag(simBagCopy, VANLOC_LENH_ID, 1);
      if (findPlace(simBagCopy, def) < 0) {
        w.hooks.notify(sim, 'Hành trang không đủ chỗ.');
        return false;
      }
      consumeFromBag(sim.bag, VANLOC_LENH_ID, 1);
      const item = createGold(def, newItemUid(), sim.stats?.luck ?? 5);
      addToBag(sim.bag, item);
      w.hooks.notify(sim, `Đổi thành công ${def.name} (phẩm chất ${item.gq ?? 0}/10).`);
      w.hooks.log(sim, 'buy', `Đổi ${def.name} (gq ${item.gq ?? 0}/10) bằng 1 Vân Lộc Lệnh.`);
      return true;
    }

    case 'reforge': {
      const idx = Math.floor(Number(msg.bagIndex));
      if (!Number.isInteger(idx) || idx < 0 || idx >= sim.bag.length) return false;
      const cur = sim.bag[idx];
      const def = itemDef(cur);
      if (!cur || !def || !isVanLocItem(def)) {
        w.hooks.notify(sim, 'Chỉ có thể trùng luyện trang bị Vân Lộc trong hành trang.');
        return false;
      }
      const needStones = VANLOC_CRAFT.reforgeStones;
      const needMoney = VANLOC_CRAFT.reforgeMoney;
      const haveStones = countInBag(sim.bag, VANLOC_THACH_ID);
      if (haveStones < needStones) {
        w.hooks.notify(sim, `Cần ${needStones} Vân Lộc Thạch để trùng luyện (hiện có ${haveStones}).`);
        return false;
      }
      if ((sim.money ?? 0) < needMoney) {
        w.hooks.notify(sim, `Cần ${moneyText(needMoney)} lượng để trùng luyện.`);
        return false;
      }
      consumeFromBag(sim.bag, VANLOC_THACH_ID, needStones);
      sim.money = (sim.money ?? 0) - needMoney;
      const rerolled = createGold(def, cur.uid, sim.stats?.luck ?? 5);
      sim.bag[idx] = rerolled;
      w.hooks.notify(sim, `Trùng luyện ${def.name} → phẩm chất ${rerolled.gq ?? 0}/10.`);
      w.hooks.log(sim, 'buy', `Trùng luyện ${def.name} -> gq ${rerolled.gq ?? 0}/10.`);
      return true;
    }
  }
  return false;
}
