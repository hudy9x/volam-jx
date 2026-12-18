export interface BotCredentialTarget {
  name: string;
  username: string;
  password?: string;
  initialized?: boolean;
  online?: boolean;
}

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export class BotCredentialModal {
  private modal: HTMLElement;
  private returnFocus: HTMLElement | null = null;

  constructor(root: HTMLElement) {
    this.modal = document.createElement('div');
    this.modal.className = 'bp-modal-backdrop bp-cred-backdrop';
    this.modal.id = 'bp-cred-modal';
    this.modal.hidden = true;
    this.modal.innerHTML = `
      <section class="bp-modal-card bp-cred-card" id="bot-cred-dialog" role="dialog" aria-modal="true" aria-labelledby="bc-title">
        <header class="bp-modal-head">
          <div>
            <h2 id="bc-title">Thông tin tài khoản</h2>
            <p id="bc-sub" class="bp-note"></p>
          </div>
          <button type="button" id="bc-x" class="bp-modal-x" aria-label="Đóng" title="Đóng (Esc)">✕ Đóng</button>
        </header>
        <div class="bp-modal-body bp-cred-body">
          <div class="bp-cred-field">
            <label for="bc-username">Tên tài khoản (Account)</label>
            <div class="bp-cred-copy-row">
              <input id="bc-username" class="bp-mono" type="text" readonly>
              <button type="button" id="bc-copy-user" class="bp-btn-sm">Sao chép</button>
            </div>
          </div>
          <div class="bp-cred-field">
            <label for="bc-password">Mật khẩu (Password)</label>
            <div class="bp-cred-copy-row">
              <input id="bc-password" class="bp-mono" type="text" readonly>
              <button type="button" id="bc-copy-pass" class="bp-btn-sm">Sao chép</button>
            </div>
            <p id="bc-pass-hint" class="bp-note" hidden></p>
          </div>
          <p id="bc-status" class="bp-note" role="status" aria-live="polite"></p>
        </div>
        <footer class="bp-modal-foot">
          <span class="bp-note">Dùng để đăng nhập trực tiếp vào game bằng trình duyệt.</span>
          <button type="button" id="bc-close">Đóng</button>
        </footer>
      </section>
    `;
    root.appendChild(this.modal);

    this.$('bc-x').addEventListener('click', () => this.close());
    this.$('bc-close').addEventListener('click', () => this.close());
    this.modal.addEventListener('click', e => {
      if (e.target === this.modal) this.close();
    });
    this.$('bc-copy-user').addEventListener('click', () => {
      void this.copyText(this.$<HTMLInputElement>('bc-username').value, 'tên tài khoản');
    });
    this.$('bc-copy-pass').addEventListener('click', () => {
      const val = this.$<HTMLInputElement>('bc-password').value;
      if (!this.$<HTMLButtonElement>('bc-copy-pass').disabled && val) {
        void this.copyText(val, 'mật khẩu');
      }
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !this.modal.hidden) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.close();
      }
    }, true);
  }

  private $<T extends HTMLElement>(id: string): T {
    return this.modal.querySelector(`#${id}`) as T;
  }

  open(target: BotCredentialTarget, trigger?: HTMLElement | null): void {
    this.returnFocus = trigger ?? (document.activeElement as HTMLElement | null);
    const initialized = target.initialized !== false;
    const statusLabel = !initialized ? 'Chưa thiết lập' : target.online ? 'Online' : 'Offline';
    this.$('bc-title').innerHTML = `Tài khoản: ${esc(target.name)}`;
    this.$('bc-sub').textContent = `Trạng thái: ${statusLabel}`;

    const userInput = this.$<HTMLInputElement>('bc-username');
    const passInput = this.$<HTMLInputElement>('bc-password');
    const copyPassBtn = this.$<HTMLButtonElement>('bc-copy-pass');
    const hint = this.$('bc-pass-hint');

    userInput.value = target.username;
    this.$('bc-status').textContent = '';

    if (!initialized) {
      passInput.value = 'Chưa khởi tạo';
      copyPassBtn.disabled = true;
      hint.textContent = 'Tài khoản chưa được khởi tạo trên server; khi tạo sẽ dùng mật khẩu chung ở mục Thiết lập.';
      hint.hidden = false;
    } else if (target.password) {
      passInput.value = target.password;
      copyPassBtn.disabled = false;
      hint.hidden = true;
    } else {
      passInput.value = 'Chưa có dữ liệu (thử botpass)';
      copyPassBtn.disabled = true;
      hint.textContent = 'Tài khoản tạo trước khi lưu mật khẩu; mặc định các mẫu dùng "botpass".';
      hint.hidden = false;
    }

    this.modal.hidden = false;
    userInput.focus();
    userInput.select();
  }

  close(): void {
    if (this.modal.hidden) return;
    this.modal.hidden = true;
    this.returnFocus?.focus();
    this.returnFocus = null;
  }

  private async copyText(text: string, label: string): Promise<void> {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      this.$('bc-status').textContent = `Đã sao chép ${label}: ${text}`;
    } catch {
      this.$('bc-status').textContent = `Không thể tự sao chép ${label}; hãy bôi đen ô ở trên để copy.`;
    }
  }
}
