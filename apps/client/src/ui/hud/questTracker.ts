import type { ActivityTab } from '../../game/ports';
import { storage } from '../../platform/storage';
import { activityState } from '../../state/activities';
import { inventory } from '../../state/inventory';
import { mount } from '../kit/dom';
import { buildActiveQuestItems, type QuestTrackerItem } from './questTrackerItems';
import './questTracker.css';

export { buildActiveQuestItems, type QuestTrackerItem };

const COLLAPSE_KEY = 'vltk.hud.questTracker.collapsed';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/**
 * Bảng tóm tắt nhiệm vụ đang làm (Vượt Ải, Săn Boss, Dã Tẩu) ngay bên dưới bản đồ nhỏ,
 * hỗ trợ thu gọn/mở rộng (collapse).
 */
export class QuestTrackerHud {
  private readonly box: HTMLElement;
  private readonly head: HTMLButtonElement;
  private readonly titleEl: HTMLElement;
  private readonly arrowEl: HTMLElement;
  private readonly listEl: HTMLElement;
  private mapId = 0;
  private collapsed = false;
  private lastHtml = '';
  private unsubAct: () => void;
  private unsubInv: () => void;

  constructor(parent: HTMLElement, private onOpenActivity?: (tab: ActivityTab) => void) {
    this.collapsed = storage.get(COLLAPSE_KEY) === '1';
    this.box = mount(parent, `
      <section id="hud-quest-tracker" class="hidden" aria-label="Nhiệm vụ đang làm">
        <button type="button" class="qt-head" aria-expanded="true" title="Thu gọn / mở rộng nhiệm vụ đang làm">
          <span class="qt-title">Nhiệm vụ (0)</span>
          <span class="qt-arrow" aria-hidden="true">▾</span>
        </button>
        <div class="qt-list"></div>
      </section>
    `);
    this.head = this.box.querySelector<HTMLButtonElement>('.qt-head')!;
    this.titleEl = this.box.querySelector('.qt-title')!;
    this.arrowEl = this.box.querySelector('.qt-arrow')!;
    this.listEl = this.box.querySelector('.qt-list')!;

    this.head.addEventListener('click', () => {
      this.collapsed = !this.collapsed;
      storage.set(COLLAPSE_KEY, this.collapsed ? '1' : '0');
      this.syncCollapse();
    });

    this.listEl.addEventListener('click', e => {
      const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-kind]');
      const kind = btn?.dataset.kind as ActivityTab | undefined;
      if (kind) this.onOpenActivity?.(kind);
    });

    this.syncCollapse();
    this.unsubAct = activityState.watch(() => this.render(), false);
    this.unsubInv = inventory.watch(() => this.render(), false);
  }

  bind(mapId: number): void {
    this.mapId = mapId;
    this.lastHtml = '';
    this.render();
  }

  hide(): void {
    this.mapId = 0;
    this.lastHtml = '';
    this.box.classList.add('hidden');
  }

  destroy(): void {
    this.unsubAct();
    this.unsubInv();
    this.box.remove();
  }

  private syncCollapse(): void {
    this.box.classList.toggle('collapsed', this.collapsed);
    this.head.setAttribute('aria-expanded', String(!this.collapsed));
    this.arrowEl.textContent = this.collapsed ? '▸' : '▾';
  }

  private render(): void {
    const inv = inventory.get();
    const items = buildActiveQuestItems(activityState.get(), inv.money, this.mapId, inv.bag);
    if (!items.length) {
      this.box.classList.add('hidden');
      this.lastHtml = '';
      return;
    }
    this.box.classList.remove('hidden');
    this.titleEl.textContent = `Nhiệm vụ (${items.length})`;
    const html = items.map(it => `
      <button type="button" class="qt-item ${it.active ? 'is-active' : 'is-waiting'}" data-kind="${it.kind}" title="Mở bảng ${esc(it.category)}">
        <div class="qt-top">
          <span class="qt-kind is-${it.kind}">${esc(it.category)}</span>
          <span class="qt-prog${it.completed ? ' is-done' : ''}">${esc(it.progress)}</span>
        </div>
        <div class="qt-name">${esc(it.title)}</div>
      </button>
    `).join('');
    if (html !== this.lastHtml) {
      this.lastHtml = html;
      this.listEl.innerHTML = html;
    }
  }
}
