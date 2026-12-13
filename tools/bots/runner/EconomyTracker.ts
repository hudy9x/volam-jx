import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_ECONOMY_REF, incomePerHour, type EconomyRef } from '@vltk/shared';

/** Không lấy mẫu nếu khoảng cách giữa 2 lần quan sát quá dài (nghỉ, mất kết nối, đổi bản đồ lâu). */
const MAX_GAP_MS = 5 * 60_000;
/** Cần đủ số giờ luyện công đo được trong một nhóm cấp trước khi thay số mặc định. */
const MIN_HOURS = 2;
/** Mỗi lần ghi, số đo mới chỉ được lệch tối đa ±20% so với số đang dùng (chống dao động). */
const MAX_STEP = 0.2;
const FLUSH_MS = 5 * 60_000;

interface Sample { at: number; money: number; level: number }
interface Accum { gain: number; hours: number }

/**
 * Đo thu nhập luyện công của bot ngay trong tiến trình tool (không thêm việc cho server):
 * chỉ cộng khoảng tăng tiền giữa 2 lần quan sát liên tiếp khi bot đang đánh quái ngoài thành,
 * bỏ khoảng bị giảm (mua thuốc, chết) và khoảng có đi bán/mua (ở trong thành).
 * Kết quả lưu `tools/bots/data/.economy.json` và dùng làm mốc thu nhập (EconomyRef) cho định giá.
 */
export class EconomyTracker {
  private last = new Map<string, Sample>();
  private acc = new Map<number, Accum>();
  private current: EconomyRef = DEFAULT_ECONOMY_REF;
  private nextFlushAt = 0;

  constructor(private file: string | null) {
    if (!file) return;
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8')) as EconomyRef;
      if (Array.isArray(saved?.bands) && saved.bands.length) this.current = saved;
    } catch { /* chưa có file: dùng mặc định */ }
  }

  ref(): EconomyRef { return this.current; }

  /** Gọi định kỳ cho từng bot; `grinding` = đang đánh quái ngoài vùng an toàn, không bày sạp/không đi chợ. */
  observe(name: string, now: number, money: number, level: number, grinding: boolean): void {
    if (!grinding) { this.last.delete(name); return; }
    const prev = this.last.get(name);
    this.last.set(name, { at: now, money, level });
    if (!prev || prev.level !== level) return;
    const dt = now - prev.at;
    const delta = money - prev.money;
    if (dt <= 0 || dt > MAX_GAP_MS || delta < 0) return;
    const band = this.bandIndex(level);
    if (band < 0) return;
    const a = this.acc.get(band) ?? { gain: 0, hours: 0 };
    a.gain += delta; a.hours += dt / 3_600_000;
    this.acc.set(band, a);
    if (now >= this.nextFlushAt) this.flush(now);
  }

  private bandIndex(level: number): number {
    return this.current.bands.findIndex(b => level >= b.levelMin && level <= b.levelMax);
  }

  /** Cập nhật mốc từ số đo đủ giờ, giới hạn biên độ thay đổi, rồi ghi file. */
  flush(now: number): void {
    this.nextFlushAt = now + FLUSH_MS;
    let changed = false;
    const bands = this.current.bands.map((b, i) => {
      const a = this.acc.get(i);
      if (!a || a.hours < MIN_HOURS) return b;
      const measured = a.gain / a.hours;
      const next = Math.round(Math.min(b.perHour * (1 + MAX_STEP), Math.max(b.perHour * (1 - MAX_STEP), measured)));
      this.acc.delete(i);
      if (next === b.perHour) return b;
      changed = true;
      return { ...b, perHour: next, estimate: false };
    });
    if (!changed) return;
    this.current = { version: this.current.version, updatedAt: Date.now(), bands };
    if (!this.file) return;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, `${JSON.stringify(this.current, null, 2)}\n`);
      fs.renameSync(tmp, this.file);
    } catch { /* ghi lỗi không làm dừng bot */ }
  }

  /** Số đo tạm (chưa đủ giờ) để in báo cáo. */
  pending(): { levelMin: number; levelMax: number; hours: number; perHour: number; ref: number }[] {
    return [...this.acc].map(([i, a]) => {
      const b = this.current.bands[i];
      return { levelMin: b.levelMin, levelMax: b.levelMax, hours: a.hours, perHour: a.hours ? a.gain / a.hours : 0, ref: incomePerHour(b.levelMin, this.current) };
    });
  }
}

let shared: EconomyTracker | null = null;
/** Một tracker cho cả tiến trình runner (mọi bot dùng chung). */
export function economyTracker(): EconomyTracker {
  if (!shared) {
    const dir = process.env.BOTS_DIR ?? path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'data');
    shared = new EconomyTracker(process.env.BOT_ECONOMY_FILE === '' ? null : path.join(path.resolve(dir), '.economy.json'));
  }
  return shared;
}
/** Dùng trong test: thay tracker dùng chung. */
export function setEconomyTracker(t: EconomyTracker | null): void { shared = t; }
