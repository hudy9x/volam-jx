import type { Element } from '../characters/factions.js';
import { monsterCurve } from '../formulas/monster.js';
import { MAPS } from '../maps/index.js';
import { TOWN_NPCS } from '../npcs/towns.js';

export const SATTHU_MIN_LEVEL = 80;
export const SATTHU_MAX_PER_DAY = 20;
export const SATTHU_EXP = 150_000;
export const SATTHU_RESPAWN_MS = 110_000;
/** Hai bậc boss: cấp 80–89 gặp boss cấp 80, cấp 90+ gặp boss cấp 90 (cấp nhận tối thiểu vẫn là 80). */
export type SatThuTier = 80 | 90;
/** HP boss = Sinh lực quái thường cùng cấp × hệ số này (đủ để đội 3–4 người hạ trong ~1–1,5 phút; solo rất khó → hủy hoặc tổ đội). */
export const SATTHU_HP_MUL = 12;
/** Sát thương boss = sát thương quái thường cùng cấp × [min, max]. */
export const SATTHU_DAMAGE_MUL: readonly [number, number] = [3, 4.5];
export const SATTHU_RESIST = 15;

export function satThuTierForLevel(level: number): SatThuTier {
  return level >= 90 ? 90 : 80;
}

export interface SatThuBossStats { level: SatThuTier; hp: number; damage: [number, number]; resist: number }

export function satThuBossStats(tier: SatThuTier): SatThuBossStats {
  const c = monsterCurve(tier);
  return {
    level: tier,
    hp: c.life * SATTHU_HP_MUL,
    damage: [Math.round(c.damage * SATTHU_DAMAGE_MUL[0]), Math.round(c.damage * SATTHU_DAMAGE_MUL[1])],
    resist: SATTHU_RESIST,
  };
}
/** Khoảng cách isometric tối đa để nhận nhiệm vụ hoặc dịch chuyển tại Nhiếp Thí Trần trong thành. */
/** Thưởng cho người cùng mục tiêu từng đứng gần boss (≤ range) trong cửa sổ này trước lúc boss chết. */
export const SATTHU_REWARD_RANGE = 1500;
export const SATTHU_REWARD_WINDOW_MS = 60_000;
export const SATTHU_NPC_RANGE = 180;

/** Trả về tọa độ gốc (trước khi snap) và tên của NPC Nhiếp Thí Trần nếu `mapId` là thành thị an toàn có NPC này. */
export function getSatThuNpcRawPos(mapId: number): { x: number; y: number; name: string } | null {
  const map = MAPS[mapId];
  if (!map?.safe) return null;
  const npc = TOWN_NPCS[mapId]?.find(n => n.action === 'satthu');
  if (!npc) return null;
  return {
    x: map.raw.entry.x + npc.dx,
    y: map.raw.entry.y + npc.dy,
    name: npc.name,
  };
}

export interface SatThuBossSpec {
  id: number;
  name: string;
  element: Element;
  sprite: string;
  mapId: number;
  /** Tỉ lệ vị trí trên kích thước map (0..1) để đặt phân tán và luôn snap nearestWalkable. */
  rx: number;
  ry: number;
}

/** 20 Boss Sát Thủ (bậc 80/90, xem `satThuBossTier`) tại 5 bản đồ luyện công (sat-thu.md). Sprite chọn từ NPC_SHEETS có thật. */
export const SATTHU_BOSSES: readonly SatThuBossSpec[] = [
  // Trường Bạch sơn Nam (321)
  { id: 1, name: 'Vạn Hồ Tinh', element: 'kim', sprite: 'enemy126', mapId: 321, rx: 0.28, ry: 0.30 },
  { id: 2, name: 'Bảo Triệt Sơn', element: 'moc', sprite: 'enemy130', mapId: 321, rx: 0.42, ry: 0.35 },
  { id: 3, name: 'Phan Ngạt Nhạn', element: 'thuy', sprite: 'enemy131', mapId: 321, rx: 0.38, ry: 0.65 },
  { id: 4, name: 'Liên Hình Thái', element: 'hoa', sprite: 'enemy132', mapId: 321, rx: 0.65, ry: 0.45 },
  // Sa Mạc 1 (225)
  { id: 5, name: 'Cam Chánh Cô', element: 'tho', sprite: 'enemy133', mapId: 225, rx: 0.62, ry: 0.58 },
  { id: 6, name: 'Dương Phong Dật', element: 'kim', sprite: 'enemy134', mapId: 225, rx: 0.48, ry: 0.68 },
  { id: 7, name: 'Vũ Nhất Thế', element: 'moc', sprite: 'enemy135', mapId: 225, rx: 0.32, ry: 0.52 },
  { id: 8, name: 'Hà Sinh Vong', element: 'thuy', sprite: 'enemy136', mapId: 225, rx: 0.50, ry: 0.36 },
  // Tiến Cúc động (93)
  { id: 9, name: 'Giả Giới Nhân', element: 'hoa', sprite: 'enemy137', mapId: 93, rx: 0.55, ry: 0.62 },
  { id: 10, name: 'Trịnh Cửu Nhật', element: 'tho', sprite: 'enemy138', mapId: 93, rx: 0.52, ry: 0.38 },
  { id: 11, name: 'Chu Sở Bá', element: 'kim', sprite: 'enemy139', mapId: 93, rx: 0.68, ry: 0.54 },
  { id: 12, name: 'Trang Minh Trung', element: 'moc', sprite: 'enemy140', mapId: 93, rx: 0.38, ry: 0.48 },
  // Khoả Lang động (75)
  { id: 13, name: 'Tăng Chỉ Oán', element: 'thuy', sprite: 'enemy126', mapId: 75, rx: 0.46, ry: 0.56 },
  { id: 14, name: 'Vệ Biên Thành', element: 'hoa', sprite: 'enemy130', mapId: 75, rx: 0.58, ry: 0.44 },
  { id: 15, name: 'Cố Thủ Đằng', element: 'tho', sprite: 'enemy131', mapId: 75, rx: 0.68, ry: 0.58 },
  { id: 16, name: 'Gia Cát Kinh Hồng', element: 'kim', sprite: 'enemy132', mapId: 75, rx: 0.35, ry: 0.46 },
  // Mạc Cao Quật (340)
  { id: 17, name: 'Trử Thiên Mẫn', element: 'moc', sprite: 'enemy133', mapId: 340, rx: 0.34, ry: 0.42 },
  { id: 18, name: 'Đoạn Lăng Nguyệt', element: 'thuy', sprite: 'enemy134', mapId: 340, rx: 0.56, ry: 0.52 },
  { id: 19, name: 'Nhậm Thương Khung', element: 'hoa', sprite: 'enemy135', mapId: 340, rx: 0.68, ry: 0.55 },
  { id: 20, name: 'Tả Dật Minh', element: 'tho', sprite: 'enemy136', mapId: 340, rx: 0.42, ry: 0.38 },
];

/** Bậc của từng boss theo bản đồ: 321 & 225 → cấp 80; 93, 75 & 340 → cấp 90. */
export function satThuBossTier(spec: SatThuBossSpec): SatThuTier {
  return spec.mapId === 321 || spec.mapId === 225 ? 80 : 90;
}

export const SATTHU_BY_ID: Record<number, SatThuBossSpec> = Object.fromEntries(SATTHU_BOSSES.map(b => [b.id, b]));
export const SATTHU_BY_MAP: Record<number, SatThuBossSpec[]> = SATTHU_BOSSES.reduce<Record<number, SatThuBossSpec[]>>((acc, b) => {
  (acc[b.mapId] ??= []).push(b);
  return acc;
}, {});
