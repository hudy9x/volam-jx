import {
  DEFAULT_BOT_FACTION_PROFILES,
  FACTION_IDS,
  FACTIONS,
  getSkill,
  isCastable,
  learnableSkills,
  normalizeBotFactionProfiles,
  skillCategory,
  skillRoutes,
  type BotFactionPhase,
  type BotFactionProfilesFile,
  type SkillDef,
} from '@vltk/shared';
import { assetUrl } from './assets';

const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function factionAttackSkills(faction: string): SkillDef[] {
  return learnableSkills(faction)
    .map(getSkill)
    .filter((s): s is SkillDef => !!s && !s.aura && isCastable(s) && skillCategory(s) === 'attack')
    .sort((a, b) => (a.reqLevel ?? 0) - (b.reqLevel ?? 0) || a.id - b.id);
}

export class BotFactionProfiles {
  private modal: HTMLElement;
  private profiles: BotFactionProfilesFile = normalizeBotFactionProfiles(DEFAULT_BOT_FACTION_PROFILES);
  private selectedFaction: string = FACTION_IDS[0] ?? 'shaolin';
  private busy = false;
  private returnFocus: HTMLElement | null = null;

  constructor(root: HTMLElement) {
    this.modal = document.createElement('div');
    this.modal.id = 'bp-profiles-modal';
    this.modal.className = 'bp-modal-backdrop bp-profiles-modal';
    this.modal.hidden = true;
    this.modal.innerHTML = `
      <section class="bp-modal-card bp-profiles-card" role="dialog" aria-modal="true" aria-labelledby="bpf-title">
        <div class="bp-modal-head">
          <div>
            <h2 id="bpf-title">Hồ sơ luyện công theo Môn phái</h2>
            <p class="bp-note">Đặt sẵn hướng luyện công theo khoảng cấp cho từng phái (chọn nhiều nhánh sẽ tự chia đều giữa các bot).</p>
          </div>
          <div class="bp-row">
            <button type="button" id="bpf-close" class="bp-modal-x" title="Đóng (Esc)">✕ Đóng</button>
          </div>
        </div>
        <div id="bpf-tabs" class="bpf-tabs" role="tablist" aria-label="Chọn môn phái"></div>
        <div id="bpf-body" class="bpf-body"></div>
        <div class="bp-row bpf-footer">
          <button type="button" id="bpf-add-phase">+ Thêm giai đoạn</button>
          <button type="button" id="bpf-reset">Khôi phục mặc định phái này</button>
          <span id="bpf-status" class="bp-status" role="status" aria-live="polite"></span>
          <button type="button" id="bpf-save" class="bp-main">Lưu Hồ sơ</button>
        </div>
      </section>
    `;
    root.append(this.modal);

    this.modal.addEventListener('click', e => {
      if (e.target === this.modal) this.close();
    });
    this.$('bpf-close').addEventListener('click', () => this.close());
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !this.modal.hidden) {
        e.preventDefault();
        this.close();
      }
    });

    this.$('bpf-tabs').addEventListener('click', e => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-faction]');
      if (!btn?.dataset.faction) return;
      this.selectedFaction = btn.dataset.faction;
      this.render();
    });

    this.$('bpf-add-phase').addEventListener('click', () => {
      const profile = this.currentProfile();
      const last = profile.phases[profile.phases.length - 1];
      const nextMin = last ? Math.min(200, last.maxLevel + 1) : 1;
      const validRoute = skillRoutes(this.selectedFaction)[0]?.id;
      profile.phases.push({
        minLevel: nextMin,
        maxLevel: 200,
        routes: validRoute ? [validRoute] : [],
        mainSkills: [],
        autoRotate: false,
        mountMode: 'auto',
        weaponMode: 'auto',
      });
      this.renderBody();
      this.setStatus('');
    });

    this.$('bpf-reset').addEventListener('click', () => void this.resetFaction());
    this.$('bpf-save').addEventListener('click', () => void this.save());
    this.wireBodyEvents();
  }

  private $<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.modal.querySelector(`#${id}`) as T;
  }

  private currentProfile() {
    let p = this.profiles.factions[this.selectedFaction];
    if (!p) {
      p = structuredClone(DEFAULT_BOT_FACTION_PROFILES.factions[this.selectedFaction] ?? { phases: [] });
      this.profiles.factions[this.selectedFaction] = p;
    }
    return p;
  }

  private setStatus(text: string, isError = false): void {
    const el = this.$('bpf-status');
    el.textContent = text;
    el.classList.toggle('is-error', isError);
  }

  async open(trigger?: HTMLElement | null): Promise<void> {
    this.returnFocus = trigger ?? null;
    this.modal.hidden = false;
    this.setStatus('Đang tải hồ sơ…');
    this.render();
    try {
      const r = await fetch('/api/faction-profiles');
      if (!r.ok) throw new Error('Không tải được hồ sơ môn phái.');
      const data = await r.json() as { profiles?: unknown };
      this.profiles = normalizeBotFactionProfiles(data.profiles ?? data);
      this.setStatus('');
    } catch (e) {
      this.setStatus((e as Error).message, true);
    }
    this.render();
    this.$<HTMLButtonElement>('bpf-close').focus();
  }

  close(): void {
    this.modal.hidden = true;
    this.returnFocus?.focus();
    this.returnFocus = null;
  }

  private render(): void {
    this.renderTabs();
    this.renderBody();
  }

  private renderTabs(): void {
    this.$('bpf-tabs').innerHTML = FACTION_IDS.map(fid => {
      const active = fid === this.selectedFaction;
      const count = this.profiles.factions[fid]?.phases.length ?? 0;
      return `<button type="button" class="bpf-tab${active ? ' is-active' : ''}" role="tab" aria-selected="${active}" data-faction="${esc(fid)}">${esc(FACTIONS[fid]?.name ?? fid)} <span>(${count})</span></button>`;
    }).join('');
  }

  private renderBody(): void {
    const faction = this.selectedFaction;
    const profile = this.currentProfile();
    const routes = skillRoutes(faction);
    const attacks = factionAttackSkills(faction);

    if (!profile.phases.length) {
      this.$('bpf-body').innerHTML = '<p class="bp-note">Chưa có giai đoạn nào. Nhấn "+ Thêm giai đoạn" bên dưới.</p>';
      return;
    }

    this.$('bpf-body').innerHTML = profile.phases.map((phase, idx) => `
      <article class="bpf-phase" data-phase="${idx}">
        <div class="bpf-phase-head">
          <strong>Giai đoạn ${idx + 1}: Cấp ${phase.minLevel} – ${phase.maxLevel}</strong>
          ${profile.phases.length > 1 ? `<button type="button" class="bp-danger bpf-del-phase" data-del-phase="${idx}">Xóa giai đoạn</button>` : ''}
        </div>
        <div class="bpf-phase-grid">
          <label class="bp-f"><span>Từ cấp</span><input type="number" min="1" max="200" data-field="minLevel" data-idx="${idx}" value="${phase.minLevel}"></label>
          <label class="bp-f"><span>Đến cấp</span><input type="number" min="1" max="200" data-field="maxLevel" data-idx="${idx}" value="${phase.maxLevel}"></label>
          <label class="bp-f"><span>Di chuyển &amp; Ngựa</span>
            <select data-field="mountMode" data-idx="${idx}">
              <option value="prefer_mounted"${phase.mountMode === 'prefer_mounted' ? ' selected' : ''}>Ưu tiên trên ngựa</option>
              <option value="auto"${phase.mountMode === 'auto' ? ' selected' : ''}>Tự động theo chiêu</option>
            </select>
          </label>
          <label class="bp-f"><span>Vũ khí</span>
            <select data-field="weaponMode" data-idx="${idx}">
              <option value="auto"${phase.weaponMode === 'auto' ? ' selected' : ''}>Tự động theo chiêu</option>
              <option value="none"${phase.weaponMode === 'none' ? ' selected' : ''}>Tay không (không cầm vũ khí)</option>
            </select>
          </label>
          <label class="bp-c bpf-rotate-chk">
            <input type="checkbox" data-field="autoRotate" data-idx="${idx}"${phase.autoRotate ? ' checked' : ''}> Xoay nhiều chiêu
          </label>
        </div>

        <div class="bpf-block">
          <span class="bpf-label">Nhánh kỹ năng (chọn nhiều nhánh để chia đều tự động cho các bot)</span>
          <div class="bpf-routes">
            ${routes.map(r => `
              <label class="bp-c bpf-route-pill">
                <input type="checkbox" data-route="${esc(r.id)}" data-idx="${idx}"${phase.routes.includes(r.id) ? ' checked' : ''}>
                ${esc(r.name)}
              </label>
            `).join('')}
          </div>
        </div>

        <div class="bpf-block">
          <span class="bpf-label">Chiêu chính ưu tiên <small>(bấm để chọn; để trống = tự lấy chiêu mạnh nhất theo nhánh đã chia)</small></span>
          <div class="bpf-skills">
            ${attacks.map(s => this.renderSkillChip(s, phase, idx)).join('')}
          </div>
        </div>
      </article>
    `).join('');
  }

  private renderSkillChip(s: SkillDef, phase: BotFactionPhase, idx: number): string {
    const order = phase.mainSkills.indexOf(s.id);
    const active = order >= 0;
    const icon = s.icon ? assetUrl(`${s.icon}.webp`) : '';
    const horseTag = s.noHorse ? 'Xuống ngựa' : 'Trên ngựa';
    return `
      <button type="button" class="bpf-skill-btn${active ? ' is-selected' : ''}" data-skill="${s.id}" data-idx="${idx}" title="${esc(s.name)} (ID ${s.id})">
        ${icon ? `<img src="${esc(icon)}" alt="" width="36" height="36" loading="lazy">` : '<span class="bpf-skill-fallback">?</span>'}
        <span class="bpf-skill-info">
          <strong>${esc(s.name)}</strong>
          <small>Lv.${s.reqLevel ?? 1} · ${horseTag}</small>
        </span>
        ${active ? `<span class="bpf-skill-order">#${order + 1}</span>` : ''}
      </button>
    `;
  }

  private wireBodyEvents(): void {
    const body = this.$('bpf-body');
    body.addEventListener('change', e => {
      const target = e.target as HTMLInputElement | HTMLSelectElement;
      const idx = Number(target.dataset.idx);
      if (!Number.isInteger(idx)) return;
      const profile = this.currentProfile();
      const phase = profile.phases[idx];
      if (!phase) return;

      if (target.dataset.route) {
        const rid = target.dataset.route;
        const checked = (target as HTMLInputElement).checked;
        if (checked) {
          if (!phase.routes.includes(rid)) phase.routes.push(rid);
        } else if (phase.routes.length > 1) {
          phase.routes = phase.routes.filter(x => x !== rid);
        } else {
          (target as HTMLInputElement).checked = true;
          this.setStatus('Mỗi giai đoạn phải giữ ít nhất 1 nhánh kỹ năng.', true);
          return;
        }
        this.setStatus('');
        return;
      }

      const field = target.dataset.field;
      if (!field) return;
      if (field === 'minLevel') {
        phase.minLevel = Math.max(1, Math.min(200, Math.floor(Number(target.value) || 1)));
        if (phase.maxLevel < phase.minLevel) phase.maxLevel = phase.minLevel;
        this.renderBody();
      } else if (field === 'maxLevel') {
        phase.maxLevel = Math.max(phase.minLevel, Math.min(200, Math.floor(Number(target.value) || 200)));
        this.renderBody();
      } else if (field === 'mountMode') {
        phase.mountMode = target.value === 'prefer_mounted' ? 'prefer_mounted' : 'auto';
      } else if (field === 'weaponMode') {
        phase.weaponMode = target.value === 'none' ? 'none' : 'auto';
      } else if (field === 'autoRotate') {
        phase.autoRotate = (target as HTMLInputElement).checked;
      }
      this.setStatus('');
    });

    body.addEventListener('click', e => {
      const delBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-del-phase]');
      if (delBtn) {
        const idx = Number(delBtn.dataset.delPhase);
        const profile = this.currentProfile();
        if (profile.phases.length > 1 && Number.isInteger(idx)) {
          profile.phases.splice(idx, 1);
          this.render();
          this.setStatus('');
        }
        return;
      }

      const skillBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-skill]');
      if (!skillBtn) return;
      const idx = Number(skillBtn.dataset.idx);
      const skillId = Number(skillBtn.dataset.skill);
      const phase = this.currentProfile().phases[idx];
      if (!phase || !Number.isFinite(skillId)) return;

      const existing = phase.mainSkills.indexOf(skillId);
      if (existing >= 0) phase.mainSkills.splice(existing, 1);
      else phase.mainSkills.push(skillId);
      this.renderBody();
      this.setStatus('');
    });
  }

  private async save(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.$<HTMLButtonElement>('bpf-save').disabled = true;
    this.setStatus('Đang lưu hồ sơ…');
    try {
      const normalized = normalizeBotFactionProfiles(this.profiles);
      const r = await fetch('/api/faction-profiles', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profiles: normalized }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Lưu hồ sơ thất bại.');
      this.profiles = normalizeBotFactionProfiles(data.profiles ?? data);
      this.render();
      this.setStatus('Đã lưu hồ sơ môn phái.');
    } catch (e) {
      this.setStatus((e as Error).message, true);
    } finally {
      this.busy = false;
      this.$<HTMLButtonElement>('bpf-save').disabled = false;
    }
  }

  private async resetFaction(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.setStatus('Đang khôi phục mặc định…');
    try {
      const r = await fetch('/api/faction-profiles/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ faction: this.selectedFaction }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Khôi phục thất bại.');
      this.profiles = normalizeBotFactionProfiles(data.profiles ?? data);
      this.render();
      this.setStatus(`Đã khôi phục mặc định cho ${FACTIONS[this.selectedFaction]?.name ?? this.selectedFaction}.`);
    } catch (e) {
      this.setStatus((e as Error).message, true);
    } finally {
      this.busy = false;
    }
  }
}
