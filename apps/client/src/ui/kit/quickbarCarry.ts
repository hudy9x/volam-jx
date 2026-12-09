import { BAG_CELL_PX, itemSize, type EquipSlot, type ItemDef } from '@vltk/shared';
import type { BarSlot } from '../../state/skillbar';
import { tooltip } from './tooltip';
import './quickbarCarry.css';

export type QuickbarCarryPayload =
  | { kind: 'skill'; skillId: number; iconUrl: string; label: string; sourceEl?: HTMLElement | null }
  | {
      kind: 'item';
      source: 'bag' | 'stash';
      index: number;
      defId: string;
      def: ItemDef;
      usable: boolean;
      uid?: string;
      grab: [number, number];
      iconUrl: string;
      label: string;
      sourceEl?: HTMLElement | null;
    }
  | {
      kind: 'equip';
      slot: EquipSlot;
      def: ItemDef;
      uid?: string;
      iconUrl: string;
      label: string;
      sourceEl?: HTMLElement | null;
    }
  | {
      kind: 'dev-equip';
      targetId: string;
      slot: EquipSlot;
      def: ItemDef;
      uid?: string;
      iconUrl: string;
      label: string;
      sourceEl?: HTMLElement | null;
    };

export interface CarryDropTarget {
  onHover(payload: QuickbarCarryPayload, clientX: number, clientY: number, hitEl: Element | null): boolean;
  onClear(): void;
  onDrop(payload: QuickbarCarryPayload, clientX: number, clientY: number, hitEl: Element | null): boolean;
}

type DropHandler = (slot: BarSlot, payload: QuickbarCarryPayload) => void;

const SKILL_ICON_PX = 36;

function slotOfElement(el: HTMLElement): BarSlot {
  const s = el.dataset.slot!;
  return s === 'left' || s === 'right' ? s : Number(s);
}

function isValidQuickbarSlot(slotEl: HTMLElement | null, payload: QuickbarCarryPayload): slotEl is HTMLElement {
  if (!slotEl || !slotEl.classList.contains('sk-slot')) return false;
  if (payload.kind === 'skill') return true;
  if (payload.kind === 'item' && payload.usable) return slotEl.classList.contains('key');
  return false;
}

function ghostDimensions(payload: QuickbarCarryPayload): [number, number] {
  if (payload.kind === 'skill') return [SKILL_ICON_PX, SKILL_ICON_PX];
  const [w, h] = itemSize(payload.def);
  return [Math.max(28, w * BAG_CELL_PX), Math.max(28, h * BAG_CELL_PX)];
}

class QuickbarCarryController {
  private active: QuickbarCarryPayload | null = null;
  private ghostEl: HTMLElement | null = null;
  private ghostSize: [number, number] = [SKILL_ICON_PX, SKILL_ICON_PX];
  private hoveredSlot: HTMLElement | null = null;
  private dropHandler: DropHandler | null = null;
  private targets: CarryDropTarget[] = [];
  private suppressClickTimer: number | null = null;
  private clickSuppressed = false;

  setDropHandler(fn: DropHandler): void {
    this.dropHandler = fn;
  }

  registerTarget(target: CarryDropTarget): void {
    if (!this.targets.includes(target)) this.targets.push(target);
  }

  isActive(): boolean {
    return this.active !== null;
  }

  activeItemUid(): string | null {
    if (this.active?.kind === 'item' || this.active?.kind === 'equip' || this.active?.kind === 'dev-equip') {
      return this.active.uid ?? null;
    }
    return null;
  }

  activeEquipSlot(): EquipSlot | null {
    return this.active?.kind === 'equip' ? this.active.slot : null;
  }

  start(payload: QuickbarCarryPayload, clientX: number, clientY: number): void {
    this.cancel();
    tooltip.hide();

    this.active = payload;
    if (payload.sourceEl) payload.sourceEl.classList.add('carry-source');

    const [gw, gh] = ghostDimensions(payload);
    this.ghostSize = [gw, gh];

    const ghost = this.ensureGhost();
    ghost.style.width = `${gw}px`;
    ghost.style.height = `${gh}px`;
    const img = ghost.querySelector('img') as HTMLImageElement;
    img.src = payload.iconUrl;
    img.alt = payload.label;
    img.classList.toggle('item', payload.kind !== 'skill');
    ghost.classList.remove('hidden');
    this.moveGhost(clientX, clientY);

    document.body.classList.add('quickbar-carrying');
    if (payload.kind === 'skill') document.body.classList.add('quickbar-carrying-skill');
    else if (payload.kind === 'item' && payload.usable) document.body.classList.add('quickbar-carrying-item');

    window.addEventListener('pointermove', this.onPointerMove, true);
    window.addEventListener('pointerdown', this.onPointerDown, true);
    window.addEventListener('contextmenu', this.onContextMenu, true);
    window.addEventListener('keydown', this.onKeyDown, true);

    this.updateHover(clientX, clientY);
  }

  cancel(): void {
    if (!this.active) return;

    this.active.sourceEl?.classList.remove('carry-source');
    if ((this.active.kind === 'item' || this.active.kind === 'equip') && this.active.uid) {
      document.querySelectorAll<HTMLElement>(`.bag-item.carry-source[data-uid="${CSS.escape(this.active.uid)}"]`)
        .forEach(el => el.classList.remove('carry-source'));
    }
    document.querySelectorAll<HTMLElement>('#ce-slots .slot.carry-source, #dev-edit-slots .slot.carry-source')
      .forEach(el => el.classList.remove('carry-source'));

    this.clearHover();
    for (const target of this.targets) target.onClear();
    this.ghostEl?.classList.add('hidden');
    document.body.classList.remove('quickbar-carrying', 'quickbar-carrying-skill', 'quickbar-carrying-item');

    window.removeEventListener('pointermove', this.onPointerMove, true);
    window.removeEventListener('pointerdown', this.onPointerDown, true);
    window.removeEventListener('contextmenu', this.onContextMenu, true);
    window.removeEventListener('keydown', this.onKeyDown, true);

    this.active = null;
  }

  private ensureGhost(): HTMLElement {
    if (this.ghostEl) return this.ghostEl;
    const el = document.createElement('div');
    el.id = 'quickbar-carry-ghost';
    el.className = 'hidden';
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    el.appendChild(img);
    document.body.appendChild(el);
    this.ghostEl = el;
    return el;
  }

  private moveGhost(clientX: number, clientY: number): void {
    if (!this.ghostEl) return;
    const [gw, gh] = this.ghostSize;
    this.ghostEl.style.transform = `translate3d(${clientX - gw / 2}px, ${clientY - gh / 2}px, 0)`;
  }

  private quickbarSlotAt(clientX: number, clientY: number, target?: EventTarget | null): HTMLElement | null {
    if (!this.active) return null;
    const direct = target instanceof HTMLElement ? target.closest<HTMLElement>('.sk-slot') : null;
    const hit = direct ?? document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>('.sk-slot') ?? null;
    return isValidQuickbarSlot(hit, this.active) ? hit : null;
  }

  private clearHover(): void {
    if (this.hoveredSlot) {
      this.hoveredSlot.classList.remove('carry-over');
      this.hoveredSlot = null;
    }
  }

  private updateHover(clientX: number, clientY: number): void {
    if (!this.active) return;
    const hitEl = document.elementFromPoint(clientX, clientY);
    const next = this.quickbarSlotAt(clientX, clientY);
    if (next !== this.hoveredSlot) {
      this.clearHover();
      if (next) {
        next.classList.add('carry-over');
        this.hoveredSlot = next;
      }
    }
    for (const target of this.targets) {
      if (!target.onHover(this.active, clientX, clientY, hitEl)) {
        target.onClear();
      }
    }
  }

  private armClickSuppressor(): void {
    if (this.clickSuppressed) return;
    this.clickSuppressed = true;
    window.addEventListener('click', this.onSuppressedClick, true);
    this.suppressClickTimer = window.setTimeout(this.clearClickSuppressor, 250);
  }

  private clearClickSuppressor = (): void => {
    if (!this.clickSuppressed) return;
    this.clickSuppressed = false;
    window.removeEventListener('click', this.onSuppressedClick, true);
    if (this.suppressClickTimer !== null) {
      clearTimeout(this.suppressClickTimer);
      this.suppressClickTimer = null;
    }
  };

  private onSuppressedClick = (e: MouseEvent): void => {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    this.clearClickSuppressor();
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.active) return;
    this.moveGhost(e.clientX, e.clientY);
    this.updateHover(e.clientX, e.clientY);
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.active) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    this.armClickSuppressor();

    const payload = this.active;
    if (e.button === 0) {
      const slotEl = this.quickbarSlotAt(e.clientX, e.clientY, e.target);
      if (slotEl) {
        this.dropHandler?.(slotOfElement(slotEl), payload);
      } else {
        const hitEl = document.elementFromPoint(e.clientX, e.clientY);
        for (const target of this.targets) {
          if (target.onDrop(payload, e.clientX, e.clientY, hitEl)) break;
        }
      }
    }
    this.cancel();
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (!this.active) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    this.cancel();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.active || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    this.cancel();
  };
}

export const quickbarCarry = new QuickbarCarryController();
