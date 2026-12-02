import { FACTIONS, GOLD_TIER_CONFIG, TOKEN, factionAllowsGender, factionSuites, type TokenOp } from '@vltk/shared';
import { progress } from '../../state/progress';
import { dialogs } from '../kit/dialog';
import { $, mount } from '../kit/dom';
import type { HudContext } from '../hud/context';
import './token.css';

const ID = 'token-dlg';

function itemBtn(op: TokenOp | 'forge', title: string, desc?: string, arrow = false): string {
  return `<button type="button" class="token-item" data-op="${op}">`
    + `<span class="token-item-body">`
    + `<span class="token-item-title">${title}</span>`
    + (desc ? `<span class="token-item-desc">${desc}</span>` : '')
    + `</span>`
    + (arrow ? `<span class="token-item-arrow" aria-hidden="true">›</span>` : '')
    + `</button>`;
}

const HTML = `
<section id="${ID}" class="dlg hidden" data-title="Lệnh bài">
  <div id="token-main">
    <div class="token-group-title">Nhân vật &amp; Tài nguyên</div>
    <div class="token-grid">
      ${itemBtn('level', `Thăng cấp ${TOKEN.level}`)}
      ${itemBtn('exp', 'Nhận kinh nghiệm', `${TOKEN.expMin / 1e6} triệu – ${TOKEN.expMax / 1e9} tỷ EXP`)}
      ${itemBtn('skills', 'Học kỹ năng 90 / 120 / 150', 'Tăng cấp 150, mở cấp tối đa')}
      ${itemBtn('money', `Nhận ${TOKEN.money / 10_000} vạn lượng`)}
      ${itemBtn('tkAccum', `Nhận ${TOKEN.tkAccum.toLocaleString('vi-VN')} điểm tích lũy`)}
      ${itemBtn('resetVuotAi', 'Reset số lần Vượt Ải', 'Đặt lại lượt Vượt Ải hôm nay về 0/4')}
      ${itemBtn('fortune', 'Chỉnh sửa điểm Tài phú', 'Đặt điểm Tài phú tùy ý hoặc về mặc định', true)}
    </div>

    <div class="token-group-title">Trang bị &amp; Vật phẩm</div>
    <div class="token-grid">
      ${itemBtn('gold', 'Nhận bộ Hoàng Kim môn phái', 'Chọn bộ HKMP 5 món hoặc Hoàng Kim 10 món (Vân Lộc → Tinh Sương)', true)}
      ${itemBtn('trangbiThach', 'Nhận Trang Bị Lệnh &amp; Thạch', `${TOKEN.trangbiLenhQty} Trang Bị Lệnh &amp; ${TOKEN.trangbiThachQty} Trang Bị Thạch — dùng cho mọi bậc Hoàng Kim`)}
      ${itemBtn('forge', 'Nhận đồ xanh', 'Mở Chế tạo miễn phí ở mọi nơi', true)}
      ${itemBtn('ring', 'Nhận Càn Khôn Giới Chỉ', 'Kích hoạt toàn bộ thuộc tính ẩn')}
      ${itemBtn('horse150', 'Mua ngựa 150', 'Ngẫu nhiên: Bôn Tiêu / Phiên Vũ / Dương Sa')}
      ${itemBtn('potionMax', 'Mua Ngũ Hoa Ngọc Lộ Hoàn', `Tối đa ${TOKEN.potionMax} lọ`)}
    </div>

    <div class="token-group-title">Môn phái &amp; Tẩy tủy</div>
    <div class="token-grid">
      ${itemBtn('faction', 'Đổi môn phái', 'Giữ nguyên cấp và trang bị', true)}
      ${itemBtn('graduate', 'Xuất sư / Về trận doanh phái', 'Chuyển đổi màu đỏ ↔ màu phái')}
      ${itemBtn('gender', 'Đổi giới tính', 'Trả tiềm năng &amp; kỹ năng về mặc định')}
      ${itemBtn('washPotential', 'Tẩy tủy tiềm năng', 'Trả lại toàn bộ điểm tiềm năng')}
      ${itemBtn('washSkills', 'Tẩy tủy kỹ năng', 'Trả lại toàn bộ điểm kỹ năng')}
    </div>

    <p class="muted">Đổi phái / giới tính: điểm tiềm năng và điểm kỹ năng trả về mặc định, giữ nguyên trang bị và cấp. Tẩy tủy: trả lại điểm để
      cộng lại (nút Gợi ý ở Trang bị (C) / Kỹ năng).</p>
  </div>
  <div id="token-sub" class="token-list hidden">
    <div id="token-sub-title" class="muted"></div>
    <div id="token-sub-list" class="token-list"></div>
    <button type="button" class="btn sm" id="token-back">← Quay lại</button>
  </div>
</section>`;

/**
 * Lệnh bài menu (USER 2026-11-12; packages/shared/src/items/token.ts): opened from the bag piece (click / right click);
 * every option is checked and carried out by the server (apps/server/src/world/token.ts).
 */
export class TokenWindow {
  /** "Nhận đồ xanh": opens the Thợ rèn forge in lệnh bài mode (set by the Hud). */
  onForge: (() => void) | null = null;

  constructor(parent: HTMLElement, private ctx: HudContext) {
    mount(parent, HTML);
    dialogs.register(ID, { onClose: () => this.back() });
    $('token-main').querySelectorAll<HTMLButtonElement>('button[data-op]').forEach(b => b.addEventListener('click', () => {
      const op = b.dataset.op!;
      if (op === 'forge') { dialogs.close(ID); this.onForge?.(); } else if (op === 'gold') this.suites();
      else if (op === 'faction') this.factions();
      else if (op === 'fortune') this.fortuneEditor();
      else if (op === 'gender') { if (confirm('Đổi giới tính? Điểm tiềm năng và kỹ năng sẽ trả về mặc định.')) this.send({ op: 'gender' }); }
      else if (op === 'washPotential' || op === 'washSkills') {
        if (confirm(op === 'washPotential' ? 'Tẩy tủy toàn bộ điểm tiềm năng?' : 'Tẩy tủy toàn bộ điểm kỹ năng (reset mọi kỹ năng kể cả 90 / 120 / 150 về 0)?')) this.send({ op });
      } else this.send({ op: op as TokenOp });
    }));
    $('token-back').addEventListener('click', () => this.back());
  }

  open(): void {
    this.back();
    dialogs.open(ID);
  }

  private send(msg: Parameters<NonNullable<ReturnType<HudContext['actions']>>['token']>[0]): void {
    this.ctx.actions()?.token(msg);
  }

  private back(): void {
    $('token-main').classList.remove('hidden');
    $('token-sub').classList.add('hidden');
  }

  private sub(title: string, items: { title: string; desc?: string; tag?: string; tagClass?: string; pick: () => void }[]): void {
    $('token-sub-title').textContent = title;
    $('token-sub-list').replaceChildren(...items.map(it => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'token-item';
      const body = document.createElement('span');
      body.className = 'token-item-body';
      const head = document.createElement('span');
      head.className = 'token-item-title';
      if (it.tag) {
        const tag = document.createElement('span');
        tag.className = `token-tag ${it.tagClass ?? ''}`.trim();
        tag.textContent = it.tag;
        head.append(tag, document.createTextNode(' '));
      }
      head.append(document.createTextNode(it.title));
      body.append(head);
      if (it.desc) {
        const d = document.createElement('span');
        d.className = 'token-item-desc';
        d.textContent = it.desc;
        body.append(d);
      }
      b.append(body);
      b.addEventListener('click', it.pick);
      return b;
    }));
    $('token-main').classList.add('hidden');
    $('token-sub').classList.remove('hidden');
  }

  private suites(): void {
    const self = this.ctx.self();
    const faction = self?.faction ?? '';
    if (!faction) { this.ctx.notice('Phải gia nhập môn phái trước.'); return; }
    this.sub(`Chọn bộ hoàng kim ${FACTIONS[faction]?.name ?? ''} (vào hành trang):`, factionSuites(faction, self?.gender, true).map(s => {
      const tier = s.pieces[0]?.gold?.tier;
      const tag = tier ? `${GOLD_TIER_CONFIG[tier].label} 10 món` : 'HKMP 5 món';
      const tagClass = tier ?? 'hkmp';
      return {
        tag,
        tagClass,
        title: s.name,
        desc: s.pieces.map(p => p.name.replace(s.name, '').trim()).join(', '),
        pick: () => this.send({ op: 'gold', suite: s.suite }),
      };
    }));
  }

  private factions(): void {
    const self = this.ctx.self();
    const gender = self?.gender === 'female' ? 'female' : 'male';
    this.sub('Chọn môn phái mới (điểm tiềm năng / kỹ năng trả về mặc định):', Object.values(FACTIONS)
      .filter(f => f.id !== self?.faction && factionAllowsGender(f.id, gender))
      .map(f => ({ title: f.name, pick: () => { if (confirm(`Chuyển sang ${f.name}?`)) { this.send({ op: 'faction', faction: f.id }); this.back(); } } })));
  }

  private fortuneEditor(): void {
    const cur = progress.get()?.fortune ?? 0;
    $('token-sub-title').textContent = `Chỉnh sửa điểm Tài phú (hiện tại: ${cur.toLocaleString('vi-VN')} · tối đa ${TOKEN.fortuneMax.toLocaleString('vi-VN')}):`;

    const form = document.createElement('form');
    form.className = 'token-fortune-form';

    const row = document.createElement('div');
    row.className = 'token-fortune-row';

    const input = document.createElement('input');
    input.type = 'number';
    input.className = 'token-fortune-input';
    input.min = '0';
    input.max = String(TOKEN.fortuneMax);
    input.step = '1000';
    input.value = String(cur);

    const applyBtn = document.createElement('button');
    applyBtn.type = 'submit';
    applyBtn.className = 'btn sm';
    applyBtn.textContent = 'Áp dụng';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn sm';
    resetBtn.textContent = 'Về mặc định';
    resetBtn.addEventListener('click', () => {
      this.send({ op: 'fortune', fortune: null });
      this.back();
    });

    row.append(input, applyBtn, resetBtn);

    const presets = document.createElement('div');
    presets.className = 'token-fortune-presets';
    for (const v of [10_000, 54_000, 120_000, 280_000, 500_000]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn sm';
      b.textContent = v.toLocaleString('vi-VN');
      b.addEventListener('click', () => {
        input.value = String(v);
        this.send({ op: 'fortune', fortune: v });
        this.back();
      });
      presets.appendChild(b);
    }

    form.addEventListener('submit', e => {
      e.preventDefault();
      const raw = Number(input.value);
      if (!Number.isFinite(raw) || raw < 0) {
        this.ctx.notice('Điểm Tài phú phải là số >= 0.');
        return;
      }
      this.send({ op: 'fortune', fortune: Math.min(TOKEN.fortuneMax, Math.floor(raw)) });
      this.back();
    });

    form.append(row, presets);
    $('token-sub-list').replaceChildren(form);
    $('token-main').classList.add('hidden');
    $('token-sub').classList.remove('hidden');
    input.focus();
    input.select();
  }
}
