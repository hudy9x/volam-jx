// Town NPCs (Thợ rèn, Chủ dược điếm, Xa phu, Bán ngựa) with their original sprites and npcs.txt names. Clicking one
// opens its talk window on the client; the server validates what the chosen action does (buying only in town, …).
import { MAPS } from '../maps/index.js';
import placements from './town-placements.json';
import { applyTownPlacements, type TownPlacementConfig } from './placements.js';

export type NpcAction = 'shop' | 'drug' | 'grocer' | 'kytran' | 'travel' | 'horse' | 'stash' | 'tkRecruit' | 'tkQuartermaster' | 'tkScout' | 'tkGate' | 'satthu' | 'datau' | 'longngu' | 'luckyNumber' | 'phonglangdo' | 'cityTax' | 'taytuy';

export interface TownNpcTalk {
  text: string;
  options: { label: string; toMap: number }[];
}

export interface TownNpc {
  id: string;
  name: string;
  /** Original npc res (tools/gen-assets.ts NPC_RES). */
  res: string;
  action: NpcAction;
  /** Offset from the map entry; snapped onto walkable ground. */
  dx: number;
  dy: number;
  dir: number;
  /** Chiến trường Tống Kim camp owner (for Mộ Binh Quan / Đặc thám / Cổng xuất trận). */
  tkCamp?: 'tong' | 'kim';
  /** Optional custom talk dialog with direct map travel options. */
  talk?: TownNpcTalk;
}

/** What each NPC says (our original-style lines: the NPC scripts are server files, not in the client). */
export const NPC_LINES: Record<NpcAction, { text: string; option: string }> = {
  shop: { text: 'Binh khí, giáp trụ đều do tay ta rèn ra. Khách quan muốn xem món nào?', option: 'Giao dịch' },
  drug: { text: 'Thuốc của bổn tiệm đều là thượng phẩm, trị thương hồi khí rất nhanh. Khách quan cần loại nào?', option: 'Giao dịch' },
  grocer: { text: 'Tiệm tạp hóa có bán Thổ Địa Phù và các vật dụng hành tẩu giang hồ. Khách quan cần mua gì?', option: 'Giao dịch' },
  kytran: { text: 'Kỳ Trân Các có đủ bí kíp võ công thượng thừa. Khách quan muốn xem quyển nào?', option: 'Xem bí kíp' },
  travel: { text: 'Khách quan muốn đi đâu? Ngồi xe của ta, đường xa mấy cũng tới nơi.', option: 'Đi bản đồ khác' },
  horse: { text: 'Ngựa của ta toàn là giống tốt, ngày đi nghìn dặm. Khách quan xem thử con nào?', option: 'Mua ngựa' },
  stash: { text: 'Rương chứa đồ này liên thông giữa mọi nhân vật trong cùng tài khoản. Khách quan cứ yên tâm cất giữ bảo vật.', option: 'Mở rương chứa đồ' },
  tkRecruit: { text: 'Chiến trường Tống Kim đang chiêu mộ hào kiệt (cấp ≥ 60, phí 3.000 lượng). Hiệp sĩ muốn gia nhập phe nào?', option: 'Báo danh chiến trường' },
  tkQuartermaster: { text: 'Ta là Quân Nhu Quan, phụ trách đổi điểm tích lũy Tống Kim lấy kinh nghiệm (1 điểm = 100 EXP).', option: 'Đổi điểm tích lũy' },
  tkScout: { text: 'Tiền tuyến đang giao tranh dữ dội! Ta có thể dẫn đường đưa hiệp sĩ ra thẳng tiền tuyến ngay lập tức.', option: 'Ra thẳng tiền tuyến' },
  tkGate: { text: 'Cổng doanh trại thông ra chiến trường Xung phong. Sau khi vào doanh trại 5 giây có thể xuất trận.', option: 'Xuất trận qua cổng' },
  satthu: { text: 'Ta là Nhiếp Thí Trần. Hiệp sĩ cấp 80+ có thể nhận Nhiệm vụ Sát Thủ (tối đa 20 lần/ngày) hoặc báo danh Vượt Ải (Thách Thức Thời Gian).', option: 'Mở bảng Sát Thủ / Vượt Ải' },
  datau: { text: 'Lão phu là Bạch Bào Tẩu. Hoàn thành chuỗi nhiệm vụ Dã Tẩu mỗi ngày để tích lũy kinh nghiệm, ngân lượng và các mốc thưởng quý hiếm.', option: 'Mở bảng Dã Tẩu' },
  longngu: { text: 'Ta là Long Ngũ. Hiệp sĩ cấp 20+ đã gia nhập môn phái có thể nhận chuỗi Nhiệm vụ Hoàng Kim (Chính phái, Trung lập, Tà phái) để nhận bộ Kim Phong và Thiên Hoàng.', option: 'Mở bảng Nhiệm vụ Long Ngũ' },
  luckyNumber: { text: 'Chọn 3 con số may mắn (0–9) rồi quay ngay! Đúng 1 số có quà, đúng 2 số quà lớn, đúng 3 số trúng Độc Đắc!', option: 'Quay Số Thần Tài' },
  phonglangdo: { text: 'Thuyền vượt sông Phong Lăng Độ khởi hành theo khung giờ cố định. Lên thuyền đánh Thủy Tặc và Thủy Tặc Đầu Lĩnh để nhận thưởng lớn!', option: 'Xem lịch & lên thuyền' },
  cityTax: { text: 'Ta là Quan Thuế (Thái Thú phủ), phụ trách thu và giữ thuế giao thương của thành thị cùng các thôn trấn trực thuộc. Khách quan muốn xem ngân khố thành chăng?', option: 'Xem ngân khố & Thuế thành' },
  taytuy: { text: 'Bần tăng là Thích Minh, trụ trì Đảo Tẩy Tủy. Thí chủ có muốn tẩy tủy lại điểm tiềm năng, kỹ năng hay rời khỏi đảo?', option: 'Mở bảng Tẩy Tủy' },
};

/** Thợ rèn, Chủ dược điếm, Xa phu, Bán ngựa và Rương chứa đồ around the entry of every city (Biện Kinh, Lâm An, Phượng Tường, …). */
const CITY: TownNpc[] = [
  { id: 'npc-thoren', name: 'Thợ rèn', res: 'passerby004_4', action: 'shop', dx: -150, dy: -50, dir: 0 },
  { id: 'npc-duocdiem', name: 'Chủ dược điếm', res: 'passerby007', action: 'drug', dx: -110, dy: 90, dir: 0 },
  { id: 'npc-taphoa', name: 'Chủ tiệm tạp hóa', res: 'passerby023', action: 'grocer', dx: 150, dy: 90, dir: 0 },
  // Kỳ Trân Các keeper (name chosen by the agent at the user's request, 2026-11-12); sprite of the original Chủ tạp hóa.
  { id: 'npc-kytran', name: 'Bách Bảo Lão Nhân', res: 'passerby023', action: 'kytran', dx: 90, dy: 100, dir: 0 },
  { id: 'npc-xaphu', name: 'Xa phu', res: 'passerby040_4', action: 'travel', dx: 160, dy: -40, dir: 0 },
  { id: 'npc-banngua', name: 'Bán ngựa', res: 'passerby037_4', action: 'horse', dx: 10, dy: -140, dir: 0 },
  { id: 'npc-ruong', name: 'Rương chứa đồ', res: 'passerby198', action: 'stash', dx: -70, dy: -130, dir: 0 },
  { id: 'npc-nhiepthitran', name: 'Nhiếp Thí Trần', res: 'enemy154', action: 'satthu', dx: -210, dy: 40, dir: 0 },
  { id: 'npc-datau', name: 'Bạch Bào Tẩu (Dã Tẩu)', res: 'enemy081', action: 'datau', dx: 210, dy: 40, dir: 0 },
  { id: 'npc-longngu', name: 'Long Ngũ', res: 'enemy199', action: 'longngu', dx: 210, dy: -110, dir: 0 },
  { id: 'npc-quanthue', name: 'Quan Thuế', res: 'passerby037_4', action: 'cityTax', dx: -170, dy: -110, dir: 0 },
];

/** NPC tân thủ tại mọi thôn trấn (Country): Chủ tiệm tạp hóa, Thợ rèn, Chủ dược điếm, Xa phu, Rương chứa đồ, Dã Tẩu, Quan Thuế. */
const VILLAGE: TownNpc[] = [
  { id: 'npc-thoren', name: 'Thợ rèn', res: 'passerby004_4', action: 'shop', dx: -140, dy: -40, dir: 0 },
  { id: 'npc-duocdiem', name: 'Chủ dược điếm', res: 'passerby007', action: 'drug', dx: -100, dy: 80, dir: 0 },
  { id: 'npc-taphoa', name: 'Chủ tiệm tạp hóa', res: 'passerby023', action: 'grocer', dx: 130, dy: 70, dir: 0 },
  { id: 'npc-xaphu', name: 'Xa phu', res: 'passerby040_4', action: 'travel', dx: 150, dy: -40, dir: 0 },
  { id: 'npc-ruong', name: 'Rương chứa đồ', res: 'passerby198', action: 'stash', dx: -60, dy: -120, dir: 0 },
  { id: 'npc-datau', name: 'Bạch Bào Tẩu (Dã Tẩu)', res: 'enemy081', action: 'datau', dx: 60, dy: -110, dir: 0 },
  { id: 'npc-longngu', name: 'Long Ngũ', res: 'enemy199', action: 'longngu', dx: 210, dy: -110, dir: 0 },
  { id: 'npc-quanthue', name: 'Quan Thuế', res: 'passerby037_4', action: 'cityTax', dx: -170, dy: -110, dir: 0 },
];

const BATTLE_EXIT_NPCS: TownNpc[] = [
  {
    id: 'npc-tk-tong-ve', name: 'Binh sĩ báo danh (Tống)', res: 'enemy029', action: 'travel', dx: -120, dy: 40, dir: 0,
    talk: {
      text: 'Chiến sự đang ác liệt. Hiệp sĩ muốn rút lui về Điểm báo danh Tống Kim chỉnh đốn binh mã không?',
      options: [{ label: 'Quay lại Điểm báo danh Tống Kim', toMap: 323 }],
    },
  },
  {
    id: 'npc-tk-kim-ve', name: 'Binh sĩ báo danh (Kim)', res: 'enemy031', action: 'travel', dx: 120, dy: 40, dir: 0,
    talk: {
      text: 'Đại quân Kim quốc đang trấn giữ tiền tuyến. Dũng sĩ cần quay về Điểm báo danh Tống Kim chăng?',
      options: [{ label: 'Quay lại Điểm báo danh Tống Kim', toMap: 323 }],
    },
  },
];

export const DEFAULT_TOWN_NPCS: Record<number, TownNpc[]> = {
  ...Object.fromEntries(Object.values(MAPS).filter(m => m.type === 'Capital' || m.type === 'City').map(m => [m.id, CITY])),
  ...Object.fromEntries(Object.values(MAPS).filter(m => m.type === 'Country').map(m => [m.id, VILLAGE])),
  37: [
    ...CITY,
    { id: 'npc-thantai', name: 'Thần Tài', res: 'passerby253', action: 'luckyNumber', dx: 130, dy: -130, dir: 0 },
  ],
  336: [
    // Bến 1 bờ Nam theo volam-3005 (othermap.lua: 1147*32, 3017*32 -> world 3936, 10384; entry 4080, 10448).
    // Bến 2/3 bờ Nam: (8256, 8592) và (16416, 7056) có thể thêm/kéo thả trong Map Manager.
    { id: 'npc-thuyenphu', name: 'Thuyền phu Phong Lăng Độ', res: 'passerby043', action: 'phonglangdo', dx: -144, dy: -64, dir: 0 },
  ],
  337: [
    { id: 'npc-pld-ve', name: 'Thuyền viên (Về bến)', res: 'passerby043', action: 'phonglangdo', dx: -80, dy: 40, dir: 0 },
  ],
  140: [
    { id: 'npc-xaphu', name: 'Xa phu', res: 'passerby040_4', action: 'travel', dx: 120, dy: -40, dir: 0 },
  ],
  242: [
    { id: 'npc-taytuy-daisu', name: 'Tẩy Tủy Đại Sư (Thích Minh)', res: 'enemy041', action: 'taytuy', dx: -110, dy: 40, dir: 0 },
    { id: 'npc-taytuy-ruong', name: 'Rương chứa đồ', res: 'passerby198', action: 'stash', dx: 0, dy: -90, dir: 0 },
    { id: 'npc-taytuy-duoc', name: 'Chủ dược điếm', res: 'passerby007', action: 'drug', dx: 120, dy: 40, dir: 0 },
  ],
  323: [
    // Trại Tống (hướng Nam, gần điểm vào 766, 3035 từ Tương Dương)
    { id: 'npc-ruong-tong', name: 'Rương chứa đồ', res: 'passerby198', action: 'stash', dx: 354, dy: -215, dir: 0 },
    { id: 'npc-tong-baodanh', name: 'Mộ Binh Quan (Tống)', res: 'enemy029', action: 'tkRecruit', tkCamp: 'tong', dx: 214, dy: -135, dir: 0 },
    { id: 'npc-tong-quannhu', name: 'Quân Nhu Quan (Tống)', res: 'enemy029', action: 'tkQuartermaster', tkCamp: 'tong', dx: 90, dy: -170, dir: 0 },
    { id: 'npc-tong-xaphu', name: 'Xa phu Tống Kim', res: 'passerby040_4', action: 'travel', dx: -60, dy: -80, dir: 0 },
    // Trại Kim (hướng Bắc, gần điểm vào 2693, 1163 từ Chu Tiên trấn)
    { id: 'npc-ruong-kim', name: 'Rương chứa đồ', res: 'passerby198', action: 'stash', dx: 1574, dy: -1675, dir: 0 },
    { id: 'npc-kim-baodanh', name: 'Mộ Binh Quan (Kim)', res: 'enemy031', action: 'tkRecruit', tkCamp: 'kim', dx: 1714, dy: -1755, dir: 0 },
    { id: 'npc-kim-quannhu', name: 'Quân Nhu Quan (Kim)', res: 'enemy031', action: 'tkQuartermaster', tkCamp: 'kim', dx: 1830, dy: -1700, dir: 0 },
    { id: 'npc-kim-xaphu', name: 'Xa phu Tống Kim', res: 'passerby040_4', action: 'travel', dx: 1960, dy: -1820, dir: 0 },
  ],
  378: [
    // Hậu doanh Tống (dưới cùng góc Tây Nam, quanh 2704, 9224; entry 378 = 9744, 5384)
    { id: 'npc-tk378-drug-tong', name: 'Chủ dược điếm (Tống)', res: 'passerby007', action: 'drug', tkCamp: 'tong', dx: -7140, dy: 3790, dir: 0 },
    { id: 'npc-tk378-stash-tong', name: 'Rương chứa đồ (Tống)', res: 'passerby198', action: 'stash', tkCamp: 'tong', dx: -6940, dy: 3790, dir: 0 },
    // Hậu doanh Kim (trên cùng góc Đông Bắc, quanh 17136, 1640)
    { id: 'npc-tk378-drug-kim', name: 'Chủ dược điếm (Kim)', res: 'passerby007', action: 'drug', tkCamp: 'kim', dx: 7492, dy: -3794, dir: 0 },
    { id: 'npc-tk378-stash-kim', name: 'Rương chứa đồ (Kim)', res: 'passerby198', action: 'stash', tkCamp: 'kim', dx: 7292, dy: -3794, dir: 0 },
  ],
  326: BATTLE_EXIT_NPCS,
  329: BATTLE_EXIT_NPCS,
};

/** Per-city settings saved by tools/map-manager; other maps keep their defaults. */
export const TOWN_NPCS = applyTownPlacements(DEFAULT_TOWN_NPCS, placements as TownPlacementConfig, MAPS);
