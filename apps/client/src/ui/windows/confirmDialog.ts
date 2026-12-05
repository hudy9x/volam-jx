import { dialogs } from '../kit/dialog';
import { $, mount } from '../kit/dom';
import './confirmDialog.css';

const ID = 'confirm-dlg';

const HTML = `
<section id="${ID}" class="dlg hidden" data-title="Xác nhận">
  <div class="confirm-box">
    <div class="confirm-msg" id="confirm-msg"></div>
    <div class="confirm-detail muted hidden" id="confirm-detail"></div>
    <div class="row confirm-btns">
      <button type="button" class="btn" id="confirm-ok">Đồng ý</button>
      <button type="button" class="btn" id="confirm-cancel">Hủy</button>
    </div>
  </div>
</section>`;

export interface ConfirmAsk {
  title?: string;
  message: string;
  detail?: string;
  okText?: string;
  cancelText?: string;
  ok: () => void;
  cancel?: () => void;
}

/** Hộp thoại xác nhận dùng chung theo style .dlg của game (Esc / ✕ / Hủy = hủy). */
export class ConfirmDialog {
  private ask: ConfirmAsk | null = null;

  constructor(parent: HTMLElement) {
    mount(parent, HTML);
    dialogs.register(ID, {
      onClose: () => {
        const a = this.ask;
        this.ask = null;
        a?.cancel?.();
      },
    });
    $('confirm-ok').addEventListener('click', () => this.accept());
    $('confirm-cancel').addEventListener('click', () => dialogs.close(ID));
  }

  open(ask: ConfirmAsk): void {
    const prev = this.ask;
    this.ask = ask;
    if (prev) prev.cancel?.();
    dialogs.setTitle(ID, ask.title ?? 'Xác nhận');
    $('confirm-msg').textContent = ask.message;
    const detailEl = $('confirm-detail');
    detailEl.textContent = ask.detail ?? '';
    detailEl.classList.toggle('hidden', !ask.detail);
    $('confirm-ok').textContent = ask.okText ?? 'Đồng ý';
    $('confirm-cancel').textContent = ask.cancelText ?? 'Hủy';
    dialogs.open(ID);
    $('confirm-ok').focus();
  }

  private accept(): void {
    const a = this.ask;
    if (!a) return;
    this.ask = null;
    dialogs.close(ID);
    a.ok();
  }
}
