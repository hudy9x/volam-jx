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

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const cloneFilter = (f: ItemFilter): ItemFilter => JSON.parse(JSON.stringify(f)) as ItemFilter;

export class ItemFilterModal {
  private readonly backdrop: HTMLElement;
  private draft: ItemFilter = cloneFilter(PRESET_VALUABLE_DEFAULT);
  private slot: FilterSlotKey = 'weapon';
  private onSave: ((filter: ItemFilter) => void) | null = null;
  private opener: HTMLElement | null = null;

  constructor(private readonly root: HTMLElement) {
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'bp-modal-backdrop';
    this.backdrop.hidden = true;
    this.backdrop.innerHTML = `
      <div class="bp-modal-card" role="dialog" aria-modal="true" aria-labelledby="bp-if-title">
        <div class="bp-modal-head">
          <h2 id="bp-if-title">Cấu hình bộ lọc trang bị nâng cao</h2>
          <button type="button" class="bp-btn-sm bp-modal-x" id="bp-if-x" aria-label="Đóng">✕</button>
        </div>
        <div class="bp-modal-body">
          <div class="bp-row">
            <label class="bp-f"><span>Chọn mẫu khởi đầu</span>
              <select id="bp-if-preset">
                <option value="">-- Chọn mẫu bộ lọc --</option>
                ${ITEM_FILTER_PRESETS.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}
              </select>
            </label>
            <div class="bp-if-actions" style="align-self:end">
              <button type="button" class="bp-btn-sm" id="bp-if-json-btn">Xuất / Nhập JSON</button>
            </div>
          </div>
          <div id="bp-if-slots" class="bp-if-slots" role="tablist" aria-label="Loại trang bị"></div>
          <div class="bp-if-actions">
            <button type="button" class="bp-btn-sm" id="bp-if-add-group">+ Thêm nhóm (HOẶC)</button>
            <small class="bp-note">Trong một nhóm: tất cả điều kiện phải đúng (VÀ). Giữa các nhóm: chỉ cần một nhóm đúng (HOẶC).</small>
          </div>
          <div id="bp-if-groups" class="bp-if-groups"></div>
          <div id="bp-if-json-wrap" class="bp-if-json" hidden>
            <textarea id="bp-if-json-text" spellcheck="false" placeholder="Dán JSON bộ lọc vào đây để nhập..."></textarea>
            <div class="bp-if-actions">
              <button type="button" class="bp-btn-sm" id="bp-if-json-apply">Nạp từ JSON</button>
              <button type="button" class="bp-btn-sm" id="bp-if-json-copy">Sao chép JSON</button>
            </div>
          </div>
          <div id="bp-if-preview" class="bp-if-preview"></div>
          <div id="bp-if-errors" class="bp-if-errors" role="status" aria-live="polite"></div>
        </div>
        <div class="bp-modal-foot">
          <span class="bp-note">Giá trị nhập phải nằm trong khoảng min–max thực tế của thuộc tính.</span>
          <div class="bp-if-actions">
            <button type="button" id="bp-if-cancel">Hủy</button>
            <button type="button" class="bp-primary" id="bp-if-save">OK · Lưu vào kịch bản</button>
          </div>
        </div>
      </div>`;
    this.root.appendChild(this.backdrop);

    this.$('bp-if-x').addEventListener('click', () => this.close());
    this.$('bp-if-cancel').addEventListener('click', () => this.close());
    this.backdrop.addEventListener('click', e => {
      if (e.target === this.backdrop) this.close();
    });
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !this.backdrop.hidden) this.close();
    });

    this.$<HTMLSelectElement>('bp-if-preset').addEventListener('change', e => {
      const id = (e.target as HTMLSelectElement).value;
      const preset = ITEM_FILTER_PRESETS.find(p => p.id === id);
      if (!preset) return;
      this.draft = cloneFilter(preset.filter);
      this.render();
    });

    this.$('bp-if-add-group').addEventListener('click', () => {
      const list = this.draft.slots[this.slot] ?? [];
      if (list.length >= FILTER_LIMITS.maxGroupsPerSlot) return;
      const first = attrChoicesForSlot(this.slot)[0];
      const next: FilterGroup = {
        id: `${this.slot}-${Date.now().toString(36)}`,
        label: `Nhóm ${list.length + 1}`,
        tier: 1,
        conditions: first ? [{ attr: first.attr, op: '>=', value: first.min }] : [],
      };
      this.draft.slots[this.slot] = [...list, next];
      this.render();
    });

    this.$('bp-if-json-btn').addEventListener('click', () => {
      const wrap = this.$('bp-if-json-wrap');
      wrap.hidden = !wrap.hidden;
      if (!wrap.hidden) this.$<HTMLTextAreaElement>('bp-if-json-text').value = JSON.stringify(this.draft, null, 2);
    });
    this.$('bp-if-json-copy').addEventListener('click', () => {
      const text = JSON.stringify(this.draft, null, 2);
      this.$<HTMLTextAreaElement>('bp-if-json-text').value = text;
      void navigator.clipboard?.writeText(text).catch(() => {});
    });
    this.$('bp-if-json-apply').addEventListener('click', () => {
      try {
        const res = validateFilter(JSON.parse(this.$<HTMLTextAreaElement>('bp-if-json-text').value));
        if (!res.ok) { this.showErrors(res.errors); return; }
        this.draft = cloneFilter(res.filter);
        this.render();
      } catch {
        this.showErrors(['JSON không đúng cú pháp.']);
      }
    });

    this.$('bp-if-save').addEventListener('click', () => {
      const res = validateFilter(this.draft);
      if (!res.ok) { this.showErrors(res.errors); return; }
      this.onSave?.(res.filter);
      this.close();
    });
  }

  private $<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.backdrop.querySelector<T>(`#${id}`)!;
  }

  open(initial: ItemFilter | null, onSave: (filter: ItemFilter) => void, opener?: HTMLElement): void {
    this.draft = cloneFilter(initial ?? PRESET_VALUABLE_DEFAULT);
    this.onSave = onSave;
    this.opener = opener ?? null;
    this.$<HTMLSelectElement>('bp-if-preset').value = '';
    this.$('bp-if-json-wrap').hidden = true;
    this.backdrop.hidden = false;
    this.render();
    this.$('bp-if-preset').focus();
  }

  close(): void {
    this.backdrop.hidden = true;
    this.opener?.focus();
  }

  private showErrors(errors: string[]): void {
    this.$('bp-if-errors').innerHTML = errors.map(e => `<div>• ${esc(e)}</div>`).join('');
    this.$<HTMLButtonElement>('bp-if-save').disabled = errors.length > 0;
  }

  private render(): void {
    const slotsEl = this.$('bp-if-slots');
    slotsEl.innerHTML = FILTER_SLOT_KEYS.map(key => {
      const count = this.draft.slots[key]?.length ?? 0;
      const active = key === this.slot ? ' on' : '';
      return `<button type="button" class="bp-btn-sm bp-if-slot${active}" data-slot="${key}">${esc(FILTER_SLOT_LABELS[key])}${count ? ` (${count})` : ''}</button>`;
    }).join('');
    slotsEl.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.slot = btn.dataset.slot as FilterSlotKey;
        this.render();
      });
    });

    const groups = this.draft.slots[this.slot] ?? [];
    const choices = attrChoicesForSlot(this.slot);
    const groupsEl = this.$('bp-if-groups');

    if (!groups.length) {
      groupsEl.innerHTML = `<div class="bp-note">Chưa có nhóm lọc nào cho ${esc(FILTER_SLOT_LABELS[this.slot])}.</div>`;
    } else {
      groupsEl.innerHTML = groups.map((g, gi) => `
        <div class="bp-if-group" data-gi="${gi}">
          <div class="bp-if-group-head">
            <input type="text" data-gfield="label" value="${esc(g.label ?? '')}" placeholder="Tên nhóm" />
            <select data-gfield="tier">
              <option value="1"${(g.tier ?? 1) === 1 ? ' selected' : ''}>Mức 1 · Tốt</option>
              <option value="2"${g.tier === 2 ? ' selected' : ''}>Mức 2 · Rất tốt</option>
              <option value="3"${g.tier === 3 ? ' selected' : ''}>Mức 3 · Cực phẩm</option>
            </select>
            <div class="bp-if-actions">
              <button type="button" class="bp-btn-sm" data-gact="add-cond">+ ĐK</button>
              <button type="button" class="bp-btn-sm" data-gact="del-group">Xóa</button>
            </div>
          </div>
          ${g.conditions.map((c, ci) => {
            const line = c.line ?? 'any';
            const range = attrRangeForSlot(c.attr, this.slot, line) ?? attrRangeForSlot(c.attr, this.slot, 'any');
            const rangeText = range ? `[${range[0]}–${range[1]}]` : '[—]';
            return `
              <div class="bp-if-cond" data-ci="${ci}">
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
                <span class="bp-if-range">${rangeText}</span>
                <button type="button" class="bp-btn-sm" data-cact="del-cond">✕</button>
              </div>
            `;
          }).join('')}
        </div>
      `).join('');

      groupsEl.querySelectorAll<HTMLElement>('.bp-if-group').forEach(groupEl => {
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
        groupEl.querySelectorAll<HTMLElement>('.bp-if-cond').forEach(condEl => {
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
    const lines = describeFilter(this.draft);
    this.$('bp-if-preview').innerHTML = lines.length
      ? lines.map(l => `<div>• ${esc(l)}</div>`).join('')
      : 'Bộ lọc hiện đang trống.';
    this.showErrors(res.ok ? [] : res.errors);
  }
}
