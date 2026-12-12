import {
  CAMP_COLORS, CAMP_NAMES, ELEMENT_NAMES, FACTIONS, FORGEABLE_ITEMS, GOLD_TIERS, GOLD_TIER_CONFIG, ITEMS, KIND_SLOTS, LEVEL, MAGIC_SLOTS, POTENTIALS, SLOT_NAMES,
  equipError, factionSuites, getSkill, goldTierSuites, itemDef, itemNeeds, learnTiers, moneyText, planPotential, planSkills, portraitFaction,
  raiseError, seriesOf, sexOf, skillCategory, skillRoutes, starterEquipment, wornActiveCount,
  type Camp, type DevEditCharStateMsg, type EquipSlot, type Gender, type GoldTier, type Item, type ItemDef, type ItemViewer, type Potential, type SkillDef,
} from '@vltk/shared';
import { assetUrl } from '../../art/assets';
import { itemIconUrl, skillIconUrl } from '../../art/icons';
import { devEditState } from '../../state/devEdit';
import { BASIC_SKILL } from '../../state/skillbar';
import { dialogs } from '../kit/dialog';
import { $, mount } from '../kit/dom';
import { quickbarCarry, type QuickbarCarryPayload } from '../kit/quickbarCarry';
import { setSlotIcon } from '../kit/slot';
import type { HudContext } from '../hud/context';
import { showItemTip } from '../tips/itemTip';
import { CATEGORY_CLASS, showSkillTip } from '../tips/skillTip';
import './devEdit.css';

const ID = 'dev-edit-panel';
const COLUMN_LEVELS = [10, 20, 30, 40, 50, 60, 90, 120, 150, 180];
const TIER_TAGS: Record<string, string> = { 'Trấn phái': 'TP', 'Thất truyền': 'TT' };

const POT_NAMES: Record<Potential, string> = {
  str: 'Sức mạnh',
  dex: 'Thân pháp',
  vit: 'Sinh khí',
  eng: 'Nội công',
};

const SLOT_BOXES: [EquipSlot, number, number, number, number][] = [
  ['mask', 8, 31, 28, 28], ['helm', 48, 29, 54, 54], ['amulet', 110, 62, 54, 27],
  ['cuff', 8, 75, 28, 54], ['armor', 48, 91, 54, 80], ['weapon', 110, 102, 54, 106],
  ['ring1', 8, 133, 27, 27], ['ring2', 8, 163, 27, 27], ['belt', 48, 178, 54, 28],
  ['pendant', 8, 196, 28, 54], ['boot', 110, 219, 54, 54], ['horse', 48, 221, 54, 80],
  ['mantle', 8, 285, 27, 27], ['signet', 110, 285, 27, 27], ['ornament', 144, 285, 27, 27],
];

const HTML = `
<section id="${ID}" class="dlg hidden" data-title="Chỉnh sửa nhân vật (Dev)">
  <div class="de-head">
    <img class="de-face" id="de-face" alt="" />
    <div class="de-meta">
      <div class="de-name" id="de-name"></div>
      <div class="de-sub" id="de-sub"></div>
      <div class="muted" id="de-extra"></div>
    </div>
  </div>
  <div class="tabs de-tabs" role="tablist">
    <button type="button" class="tab on" role="tab" id="de-tab-pot">Tiềm năng</button>
    <button type="button" class="tab" role="tab" id="de-tab-skill">Kỹ năng</button>
    <button type="button" class="tab" role="tab" id="de-tab-equip">Trang bị</button>
  </div>
  <div class="de-body">
    <div id="de-pane-pot">
      <div class="de-card">
        <div class="de-pot-grid">
          <span class="ca-l">Sức mạnh</span><span class="ca-v green" id="de-str">0</span><button type="button" class="btn sm" data-pot="str">+</button>
          <span class="ca-l">Thân pháp</span><span class="ca-v green" id="de-dex">0</span><button type="button" class="btn sm" data-pot="dex">+</button>
          <span class="ca-l">Sinh khí</span><span class="ca-v green" id="de-vit">0</span><button type="button" class="btn sm" data-pot="vit">+</button>
          <span class="ca-l">Nội công</span><span class="ca-v green" id="de-eng">0</span><button type="button" class="btn sm" data-pot="eng">+</button>
          <span class="ca-l">Điểm dư</span><span class="ca-v green" id="de-pot-pts">0</span><span></span>
        </div>
        <div class="de-pot-actions">
          <button type="button" class="btn sm" id="de-pot-suggest">Gợi ý</button>
          <button type="button" class="btn sm" id="de-pot-wash">Tẩy điểm</button>
        </div>
        <div id="de-pot-pop" class="de-pot-pop hidden">
          <div class="row spread"><strong id="de-pot-pop-title"></strong><button type="button" class="btn sm" id="de-pot-pop-close">✕</button></div>
          <div class="de-pot-actions">
            <input type="number" id="de-pot-input" min="1" value="10" />
            <button type="button" class="btn sm" id="de-pot-ok">Cộng</button>
          </div>
          <div class="de-pot-actions" id="de-pot-presets">
            <button type="button" class="btn sm" data-n="1">+1</button>
            <button type="button" class="btn sm" data-n="5">+5</button>
            <button type="button" class="btn sm" data-n="10">+10</button>
            <button type="button" class="btn sm" data-n="50">+50</button>
            <button type="button" class="btn sm" data-n="100">+100</button>
            <button type="button" class="btn sm" data-n="-1">Tất cả</button>
          </div>
        </div>
      </div>
      <div class="de-res-box" style="margin-top:8px;">
        <div class="de-res-item">
          <div class="de-res-top">
            <span class="ca-l">Cấp độ</span>
            <span><strong id="de-cur-lv">1</strong> <small class="muted">· EXP về 0%</small></span>
          </div>
          <div class="de-res-ctrl">
            <input type="number" id="de-lv-input" min="2" max="${LEVEL.max}" value="150" />
            <button type="button" class="btn sm" id="de-lv-apply">Lên cấp</button>
          </div>
        </div>
        <div class="de-res-item">
          <div class="de-res-top">
            <span class="ca-l">Tài phú</span>
            <span class="ca-v green" id="de-cur-fortune">0</span>
          </div>
          <div class="de-res-ctrl">
            <input type="number" id="de-fortune-input" min="1" value="1000" />
            <button type="button" class="btn sm" id="de-fortune-add">+ Tài phú</button>
            <button type="button" class="btn sm" id="de-fortune-reset" title="Trả về mặc định theo trang bị">Mặc định</button>
          </div>
        </div>
        <div class="de-res-item">
          <div class="de-res-top">
            <span class="ca-l">Ngân lượng</span>
            <span class="ca-v green" id="de-cur-money">0</span>
          </div>
          <div class="de-res-ctrl">
            <input type="number" id="de-money-input" min="1" value="1000000" />
            <button type="button" class="btn sm" data-money="1000000">+100v</button>
            <button type="button" class="btn sm" data-money="10000000">+1000v</button>
            <button type="button" class="btn sm" id="de-money-add">+ Lượng</button>
          </div>
        </div>
        <div class="de-res-item">
          <div class="de-res-top">
            <span class="ca-l">Kim nguyên bảo</span>
            <span class="ca-v green" id="de-cur-knb">0</span>
          </div>
          <div class="de-res-ctrl">
            <input type="number" id="de-knb-input" min="1" value="100" />
            <button type="button" class="btn sm" data-knb="100">+100</button>
            <button type="button" class="btn sm" data-knb="1000">+1000</button>
            <button type="button" class="btn sm" id="de-knb-add">+ KNB</button>
          </div>
        </div>
      </div>
    </div>

    <div id="de-pane-skill" class="hidden">
      <div class="row spread sk-head" style="margin-bottom:6px;font-size:12px;">
        <span>Điểm kỹ năng: <strong id="de-skill-pts">0</strong></span>
        <div class="de-pot-actions">
          <button type="button" class="btn sm" id="de-skill-high" title="Học và nâng tối đa cấp 20 cho kỹ năng 90, 120, 150">Học 90/120/150</button>
          <button type="button" class="btn sm" id="de-skill-suggest">Gợi ý</button>
          <button type="button" class="btn sm" id="de-skill-wash">Tẩy điểm</button>
        </div>
      </div>
      <div id="de-skill-grid"></div>
    </div>

    <div id="de-pane-equip" class="hidden">
      <div class="de-equip-wrap">
        <div class="row spread" style="width:100%;max-width:340px;">
          <span class="muted" style="font-size:11px;">15 ô trang bị</span>
          <button type="button" class="btn sm" id="de-gear-toggle">Đổi trang bị</button>
        </div>
        <div id="de-gear-panel" class="de-gear-panel hidden">
          <div class="de-gear-presets" id="de-gear-presets"></div>
          <div class="de-gear-sub" id="de-gear-sub"></div>
          <div class="de-gear-preview" id="de-gear-preview"></div>
          <div class="row spread">
            <span class="muted" style="font-size:11px;">Trang bị cũ sẽ bị xóa khi áp dụng.</span>
            <button type="button" class="btn sm" id="de-gear-apply">Áp dụng</button>
          </div>
        </div>
        <div class="de-equip-box">
          <div id="dev-edit-slots"></div>
        </div>
        <div class="muted de-equip-hint">Kéo đồ từ Hành trang vào ô để mặc; kéo ra Hành trang hoặc chuột phải để tháo.</div>
      </div>
    </div>

    <div id="de-suggest-box" class="de-suggest-box hidden"></div>
  </div>
  <div class="de-foot">
    <button type="button" class="btn" id="de-close">Đóng</button>
  </div>
</section>`;

/** Cửa sổ Dev chỉnh sửa nhân vật khác / bot chia 3 tab: Tiềm năng, Kỹ năng, Trang bị. */
export class DevEditWindow {
  private data: DevEditCharStateMsg | null = null;
  private activePot: Potential | null = null;
  private suggestKind: 'potential' | 'skills' | null = null;
  private suggestRoute: string | undefined;
  private gearOpen = false;
  private gearPreset: 'green' | 'hkmp' | GoldTier = 'green';
  private gearSuite: number | undefined;
  private gearWeaponId: string | undefined;

  constructor(parent: HTMLElement, private readonly ctx: HudContext) {
    mount(parent, HTML);
    dialogs.register(ID, {
      onClose: () => {
        showItemTip(null);
        showSkillTip(null);
        this.activePot = null;
        this.suggestKind = null;
      },
    });
    $('de-close').addEventListener('click', () => dialogs.toggle(ID, false));
    $('de-tab-pot').addEventListener('click', () => this.switchTab('pot'));
    $('de-tab-skill').addEventListener('click', () => this.switchTab('skill'));
    $('de-tab-equip').addEventListener('click', () => this.switchTab('equip'));

    document.querySelectorAll<HTMLButtonElement>('#de-pane-pot [data-pot]').forEach(btn => {
      btn.addEventListener('click', () => this.openPotPop(btn.dataset.pot as Potential));
    });
    $('de-pot-pop-close').addEventListener('click', () => {
      this.activePot = null;
      $('de-pot-pop').classList.add('hidden');
    });
    $('de-pot-ok').addEventListener('click', () => {
      const n = Math.floor(Number(($('de-pot-input') as HTMLInputElement).value) || 0);
      this.sendAddPotential(n);
    });
    document.querySelectorAll<HTMLButtonElement>('#de-pot-presets button').forEach(btn => {
      btn.addEventListener('click', () => {
        const raw = Number(btn.dataset.n);
        const n = raw < 0 ? (this.data?.progress.potentialPoints ?? 0) : raw;
        this.sendAddPotential(n);
      });
    });

    $('de-pot-suggest').addEventListener('click', () => this.toggleSuggest('potential'));
    $('de-skill-suggest').addEventListener('click', () => this.toggleSuggest('skills'));
    $('de-pot-wash').addEventListener('click', () => {
      if (!this.data) return;
      this.ctx.actions()?.devEditChar({ op: 'wash', targetId: this.data.targetId, what: 'potential' });
    });
    $('de-skill-wash').addEventListener('click', () => {
      if (!this.data) return;
      this.ctx.actions()?.devEditChar({ op: 'wash', targetId: this.data.targetId, what: 'skills' });
    });
    $('de-skill-high').addEventListener('click', () => {
      if (!this.data) return;
      this.ctx.actions()?.devEditChar({ op: 'learnHighSkills', targetId: this.data.targetId });
    });

    $('de-gear-toggle').addEventListener('click', () => {
      this.gearOpen = !this.gearOpen;
      this.renderGearPanel();
    });
    $('de-gear-apply').addEventListener('click', () => {
      if (!this.data) return;
      this.ctx.actions()?.devEditChar({
        op: 'replaceGear',
        targetId: this.data.targetId,
        preset: this.gearPreset,
        suite: this.gearSuite,
        weaponId: this.gearWeaponId,
      });
    });

    $('de-lv-apply').addEventListener('click', () => {
      if (!this.data) return;
      const level = Math.floor(Number(($('de-lv-input') as HTMLInputElement).value) || 0);
      if (level <= this.data.level || level > LEVEL.max) {
        this.ctx.notice(`Cấp mới phải lớn hơn ${this.data.level} và ≤ ${LEVEL.max}.`);
        return;
      }
      this.ctx.actions()?.devEditChar({ op: 'setLevel', targetId: this.data.targetId, level });
    });
    $('de-fortune-add').addEventListener('click', () => {
      if (!this.data) return;
      const amount = Math.floor(Number(($('de-fortune-input') as HTMLInputElement).value) || 0);
      if (amount > 0) this.ctx.actions()?.devEditChar({ op: 'addFortune', targetId: this.data.targetId, amount });
    });
    $('de-fortune-reset').addEventListener('click', () => {
      if (!this.data) return;
      this.ctx.actions()?.devEditChar({ op: 'addFortune', targetId: this.data.targetId, amount: null });
    });
    $('de-money-add').addEventListener('click', () => {
      if (!this.data) return;
      const amount = Math.floor(Number(($('de-money-input') as HTMLInputElement).value) || 0);
      if (amount > 0) this.ctx.actions()?.devEditChar({ op: 'addMoney', targetId: this.data.targetId, amount });
    });
    document.querySelectorAll<HTMLButtonElement>('[data-money]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!this.data) return;
        const amount = Number(btn.dataset.money);
        if (amount > 0) this.ctx.actions()?.devEditChar({ op: 'addMoney', targetId: this.data.targetId, amount });
      });
    });
    $('de-knb-add').addEventListener('click', () => {
      if (!this.data) return;
      const amount = Math.floor(Number(($('de-knb-input') as HTMLInputElement).value) || 0);
      if (amount > 0) this.ctx.actions()?.devEditChar({ op: 'addKnb', targetId: this.data.targetId, amount });
    });
    document.querySelectorAll<HTMLButtonElement>('[data-knb]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!this.data) return;
        const amount = Number(btn.dataset.knb);
        if (amount > 0) this.ctx.actions()?.devEditChar({ op: 'addKnb', targetId: this.data.targetId, amount });
      });
    });

    this.buildSlots();
    this.setupDropTarget();

    devEditState.watch(msg => {
      if (!msg) return;
      const switching = this.data?.targetId !== msg.targetId;
      this.data = msg;
      if (switching) {
        this.activePot = null;
        this.suggestKind = null;
        this.suggestRoute = undefined;
        this.gearOpen = false;
        this.gearSuite = undefined;
        this.gearWeaponId = undefined;
      }
      this.render();
      dialogs.toggle(ID, true);
    }, false);
  }

  private viewer(): ItemViewer | null {
    if (!this.data) return null;
    return {
      gender: this.data.gender,
      faction: this.data.faction,
      series: this.data.series,
      level: this.data.level,
      str: this.data.stats.str,
      dex: this.data.stats.dex,
      fortune: this.data.fortune,
    };
  }

  private switchTab(tab: 'pot' | 'skill' | 'equip'): void {
    this.suggestKind = null;
    showItemTip(null);
    showSkillTip(null);
    $(ID).classList.toggle('de-wide', tab === 'skill');
    $('de-tab-pot').classList.toggle('on', tab === 'pot');
    $('de-tab-skill').classList.toggle('on', tab === 'skill');
    $('de-tab-equip').classList.toggle('on', tab === 'equip');
    $('de-pane-pot').classList.toggle('hidden', tab !== 'pot');
    $('de-pane-skill').classList.toggle('hidden', tab !== 'skill');
    $('de-pane-equip').classList.toggle('hidden', tab !== 'equip');
    if (tab === 'equip') this.ctx.openBag();
    this.renderSuggest();
  }

  private openPotPop(stat: Potential): void {
    this.activePot = stat;
    this.suggestKind = null;
    this.renderSuggest();
    $('de-pot-pop-title').textContent = `Cộng ${POT_NAMES[stat]}`;
    $('de-pot-pop').classList.remove('hidden');
    const inp = $('de-pot-input') as HTMLInputElement;
    inp.max = String(Math.max(1, this.data?.progress.potentialPoints ?? 1));
    inp.focus();
  }

  private sendAddPotential(n: number): void {
    if (!this.data || !this.activePot || !(n > 0)) return;
    this.ctx.actions()?.devEditChar({
      op: 'addPotential',
      targetId: this.data.targetId,
      stat: this.activePot,
      n,
    });
  }

  private toggleSuggest(kind: 'potential' | 'skills'): void {
    this.suggestKind = this.suggestKind === kind ? null : kind;
    this.renderSuggest();
  }

  private buildSlots(): void {
    const box = $('dev-edit-slots');
    for (const [slot, left, top, w, h] of SLOT_BOXES) {
      const el = document.createElement('div');
      el.className = 'slot';
      el.dataset.slot = slot;
      Object.assign(el.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` });
      el.innerHTML = `<span class="slot-name">${SLOT_NAMES[slot]}</span>`;
      el.addEventListener('mouseenter', () => this.tip(this.data?.equip[slot], el, slot));
      el.addEventListener('mouseleave', () => showItemTip(null));
      el.addEventListener('contextmenu', e => {
        e.preventDefault();
        if (!this.data?.equip[slot]) return;
        showItemTip(null);
        this.ctx.actions()?.devEditChar({ op: 'unequipToBag', targetId: this.data.targetId, slot });
      });
      el.addEventListener('click', e => {
        if (e.button !== 0 || quickbarCarry.isActive()) return;
        const item = this.data?.equip[slot];
        const def = itemDef(item);
        if (!this.data || !item || !def) return;
        quickbarCarry.start({
          kind: 'dev-equip',
          targetId: this.data.targetId,
          slot,
          def,
          uid: item.uid,
          iconUrl: itemIconUrl(def),
          label: def.name,
          sourceEl: el,
        }, e.clientX, e.clientY);
      });
      box.appendChild(el);
    }
  }

  private tip(item: Item | undefined, el: HTMLElement, slot: EquipSlot): void {
    if (!item || !this.data) { showItemTip(null); return; }
    const active = wornActiveCount(this.data.equip, slot, seriesOf(this.data.series));
    showItemTip(itemDef(item), el, { item, active, slot });
  }

  private setupDropTarget(): void {
    const box = $('dev-edit-slots');
    const clearSlots = () => box.querySelectorAll<HTMLElement>('.slot').forEach(s => s.classList.remove('drop-ok', 'drop-bad'));
    const resolveTargetSlot = (payload: QuickbarCarryPayload, hitEl: Element | null): EquipSlot | null => {
      if (payload.kind !== 'item' || payload.source !== 'bag') return null;
      const slots = KIND_SLOTS[payload.def.kind];
      if (!slots.length) return null;
      const slotEl = hitEl?.closest<HTMLElement>('#dev-edit-slots .slot');
      const hovered = slotEl?.dataset.slot as EquipSlot | undefined;
      if (hovered && slots.includes(hovered)) return hovered;
      return slots.find(s => !this.data?.equip[s]) ?? slots[0];
    };

    quickbarCarry.registerTarget({
      onHover: (payload, _x, _y, hitEl) => {
        clearSlots();
        if (!this.data || !hitEl?.closest('#dev-edit-slots')) return false;
        if (payload.kind !== 'item' || payload.source !== 'bag') return false;
        const targetSlot = resolveTargetSlot(payload, hitEl);
        if (!targetSlot) return false;
        const viewer = this.viewer();
        const ok = !viewer || !equipError(payload.def, viewer, { ignorePotentials: true });
        const slotEl = box.querySelector<HTMLElement>(`.slot[data-slot="${targetSlot}"]`);
        slotEl?.classList.add(ok ? 'drop-ok' : 'drop-bad');
        return true;
      },
      onClear: () => clearSlots(),
      onDrop: (payload, _x, _y, hitEl) => {
        clearSlots();
        if (!this.data || !hitEl?.closest('#dev-edit-slots')) return false;
        if (payload.kind !== 'item' || payload.source !== 'bag') return false;
        const slots = KIND_SLOTS[payload.def.kind];
        if (!slots.length) {
          this.ctx.notice(`${payload.def.name} không phải trang bị.`);
          return true;
        }
        const slotEl = hitEl.closest<HTMLElement>('#dev-edit-slots .slot');
        const hovered = slotEl?.dataset.slot as EquipSlot | undefined;
        if (hovered && !slots.includes(hovered)) {
          this.ctx.notice(`Không thể đặt ${payload.def.name} vào ô ${SLOT_NAMES[hovered]}.`);
          return true;
        }
        this.ctx.actions()?.devEditChar({
          op: 'equipFromBag',
          targetId: this.data.targetId,
          bagIndex: payload.index,
          slot: hovered,
        });
        return true;
      },
    });
  }

  private render(): void {
    const d = this.data;
    if (!d) return;
    const camp = (d.camp || 'new') as Camp;
    const nameEl = $('de-name');
    nameEl.textContent = d.name;
    nameEl.style.color = CAMP_COLORS[camp] ?? '#ffffff';
    const fac = d.faction ? (FACTIONS[d.faction]?.name ?? d.faction) : 'Vô môn phái';
    $('de-sub').textContent = `Cấp ${d.level} · ${fac} · ${ELEMENT_NAMES[d.series] ?? d.series}`;
    $('de-extra').textContent = `${CAMP_NAMES[camp] ?? camp} · Tài phú: ${d.fortune.toLocaleString('vi-VN')}`;
    ($('de-face') as HTMLImageElement).src = assetUrl(`portraits/${portraitFaction(d.faction, d.series, d.gender as Gender)}.webp`);

    $('de-str').textContent = String(d.stats.str);
    $('de-dex').textContent = String(d.stats.dex);
    $('de-vit').textContent = String(d.stats.vit);
    $('de-eng').textContent = String(d.stats.eng);
    $('de-pot-pts').textContent = String(d.progress.potentialPoints);
    $('de-skill-pts').textContent = String(d.progress.skillPoints);
    ($('de-skill-high') as HTMLButtonElement).disabled = !d.faction || !FACTIONS[d.faction];
    $('de-cur-lv').textContent = String(d.level);
    const lvInp = $('de-lv-input') as HTMLInputElement;
    lvInp.min = String(Math.min(LEVEL.max, d.level + 1));
    if (Number(lvInp.value) <= d.level) lvInp.value = String(Math.min(LEVEL.max, d.level + 1));
    $('de-cur-fortune').textContent = d.fortune.toLocaleString('vi-VN');
    $('de-cur-money').textContent = moneyText(d.money);
    $('de-cur-knb').textContent = d.knb.toLocaleString('vi-VN');

    document.querySelectorAll<HTMLButtonElement>('#de-pane-pot [data-pot]').forEach(btn => {
      btn.disabled = d.progress.potentialPoints <= 0;
    });
    if (d.progress.potentialPoints <= 0) {
      this.activePot = null;
      $('de-pot-pop').classList.add('hidden');
    }

    this.renderSkills();
    this.renderSuggest();
    this.renderSlots();
    this.renderGearPanel();
  }

  private renderGearPanel(): void {
    const panel = $('de-gear-panel');
    const toggle = $('de-gear-toggle') as HTMLButtonElement;
    const d = this.data;
    toggle.disabled = !d?.faction || !FACTIONS[d.faction];
    if (!d || !this.gearOpen || !d.faction || !FACTIONS[d.faction]) {
      panel.classList.add('hidden');
      return;
    }
    panel.classList.remove('hidden');

    const presetsEl = $('de-gear-presets');
    const presetDefs: { id: 'green' | 'hkmp' | GoldTier; label: string }[] = [
      { id: 'green', label: 'Đồ xanh' },
      { id: 'hkmp', label: 'Hoàng Kim MP' },
      ...GOLD_TIERS.map(t => ({ id: t, label: GOLD_TIER_CONFIG[t].label })),
    ];
    presetsEl.replaceChildren(...presetDefs.map(p => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `btn sm${this.gearPreset === p.id ? ' on' : ''}`;
      b.textContent = p.label;
      b.addEventListener('click', () => {
        this.gearPreset = p.id;
        this.gearSuite = undefined;
        this.renderGearPanel();
      });
      return b;
    }));

    const subEl = $('de-gear-sub');
    const previewEl = $('de-gear-preview');
    const applyBtn = $('de-gear-apply') as HTMLButtonElement;
    const previewItems: { slot: EquipSlot; def: ItemDef; quality: 'magic' | 'gold' }[] = [];
    const reqLv = (item: ItemDef) => item.req.find(r => r[0] === 'requirelevel')?.[1] ?? 0;

    const addGreenFallback = (occupied: Set<EquipSlot>) => {
      const outfit = starterEquipment(d.faction, d.gender);
      for (const slot of MAGIC_SLOTS) {
        if (occupied.has(slot)) continue;
        const base = ITEMS[outfit[slot] ?? ''];
        const ok = FORGEABLE_ITEMS.filter(it =>
          KIND_SLOTS[it.kind]?.includes(slot)
          && !equipError(it, { faction: d.faction, gender: d.gender, series: d.series, level: d.level }, { ignorePotentials: true }),
        );
        const typed = slot !== 'weapon' && base ? ok.filter(it => it.kind === base.kind && it.type === base.type) : ok;
        const picked = (typed.length ? typed : ok).sort((a, b) => reqLv(b) - reqLv(a) || b.level - a.level)[0];
        if (picked) {
          occupied.add(slot);
          previewItems.push({ slot, def: picked, quality: 'magic' });
        }
      }
    };

    if (this.gearPreset === 'green') {
      const weaponsByType = new Map<string, ItemDef>();
      for (const it of FORGEABLE_ITEMS) {
        if (!KIND_SLOTS[it.kind]?.includes('weapon')) continue;
        if (equipError(it, { faction: d.faction, gender: d.gender, series: d.series, level: d.level }, { ignorePotentials: true })) continue;
        const key = `${it.kind}:${it.type ?? ''}`;
        const prev = weaponsByType.get(key);
        if (!prev || reqLv(it) > reqLv(prev) || (reqLv(it) === reqLv(prev) && it.level > prev.level)) {
          weaponsByType.set(key, it);
        }
      }
      const weapons = [...weaponsByType.values()];
      if (!this.gearWeaponId || !weapons.some(w => w.id === this.gearWeaponId)) {
        this.gearWeaponId = weapons[0]?.id;
      }
      subEl.replaceChildren(...weapons.map(w => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `btn sm${this.gearWeaponId === w.id ? ' on' : ''}`;
        b.textContent = w.name;
        b.addEventListener('click', () => {
          this.gearWeaponId = w.id;
          this.renderGearPanel();
        });
        return b;
      }));
      const occupied = new Set<EquipSlot>();
      const pickedWeapon = this.gearWeaponId ? ITEMS[this.gearWeaponId] : undefined;
      if (pickedWeapon) {
        occupied.add('weapon');
        previewItems.push({ slot: 'weapon', def: pickedWeapon, quality: 'magic' });
      }
      addGreenFallback(occupied);
    } else if (this.gearPreset === 'hkmp') {
      const suites = factionSuites(d.faction, d.gender, false);
      if (suites.length && !suites.some(s => s.suite === this.gearSuite)) {
        this.gearSuite = suites[0].suite;
      }
      subEl.replaceChildren(...(suites.length > 1 ? suites.map(s => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `btn sm${this.gearSuite === s.suite ? ' on' : ''}`;
        b.textContent = s.name;
        b.addEventListener('click', () => {
          this.gearSuite = s.suite;
          this.renderGearPanel();
        });
        return b;
      }) : []));
      const chosen = suites.find(s => s.suite === this.gearSuite) ?? suites[0];
      const occupied = new Set<EquipSlot>();
      if (chosen) {
        for (const def of chosen.pieces) {
          const slots = KIND_SLOTS[def.kind];
          if (!slots?.length) continue;
          const slot = slots.find(s => !occupied.has(s)) ?? slots[0];
          occupied.add(slot);
          previewItems.push({ slot, def, quality: 'gold' });
        }
        addGreenFallback(occupied);
      }
    } else {
      const sx = sexOf(d.gender);
      const suites = goldTierSuites(this.gearPreset, d.faction).filter(s =>
        s.pieces.every(p => !p.sex || p.sex === sx),
      );
      if (suites.length && !suites.some(s => s.suite === this.gearSuite)) {
        this.gearSuite = suites[0].suite;
      }
      subEl.replaceChildren(...(suites.length > 1 ? suites.map(s => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `btn sm${this.gearSuite === s.suite ? ' on' : ''}`;
        b.textContent = s.name;
        b.addEventListener('click', () => {
          this.gearSuite = s.suite;
          this.renderGearPanel();
        });
        return b;
      }) : []));
      const chosen = suites.find(s => s.suite === this.gearSuite) ?? suites[0];
      const occupied = new Set<EquipSlot>();
      if (chosen) {
        for (const def of chosen.pieces) {
          const slots = KIND_SLOTS[def.kind];
          if (!slots?.length) continue;
          const slot = slots.find(s => !occupied.has(s)) ?? slots[0];
          occupied.add(slot);
          previewItems.push({ slot, def, quality: 'gold' });
        }
      }
    }

    if (!previewItems.length) {
      previewEl.innerHTML = '<div class="muted">Không có bộ trang bị phù hợp cho môn phái này.</div>';
      applyBtn.disabled = true;
      return;
    }
    applyBtn.disabled = false;
    previewEl.replaceChildren(...previewItems.map(({ slot, def, quality }) => {
      const row = document.createElement('div');
      row.className = `de-gear-item q-${quality}`;
      row.innerHTML = `<img src="${itemIconUrl(def)}" alt="" /><span class="de-gslot">${SLOT_NAMES[slot]}</span><span class="de-gname">${def.name}</span>`;
      row.addEventListener('mouseenter', () => showItemTip(def, row, { slot }));
      row.addEventListener('mouseleave', () => showItemTip(null));
      return row;
    }));
  }

  private shownLevel(d: DevEditCharStateMsg, id: number): { total: number; base: number; bonus: number } {
    const s = getSkill(id);
    if (s?.inactive) return { total: 0, base: 0, bonus: 0 };
    const raw = d.skills[id] ?? 0;
    const base = raw <= 0 && s?.pack === 'common' ? 1 : raw;
    const bonus = base > 0 ? (d.skillBonus[id] ?? 0) : 0;
    return { total: base + bonus, base, bonus };
  }

  private skillCell(d: DevEditCharStateMsg, s: SkillDef, tier: string): HTMLElement {
    const shown = this.shownLevel(d, s.id);
    const level = shown.base;
    const isCommon = s.pack === 'common';
    const el = document.createElement('div');
    el.className = `sk-cell ${CATEGORY_CLASS[skillCategory(s)]}${!s.inactive && (level > 0 || isCommon) ? '' : ' unlearned'}`;
    el.innerHTML = '<div class="sk-ico"><img alt="" draggable="false"/></div><div class="sk-foot"><span class="lv"></span><button type="button" class="sk-add">+</button></div>';
    const ico = el.querySelector('.sk-ico') as HTMLElement;
    const img = el.querySelector('img') as HTMLImageElement;
    if (s.icon) img.src = skillIconUrl(s); else img.remove();
    const lv = el.querySelector('.lv') as HTMLElement;
    lv.textContent = String(shown.total);
    lv.classList.toggle('boosted', shown.bonus > 0);
    if (shown.bonus > 0) lv.title = `Cấp học ${shown.base} + ${shown.bonus} từ trang bị`;
    const add = el.querySelector('.sk-add') as HTMLButtonElement;
    if (isCommon || s.inactive) {
      add.remove();
    } else {
      const err = raiseError(s.id, d.skills, d.level, d.progress.skillPoints);
      add.classList.toggle('off', !!err);
      add.title = err ?? 'Cộng 1 điểm kỹ năng';
      add.addEventListener('mousedown', e => e.stopPropagation());
      add.addEventListener('dblclick', e => e.stopPropagation());
      add.addEventListener('click', e => {
        e.stopPropagation();
        if (err) { this.ctx.notice(err); return; }
        this.ctx.actions()?.devEditChar({ op: 'raiseSkill', targetId: d.targetId, skill: s.id });
      });
    }
    const tagText = TIER_TAGS[tier];
    if (tagText) {
      const tag = document.createElement('span');
      tag.className = `tag${tier === 'Thất truyền' ? ' lost' : ''}`;
      tag.textContent = tagText;
      tag.title = tier;
      ico.appendChild(tag);
    }
    el.addEventListener('mouseenter', () => showSkillTip(s.id, el, tier));
    el.addEventListener('mouseleave', () => showSkillTip(null));
    return el;
  }

  /** Lưới kỹ năng theo cột cấp (10..180) giống hệt SkillsWindow. */
  private renderSkills(): void {
    const d = this.data;
    const grid = $('de-skill-grid');
    if (!d) { grid.replaceChildren(); return; }
    const tiers = learnTiers(d.faction);
    const other = [...tiers.filter(t => !COLUMN_LEVELS.includes(t.level)), ...learnTiers('common')]
      .flatMap(t => t.skills.map(id => ({ id, tier: t.label })));
    const columns = [
      { label: '0', ids: [...other, { id: BASIC_SKILL, tier: 'Thông dụng' }] },
      ...COLUMN_LEVELS.map(level => ({
        label: String(level),
        ids: tiers.filter(t => t.level === level).flatMap(t => t.skills.map(id => ({ id, tier: t.label }))),
      })),
    ];
    const known = (id: number) => {
      const s = getSkill(id);
      return !!s && (d.skills[id] !== undefined || !!s.inactive);
    };
    grid.replaceChildren(...columns.filter(c => c.ids.some(e => known(e.id))).map(col => {
      const el = document.createElement('div');
      el.className = 'sk-col';
      const head = document.createElement('div');
      head.className = 'sk-col-head';
      head.textContent = col.label;
      el.append(head, ...col.ids.filter(e => known(e.id)).map(e => this.skillCell(d, getSkill(e.id)!, e.tier)));
      return el;
    }));
  }

  private renderSuggest(): void {
    const box = $('de-suggest-box');
    const d = this.data;
    if (!d || !this.suggestKind) {
      box.classList.add('hidden');
      box.replaceChildren();
      return;
    }
    box.classList.remove('hidden');
    if (!d.faction || !FACTIONS[d.faction]) {
      box.innerHTML = '<div class="muted">Nhân vật chưa gia nhập môn phái để dùng Gợi ý.</div>';
      return;
    }
    const routes = skillRoutes(d.faction);
    if (this.suggestKind === 'skills') {
      const plan = planSkills(d.faction, this.suggestRoute, d.skills, d.level, d.progress.skillPoints);
      const current = plan.route?.id;
      box.innerHTML = `<div class="de-pot-actions">${routes.map(r => `<button type="button" class="btn sm${r.id === current ? ' on' : ''}" data-route="${r.id}">${r.name}</button>`).join('')}</div>
        <table><thead><tr><th>Kỹ năng</th><th>Hiện → Đề xuất</th></tr></thead><tbody>${plan.rows.map(r =>
          `<tr class="${r.to > r.before ? 'up' : ''}"><td>${getSkill(r.id)?.name ?? r.id}</td><td>${r.before} → <b>${r.to}</b></td></tr>`).join('')}</tbody></table>
        <div class="row spread"><span>Cộng <b>${plan.spent}</b> · còn <b>${plan.remaining}</b></span><button type="button" class="btn sm" id="de-sg-apply" ${plan.spent ? '' : 'disabled'}>Đồng ý</button></div>`;
      this.wireSuggestActions(box, 'skills', current);
      return;
    }
    const viewer = this.viewer()!;
    const pot = planPotential(
      d.faction,
      this.suggestRoute,
      d.skills,
      d.progress.added,
      { str: d.stats.str, dex: d.stats.dex },
      itemNeeds(d.equip, [], viewer),
      d.progress.potentialPoints,
    );
    const current = pot.route?.id;
    box.innerHTML = `<div class="de-pot-actions">${routes.map(r => `<button type="button" class="btn sm${r.id === current ? ' on' : ''}" data-route="${r.id}">${r.name}</button>`).join('')}</div>
      <table><thead><tr><th>Tiềm năng</th><th>Tỷ lệ</th><th>Cộng thêm</th></tr></thead><tbody>${POTENTIALS.map(k =>
        `<tr class="${pot.add[k] ? 'up' : ''}"><td>${POT_NAMES[k]}</td><td>${pot.weights[k]}%</td><td><b>+${pot.add[k]}</b></td></tr>`).join('')}</tbody></table>
      <div class="row spread"><span>Cộng <b>${pot.spent}</b> · còn <b>${pot.remaining}</b></span><button type="button" class="btn sm" id="de-sg-apply" ${pot.spent ? '' : 'disabled'}>Đồng ý</button></div>`;
    this.wireSuggestActions(box, 'potential', current);
  }

  private wireSuggestActions(box: HTMLElement, kind: 'skills' | 'potential', route: string | undefined): void {
    box.querySelectorAll<HTMLButtonElement>('[data-route]').forEach(b => {
      b.addEventListener('click', () => {
        this.suggestRoute = b.dataset.route;
        this.renderSuggest();
      });
    });
    box.querySelector('#de-sg-apply')?.addEventListener('click', () => {
      if (!this.data) return;
      this.ctx.actions()?.devEditChar({ op: 'suggest', targetId: this.data.targetId, kind, route });
    });
  }

  private renderSlots(): void {
    const d = this.data;
    if (!d) return;
    const viewer = this.viewer();
    document.querySelectorAll<HTMLElement>('#dev-edit-slots .slot').forEach(el => {
      const item = d.equip[el.dataset.slot as EquipSlot];
      const def = itemDef(item);
      setSlotIcon(el, def, {
        quality: item?.q,
        wearable: def && viewer ? !equipError(def, viewer, { ignorePotentials: true }) : undefined,
      });
    });
  }
}
