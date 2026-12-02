import type { VuotAiClearResult } from '@vltk/shared';
import { assetUrl } from '../../art/assets';
import { activityState } from '../../state/activities';
import { $, mount } from '../kit/dom';
import './vuotAiVictory.css';

const OVERLAY_ID = 'va-vic-overlay';

const HTML = `
<div id="${OVERLAY_ID}" class="va-vic-overlay hidden" role="dialog" aria-modal="true" aria-labelledby="va-vic-title">
  <div class="va-vic-dialog">
    <div class="va-vic-icon-wrap">
      <img class="va-vic-icon" src="${assetUrl('ui/vuotai-victory.webp')}" alt="Vượt Ải Thành Công" />
    </div>
    <h2 id="va-vic-title" class="va-vic-title">VƯỢT ẢI THÀNH CÔNG!</h2>
    <div id="va-vic-record" class="va-vic-record hidden">KỶ LỤC MỚI!</div>
    <div class="va-vic-stats" id="va-vic-stats"></div>
    <button type="button" class="va-vic-close" id="va-vic-close">Đóng</button>
  </div>
</div>`;

function formatDuration(sec: number): string {
  const s = Math.max(1, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}p ${String(rem).padStart(2, '0')}s` : `${s} giây`;
}

/** Transparent dialog hiển thị khi tổ đội hoàn thành đủ các đợt Vượt Ải. */
export class VuotAiVictoryDialog {
  private lastShownAt: number | null = null;

  constructor(parent: HTMLElement) {
    mount(parent, HTML);
    const overlay = $(OVERLAY_ID);
    $('va-vic-close').addEventListener('click', () => this.hide());
    overlay.addEventListener('click', e => {
      if (e.target === overlay) this.hide();
    });
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !overlay.classList.contains('hidden')) this.hide();
    });

    const initial = activityState.get()?.me.vuotAi.lastClear?.clearedAt ?? null;
    if (initial && Date.now() - initial > 15_000) {
      this.lastShownAt = initial;
    }

    activityState.watch(st => {
      const clear = st?.me.vuotAi.lastClear;
      if (!clear) return;
      if (this.lastShownAt === clear.clearedAt) return;
      if (Date.now() - clear.clearedAt > 30_000) {
        this.lastShownAt = clear.clearedAt;
        return;
      }
      this.lastShownAt = clear.clearedAt;
      this.show(clear);
    });
  }

  show(res: VuotAiClearResult): void {
    $('va-vic-record').classList.toggle('hidden', !res.isNewRecord);
    $('va-vic-stats').innerHTML = `
      <div class="va-vic-stat"><span class="k">Số ải</span><span class="v">${res.totalWaves}/${res.totalWaves}</span></div>
      <div class="va-vic-stat"><span class="k">Thời gian</span><span class="v">${formatDuration(res.elapsedSec)}</span></div>
      <div class="va-vic-stat"><span class="k">Thưởng cuối</span><span class="v">+${res.bonusExp.toLocaleString('vi-VN')} EXP</span></div>
    `;
    $(OVERLAY_ID).classList.remove('hidden');
  }

  hide(): void {
    $(OVERLAY_ID).classList.add('hidden');
  }
}
