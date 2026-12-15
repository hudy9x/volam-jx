import {
  DATAU_MAX_PER_DAY,
  DATAU_MIN_LEVEL,
  DATAU_SHXT_CANCEL_COST,
  getDaTauMilestonesFor,
  ITEMS,
  LONGNGU_BRANCHES,
  LONGNGU_MIN_LEVEL,
  LONGNGU_STAGE_BY_ID,
  LUCKY_BET_MONEY,
  LUCKY_MAX_NUMBER,
  LUCKY_MIN_NUMBER,
  LUCKY_PICK_COUNT,
  LUCKY_REWARD_TIERS,
  MAPS,
  PLD_MIN_LEVEL,
  SATTHU_BY_ID,
  SATTHU_EXP,
  SATTHU_MAX_PER_DAY,
  SATTHU_MIN_LEVEL,
  VUOTAI_ENTRY_FEE,
  VUOTAI_MAX_PER_DAY,
  VUOTAI_MIN_LEVEL,
  drawLuckyNumbers,
  countDaTauItemInBag,
  getDaTauQuestKindLabel,
  getDaTauViewState,
  isPldBoatMap,
  nextLongNguStage,
  type ActivityStateMsg,
  type DaTauRewardChoice,
  type LuckySpinResult,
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
  { id: 'longngu', label: 'Long Ngũ (2x–6x)' },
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
  private luckySpinning = false;
  private luckySpinTimer: number | null = null;
  private luckySpinStartedAt = 0;
  private luckyPendingSpinId: number | null = null;
  private luckyDisplayNums: (number | null)[] = [null, null, null];
  private luckyRevealSpin: LuckySpinResult | null = null;
  private luckyResetTimer: number | null = null;

  constructor(parent: HTMLElement, private readonly ctx: HudContext) {
    mount(parent, HTML);
    dialogs.register(ID, {
      onOpen: () => {
        this.ctx.actions()?.activityAction({ op: 'sync' });
        this.render();
      },
      onClose: () => {
        this.stopLuckySpin();
        this.resetLuckyScreen();
      },
    });
    activityState.watch(() => {
      if (dialogs.isOpen(ID)) this.render();
    });
    inventory.watch(() => {
      if (dialogs.isOpen(ID) && (this.tab === 'datau' || this.tab === 'lucky')) this.render();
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
      btn.addEventListener('click', () => {
        if (this.tab === 'lucky' && t.id !== 'lucky') {
          this.stopLuckySpin();
          this.resetLuckyScreen();
        }
        this.tab = t.id;
        this.render();
      });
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
      case 'longngu': this.renderLongNgu(body, st); break;
      case 'lucky': this.renderLucky(body, st); break;
      case 'pld': this.renderPld(body, st); break;
      case 'vuotai': this.renderVuotAi(body, st); break;
    }
  }

  private renderLongNgu(body: HTMLElement, st: ActivityStateMsg): void {
    const ln = st.me.longNgu;
    const active = ln.active;
    const activeStage = active ? LONGNGU_STAGE_BY_ID[active.stageId] : undefined;
    const totalDone = ln.branches.chinh + ln.branches.trung + ln.branches.ta;
    const activeMap = activeStage ? (MAPS[activeStage.mapId]?.name ?? `Map ${activeStage.mapId}`) : '';

    body.innerHTML = `
      <div class="act-card">
        <div class="act-title">
          <span>Nhiệm Vụ Long Ngũ (Cấp ${LONGNGU_MIN_LEVEL}+)</span>
          <span class="act-badge">${totalDone}/15 chặng</span>
        </div>
        ${activeStage ? `
          <div class="act-muted">Đang làm: <b>${activeStage.title}</b> (${activeStage.branch.toUpperCase()})</div>
          <div class="act-muted">Mục tiêu: <b>${activeStage.bossName}</b> tại <b>${activeMap}</b> · Trạng thái: <b>${active?.killed ? 'Đã hạ — về gặp Long Ngũ để trả' : 'Chưa hạ (0/1)'}</b></div>
          <div class="act-row" id="act-ln-active-actions"></div>
        ` : totalDone >= 15
          ? `<div class="act-muted"><b>Bạn đã hoàn thành toàn bộ nhiệm vụ Long Ngũ (15/15 chặng)!</b></div>`
          : `<div class="act-muted">Chưa nhận chặng nào. Chọn một trong 3 nhánh bên dưới để nhận tại NPC Long Ngũ.</div>`}
      </div>
      <div class="act-card">
        <div class="act-title"><span>Tiến độ 3 nhánh Hoàng Kim</span></div>
        <div class="act-list" id="act-ln-branches"></div>
      </div>`;

    if (activeStage && active) {
      const row = $('act-ln-active-actions');
      if (active.killed) {
        row.append(this.btn('Trả nhiệm vụ', () => this.send({ op: 'longnguComplete' }), false, 'primary'));
      } else {
        row.append(this.btn('Dịch chuyển tới Boss', () => this.send({ op: 'longnguTeleport' }), false, 'primary'));
      }
      row.append(this.btn('Hủy nhiệm vụ', () => this.send({ op: 'longnguCancel' }), false, 'danger'));
    }

    const list = $('act-ln-branches');
    for (const b of LONGNGU_BRANCHES) {
      const done = ln.branches[b.id] ?? 0;
      const next = nextLongNguStage(ln.branches, b.id);
      const rewardLabel = next
        ? (next.rewardItemId ? (ITEMS[next.rewardItemId]?.name ?? next.rewardItemId) : next.rewardRandomSuite ? '1 món Thiên Hoàng ngẫu nhiên' : `${next.rewardExp.toLocaleString('vi-VN')} EXP`)
        : 'Đã hoàn thành';
      const item = document.createElement('div');
      item.className = 'act-mile';
      item.innerHTML = `<span class="act-muted"><b>${b.name} (${done}/5${next ? '' : ' · Đã hoàn thành'})</b> · ${next ? `Kế tiếp (cấp ${next.reqLevel}+): ${next.title} — Thưởng: ${rewardLabel}` : `Đã hoàn thành toàn bộ tuyến này. (${b.desc})`}</span>`;
      item.appendChild(this.btn(next ? 'Nhận' : 'Đã hoàn thành', () => this.send({ op: 'longnguAccept', branch: b.id }), Boolean(active) || !next, 'primary'));
      list.appendChild(item);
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
    const inv = inventory.get();
    const playerMoney = inv.money ?? 0;
    const bagItemQty = q?.kind === 'item' ? countDaTauItemInBag(inv.bag, q.itemId) : undefined;
    const view = getDaTauViewState(dt, st.shxtPieces, playerMoney, bagItemQty);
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
              : 'Hãy về thành và đứng gần Bạch Bào Tẩu (Dã Tẩu) để nhận hoặc trả nhiệm vụ (hoặc bật Tự động Dã Tẩu trong Tự động đánh).'}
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
        <div class="act-title"><span>Mốc Thưởng Tích Lũy (50 / 70 / 100...)</span></div>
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
    for (const m of getDaTauMilestonesFor(dt.totalCompleted, dt.claimedMilestones)) {
      const claimed = dt.claimedMilestones.includes(m.count);
      const canClaim = !claimed && dt.totalCompleted >= m.count;
      const line = document.createElement('div');
      line.className = 'act-mile';
      line.innerHTML = `<span class="act-muted"><b>Mốc ${m.count}:</b> ${m.label}</span>`;
      line.appendChild(this.btn(claimed ? 'Đã nhận' : 'Nhận', () => this.send({ op: 'datauClaimMilestone', milestone: m.count }), !canClaim));
      miles.appendChild(line);
    }
  }

  private clearLuckyResetTimer(): void {
    if (this.luckyResetTimer !== null) {
      window.clearTimeout(this.luckyResetTimer);
      this.luckyResetTimer = null;
    }
  }

  private resetLuckyScreen(): void {
    this.clearLuckyResetTimer();
    this.luckyRevealSpin = null;
    this.luckyPicks.clear();
  }

  private stopLuckySpin(): void {
    if (this.luckySpinTimer !== null) {
      window.clearInterval(this.luckySpinTimer);
      this.luckySpinTimer = null;
    }
    this.luckySpinning = false;
    this.luckyPendingSpinId = null;
  }

  private startLuckySpin(currentTotalSpins: number): void {
    if (this.luckySpinning || this.luckyPicks.size !== LUCKY_PICK_COUNT) return;
    this.stopLuckySpin();
    this.clearLuckyResetTimer();
    this.luckyRevealSpin = null;
    this.luckySpinning = true;
    this.luckySpinStartedAt = Date.now();
    this.luckyPendingSpinId = currentTotalSpins;
    this.luckyDisplayNums = [
      Math.floor(Math.random() * 10),
      Math.floor(Math.random() * 10),
      Math.floor(Math.random() * 10),
    ];
    this.send({ op: 'luckySpin', numbers: [...this.luckyPicks] });
    this.luckySpinTimer = window.setInterval(() => {
      if (!dialogs.isOpen(ID) || this.tab !== 'lucky') {
        this.stopLuckySpin();
        this.resetLuckyScreen();
        return;
      }
      const cur = activityState.get()?.me.luckyNumber;
      const elapsed = Date.now() - this.luckySpinStartedAt;
      const gotNewResult = Boolean(
        cur?.lastSpin && this.luckyPendingSpinId !== null && cur.lastSpin.spinId > this.luckyPendingSpinId,
      );
      if ((gotNewResult && elapsed >= 650) || elapsed >= 2500) {
        this.stopLuckySpin();
        if (gotNewResult && cur?.lastSpin) {
          this.luckyRevealSpin = cur.lastSpin;
          this.luckyResetTimer = window.setTimeout(() => {
            this.resetLuckyScreen();
            if (dialogs.isOpen(ID) && this.tab === 'lucky') this.render();
          }, 2500);
        }
        this.render();
        return;
      }
      this.luckyDisplayNums = [
        Math.floor(Math.random() * 10),
        Math.floor(Math.random() * 10),
        Math.floor(Math.random() * 10),
      ];
      const cards = document.querySelectorAll<HTMLElement>('#act-lk-stage .act-lk-card-num');
      cards.forEach((el, idx) => {
        el.textContent = String(this.luckyDisplayNums[idx] ?? '?');
      });
    }, 75);
    this.render();
  }

  private renderLucky(body: HTMLElement, st: ActivityStateMsg): void {
    const lk = st.me.luckyNumber;
    const shown = this.luckyRevealSpin;
    const playerMoney = inventory.get().money ?? 0;
    const camHapIcon = assetUrl('items/taskobj126.webp');
    const moneyIcon = assetUrl('ui/money.webp');
    const picksArr = [...this.luckyPicks];
    const hasFee = st.luckyItems > 0 || playerMoney >= LUCKY_BET_MONEY;
    const feeText = st.luckyItems > 0 ? '1 Phú Quý Cẩm Hạp' : `${LUCKY_BET_MONEY.toLocaleString('vi-VN')} lượng`;

    const shownPickSet = new Set(shown?.picks ?? []);
    const stageCardsHtml = [0, 1, 2].map(idx => {
      if (this.luckySpinning) {
        const val = this.luckyDisplayNums[idx] ?? Math.floor(Math.random() * 10);
        return `
          <div class="act-lk-card spinning">
            <span class="act-lk-card-label">Số #${idx + 1}</span>
            <strong class="act-lk-card-num">${val}</strong>
            <span class="act-lk-card-tag">Đang quay...</span>
          </div>`;
      }
      if (shown && shown.results[idx] !== undefined) {
        const val = shown.results[idx];
        const isHit = shownPickSet.has(val);
        return `
          <div class="act-lk-card ${isHit ? 'hit' : 'miss'}">
            <span class="act-lk-card-label">Số #${idx + 1}</span>
            <strong class="act-lk-card-num">${val}</strong>
            <span class="act-lk-card-tag">${isHit ? 'TRÚNG!' : 'Không trùng'}</span>
          </div>`;
      }
      return `
        <div class="act-lk-card idle">
          <span class="act-lk-card-label">Số #${idx + 1}</span>
          <strong class="act-lk-card-num">?</strong>
          <span class="act-lk-card-tag">Chờ quay</span>
        </div>`;
    }).join('');

    let bannerHtml = '';
    if (this.luckySpinning) {
      bannerHtml = `<div class="act-lk-banner pending">Thần Tài đang quay thưởng bộ số [${picksArr.join(' - ')}]...</div>`;
    } else if (shown) {
      const rewardParts: string[] = [];
      if (shown.money > 0) rewardParts.push(`${shown.money.toLocaleString('vi-VN')} lượng`);
      if (shown.exp > 0) rewardParts.push(`${shown.exp.toLocaleString('vi-VN')} EXP`);
      if (shown.shxtPieces > 0) rewardParts.push(`${shown.shxtPieces} Mảnh SHXT`);
      const tier = LUCKY_REWARD_TIERS[Math.max(0, Math.min(3, shown.hits)) as 0 | 1 | 2 | 3];
      bannerHtml = shown.hits > 0
        ? `<div class="act-lk-banner win"><b>${tier.label} (${shown.hits}/3)!</b> Bạn chọn [${shown.picks.join(' - ')}] → Nhận <b>${rewardParts.join(' + ')}</b> · Tự làm mới sau giây lát...</div>`
        : `<div class="act-lk-banner lose">Bạn chọn [${shown.picks.join(' - ')}] — Trùng <b>0/3</b> số. Chúc bạn may mắn lượt sau! · Tự làm mới sau giây lát...</div>`;
    } else {
      bannerHtml = `<div class="act-lk-banner idle">Chọn <b>3 số (0–9)</b> bên dưới rồi bấm <b>Quay Số Ngay</b> để thử vận may!</div>`;
    }

    const slotHtml = [0, 1, 2].map(idx => {
      const v = picksArr[idx];
      return `<span class="act-lk-slot${v !== undefined ? ' filled' : ''}">${v !== undefined ? v : '?'}</span>`;
    }).join('');

    const tierCardsHtml = ([1, 2, 3] as const).map(h => {
      const t = LUCKY_REWARD_TIERS[h];
      const active = !this.luckySpinning && shown?.hits === h;
      return `
        <div class="act-lk-tier tier-${h}${active ? ' active' : ''}">
          <div class="act-lk-tier-head">
            <span class="act-lk-tier-badge">Đúng ${h} số</span>
            ${active ? '<span class="act-lk-tier-win">Vừa trúng!</span>' : ''}
          </div>
          <div class="act-lk-tier-title">${h === 1 ? 'Quà Khởi Lộc' : h === 2 ? 'Quà Đại Cát' : 'Độc Đắc Thần Tài'}</div>
          <div class="act-lk-tier-rewards">
            <span>+${t.money.toLocaleString('vi-VN')} lượng</span>
            <span>+${t.exp.toLocaleString('vi-VN')} EXP</span>
            ${t.shxtPieces > 0 ? `<span class="shxt">+${t.shxtPieces} Mảnh SHXT</span>` : ''}
          </div>
        </div>`;
    }).join('');

    body.innerHTML = `
      <div class="act-card act-lk-header">
        <div class="act-title">
          <span>Quay Số Thần Tài (0–9)</span>
          <span class="act-badge">Hôm nay: ${lk.spinsToday} lượt · Trúng: ${lk.totalWins}</span>
        </div>
        <div class="act-lk-stats">
          <div class="act-dt-stat">
            <span class="k">Phú Quý Cẩm Hạp</span>
            <strong class="v with-icon"><img src="${camHapIcon}" alt="Phú Quý Cẩm Hạp" />${st.luckyItems.toLocaleString('vi-VN')}</strong>
          </div>
          <div class="act-dt-stat">
            <span class="k">Ngân lượng hiện có</span>
            <strong class="v with-icon"><img src="${moneyIcon}" alt="Ngân lượng" />${playerMoney.toLocaleString('vi-VN')}</strong>
          </div>
        </div>
      </div>
      <div class="act-card act-lk-stage-card">
        <div class="act-lk-stage" id="act-lk-stage">${stageCardsHtml}</div>
        ${bannerHtml}
      </div>
      <div class="act-card act-lk-pick-card">
        <div class="act-title">
          <span>Chọn ${LUCKY_PICK_COUNT} số may mắn (${this.luckyPicks.size}/${LUCKY_PICK_COUNT})</span>
          <span class="act-lk-slots">${slotHtml}</span>
        </div>
        <div class="act-lk-picker" id="act-lk-picker"></div>
        <div class="act-lk-actions" id="act-lk-btns"></div>
      </div>
      <div class="act-card">
        <div class="act-title"><span>3 Bậc Quà Thưởng (Đúng càng nhiều quà càng lớn)</span></div>
        <div class="act-lk-tiers">${tierCardsHtml}</div>
      </div>`;

    const picker = $('act-lk-picker');
    for (let i = LUCKY_MIN_NUMBER; i <= LUCKY_MAX_NUMBER; i++) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `act-lk-num${this.luckyPicks.has(i) ? ' sel' : ''}`;
      cell.textContent = String(i);
      cell.disabled = this.luckySpinning;
      cell.addEventListener('click', () => {
        if (this.luckyRevealSpin) {
          this.clearLuckyResetTimer();
          this.luckyRevealSpin = null;
          this.luckyPicks.clear();
        }
        if (this.luckyPicks.has(i)) this.luckyPicks.delete(i);
        else if (this.luckyPicks.size < LUCKY_PICK_COUNT) this.luckyPicks.add(i);
        this.render();
      });
      picker.appendChild(cell);
    }

    const row = $('act-lk-btns');
    const canSpin = !this.luckySpinning && this.luckyPicks.size === LUCKY_PICK_COUNT && hasFee;
    const spinLabel = this.luckySpinning
      ? 'Đang quay...'
      : `Quay Số Ngay (${feeText})`;
    row.append(
      this.btn(spinLabel, () => this.startLuckySpin(lk.totalSpins), !canSpin, 'primary lg act-lk-spin-btn'),
      this.btn('Chọn ngẫu nhiên', () => {
        this.clearLuckyResetTimer();
        this.luckyRevealSpin = null;
        this.luckyPicks = new Set(drawLuckyNumbers());
        this.render();
      }, this.luckySpinning),
      this.btn('Xóa chọn', () => {
        this.clearLuckyResetTimer();
        this.luckyRevealSpin = null;
        this.luckyPicks.clear();
        this.render();
      }, this.luckySpinning || (this.luckyPicks.size === 0 && !shown), 'danger'),
    );
  }

  private renderPld(body: HTMLElement, st: ActivityStateMsg): void {
    const phaseLabel = st.pld.phase === 'boarding'
      ? `Đang lên thuyền (${st.pld.remainSec}s)`
      : st.pld.phase === 'sailing'
        ? `Đang vượt sông (${st.pld.remainSec}s)`
        : st.pld.phase === 'arriving'
          ? `Đang cập bến bờ Bắc (${st.pld.remainSec}s)`
          : 'Đang đóng';
    body.innerHTML = `
      <div class="act-card">
        <div class="act-title">
          <span>Phong Lăng Độ</span>
          <span class="act-badge ${st.pld.phase !== 'closed' ? 'live' : ''}">${phaseLabel}</span>
        </div>
        <div class="act-muted">
          • Yêu cầu: cấp <b>${PLD_MIN_LEVEL}+</b> · Lịch hàng ngày: ${st.pld.schedule.join(', ')}.<br/>
          • Đánh Thủy Tặc (1.400 EXP) &amp; 2 Boss Thủy Tặc Đầu Lĩnh (150.000 EXP + 5 Mảnh SHXT).<br/>
          • Đã đi hôm nay: <b>${st.me.phongLangDo.runsToday}</b> · Boss đã hạ: <b>${st.me.phongLangDo.bossKills}</b> · Người trên thuyền: <b>${st.pld.playersOnBoats}</b>.
        </div>
        <div class="act-row" id="act-pld-btns"></div>
      </div>`;
    const row = $('act-pld-btns');
    const onBoat = isPldBoatMap(this.ctx.meta?.()?.id ?? 0);
    row.append(
      this.btn('Tới bến Phong Lăng Độ', () => { dialogs.close(ID); this.send({ op: 'pldEnterDock' }); }, onBoat),
      ...st.pld.boatMapIds.map((mId, idx) =>
        this.btn(`Lên Thuyền ${idx + 1} (${mId})`, () => { dialogs.close(ID); this.send({ op: 'pldBoard', boatIndex: idx }); }, onBoat || st.pld.phase !== 'boarding'),
      ),
      this.btn('Rời thuyền về bến', () => { dialogs.close(ID); this.send({ op: 'pldLeave' }); }, !onBoat || st.pld.phase === 'sailing' || st.pld.phase === 'arriving'),
    );
    if (st.devTools) {
      row.append(this.btn('Dev: Mở chuyến ngay', () => this.send({ op: 'pldDevStart' }), false, 'dev'));
      if (st.pld.phase === 'boarding') {
        row.append(this.btn('Dev: Rời bến ngay', () => this.send({ op: 'pldDevSail' }), false, 'dev'));
      }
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
