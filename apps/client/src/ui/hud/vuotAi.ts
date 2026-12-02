import { isVuotAiMap } from '@vltk/shared';
import { activityState } from '../../state/activities';
import { mount } from '../kit/dom';
import './vuotAi.css';

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/**
 * HUD hiển thị ải hiện tại khi đang ở trong phụ bản Vượt Ải (góc trên bên trái, nền trong suốt).
 */
export class VuotAiHud {
  private readonly box: HTMLElement;
  private mapId = 0;
  private lastHtml = '';
  private unsub: () => void;

  constructor(parent: HTMLElement) {
    this.box = mount(parent, '<div id="vuotai-hud" class="hidden" role="status" aria-live="polite"></div>');
    this.unsub = activityState.watch(() => this.render(), false);
  }

  bind(mapId: number): void {
    this.mapId = mapId;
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
    if (!isVuotAiMap(this.mapId)) {
      this.box.className = 'hidden';
      return;
    }
    const va = activityState.get()?.vuotAi;
    if (!va || va.wave <= 0) {
      this.box.className = 'hidden';
      return;
    }
    this.box.className = 'vuotai-corner';
    const bossTag = va.wave >= 25 ? '<span class="vuotai-boss-tag">BOSS</span>' : '';
    const html = `
      <div class="vuotai-wave">ẢI ${va.wave}/${va.totalWaves}${bossTag}</div>
      <div class="vuotai-sub">Quái còn: ${va.aliveMobs} · ${fmtTime(va.remainSec)}</div>`;
    if (html !== this.lastHtml) {
      this.lastHtml = html;
      this.box.innerHTML = html;
    }
  }
}
