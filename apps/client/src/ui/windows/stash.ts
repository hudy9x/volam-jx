import {
  BAG_CELL_PX, BAG_COLS, BAG_PAGE_SIZE, BAG_ROWS, BAG_SIZE, KIND_SLOTS, STASH_PAGES, STASH_SIZE,
  bagCover, bagPage, canWear, findPlace, fitsAt, itemDef, itemQty, itemSize, moneyText, overlappingAt, usableItem,
  type Item, type ItemViewer, type StashMsg,
} from '@vltk/shared';
import { itemIconUrl } from '../../art/icons';
import { itemViewer, progress } from '../../state/progress';
import { inventory } from '../../state/inventory';
import { bagActivePage, stash, stashActivePage, stashQuickMode } from '../../state/stash';
import { dialogs } from '../kit/dialog';
import { $, mount } from '../kit/dom';
import { clearGridDropPreview, gridCellAt, updateGridDropPreview } from '../kit/itemGrid';
import { moneyHtml, setMoney } from '../kit/money';
import { quickbarCarry } from '../kit/quickbarCarry';
import { setSlotIcon } from '../kit/slot';
import { tooltip } from '../kit/tooltip';
import type { HudContext } from '../hud/context';
import { showItemTip } from '../tips/itemTip';
import './stash.css';

const ID = 'stash-panel';
const BANK_DLG_ID = 'stash-bank-dlg';
const HTML = `
<section id="${ID}" class="dlg hidden" data-title="Rương chứa đồ">
  <div id="stash-tabs" class="bag-tabs">${Array.from({ length: STASH_PAGES }, (_, p) =>
    `<button type="button" class="bag-tab${p ? '' : ' on'}" data-page="${p}">${p + 1}</button>`).join('')}</div>
  <div class="row spread muted">
    <span id="stash-count"></span>
    <span class="row" style="gap:4px">
      <button type="button" class="btn sm" id="stash-quick" title="Bật rồi click vật phẩm để cất nhanh vào Rương hoặc lấy ra Hành trang">Cất</button>
      <button type="button" class="btn sm" id="stash-sort" title="Sắp xếp gọn lại trang hiện tại">Xếp</button>
    </span>
  </div>
  <div id="stash-grid" style="--cell: ${BAG_CELL_PX}px; --cols: ${BAG_COLS}; --rows: ${BAG_ROWS}"></div>
  <button type="button" id="stash-money-btn" class="bag-money stash-cur-btn" title="Nhấn để gửi hoặc rút Ngân lượng">${moneyHtml('stash-money')}</button>
  <button type="button" id="stash-knb" class="stash-knb stash-cur-btn" title="Nhấn để gửi hoặc rút KNB">0 KNB</button>
  <div id="stash-note" class="muted stash-note">Nhấn Ngân lượng / KNB để gửi rút. Click vật phẩm để kéo thả.</div>
</section>

<section id="${BANK_DLG_ID}" class="dlg hidden" data-title="Gửi / Rút">
  <div class="stash-bank-dlg-body">
    <div id="stash-bank-balances" class="stash-bank-balances"></div>
    <input type="number" id="stash-bank-amount" inputmode="numeric" min="1" step="1" placeholder="Nhập số lượng (trống = tất cả)" />
    <div id="stash-bank-preview" class="stash-bank-preview muted"></div>
    <div class="row stash-bank-dlg-btns">
      <button type="button" class="btn sm" id="stash-bank-deposit">Gửi</button>
      <button type="button" class="btn sm" id="stash-bank-withdraw">Rút</button>
      <button type="button" class="btn sm" id="stash-bank-cancel">Hủy</button>
    </div>
  </div>
</section>`;

/**
 * Rương chứa đồ (NPC Thủ khố / Rương chứa đồ in town): 3 tabs × 60 cells, shared across all characters of the account.
 */
export class StashWindow {
  private data: StashMsg = stash.get();
  private page = 0;
  private bankCurrency: 'money' | 'knb' = 'money';

  constructor(parent: HTMLElement, private ctx: HudContext) {
    mount(parent, HTML);
    stashActivePage.set(0);
    dialogs.register(ID, {
      onClose: () => {
        stashQuickMode.set(false);
        dialogs.close(BANK_DLG_ID);
        clearGridDropPreview($('stash-grid'));
        const bagGrid = document.getElementById('bag-grid');
        if (bagGrid) clearGridDropPreview(bagGrid);
      },
    });
    dialogs.register(BANK_DLG_ID);
    this.buildGrid();
    $('stash-tabs').querySelectorAll<HTMLElement>('.bag-tab').forEach(tab => {
      const page = Number(tab.dataset.page);
      tab.addEventListener('click', () => this.showPage(page));
    });
    $('stash-quick').addEventListener('click', () => {
      const next = !stashQuickMode.get();
      stashQuickMode.set(next);
      if (next) this.ctx.openBag();
    });
    $('stash-sort').addEventListener('click', () => this.ctx.actions()?.bagSort(this.page, 'stash'));
    $('stash-money-btn').addEventListener('click', () => this.openBankDialog('money'));
    $('stash-knb').addEventListener('click', () => this.openBankDialog('knb'));

    const amountInput = $<HTMLInputElement>('stash-bank-amount');
    amountInput.addEventListener('input', () => this.renderBankPreview());
    amountInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') sendCurrency('deposit');
    });

    const sendCurrency = (op: 'deposit' | 'withdraw') => {
      const raw = Math.floor(Number(amountInput.value));
      const inv = inventory.get();
      const fallback = op === 'deposit'
        ? (this.bankCurrency === 'money' ? inv.money : (inv.knb ?? 0))
        : (this.bankCurrency === 'money' ? this.data.money : this.data.knb);
      const amount = Number.isFinite(raw) && raw > 0 ? raw : fallback;
      if (!(amount > 0)) {
        this.ctx.notice(op === 'deposit' ? 'Không có số dư để gửi.' : 'Trong rương không có số dư để rút.');
        return;
      }
      this.ctx.actions()?.stashCurrency(op, this.bankCurrency, amount);
      amountInput.value = '';
      dialogs.close(BANK_DLG_ID);
    };
    $('stash-bank-deposit').addEventListener('click', () => sendCurrency('deposit'));
    $('stash-bank-withdraw').addEventListener('click', () => sendCurrency('withdraw'));
    $('stash-bank-cancel').addEventListener('click', () => dialogs.close(BANK_DLG_ID));

    stashQuickMode.watch(on => {
      $('stash-quick').classList.toggle('on', on);
      $('stash-grid').classList.toggle('stash-quick', on);
      document.body.classList.toggle('stash-quick-cursor', on);
      $('stash-note').textContent = on
        ? 'Đang bật Cất: click vật phẩm để chuyển nhanh giữa Hành trang và Rương.'
        : 'Nhấn Ngân lượng / KNB để gửi rút. Click vật phẩm để kéo thả.';
      if (!on) {
        clearGridDropPreview($('stash-grid'));
        const bagGrid = document.getElementById('bag-grid');
        if (bagGrid) clearGridDropPreview(bagGrid);
      }
    }, false);

    inventory.watch(() => {
      if (dialogs.isOpen(BANK_DLG_ID)) this.renderBankDialog();
    }, false);
    stash.watch(msg => {
      this.data = msg;
      this.render();
      if (dialogs.isOpen(BANK_DLG_ID)) this.renderBankDialog();
    }, false);
    let wearKey = '';
    progress.watch(p => {
      const key = p ? `${p.progress.level}|${p.stats.str}|${p.stats.dex}|${p.faction}|${p.series}|${this.ctx.self()?.gender ?? ''}` : '';
      if (key !== wearKey) { wearKey = key; if (dialogs.isOpen(ID)) this.render(); }
    }, false);
  }

  toggle(open?: boolean): void {
    dialogs.toggle(ID, open);
    if (dialogs.isOpen(ID)) {
      this.render();
      this.ctx.openBag();
    }
  }

  private openBankDialog(currency: 'money' | 'knb'): void {
    this.bankCurrency = currency;
    dialogs.setTitle(BANK_DLG_ID, currency === 'money' ? 'Gửi / Rút Ngân lượng' : 'Gửi / Rút KNB');
    const input = $<HTMLInputElement>('stash-bank-amount');
    input.value = '';
    this.renderBankDialog();
    dialogs.open(BANK_DLG_ID);
    input.focus();
  }

  private renderBankDialog(): void {
    const inv = inventory.get();
    const isMoney = this.bankCurrency === 'money';
    const bagBal = isMoney ? `${moneyText(inv.money)} lượng` : `${(inv.knb ?? 0).toLocaleString('vi-VN')} KNB`;
    const stashBal = isMoney ? `${moneyText(this.data.money ?? 0)} lượng` : `${(this.data.knb ?? 0).toLocaleString('vi-VN')} KNB`;
    $('stash-bank-balances').innerHTML = `<div>Hành trang: <b>${bagBal}</b></div><div>Trong rương: <b>${stashBal}</b></div>`;
    this.renderBankPreview();
  }

  private renderBankPreview(): void {
    const raw = Math.floor(Number($<HTMLInputElement>('stash-bank-amount').value));
    const el = $('stash-bank-preview');
    if (!(Number.isFinite(raw) && raw > 0)) {
      el.textContent = '';
      return;
    }
    el.textContent = this.bankCurrency === 'money'
      ? `= ${moneyText(raw)} lượng`
      : `= ${raw.toLocaleString('vi-VN')} KNB`;
  }

  private showPage(page: number): void {
    if (page === this.page) return;
    this.page = page;
    stashActivePage.set(page);
    $('stash-tabs').querySelectorAll<HTMLElement>('.bag-tab').forEach(t => t.classList.toggle('on', Number(t.dataset.page) === page));
    this.render();
  }

  private viewer(): ItemViewer | null {
    return itemViewer(this.ctx.self());
  }

  private buildGrid(): void {
    const grid = $('stash-grid');
    const clearTabs = () => $('stash-tabs').querySelectorAll<HTMLElement>('.bag-tab.drop-over').forEach(t => t.classList.remove('drop-over'));
    quickbarCarry.registerTarget({
      onHover: (payload, clientX, clientY, hitEl) => {
        if (payload.kind !== 'item') return false;
        const tab = hitEl?.closest<HTMLElement>('#stash-tabs .bag-tab') ?? null;
        if (tab) {
          clearGridDropPreview(grid);
          clearTabs();
          tab.classList.add('drop-over');
          return true;
        }
        clearTabs();
        if (!hitEl?.closest('#stash-grid')) return false;
        const to = gridCellAt(grid, { clientX, clientY }, payload.grab, this.page);
        if (payload.source === 'bag') {
          const ok = to >= 0 && fitsAt(this.data.stash, payload.def, to, -1);
          updateGridDropPreview(grid, to, payload.def, ok);
          return true;
        }
        const hits = to >= 0 ? overlappingAt(this.data.stash, payload.def, to, payload.index, STASH_SIZE) : null;
        const ok = !!hits && (hits.length === 0 || hits.length === 1);
        updateGridDropPreview(grid, to, payload.def, ok);
        return true;
      },
      onClear: () => {
        clearTabs();
        clearGridDropPreview(grid);
      },
      onDrop: (payload, clientX, clientY, hitEl) => {
        if (payload.kind !== 'item') return false;
        const tab = hitEl?.closest<HTMLElement>('#stash-tabs .bag-tab') ?? null;
        if (tab) {
          const page = Number(tab.dataset.page);
          if (payload.source === 'bag') {
            this.ctx.actions()?.bagToStash(payload.index, undefined, page);
            return true;
          }
          const from = payload.index;
          const to = findPlace(this.data.stash, itemDef(this.data.stash[from]), from, page, STASH_SIZE);
          if (to < 0) this.ctx.notice('Trang rương này không đủ chỗ.');
          else if (to !== from) this.ctx.actions()?.stashMove(from, to);
          return true;
        }
        if (!hitEl?.closest('#stash-grid')) return false;
        const to = gridCellAt(grid, { clientX, clientY }, payload.grab, this.page);
        if (to < 0) return true;
        if (payload.source === 'bag') {
          this.ctx.actions()?.bagToStash(payload.index, to);
          return true;
        }
        if (to !== payload.index) this.ctx.actions()?.stashMove(payload.index, to);
        return true;
      },
    });
  }

  private piece(i: number, item: Item): HTMLElement {
    const def = itemDef(item)!;
    const [w, h] = itemSize(def);
    const el = document.createElement('div');
    el.className = 'slot bag-item';
    el.dataset.uid = item.uid;
    if (quickbarCarry.activeItemUid() === item.uid) el.classList.add('carry-source');
    const local = i % BAG_PAGE_SIZE;
    el.style.left = `${(local % BAG_COLS) * BAG_CELL_PX}px`;
    el.style.top = `${Math.floor(local / BAG_COLS) * BAG_CELL_PX}px`;
    el.style.width = `${w * BAG_CELL_PX}px`;
    el.style.height = `${h * BAG_CELL_PX}px`;
    const viewer = this.viewer();
    setSlotIcon(el, def, { quality: item.q, wearable: usableItem(def) || !KIND_SLOTS[def.kind].length || canWear(def, viewer), qty: itemQty(item) });
    el.addEventListener('click', e => {
      e.stopPropagation();
      if (stashQuickMode.get()) {
        tooltip.hide();
        const bagGrid = document.getElementById('bag-grid');
        if (bagGrid) clearGridDropPreview(bagGrid);
        const targetPage = bagActivePage.get();
        const to = findPlace(inventory.get().bag, def, -1, targetPage, BAG_SIZE);
        if (to < 0) {
          this.ctx.notice('Không cất được vì hiện tại không có chỗ trống.');
          return;
        }
        this.ctx.actions()?.stashToBag(i, undefined, targetPage);
        return;
      }
      quickbarCarry.start({
        kind: 'item',
        source: 'stash',
        index: i,
        defId: item.def,
        def,
        usable: usableItem(def),
        uid: item.uid,
        grab: [(w * BAG_CELL_PX) / 2, (h * BAG_CELL_PX) / 2],
        iconUrl: itemIconUrl(def),
        label: def.name,
        sourceEl: el,
      }, e.clientX, e.clientY);
    });
    el.addEventListener('mouseenter', () => {
      if (stashQuickMode.get()) {
        const bagGrid = document.getElementById('bag-grid');
        const targetPage = bagActivePage.get();
        const to = findPlace(inventory.get().bag, def, -1, targetPage, BAG_SIZE);
        if (bagGrid) {
          if (to >= 0) updateGridDropPreview(bagGrid, to, def, true);
          else clearGridDropPreview(bagGrid);
        }
        showItemTip(def, el, {
          item,
          viewer: this.viewer(),
          hint: to >= 0 ? 'Click: lấy nhanh sang Hành trang' : 'Trang hành trang hiện tại không có chỗ trống',
        });
        return;
      }
      showItemTip(def, el, { item, viewer: this.viewer(), hint: 'Click để di chuyển sang Hành trang' });
    });
    el.addEventListener('mouseleave', () => {
      showItemTip(null);
      if (stashQuickMode.get()) {
        const bagGrid = document.getElementById('bag-grid');
        if (bagGrid) clearGridDropPreview(bagGrid);
      }
    });
    return el;
  }

  private render(): void {
    if (stashQuickMode.get()) {
      const bagGrid = document.getElementById('bag-grid');
      if (bagGrid) clearGridDropPreview(bagGrid);
    }
    const grid = $('stash-grid');
    const hoveredUid = grid.querySelector<HTMLElement>('.bag-item:hover')?.dataset.uid ?? null;
    const pieces: HTMLElement[] = [];
    let hoveredMatch: { item: Item; el: HTMLElement } | null = null;
    this.data.stash.forEach((item, i) => {
      if (item && itemDef(item) && bagPage(i) === this.page) {
        const pieceEl = this.piece(i, item);
        if (hoveredUid && item.uid === hoveredUid) hoveredMatch = { item, el: pieceEl };
        pieces.push(pieceEl);
      }
    });
    grid.replaceChildren(...pieces);
    if (hoveredUid) {
      if (hoveredMatch) {
        const match = hoveredMatch as { item: Item; el: HTMLElement };
        const def = itemDef(match.item);
        if (def) showItemTip(def, match.el, { item: match.item, viewer: this.viewer(), hint: 'Click để di chuyển sang Hành trang' });
      } else {
        tooltip.hide();
      }
    }
    const cover = bagCover(this.data.stash, -1, STASH_SIZE);
    const used = cover.slice(this.page * BAG_PAGE_SIZE, (this.page + 1) * BAG_PAGE_SIZE).filter(c => c >= 0).length;
    $('stash-count').textContent = `${used}/${BAG_PAGE_SIZE} ô`;
    setMoney($('stash-money'), this.data.money ?? 0);
    $('stash-knb').textContent = `${(this.data.knb ?? 0).toLocaleString('vi-VN')} KNB`;
  }
}

