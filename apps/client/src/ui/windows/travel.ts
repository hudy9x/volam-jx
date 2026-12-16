import { syncMapRegistry } from '../../net/api';
import {
  formatMapSeriesRates,
  isMapEnabled,
  isTayTuyMap,
  MAPS,
  mapLevelBand,
  mapTypeLabel,
  resolveTkSignupCamp,
  TK_SIGNUP_MAP_ID,
  type MapMeta,
  type MapSeriesFilter,
  type TkCamp,
} from '@vltk/shared';
import { dialogs } from '../kit/dialog';
import { $, mount } from '../kit/dom';
import type { HudContext } from '../hud/context';
import './travel.css';
import { progress } from '../../state/progress';
import { assetUrl } from '../../art/assets';
import { foldTravelQuery, resolveTravelSearch } from './travelSearch';

const ID = 'travel-panel';
const SEARCH_ALL_STORAGE_KEY = 'vltk.travel.search_all';

function loadSearchAll(): boolean {
  try {
    const raw = localStorage.getItem(SEARCH_ALL_STORAGE_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

function saveSearchAll(value: boolean): void {
  try {
    localStorage.setItem(SEARCH_ALL_STORAGE_KEY, value ? '1' : '0');
  } catch {
    // Ignore storage errors (private mode / quota).
  }
}
const SERIES_FILTERS: ReadonlyArray<{ id: MapSeriesFilter; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'balanced', label: 'Cân bằng' },
  { id: 'elemental', label: 'Ngũ hành' },
  { id: 'kim', label: 'Kim' },
  { id: 'moc', label: 'Mộc' },
  { id: 'thuy', label: 'Thủy' },
  { id: 'hoa', label: 'Hỏa' },
  { id: 'tho', label: 'Thổ' },
];

const HTML = `
<section id="${ID}" class="dlg hidden" data-title="Xa phu · Chuyển bản đồ">
  <button type="button" class="btn" id="travel-return" disabled>Trở lại bãi luyện công</button>
  <p class="muted" id="travel-return-note"></p>
  <div class="travel-search-row">
    <input id="travel-search" type="search" placeholder="Tìm bản đồ (gõ không dấu cũng được)…" autocomplete="off" />
    <label class="check travel-search-all"><input type="checkbox" id="travel-search-all" /> Tìm tất cả</label>
  </div>
  <div id="travel-types" class="tabs"></div>
  <div id="travel-series-filters" class="travel-series-filters"></div>
  <div id="travel-list"></div>
</section>`;

/** Xa phu · Chuyển bản đồ (T, NPC): every generated map as a card, towns first; search and kind/element filters on top. */
export class TravelWindow {
  private query = '';
  private searchAll = loadSearchAll();
  private manualTab = false;
  private level = 0;
  private type = '';
  private seriesFilter: MapSeriesFilter = 'all';
  private meta: MapMeta | null = null;

  constructor(parent: HTMLElement, private ctx: HudContext) {
    mount(parent, HTML);
    progress.watch(p => {
      this.renderReturn();
      const level = p?.progress.level ?? 0;
      if (level === this.level) return;
      this.level = level;
      if (dialogs.isOpen(ID)) { this.render(); void syncMapRegistry().then(() => { if (dialogs.isOpen(ID)) this.render(); }).catch(e => this.ctx.notice((e as Error).message)); }
    }, false);
    dialogs.register(ID);
    $('travel-return').addEventListener('click', () => { dialogs.close(ID); this.ctx.actions()?.returnTraining(); });
    $<HTMLInputElement>('travel-search').addEventListener('input', e => {
      this.query = foldTravelQuery((e.target as HTMLInputElement).value);
      this.manualTab = false;
      this.render();
    });
    const searchAllInput = $<HTMLInputElement>('travel-search-all');
    searchAllInput.checked = this.searchAll;
    searchAllInput.addEventListener('change', e => {
      this.searchAll = (e.target as HTMLInputElement).checked;
      saveSearchAll(this.searchAll);
      this.manualTab = false;
      this.render();
    });
  }

  toggle(open?: boolean): void {
    dialogs.toggle(ID, open);
    if (dialogs.isOpen(ID)) { this.render(); void syncMapRegistry().then(() => { if (dialogs.isOpen(ID)) this.render(); }).catch(e => this.ctx.notice((e as Error).message)); }
  }

  /** The map we are on ("Đang ở đây"). */
  setMap(meta: MapMeta): void {
    this.meta = meta;
    this.render();
  }

  private renderReturn(): void {
    const point = progress.get()?.trainingReturn;
    const button = $<HTMLButtonElement>('travel-return');
    button.disabled = !point || !this.meta?.safe || !isMapEnabled(point.mapId);
    $('travel-return-note').textContent = point
      ? `Điểm đã lưu: ${MAPS[point.mapId]?.name ?? point.mapId} (${point.x}, ${point.y}).${!this.meta?.safe ? ' Chỉ trở lại từ trong thành.' : ''}`
      : 'Chưa có điểm quay lại. Điểm được lưu khi rời bãi về thành bằng Thổ Địa Phù, Auto hoặc hồi sinh.';
  }

  private render(): void {
    this.renderReturn();
    const level = progress.get()?.progress.level ?? this.ctx.self()?.level ?? 0;
    const all = Object.values(MAPS).filter(m => isMapEnabled(m.id) && !isTayTuyMap(m.id)).sort((a, b) => Number(b.safe) - Number(a.safe)
      || (mapLevelBand(a.id)?.[0] ?? Infinity) - (mapLevelBand(b.id)?.[0] ?? Infinity)
      || (mapLevelBand(a.id)?.[1] ?? Infinity) - (mapLevelBand(b.id)?.[1] ?? Infinity)
      || a.name.localeCompare(b.name, 'vi'));
    const kinds = [...new Set(all.map(m => mapTypeLabel(m)))];
    const self = this.ctx.self();
    const currentTkCamp: TkCamp | null = this.meta?.id === TK_SIGNUP_MAP_ID && self
      ? resolveTkSignupCamp(self.x, self.y)
      : null;
    const entries = all.flatMap(m => {
      const type = mapTypeLabel(m);
      const hasMonsters = !m.safe && !!mapLevelBand(m.id);
      return m.id === TK_SIGNUP_MAP_ID
        ? [
            { id: m.id, meta: m, name: `${m.name} · Phe Tống`, baseName: m.name, type, hasMonsters, tkCamp: 'tong' as TkCamp },
            { id: m.id, meta: m, name: `${m.name} · Phe Kim`, baseName: m.name, type, hasMonsters, tkCamp: 'kim' as TkCamp },
          ]
        : [{ id: m.id, meta: m, name: m.name, baseName: m.name, type, hasMonsters, tkCamp: undefined as TkCamp | undefined }];
    });
    const resolved = resolveTravelSearch({
      entries,
      kinds,
      currentType: this.type,
      query: this.query,
      searchAll: this.searchAll,
      manualTab: this.manualTab,
      seriesFilter: this.seriesFilter,
    });
    this.type = resolved.activeType;
    dialogs.setTitle(ID, `Xa phu · Chuyển bản đồ (${all.length})`);
    $('travel-types').replaceChildren(...kinds.map(k => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tab${k === this.type ? ' on' : ''}`;
      btn.textContent = k;
      btn.addEventListener('click', () => { this.type = k; this.manualTab = true; this.render(); });
      return btn;
    }));
    $('travel-series-filters').replaceChildren(...SERIES_FILTERS.map(f => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const elClass = f.id !== 'all' && f.id !== 'balanced' && f.id !== 'elemental' ? ` el-${f.id}` : '';
      btn.className = `travel-series-chip${elClass}${f.id === this.seriesFilter ? ' on' : ''}`;
      btn.textContent = f.label;
      btn.addEventListener('click', () => {
        this.seriesFilter = f.id;
        this.manualTab = false;
        this.render();
      });
      return btn;
    }));
    const list = resolved.items;
    $('travel-list').replaceChildren(...list.map(({ meta: m, name, tkCamp }) => {
      const here = m.id === this.meta?.id && (!tkCamp || !currentTkCamp || currentTkCamp === tkCamp);
      const el = document.createElement('div');
      el.className = `map-card${here ? ' here' : ''}`;
      el.title = here ? 'Bạn đang ở đây' : `Đi tới ${name}`;
      el.innerHTML = '<div class="map-thumb"><img alt="" loading="lazy" /></div><div class="fname"></div><div class="map-series"></div><div class="muted"></div>';
      const img = el.querySelector('img') as HTMLImageElement;
      img.src = assetUrl(`${m.assets}/thumb.webp`);
      img.onerror = () => { img.onerror = null; img.src = assetUrl(`${m.assets}/minimap.webp`); };
      (el.querySelector('.fname') as HTMLElement).textContent = name;
      const band = mapLevelBand(m.id);
      const seriesBox = el.querySelector('.map-series') as HTMLElement;
      if (!m.safe && band) {
        seriesBox.replaceChildren(...formatMapSeriesRates(m.id).map(r => {
          const pill = document.createElement('span');
          pill.className = `series-pill el-${r.element}`;
          pill.textContent = r.text;
          return pill;
        }));
      } else {
        seriesBox.remove();
      }
      const above = !!band && level > 0 && band[0] > level;
      const detail = el.querySelector('.muted') as HTMLElement;
      detail.textContent = m.safe ? 'Thành thị · An toàn' : band
        ? `Quái cấp ${band[0] === band[1] ? band[0] : `${band[0]}–${band[1]}`}${above ? ' · Vượt cấp của bạn' : ''}`
        : 'Chưa có dữ liệu cấp quái';
      if (here) detail.textContent += ' · Đang ở đây';
      detail.classList.toggle('map-level-high', above);
      if (!here) el.addEventListener('click', () => { dialogs.close(ID); this.ctx.actions()?.teleport(m.id, tkCamp); });
      return el;
    }));
  }
}
