import {
  FACTIONS,
  KIND_NAMES,
  VANLOC_CRAFT,
  VANLOC_LENH_ID,
  VANLOC_THACH_ID,
  isVanLocItem,
  itemDef,
  itemQty,
  moneyText,
  vanlocSuites,
  type Item,
  type ItemDef,
} from '@vltk/shared';
import { assetUrl } from '../../art/assets';
import { inventory } from '../../state/inventory';
import { itemViewer } from '../../state/progress';
import type { HudContext } from '../hud/context';
import { dialogs } from '../kit/dialog';
import { $, mount } from '../kit/dom';
import { showItemTip } from '../tips/itemTip';
import './vanloc.css';

const ID = 'vanloc-panel';
const HTML = `
<section id="${ID}" class="dlg hidden" data-title="Thợ Rèn — Trang Bị Vân Lộc">
  <div class="vl-resources" id="vl-res"></div>
  <div class="vl-tabs">
    <button type="button" class="tab on" data-vtab="exchange">Đổi Vân Lộc (1 Lệnh)</button>
    <button type="button" class="tab" data-vtab="craft">Ghép Vân Lộc Lệnh</button>
    <button type="button" class="tab" data-vtab="reforge">Trùng Luyện (${VANLOC_CRAFT.reforgeStones} Thạch)</button>
  </div>
  <div id="vl-body" class="vl-body"></div>
</section>`;

type VTab = 'exchange' | 'craft' | 'reforge';

function countBag(bag: (Item | null)[], defId: string): number {
  let n = 0;
  for (const it of bag) if (it?.def === defId) n += itemQty(it);
  return n;
}

/** Cửa sổ đổi trang bị Vân Lộc, ghép Vân Lộc Lệnh từ Vân Lộc Thạch và trùng luyện phẩm chất (Thợ Rèn). */
export class VanLocWindow {
  private tab: VTab = 'exchange';
  private faction = '';
  private suite = 0;

  constructor(parent: HTMLElement, private ctx: HudContext) {
    mount(parent, HTML);
    dialogs.register(ID, {});
    document.querySelectorAll<HTMLButtonElement>(`#${ID} .vl-tabs .tab`).forEach(btn => {
      btn.addEventListener('click', () => {
        this.tab = btn.dataset.vtab as VTab;
        document.querySelectorAll<HTMLElement>(`#${ID} .vl-tabs .tab`).forEach(t => t.classList.toggle('on', t === btn));
        this.render();
      });
    });
    inventory.watch(() => {
      if (dialogs.isOpen(ID)) this.render();
    });
  }

  open(): void {
    const selfFaction = this.ctx.self()?.faction ?? '';
    const suites = vanlocSuites(selfFaction);
    if (suites.length) {
      this.faction = selfFaction;
      this.suite = suites[0].suite;
    } else {
      const all = vanlocSuites();
      if (all.length) {
        this.faction = all[0].faction;
        this.suite = all[0].suite;
      }
    }
    this.render();
    dialogs.open(ID);
  }

  private render(): void {
    const inv = inventory.get();
    const tokens = countBag(inv.bag, VANLOC_LENH_ID);
    const stones = countBag(inv.bag, VANLOC_THACH_ID);
    $('vl-res').innerHTML = `
      <span class="vl-res-item">Vân Lộc Lệnh: <strong>${tokens}</strong></span>
      <span class="vl-res-item">Vân Lộc Thạch: <strong>${stones}</strong></span>
      <span class="vl-res-item">Ngân lượng: <strong>${moneyText(inv.money)}</strong> lượng</span>
    `;
    if (this.tab === 'exchange') this.renderExchange(tokens);
    else if (this.tab === 'craft') this.renderCraft(stones, inv.money);
    else this.renderReforge(stones, inv.money, inv.bag);
  }

  private renderExchange(tokens: number): void {
    const allSuites = vanlocSuites();
    const factionKeys = [...new Set(allSuites.map(s => s.faction))];
    if (!factionKeys.includes(this.faction)) this.faction = factionKeys[0] ?? '';
    const fSuites = allSuites.filter(s => s.faction === this.faction);
    if (!fSuites.some(s => s.suite === this.suite)) this.suite = fSuites[0]?.suite ?? 0;
    const current = fSuites.find(s => s.suite === this.suite);

    const body = $('vl-body');
    const filters = document.createElement('div');
    filters.className = 'vl-filters';

    const fSel = document.createElement('select');
    for (const fk of factionKeys) {
      const opt = document.createElement('option');
      opt.value = fk;
      opt.textContent = FACTIONS[fk]?.name ?? fk;
      opt.selected = fk === this.faction;
      fSel.appendChild(opt);
    }
    fSel.addEventListener('change', () => {
      this.faction = fSel.value;
      const next = vanlocSuites(this.faction)[0];
      if (next) this.suite = next.suite;
      this.render();
    });

    const sSel = document.createElement('select');
    for (const s of fSuites) {
      const opt = document.createElement('option');
      opt.value = String(s.suite);
      opt.textContent = `${s.name} (${s.pieces.length} món)`;
      opt.selected = s.suite === this.suite;
      sSel.appendChild(opt);
    }
    sSel.addEventListener('change', () => {
      this.suite = Number(sSel.value);
      this.render();
    });

    filters.append(fSel, sSel);

    const grid = document.createElement('div');
    grid.className = 'vl-grid';
    const viewer = itemViewer(this.ctx.self());

    for (const def of current?.pieces ?? []) {
      const card = document.createElement('div');
      card.className = 'vl-card';

      const iconWrap = document.createElement('div');
      iconWrap.className = 'vl-icon';
      const img = document.createElement('img');
      img.src = assetUrl(`${def.icon}.webp`);
      img.alt = def.name;
      iconWrap.appendChild(img);

      const info = document.createElement('div');
      info.className = 'vl-info';
      const nameEl = document.createElement('div');
      nameEl.className = 'vl-name';
      nameEl.textContent = def.name;
      const metaEl = document.createElement('div');
      metaEl.className = 'vl-meta';
      metaEl.textContent = KIND_NAMES[def.kind];

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn sm vl-btn';
      btn.textContent = 'Đổi (1 Lệnh)';
      btn.disabled = tokens < 1;
      btn.addEventListener('click', () => this.ctx.actions()?.vanloc({ op: 'exchange', itemId: def.id }));

      info.append(nameEl, metaEl, btn);
      card.append(iconWrap, info);
      card.addEventListener('pointerenter', () => showItemTip(def, card, { viewer }));
      card.addEventListener('pointerleave', () => showItemTip(null));
      grid.appendChild(card);
    }

    body.replaceChildren(filters, grid);
  }

  private renderCraft(stones: number, money: number): void {
    const can = stones >= VANLOC_CRAFT.stonesPerToken && money >= VANLOC_CRAFT.craftMoney;
    const box = document.createElement('div');
    box.className = 'vl-craft-box';
    box.innerHTML = `
      <div><strong>Ghép Vân Lộc Lệnh</strong></div>
      <div class="muted">Nguyên liệu: <strong>${VANLOC_CRAFT.stonesPerToken} Vân Lộc Thạch</strong> + <strong>${moneyText(VANLOC_CRAFT.craftMoney)} lượng</strong> → <strong>1 Vân Lộc Lệnh</strong>.</div>
    `;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn vl-btn';
    btn.textContent = 'Ghép 1 Vân Lộc Lệnh';
    btn.disabled = !can;
    btn.addEventListener('click', () => this.ctx.actions()?.vanloc({ op: 'craftToken' }));
    box.appendChild(btn);
    $('vl-body').replaceChildren(box);
  }

  private renderReforge(stones: number, money: number, bag: (Item | null)[]): void {
    const canPay = stones >= VANLOC_CRAFT.reforgeStones && money >= VANLOC_CRAFT.reforgeMoney;
    const viewer = itemViewer(this.ctx.self());
    const entries: { idx: number; item: Item; def: ItemDef }[] = [];
    bag.forEach((it, idx) => {
      const def = itemDef(it);
      if (it && def && isVanLocItem(def)) entries.push({ idx, item: it, def });
    });

    if (!entries.length) {
      const empty = document.createElement('div');
      empty.className = 'vl-craft-box muted';
      empty.textContent = 'Không có trang bị Vân Lộc nào trong hành trang để trùng luyện.';
      $('vl-body').replaceChildren(empty);
      return;
    }

    const grid = document.createElement('div');
    grid.className = 'vl-grid';
    for (const { idx, item, def } of entries) {
      const card = document.createElement('div');
      card.className = 'vl-card';

      const iconWrap = document.createElement('div');
      iconWrap.className = 'vl-icon';
      const img = document.createElement('img');
      img.src = assetUrl(`${def.icon}.webp`);
      img.alt = def.name;
      iconWrap.appendChild(img);

      const info = document.createElement('div');
      info.className = 'vl-info';
      const nameEl = document.createElement('div');
      nameEl.className = 'vl-name';
      nameEl.textContent = def.name;
      const metaEl = document.createElement('div');
      metaEl.className = 'vl-meta';
      metaEl.textContent = `Phẩm chất: ${item.gq ?? 0}/10 · Ô #${idx + 1}`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn sm vl-btn';
      btn.textContent = `Trùng luyện (${VANLOC_CRAFT.reforgeStones} Thạch + ${moneyText(VANLOC_CRAFT.reforgeMoney)})`;
      btn.disabled = !canPay;
      btn.addEventListener('click', () => this.ctx.actions()?.vanloc({ op: 'reforge', bagIndex: idx }));

      info.append(nameEl, metaEl, btn);
      card.append(iconWrap, info);
      card.addEventListener('pointerenter', () => showItemTip(def, card, { item, viewer }));
      card.addEventListener('pointerleave', () => showItemTip(null));
      grid.appendChild(card);
    }
    $('vl-body').replaceChildren(grid);
  }
}
