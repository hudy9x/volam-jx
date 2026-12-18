import { initMarket, openMarketPost } from './market';
import {
  BAG_CELL_PX, BAG_COLS, BAG_PAGES, BAG_PAGE_SIZE, BAG_ROWS, BAG_SIZE, KIND_SLOTS, SELL_ALL_OPTIONS, STALL_SIZE, STASH_SIZE, TOWN_PORTAL_ID,
  appraiseEquip, bagCover, bagPage, canWear, collectSellAllIndices, equipError, findPlace, fitsAt, itemDef, itemQty,
  itemSize, moneyText, overlappingAt, sellPrice, usableItem, type InventoryMsg, type Item, type ItemViewer, type SellAllMode,
} from '@vltk/shared';
import { itemIconUrl } from '../../art/icons';
import { itemViewer, progress } from '../../state/progress';
import { inventory } from '../../state/inventory';
import { ownStallTitle } from '../../state/stall';
import { bagActivePage, stash, stashActivePage, stashQuickMode } from '../../state/stash';
import { trade } from '../../state/trade';
import { dialogs } from '../kit/dialog';
import { $, mount } from '../kit/dom';
import { clearGridDropPreview, gridCellAt, updateGridDropPreview } from '../kit/itemGrid';
import { moneyHtml, setMoney } from '../kit/money';
import { setSlotIcon } from '../kit/slot';
import { quickbarCarry } from '../kit/quickbarCarry';
import { tooltip } from '../kit/tooltip';
import type { HudContext } from '../hud/context';
import { showItemTip } from '../tips/itemTip';
import { askSell } from './shop';
import { TOKEN_ITEM_ID } from '@vltk/shared';
import type { TradeConfirm } from './tradeConfirm';
import './inventory.css';

const ID = 'bag-panel';
const SELL_ALL_DLG_ID = 'bag-sell-all-dlg';
const HTML = `
<section id="${ID}" class="dlg hidden" data-title="Hành trang">
  <div id="bag-tabs" class="bag-tabs">${Array.from({ length: BAG_PAGES }, (_, p) =>
  `<button type="button" class="bag-tab${p ? '' : ' on'}" data-page="${p}">${p + 1}</button>`).join('')}</div>
  <div class="row spread muted bag-header-row"><span id="bag-mode-hint">Vật phẩm</span><span class="row bag-header-right"><span id="bag-count"></span><button type="button" class="btn sm" id="bag-sort" title="Sắp xếp gọn lại trang hiện tại">Xếp</button></span></div>
  <div id="bag-grid" style="--cell: ${BAG_CELL_PX}px; --cols: ${BAG_COLS}; --rows: ${BAG_ROWS}"></div>
  <div class="bag-money">${moneyHtml('bag-money')}</div><div id="bag-knb">0 KNB</div>
  <div class="row bag-actions">
    <button type="button" class="btn sm" id="bag-split" title="Bật rồi click vào chồng vật phẩm để tách (hoặc Shift+Click)">Tách</button>
    <button type="button" class="btn sm" id="bag-throw" title="Bật rồi click vào món để vứt xuống đất (nhặt lại được trong 60 giây)">Vứt</button>
    <button type="button" class="btn sm" id="bag-announce">Rao bán</button>
    <button type="button" class="btn sm" id="bag-sell" title="Bật rồi click vào món để bán (1/4 giá)">Bán</button>
    <button type="button" class="btn sm" id="bag-price" title="Bật rồi click vào món (trang 1–2) để định giá bày bán">Định giá</button>
    <button type="button" class="btn sm" id="bag-stall" title="Mở / Ngưng sạp bày bán tại chỗ">Bày bán</button>
    <button type="button" class="btn sm" id="bag-appraisal" title="Bật/tắt Giám định: 1 sao (xám), 2 sao (xanh lam), 3 sao (xanh lá), 4 sao (tím), 5 sao (vàng)">Giám định</button>
    <button type="button" class="btn sm" id="bag-sell-all" title="Mở hộp thoại bán nhanh toàn bộ hoặc theo số sao Giám định">Bán hết</button>
  </div>
</section>

<section id="${SELL_ALL_DLG_ID}" class="dlg hidden" data-title="Bán hết hành trang">
  <div id="bag-sell-all-body" class="bag-sell-all-body"></div>
</section>`;

/**
 * Hành trang (I), like the original bag window (ui3/随身物品.ini): the bag (state/inventory.ts) and tiền túi under it; worn
 * items are in the Trang bị và Thuộc tính window (windows/character.ts). The bag is a 6 x 10 grid of 28 px cells
 * where each piece takes its size (items/bag.ts), green when the character can wear / use it, dark red when not, a
 * frame for tím / hoàng kim / bạch kim pieces. Click: wear / use (thuốc); with a shop in Bán mode: sell. Drag a piece to
 * another place of the grid; usable items also onto keys 1–9 (mouse only: touch dragging comes with the mobile UI).
 */
export class InventoryWindow {
  private inv: InventoryMsg = inventory.get();
  /** Page shown: 0 = hành trang, 1–4 = rương mở rộng (items/bag.ts). */
  private page = 0;
  /** Click mode of the bag's own buttons: throw on the ground / sell / price (USER 2026-11-12). */
  private mode: 'none' | 'throw' | 'sell' | 'announce' | 'split' | 'price' = 'none';
  private appraisalOn = false;
  private lastPageSig = '';
  private wearKey = '';
  private sellAllConfirm: SellAllMode | null = null;

  constructor(parent: HTMLElement, private ctx: HudContext, private confirm: TradeConfirm) {
    mount(parent, HTML);
    bagActivePage.set(0);
    initMarket(parent, ctx);
    $('bag-announce').addEventListener('click', () => this.setMode(this.mode === 'announce' ? 'none' : 'announce'));
    dialogs.register(ID, {
      onClose: () => {
        this.setMode('none');
        dialogs.close(SELL_ALL_DLG_ID);
        stashQuickMode.set(false);
        const stashGrid = document.getElementById('stash-grid');
        if (stashGrid) clearGridDropPreview(stashGrid);
      },
    });
    dialogs.register(SELL_ALL_DLG_ID, {
      onClose: () => {
        this.sellAllConfirm = null;
      },
    });
    this.buildBag();
    $('bag-tabs').querySelectorAll<HTMLElement>('.bag-tab').forEach(tab => {
      const page = Number(tab.dataset.page);
      tab.addEventListener('click', () => this.showPage(page));
    });
    $('bag-sort').addEventListener('click', () => this.ctx.actions()?.bagSort(this.page, 'bag'));
    $('bag-split').addEventListener('click', () => this.setMode(this.mode === 'split' ? 'none' : 'split'));
    $('bag-throw').addEventListener('click', () => this.setMode(this.mode === 'throw' ? 'none' : 'throw'));
    $('bag-sell').addEventListener('click', () => this.setMode(this.mode === 'sell' ? 'none' : 'sell'));
    $('bag-price').addEventListener('click', () => {
      if (this.ctx.self()?.stallTitle) { this.ctx.notice('Hãy ngưng bày bán trước khi sửa giá.'); return; }
      this.setMode(this.mode === 'price' ? 'none' : 'price');
    });
    $('bag-stall').addEventListener('click', () => {
      this.setMode('none');
      if (this.ctx.self()?.stallTitle) this.ctx.actions()?.stallClose();
      else this.onStallOpen?.();
    });
    $('bag-appraisal').addEventListener('click', () => {
      this.appraisalOn = !this.appraisalOn;
      $('bag-appraisal').classList.toggle('on', this.appraisalOn);
      this.renderBag(true);
    });
    $('bag-sell-all').addEventListener('click', () => {
      if (this.ctx.self()?.stallTitle) { this.ctx.notice('Hãy ngưng bày bán trước khi bán đồ.'); return; }
      this.setMode('none');
      this.sellAllConfirm = null;
      this.renderSellAllDialog();
      dialogs.open(SELL_ALL_DLG_ID);
    });
    inventory.watch(inv => {
      this.inv = inv;
      this.renderBag();
      if (dialogs.isOpen(SELL_ALL_DLG_ID)) this.renderSellAllDialog();
    }, false);
    ownStallTitle.watch(() => this.renderBag(true), false);
    // Green / dark red cells follow level and potentials (S2C.stats), not only bag changes.
    // Only when what wearing depends on changed (exp arrives every kill and would redraw the bag mid-drag).
    let retries = 0;
    progress.watch(p => {
      const key = p ? `${p.progress.level}|${p.stats.str}|${p.stats.dex}|${p.faction}|${p.series}|${this.ctx.self()?.gender ?? ''}` : '';
      if (key !== this.wearKey) { this.wearKey = key; this.renderBag(true); }
      // Stats may come before the own actor is synced (no viewer yet): draw again once it is there.
      if (p && !this.ctx.self() && retries++ < 20) setTimeout(() => { this.wearKey = ''; progress.set(progress.get()); }, 500);
      if (this.ctx.self()) retries = 0;
    }, false);
    trade.watch(t => $('bag-grid').classList.toggle('selling', !!t.shop && t.mode === 'sell'));
    stashQuickMode.watch(on => {
      if (on && this.mode !== 'none') this.setMode('none');
      $('bag-grid').classList.toggle('stash-quick', on);
      if (!on) {
        const stashGrid = document.getElementById('stash-grid');
        if (stashGrid) clearGridDropPreview(stashGrid);
      }
    }, false);
  }

  toggle(open?: boolean): void {
    dialogs.toggle(ID, open);
    if (dialogs.isOpen(ID)) this.renderBag(true); // wearable colours with the current character
  }

  private showPage(page: number): void {
    if (page === this.page) return;
    this.page = page;
    bagActivePage.set(page);
    $('bag-tabs').querySelectorAll<HTMLElement>('.bag-tab').forEach(t => t.classList.toggle('on', Number(t.dataset.page) === page));
    this.renderBag(true);
  }

  private setMode(mode: 'none' | 'throw' | 'sell' | 'announce' | 'split' | 'price'): void {
    if (mode !== 'none' && stashQuickMode.get()) stashQuickMode.set(false);
    this.mode = mode;
    $('bag-announce').classList.toggle('on', mode === 'announce');
    $('bag-grid').classList.toggle('announcing', mode === 'announce');
    $('bag-split').classList.toggle('on', mode === 'split');
    $('bag-throw').classList.toggle('on', mode === 'throw');
    $('bag-sell').classList.toggle('on', mode === 'sell');
    $('bag-price').classList.toggle('on', mode === 'price');
    $('bag-grid').classList.toggle('throwing', mode === 'throw');
    $('bag-grid').classList.toggle('selling-own', mode === 'sell');
    $('bag-grid').classList.toggle('pricing', mode === 'price');
    const hintEl = $('bag-mode-hint');
    hintEl.textContent = mode === 'announce' ? 'Rao bán'
      : mode === 'split' ? 'Tách đồ'
      : mode === 'throw' ? 'Vứt đồ'
      : mode === 'sell' ? 'Bán đồ'
      : mode === 'price' ? 'Định giá' : 'Vật phẩm';
    hintEl.title = mode === 'announce' ? 'Click vào vật phẩm muốn rao bán'
      : mode === 'split' ? 'Click vào chồng vật phẩm muốn tách'
      : mode === 'throw' ? 'Click vào món để vứt xuống đất'
      : mode === 'sell' ? 'Click vào món để bán'
      : mode === 'price' ? 'Click món (trang 1–2) để định giá' : '';
  }

  private viewer(): ItemViewer | null {
    const self = this.ctx.self();
    return itemViewer(self);
  }

  private showPieceTip(item: Item, el: HTMLElement): void {
    const def = itemDef(item);
    if (!def) return;
    if (stashQuickMode.get()) {
      const stashGrid = document.getElementById('stash-grid');
      const targetPage = stashActivePage.get();
      const to = findPlace(stash.get().stash, def, -1, targetPage, STASH_SIZE);
      if (stashGrid) {
        if (to >= 0) updateGridDropPreview(stashGrid, to, def, true);
        else clearGridDropPreview(stashGrid);
      }
      this.tip(item, el, to >= 0 ? 'Click: cất nhanh vào Rương chứa đồ' : 'Trang rương hiện tại không có chỗ trống');
      return;
    }
    const qty = itemQty(item);
    const hint = this.mode === 'split' ? 'Click: tách vật phẩm'
      : this.mode === 'price' ? 'Click: định giá bày bán'
      : this.mode === 'throw' ? 'Click: vứt xuống đất'
      : this.selling() ? `Click: bán (${moneyText(sellPrice(def))} lượng)`
        : usableItem(def)
          ? (qty > 1 ? 'Click: di chuyển / đặt ô 1–9 · Chuột phải: dùng · Shift+Click: tách' : 'Click: di chuyển / đặt ô 1–9 · Chuột phải: dùng')
          : KIND_SLOTS[def.kind].length > 0
            ? 'Click: di chuyển · Chuột phải: mặc trang bị'
            : qty > 1 ? 'Click: di chuyển · Shift+Click: tách' : 'Click: di chuyển';
    this.tip(item, el, hint);
  }

  private pageSignature(): string {
    const parts = [`${this.page}|${this.appraisalOn ? 1 : 0}|${ownStallTitle.get() ?? ''}|${this.wearKey}`];
    const start = this.page * BAG_PAGE_SIZE;
    const end = Math.min(this.inv.bag.length, start + BAG_PAGE_SIZE);
    for (let i = start; i < end; i++) {
      const item = this.inv.bag[i];
      if (item && itemDef(item)) {
        parts.push(`${i}:${item.uid}:${itemQty(item)}:${item.stallPrice?.price ?? ''}:${item.stallPrice?.currency ?? ''}`);
      }
    }
    return parts.join(';');
  }

  private tip(item: Item | null | undefined, el: HTMLElement, hint: string): void {
    const appraisal = this.appraisalOn && item ? appraiseEquip(item) : null;
    showItemTip(itemDef(item), el, { item, viewer: this.viewer(), stallPrice: item?.stallPrice, appraisal, hint });
  }

  private selling(): boolean {
    const t = trade.get();
    return this.mode === 'sell' || (!!t.shop && t.mode === 'sell');
  }

  private buildBag(): void {
    const grid = $('bag-grid');
    const clearTabs = () => $('bag-tabs').querySelectorAll<HTMLElement>('.bag-tab.drop-over').forEach(t => t.classList.remove('drop-over'));
    quickbarCarry.registerTarget({
      onHover: (payload, clientX, clientY, hitEl) => {
        if (payload.kind === 'skill') return false;
        const tab = hitEl?.closest<HTMLElement>('#bag-tabs .bag-tab') ?? null;
        if (tab) {
          clearGridDropPreview(grid);
          clearTabs();
          tab.classList.add('drop-over');
          return true;
        }
        clearTabs();
        if (!hitEl?.closest('#bag-grid')) return false;
        if (payload.kind === 'equip' || payload.kind === 'dev-equip') {
          const [w, h] = itemSize(payload.def);
          const to = gridCellAt(grid, { clientX, clientY }, [(w * BAG_CELL_PX) / 2, (h * BAG_CELL_PX) / 2], this.page);
          const hasRoom = findPlace(this.inv.bag, payload.def, -1, 0, BAG_SIZE) >= 0;
          updateGridDropPreview(grid, to, payload.def, hasRoom);
          return true;
        }
        const to = gridCellAt(grid, { clientX, clientY }, payload.grab, this.page);
        if (payload.source === 'stash') {
          const ok = to >= 0 && fitsAt(this.inv.bag, payload.def, to, -1);
          updateGridDropPreview(grid, to, payload.def, ok);
          return true;
        }
        const hits = to >= 0 ? overlappingAt(this.inv.bag, payload.def, to, payload.index, BAG_SIZE) : null;
        const ok = !!hits && (hits.length === 0 || hits.length === 1);
        updateGridDropPreview(grid, to, payload.def, ok);
        return true;
      },
      onClear: () => {
        clearTabs();
        clearGridDropPreview(grid);
      },
      onDrop: (payload, clientX, clientY, hitEl) => {
        if (payload.kind === 'skill') return false;
        const tab = hitEl?.closest<HTMLElement>('#bag-tabs .bag-tab') ?? null;
        if (tab) {
          const page = Number(tab.dataset.page);
          if (payload.kind === 'equip') {
            this.ctx.actions()?.unequip(payload.slot);
            return true;
          }
          if (payload.kind === 'dev-equip') {
            this.ctx.actions()?.devEditChar({ op: 'unequipToBag', targetId: payload.targetId, slot: payload.slot, page });
            return true;
          }
          if (payload.source === 'stash') {
            this.ctx.actions()?.stashToBag(payload.index, undefined, page);
            return true;
          }
          const from = payload.index;
          const to = findPlace(this.inv.bag, itemDef(this.inv.bag[from]), from, page, BAG_SIZE);
          if (to < 0) this.ctx.notice('Trang này không đủ chỗ.');
          else if (to !== from) this.ctx.actions()?.bagMove(from, to);
          return true;
        }
        if (!hitEl?.closest('#bag-grid')) return false;
        if (payload.kind === 'equip') {
          this.ctx.actions()?.unequip(payload.slot);
          return true;
        }
        if (payload.kind === 'dev-equip') {
          const [w, h] = itemSize(payload.def);
          const to = gridCellAt(grid, { clientX, clientY }, [(w * BAG_CELL_PX) / 2, (h * BAG_CELL_PX) / 2], this.page);
          this.ctx.actions()?.devEditChar({
            op: 'unequipToBag',
            targetId: payload.targetId,
            slot: payload.slot,
            to: to >= 0 ? to : undefined,
            page: this.page,
          });
          return true;
        }
        const to = gridCellAt(grid, { clientX, clientY }, payload.grab, this.page);
        if (to < 0) return true;
        if (payload.source === 'stash') {
          this.ctx.actions()?.stashToBag(payload.index, to);
          return true;
        }
        if (to !== payload.index) this.ctx.actions()?.bagMove(payload.index, to);
        return true;
      },
    });
  }

  /** One element per piece, placed on its cells. */
  private bagPiece(i: number, item: Item): HTMLElement {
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
    if (this.appraisalOn) {
      const ap = appraiseEquip(item);
      if (ap) {
        el.classList.add(`eye-${ap.tier}`);
        const starTag = document.createElement('span');
        starTag.className = `appraisal-star-tag tier-${ap.tier}`;
        starTag.textContent = `${ap.stars}★`;
        el.appendChild(starTag);
      }
    }
    if (item.stallPrice && item.stallPrice.price > 0 && i < STALL_SIZE) {
      el.classList.add('stall-priced');
      const tag = document.createElement('span');
      tag.className = `stall-price-tag${item.stallPrice.currency === 'knb' ? ' knb' : ''}`;
      tag.textContent = item.stallPrice.currency === 'knb' ? `${item.stallPrice.price} KNB` : moneyText(item.stallPrice.price);
      el.appendChild(tag);
    }
    // Wear / use: right click (chuột phải mặc / dùng). Left click picks up the item to move or assign to 1–9.
    const wearOrUse = () => {
      if (usableItem(def)) { this.useAt(i, def); return; }
      if (!KIND_SLOTS[def.kind].length) { this.ctx.notice(`${def.name} chưa dùng được.`); return; }
      // The viewer now (potentials may have been added since the bag was drawn).
      const now = this.viewer();
      const err = now ? equipError(def, now) : null;
      if (err) { this.ctx.notice(err); return; }
      this.ctx.actions()?.equip(i);
    };
    el.addEventListener('click', e => {
      const qty = itemQty(item);
      if (this.mode === 'split' || (e.shiftKey && qty > 1)) {
        tooltip.hide();
        if (qty <= 1) { this.ctx.notice('Vật phẩm này chỉ có 1 cái, không thể tách.'); return; }
        this.confirm.open({
          mode: 'split', def, unit: 0, max: qty - 1, initial: Math.max(1, Math.floor(qty / 2)),
          ok: count => { this.ctx.actions()?.bagSplit(i, count, 'bag'); if (this.mode === 'split') this.setMode('none'); },
        });
        return;
      }
      if (this.mode === 'announce') {
        tooltip.hide();
        if (item.def === TOKEN_ITEM_ID) { this.ctx.notice('Lệnh bài GM không thể rao bán.'); return; }
        openMarketPost(item); this.setMode('none'); return;
      }
      if (this.mode === 'price') {
        tooltip.hide();
        if (this.ctx.self()?.stallTitle) { this.ctx.notice('Hãy ngưng bày bán trước khi sửa giá.'); return; }
        if (i >= STALL_SIZE) { this.ctx.notice('Chỉ có thể định giá vật phẩm ở 2 trang đầu Hành trang.'); return; }
        if (item.def === TOKEN_ITEM_ID || item.def === TOWN_PORTAL_ID) { this.ctx.notice('Vật phẩm này không thể bày bán.'); return; }
        this.onStallPrice?.(item);
        return;
      }
      if (this.mode === 'throw') { tooltip.hide(); this.ctx.actions()?.discard(i); return; }
      if (this.selling()) { tooltip.hide(); askSell(this.confirm, this.ctx, i, def); return; }
      e.stopPropagation();
      if (stashQuickMode.get()) {
        tooltip.hide();
        const stashGrid = document.getElementById('stash-grid');
        if (stashGrid) clearGridDropPreview(stashGrid);
        if (this.ctx.self()?.stallTitle) {
          this.ctx.notice('Hãy ngưng bày bán trước khi cất vật phẩm.');
          return;
        }
        const targetPage = stashActivePage.get();
        const to = findPlace(stash.get().stash, def, -1, targetPage, STASH_SIZE);
        if (to < 0) {
          this.ctx.notice('Không cất được vì hiện tại không có chỗ trống.');
          return;
        }
        this.ctx.actions()?.bagToStash(i, undefined, targetPage);
        return;
      }
      quickbarCarry.start({
        kind: 'item',
        source: 'bag',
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
    el.addEventListener('contextmenu', e => { e.preventDefault(); wearOrUse(); });
    el.addEventListener('mouseenter', () => this.showPieceTip(item, el));
    el.addEventListener('mouseleave', () => {
      showItemTip(null);
      if (stashQuickMode.get()) {
        const stashGrid = document.getElementById('stash-grid');
        if (stashGrid) clearGridDropPreview(stashGrid);
      }
    });
    return el;
  }

  /** Use a usable piece: the lệnh bài opens its menu here, anything else goes to the server. */
  private useAt(i: number, def: { id: string }): void {
    if (def.id === TOKEN_ITEM_ID) { this.onToken?.(); return; }
    this.ctx.actions()?.use(i);
  }

  /** Opens the lệnh bài menu (windows/token.ts), set by the HUD. */
  onToken: (() => void) | null = null;
  /** Opens the price dialog for a bag item (windows/bazaar.ts), set by the HUD. */
  onStallPrice: ((item: Item) => void) | null = null;
  /** Opens the stall title prompt (windows/bazaar.ts), set by the HUD. */
  onStallOpen: (() => void) | null = null;

  private renderBag(force = false): void {
    const stalling = !!ownStallTitle.get();
    const stallBtn = $('bag-stall');
    stallBtn.textContent = stalling ? 'Ngưng bán' : 'Bày bán';
    stallBtn.classList.toggle('on', stalling);
    setMoney($('bag-money'), this.inv.money);
    $('bag-knb').textContent = `${(this.inv.knb ?? 0).toLocaleString('vi-VN')} KNB`;
    if (!dialogs.isOpen(ID)) {
      this.lastPageSig = '';
      return;
    }
    const sig = this.pageSignature();
    if (!force && sig === this.lastPageSig) return;
    this.lastPageSig = sig;
    if (stashQuickMode.get()) {
      const stashGrid = document.getElementById('stash-grid');
      if (stashGrid) clearGridDropPreview(stashGrid);
    }
    const grid = $('bag-grid');
    const hoveredUid = grid.querySelector<HTMLElement>('.bag-item:hover')?.dataset.uid ?? null;
    const pieces: HTMLElement[] = [];
    let hoveredMatch: { item: Item; el: HTMLElement } | null = null;
    this.inv.bag.forEach((item, i) => {
      if (item && itemDef(item) && bagPage(i) === this.page) {
        const pieceEl = this.bagPiece(i, item);
        if (hoveredUid && item.uid === hoveredUid) hoveredMatch = { item, el: pieceEl };
        pieces.push(pieceEl);
      }
    });
    grid.replaceChildren(...pieces);
    if (hoveredUid) {
      if (hoveredMatch) this.showPieceTip((hoveredMatch as { item: Item; el: HTMLElement }).item, (hoveredMatch as { item: Item; el: HTMLElement }).el);
      else tooltip.hide();
    }
    const cover = bagCover(this.inv.bag);
    const used = cover.slice(this.page * BAG_PAGE_SIZE, (this.page + 1) * BAG_PAGE_SIZE).filter(c => c >= 0).length;
    $('bag-count').textContent = `${used}/${BAG_PAGE_SIZE} ô`;
  }

  private renderSellAllDialog(): void {
    const body = $('bag-sell-all-body');
    const bag = this.inv.bag;

    if (this.sellAllConfirm !== null) {
      const opt = SELL_ALL_OPTIONS.find(o => o.mode === this.sellAllConfirm);
      const { count, totalSilver } = collectSellAllIndices(bag, this.sellAllConfirm);
      if (!opt || count === 0) {
        this.sellAllConfirm = null;
      } else {
        const msg = document.createElement('div');
        msg.className = 'bag-sell-all-confirm';
        const title = document.createElement('div');
        title.className = 'bag-sell-all-confirm-title';
        title.textContent = opt.label;
        const detail = document.createElement('div');
        detail.className = 'bag-sell-all-confirm-desc muted';
        detail.textContent = opt.mode === 'all'
          ? `Xác nhận bán ${count} món trong Hành trang (giữ lại Thổ Địa Phù & Lệnh bài GM), thu về +${moneyText(totalSilver)} lượng?`
          : `Xác nhận bán ${count} món (${opt.desc.toLowerCase()}), thu về +${moneyText(totalSilver)} lượng?`;
        msg.append(title, detail);

        const foot = document.createElement('div');
        foot.className = 'row bag-sell-all-foot';
        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.className = 'btn sm danger';
        okBtn.textContent = 'Xác nhận bán';
        okBtn.addEventListener('click', () => {
          if (this.ctx.self()?.stallTitle) { this.ctx.notice('Hãy ngưng bày bán trước khi bán đồ.'); return; }
          const fresh = collectSellAllIndices(this.inv.bag, opt.mode);
          if (fresh.indices.length > 0) this.ctx.actions()?.sellBatch(fresh.indices);
          else this.ctx.notice('Không có món đồ nào phù hợp để bán.');
          dialogs.close(SELL_ALL_DLG_ID);
        });
        const backBtn = document.createElement('button');
        backBtn.type = 'button';
        backBtn.className = 'btn sm';
        backBtn.textContent = 'Quay lại';
        backBtn.addEventListener('click', () => {
          this.sellAllConfirm = null;
          this.renderSellAllDialog();
        });
        foot.append(okBtn, backBtn);
        body.replaceChildren(msg, foot);
        return;
      }
    }

    const list = document.createElement('div');
    list.className = 'bag-sell-all-list';
    for (const opt of SELL_ALL_OPTIONS) {
      const { count, totalSilver } = collectSellAllIndices(bag, opt.mode);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn bag-sell-all-opt';
      btn.disabled = count === 0;

      const top = document.createElement('div');
      top.className = 'bag-sell-all-opt-top';
      const labelEl = document.createElement('span');
      labelEl.textContent = opt.label;
      const countEl = document.createElement('span');
      countEl.className = 'bag-sell-all-count';
      countEl.textContent = `${count} món`;
      top.append(labelEl, countEl);

      const sub = document.createElement('div');
      sub.className = 'bag-sell-all-opt-sub muted';
      sub.textContent = count > 0 ? `${opt.desc} · +${moneyText(totalSilver)} lượng` : opt.desc;

      btn.append(top, sub);
      btn.addEventListener('click', () => {
        this.sellAllConfirm = opt.mode;
        this.renderSellAllDialog();
      });
      list.appendChild(btn);
    }

    const foot = document.createElement('div');
    foot.className = 'row bag-sell-all-foot';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn sm';
    closeBtn.textContent = 'Đóng';
    closeBtn.addEventListener('click', () => dialogs.close(SELL_ALL_DLG_ID));
    foot.appendChild(closeBtn);
    body.replaceChildren(list, foot);
  }
}
