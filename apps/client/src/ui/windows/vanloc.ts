import {
  FACTIONS,
  GOLD_TIERS,
  GOLD_TIER_CONFIG,
  KIND_NAMES,
  MAX_GOLD_QUALITY,
  TRANGBI_LENH_ID,
  TRANGBI_THACH_ID,
  UNIVERSAL_GOLD_CRAFT,
  goldTierOf,
  goldTierSuites,
  itemDef,
  itemDisplayName,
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
    <button type="button" class="btn sm hidden" id="vl-back" style="margin-left:auto" title="Quay lại danh sách chức năng Thợ rèn">← Thợ rèn</button>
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
  private fromToken = false;
  onBackToSmith: (() => void) | null = null;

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
    $('vl-back').addEventListener('click', () => {
      dialogs.close(ID);
      this.onBackToSmith?.();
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

  open(fromToken = false): void {
    this.fromToken = fromToken;
    this.syncDefaultSuite(true);
    this.render();
    dialogs.open(ID);
  }

  private render(): void {
    $('vl-back').classList.toggle('hidden', this.fromToken || !this.onBackToSmith);
    const cfg = GOLD_TIER_CONFIG[this.tier];
    const inv = inventory.get();
    const tokens = countBag(inv.bag, cfg.tokenId);
    const universalTokens = countBag(inv.bag, TRANGBI_LENH_ID);
    const stones = countBag(inv.bag, cfg.stoneId);
    const universalStones = countBag(inv.bag, TRANGBI_THACH_ID);

    $('vl-tab-exchange').textContent = `Đổi ${cfg.label} (1 Lệnh)`;
    $('vl-tab-craft').textContent = 'Ghép Lệnh';
    $('vl-tab-reforge').textContent = `Trùng Luyện (${cfg.reforgeStones} Thạch)`;

    $('vl-res').innerHTML = `
      ${tokens > 0 ? `<span class="vl-res-item">${cfg.tokenName}: <strong>${tokens}</strong></span>` : ''}
      <span class="vl-res-item">Trang Bị Lệnh: <strong>${universalTokens}</strong></span>
      ${stones > 0 ? `<span class="vl-res-item">${cfg.stoneName}: <strong>${stones}</strong></span>` : ''}
      <span class="vl-res-item">Trang Bị Thạch: <strong>${universalStones}</strong></span>
      <span class="vl-res-item">Ngân lượng: <strong>${moneyText(inv.money)}</strong> lượng</span>
    `;
    if (this.tab === 'exchange') this.renderExchange(tokens + universalTokens);
    else if (this.tab === 'craft') this.renderCraft(stones, universalStones, inv.money);
    else this.renderReforge(stones + universalStones, inv.money, inv.bag);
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

    const needSuiteTokens = current?.pieces.length ?? 0;
    const suiteBtn = document.createElement('button');
    suiteBtn.type = 'button';
    suiteBtn.className = 'btn sm vl-btn';
    suiteBtn.textContent = needSuiteTokens > 0 ? `Nhận cả bộ (${needSuiteTokens} Lệnh)` : 'Nhận cả bộ';
    suiteBtn.disabled = !current || needSuiteTokens <= 0 || tokens < needSuiteTokens;
    suiteBtn.addEventListener('click', () => {
      if (!current) return;
      this.ctx.actions()?.vanloc({ op: 'exchangeSuite', suite: current.suite, tier: this.tier });
    });

    filters.append(fSel, sSel, suiteBtn);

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

  private renderCraft(stones: number, universalStones: number, money: number): void {
    const cfg = GOLD_TIER_CONFIG[this.tier];
    const stack = document.createElement('div');
    stack.className = 'vl-craft-stack';

    const uniCan = universalStones >= UNIVERSAL_GOLD_CRAFT.stonesPerToken && money >= UNIVERSAL_GOLD_CRAFT.craftMoney;
    const uniBox = document.createElement('div');
    uniBox.className = 'vl-craft-box';
    uniBox.innerHTML = `
      <div><strong>Ghép Trang Bị Lệnh (Dùng chung mọi bậc)</strong></div>
      <div class="muted">Nguyên liệu: <strong>${UNIVERSAL_GOLD_CRAFT.stonesPerToken} Trang Bị Thạch</strong> + <strong>${moneyText(UNIVERSAL_GOLD_CRAFT.craftMoney)} lượng</strong> → <strong>1 Trang Bị Lệnh</strong> (đổi được mọi trang bị từ Vân Lộc đến Tinh Sương).</div>
    `;
    const uniBtn = document.createElement('button');
    uniBtn.type = 'button';
    uniBtn.className = 'btn vl-btn';
    uniBtn.textContent = 'Ghép 1 Trang Bị Lệnh';
    uniBtn.disabled = !uniCan;
    uniBtn.addEventListener('click', () => this.ctx.actions()?.vanloc({ op: 'craftToken', universal: true }));
    uniBox.appendChild(uniBtn);

    stack.append(uniBox);
    if (stones > 0) {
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
      stack.append(box);
    }
    $('vl-body').replaceChildren(stack);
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
      nameEl.textContent = itemDisplayName(def, item);
      const metaEl = document.createElement('div');
      metaEl.className = 'vl-meta';
      metaEl.textContent = `Trùng luyện: +${item.gq ?? 0}/${MAX_GOLD_QUALITY} · Ô #${idx + 1}`;

      const isMax = (item.gq ?? 0) >= MAX_GOLD_QUALITY;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn sm vl-btn';
      btn.textContent = isMax
        ? `Đã đạt tối đa (+${MAX_GOLD_QUALITY})`
        : `Trùng luyện (${cfg.reforgeStones} Thạch + ${moneyText(cfg.reforgeMoney)})`;
      btn.disabled = isMax || !canPay;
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
