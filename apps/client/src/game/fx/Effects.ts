import Phaser from 'phaser';
import { getSkill, type FxEvent } from '@vltk/shared';
import { ui, uiPx, textResolution, zoomPlate } from '../display';
import type { ActorView } from '../actors/ActorView';
import { SkillFx } from './SkillFx';
import type { CrowdLodState } from '../crowdLod';
import { fxSound } from '../audio/fxSounds';

/** Turns server fx events into skill effects (SkillFx) and floating numbers. */
/** Cold / poison floating labels; stun is drawn as a persistent head glow. */
const CTL_TEXT = { slow: 'Chậm', poison: 'Trúng độc' } as const;
const CTL_COLOR = { slow: '#8fd8ff', poison: '#8fe34a' } as const;

const DMG_FONT_KEY = 'dmg-font';
const DMG_FONT_TEX = 'dmg-font-tex';
const DMG_FONT_CHARS = '0123456789+-!,. ';
const DMG_CELL_W = 28;
const DMG_CELL_H = 38;

export const MAX_ACTIVE_FLOATS = 42;
export const SOFT_CROWD_FLOATS = 22;
export const DMG_AGG_WINDOW_MS = 180;
export const DMG_COLOR_NORMAL = '#dc352e';
export const DMG_COLOR_CRIT = '#ff8c1a';
export const DMG_COLOR_DOT = '#7ee06a';
const FLOAT_DURATION_MS = 900;
const FLOAT_RISE_PX = 42;
const MAX_BITMAP_POOL = 48;
const MAX_TEXT_POOL = 24;

export function resolveDamageColor(crit: boolean, dot: boolean): string {
  if (dot) return DMG_COLOR_DOT;
  return crit ? DMG_COLOR_CRIT : DMG_COLOR_NORMAL;
}

/** True when a floating label only uses digits/punctuation covered by the shared BitmapFont atlas. */
export function isNumericFloatText(value: string): boolean {
  return /^[0-9+\-!,. ]+$/.test(value);
}

/** Crowd-control gate for floating numbers so 69-player battles do not flood texImage2D / overdraw. */
export function shouldSpawnFloatText(activeCount: number, priority: boolean): boolean {
  if (priority) return true;
  return activeCount < SOFT_CROWD_FLOATS;
}

function parseHexColor(color: string): number {
  return color.startsWith('#') ? Number.parseInt(color.slice(1), 16) : 0xffffff;
}

function ensureDamageFont(scene: Phaser.Scene): boolean {
  if (scene.cache?.bitmapFont?.exists?.(DMG_FONT_KEY)) return true;
  if (typeof document === 'undefined' || !scene.textures?.addCanvas) return false;
  if (!scene.textures.exists(DMG_FONT_TEX)) {
    const canvas = document.createElement('canvas');
    canvas.width = DMG_CELL_W * DMG_FONT_CHARS.length;
    canvas.height = DMG_CELL_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.font = '26px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 4;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < DMG_FONT_CHARS.length; i++) {
      const ch = DMG_FONT_CHARS[i];
      const cx = i * DMG_CELL_W + DMG_CELL_W / 2;
      const cy = DMG_CELL_H / 2 + 1;
      ctx.strokeText(ch, cx, cy);
      ctx.fillText(ch, cx, cy);
    }
    scene.textures.addCanvas(DMG_FONT_TEX, canvas);
  }
  const data = Phaser.GameObjects.RetroFont.Parse(scene, {
    image: DMG_FONT_TEX,
    width: DMG_CELL_W,
    height: DMG_CELL_H,
    chars: DMG_FONT_CHARS,
    charsPerRow: DMG_FONT_CHARS.length,
    'offset.x': 0,
    'offset.y': 0,
    'spacing.x': 0,
    'spacing.y': 0,
    lineSpacing: 0,
  });
  scene.cache.bitmapFont.add(DMG_FONT_KEY, data);
  return true;
}

type FloatCategory = 'dmg' | 'other';

interface ActiveFloat {
  obj: Phaser.GameObjects.BitmapText | Phaser.GameObjects.Text;
  isBitmap: boolean;
  category: FloatCategory;
  startY: number;
  rise: number;
  elapsed: number;
  priority: boolean;
}

interface PendingDamage {
  id: string;
  dmg: number;
  crit: boolean;
  dot: boolean;
  elapsed: number;
}

export class Effects {
  readonly skills: SkillFx;
  private activeFloats: ActiveFloat[] = [];
  private bitmapPool: Phaser.GameObjects.BitmapText[] = [];
  private textPool: Phaser.GameObjects.Text[] = [];
  private pendingDmg = new Map<string, PendingDamage>();
  private showDamageNumbers = true;

  constructor(
    private scene: Phaser.Scene,
    private views: Map<string, ActorView>,
    private selfId: string,
    private onSelfCast: (skillId: number) => void,
  ) {
    this.skills = new SkillFx(scene, id => views.get(id), selfId);
    ensureDamageFont(scene);
  }

  setCrowdLod(lod: CrowdLodState): void {
    this.skills.setCrowdLod(lod);
  }

  private clearFloatsByCategory(category: FloatCategory): void {
    let write = 0;
    for (let i = 0; i < this.activeFloats.length; i++) {
      const f = this.activeFloats[i];
      if (f.category === category) this.recycleFloat(f);
      else this.activeFloats[write++] = f;
    }
    this.activeFloats.length = write;
  }

  setShowDamageNumbers(on: boolean): void {
    this.showDamageNumbers = on;
    if (!on) {
      this.pendingDmg.clear();
      if (this.activeFloats.length > 0) this.clearFloatsByCategory('dmg');
    }
  }

  handle(events: FxEvent[]): void {
    const actor = (id: string) => {
      const v = this.views.get(id);
      return v && { kind: v.state.kind, sprite: v.state.sprite, gender: v.state.gender, mounted: v.state.mounted, x: v.x, y: v.y };
    };
    for (const e of events) {
      if (e.t === 'cast') {
        if (e.id === this.selfId) this.onSelfCast(e.skill);
        const castForm = getSkill(e.skill)?.form;
        if (castForm === 13 || castForm === 11) this.views.get(e.id)?.onBlinkCast(e.x, e.y);
      }
      fxSound(e, actor);
      if (this.skills.handle(e)) continue;
      switch (e.t) {
        case 'hit': {
          if (!this.showDamageNumbers) break;
          const view = this.views.get(e.id);
          if (!view || view.state.kind !== 'monster') break;
          const isSelf = view.id === this.selfId;
          if (e.miss) { this.floatText(view, 'Trượt', '#c8c8c8', 14, 0, isSelf, 'dmg'); break; }
          if (e.fatal) this.floatText(view, 'Chí tử!', DMG_COLOR_CRIT, 16, -22, true, 'dmg');
          const shownDmg = Math.floor(e.dmg);
          if (shownDmg <= 0) break;
          const dot = !!e.dot;
          const crit = !!e.crit && !dot;
          const key = `${e.id}:${dot ? 'dot' : crit ? 'crit' : 'norm'}`;
          const prev = this.pendingDmg.get(key);
          if (prev) {
            prev.dmg += shownDmg;
          } else {
            this.pendingDmg.set(key, { id: e.id, dmg: shownDmg, crit, dot, elapsed: 0 });
          }
          break;
        }
        case 'ctl': { // choáng / chậm / độc started (formulas/effects.ts)
          if (e.kind === 'stun') break; // Actor.ctl drives the persistent glow above the head.
          const view = this.views.get(e.id);
          if (view) this.floatText(view, CTL_TEXT[e.kind], CTL_COLOR[e.kind], 13, -36, view.id === this.selfId);
          break;
        }
        case 'heal': {
          if (!this.showDamageNumbers) break;
          const view = this.views.get(e.id);
          if (view) this.floatText(view, `+${e.v}`, '#5dff7a', 16, 0, view.id === this.selfId, 'dmg');
          break;
        }
        case 'st': break; // state icons are shown on the HUD without floating world text
        case 'die':
          this.flushPendingFor(e.id);
          break; // the die animation comes from the actor state
        case 'lvup': {
          const view = this.views.get(e.id);
          if (view) this.floatText(view, `Thăng cấp ${e.level}!`, '#ffe14d', 20, -30, true);
          break;
        }
      }
    }
  }

  private emitDamageFloat(entry: PendingDamage): void {
    if (!this.showDamageNumbers) return;
    const view = this.views.get(entry.id);
    if (!view || view.state.kind !== 'monster') return;
    const shownDmg = Math.floor(entry.dmg);
    if (shownDmg <= 0) return;
    const isSelf = view.id === this.selfId;
    this.floatText(
      view,
      entry.crit ? `${shownDmg}!` : `${shownDmg}`,
      this.damageColor(view, entry.crit, entry.dot),
      entry.crit ? 22 : 16,
      0,
      isSelf || entry.crit,
      'dmg',
    );
  }

  private flushPendingFor(id: string): void {
    for (const [key, entry] of this.pendingDmg) {
      if (entry.id !== id) continue;
      this.pendingDmg.delete(key);
      this.emitDamageFloat(entry);
    }
  }

  update(dtMs = 16.67): void {
    this.skills.update();
    const step = Math.max(0, dtMs);
    if (this.pendingDmg.size > 0) {
      for (const [key, entry] of this.pendingDmg) {
        entry.elapsed += step;
        if (entry.elapsed >= DMG_AGG_WINDOW_MS) {
          this.pendingDmg.delete(key);
          this.emitDamageFloat(entry);
        }
      }
    }
    if (this.activeFloats.length === 0) return;
    let write = 0;
    for (let i = 0; i < this.activeFloats.length; i++) {
      const f = this.activeFloats[i];
      f.elapsed += step;
      if (f.elapsed >= FLOAT_DURATION_MS) {
        this.recycleFloat(f);
        continue;
      }
      const t = f.elapsed / FLOAT_DURATION_MS;
      const easeOut = 1 - Math.pow(1 - t, 3);
      f.obj.setY(f.startY - f.rise * easeOut).setAlpha(1 - t);
      this.activeFloats[write++] = f;
    }
    this.activeFloats.length = write;
  }

  private damageColor(_view: ActorView, crit: boolean, dot: boolean): string {
    return resolveDamageColor(crit, dot);
  }

  private recycleFloat(f: ActiveFloat): void {
    f.obj.setVisible(false);
    if (f.isBitmap) {
      if (this.bitmapPool.length < MAX_BITMAP_POOL) this.bitmapPool.push(f.obj as Phaser.GameObjects.BitmapText);
      else f.obj.destroy();
    } else {
      if (this.textPool.length < MAX_TEXT_POOL) this.textPool.push(f.obj as Phaser.GameObjects.Text);
      else f.obj.destroy();
    }
  }

  private floatText(view: ActorView, value: string, color: string, size: number, dy = 0, priority = false, category: FloatCategory = 'other'): void {
    if (!shouldSpawnFloatText(this.activeFloats.length, priority)) return;
    if (this.activeFloats.length >= MAX_ACTIVE_FLOATS) {
      const evictIdx = this.activeFloats.findIndex(f => !f.priority);
      if (evictIdx === -1) return;
      const [evicted] = this.activeFloats.splice(evictIdx, 1);
      this.recycleFloat(evicted);
    }

    const s = zoomPlate().textScale;
    const x = Math.round(view.x + (Math.random() - 0.5) * 24 * s);
    const startY = Math.round(view.headY - 6 * s + dy * s);
    const useBitmap = isNumericFloatText(value) && ensureDamageFont(this.scene) && typeof this.scene.add?.bitmapText === 'function';

    if (useBitmap) {
      let bmp = this.bitmapPool.pop();
      if (!bmp) {
        bmp = this.scene.add.bitmapText(x, startY, DMG_FONT_KEY, value)
          .setOrigin(0.5)
          .setDepth(1e6 + 1)
          .setLetterSpacing(-Math.round(DMG_CELL_W * 0.25));
      } else {
        bmp.setPosition(x, startY).setText(value);
      }
      bmp.setFontSize(Math.round(ui(size) * 1.15 * s)).setTint(parseHexColor(color)).setAlpha(1).setVisible(true);
      this.activeFloats.push({ obj: bmp, isBitmap: true, category, startY, rise: FLOAT_RISE_PX * s, elapsed: 0, priority });
      return;
    }

    let txt = this.textPool.pop();
    if (!txt) {
      txt = this.scene.add.text(x, startY, value, {
        resolution: textResolution(),
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: uiPx(size),
        fontStyle: 'normal',
        color,
        stroke: '#000',
        strokeThickness: ui(4),
      }).setOrigin(0.5).setDepth(1e6 + 1);
    } else {
      txt.setPosition(x, startY).setText(value).setFontSize(uiPx(size)).setColor(color);
    }
    txt.setScale(s).setAlpha(1).setVisible(true);
    this.activeFloats.push({ obj: txt, isBitmap: false, category, startY, rise: FLOAT_RISE_PX * s, elapsed: 0, priority });
  }

  destroy(): void {
    this.pendingDmg.clear();
    for (const f of this.activeFloats) f.obj.destroy();
    for (const bmp of this.bitmapPool) bmp.destroy();
    for (const txt of this.textPool) txt.destroy();
    this.activeFloats = [];
    this.bitmapPool = [];
    this.textPool = [];
    this.skills.destroy();
  }
}
