import {
  CAMP_COLORS, CAMP_NAMES, FACTIONS, MAPS, TAX_CITY_IDS, TONG_CAMPS, TONG_CONFIG, TONG_ROLE_NAMES,
  type BotInfo, type TongCamp, type TongRole,
} from '@vltk/shared';
import { SERVER_URL } from './config';

interface DevTongMember {
  charId: string;
  username: string;
  name: string;
  role: TongRole;
  faction: string;
  level: number;
  online: boolean;
}

interface DevTong {
  id: string;
  name: string;
  camp: TongCamp;
  leaderCharId: string;
  leaderName: string;
  leaderUsername: string;
  fund: number;
  occupyCityIds: number[];
  memberCount: number;
  minActivityMembers: number;
  canJoinCityWar: boolean;
  members: DevTongMember[];
}

const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const normalizeSearch = (v: string) => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
const API = `${SERVER_URL}/api/dev/tongs`;

export class BotTongManager {
  private modal: HTMLElement;
  private tongs: DevTong[] = [];
  private selectedTongId: string | null = null;
  private createSelectedMembers = new Set<string>();
  private assignSelectedMembers = new Set<string>();
  private leaderFilter = '';
  private createFilter = '';
  private memberFilter = '';
  private assignFilter = '';
  private busy = false;
  private returnFocus: HTMLElement | null = null;

  constructor(
    root: HTMLElement,
    private readonly getBots: () => BotInfo[],
    private readonly getRosterPicked: () => string[],
    private readonly isTongKimBot: (b: BotInfo) => boolean,
    private readonly onChanged: () => Promise<void> | void,
  ) {
    this.modal = document.createElement('div');
    this.modal.id = 'bp-tong-modal';
    this.modal.className = 'bp-modal-backdrop';
    this.modal.hidden = true;
    this.modal.innerHTML = `
      <section class="bp-modal-card bp-tong-card" role="dialog" aria-modal="true" aria-labelledby="btong-title">
        <div class="bp-modal-head">
          <div>
            <h2 id="btong-title">Quản lý Bang hội &amp; Phân bổ Bot</h2>
            <p class="bp-note">Tạo nhanh bang hội qua 1 bot làm Bang chủ và phân bổ thành viên (mốc ≥ ${TONG_CONFIG.minActivityMembers} người để tham gia hoạt động &amp; Công Thành).</p>
          </div>
          <div class="bp-row">
            <button type="button" id="btong-refresh">Làm mới</button>
            <button type="button" id="btong-close">Đóng</button>
          </div>
        </div>
        <div id="btong-status" class="bp-status" role="status" aria-live="polite"></div>
        <div class="bp-tong-grid">
          <div class="bp-tong-col">
            <div class="bp-tong-section">
              <h3>1. Danh sách Bang hội</h3>
              <div class="bp-table btong-table">
                <table>
                  <thead>
                    <tr>
                      <th>Tên bang</th>
                      <th>Trận doanh</th>
                      <th>Bang chủ</th>
                      <th>Sĩ số</th>
                      <th>Trạng thái</th>
                      <th>Ngân quỹ</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody id="btong-list-body"></tbody>
                </table>
              </div>
            </div>

            <div class="bp-tong-section" id="btong-manage-sec">
              <h3 id="btong-manage-title">2. Quản lý &amp; Phân bổ thành viên</h3>
              <div id="btong-manage-body" class="bp-note">Chọn một bang ở bảng trên để xem thành viên hoặc phân bổ thêm bot.</div>
            </div>
          </div>

          <div class="bp-tong-col">
            <div class="bp-tong-section">
              <h3>3. Tạo nhanh Bang hội mới</h3>
              <div class="bp-row">
                <label class="bp-f">
                  <span>Tên bang hội</span>
                  <input id="btong-name" type="text" maxlength="${TONG_CONFIG.nameMaxLen}" placeholder="Ví dụ: Thiên Hạ (${TONG_CONFIG.nameMinLen}–${TONG_CONFIG.nameMaxLen} ký tự)" />
                </label>
                <label class="bp-f">
                  <span>Trận doanh</span>
                  <select id="btong-camp">
                    ${TONG_CAMPS.map(c => `<option value="${c}">${CAMP_NAMES[c]}</option>`).join('')}
                  </select>
                </label>
              </div>
              <div class="bp-row">
                <label class="bp-f">
                  <span>Tìm bot làm Bang chủ</span>
                  <input id="btong-leader-search" type="search" placeholder="Nhập tên nhân vật hoặc tên bot..." />
                </label>
                <label class="bp-f">
                  <span>Ngân quỹ khởi điểm (lượng)</span>
                  <input id="btong-fund" type="number" min="0" step="50000" value="500000" />
                </label>
              </div>
              <label class="bp-f">
                <span>Bot làm Bang chủ</span>
                <select id="btong-leader"></select>
                <small id="btong-leader-hint">Chỉ chọn bot đã khởi tạo nhân vật (20 &lt; cấp &lt; 110), có môn phái, chưa vào bang và không thuộc đội hình Tống Kim.</small>
              </label>
              <div class="bp-tong-subhead">
                <span>Phân bổ thành viên ban đầu (<strong id="btong-create-count">0</strong> đã chọn)</span>
                <div class="bp-row">
                  <button type="button" id="btong-create-from-roster">Lấy bot đang chọn ở Bảng 1</button>
                  <button type="button" id="btong-create-fill20">Chọn đủ ${TONG_CONFIG.minActivityMembers} người (1+19)</button>
                  <button type="button" id="btong-create-clear">Bỏ chọn</button>
                </div>
              </div>
              <label class="bp-f">
                <span>Lọc bot chưa có bang</span>
                <input id="btong-create-search" type="search" placeholder="Tìm theo tên nhân vật hoặc môn phái..." />
              </label>
              <div id="btong-create-pool" class="btong-pool"></div>
              <div class="bp-row" style="margin-top:12px; justify-content:flex-end;">
                <button type="button" id="btong-create-submit" class="bp-main">Tạo Bang hội</button>
              </div>
            </div>
          </div>
        </div>
      </section>`;
    root.appendChild(this.modal);

    this.modal.querySelector('#btong-close')!.addEventListener('click', () => this.close());
    this.modal.querySelector('#btong-refresh')!.addEventListener('click', () => void this.load());
    this.modal.addEventListener('click', e => { if (e.target === this.modal) this.close(); });
    this.modal.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.stopPropagation(); this.close(); }
    });

    this.modal.querySelector('#btong-leader-search')!.addEventListener('input', e => {
      this.leaderFilter = normalizeSearch((e.target as HTMLInputElement).value);
      this.renderLeaderSelect();
      this.renderCreatePool();
    });
    this.modal.querySelector('#btong-create-search')!.addEventListener('input', e => {
      this.createFilter = normalizeSearch((e.target as HTMLInputElement).value);
      this.renderCreatePool();
    });
    this.modal.querySelector('#btong-leader')!.addEventListener('change', () => this.renderCreatePool());
    this.modal.querySelector('#btong-create-from-roster')!.addEventListener('click', () => {
      const leader = this.leaderValue();
      const avail = new Set(this.freeBots().map(b => b.username));
      for (const u of this.getRosterPicked()) {
        if (u !== leader && avail.has(u)) this.createSelectedMembers.add(u);
      }
      this.renderCreatePool();
    });
    this.modal.querySelector('#btong-create-fill20')!.addEventListener('click', () => {
      const leader = this.leaderValue();
      const free = this.freeBots().filter(b => b.username !== leader);
      this.createSelectedMembers.clear();
      const need = Math.max(0, TONG_CONFIG.minActivityMembers - (leader ? 1 : 0));
      for (const b of free.slice(0, need)) this.createSelectedMembers.add(b.username);
      this.renderCreatePool();
    });
    this.modal.querySelector('#btong-create-clear')!.addEventListener('click', () => {
      this.createSelectedMembers.clear();
      this.renderCreatePool();
    });
    this.modal.querySelector('#btong-create-submit')!.addEventListener('click', () => void this.submitCreate());
  }

  async open(trigger?: HTMLElement | null): Promise<void> {
    this.returnFocus = trigger ?? (document.activeElement as HTMLElement | null);
    this.modal.hidden = false;
    this.setStatus('');
    await this.load();
    (this.modal.querySelector('#btong-name') as HTMLInputElement | null)?.focus();
  }

  close(): void {
    this.modal.hidden = true;
    this.returnFocus?.focus();
    this.returnFocus = null;
  }

  private setStatus(msg: string, isError = false): void {
    const el = this.modal.querySelector('#btong-status') as HTMLElement;
    el.textContent = msg;
    el.className = `bp-status${isError ? ' err' : ''}`;
  }

  private tongMemberIds(): { charIds: Set<string>; usernames: Set<string> } {
    const charIds = new Set<string>();
    const usernames = new Set<string>();
    for (const t of this.tongs) {
      for (const m of t.members) {
        if (m.charId) charIds.add(m.charId);
        if (m.username) usernames.add(m.username);
      }
    }
    return { charIds, usernames };
  }

  private isEligibleBot(b: BotInfo, inTong: { charIds: Set<string>; usernames: Set<string> }): boolean {
    if (b.tongId || inTong.charIds.has(b.charId) || inTong.usernames.has(b.username)) return false;
    if (!b.faction) return false;
    return b.level > 20 && b.level < 110;
  }

  private freeBots(): BotInfo[] {
    const inTong = this.tongMemberIds();
    return this.getBots().filter(b => this.isEligibleBot(b, inTong) && !this.isTongKimBot(b));
  }

  private excludedTongKimCount(): number {
    const inTong = this.tongMemberIds();
    return this.getBots().filter(b => this.isEligibleBot(b, inTong) && this.isTongKimBot(b)).length;
  }

  private matchesBotQuery(b: { name: string; username?: string; faction: string }, query: string): boolean {
    if (!query) return true;
    const fac = FACTIONS[b.faction]?.name ?? b.faction;
    return normalizeSearch(`${b.name} ${b.username ?? ''} ${fac}`).includes(query);
  }

  private leaderValue(): string {
    return (this.modal.querySelector('#btong-leader') as HTMLSelectElement).value;
  }

  private async load(): Promise<void> {
    this.setStatus('Đang tải danh sách bang hội...');
    try {
      const res = await fetch(API);
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? 'Không tải được danh sách bang hội.');
      this.tongs = Array.isArray(data) ? data : [];
      if (this.selectedTongId && !this.tongs.some(t => t.id === this.selectedTongId)) {
        this.selectedTongId = null;
      }
      if (!this.selectedTongId && this.tongs.length) this.selectedTongId = this.tongs[0].id;
      this.renderAll();
      this.setStatus(`Đã tải ${this.tongs.length} bang hội.`);
    } catch (e) {
      this.setStatus((e as Error).message, true);
    }
  }

  private renderAll(): void {
    this.renderTongTable();
    this.renderLeaderSelect();
    this.renderCreatePool();
    this.renderManageSection();
  }

  private renderTongTable(): void {
    const tbody = this.modal.querySelector('#btong-list-body') as HTMLElement;
    if (!this.tongs.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="bp-note">Chưa có bang hội nào. Hãy tạo bang ở mục bên phải.</td></tr>';
      return;
    }
    tbody.innerHTML = this.tongs.map(t => {
      const selected = t.id === this.selectedTongId;
      const missing = Math.max(0, t.minActivityMembers - t.memberCount);
      const statusText = t.canJoinCityWar ? 'Đủ Công Thành' : `Thiếu ${missing} người`;
      return `
        <tr class="${selected ? 'selected' : ''}">
          <td><span style="color:${CAMP_COLORS[t.camp]};font-weight:normal">${esc(t.name)}</span></td>
          <td style="color:${CAMP_COLORS[t.camp]}">${esc(CAMP_NAMES[t.camp])}</td>
          <td>${esc(t.leaderName)}</td>
          <td>${t.memberCount} / ${t.minActivityMembers}+</td>
          <td><span class="${t.canJoinCityWar ? 'btong-ok' : 'btong-warn'}">${statusText}</span></td>
          <td>${t.fund.toLocaleString('vi-VN')}</td>
          <td class="bp-row">
            <button type="button" data-tong-select="${esc(t.id)}">${selected ? 'Đang chọn' : 'Quản lý'}</button>
            <button type="button" class="bp-danger" data-tong-disband="${esc(t.id)}">Giải tán</button>
          </td>
        </tr>`;
    }).join('');

    tbody.querySelectorAll<HTMLButtonElement>('[data-tong-select]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.selectedTongId = btn.dataset.tongSelect!;
        this.assignSelectedMembers.clear();
        this.renderTongTable();
        this.renderManageSection();
      });
    });
    tbody.querySelectorAll<HTMLButtonElement>('[data-tong-disband]').forEach(btn => {
      btn.addEventListener('click', () => void this.disband(btn.dataset.tongDisband!));
    });
  }

  private renderLeaderSelect(): void {
    const sel = this.modal.querySelector('#btong-leader') as HTMLSelectElement;
    const hint = this.modal.querySelector('#btong-leader-hint') as HTMLElement | null;
    const prev = sel.value;
    const allFree = this.freeBots();
    const filtered = allFree.filter(b => this.matchesBotQuery(b, this.leaderFilter));
    const tkExcluded = this.excludedTongKimCount();
    if (hint) {
      hint.textContent = `Hiển thị ${filtered.length}/${allFree.length} bot rảnh (20 < cấp < 110, chưa có bang) · Đã loại bỏ ${tkExcluded} bot Tống Kim.`;
    }
    if (!filtered.length) {
      sel.innerHTML = '<option value="">Không có bot phù hợp (hoặc đã bị lọc Tống Kim)</option>';
      return;
    }
    sel.innerHTML = filtered.map(b => {
      const fac = FACTIONS[b.faction]?.name ?? b.faction;
      return `<option value="${esc(b.username)}">${esc(b.name)} [${esc(b.username)}] (${esc(fac)}, Lv ${b.level})${b.online ? ' [Online]' : ''}</option>`;
    }).join('');
    if (prev && filtered.some(b => b.username === prev)) sel.value = prev;
  }

  private renderCreatePool(): void {
    const leader = this.leaderValue();
    this.createSelectedMembers.delete(leader);
    const free = this.freeBots().filter(b => b.username !== leader);
    const freeSet = new Set(free.map(b => b.username));
    for (const u of [...this.createSelectedMembers]) {
      if (!freeSet.has(u)) this.createSelectedMembers.delete(u);
    }

    const totalWithLeader = (leader ? 1 : 0) + this.createSelectedMembers.size;
    (this.modal.querySelector('#btong-create-count') as HTMLElement).textContent = `${this.createSelectedMembers.size} thành viên (tổng ${totalWithLeader})`;

    const filtered = free.filter(b => this.matchesBotQuery(b, this.createFilter));

    const pool = this.modal.querySelector('#btong-create-pool') as HTMLElement;
    if (!filtered.length) {
      pool.innerHTML = '<div class="bp-note">Không có bot phù hợp bộ lọc.</div>';
      return;
    }
    pool.innerHTML = filtered.map(b => {
      const fac = FACTIONS[b.faction]?.name ?? b.faction;
      const checked = this.createSelectedMembers.has(b.username);
      return `
        <label class="bp-c btong-pick">
          <input type="checkbox" data-create-pick="${esc(b.username)}" ${checked ? 'checked' : ''} />
          <span>${esc(b.name)} <small>[${esc(b.username)}] · ${esc(fac)} · Lv ${b.level}</small></span>
        </label>`;
    }).join('');

    pool.querySelectorAll<HTMLInputElement>('[data-create-pick]').forEach(cb => {
      cb.addEventListener('change', () => {
        const u = cb.dataset.createPick!;
        if (cb.checked) this.createSelectedMembers.add(u); else this.createSelectedMembers.delete(u);
        const total = (this.leaderValue() ? 1 : 0) + this.createSelectedMembers.size;
        (this.modal.querySelector('#btong-create-count') as HTMLElement).textContent = `${this.createSelectedMembers.size} thành viên (tổng ${total})`;
      });
    });
  }

  private renderManageSection(): void {
    const titleEl = this.modal.querySelector('#btong-manage-title') as HTMLElement;
    const body = this.modal.querySelector('#btong-manage-body') as HTMLElement;
    const tong = this.tongs.find(t => t.id === this.selectedTongId);
    if (!tong) {
      titleEl.textContent = '2. Quản lý & Phân bổ thành viên';
      body.innerHTML = '<p class="bp-note">Chọn một bang ở bảng trên để xem thành viên hoặc phân bổ thêm bot.</p>';
      return;
    }

    titleEl.textContent = `2. Bang ${tong.name} (${tong.memberCount} thành viên)`;
    const free = this.freeBots();
    const freeSet = new Set(free.map(b => b.username));
    for (const u of [...this.assignSelectedMembers]) {
      if (!freeSet.has(u)) this.assignSelectedMembers.delete(u);
    }

    const cityOpts = TAX_CITY_IDS.map(cid => {
      const occ = tong.occupyCityIds.includes(cid);
      return `<option value="${cid}">${esc(MAPS[cid]?.name ?? `Thành ${cid}`)}${occ ? ' (Đang chiếm)' : ''}</option>`;
    }).join('');

    body.innerHTML = `
      <div class="bp-row" style="margin-bottom:10px;">
        <label class="bp-f">
          <span>Chủ thành (test Công Thành)</span>
          <select id="btong-city-sel">${cityOpts}</select>
        </label>
        <button type="button" id="btong-city-set">Gán chủ thành</button>
        <button type="button" id="btong-city-clear">Gỡ chủ thành</button>
      </div>
      <div class="btong-split">
        <div>
          <div class="bp-tong-subhead"><span>Thành viên hiện tại (<span id="btong-cur-count">${tong.members.length}</span>)</span></div>
          <div class="bp-row" style="margin-bottom:6px;">
            <input id="btong-member-search" type="search" value="${esc(this.memberFilter)}" placeholder="Tìm thành viên trong bang..." />
          </div>
          <div id="btong-members-pool" class="btong-pool"></div>
        </div>
        <div>
          <div class="bp-tong-subhead">
            <span>Phân bổ thêm bot (<span id="btong-assign-count">${this.assignSelectedMembers.size}</span> đã chọn · loại Tống Kim)</span>
            <div class="bp-row">
              <button type="button" id="btong-assign-roster">Lấy từ Bảng 1</button>
              <button type="button" id="btong-assign-fill20">Đủ ${TONG_CONFIG.minActivityMembers} người</button>
            </div>
          </div>
          <div class="bp-row" style="margin-bottom:6px;">
            <input id="btong-assign-search" type="search" value="${esc(this.assignFilter)}" placeholder="Tìm tên nhân vật / tên bot..." />
            <select id="btong-assign-role">
              <option value="member">Thành viên</option>
              <option value="elder">Trưởng lão</option>
            </select>
          </div>
          <div id="btong-assign-pool" class="btong-pool"></div>
          <div class="bp-row" style="margin-top:8px; justify-content:flex-end;">
            <button type="button" id="btong-assign-submit" class="bp-main" ${this.assignSelectedMembers.size ? '' : 'disabled'}>Thêm vào bang</button>
          </div>
        </div>
      </div>`;

    this.renderManageMembersList(tong);
    this.renderAssignPool(tong);

    body.querySelector('#btong-city-set')?.addEventListener('click', () => {
      const cityId = Number((body.querySelector('#btong-city-sel') as HTMLSelectElement).value);
      void this.setCity(tong.id, cityId, true);
    });
    body.querySelector('#btong-city-clear')?.addEventListener('click', () => {
      const cityId = Number((body.querySelector('#btong-city-sel') as HTMLSelectElement).value);
      void this.setCity(tong.id, cityId, false);
    });
    body.querySelector('#btong-member-search')?.addEventListener('input', e => {
      this.memberFilter = normalizeSearch((e.target as HTMLInputElement).value);
      this.renderManageMembersList(tong);
    });
    body.querySelector('#btong-assign-search')?.addEventListener('input', e => {
      this.assignFilter = normalizeSearch((e.target as HTMLInputElement).value);
      this.renderAssignPool(tong);
    });
    body.querySelector('#btong-assign-roster')?.addEventListener('click', () => {
      for (const u of this.getRosterPicked()) {
        if (freeSet.has(u)) this.assignSelectedMembers.add(u);
      }
      this.renderAssignPool(tong);
    });
    body.querySelector('#btong-assign-fill20')?.addEventListener('click', () => {
      const need = Math.max(0, TONG_CONFIG.minActivityMembers - tong.memberCount);
      this.assignSelectedMembers.clear();
      for (const b of free.slice(0, need)) this.assignSelectedMembers.add(b.username);
      this.renderAssignPool(tong);
    });
    body.querySelector('#btong-assign-submit')?.addEventListener('click', () => {
      const role = (body.querySelector('#btong-assign-role') as HTMLSelectElement).value as 'member' | 'elder';
      void this.updateMembers(tong.id, { addUsernames: [...this.assignSelectedMembers], role });
    });
  }

  private renderManageMembersList(tong: DevTong): void {
    const box = this.modal.querySelector('#btong-members-pool') as HTMLElement | null;
    if (!box) return;
    const filtered = tong.members.filter(m => this.matchesBotQuery(m, this.memberFilter));
    box.innerHTML = filtered.length ? filtered.map(m => `
      <div class="btong-member-row">
        <span><strong>${esc(m.name)}</strong> <small>${m.username ? `[${esc(m.username)}] · ` : ''}${TONG_ROLE_NAMES[m.role]} · ${esc(FACTIONS[m.faction]?.name ?? m.faction)} · Lv ${m.level}${m.online ? ' · Online' : ''}</small></span>
        ${m.role !== 'leader' && m.username ? `<button type="button" class="bp-danger" data-remove-member="${esc(m.username)}">Gỡ</button>` : ''}
      </div>
    `).join('') : '<div class="bp-note">Không có thành viên khớp tìm kiếm.</div>';
    box.querySelectorAll<HTMLButtonElement>('[data-remove-member]').forEach(btn => {
      btn.addEventListener('click', () => void this.updateMembers(tong.id, { removeUsernames: [btn.dataset.removeMember!] }));
    });
  }

  private renderAssignPool(tong: DevTong): void {
    const pool = this.modal.querySelector('#btong-assign-pool') as HTMLElement | null;
    if (!pool) return;
    const filteredFree = this.freeBots().filter(b => this.matchesBotQuery(b, this.assignFilter));
    const countEl = this.modal.querySelector('#btong-assign-count') as HTMLElement | null;
    const submit = this.modal.querySelector('#btong-assign-submit') as HTMLButtonElement | null;
    if (countEl) countEl.textContent = String(this.assignSelectedMembers.size);
    if (submit) submit.disabled = this.assignSelectedMembers.size === 0;

    pool.innerHTML = filteredFree.length ? filteredFree.map(b => `
      <label class="bp-c btong-pick">
        <input type="checkbox" data-assign-pick="${esc(b.username)}" ${this.assignSelectedMembers.has(b.username) ? 'checked' : ''} />
        <span>${esc(b.name)} <small>[${esc(b.username)}] · ${esc(FACTIONS[b.faction]?.name ?? b.faction)} · Lv ${b.level}</small></span>
      </label>
    `).join('') : '<div class="bp-note">Không còn bot rảnh phù hợp.</div>';

    pool.querySelectorAll<HTMLInputElement>('[data-assign-pick]').forEach(cb => {
      cb.addEventListener('change', () => {
        const u = cb.dataset.assignPick!;
        if (cb.checked) this.assignSelectedMembers.add(u); else this.assignSelectedMembers.delete(u);
        if (countEl) countEl.textContent = String(this.assignSelectedMembers.size);
        if (submit) submit.disabled = this.assignSelectedMembers.size === 0;
      });
    });
    void tong;
  }

  private async submitCreate(): Promise<void> {
    if (this.busy) return;
    const name = (this.modal.querySelector('#btong-name') as HTMLInputElement).value.trim();
    const camp = (this.modal.querySelector('#btong-camp') as HTMLSelectElement).value as TongCamp;
    const leaderUsername = this.leaderValue();
    const initialFund = Math.max(0, Math.floor(Number((this.modal.querySelector('#btong-fund') as HTMLInputElement).value) || 0));
    if (!name) { this.setStatus('Vui lòng nhập tên bang hội.', true); return; }
    if (!leaderUsername) { this.setStatus('Vui lòng chọn 1 bot làm Bang chủ.', true); return; }

    this.busy = true;
    this.setStatus('Đang tạo bang hội...');
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          camp,
          leaderUsername,
          memberUsernames: [...this.createSelectedMembers],
          initialFund,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? 'Tạo bang hội thất bại.');
      this.createSelectedMembers.clear();
      (this.modal.querySelector('#btong-name') as HTMLInputElement).value = '';
      this.selectedTongId = data.tong?.id ?? null;
      await this.onChanged();
      await this.load();
      this.setStatus(`Đã tạo bang "${data.tong?.name}" (${data.tong?.memberCount ?? 1} thành viên).`);
    } catch (e) {
      this.setStatus((e as Error).message, true);
    } finally {
      this.busy = false;
    }
  }

  private async updateMembers(
    tongId: string,
    payload: { addUsernames?: string[]; removeUsernames?: string[]; role?: 'member' | 'elder' },
  ): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.setStatus('Đang cập nhật thành viên bang...');
    try {
      const res = await fetch(`${API}/${encodeURIComponent(tongId)}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? 'Cập nhật thất bại.');
      this.assignSelectedMembers.clear();
      await this.onChanged();
      await this.load();
      this.setStatus(`Đã cập nhật thành viên bang (thêm ${data.added?.length ?? 0}, gỡ ${data.removed?.length ?? 0}).`);
    } catch (e) {
      this.setStatus((e as Error).message, true);
    } finally {
      this.busy = false;
    }
  }

  private async setCity(tongId: string, cityId: number, occupy: boolean): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const res = await fetch(`${API}/${encodeURIComponent(tongId)}/set-city`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cityId, occupy }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? 'Không thể cập nhật chủ thành.');
      await this.load();
      this.setStatus(occupy ? `Đã gán chủ thành ${MAPS[cityId]?.name ?? cityId}.` : `Đã gỡ chủ thành ${MAPS[cityId]?.name ?? cityId}.`);
    } catch (e) {
      this.setStatus((e as Error).message, true);
    } finally {
      this.busy = false;
    }
  }

  private async disband(tongId: string): Promise<void> {
    const tong = this.tongs.find(t => t.id === tongId);
    if (!tong || this.busy) return;
    if (!window.confirm(`Giải tán bang hội "${tong.name}" (${tong.memberCount} thành viên)?`)) return;
    this.busy = true;
    try {
      const res = await fetch(`${API}/${encodeURIComponent(tongId)}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? 'Giải tán thất bại.');
      await this.onChanged();
      await this.load();
      this.setStatus(`Đã giải tán bang "${tong.name}".`);
    } catch (e) {
      this.setStatus((e as Error).message, true);
    } finally {
      this.busy = false;
    }
  }
}
