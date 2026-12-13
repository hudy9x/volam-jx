import {
  enterMobileFullscreen,
  isFullscreen,
  isTouchDevice,
  shouldShowRotateHint,
  toggleMobileFullscreen,
} from '../../platform/mobile';
import { $, mount } from '../kit/dom';
import './mobileControls.css';

const ICON_EXPAND = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';
const ICON_SHRINK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/></svg>';

const HTML = `
<div id="mobile-overlay" aria-live="polite">
  <button type="button" id="mobile-fs-btn" title="Toàn màn hình & xoay ngang">${ICON_EXPAND}</button>
  <div id="mobile-rotate-hint" role="region" aria-label="Gợi ý xoay ngang">
    <div class="mobile-rotate-text">
      <strong>Xoay ngang để chơi rộng hơn</strong>
      <span>Chạm nút bên cạnh để bật toàn màn hình.</span>
    </div>
    <button type="button" class="mobile-rotate-go" id="mobile-rotate-go">Toàn màn hình</button>
    <button type="button" class="mobile-rotate-close" id="mobile-rotate-close" title="Ẩn gợi ý">×</button>
  </div>
</div>`;

/** Overlay nút Toàn màn hình và banner gợi ý xoay ngang dành riêng cho thiết bị cảm ứng. */
export class MobileControls {
  private readonly root: HTMLElement;
  private readonly fsBtn: HTMLButtonElement;
  private readonly hint: HTMLElement;
  private visible = false;
  private dismissed = false;

  constructor(parent: HTMLElement) {
    this.root = mount(parent, HTML);
    this.fsBtn = $<HTMLButtonElement>('mobile-fs-btn');
    this.hint = $('mobile-rotate-hint');

    this.fsBtn.addEventListener('click', () => {
      void toggleMobileFullscreen().then(() => this.sync());
    });
    $('mobile-rotate-go').addEventListener('click', () => {
      void enterMobileFullscreen().then(() => this.sync());
    });
    $('mobile-rotate-close').addEventListener('click', () => {
      this.dismissed = true;
      this.sync();
    });

    const onChange = () => this.sync();
    window.addEventListener('resize', onChange);
    window.addEventListener('orientationchange', onChange);
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    this.sync();
  }

  setVisible(on: boolean): void {
    this.visible = on;
    this.root.classList.toggle('active', on);
    this.sync();
  }

  private sync(): void {
    const fs = isFullscreen();
    this.fsBtn.innerHTML = fs ? ICON_SHRINK : ICON_EXPAND;
    this.fsBtn.title = fs ? 'Thoát toàn màn hình' : 'Toàn màn hình & xoay ngang';
    const showHint = this.visible && shouldShowRotateHint(isTouchDevice(), window.innerWidth, window.innerHeight, this.dismissed);
    this.hint.classList.toggle('show', showHint);
  }
}
