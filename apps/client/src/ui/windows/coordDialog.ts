import type { MapMeta } from '@vltk/shared';
import { parseWorldCoords } from '../hud/minimapCoords';
import { dialogs } from '../kit/dialog';
import { $, mount } from '../kit/dom';
import './coordDialog.css';

const ID = 'coord-dlg';

const HTML = `
<section id="${ID}" class="dlg hidden" data-title="Đánh dấu tọa độ">
  <div class="coord-box">
    <div class="coord-hint muted" id="coord-hint">Nhập tọa độ x,y (VD: 2312,3493)</div>
    <input type="text" id="coord-input" class="coord-input" inputmode="text" autocomplete="off" spellcheck="false" placeholder="2312,3493" aria-label="Tọa độ x,y" />
    <div id="coord-err" class="coord-err hidden" role="alert"></div>
    <div class="row coord-btns">
      <button type="button" class="btn" id="coord-ok">Đánh dấu</button>
      <button type="button" class="btn" id="coord-cancel">Hủy</button>
    </div>
  </div>
</section>`;

/** Dialog nhỏ mở từ dòng tọa độ minimap để nhập tọa độ world x,y và cắm cờ + chạy tới điểm đó. */
export class CoordDialog {
  private meta: MapMeta | null = null;

  constructor(parent: HTMLElement, private readonly onSubmit: (x: number, y: number) => void) {
    mount(parent, HTML);
    dialogs.register(ID);
    const input = $<HTMLInputElement>('coord-input');
    const err = $('coord-err');
    input.addEventListener('input', () => err.classList.add('hidden'));
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        this.submit();
      } else if (e.key !== 'Escape') {
        e.stopPropagation();
      }
    });
    $('coord-ok').addEventListener('click', () => this.submit());
    $('coord-cancel').addEventListener('click', () => this.close());
  }

  open(meta: MapMeta): void {
    this.meta = meta;
    const maxX = Math.max(0, meta.raw.size.width - 1);
    const maxY = Math.max(0, meta.raw.size.height - 1);
    $('coord-hint').textContent = `Nhập x,y (0..${maxX}, 0..${maxY})`;
    $('coord-err').classList.add('hidden');
    dialogs.open(ID);
    const input = $<HTMLInputElement>('coord-input');
    input.focus();
    input.select();
  }

  close(): void {
    dialogs.close(ID);
  }

  private submit(): void {
    if (!this.meta) return;
    const input = $<HTMLInputElement>('coord-input');
    const err = $('coord-err');
    const parsed = parseWorldCoords(input.value, this.meta.raw.size);
    if ('error' in parsed) {
      err.textContent = parsed.error;
      err.classList.remove('hidden');
      input.focus();
      return;
    }
    this.close();
    this.onSubmit(parsed.x, parsed.y);
  }
}
