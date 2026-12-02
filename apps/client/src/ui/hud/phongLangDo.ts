import { isPldBoatMap, type ActivityActionMsg } from '@vltk/shared';
import { activityState } from '../../state/activities';
import { mount } from '../kit/dom';
import './phongLangDo.css';

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/**
 * HUD trên thuyền Phong Lăng Độ:
 * - Pha chờ (boarding): hiện hộp thông báo + đếm ngược + nút Xuống thuyền về bến.
 * - Pha vượt sông (sailing): ẩn hộp thông báo, chỉ hiện đồng hồ đếm ngược cỡ chữ lớn ở góc trái.
 */
export class PhongLangDoHud {
  private readonly box: HTMLElement;
  private mapId = 0;
  private send: ((msg: ActivityActionMsg) => void) | null = null;
  private lastHtml = '';
  private unsub: () => void;

  constructor(parent: HTMLElement) {
    this.box = mount(parent, '<div id="pld-hud" class="hidden" role="status" aria-live="polite"></div>');
    this.box.addEventListener('click', e => {
      const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-pld-leave]');
      if (!btn || !this.send) return;
      this.send({ op: 'pldLeave' });
    });
    this.unsub = activityState.watch(() => this.render(), false);
  }

  bind(mapId: number, send: (msg: ActivityActionMsg) => void): void {
    this.mapId = mapId;
    this.send = send;
    this.lastHtml = '';
    this.render();
  }

  hide(): void {
    this.mapId = 0;
    this.lastHtml = '';
    this.box.className = 'hidden';
  }

  destroy(): void {
    this.unsub();
    this.box.remove();
  }

  private render(): void {
    if (!isPldBoatMap(this.mapId)) {
      this.box.className = 'hidden';
      return;
    }
    const st = activityState.get()?.pld;
    if (!st || st.phase === 'closed') {
      this.box.className = 'hidden';
      return;
    }

    if (st.phase === 'sailing' || st.phase === 'arriving') {
      this.box.className = 'pld-sailing-corner';
      const label = st.phase === 'arriving' ? `Cập bến ${Math.max(0, Math.ceil(st.remainSec))}s` : fmtTime(st.remainSec);
      const html = `<div class="pld-corner-timer">${label}</div>`;
      if (html !== this.lastHtml) {
        this.lastHtml = html;
        this.box.innerHTML = html;
      }
      return;
    }

    this.box.className = 'pld-boarding-center';
    const html = `
      <div class="pld-hud-card boarding">
        <div class="pld-hud-head">
          <span class="pld-hud-title">PHONG LĂNG ĐỘ · CHỜ RỜI BẾN</span>
          <span class="pld-hud-timer">Bắt đầu sau ${fmtTime(st.remainSec)}</span>
        </div>
        <div class="pld-hud-info">
          Đang chờ rời bến — bạn chỉ có thể xuống thuyền trong thời gian đếm ngược; khi bắt đầu vượt sông sẽ không thể rời thuyền hay chuyển bản đồ.
        </div>
        <div class="pld-hud-actions">
          <button type="button" class="btn2 pld-hud-leave" data-pld-leave="1">Xuống thuyền về bến</button>
        </div>
      </div>`;

    if (html !== this.lastHtml) {
      this.lastHtml = html;
      this.box.innerHTML = html;
    }
  }
}
