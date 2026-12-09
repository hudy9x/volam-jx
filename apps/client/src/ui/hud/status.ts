import { SKILL_CATEGORY_NAMES, SkillStyle, TK_ALL_ITEMS, getSkill, skillCategory, specialPointLabel, stateLines, weaponOk, type ItemDef } from '@vltk/shared';
import type { ActorState } from '../../state/actor';
import { progress } from '../../state/progress';
import { skillbar } from '../../state/skillbar';
import { mount } from '../kit/dom';
import './status.css';
import { assetUrl } from '../../art/assets';

const TK_BUFF_BY_STATE = new Map<number, ItemDef>(
  TK_ALL_ITEMS.flatMap(it => (it.tkItem?.kind === 'buff' ? [[it.tkItem.stateId, it] as const] : [])),
);

function fmtBadge(sec: number): string {
  if (sec >= 3600) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return `${h}h${String(m).padStart(2, '0')}`;
  }
  if (sec >= 60) return `${Math.ceil(sec / 60)}p`;
  return `${sec}s`;
}

function fmtFullTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [h, m, s].map(v => String(v).padStart(2, '0')).join(':');
}

interface StateNode {
  el: HTMLElement;
  img?: HTMLImageElement;
  badge?: HTMLSpanElement;
  src: string;
}

interface ElixirNode {
  el: HTMLElement;
  img: HTMLImageElement;
  badge: HTMLSpanElement;
  src: string;
}

/** Own bùa lợi / bùa hại under the portrait: icon + seconds left, and active Tiên Thảo Lộ countdown below them. */
export class StatusIcons {
  private readonly el: HTMLElement;
  private readonly elixirEl: HTMLElement;
  private sig = '';
  private elixirSig = '';
  private stateNodes = new Map<string, StateNode>();
  private elixirNode: ElixirNode | null = null;

  constructor(parent: HTMLElement) {
    const wrap = mount(parent, '<div id="hud-top-status"><div id="hud-states"></div><div id="hud-elixir"></div></div>');
    this.el = wrap.querySelector('#hud-states')!;
    this.elixirEl = wrap.querySelector('#hud-elixir')!;
  }

  update(self: ActorState): void {
    const ids = [...(self.states ?? [])], ends = [...(self.stateEnds ?? [])];
    const stateSet = new Set(ids);
    const nowSec = Date.now() / 1000;
    const left = ends.map(e => (e ? Math.max(0, Math.ceil(e - nowSec)) : -1));
    const sp = self.sp ?? 0, spMax = self.spMax ?? 0;

    // Active passive skills (learned level > 0 and matching current weapon if weapon-restricted).
    const passives: Array<{ id: number; lv: number }> = [];
    for (const [idStr, rawLv] of Object.entries(skillbar.levels)) {
      const id = Number(idStr);
      if (stateSet.has(id) || rawLv <= 0 || skillbar.isLocked(id)) continue;
      const s = getSkill(id);
      if (!s || s.inactive || s.style !== SkillStyle.Passive || !s.icon) continue;
      if (!weaponOk(s, skillbar.weapon)) continue;
      passives.push({ id, lv: skillbar.levelOf(id) });
    }
    passives.sort((a, b) => a.id - b.id);

    const sig = `${ids.join(',')}|${left.join(',')}|${passives.map(p => `${p.id}:${p.lv}`).join(',')}|${sp}/${spMax}`;
    if (sig !== this.sig) {
      this.sig = sig;
      const items: Array<{
        key: string;
        className: string;
        src: string;
        alt: string;
        badgeText: string;
        badgeClass: string;
        title: string;
      }> = [];

      for (const { id, lv } of passives) {
        const s = getSkill(id)!;
        const hasSp = !!s.attrs?.special_point_base;
        const lines = [
          `${s.name} · Bị động (cấp ${lv})`,
          ...(hasSp && spMax > 0 ? [`${specialPointLabel(s.id)} hiện có: ${sp} / ${spMax} tầng`] : []),
          ...stateLines(s, lv),
        ];
        items.push({
          key: `p:${id}`,
          className: `st-icon passive${hasSp ? ' sp' : ''}`,
          src: s.icon ? assetUrl(`${s.icon}.webp`) : '',
          alt: s.name,
          badgeText: hasSp && spMax > 0 ? String(sp) : '',
          badgeClass: 'sp-count',
          title: lines.join('\n'),
        });
      }

      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        const s = getSkill(id);
        const tkItem = s ? undefined : TK_BUFF_BY_STATE.get(id);
        const cat = s ? skillCategory(s) : 'buff';
        const iconPath = s?.icon ?? tkItem?.icon;
        items.push({
          key: `s:${id}`,
          className: `st-icon${cat === 'buff' || cat === 'support' ? '' : ' debuff'}`,
          src: iconPath ? assetUrl(`${iconPath}.webp`) : '',
          alt: '',
          badgeText: left[i] >= 0 ? `${left[i]}` : '',
          badgeClass: '',
          title: s
            ? [`${s.name} · ${cat === 'debuff' || cat === 'attack' ? 'Bùa hại' : SKILL_CATEGORY_NAMES[cat]}`, ...stateLines(s, 10)].join('\n')
            : tkItem
              ? `${tkItem.name}\n${tkItem.desc}`
              : `#${id}`,
        });
      }

      const activeKeys = new Set(items.map(it => it.key));
      for (const [key, node] of this.stateNodes) {
        if (!activeKeys.has(key)) {
          node.el.remove();
          this.stateNodes.delete(key);
        }
      }

      for (let idx = 0; idx < items.length; idx++) {
        const item = items[idx];
        let node = this.stateNodes.get(item.key);
        if (!node) {
          node = { el: document.createElement('div'), src: '' };
          this.stateNodes.set(item.key, node);
        }
        if (node.el.className !== item.className) node.el.className = item.className;
        if (node.el.title !== item.title) node.el.title = item.title;

        if (item.src) {
          if (!node.img) {
            node.img = document.createElement('img');
            node.el.prepend(node.img);
          }
          if (node.src !== item.src) {
            node.src = item.src;
            node.img.src = item.src;
          }
          if (node.img.alt !== item.alt) node.img.alt = item.alt;
        } else if (node.img) {
          node.img.remove();
          node.img = undefined;
          node.src = '';
        }

        if (item.badgeText) {
          if (!node.badge) {
            node.badge = document.createElement('span');
            node.el.appendChild(node.badge);
          }
          if (node.badge.className !== item.badgeClass) node.badge.className = item.badgeClass;
          if (node.badge.textContent !== item.badgeText) node.badge.textContent = item.badgeText;
        } else if (node.badge) {
          node.badge.remove();
          node.badge = undefined;
        }

        if (this.el.children[idx] !== node.el) {
          this.el.insertBefore(node.el, this.el.children[idx] ?? null);
        }
      }
    }

    const exp = progress.get()?.expBuff;
    const remSec = exp && exp.until > Date.now() ? Math.max(1, Math.ceil((exp.until - Date.now()) / 1000)) : 0;
    const nextElixirSig = remSec > 0 ? `${exp!.tier}|${exp!.mul}|${remSec}` : '';
    if (nextElixirSig !== this.elixirSig) {
      this.elixirSig = nextElixirSig;
      if (remSec <= 0) {
        if (this.elixirNode) {
          this.elixirNode.el.remove();
          this.elixirNode = null;
        }
        return;
      }
      const iconName = exp!.tier === 'special' ? 'items/xiancaolu-sp.webp' : 'items/xiancaolu.webp';
      const label = exp!.tier === 'special' ? 'Tiên Thảo Lộ đặc biệt' : 'Tiên Thảo Lộ';
      const src = assetUrl(iconName);
      if (!this.elixirNode) {
        const box = document.createElement('div');
        box.className = 'st-icon elixir';
        const img = document.createElement('img');
        img.src = src;
        img.alt = label;
        const badge = document.createElement('span');
        box.append(img, badge);
        this.elixirEl.appendChild(box);
        this.elixirNode = { el: box, img, badge, src };
      }
      if (this.elixirNode.src !== src) {
        this.elixirNode.src = src;
        this.elixirNode.img.src = src;
      }
      if (this.elixirNode.img.alt !== label) this.elixirNode.img.alt = label;
      const badgeText = fmtBadge(remSec);
      if (this.elixirNode.badge.textContent !== badgeText) this.elixirNode.badge.textContent = badgeText;
      const title = `${label} (×${exp!.mul} kinh nghiệm)\nCòn lại: ${fmtFullTime(remSec)}`;
      if (this.elixirNode.el.title !== title) this.elixirNode.el.title = title;
    }
  }
}
