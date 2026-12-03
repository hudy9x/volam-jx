import {
  BAG_CELL_PX, BAG_COLS, BAG_PAGE_SIZE, BAG_ROWS, KIND_SLOTS, STASH_PAGES, STASH_SIZE,
  bagCover, bagPage, canWear, findPlace, fitsAt, itemDef, itemQty, itemSize, overlappingAt, usableItem,
  type Item, type ItemViewer, type StashMsg,
} from '@vltk/shared';
import { itemIconUrl } from '../../art/icons';
import { itemViewer, progress } from '../../state/progress';
import { inventory } from '../../state/inventory';
import { stash } from '../../state/stash';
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
const HTML = `
<section id="${ID}" class="dlg hidden" data-title="Rương chứa đồ">
  <div id="stash-tabs" class="bag-tabs">${Array.from({ length: STASH_PAGES }, (_, p) =>
    `<button type="button" class="bag-tab${p ? '' : ' on'}" data-page="${p}">${p + 1}</button>`).join('')}</div>
  <div class="row spread muted"><span>Dùng chung tài khoản</span><span class="row" style="gap:6px"><span id="stash-count"></span><button type="button" class="btn sm" id="stash-sort" title="Sắp xếp gọn lại trang hiện tại">Xếp</button></span></div>
  <div id="stash-grid" style="--cell: ${BAG_CELL_PX}px; --cols: ${BAG_COLS}; --rows: ${BAG_ROWS}"></div>
  <div class="bag-money">${moneyHtml('stash-money')}</div>
  <div id="stash-knb" class="stash-knb">0 Kim nguyên bảo</div>
  <div class="stash-bank">
    <div class="stash-bank-tabs">
      <button type="button" class="btn sm on" id="stash-cur-money" data-cur="money">Ngân lượng</button>
      <button type="button" class="btn sm" id="stash-cur-knb" data-cur="knb">KNB</button>
    </div>
    <div class="row stash-bank-row">
      <input type="number" id="stash-amount" min="1" step="1" placeholder="Số lượng" />
      <button type="button" class="btn sm" id="stash-deposit" title="Gửi từ hành trang vào rương">Gửi</button>
      <button type="button" class="btn sm" id="stash-withdraw" title="Rút từ rương về hành trang">Rút</button>
    </div>
  </div>
  <div class="muted stash-note">Click vật phẩm rồi click sang Hành trang hoặc Rương chứa đồ để chuyển.</div>
</section>`;

/**
 * Rương chứa đồ (NPC Thủ khố / Rương chứa đồ in town): 3 tabs × 60 cells, shared across all characters of the account.
 */
export class StashWindow {
  private data: StashMsg = stash.get();
  private page = 0;
  private currency: 'money' | 'knb' = 'money';

  constructor(parent: HTMLElement, private ctx: HudContext) {
    mount(parent, HTML);
    dialogs.register(ID);
    this.buildGrid();
    $('stash-tabs').querySelectorAll<HTMLElement>('.bag-tab').forEach(tab => {
      const page = Number(tab.dataset.page);
      tab.addEventListener('click', () => this.showPage(page));
    });
    $('stash-sort').addEventListener('click', () => this.ctx.actions()?.bagSort(this.page, 'stash'));
    const setCurrency = (c: 'money' | 'knb') => {
      this.currency = c;
      $('stash-cur-money').classList.toggle('on', c === 'money');
      $('stash-cur-knb').classList.toggle('on', c === 'knb');
    };
    $('stash-cur-money').addEventListener('click', () => setCurrency('money'));
    $('stash-cur-knb').addEventListener('click', () => setCurrency('knb'));
    const sendCurrency = (op: 'deposit' | 'withdraw') => {
      const input = $<HTMLInputElement>('stash-amount');
      const raw = Math.floor(Number(input.value));
      const fallback = op === 'deposit'
        ? (this.currency === 'money' ? inventory.get().money : (inventory.get().knb ?? 0))
        : (this.currency === 'money' ? this.data.money : this.data.knb);
      const amount = Number.isFinite(raw) && raw > 0 ? raw : fallback;
      if (!(amount > 0)) {
        this.ctx.notice(op === 'deposit' ? 'Không có số dư để gửi.' : 'Trong rương không có số dư để rút.');
        return;
      }
      this.ctx.actions()?.stashCurrency(op, this.currency, amount);
      input.value = '';
    };
    $('stash-deposit').addEventListener('click', () => sendCurrency('deposit'));
    $('stash-withdraw').addEventListener('click', () => sendCurrency('withdraw'));
    stash.watch(msg => {
      this.data = msg;
      this.render();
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

  private showPage(page: number): void {
    if (page === this.page) return;
    this.page = page;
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
      showItemTip(def, el, { item, viewer: this.viewer(), hint: 'Click để di chuyển sang Hành trang' });
    });
    el.addEventListener('mouseleave', () => showItemTip(null));
    return el;
  }

  private render(): void {
    const pieces: HTMLElement[] = [];
    this.data.stash.forEach((item, i) => {
      if (item && itemDef(item) && bagPage(i) === this.page) pieces.push(this.piece(i, item));
    });
    if ($('stash-grid').querySelector('.bag-item:hover')) tooltip.hide();
    $('stash-grid').replaceChildren(...pieces);
    const cover = bagCover(this.data.stash, -1, STASH_SIZE);
    const used = cover.slice(this.page * BAG_PAGE_SIZE, (this.page + 1) * BAG_PAGE_SIZE).filter(c => c >= 0).length;
    $('stash-count').textContent = `${used}/${BAG_PAGE_SIZE} ô`;
    setMoney($('stash-money'), this.data.money ?? 0);
    $('stash-knb').textContent = `${(this.data.knb ?? 0).toLocaleString('vi-VN')} Kim nguyên bảo`;
  }
}

