import {
  DATAU_MAX_PER_DAY,
  DATAU_MILESTONES,
  DATAU_MIN_LEVEL,
  DATAU_SHXT_CANCEL_COST,
  LUCKY_BET_MONEY,
  LUCKY_MAX_PICKS,
  MAPS,
  SATTHU_BY_ID,
  SATTHU_EXP,
  SATTHU_MAX_PER_DAY,
  SATTHU_MIN_LEVEL,
  VUOTAI_ENTRY_FEE,
  VUOTAI_MAX_PER_DAY,
  VUOTAI_MIN_LEVEL,
  getDaTauQuestKindLabel,
  getDaTauViewState,
  type ActivityStateMsg,
  type DaTauRewardChoice,
} from '@vltk/shared';
import type { ActivityTab } from '../../game/ports';
import type { HudContext } from '../hud/context';
import { assetUrl } from '../../art/assets';
import { activityState } from '../../state/activities';
import { inventory } from '../../state/inventory';
import { dialogs } from '../kit/dialog';
import { $, mount } from '../kit/dom';
import './activities.css';

const ID = 'activities-dlg';
const TABS: { id: ActivityTab; label: string }[] = [
  { id: 'satthu', label: 'Sát Thủ (9x)' },
  { id: 'datau', label: 'Dã Tẩu' },
  { id: 'lucky', label: 'Số May Mắn' },
  { id: 'pld', label: 'Phong Lăng Độ' },
  { id: 'vuotai', label: 'Vượt Ải' },
];

const HTML = `
<section id="${ID}" class="dlg hidden" data-title="Nhiệm Vụ & Hoạt Động">
  <div class="act-wrap">
    <div class="act-tabs" id="act-tabs"></div>
    <div id="act-body"></div>
  </div>
</section>`;

export class ActivitiesWindow {
  private tab: ActivityTab = 'satthu';
  private luckyPicks = new Set<number>();

  constructor(parent: HTMLElement, private readonly ctx: HudContext) {
    mount(parent, HTML);
    dialogs.register(ID, {
      onOpen: () => {
        this.ctx.actions()?.activityAction({ op: 'sync' });
        this.render();
      },
    });
    activityState.watch(() => {
      if (dialogs.isOpen(ID)) this.render();
    });
    inventory.watch(() => {
      if (dialogs.isOpen(ID) && this.tab === 'datau') this.render();
    });
  }

  open(tab?: ActivityTab): void {
    if (tab) this.tab = tab;
    dialogs.open(ID);
    this.render();
  }

  toggle(open?: boolean): void {
    dialogs.toggle(ID, open);
  }

  private send(op: Parameters<NonNullable<ReturnType<HudContext['actions']>>['activityAction']>[0]): void {
    this.ctx.actions()?.activityAction(op);
  }

  private render(): void {
    const tabsEl = $('act-tabs');
    tabsEl.replaceChildren(...TABS.map(t => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `act-tab${this.tab === t.id ? ' on' : ''}`;
      btn.textContent = t.label;
      btn.addEventListener('click', () => { this.tab = t.id; this.render(); });
      return btn;
    }));

    const st = activityState.get();
    const body = $('act-body');
    if (!st) {
      body.innerHTML = '<div class="act-card"><div class="act-muted">Đang tải dữ liệu hoạt động từ máy chủ...</div></div>';
      return;
    }

    switch (this.tab) {
      case 'satthu': this.renderSatThu(body, st); break;
      case 'datau': this.renderDaTau(body, st); break;
      case 'lucky': this.renderLucky(body, st); break;
      case 'pld': this.renderPld(body, st); break;
      case 'vuotai': this.renderVuotAi(body, st); break;
    }
  }

  private renderSatThu(body: HTMLElement, st: ActivityStateMsg): void {
    const boss = st.me.satThu.targetBossId ? SATTHU_BY_ID[st.me.satThu.targetBossId] : undefined;
    const mapName = boss ? (MAPS[boss.mapId]?.name ?? `Map ${boss.mapId}`) : '';
    body.innerHTML = `
      <div class="act-card">
        <div class="act-title">
          <span>Nhiệm Vụ Sát Thủ (Cấp ${SATTHU_MIN_LEVEL}+)</span>
          <span class="act-badge">${st.me.satThu.completedToday}/${SATTHU_MAX_PER_DAY} hôm nay</span>
        </div>
        <div class="act-muted">
          • Tiêu diệt Boss Sát Thủ cấp 90 nhận <b>${SATTHU_EXP.toLocaleString('vi-VN')} EXP</b> + <b>1 Sát Thủ Giản</b>.<br/>
          • Đang có trong túi: <b>${st.satThuTokens}</b> Sát Thủ Giản · Tổng đã diệt: <b>${st.me.satThu.totalCompleted}</b>.
        </div>
      </div>
      <div class="act-card">
        <div class="act-title"><span>Mục tiêu hiện tại</span></div>
        ${boss
          ? `<div class="act-muted">Truy sát: <b>${boss.name}</b> tại <b>${mapName}</b> (hệ ${boss.element.toUpperCase()}).</div>`
          : `<div class="act-muted">Chưa nhận lệnh truy sát nào.</div>`}
        <div class="act-row" id="act-st-btns"></div>
      </div>`;
    const row = $('act-st-btns');
    row.append(
      this.btn('Nhận nhiệm vụ', () => this.send({ op: 'satthuAccept' }), !!boss || st.me.satThu.completedToday >= SATTHU_MAX_PER_DAY),
      this.btn('Di chuyển tới Boss', () => { dialogs.close(ID); this.send({ op: 'satthuTeleport' }); }, !boss),
      this.btn('Hủy nhiệm vụ', () => this.send({ op: 'satthuCancel' }), !boss, 'danger'),
    );
  }

  private renderDaTau(body: HTMLElement, st: ActivityStateMsg): void {
    const dt = st.me.daTau;
    const q = dt.active;
    const playerMoney = inventory.get().money ?? 0;
    const view = getDaTauViewState(dt, st.shxtPieces, playerMoney);
    const shxtIcon = assetUrl('items/taskobj400.webp');

    let questBodyHtml = '';
    if (!q || !view.progress) {
      const reachedDailyCap = dt.completedToday >= DATAU_MAX_PER_DAY;
      questBodyHtml = `
        <div class="act-dt-empty">
          <div class="act-dt-quest-title">Hiện chưa nhận nhiệm vụ Dã Tẩu nào</div>
          <div class="act-dt-quest-desc">
            ${reachedDailyCap
              ? `Hôm nay bạn đã hoàn thành đủ ${DATAU_MAX_PER_DAY}/${DATAU_MAX_PER_DAY} nhiệm vụ Dã Tẩu. Hãy quay lại vào ngày mai!`
              : 'Nhận nhiệm vụ mới để tích lũy chuỗi và chọn thưởng EXP, Ngân lượng, Mảnh Sơn Hà Xã Tắc hoặc Ngẫu nhiên.'}
          </div>
          <div class="act-row" id="act-dt-accept-row"></div>
        </div>`;
    } else {
      const prog = view.progress;
      const mapName = q.mapId ? (MAPS[q.mapId]?.name ?? `Map ${q.mapId}`) : '';
      const kindLabel = getDaTauQuestKindLabel(q.kind);
      const statusBadge = prog.completed
        ? '<span class="act-dt-status done">Đã hoàn thành tiến độ</span>'
        : '<span class="act-dt-status pending">Chưa hoàn thành</span>';

      questBodyHtml = `
        <div class="act-dt-quest-head">
          <span class="act-dt-kind">${kindLabel}</span>
          ${statusBadge}
        </div>
        <div class="act-dt-quest-title">${q.title}</div>
        <div class="act-dt-quest-desc">${q.desc}</div>
        ${mapName ? `<div class="act-dt-meta">Khu vực: <b>${mapName}</b></div>` : ''}
        <div class="act-dt-progress">
          <div class="act-dt-progress-row">
            <span>Tiến độ nhiệm vụ</span>
            <b>${prog.current.toLocaleString('vi-VN')} / ${prog.target.toLocaleString('vi-VN')} ${prog.unit} (${prog.percent}%)</b>
          </div>
          <div class="act-dt-bar" role="progressbar" aria-valuenow="${prog.percent}" aria-valuemin="0" aria-valuemax="100">
            <div class="act-dt-bar-fill${prog.completed ? ' done' : ''}" style="width:${prog.percent}%"></div>
          </div>
          ${q.kind === 'money'
            ? `<div class="act-dt-meta">Ngân lượng hiện có: <b>${playerMoney.toLocaleString('vi-VN')} lượng</b></div>`
            : ''}
        </div>
        ${view.showRewards
          ? `
            <div class="act-dt-notice done">
              <b>Đã hoàn thành tiến độ!</b>
              <span>Chọn 1 phần thưởng bên dưới để trả nhiệm vụ (chuỗi tăng lên ${dt.streak + 1}).</span>
            </div>
            <div class="act-dt-reward-grid" id="act-dt-rewards"></div>`
          : `
            <div class="act-dt-notice pending">
              <b>Chưa hoàn thành tiến độ — chưa thể nhận thưởng</b>
              <span>Còn thiếu <b>${prog.remaining.toLocaleString('vi-VN')} ${prog.unit}</b>. Hoàn thành mục tiêu hoặc đổi / hủy nhiệm vụ bên dưới.</span>
            </div>
            <div class="act-dt-cancel-box">
              <div class="act-dt-cancel-head">Đổi / Hủy nhiệm vụ</div>
              <div class="act-dt-cancel-grid" id="act-dt-cancels"></div>
            </div>`}`;
    }

    body.innerHTML = `
      <div class="act-card act-dt-summary">
        <div class="act-title">
          <span>Nhiệm Vụ Dã Tẩu (Cấp ${DATAU_MIN_LEVEL}+)</span>
          <span class="act-badge">Chuỗi ${dt.streak} · ${dt.completedToday}/${DATAU_MAX_PER_DAY}</span>
        </div>
        <div class="act-dt-stats">
          <div class="act-dt-stat">
            <span class="k">Chuỗi liên tiếp</span>
            <strong class="v">${dt.streak}</strong>
          </div>
          <div class="act-dt-stat">
            <span class="k">Hôm nay</span>
            <strong class="v">${dt.completedToday}/${DATAU_MAX_PER_DAY}</strong>
          </div>
          <div class="act-dt-stat">
            <span class="k">Tổng tích lũy</span>
            <strong class="v">${dt.totalCompleted.toLocaleString('vi-VN')}</strong>
          </div>
          <div class="act-dt-stat">
            <span class="k">Mảnh SHXT</span>
            <strong class="v with-icon"><img src="${shxtIcon}" alt="Mảnh SHXT" />${st.shxtPieces.toLocaleString('vi-VN')}</strong>
          </div>
        </div>
      </div>
      <div class="act-card act-dt-quest-card">
        ${questBodyHtml}
      </div>
      <div class="act-card">
        <div class="act-title"><span>9 Mốc Thưởng Tích Lũy</span></div>
        <div class="act-list" id="act-dt-miles"></div>
      </div>`;

    if (!q || !view.progress) {
      const acceptRow = $('act-dt-accept-row');
      acceptRow.append(
        this.btn(
          'Nhận nhiệm vụ mới',
          () => this.send({ op: 'datauAccept' }),
          dt.completedToday >= DATAU_MAX_PER_DAY,
          'primary lg',
        ),
      );
    } else if (view.showRewards) {
      const rewardsGrid = $('act-dt-rewards');
      const choices: {
        choice: DaTauRewardChoice;
        icon: string;
        title: string;
        amount: string;
        sub: string;
        tone: string;
      }[] = [
        {
          choice: 'exp',
          icon: assetUrl('items/xiancaolu-sp.webp'),
          title: 'Kinh nghiệm (EXP)',
          amount: `+${q.rewardExp.toLocaleString('vi-VN')} EXP`,
          sub: 'Tăng kinh nghiệm nhân vật',
          tone: 'exp',
        },
        {
          choice: 'money',
          icon: assetUrl('ui/money.webp'),
          title: 'Ngân lượng',
          amount: `+${q.rewardMoney.toLocaleString('vi-VN')} lượng`,
          sub: 'Nhận bạc vào hành trang',
          tone: 'money',
        },
        {
          choice: 'item',
          icon: assetUrl('items/taskobj400.webp'),
          title: 'Mảnh Sơn Hà Xã Tắc',
          amount: '+3 ~ 6 Mảnh',
          sub: 'Dùng giữ chuỗi khi đổi NV',
          tone: 'item',
        },
        {
          choice: 'random',
          icon: assetUrl('items/taskobj126.webp'),
          title: 'Ngẫu nhiên',
          amount: 'EXP / Lượng / SHXT',
          sub: 'Chọn ngẫu nhiên 1 trong 3',
          tone: 'random',
        },
      ];

      for (const c of choices) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `act-dt-reward-card ${c.tone}`;
        card.dataset.rewardChoice = c.choice;
        card.innerHTML = `
          <span class="act-dt-reward-icon"><img src="${c.icon}" alt="${c.title}" /></span>
          <span class="act-dt-reward-body">
            <span class="act-dt-reward-title">${c.title}</span>
            <span class="act-dt-reward-amount">${c.amount}</span>
            <span class="act-dt-reward-sub">${c.sub}</span>
          </span>`;
        card.addEventListener('click', () => this.send({ op: 'datauComplete', rewardChoice: c.choice }));
        rewardsGrid.appendChild(card);
      }
    } else if (view.showCancelOptions) {
      const cancelsGrid = $('act-dt-cancels');

      const shxtBtn = document.createElement('button');
      shxtBtn.type = 'button';
      shxtBtn.className = 'act-dt-cancel-btn keep';
      shxtBtn.disabled = !view.canCancelShxt;
      shxtBtn.innerHTML = `
        <span class="act-dt-cancel-icon"><img src="${shxtIcon}" alt="Mảnh SHXT" /></span>
        <span class="act-dt-cancel-body">
          <span class="act-dt-cancel-title">Đổi / Hủy bằng ${DATAU_SHXT_CANCEL_COST} Mảnh SHXT</span>
          <span class="act-dt-cancel-sub">Giữ nguyên chuỗi ${dt.streak} · Đang có ${st.shxtPieces}/${DATAU_SHXT_CANCEL_COST} mảnh</span>
        </span>`;
      shxtBtn.addEventListener('click', () => this.send({ op: 'datauCancelShxt' }));

      const normalBtn = document.createElement('button');
      normalBtn.type = 'button';
      normalBtn.className = 'act-dt-cancel-btn danger';
      normalBtn.innerHTML = `
        <span class="act-dt-cancel-icon text" aria-hidden="true">✕</span>
        <span class="act-dt-cancel-body">
          <span class="act-dt-cancel-title">Hủy thường (mất chuỗi)</span>
          <span class="act-dt-cancel-sub">Không tốn mảnh SHXT · Chuỗi ${dt.streak} về 0</span>
        </span>`;
      normalBtn.addEventListener('click', () => this.send({ op: 'datauCancel' }));

      cancelsGrid.append(shxtBtn, normalBtn);
    }

    const miles = $('act-dt-miles');
    for (const m of DATAU_MILESTONES) {
      const claimed = dt.claimedMilestones.includes(m.count);
      const canClaim = !claimed && dt.totalCompleted >= m.count;
      const line = document.createElement('div');
      line.className = 'act-mile';
      line.innerHTML = `<span class="act-muted"><b>Mốc ${m.count}:</b> ${m.label}</span>`;
      line.appendChild(this.btn(claimed ? 'Đã nhận' : 'Nhận', () => this.send({ op: 'datauClaimMilestone', milestone: m.count }), !canClaim));
      miles.appendChild(line);
    }
  }

  private renderLucky(body: HTMLElement, st: ActivityStateMsg): void {
    const resSet = new Set(st.lucky.results);
    const myRound = st.me.luckyNumber.round;
    const canClaim = st.lucky.hasResult && myRound === st.lucky.round && st.me.luckyNumber.claimedRound !== st.lucky.round && st.me.luckyNumber.picks.length > 0;
    body.innerHTML = `
      <div class="act-card">
        <div class="act-title">
          <span>Con Số May Mắn — Kỳ #${st.lucky.round}</span>
          <span class="act-badge ${st.lucky.hasResult ? 'live' : ''}">${st.lucky.hasResult ? 'Đã có kết quả' : `Quay lúc ${st.lucky.scheduleText}`}</span>
        </div>
        <div class="act-muted">
          • Chọn 1–${LUCKY_MAX_PICKS} số (00–99). Phí: 1 Phú Quý Cẩm Hạp (có <b>${st.luckyItems}</b>) hoặc <b>${LUCKY_BET_MONEY.toLocaleString('vi-VN')} lượng</b>.<br/>
          • Bộ số bạn đã ghi (kỳ #${myRound || '-'}): <b>${st.me.luckyNumber.picks.length ? st.me.luckyNumber.picks.map(n => String(n).padStart(2, '0')).join(', ') : 'Chưa đặt'}</b>.<br/>
          • Kết quả kỳ #${st.lucky.round}: <b>${st.lucky.hasResult ? st.lucky.results.map(n => String(n).padStart(2, '0')).join(', ') : 'Chưa quay'}</b>
        </div>
        <div class="act-row" id="act-lk-btns"></div>
      </div>
      <div class="act-card">
        <div class="act-title"><span>Chọn số dự đoán (${this.luckyPicks.size}/${LUCKY_MAX_PICKS})</span></div>
        <div class="act-num-grid" id="act-lk-grid"></div>
      </div>`;

    const grid = $('act-lk-grid');
    for (let i = 0; i < 100; i++) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `act-num-cell${this.luckyPicks.has(i) ? ' sel' : ''}${resSet.has(i) ? ' hit' : ''}`;
      cell.textContent = String(i).padStart(2, '0');
      cell.addEventListener('click', () => {
        if (this.luckyPicks.has(i)) this.luckyPicks.delete(i);
        else if (this.luckyPicks.size < LUCKY_MAX_PICKS) this.luckyPicks.add(i);
        this.render();
      });
      grid.appendChild(cell);
    }

    const row = $('act-lk-btns');
    row.append(
      this.btn('Đặt số đã chọn', () => this.send({ op: 'luckyBet', numbers: [...this.luckyPicks] }), this.luckyPicks.size === 0),
      this.btn('Nhận thưởng', () => this.send({ op: 'luckyClaim' }), !canClaim),
    );
    if (st.devTools) {
      row.append(this.btn('Dev: Quay số ngay', () => this.send({ op: 'luckyDevDraw' }), false, 'dev'));
    }
  }

  private renderPld(body: HTMLElement, st: ActivityStateMsg): void {
    const phaseLabel = st.pld.phase === 'boarding'
      ? `Đang lên thuyền (${st.pld.remainSec}s)`
      : st.pld.phase === 'sailing'
        ? `Đang vượt sông (${st.pld.remainSec}s)`
        : 'Đang đóng';
    body.innerHTML = `
      <div class="act-card">
        <div class="act-title">
          <span>Phong Lăng Độ</span>
          <span class="act-badge ${st.pld.phase !== 'closed' ? 'live' : ''}">${phaseLabel}</span>
        </div>
        <div class="act-muted">
          • Lịch hàng ngày: ${st.pld.schedule.join(', ')}.<br/>
          • Đánh Thủy Tặc (1.400 EXP) & Boss Thủy Tặc Đầu Lĩnh (150.000 EXP + 5 Mảnh SHXT).<br/>
          • Đã đi hôm nay: <b>${st.me.phongLangDo.runsToday}</b> · Boss đã hạ: <b>${st.me.phongLangDo.bossKills}</b> · Người trên thuyền: <b>${st.pld.playersOnBoats}</b>.
        </div>
        <div class="act-row" id="act-pld-btns"></div>
      </div>`;
    const row = $('act-pld-btns');
    row.append(
      this.btn('Tới bến Phong Lăng Độ', () => { dialogs.close(ID); this.send({ op: 'pldEnterDock' }); }),
      ...st.pld.boatMapIds.map((mId, idx) =>
        this.btn(`Lên Thuyền ${idx + 1} (${mId})`, () => { dialogs.close(ID); this.send({ op: 'pldBoard', boatIndex: idx }); }, st.pld.phase !== 'boarding'),
      ),
      this.btn('Rời thuyền về bến', () => { dialogs.close(ID); this.send({ op: 'pldLeave' }); }),
    );
    if (st.devTools) {
      row.append(this.btn('Dev: Mở chuyến ngay', () => this.send({ op: 'pldDevStart' }), false, 'dev'));
    }
  }

  private renderVuotAi(body: HTMLElement, st: ActivityStateMsg): void {
    const phaseLabel = st.vuotAi.inRoom
      ? `Đang trong ải ${st.vuotAi.wave}/${st.vuotAi.totalWaves} (${st.vuotAi.remainSec}s)`
      : st.vuotAi.phase === 'signup'
        ? `Đang báo danh (${st.vuotAi.remainSec}s)`
        : 'Chưa tới giờ';
    body.innerHTML = `
      <div class="act-card">
        <div class="act-title">
          <span>Vượt Ải — Thách Thức Thời Gian (Cấp ${VUOTAI_MIN_LEVEL}+)</span>
          <span class="act-badge ${st.vuotAi.phase !== 'closed' ? 'live' : ''}">${phaseLabel}</span>
        </div>
        <div class="act-muted">
          • Điều kiện: Cấp ${VUOTAI_MIN_LEVEL}+, <b>${VUOTAI_ENTRY_FEE.toLocaleString('vi-VN')} lượng</b> và <b>1 Sát Thủ Giản</b> (đang có ${st.satThuTokens}).<br/>
          • Lịch hàng ngày: ${st.vuotAi.schedule.join(', ')}.<br/>
          • Hôm nay: <b>${st.me.vuotAi.completedToday}/${VUOTAI_MAX_PER_DAY}</b> · Tổng hoàn thành: <b>${st.me.vuotAi.totalCleared}</b>${st.me.vuotAi.bestSec ? ` · Kỷ lục: <b>${st.me.vuotAi.bestSec}s</b>` : ''}.
          ${st.vuotAi.inRoom ? `<br/>• Quái còn lại đợt này: <b>${st.vuotAi.aliveMobs}</b>` : ''}
        </div>
        <div class="act-row" id="act-va-btns"></div>
      </div>`;
    const row = $('act-va-btns');
    row.append(
      this.btn('Vào Vượt Ải', () => { dialogs.close(ID); this.send({ op: 'vuotAiEnter' }); }, st.vuotAi.inRoom || st.me.vuotAi.completedToday >= VUOTAI_MAX_PER_DAY),
      this.btn('Rời ải về thành', () => { dialogs.close(ID); this.send({ op: 'vuotAiLeave' }); }, !st.vuotAi.inRoom, 'danger'),
    );
    if (st.devTools) {
      row.append(this.btn('Dev: Mở báo danh ngay', () => this.send({ op: 'vuotAiDevStart' }), false, 'dev'));
    }
  }

  private btn(label: string, onClick: () => void, disabled = false, extraClass = ''): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `act-btn${extraClass ? ` ${extraClass}` : ''}`;
    b.textContent = label;
    b.disabled = disabled;
    b.addEventListener('click', onClick);
    return b;
  }
}
