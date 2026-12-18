// Bí kíp sold at Kỳ Trân Các (user request 2026-11-12): right click (or keys 1–9) to use.
//  - Bí kíp 90 / 120 / 150: the next skill of that tier of the own faction appears (in learning order). The skills of these
//    tiers no longer appear by themselves at their level (skills/core/learning.ts TIER_BOOKS; world/progress.ts).
//  - Đại thành bí kíp 90 / 120 / 150: one learned skill of that tier (the lowest) goes to level 20.
// The original has the same items (DATA magicscript.txt "Võ Lâm Mật Tịch"…, script/item/skillbook.lua "Đại Thành Bí Kíp" gives
// level 20); names, prices and the automatic choice are ours (CHỌN). Icons: the original mật tịch sprites.
import type { ItemDef } from './items.js';

export type BookTier = 90 | 120 | 150;
export type BookEffect = {
  tier: BookTier;
  kind: 'learn' | 'master';
  skillId?: number;
  faction?: string;
  factionName?: string;
  branch?: string;
  skillName?: string;
};

export interface SkillBookSpec {
  tier: BookTier;
  skillId: number;
  faction: string;
  factionName: string;
  branch?: string;
  skillName: string;
}

const TIERS: readonly BookTier[] = [90, 120, 150];
/** Prices in lượng (CHỌN). */
const PRICE = { learn: { 90: 100_000, 120: 100_000, 150: 100_000 }, master: { 90: 1_000_000, 120: 2_000_000, 150: 3_000_000 } };

const LEARN_ICON_BY_TIER: Record<BookTier, string> = {
  90: 'items/obj_item_lection',
  120: 'items/book_120_stunt',
  150: 'items/book_150_miji',
};

/**
 * 82 bí kíp võ công chia nhỏ theo từng kỹ năng cấp 90 / 120 / 150 của 13 môn phái
 * (khớp 100% với `learnTiers(fk)` trong `characters/factions.ts`).
 * Cấp 120 của các phái chỉ có 1 chiêu sẽ không ghi `branch`.
 */
export const SKILL_BOOK_SPECS: readonly SkillBookSpec[] = [
  // Thiếu Lâm (shaolin)
  { tier: 90, skillId: 318, faction: 'shaolin', factionName: 'Thiếu Lâm', branch: 'Quyền', skillName: 'Đạt Ma Độ Giang' },
  { tier: 90, skillId: 319, faction: 'shaolin', factionName: 'Thiếu Lâm', branch: 'Côn', skillName: 'Hoành Tảo Thiên Quân' },
  { tier: 90, skillId: 321, faction: 'shaolin', factionName: 'Thiếu Lâm', branch: 'Đao', skillName: 'Vô Tướng Trảm' },
  { tier: 120, skillId: 709, faction: 'shaolin', factionName: 'Thiếu Lâm', skillName: 'Đại Thừa Như Lai Chú' },
  { tier: 150, skillId: 1055, faction: 'shaolin', factionName: 'Thiếu Lâm', branch: 'Quyền', skillName: 'Đại Lực Kim Cang Chưởng' },
  { tier: 150, skillId: 1056, faction: 'shaolin', factionName: 'Thiếu Lâm', branch: 'Côn', skillName: 'Vi Đà Hiến Xử' },
  { tier: 150, skillId: 1057, faction: 'shaolin', factionName: 'Thiếu Lâm', branch: 'Đao', skillName: 'Tam Giới Quy Thiền' },

  // Thiên Vương (tianwang)
  { tier: 90, skillId: 322, faction: 'tianwang', factionName: 'Thiên Vương', branch: 'Đao', skillName: 'Phá Thiên Trảm' },
  { tier: 90, skillId: 323, faction: 'tianwang', factionName: 'Thiên Vương', branch: 'Thương', skillName: 'Truy Tinh Trục Nguyệt' },
  { tier: 90, skillId: 325, faction: 'tianwang', factionName: 'Thiên Vương', branch: 'Chùy', skillName: 'Truy Phong Quyết' },
  { tier: 120, skillId: 708, faction: 'tianwang', factionName: 'Thiên Vương', skillName: 'Đảo Hư Thiên' },
  { tier: 150, skillId: 1058, faction: 'tianwang', factionName: 'Thiên Vương', branch: 'Đao', skillName: 'Hào Hùng Trảm' },
  { tier: 150, skillId: 1059, faction: 'tianwang', factionName: 'Thiên Vương', branch: 'Chùy', skillName: 'Tung Hoành Bát Hoang' },
  { tier: 150, skillId: 1060, faction: 'tianwang', factionName: 'Thiên Vương', branch: 'Thương', skillName: 'Bá Vương Tạm Kim' },

  // Đường Môn (tangmen)
  { tier: 90, skillId: 339, faction: 'tangmen', factionName: 'Đường Môn', branch: 'Phi đao', skillName: 'Nhiếp Hồn Nguyệt ảnh' },
  { tier: 90, skillId: 302, faction: 'tangmen', factionName: 'Đường Môn', branch: 'Tụ tiễn', skillName: 'Bạo Vũ Lê Hoa' },
  { tier: 90, skillId: 342, faction: 'tangmen', factionName: 'Đường Môn', branch: 'Phi tiêu', skillName: 'Cửu Cung Phi Tinh' },
  { tier: 90, skillId: 351, faction: 'tangmen', factionName: 'Đường Môn', branch: 'Bẫy', skillName: 'Loạn Hoàn Kích' },
  { tier: 120, skillId: 710, faction: 'tangmen', factionName: 'Đường Môn', skillName: 'Mê ảnh Tung' },
  { tier: 150, skillId: 1069, faction: 'tangmen', factionName: 'Đường Môn', branch: 'Phi đao', skillName: 'Vô ảnh Xuyên' },
  { tier: 150, skillId: 1070, faction: 'tangmen', factionName: 'Đường Môn', branch: 'Tụ tiễn', skillName: 'Thiết Liên Tứ Sát' },
  { tier: 150, skillId: 1071, faction: 'tangmen', factionName: 'Đường Môn', branch: 'Phi tiêu', skillName: 'Càn Khôn Nhất Trịch' },
  { tier: 150, skillId: 1110, faction: 'tangmen', factionName: 'Đường Môn', branch: 'Bẫy', skillName: 'Tích Lịch Loạn Hoàn Kích' },

  // Ngũ Độc (wudu)
  { tier: 90, skillId: 353, faction: 'wudu', factionName: 'Ngũ Độc', branch: 'Chưởng', skillName: 'Âm Phong Thực Cốt' },
  { tier: 90, skillId: 355, faction: 'wudu', factionName: 'Ngũ Độc', branch: 'Đao', skillName: 'Huyền Âm Trảm' },
  { tier: 90, skillId: 390, faction: 'wudu', factionName: 'Ngũ Độc', branch: 'Bùa', skillName: 'Đoạn Cân Hủ Cốt' },
  { tier: 120, skillId: 711, faction: 'wudu', factionName: 'Ngũ Độc', branch: 'Chưởng', skillName: 'Hấp Tinh Yểm' },
  { tier: 120, skillId: 1232, faction: 'wudu', factionName: 'Ngũ Độc', branch: 'Bùa', skillName: 'Hồn ảnh Tùng Sanh' },
  { tier: 150, skillId: 1066, faction: 'wudu', factionName: 'Ngũ Độc', branch: 'Chưởng', skillName: 'Hình Tiêu Cốt Lập' },
  { tier: 150, skillId: 1067, faction: 'wudu', factionName: 'Ngũ Độc', branch: 'Đao', skillName: 'U Hồn Phệ ảnh' },

  // Nga My (emei)
  { tier: 90, skillId: 328, faction: 'emei', factionName: 'Nga My', branch: 'Kiếm', skillName: 'Tam Nga Tề Tuyết' },
  { tier: 90, skillId: 380, faction: 'emei', factionName: 'Nga My', branch: 'Chưởng', skillName: 'Phong Sương Toái ảnh' },
  { tier: 90, skillId: 332, faction: 'emei', factionName: 'Nga My', branch: 'Phụ trợ', skillName: 'Phổ Độ Chúng Sinh' },
  { tier: 120, skillId: 712, faction: 'emei', factionName: 'Nga My', skillName: 'Bế Nguyệt Phất Trần' },
  { tier: 150, skillId: 1061, faction: 'emei', factionName: 'Nga My', branch: 'Kiếm', skillName: 'Kiếm Hoa Vãn Tinh' },
  { tier: 150, skillId: 1062, faction: 'emei', factionName: 'Nga My', branch: 'Chưởng', skillName: 'Băng Vũ Lạc Tinh' },
  { tier: 150, skillId: 1114, faction: 'emei', factionName: 'Nga My', branch: 'Phụ trợ', skillName: 'Ngọc Tuyền Tâm Kinh' },

  // Thúy Yên (cuiyan)
  { tier: 90, skillId: 336, faction: 'cuiyan', factionName: 'Thúy Yên', branch: 'Đao', skillName: 'Băng Tung Vô ảnh' },
  { tier: 90, skillId: 337, faction: 'cuiyan', factionName: 'Thúy Yên', branch: 'Song đao', skillName: 'Băng Tâm Tiên Tử' },
  { tier: 120, skillId: 713, faction: 'cuiyan', factionName: 'Thúy Yên', skillName: 'Ngự Tuyết ẩn' },
  { tier: 150, skillId: 1063, faction: 'cuiyan', factionName: 'Thúy Yên', branch: 'Đao', skillName: 'Băng Tước Hoạt Kỳ' },
  { tier: 150, skillId: 1065, faction: 'cuiyan', factionName: 'Thúy Yên', branch: 'Song đao', skillName: 'Thủy Anh Man Tú' },

  // Cái Bang (gaibang)
  { tier: 90, skillId: 357, faction: 'gaibang', factionName: 'Cái Bang', branch: 'Chưởng', skillName: 'Phi Long Tại Thiên' },
  { tier: 90, skillId: 359, faction: 'gaibang', factionName: 'Cái Bang', branch: 'Bổng', skillName: 'Thiên Hạ Vô Cẩu' },
  { tier: 120, skillId: 714, faction: 'gaibang', factionName: 'Cái Bang', skillName: 'Hỗn Thiên Khí Công' },
  { tier: 150, skillId: 1072, faction: 'gaibang', factionName: 'Cái Bang', branch: 'Chưởng', skillName: 'Ngũ Diệu Càn Khôn' },
  { tier: 150, skillId: 1073, faction: 'gaibang', factionName: 'Cái Bang', branch: 'Chưởng', skillName: 'Thời Thặng Lục Long' },
  { tier: 150, skillId: 1074, faction: 'gaibang', factionName: 'Cái Bang', branch: 'Bổng', skillName: 'Bổng Huýnh Lược Địa' },

  // Thiên Nhẫn (tianren)
  { tier: 90, skillId: 361, faction: 'tianren', factionName: 'Thiên Nhẫn', branch: 'Thương', skillName: 'Vân Long Kích' },
  { tier: 90, skillId: 362, faction: 'tianren', factionName: 'Thiên Nhẫn', branch: 'Chưởng', skillName: 'Thiên Ngoại Lưu Tinh' },
  { tier: 90, skillId: 391, faction: 'tianren', factionName: 'Thiên Nhẫn', branch: 'Bùa', skillName: 'Nhiếp Hồn Loạn Tâm' },
  { tier: 120, skillId: 715, faction: 'tianren', factionName: 'Thiên Nhẫn', skillName: 'Ma Âm Phệ Phách' },
  { tier: 150, skillId: 1075, faction: 'tianren', factionName: 'Thiên Nhẫn', branch: 'Thương', skillName: 'Giang Hải Nộ Lan' },
  { tier: 150, skillId: 1076, faction: 'tianren', factionName: 'Thiên Nhẫn', branch: 'Chưởng', skillName: 'Tật Hỏa Liệu Nguyên' },

  // Võ Đang (wudang)
  { tier: 90, skillId: 365, faction: 'wudang', factionName: 'Võ Đang', branch: 'Khí', skillName: 'Thiên Địa Vô Cực' },
  { tier: 90, skillId: 368, faction: 'wudang', factionName: 'Võ Đang', branch: 'Kiếm', skillName: 'Nhân Kiếm Hợp Nhất' },
  { tier: 120, skillId: 716, faction: 'wudang', factionName: 'Võ Đang', skillName: 'Xuất ứ Bất Nhiễm' },
  { tier: 150, skillId: 1078, faction: 'wudang', factionName: 'Võ Đang', branch: 'Khí', skillName: 'Tạo Hóa Thái Thanh' },
  { tier: 150, skillId: 1079, faction: 'wudang', factionName: 'Võ Đang', branch: 'Kiếm', skillName: 'Kiếm Thùy Tinh Hà' },
  { tier: 150, skillId: 1105, faction: 'wudang', factionName: 'Võ Đang', branch: 'Kiếm', skillName: 'Kiếm Vũ Diệu Nguyệt' },

  // Côn Lôn (kunlun)
  { tier: 90, skillId: 372, faction: 'kunlun', factionName: 'Côn Lôn', branch: 'Đao', skillName: 'Ngạo Tuyết Tiêu Phong' },
  { tier: 90, skillId: 375, faction: 'kunlun', factionName: 'Côn Lôn', branch: 'Kiếm', skillName: 'Lôi động Cửu Thiên' },
  { tier: 90, skillId: 394, faction: 'kunlun', factionName: 'Côn Lôn', branch: 'Bùa', skillName: 'Túy Tiên Tá Cốt' },
  { tier: 120, skillId: 717, faction: 'kunlun', factionName: 'Côn Lôn', skillName: 'Lưỡng Nghi Chân Khí' },
  { tier: 150, skillId: 1080, faction: 'kunlun', factionName: 'Côn Lôn', branch: 'Đao', skillName: 'Cửu Thiên Cương Phong' },
  { tier: 150, skillId: 1081, faction: 'kunlun', factionName: 'Côn Lôn', branch: 'Kiếm', skillName: 'Thiên Lôi Chấn Nhạc' },
  { tier: 150, skillId: 1108, faction: 'kunlun', factionName: 'Côn Lôn', branch: 'Bùa', skillName: 'Phong Minh Ngọc Toái' },

  // Hoa Sơn (huashan)
  { tier: 90, skillId: 1364, faction: 'huashan', factionName: 'Hoa Sơn', branch: 'Kiếm', skillName: 'Đoạt Mệnh Liên Hoàn Tam Tiên Kiếm' },
  { tier: 90, skillId: 1382, faction: 'huashan', factionName: 'Hoa Sơn', branch: 'Khí', skillName: 'Phách Thạch Phá Ngọc' },
  { tier: 120, skillId: 1365, faction: 'huashan', factionName: 'Hoa Sơn', skillName: 'Tử Hà Kiếm Khí' },
  { tier: 150, skillId: 1369, faction: 'huashan', factionName: 'Hoa Sơn', branch: 'Kiếm', skillName: 'Cửu Kiếm Hợp Nhất' },
  { tier: 150, skillId: 1384, faction: 'huashan', factionName: 'Hoa Sơn', branch: 'Khí', skillName: 'Thần Quang Toàn Nhiễu' },

  // Vũ Hồn (vuhontang)
  { tier: 90, skillId: 1983, faction: 'vuhontang', factionName: 'Vũ Hồn', branch: 'Đao', skillName: 'Khát ẩm Hung Nô Huyết' },
  { tier: 90, skillId: 1967, faction: 'vuhontang', factionName: 'Vũ Hồn', branch: 'Khiên', skillName: 'Trấn Biên Thùy' },
  { tier: 120, skillId: 1984, faction: 'vuhontang', factionName: 'Vũ Hồn', skillName: 'Trung Vu Lưu Phong' },
  { tier: 150, skillId: 1985, faction: 'vuhontang', factionName: 'Vũ Hồn', branch: 'Đao', skillName: 'Trừ Gian Diệt Nịnh' },
  { tier: 150, skillId: 1969, faction: 'vuhontang', factionName: 'Vũ Hồn', branch: 'Khiên', skillName: 'Huy Sư Diệt Lỗ' },

  // Tiêu Dao (xiaoyao)
  { tier: 90, skillId: 2124, faction: 'xiaoyao', factionName: 'Tiêu Dao', branch: 'Kiếm', skillName: 'Kiếm Quyết Phù Vân' },
  { tier: 90, skillId: 2141, faction: 'xiaoyao', factionName: 'Tiêu Dao', branch: 'Quạt', skillName: 'Cao Sơn Lưu Thủy' },
  { tier: 120, skillId: 2127, faction: 'xiaoyao', factionName: 'Tiêu Dao', skillName: 'Ăn Uống No Say' },
  { tier: 150, skillId: 2129, faction: 'xiaoyao', factionName: 'Tiêu Dao', branch: 'Kiếm', skillName: 'Thập Bộ Nhất Sát' },
  { tier: 150, skillId: 2142, faction: 'xiaoyao', factionName: 'Tiêu Dao', branch: 'Quạt', skillName: 'Mai Hoa Tam Lộng' },
];

export const skillBookIdFor = (tier: BookTier, skillId: number): string => `book-${tier}-${skillId}`;

const skillBook = (spec: SkillBookSpec): ItemDef & { book: BookEffect } => ({
  id: skillBookIdFor(spec.tier, spec.skillId),
  kind: 'book',
  type: 0,
  level: 1,
  name: `Bí kíp võ công cấp ${spec.tier}`,
  icon: LEARN_ICON_BY_TIER[spec.tier],
  price: PRICE.learn[spec.tier],
  size: [1, 1],
  desc: `Chuột phải để dùng: lĩnh ngộ kỹ năng ${spec.skillName} (${spec.factionName}${spec.branch ? ` — hệ ${spec.branch}` : ''}).`,
  base: [],
  req: [['requirelevel', spec.tier === 90 ? 80 : spec.tier]],
  book: {
    tier: spec.tier,
    kind: 'learn',
    skillId: spec.skillId,
    faction: spec.faction,
    factionName: spec.factionName,
    ...(spec.branch ? { branch: spec.branch } : {}),
    skillName: spec.skillName,
  },
});

const legacyBook = (tier: BookTier, kind: 'learn' | 'master'): ItemDef & { book: BookEffect } => ({
  id: `book-${kind}-${tier}`, kind: 'book', type: 0, level: 1,
  name: kind === 'learn' ? `Bí kíp kỹ năng cấp ${tier}` : `Đại thành bí kíp ${tier}`,
  icon: kind === 'learn' ? LEARN_ICON_BY_TIER[tier] : 'items/obj_item_lection02',
  price: PRICE[kind][tier], size: [1, 1],
  desc: kind === 'learn'
    ? `Chuột phải để dùng: lĩnh ngộ thêm một kỹ năng cấp ${tier} của môn phái (theo thứ tự).`
    : `Chuột phải để dùng: một kỹ năng cấp ${tier} đã học (cấp thấp nhất) đạt ngay cấp 20.`,
  base: [], req: [['requirelevel', tier === 90 ? 80 : tier]], book: { tier, kind },
});

export const SKILL_BOOK_ITEMS: (ItemDef & { book: BookEffect })[] = SKILL_BOOK_SPECS.map(skillBook);
export const SKILL_BOOK_IDS: readonly string[] = SKILL_BOOK_ITEMS.map(b => b.id);
export const MASTER_BOOK_ITEMS: (ItemDef & { book: BookEffect })[] = TIERS.map(t => legacyBook(t, 'master'));
export const LEGACY_LEARN_BOOK_ITEMS: (ItemDef & { book: BookEffect })[] = TIERS.map(t => legacyBook(t, 'learn'));

export function skillBooksForFaction(faction: string, tier?: BookTier): (ItemDef & { book: BookEffect })[] {
  return SKILL_BOOK_ITEMS.filter(b => b.book.faction === faction && (tier === undefined || b.book.tier === tier));
}

export const BOOK_ITEMS = [...SKILL_BOOK_ITEMS, ...MASTER_BOOK_ITEMS, ...LEGACY_LEARN_BOOK_ITEMS];

// Lệnh bài (items/token.ts): its row lives here, with no imports, so items.ts can list it without an import cycle.
// Kỳ Trân Các sells it for 1 lượng (USER 2026-11-13: lệnh bài cho GM); selling it back gives 0.
export const TOKEN_ITEM_ID = 'token-lenhbai';

export const TOKEN_ITEM: ItemDef = {
  id: TOKEN_ITEM_ID, kind: 'token', type: 0, level: 1, name: 'Lệnh bài tân thủ', icon: 'items/taskobj126', price: 1, size: [1, 1],
  desc: 'Chuột phải để mở: thăng cấp 150, nhận kinh nghiệm, học kỹ năng cấp 90 / 120 / 150, nhận ngân lượng, nhận bộ hoàng kim môn phái.',
  base: [], req: [],
};

/**
 * Thổ Địa Phù vĩnh cửu (USER 2026-11-13): the original Thổ địa phù (settings/item/townportal.txt: \spr\item\special\
 * Obj_TownPortal.spr, giá 500, "Một loại bùa pháp, giúp bạn mau chóng đến nơi muốn đến.") but never used up. Right click =
 * back to the nearest city (maps/index.ts nearestTown; Biện Kinh by default). Every character carries one (world/token.ts).
 */
export const TOWN_PORTAL_ID = 'townportal-forever';
export const TOWN_PORTAL_ITEM: ItemDef = {
  id: TOWN_PORTAL_ID, kind: 'portal', type: 0, level: 1, name: 'Thổ Địa Phù (vĩnh cửu)', icon: 'items/obj_townportal', price: 500,
  size: [1, 1], desc: 'Một loại bùa pháp, giúp bạn mau chóng đến nơi muốn đến. Bán tại Chủ tiệm tạp hóa. Chuột phải: về thành thị gần nhất (mặc định Biện Kinh). Không mất khi dùng.',
  base: [], req: [],
};

/**
 * Càn Khôn Giới Chỉ (USER 2026-11-13): the SHXT mod ring (settings/item/004/goldequip.txt row 428, obj-ring10, "Uẩn Hàm Cường Đại
 * Thần Bí Lực Lượng Giới Chỉ!"; magicattrib_ge 129 indestructible_b 1 + 131 allskill_v 2 = võ công vốn có +2 cấp). On top of the
 * data the user asked that it turns on every hidden line of the worn pieces (`revealHidden`, our rule). Given by the lệnh bài.
 */
export const CANKHON_RING_ID = 'ring-cankhon';
export const CANKHON_RING: ItemDef = {
  id: CANKHON_RING_ID, kind: 'ring', type: 0, level: 10, name: 'Càn Khôn Giới Chỉ', icon: 'items/obj-ring10', price: 0, size: [1, 1],
  desc: 'Uẩn Hàm Cường Đại Thần Bí Lực Lượng Giới Chỉ! Khi đeo: kích hoạt toàn bộ thuộc tính ẩn của trang bị đang mặc.',
  base: [], req: [], fixedMagic: [['indestructible_b', 1, 0], ['allskill_v', 2, 0]], revealHidden: true,
};
