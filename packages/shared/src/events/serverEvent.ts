/** Cấu hình Sự kiện Server (nhân EXP, ngân lượng, tỉ lệ rơi đồ xanh & may mắn) chỉnh qua Lệnh bài tân thủ (DEV_TOOLS). */
export interface ServerEventConfig {
  /** Bật / tắt sự kiện toàn server. */
  enabled: boolean;
  /** Bật cả ngày (24/7) thay vì giới hạn theo khung giờ startTime–endTime. */
  allDay: boolean;
  /** Giờ bắt đầu hằng ngày dạng HH:MM (VD: '18:00'). */
  startTime: string;
  /** Giờ kết thúc hằng ngày dạng HH:MM (VD: '22:00'; hỗ trợ qua đêm nếu nhỏ hơn startTime). */
  endTime: string;
  /** Hệ số nhân điểm kinh nghiệm (1..20), nhân chồng với Tiên Thảo Lộ. */
  expMul: number;
  /** Hệ số nhân lượng ngân lượng rơi (1..20). */
  moneyMul: number;
  /** Hệ số nhân tỉ lệ rơi đồ xanh (1..20). */
  blueDropMul: number;
  /** Điểm May mắn cộng thêm khi tung đồ xanh (số nguyên 0..50; mỗi +1 = +20% hệ số may mắn). */
  luckBonus: number;
}

export interface ServerEventStateMsg {
  config: ServerEventConfig;
  active: boolean;
}

export interface ActiveServerEventBonus {
  active: boolean;
  expMul: number;
  moneyMul: number;
  blueDropMul: number;
  luckBonus: number;
}

export const SERVER_EVENT_LIMITS = {
  expMul: [1, 20],
  moneyMul: [1, 20],
  blueDropMul: [1, 20],
  luckBonus: [0, 50],
} as const;

export const SERVER_EVENT_LUCK_OPTIONS: readonly { value: number; label: string }[] = [
  { value: 0, label: '+0 · Mặc định (×1.0 may mắn)' },
  { value: 2, label: '+2 · Nhẹ — ngang Boss Xanh (×1.4)' },
  { value: 3, label: '+3 · Nhẹ — ngang Boss HK (×1.6)' },
  { value: 5, label: '+5 · Khá cao — dễ ra 4–6 dòng (×2.0)' },
  { value: 10, label: '+10 · Cao — dễ ra nhiều dòng hiếm (×3.0)' },
  { value: 15, label: '+15 · Rất cao — xả đồ sự kiện (×4.0)' },
  { value: 20, label: '+20 · Cực cao — đa số 5–6 dòng (×5.0)' },
  { value: 30, label: '+30 · Siêu cao (×7.0)' },
  { value: 50, label: '+50 · Tối đa (×11.0)' },
];

export const DEFAULT_SERVER_EVENT_CONFIG: ServerEventConfig = {
  enabled: false,
  allDay: false,
  startTime: '18:00',
  endTime: '22:00',
  expMul: 2,
  moneyMul: 2,
  blueDropMul: 2,
  luckBonus: 5,
};

/** Phân tích chuỗi giờ 'H:MM' hoặc 'HH:MM' thành tổng số phút trong ngày (0..1439); trả về null nếu không hợp lệ. */
export function parseTimeMinutes(hhmm: string): number | null {
  if (typeof hhmm !== 'string') return null;
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const hour = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isInteger(hour) || !Number.isInteger(min) || hour < 0 || hour > 23 || min < 0 || min > 59) {
    return null;
  }
  return hour * 60 + min;
}

/** Định dạng tổng số phút trong ngày thành 'HH:MM'. */
export function formatTimeHHMM(totalMinutes: number): string {
  const clamped = ((Math.floor(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function clampMul(raw: unknown, fallback: number, [lo, hi]: readonly [number, number]): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(lo, Math.min(hi, n));
  return Math.round(clamped * 10) / 10;
}

function clampInt(raw: unknown, fallback: number, [lo, hi]: readonly [number, number]): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

/** Chuẩn hóa cấu hình sự kiện về khoảng hợp lệ. */
export function normalizeServerEventConfig(raw?: Partial<ServerEventConfig> | null): ServerEventConfig {
  const d = DEFAULT_SERVER_EVENT_CONFIG;
  if (!raw || typeof raw !== 'object') return { ...d };
  const startMin = parseTimeMinutes(raw.startTime ?? '');
  const endMin = parseTimeMinutes(raw.endTime ?? '');
  return {
    enabled: Boolean(raw.enabled),
    allDay: Boolean(raw.allDay),
    startTime: startMin !== null ? formatTimeHHMM(startMin) : d.startTime,
    endTime: endMin !== null ? formatTimeHHMM(endMin) : d.endTime,
    expMul: clampMul(raw.expMul, d.expMul, SERVER_EVENT_LIMITS.expMul),
    moneyMul: clampMul(raw.moneyMul, d.moneyMul, SERVER_EVENT_LIMITS.moneyMul),
    blueDropMul: clampMul(raw.blueDropMul, d.blueDropMul, SERVER_EVENT_LIMITS.blueDropMul),
    luckBonus: clampInt(raw.luckBonus, d.luckBonus, SERVER_EVENT_LIMITS.luckBonus),
  };
}

/** Kiểm tra sự kiện có đang hiệu lực tại thời điểm `now` (theo giờ cục bộ) hay không. */
export function isServerEventActive(cfg: ServerEventConfig, now: Date | number = Date.now()): boolean {
  if (!cfg.enabled) return false;
  if (cfg.allDay) return true;
  const startMin = parseTimeMinutes(cfg.startTime);
  const endMin = parseTimeMinutes(cfg.endTime);
  if (startMin === null || endMin === null) return false;
  if (startMin === endMin) return true;
  const d = now instanceof Date ? now : new Date(now);
  const curMin = d.getHours() * 60 + d.getMinutes();
  if (startMin < endMin) {
    return curMin >= startMin && curMin < endMin;
  }
  // Khung giờ qua đêm (VD: 22:00 – 02:00).
  return curMin >= startMin || curMin < endMin;
}

/** Trả về các hệ số thưởng đang áp dụng (nếu sự kiện tắt hoặc ngoài giờ thì trả về 1 / 0). */
export function activeServerEventBonus(
  cfg: ServerEventConfig,
  now: Date | number = Date.now(),
): ActiveServerEventBonus {
  if (!isServerEventActive(cfg, now)) {
    return { active: false, expMul: 1, moneyMul: 1, blueDropMul: 1, luckBonus: 0 };
  }
  return {
    active: true,
    expMul: cfg.expMul,
    moneyMul: cfg.moneyMul,
    blueDropMul: cfg.blueDropMul,
    luckBonus: cfg.luckBonus,
  };
}

/** Chuỗi tóm tắt các hệ số ưu đãi của sự kiện. */
export function formatServerEventEffects(cfg: ServerEventConfig): string {
  const parts: string[] = [];
  if (cfg.expMul > 1) parts.push(`EXP ×${cfg.expMul}`);
  if (cfg.moneyMul > 1) parts.push(`Ngân lượng ×${cfg.moneyMul}`);
  if (cfg.blueDropMul > 1) parts.push(`Đồ xanh ×${cfg.blueDropMul}`);
  if (cfg.luckBonus > 0) parts.push(`May mắn +${cfg.luckBonus}`);
  return parts.length ? parts.join(' · ') : 'Mặc định (×1)';
}

/** Chuỗi mô tả khung giờ sự kiện. */
export function formatServerEventWindow(cfg: ServerEventConfig): string {
  return cfg.allDay ? 'Cả ngày (24/7)' : `${cfg.startTime} – ${cfg.endTime} hằng ngày`;
}

/** Tạo thông báo toàn hệ thống khi lưu, bắt đầu hoặc kết thúc sự kiện. */
export function formatServerEventNotice(
  cfg: ServerEventConfig,
  active: boolean,
  kind: 'saved' | 'started' | 'ended',
): string {
  const effects = formatServerEventEffects(cfg);
  const windowText = formatServerEventWindow(cfg);
  if (kind === 'ended') {
    return `[Sự kiện Server] Đã kết thúc khung giờ (${windowText}). Các chỉ số quái thường & Boss Xanh trở về mặc định.`;
  }
  if (kind === 'started') {
    return `[Sự kiện Server] Đã bắt đầu (${windowText}): ${effects} (áp dụng Quái thường & Boss Xanh).`;
  }
  if (!cfg.enabled) {
    return '[Sự kiện Server] Sự kiện đã được tắt. Tỉ lệ EXP, ngân lượng và rơi đồ trở về mặc định.';
  }
  if (active) {
    return `[Sự kiện Server] Đang diễn ra (${windowText}): ${effects} (Quái thường & Boss Xanh).`;
  }
  return `[Sự kiện Server] Đã lên lịch (${windowText}): ${effects} (Quái thường & Boss Xanh).`;
}
