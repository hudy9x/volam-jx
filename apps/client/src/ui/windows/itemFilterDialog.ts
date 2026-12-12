import {
  FILTER_LIMITS,
  FILTER_OPS,
  FILTER_SLOT_KEYS,
  FILTER_SLOT_LABELS,
  ITEM_FILTER_PRESETS,
  PRESET_VALUABLE_DEFAULT,
  attrChoicesForSlot,
  attrRangeForSlot,
  describeFilter,
  validateFilter,
  type FilterCondition,
  type FilterGroup,
  type FilterLineScope,
  type FilterOp,
  type FilterSlotKey,
  type ItemFilter,
} from '@vltk/shared';
import { dialogs } from '../kit/dialog';
import { $, mount } from '../kit/dom';
import './itemFilterDialog.css';

const ID = 'item-filter-dlg';

const cloneFilter = (f: ItemFilter): ItemFilter => JSON.parse(JSON.stringify(f)) as ItemFilter;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

const HTML = `
<section id="${ID}" class="dlg hidden" data-title="Bộ lọc trang bị nâng cao">
  <div class="if-top">
    <label class="if-field">Chọn mẫu khởi đầu
      <select id="if-preset">
        <option value="">-- Chọn mẫu bộ lọc --</option>
        ${ITEM_FILTER_PRESETS.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}
      </select>
    </label>
    <div class="if-actions">
      <button type="button" class="btn" id="if-toggle-json">Xuất / Nhập JSON</button>
    </div>
  </div>
  <div id="if-slots" class="if-slots" role="tablist" aria-label="Loại trang bị"></div>
  <div class="if-actions">
    <button type="button" class="btn" id="if-add-group">+ Thêm nhóm (HOẶC)</button>
    <span class="muted" style="align-self:center">Trong một nhóm: tất cả điều kiện phải đúng (VÀ). Giữa các nhóm: chỉ cần một nhóm đúng (HOẶC).</span>
  </div>
  <div id="if-groups" class="if-scroll"></div>
  <div id="if-json-wrap" class="if-json-box" hidden>
    <textarea id="if-json-text" spellcheck="false" placeholder="Dán JSON bộ lọc vào đây để nhập..."></textarea>
    <div class="if-actions">
      <button type="button" class="btn" id="if-json-apply">Nạp từ JSON</button>
      <button type="button" class="btn" id="if-json-copy">Sao chép JSON</button>
    </div>
  </div>
  <div id="if-preview" class="if-preview"></div>
  <div id="if-errors" class="if-errors" role="status" aria-live="polite"></div>
  <div class="if-footer">
    <button type="button" class="btn" id="if-cancel">Hủy</button>
    <button type="button" class="btn" id="if-save">Lưu bộ lọc</button>
  </div>
</section>`;

export class ItemFilterDialog {
  private draft: ItemFilter = cloneFilter(PRESET_VALUABLE_DEFAULT);
  private slot: FilterSlotKey = 'weapon';
  private onSave: ((filter: ItemFilter) => void) | null = null;

  constructor(parent: HTMLElement) {
    mount(parent, HTML);
    dialogs.register(ID);

    $<HTMLSelectElement>('if-preset').addEventListener('change', e => {
      const id = (e.target as HTMLSelectElement).value;
      const preset = ITEM_FILTER_PRESETS.find(p => p.id === id);
      if (!preset) return;
      this.draft = cloneFilter(preset.filter);
      this.render();
    });

    $('if-add-group').addEventListener('click', () => {
      const list = this.draft.slots[this.slot] ?? [];
      if (list.length >= FILTER_LIMITS.maxGroupsPerSlot) return;
      const choices = attrChoicesForSlot(this.slot);
      const first = choices[0];
      const next: FilterGroup = {
        id: `${this.slot}-${Date.now().toString(36)}`,
        label: `Nhóm ${list.length + 1}`,
        tier: 1,
        conditions: first ? [{ attr: first.attr, op: '>=', value: first.min }] : [],
      };
      this.draft.slots[this.slot] = [...list, next];
      this.render();
    });

    $('if-toggle-json').addEventListener('click', () => {
      const wrap = $('if-json-wrap');
      wrap.hidden = !wrap.hidden;
      if (!wrap.hidden) {
        $<HTMLTextAreaElement>('if-json-text').value = JSON.stringify(this.draft, null, 2);
      }
    });

    $('if-json-copy').addEventListener('click', () => {
      const text = JSON.stringify(this.draft, null, 2);
      $<HTMLTextAreaElement>('if-json-text').value = text;
      void navigator.clipboard?.writeText(text).catch(() => {});
    });

    $('if-json-apply').addEventListener('click', () => {
      try {
        const parsed = JSON.parse($<HTMLTextAreaElement>('if-json-text').value);
        const res = validateFilter(parsed);
        if (!res.ok) {
          this.showErrors(res.errors);
          return;
        }
        this.draft = cloneFilter(res.filter);
        this.render();
      } catch {
        this.showErrors(['JSON không đúng cú pháp.']);
      }
    });

    $('if-cancel').addEventListener('click', () => dialogs.close(ID));
    $('if-save').addEventListener('click', () => {
      const res = validateFilter(this.draft);
      if (!res.ok) {
        this.showErrors(res.errors);
        return;
      }
      this.onSave?.(res.filter);
      dialogs.close(ID);
    });
  }

  open(initial: ItemFilter | null, onSave: (filter: ItemFilter) => void): void {
    this.draft = cloneFilter(initial ?? PRESET_VALUABLE_DEFAULT);
    this.onSave = onSave;
    $<HTMLSelectElement>('if-preset').value = '';
    $('if-json-wrap').hidden = true;
    this.render();
    dialogs.open(ID);
  }

  private showErrors(errors: string[]): void {
    $('if-errors').innerHTML = errors.map(e => `<div>• ${esc(e)}</div>`).join('');
    $<HTMLButtonElement>('if-save').disabled = errors.length > 0;
  }

  private render(): void {
    const slotsEl = $('if-slots');
    slotsEl.innerHTML = FILTER_SLOT_KEYS.map(key => {
      const count = this.draft.slots[key]?.length ?? 0;
      const active = key === this.slot ? ' on' : '';
      return `<button type="button" class="if-slot-btn${active}" data-slot="${key}">${esc(FILTER_SLOT_LABELS[key])}${count ? ` (${count})` : ''}</button>`;
    }).join('');
    slotsEl.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.slot = btn.dataset.slot as FilterSlotKey;
        this.render();
      });
    });

    const groups = this.draft.slots[this.slot] ?? [];
    const choices = attrChoicesForSlot(this.slot);
    const groupsEl = $('if-groups');

    if (!groups.length) {
      groupsEl.innerHTML = `<div class="muted">Chưa có nhóm lọc nào cho ${esc(FILTER_SLOT_LABELS[this.slot])}. Nhấn "+ Thêm nhóm (HOẶC)" để tạo.</div>`;
    } else {
      groupsEl.innerHTML = groups.map((g, gi) => `
        <div class="if-group" data-gi="${gi}">
          <div class="if-group-head">
            <input type="text" data-gfield="label" value="${esc(g.label ?? '')}" placeholder="Tên nhóm (vd: Vũ khí tốc đánh)" />
            <select data-gfield="tier">
              <option value="1"${(g.tier ?? 1) === 1 ? ' selected' : ''}>Mức 1 · Tốt</option>
              <option value="2"${g.tier === 2 ? ' selected' : ''}>Mức 2 · Rất tốt</option>
              <option value="3"${g.tier === 3 ? ' selected' : ''}>Mức 3 · Cực phẩm</option>
            </select>
            <div class="if-actions">
              <button type="button" class="btn" data-gact="add-cond">+ ĐK</button>
              <button type="button" class="btn" data-gact="del-group">Xóa</button>
            </div>
          </div>
          ${g.conditions.map((c, ci) => {
            const line = c.line ?? 'any';
            const range = attrRangeForSlot(c.attr, this.slot, line) ?? attrRangeForSlot(c.attr, this.slot, 'any');
            const rangeText = range ? `[${range[0]}–${range[1]}]` : '[—]';
            return `
              <div class="if-cond" data-ci="${ci}">
                <select data-cfield="attr">
                  ${choices.map(ch => `<option value="${esc(ch.attr)}"${ch.attr === c.attr ? ' selected' : ''}>${esc(ch.label)}</option>`).join('')}
                </select>
                <select data-cfield="line">
                  <option value="any"${line === 'any' ? ' selected' : ''}>Mọi dòng</option>
                  <option value="visible"${line === 'visible' ? ' selected' : ''}>Dòng hiện</option>
                  <option value="hidden"${line === 'hidden' ? ' selected' : ''}>Dòng ẩn</option>
                </select>
                <select data-cfield="op">
                  ${FILTER_OPS.map(op => `<option value="${esc(op)}"${op === c.op ? ' selected' : ''}>${esc(op)}</option>`).join('')}
                </select>
                <input type="number" data-cfield="value" value="${Number.isFinite(c.value) ? c.value : ''}" />
                <span class="if-range">${rangeText}</span>
                <button type="button" class="btn" data-cact="del-cond">✕</button>
              </div>
            `;
          }).join('')}
        </div>
      `).join('');

      groupsEl.querySelectorAll<HTMLElement>('.if-group').forEach(groupEl => {
        const gi = Number(groupEl.dataset.gi);
        const group = groups[gi];

        groupEl.querySelector<HTMLInputElement>('[data-gfield="label"]')?.addEventListener('input', e => {
          group.label = (e.target as HTMLInputElement).value;
          this.refreshValidation();
        });
        groupEl.querySelector<HTMLSelectElement>('[data-gfield="tier"]')?.addEventListener('change', e => {
          group.tier = Number((e.target as HTMLSelectElement).value);
          this.refreshValidation();
        });
        groupEl.querySelector('[data-gact="add-cond"]')?.addEventListener('click', () => {
          if (group.conditions.length >= FILTER_LIMITS.maxConditionsPerGroup) return;
          const first = choices[0];
          if (!first) return;
          group.conditions.push({ attr: first.attr, op: '>=', value: first.min });
          this.render();
        });
        groupEl.querySelector('[data-gact="del-group"]')?.addEventListener('click', () => {
          groups.splice(gi, 1);
          if (!groups.length) delete this.draft.slots[this.slot];
          this.render();
        });

        groupEl.querySelectorAll<HTMLElement>('.if-cond').forEach(condEl => {
          const ci = Number(condEl.dataset.ci);
          const cond: FilterCondition = group.conditions[ci];
          condEl.querySelector<HTMLSelectElement>('[data-cfield="attr"]')?.addEventListener('change', e => {
            cond.attr = (e.target as HTMLSelectElement).value;
            const r = attrRangeForSlot(cond.attr, this.slot, cond.line ?? 'any') ?? attrRangeForSlot(cond.attr, this.slot, 'any');
            if (r) cond.value = r[0];
            this.render();
          });
          condEl.querySelector<HTMLSelectElement>('[data-cfield="line"]')?.addEventListener('change', e => {
            const val = (e.target as HTMLSelectElement).value as FilterLineScope;
            if (val === 'any') delete cond.line;
            else cond.line = val;
            this.render();
          });
          condEl.querySelector<HTMLSelectElement>('[data-cfield="op"]')?.addEventListener('change', e => {
            cond.op = (e.target as HTMLSelectElement).value as FilterOp;
            this.refreshValidation();
          });
          condEl.querySelector<HTMLInputElement>('[data-cfield="value"]')?.addEventListener('input', e => {
            const num = Number((e.target as HTMLInputElement).value);
            cond.value = Number.isFinite(num) ? num : NaN;
            this.refreshValidation();
          });
          condEl.querySelector('[data-cact="del-cond"]')?.addEventListener('click', () => {
            group.conditions.splice(ci, 1);
            this.render();
          });
        });
      });
    }

    this.refreshValidation();
  }

  private refreshValidation(): void {
    const res = validateFilter(this.draft);
    const previewLines = describeFilter(this.draft);
    $('if-preview').innerHTML = previewLines.length
      ? previewLines.map(l => `<div>• ${esc(l)}</div>`).join('')
      : 'Bộ lọc hiện đang trống.';
    this.showErrors(res.ok ? [] : res.errors);
  }
}
