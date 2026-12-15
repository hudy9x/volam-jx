import {
  MAPS,
  TK_BATTLE_MAP_ID,
  TK_CAMP_NAMES,
  TK_DEFAULT_SETTINGS,
  TK_MODE_NAMES,
  TK_SETTINGS_LIMITS,
  TK_SIGNUP_MAP_ID,
  TK_TIERS,
  TK_TIER_NAMES,
  isTkBattleMap,
  isTkTier,
  normalizeTkSettings,
  tkBattleMapOptions,
  tkTierLevelLabel,
  tkTitleOf,
  type TkActionMsg,
  type TkCamp,
  type TkStateMsg,
  type TkTier,
} from '@vltk/shared';
import { assetUrl } from '../../art/assets';
import { tkState } from '../../state/tongkim';
import { mount } from '../kit/dom';
import './tongkim.css';

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function phaseLabel(phase: TkStateMsg['phase']): string {
  switch (phase) {
    case 'signup': return 'Đang báo danh';
    case 'fighting': return 'Đang giao chiến';
    case 'ended': return 'Kết thúc';
    default: return 'Chưa mở trận';
  }
}

function drawIconSvg(): string {
  return `<svg class="tk-result-svg tk-svg-draw" viewBox="0 0 96 96" aria-hidden="true">
    <circle cx="48" cy="48" r="44" fill="rgba(170, 196, 224, 0.15)" stroke="#b7cbe0" stroke-width="3"/>
    <path d="M28 68 L66 30 M66 30 L56 30 M66 30 L66 40" stroke="#e4eef8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M68 68 L30 30 M30 30 L40 30 M30 30 L30 40" stroke="#e4eef8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

/**
 * Dialog thông tin Chiến trường Tống Kim (trong suốt, bật/tắt bằng phím ` hoặc nút chạm)
 * + Bảng xếp hạng Top 10 + Dialog kết thúc trận đấu thắng/thua (dùng chung Web / Desktop / Mobile).
 */
export class TongKimHud {
  private readonly topBar: HTMLElement;
  private readonly toggleBtn: HTMLButtonElement;
  private readonly tongHpBox: HTMLElement;
  private readonly tongHpFill: HTMLElement;
  private readonly tongHpPct: HTMLElement;
  private readonly kimHpBox: HTMLElement;
  private readonly kimHpFill: HTMLElement;
  private readonly kimHpPct: HTMLElement;
  private readonly boardModal: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly summarySlot: HTMLElement;
  private readonly actionsSlot: HTMLElement;
  private readonly rankSlot: HTMLElement;
  private readonly configModal: HTMLElement;
  private readonly cfgDurationInput: HTMLInputElement;
  private readonly cfgMarshalInput: HTMLInputElement;
  private readonly cfgBossDmgInput: HTMLInputElement;
  private readonly endModal: HTMLElement;
  private mapId = 0;
  private selectedBattleMapId = TK_BATTLE_MAP_ID;
  private selectedDevTier: TkTier | 'all' = 'all';
  private send: ((msg: TkActionMsg) => void) | null = null;
  private panelOpen = false;
  private lastTitleText = '';
  private lastSummaryHtml = '';
  private lastActionsHtml = '';
  private lastRankHtml = '';
  private unsub: () => void;
  private readonly onKeyDown: (e: KeyboardEvent) => void;

  constructor(parent: HTMLElement) {
    this.topBar = mount(parent, `
      <div id="tk-top-bar" class="hidden">
        <div class="tk-siege-hp tk-siege-hp-tong hidden">
          <span class="tk-siege-tag">Tống</span>
          <span class="tk-siege-track"><i class="tk-siege-fill"></i></span>
          <span class="tk-siege-pct">100.0%</span>
        </div>
        <button type="button" id="tk-toggle" title="Bật/tắt bảng Tống Kim (phím \`)">Tống Kim (\`)</button>
        <div class="tk-siege-hp tk-siege-hp-kim hidden">
          <span class="tk-siege-pct">100.0%</span>
          <span class="tk-siege-track"><i class="tk-siege-fill"></i></span>
          <span class="tk-siege-tag">Kim</span>
        </div>
      </div>
    `);
    this.toggleBtn = this.topBar.querySelector('#tk-toggle') as HTMLButtonElement;
    this.tongHpBox = this.topBar.querySelector('.tk-siege-hp-tong') as HTMLElement;
    this.tongHpFill = this.tongHpBox.querySelector('.tk-siege-fill') as HTMLElement;
    this.tongHpPct = this.tongHpBox.querySelector('.tk-siege-pct') as HTMLElement;
    this.kimHpBox = this.topBar.querySelector('.tk-siege-hp-kim') as HTMLElement;
    this.kimHpFill = this.kimHpBox.querySelector('.tk-siege-fill') as HTMLElement;
    this.kimHpPct = this.kimHpBox.querySelector('.tk-siege-pct') as HTMLElement;
    this.boardModal = mount(parent, `
      <div id="tk-board" class="hidden">
        <div class="dlg tk-board-box">
          <div class="dlg-head">
            <span class="coin"></span>
            <h3 class="dlg-title">Tống Kim</h3>
            <span class="coin"></span>
            <button type="button" class="dlg-x" data-tk-close="1" title="Đóng (phím \`)"></button>
          </div>
          <div class="dlg-body">
            <div class="tk-board-summary">
              <div class="tk-summary-slot"></div>
              <div class="tk-actions-slot"></div>
            </div>
            <div class="tk-rank-slot"></div>
          </div>
        </div>
      </div>
    `);
    this.titleEl = this.boardModal.querySelector('.dlg-title') as HTMLElement;
    this.summarySlot = this.boardModal.querySelector('.tk-summary-slot') as HTMLElement;
    this.actionsSlot = this.boardModal.querySelector('.tk-actions-slot') as HTMLElement;
    this.rankSlot = this.boardModal.querySelector('.tk-rank-slot') as HTMLElement;

    const minMin = Math.ceil(TK_SETTINGS_LIMITS.minDurationSec / 60);
    const maxMin = Math.floor(TK_SETTINGS_LIMITS.maxDurationSec / 60);
    const minMarshalMin = Math.max(1, Math.ceil(TK_SETTINGS_LIMITS.minMarshalDelaySec / 60));
    const maxMarshalMin = Math.floor(TK_SETTINGS_LIMITS.maxMarshalDelaySec / 60);
    this.configModal = mount(parent, `
      <div id="tk-config" class="hidden">
        <div class="dlg tk-config-dlg" role="dialog" aria-modal="true" aria-labelledby="tk-cfg-title">
          <div class="dlg-head">
            <span class="coin"></span>
            <h3 class="dlg-title" id="tk-cfg-title">Cài đặt Tống Kim</h3>
            <span class="coin"></span>
            <button type="button" class="dlg-x" data-tk-cfg-close="1" title="Đóng (Esc)"></button>
          </div>
          <div class="dlg-body">
            <div class="tk-cfg-form">
              <label class="tk-cfg-field" for="tk-cfg-duration">
                <span>Thời gian trận đấu (phút)</span>
                <input id="tk-cfg-duration" type="number" min="${minMin}" max="${maxMin}" step="1" value="${Math.round(TK_DEFAULT_SETTINGS.durationSec / 60)}">
                <span class="tk-cfg-hint">Giới hạn ${minMin}–${maxMin} phút (lưu vào database).</span>
              </label>
              <label class="tk-cfg-field" for="tk-cfg-marshal-delay">
                <span>Nguyên Soái xuất hiện tại phút:</span>
                <input id="tk-cfg-marshal-delay" type="number" min="${minMarshalMin}" max="${maxMarshalMin}" step="1" value="${Math.max(1, Math.round(TK_DEFAULT_SETTINGS.marshalDelaySec / 60))}">
                <span class="tk-cfg-hint">Giới hạn ${minMarshalMin}–${maxMarshalMin} phút sau khi khai chiến.</span>
              </label>
              <label class="tk-cfg-field" for="tk-cfg-boss-dmg">
                <span>Sát thương Boss 2 phe (%)</span>
                <input id="tk-cfg-boss-dmg" type="number" min="${TK_SETTINGS_LIMITS.minBossDamagePercent}" max="${TK_SETTINGS_LIMITS.maxBossDamagePercent}" step="10" value="${TK_DEFAULT_SETTINGS.bossDamagePercent}">
                <span class="tk-cfg-hint">Áp dụng cho Nguyên Soái, Đại Tướng &amp; Trụ (${TK_SETTINGS_LIMITS.minBossDamagePercent}%–${TK_SETTINGS_LIMITS.maxBossDamagePercent}%).</span>
              </label>
            </div>
            <div class="tk-cfg-foot">
              <button type="button" class="btn2" data-tk-cfg-close="1">Hủy</button>
              <button type="button" class="btn sm" data-tk-cfg-save="1">Lưu cài đặt</button>
            </div>
          </div>
        </div>
      </div>
    `);
    this.cfgDurationInput = this.configModal.querySelector('#tk-cfg-duration') as HTMLInputElement;
    this.cfgMarshalInput = this.configModal.querySelector('#tk-cfg-marshal-delay') as HTMLInputElement;
    this.cfgBossDmgInput = this.configModal.querySelector('#tk-cfg-boss-dmg') as HTMLInputElement;
    this.endModal = mount(parent, '<div id="tk-end" class="hidden"></div>');

    this.configModal.addEventListener('click', e => {
      const target = e.target as HTMLElement | null;
      if (target === this.configModal || target?.closest('[data-tk-cfg-close]')) {
        this.closeConfigDialog();
        return;
      }
      if (target?.closest('[data-tk-cfg-save]')) {
        this.saveConfigDialog();
      }
    });

    this.toggleBtn.addEventListener('click', () => {
      this.panelOpen = !this.panelOpen;
      this.render();
    });
    this.boardModal.addEventListener('click', e => {
      const target = e.target as HTMLElement | null;
      if (target === this.boardModal || target?.closest('[data-tk-close]')) {
        this.panelOpen = false;
        this.render();
        return;
      }
      this.onClick(e);
    });
    this.endModal.addEventListener('click', e => {
      const btn = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-tk-end-close]');
      if (btn && this.send) {
        this.endModal.classList.add('hidden');
        this.send({ op: 'leave' });
      }
    });

    this.onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !this.configModal.classList.contains('hidden')) {
        e.preventDefault();
        this.closeConfigDialog();
        return;
      }
      if (e.code !== 'Backquote' && e.key !== '`') return;
      if (this.mapId !== TK_SIGNUP_MAP_ID && !isTkBattleMap(this.mapId) && this.mapId !== tkState.get()?.battleMapId) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      e.preventDefault();
      this.panelOpen = !this.panelOpen;
      this.render();
    };
    window.addEventListener('keydown', this.onKeyDown);
    this.unsub = tkState.watch(() => this.render(), false);
  }

  bind(mapId: number, send: (msg: TkActionMsg) => void): void {
    this.mapId = mapId;
    this.send = send;
    // Mặc định luôn thu gọn khi vào map báo danh (323) hoặc chiến trường; nhấn phím ` hoặc nút Tống Kim để mở.
    this.panelOpen = false;
    this.lastTitleText = '';
    this.lastSummaryHtml = '';
    this.lastActionsHtml = '';
    this.lastRankHtml = '';
    this.boardModal.classList.add('hidden');
    this.configModal.classList.add('hidden');
    this.endModal.classList.add('hidden');
    this.render();
  }

  hide(): void {
    this.mapId = 0;
    this.topBar.classList.add('hidden');
    this.boardModal.classList.add('hidden');
    this.configModal.classList.add('hidden');
    this.endModal.classList.add('hidden');
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    this.unsub();
    this.toggleBtn.remove();
    this.boardModal.remove();
    this.configModal.remove();
    this.endModal.remove();
  }

  private openConfigDialog(): void {
    const cfg = normalizeTkSettings(tkState.get()?.config ?? TK_DEFAULT_SETTINGS);
    this.cfgDurationInput.value = String(Math.max(1, Math.round(cfg.durationSec / 60)));
    this.cfgMarshalInput.value = String(Math.max(1, Math.round(cfg.marshalDelaySec / 60)));
    this.cfgBossDmgInput.value = String(cfg.bossDamagePercent);
    this.configModal.classList.remove('hidden');
  }

  private closeConfigDialog(): void {
    this.configModal.classList.add('hidden');
  }

  private saveConfigDialog(): void {
    if (!this.send) return;
    const minMin = Math.ceil(TK_SETTINGS_LIMITS.minDurationSec / 60);
    const maxMin = Math.floor(TK_SETTINGS_LIMITS.maxDurationSec / 60);
    const durMinRaw = Number(this.cfgDurationInput.value);
    const durMin = Number.isFinite(durMinRaw)
      ? Math.max(minMin, Math.min(maxMin, Math.round(durMinRaw)))
      : Math.round(TK_DEFAULT_SETTINGS.durationSec / 60);
    const minMarshalMin = Math.max(1, Math.ceil(TK_SETTINGS_LIMITS.minMarshalDelaySec / 60));
    const maxMarshalMin = Math.floor(TK_SETTINGS_LIMITS.maxMarshalDelaySec / 60);
    const marshalMinRaw = Number(this.cfgMarshalInput.value);
    const marshalMin = Number.isFinite(marshalMinRaw)
      ? Math.max(minMarshalMin, Math.min(maxMarshalMin, Math.round(marshalMinRaw)))
      : Math.max(1, Math.round(TK_DEFAULT_SETTINGS.marshalDelaySec / 60));
    const cfg = normalizeTkSettings({
      durationSec: durMin * 60,
      marshalDelaySec: marshalMin * 60,
      bossDamagePercent: Number(this.cfgBossDmgInput.value),
    });
    this.send({
      op: 'devConfig',
      durationSec: cfg.durationSec,
      marshalDelaySec: cfg.marshalDelaySec,
      bossDamagePercent: cfg.bossDamagePercent,
    });
    this.closeConfigDialog();
  }

  private onClick(e: Event): void {
    const tierBtn = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-tk-tier]');
    if (tierBtn) {
      const t = tierBtn.dataset.tkTier;
      if (t === 'all' || isTkTier(t)) {
        this.selectedDevTier = t;
        this.render();
      }
      return;
    }
    const mapBtn = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-tk-map]');
    if (mapBtn) {
      const id = Number(mapBtn.dataset.tkMap);
      if (Number.isInteger(id) && id > 0) {
        this.selectedBattleMapId = id;
        this.render();
      }
      return;
    }
    const btn = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-tk-act]');
    if (!btn || !this.send) return;
    const act = btn.dataset.tkAct;
    if (act === 'scout') this.send({ op: 'scout' });
    else if (act === 'exitGate') this.send({ op: 'exitGate' });
    else if (act === 'leave') this.send({ op: 'leave' });
    else if (act === 'openConfig') this.openConfigDialog();
    else if (act === 'devStart1') this.send({ op: 'devStart', tier: this.selectedDevTier, mode: 1, battleMapId: this.selectedBattleMapId, signupSec: 20 });
    else if (act === 'devStart2') this.send({ op: 'devStart', tier: this.selectedDevTier, mode: 2, battleMapId: this.selectedBattleMapId, signupSec: 20 });
    else if (act === 'devStart3') this.send({ op: 'devStart', tier: this.selectedDevTier, mode: 3, battleMapId: this.selectedBattleMapId, signupSec: 20 });
    else if (act === 'devStop') this.send({ op: 'devStop', tier: this.selectedDevTier });
    else if (act === 'devStealth') this.send({ op: 'devStealth' });
    else if (act === 'regTong') this.send({ op: 'register', camp: 'tong' });
    else if (act === 'regKim') this.send({ op: 'register', camp: 'kim' });
  }

  private render(): void {
    const st = tkState.get();
    const isBattle = this.mapId !== TK_SIGNUP_MAP_ID && (this.mapId === st?.battleMapId || isTkBattleMap(this.mapId));
    const activeMap = this.mapId === TK_SIGNUP_MAP_ID || isBattle;
    if (!activeMap || !st) {
      this.topBar.classList.add('hidden');
      this.boardModal.classList.add('hidden');
      this.configModal.classList.add('hidden');
      this.endModal.classList.add('hidden');
      return;
    }

    const me = st.me;
    const rankTitle = me?.camp && me.rank ? tkTitleOf(me.camp as TkCamp, me.rank) : '';

    const curTier = st.tier ?? 'cao';
    const curTierName = st.tierName || TK_TIER_NAMES[curTier];
    const curTierRange = tkTierLevelLabel(curTier);

    // Nút pill nhỏ luôn hiện ở giữa + 2 thanh tổng HP trụ 2 bên ở Mode 3
    this.topBar.classList.remove('hidden');
    this.toggleBtn.textContent = st.phase !== 'closed'
      ? `TK ${curTierName} (\`) · ${fmtTime(st.remainSec)}`
      : `TK ${curTierName} (\`)`;

    if (st.mode === 3 && st.phase === 'fighting' && st.towers?.length) {
      let tongHp = 0, tongMax = 0, kimHp = 0, kimMax = 0;
      for (const t of st.towers) {
        const hp = t.alive ? Math.max(0, t.hp) : 0;
        const max = Math.max(1, t.maxHp);
        if (t.camp === 'tong') { tongHp += hp; tongMax += max; }
        else { kimHp += hp; kimMax += max; }
      }
      const tongPct = tongMax > 0 ? Math.max(0, Math.min(100, (tongHp / tongMax) * 100)) : 0;
      const kimPct = kimMax > 0 ? Math.max(0, Math.min(100, (kimHp / kimMax) * 100)) : 0;
      this.tongHpBox.classList.remove('hidden');
      this.kimHpBox.classList.remove('hidden');
      this.tongHpFill.style.width = `${tongPct.toFixed(1)}%`;
      this.kimHpFill.style.width = `${kimPct.toFixed(1)}%`;
      this.tongHpPct.textContent = `${tongPct.toFixed(1)}%`;
      this.kimHpPct.textContent = `${kimPct.toFixed(1)}%`;
    } else {
      this.tongHpBox.classList.add('hidden');
      this.kimHpBox.classList.add('hidden');
    }

    if (!this.panelOpen) {
      this.boardModal.classList.add('hidden');
    } else {
      this.boardModal.classList.remove('hidden');

      const actions: string[] = [];
      if (isBattle && st.phase === 'fighting' && me?.inCamp) {
        actions.push(`<button type="button" class="btn sm" data-tk-act="scout">Ra tiền tuyến</button>`);
        actions.push(`<button type="button" class="btn2" data-tk-act="exitGate">${me.gateWaitSec > 0 ? `Cổng (${me.gateWaitSec}s)` : 'Qua cổng'}</button>`);
      }
      if (isBattle) {
        actions.push(`<button type="button" class="btn2 tk-btn-danger" data-tk-act="leave">Rời trận</button>`);
      }
      if (!isBattle && (st.phase === 'signup' || st.phase === 'fighting')) {
        actions.push(`<button type="button" class="btn sm" data-tk-act="regTong">Vào Tống</button>`);
        actions.push(`<button type="button" class="btn sm" data-tk-act="regKim">Vào Kim</button>`);
      }
      let tierListHtml = '';
      if ((!isBattle || st.devTools) && st.tiers?.length) {
        const items = st.tiers.map(t => {
          const active = t.tier === curTier ? ' is-mine' : '';
          const lvLabel = t.maxLevel >= 200 ? `${t.minLevel}+` : `${t.minLevel}–${t.maxLevel}`;
          const stText = t.phase === 'closed'
            ? 'Chưa mở'
            : `${phaseLabel(t.phase)} · ${fmtTime(t.remainSec)} · ${t.tongCount}v${t.kimCount}`;
          return `<div class="tk-tier-pill${active}"><b>${t.name} (${lvLabel})</b><span>${stText}</span></div>`;
        }).join('');
        tierListHtml = `<div class="tk-tier-list">${items}</div>`;
      }

      let devTierHtml = '';
      let mapPickerHtml = '';
      if (st.devTools) {
        const selectedSummary = this.selectedDevTier === 'all'
          ? (st.tiers ?? []).some(t => t.phase !== 'closed')
          : st.tiers?.find(t => t.tier === this.selectedDevTier)?.phase !== 'closed';
        const allClosedForTarget = this.selectedDevTier === 'all'
          ? (st.tiers ?? []).every(t => t.phase === 'closed')
          : st.tiers?.find(t => t.tier === this.selectedDevTier)?.phase === 'closed';
        const tierOpts: { id: TkTier | 'all'; label: string }[] = [
          { id: 'all', label: 'Cả 3 tầng' },
          ...TK_TIERS.map(t => ({ id: t, label: `${TK_TIER_NAMES[t]} (${tkTierLevelLabel(t)})` })),
        ];
        devTierHtml = `<div class="tk-tier-picker" role="group" aria-label="Chọn tầng Tống Kim">${tierOpts.map(o =>
          `<button type="button" class="tk-tier-btn${this.selectedDevTier === o.id ? ' selected' : ''}" data-tk-tier="${o.id}">${o.label}</button>`
        ).join('')}</div>`;
        if (allClosedForTarget || st.phase === 'closed') {
          const mapChoices = st.availableMaps?.length ? st.availableMaps : tkBattleMapOptions();
          if (mapChoices.length && !mapChoices.some(m => m.id === this.selectedBattleMapId)) {
            this.selectedBattleMapId = mapChoices.some(m => m.id === st.battleMapId) ? st.battleMapId : mapChoices[0].id;
          }
          if (mapChoices.length) {
            const cardsHtml = mapChoices.map(m => {
              const base = MAPS[m.id]?.assets ?? `assets/maps/${m.id}`;
              const thumb = assetUrl(`${base}/thumb.webp`);
              const mini = assetUrl(`${base}/minimap.webp`);
              const sel = m.id === this.selectedBattleMapId ? ' selected' : '';
              return `<button type="button" class="tk-map-card${sel}" data-tk-map="${m.id}" aria-pressed="${m.id === this.selectedBattleMapId}">
                <img src="${thumb}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${mini}'">
                <span class="tk-map-card-name"><b>${m.id}</b> · ${m.name}</span>
              </button>`;
            }).join('');
            mapPickerHtml = `<div class="tk-map-grid" role="group" aria-label="Chọn chiến trường Tống Kim">${cardsHtml}</div>`;
          }
          actions.push(`<button type="button" class="btn sm" data-tk-act="devStart1">Mở Nguyên Soái (Test)</button>`);
          actions.push(`<button type="button" class="btn sm" data-tk-act="devStart2">Mở Cừu Sát (Test)</button>`);
          actions.push(`<button type="button" class="btn sm" data-tk-act="devStart3">Mở Phá Trụ (Test)</button>`);
        }
        if (selectedSummary || st.phase !== 'closed') {
          actions.push(`<button type="button" class="btn2 tk-btn-danger" data-tk-act="devStop">${this.selectedDevTier === 'all' ? 'Đóng tất cả' : `Đóng ${TK_TIER_NAMES[this.selectedDevTier]}`}</button>`);
        }
        const stealthOn = !!me?.stealth;
        actions.push(`<button type="button" class="${stealthOn ? 'btn sm' : 'btn2'}" data-tk-act="devStealth" aria-pressed="${stealthOn}">${stealthOn ? 'Tàng hình: Đang bật' : 'Tàng hình: Tắt'}</button>`);
        actions.push(`<button type="button" class="btn2" data-tk-act="openConfig">Cài đặt</button>`);
      }

      const meRow = isBattle && me?.camp
        ? `<div class="tk-me">
            <span class="tk-camp-${me.camp}">${rankTitle || TK_CAMP_NAMES[me.camp as TkCamp]}</span>
            <span>Điểm: <b>${me.points.toLocaleString('vi-VN')}</b></span>
            <span>Hạ/Chết: <b>${me.kills}/${me.deaths}</b></span>
            <span>Liên trảm: <b>${me.streak}</b></span>
            ${me.inCamp && st.phase === 'fighting' ? `<span class="tk-camp-warn">Doanh trại: ${me.campRemainSec}s</span>` : ''}
          </div>`
        : me
          ? `<div class="tk-me"><span>Tích lũy hiện có: <b>${me.accum.toLocaleString('vi-VN')}</b> điểm</span>${st.phase === 'closed' && st.nextSchedule ? `<span>Lịch kế tiếp: ${st.nextSchedule}</span>` : ''}</div>`
          : '';

      let marshalRow = st.mode === 1 && st.marshalSpawned && st.phase === 'fighting'
        ? `<div class="tk-marshal">Nguyên Soái: <b class="tk-camp-tong">Tống ${st.tongMarshalAlive ? 'Còn' : 'Tử'}</b> · <b class="tk-camp-kim">Kim ${st.kimMarshalAlive ? 'Còn' : 'Tử'}</b></div>`
        : '';
      if (st.mode === 3 && st.phase === 'fighting' && st.towers?.length) {
        const tongAlive = st.towers.filter(t => t.camp === 'tong' && t.alive).length;
        const kimAlive = st.towers.filter(t => t.camp === 'kim' && t.alive).length;
        const tNex = st.towers.find(t => t.camp === 'tong' && t.tier === 'nexus');
        const kNex = st.towers.find(t => t.camp === 'kim' && t.tier === 'nexus');
        const tPct = tNex ? Math.ceil((tNex.hp / Math.max(1, tNex.maxHp)) * 100) : 0;
        const kPct = kNex ? Math.ceil((kNex.hp / Math.max(1, kNex.maxHp)) * 100) : 0;
        marshalRow = `<div class="tk-marshal">Trụ còn: <b class="tk-camp-tong">Tống ${tongAlive}/6 (${tPct}%)</b> · <b class="tk-camp-kim">Kim ${kimAlive}/6 (${kPct}%)</b></div>`;
      }

      const rows = st.top10.length
        ? st.top10.map(r => `
          <tr>
            <td>#${r.rankPos}</td>
            <td class="tk-camp-${r.camp}">${r.name}</td>
            <td>${tkTitleOf(r.camp, r.rank)}</td>
            <td><b>${r.points.toLocaleString('vi-VN')}</b></td>
            <td>${r.kills}/${r.deaths}</td>
            <td>${r.npcKills}</td>
            <td>${r.maxStreak}</td>
          </tr>`).join('')
        : '<tr><td colspan="7" class="tk-empty">Chưa có chiến công nào.</td></tr>';

      const boardSection = st.phase !== 'closed'
        ? `<div class="tk-board-rank">
            <div class="tk-board-subhead">Bảng xếp hạng Chiến trường Tống Kim #${st.matchId}</div>
            <table class="tk-table">
              <thead><tr><th>Hạng</th><th>Nhân vật</th><th>Quân hàm</th><th>Điểm</th><th>PK</th><th>NPC</th><th>Max LT</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>`
        : '';

      const titleText = st.phase === 'closed'
        ? `Tống Kim · ${curTierName} (${curTierRange}) · ${phaseLabel(st.phase)}`
        : `Tống Kim · ${curTierName} (${curTierRange}) · ${TK_MODE_NAMES[st.mode]} · ${phaseLabel(st.phase)} (${fmtTime(st.remainSec)})`;

      const summaryHtml = `
        ${tierListHtml}
        ${st.phase !== 'closed' ? `
        <div class="tk-scores">
          <span class="tk-camp-tong">Tống (${st.tongCount}): <b>${st.tongScore.toLocaleString('vi-VN')}</b></span>
          <span class="tk-vs">VS</span>
          <span class="tk-camp-kim">Kim (${st.kimCount}): <b>${st.kimScore.toLocaleString('vi-VN')}</b></span>
        </div>` : ''}
        ${marshalRow}
        ${meRow}
        ${devTierHtml}
        ${mapPickerHtml}
      `;
      const actionsHtml = actions.length ? `<div class="tk-actions">${actions.join('')}</div>` : '';

      if (titleText !== this.lastTitleText) {
        this.lastTitleText = titleText;
        this.titleEl.textContent = titleText;
      }
      if (summaryHtml !== this.lastSummaryHtml) {
        this.lastSummaryHtml = summaryHtml;
        this.summarySlot.innerHTML = summaryHtml;
      }
      if (actionsHtml !== this.lastActionsHtml) {
        this.lastActionsHtml = actionsHtml;
        this.actionsSlot.innerHTML = actionsHtml;
      }
      if (boardSection !== this.lastRankHtml) {
        this.lastRankHtml = boardSection;
        this.rankSlot.innerHTML = boardSection;
      }
    }

    this.renderEndDialog(st, isBattle);
  }

  private renderEndDialog(st: TkStateMsg, isBattle: boolean): void {
    if (!isBattle || st.phase !== 'ended') {
      this.endModal.classList.add('hidden');
      return;
    }
    this.endModal.classList.remove('hidden');
    const myCamp = st.me?.camp || '';
    const isDraw = st.winner === 'draw' || !st.winner;
    const isWin = !isDraw && !!myCamp && st.winner === myCamp;
    const winCamp = st.winner === 'tong' || st.winner === 'kim' ? st.winner : null;
    const winScore = winCamp === 'tong' ? st.tongScore : winCamp === 'kim' ? st.kimScore : Math.max(st.tongScore, st.kimScore);
    const headline = isDraw ? 'TRẬN ĐẤU HÒA' : isWin ? 'CHIẾN THẮNG!' : 'THẤT BẠI';
    const headCls = isDraw ? 'tk-res-draw' : isWin ? 'tk-res-win' : 'tk-res-lose';
    const icon = isDraw
      ? drawIconSvg()
      : `<img class="tk-end-badge" src="${isWin ? '/assets/ui/tk-win-badge.webp' : '/assets/ui/tk-lose-badge.webp'}" alt="${headline}">`;
    const myRankTitle = myCamp && st.me?.rank ? tkTitleOf(myCamp as TkCamp, st.me.rank) : '';

    this.endModal.innerHTML = `
      <div class="jade tk-end-box">
        <div class="tk-end-icon">${icon}</div>
        <div class="tk-end-title ${headCls}">${headline}</div>
        <div class="tk-end-reason">${st.winReason || 'Chiến trường Tống Kim đã kết thúc.'}</div>
        <div class="tk-end-winscore">
          ${winCamp
            ? `Phe thắng: <b class="tk-camp-${winCamp}">${TK_CAMP_NAMES[winCamp]}</b> — Điểm phe thắng: <b>${winScore.toLocaleString('vi-VN')}</b>`
            : `Điểm hai phe bằng nhau: <b>${winScore.toLocaleString('vi-VN')}</b>`}
        </div>
        <div class="tk-end-versus">
          <span class="tk-camp-tong">Đại Tống: <b>${st.tongScore.toLocaleString('vi-VN')}</b></span>
          <span>·</span>
          <span class="tk-camp-kim">Đại Kim: <b>${st.kimScore.toLocaleString('vi-VN')}</b></span>
        </div>
        ${st.me?.camp ? `
        <div class="tk-end-me">
          <span>${myRankTitle}</span>
          <span>Điểm cá nhân: <b>${st.me.points.toLocaleString('vi-VN')}</b></span>
          <span>PK: <b>${st.me.kills}/${st.me.deaths}</b></span>
          <span>Max Liên trảm: <b>${st.me.maxStreak}</b></span>
        </div>` : ''}
        <div class="tk-end-foot">
          <button type="button" class="btn coins" data-tk-end-close="1">Đóng (Về điểm báo danh)</button>
        </div>
      </div>
    `;
  }
}
