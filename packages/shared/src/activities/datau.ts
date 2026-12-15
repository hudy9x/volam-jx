import { ITEMS, type Item } from '../items/items.js';
import { CLASSIC_SUITE_HIEPCOT, CLASSIC_SUITE_NHUTINH, CLASSIC_SUITE_THIENHOANG } from '../items/classic-gold.js';
import { MAPS } from '../maps/index.js';
import { SPAWN_LEVEL_BANDS } from '../maps/spawn-levels.gen.js';
import { trainingLevelGap } from '../maps/training.js';
import { TOWN_NPCS } from '../npcs/towns.js';
import { isNoAutoReturnMap } from './phonglangdo.js';
import type { CharacterActivities, DaTauQuest, DaTauQuestKind } from './types.js';

export const DATAU_MIN_LEVEL = 10;
export const DATAU_MAX_PER_DAY = 40;
export const DATAU_SHXT_CANCEL_COST = 100;
/** Số ngân lượng tối đa của 1 nhiệm vụ Dã Tẩu loại giao nộp ngân lượng. */
export const DATAU_MONEY_MAX = 5_000;
/** Khoảng cách isometric tối đa để nhận hoặc trả nhiệm vụ tại Bạch Bào Tẩu (Dã Tẩu) trong thành. */
export const DATAU_NPC_RANGE = 180;

/** 5 chủng loại trang sức Nhóm 1 (dễ tìm, không yêu cầu dòng thuộc tính) theo `volam-3005`. */
export const DATAU_GROUP1_ITEM_PREFIXES = ['ring-0', 'pendant-0', 'pendant-1', 'amulet-0', 'amulet-1'] as const;

/** Trả về danh sách `defId` trang sức Nhóm 1 phù hợp cấp độ nhân vật (`tier = 1..10`). */
export function getDaTauGroup1Candidates(level: number): string[] {
  const lv = Math.max(10, Math.floor(level));
  const tier = Math.min(10, Math.max(1, Math.floor(lv / 10) + 1));
  const lo = tier <= 6 ? tier : 6;
  const out: string[] = [];
  for (let t = lo; t <= tier; t++) {
    for (const prefix of DATAU_GROUP1_ITEM_PREFIXES) {
      const id = `${prefix}-${t}`;
      if (ITEMS[id]) out.push(id);
    }
  }
  return out;
}

/** Đếm số lượng vật phẩm có `def === itemId` đang có trong hành trang. */
export function countDaTauItemInBag(bag: readonly (Item | null)[] | undefined, itemId: string | undefined): number {
  if (!bag || !itemId) return 0;
  let count = 0;
  for (const it of bag) {
    if (it && it.def === itemId) count += Math.max(1, Math.floor(it.qty ?? 1));
  }
  return count;
}

/** Trả về tọa độ gốc (trước khi snap) và tên của NPC Thợ rèn nếu `mapId` là thành thị hoặc thôn trấn có Thợ rèn. */
export function getSmithNpcRawPos(mapId: number): { x: number; y: number; name: string } | null {
  const map = MAPS[mapId];
  if (!map || (!map.safe && map.type !== 'Country')) return null;
  const npc = TOWN_NPCS[mapId]?.find(n => n.action === 'shop');
  if (!npc) return null;
  return {
    x: map.raw.entry.x + npc.dx,
    y: map.raw.entry.y + npc.dy,
    name: npc.name,
  };
}

/** Trả về tọa độ gốc (trước khi snap) và tên của NPC Dã Tẩu nếu `mapId` là thành thị hoặc thôn trấn có Bạch Bào Tẩu. */
export function getDaTauNpcRawPos(mapId: number): { x: number; y: number; name: string } | null {
  const map = MAPS[mapId];
  if (!map || (!map.safe && map.type !== 'Country')) return null;
  const npc = TOWN_NPCS[mapId]?.find(n => n.action === 'datau');
  if (!npc) return null;
  return {
    x: map.raw.entry.x + npc.dx,
    y: map.raw.entry.y + npc.dy,
    name: npc.name,
  };
}

export interface DaTauProgress {
  current: number;
  target: number;
  percent: number;
  completed: boolean;
  remaining: number;
  unit: string;
}

export interface DaTauViewState {
  status: 'empty' | 'in_progress' | 'completed';
  progress: DaTauProgress | null;
  showRewards: boolean;
  showCancelOptions: boolean;
  canCancelShxt: boolean;
}

const DATAU_KIND_LABELS: Record<DaTauQuestKind, string> = {
  kill: 'Đánh quái',
  map_find: 'Tìm Địa Đồ Chí',
  exp: 'Tích lũy EXP',
  money: 'Giao nộp Ngân lượng',
  item: 'Thu thập vật phẩm',
};

export function getDaTauQuestKindLabel(kind: DaTauQuestKind): string {
  return DATAU_KIND_LABELS[kind] ?? 'Nhiệm vụ';
}

/** Tính tiến độ hiện tại và trạng thái hoàn thành của một nhiệm vụ Dã Tẩu. */
export function getDaTauProgress(q: DaTauQuest, playerMoney = 0, bagItemQty?: number): DaTauProgress {
  const target = Math.max(1, Math.floor(q.target));
  let current = 0;
  let unit = 'mục tiêu';
  if (q.kind === 'money') {
    current = Math.max(0, Math.floor(playerMoney));
    unit = 'lượng';
  } else if (q.kind === 'item' && bagItemQty !== undefined) {
    current = Math.max(0, Math.floor(bagItemQty));
    unit = 'vật phẩm';
  } else {
    current = Math.max(0, Math.floor(q.progress ?? 0));
    unit = q.kind === 'exp' ? 'EXP' : q.kind === 'map_find' ? 'Địa Đồ Chí' : 'quái';
  }
  const clamped = Math.min(target, current);
  const completed = current >= target;
  return {
    current: clamped,
    target,
    percent: Math.min(100, Math.round((clamped / target) * 100)),
    completed,
    remaining: Math.max(0, target - current),
    unit,
  };
}

/** Suy ra trạng thái hiển thị UI Dã Tẩu (ẩn thưởng khi chưa xong, chỉ hiện đổi/hủy). */
export function getDaTauViewState(
  daTau: CharacterActivities['daTau'],
  shxtPieces: number,
  playerMoney = 0,
  bagItemQty?: number,
): DaTauViewState {
  const q = daTau.active;
  if (!q) {
    return {
      status: 'empty',
      progress: null,
      showRewards: false,
      showCancelOptions: false,
      canCancelShxt: false,
    };
  }
  const progress = getDaTauProgress(q, playerMoney, bagItemQty);
  return {
    status: progress.completed ? 'completed' : 'in_progress',
    progress,
    showRewards: progress.completed,
    showCancelOptions: !progress.completed,
    canCancelShxt: shxtPieces >= DATAU_SHXT_CANCEL_COST,
  };
}

export interface DaTauMilestoneSpec {
  count: number;
  label: string;
  money: number;
  shxtPieces: number;
  elixirId?: string;
  horseId?: string;
  /** Suite Hoàng Kim cổ điển thưởng ngẫu nhiên 1 món (41 Thiên Hoàng, 43 Hiệp Cốt, 44 Nhu Tình). */
  classicSuite?: number;
  /** Đá Tẩy Tủy thưởng kèm ở các mốc tích lũy. */
  tayTuyStones?: { thuyTinh: number; tinhHong: number };
}

/** 9 mốc tích lũy lớn nhiệm vụ Dã Tẩu (da-tau.md). */
export const DATAU_MILESTONES: readonly DaTauMilestoneSpec[] = [
  { count: 500, label: 'Ngựa hiếm Chiếu Dạ + 1 món Thiên Hoàng + 50 vạn + 20 mảnh SHXT', money: 500_000, shxtPieces: 20, horseId: 'horse012', classicSuite: CLASSIC_SUITE_THIENHOANG },
  { count: 1000, label: '200 vạn lượng + Tiên Thảo Lộ Đặc Biệt + 1 món Thiên Hoàng + 40 mảnh SHXT', money: 2_000_000, shxtPieces: 40, elixirId: 'elixir-special', classicSuite: CLASSIC_SUITE_THIENHOANG },
  { count: 2000, label: '300 vạn lượng + 1 món Thiên Hoàng + 60 mảnh SHXT', money: 3_000_000, shxtPieces: 60, classicSuite: CLASSIC_SUITE_THIENHOANG },
  { count: 3000, label: '400 vạn lượng + 1 món Thiên Hoàng + 80 mảnh SHXT', money: 4_000_000, shxtPieces: 80, classicSuite: CLASSIC_SUITE_THIENHOANG },
  { count: 4000, label: '500 vạn lượng + 1 món Thiên Hoàng + 100 mảnh SHXT', money: 5_000_000, shxtPieces: 100, classicSuite: CLASSIC_SUITE_THIENHOANG },
  { count: 5000, label: '700 vạn lượng + 1 món Thiên Hoàng + 120 mảnh SHXT', money: 7_000_000, shxtPieces: 120, classicSuite: CLASSIC_SUITE_THIENHOANG },
  { count: 7000, label: '1.000 vạn lượng + 1 món Thiên Hoàng + 150 mảnh SHXT', money: 10_000_000, shxtPieces: 150, classicSuite: CLASSIC_SUITE_THIENHOANG },
  { count: 9000, label: '1.500 vạn lượng + 1 món Thiên Hoàng + 200 mảnh SHXT', money: 15_000_000, shxtPieces: 200, classicSuite: CLASSIC_SUITE_THIENHOANG },
  { count: 10000, label: '2.500 vạn lượng + 1 món Thiên Hoàng + 300 mảnh SHXT', money: 25_000_000, shxtPieces: 300, classicSuite: CLASSIC_SUITE_THIENHOANG },
];

/** Tra cứu mốc thưởng Dã Tẩu theo chu kỳ 50 / 70 / 100 / 150 / 170 / 200... hoặc các mốc lớn. */
export function findDaTauMilestoneSpec(count: number): DaTauMilestoneSpec | undefined {
  if (!Number.isInteger(count) || count <= 0) return undefined;
  const fixed = DATAU_MILESTONES.find(m => m.count === count);
  if (fixed) return fixed;
  const rem = count % 100;
  if (rem === 50) {
    return {
      count,
      label: '1 món Hiệp Cốt ngẫu nhiên + 10 vạn + 10 mảnh SHXT + 1 Thủy Tinh + 2 Tinh Hồng',
      money: 100_000,
      shxtPieces: 10,
      classicSuite: CLASSIC_SUITE_HIEPCOT,
      tayTuyStones: { thuyTinh: 1, tinhHong: 2 },
    };
  }
  if (rem === 70) {
    return {
      count,
      label: '1 món Nhu Tình ngẫu nhiên + 15 vạn + 15 mảnh SHXT + 2 Thủy Tinh + 3 Tinh Hồng',
      money: 150_000,
      shxtPieces: 15,
      classicSuite: CLASSIC_SUITE_NHUTINH,
      tayTuyStones: { thuyTinh: 2, tinhHong: 3 },
    };
  }
  if (rem === 0) {
    return {
      count,
      label: '1 món Thiên Hoàng ngẫu nhiên + 25 vạn + 20 mảnh SHXT + 3 Thủy Tinh + 6 Tinh Hồng',
      money: 250_000,
      shxtPieces: 20,
      classicSuite: CLASSIC_SUITE_THIENHOANG,
      tayTuyStones: { thuyTinh: 3, tinhHong: 6 },
    };
  }
  return undefined;
}

/** Danh sách mốc thưởng hiển thị trên UI Dã Tẩu (các mốc định kỳ quanh tiến độ hiện tại + các mốc lớn). */
export function getDaTauMilestonesFor(totalCompleted: number, claimed: readonly number[] = []): DaTauMilestoneSpec[] {
  const maxPeriodic = Math.max(200, Math.ceil((totalCompleted + 1) / 100) * 100);
  const byCount = new Map<number, DaTauMilestoneSpec>();
  for (let base = 0; base < maxPeriodic; base += 100) {
    for (const off of [50, 70, 100]) {
      const c = base + off;
      const spec = findDaTauMilestoneSpec(c);
      if (spec) byCount.set(c, spec);
    }
  }
  for (const c of claimed) {
    if (!byCount.has(c)) {
      const spec = findDaTauMilestoneSpec(c);
      if (spec) byCount.set(c, spec);
    }
  }
  for (const m of DATAU_MILESTONES) byCount.set(m.count, m);
  return [...byCount.values()].sort((a, b) => a.count - b.count);
}

function pickTrainMap(level: number, rng: () => number, avoidMapId?: number): number {
  const lv = Math.max(10, Math.floor(level));
  const candidates: { id: number; lo: number; hi: number; mid: number }[] = [];
  for (const [idStr, band] of Object.entries(SPAWN_LEVEL_BANDS)) {
    const id = Number(idStr);
    const map = MAPS[id];
    if (!map || map.enabled === false || map.safe || isNoAutoReturnMap(id)) continue;
    if (map.type !== 'Field' && map.type !== 'Cave') continue;
    const [lo, hi] = band;
    candidates.push({ id, lo, hi, mid: (lo + hi) / 2 });
  }
  const pickFrom = (list: { id: number }[]) => {
    const filtered = avoidMapId ? list.filter(c => c.id !== avoidMapId) : list;
    const pool = filtered.length ? filtered : list;
    return pool[Math.floor(rng() * pool.length)].id;
  };

  const gap = trainingLevelGap(lv);

  // Ưu tiên 1: bản đồ có cấp trung bình quái thấp hơn nhân vật theo khoảng chênh mục tiêu
  const preferred = candidates.filter(c => c.mid <= lv - gap.min && c.mid >= lv - gap.max);
  if (preferred.length) return pickFrom(preferred);

  // Ưu tiên 2: bản đồ thấp hơn >= gap.min cấp, lấy tầng cao nhất gần nhất trong nhóm này
  const belowGap = candidates.filter(c => c.mid <= lv - gap.min);
  if (belowGap.length) {
    const topMid = Math.max(...belowGap.map(c => c.mid));
    return pickFrom(belowGap.filter(c => c.mid >= topMid - (gap.max - gap.min)));
  }

  // Fallback cấp thấp (10..28): chọn map có quái thấp nhất
  const below = candidates.filter(c => c.lo <= lv);
  if (below.length) {
    const minMid = Math.min(...below.map(c => c.mid));
    return pickFrom(below.filter(c => c.mid <= minMid + 5));
  }
  return 2;
}

/** Sinh ngẫu nhiên 1 nhiệm vụ Dã Tẩu phù hợp cấp độ nhân vật (có thể tránh bản đồ vừa hủy). */
export function rollDaTauQuest(level: number, rng: () => number = Math.random, avoidMapId?: number): DaTauQuest {
  const lv = Math.max(10, Math.floor(level));
  const roll = rng();
  const baseExp = Math.max(20_000, lv * 2_500);
  const baseMoney = Math.max(5_000, lv * 400);

  if (roll < 0.30) {
    const mapId = pickTrainMap(lv, rng, avoidMapId);
    const mapName = MAPS[mapId]?.name ?? `Map ${mapId}`;
    const target = lv < 20
      ? 10 + Math.floor(rng() * 9)
      : lv < 40
        ? 12 + Math.floor(rng() * 11)
        : 15 + Math.floor(rng() * 16);
    return {
      id: `kill-${Date.now()}-${Math.floor(rng() * 1000)}`,
      kind: 'kill',
      title: `Tiêu diệt quái tại ${mapName}`,
      desc: `Đến ${mapName} tiêu diệt ${target} quái vật rồi quay về báo tin cho Dã Tẩu.`,
      mapId,
      target,
      progress: 0,
      rewardExp: Math.round(baseExp * 1.15),
      rewardMoney: baseMoney,
    };
  }
  if (roll < 0.50) {
    const mapId = pickTrainMap(lv, rng, avoidMapId);
    const mapName = MAPS[mapId]?.name ?? `Map ${mapId}`;
    const target = 1 + Math.floor(rng() * 3); // 1..3 mật đồ
    return {
      id: `mapfind-${Date.now()}-${Math.floor(rng() * 1000)}`,
      kind: 'map_find',
      title: `Tìm Địa Đồ Chí tại ${mapName}`,
      desc: `Đánh quái tại ${mapName} để thu thập ${target} mảnh Địa Đồ Chí.`,
      mapId,
      target,
      progress: 0,
      rewardExp: Math.round(baseExp * 1.25),
      rewardMoney: Math.round(baseMoney * 1.1),
    };
  }
  if (roll < 0.68) {
    const target = lv < 30 ? Math.max(4_000, lv * 600) : Math.max(10_000, lv * 1_200);
    return {
      id: `exp-${Date.now()}-${Math.floor(rng() * 1000)}`,
      kind: 'exp',
      title: 'Rèn luyện tích lũy kinh nghiệm',
      desc: `Tích lũy thêm ${target.toLocaleString('vi-VN')} điểm kinh nghiệm từ luyện công hoặc hoạt động.`,
      target,
      progress: 0,
      rewardExp: baseExp,
      rewardMoney: Math.round(baseMoney * 1.2),
    };
  }
  if (roll < 0.86) {
    const candidates = getDaTauGroup1Candidates(lv);
    const itemId = candidates[Math.min(candidates.length - 1, Math.floor(rng() * candidates.length))] ?? 'ring-0-1';
    const itemName = ITEMS[itemId]?.name ?? itemId;
    return {
      id: `item-${Date.now()}-${Math.floor(rng() * 1000)}`,
      kind: 'item',
      title: `Tìm ${itemName}`,
      desc: `Tìm 1 cái ${itemName} giao cho Bạch Bào Tẩu để hoàn thành nhiệm vụ.`,
      itemId,
      target: 1,
      progress: 0,
      rewardExp: Math.round(baseExp * 1.2),
      rewardMoney: Math.round(baseMoney * 1.15),
    };
  }
  const targetMoney = Math.min(DATAU_MONEY_MAX, Math.max(1_000, Math.round(lv * 250 / 1000) * 1000));
  return {
    id: `money-${Date.now()}-${Math.floor(rng() * 1000)}`,
    kind: 'money',
    title: 'Ủng hộ ngân lượng nghĩa quân',
    desc: `Giao nộp ${targetMoney.toLocaleString('vi-VN')} lượng cho Bạch Bào Tẩu để hoàn thành nhiệm vụ.`,
    target: targetMoney,
    progress: 0,
    rewardExp: Math.round(baseExp * 1.3),
    rewardMoney: Math.round(targetMoney * 0.4),
  };
}
