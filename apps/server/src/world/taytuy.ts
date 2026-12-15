import {
  MAPS,
  TAYTUY_COST_POTENTIAL,
  TAYTUY_COST_SKILLS,
  TAYTUY_MAP_ID,
  TAYTUY_MIN_LEVEL,
  THUY_TINH_IDS,
  TINH_HONG_ID,
  isTayTuyCity,
  isTayTuyMap,
  itemQty,
  type Bag,
  type Potential,
  type TayTuyMode,
  type TayTuyMsg,
} from '@vltk/shared';
import type { World } from './World.js';
import type { Sim } from './entity.js';
import { refreshStats, washPoints } from './progress.js';

const VALID_STATS = new Set<Potential>(['str', 'dex', 'vit', 'eng']);

function countBagIds(bag: Bag | undefined, ids: readonly string[]): number {
  if (!bag) return 0;
  const set = new Set(ids);
  let total = 0;
  for (const it of bag) {
    if (it && set.has(it.def)) total += itemQty(it);
  }
  return total;
}

function consumeBagIds(bag: Bag, ids: readonly string[], need: number): boolean {
  if (need <= 0) return true;
  if (countBagIds(bag, ids) < need) return false;
  const set = new Set(ids);
  let left = need;
  for (let i = 0; i < bag.length && left > 0; i++) {
    const it = bag[i];
    if (!it || !set.has(it.def)) continue;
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

/** Xử lý toàn bộ thao tác lên Đảo Tẩy Tủy, tẩy điểm kỹ năng/tiềm năng, cộng nhanh tiềm năng và rời đảo. */
export function handleTayTuy(w: World, sim: Sim, msg: TayTuyMsg): boolean {
  if (sim.kind !== 'player' || !sim.progress || !sim.bag) return false;
  if (sim.dead || sim.a.stallTitle) {
    w.hooks.notify(sim, 'Đang trọng thương hoặc bày bán, không thể thực hiện thao tác Tẩy Tủy.', 'danger');
    return false;
  }

  switch (msg.op) {
    case 'enter': {
      if (!isTayTuyCity(w.meta.id)) {
        w.hooks.notify(sim, 'Hãy đến gặp Xa phu tại thất đại thành thị để lên Đảo Tẩy Tủy.', 'danger');
        return false;
      }
      const lv = sim.progress.prog.level;
      if (lv < TAYTUY_MIN_LEVEL) {
        w.hooks.notify(sim, `Đẳng cấp ${TAYTUY_MIN_LEVEL} trở lên mới được đến Đảo Tẩy Tủy!`, 'danger');
        return false;
      }
      if (!sim.a.faction) {
        w.hooks.notify(sim, 'Cần gia nhập môn phái trước khi lên Đảo Tẩy Tủy.', 'danger');
        return false;
      }

      let nextMode: TayTuyMode = 'both';
      if (msg.mode === 'free') {
        if (sim.tayTuyFreeUsed) {
          w.hooks.notify(sim, 'Bạn đã sử dụng lượt lên Đảo Tẩy Tủy miễn phí rồi. Hãy chọn gói bằng Thủy Tinh hoặc Tinh Hồng Bảo Thạch.', 'danger');
          return false;
        }
        sim.tayTuyFreeUsed = true;
        nextMode = 'both';
      } else if (msg.mode === 'skills') {
        if (!consumeBagIds(sim.bag, THUY_TINH_IDS, TAYTUY_COST_SKILLS)) {
          w.hooks.notify(sim, `Cần ${TAYTUY_COST_SKILLS} viên Thủy Tinh (Lam/Tử/Lục bất kỳ) để lên Đảo Tẩy Tủy tẩy kỹ năng.`, 'danger');
          return false;
        }
        nextMode = 'skills';
      } else if (msg.mode === 'potential') {
        if (!consumeBagIds(sim.bag, [TINH_HONG_ID], TAYTUY_COST_POTENTIAL)) {
          w.hooks.notify(sim, `Cần ${TAYTUY_COST_POTENTIAL} viên Tinh Hồng Bảo Thạch để lên Đảo Tẩy Tủy tẩy tiềm năng.`, 'danger');
          return false;
        }
        nextMode = 'potential';
      } else if (msg.mode === 'both') {
        if (
          countBagIds(sim.bag, THUY_TINH_IDS) < TAYTUY_COST_SKILLS ||
          countBagIds(sim.bag, [TINH_HONG_ID]) < TAYTUY_COST_POTENTIAL
        ) {
          w.hooks.notify(
            sim,
            `Cần ${TAYTUY_COST_SKILLS} Thủy Tinh và ${TAYTUY_COST_POTENTIAL} Tinh Hồng Bảo Thạch để tẩy cả kỹ năng lẫn tiềm năng.`,
            'danger',
          );
          return false;
        }
        consumeBagIds(sim.bag, THUY_TINH_IDS, TAYTUY_COST_SKILLS);
        consumeBagIds(sim.bag, [TINH_HONG_ID], TAYTUY_COST_POTENTIAL);
        nextMode = 'both';
      } else {
        return false;
      }

      sim.tayTuyMode = nextMode;
      sim.tayTuyReturnMap = w.meta.id;
      sim.pending = null;
      sim.path = [];
      w.hooks.inventory(sim);
      w.hooks.progress(sim);
      const entry = MAPS[TAYTUY_MAP_ID]?.raw.entry;
      if (!entry) {
        w.hooks.notify(sim, 'Bản đồ Đảo Tẩy Tủy chưa sẵn sàng trên máy chủ.', 'danger');
        return false;
      }
      w.hooks.notify(sim, 'Ngồi yên, chúng ta đi Đảo Tẩy Tủy!', 'victory');
      w.hooks.transfer(sim, TAYTUY_MAP_ID, entry.x, entry.y);
      return true;
    }

    case 'wash': {
      if (!isTayTuyMap(w.meta.id)) {
        w.hooks.notify(sim, 'Chỉ có thể gặp Tẩy Tủy Đại Sư trên Đảo Tẩy Tủy.', 'danger');
        return false;
      }
      const mode = sim.tayTuyMode;
      if (!mode || (mode !== 'both' && mode !== msg.what)) {
        w.hooks.notify(sim, 'Lượt lên đảo hiện tại không bao gồm quyền tẩy loại điểm này.', 'danger');
        return false;
      }
      return washPoints(w, sim, msg.what, { keepTierSkills: true });
    }

    case 'addStat': {
      if (!isTayTuyMap(w.meta.id)) {
        w.hooks.notify(sim, 'Chức năng cộng nhanh tiềm năng chỉ dùng tại Tẩy Tủy Đại Sư trên đảo.', 'danger');
        return false;
      }
      if (!VALID_STATS.has(msg.stat)) return false;
      const p = sim.progress.prog;
      const n = Math.max(0, Math.min(10_000, Math.floor(Number(msg.amount) || 0)));
      if (n <= 0 || p.potentialPoints <= 0) {
        w.hooks.notify(sim, 'Bạn đã cộng hết điểm tiềm năng rồi!', 'danger');
        return false;
      }
      const add = Math.min(n, p.potentialPoints);
      p.added[msg.stat] += add;
      p.potentialPoints -= add;
      refreshStats(sim);
      w.hooks.progress(sim);
      return true;
    }

    case 'leave': {
      if (!isTayTuyMap(w.meta.id)) return false;
      sim.tayTuyMode = null;
      const retMap = sim.tayTuyReturnMap && MAPS[sim.tayTuyReturnMap] ? sim.tayTuyReturnMap : 78;
      const entry = MAPS[retMap].raw.entry;
      sim.pending = null;
      sim.path = [];
      w.hooks.progress(sim);
      w.hooks.notify(sim, `Rời khỏi Đảo Tẩy Tủy, trở về ${MAPS[retMap].name}.`);
      w.hooks.transfer(sim, retMap, entry.x, entry.y);
      return true;
    }
  }
}
