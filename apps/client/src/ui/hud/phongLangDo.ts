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
 * HUD hiển thị thông tin + đếm ngược cỡ chữ lớn khi người chơi đang ở trên thuyền Phong Lăng Độ.
 * Dùng chung cho Web / Desktop / Mobile.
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
    this.box.classList.add('hidden');
  }

  destroy(): void {
    this.unsub();
    this.box.remove();
  }

  private render(): void {
    if (!isPldBoatMap(this.mapId)) {
      this.box.classList.add('hidden');
      return;
    }
    const st = activityState.get()?.pld;
    if (!st) {
      this.box.classList.add('hidden');
      return;
    }

    const isBoarding = st.phase === 'boarding';
    const isSailing = st.phase === 'sailing';
    const title = isBoarding
      ? 'PHONG LĂNG ĐỘ · CHỜ RỜI BẾN'
      : isSailing
        ? 'PHONG LĂNG ĐỘ · ĐANG VƯỢT SÔNG'
        : 'PHONG LĂNG ĐỘ · ĐANG CẬP BẾN';
    const timerText = isBoarding
      ? `Bắt đầu sau ${fmtTime(st.remainSec)}`
      : isSailing
        ? `Còn lại ${fmtTime(st.remainSec)}`
        : 'Đang đưa về bến...';

    const bossStatus = st.bossAlive
      ? 'Đang xuất hiện!'
      : st.bossSpawned
        ? 'Đã tiêu diệt'
        : 'Chưa xuất hiện';

    const bodyHtml = isSailing
      ? `
        <div class="pld-hud-info">
          Thủy Tặc còn lại: <b>${st.aliveMobs}</b> · Boss Thủy Tặc Đầu Lĩnh: <b>${bossStatus}</b>
        </div>
        <div class="pld-hud-warn">
          Đang trong hoạt động — không thể xuống thuyền hay chuyển bản đồ, chờ hết chuyến để cập bến.
        </div>`
      : `
        <div class="pld-hud-info">
          Đang chờ rời bến — bạn chỉ có thể xuống thuyền trong thời gian đếm ngược; khi bắt đầu vượt sông sẽ không thể rời thuyền hay chuyển bản đồ.
        </div>
        <div class="pld-hud-actions">
          <button type="button" class="btn2 pld-hud-leave" data-pld-leave="1">Xuống thuyền về bến</button>
        </div>`;

    const html = `
      <div class="pld-hud-card ${isSailing ? 'sailing' : 'boarding'}">
        <div class="pld-hud-head">
          <span class="pld-hud-title">${title}</span>
          <span class="pld-hud-timer">${timerText}</span>
        </div>
        ${bodyHtml}
      </div>`;

    this.box.classList.remove('hidden');
    if (html !== this.lastHtml) {
      this.lastHtml = html;
      this.box.innerHTML = html;
    }
  }
}
