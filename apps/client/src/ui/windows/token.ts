import {
  CLASSIC_GIFT_BOXES,
  DEFAULT_SERVER_EVENT_CONFIG,
  ELEMENT_NAMES,
  FACTIONS,
  GOLD_TIER_CONFIG,
  KIND_SLOTS,
  SERIES_KEYS,
  SERVER_EVENT_LIMITS,
  SERVER_EVENT_LUCK_OPTIONS,
  TOKEN,
  TOKEN_BLUE_BOSS_LEVELS,
  factionAllowsGender,
  factionSuites,
  formatServerEventEffects,
  formatServerEventWindow,
  itemDef,
  normalizeServerEventConfig,
  type Element,
  type ServerEventConfig,
  type TokenBlueBossElement,
  type TokenBlueBossKind,
  type TokenOp,
} from '@vltk/shared';
import { inventory } from '../../state/inventory';
import { progress } from '../../state/progress';
import { serverEventState } from '../../state/serverEvent';
import { dialogs } from '../kit/dialog';
import { $, mount } from '../kit/dom';
import type { HudContext } from '../hud/context';
import './token.css';

const ID = 'token-dlg';

function itemBtn(op: TokenOp | 'forge' | 'vanloc', title: string, desc?: string, arrow = false): string {
  return `<button type="button" class="token-item" data-op="${op}">`
    + `<span class="token-item-body">`
    + `<span class="token-item-title">${title}</span>`
    + (desc ? `<span class="token-item-desc">${desc}</span>` : '')
    + `</span>`
    + (arrow ? `<span class="token-item-arrow" aria-hidden="true">›</span>` : '')
    + `</button>`;
}

const HTML = `
<section id="${ID}" class="dlg hidden" data-title="Lệnh bài GM">
  <div id="token-main">
    <div class="token-group-title">Nhân vật &amp; Tài nguyên</div>
    <div class="token-grid">
      ${itemBtn('level', `Thăng cấp ${TOKEN.level}`)}
      ${itemBtn('exp', 'Nhận kinh nghiệm', `${TOKEN.expMin / 1e6} triệu – ${TOKEN.expMax / 1e9} tỷ EXP`)}
      ${itemBtn('skills', 'Học kỹ năng 90 / 120 / 150', 'Tăng cấp 150, mở cấp tối đa')}
      ${itemBtn('money', `Nhận ${TOKEN.money / 10_000} vạn lượng`)}
      ${itemBtn('tkAccum', `Nhận ${TOKEN.tkAccum.toLocaleString('vi-VN')} điểm tích lũy`)}
      ${itemBtn('resetVuotAi', 'Reset số lần Vượt Ải', 'Đặt lại lượt Vượt Ải hôm nay về 0/4')}
      ${itemBtn('arrangeBots', 'Sắp xếp bot', 'Xếp gọn bot trong tầm nhìn, không đè nhau & tránh portal')}
      ${itemBtn('spawnBlueBoss', 'Gọi Boss Xanh / Sát Thủ', 'Chọn loại boss, cấp 10–100, hệ ngũ hành & số lượng (mặc định 5)', true)}
      ${itemBtn('fortune', 'Chỉnh sửa điểm Tài phú', 'Đặt điểm Tài phú tùy ý hoặc về mặc định', true)}
    </div>

    <div class="token-group-title">Trang bị &amp; Vật phẩm</div>
    <div class="token-grid">
      ${itemBtn('gold', 'Nhận bộ Hoàng Kim môn phái', 'Chọn bộ HKMP 5 món hoặc Hoàng Kim 10 món (Vân Lộc → Tinh Sương)', true)}
      ${itemBtn('classicGold', 'Nhận Lễ bao Cổ điển', 'Thiên Hoàng (cấp 20+), Kim Phong, Hiệp Cốt, Nhu Tình', true)}
      ${itemBtn('trangbiThach', 'Nhận Trang Bị Lệnh &amp; Thạch', `${TOKEN.trangbiLenhQty} Trang Bị Lệnh &amp; ${TOKEN.trangbiThachQty} Trang Bị Thạch — dùng cho mọi bậc Hoàng Kim`)}
      ${itemBtn('forge', 'Nhận đồ xanh', 'Mở Chế tạo miễn phí ở mọi nơi', true)}
      ${itemBtn('vanloc', 'Mở tiệm rèn Hoàng Kim', 'Đổi / ghép / trùng luyện trang bị Hoàng Kim', true)}
      ${itemBtn('ring', 'Nhận Càn Khôn Giới Chỉ', 'Kích hoạt toàn bộ thuộc tính ẩn')}
      ${itemBtn('horse150', 'Mua ngựa 150', 'Ngẫu nhiên: Bôn Tiêu / Phiên Vũ / Dương Sa')}
      ${itemBtn('potionMax', 'Mua Ngũ Hoa Ngọc Lộ Hoàn', `Tối đa ${TOKEN.potionMax} lọ`)}
      ${itemBtn('sellAllEquip', 'Bán toàn bộ trang bị trong Hành trang', 'Mở xác nhận bán sạch trang bị (tùy chọn bán luôn vật phẩm Tống Kim)', true)}
    </div>

    <div class="token-group-title">Môn phái &amp; Tẩy tủy</div>
    <div class="token-grid">
      ${itemBtn('faction', 'Đổi môn phái', 'Giữ nguyên cấp và trang bị', true)}
      ${itemBtn('graduate', 'Xuất sư / Về trận doanh phái', 'Chuyển đổi màu đỏ ↔ màu phái')}
      ${itemBtn('gender', 'Đổi giới tính', 'Trả tiềm năng &amp; kỹ năng về mặc định')}
      ${itemBtn('washPotential', 'Tẩy tủy tiềm năng', 'Trả lại toàn bộ điểm tiềm năng')}
      ${itemBtn('washSkills', 'Tẩy tủy kỹ năng', 'Trả lại toàn bộ điểm kỹ năng')}
    </div>

    <div id="token-dev-group" class="hidden">
      <div class="token-group-title">Quản trị Server (Dev)</div>
      <div class="token-grid">
        ${itemBtn('serverEvent', 'Sự kiện Server (Event)', 'Chỉnh ×EXP, ×Ngân lượng, ×Đồ xanh &amp; May mắn theo khung giờ', true)}
      </div>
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
  /** "Mở tiệm rèn Hoàng Kim": opens the Hoàng Kim tab of Thợ rèn (set by the Hud). */
  onVanLoc: (() => void) | null = null;

  constructor(parent: HTMLElement, private ctx: HudContext) {
    mount(parent, HTML);
    dialogs.register(ID, { onClose: () => this.back() });
    $('token-main').querySelectorAll<HTMLButtonElement>('button[data-op]').forEach(b => b.addEventListener('click', () => {
      const op = b.dataset.op!;
      if (op === 'forge') { dialogs.close(ID); this.onForge?.(); }
      else if (op === 'vanloc') { dialogs.close(ID); this.onVanLoc?.(); }
      else if (op === 'gold') this.suites();
      else if (op === 'classicGold') this.classicBoxes();
      else if (op === 'faction') this.factions();
      else if (op === 'fortune') this.fortuneEditor();
      else if (op === 'gender') {
        this.confirmSub(
          'Xác nhận đổi giới tính?',
          'Đồng ý đổi giới tính',
          'Điểm tiềm năng và kỹ năng sẽ trả về mặc định.',
          () => this.send({ op: 'gender' }),
        );
      } else if (op === 'washPotential') {
        this.confirmSub(
          'Xác nhận tẩy tủy tiềm năng?',
          'Đồng ý tẩy tủy toàn bộ điểm tiềm năng',
          'Toàn bộ điểm tiềm năng đã cộng sẽ được trả lại.',
          () => this.send({ op: 'washPotential' }),
        );
      } else if (op === 'washSkills') {
        this.confirmSub(
          'Xác nhận tẩy tủy kỹ năng?',
          'Đồng ý tẩy tủy toàn bộ điểm kỹ năng',
          'Reset mọi kỹ năng (kể cả 90 / 120 / 150) về 0.',
          () => this.send({ op: 'washSkills' }),
        );
      } else if (op === 'sellAllEquip') {
        this.sellAllMenu();
      } else if (op === 'spawnBlueBoss') {
        this.blueBossSpawner();
      } else if (op === 'serverEvent') {
        this.serverEventEditor();
      } else this.send({ op: op as TokenOp });
    }));
    $('token-back').addEventListener('click', () => this.back());
    progress.watch(() => this.refreshDevSection());
    serverEventState.watch(() => this.refreshDevSection());
  }

  open(): void {
    this.refreshDevSection();
    this.back();
    dialogs.open(ID);
  }

  private refreshDevSection(): void {
    const devOn = Boolean(progress.get()?.devTools);
    $('token-dev-group').classList.toggle('hidden', !devOn);
    const btn = $('token-dev-group').querySelector<HTMLButtonElement>('button[data-op="serverEvent"]');
    const desc = btn?.querySelector<HTMLElement>('.token-item-desc');
    if (!desc) return;
    const snap = serverEventState.get();
    if (!snap) {
      desc.textContent = 'Chỉnh ×EXP, ×Ngân lượng, ×Đồ xanh & May mắn theo khung giờ';
      return;
    }
    const { config, active } = snap;
    if (!config.enabled) {
      desc.textContent = `Đang tắt · Lịch mẫu: ${formatServerEventWindow(config)}`;
      return;
    }
    const prefix = active ? 'Đang diễn ra' : 'Đang chờ giờ';
    desc.textContent = `${prefix} (${formatServerEventWindow(config)}) · ${formatServerEventEffects(config)}`;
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

  private classicBoxes(): void {
    this.sub('Chọn Lễ bao trang bị cổ điển (vào hành trang):', CLASSIC_GIFT_BOXES.map(box => ({
      tag: 'Lễ bao',
      tagClass: 'hkmp',
      title: box.name,
      desc: box.desc,
      pick: () => this.send({ op: 'classicGold', suite: box.giftBox!.suite }),
    })));
  }

  private confirmSub(title: string, actionTitle: string, desc: string, onYes: () => void): void {
    this.sub(title, [{
      title: actionTitle,
      desc,
      pick: () => { onYes(); this.back(); },
    }]);
  }

  private sellAllMenu(): void {
    const bag = inventory.get().bag;
    let equipCount = 0;
    let tkCount = 0;
    for (const it of bag) {
      const def = itemDef(it);
      if (!def) continue;
      if (KIND_SLOTS[def.kind].length > 0) equipCount++;
      else if (def.tkItem) tkCount++;
    }
    if (!equipCount && !tkCount) {
      this.ctx.notice('Không có trang bị nào trong hành trang để bán.');
      return;
    }
    const items: { title: string; desc?: string; pick: () => void }[] = [];
    if (equipCount > 0) {
      items.push({
        title: `Xác nhận bán toàn bộ ${equipCount} trang bị`,
        desc: 'Bao gồm đồ trắng, xanh, Hoàng Kim, Vân Lộc, Huyền Viên, ngựa, mặt nạ...',
        pick: () => { this.send({ op: 'sellAllEquip' }); this.back(); },
      });
    }
    if (tkCount > 0) {
      items.push({
        title: equipCount > 0
          ? `Bán luôn cả vật phẩm Tống Kim (${equipCount} trang bị + ${tkCount} vật phẩm TK)`
          : `Xác nhận bán ${tkCount} vật phẩm Tống Kim`,
        desc: 'Gồm Chiến Cổ, Lệnh Bài Chiến Trường, Hoàn, Bí Bảo, Hiệu Phù trong túi.',
        pick: () => { this.send({ op: 'sellAllEquipAndTk' }); this.back(); },
      });
    }
    this.sub('Xác nhận bán trong Hành trang (giữ lại thuốc thường, bí kíp, nguyên liệu, Lệnh bài GM, Thổ Địa Phù & đồ đang mặc):', items);
  }

  private factions(): void {
    const self = this.ctx.self();
    const gender = self?.gender === 'female' ? 'female' : 'male';
    this.sub('Chọn môn phái mới (điểm tiềm năng / kỹ năng trả về mặc định):', Object.values(FACTIONS)
      .filter(f => f.id !== self?.faction && factionAllowsGender(f.id, gender))
      .map(f => ({
        title: f.name,
        pick: () => this.confirmSub(
          `Xác nhận chuyển sang ${f.name}?`,
          `Đồng ý chuyển sang ${f.name}`,
          'Điểm tiềm năng và kỹ năng sẽ trả về mặc định, giữ nguyên trang bị và cấp.',
          () => this.send({ op: 'faction', faction: f.id }),
        ),
      })));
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

  private serverEventEditor(): void {
    if (!progress.get()?.devTools) {
      this.ctx.notice('Chỉ dùng được khi bật DEV_TOOLS.');
      return;
    }
    const snap = serverEventState.get();
    const cur = normalizeServerEventConfig(snap?.config ?? DEFAULT_SERVER_EVENT_CONFIG);
    const statusText = !cur.enabled
      ? 'Đang tắt'
      : (snap?.active ? 'Đang diễn ra' : 'Đã bật (ngoài khung giờ)');
    $('token-sub-title').textContent = `Sự kiện Server (Event) · Trạng thái: ${statusText}`;

    const form = document.createElement('form');
    form.className = 'token-event-form';

    const checkRow = document.createElement('div');
    checkRow.className = 'token-event-checks';

    const makeCheck = (labelText: string, checked: boolean) => {
      const label = document.createElement('label');
      label.className = 'token-event-check';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = checked;
      const span = document.createElement('span');
      span.textContent = labelText;
      label.append(input, span);
      return { label, input };
    };

    const enabledCtrl = makeCheck('Bật sự kiện toàn server', cur.enabled);
    const allDayCtrl = makeCheck('Cả ngày (24/7)', cur.allDay);
    checkRow.append(enabledCtrl.label, allDayCtrl.label);

    const grid = document.createElement('div');
    grid.className = 'token-event-grid';

    const makeField = (labelText: string, el: HTMLElement, full = false) => {
      const wrap = document.createElement('label');
      wrap.className = full ? 'token-event-field full' : 'token-event-field';
      const lbl = document.createElement('span');
      lbl.className = 'token-event-label';
      lbl.textContent = labelText;
      wrap.append(lbl, el);
      return wrap;
    };

    const startInput = document.createElement('input');
    startInput.type = 'time';
    startInput.className = 'token-event-input';
    startInput.value = cur.startTime;

    const endInput = document.createElement('input');
    endInput.type = 'time';
    endInput.className = 'token-event-input';
    endInput.value = cur.endTime;

    const syncAllDay = () => {
      const off = allDayCtrl.input.checked;
      startInput.disabled = off;
      endInput.disabled = off;
    };
    syncAllDay();
    allDayCtrl.input.addEventListener('change', syncAllDay);

    const makeNumInput = (val: number, [min, max]: readonly [number, number]) => {
      const inp = document.createElement('input');
      inp.type = 'number';
      inp.className = 'token-event-input';
      inp.min = String(min);
      inp.max = String(max);
      inp.step = '0.5';
      inp.value = String(val);
      return inp;
    };

    const expInput = makeNumInput(cur.expMul, SERVER_EVENT_LIMITS.expMul);
    const moneyInput = makeNumInput(cur.moneyMul, SERVER_EVENT_LIMITS.moneyMul);
    const blueInput = makeNumInput(cur.blueDropMul, SERVER_EVENT_LIMITS.blueDropMul);

    const luckSelect = document.createElement('select');
    luckSelect.className = 'token-event-input token-event-select';
    const luckOptions = [...SERVER_EVENT_LUCK_OPTIONS];
    if (!luckOptions.some(o => o.value === cur.luckBonus)) {
      luckOptions.push({ value: cur.luckBonus, label: `+${cur.luckBonus} · Tùy chỉnh (×${(1 + 0.2 * cur.luckBonus).toFixed(1)} may mắn)` });
      luckOptions.sort((a, b) => a.value - b.value);
    }
    for (const opt of luckOptions) {
      const o = document.createElement('option');
      o.value = String(opt.value);
      o.textContent = opt.label;
      if (opt.value === cur.luckBonus) o.selected = true;
      luckSelect.appendChild(o);
    }

    grid.append(
      makeField('Giờ bắt đầu (hằng ngày)', startInput),
      makeField('Giờ kết thúc (hỗ trợ qua đêm)', endInput),
      makeField(`Điểm kinh nghiệm (×${SERVER_EVENT_LIMITS.expMul[0]}–${SERVER_EVENT_LIMITS.expMul[1]})`, expInput),
      makeField(`Ngân lượng rơi (×${SERVER_EVENT_LIMITS.moneyMul[0]}–${SERVER_EVENT_LIMITS.moneyMul[1]})`, moneyInput),
      makeField(`Tỉ lệ rơi đồ xanh (×${SERVER_EVENT_LIMITS.blueDropMul[0]}–${SERVER_EVENT_LIMITS.blueDropMul[1]})`, blueInput),
      makeField('Điểm May mắn (+Luck đồ xanh)', luckSelect),
    );

    const note = document.createElement('p');
    note.className = 'token-event-note muted';
    note.textContent = 'Chỉ áp dụng cho Quái thường & Boss Xanh (không áp dụng Boss Hoàng Kim). EXP nhân chồng với Tiên Thảo Lộ (VD: Event ×2 + TTL ×2 = ×4). Mỗi +1 Luck = +20% hệ số may mắn (+5 = ×2, +10 = ×3, +20 = ×5).';

    const actions = document.createElement('div');
    actions.className = 'token-event-actions';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'submit';
    saveBtn.className = 'btn sm';
    saveBtn.textContent = 'Lưu & Thông báo toàn server';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn sm';
    resetBtn.textContent = 'Mặc định';
    resetBtn.addEventListener('click', () => {
      const d = DEFAULT_SERVER_EVENT_CONFIG;
      enabledCtrl.input.checked = d.enabled;
      allDayCtrl.input.checked = d.allDay;
      startInput.value = d.startTime;
      endInput.value = d.endTime;
      expInput.value = String(d.expMul);
      moneyInput.value = String(d.moneyMul);
      blueInput.value = String(d.blueDropMul);
      luckSelect.value = String(d.luckBonus);
      syncAllDay();
    });

    actions.append(saveBtn, resetBtn);

    form.addEventListener('submit', e => {
      e.preventDefault();
      const next: ServerEventConfig = normalizeServerEventConfig({
        enabled: enabledCtrl.input.checked,
        allDay: allDayCtrl.input.checked,
        startTime: startInput.value,
        endTime: endInput.value,
        expMul: Number(expInput.value),
        moneyMul: Number(moneyInput.value),
        blueDropMul: Number(blueInput.value),
        luckBonus: Number(luckSelect.value),
      });
      this.send({ op: 'serverEvent', event: next });
      this.back();
    });

    form.append(checkRow, grid, note, actions);
    $('token-sub-list').replaceChildren(form);
    $('token-main').classList.add('hidden');
    $('token-sub').classList.remove('hidden');
  }

  private blueBossSpawner(): void {
    $('token-sub-title').textContent = 'Gọi Boss Xanh / Sát Thủ xung quanh nhân vật (ngoài thành):';

    const form = document.createElement('form');
    form.className = 'token-event-form';

    const grid = document.createElement('div');
    grid.className = 'token-event-grid';

    const makeField = (labelText: string, el: HTMLElement) => {
      const wrap = document.createElement('label');
      wrap.className = 'token-event-field';
      const lbl = document.createElement('span');
      lbl.className = 'token-event-label';
      lbl.textContent = labelText;
      wrap.append(lbl, el);
      return wrap;
    };

    const kindSelect = document.createElement('select');
    kindSelect.className = 'token-event-input token-event-select';
    for (const [val, label] of [
      ['blue', 'Boss Xanh (Quái tinh anh)'],
      ['satthu', 'Boss Sát Thủ'],
    ] as const) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = label;
      kindSelect.appendChild(opt);
    }

    const curLv = progress.get()?.progress.level ?? 90;
    const defaultLv = TOKEN_BLUE_BOSS_LEVELS.reduce(
      (best, lv) => (Math.abs(lv - curLv) < Math.abs(best - curLv) ? lv : best),
      TOKEN_BLUE_BOSS_LEVELS[TOKEN_BLUE_BOSS_LEVELS.length - 1],
    );
    const levelSelect = document.createElement('select');
    levelSelect.className = 'token-event-input token-event-select';
    for (const lv of TOKEN_BLUE_BOSS_LEVELS) {
      const opt = document.createElement('option');
      opt.value = String(lv);
      opt.textContent = `Cấp ${lv}`;
      if (lv === defaultLv) opt.selected = true;
      levelSelect.appendChild(opt);
    }

    const ownSeries = progress.get()?.series;
    const elementSelect = document.createElement('select');
    elementSelect.className = 'token-event-input token-event-select';
    for (const el of SERIES_KEYS) {
      const opt = document.createElement('option');
      opt.value = el;
      opt.textContent = ELEMENT_NAMES[el as Element];
      if (el === ownSeries) opt.selected = true;
      elementSelect.appendChild(opt);
    }
    const randOpt = document.createElement('option');
    randOpt.value = 'random';
    randOpt.textContent = 'Ngẫu nhiên (5 hệ)';
    elementSelect.appendChild(randOpt);

    const countInput = document.createElement('input');
    countInput.type = 'number';
    countInput.className = 'token-event-input';
    countInput.min = '1';
    countInput.max = String(TOKEN.blueBossMaxCount);
    countInput.step = '1';
    countInput.value = String(TOKEN.blueBossDefaultCount);

    grid.append(
      makeField('Loại boss', kindSelect),
      makeField('Cấp độ boss', levelSelect),
      makeField('Hệ ngũ hành', elementSelect),
      makeField(`Số lượng (1–${TOKEN.blueBossMaxCount})`, countInput),
    );

    const presets = document.createElement('div');
    presets.className = 'token-fortune-presets';
    for (const n of [1, 3, 5, 10, 20]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn sm';
      b.textContent = `${n} con`;
      b.addEventListener('click', () => { countInput.value = String(n); });
      presets.appendChild(b);
    }

    const note = document.createElement('p');
    note.className = 'token-event-note muted';
    note.textContent = `Chỉ gọi được ở bãi luyện công ngoài thành (tối đa ${TOKEN.blueBossMapCap} Boss GM/map). Boss Sát Thủ có HP ×12 và sát thương cao hơn Boss Xanh thường; không tính vào lượt nhiệm vụ Sát Thủ hằng ngày.`;

    const actions = document.createElement('div');
    actions.className = 'token-event-actions';
    const spawnBtn = document.createElement('button');
    spawnBtn.type = 'submit';
    spawnBtn.className = 'btn sm';
    spawnBtn.textContent = 'Gọi Boss ngay';
    actions.appendChild(spawnBtn);

    form.addEventListener('submit', e => {
      e.preventDefault();
      const rawCount = Math.floor(Number(countInput.value));
      const count = Number.isFinite(rawCount) && rawCount > 0
        ? Math.min(TOKEN.blueBossMaxCount, rawCount)
        : TOKEN.blueBossDefaultCount;
      this.send({
        op: 'spawnBlueBoss',
        boss: {
          kind: kindSelect.value as TokenBlueBossKind,
          level: Number(levelSelect.value),
          element: elementSelect.value as TokenBlueBossElement,
          count,
        },
      });
      dialogs.close(ID);
    });

    form.append(grid, presets, note, actions);
    $('token-sub-list').replaceChildren(form);
    $('token-main').classList.add('hidden');
    $('token-sub').classList.remove('hidden');
  }
}
