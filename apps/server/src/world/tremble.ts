import {
  TREMBLE,
  applyTremble,
  bagPage,
  combatRulesAt,
  findNextLevelDef,
  findPlace,
  fitsAt,
  isValidTrembleSlot,
  itemDef,
  itemQty,
  trembleError,
  type TrembleMsg,
  type TrembleResultMsg,
} from '@vltk/shared';
import type { World } from './World.js';
import type { Sim } from './entity.js';

export interface TrembleHandleOutcome {
  handled: boolean;
  result?: TrembleResultMsg;
}

/** Xử lý khảm nạm trang bị xanh/trắng bằng Lam, Tử, Lục Thủy Tinh tại Thợ Rèn. */
export function handleTremble(
  w: World,
  sim: Sim,
  msg: TrembleMsg,
  rng: () => number = Math.random,
): TrembleHandleOutcome {
  if (sim.kind !== 'player' || !sim.bag) return { handled: false };
  if (sim.dead || sim.a.stallTitle) {
    w.hooks.notify(sim, 'Đang trọng thương hoặc bày bán, không thể khảm nạm.', 'danger');
    return { handled: false };
  }
  if (!combatRulesAt(w.meta, sim.a, w.rules).safe) {
    w.hooks.notify(sim, 'Hãy đến gặp Thợ rèn trong thành thị để khảm nạm trang bị.', 'danger');
    return { handled: false };
  }

  const equipIdx = Math.floor(Number(msg?.equipBagIndex));
  const crystalIdx = Math.floor(Number(msg?.crystalBagIndex));
  const slot = msg?.slot;
  if (
    !Number.isInteger(equipIdx) ||
    !Number.isInteger(crystalIdx) ||
    equipIdx < 0 ||
    crystalIdx < 0 ||
    equipIdx >= sim.bag.length ||
    crystalIdx >= sim.bag.length ||
    equipIdx === crystalIdx ||
    !isValidTrembleSlot(slot)
  ) {
    w.hooks.notify(sim, 'Vị trí đặt trang bị hoặc Thủy Tinh không hợp lệ.', 'danger');
    return { handled: false };
  }

  const equip = sim.bag[equipIdx];
  const crystal = sim.bag[crystalIdx];
  const err = trembleError(equip, crystal, slot);
  if (err) {
    w.hooks.notify(sim, err, 'danger');
    return { handled: false };
  }

  if (TREMBLE.fee > 0 && (sim.money ?? 0) < TREMBLE.fee) {
    w.hooks.notify(sim, `Không đủ ${TREMBLE.fee.toLocaleString('vi-VN')} lượng để khảm nạm.`, 'danger');
    return { handled: false };
  }

  // Nếu là nâng +1 cấp, kiểm tra đủ chỗ trống trong hành trang trước khi trừ Tử Thủy Tinh.
  let destIndex = equipIdx;
  if (slot === 'upgrade') {
    const curDef = itemDef(equip!);
    const nextDef = findNextLevelDef(curDef);
    if (!nextDef) {
      w.hooks.notify(sim, 'Trang bị đã đạt đẳng cấp tối đa, không thể nâng cấp thêm.', 'danger');
      return { handled: false };
    }
    const skip = itemQty(crystal) <= 1 ? [equipIdx, crystalIdx] : [equipIdx];
    if (!fitsAt(sim.bag, nextDef, equipIdx, skip)) {
      const samePage = findPlace(sim.bag, nextDef, skip, bagPage(equipIdx));
      const anyPage = samePage >= 0 ? samePage : findPlace(sim.bag, nextDef, skip);
      if (anyPage < 0) {
        w.hooks.notify(sim, 'Hành trang không đủ chỗ trống cho trang bị sau khi nâng cấp.', 'danger');
        return { handled: false };
      }
      destIndex = anyPage;
    }
  }

  if (TREMBLE.fee > 0) sim.money = (sim.money ?? 0) - TREMBLE.fee;
  const qty = itemQty(crystal);
  if (qty <= 1) sim.bag[crystalIdx] = null;
  else crystal!.qty = qty - 1;

  const outcome = applyTremble(equip!, slot, rng);
  let finalEquipIdx = equipIdx;
  if (outcome.ok) {
    if (slot === 'upgrade' && destIndex !== equipIdx) {
      sim.bag[equipIdx] = null;
      sim.bag[destIndex] = outcome.item;
      finalEquipIdx = destIndex;
    } else {
      sim.bag[equipIdx] = outcome.item;
    }
  }

  w.hooks.notify(sim, outcome.message, outcome.ok ? 'default' : 'danger');
  return {
    handled: true,
    result: {
      ok: outcome.ok,
      slot,
      equipBagIndex: finalEquipIdx,
      equipUid: outcome.item.uid,
      message: outcome.message,
    },
  };
}
