import { DEFAULT_AUTO, type AutoSettings } from '@vltk/shared';
import { snapZoom, type ZoomPct } from '../game/display';
import { normalizeCrowdFxMode, type CrowdFxMode } from '../game/crowdLod';
import { storage } from '../platform/storage';
import { viewportChoice, type ViewportChoice } from '../platform/viewport';

/**
 * Player options of this device (Tùy chỉnh): sound volumes, mute, interface toggles, auto-fight options (shared
 * auto/settings.ts, the same options a bot scenario sets).
 */
export interface Settings extends AutoSettings {
  /** Tắt tiếng. */
  mute: boolean;
  /** Âm lượng chung, hiệu ứng, nhạc nền: 0–100. */
  master: number;
  sfx: number;
  music: number;
  /** Bản đồ nhỏ đang mở. */
  minimap: boolean;
  /** Độ phóng camera (%): 100 | 150 | 200. */
  zoom: ZoomPct;
  viewport: ViewportChoice;
  /** Hiệu ứng đông người: auto | full | minimal. */
  crowdFx: CrowdFxMode;
  /** Hiện số điểm sát thương / hồi máu bay lên. */
  showDamageNumbers: boolean;
  /** Hiện tên kỹ năng phụ trợ / bùa lợi-hại bay lên. */
  showStateNames: boolean;
  /** Hiện tên người chơi (vẫn giữ thanh máu). */
  showPlayerNames: boolean;
  /** Chỉ hiện thanh máu của địch (quái, boss, phe đối địch). */
  enemyHpBarsOnly: boolean;
  /** Tổ đội: tự từ chối mọi lời mời. */
  teamRefuse: boolean;
}

const KEY = 'vltk.settings';
export const DEFAULT_SETTINGS: Settings = {
  ...DEFAULT_AUTO, mute: false, master: 80, sfx: 80, music: 50, minimap: true, zoom: 100, viewport: 'auto', crowdFx: 'auto', showDamageNumbers: true, showStateNames: true, showPlayerNames: true, enemyHpBarsOnly: false, teamRefuse: false,
};

type Listener = (s: Settings) => void;

class SettingsStore {
  private value: Settings;
  private listeners = new Set<Listener>();

  constructor() {
    const saved: Partial<Settings> = storage.getJson<Partial<Settings>>(KEY) ?? {};
    // Older builds kept the minimap flag on its own.
    if (storage.get('vltk.minimap.hidden') === '1' && saved.minimap === undefined) saved.minimap = false;
    if (saved.zoom !== undefined) saved.zoom = snapZoom(saved.zoom);
    saved.viewport = viewportChoice(saved.viewport);
    saved.crowdFx = normalizeCrowdFxMode(saved.crowdFx);
    this.value = { ...DEFAULT_SETTINGS, ...saved, ...DEFAULT_AUTO };
  }

  get(): Settings {
    return this.value;
  }

  set(patch: Partial<Settings>): void {
    if (patch.zoom !== undefined) patch = { ...patch, zoom: snapZoom(patch.zoom) };
    if (patch.viewport !== undefined) patch = { ...patch, viewport: viewportChoice(patch.viewport) };
    if (patch.crowdFx !== undefined) patch = { ...patch, crowdFx: normalizeCrowdFxMode(patch.crowdFx) };
    this.value = { ...this.value, ...patch };
    const global = { ...this.value } as Partial<Settings>;
    for (const key of Object.keys(DEFAULT_AUTO) as (keyof AutoSettings)[]) delete global[key];
    storage.setJson(KEY, global);
    for (const fn of this.listeners) fn(this.value);
  }

  /** Called now and on every change. */
  watch(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.value);
    return () => this.listeners.delete(fn);
  }
}

export const settings = new SettingsStore();
