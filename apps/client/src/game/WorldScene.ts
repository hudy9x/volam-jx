import { itemViewer, progress } from '../state/progress';
import Phaser from 'phaser';
import type { Room } from '@colyseus/sdk';
import { Callbacks, CloseCode } from '@colyseus/sdk';
import {
  combatRulesAt, combatPairRules, AutoPlay, castRange, getSkill, getSmithNpcRawPos, isMelee, isoDistance, skillCategory, skillResourceCost, canPaySkillCost, equipError, SkillStyle, TOWN_MAP_ID, TOWN_PORTAL_ID, isPldBoatMap, isTayTuyCity, isTkBattleMap, isEnmityActive, pvpAllowed, type Camp,
  C2S, FACTIONS, ITEMS, MAPS, NPC_LINES, S2C, TOWN_NPCS, hasNav, registerNav, seriesOf,
  type FxEvent, type MapMarker, type MapMeta, type NavFile, type NoticeMsg, type SaidMsg, SAY, type TownNpc, type TransferMsg,
} from '@vltk/shared';
import { activityState } from '../state/activities';
import { stallDetail, stallDetailVersion, stallInspectSilent } from '../state/stall';
import { team } from '../state/team';
import { ActorView, type ActorState } from './actors/ActorView';
import { npcState } from './actors/npcs';
import { GroundView, type GroundState } from './actors/GroundView';
import { Effects } from './fx/Effects';
import { MapView } from './map/MapView';
import { audio } from './audio/Audio';
import { MAP_MUSIC } from './audio/sounds.gen';
import { NPC_WINDOWS, type MapLabel, type WorldActions, type WorldUi } from './ports';
import { cursorCss, type CursorKind } from '../art/cursors';
import { KEYS, SLOT_KEYS, type KeyAction } from '../input/keymap';
import { bagIndexOf, inventory } from '../state/inventory';
import { settings } from '../state/settings';
import { BASIC_SKILL, canTriggerKeyCast, skillbar, type BarSlot } from '../state/skillbar';
import { assetUrl } from '../art/assets';
import { setActiveZoom, stepZoom, ui, uiPx, zoomPlate, worldRenderScale, textResolution, type ZoomPct } from './display';
import { resolveCrowdLod } from './crowdLod';
import { clearTextureQueue, drainTextureUploads } from './textureQueue';

/**
 * The map being played: draws the original map, actors and effects, turns clicks / keys into orders for the server,
 * and feeds the interface through the WorldUi contract (ports.ts) — it never touches the interface's code.
 */
export interface WorldData {
  room: Room;
  ui: WorldUi;
  onTransfer: (mapId: number) => void;
  onDisconnect: (reason: string) => void;
}

const MOVE_REPEAT_MS = 150;

export class WorldScene extends Phaser.Scene {
  private room!: Room;
  private ui!: WorldUi;
  private meta!: MapMeta;
  private views = new Map<string, ActorView>();
  private effects!: Effects;
  private cleanups: (() => void)[] = [];
  private lastMoveSent = 0;
  private ready = false;
  private data_!: WorldData;
  private mapView: MapView | null = null;
  /** Client-side town NPCs (Thợ rèn, Xa phu). */
  private npcs: { view: ActorView; npc: TownNpc }[] = [];
  private npcLabels: MapLabel[] = [];
  private portalLabels: Phaser.GameObjects.Text[] = [];
  private mapMarkers: MapMarker[] = [];
  /** Items / money on the ground (MapState.ground). */
  private ground = new Map<string, GroundView>();
  /** Tự động đánh (Hệ thống → Tự động đánh, phím Z). */
  private auto: AutoPlay | null = null;
  private actions!: WorldActions;
  private cursor: CursorKind | null = null;
  private triggerKeySlot: (slot: number, fromPointer: boolean) => void = () => {};

  constructor() { super('world'); }

  init(data: WorldData): void {
    this.data_ = data;
    this.room = data.room;
    this.ui = data.ui;
    this.views = new Map();
    this.cleanups = [];
    this.mapMarkers = [];
    this.ready = false;
  }

  create(): void {
    this.applyZoom(settings.get().zoom);
    const state = this.room.state as { mapId: number; actors: Map<string, ActorState> };
    this.meta = MAPS[state.mapId];
    // Original-client map, streamed by region around the camera; wait for the area around the player first.
    const map = new MapView(this, this.meta);
    this.mapView = map;
    const me = state.actors.get(this.room.sessionId);
    const at = me ? { x: me.x, y: me.y } : this.meta.raw.entry;
    const { width, height } = this.meta.raw.size;
    this.cameras.main.setBounds(0, 0, width, height);
    this.cameras.main.centerOn(at.x, at.y);
    this.ui.loading(`Đang tải bản đồ ${this.meta.name}…`);
    // The navigation grid (NPC placement) comes with the map, not with the code.
    const nav = hasNav(this.meta.id) ? Promise.resolve()
      : fetch(assetUrl(`${this.meta.assets}/nav.json`)).then(r => r.json()).then((n: NavFile) => registerNav(this.meta.id, n.navigation));
    Promise.all([map.ready(at.x, at.y), nav])
      .catch(err => console.error('map load failed', err))
      .then(() => { if (this.mapView === map) this.build(); });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.teardown());
  }

  private build(): void {
    const { width, height } = this.meta.raw.size;
    this.drawPortals();

    const cam = this.cameras.main;
    cam.setBounds(0, 0, width, height);
    cam.setBackgroundColor('#000000');
    this.cleanups.push(settings.watch(s => this.applyZoom(s.zoom)));

    this.effects = new Effects(this, this.views, this.room.sessionId, skill => skillbar.startCooldown(skill, !!this.self?.state.mounted));
    this.cleanups.push(settings.watch(s => {
      this.effects.setShowDamageNumbers(s.showDamageNumbers);
    }));
    // Hào quang on a hand slot: the server keeps it on (each map room is new, so send it again here).
    let aura = -1;
    let autoAura: number | null = null;
    const sendAura = () => {
      const id = autoAura ?? skillbar.slotAura();
      if (id !== aura) { aura = id; this.room.send(C2S.aura, { skill: id }); }
    };
    this.setAutoAura = id => { autoAura = id; sendAura(); };
    sendAura();
    this.cleanups.push(skillbar.watch(sendAura));
    this.syncBoatNpcs();
    if (isPldBoatMap(this.meta.id)) {
      this.cleanups.push(activityState.watch(() => this.syncBoatNpcs(), false));
    }

    // ---- state sync: create / remove actor views ----
    const $ = Callbacks.get(this.room as any) as any;
    // Drops on the ground (VT7): views appear / go with MapState.ground.
    this.cleanups.push($.onAdd('ground', (g: GroundState, id: string) => { if (!this.ground.has(id)) this.ground.set(id, new GroundView(this, id, g)); }));
    this.cleanups.push($.onRemove('ground', (_g: GroundState, id: string) => { this.ground.get(id)?.destroy(); this.ground.delete(id); }));
    this.cleanups.push($.onAdd('actors', (actor: ActorState, id: string) => this.addView(id, actor)));
    this.cleanups.push($.onRemove('actors', (_actor: ActorState, id: string) => {
      const view = this.views.get(id);
      if (!view) return;
      view.destroy();
      this.views.delete(id);
    }));

    // ---- messages ----
    this.cleanups.push(this.room.onMessage(S2C.fx, (events: FxEvent[]) => this.effects.handle(events)));
    this.cleanups.push(this.room.onMessage(S2C.mapMarkers, (markers: MapMarker[]) => {
      this.mapMarkers = markers;
      this.ui.setMapMarkers?.(markers);
    }));
    this.cleanups.push(this.room.onMessage(S2C.said, (msg: SaidMsg) => this.views.get(msg.id)?.say(msg.text, SAY.bubbleMs)));
    this.cleanups.push(this.room.onMessage(S2C.notice, (msg: NoticeMsg) => this.ui.notice(msg.text, msg.tone, msg.banner)));
    // Unexpected disconnects only: our own leave() (map transfer) closes with CONSENTED.
    const onLeave = (code: number) => {
      if (code === CloseCode.CONSENTED || code === 1000) return;
      this.data_.onDisconnect(
        code === 4001
          ? 'Tài khoản hoặc nhân vật đã được đăng nhập ở nơi khác.'
          : `Mất kết nối tới máy chủ (mã ${code}).`,
      );
    };
    this.room.onLeave(onLeave);
    this.cleanups.push(() => this.room.onLeave.remove(onLeave));
    let transferred = false;
    this.cleanups.push(this.room.onMessage(S2C.transfer, (msg: TransferMsg) => {
      if (transferred) return;
      transferred = true;
      this.room.onLeave.remove(onLeave);
      this.ready = false;
      this.data_.onTransfer(msg.mapId);
    }));

    this.actions = this.makeActions();
    this.setupInput();
    this.setupAuto();
    this.ui.show(this.meta, this.actions);
    this.ui.loading(null);
    // Chiến trường Tống Kim (378): mix luân phiên 6 bản nhạc chiến đấu; các map khác giữ nhạc gốc (musicset.txt).
    if (isTkBattleMap(this.meta.id)) {
      audio.playPlaylist(['music/music401', 'music/music402', 'music/music403', 'music/music404', 'music/music400', 'music/music500'], 93);
    } else {
      const music = MAP_MUSIC[this.meta.id];
      audio.playMusic(music?.[0], music?.[1]);
    }
    this.ready = true;
  }

  private addView(id: string, actor: ActorState): void {
    if (this.views.has(id)) return;
    const isSelf = id === this.room.sessionId;
    const view = new ActorView(this, id, actor, isSelf, this.meta.safe);
    this.views.set(id, view);
    if (isSelf) {
      // MapView.ready preloads around these feet. Do not sweep from the old/default camera
      // position and evict that freshly loaded ground while the follow lerp catches up.
      this.cameras.main.centerOn(actor.x, actor.y);
      this.cameras.main.startFollow(view.anchor, true, 0.15, 0.15);
      this.ui.setCharacter(actor, FACTIONS[actor.faction]);
    }
  }

  private get self(): ActorView | undefined {
    return this.views.get(this.room.sessionId);
  }

  private applyZoom(pct: number): ZoomPct {
    const z = setActiveZoom(pct);
    const plate = zoomPlate();
    this.cameras.main.setZoom(plate.zoom * worldRenderScale());
    for (const t of this.portalLabels) t.setScale(plate.textScale);
    for (const g of this.ground.values()) g.syncZoom();
    return z;
  }

  private drawPortals(): void {
    this.portalLabels = [];
    const s = zoomPlate().textScale;
    for (const p of this.meta.portals) {
      const ring = this.add.graphics().setDepth(p.y - 1);
      ring.fillStyle(0x6fd2ff, 0.25).fillEllipse(p.x, p.y, p.radius * 2.6, p.radius * 1.3);
      ring.lineStyle(2, 0xbfeaff, 0.9).strokeEllipse(p.x, p.y, p.radius * 2.6, p.radius * 1.3);
      this.tweens.add({ targets: ring, alpha: 0.45, duration: 900, yoyo: true, repeat: -1 });
      this.portalLabels.push(
        this.add.text(p.x, p.y - 28, `➜ ${p.label}`, {
          resolution: textResolution(), fontFamily: 'Segoe UI, sans-serif', fontSize: uiPx(14), color: '#bfeaff', stroke: '#000', strokeThickness: ui(4),
        }).setOrigin(0.5).setScale(s).setDepth(1e6),
      );
    }
  }

  // ======================= input =======================

  private setupInput(): void {
    this.input.mouse?.disableContextMenu();

    /** Use the skill in a bar slot (left / right mouse, keys 1–9) at a point / actor. */
    /** `lock`: left click on an enemy keeps attacking it (server side) until it dies or another order comes. */
    const cast = (slot: BarSlot, wx: number, wy: number, target?: ActorView, lock = false) => {
      if (!this.self || this.self.state.hp <= 0) return;
      // Keys 1–9 may hold a usable item (thuốc): no delay between two, and auto-fight carries on.
      const item = skillbar.itemAt(slot);
      if (item) { this.actions.useItem(item); return; }
      // A hào quang in a hand slot is on by itself (server, C2S.aura): the click attacks with the other hand's skill
      // (or Công kích vật lý) when it is on an enemy, otherwise it does nothing more.
      let skill = skillbar.skillAt(slot);
      if (typeof slot !== 'number' && skillbar.isAuraSlot(slot)) {
        if (!target || !this.isHostile(target)) return;
        const other = slot === 'left' ? 'right' : 'left';
        skill = !skillbar.isAuraSlot(other) ? skillbar.skillAt(other) ?? BASIC_SKILL : BASIC_SKILL;
      }
      if (skill === null) { this.ui.notice(`Ô này chưa có chiêu: mở Kỹ năng (${KEYS.skills.label}) và kéo chiêu vào.`); return; }
      const offensive = getSkill(skill);
      this.auto?.pause(this.time.now, lock && target && offensive && skillCategory(offensive) === 'attack' ? target.id : undefined);
      this.room.send(C2S.cast, { skill, targetId: target?.id, x: Math.round(wx), y: Math.round(wy), lock: lock && !!target });
    };
    const move = (wx: number, wy: number) => {
      this.lastMoveSent = this.time.now;
      this.auto?.pause(this.time.now, null);
      this.room.send(C2S.move, { x: Math.round(wx), y: Math.round(wy) });
    };

    const openMenuFor = (target: ActorView, clientX: number, clientY: number) => {
      this.ui.openPlayerMenu?.({
        id: target.id,
        name: target.state.name,
        level: target.state.level,
        faction: target.state.faction,
        camp: target.state.camp,
        team: target.state.team,
        battleCamp: target.state.battleCamp,
        enmityTarget: target.state.enmityTarget,
        enmityAt: target.state.enmityAt,
      }, clientX, clientY);
    };
    let longPressTimer: ReturnType<typeof setTimeout> | null = null;
    let longPressStart: { x: number; y: number } | null = null;
    const cancelLongPress = () => {
      if (longPressTimer !== null) { clearTimeout(longPressTimer); longPressTimer = null; }
      longPressStart = null;
    };
    this.cleanups.push(cancelLongPress);

    const inside = (p: Phaser.Input.Pointer) => p.x >= 0 && p.y >= 0 && p.x < this.scale.width && p.y < this.scale.height;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      cancelLongPress();
      this.ui.closePlayerMenu?.();
      if (!this.ready || !inside(p)) return;
      p.updateWorldPoint(this.cameras.main);
      const ev = p.event as Partial<MouseEvent & PointerEvent> | undefined;
      // A drop under the cursor: pick it up (the server walks there first when far).
      const drop = !p.rightButtonDown() ? this.pickGround(p.worldX, p.worldY) : undefined;
      if (drop) { this.auto?.pause(this.time.now); this.room.send(C2S.pickup, { id: drop.id }); return; }
      const target = this.pickActor(p.worldX, p.worldY);
      const isOtherPlayer = !!target && target.state.kind === 'player' && target.id !== this.room.sessionId && !this.isActorHidden(target.state);
      if (p.rightButtonDown()) {
        if (ev?.ctrlKey && isOtherPlayer) {
          openMenuFor(target, ev.clientX ?? p.x, ev.clientY ?? p.y);
          return;
        }
        cast('right', p.worldX, p.worldY, target && target.state.kind !== 'npc' ? target : undefined);
        return;
      }
      // Mobile: long-press on another player opens the same context menu.
      if (ev?.pointerType === 'touch' && isOtherPlayer) {
        const cx = ev.clientX ?? p.x, cy = ev.clientY ?? p.y;
        longPressStart = { x: cx, y: cy };
        longPressTimer = setTimeout(() => {
          longPressTimer = null;
          longPressStart = null;
          if (this.views.get(target.id) === target && !this.isActorHidden(target.state)) {
            openMenuFor(target, cx, cy);
          }
        }, 500);
      }
      if (target && this.isHostile(target)) cast('left', target.x, target.y, target, true);
      else if (target?.state.kind === 'npc') this.talkTo(target);
      else if (target?.state.kind === 'player' && target.state.stallTitle && target.id !== this.room.sessionId) {
        stallInspectSilent.charId = '';
        this.room.send(C2S.stallInspect, { charId: target.id });
      }
      else move(p.worldX, p.worldY);
    });
    this.input.on('pointerup', () => cancelLongPress());
    // Hold the left button to keep walking toward the cursor; otherwise show what a click would do (original cursors).
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (longPressStart) {
        const ev = p.event as Partial<MouseEvent> | undefined;
        const cx = ev?.clientX ?? p.x, cy = ev?.clientY ?? p.y;
        if (Math.hypot(cx - longPressStart.x, cy - longPressStart.y) > 12) cancelLongPress();
      }
      if (!this.ready || !inside(p)) return;
      p.updateWorldPoint(this.cameras.main);
      const over = this.pickActor(p.worldX, p.worldY);
      const isStall = over?.state.kind === 'player' && !!over.state.stallTitle && over.id !== this.room.sessionId;
      this.setCursor(this.pickGround(p.worldX, p.worldY) ? 'pick'
        : !over ? 'normal' : over.state.kind === 'npc' || isStall ? 'talk' : this.isHostile(over) ? 'attack' : 'normal');
      if (!p.leftButtonDown() || this.time.now - this.lastMoveSent < MOVE_REPEAT_MS) return;
      if (over) return;
      move(p.worldX, p.worldY);
    });
    let wheelStepAt = 0;
    let wheelDir: -1 | 1 | 0 = 0;
    let pendingZoom: ZoomPct | null = null;
    let saveZoomTimer: ReturnType<typeof setTimeout> | null = null;
    const flushZoomSave = () => {
      if (saveZoomTimer !== null) { clearTimeout(saveZoomTimer); saveZoomTimer = null; }
      if (pendingZoom !== null && pendingZoom !== settings.get().zoom) settings.set({ zoom: pendingZoom });
      pendingZoom = null;
    };
    this.cleanups.push(flushZoomSave);

    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      if (dy === 0 || !inside(p)) return;
      const dir: -1 | 1 = dy > 0 ? -1 : 1;
      const now = performance.now();
      if (dir === wheelDir && now - wheelStepAt < 80) return;
      wheelStepAt = now;
      wheelDir = dir;
      const cur = pendingZoom ?? settings.get().zoom;
      const next = stepZoom(cur, dir);
      if (next === cur) return;
      pendingZoom = this.applyZoom(next);
      if (saveZoomTimer !== null) clearTimeout(saveZoomTimer);
      saveZoomTimer = setTimeout(flushZoomSave, 150);
    });

    const keys = this.input.keyboard;
    if (keys) {
      // Typing in a text box (map search…) must not trigger the game's hotkeys.
      const typing = (e: FocusEvent) => {
        keys.enabled = !(e.type === 'focusin' && (e.target as HTMLElement | null)?.matches?.('input:not([type=checkbox]):not([type=radio]), textarea'));
      };
      document.addEventListener('focusin', typing);
      document.addEventListener('focusout', typing);
      this.cleanups.push(() => { document.removeEventListener('focusin', typing); document.removeEventListener('focusout', typing); keys.enabled = true; });
      let lastKeyCastAt = 0;
      const findNearestHostile = (maxDist: number): ActorView | undefined => {
        if (!this.self) return undefined;
        let best: ActorView | undefined;
        let bestDist = maxDist;
        for (const v of this.views.values()) {
          if (!this.isHostile(v) || v.state.hp <= 0) continue;
          const d = isoDistance(this.self.x, this.self.y, v.x, v.y);
          if (d <= bestDist) { bestDist = d; best = v; }
        }
        return best;
      };
      this.triggerKeySlot = (slot: number, fromPointer: boolean) => {
        if (!this.self || this.self.state.hp <= 0) return;
        const kind = skillbar.classifyKeySlot(slot);
        if (kind === 'item') {
          const item = skillbar.itemAt(slot);
          if (item) this.actions.useItem(item);
          return;
        }
        if (kind === 'empty') {
          this.ui.notice(`Ô này chưa có chiêu: mở Kỹ năng (${KEYS.skills.label}) và kéo chiêu vào.`);
          return;
        }
        if (kind === 'passive') return;
        if (kind === 'aura') {
          skillbar.selectRight(slot);
          return;
        }
        if (kind === 'attack') skillbar.selectLeft(slot);

        const now = this.time.now;
        if (!canTriggerKeyCast(lastKeyCastAt, now)) return;
        const skillId = skillbar.skillAt(slot);
        const s = skillId !== null ? getSkill(skillId) : undefined;
        if (!s) return;
        lastKeyCastAt = now;

        let wx = this.self.x;
        let wy = this.self.y;
        let target: ActorView | undefined;
        if (s.style !== SkillStyle.State) {
          const p = this.input.activePointer;
          if (fromPointer && inside(p)) {
            const wp = this.cameras.main.getWorldPoint(p.x, p.y);
            wx = wp.x;
            wy = wp.y;
            const picked = this.pickActor(wp.x, wp.y);
            target = picked && picked.state.kind !== 'npc' ? picked : undefined;
          } else if (kind === 'attack' || skillCategory(s) === 'debuff') {
            const range = Math.max(castRange(s, Math.max(1, skillbar.levelOf(s.id))) + 150, 600);
            const enemy = findNearestHostile(range);
            if (enemy) {
              wx = enemy.x;
              wy = enemy.y;
              target = enemy;
            }
          }
        }
        cast(slot, wx, wy, target, kind === 'attack' && !!target && this.isHostile(target));
      };
      // Shortcuts: input/keymap.ts. Esc is handled by the window manager (ui/kit/dialog.ts).
      SLOT_KEYS.forEach((name, i) => keys.on(`keydown-${name}`, (ev?: KeyboardEvent) => {
        if (!ev?.repeat) this.triggerKeySlot(i, true);
      }));
      const bind = (action: KeyAction, run: (event: KeyboardEvent) => void) => keys.on(`keydown-${KEYS[action].code}`, run);
      // Tab would move the browser focus: keep it for the big map.
      keys.addCapture(KEYS.bigmap.code);
      bind('skills', () => this.ui.toggleWindow('skills'));
      bind('bigmap', event => {
        if (event?.shiftKey) this.ui.toggleWindow('travel');
        else this.ui.toggleWindow('bigmap');
      });
      bind('pk', () => this.actions.pk());
      bind('team', () => this.ui.toggleWindow('team'));
      bind('kytran', () => this.ui.toggleWindow('kytran'));
      bind('shop', () => this.ui.toggleWindow('shop'));
      bind('mount', () => this.ui.toggleMount());
      bind('auto', event => {
        if (event?.shiftKey) this.ui.setAuto(!this.ui.auto);
        else this.ui.openAuto();
      });
      bind('autoToggle', () => this.ui.setAuto(!this.ui.auto));
      bind('bag', () => this.ui.toggleWindow('bag'));
      bind('char', () => this.ui.toggleWindow('char'));
      bind('travel', () => this.ui.toggleWindow('travel'));
    }
  }

  /** Original cursor on the game canvas (the page itself uses the normal one, see ui/kit/theme.css). */
  private setCursor(kind: CursorKind): void {
    if (kind === this.cursor) return;
    this.cursor = kind;
    this.game.canvas.style.cursor = cursorCss(kind);
  }

  /** The orders the interface (and auto-fight) give the world: one C2S message each (game/ports.ts). */
  private makeActions(): WorldActions {
    return {
      pk: () => this.room.send(C2S.pk, { mode: ((this.self?.state.pk ?? 0) + 1) % 3 }),
      team: msg => this.room.send(C2S.team, msg),
      tong: msg => this.room.send(C2S.tong, msg),
      suggest: msg => this.room.send(C2S.suggest, msg),
      respawn: () => this.room.send(C2S.respawn, {}),
      useItem: defId => {
        const index = bagIndexOf(defId);
        if (index < 0) this.ui.notice(`Trong hành trang không còn ${ITEMS[defId]?.name ?? 'vật phẩm này'}.`);
        else this.room.send(C2S.use, { index });
      },
      useKeySlot: slot => this.triggerKeySlot(slot, false),
      moveTo: (x, y) => this.room.send(C2S.move, { x, y }),
      mount: on => this.room.send(C2S.mount, { on }),
      equip: (index, slot) => this.room.send(C2S.equip, { index, slot }),
      unequip: slot => this.room.send(C2S.unequip, { slot }),
      buy: (item, count = 1) => this.room.send(C2S.buy, { item, count }),
      sell: index => this.room.send(C2S.sell, { index }),
      sellBatch: indices => { if (indices.length) this.room.send(C2S.sell, { indices }); },
      use: index => this.room.send(C2S.use, { index }),
      discard: index => this.room.send(C2S.discard, { index }),
      forge: (item, series, lines, token) => this.room.send(C2S.forge, { item, series, lines, token }),
      forgeBatch: (batch, token) => { if (batch.length) this.room.send(C2S.forge, { batch, token }); },
      vanloc: msg => this.room.send(C2S.vanloc, msg),
      tremble: msg => this.room.send(C2S.tremble, msg),
      chat: (text, ch) => this.room.send(C2S.chat, { text, ch }),
      tradePost: msg => this.room.send(C2S.tradePost, msg),
      tradeBuy: id => this.room.send(C2S.tradeBuy, { id }),
      buyKnb: count => this.room.send(C2S.buyKnb, { count }),
      chatReact: (id, emoji) => this.room.send(C2S.chatReact, { id, emoji }),
      chatMore: before => this.room.send(C2S.chatMore, { before }),
      bagMove: (from, to) => this.room.send(C2S.bagMove, { from, to }),
      bagSort: (page, target) => this.room.send(C2S.bagSort, { page, target }),
      bagSplit: (from, qty, target, to) => this.room.send(C2S.bagSplit, { from, qty, target, to }),
      stashMove: (from, to) => this.room.send(C2S.stashMove, { from, to }),
      bagToStash: (from, to, page) => this.room.send(C2S.bagToStash, { from, to, page }),
      stashToBag: (from, to, page) => this.room.send(C2S.stashToBag, { from, to, page }),
      stashCurrency: (op, currency, amount) => this.room.send(C2S.stashCurrency, { op, currency, amount }),
      returnTraining: () => this.room.send(C2S.train, { returnPrevious: true }),
      teleport: (mapId, tkCamp) => this.room.send(C2S.teleport, tkCamp ? { mapId, tkCamp } : { mapId }),
      setSkillLevel: (skill, level) => this.room.send(C2S.skillLevel, { skill, level }),
      devMoney: amount => this.room.send(C2S.devMoney, { amount }),
      devLevel: levels => this.room.send(C2S.devLevel, { levels }),
      devSpeed: msg => this.room.send(C2S.devSpeed, msg),
      addPotential: (stat, n) => this.room.send(C2S.addPotential, { stat, n }),
      joinFaction: faction => this.room.send(C2S.joinFaction, { faction }),
      raiseSkill: skill => this.room.send(C2S.raiseSkill, { skill }),
      toggleSkillLock: skill => this.room.send(C2S.toggleSkillLock, { skill }),
      token: msg => this.room.send(C2S.token, msg),
      stallInspect: charId => {
        stallInspectSilent.charId = '';
        this.room.send(C2S.stallInspect, { charId });
      },
      stallPrice: (uid, price, currency) => this.room.send(C2S.stallPrice, { uid, price, currency }),
      stallOpen: title => this.room.send(C2S.stallOpen, { title }),
      stallClose: () => this.room.send(C2S.stallClose, {}),
      stallBuy: (sellerCharId, uid, price, currency) => this.room.send(C2S.stallBuy, { sellerCharId, uid, price, currency }),
      mailList: () => this.room.send(C2S.mailList, {}),
      mailSend: msg => this.room.send(C2S.mailSend, msg),
      mailClaim: id => this.room.send(C2S.mailClaim, { id }),
      mailDelete: id => this.room.send(C2S.mailDelete, { id }),
      tkAction: msg => this.room.send(C2S.tkAction, msg),
      activityAction: msg => this.room.send(C2S.activityAction, msg),
      requestCityTax: () => this.room.send(C2S.cityTax, {}),
      tayTuy: msg => this.room.send(C2S.tayTuy, msg),
      inspect: targetId => this.room.send(C2S.inspect, { targetId }),
      devEditChar: msg => this.room.send(C2S.devEditChar, msg),
      enmity: targetId => this.room.send(C2S.enmity, { targetId: targetId ?? '' }),
      follow: targetId => {
        if (targetId) this.auto?.pause(this.time.now, null);
        this.room.send(C2S.follow, { targetId: targetId ?? '' });
      },
    };
  }

  /** Auto-fight (shared auto/AutoPlay.ts, also the bots' brain) sends the same orders as clicks; the interface's switch starts / stops it. */
  private setAutoAura: (id: number | null) => void = () => {};

  private setupAuto(): void {
    const auto = new AutoPlay({
      learnedSkills: () => Object.keys(skillbar.levels).map(Number).filter(id => skillbar.levelOf(id) > 0),
      aura: id => this.setAutoAura(id),
      self: () => this.self,
      actors: () => this.views.values(),
      safe: () => !this.self || combatRulesAt(this.meta, this.self.state).safe,
      hostile: target => { const v = this.views.get(target.id); return !!v && this.isHostile(v); },
      skillAt: slot => skillbar.skillAt(slot),
      usable: skill => {
        const s = getSkill(skill);
        return !!s && skillbar.levelOf(skill) > 0 && skillbar.usable(skill) && !(s.noHorse && this.self?.state.mounted);
      },
      usableIgnoreMount: skill => {
        const s = getSkill(skill);
        return !!s && skillbar.levelOf(skill) > 0 && skillbar.usable(skill);
      },
      resourceCost: skill => { const s = getSkill(skill); return s ? skillResourceCost(s, Math.max(1, skillbar.levelOf(skill))) : undefined; },
      cost: skill => { const s = getSkill(skill); const c = s && skillResourceCost(s, Math.max(1, skillbar.levelOf(skill))); return c?.resource === 'mp' ? c.amount : 0; },
      ready: skill => {
        const s = getSkill(skill);
        if (!s || !skillbar.usable(skill) || !skillbar.offCooldown(skill)) return false;
        return !!this.self && canPaySkillCost(skillResourceCost(s, Math.max(1, skillbar.levelOf(skill))), this.self.state);
      },
      range: skill => { const s = getSkill(skill); return s ? castRange(s, Math.max(1, skillbar.levelOf(skill))) : 0; },
      melee: skill => { const s = getSkill(skill); return !!s && isMelee(s); },
      cast: (skill, target, x, y, lock, reach) => {
        this.room.send(C2S.cast, { skill, targetId: target?.id, x: Math.round(x), y: Math.round(y), lock, reach });
      },
      move: (x, y) => this.room.send(C2S.move, { x: Math.round(x), y: Math.round(y) }),
      mount: on => this.room.send(C2S.mount, { on }),
      bag: () => inventory.get().bag,
      money: () => inventory.get().money,
      use: index => this.actions.use(index),
      sell: index => this.actions.sell(index),
      sellBatch: indices => this.actions.sellBatch(indices),
      buy: (item, count) => this.actions.buy(item, count),
      sortBag: () => this.actions.bagSort(-1, 'bag'),
      wearable: def => { const v = itemViewer(this.self?.state ?? null); return !!v && !equipError(def, v); },
      drops: () => [...this.ground.values()].map(v => ({ id: v.id, x: v.g.x, y: v.g.y, owner: v.g.owner, team: v.g.team, def: v.g.def, q: v.g.q })),
      pickup: (id, noWalk) => this.room.send(C2S.pickup, noWalk ? { id, noWalk: true } : { id }),
      train: (quiet, returnPrevious, scavenge, excludeMaps) => this.room.send(C2S.train, { quiet, returnPrevious, scavenge, excludeMaps }),
      equip: () => inventory.get().equip,
      charSeries: () => seriesOf(FACTIONS[this.self?.state.faction ?? '']?.element),
      goTown: () => {
        const portalIdx = inventory.get().bag.findIndex(it => it?.def === TOWN_PORTAL_ID);
        if (portalIdx >= 0) this.actions.use(portalIdx);
        else this.room.send(C2S.teleport, { mapId: TOWN_MAP_ID });
      },
      respawn: () => this.actions.respawn(),
      mapId: () => this.meta.id,
      activityState: () => activityState.get(),
      daTauState: () => {
        const st = activityState.get();
        return st ? { active: st.me.daTau.active, completedToday: st.me.daTau.completedToday, shxtPieces: st.shxtPieces } : null;
      },
      daTauNpc: () => {
        const n = this.npcs.find(it => it.npc.action === 'datau');
        return n ? { x: n.view.x, y: n.view.y } : null;
      },
      longNguNpc: () => {
        const n = this.npcs.find(it => it.npc.action === 'longngu');
        return n ? { x: n.view.x, y: n.view.y } : null;
      },
      smithNpc: () => {
        const n = this.npcs.find(it => it.npc.action === 'shop');
        return n ? { x: n.view.x, y: n.view.y } : getSmithNpcRawPos(this.meta.id);
      },
      stallInspect: charId => {
        stallInspectSilent.charId = charId;
        stallInspectSilent.until = Date.now() + 5000;
        this.room.send(C2S.stallInspect, { charId });
      },
      stallBuy: (sellerCharId, uid, price, currency) => this.room.send(C2S.stallBuy, { sellerCharId, uid, price, currency }),
      stallDetail: () => ({ detail: stallDetail.get(), version: stallDetailVersion.value }),
      satThuNpc: () => {
        const n = this.npcs.find(it => it.npc.action === 'satthu');
        return n ? { x: n.view.x, y: n.view.y } : null;
      },
      teleport: mapId => this.room.send(C2S.teleport, { mapId }),
      activityAction: msg => this.actions.activityAction(msg),
      teamLeaderPos: () => {
        const self = this.self;
        if (!self || self.state.teamLeader) return null;
        const teamId = self.state.team;
        if (teamId) {
          for (const v of this.views.values()) {
            if (!v.isSelf && v.state.kind === 'player' && v.state.team === teamId && v.state.teamLeader && v.state.hp > 0) {
              return { x: v.x, y: v.y };
            }
          }
        }
        const leaderName = team.get()?.leader;
        if (!leaderName) return null;
        const marker = this.mapMarkers.find(m => m.kind === 'team' && m.name === leaderName);
        return marker ? { x: marker.x, y: marker.y } : null;
      },
      teamState: () => team.get(),
      teamInvite: name => this.actions.team({ op: 'invite', name }),
      teamLeave: () => this.actions.team({ op: 'leave' }),
      scavengeState: active => this.room.send(C2S.scavengeState, { active }),
      luckBuffs: () => progress.get()?.luckBuffs,
      notice: text => this.ui.notice(text),
      stop: why => this.ui.setAuto(false, why),
    });
    this.auto = auto;
    this.ui.onAuto = on => {
      if (on) { auto.start(); auto.update(this.time.now, settings.get()); }
      else auto.stop();
    };
    // Auto stays on across maps (bãi luyện công, town round, revive — like jx-web-main): carry on on the new map.
    if (this.ui.auto) auto.start();
    this.cleanups.push(() => { if (this.ui.onAuto) this.ui.onAuto = null; this.auto = null; });
  }

  /** Drop under the cursor (front-most). */
  private pickGround(wx: number, wy: number): GroundView | undefined {
    let best: GroundView | undefined;
    for (const g of this.ground.values()) if (g.contains(wx, wy) && (!best || g.g.y > best.g.y)) best = g;
    return best;
  }

  /** Front-most actor under the cursor (excluding self), town NPCs included. */
  private pickActor(wx: number, wy: number): ActorView | undefined {
    let best: ActorView | undefined;
    const all = [...this.views.values(), ...this.npcs.map(n => n.view)];
    for (const view of all) {
      if (view.isSelf || !view.contains(wx, wy)) continue;
      if (!best || view.y > best.y) best = view;
    }
    return best;
  }

  /** Click on a town NPC: their talk window; the choice opens the shop, the map list or the horses. */
  private talkTo(view: ActorView): void {
    const npc = this.npcs.find(n => n.view === view)?.npc;
    if (!npc) return;
    if (npc.talk) {
      this.ui.talk({
        name: npc.name,
        res: npc.res,
        text: npc.talk.text,
        options: npc.talk.options.map(opt => ({ label: opt.label, run: () => this.actions.teleport(opt.toMap) })),
      });
      return;
    }
    const line = NPC_LINES[npc.action];
    if (npc.action === 'tkRecruit') {
      const camp = npc.tkCamp === 'kim' ? 'kim' : 'tong';
      const campName = camp === 'kim' ? 'Đại Kim' : 'Đại Tống';
      this.ui.talk({
        name: npc.name, res: npc.res,
        text: `Chiến trường Tống Kim đang chiêu mộ hào kiệt (cấp ≥ 60, phí 3.000 lượng). Hiệp sĩ muốn gia nhập phe ${campName}?`,
        options: [
          { label: `Báo danh phe ${campName} (3.000 lượng)`, run: () => this.actions.tkAction({ op: 'register', camp }) },
        ],
      });
      return;
    }
    if (npc.action === 'tkQuartermaster') {
      this.ui.talk({
        name: npc.name, res: npc.res, text: line.text,
        options: [
          { label: 'Mở cửa hàng Quân Nhu Quan (mua bằng điểm tích lũy)', run: () => this.ui.toggleWindow('tkshop', true) },
          { label: 'Đổi 500 điểm tích lũy (+50.000 EXP)', run: () => this.actions.tkAction({ op: 'exchangeExp', amount: 500 }) },
          { label: 'Đổi 1.000 điểm tích lũy (+100.000 EXP)', run: () => this.actions.tkAction({ op: 'exchangeExp', amount: 1000 }) },
          { label: 'Đổi 5.000 điểm tích lũy (+500.000 EXP)', run: () => this.actions.tkAction({ op: 'exchangeExp', amount: 5000 }) },
          { label: 'Đổi tất cả điểm tích lũy', run: () => this.actions.tkAction({ op: 'exchangeExp', amount: 0 }) },
        ],
      });
      return;
    }
    if (npc.action === 'tkScout') {
      this.ui.talk({
        name: npc.name, res: npc.res, text: line.text,
        options: [{ label: line.option, run: () => this.actions.tkAction({ op: 'scout' }) }],
      });
      return;
    }
    if (npc.action === 'tkGate') {
      this.ui.talk({
        name: npc.name, res: npc.res, text: line.text,
        options: [{ label: line.option, run: () => this.actions.tkAction({ op: 'exitGate' }) }],
      });
      return;
    }
    if (npc.action === 'satthu') {
      this.ui.talk({
        name: npc.name, res: npc.res, text: line.text,
        options: [
          { label: 'Nhận Nhiệm vụ Sát Thủ (9x)', run: () => { this.actions.activityAction({ op: 'satthuAccept' }); this.ui.openActivities?.('satthu'); } },
          { label: 'Di chuyển nhanh tới Boss Sát Thủ', run: () => this.actions.activityAction({ op: 'satthuTeleport' }) },
          { label: 'Báo danh Vượt Ải (Thách Thức Thời Gian)', run: () => { this.actions.activityAction({ op: 'vuotAiEnter' }); this.ui.openActivities?.('vuotai'); } },
          { label: 'Mở bảng chi tiết Sát Thủ / Vượt Ải', run: () => this.ui.openActivities?.('satthu') },
        ],
      });
      return;
    }
    if (npc.action === 'datau') {
      this.ui.talk({
        name: npc.name, res: npc.res, text: line.text,
        options: [
          { label: 'Nhận nhiệm vụ Dã Tẩu mới', run: () => { this.actions.activityAction({ op: 'datauAccept' }); this.ui.openActivities?.('datau'); } },
          { label: 'Mở bảng Dã Tẩu & Mốc thưởng', run: () => this.ui.openActivities?.('datau') },
        ],
      });
      return;
    }
    if (npc.action === 'longngu') {
      const ln = activityState.get()?.me.longNgu;
      const branches = ln?.branches ?? { chinh: 0, trung: 0, ta: 0 };
      const active = ln?.active ?? null;
      const allDone = !active && branches.chinh >= 5 && branches.trung >= 5 && branches.ta >= 5;
      if (allDone) {
        this.ui.talk({
          name: npc.name, res: npc.res,
          text: 'Bạn đã hoàn thành toàn bộ nhiệm vụ Long Ngũ (Chính phái, Trung lập, Tà phái)!',
          options: [],
        });
        return;
      }
      const branchDefs: { key: 'chinh' | 'trung' | 'ta'; name: string; label: string }[] = [
        { key: 'chinh', name: 'Chính phái', label: 'Nhận nhiệm vụ Chính phái (Mạc Sầu)' },
        { key: 'trung', name: 'Trung lập', label: 'Nhận nhiệm vụ Trung lập (Phó Nam Băng)' },
        { key: 'ta', name: 'Tà phái', label: 'Nhận nhiệm vụ Tà phái (Vân Nhi)' },
      ];
      const doneNames = branchDefs.filter(b => branches[b.key] >= 5).map(b => `${b.name} (5/5)`);
      const text = doneNames.length
        ? `${line.text}\nĐã hoàn thành: ${doneNames.join(', ')}.`
        : line.text;
      const options: { label: string; run: () => void }[] = [];
      if (!active) {
        for (const b of branchDefs) {
          if (branches[b.key] < 5) {
            options.push({
              label: b.label,
              run: () => { this.actions.activityAction({ op: 'longnguAccept', branch: b.key }); this.ui.openActivities?.('longngu'); },
            });
          }
        }
      } else if (active.killed) {
        options.push({
          label: 'Trả nhiệm vụ Long Ngũ hiện tại',
          run: () => { this.actions.activityAction({ op: 'longnguComplete' }); this.ui.openActivities?.('longngu'); },
        });
      }
      options.push({ label: 'Mở bảng Nhiệm vụ Long Ngũ (2x–6x)', run: () => this.ui.openActivities?.('longngu') });
      this.ui.talk({ name: npc.name, res: npc.res, text, options });
      return;
    }
    if (npc.action === 'luckyNumber') {
      this.ui.talk({
        name: npc.name, res: npc.res, text: line.text,
        options: [
          { label: 'Mở màn hình Quay Số Thần Tài', run: () => this.ui.openActivities?.('lucky') },
        ],
      });
      return;
    }
    if (npc.action === 'cityTax') {
      this.ui.talk({
        name: npc.name, res: npc.res, text: line.text,
        options: [
          { label: line.option, run: () => { this.actions.requestCityTax(); this.ui.openCityTax?.(); } },
        ],
      });
      return;
    }
    if (npc.action === 'taytuy') {
      this.ui.talk({
        name: npc.name, res: npc.res, text: line.text,
        options: [{ label: line.option, run: () => this.ui.openTayTuy?.('island') }],
      });
      return;
    }
    if (npc.action === 'travel' && isTayTuyCity(this.meta.id)) {
      this.ui.talk({
        name: npc.name, res: npc.res, text: line.text,
        options: [
          { label: line.option, run: () => this.ui.toggleWindow('travel', true) },
          { label: 'Đi Tẩy Tủy Đảo', run: () => this.ui.openTayTuy?.('enter') },
        ],
      });
      return;
    }
    if (npc.action === 'phonglangdo') {
      if (isPldBoatMap(this.meta.id)) {
        const phase = activityState.get()?.pld.phase ?? 'closed';
        if (phase === 'sailing' || phase === 'arriving') {
          this.ui.talk({
            name: npc.name,
            res: npc.res,
            text: 'Thuyền đang vượt sông, không thể xuống thuyền lúc này! Quý hiệp khách hãy tiêu diệt Thủy Tặc và đợi thuyền cập bến.',
            options: [],
          });
        } else {
          this.ui.talk({
            name: npc.name,
            res: npc.res,
            text: 'Thuyền vẫn đang chờ rời bến. Hiệp sĩ muốn xuống thuyền quay về bến Phong Lăng Độ không?',
            options: [
              { label: 'Xuống thuyền quay về bến Phong Lăng Độ', run: () => this.actions.activityAction({ op: 'pldLeave' }) },
            ],
          });
        }
        return;
      }
      this.ui.talk({
        name: npc.name, res: npc.res, text: line.text,
        options: [
          { label: 'Lên thuyền Phong Lăng Độ (Thuyền 1)', run: () => this.actions.activityAction({ op: 'pldBoard', boatIndex: 0 }) },
          { label: 'Xem lịch & trạng thái Phong Lăng Độ', run: () => this.ui.openActivities?.('pld') },
        ],
      });
      return;
    }
    if (npc.action === 'shop') {
      this.ui.talk({
        name: npc.name,
        res: npc.res,
        text: line.text,
        options: [
          { label: line.option, run: () => this.ui.toggleWindow('shop', true) },
          { label: 'Chế tạo', run: () => this.ui.openForge?.() },
          { label: 'Khảm nạm', run: () => this.ui.openTremble?.() },
          { label: 'Đổi Hoàng Kim', run: () => this.ui.openVanLoc?.() },
        ],
      });
      return;
    }
    if (npc.action === 'stash') {
      this.ui.toggleWindow('stash', true);
      return;
    }
    const winId = NPC_WINDOWS[npc.action];
    if (!winId) return;
    const open = () => this.ui.toggleWindow(winId, true);
    this.ui.talk({ name: npc.name, res: npc.res, text: line.text, options: [{ label: line.option, run: open }] });
  }

  private isActorHidden(state: ActorState): boolean {
    if (state.stealth) return true;
    if (!state.states) return false;
    for (const id of state.states) if (getSkill(id)?.attrs?.hide) return true;
    return false;
  }

  private stealthModeFor(view: ActorView): 'visible' | 'translucent' | 'hidden' {
    if (!this.isActorHidden(view.state)) return 'visible';
    if (view.isSelf) return 'translucent';
    if (view.state.stealth) return 'hidden';
    const me = this.self?.state;
    if (!me) return 'hidden';
    if (me.battleCamp || view.state.battleCamp) {
      return !!me.battleCamp && me.battleCamp === view.state.battleCamp ? 'translucent' : 'hidden';
    }
    if (me.team && me.team === view.state.team) return 'translucent';
    return 'hidden';
  }

  /** Client-side hint only; the server decides with the same canAttack rules. */
  private isHostile(view: ActorView): boolean {
    if (this.isActorHidden(view.state)) return false;
    if (view.state.hp <= 0 || !this.self || combatPairRules(this.meta, this.self.state, view.state).safe || view.state.kind === 'npc') return false;
    const me = this.self.state;
    if (me.battleCamp || view.state.battleCamp) {
      return !!me.battleCamp && !!view.state.battleCamp && me.battleCamp !== view.state.battleCamp;
    }
    if (view.state.kind === 'monster') return true;
    if (!me || !combatPairRules(this.meta, me, view.state).pvp || view.state.kind !== 'player') return false;
    const enmity = isEnmityActive(
      {
        kind: 'player', id: this.room.sessionId, dead: me.hp <= 0,
        camp: (me.camp || 'new') as Camp, team: me.team ?? '',
        battleCamp: (me.battleCamp || '') as 'tong' | 'kim' | '',
        enmityTarget: me.enmityTarget ?? '', enmityAt: me.enmityAt ?? 0,
      },
      {
        kind: 'player', id: view.id, dead: view.state.hp <= 0,
        camp: (view.state.camp || 'new') as Camp, team: view.state.team ?? '',
        battleCamp: (view.state.battleCamp || '') as 'tong' | 'kim' | '',
        enmityTarget: view.state.enmityTarget ?? '', enmityAt: view.state.enmityAt ?? 0,
      },
      Date.now(),
    );
    return enmity || pvpAllowed(
      { pk: me.pk, camp: (me.camp || 'new') as Camp, team: me.team ?? '', tongId: me.tongId ?? '' },
      { camp: (view.state.camp || 'new') as Camp, team: view.state.team ?? '', tongId: view.state.tongId ?? '' });
  }

  private isEnemyForHpBar(view: ActorView): boolean {
    if (view.isSelf || view.state.kind === 'npc' || view.state.hp <= 0) return false;
    const me = this.self?.state;
    if (me?.battleCamp || view.state.battleCamp) {
      return !!me?.battleCamp && !!view.state.battleCamp && me.battleCamp !== view.state.battleCamp;
    }
    if (view.state.kind === 'monster') return true;
    return this.isHostile(view);
  }

  // ======================= frame =======================

  update(_time: number, deltaMs: number): void {
    if (!this.ready) return;
    const dt = deltaMs / 1000;
    let inViewCount = 0;
    for (const view of this.views.values()) {
      if (view.isInView && !view.isStealthHidden) inViewCount++;
    }
    const { crowdFx, showPlayerNames, enemyHpBarsOnly } = settings.get();
    const lod = resolveCrowdLod(crowdFx, inViewCount);
    this.effects.setCrowdLod(lod);
    for (const view of this.views.values()) {
      view.setPeaceful(combatRulesAt(this.meta, view.state).safe);
      view.setStealth(this.stealthModeFor(view));
      view.setShowPlayerName(showPlayerNames);
      view.setShowHpBar(!enemyHpBarsOnly || this.isEnemyForHpBar(view));
      view.setCrowdLod({ hideShadow: lod.hideOtherShadow, hideMantle: lod.hideOtherMantle, hideDecor: lod.hideOtherDecor });
      view.update(dt);
    }
    for (const n of this.npcs) n.view.update(dt);
    drainTextureUploads(this);
    this.effects.update(deltaMs);
    this.auto?.update(this.time.now, settings.get());
    this.mapView?.update(this.cameras.main.worldView);
    const self = this.self;
    if (self) {
      const syncedCount = (this.room.state as { playerCount?: number } | undefined)?.playerCount;
      let players = typeof syncedCount === 'number' && syncedCount > 0 ? syncedCount : 0;
      const needActors = !this.ui.needsMapActors || this.ui.needsMapActors(performance.now());
      let visibleViews: ActorView[] | null = null;
      if (needActors) {
        visibleViews = [];
        for (const v of this.views.values()) {
          if (players === 0 && v.state.kind === 'player') players++;
          if (!v.isStealthHidden) visibleViews.push(v);
        }
      } else if (players === 0) {
        for (const v of this.views.values()) {
          if (v.state.kind === 'player') players++;
        }
      }
      audio.listener = { x: self.x, y: self.y };
      this.ui.update(self.state, players);
      if (visibleViews) {
        this.ui.drawMinimap(visibleViews, this.room.sessionId, this.cameras.main.worldView, self);
        if (!this.ui.isBigMapOpen || this.ui.isBigMapOpen()) {
          this.ui.drawBigMap(visibleViews, this.room.sessionId, this.npcLabels, self);
        }
      }
    }
  }

  private syncBoatNpcs(): void {
    const phase = activityState.get()?.pld.phase ?? 'closed';
    const hideBoatNpcs = isPldBoatMap(this.meta.id) && (phase === 'sailing' || phase === 'arriving');
    if (hideBoatNpcs) {
      if (this.npcs.length) {
        for (const n of this.npcs) n.view.destroy();
        this.npcs = [];
        this.npcLabels = [];
      }
      return;
    }
    if (!this.npcs.length) {
      this.npcs = (TOWN_NPCS[this.meta.id] ?? []).map(npc => ({
        npc, view: new ActorView(this, npc.id, npcState(this.meta.id, npc), false, true),
      }));
      this.npcLabels = this.npcs.map(n => ({ x: n.view.x, y: n.view.y, name: n.npc.name }));
    }
  }

  private teardown(): void {
    clearTextureQueue(this);
    for (const fn of this.cleanups) { try { fn(); } catch { /* listener already gone */ } }
    this.cleanups = [];
    this.effects?.destroy();
    for (const view of this.views.values()) view.destroy();
    this.views.clear();
    for (const n of this.npcs) n.view.destroy();
    for (const g of this.ground.values()) g.destroy();
    this.ground.clear();
    this.npcs = [];
    this.npcLabels = [];
    this.portalLabels = [];
    this.mapView?.destroy();
    this.mapView = null;
    this.input.removeAllListeners();
    this.input.keyboard?.removeAllListeners();
    this.ready = false;
  }
}
