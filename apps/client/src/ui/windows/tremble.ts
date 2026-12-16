import {
  ITEMS,
  LAM_THUY_TINH_ID,
  LUC_THUY_TINH_ID,
  SERIES_NAMES,
  TREMBLE_SLOT_CRYSTAL,
  TREMBLE_SLOT_LABELS,
  TREMBLE_SLOT_SERIES,
  TU_THUY_TINH_ID,
  findNextLevelDef,
  isTrembleEquip,
  itemDef,
  itemDisplayName,
  itemQty,
  trembleError,
  type Item,
  type TrembleSlot,
} from '@vltk/shared';
import { assetUrl } from '../../art/assets';
import { inventory } from '../../state/inventory';
import { itemViewer } from '../../state/progress';
import { trembleResult } from '../../state/tremble';
import type { HudContext } from '../hud/context';
import { dialogs } from '../kit/dialog';
import { $, mount } from '../kit/dom';
import { quickbarCarry, type QuickbarCarryPayload } from '../kit/quickbarCarry';
import { setSlotIcon } from '../kit/slot';
import { fillItemTip, showItemTip } from '../tips/itemTip';
import './tremble.css';

const ID = 'tremble-panel';

interface SlotMeta {
  slot: TrembleSlot;
  short: string;
  tip: string;
}

const STONE_SLOTS: readonly SlotMeta[] = [
  { slot: 'kim', short: 'KIM', tip: 'Hệ Kim · Đặt Lam Thủy Tinh để đổi sang hệ Kim' },
  { slot: 'thuy', short: 'THỦY', tip: 'Hệ Thủy · Đặt Lam Thủy Tinh để đổi sang hệ Thủy' },
  { slot: 'moc', short: 'MỘC', tip: 'Hệ Mộc · Đặt Lam Thủy Tinh để đổi sang hệ Mộc' },
  { slot: 'hoa', short: 'HỎA', tip: 'Hệ Hỏa · Đặt Lam Thủy Tinh để đổi sang hệ Hỏa' },
  { slot: 'tho', short: 'THỔ', tip: 'Hệ Thổ · Đặt Lam Thủy Tinh để đổi sang hệ Thổ' },
  { slot: 'upgrade', short: 'Đẳng\ncấp', tip: 'Nâng +1 cấp (10%) · Đặt Tử Thủy Tinh' },
  { slot: 'reroll', short: 'Linh\nlực', tip: 'Đổi thuộc tính · Đặt Lục Thủy Tinh' },
];

const HTML = `
<section id="${ID}" class="dlg hidden" data-title="Thợ Rèn — Khảm nạm Thủy Tinh">
  <div class="tr-body">
    <div class="tr-board">
      <div class="tr-stones-counts" id="tr-counts"></div>
      <div class="tr-stage" id="tr-stage">
        <svg class="tr-star" viewBox="0 0 270 300" aria-hidden="true">
          <circle cx="135" cy="152" r="98" fill="none" stroke="#8b7a4b" stroke-width="2" opacity="0.85" />
          <circle cx="135" cy="152" r="92" fill="none" stroke="#4a3f24" stroke-width="1" opacity="0.9" />
          <polygon points="135,54 192,232 42,122 228,122 78,232" fill="none" stroke="#8b7a4b" stroke-width="1.8" stroke-linejoin="round" opacity="0.82" />
          <polygon points="135,54 228,122 192,232 78,232 42,122" fill="none" stroke="#5b4d2c" stroke-width="1" stroke-linejoin="round" opacity="0.65" />
        </svg>
        ${STONE_SLOTS.map(
          s => `
          <button type="button" class="tr-cell tr-stone-cell" data-tr-slot="${s.slot}" title="${s.tip}">
            <div class="slot tr-slot" data-tr-box="${s.slot}"></div>
            <span class="tr-tag">${s.short.replace('\n', '<br>')}</span>
          </button>`,
        ).join('')}
        <button type="button" class="tr-cell tr-cell-equip" id="tr-equip-cell" title="Chạm để chọn hoặc kéo trang bị trắng/xanh vào đây">
          <div class="slot tr-slot-equip" id="tr-equip-slot"></div>
          <span class="tr-tag">Trang bị</span>
        </button>
        <div class="tr-fx" id="tr-fx" style="background-image:url('${assetUrl('ui/tremble-fx.webp')}')"></div>
      </div>
    </div>
    <div class="tr-side">
      <div class="tr-picker hidden" id="tr-picker">
        <div class="tr-picker-head">
          <span>Chọn trang bị trắng / xanh trong Hành trang</span>
          <button type="button" class="btn sm" id="tr-picker-close">Đóng</button>
        </div>
        <div class="tr-picker-list" id="tr-picker-list"></div>
      </div>
      <div class="tr-preview" id="tr-preview"></div>
      <div class="tr-effect-box" id="tr-effect"></div>
      <div class="tr-status" id="tr-status"></div>
      <div class="tr-actions">
        <button type="button" class="btn sm hidden" id="tr-back" title="Quay lại danh sách chức năng Thợ rèn">← Thợ rèn</button>
        <button type="button" class="btn sm" id="tr-clear">Lấy lại</button>
        <button type="button" class="btn" id="tr-submit">Khảm nạm</button>
      </div>
    </div>
  </div>
</section>`;

function countBagStone(bag: readonly (Item | null)[], defId: string): number {
  let total = 0;
  for (const it of bag) if (it?.def === defId) total += itemQty(it);
  return total;
}

function findStoneIndex(bag: readonly (Item | null)[], defId: string): number {
  return bag.findIndex(it => it?.def === defId);
}

/** Cửa sổ Khảm nạm Thủy Tinh (UiTremble.ini gốc: 180x290, 1 ô trang bị + 7 ô Thủy Tinh + hiệu ứng 27 frame). */
export class TrembleWindow {
  private equipUid: string | null = null;
  private activeSlot: TrembleSlot | null = null;
  private crystalUid: string | null = null;
  private pickerOpen = false;
  private pending = false;
  private animTimer: number | null = null;
  private safetyTimer: number | null = null;
  private statusText = '';
  private statusTone: 'ok' | 'fail' | 'neutral' = 'neutral';
  onBackToSmith: (() => void) | null = null;

  constructor(parent: HTMLElement, private ctx: HudContext) {
    mount(parent, HTML);
    dialogs.register(ID, {
      onClose: () => {
        this.pickerOpen = false;
        this.clearTimers();
        this.pending = false;
      },
    });

    $('tr-equip-cell').addEventListener('click', () => {
      if (this.pending || quickbarCarry.isActive()) return;
      this.pickerOpen = !this.pickerOpen;
      this.render();
    });

    $('tr-picker-close').addEventListener('click', () => {
      this.pickerOpen = false;
      this.render();
    });

    document.querySelectorAll<HTMLElement>(`#${ID} .tr-stone-cell`).forEach(btn => {
      const slot = btn.dataset.trSlot as TrembleSlot;
      btn.addEventListener('click', () => {
        if (this.pending || quickbarCarry.isActive()) return;
        this.toggleStoneSlot(slot);
      });
    });

    $('tr-clear').addEventListener('click', () => {
      if (this.pending) return;
      this.equipUid = null;
      this.activeSlot = null;
      this.crystalUid = null;
      this.pickerOpen = false;
      this.statusText = '';
      this.statusTone = 'neutral';
      this.render();
    });

    $('tr-submit').addEventListener('click', () => this.submit());
    $('tr-back').addEventListener('click', () => {
      if (this.pending) return;
      dialogs.close(ID);
      this.onBackToSmith?.();
    });

    quickbarCarry.registerTarget({
      onHover: (payload, _x, _y, hitEl) => this.handleCarryHover(payload, hitEl),
      onClear: () => this.clearDropHover(),
      onDrop: (payload, _x, _y, hitEl) => this.handleCarryDrop(payload, hitEl),
    });

    inventory.watch(() => {
      if (dialogs.isOpen(ID)) this.render();
    }, false);

    trembleResult.watch(res => {
      if (!res) return;
      this.clearTimers();
      this.pending = false;
      if (res.equipUid) this.equipUid = res.equipUid;
      this.statusText = res.message;
      this.statusTone = res.ok ? 'ok' : 'fail';
      this.syncSelectionWithBag();
      if (dialogs.isOpen(ID)) this.render();
    }, false);
  }

  open(): void {
    this.pickerOpen = false;
    this.statusText = '';
    this.statusTone = 'neutral';
    this.syncSelectionWithBag();
    this.render();
    dialogs.open(ID);
    if (window.innerWidth >= 900) this.ctx.openBag();
  }

  private clearTimers(): void {
    if (this.animTimer !== null) {
      window.clearTimeout(this.animTimer);
      this.animTimer = null;
    }
    if (this.safetyTimer !== null) {
      window.clearTimeout(this.safetyTimer);
      this.safetyTimer = null;
    }
  }

  private clearDropHover(): void {
    document.querySelectorAll<HTMLElement>(`#${ID} .tr-cell.drop-hover`).forEach(el => {
      el.classList.remove('drop-hover');
    });
  }

  private findTargetCell(hitEl: Element | null): HTMLElement | null {
    if (!dialogs.isOpen(ID) || !hitEl) return null;
    return hitEl.closest<HTMLElement>(`#${ID} .tr-cell`);
  }

  private canDropOnCell(payload: QuickbarCarryPayload, cell: HTMLElement): boolean {
    if (payload.kind !== 'item' || payload.source !== 'bag') return false;
    const item = inventory.get().bag[payload.index];
    if (!item) return false;
    if (cell.id === 'tr-equip-cell') return isTrembleEquip(item);
    const slot = cell.dataset.trSlot as TrembleSlot | undefined;
    if (!slot) return false;
    return item.def === TREMBLE_SLOT_CRYSTAL[slot];
  }

  private handleCarryHover(payload: QuickbarCarryPayload, hitEl: Element | null): boolean {
    this.clearDropHover();
    const cell = this.findTargetCell(hitEl);
    if (!cell || !this.canDropOnCell(payload, cell)) return false;
    cell.classList.add('drop-hover');
    return true;
  }

  private handleCarryDrop(payload: QuickbarCarryPayload, hitEl: Element | null): boolean {
    this.clearDropHover();
    const cell = this.findTargetCell(hitEl);
    if (!cell || payload.kind !== 'item' || payload.source !== 'bag') return false;
    const item = inventory.get().bag[payload.index];
    if (!item) return false;

    if (cell.id === 'tr-equip-cell') {
      if (!isTrembleEquip(item)) {
        this.ctx.notice('Chỉ có thể đặt trang bị trắng hoặc xanh vào ô khảm nạm.');
        return true;
      }
      this.equipUid = item.uid;
      this.pickerOpen = false;
      this.statusText = '';
      this.statusTone = 'neutral';
      this.render();
      return true;
    }

    const slot = cell.dataset.trSlot as TrembleSlot | undefined;
    if (!slot) return false;
    const needDef = TREMBLE_SLOT_CRYSTAL[slot];
    if (item.def !== needDef) {
      this.ctx.notice(`Ô "${TREMBLE_SLOT_LABELS[slot]}" chỉ nhận ${ITEMS[needDef]?.name ?? 'Thủy Tinh'}.`);
      return true;
    }
    this.activeSlot = slot;
    this.crystalUid = item.uid;
    this.statusText = '';
    this.statusTone = 'neutral';
    this.render();
    return true;
  }

  private toggleStoneSlot(slot: TrembleSlot): void {
    const bag = inventory.get().bag;
    const needDef = TREMBLE_SLOT_CRYSTAL[slot];
    if (this.activeSlot === slot) {
      this.activeSlot = null;
      this.crystalUid = null;
      this.render();
      return;
    }
    const idx = findStoneIndex(bag, needDef);
    if (idx < 0) {
      this.ctx.notice(`Trong hành trang không có ${ITEMS[needDef]?.name ?? 'Thủy Tinh'} để đặt vào ô này.`);
      return;
    }
    this.activeSlot = slot;
    this.crystalUid = bag[idx]!.uid;
    this.statusText = '';
    this.statusTone = 'neutral';
    this.render();
  }

  private syncSelectionWithBag(): { equipIdx: number; equip: Item | null; crystalIdx: number; crystal: Item | null } {
    const bag = inventory.get().bag;
    let equipIdx = this.equipUid ? bag.findIndex(it => it?.uid === this.equipUid) : -1;
    let equip = equipIdx >= 0 ? bag[equipIdx]! : null;
    if (equip && !isTrembleEquip(equip)) {
      equipIdx = -1;
      equip = null;
      this.equipUid = null;
    } else if (!equip) {
      this.equipUid = null;
    }

    let crystalIdx = -1;
    let crystal: Item | null = null;
    if (this.activeSlot) {
      const needDef = TREMBLE_SLOT_CRYSTAL[this.activeSlot];
      if (this.crystalUid) {
        const byUid = bag.findIndex(it => it?.uid === this.crystalUid);
        if (byUid >= 0 && bag[byUid]?.def === needDef) crystalIdx = byUid;
      }
      if (crystalIdx < 0) crystalIdx = findStoneIndex(bag, needDef);
      if (crystalIdx >= 0) {
        crystal = bag[crystalIdx]!;
        this.crystalUid = crystal.uid;
      } else {
        this.crystalUid = null;
        this.activeSlot = null;
      }
    }
    return { equipIdx, equip, crystalIdx, crystal };
  }

  private submit(): void {
    if (this.pending) return;
    const { equipIdx, equip, crystalIdx, crystal } = this.syncSelectionWithBag();
    if (!this.activeSlot) {
      this.statusText = 'Hãy chọn 1 ô Thủy Tinh để tiến hành khảm nạm.';
      this.statusTone = 'fail';
      this.render();
      return;
    }
    const err = trembleError(equip, crystal, this.activeSlot);
    if (err) {
      this.statusText = err;
      this.statusTone = 'fail';
      this.render();
      return;
    }

    const slot = this.activeSlot;
    this.pending = true;
    this.statusText = 'Đang khảm nạm...';
    this.statusTone = 'neutral';
    this.render();

    this.clearTimers();
    this.animTimer = window.setTimeout(() => {
      this.animTimer = null;
      this.ctx.actions()?.tremble({
        equipBagIndex: equipIdx,
        crystalBagIndex: crystalIdx,
        slot,
      });
    }, 550);
    this.safetyTimer = window.setTimeout(() => {
      if (this.pending) {
        this.pending = false;
        this.render();
      }
    }, 2500);
  }

  private render(): void {
    const bag = inventory.get().bag;
    const { equip, crystal } = this.syncSelectionWithBag();
    const viewer = itemViewer(this.ctx.self());

    $('tr-counts').innerHTML = `
      <span>Lam: <b>${countBagStone(bag, LAM_THUY_TINH_ID)}</b></span>
      <span>Tử: <b>${countBagStone(bag, TU_THUY_TINH_ID)}</b></span>
      <span>Lục: <b>${countBagStone(bag, LUC_THUY_TINH_ID)}</b></span>
    `;

    $('tr-stage').classList.toggle('is-working', this.pending);

    // Ô trang bị trung tâm
    const equipCell = $('tr-equip-cell');
    const equipSlotEl = $('tr-equip-slot');
    equipCell.classList.toggle('is-filled', !!equip);
    if (equip) {
      const def = itemDef(equip)!;
      setSlotIcon(equipSlotEl, def, { quality: equip.q, wearable: true });
      equipSlotEl.onmouseenter = () => showItemTip(def, equipSlotEl, { item: equip, viewer });
    } else {
      equipSlotEl.replaceChildren();
      equipSlotEl.removeAttribute('style');
      equipSlotEl.className = 'slot tr-slot-equip';
      equipSlotEl.onmouseenter = null;
    }

    // 7 ô Thủy Tinh
    for (const s of STONE_SLOTS) {
      const cell = document.querySelector<HTMLElement>(`#${ID} .tr-stone-cell[data-tr-slot="${s.slot}"]`)!;
      const box = cell.querySelector<HTMLElement>('[data-tr-box]')!;
      const isActive = this.activeSlot === s.slot && !!crystal;
      const seriesTarget = TREMBLE_SLOT_SERIES[s.slot];
      const sameSeries = seriesTarget !== undefined && equip?.series === seriesTarget;
      cell.classList.toggle('is-filled', isActive);
      cell.classList.toggle('is-same-series', sameSeries);
      if (isActive && crystal) {
        const cDef = itemDef(crystal)!;
        setSlotIcon(box, cDef, { qty: 1, wearable: true });
      } else {
        box.replaceChildren();
        box.removeAttribute('style');
        box.className = 'slot tr-slot';
      }
    }

    // Bảng chọn nhanh trang bị (Mobile + PC)
    const picker = $('tr-picker');
    picker.classList.toggle('hidden', !this.pickerOpen);
    if (this.pickerOpen) {
      const list = $('tr-picker-list');
      const candidates = bag
        .map((it, idx) => ({ it, idx }))
        .filter((x): x is { it: Item; idx: number } => isTrembleEquip(x.it));
      if (!candidates.length) {
        list.innerHTML = '<div class="muted">Không có trang bị trắng/xanh phù hợp trong Hành trang.</div>';
      } else {
        list.replaceChildren(
          ...candidates.map(({ it, idx }) => {
            const def = itemDef(it)!;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'tr-pick-item';
            const icon = document.createElement('div');
            icon.className = 'slot';
            setSlotIcon(icon, def, { quality: it.q, wearable: true });
            const text = document.createElement('span');
            const seriesText = it.series !== undefined ? ` · ${SERIES_NAMES[it.series]}` : '';
            text.textContent = `${itemDisplayName(def, it)} (Cấp ${def.level}${seriesText}) #${idx + 1}`;
            btn.append(icon, text);
            btn.addEventListener('click', () => {
              this.equipUid = it.uid;
              this.pickerOpen = false;
              this.statusText = '';
              this.statusTone = 'neutral';
              this.render();
            });
            return btn;
          }),
        );
      }
    }

    // Xem trước trang bị — luôn clear trước khi fillItemTip để tránh lặp nội dung khi render lại
    const previewEl = $('tr-preview');
    previewEl.replaceChildren();
    if (equip) {
      fillItemTip(previewEl, itemDef(equip)!, { item: equip, viewer });
    } else {
      previewEl.innerHTML = '<div class="muted">Chạm vào ô giữa hoặc kéo trang bị trắng/xanh từ Hành trang vào để xem thuộc tính.</div>';
    }

    // Mô tả hiệu ứng sắp thực hiện
    const effectEl = $('tr-effect');
    const err = this.activeSlot ? trembleError(equip, crystal, this.activeSlot) : 'Hãy chọn 1 ô Thủy Tinh bên cạnh.';
    if (!equip) {
      effectEl.textContent = 'Đặt trang bị cần khảm vào ô giữa.';
    } else if (!this.activeSlot || !crystal) {
      effectEl.textContent = 'Chọn 1 trong 7 ô Thủy Tinh xung quanh (Lam đổi ngũ hành, Tử nâng +1 cấp 10%, Lục đổi lại dòng).';
    } else if (this.activeSlot === 'upgrade') {
      const def = itemDef(equip)!;
      const nextDef = findNextLevelDef(def);
      effectEl.innerHTML = nextDef
        ? `<b>Tử Thủy Tinh</b>: nâng lên <b>${nextDef.name} (cấp ${nextDef.level})</b>, giữ nguyên ngũ hành & dòng thuộc tính. Tỉ lệ: <b>10%</b>.`
        : 'Trang bị đã đạt cấp tối đa (cấp 10).';
    } else if (TREMBLE_SLOT_SERIES[this.activeSlot] !== undefined) {
      const targetName = SERIES_NAMES[TREMBLE_SLOT_SERIES[this.activeSlot]!];
      effectEl.innerHTML = `<b>Lam Thủy Tinh</b>: đổi sang hệ <b>${targetName}</b> và quay lại toàn bộ dòng thuộc tính.`;
    } else {
      effectEl.innerHTML = '<b>Lục Thủy Tinh</b>: giữ nguyên cấp & ngũ hành, quay lại toàn bộ dòng thuộc tính.';
    }

    const statusEl = $('tr-status');
    statusEl.textContent = this.statusText;
    statusEl.className = `tr-status${this.statusTone === 'ok' ? ' is-ok' : this.statusTone === 'fail' ? ' is-fail' : ''}`;

    const submitBtn = $<HTMLButtonElement>('tr-submit');
    submitBtn.disabled = this.pending || !this.activeSlot || err !== null;
    submitBtn.textContent = this.pending ? 'Đang khảm...' : 'Khảm nạm';
    $<HTMLButtonElement>('tr-clear').disabled = this.pending;
    const backBtn = $<HTMLButtonElement>('tr-back');
    backBtn.classList.toggle('hidden', !this.onBackToSmith);
    backBtn.disabled = this.pending;
  }
}
