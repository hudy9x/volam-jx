import {
  CAMP_COLORS, CAMP_NAMES, FACTIONS, MAPS, TAX_CITY_IDS, TONG_CAMPS, TONG_CONFIG, TONG_ROLE_NAMES,
  canManageMembers, canRegisterCityWar, type Camp, type TongCamp, type TongSnapshotMsg,
} from '@vltk/shared';
import { dismissTongInvite, myTong, tongInvites, tongList, tongResult } from '../../state/tong';
import { dialogs } from '../kit/dialog';
import { $, mount } from '../kit/dom';
import type { HudContext } from '../hud/context';
import './tong.css';

const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const ID = 'tong-panel';

const HTML = `
<section id="${ID}" class="dlg hidden" data-title="Bang hội">
  <div class="tong-body" id="tong-body"></div>
  <div class="tong-foot">
    <span class="tong-msg" id="tong-msg"></span>
    <button type="button" class="btn" id="tong-close">Đóng</button>
  </div>
</section>`;

const fmtMoney = (n: number) => `${Math.max(0, Math.floor(n)).toLocaleString('vi-VN')} lượng`;

export class TongWindow {
  private tab: 'info' | 'members' = 'info';
  private noticeTimer: number | null = null;

  constructor(parent: HTMLElement, private ctx: HudContext) {
    mount(parent, HTML);
    dialogs.register(ID);
    $('tong-close').addEventListener('click', () => dialogs.close(ID));
    myTong.watch(() => this.render(), false);
    tongList.watch(() => this.render(), false);
    tongInvites.watch(() => this.render(), false);
    tongResult.watch(res => {
      if (!res) return;
      const el = $('tong-msg');
      el.textContent = res.ok ? (res.message ?? '') : (res.error ?? 'Thao tác thất bại.');
      el.className = `tong-msg ${res.ok ? 'ok' : 'err'}`;
      if (this.noticeTimer !== null) window.clearTimeout(this.noticeTimer);
      this.noticeTimer = window.setTimeout(() => { el.textContent = ''; }, 4000);
    }, false);
  }

  toggle(open?: boolean): void {
    dialogs.toggle(ID, open);
    const isOpen = dialogs.isOpen(ID);
    if (isOpen && !myTong.get()) {
      this.ctx.actions()?.tong({ op: 'list' });
    }
    if (isOpen) this.render();
  }

  private render(): void {
    if (!dialogs.isOpen(ID)) return;
    const body = $('tong-body');
    const tong = myTong.get();
    if (!tong) {
      this.renderNoTong(body);
    } else {
      this.renderHasTong(body, tong);
    }
  }

  private renderNoTong(body: HTMLElement): void {
    const invs = tongInvites.get();
    const list = tongList.get();
    const invHtml = invs.length ? `
      <div class="tong-card">
        <div class="tong-card-title">Lời mời gia nhập Bang hội</div>
        <div class="tong-list">
          ${invs.map(inv => `
            <div class="tong-row">
              <div>
                <span class="tong-name" style="color:${CAMP_COLORS[inv.camp]}">${esc(inv.tongName)}</span>
                <span class="tong-muted">· ${CAMP_NAMES[inv.camp]} · Mời bởi ${esc(inv.fromName)}</span>
              </div>
              <div class="tong-actions">
                <button type="button" class="btn sm" data-inv-accept="${esc(inv.tongId)}">Đồng ý</button>
                <button type="button" class="btn sm" data-inv-decline="${esc(inv.tongId)}">Từ chối</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>` : '';

    body.innerHTML = `
      ${invHtml}
      <div class="tong-card">
        <div class="tong-card-title">Thành lập Bang hội</div>
        <p class="tong-muted">Điều kiện: cấp ≥ ${TONG_CONFIG.minCreateLevel}, đã vào môn phái, phí ${fmtMoney(TONG_CONFIG.createFee)}. Tham gia Công Thành từ ${TONG_CONFIG.minActivityMembers} thành viên.</p>
        <div class="tong-form-row">
          <input id="tong-create-name" type="text" maxlength="${TONG_CONFIG.nameMaxLen}" placeholder="Tên bang hội (${TONG_CONFIG.nameMinLen}–${TONG_CONFIG.nameMaxLen} ký tự)" />
          <select id="tong-create-camp">
            ${TONG_CAMPS.map(c => `<option value="${c}">${CAMP_NAMES[c]}</option>`).join('')}
          </select>
          <button type="button" class="btn" id="tong-create-btn">Lập Bang</button>
        </div>
      </div>
      <div class="tong-card">
        <div class="tong-card-head">
          <span class="tong-card-title">Danh sách Bang hội (${list.length})</span>
          <button type="button" class="btn sm" id="tong-refresh-list">Làm mới</button>
        </div>
        <div class="tong-list">
          ${list.length ? list.map(t => `
            <div class="tong-row">
              <div>
                <span class="tong-name" style="color:${CAMP_COLORS[t.camp]}">${esc(t.name)}</span>
                <span class="tong-muted">· ${CAMP_NAMES[t.camp]} · Bang chủ: ${esc(t.leaderName)} · ${t.memberCount}/${TONG_CONFIG.maxMembers}</span>
                ${t.canJoinCityWar ? '<span class="tong-badge ok">Đủ Công Thành</span>' : ''}
              </div>
              <button type="button" class="btn sm" data-apply-tong="${esc(t.id)}">Xin gia nhập</button>
            </div>
          `).join('') : '<div class="tong-muted">Chưa có bang hội nào trên máy chủ.</div>'}
        </div>
      </div>`;

    $('tong-create-btn').addEventListener('click', () => {
      const name = (body.querySelector('#tong-create-name') as HTMLInputElement).value.trim();
      const camp = (body.querySelector('#tong-create-camp') as HTMLSelectElement).value as TongCamp;
      this.ctx.actions()?.tong({ op: 'create', name, camp });
    });
    $('tong-refresh-list').addEventListener('click', () => this.ctx.actions()?.tong({ op: 'list' }));
    body.querySelectorAll<HTMLButtonElement>('[data-apply-tong]').forEach(btn => {
      btn.addEventListener('click', () => this.ctx.actions()?.tong({ op: 'apply', tongId: btn.dataset.applyTong! }));
    });
    body.querySelectorAll<HTMLButtonElement>('[data-inv-accept]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.invAccept!;
        dismissTongInvite(id);
        this.ctx.actions()?.tong({ op: 'acceptInvite', tongId: id, accept: true });
      });
    });
    body.querySelectorAll<HTMLButtonElement>('[data-inv-decline]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.invDecline!;
        dismissTongInvite(id);
        this.ctx.actions()?.tong({ op: 'acceptInvite', tongId: id, accept: false });
      });
    });
  }

  private renderHasTong(body: HTMLElement, tong: TongSnapshotMsg): void {
    const leader = tong.members.find(m => m.charId === tong.leaderCharId);
    const needMore = Math.max(0, tong.minActivityMembers - tong.members.length);
    const tabsHtml = `
      <div class="tong-tabs">
        <button type="button" class="tong-tab ${this.tab === 'info' ? 'on' : ''}" data-tong-tab="info">Thông tin &amp; Quỹ</button>
        <button type="button" class="tong-tab ${this.tab === 'members' ? 'on' : ''}" data-tong-tab="members">Thành viên (${tong.members.length})${tong.requests.length ? ` · ${tong.requests.length} đơn` : ''}</button>
      </div>`;

    if (this.tab === 'info') {
      const canEditNotice = canManageMembers(tong.myRole);
      const canCityWar = canRegisterCityWar(tong.myRole);
      const occupyHtml = tong.occupyCityIds.length
        ? tong.occupyCityIds.map(cid => `
            <span class="tong-city-chip">
              ${esc(MAPS[cid]?.name ?? `Thành ${cid}`)}
              ${tong.myRole === 'leader' ? `<button type="button" class="btn sm" data-claim-tax="${cid}">Thu thuế</button>` : ''}
            </span>
          `).join(' ')
        : '<span class="tong-muted">Chưa chiếm thành nào</span>';
      const regNames = tong.cityWarRegisteredCities.map(cid => MAPS[cid]?.name ?? String(cid));

      const activeCamp = (this.ctx.self()?.camp || tong.camp) as Camp;
      const tongColor = CAMP_COLORS[activeCamp] ?? CAMP_COLORS[tong.camp];

      body.innerHTML = `${tabsHtml}
        <div class="tong-card">
          <div class="tong-info-grid">
            <span class="tong-l">Tên bang</span><span class="tong-name" style="color:${tongColor}">${esc(tong.name)} (${CAMP_NAMES[tong.camp]})</span>
            <span class="tong-l">Bang chủ</span><span>${esc(leader?.name ?? '—')} · Chức vụ của bạn: <strong>${TONG_ROLE_NAMES[tong.myRole]}</strong></span>
            <span class="tong-l">Sĩ số</span><span>${tong.members.length}/${TONG_CONFIG.maxMembers} ${tong.canJoinCityWar
              ? `<span class="tong-badge ok">Đủ điều kiện Công Thành (≥ ${tong.minActivityMembers})</span>`
              : `<span class="tong-badge warn">Cần thêm ${needMore} người để Công Thành</span>`}</span>
            <span class="tong-l">Ngân quỹ Bang</span><strong class="tong-gold">${fmtMoney(tong.fund)}</strong>
            <span class="tong-l">Thành đang chiếm</span><div>${occupyHtml}</div>
          </div>
        </div>
        <div class="tong-card">
          <div class="tong-card-title">Ngân quỹ &amp; Thông báo</div>
          <div class="tong-form-row">
            <input id="tong-fund-amt" type="number" min="${TONG_CONFIG.minFundTransfer}" step="10000" value="50000" placeholder="Số lượng" />
            <button type="button" class="btn sm" id="tong-deposit">Nạp quỹ</button>
            ${tong.myRole === 'leader' ? '<button type="button" class="btn sm" id="tong-withdraw">Rút quỹ</button>' : ''}
          </div>
          <div class="tong-form-row" style="margin-top:6px">
            <input id="tong-notice-input" type="text" maxlength="${TONG_CONFIG.noticeMaxLen}" value="${esc(tong.notice)}" ${canEditNotice ? '' : 'readonly'} placeholder="Thông báo bang hội..." />
            ${canEditNotice ? '<button type="button" class="btn sm" id="tong-notice-save">Lưu</button>' : ''}
          </div>
        </div>
        <div class="tong-card">
          <div class="tong-card-title">Công Thành Chiến (phí ${fmtMoney(TONG_CONFIG.cityWarSignUpFee)} · cần ≥ ${tong.minActivityMembers} người)</div>
          <div class="tong-form-row">
            <select id="tong-cw-city">
              ${TAX_CITY_IDS.map(cid => `<option value="${cid}">${esc(MAPS[cid]?.name ?? `Thành ${cid}`)}</option>`).join('')}
            </select>
            <button type="button" class="btn sm" id="tong-cw-reg" ${canCityWar ? '' : 'disabled'}>Đăng ký Công Thành</button>
          </div>
          ${regNames.length ? `<div class="tong-muted" style="margin-top:4px">Đã đăng ký: ${esc(regNames.join(', '))}</div>` : ''}
        </div>
        <div class="tong-card tong-danger-row">
          <button type="button" class="btn sm" id="tong-leave">Rời bang</button>
          ${tong.myRole === 'leader' ? '<button type="button" class="btn sm danger" id="tong-disband">Giải tán bang</button>' : ''}
        </div>`;

      $('tong-deposit').addEventListener('click', () => {
        const amount = Number((body.querySelector('#tong-fund-amt') as HTMLInputElement).value);
        this.ctx.actions()?.tong({ op: 'deposit', amount });
      });
      body.querySelector('#tong-withdraw')?.addEventListener('click', () => {
        const amount = Number((body.querySelector('#tong-fund-amt') as HTMLInputElement).value);
        this.ctx.actions()?.tong({ op: 'withdraw', amount });
      });
      body.querySelector('#tong-notice-save')?.addEventListener('click', () => {
        const notice = (body.querySelector('#tong-notice-input') as HTMLInputElement).value;
        this.ctx.actions()?.tong({ op: 'setNotice', notice });
      });
      $('tong-cw-reg').addEventListener('click', () => {
        const cityId = Number((body.querySelector('#tong-cw-city') as HTMLSelectElement).value);
        this.ctx.actions()?.tong({ op: 'registerCityWar', cityId });
      });
      body.querySelectorAll<HTMLButtonElement>('[data-claim-tax]').forEach(btn => {
        btn.addEventListener('click', () => this.ctx.actions()?.tong({ op: 'claimCityTax', cityId: Number(btn.dataset.claimTax) }));
      });
      $('tong-leave').addEventListener('click', () => this.ctx.actions()?.tong({ op: 'leave' }));
      body.querySelector('#tong-disband')?.addEventListener('click', () => this.ctx.actions()?.tong({ op: 'disband' }));
    } else {
      const canManage = canManageMembers(tong.myRole);
      const isLeader = tong.myRole === 'leader';
      const selfId = this.ctx.meta ? undefined : undefined;
      const myName = this.ctx.self()?.name;
      const inviteHtml = canManage ? `
        <div class="tong-card">
          <div class="tong-form-row">
            <input id="tong-invite-name" type="text" placeholder="Tên nhân vật đang online muốn mời..." />
            <button type="button" class="btn sm" id="tong-invite-btn">Mời vào bang</button>
          </div>
        </div>` : '';
      const reqHtml = canManage && tong.requests.length ? `
        <div class="tong-card">
          <div class="tong-card-title">Đơn xin gia nhập (${tong.requests.length})</div>
          <div class="tong-list">
            ${tong.requests.map(r => `
              <div class="tong-row">
                <span><strong>${esc(r.name)}</strong> · ${esc(FACTIONS[r.faction]?.name ?? (r.faction || 'Vô môn phái'))} · Cấp ${r.level}</span>
                <div class="tong-actions">
                  <button type="button" class="btn sm" data-req-ok="${esc(r.charId)}">Duyệt</button>
                  <button type="button" class="btn sm" data-req-no="${esc(r.charId)}">Từ chối</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>` : '';

      body.innerHTML = `${tabsHtml}${inviteHtml}${reqHtml}
        <div class="tong-card">
          <div class="tong-list tong-members-list">
            ${tong.members.map(m => {
              const isMe = m.name === myName;
              const canKick = canManage && !isMe && (tong.myRole === 'leader' || m.role === 'member');
              return `
                <div class="tong-row">
                  <div>
                    <span class="tong-dot ${m.online ? 'on' : ''}"></span>
                    <strong>${esc(m.name)}</strong>
                    <span class="tong-muted">· ${TONG_ROLE_NAMES[m.role]} · ${esc(FACTIONS[m.faction]?.name ?? (m.faction || 'Vô phái'))} · Cấp ${m.level}</span>
                  </div>
                  <div class="tong-actions">
                    ${isLeader && !isMe && m.role !== 'leader' ? `<button type="button" class="btn sm" data-role-toggle="${esc(m.charId)}" data-next="${m.role === 'elder' ? 'member' : 'elder'}">${m.role === 'elder' ? 'Hạ' : 'Trưởng lão'}</button>` : ''}
                    ${isLeader && !isMe && m.role !== 'leader' ? `<button type="button" class="btn sm" data-lead="${esc(m.charId)}">Nhường</button>` : ''}
                    ${canKick ? `<button type="button" class="btn sm danger" data-kick="${esc(m.charId)}">Đuổi</button>` : ''}
                  </div>
                </div>`;
            }).join('')}
          </div>
        </div>`;

      void selfId;
      body.querySelector('#tong-invite-btn')?.addEventListener('click', () => {
        const targetName = (body.querySelector('#tong-invite-name') as HTMLInputElement).value.trim();
        if (targetName) this.ctx.actions()?.tong({ op: 'invite', targetName });
      });
      body.querySelectorAll<HTMLButtonElement>('[data-req-ok]').forEach(b => b.addEventListener('click', () => this.ctx.actions()?.tong({ op: 'approve', charId: b.dataset.reqOk!, accept: true })));
      body.querySelectorAll<HTMLButtonElement>('[data-req-no]').forEach(b => b.addEventListener('click', () => this.ctx.actions()?.tong({ op: 'approve', charId: b.dataset.reqNo!, accept: false })));
      body.querySelectorAll<HTMLButtonElement>('[data-role-toggle]').forEach(b => b.addEventListener('click', () => this.ctx.actions()?.tong({ op: 'setRole', charId: b.dataset.roleToggle!, role: b.dataset.next as 'elder' | 'member' })));
      body.querySelectorAll<HTMLButtonElement>('[data-lead]').forEach(b => b.addEventListener('click', () => this.ctx.actions()?.tong({ op: 'transferLeader', charId: b.dataset.lead! })));
      body.querySelectorAll<HTMLButtonElement>('[data-kick]').forEach(b => b.addEventListener('click', () => this.ctx.actions()?.tong({ op: 'kick', charId: b.dataset.kick! })));
    }

    body.querySelectorAll<HTMLButtonElement>('[data-tong-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.tab = btn.dataset.tongTab as 'info' | 'members';
        this.render();
      });
    });
  }
}
