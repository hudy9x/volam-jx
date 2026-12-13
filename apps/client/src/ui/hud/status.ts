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
  private readonly elixirNodes = new Map<string, ElixirNode>();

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

    const now = Date.now();
    const statsData = progress.get();
    const entries: Array<{ key: string; src: string; label: string; remSec: number; title: string }> = [];

    const exp = statsData?.expBuff;
    if (exp && exp.until > now) {
      const remSec = Math.max(1, Math.ceil((exp.until - now) / 1000));
      const iconName = exp.tier === 'special' ? 'items/xiancaolu-sp.webp' : 'items/xiancaolu.webp';
      const label = exp.tier === 'special' ? 'Tiên Thảo Lộ đặc biệt' : 'Tiên Thảo Lộ';
      entries.push({
        key: 'exp',
        src: assetUrl(iconName),
        label,
        remSec,
        title: `${label} (×${exp.mul} kinh nghiệm)\nCòn lại: ${fmtFullTime(remSec)}`,
      });
    }

    const luckMeta: ReadonlyArray<{ kind: 'guihuajiu' | 'tianshanyulu'; label: string; icon: string }> = [
      { kind: 'guihuajiu', label: 'Quế Hoa Tửu', icon: 'items/guihuajiu.webp' },
      { kind: 'tianshanyulu', label: 'Thiên Sơn Bảo Lộ', icon: 'items/tianshanyulu.webp' },
    ];
    for (const meta of luckMeta) {
      const entry = statsData?.luckBuffs?.[meta.kind];
      if (!entry || entry.until <= now || entry.luck <= 0) continue;
      const remSec = Math.max(1, Math.ceil((entry.until - now) / 1000));
      entries.push({
        key: meta.kind,
        src: assetUrl(meta.icon),
        label: meta.label,
        remSec,
        title: `${meta.label} (+${entry.luck} May mắn)\nCòn lại: ${fmtFullTime(remSec)}`,
      });
    }

    const nextElixirSig = entries.map(e => `${e.key}|${e.src}|${e.remSec}|${e.title}`).join(';');
    if (nextElixirSig !== this.elixirSig) {
      this.elixirSig = nextElixirSig;
      const activeKeys = new Set(entries.map(e => e.key));
      for (const [k, node] of this.elixirNodes) {
        if (!activeKeys.has(k)) {
          node.el.remove();
          this.elixirNodes.delete(k);
        }
      }
      entries.forEach((e, idx) => {
        let node = this.elixirNodes.get(e.key);
        if (!node) {
          const box = document.createElement('div');
          box.className = 'st-icon elixir';
          const img = document.createElement('img');
          img.src = e.src;
          img.alt = e.label;
          const badge = document.createElement('span');
          box.append(img, badge);
          this.elixirEl.appendChild(box);
          node = { el: box, img, badge, src: e.src };
          this.elixirNodes.set(e.key, node);
        }
        if (node.src !== e.src) {
          node.src = e.src;
          node.img.src = e.src;
        }
        if (node.img.alt !== e.label) node.img.alt = e.label;
        const badgeText = fmtBadge(e.remSec);
        if (node.badge.textContent !== badgeText) node.badge.textContent = badgeText;
        if (node.el.title !== e.title) node.el.title = e.title;
        if (this.elixirEl.children[idx] !== node.el) {
          this.elixirEl.insertBefore(node.el, this.elixirEl.children[idx] ?? null);
        }
      });
    }
  }
}
