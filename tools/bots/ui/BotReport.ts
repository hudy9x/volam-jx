import {
  ELEMENT_NAMES, moneyText,
  type BotActivityKind, type BotInspectResult, type BotReportEntry,
} from '@vltk/shared';
import { SERVER_URL } from './config';
import type { BotCredentialTarget } from './BotCredentialModal';

const API = `${SERVER_URL}/api/dev/bots`;

const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const ACTIVITY_OPTIONS: [BotActivityKind | '', string][] = [
  ['', 'Tất cả hoạt động'],
  ['grind', 'Luyện công'],
  ['datau', 'Dã Tẩu'],
  ['satthu', 'Săn Boss Sát Thủ'],
  ['vuotai', 'Vượt Ải'],
  ['tongkim', 'Tống Kim'],
  ['pld', 'Phong Lăng Độ'],
  ['stall', 'Bày bán'],
  ['town', 'Trong thành / Thôn trấn'],
  ['dead', 'Trọng thương'],
];

const QUALITY_CLASS = ['q-white', 'q-blue', 'q-purple', 'q-gold', 'q-plat'];

export interface BotReportSource {
  getScenarios(): Record<string, string>;
  getAssignments(): Record<string, string>;
  onOpenCredential?(target: BotCredentialTarget, trigger?: HTMLElement | null): void;
}

/**
 * Cửa sổ Báo cáo Realtime tiến trình bot (cấp, EXP, bản đồ, tọa độ, hoạt động/nhiệm vụ)
 * và Xem đồ chi tiết (tải on-demand theo bot). Chỉ poll khi cửa sổ đang mở và tab đang hiển thị.
 */
export class BotReport {
  private reportModal: HTMLElement;
  private inspectModal: HTMLElement;
  private entries: BotReportEntry[] = [];
  private timer: number | null = null;
  private intervalMs = 2000;
  private paused = false;
  private inFlight = false;
  private scenarioFilter = '';
  private statusFilter: '' | 'online' | 'offline' = '';
  private activityFilter: BotActivityKind | '' = '';
  private searchText = '';
  private sortBy: 'level' | 'exp' | 'map' | 'name' = 'level';
  private inspectedUser = '';
  private lastReturnFocus: HTMLElement | null = null;

  constructor(private root: HTMLElement, private source: BotReportSource) {
    this.reportModal = document.createElement('div');
    this.reportModal.id = 'bp-report-modal';
    this.reportModal.className = 'bp-modal-backdrop bp-report-modal';
    this.reportModal.hidden = true;
    this.reportModal.innerHTML = `
      <section class="bp-modal-card bp-report-card" id="bot-report-dialog" role="dialog" aria-modal="true" aria-labelledby="br-title">
        <div class="bp-modal-head">
          <div>
            <h2 id="br-title">Báo cáo tiến trình Realtime</h2>
            <p id="br-updated" class="bp-note">Chưa tải dữ liệu.</p>
          </div>
          <div class="bp-row">
            <button type="button" id="br-pause">Tạm dừng</button>
            <button type="button" id="br-refresh-now" class="bp-main">Làm mới</button>
            <button type="button" id="br-close" class="bp-modal-x" title="Đóng (Esc)">✕ Đóng</button>
          </div>
        </div>
        <div id="br-summary" class="bp-report-summary"></div>
        <div class="bp-row bp-report-filters">
          <label class="bp-f"><span>Kịch bản</span><select id="br-scenario"></select></label>
          <label class="bp-f"><span>Trạng thái</span>
            <select id="br-status">
              <option value="">Tất cả</option>
              <option value="online">Đang Online</option>
              <option value="offline">Offline</option>
            </select>
          </label>
          <label class="bp-f"><span>Hoạt động</span>
            <select id="br-activity">${ACTIVITY_OPTIONS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
          </label>
          <label class="bp-f"><span>Sắp xếp</span>
            <select id="br-sort">
              <option value="level">Cấp cao → thấp</option>
              <option value="exp">% EXP cao → thấp</option>
              <option value="map">Theo bản đồ</option>
              <option value="name">Tên A → Z</option>
            </select>
          </label>
          <label class="bp-f"><span>Nhịp cập nhật</span>
            <select id="br-interval">
              <option value="2000">Mỗi 2 giây</option>
              <option value="5000">Mỗi 5 giây</option>
              <option value="0">Thủ công</option>
            </select>
          </label>
          <label class="bp-f bp-report-search"><span>Tìm nhanh</span><input id="br-search" placeholder="Tên bot, phái, bản đồ, nhiệm vụ…"></label>
        </div>
        <div class="bp-table bp-report-table">
          <table>
            <thead>
              <tr>
                <th>Nhân vật</th>
                <th>Hệ / Phái</th>
                <th>Cấp &amp; EXP</th>
                <th>Bản đồ &amp; Tọa độ</th>
                <th>Hoạt động / Nhiệm vụ</th>
                <th>Ngân lượng</th>
                <th>Trang bị</th>
              </tr>
            </thead>
            <tbody id="br-body"></tbody>
          </table>
        </div>
        <p id="br-foot" class="bp-note" role="status"></p>
      </section>
    `;

    this.inspectModal = document.createElement('div');
    this.inspectModal.id = 'bp-inspect-modal';
    this.inspectModal.className = 'bp-modal-backdrop bp-inspect-modal';
    this.inspectModal.hidden = true;
    this.inspectModal.innerHTML = `
      <section class="bp-modal-card bp-inspect-card" id="bot-inspect-dialog" role="dialog" aria-modal="true" aria-labelledby="bi-title">
        <div class="bp-modal-head">
          <div>
            <h2 id="bi-title">Trang bị &amp; Chi tiết nhân vật</h2>
            <p id="bi-sub" class="bp-note"></p>
          </div>
          <div class="bp-row">
            <button type="button" id="bi-refresh">Làm mới</button>
            <button type="button" id="bi-close" class="bp-modal-x" title="Đóng (Esc)">✕ Đóng</button>
          </div>
        </div>
        <div id="bi-body" class="bp-inspect-body"></div>
      </section>
    `;

    root.append(this.reportModal, this.inspectModal);
    this.wireEvents();
  }

  private $<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.root.querySelector(`#${id}`) as T;
  }

  private wireEvents(): void {
    this.$('br-close').addEventListener('click', () => this.close());
    this.reportModal.addEventListener('click', e => { if (e.target === this.reportModal) this.close(); });
    this.$('bi-close').addEventListener('click', () => this.closeInspect());
    this.inspectModal.addEventListener('click', e => { if (e.target === this.inspectModal) this.closeInspect(); });
    this.$('bi-refresh').addEventListener('click', () => { if (this.inspectedUser) void this.loadInspect(this.inspectedUser); });

    this.$('br-pause').addEventListener('click', () => {
      this.paused = !this.paused;
      this.$('br-pause').textContent = this.paused ? 'Tiếp tục' : 'Tạm dừng';
      this.syncTimer();
    });
    this.$('br-refresh-now').addEventListener('click', () => void this.fetchReport());

    this.$<HTMLSelectElement>('br-scenario').addEventListener('change', e => {
      this.scenarioFilter = (e.target as HTMLSelectElement).value;
      void this.fetchReport();
    });
    this.$<HTMLSelectElement>('br-status').addEventListener('change', e => {
      this.statusFilter = (e.target as HTMLSelectElement).value as '' | 'online' | 'offline';
      this.render();
    });
    this.$<HTMLSelectElement>('br-activity').addEventListener('change', e => {
      this.activityFilter = (e.target as HTMLSelectElement).value as BotActivityKind | '';
      this.render();
    });
    this.$<HTMLSelectElement>('br-sort').addEventListener('change', e => {
      this.sortBy = (e.target as HTMLSelectElement).value as 'level' | 'exp' | 'map' | 'name';
      this.render();
    });
    this.$<HTMLSelectElement>('br-interval').addEventListener('change', e => {
      this.intervalMs = Number((e.target as HTMLSelectElement).value) || 0;
      this.syncTimer();
    });
    this.$<HTMLInputElement>('br-search').addEventListener('input', e => {
      this.searchText = (e.target as HTMLInputElement).value.trim().toLowerCase();
      this.render();
    });

    document.addEventListener('visibilitychange', () => {
      if (!this.isOpen()) return;
      this.syncTimer();
      if (!document.hidden && !this.paused) void this.fetchReport();
    });

    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (!this.inspectModal.hidden) { e.preventDefault(); this.closeInspect(); return; }
      if (!this.reportModal.hidden) { e.preventDefault(); this.close(); }
    });
  }

  isOpen(): boolean {
    return !this.reportModal.hidden;
  }

  open(scenario = '', trigger?: HTMLElement | null): void {
    this.lastReturnFocus = trigger ?? (document.activeElement as HTMLElement | null);
    this.scenarioFilter = scenario;
    this.paused = false;
    this.$('br-pause').textContent = 'Tạm dừng';
    this.refreshScenarioSelect();
    this.reportModal.hidden = false;
    void this.fetchReport();
    this.syncTimer();
    this.$('br-search').focus();
  }

  close(): void {
    this.closeInspect();
    this.reportModal.hidden = true;
    this.stopTimer();
    this.lastReturnFocus?.focus();
    this.lastReturnFocus = null;
  }

  private closeInspect(): void {
    this.inspectModal.hidden = true;
    this.inspectedUser = '';
  }

  private refreshScenarioSelect(): void {
    const sel = this.$<HTMLSelectElement>('br-scenario');
    const scenarios = this.source.getScenarios();
    const assignments = this.source.getAssignments();
    const counts = new Map<string, number>();
    for (const sc of Object.values(assignments)) counts.set(sc, (counts.get(sc) ?? 0) + 1);
    sel.innerHTML = `<option value="">Tất cả bot đã tạo</option>` + Object.entries(scenarios)
      .map(([id, title]) => `<option value="${esc(id)}">${esc(title)} (${counts.get(id) ?? 0})</option>`)
      .join('');
    sel.value = this.scenarioFilter;
  }

  private syncTimer(): void {
    this.stopTimer();
    if (!this.isOpen() || this.paused || this.intervalMs <= 0 || document.hidden) return;
    this.timer = window.setInterval(() => {
      if (!this.isOpen() || this.paused || document.hidden) return;
      void this.fetchReport();
    }, this.intervalMs);
  }

  private stopTimer(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async fetchReport(): Promise<void> {
    if (this.inFlight) return;
    this.inFlight = true;
    try {
      const assignments = this.source.getAssignments();
      const usernames = this.scenarioFilter
        ? Object.entries(assignments).filter(([, s]) => s === this.scenarioFilter).map(([u]) => u)
        : null;
      if (usernames && usernames.length === 0) {
        this.entries = [];
        this.$('br-updated').textContent = `Cập nhật ${new Date().toLocaleTimeString('vi-VN')} · Kịch bản chưa có bot nào được gán.`;
        this.render();
        return;
      }
      const query = usernames ? `?usernames=${encodeURIComponent(usernames.join(','))}` : '';
      const res = await fetch(`${API}/report${query}`, { cache: 'no-store' });
      if (!res.ok) throw Error(`HTTP ${res.status}`);
      const data = await res.json() as { generatedAt: number; bots: BotReportEntry[] };
      this.entries = Array.isArray(data.bots) ? data.bots : [];
      this.$('br-updated').textContent = `Cập nhật lúc ${new Date(data.generatedAt || Date.now()).toLocaleTimeString('vi-VN')} · ${this.entries.length} nhân vật`;
      this.render();
    } catch (e) {
      this.$('br-updated').textContent = `Không tải được báo cáo: ${(e as Error).message}`;
    } finally {
      this.inFlight = false;
    }
  }

  private filtered(): BotReportEntry[] {
    const q = this.searchText;
    const list = this.entries.filter(b => {
      if (this.statusFilter === 'online' && !b.online) return false;
      if (this.statusFilter === 'offline' && b.online) return false;
      if (this.activityFilter && b.activityKind !== this.activityFilter) return false;
      if (q) {
        const hay = `${b.name} ${b.username} ${b.factionName} ${ELEMENT_NAMES[b.series] ?? ''} ${b.mapName} ${b.activityLabel} ${b.questLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    list.sort((a, b) => {
      if (this.sortBy === 'level') return b.level - a.level || b.expPct - a.expPct || a.name.localeCompare(b.name, 'vi');
      if (this.sortBy === 'exp') return b.expPct - a.expPct || b.level - a.level || a.name.localeCompare(b.name, 'vi');
      if (this.sortBy === 'map') return a.mapId - b.mapId || b.level - a.level || a.name.localeCompare(b.name, 'vi');
      return a.name.localeCompare(b.name, 'vi');
    });
    return list;
  }

  private render(): void {
    const all = this.entries;
    const online = all.filter(b => b.online).length;
    const joinedFaction = all.filter(b => !!b.faction).length;
    const avgLv = all.length ? (all.reduce((s, b) => s + b.level, 0) / all.length).toFixed(1) : '0';
    const maxLv = all.length ? Math.max(...all.map(b => b.level)) : 0;
    const countKind = (k: BotActivityKind) => all.filter(b => b.activityKind === k).length;

    this.$('br-summary').innerHTML = [
      `<span><strong>Online</strong><em class="bp-stat-val">${online}/${all.length}</em></span>`,
      `<span><strong>Cấp TB / Max</strong><em class="bp-stat-val">${avgLv} / ${maxLv}</em></span>`,
      `<span><strong>Đã vào phái</strong><em class="bp-stat-val">${joinedFaction}/${all.length}</em></span>`,
      `<span><strong>Luyện công</strong><em class="bp-stat-val">${countKind('grind')}</em></span>`,
      `<span><strong>Dã Tẩu</strong><em class="bp-stat-val">${countKind('datau')}</em></span>`,
      `<span><strong>Sát Thủ / Vượt Ải</strong><em class="bp-stat-val">${countKind('satthu')} / ${countKind('vuotai')}</em></span>`,
      `<span><strong>Thành / Thôn</strong><em class="bp-stat-val">${countKind('town')}</em></span>`,
    ].join('');

    const rows = this.filtered();
    const tbody = this.$('br-body');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="bp-note">Không có bot nào khớp bộ lọc hiện tại.</td></tr>';
      this.$('br-foot').textContent = '0 nhân vật hiển thị.';
      return;
    }

    tbody.innerHTML = rows.map(b => {
      const genderSign = b.gender === 'female' ? '<span class="bp-female" title="Nữ">♀</span>' : '<span class="bp-male" title="Nam">♂</span>';
      const stateBadge = b.online
        ? '<span class="bp-badge is-online">Online</span>'
        : '<span class="bp-badge is-offline">Offline</span>';
      const expText = b.expToNext > 0
        ? `${b.exp.toLocaleString('vi-VN')} / ${b.expToNext.toLocaleString('vi-VN')} (${b.expPct}%)`
        : 'Tối đa (Lv 200)';
      const questHtml = b.questLabel ? `<div class="bp-note">${esc(b.questLabel)}</div>` : '';
      return `<tr>
        <td><div><button type="button" class="bp-char-link" data-cred-user="${esc(b.username)}" title="Click để xem tài khoản và mật khẩu">${esc(b.name)}</button> ${genderSign}</div><div class="bp-note">${esc(b.username)} · ${stateBadge}</div></td>
        <td><div>${esc(b.factionName)}</div><div class="bp-note">Hệ ${esc(ELEMENT_NAMES[b.series] ?? b.series)}</div></td>
        <td class="bp-num">
          <div><strong>Cấp ${b.level}</strong></div>
          <div class="bp-exp-bar"><span style="width:${b.expPct}%"></span></div>
          <div class="bp-note">${expText}</div>
        </td>
        <td><button type="button" class="br-copy-pos" data-copy-pos="${b.x},${b.y}" data-copy-map="${esc(b.mapName)}" title="Click để sao chép tọa độ ${b.x},${b.y}"><div>${esc(b.mapName)} <span class="bp-note">(${b.mapId})</span></div><div class="bp-note bp-mono">x=${b.x}, y=${b.y}</div></button></td>
        <td><span class="bp-act-tag is-${b.activityKind}">${esc(b.activityLabel)}</span>${questHtml}</td>
        <td class="bp-num">${moneyText(b.money)}</td>
        <td><button type="button" class="br-inspect-btn" data-inspect="${esc(b.username)}">Xem đồ (${b.equipCount})</button></td>
      </tr>`;
    }).join('');

    tbody.querySelectorAll<HTMLButtonElement>('[data-inspect]').forEach(btn => {
      btn.addEventListener('click', () => {
        const u = btn.dataset.inspect;
        if (u) void this.openInspect(u);
      });
    });
    tbody.querySelectorAll<HTMLButtonElement>('[data-cred-user]').forEach(btn => {
      btn.addEventListener('click', () => {
        const u = btn.dataset.credUser;
        const entry = u ? rows.find(item => item.username === u) : undefined;
        if (entry) {
          this.source.onOpenCredential?.({
            name: entry.name,
            username: entry.username,
            password: entry.password,
            initialized: true,
            online: entry.online,
          }, btn);
        }
      });
    });
    tbody.querySelectorAll<HTMLButtonElement>('[data-copy-pos]').forEach(btn => {
      btn.addEventListener('click', () => {
        const coords = btn.dataset.copyPos ?? '';
        const mapName = btn.dataset.copyMap ?? '';
        if (coords) void this.copyCoords(coords, mapName, btn);
      });
    });

    this.$('br-foot').textContent = `Hiển thị ${rows.length} / ${all.length} nhân vật. Click vào Bản đồ & Tọa độ để sao chép x,y.`;
  }

  private async copyCoords(coords: string, mapName: string, btn: HTMLButtonElement): Promise<void> {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(coords);
      } else {
        const ta = document.createElement('textarea');
        ta.value = coords;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.append(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      btn.classList.add('is-copied');
      window.setTimeout(() => btn.classList.remove('is-copied'), 1200);
      this.$('br-foot').textContent = `Đã sao chép tọa độ ${coords}${mapName ? ` (${mapName})` : ''}.`;
    } catch {
      this.$('br-foot').textContent = `Không thể tự động sao chép (${coords}).`;
    }
  }

  private async openInspect(username: string): Promise<void> {
    this.inspectedUser = username;
    this.inspectModal.hidden = false;
    this.$('bi-sub').textContent = `Đang tải trang bị của ${username}…`;
    this.$('bi-body').innerHTML = '<p class="bp-note">Đang tải dữ liệu từ server…</p>';
    await this.loadInspect(username);
    this.$('bi-close').focus();
  }

  private async loadInspect(username: string): Promise<void> {
    try {
      const res = await fetch(`${API}/${encodeURIComponent(username)}/inspect`, { cache: 'no-store' });
      if (!res.ok) throw Error(`HTTP ${res.status}`);
      const data = await res.json() as BotInspectResult;
      if (this.inspectedUser !== username) return;
      const b = data.bot;
      this.$('bi-title').textContent = `${b.name} — Cấp ${b.level} (${b.factionName})`;
      this.$('bi-sub').textContent = `${b.username} · ${b.online ? 'Đang Online' : 'Offline'} · ${b.mapName} (${b.x}, ${b.y}) · ${moneyText(b.money)} lượng`;

      const equipHtml = data.equip.length
        ? data.equip.map(it => {
            const qCls = QUALITY_CLASS[it.quality] ?? 'q-white';
            const lines = it.magicLines.length
              ? `<ul>${it.magicLines.map(l => `<li class="${l.hidden ? 'is-hidden' : ''}">${esc(l.text)}</li>`).join('')}</ul>`
              : '<div class="bp-note">Không có dòng thuộc tính</div>';
            return `<article class="bp-equip-card">
              <div class="bp-equip-head"><span class="bp-note">${esc(it.slotName)}</span><span class="bp-note">Cấp ${it.level}</span></div>
              <div class="bp-equip-name ${qCls}">${esc(it.name)}</div>
              ${lines}
            </article>`;
          }).join('')
        : '<p class="bp-note">Chưa mặc trang bị nào.</p>';

      const bagHtml = data.bagItems.length
        ? data.bagItems.slice(0, 40).map(it => {
            const qCls = QUALITY_CLASS[it.quality] ?? 'q-white';
            return `<span class="bp-bag-chip ${qCls}">${esc(it.name)}${it.qty > 1 ? ` ×${it.qty}` : ''}</span>`;
          }).join('')
        : '<span class="bp-note">Hành trang trống.</span>';

      this.$('bi-body').innerHTML = `
        <div class="bp-report-summary">
          <span><strong>Sinh lực</strong><em class="bp-stat-val">${b.online ? `${b.hp}/${b.maxHp}` : 'Offline'}</em></span>
          <span><strong>Nội lực</strong><em class="bp-stat-val">${b.online ? `${b.mp}/${b.maxMp}` : 'Offline'}</em></span>
          <span><strong>Sức mạnh</strong><em class="bp-stat-val">${data.potential.str}</em></span>
          <span><strong>Thân pháp</strong><em class="bp-stat-val">${data.potential.dex}</em></span>
          <span><strong>Sinh khí</strong><em class="bp-stat-val">${data.potential.vit}</em></span>
          <span><strong>Nội công</strong><em class="bp-stat-val">${data.potential.eng}</em></span>
          <span><strong>Điểm dư</strong><em class="bp-stat-val">${data.potential.free} TN / ${data.potential.skillPoints} KN</em></span>
        </div>
        <h3>Trang bị đang mặc (${data.equip.length})</h3>
        <div class="bp-equip-grid">${equipHtml}</div>
        <h3>Hành trang (${data.bagUsed}/${data.bagTotal} ô)</h3>
        <div class="bp-bag-list">${bagHtml}</div>
      `;
    } catch (e) {
      this.$('bi-sub').textContent = `Lỗi tải dữ liệu: ${(e as Error).message}`;
      this.$('bi-body').innerHTML = '<p class="bp-note">Không thể đọc chi tiết nhân vật.</p>';
    }
  }
}
