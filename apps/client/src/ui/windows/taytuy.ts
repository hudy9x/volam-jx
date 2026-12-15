import {
  TAYTUY_COST_POTENTIAL, TAYTUY_COST_SKILLS, TAYTUY_MIN_LEVEL, THUY_TINH_IDS, TINH_HONG_ID,
  type Potential, type TayTuyMode, type TayTuyMsg,
} from '@vltk/shared';
import { bagCount, inventory } from '../../state/inventory';
import { progress } from '../../state/progress';
import { dialogs } from '../kit/dialog';
import { $, mount } from '../kit/dom';
import type { HudContext } from '../hud/context';
import './taytuy.css';

const ID = 'taytuy-win';
const HTML = `
<section id="${ID}" class="dlg hidden" data-title="Đảo Tẩy Tủy">
  <div id="taytuy-body" class="taytuy-body"></div>
</section>`;

export type TayTuyView = 'enter' | 'island';

const STATS: { key: Potential; label: string }[] = [
  { key: 'str', label: 'Sức mạnh' },
  { key: 'dex', label: 'Thân pháp' },
  { key: 'vit', label: 'Sinh khí' },
  { key: 'eng', label: 'Nội công' },
];
const QUICK_AMOUNTS = [10, 20, 50, 100, 200, 500];
const MODE_NAMES: Record<TayTuyMode, string> = { both: 'Cả kỹ năng và tiềm năng', skills: 'Chỉ điểm kỹ năng', potential: 'Chỉ điểm tiềm năng' };

/**
 * Đảo Tẩy Tủy: 'enter' = Xa phu của 7 thành thị (chọn gói lên đảo), 'island' = Tẩy Tủy Đại Sư (tẩy điểm, cộng nhanh
 * tiềm năng, rời đảo). Server kiểm tra mọi điều kiện (world/taytuy.ts); cửa sổ chỉ hiển thị và gửi ý định.
 */
export class TayTuyWindow {
  private view: TayTuyView = 'enter';
  private stat: Potential = 'str';

  constructor(parent: HTMLElement, private ctx: HudContext) {
    mount(parent, HTML);
    dialogs.register(ID);
    progress.watch(() => { if (dialogs.isOpen(ID)) this.render(); }, false);
    inventory.watch(() => { if (dialogs.isOpen(ID)) this.render(); }, false);
  }

  open(view: TayTuyView): void {
    this.view = view;
    dialogs.setTitle(ID, view === 'enter' ? 'Xa phu · Đi Tẩy Tủy Đảo' : 'Tẩy Tủy Đại Sư (Thích Minh)');
    this.render();
    dialogs.open(ID);
  }

  private send(msg: TayTuyMsg): void { this.ctx.actions()?.tayTuy(msg); }

  private btn(label: string, run: () => void, disabled = false, sub?: string): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn taytuy-btn';
    b.disabled = disabled;
    b.textContent = label;
    if (sub) { const s = document.createElement('small'); s.textContent = sub; b.appendChild(s); }
    b.addEventListener('click', run);
    return b;
  }

  private render(): void {
    const body = $('taytuy-body');
    body.replaceChildren(...(this.view === 'enter' ? this.renderEnter() : this.renderIsland()));
  }

  private p(text: string, cls = ''): HTMLElement {
    const el = document.createElement('p');
    if (cls) el.className = cls;
    el.textContent = text;
    return el;
  }

  private renderEnter(): HTMLElement[] {
    const stats = progress.get();
    const level = stats?.progress.level ?? 0;
    const hasFaction = !!stats?.faction;
    const crystals = THUY_TINH_IDS.reduce((n, id) => n + bagCount(id), 0);
    const hearts = bagCount(TINH_HONG_ID);
    const freeLeft = !stats?.tayTuyFreeUsed;
    const levelOk = level >= TAYTUY_MIN_LEVEL && hasFaction;
    const okSkills = levelOk && crystals >= TAYTUY_COST_SKILLS;
    const okPot = levelOk && hearts >= TAYTUY_COST_POTENTIAL;
    const note = !levelOk ? `Cần cấp ${TAYTUY_MIN_LEVEL} trở lên và đã vào môn phái.` : '';
    const out: HTMLElement[] = [
      this.p('Đảo Tẩy Tủy cho phép tẩy lại điểm kỹ năng / tiềm năng. Trên đảo có thể tẩy nhiều lần cho tới khi rời đảo; kỹ năng 90 / 120 / 150 đã học được giữ nguyên.'),
      this.p(`Đang có: ${crystals} Thủy Tinh (Lam / Tử / Lục) · ${hearts} Tinh Hồng Bảo Thạch.`, 'taytuy-have'),
    ];
    if (note) out.push(this.p(note, 'taytuy-warn'));
    out.push(
      this.btn('Lên đảo miễn phí (lần đầu)', () => this.send({ op: 'enter', mode: 'free' }), !levelOk || !freeLeft, freeLeft ? 'Tẩy cả kỹ năng và tiềm năng' : 'Đã dùng lượt miễn phí'),
      this.btn('Tẩy điểm kỹ năng', () => this.send({ op: 'enter', mode: 'skills' }), !okSkills, `Tốn ${TAYTUY_COST_SKILLS} Thủy Tinh`),
      this.btn('Tẩy điểm tiềm năng', () => this.send({ op: 'enter', mode: 'potential' }), !okPot, `Tốn ${TAYTUY_COST_POTENTIAL} Tinh Hồng Bảo Thạch`),
      this.btn('Tẩy cả hai', () => this.send({ op: 'enter', mode: 'both' }), !(okSkills && okPot), `Tốn ${TAYTUY_COST_SKILLS} Thủy Tinh + ${TAYTUY_COST_POTENTIAL} Tinh Hồng Bảo Thạch`),
      this.p('Mua: Kỳ Trân Các (cửa hàng trong thành). Nhặt: Boss Hoàng Kim, Boss Xanh, Boss Sát Thủ, nhiệm vụ Dã Tẩu và mốc thưởng Dã Tẩu.', 'muted'),
    );
    return out;
  }

  private renderIsland(): HTMLElement[] {
    const stats = progress.get();
    const mode = stats?.tayTuyMode ?? null;
    const prog = stats?.progress;
    const canSkills = mode === 'both' || mode === 'skills';
    const canPot = mode === 'both' || mode === 'potential';
    const left = prog?.potentialPoints ?? 0;
    const out: HTMLElement[] = [
      this.p(mode ? `Quyền tẩy lần này: ${MODE_NAMES[mode]}.` : 'Bạn chưa có quyền tẩy (hãy lên đảo qua Xa phu).', mode ? '' : 'taytuy-warn'),
      this.p(`Điểm tiềm năng còn: ${left} · Điểm kỹ năng còn: ${prog?.skillPoints ?? 0}`, 'taytuy-have'),
      this.btn('Tẩy điểm kỹ năng', () => this.ctx.confirm({
        title: 'Tẩy điểm kỹ năng', message: 'Xác nhận tẩy toàn bộ điểm kỹ năng?',
        detail: 'Kỹ năng 90 / 120 / 150 đã học được giữ nguyên.', ok: () => this.send({ op: 'wash', what: 'skills' }),
      }), !canSkills),
      this.btn('Tẩy điểm tiềm năng', () => this.ctx.confirm({
        title: 'Tẩy điểm tiềm năng', message: 'Xác nhận tẩy toàn bộ điểm tiềm năng?', ok: () => this.send({ op: 'wash', what: 'potential' }),
      }), !canPot),
    ];
    const tabs = document.createElement('div');
    tabs.className = 'taytuy-stats';
    for (const s of STATS) {
      const t = document.createElement('button');
      t.type = 'button';
      t.className = `tab${s.key === this.stat ? ' on' : ''}`;
      t.textContent = s.label;
      t.addEventListener('click', () => { this.stat = s.key; this.render(); });
      tabs.appendChild(t);
    }
    const quick = document.createElement('div');
    quick.className = 'taytuy-quick';
    for (const n of QUICK_AMOUNTS) quick.appendChild(this.btn(`+${n}`, () => this.send({ op: 'addStat', stat: this.stat, amount: n }), left <= 0));
    quick.appendChild(this.btn('Cộng hết', () => this.send({ op: 'addStat', stat: this.stat, amount: left }), left <= 0));
    out.push(this.p('Cộng nhanh điểm tiềm năng:'), tabs, quick);
    out.push(this.btn('Rời khỏi Đảo Tẩy Tủy', () => this.ctx.confirm({
      title: 'Rời Đảo Tẩy Tủy', message: 'Rời đảo và về lại thành cũ?',
      detail: 'Rời đi là hết quyền tẩy của lượt này.', ok: () => this.send({ op: 'leave' }),
    })));
    return out;
  }
}
