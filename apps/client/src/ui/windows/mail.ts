import {
  MAIL_LIMITS, TOKEN_ITEM_ID, TOWN_PORTAL_ID,
  itemDef, itemQty, moneyText,
  type Item, type MailMessage,
} from '@vltk/shared';
import { itemIconUrl } from '../../art/icons';
import { inventory } from '../../state/inventory';
import { mailInbox, mailResult } from '../../state/mail';
import { itemViewer } from '../../state/progress';
import type { HudContext } from '../hud/context';
import { dialogs } from '../kit/dialog';
import { $, mount } from '../kit/dom';
import { tooltip } from '../kit/tooltip';
import { showItemTip } from '../tips/itemTip';
import './mail.css';

const ID = 'mail-dlg';

const HTML = `
<section id="${ID}" class="dlg hidden" data-title="Hộp thư">
  <div class="mail-tabs">
    <button type="button" class="btn sm on" id="mail-tab-inbox">Hộp thư đến</button>
    <button type="button" class="btn sm" id="mail-tab-compose">Soạn thư</button>
  </div>

  <div id="mail-pane-inbox" class="mail-pane">
    <div class="mail-inbox-layout">
      <div id="mail-list" class="mail-list"></div>
      <div id="mail-detail" class="mail-detail"></div>
    </div>
  </div>

  <div id="mail-pane-compose" class="mail-pane hidden">
    <div class="mail-compose">
      <div class="mail-field">
        <label for="mail-to">Người nhận (tên nhân vật)</label>
        <input id="mail-to" type="text" maxlength="32" placeholder="Nhập tên nhân vật nhận thư" />
      </div>
      <div class="mail-field">
        <label for="mail-subject">Tiêu đề</label>
        <input id="mail-subject" type="text" maxlength="${MAIL_LIMITS.maxSubject}" placeholder="Không bắt buộc" />
      </div>
      <div class="mail-field">
        <label for="mail-body">Nội dung</label>
        <textarea id="mail-body" maxlength="${MAIL_LIMITS.maxBody}" placeholder="Nhập lời nhắn..."></textarea>
      </div>
      <div class="mail-field">
        <label for="mail-money">Ngân lượng đính kèm</label>
        <div class="mail-money-row">
          <input id="mail-money" type="number" inputmode="numeric" min="0" step="1" value="0" />
          <span id="mail-money-preview" class="muted">0 lượng</span>
        </div>
      </div>
      <div class="mail-field">
        <label>Chọn vật phẩm trong hành trang (<span id="mail-pick-count">0</span>/${MAIL_LIMITS.maxItemsPerMail})</label>
        <div id="mail-bag-pick" class="mail-bag-pick"></div>
      </div>
      <div class="mail-compose-foot">
        <span id="mail-bag-money" class="muted"></span>
        <button type="button" class="btn sm" id="mail-send-btn">Gửi thư</button>
      </div>
    </div>
  </div>
</section>`;

function esc(s: string): string {
  return s.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] ?? ch));
}

function fmtTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} ${dd}/${mo}`;
}

export class MailWindow {
  private tab: 'inbox' | 'compose' = 'inbox';
  private selectedId = '';
  private selectedBag = new Set<number>();

  constructor(parent: HTMLElement, private ctx: HudContext) {
    mount(parent, HTML);
    dialogs.register(ID, {
      onOpen: () => {
        this.ctx.actions()?.mailList();
        this.render();
      },
      onClose: () => tooltip.hide(),
    });

    $('mail-tab-inbox').addEventListener('click', () => this.switchTab('inbox'));
    $('mail-tab-compose').addEventListener('click', () => this.switchTab('compose'));

    const moneyInput = $('mail-money') as HTMLInputElement;
    moneyInput.addEventListener('input', () => {
      const val = Math.max(0, Math.floor(Number(moneyInput.value) || 0));
      $('mail-money-preview').textContent = val > 0 ? `${moneyText(val)} lượng` : '0 lượng';
    });

    $('mail-send-btn').addEventListener('click', () => this.submitMail());

    mailInbox.watch(() => {
      if (dialogs.isOpen(ID)) this.renderInbox();
    }, false);
    inventory.watch(() => {
      if (dialogs.isOpen(ID) && this.tab === 'compose') this.renderComposeBag();
    }, false);
    mailResult.watch(res => {
      if (!res) return;
      if (!res.ok) {
        if (res.error) this.ctx.notice(res.error);
        return;
      }
      if (res.op === 'send') {
        this.ctx.notice('Đã gửi thư thành công.');
        this.selectedBag.clear();
        ($('mail-subject') as HTMLInputElement).value = '';
        ($('mail-body') as HTMLTextAreaElement).value = '';
        ($('mail-money') as HTMLInputElement).value = '0';
        $('mail-money-preview').textContent = '0 lượng';
        this.renderComposeBag();
      } else if (res.op === 'claim') {
        this.ctx.notice(res.error || 'Đã nhận vật phẩm và ngân lượng từ thư.');
      } else if (res.op === 'delete') {
        if (this.selectedId === res.id) this.selectedId = '';
        this.ctx.notice('Đã xóa thư.');
      }
    }, false);
  }

  toggle(): void {
    dialogs.toggle(ID);
  }

  openCompose(toName = ''): void {
    this.switchTab('compose');
    if (toName) ($('mail-to') as HTMLInputElement).value = toName;
    dialogs.open(ID);
    this.renderComposeBag();
  }

  private switchTab(tab: 'inbox' | 'compose'): void {
    this.tab = tab;
    $('mail-tab-inbox').classList.toggle('on', tab === 'inbox');
    $('mail-tab-compose').classList.toggle('on', tab === 'compose');
    $('mail-pane-inbox').classList.toggle('hidden', tab !== 'inbox');
    $('mail-pane-compose').classList.toggle('hidden', tab !== 'compose');
    tooltip.hide();
    this.render();
  }

  private render(): void {
    if (this.tab === 'inbox') this.renderInbox();
    else this.renderComposeBag();
  }

  private renderInbox(): void {
    const { mails } = mailInbox.get();
    const listEl = $('mail-list');
    const detailEl = $('mail-detail');

    if (!mails.length) {
      this.selectedId = '';
      listEl.innerHTML = '<div class="muted" style="padding:12px;">Hộp thư trống.</div>';
      detailEl.innerHTML = '<div class="muted" style="padding:12px;">Chưa có thư nào.</div>';
      return;
    }

    if (!this.selectedId || !mails.some(m => m.id === this.selectedId)) {
      this.selectedId = mails[0].id;
    }

    listEl.innerHTML = '';
    for (const m of mails) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const hasAttach = m.items.length > 0 || m.money > 0;
      const unread = !m.read || hasAttach;
      btn.className = `mail-row${m.id === this.selectedId ? ' on' : ''}${unread ? ' unread' : ''}`;
      const badge = hasAttach
        ? `${m.items.length ? `${m.items.length} món` : ''}${m.items.length && m.money > 0 ? ' · ' : ''}${m.money > 0 ? `${moneyText(m.money)}` : ''}`
        : 'Đã nhận';
      btn.innerHTML = `
        <div class="mail-row-top">
          <span class="mail-row-from">${esc(m.fromName)}</span>
          <span class="mail-row-badge">${esc(badge)}</span>
        </div>
        <div class="mail-row-subj">${esc(m.subject || '(Không tiêu đề)')}</div>
        <div class="mail-row-time">${fmtTime(m.sentAt)}</div>`;
      btn.addEventListener('click', () => {
        this.selectedId = m.id;
        this.renderInbox();
      });
      listEl.appendChild(btn);
    }

    const active = mails.find(m => m.id === this.selectedId) ?? mails[0];
    this.renderDetail(detailEl, active);
  }

  private renderDetail(detailEl: HTMLElement, m: MailMessage): void {
    const hasAttach = m.items.length > 0 || m.money > 0;
    detailEl.innerHTML = `
      <div class="mail-detail-head">
        <div class="mail-detail-subj">${esc(m.subject || '(Không tiêu đề)')}</div>
        <div class="muted">Từ: <b>${esc(m.fromName)}</b> · ${fmtTime(m.sentAt)}</div>
      </div>
      <div class="mail-detail-body">${esc(m.body || '(Không có lời nhắn)')}</div>`;

    if (hasAttach) {
      const attachBox = document.createElement('div');
      attachBox.className = 'mail-attach-box';
      if (m.money > 0) {
        const moneyEl = document.createElement('div');
        moneyEl.className = 'mail-money-tag';
        moneyEl.textContent = `Ngân lượng: ${moneyText(m.money)} lượng`;
        attachBox.appendChild(moneyEl);
      }
      if (m.items.length > 0) {
        const grid = document.createElement('div');
        grid.className = 'mail-attach-grid';
        for (const item of m.items) {
          const def = itemDef(item);
          const slot = document.createElement('div');
          slot.className = 'mail-item-slot';
          if (def?.icon) {
            const img = document.createElement('img');
            img.src = itemIconUrl(def);
            img.alt = def.name;
            slot.appendChild(img);
          }
          const qty = itemQty(item);
          if (qty > 1) {
            const q = document.createElement('span');
            q.className = 'qty';
            q.textContent = String(qty);
            slot.appendChild(q);
          }
          slot.addEventListener('mouseenter', () => {
            if (def) showItemTip(def, slot, { item, viewer: itemViewer(this.ctx.self()) ?? undefined });
          });
          slot.addEventListener('mouseleave', () => showItemTip(null));
          slot.addEventListener('click', () => {
            if (def) showItemTip(def, slot, { item, viewer: itemViewer(this.ctx.self()) ?? undefined });
          });
          grid.appendChild(slot);
        }
        attachBox.appendChild(grid);
      }
      detailEl.appendChild(attachBox);
    }

    const actions = document.createElement('div');
    actions.className = 'mail-detail-actions';
    if (hasAttach) {
      const claimBtn = document.createElement('button');
      claimBtn.type = 'button';
      claimBtn.className = 'btn sm';
      claimBtn.textContent = 'Nhận đồ & tiền';
      claimBtn.addEventListener('click', () => this.ctx.actions()?.mailClaim(m.id));
      actions.appendChild(claimBtn);
    }
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn sm';
    delBtn.textContent = 'Xóa thư';
    delBtn.disabled = hasAttach;
    if (hasAttach) delBtn.title = 'Nhận hết đồ & tiền trước khi xóa';
    delBtn.addEventListener('click', () => this.ctx.actions()?.mailDelete(m.id));
    actions.appendChild(delBtn);

    const replyBtn = document.createElement('button');
    replyBtn.type = 'button';
    replyBtn.className = 'btn sm';
    replyBtn.textContent = 'Trả lời';
    replyBtn.addEventListener('click', () => this.openCompose(m.fromName));
    actions.appendChild(replyBtn);

    detailEl.appendChild(actions);
  }

  private renderComposeBag(): void {
    const inv = inventory.get();
    const bagEl = $('mail-bag-pick');
    $('mail-bag-money').textContent = `Túi hiện có: ${moneyText(inv.money)} lượng`;

    // Lọc bỏ các slot không còn món hợp lệ
    for (const idx of [...this.selectedBag]) {
      const it = inv.bag[idx];
      if (!it || it.def === TOKEN_ITEM_ID || it.def === TOWN_PORTAL_ID) {
        this.selectedBag.delete(idx);
      }
    }
    $('mail-pick-count').textContent = String(this.selectedBag.size);

    bagEl.innerHTML = '';
    let count = 0;
    inv.bag.forEach((item: Item | null, idx: number) => {
      if (!item) return;
      if (item.def === TOKEN_ITEM_ID || item.def === TOWN_PORTAL_ID) return;
      count++;
      const def = itemDef(item);
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = `mail-pick-slot${this.selectedBag.has(idx) ? ' on' : ''}`;
      if (def?.icon) {
        const img = document.createElement('img');
        img.src = itemIconUrl(def);
        img.alt = def.name;
        slot.appendChild(img);
      }
      const qty = itemQty(item);
      if (qty > 1) {
        const q = document.createElement('span');
        q.className = 'qty';
        q.textContent = String(qty);
        slot.appendChild(q);
      }
      slot.addEventListener('mouseenter', () => {
        if (def) showItemTip(def, slot, { item, viewer: itemViewer(this.ctx.self()) ?? undefined, hint: 'Click để đính kèm / bỏ chọn' });
      });
      slot.addEventListener('mouseleave', () => showItemTip(null));
      slot.addEventListener('click', () => {
        if (this.selectedBag.has(idx)) {
          this.selectedBag.delete(idx);
        } else {
          if (this.selectedBag.size >= MAIL_LIMITS.maxItemsPerMail) {
            this.ctx.notice(`Mỗi thư chỉ gửi tối đa ${MAIL_LIMITS.maxItemsPerMail} vật phẩm.`);
            return;
          }
          this.selectedBag.add(idx);
        }
        this.renderComposeBag();
      });
      bagEl.appendChild(slot);
    });

    if (count === 0) {
      bagEl.innerHTML = '<div class="muted">Không có vật phẩm nào có thể gửi.</div>';
    }
  }

  private submitMail(): void {
    const toName = ($('mail-to') as HTMLInputElement).value.trim();
    const subject = ($('mail-subject') as HTMLInputElement).value.trim();
    const body = ($('mail-body') as HTMLTextAreaElement).value.trim();
    const money = Math.max(0, Math.floor(Number(($('mail-money') as HTMLInputElement).value) || 0));
    const bagIndices = [...this.selectedBag];
    if (!toName) {
      this.ctx.notice('Vui lòng nhập tên người nhận.');
      return;
    }
    if (!bagIndices.length && money <= 0 && !subject && !body) {
      this.ctx.notice('Vui lòng nhập nội dung, tiền hoặc chọn vật phẩm.');
      return;
    }
    this.ctx.actions()?.mailSend({ toName, subject, body, bagIndices, money });
  }
}
