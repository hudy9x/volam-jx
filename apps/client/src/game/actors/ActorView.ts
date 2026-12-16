import Phaser from 'phaser';
import {
  coldMovement, CAMP_COLORS, SPEED, TK_CAMP_COLORS, TK_SIEGE, TONG_ROLE_NAMES, tkTitleOf, getActiveSpeedConfig, trackBasePercent, resolveSpeed, type Camp, type TkCamp, type TongRole, jumpHeight,
  attackSpeedPct, castSpeedPct, speedPoints, totalSpeedPercents, attrOf,
} from '@vltk/shared';
import { makeLook, lookKey, hasNpc, isHorseSprite, parseHorseSpriteRow, type AssocKey } from '../../art/jx';
import type { ActorState } from '../../state/actor';
import { tkState } from '../../state/tongkim';
import { progress } from '../../state/progress';
import { FRAME_MS, JxSprite, type Source } from './PaperDoll';
import { ui, uiPx, textResolution, zoomPlate } from '../display';
import { StateDecor } from '../fx/StateDecor';
import { controlAppearance } from '../fx/controlEffects';
import { ensureElementBadgeTexture, isElement } from './elementBadges';

export type { ActorState };

/** Action keys; attacks use the snapshotted actionMs, while hurt/death have fallback playback rates. */
const ONE_SHOT_FPS: Partial<Record<AssocKey, number>> = { attack1: 18, attack2: 18, magic: 18, wound: 30, die: 18 };
const DEFAULT_HEIGHT = 90;
/** Kích thước cơ sở (px thế giới ở zoom 100%) của huy hiệu ngũ hành bên trái tên quái / Boss. */
const ELEMENT_BADGE_SIZE = 18;

/**
 * One actor on screen, drawn from the original client art at 1:1. `peaceful` (town) uses the relaxed stand
 * and run of the original game; elsewhere players hold the fighting stance of their weapon. The ground shadow
 * (original shadow sprites, docs/shadows.md) is drawn by JxSprite; actors without one have none, like the original.
 * Khinh công ('jump'): the jump pose plays over the whole flight while the body rises on a parabola above its shadow.
 */
const SPEED_DEBUG_KEY = 'vltk.debugSpeed';
function isSpeedDebugEnabled(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(SPEED_DEBUG_KEY) === '1';
  } catch {
    return false;
  }
}

export class ActorView {
  /** Invisible point at the feet; the camera follows it. */
  readonly anchor: Phaser.GameObjects.Zone;
  private readonly label: Phaser.GameObjects.Text;
  private readonly stallBg: Phaser.GameObjects.Graphics;
  private stallLeft: Phaser.GameObjects.Image | null = null;
  private stallMid: Phaser.GameObjects.Image | null = null;
  private stallRight: Phaser.GameObjects.Image | null = null;
  private readonly stallText: Phaser.GameObjects.Text;
  private rankLabel: Phaser.GameObjects.Text | null = null;
  private bubble: Phaser.GameObjects.Text | null = null;
  private bubbleUntil = 0;
  private readonly leaderFlag: Phaser.GameObjects.Graphics;
  private readonly bar: Phaser.GameObjects.Graphics;
  private towerRing: Phaser.GameObjects.Graphics | null = null;
  private lastTowerRingKey = '';
  private readonly decor: StateDecor;
  private elementBadge: Phaser.GameObjects.Image | null = null;
  private elementBadgeKey = '';
  private elementBadgeSize = 0;
  private leaderFlagKey = '';
  private stallBgDrawn = false;
  private jx: JxSprite | null = null;
  private sourceKey = '';
  private shown = false;
  private stealth: 'visible' | 'translucent' | 'hidden' = 'visible';
  /** Diagnostic A/B switch. State and animation clocks advance while culled. */
  cullingEnabled = true;
  private inView = true;
  private lod = { hideShadow: false, hideMantle: false, hideDecor: false };
  private showPlayerName = true;
  private showHpBar = true;
  private diedAt: number | null = null;
  x: number;
  y: number;
  private headHeight = DEFAULT_HEIGHT;
  /** Body height above the feet this frame (Khinh công). */
  private lift = 0;
  private lastBarKey = '';
  // animation clock
  private loopKey: AssocKey | null = null;
  private loopAt = 0;
  private loopFrame = 0;
  private oneShot: { key: AssocKey; start: number; ms: number; hold: boolean } | null = null;
  private seq = -1;
  private frozen: { at: number; key: AssocKey; frame: number; dir: number } | null = null;
  private drawnDir = 0;
  private attackTrace: {
    key: AssocKey;
    start: number;
    ms: number;
    frames: number;
    drawCount: number;
    phaseFps: number;
    phasePercent: number;
    cycleMs: number;
    totalPct: number;
    aspdText: string;
  } | null = null;
  private runTrace: {
    start: number;
    moveScale: number;
    loop: AssocKey;
    frames: number;
    cycleMs: number;
    phaseFps: number;
    phasePercent: number;
    runPoints: number;
    runBonus: number;
    totalRun: number;
  } | null = null;
  /** Blink / dash afterimage trail (Đoạn Hồn Thích 40 / Táp Đạp Lưu Tinh 2118 / Mê Ảnh Tung 710). */
  private afterimages: Array<{
    jx: JxSprite;
    x: number;
    y: number;
    dir: number;
    key: AssocKey;
    frame: number;
    start: number;
    ms: number;
    baseAlpha: number;
  }> = [];
  private blinkDashUntil = 0;
  private pendingBlinkFrom: { x: number; y: number; until: number } | null = null;

  constructor(private scene: Phaser.Scene, readonly id: string, readonly state: ActorState, readonly isSelf: boolean,
    private peaceful: boolean) {
    this.x = state.x;
    this.y = state.y;
    this.anchor = scene.add.zone(this.x, this.y, 1, 1);
    this.label = scene.add.text(this.x, this.y, '', {
      resolution: textResolution(), fontFamily: 'Segoe UI, Tahoma, sans-serif', fontSize: uiPx(13), align: 'center', stroke: '#000', strokeThickness: ui(3),
    }).setOrigin(0.5, 1).setDepth(1e6);
    this.stallBg = scene.add.graphics().setDepth(1e6).setVisible(false);
    this.stallText = scene.add.text(this.x, this.y, '', {
      resolution: textResolution(), fontFamily: 'Segoe UI, Tahoma, sans-serif', fontSize: uiPx(12), color: '#ffd94e', stroke: '#000', strokeThickness: ui(3),
    }).setOrigin(0.5, 1).setDepth(1e6 + 1).setVisible(false);
    this.leaderFlag = scene.add.graphics().setDepth(1e6);
    this.bar = scene.add.graphics().setDepth(1e6);
    this.decor = new StateDecor(scene);
    this.syncSource();
  }

  /** Called every frame. */
  update(dt: number): void {
    const s = this.state;
    const now = this.scene.time.now;
    if (this.pendingBlinkFrom) {
      if (now > this.pendingBlinkFrom.until) this.pendingBlinkFrom = null;
      else if (Math.hypot(s.x - this.pendingBlinkFrom.x, s.y - this.pendingBlinkFrom.y) > 20) {
        const from = this.pendingBlinkFrom;
        this.pendingBlinkFrom = null;
        this.spawnAfterimages(from.x, from.y, s.x, s.y);
      }
    }
    const dx = s.x - this.x, dy = s.y - this.y;
    const fastDash = now < this.blinkDashUntil;
    if (Math.abs(dx) > 400 && !fastDash || Math.abs(dy) > 400 && !fastDash) { this.x = s.x; this.y = s.y; }
    else {
      const k = 1 - Math.exp(-dt * (fastDash ? 45 : 14));
      this.x += dx * k;
      this.y += dy * k;
    }
    this.anchor.setPosition(this.x, this.y);
    this.syncSource();
    this.updateAfterimages(now);
    const shot = this.oneShot;
    const lift = shot?.key === 'jump' ? jumpHeight(this.scene.time.now - shot.start, shot.ms) : 0;
    const camera = this.scene.cameras?.main;
    this.inView = !this.cullingEnabled || !camera || !this.jx ||
      this.jx.intersects(camera.worldView, this.x, this.y, this.wanted(), lift) ||
      (!!shot && this.jx.intersects(camera.worldView, this.x, this.y, shot.key, lift)) ||
      (!!this.frozen && this.jx.intersects(camera.worldView, this.x, this.y, this.frozen.key, lift));
    this.lift = 0;
    if (this.stealth === 'hidden') {
      this.jx?.hide();
      this.shown = false;
      this.leaderFlag.setVisible(false);
      this.elementBadge?.setVisible(false);
      this.rankLabel?.setVisible(false);
      this.label.setVisible(false);
      this.bar.setVisible(false);
      this.stallBg.setVisible(false);
      this.stallLeft?.setVisible(false);
      this.stallMid?.setVisible(false);
      this.stallRight?.setVisible(false);
      this.stallText.setVisible(false);
      this.decor.update([], this.x, this.y, this.headHeight, 0, false, 0);
      return;
    }
    // Làm mờ 40% (alpha = 0.6) cho chế độ Tàng hình kiểm thử; 0.45 cho Ngự Tuyết Ẩn (713).
    const alpha = this.stealth === 'translucent' ? (s.stealth ? 0.6 : 0.45) : 1;
    if (this.jx) this.jx.alpha = alpha;
    this.label.setAlpha(this.stealth === 'translucent' ? (s.stealth ? 0.6 : 0.65) : 1);
    this.bar.setAlpha(this.stealth === 'translucent' ? (s.stealth ? 0.6 : 0.65) : 1);
    const dead = s.kind !== 'npc' && s.hp <= 0;
    if (dead) this.diedAt ??= this.scene.time.now;
    else this.diedAt = null;
    if (this.diedAt !== null && this.scene.time.now - this.diedAt >= 2000) {
      this.jx?.hide();
      this.shown = false;
    } else this.shown = !!this.jx && this.renderSprite();
    if (this.inView) {
      this.label.setVisible(true);
      this.bar.setVisible(this.showHpBar);
      this.drawPlate();
    } else {
      this.jx?.hide();
      this.leaderFlag.setVisible(false);
      this.elementBadge?.setVisible(false);
      this.rankLabel?.setVisible(false);
      this.label.setVisible(false);
      this.bar.setVisible(false);
      const s = this.state;
      const alive = s.hp > 0 || s.kind === 'npc';
      this.decor.update(alive ? [...(s.states ?? []), ...(s.passiveFx ?? [])] : [], this.x, this.y, this.headHeight, alive ? s.ctl ?? 0 : 0, false, alive ? (s.tkTopAura ?? 0) : 0);
    }
  }

  /** (Re)build the sprite source when equipment, horse or res changes. */
  private syncSource(): void {
    const s = this.state;
    let source: Source | null = null, key = '';
    if (s.kind === 'player') {
      const look = makeLook(s.gender, s.helm, s.armor, s.weapon, s.horse, s.mounted, s.mantle ?? -1);
      source = { kind: 'look', look };
      key = lookKey(look);
    } else if (hasNpc(s.sprite)) {
      source = { kind: 'npc', res: s.sprite };
      key = s.sprite;
    } else if (isHorseSprite(s.sprite)) {
      source = { kind: 'horse', row: parseHorseSpriteRow(s.sprite) };
      key = s.sprite;
    }
    if (key === this.sourceKey) return;
    this.sourceKey = key;
    if (!source) { this.jx?.destroy(); this.jx = null; return; }
    if (this.jx) this.jx.setSource(source);
    else this.jx = new JxSprite(this.scene, source);
  }

  private wanted(): AssocKey {
    const s = this.state;
    switch (s.anim) {
      case 'run': return this.peaceful ? 'townRun' : 'run';
      case 'attack': return 'attack1';
      case 'attack2': return 'attack2';
      case 'cast': return 'magic';
      case 'hurt': return 'wound';
      case 'die': return 'die';
      case 'jump': return 'jump';
      default: return this.peaceful || s.kind === 'npc' ? 'idle' : 'stand';
    }
  }

  private renderSprite(): boolean {
    const s = this.state, now = this.scene.time.now, jx = this.jx!;
    const render = (...args: Parameters<JxSprite['render']>) => {
      if (this.inView) {
        return jx.render(args[0], args[1], args[2], args[3], args[4], args[5], args[6], {
          hideShadow: this.lod.hideShadow,
          hideMantle: this.lod.hideMantle,
        });
      }
      // Keep the virtual pose/frame current, including a later freeze while off screen.
      const n = jx.framesOf(args[3]) || 1;
      jx.frames = n;
      jx.frame = Math.max(0, Math.min(n - 1, args[5](n)));
      jx.action = args[3];
      return false;
    };
    const alive = s.hp > 0 && s.kind !== 'npc';
    const control = controlAppearance(s.ctl ?? 0, alive);
    jx.tint = control.tint;
    if (control.frozen) {
      this.frozen ??= { at: now, key: (jx.action || this.wanted()) as AssocKey, frame: jx.frame, dir: this.drawnDir };
      const held = this.frozen;
      return render(this.x, this.y, this.y, held.key, held.dir, () => held.frame);
    }
    if (this.frozen) {
      // Exclude the pause from both animation clocks; death must always start immediately.
      if (this.oneShot) this.oneShot.start += now - this.frozen.at;
      this.loopAt = now;
      if (this.wanted() !== this.frozen.key) this.oneShot = null;
      this.frozen = null;
    }
    this.drawnDir = s.dir & 7;
    const key = this.wanted();
    const isOneShot = key in ONE_SHOT_FPS || key === 'jump';
    // Each server one-shot (new animSeq) plays once; moving cancels an unfinished attack; death holds its last frame.
    // A jump lasts its flight time (Actor.jumpMs).
    if (isOneShot && s.animSeq !== this.seq) {
      const frames = jx.framesOf(key) || 10;
      const ms = key === 'die' ? (frames * 1000) / ONE_SHOT_FPS.die! : key === 'jump' ? Math.max(1, s.jumpMs || 800) : s.actionMs || (key === 'attack1' || key === 'attack2' || key === 'magic' ? resolveSpeed('attack', SPEED.basePercent).cycleMs : (frames * 1000) / ONE_SHOT_FPS[key]!);
      this.oneShot = { key, start: now, ms, hold: key === 'die' };
      if (this.isSelf && isSpeedDebugEnabled() && (key === 'attack1' || key === 'attack2' || key === 'magic')) {
        const p = progress.get();
        const slowed = !!((s.ctl ?? 0) & 2);
        const totals = p?.combat ? totalSpeedPercents(p.combat.bag, slowed) : null;
        const isCast = key === 'magic';
        const aspdBonus = p?.combat ? `${attackSpeedPct(p.combat.bag)}% / ${castSpeedPct(p.combat.bag)}%` : '0% / 0%';
        const totalPct = totals ? (isCast ? totals.cast : totals.attack) : SPEED.basePercent;
        const resolved = resolveSpeed('attack', totalPct);
        this.attackTrace = {
          key, start: now, ms, frames, drawCount: 0,
          phaseFps: resolved.fps, phasePercent: resolved.phasePercent,
          cycleMs: resolved.cycleMs, totalPct, aspdText: aspdBonus,
        };
        const fpsVeLyThuyet = (frames * 1000 / ms).toFixed(2);
        console.log([
          `[TỐC ĐỘ ĐÁNH - BẮT ĐẦU]`,
          `• Hành động: ${key} (${isCast ? 'Nội công/magic' : 'Ngoại công/vũ khí'})`,
          `• Hiển thị F3/N: T.Độ đánh = ${aspdBonus} (Ngoại / Nội cộng thêm)`,
          `• Cài đặt tuning.ts: Nền ${SPEED.basePercent}% | Tổng ${totalPct}% -> Mốc: ${resolved.phasePercent}% | Chuẩn: ${SPEED.attack.referenceFrames} frames @ ${resolved.fps} FPS -> Thời lượng chuẩn: ${Math.round(resolved.cycleMs)}ms`,
          `• Server đồng bộ: actionMs = ${s.actionMs ?? 0}ms`,
          `• Client vẽ Canvas: Sprite sheet có ${frames} frames | Thời lượng vẽ: ${Math.round(ms)}ms -> FPS vẽ sprite: ${fpsVeLyThuyet} FPS`,
          `• So sánh: Chuẩn ${SPEED.attack.referenceFrames} frames @ ${resolved.fps} FPS (${Math.round(resolved.cycleMs)}ms) <=> Sprite ${frames} frames @ ${fpsVeLyThuyet} FPS (${Math.round(ms)}ms)`,
        ].join('\n'));
      }
    }
    this.seq = s.animSeq;
    let shot = this.oneShot;
    if (shot && !shot.hold && (now - shot.start >= shot.ms || s.anim === 'run')) {
      if (this.isSelf && this.attackTrace) {
        const actualMs = Math.max(1, now - this.attackTrace.start);
        const actualFps = (this.attackTrace.frames * 1000 / actualMs).toFixed(2);
        const screenFps = (this.attackTrace.drawCount * 1000 / actualMs).toFixed(1);
        console.log([
          `[TỐC ĐỘ ĐÁNH - KẾT THÚC]`,
          `• Hành động: ${this.attackTrace.key} | Thời gian chạy thực tế: ${Math.round(actualMs)}ms (Dự kiến: ${Math.round(this.attackTrace.ms)}ms)`,
          `• Canvas đã vẽ: ${this.attackTrace.drawCount} frames (FPS màn hình: ${screenFps} FPS)`,
          `• Sprite hoàn tất: ${this.attackTrace.frames} frames -> FPS vẽ thực tế đo được: ${actualFps} FPS`,
          `• So sánh đối chiếu: Cài đặt ${this.attackTrace.phaseFps} FPS (${Math.round(this.attackTrace.cycleMs)}ms) <=> Đo thực tế ${actualFps} FPS (${Math.round(actualMs)}ms) [Lệch: ${Math.round(actualMs - this.attackTrace.ms)}ms]`,
        ].join('\n'));
        this.attackTrace = null;
      }
      shot = this.oneShot = null;
    }
    if (shot?.key === 'die' && s.anim !== 'die') shot = this.oneShot = null; // revived

    if (shot) {
      if (this.isSelf && this.attackTrace) this.attackTrace.drawCount++;
      this.loopKey = null;
      const t = (now - shot.start) / shot.ms;
      if (shot.key === 'jump') this.lift = jumpHeight(now - shot.start, shot.ms);
      return render(this.x, this.y, this.y, shot.key, s.dir & 7, n => Math.min(n - 1, Math.floor(t * n)), this.lift);
    }
    if (key === 'die') {
      this.loopKey = null;
      return render(this.x, this.y, this.y, 'die', s.dir & 7, n => n - 1);
    }
    const loop = isOneShot ? (this.peaceful ? 'idle' : 'stand') : key;
    if (loop !== this.loopKey) {
      this.loopKey = loop;
      this.loopFrame = 0;
      this.loopAt = now;
    }
    // Integrate each interval so changing speed never rescales the elapsed history (which skips frames).
    // Only the running gait follows movement; standing and one-shot actions keep their own clocks.
    const running = loop === 'run' || loop === 'townRun';
    const cold = s.hp > 0 && !!((s.ctl ?? 0) & 2);
    const runBase = trackBasePercent('run', getActiveSpeedConfig());
    const cycleMs = cold ? coldMovement().cycleMs : s.runMs ?? resolveSpeed('run', runBase).cycleMs / Math.max(0.001, s.moveScale ?? 1);
    if (this.isSelf && isSpeedDebugEnabled()) {
      if (running) {
        const p = progress.get();
        const slowed = !!((s.ctl ?? 0) & 2);
        const totals = p?.combat ? totalSpeedPercents(p.combat.bag, slowed) : null;
        const runBonus = p?.combat ? attrOf(p.combat.bag, 'fastwalkrun_p') : 0;
        const totalRun = totals ? totals.run : runBase;
        const runResolved = resolveSpeed('run', totalRun);
        const points = speedPoints(totalRun);
        const frames = jx.framesOf(loop) || 14;
        const spriteFps = (frames * 1000 / cycleMs).toFixed(2);

        if (!this.runTrace || this.runTrace.moveScale !== s.moveScale || this.runTrace.loop !== loop) {
          this.runTrace = {
            start: now, moveScale: s.moveScale ?? 1, loop,
            frames, cycleMs, phaseFps: runResolved.fps, phasePercent: runResolved.phasePercent,
            runPoints: points, runBonus, totalRun,
          };
          console.log([
            `[TỐC ĐỘ DI CHUYỂN - BẮT ĐẦU / ĐỔI TỐC]`,
            `• Hiển thị F3/N: T.Độ Chạy = ${points} điểm (Cộng thêm: ${runBonus}%)`,
            `• Cài đặt tuning.ts: Nền ${runBase}% | Tổng ${totalRun}% -> Mốc: ${runResolved.phasePercent}% | Chuẩn: ${SPEED.run.referenceFrames} frames @ ${runResolved.fps} FPS -> Chu kỳ chuẩn: ${Math.round(runResolved.cycleMs)}ms | moveScale: ${runResolved.multiplier.toFixed(2)}`,
            `• Server đồng bộ: moveScale = ${s.moveScale ?? 1} | Đang cưỡi: ${s.mounted ? 'Có' : 'Không'}`,
            `• Client vẽ Canvas: Sprite sheet có ${frames} frames | Chu kỳ vẽ 1 vòng bước: ${Math.round(cycleMs)}ms -> FPS vẽ sprite: ${spriteFps} FPS`,
            `• So sánh: Chuẩn ${SPEED.run.referenceFrames} frames @ ${runResolved.fps} FPS (${Math.round(runResolved.cycleMs)}ms) <=> Sprite ${frames} frames @ ${spriteFps} FPS (${Math.round(cycleMs)}ms)`,
          ].join('\n'));
        }
      } else if (this.runTrace) {
        const ranMs = now - this.runTrace.start;
        const cycles = (ranMs / this.runTrace.cycleMs).toFixed(1);
        console.log([
          `[TỐC ĐỘ DI CHUYỂN - DỪNG]`,
          `• Thời gian chạy: ${Math.round(ranMs)}ms | Hoàn thành: ~${cycles} chu kỳ bước chân (chu kỳ: ${Math.round(this.runTrace.cycleMs)}ms/bước)`,
        ].join('\n'));
        this.runTrace = null;
      }
    } else {
      this.runTrace = null;
    }
    // Cold running uses the shared fixed cycle with no additional visual slowdown.
    // Attack duration remains snapshotted by the server.
    this.loopFrame += Math.max(0, now - this.loopAt) / (running ? cycleMs : FRAME_MS) * (running && cold ? 1 : control.loopRate);
    this.loopAt = now;
    return render(this.x, this.y, this.y, loop, s.dir & 7, n => Math.floor(running ? this.loopFrame * n : this.loopFrame) % n);
  }

  /** Bubble chat trên đầu (chat tại chỗ). */
  say(text: string, ms: number): void {
    if (!this.bubble) {
      this.bubble = this.scene.add.text(0, 0, '', {
        resolution: textResolution(), fontFamily: 'Segoe UI, Tahoma, sans-serif', fontSize: uiPx(12), color: '#1b1b1b',
        backgroundColor: '#fff8dc', padding: { x: ui(6), y: ui(3) }, align: 'center', wordWrap: { width: ui(170), useAdvancedWrap: true },
      }).setOrigin(0.5, 1).setDepth(1e6 + 2).setVisible(false);
    }
    this.bubble.setText(text);
    this.bubbleUntil = Date.now() + ms;
  }

  private drawBubble(anchorY: number): void {
    const b = this.bubble;
    if (!b) return;
    if (Date.now() >= this.bubbleUntil || this.state.hp <= 0) {
      if (b.visible) b.setVisible(false);
      return;
    }
    const plate = zoomPlate();
    if (b.scaleX !== plate.textScale) b.setScale(plate.textScale);
    const labelH = typeof this.label.displayHeight === 'number' ? this.label.displayHeight : ui(13) * plate.textScale;
    b.setPosition(Math.round(this.x), Math.round(anchorY - labelH * 2 - ui(6))).setVisible(true);
  }

  private drawPlate(): void {
    const s = this.state;
    const hidePlayerLabel = s.kind === 'player' && !this.showPlayerName;
    this.label.setVisible(!hidePlayerLabel && (s.kind === 'npc' || s.hp > 0));
    const plate = zoomPlate();
    if (this.shown && this.jx!.height > 0) this.headHeight = this.jx!.height + 8;
    const top = Math.round(this.y - this.lift - this.headHeight);
    const showLeaderFlag = s.kind === 'player' && !!s.team && !!s.teamLeader && s.hp > 0;
    this.leaderFlag.setVisible(showLeaderFlag);
    if (showLeaderFlag) {
      const x = Math.round(this.x), y = top - ui(32);
      const fk = `${x},${y}`;
      if (fk !== this.leaderFlagKey) {
        this.leaderFlagKey = fk;
        this.leaderFlag.clear();
        this.leaderFlag.lineStyle(ui(2), 0x171b18, 1).lineBetween(x, y, x, y + ui(16));
        this.leaderFlag.lineStyle(ui(1), 0xffe7a0, 1).lineBetween(x, y, x, y + ui(16));
        this.leaderFlag.fillStyle(0xffd05a, 1).fillTriangle(x + ui(1), y, x + ui(13), y + ui(4), x + ui(1), y + ui(9));
      }
    } else if (this.leaderFlagKey) {
      this.leaderFlagKey = '';
      this.leaderFlag.clear();
    }
    // Players: the colour of their camp (own, or the team leader's) — shared CAMP_COLORS; Đồ sát is marked.
    // Monsters (USER 2026-11-14): normal = white (#ffffff), Boss Xanh (1) = blue (#5cb8ff), Boss Hoàng Kim (2) = gold (#ffd700).
    const tkCamp = s.battleCamp === 'tong' || s.battleCamp === 'kim' ? s.battleCamp as TkCamp : null;
    const color = s.kind === 'npc' ? '#9cf08a'
      : tkCamp ? (s.kind === 'monster' ? '#ffffff' : TK_CAMP_COLORS[tkCamp])
      : s.kind === 'monster' ? (Number(s.boss) >= 2 || s.boss === true ? '#ffd700' : s.boss === 1 ? '#5cb8ff' : '#ffffff')
      : CAMP_COLORS[(s.camp || 'new') as Camp] ?? '#ffffff';
    const tkTag = tkCamp && s.kind === 'player' && (s.battleRank ?? 0) > 0 && s.hp > 0 ? tkTitleOf(tkCamp, s.battleRank!) : '';
    const series = s.kind === 'monster' && s.hp > 0 && isElement(s.series) ? s.series : null;
    const badgeKey = series ? ensureElementBadgeTexture(this.scene, series) : null;
    const hasBadge = !!badgeKey && typeof this.scene.add?.image === 'function';
    const badgeSize = Math.max(8, ui(ELEMENT_BADGE_SIZE) * plate.textScale);
    const badgeGap = Math.max(2, ui(4) * plate.textScale);
    const labelX = hasBadge ? Math.round(this.x + (badgeSize + badgeGap) / 2) : Math.round(this.x);
    const labelY = top - Math.max(2, ui(plate.gapY));
    const tongRoleName = s.tongRole === 'leader' || s.tongRole === 'elder' || s.tongRole === 'member'
      ? TONG_ROLE_NAMES[s.tongRole as TongRole]
      : '';
    const tongTag = s.kind === 'player' && s.hp > 0 && s.tongName
      ? (tongRoleName ? `${s.tongName} - ${tongRoleName}` : s.tongName)
      : '';
    if (!hidePlayerLabel) {
      const playerText = `${s.name}${!tkCamp && s.pk === 2 ? ' [Đồ sát]' : !tkCamp && s.pk === 1 ? ' [Chiến đấu]' : ''}${s.scavenging ? ' [Nhặt rác]' : ''}`;
      const text = s.kind === 'monster'
        ? (tkCamp ? s.name : `${s.name} (${s.level})`)
        : (tongTag ? `${tongTag}\n${playerText}` : playerText);
      if (this.label.text !== text) this.label.setText(text);
      if (this.label.style.color !== color) this.label.setColor(color);
      if (this.label.scaleX !== plate.textScale) this.label.setScale(plate.textScale);
      this.label.setPosition(labelX, labelY);
    }
    this.drawBubble(labelY);
    const enmityRemain = !tkTag && s.kind === 'player' && s.hp > 0 && s.enmityTarget && (s.enmityAt ?? 0) > 0
      ? Math.max(0, Math.ceil((s.enmityAt! - Date.now()) / 1000))
      : -1;
    const towerTag = s.tkTower && s.tkTower >= 1 && s.tkTower <= 3 && s.hp > 0 && s.tkInvuln ? '🛡 Bất tử' : '';
    const overheadTag = hidePlayerLabel ? '' : (towerTag || tkTag || (enmityRemain >= 0 ? (enmityRemain > 0 ? `⚔ Cừu sát (${enmityRemain}s)` : '⚔ Cừu sát') : ''));
    const overheadColor = towerTag ? '#ffd700' : tkTag ? color : '#ff4d4d';
    if (overheadTag) {
      if (!this.rankLabel) {
        this.rankLabel = this.scene.add.text(0, 0, '', {
          resolution: textResolution(), fontFamily: 'Segoe UI, Tahoma, sans-serif', fontSize: uiPx(12), fontStyle: 'bold', color: overheadColor, stroke: '#000', strokeThickness: ui(3),
        }).setOrigin(0.5, 1).setDepth(1e6 + 1);
      }
      if (this.rankLabel.text !== overheadTag) this.rankLabel.setText(overheadTag);
      if (this.rankLabel.style.color !== overheadColor) this.rankLabel.setColor(overheadColor);
      if (this.rankLabel.scaleX !== plate.textScale) this.rankLabel.setScale(plate.textScale);
      const labelH = typeof this.label.displayHeight === 'number' ? this.label.displayHeight : ui(13) * plate.textScale;
      this.rankLabel.setPosition(Math.round(this.x), Math.round(labelY - labelH - ui(1) * plate.textScale)).setVisible(true);
    } else {
      this.rankLabel?.setVisible(false);
    }
    const showStall = s.kind === 'player' && !!s.stallTitle && s.hp > 0;
    if (this.stallBgDrawn) {
      this.stallBg.clear().setVisible(false);
      this.stallBgDrawn = false;
    } else {
      this.stallBg.setVisible(false);
    }
    this.stallLeft?.setVisible(false);
    this.stallMid?.setVisible(false);
    this.stallRight?.setVisible(false);
    this.stallText.setVisible(showStall);
    if (showStall) {
      const banner = s.stallTitle ?? '';
      if (this.stallText.text !== banner) this.stallText.setText(banner);
      if (this.stallText.scaleX !== plate.textScale) this.stallText.setScale(plate.textScale);
      const labelH = typeof this.label.displayHeight === 'number' ? this.label.displayHeight : ui(13) * plate.textScale;
      const sy = Math.round(labelY - labelH - ui(5) * plate.textScale);
      const tw = typeof this.stallText.displayWidth === 'number' ? this.stallText.displayWidth : banner.length * ui(7) * plate.textScale;
      const th = typeof this.stallText.displayHeight === 'number' ? this.stallText.displayHeight : ui(14) * plate.textScale;

      const tex = this.scene.textures;
      if (tex && typeof tex.exists === 'function' && !tex.exists('stall-left') && this.scene.load) {
        if (!this.scene.load.isLoading()) {
          this.scene.load.image('stall-left', '/assets/ui/stall-left.webp');
          this.scene.load.image('stall-mid', '/assets/ui/stall-mid.webp');
          this.scene.load.image('stall-right', '/assets/ui/stall-right.webp');
          this.scene.load.start();
        }
      }
      const hasSpr = !!tex && typeof tex.exists === 'function'
        && tex.exists('stall-left') && tex.exists('stall-mid') && tex.exists('stall-right')
        && typeof this.scene.add?.image === 'function';

      if (hasSpr) {
        if (!this.stallLeft) {
          this.stallLeft = this.scene.add.image(0, 0, 'stall-left').setOrigin(0, 0.5).setDepth(1e6);
          this.stallMid = this.scene.add.image(0, 0, 'stall-mid').setOrigin(0.5, 0.5).setDepth(1e6);
          this.stallRight = this.scene.add.image(0, 0, 'stall-right').setOrigin(1, 0.5).setDepth(1e6);
        }
        const scale = ui(1) * plate.textScale;
        const capW = Math.round(18 * scale);
        const h = Math.round(Math.max(20 * scale, th + ui(6) * plate.textScale));
        const midW = Math.round(Math.max(8, tw + ui(6) * plate.textScale));
        const totalW = capW * 2 + midW;
        const cx = Math.round(this.x);
        const cy = Math.round(sy - h / 2);
        this.stallLeft!.setDisplaySize(capW, h).setPosition(cx - Math.round(totalW / 2), cy).setVisible(true);
        this.stallMid!.setDisplaySize(midW, h).setPosition(cx, cy).setVisible(true);
        this.stallRight!.setDisplaySize(capW, h).setPosition(cx + Math.round(totalW / 2), cy).setVisible(true);
        this.stallText.setOrigin(0.5, 0.5).setPosition(cx, cy);
      } else {
        this.stallText.setOrigin(0.5, 1).setPosition(Math.round(this.x), sy);
        const padX = ui(6) * plate.textScale;
        const padY = ui(2) * plate.textScale;
        const bx = Math.round(this.x - tw / 2 - padX);
        const by = Math.round(sy - th - padY);
        const bw = Math.round(tw + padX * 2);
        const bh = Math.round(th + padY * 2);
        this.stallBg.setVisible(true);
        this.stallBg.fillStyle(0x111714, 0.86).fillRect(bx, by, bw, bh);
        this.stallBg.lineStyle(ui(1), 0xcaa348, 0.95).strokeRect(bx, by, bw, bh);
        this.stallBgDrawn = true;
      }
    }
    if (hasBadge) {
      if (!this.elementBadge) {
        this.elementBadge = this.scene.add.image(0, 0, badgeKey).setOrigin(0.5, 0.5).setDepth(1e6);
        this.elementBadgeKey = badgeKey;
        this.elementBadgeSize = 0;
      } else if (this.elementBadgeKey !== badgeKey) {
        this.elementBadge.setTexture(badgeKey);
        this.elementBadgeKey = badgeKey;
        this.elementBadgeSize = 0;
      }
      const labelW = typeof this.label.displayWidth === 'number' ? this.label.displayWidth : 0;
      const labelH = typeof this.label.displayHeight === 'number' ? this.label.displayHeight : ui(13) * plate.textScale;
      const badgeX = Math.round(labelX - labelW / 2 - badgeGap - badgeSize / 2);
      const badgeY = Math.round(labelY - labelH * 0.48);
      if (this.elementBadgeSize !== badgeSize) {
        this.elementBadge.setDisplaySize(badgeSize, badgeSize);
        this.elementBadgeSize = badgeSize;
      }
      this.elementBadge.setPosition(badgeX, badgeY).setVisible(true);
    } else {
      this.elementBadge?.setVisible(false);
    }
    if (s.hp > 0 || s.kind === 'npc') {
      // Under-foot pictures stay on the ground during a jump, the others rise with the body.
      const fxList = this.lod.hideDecor ? [] : [...(s.states ?? []), ...(s.passiveFx ?? [])];
      const tkAura = s.kind === 'player' && s.hp > 0 ? (s.tkTopAura ?? 0) : 0;
      this.decor.update(fxList, Math.round(this.x), Math.round(this.y), this.headHeight - 8 + this.lift, s.ctl ?? 0, true, tkAura);
    } else this.decor.update([], 0, 0, 0, 0, false, 0);

    const viewerCamp = (typeof tkState !== 'undefined' ? tkState.get()?.me?.camp : '') || '';
    const showTowerRing = !!s.tkTower && s.tkTower >= 1 && s.tkTower <= 3 && s.hp > 0 && this.stealth !== 'hidden' && this.inView;
    if (showTowerRing && typeof this.scene.add?.graphics === 'function') {
      if (!this.towerRing) this.towerRing = this.scene.add.graphics().setDepth(1);
      const isFiring = !!s.tkTarget;
      const ringKey = `${Math.round(this.x)},${Math.round(this.y)},${s.battleCamp ?? ''},${viewerCamp},${isFiring}`;
      if (ringKey !== this.lastTowerRingKey) {
        this.lastTowerRingKey = ringKey;
        const isAlly = !!(viewerCamp && s.battleCamp === viewerCamp);
        const strokeColor = isFiring ? 0xff4438 : isAlly ? 0x4fd16b : 0xffcc4d;
        this.towerRing.clear();
        this.towerRing.lineStyle(2, strokeColor, isFiring ? 0.65 : 0.38);
        this.towerRing.strokeEllipse(this.x, this.y, TK_SIEGE.towerRange * 2, TK_SIEGE.towerRange);
      }
      this.towerRing.setVisible(true);
    } else if (this.towerRing) {
      this.towerRing.setVisible(false);
    }

    if (!this.showHpBar) {
      if (this.lastBarKey !== 'hidden') {
        this.lastBarKey = 'hidden';
        this.bar.clear().setVisible(false);
      }
      return;
    }
    this.bar.setVisible(true);
    const w = Math.max(10, ui(s.boss ? plate.barBossW : plate.barW)), bh = Math.max(2, ui(plate.barH));
    const ratio = s.maxHp ? Math.max(0, s.hp / s.maxHp) : 0;
    const barKey = `${Math.round(this.x)},${top},${ratio.toFixed(3)},${s.pk},${s.battleCamp ?? ''},${viewerCamp},${plate.zoom}`;
    if (barKey === this.lastBarKey) return;
    this.lastBarKey = barKey;
    this.bar.clear();
    if (s.hp <= 0 || s.kind === 'npc') return;
    const bx = Math.round(this.x - w / 2);
    this.bar.fillStyle(0x000000, 0.7).fillRect(bx - 1, top - bh - 1, w + 2, bh + 2);
    // Trong Tống Kim: cùng phe = xanh lá, ngược phe = đỏ (áp dụng cho cả người chơi, bot và binh sĩ/tướng).
    // Ngoài Tống Kim: quái đỏ; người chơi xanh lá, bật PK đỏ.
    const barColor = s.battleCamp && viewerCamp
      ? (s.battleCamp === viewerCamp ? 0x4fd16b : 0xd8402f)
      : s.kind === 'monster' ? 0xd8402f : s.pk > 0 ? 0xd8402f : 0x4fd16b;
    this.bar.fillStyle(barColor, 1)
      .fillRect(bx, top - bh, Math.round(w * ratio), bh);
  }

  /** Point (world) hit test for clicking on the actor. */
  contains(wx: number, wy: number): boolean {
    if (this.stealth === 'hidden') return false;
    if (this.state.hp <= 0 && this.state.kind !== 'npc') return false;
    const half = this.jx?.mounted ? 44 : 26;
    return Math.abs(wx - this.x) <= half && wy >= this.y - this.headHeight && wy <= this.y + 8;
  }

  /** Top-of-head position for floating text. */
  get headY(): number {
    return this.y - this.lift - this.headHeight;
  }

  get isStealthHidden(): boolean {
    return this.stealth === 'hidden';
  }

  get isInView(): boolean {
    return this.inView;
  }

  setShowPlayerName(on: boolean): void {
    this.showPlayerName = on;
  }

  setShowHpBar(on: boolean): void {
    this.showHpBar = on;
  }

  setCrowdLod(lod: { hideShadow: boolean; hideMantle: boolean; hideDecor: boolean }): void {
    if (this.isSelf || Number(this.state.boss) >= 2 || (this.state.tkTower ?? 0) > 0) {
      this.lod.hideShadow = false;
      this.lod.hideMantle = false;
      this.lod.hideDecor = false;
      return;
    }
    this.lod.hideShadow = lod.hideShadow;
    this.lod.hideMantle = lod.hideMantle;
    this.lod.hideDecor = lod.hideDecor;
  }

  setStealth(mode: 'visible' | 'translucent' | 'hidden'): void {
    this.stealth = mode;
  }

  setPeaceful(on: boolean): void {
    this.peaceful = on;
  }

  /** Trigger a high-speed dash with ghostly afterimages from (fx, fy) to current state (s.x, s.y) (Đoạn Hồn Thích / Táp Đạp Lưu Tinh / Mê Ảnh Tung). */
  onBlinkCast(fx: number, fy: number): void {
    const now = this.scene.time.now;
    this.blinkDashUntil = now + 260;
    const s = this.state;
    if (Math.hypot(s.x - fx, s.y - fy) > 20) {
      this.pendingBlinkFrom = null;
      this.spawnAfterimages(fx, fy, s.x, s.y);
    } else {
      this.pendingBlinkFrom = { x: fx, y: fy, until: now + 300 };
    }
  }

  private currentSource(): Source | null {
    const s = this.state;
    if (s.kind === 'player') {
      const look = makeLook(s.gender, s.helm, s.armor, s.weapon, s.horse, s.mounted, s.mantle ?? -1);
      return { kind: 'look', look };
    }
    if (hasNpc(s.sprite)) return { kind: 'npc', res: s.sprite };
    return null;
  }

  private spawnAfterimages(fx: number, fy: number, tx: number, ty: number): void {
    if (this.stealth === 'hidden' || !this.jx) return;
    const src = this.currentSource();
    if (!src) return;
    const now = this.scene.time.now;
    const key: AssocKey = this.peaceful ? 'townRun' : 'run';
    const frame = this.jx.frame || 0;
    const dir = this.state.dir & 7;
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const t = i / steps; // 0, 0.25, 0.5, 0.75 along the path
      const gx = Math.round(fx + (tx - fx) * t);
      const gy = Math.round(fy + (ty - fy) * t);
      const ghost = new JxSprite(this.scene, src);
      ghost.tint = 0x9fe8ff;
      this.afterimages.push({
        jx: ghost,
        x: gx,
        y: gy,
        dir,
        key,
        frame: (frame + i * 2) % Math.max(1, this.jx.frames || 8),
        start: now + i * 25,
        ms: 320 + i * 35,
        baseAlpha: 0.42 + t * 0.22,
      });
    }
  }

  private updateAfterimages(now: number): void {
    if (!this.afterimages.length) return;
    this.afterimages = this.afterimages.filter(g => {
      const elapsed = now - g.start;
      if (elapsed >= g.ms || this.stealth === 'hidden') {
        g.jx.destroy();
        return false;
      }
      if (elapsed < 0) {
        g.jx.hide();
        return true;
      }
      const p = 1 - elapsed / g.ms;
      g.jx.alpha = g.baseAlpha * p;
      g.jx.render(g.x, g.y, g.y - 0.2, g.key, g.dir, () => g.frame);
      return true;
    });
  }

  destroy(): void {
    for (const g of this.afterimages) g.jx.destroy();
    this.afterimages = [];
    this.leaderFlag.destroy();
    this.stallBg.destroy();
    this.stallLeft?.destroy();
    this.stallMid?.destroy();
    this.stallRight?.destroy();
    this.stallText.destroy();
    this.rankLabel?.destroy();
    this.elementBadge?.destroy();
    this.bubble?.destroy();
    this.label.destroy();
    this.bar.destroy();
    this.towerRing?.destroy();
    this.decor.destroy();
    this.anchor.destroy();
    this.jx?.destroy();
  }
}
