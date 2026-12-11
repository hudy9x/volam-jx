import {
  activeServerEventBonus,
  formatServerEventNotice,
  isServerEventActive,
  normalizeServerEventConfig,
  type ActiveServerEventBonus,
  type NoticeTone,
  type ServerEventConfig,
  type ServerEventStateMsg,
} from '@vltk/shared';
import { db } from '../account/db.js';
import type { World } from './World.js';

/** Quản lý cấu hình Sự kiện Server (lưu bền DB, phát thông báo toàn hệ thống và theo dõi chuyển trạng thái khung giờ). */
export class ServerEventManager {
  private config: ServerEventConfig;
  private lastActive: boolean;
  private worldProvider: (() => Iterable<World>) | null = null;
  private stateBroadcaster: ((state: ServerEventStateMsg) => void) | null = null;

  constructor() {
    this.config = normalizeServerEventConfig(db.getServerEvent());
    this.lastActive = isServerEventActive(this.config);
  }

  setWorldProvider(fn: () => Iterable<World>): void {
    this.worldProvider = fn;
  }

  setStateBroadcaster(fn: (state: ServerEventStateMsg) => void): void {
    this.stateBroadcaster = fn;
  }

  reloadFromDb(now = Date.now()): ServerEventStateMsg {
    this.config = normalizeServerEventConfig(db.getServerEvent());
    this.lastActive = isServerEventActive(this.config, now);
    return this.snapshot(now);
  }

  getConfig(): ServerEventConfig {
    return { ...this.config };
  }

  snapshot(now = Date.now()): ServerEventStateMsg {
    return {
      config: { ...this.config },
      active: isServerEventActive(this.config, now),
    };
  }

  activeBonus(now = Date.now()): ActiveServerEventBonus {
    return activeServerEventBonus(this.config, now);
  }

  announceAll(text: string, tone: NoticeTone = 'victory', banner = true): void {
    if (!this.worldProvider) return;
    for (const w of this.worldProvider()) {
      w.hooks.announce(text, tone, banner);
    }
  }

  updateConfig(patch: Partial<ServerEventConfig>, now = Date.now()): ServerEventStateMsg {
    const next = normalizeServerEventConfig(patch);
    this.config = next;
    db.setServerEvent(next);
    const active = isServerEventActive(next, now);
    this.lastActive = active;
    const snap = { config: { ...next }, active };
    this.stateBroadcaster?.(snap);
    const tone: NoticeTone = next.enabled ? 'victory' : 'default';
    this.announceAll(formatServerEventNotice(next, active, 'saved'), tone, true);
    return snap;
  }

  tick(now = Date.now()): void {
    const active = isServerEventActive(this.config, now);
    if (active === this.lastActive) return;
    this.lastActive = active;
    const snap = { config: { ...this.config }, active };
    this.stateBroadcaster?.(snap);
    if (!this.config.enabled) return;
    const msg = formatServerEventNotice(this.config, active, active ? 'started' : 'ended');
    this.announceAll(msg, active ? 'victory' : 'default', true);
  }
}

export const serverEvent = new ServerEventManager();
