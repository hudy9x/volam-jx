import {
  GOLD_TIER_CONFIG,
  ITEMS,
  MAX_GOLD_QUALITY,
  TRANGBI_LENH_ID,
  TRANGBI_THACH_ID,
  UNIVERSAL_GOLD_CRAFT,
  addToBag,
  combatRulesAt,
  createGold,
  createItem,
  findPlace,
  goldTierOf,
  goldTierSuites,
  itemDef,
  itemDisplayName,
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
 * Xử lý giao dịch trang bị Hoàng Kim (Vân Lộc → Tinh Sương) tại Thợ Rèn (chỉ trong thành / vùng an toàn):
 *  - craftToken: 10 Bảo Thạch (hoặc 10 Trang Bị Thạch khi `universal: true`) + lượng -> 1 Lệnh bài tương ứng
 *  - exchange: 1 Lệnh bài của bậc hoặc 1 Trang Bị Lệnh -> 1 món trang bị tùy chọn
 *  - reforge: 3 Bảo Thạch (ưu tiên Thạch riêng, bù bằng Trang Bị Thạch) + lượng -> trùng luyện lại phẩm chất (gq 0–10)
 */
export function handleVanLoc(w: World, sim: Sim, msg: VanLocMsg): boolean {
  if (!sim.bag || sim.dead || sim.a.stallTitle) return false;
  if (!combatRulesAt(w.meta, sim.a, w.rules).safe) {
    w.hooks.notify(sim, 'Chỉ giao dịch trang bị Hoàng Kim được trong thành hoặc vùng an toàn.');
    return false;
  }

  switch (msg?.op) {
    case 'craftToken': {
      const cfg = msg.universal ? null : GOLD_TIER_CONFIG[msg.tier ?? 'vanloc'];
      if (!msg.universal && !cfg) return false;
      const stoneId = msg.universal ? TRANGBI_THACH_ID : cfg!.stoneId;
      const stoneName = msg.universal ? 'Trang Bị Thạch' : cfg!.stoneName;
      const tokenId = msg.universal ? TRANGBI_LENH_ID : cfg!.tokenId;
      const tokenName = msg.universal ? 'Trang Bị Lệnh' : cfg!.tokenName;
      const needStones = msg.universal ? UNIVERSAL_GOLD_CRAFT.stonesPerToken : cfg!.stonesPerToken;
      const needMoney = msg.universal ? UNIVERSAL_GOLD_CRAFT.craftMoney : cfg!.craftMoney;
      const haveStones = countInBag(sim.bag, stoneId);
      if (haveStones < needStones) {
        w.hooks.notify(sim, `Cần ${needStones} ${stoneName} (hiện có ${haveStones}).`);
        return false;
      }
      if ((sim.money ?? 0) < needMoney) {
        w.hooks.notify(sim, `Cần ${moneyText(needMoney)} lượng để ghép ${tokenName}.`);
        return false;
      }
      const tokenDef = ITEMS[tokenId];
      if (!tokenDef) return false;
      const simBagCopy = sim.bag.map(it => (it ? { ...it } : null));
      consumeFromBag(simBagCopy, stoneId, needStones);
      if (roomFor(simBagCopy, tokenDef, 1) < 1) {
        w.hooks.notify(sim, 'Hành trang không đủ chỗ.');
        return false;
      }
      consumeFromBag(sim.bag, stoneId, needStones);
      sim.money = (sim.money ?? 0) - needMoney;
      addToBag(sim.bag, createItem(tokenDef, newItemUid()));
      w.hooks.notify(sim, `Ghép thành công 1 ${tokenName} (-${needStones} ${stoneName}, -${moneyText(needMoney)} lượng).`);
      w.hooks.log(sim, 'buy', `Ghép 1 ${tokenName} (-${needStones} ${stoneName}, -${moneyText(needMoney)} lượng).`);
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
      const usedTokenId = countInBag(sim.bag, cfg.tokenId) >= 1
        ? cfg.tokenId
        : countInBag(sim.bag, TRANGBI_LENH_ID) >= 1
          ? TRANGBI_LENH_ID
          : null;
      if (!usedTokenId) {
        w.hooks.notify(sim, `Cần 1 ${cfg.tokenName} hoặc 1 Trang Bị Lệnh để đổi trang bị ${cfg.label}.`);
        return false;
      }
      const usedTokenName = usedTokenId === TRANGBI_LENH_ID ? 'Trang Bị Lệnh' : cfg.tokenName;
      const simBagCopy = sim.bag.map(it => (it ? { ...it } : null));
      consumeFromBag(simBagCopy, usedTokenId, 1);
      if (findPlace(simBagCopy, def) < 0) {
        w.hooks.notify(sim, 'Hành trang không đủ chỗ.');
        return false;
      }
      consumeFromBag(sim.bag, usedTokenId, 1);
      const item = createGold(def, newItemUid(), sim.stats?.luck ?? 5);
      addToBag(sim.bag, item);
      w.hooks.notify(sim, `Đổi thành công ${def.name} (phẩm chất ${item.gq ?? 0}/10).`);
      w.hooks.log(sim, 'buy', `Đổi ${def.name} (gq ${item.gq ?? 0}/10) bằng 1 ${usedTokenName}.`);
      return true;
    }

    case 'exchangeSuite': {
      const tier = msg.tier ?? 'vanloc';
      const cfg = GOLD_TIER_CONFIG[tier];
      const suiteInfo = cfg ? goldTierSuites(tier).find(s => s.suite === Number(msg.suite)) : undefined;
      if (!cfg || !suiteInfo || !suiteInfo.pieces.length) {
        w.hooks.notify(sim, 'Bộ trang bị Hoàng Kim không hợp lệ.');
        return false;
      }
      const need = suiteInfo.pieces.length;
      const haveSpecific = countInBag(sim.bag, cfg.tokenId);
      const haveUniversal = countInBag(sim.bag, TRANGBI_LENH_ID);
      const haveTotal = haveSpecific + haveUniversal;
      if (haveTotal < need) {
        w.hooks.notify(sim, `Cần ${need} ${cfg.tokenName} hoặc Trang Bị Lệnh để đổi cả bộ ${suiteInfo.name} (hiện có ${haveTotal}).`);
        return false;
      }
      const takeSpecific = Math.min(haveSpecific, need);
      const takeUniversal = need - takeSpecific;
      const simBagCopy = sim.bag.map(it => (it ? { ...it } : null));
      if (takeSpecific > 0) consumeFromBag(simBagCopy, cfg.tokenId, takeSpecific);
      if (takeUniversal > 0) consumeFromBag(simBagCopy, TRANGBI_LENH_ID, takeUniversal);
      const pieces = suiteInfo.pieces.map(def => createGold(def, newItemUid(), sim.stats?.luck ?? 5));
      for (const piece of pieces) {
        if (!addToBag(simBagCopy, piece)) {
          w.hooks.notify(sim, `Hành trang không đủ chỗ cho ${need} món.`);
          return false;
        }
      }
      if (takeSpecific > 0) consumeFromBag(sim.bag, cfg.tokenId, takeSpecific);
      if (takeUniversal > 0) consumeFromBag(sim.bag, TRANGBI_LENH_ID, takeUniversal);
      for (const piece of pieces) addToBag(sim.bag, piece);
      w.hooks.notify(sim, `Đổi thành công cả bộ ${suiteInfo.name} (${need} món).`);
      w.hooks.log(sim, 'buy', `Đổi cả bộ ${suiteInfo.name} (${need} món) bằng ${takeSpecific} ${cfg.tokenName} + ${takeUniversal} Trang Bị Lệnh.`);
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
      if ((cur.gq ?? 0) >= MAX_GOLD_QUALITY) {
        w.hooks.notify(sim, `${itemDisplayName(def, cur)} đã đạt mức trùng luyện tối đa (+${MAX_GOLD_QUALITY}), không thể trùng luyện thêm.`);
        return false;
      }
      const cfg = GOLD_TIER_CONFIG[tier];
      const needStones = cfg.reforgeStones;
      const needMoney = cfg.reforgeMoney;
      const haveSpecific = countInBag(sim.bag, cfg.stoneId);
      const haveUniversal = countInBag(sim.bag, TRANGBI_THACH_ID);
      const haveTotal = haveSpecific + haveUniversal;
      if (haveTotal < needStones) {
        w.hooks.notify(sim, `Cần ${needStones} ${cfg.stoneName} hoặc Trang Bị Thạch để trùng luyện (hiện có ${haveTotal}).`);
        return false;
      }
      if ((sim.money ?? 0) < needMoney) {
        w.hooks.notify(sim, `Cần ${moneyText(needMoney)} lượng để trùng luyện.`);
        return false;
      }
      const takeSpecific = Math.min(haveSpecific, needStones);
      const takeUniversal = needStones - takeSpecific;
      if (takeSpecific > 0) consumeFromBag(sim.bag, cfg.stoneId, takeSpecific);
      if (takeUniversal > 0) consumeFromBag(sim.bag, TRANGBI_THACH_ID, takeUniversal);
      sim.money = (sim.money ?? 0) - needMoney;
      const rerolled = createGold(def, cur.uid, sim.stats?.luck ?? 5);
      sim.bag[idx] = rerolled;
      w.hooks.notify(sim, `Trùng luyện ${itemDisplayName(def, rerolled)} (phẩm chất ${rerolled.gq ?? 0}/${MAX_GOLD_QUALITY}).`);
      w.hooks.log(sim, 'buy', `Trùng luyện ${def.name} -> gq ${rerolled.gq ?? 0}/${MAX_GOLD_QUALITY}.`);
      return true;
    }
  }
  return false;
}
