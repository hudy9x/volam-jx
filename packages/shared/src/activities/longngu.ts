import type { Element } from '../characters/factions.js';
import { monsterCurve } from '../formulas/monster.js';
import { CLASSIC_SUITE_THIENHOANG } from '../items/classic-gold.js';
import { MAPS } from '../maps/index.js';
import { TOWN_NPCS } from '../npcs/towns.js';
import type { LongNguBranch } from './types.js';

export const LONGNGU_MIN_LEVEL = 20;
export const LONGNGU_NPC_RANGE = 180;
export const LONGNGU_RESPAWN_MS = 30_000;
export const LONGNGU_REWARD_RANGE = 1500;
export const LONGNGU_REWARD_WINDOW_MS = 60_000;

export interface LongNguBranchMeta {
  id: LongNguBranch;
  name: string;
  guide: string;
  desc: string;
}

export const LONGNGU_BRANCHES: readonly LongNguBranchMeta[] = [
  { id: 'chinh', name: 'Chính phái', guide: 'Mạc Sầu', desc: 'Thưởng Giày, Mũ, Dây chuyền Kim Phong + 1 món Thiên Hoàng (6x).' },
  { id: 'trung', name: 'Trung lập', guide: 'Phó Nam Băng', desc: 'Thưởng Bao tay, Áo, Nhẫn Kim Phong + 1 món Thiên Hoàng (6x).' },
  { id: 'ta', name: 'Tà phái', guide: 'Vân Nhi', desc: 'Thưởng Đai lưng, Ngọc bội, Nhẫn Kim Phong + 1 món Thiên Hoàng (6x).' },
];

export interface LongNguStageSpec {
  id: string;
  branch: LongNguBranch;
  /** Chỉ số chặng trong nhánh: 0..4 (ứng với mốc cấp 20, 30, 40, 50, 60). */
  step: number;
  reqLevel: number;
  title: string;
  bossName: string;
  element: Element;
  sprite: string;
  mapId: number;
  x: number;
  y: number;
  rewardExp: number;
  /** Định danh trang bị Kim Phong thưởng cố định (nếu có). */
  rewardItemId?: string;
  /** Thưởng 1 món ngẫu nhiên trong bộ Thiên Hoàng (chặng cấp 60). */
  rewardRandomSuite?: number;
}

export const LONGNGU_STAGES: readonly LongNguStageSpec[] = [
  // Nhánh Chính phái (Mạc Sầu) — tọa độ quy đổi chuẩn từ volam-3005/Server/script/startgame/npcnhiemvu.lua
  { id: 'chinh-20', branch: 'chinh', step: 0, reqLevel: 20, title: 'Thử tài cùng Mạc Sầu', bossName: 'Boss Mạc Sầu', element: 'thuy', sprite: 'enemy173', mapId: 162, x: 14528, y: 2144, rewardExp: 5_000, rewardItemId: 'gold-184' },
  { id: 'chinh-30', branch: 'chinh', step: 1, reqLevel: 30, title: 'Dược Vương cốc truy tung', bossName: 'Boss Giới Lưu Phong', element: 'moc', sprite: 'enemy050', mapId: 140, x: 1344, y: 2976, rewardExp: 10_000, rewardItemId: 'gold-177' },
  { id: 'chinh-40', branch: 'chinh', step: 2, reqLevel: 40, title: 'Hạ sát Tử Đao Hiệp', bossName: 'Boss Tử Đao Hiệp', element: 'kim', sprite: 'enemy024', mapId: 41, x: 12416, y: 4416, rewardExp: 20_000, rewardItemId: 'gold-179' },
  { id: 'chinh-50', branch: 'chinh', step: 3, reqLevel: 50, title: 'Lưu Tiên động trừ Oán Độc', bossName: 'Boss Oán Độc', element: 'hoa', sprite: 'enemy070', mapId: 125, x: 3829, y: 4150, rewardExp: 80_000 },
  { id: 'chinh-60', branch: 'chinh', step: 4, reqLevel: 60, title: 'Giải cứu Mạc Sầu tại Mật đạo', bossName: 'Boss Thần bí Nam trung niên', element: 'tho', sprite: 'enemy201', mapId: 163, x: 5021, y: 595, rewardExp: 300_000, rewardRandomSuite: CLASSIC_SUITE_THIENHOANG },

  // Nhánh Trung lập (Phó Nam Băng)
  { id: 'trung-20', branch: 'trung', step: 0, reqLevel: 20, title: 'La Tiêu sơn chiến Ninh Tướng Quân', bossName: 'Boss Ninh tướng quân', element: 'kim', sprite: 'enemy017', mapId: 176, x: 28608, y: 19216, rewardExp: 5_000, rewardItemId: 'gold-182' },
  { id: 'trung-30', branch: 'trung', step: 1, reqLevel: 30, title: 'Thục Cương sơn phá Lư Thiện Tượng', bossName: 'Boss Lư Thiện Tượng', element: 'tho', sprite: 'enemy127', mapId: 92, x: 9472, y: 13072, rewardExp: 10_000, rewardItemId: 'gold-178' },
  { id: 'trung-40', branch: 'trung', step: 2, reqLevel: 40, title: 'Hoàng Hà Nguyên Đầu đấu Từ Tự Lực', bossName: 'Boss Từ Tự Lực', element: 'thuy', sprite: 'enemy004', mapId: 122, x: 2704, y: 1510, rewardExp: 20_000, rewardItemId: 'gold-180' },
  { id: 'trung-50', branch: 'trung', step: 3, reqLevel: 50, title: 'Tỷ thí Hàn Giang Độc Điếu Tẩu', bossName: 'Boss Hàn Ngư Ông', element: 'moc', sprite: 'enemy110', mapId: 53, x: 14766, y: 1113, rewardExp: 80_000 },
  { id: 'trung-60', branch: 'trung', step: 4, reqLevel: 60, title: 'Thử sức Không Tịch Thần Tăng', bossName: 'Boss Không Tịch', element: 'hoa', sprite: 'enemy200', mapId: 37, x: 11936, y: 9120, rewardExp: 300_000, rewardRandomSuite: CLASSIC_SUITE_THIENHOANG },

  // Nhánh Tà phái (Vân Nhi)
  { id: 'ta-20', branch: 'ta', step: 0, reqLevel: 20, title: 'Phục Ngưu sơn đánh Tiểu Kỳ Nhi', bossName: 'Tiểu Kỳ Nhi', element: 'hoa', sprite: 'enemy143', mapId: 90, x: 9280, y: 8096, rewardExp: 30_000, rewardItemId: 'gold-181' },
  { id: 'ta-30', branch: 'ta', step: 1, reqLevel: 30, title: 'Thanh Thành sơn diệt Hạ Hầu Phục', bossName: 'Hạ Hầu Phục', element: 'kim', sprite: 'enemy050', mapId: 21, x: 35680, y: 12048, rewardExp: 80_000, rewardItemId: 'gold-183' },
  { id: 'ta-40', branch: 'ta', step: 2, reqLevel: 40, title: 'Thục Cương sơn hạ Tiếu Vô Thường', bossName: 'Tiếu Vô Thường', element: 'moc', sprite: 'enemy051', mapId: 92, x: 12544, y: 13312, rewardExp: 280_000, rewardItemId: 'gold-185' },
  { id: 'ta-50', branch: 'ta', step: 3, reqLevel: 50, title: 'Trường Giang Nguyên Đầu trừ Lục Phi', bossName: 'Lục Phi', element: 'thuy', sprite: 'enemy089', mapId: 9, x: 12032, y: 6064, rewardExp: 120_000 },
  { id: 'ta-60', branch: 'ta', step: 4, reqLevel: 60, title: 'Lão Hổ động trảm Liêu Định', bossName: 'Boss Liêu Định', element: 'tho', sprite: 'enemy206', mapId: 123, x: 2075, y: 1246, rewardExp: 300_000, rewardRandomSuite: CLASSIC_SUITE_THIENHOANG },
];

export const LONGNGU_STAGE_BY_ID: Record<string, LongNguStageSpec> = Object.fromEntries(LONGNGU_STAGES.map(s => [s.id, s]));

export function longNguBossStats(reqLevel: number): { level: number; hp: number; damage: [number, number]; resist: number } {
  const c = monsterCurve(reqLevel);
  return {
    level: reqLevel,
    hp: Math.round(c.life * 4),
    damage: [Math.round(c.damage * 1.3), Math.round(c.damage * 1.8)],
    resist: 10,
  };
}

/** Tọa độ gốc (trước khi snap) của NPC Long Ngũ tại thành thị / thôn trấn. */
export function getLongNguNpcRawPos(mapId: number): { x: number; y: number; name: string } | null {
  const map = MAPS[mapId];
  if (!map || (!map.safe && map.type !== 'Country')) return null;
  const npc = TOWN_NPCS[mapId]?.find(n => n.action === 'longngu');
  if (!npc) return null;
  return { x: map.raw.entry.x + npc.dx, y: map.raw.entry.y + npc.dy, name: npc.name };
}

/** Chặng kế tiếp của một nhánh theo số chặng đã hoàn thành (0..5). */
export function nextLongNguStage(branches: Record<LongNguBranch, number>, branch: LongNguBranch): LongNguStageSpec | null {
  const step = Math.max(0, Math.floor(branches[branch] ?? 0));
  return LONGNGU_STAGES.find(s => s.branch === branch && s.step === step) ?? null;
}

/** Chọn nhánh đầu tiên theo thứ tự Chính phái -> Trung lập -> Tà phái mà nhân vật đủ cấp làm chặng kế tiếp (bỏ qua chặng đang tạm hoãn). */
export function pickNextAutoLongNguBranch(
  branches: Record<LongNguBranch, number>,
  level: number,
  skippedStageIds?: ReadonlySet<string>,
): LongNguBranch | null {
  const order: LongNguBranch[] = ['chinh', 'trung', 'ta'];
  for (const b of order) {
    const next = nextLongNguStage(branches, b);
    if (!next || level < next.reqLevel) continue;
    if (skippedStageIds?.has(next.id)) continue;
    return b;
  }
  return null;
}
