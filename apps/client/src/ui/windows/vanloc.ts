import {
  FACTIONS,
  GOLD_TIERS,
  GOLD_TIER_CONFIG,
  KIND_NAMES,
  goldTierOf,
  goldTierSuites,
  itemDef,
  itemQty,
  moneyText,
  type GoldTier,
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
<section id="${ID}" class="dlg hidden" data-title="Thợ Rèn — Đổi Trang Bị Hoàng Kim">
  <div class="vl-tiers">
    ${GOLD_TIERS.map((t, i) => `<button type="button" class="tab${i === 0 ? ' on' : ''}" data-tier="${t}">${GOLD_TIER_CONFIG[t].label}</button>`).join('')}
  </div>
  <div class="vl-resources" id="vl-res"></div>
  <div class="vl-tabs">
    <button type="button" class="tab on" data-vtab="exchange" id="vl-tab-exchange">Đổi trang bị (1 Lệnh)</button>
    <button type="button" class="tab" data-vtab="craft" id="vl-tab-craft">Ghép Lệnh</button>
    <button type="button" class="tab" data-vtab="reforge" id="vl-tab-reforge">Trùng Luyện</button>
  </div>
  <div id="vl-body" class="vl-body"></div>
</section>`;

type VTab = 'exchange' | 'craft' | 'reforge';

function countBag(bag: (Item | null)[], defId: string): number {
  let n = 0;
  for (const it of bag) if (it?.def === defId) n += itemQty(it);
  return n;
}

/** Cửa sổ đổi trang bị Vân Lộc / Huyền Viên / Kim Ô, ghép Lệnh từ Thạch và trùng luyện phẩm chất (Thợ Rèn). */
export class VanLocWindow {
  private tier: GoldTier = 'vanloc';
  private tab: VTab = 'exchange';
  private faction = '';
  private suite = 0;

  constructor(parent: HTMLElement, private ctx: HudContext) {
    mount(parent, HTML);
    dialogs.register(ID, {});
    document.querySelectorAll<HTMLButtonElement>(`#${ID} .vl-tiers .tab`).forEach(btn => {
      btn.addEventListener('click', () => {
        this.tier = btn.dataset.tier as GoldTier;
        document.querySelectorAll<HTMLElement>(`#${ID} .vl-tiers .tab`).forEach(t => t.classList.toggle('on', t === btn));
        this.syncDefaultSuite(false);
        this.render();
      });
    });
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

  private syncDefaultSuite(preferSelf: boolean): void {
    const selfFaction = this.ctx.self()?.faction ?? '';
    const targetFaction = preferSelf ? selfFaction : (this.faction || selfFaction);
    const suites = targetFaction ? goldTierSuites(this.tier, targetFaction) : [];
    if (suites.length) {
      this.faction = targetFaction;
      this.suite = suites[0].suite;
    } else {
      const all = goldTierSuites(this.tier);
      if (all.length) {
        this.faction = all[0].faction;
        this.suite = all[0].suite;
      }
    }
  }

  open(): void {
    this.syncDefaultSuite(true);
    this.render();
    dialogs.open(ID);
  }

  private render(): void {
    const cfg = GOLD_TIER_CONFIG[this.tier];
    const inv = inventory.get();
    const tokens = countBag(inv.bag, cfg.tokenId);
    const stones = countBag(inv.bag, cfg.stoneId);

    $('vl-tab-exchange').textContent = `Đổi ${cfg.label} (1 Lệnh)`;
    $('vl-tab-craft').textContent = `Ghép ${cfg.tokenName}`;
    $('vl-tab-reforge').textContent = `Trùng Luyện (${cfg.reforgeStones} Thạch)`;

    $('vl-res').innerHTML = `
      <span class="vl-res-item">${cfg.tokenName}: <strong>${tokens}</strong></span>
      <span class="vl-res-item">${cfg.stoneName}: <strong>${stones}</strong></span>
      <span class="vl-res-item">Ngân lượng: <strong>${moneyText(inv.money)}</strong> lượng</span>
    `;
    if (this.tab === 'exchange') this.renderExchange(tokens);
    else if (this.tab === 'craft') this.renderCraft(stones, inv.money);
    else this.renderReforge(stones, inv.money, inv.bag);
  }

  private renderExchange(tokens: number): void {
    const allSuites = goldTierSuites(this.tier);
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
      const next = goldTierSuites(this.tier, this.faction)[0];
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
      btn.addEventListener('click', () => this.ctx.actions()?.vanloc({ op: 'exchange', itemId: def.id, tier: this.tier }));

      info.append(nameEl, metaEl, btn);
      card.append(iconWrap, info);
      card.addEventListener('pointerenter', () => showItemTip(def, card, { viewer }));
      card.addEventListener('pointerleave', () => showItemTip(null));
      grid.appendChild(card);
    }

    body.replaceChildren(filters, grid);
  }

  private renderCraft(stones: number, money: number): void {
    const cfg = GOLD_TIER_CONFIG[this.tier];
    const can = stones >= cfg.stonesPerToken && money >= cfg.craftMoney;
    const box = document.createElement('div');
    box.className = 'vl-craft-box';
    box.innerHTML = `
      <div><strong>Ghép ${cfg.tokenName}</strong></div>
      <div class="muted">Nguyên liệu: <strong>${cfg.stonesPerToken} ${cfg.stoneName}</strong> + <strong>${moneyText(cfg.craftMoney)} lượng</strong> → <strong>1 ${cfg.tokenName}</strong>.</div>
    `;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn vl-btn';
    btn.textContent = `Ghép 1 ${cfg.tokenName}`;
    btn.disabled = !can;
    btn.addEventListener('click', () => this.ctx.actions()?.vanloc({ op: 'craftToken', tier: this.tier }));
    box.appendChild(btn);
    $('vl-body').replaceChildren(box);
  }

  private renderReforge(stones: number, money: number, bag: (Item | null)[]): void {
    const cfg = GOLD_TIER_CONFIG[this.tier];
    const canPay = stones >= cfg.reforgeStones && money >= cfg.reforgeMoney;
    const viewer = itemViewer(this.ctx.self());
    const entries: { idx: number; item: Item; def: ItemDef }[] = [];
    bag.forEach((it, idx) => {
      const def = itemDef(it);
      if (it && def && goldTierOf(def) === this.tier) entries.push({ idx, item: it, def });
    });

    if (!entries.length) {
      const empty = document.createElement('div');
      empty.className = 'vl-craft-box muted';
      empty.textContent = `Không có trang bị ${cfg.label} nào trong hành trang để trùng luyện.`;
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
      btn.textContent = `Trùng luyện (${cfg.reforgeStones} Thạch + ${moneyText(cfg.reforgeMoney)})`;
      btn.disabled = !canPay;
      btn.addEventListener('click', () => this.ctx.actions()?.vanloc({ op: 'reforge', bagIndex: idx, tier: this.tier }));

      info.append(nameEl, metaEl, btn);
      card.append(iconWrap, info);
      card.addEventListener('pointerenter', () => showItemTip(def, card, { item, viewer }));
      card.addEventListener('pointerleave', () => showItemTip(null));
      grid.appendChild(card);
    }
    $('vl-body').replaceChildren(grid);
  }
}
