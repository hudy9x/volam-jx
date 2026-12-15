// Tùy chọn Auto dùng chung cho client (lưu theo nhân vật) và bot (tools/bots/data/<tên>.json). TS thuần.
import { SATTHU_MAX_PER_DAY } from '../activities/satthu.js';
import type { DaTauRewardChoice } from '../activities/types.js';
import { VUOTAI_MAX_PER_DAY } from '../activities/vuotai.js';
import { validateFilter, type ItemFilter } from '../items/filter/index.js';

export type AutoHpMode = 'normal' | 'burst';

export interface AutoSettings {
  /** Bán kính quanh chỗ bắt đầu, tự động đánh quái, bỏ qua boss, tự dùng bùa lợi đã học và duy trì hào quang, quay về chỗ cũ khi hết quái. */
  autoRadius: number;
  /** Tự động đánh quái (tắt = bỏ qua quái/boss/lính NPC, chỉ đánh người khi bật autoPk). */
  autoMonster: boolean;
  /** Tự động lên ngựa khi chạy xa hoặc dùng chiêu cưỡi ngựa (tắt = chỉ tự xuống ngựa nếu chiêu không dùng được trên ngựa). */
  autoMount: boolean;
  autoSkipBoss: boolean;
  /** Tự động đánh người chơi địch (ưu tiên cao hơn quái/boss). */
  autoPk: boolean;
  autoBuff: boolean;
  autoReturn: boolean;
  /** Tự tìm quái ở xa khi quanh đây hết quái; tự động dò đường khi không có quái; tự nhặt đồ / tiền rơi. */
  autoSeek: boolean;
  autoRoam: boolean;
  /** Tìm bãi vắng: khi xung quanh có nhiều người/bot không cùng tổ đội, tự né sang bãi khác; nếu đa phần là đồng đội vẫn đánh. */
  autoFindQuietSpot: boolean;
  autoPickup: boolean;
  /** Tự động mời tổ đội người chơi gần nhất chưa có đội. */
  autoInviteTeam: boolean;
  /** Luôn đi theo đội trưởng trong phạm vi cài đặt. */
  autoFollowLeader: boolean;
  autoFollowLeaderRadius: number;
  /** Tự động sắp xếp lại hành trang khi hết chỗ trống để nhặt đồ. */
  autoSort: boolean;
  /**
   * (jx-web-main auto-play) mục tiêu ưu tiên ('near' gần nhất / 'boss' Hoàng Kim→Xanh→thường / 'blue' Xanh→thường, bỏ Hoàng Kim), xoay chiêu phím 1–9, tự dùng bùa hại,
   * tự đổi bãi luyện công theo cấp, tự hồi sinh rồi quay lại, tự về thành mua thuốc khi hết, tự bán đồ trắng không mặc được,
   * lọc đồ nhặt ('all' / 'magic' đồ xanh trở lên + tiền / 'money' chỉ tiền).
   */
  autoPriority: 'near' | 'boss' | 'blue';
  autoRotate: boolean;
  /** Tự động sử dụng kỹ năng cấp 120 (Mê Ảnh Tung, Ngự Tuyết Ẩn, Ma Âm Phệ Phách, Xuất Ứ Bất Nhiễm, hào quang / chiêu đánh 120). */
  autoSkill120: boolean;
  autoCurse: boolean;
  autoMap: boolean;
  /** Return from town to the saved field position, independently of level-based travel. */
  autoReturnTraining: boolean;
  autoRevive: boolean;
  autoBuyPotion: boolean;
  autoJunk: boolean;
  /** Nhặt tiền độc lập với bộ lọc đồ; ưu tiên nhặt đồ phạm vi 1200; bán xanh thường hoặc toàn bộ đồ xanh. */
  autoMoney: boolean;
  autoLootPriority: boolean;
  autoSellBlue: boolean;
  autoSellAllBlue: boolean;
  autoKeepValuable: boolean;
  /** Dùng bộ lọc trang bị nâng cao (`autoItemFilter`) thay cho luật cứng giữ đồ xanh. */
  autoUseItemFilter: boolean;
  /** Cấu hình bộ lọc trang bị nâng cao theo từng ô/nhóm/thuộc tính. */
  autoItemFilter: ItemFilter | null;
  /** Chế độ Nhặt rác khi nghèo: chạy sang bãi đông người nhặt mọi thứ, đầy túi về thành bán cho tới khi đủ tiền mục tiêu. */
  autoScavenge: boolean;
  /** Ngưỡng ngân lượng kích hoạt Nhặt rác (lượng). */
  autoScavengeMinMoney: number;
  /** Ngân lượng mục tiêu để thoát chế độ Nhặt rác và quay lại luyện công. */
  autoScavengeTargetMoney: number;
  autoLoot: 'all' | 'magic' | 'money';
  /**
   * Tiếp cận quái: chiêu tầm xa đứng cách quái bao nhiêu % tầm chiêu (30–100); chiêu cận chiến áp sát quái
   * (tắt = đứng ở tầm của chiêu).
   */
  autoReachPct: number;
  autoMeleeClose: boolean;
  /** Uống thuốc khi Sinh lực / Nội lực dưới bao nhiêu % (0 = không uống). */
  autoHp: number;
  /** Chế độ bơm máu: 'normal' (1 bình/lượt) hoặc 'burst' (bơm liên tục 2–3 bình chống sốc sát thương). */
  autoHpMode: AutoHpMode;
  /** Số bình máu bơm liên tục mỗi đợt khi bật chế độ 'burst' (2 hoặc 3). */
  autoHpBurstCount: number;
  autoMp: number;
  /** Tự động mua tại Kỳ Trân Các trong thành và tự dùng Thiên Sơn Bảo Lộ + Quế Hoa Tửu khi ở ngoài bãi. */
  autoLuckElixir: boolean;
  /** Độ trễ (ms) nhường thao tác tay sau khi click chuột (mặc định 150 ms). */
  autoManualPauseMs: number;
  /** Tự động nhận, di chuyển tới điểm làm và trả nhiệm vụ Dã Tẩu tại NPC trong thành. */
  autoDaTau: boolean;
  /** Phần thưởng ưu tiên khi Auto hoàn thành nhiệm vụ Dã Tẩu. */
  autoDaTauReward: DaTauRewardChoice;
  /** Tự động mua vật phẩm nhiệm vụ Dã Tẩu tại Thợ Rèn khi có bán và đủ tiền. */
  autoDaTauBuySmith: boolean;
  /** Tự động tìm mua vật phẩm nhiệm vụ Dã Tẩu tại sạp hàng người chơi / bot khác. */
  autoDaTauBuyStall: boolean;
  /** Tự động nhận, dịch chuyển và hoàn thành chuỗi nhiệm vụ Long Ngũ (cấp 20–60, 3 nhánh). */
  autoLongNgu: boolean;
  /** Tự động nhận, dịch chuyển và săn Boss Sát Thủ tại Nhiếp Thí Trần. */
  autoSatThu: boolean;
  /** Số lượt Sát Thủ tối đa mỗi ngày khi chạy Auto (1..20). */
  autoSatThuLimit: number;
  /** Tự động báo danh đúng khung giờ và vượt ải tại Nhiếp Thí Trần. */
  autoVuotAi: boolean;
  /** Số lượt Vượt Ải tối đa mỗi ngày khi chạy Auto (1..20). */
  autoVuotAiLimit: number;
}

export const DEFAULT_AUTO: AutoSettings = {
  autoRadius: 500, autoMonster: true, autoMount: true, autoSkipBoss: false, autoPk: false, autoBuff: true, autoReturn: true, autoSeek: true, autoRoam: true, autoFindQuietSpot: false, autoPickup: true, autoSort: true,
  autoInviteTeam: false, autoFollowLeader: false, autoFollowLeaderRadius: 500,
  autoPriority: 'boss', autoRotate: true, autoSkill120: true, autoCurse: true, autoMap: true, autoReturnTraining: true, autoRevive: true, autoBuyPotion: true, autoJunk: true,
  autoMoney: true, autoLootPriority: false, autoSellBlue: false, autoSellAllBlue: false, autoKeepValuable: true,
  autoUseItemFilter: false, autoItemFilter: null,
  autoScavenge: false, autoScavengeMinMoney: 5000, autoScavengeTargetMoney: 30000,
  autoLoot: 'all', autoHp: 50, autoHpMode: 'normal', autoHpBurstCount: 2, autoMp: 20, autoLuckElixir: false, autoReachPct: 60, autoMeleeClose: true,
  autoManualPauseMs: 150,
  autoDaTau: false,
  autoDaTauReward: 'exp',
  autoDaTauBuySmith: true,
  autoDaTauBuyStall: true,
  autoLongNgu: false,
  autoSatThu: false,
  autoSatThuLimit: SATTHU_MAX_PER_DAY,
  autoVuotAi: false,
  autoVuotAiLimit: VUOTAI_MAX_PER_DAY,
};

/** Auto-fight approach: "áp sát" distance, and the range up to which a skill counts as close combat. */
export const CLOSE_REACH = 40;
const MELEE_RANGE = 120;

/**
 * How close auto-fight walks before using a skill of `range` (AutoPlay.ts, shown in the client's auto window): right up to
 * the target for close combat (autoMeleeClose), else autoReachPct % of the range, never closer than CLOSE_REACH.
 */
export function approachDistance(range: number, melee: boolean, opts: Pick<AutoSettings, 'autoReachPct' | 'autoMeleeClose'>): number {
  if (melee || range <= MELEE_RANGE) return opts.autoMeleeClose ? CLOSE_REACH : Math.max(CLOSE_REACH, range);
  return Math.max(CLOSE_REACH, Math.round((range * opts.autoReachPct) / 100));
}

export interface CharacterAuto { enabled: boolean; settings: AutoSettings; revision: number }
/** Only known, bounded fields cross the network or enter a character cache. */
export function normalizeAuto(raw: unknown): AutoSettings {
  const out = { ...DEFAULT_AUTO };
  const v = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  for (const key of Object.keys(out) as (keyof AutoSettings)[]) {
    if (typeof out[key] === 'boolean' && typeof v[key] === 'boolean') (out as unknown as Record<string, unknown>)[key] = v[key];
  }
  for (const [key, min, max] of [
    ['autoRadius', 200, 1200], ['autoFollowLeaderRadius', 150, 1200], ['autoReachPct', 30, 100], ['autoHp', 0, 90], ['autoHpBurstCount', 2, 3], ['autoMp', 0, 90], ['autoManualPauseMs', 0, 3000],
    ['autoSatThuLimit', 1, SATTHU_MAX_PER_DAY], ['autoVuotAiLimit', 1, VUOTAI_MAX_PER_DAY],
    ['autoScavengeMinMoney', 500, 500_000], ['autoScavengeTargetMoney', 2000, 5_000_000],
  ] as const) {
    if (typeof v[key] === 'number' && Number.isFinite(v[key])) out[key] = Math.max(min, Math.min(max, Math.round(v[key])));
  }
  if (out.autoScavengeTargetMoney < out.autoScavengeMinMoney + 1000) {
    out.autoScavengeTargetMoney = out.autoScavengeMinMoney + 1000;
  }
  if (v.autoItemFilter && typeof v.autoItemFilter === 'object') {
    const res = validateFilter(v.autoItemFilter);
    out.autoItemFilter = res.ok ? res.filter : null;
  }
  if (v.autoHpMode === 'normal' || v.autoHpMode === 'burst') out.autoHpMode = v.autoHpMode;
  if (v.autoPriority === 'boss' || v.autoPriority === 'near' || v.autoPriority === 'blue') out.autoPriority = v.autoPriority;
  if (v.autoLoot === 'all' || v.autoLoot === 'magic' || v.autoLoot === 'money') out.autoLoot = v.autoLoot;
  if (v.autoDaTauReward === 'exp' || v.autoDaTauReward === 'money' || v.autoDaTauReward === 'item' || v.autoDaTauReward === 'random') {
    out.autoDaTauReward = v.autoDaTauReward;
  }
  if (out.autoSellAllBlue) {
    out.autoKeepValuable = false;
    out.autoUseItemFilter = false;
  }
  return out;
}
