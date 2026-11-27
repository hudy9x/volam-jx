import {
  GOLD_TIER_CONFIG,
  ITEMS,
  addToBag,
  combatRulesAt,
  createGold,
  createItem,
  findPlace,
  goldTierOf,
  itemDef,
  itemQty,
  moneyText,
  roomFor,
  type Bag,
  type GoldTier,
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
 * Xử lý giao dịch trang bị Hoàng Kim (Vân Lộc / Huyền Viên / Kim Ô) tại Thợ Rèn (chỉ trong thành / vùng an toàn):
 *  - craftToken: 10 Bảo Thạch + lượng -> 1 Lệnh bài tương ứng
 *  - exchange: 1 Lệnh bài -> 1 món trang bị tương ứng tùy chọn
 *  - reforge: 3 Bảo Thạch + lượng -> trùng luyện lại phẩm chất (gq 0–10) món trong hành trang
 */
export function handleVanLoc(w: World, sim: Sim, msg: VanLocMsg): boolean {
  if (!sim.bag || sim.dead || sim.a.stallTitle) return false;
  if (!combatRulesAt(w.meta, sim.a, w.rules).safe) {
    w.hooks.notify(sim, 'Chỉ giao dịch trang bị Hoàng Kim được trong thành hoặc vùng an toàn.');
    return false;
  }

  switch (msg?.op) {
    case 'craftToken': {
      const tier: GoldTier = msg.tier ?? 'vanloc';
      const cfg = GOLD_TIER_CONFIG[tier];
      if (!cfg) return false;
      const needStones = cfg.stonesPerToken;
      const needMoney = cfg.craftMoney;
      const haveStones = countInBag(sim.bag, cfg.stoneId);
      if (haveStones < needStones) {
        w.hooks.notify(sim, `Cần ${needStones} ${cfg.stoneName} (hiện có ${haveStones}).`);
        return false;
      }
      if ((sim.money ?? 0) < needMoney) {
        w.hooks.notify(sim, `Cần ${moneyText(needMoney)} lượng để ghép ${cfg.tokenName}.`);
        return false;
      }
      const tokenDef = ITEMS[cfg.tokenId];
      if (!tokenDef) return false;
      const simBagCopy = sim.bag.map(it => (it ? { ...it } : null));
      consumeFromBag(simBagCopy, cfg.stoneId, needStones);
      if (roomFor(simBagCopy, tokenDef, 1) < 1) {
        w.hooks.notify(sim, 'Hành trang không đủ chỗ.');
        return false;
      }
      consumeFromBag(sim.bag, cfg.stoneId, needStones);
      sim.money = (sim.money ?? 0) - needMoney;
      addToBag(sim.bag, createItem(tokenDef, newItemUid()));
      w.hooks.notify(sim, `Ghép thành công 1 ${cfg.tokenName} (-${needStones} ${cfg.stoneName}, -${moneyText(needMoney)} lượng).`);
      w.hooks.log(sim, 'buy', `Ghép 1 ${cfg.tokenName} (-${needStones} ${cfg.stoneName}, -${moneyText(needMoney)} lượng).`);
      return true;
    }

    case 'exchange': {
      const def = ITEMS[String(msg.itemId ?? '')];
      const tier = goldTierOf(def);
      if (!def || !tier || (msg.tier && msg.tier !== tier)) {
        w.hooks.notify(sim, 'Trang bị Hoàng Kim không hợp lệ.');
        return false;
      }
      const cfg = GOLD_TIER_CONFIG[tier];
      if (countInBag(sim.bag, cfg.tokenId) < 1) {
        w.hooks.notify(sim, `Cần 1 ${cfg.tokenName} để đổi trang bị ${cfg.label}.`);
        return false;
      }
      const simBagCopy = sim.bag.map(it => (it ? { ...it } : null));
      consumeFromBag(simBagCopy, cfg.tokenId, 1);
      if (findPlace(simBagCopy, def) < 0) {
        w.hooks.notify(sim, 'Hành trang không đủ chỗ.');
        return false;
      }
      consumeFromBag(sim.bag, cfg.tokenId, 1);
      const item = createGold(def, newItemUid(), sim.stats?.luck ?? 5);
      addToBag(sim.bag, item);
      w.hooks.notify(sim, `Đổi thành công ${def.name} (phẩm chất ${item.gq ?? 0}/10).`);
      w.hooks.log(sim, 'buy', `Đổi ${def.name} (gq ${item.gq ?? 0}/10) bằng 1 ${cfg.tokenName}.`);
      return true;
    }

    case 'reforge': {
      const idx = Math.floor(Number(msg.bagIndex));
      if (!Number.isInteger(idx) || idx < 0 || idx >= sim.bag.length) return false;
      const cur = sim.bag[idx];
      const def = itemDef(cur);
      const tier = goldTierOf(def);
      if (!cur || !def || !tier || (msg.tier && msg.tier !== tier)) {
        w.hooks.notify(sim, 'Trang bị trong hành trang không hợp lệ để trùng luyện.');
        return false;
      }
      const cfg = GOLD_TIER_CONFIG[tier];
      const needStones = cfg.reforgeStones;
      const needMoney = cfg.reforgeMoney;
      const haveStones = countInBag(sim.bag, cfg.stoneId);
      if (haveStones < needStones) {
        w.hooks.notify(sim, `Cần ${needStones} ${cfg.stoneName} để trùng luyện (hiện có ${haveStones}).`);
        return false;
      }
      if ((sim.money ?? 0) < needMoney) {
        w.hooks.notify(sim, `Cần ${moneyText(needMoney)} lượng để trùng luyện.`);
        return false;
      }
      consumeFromBag(sim.bag, cfg.stoneId, needStones);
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
