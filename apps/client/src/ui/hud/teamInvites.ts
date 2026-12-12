import { dismissTeamInvite, teamInvites, visibleTeamInvites } from '../../state/team';
import { mount } from '../kit/dom';
import type { HudContext } from './context';
import './teamInvites.css';

/**
 * Widget nhỏ gọn ngay dưới bản đồ nhỏ (#hud-minimap) hiển thị tối đa 3 lời mời vào tổ đội theo thứ tự FIFO;
 * lời mời đang chờ chỉ xuất hiện sau khi người chơi bấm từ chối (hoặc đồng ý) một lời mời đang hiển thị.
 */
export class TeamInviteHud {
  private readonly box: HTMLElement;
  private readonly waitEl: HTMLElement;
  private readonly listEl: HTMLElement;
  private readonly unsub: () => void;

  constructor(parent: HTMLElement, private ctx: HudContext) {
    this.box = mount(parent, `
      <section id="hud-team-invites" class="hidden" aria-label="Lời mời tổ đội">
        <div class="ti-head">
          <span class="ti-title">Mời tổ đội</span>
          <span class="ti-wait hidden"></span>
        </div>
        <div class="ti-list"></div>
      </section>
    `);
    this.waitEl = this.box.querySelector('.ti-wait')!;
    this.listEl = this.box.querySelector('.ti-list')!;
    this.unsub = teamInvites.watch(() => this.render());
  }

  hide(): void {
    this.box.classList.add('hidden');
    this.listEl.replaceChildren();
    if (teamInvites.get().length) teamInvites.set([]);
  }

  destroy(): void {
    this.unsub();
    this.box.remove();
  }

  private answer(op: 'accept' | 'decline', from: string): void {
    this.ctx.actions()?.team({ op, name: from });
    dismissTeamInvite(from);
  }

  private render(): void {
    const { visible, waiting } = visibleTeamInvites(teamInvites.get());
    if (!visible.length) {
      this.box.classList.add('hidden');
      this.listEl.replaceChildren();
      return;
    }

    this.box.classList.remove('hidden');
    if (waiting > 0) {
      this.waitEl.textContent = `+${waiting} chờ`;
      this.waitEl.classList.remove('hidden');
    } else {
      this.waitEl.textContent = '';
      this.waitEl.classList.add('hidden');
    }

    this.listEl.replaceChildren(...visible.map(from => {
      const row = document.createElement('div');
      row.className = 'ti-row';

      const nameEl = document.createElement('span');
      nameEl.className = 'ti-name';
      nameEl.textContent = from;
      nameEl.title = `${from} mời bạn vào tổ đội`;

      const acts = document.createElement('div');
      acts.className = 'ti-acts';

      const acceptBtn = document.createElement('button');
      acceptBtn.type = 'button';
      acceptBtn.className = 'ti-btn ti-accept';
      acceptBtn.textContent = 'Nhận';
      acceptBtn.title = 'Đồng ý vào tổ đội';
      acceptBtn.setAttribute('aria-label', `Đồng ý lời mời của ${from}`);
      acceptBtn.addEventListener('click', () => this.answer('accept', from));

      const declineBtn = document.createElement('button');
      declineBtn.type = 'button';
      declineBtn.className = 'ti-btn ti-decline';
      declineBtn.textContent = 'Từ chối';
      declineBtn.title = 'Từ chối lời mời';
      declineBtn.setAttribute('aria-label', `Từ chối lời mời của ${from}`);
      declineBtn.addEventListener('click', () => this.answer('decline', from));

      acts.append(acceptBtn, declineBtn);
      row.append(nameEl, acts);
      return row;
    }));
  }
}
