import { compareTraces } from '../diff.js';
import { formatBytes, formatMarkdownDiff, formatMarkdownReport, formatPctDelta, formatSigned } from '../format.js';
import type { DiffReport, HotspotEntry, SecondBucket, TraceReport } from '../types.js';
import { renderTimelineSvg } from './charts.js';
import { wireSortableTable } from './tableSort.js';
import './traceAnalyzer.css';

interface LocalTraceItem {
  id: string;
  name: string;
  source: 'traces' | 'downloads';
  size: number;
  mtimeMs: number;
}

type SlotId = 'a' | 'b';
type Mode = 'single' | 'ab';
type TabId = 'timeline' | 'replay' | 'hotspots' | 'assets' | 'export';
type HotspotScope = 'overall' | 'src' | 'srcFiles';

function esc(v: string): string {
  return v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

function severityLabel(sev: 'ok' | 'warn' | 'critical'): string {
  if (sev === 'critical') return 'Nghiêm trọng';
  if (sev === 'warn') return 'Cảnh báo';
  return 'Ổn';
}

function verdictLabel(v: 'improved' | 'regressed' | 'unchanged'): string {
  if (v === 'improved') return 'Cải thiện';
  if (v === 'regressed') return 'Kém hơn';
  return 'Không đổi';
}

function diagStatusLabel(s: 'resolved' | 'improved' | 'unchanged' | 'regressed' | 'clean'): string {
  if (s === 'resolved') return 'Đã khắc phục';
  if (s === 'improved') return 'Cải thiện';
  if (s === 'regressed') return 'Kém hơn';
  if (s === 'clean') return 'Ổn';
  return 'Không đổi';
}

const PAGE = `
<header class="ta-head">
  <div>
    <span class="ta-kicker">CHẨN ĐOÁN HIỆU NĂNG PHASER 4 · WEBGL</span>
    <h1>Phân tích Chrome Performance Trace</h1>
  </div>
  <div class="ta-head-meta">
    <span id="ta-server-tag" class="ta-server-tag">Đang kết nối…</span>
    <button type="button" id="ta-copy-md" disabled>Sao chép Markdown</button>
    <button type="button" id="ta-dl-json" disabled>Tải JSON</button>
    <button type="button" id="ta-reset" class="ta-danger" disabled>Xóa kết quả</button>
  </div>
  <div id="ta-status" class="ta-status" role="status" aria-live="polite">Chọn hoặc kéo-thả file Trace-*.json để bắt đầu phân tích.</div>
</header>

<div class="ta-stack">
  <section class="ta-card" aria-labelledby="ta-sec-input">
    <div class="ta-mode-bar">
      <h2 id="ta-sec-input" style="margin:0">1. Chọn file Trace-*.json</h2>
      <fieldset class="ta-mode-group" aria-label="Chế độ phân tích">
        <label class="ta-radio"><input type="radio" name="ta-mode" value="single" checked> Phân tích 1 trace</label>
        <label class="ta-radio"><input type="radio" name="ta-mode" value="ab"> So sánh A/B (Trước vs Sau)</label>
      </fieldset>
    </div>

    <div id="ta-slots" class="ta-slots">
      <div class="ta-slot" id="ta-slot-a" data-slot="a">
        <div class="ta-slot-head">
          <span class="ta-slot-title" id="ta-title-a">Trace cần phân tích (A)</span>
          <button type="button" id="ta-abort-a" class="ta-danger" hidden>Hủy tải lên</button>
        </div>
        <div class="ta-dropzone" id="ta-drop-a" role="group" aria-label="Kéo thả file Trace A">
          <div class="ta-dropzone-actions">
            <button type="button" id="ta-pick-a" class="ta-main">Chọn file Trace…</button>
            <button type="button" id="ta-dir-a">Chọn từ thư mục trên máy…</button>
          </div>
          <small>Kéo-thả 1 file (hoặc 2 file cùng lúc để so sánh A/B) vào đây. Hỗ trợ upload stream không nghẽn cho file 70–100+ MB.</small>
          <input id="ta-file-a" type="file" accept=".json,application/json" hidden>
          <input id="ta-folder-a" type="file" webkitdirectory multiple hidden>
        </div>
        <div id="ta-folder-list-a" class="ta-local-row" hidden>
          <label class="ta-field">
            <span>File trong thư mục vừa chọn</span>
            <select id="ta-folder-select-a"></select>
          </label>
          <button type="button" id="ta-folder-run-a" class="ta-main">Phân tích file này</button>
          <button type="button" id="ta-folder-clear-a">Đóng</button>
        </div>
        <div class="ta-local-row">
          <label class="ta-field">
            <span>Hoặc chọn nhanh file có sẵn trên máy (Downloads / traces)</span>
            <select id="ta-local-a"><option value="">Đang tải danh sách…</option></select>
          </label>
          <button type="button" id="ta-local-run-a" disabled>Phân tích cục bộ</button>
          <button type="button" id="ta-local-refresh-a">Làm mới</button>
        </div>
        <progress id="ta-prog-a" class="ta-progress" max="100" value="0" hidden aria-label="Tiến độ xử lý Trace A"></progress>
        <div id="ta-stat-a" class="ta-slot-status" role="status" aria-live="polite">Chưa chọn file.</div>
      </div>

      <div class="ta-slot" id="ta-slot-b" data-slot="b" hidden>
        <div class="ta-slot-head">
          <span class="ta-slot-title">Trace đối chiếu — Sau (B)</span>
          <button type="button" id="ta-abort-b" class="ta-danger" hidden>Hủy tải lên</button>
        </div>
        <div class="ta-dropzone" id="ta-drop-b" role="group" aria-label="Kéo thả file Trace B">
          <div class="ta-dropzone-actions">
            <button type="button" id="ta-pick-b" class="ta-main">Chọn file Trace (Sau)…</button>
            <button type="button" id="ta-dir-b">Chọn từ thư mục trên máy…</button>
          </div>
          <small>Kéo-thả bản trace sau tối ưu vào đây để so sánh FPS, Main Thread, Hotspots và 3 lỗi game.</small>
          <input id="ta-file-b" type="file" accept=".json,application/json" hidden>
          <input id="ta-folder-b" type="file" webkitdirectory multiple hidden>
        </div>
        <div id="ta-folder-list-b" class="ta-local-row" hidden>
          <label class="ta-field">
            <span>File trong thư mục vừa chọn</span>
            <select id="ta-folder-select-b"></select>
          </label>
          <button type="button" id="ta-folder-run-b" class="ta-main">Phân tích file này</button>
          <button type="button" id="ta-folder-clear-b">Đóng</button>
        </div>
        <div class="ta-local-row">
          <label class="ta-field">
            <span>Hoặc chọn nhanh file có sẵn trên máy (Downloads / traces)</span>
            <select id="ta-local-b"><option value="">Đang tải danh sách…</option></select>
          </label>
          <button type="button" id="ta-local-run-b" disabled>Phân tích cục bộ</button>
          <button type="button" id="ta-local-refresh-b">Làm mới</button>
        </div>
        <progress id="ta-prog-b" class="ta-progress" max="100" value="0" hidden aria-label="Tiến độ xử lý Trace B"></progress>
        <div id="ta-stat-b" class="ta-slot-status" role="status" aria-live="polite">Chưa chọn file.</div>
      </div>
    </div>

    <details id="ta-adv">
      <summary>Cài đặt nâng cao</summary>
      <div class="ta-adv-grid">
        <label class="ta-field">
          <span>Số Top Hotspots</span>
          <input id="ta-opt-top" type="number" min="5" max="100" step="1" value="25">
          <small>Số hàm giữ lại cho bảng Hotspots (5–100).</small>
        </label>
        <label class="ta-field">
          <span>Ngưỡng asset nặng (KB)</span>
          <input id="ta-opt-heavy" type="number" min="100" max="10240" step="50" value="500">
          <small>Mặc định 500 KB theo chuẩn dự án.</small>
        </label>
        <label class="ta-field">
          <span>Ngưỡng Long Task (ms)</span>
          <input id="ta-opt-long" type="number" min="16" max="500" step="1" value="50">
          <small>Mặc định 50 ms theo chuẩn RAIL/Chrome.</small>
        </label>
        <label class="ta-check">
          <input id="ta-opt-noise" type="checkbox" checked>
          <span>Loại nhiễu CpuProfiler::StartProfiling</span>
        </label>
      </div>
    </details>
  </section>

  <section id="ta-empty" class="ta-card">
    <div class="ta-empty">
      <strong>Chưa có dữ liệu trace.</strong>
      <p style="margin:8px 0 0">Ghi lại Chrome DevTools Performance Trace (<code>Trace-*.json</code>), rồi kéo-thả vào khung trên hoặc chọn file có sẵn trong thư mục cục bộ.</p>
    </div>
  </section>

  <section id="ta-summary-sec" class="ta-card" hidden aria-labelledby="ta-sec-sum">
    <h2 id="ta-sec-sum">2. Tổng quan hiệu năng</h2>
    <div id="ta-kpi-wrap"></div>
  </section>

  <section id="ta-diag-sec" class="ta-card" hidden aria-labelledby="ta-sec-diag">
    <h2 id="ta-sec-diag">3. Chẩn đoán lỗi đặc thù game (Phaser 4 / WebGL / Assets)</h2>
    <div id="ta-diag-wrap" class="ta-diag-grid"></div>
  </section>

  <section id="ta-detail-sec" class="ta-card" hidden aria-labelledby="ta-sec-detail">
    <h2 id="ta-sec-detail">4. Phân tích chi tiết</h2>
    <div class="ta-tablist" role="tablist" aria-label="Các mục phân tích chi tiết">
      <button type="button" id="ta-tab-timeline" role="tab" aria-selected="true" tabindex="0" data-tab="timeline">Timeline theo giây</button>
      <button type="button" id="ta-tab-replay" role="tab" aria-selected="false" tabindex="-1" data-tab="replay">Replay màn hình</button>
      <button type="button" id="ta-tab-hotspots" role="tab" aria-selected="false" tabindex="-1" data-tab="hotspots">Top Hotspots &amp; src/</button>
      <button type="button" id="ta-tab-assets" role="tab" aria-selected="false" tabindex="-1" data-tab="assets">Asset nặng &amp; Mạng</button>
      <button type="button" id="ta-tab-export" role="tab" aria-selected="false" tabindex="-1" data-tab="export">Báo cáo Markdown / JSON</button>
    </div>
    <div id="ta-sort-status" class="ta-sr-only" role="status" aria-live="polite"></div>

    <div id="ta-panel-timeline" role="tabpanel" aria-labelledby="ta-tab-timeline">
      <div class="ta-tabpanel-inner">
        <div class="ta-chart-box">
          <div id="ta-chart-legend" class="ta-chart-legend"></div>
          <div id="ta-chart-svg-wrap"></div>
          <div class="ta-chart-detail-bar">
            <span id="ta-chart-detail">Chọn một cột giây trên biểu đồ hoặc trong bảng để xem chi tiết.</span>
            <button type="button" id="ta-jump-replay" hidden>Xem ảnh màn hình tại giây này</button>
          </div>
        </div>
        <div id="ta-timeline-table-wrap"></div>
      </div>
    </div>

    <div id="ta-panel-replay" role="tabpanel" aria-labelledby="ta-tab-replay" hidden>
      <div class="ta-tabpanel-inner" id="ta-replay-wrap"></div>
    </div>

    <div id="ta-panel-hotspots" role="tabpanel" aria-labelledby="ta-tab-hotspots" hidden>
      <div class="ta-tabpanel-inner">
        <div class="ta-row ta-row-end">
          <label class="ta-field" style="flex:1 1 240px">
            <span>Tìm hàm hoặc file</span>
            <input id="ta-hs-filter" type="search" placeholder="Ví dụ: texImage2D, WorldScene, PaperDoll…">
          </label>
          <label class="ta-field" style="flex:0 1 240px">
            <span>Phạm vi hiển thị</span>
            <select id="ta-hs-scope">
              <option value="overall">Tất cả hàm (Toàn trace)</option>
              <option value="src">Chỉ hàm trong src/ game</option>
              <option value="srcFiles">Tổng hợp theo file src/</option>
            </select>
          </label>
        </div>
        <div id="ta-hotspots-table-wrap"></div>
        <div id="ta-stack-box" class="ta-stack-box" hidden>
          <h3 id="ta-stack-title">Call Stack chi tiết</h3>
          <ul id="ta-stack-list" class="ta-stack-list"></ul>
        </div>
      </div>
    </div>

    <div id="ta-panel-assets" role="tabpanel" aria-labelledby="ta-tab-assets" hidden>
      <div class="ta-tabpanel-inner" id="ta-assets-wrap"></div>
    </div>

    <div id="ta-panel-export" role="tabpanel" aria-labelledby="ta-tab-export" hidden>
      <div class="ta-tabpanel-inner">
        <label class="ta-field">
          <span>Báo cáo Markdown (sẵn sàng dán vào tài liệu hoặc tasks/CURRENT.md)</span>
          <textarea id="ta-md-out" readonly></textarea>
        </label>
        <div class="ta-row">
          <button type="button" id="ta-md-copy-btn" class="ta-main">Sao chép Markdown</button>
          <button type="button" id="ta-json-dl-btn">Tải xuống kết quả JSON</button>
        </div>
      </div>
    </div>
  </section>
</div>
`;

export function startTracePanel(): void {
  document.title = 'Phân tích Chrome Trace — jx-system-online';
  const root = document.createElement('main');
  root.id = 'trace-page';
  root.className = 'tool-page';
  root.innerHTML = PAGE;
  document.body.append(root);
  new TracePanel(root);
}

class TracePanel {
  private readonly root: HTMLElement;
  private mode: Mode = 'single';
  private hotspotScope: HotspotScope = 'overall';
  private localFiles: LocalTraceItem[] = [];
  private folderFiles: Record<SlotId, File[]> = { a: [], b: [] };
  private reports: Record<SlotId, TraceReport | null> = { a: null, b: null };
  private sessionIds: Record<SlotId, string | null> = { a: null, b: null };
  private diff: DiffReport | null = null;
  private activeXhr: Record<SlotId, XMLHttpRequest | null> = { a: null, b: null };
  private selectedSec = 0;
  private selectedHotspotKey = '';
  private replayFrameIdx = 0;
  private replayPlaying = false;
  private replaySpeed = 1;
  private replayTimer: number | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.bindEvents();
    void this.checkHealth();
    void this.refreshLocalFiles();
  }

  private el<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.root.querySelector(`#${id}`) as T;
  }

  private setGlobalStatus(msg: string, isError = false): void {
    const s = this.el('ta-status');
    s.textContent = msg;
    s.classList.toggle('bad', isError);
  }

  private setSlotStatus(slot: SlotId, msg: string, tone: 'neutral' | 'ok' | 'bad' = 'neutral'): void {
    const el = this.el(`ta-stat-${slot}`);
    el.textContent = msg;
    el.classList.toggle('ok', tone === 'ok');
    el.classList.toggle('bad', tone === 'bad');
  }

  private getOptions(): { top: number; heavyKb: number; longMs: number; filterNoise: boolean } {
    const top = Math.max(5, Math.min(100, Number(this.el<HTMLInputElement>('ta-opt-top').value) || 25));
    const heavyKb = Math.max(100, Math.min(10240, Number(this.el<HTMLInputElement>('ta-opt-heavy').value) || 500));
    const longMs = Math.max(16, Math.min(500, Number(this.el<HTMLInputElement>('ta-opt-long').value) || 50));
    const filterNoise = this.el<HTMLInputElement>('ta-opt-noise').checked;
    return { top, heavyKb, longMs, filterNoise };
  }

  private async checkHealth(): Promise<void> {
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { port: number; maxUploadMb: number };
      this.el('ta-server-tag').textContent = `127.0.0.1:${data.port} · Độc lập game · Tối đa ${data.maxUploadMb} MB`;
    } catch {
      this.el('ta-server-tag').textContent = 'Không kết nối được server tool';
    }
  }

  private async refreshLocalFiles(): Promise<void> {
    try {
      const res = await fetch('/api/local-traces', { cache: 'no-store' });
      if (!res.ok) throw new Error('Không đọc được danh sách file cục bộ.');
      const data = (await res.json()) as { files: LocalTraceItem[] };
      this.localFiles = data.files;
      this.populateLocalSelect('a');
      this.populateLocalSelect('b');
    } catch (err) {
      this.setGlobalStatus((err as Error).message, true);
    }
  }

  private populateLocalSelect(slot: SlotId): void {
    const sel = this.el<HTMLSelectElement>(`ta-local-${slot}`);
    const prev = sel.value;
    const btn = this.el<HTMLButtonElement>(`ta-local-run-${slot}`);
    if (this.localFiles.length === 0) {
      sel.innerHTML = '<option value="">Không có file Trace-*.json trong thư mục cục bộ</option>';
      btn.disabled = true;
      return;
    }
    const opts = ['<option value="">-- Chọn file có sẵn --</option>'];
    for (const f of this.localFiles) {
      const srcTag = f.source === 'downloads' ? 'Downloads' : 'traces';
      opts.push(`<option value="${esc(f.id)}">[${srcTag}] ${esc(f.name)} (${formatBytes(f.size)})</option>`);
    }
    sel.innerHTML = opts.join('');
    if (prev && this.localFiles.some(f => f.id === prev)) sel.value = prev;
    btn.disabled = !sel.value;
  }

  private bindEvents(): void {
    for (const radio of Array.from(this.root.querySelectorAll<HTMLInputElement>('input[name="ta-mode"]'))) {
      radio.addEventListener('change', () => {
        this.setMode(radio.value === 'ab' ? 'ab' : 'single');
      });
    }

    for (const slot of ['a', 'b'] as const) {
      this.bindSlotEvents(slot);
    }

    const tabs = Array.from(this.root.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    for (const tab of tabs) {
      tab.addEventListener('click', () => {
        const id = tab.dataset.tab as TabId | undefined;
        if (id) this.selectTab(id, false);
      });
      tab.addEventListener('keydown', e => {
        const idx = tabs.indexOf(tab);
        let next = -1;
        if (e.key === 'ArrowRight') next = (idx + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next >= 0) {
          e.preventDefault();
          const target = tabs[next]!;
          const id = target.dataset.tab as TabId | undefined;
          if (id) this.selectTab(id, true);
        }
      });
    }

    this.el<HTMLInputElement>('ta-hs-filter').addEventListener('input', () => this.renderHotspotsTab());
    this.el<HTMLSelectElement>('ta-hs-scope').addEventListener('change', e => {
      this.hotspotScope = (e.target as HTMLSelectElement).value as HotspotScope;
      this.renderHotspotsTab();
    });

    this.el('ta-copy-md').addEventListener('click', () => void this.copyMarkdown());
    this.el('ta-md-copy-btn').addEventListener('click', () => void this.copyMarkdown());
    this.el('ta-dl-json').addEventListener('click', () => this.downloadJson());
    this.el('ta-json-dl-btn').addEventListener('click', () => this.downloadJson());
    this.el('ta-reset').addEventListener('click', () => this.resetAll());
    this.el('ta-jump-replay').addEventListener('click', () => this.jumpToSecInReplay(this.selectedSec));
  }

  private bindSlotEvents(slot: SlotId): void {
    const drop = this.el(`ta-drop-${slot}`);
    const fileInput = this.el<HTMLInputElement>(`ta-file-${slot}`);
    const folderInput = this.el<HTMLInputElement>(`ta-folder-${slot}`);
    const localSel = this.el<HTMLSelectElement>(`ta-local-${slot}`);
    const localRun = this.el<HTMLButtonElement>(`ta-local-run-${slot}`);

    this.el(`ta-pick-${slot}`).addEventListener('click', () => fileInput.click());
    this.el(`ta-dir-${slot}`).addEventListener('click', () => folderInput.click());

    fileInput.addEventListener('change', () => {
      const files = Array.from(fileInput.files ?? []);
      fileInput.value = '';
      if (files.length >= 2 && slot === 'a') {
        this.setMode('ab');
        void this.uploadTraceFile('a', files[0]!);
        void this.uploadTraceFile('b', files[1]!);
      } else if (files[0]) {
        void this.uploadTraceFile(slot, files[0]);
      }
    });

    folderInput.addEventListener('change', () => {
      const files = Array.from(folderInput.files ?? [])
        .filter(f => /\.json$/i.test(f.name))
        .sort((x, y) => y.lastModified - x.lastModified || x.name.localeCompare(y.name, 'vi'));
      folderInput.value = '';
      this.folderFiles[slot] = files;
      if (files.length === 0) {
        this.setSlotStatus(slot, 'Thư mục không có file .json nào.', 'bad');
        return;
      }
      if (files.length === 1) {
        void this.uploadTraceFile(slot, files[0]!);
        return;
      }
      const wrap = this.el(`ta-folder-list-${slot}`);
      const sel = this.el<HTMLSelectElement>(`ta-folder-select-${slot}`);
      sel.innerHTML = files
        .map((f, idx) => `<option value="${idx}">${esc(f.name)} (${formatBytes(f.size)})</option>`)
        .join('');
      wrap.hidden = false;
      this.setSlotStatus(slot, `Tìm thấy ${files.length} file .json trong thư mục. Chọn 1 file để phân tích.`);
    });

    this.el(`ta-folder-run-${slot}`).addEventListener('click', () => {
      const idx = Number(this.el<HTMLSelectElement>(`ta-folder-select-${slot}`).value);
      const file = this.folderFiles[slot][idx];
      if (file) void this.uploadTraceFile(slot, file);
    });

    this.el(`ta-folder-clear-${slot}`).addEventListener('click', () => {
      this.el(`ta-folder-list-${slot}`).hidden = true;
      this.folderFiles[slot] = [];
    });

    localSel.addEventListener('change', () => {
      localRun.disabled = !localSel.value;
    });

    localRun.addEventListener('click', () => {
      if (localSel.value) void this.analyzeLocalFile(slot, localSel.value);
    });

    this.el(`ta-local-refresh-${slot}`).addEventListener('click', () => void this.refreshLocalFiles());

    this.el(`ta-abort-${slot}`).addEventListener('click', () => {
      this.activeXhr[slot]?.abort();
    });

    drop.addEventListener('dragover', e => {
      e.preventDefault();
      drop.classList.add('dragover');
    });
    drop.addEventListener('dragleave', () => drop.classList.remove('dragover'));
    drop.addEventListener('drop', e => {
      e.preventDefault();
      drop.classList.remove('dragover');
      const files = Array.from(e.dataTransfer?.files ?? []).filter(f => /\.json$/i.test(f.name) || f.type === 'application/json');
      if (files.length === 0) {
        this.setSlotStatus(slot, 'Vui lòng thả file định dạng .json (Trace-*.json).', 'bad');
        return;
      }
      if (files.length >= 2) {
        this.setMode('ab');
        void this.uploadTraceFile('a', files[0]!);
        void this.uploadTraceFile('b', files[1]!);
      } else {
        void this.uploadTraceFile(slot, files[0]!);
      }
    });
  }

  private setMode(next: Mode): void {
    this.mode = next;
    for (const r of Array.from(this.root.querySelectorAll<HTMLInputElement>('input[name="ta-mode"]'))) {
      r.checked = r.value === next;
    }
    this.el('ta-slots').classList.toggle('ab-mode', next === 'ab');
    this.el('ta-slot-b').hidden = next !== 'ab';
    this.el('ta-title-a').textContent = next === 'ab' ? 'Trace gốc — Trước (A)' : 'Trace cần phân tích (A)';
    this.recomputeAndRender();
  }

  private selectTab(tab: TabId, focusTab: boolean): void {
    if (tab !== 'replay') this.stopReplay();
    const tabs = Array.from(this.root.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    for (const btn of tabs) {
      const selected = btn.dataset.tab === tab;
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      btn.tabIndex = selected ? 0 : -1;
      if (selected && focusTab) {
        btn.focus();
        btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
    for (const id of ['timeline', 'replay', 'hotspots', 'assets', 'export'] as const) {
      this.el(`ta-panel-${id}`).hidden = id !== tab;
    }
  }

  private uploadTraceFile(slot: SlotId, file: File): Promise<void> {
    this.activeXhr[slot]?.abort();
    const prog = this.el<HTMLProgressElement>(`ta-prog-${slot}`);
    const abortBtn = this.el<HTMLButtonElement>(`ta-abort-${slot}`);
    prog.hidden = false;
    prog.value = 0;
    abortBtn.hidden = false;

    const opts = this.getOptions();
    const params = new URLSearchParams({
      name: file.name,
      top: String(opts.top),
      heavyKb: String(opts.heavyKb),
      longMs: String(opts.longMs),
      filterNoise: opts.filterNoise ? '1' : '0',
    });

    this.setSlotStatus(slot, `Đang tải lên stream ${file.name} (${formatBytes(file.size)})…`);
    this.setGlobalStatus(`Đang truyền stream ${file.name} lên server phân tích…`);

    return new Promise<void>(resolve => {
      const xhr = new XMLHttpRequest();
      this.activeXhr[slot] = xhr;
      xhr.open('POST', `/api/analyze?${params.toString()}`);
      xhr.setRequestHeader('Content-Type', 'application/json');

      xhr.upload.onprogress = ev => {
        if (ev.lengthComputable && ev.total > 0) {
          const pct = Math.min(100, Math.round((ev.loaded / ev.total) * 100));
          prog.value = pct;
          if (pct >= 100) {
            prog.removeAttribute('value');
            this.setSlotStatus(slot, `Đã gửi xong ${file.name} · Đang hoàn tất phân tích stream…`);
          } else {
            this.setSlotStatus(slot, `Đang tải lên stream ${file.name}: ${pct}% (${formatBytes(ev.loaded)} / ${formatBytes(ev.total)})`);
          }
        }
      };

      const done = () => {
        this.activeXhr[slot] = null;
        prog.hidden = true;
        prog.value = 0;
        abortBtn.hidden = true;
        resolve();
      };

      xhr.onabort = () => {
        this.setSlotStatus(slot, 'Đã hủy tải lên.', 'bad');
        this.setGlobalStatus('Đã hủy lượt tải lên.');
        done();
      };

      xhr.onerror = () => {
        this.setSlotStatus(slot, 'Lỗi mạng khi tải file lên server.', 'bad');
        this.setGlobalStatus('Lỗi kết nối khi tải file lên server.', true);
        done();
      };

      xhr.onload = () => {
        try {
          const payload = JSON.parse(xhr.responseText) as { report?: TraceReport; sessionId?: string | null; error?: string };
          if (xhr.status < 200 || xhr.status >= 300 || !payload.report) {
            throw new Error(payload.error || `Lỗi server (${xhr.status}).`);
          }
          this.onSlotReport(slot, payload.report, payload.sessionId ?? null);
        } catch (err) {
          this.setSlotStatus(slot, (err as Error).message, 'bad');
          this.setGlobalStatus((err as Error).message, true);
        } finally {
          done();
        }
      };

      xhr.send(file);
    });
  }

  private async analyzeLocalFile(slot: SlotId, id: string): Promise<void> {
    const prog = this.el<HTMLProgressElement>(`ta-prog-${slot}`);
    prog.hidden = false;
    prog.removeAttribute('value');
    this.setSlotStatus(slot, 'Đang đọc và phân tích stream trực tiếp từ đĩa…');
    this.setGlobalStatus('Đang phân tích file cục bộ…');

    try {
      const opts = this.getOptions();
      const res = await fetch('/api/analyze-local', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...opts }),
      });
      const payload = (await res.json()) as { report?: TraceReport; sessionId?: string | null; error?: string };
      if (!res.ok || !payload.report) throw new Error(payload.error || `Lỗi server (${res.status}).`);
      this.onSlotReport(slot, payload.report, payload.sessionId ?? null);
    } catch (err) {
      this.setSlotStatus(slot, (err as Error).message, 'bad');
      this.setGlobalStatus((err as Error).message, true);
    } finally {
      prog.hidden = true;
      prog.value = 0;
    }
  }

  private onSlotReport(slot: SlotId, report: TraceReport, sessionId: string | null): void {
    this.reports[slot] = report;
    this.sessionIds[slot] = sessionId;
    const s = report.summary;
    const shotNote = report.filmstrip.count > 0 ? ` · ${report.filmstrip.count} ảnh màn hình` : '';
    this.setSlotStatus(
      slot,
      `Đã phân tích: ${s.fileName} · ${(s.durationMs / 1000).toFixed(2)}s · avg ${s.avgFps} FPS · ${s.threads.totalEvents.toLocaleString('en-US')} sự kiện${shotNote}`,
      'ok',
    );
    if (slot === 'a') {
      this.selectedSec = report.diagnostics.worstWindow?.startSec ?? 0;
      this.selectedHotspotKey = report.hotspots.overall[0]?.key ?? '';
      this.replayFrameIdx = this.findNearestFrameBySec(report, this.selectedSec);
    }
    this.recomputeAndRender();
  }

  private recomputeAndRender(): void {
    this.stopReplay();
    const a = this.reports.a;
    const b = this.mode === 'ab' ? this.reports.b : null;
    this.diff = a && b ? compareTraces(a, b) : null;

    const hasResult = Boolean(a);
    this.el('ta-empty').hidden = hasResult;
    this.el('ta-summary-sec').hidden = !hasResult;
    this.el('ta-diag-sec').hidden = !hasResult;
    this.el('ta-detail-sec').hidden = !hasResult;
    this.el<HTMLButtonElement>('ta-copy-md').disabled = !hasResult;
    this.el<HTMLButtonElement>('ta-dl-json').disabled = !hasResult;
    this.el<HTMLButtonElement>('ta-reset').disabled = !hasResult;

    if (!a) return;

    this.el('ta-tab-replay').textContent =
      a.filmstrip.count > 0 ? `Replay màn hình (${a.filmstrip.count})` : 'Replay màn hình';

    if (this.diff) {
      this.setGlobalStatus(`Đã hoàn tất so sánh A/B: ${a.summary.fileName} → ${b!.summary.fileName}`);
    } else if (this.mode === 'ab') {
      this.setGlobalStatus(`Đã nạp Trace A (${a.summary.fileName}). Chọn thêm Trace B để xem so sánh A/B.`);
    } else {
      this.setGlobalStatus(`Đã hoàn tất phân tích ${a.summary.fileName} (${(a.summary.durationMs / 1000).toFixed(2)}s).`);
    }

    this.renderSummary();
    this.renderDiagnostics();
    this.renderTimelineTab();
    this.renderReplayTab();
    this.renderHotspotsTab();
    this.renderAssetsTab();
    this.renderExportTab();
  }

  private renderSummary(): void {
    const wrap = this.el('ta-kpi-wrap');
    if (this.diff) {
      const rows = this.diff.metrics
        .map(
          m => `<tr>
            <td>${esc(m.label)}</td>
            <td class="num" data-value="${m.before}">${m.before} ${esc(m.unit)}</td>
            <td class="num" data-value="${m.after}">${m.after} ${esc(m.unit)}</td>
            <td class="num ${m.verdict === 'improved' ? 'ta-num-good' : m.verdict === 'regressed' ? 'ta-num-bad' : ''}" data-value="${m.delta}">${esc(formatSigned(m.delta, m.unit))}</td>
            <td class="num" data-value="${m.pctChange ?? 0}">${esc(formatPctDelta(m.pctChange))}</td>
            <td><span class="ta-badge verdict-${m.verdict}">${verdictLabel(m.verdict)}</span></td>
          </tr>`,
        )
        .join('');
      wrap.innerHTML = `<div tabindex="0" role="region" aria-labelledby="ta-ab-cap" class="ta-table-wrap">
        <table id="ta-ab-table">
          <caption id="ta-ab-cap">So sánh A/B: ${esc(this.diff.before.fileName)} → ${esc(this.diff.after.fileName)}</caption>
          <thead>
            <tr>
              <th scope="col">Chỉ số</th>
              <th scope="col" class="num">Trước (A)</th>
              <th scope="col" class="num">Sau (B)</th>
              <th scope="col" class="num">Chênh lệch</th>
              <th scope="col" class="num">%</th>
              <th scope="col">Đánh giá</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
      return;
    }

    const r = this.reports.a!;
    const s = r.summary;
    const w = r.diagnostics.worstWindow;
    const kpis = [
      { label: 'FPS (RAF/s)', val: `${s.avgFps} avg`, sub: `p50 ${s.p50Fps} · min ${s.minFps}` },
      { label: 'Main Thread bận', val: `${s.mainBusyMs} ms`, sub: `${s.mainBusyPct}% thời lượng trace` },
      { label: 'MaxTask / Long Tasks', val: `${s.maxTaskMs} ms`, sub: `${s.longTasks} tasks ≥ ${s.longTaskThresholdMs} ms` },
      { label: 'GPU Thread bận', val: `${s.gpuBusyMs} ms`, sub: `${s.gpuBusyPct}% (CrGpuMain)` },
      { label: 'GC trên Main Thread', val: `${s.gcMs} ms`, sub: `CPU active ${s.cpuProfileActiveMs} ms` },
      { label: 'Network', val: `${s.netSent} / ${s.netDone}`, sub: `${formatBytes(s.netBytes)} đã tải` },
    ];
    const noiseLine =
      r.diagnostics.profilerNoiseRemovedMs > 0
        ? ` · Đã lọc nhiễu CpuProfiler::StartProfiling (${r.diagnostics.profilerNoiseRemovedMs} ms)`
        : '';
    const worstLine = w
      ? `Đoạn nặng nhất (${w.startSec}–${w.endSec}s): avg ${w.avgFps} FPS, MaxTask ${w.maxTaskMs} ms, ${w.longTasks} Long Tasks.`
      : '';
    wrap.innerHTML = `
      <div class="ta-kpi-grid">
        ${kpis.map(k => `<div class="ta-kpi"><div class="ta-kpi-label">${esc(k.label)}</div><div class="ta-kpi-val">${esc(k.val)}</div><div class="ta-kpi-sub">${esc(k.sub)}</div></div>`).join('')}
      </div>
      <p class="ta-hint" style="margin:12px 0 0">${esc(worstLine)} Thời lượng ${(s.durationMs / 1000).toFixed(2)}s · ${s.threads.totalEvents.toLocaleString('en-US')} sự kiện${esc(noiseLine)}</p>`;
  }

  private renderDiagnostics(): void {
    const wrap = this.el('ta-diag-wrap');
    if (this.diff) {
      wrap.innerHTML = this.diff.diagnostics
        .map(
          dg => `<article class="ta-diag-card sev-${dg.afterSeverity}">
            <span class="ta-badge sev-${dg.afterSeverity}">${diagStatusLabel(dg.status)} · ${severityLabel(dg.beforeSeverity)} → ${severityLabel(dg.afterSeverity)}</span>
            <h3>${esc(dg.label)}</h3>
            <p class="ta-hint" style="margin:0"><strong>Trước (A):</strong> ${esc(dg.beforeSummary)}</p>
            <p class="ta-hint" style="margin:0"><strong>Sau (B):</strong> ${esc(dg.afterSummary)}</p>
          </article>`,
        )
        .join('');
      return;
    }

    const d = this.reports.a!.diagnostics;
    const syncSamples = d.syncImageDecode.samples
      .slice(0, 6)
      .map(s => `<li>@${s.sec}s (${s.tsMs}ms): <strong>${s.durMs} ms</strong> (${esc(s.imageType)})</li>`)
      .join('');
    const texCallers = d.duplicateTexImage2D.texCallers
      .slice(0, 5)
      .map(c => `<li class="mono">${esc(c.caller)} — <strong>${c.ms} ms</strong> (${c.pct}%)</li>`)
      .join('');
    const burstsHtml = d.concurrentHeavyAssets.bursts
      .slice(0, 5)
      .map(b => `<li>@${b.sec}s: <strong>${b.concurrency} file cùng lúc</strong> (${formatBytes(b.totalBytes)}) — ${esc(b.assets.slice(0, 3).map(a => `${a.shortName} (${a.kb}KB)`).join(', '))}</li>`)
      .join('');

    wrap.innerHTML = `
      <article class="ta-diag-card sev-${d.syncImageDecode.severity}">
        <span class="ta-badge sev-${d.syncImageDecode.severity}">${severityLabel(d.syncImageDecode.severity)}</span>
        <h3>1. Decode Image đồng bộ trên Main Thread</h3>
        <p style="margin:0;font-size:13px">${esc(d.syncImageDecode.summary)}</p>
        <small>Main: ${d.syncImageDecode.mainCount} lần (${d.syncImageDecode.mainTotalMs} ms) · Worker nền: ${d.syncImageDecode.workerCount} lần (${d.syncImageDecode.workerTotalMs} ms)</small>
        ${syncSamples ? `<details><summary>Mẫu Decode chậm nhất (${d.syncImageDecode.samples.length})</summary><ul style="margin:8px 0 0;padding-left:18px;font-size:12px">${syncSamples}</ul></details>` : ''}
      </article>

      <article class="ta-diag-card sev-${d.duplicateTexImage2D.severity}">
        <span class="ta-badge sev-${d.duplicateTexImage2D.severity}">${severityLabel(d.duplicateTexImage2D.severity)}</span>
        <h3>2. Cặp texImage2D lặp đôi</h3>
        <p style="margin:0;font-size:13px">${esc(d.duplicateTexImage2D.summary)}</p>
        <small>createTexture=${d.duplicateTexImage2D.createTextureMs} ms · setTextureFilter=${d.duplicateTexImage2D.setTextureFilterMs} ms · canvas/Text=${d.duplicateTexImage2D.canvasTextureMs} ms · cặp Decode=${d.duplicateTexImage2D.pairedDecodeCount}</small>
        ${texCallers ? `<details><summary>Nguồn gọi texImage2D nhiều nhất</summary><ul style="margin:8px 0 0;padding-left:18px;font-size:11px;overflow-wrap:anywhere">${texCallers}</ul></details>` : ''}
      </article>

      <article class="ta-diag-card sev-${d.concurrentHeavyAssets.severity}">
        <span class="ta-badge sev-${d.concurrentHeavyAssets.severity}">${severityLabel(d.concurrentHeavyAssets.severity)}</span>
        <h3>3. Asset nặng (&gt; ${Math.round(d.concurrentHeavyAssets.thresholdBytes / 1024)} KB) tải cùng lúc</h3>
        <p style="margin:0;font-size:13px">${esc(d.concurrentHeavyAssets.summary)}</p>
        <small>Tổng ${d.concurrentHeavyAssets.count} file · ${formatBytes(d.concurrentHeavyAssets.totalBytes)} · Đồng thời tối đa: ${d.concurrentHeavyAssets.maxConcurrent}</small>
        ${burstsHtml ? `<details><summary>Đợt tải chồng chéo (${d.concurrentHeavyAssets.bursts.length})</summary><ul style="margin:8px 0 0;padding-left:18px;font-size:12px">${burstsHtml}</ul></details>` : ''}
      </article>
    `;
  }

  private renderTimelineTab(): void {
    const a = this.reports.a!;
    const b = this.diff ? this.reports.b! : undefined;
    const legend = this.el('ta-chart-legend');
    if (b) {
      legend.innerHTML = `
        <span class="ta-legend-item"><span class="ta-swatch" style="background:#f2ad9b"></span>FPS Trước (A)</span>
        <span class="ta-legend-item"><span class="ta-swatch" style="background:#b9d8bf"></span>FPS Sau (B)</span>
        <span class="ta-legend-item"><span class="ta-swatch" style="background:#8a6c56"></span>Main bận A (ms)</span>
        <span class="ta-legend-item"><span class="ta-swatch" style="background:#4b7c59"></span>Main bận B (ms)</span>`;
    } else {
      legend.innerHTML = `
        <span class="ta-legend-item"><span class="ta-swatch" style="background:#b9d8bf"></span>FPS (RAF/s)</span>
        <span class="ta-legend-item"><span class="ta-swatch" style="background:#426b4e"></span>Main Thread bận (ms)</span>
        <span class="ta-legend-item"><span class="ta-swatch" style="background:#c96f60"></span>Giây tụt FPS (&lt;30)</span>
        <span class="ta-legend-item"><span class="ta-swatch" style="background:#e5b869"></span>texImage2D (ms)</span>
        <span class="ta-legend-item"><span class="ta-swatch" style="background:#7cb4e8"></span>GPU bận (ms)</span>`;
    }

    const svgWrap = this.el('ta-chart-svg-wrap');
    svgWrap.innerHTML = renderTimelineSvg({
      before: a.timeline,
      after: b?.timeline,
      selectedSec: this.selectedSec,
    });
    for (const rect of Array.from(svgWrap.querySelectorAll<SVGRectElement>('.ta-chart-hit'))) {
      rect.addEventListener('click', () => {
        this.selectedSec = Number(rect.dataset.sec ?? 0);
        this.renderTimelineTab();
      });
    }

    this.updateChartDetail(a.timeline[this.selectedSec], b?.timeline[this.selectedSec]);

    const wrap = this.el('ta-timeline-table-wrap');
    if (this.diff) {
      const rows = this.diff.timeline
        .map(
          t => `<tr data-sec="${t.sec}" data-clickable="true" class="${t.sec === this.selectedSec ? 'selected' : ''}">
            <td class="num" data-value="${t.sec}">${t.sec}s</td>
            <td class="num" data-value="${t.before?.fps ?? 0}">${t.before?.fps ?? '-'}</td>
            <td class="num" data-value="${t.after?.fps ?? 0}">${t.after?.fps ?? '-'}</td>
            <td class="num ${t.fpsDelta > 0 ? 'ta-num-good' : t.fpsDelta < 0 ? 'ta-num-bad' : ''}" data-value="${t.fpsDelta}">${formatSigned(t.fpsDelta)}</td>
            <td class="num" data-value="${t.before?.mainBusyMs ?? 0}">${t.before ? t.before.mainBusyMs.toFixed(1) : '-'}</td>
            <td class="num" data-value="${t.after?.mainBusyMs ?? 0}">${t.after ? t.after.mainBusyMs.toFixed(1) : '-'}</td>
            <td class="num" data-value="${t.before?.maxTaskMs ?? 0}">${t.before ? t.before.maxTaskMs.toFixed(1) : '-'}</td>
            <td class="num" data-value="${t.after?.maxTaskMs ?? 0}">${t.after ? t.after.maxTaskMs.toFixed(1) : '-'}</td>
            <td class="num" data-value="${t.longTasksDelta}">${t.before?.longTasks ?? 0} → ${t.after?.longTasks ?? 0}</td>
          </tr>`,
        )
        .join('');
      wrap.innerHTML = `<div tabindex="0" role="region" aria-labelledby="ta-tl-cap" class="ta-table-wrap">
        <table id="ta-tl-table">
          <caption id="ta-tl-cap">So sánh timeline theo từng giây (${this.diff.timeline.length} giây)</caption>
          <thead><tr>
            ${this.sortTh('ta-tl-table', 'Giây', 'number', 'ascending')}
            ${this.sortTh('ta-tl-table', 'FPS A', 'number')}
            ${this.sortTh('ta-tl-table', 'FPS B', 'number')}
            ${this.sortTh('ta-tl-table', 'Δ FPS', 'number')}
            ${this.sortTh('ta-tl-table', 'Main A (ms)', 'number')}
            ${this.sortTh('ta-tl-table', 'Main B (ms)', 'number')}
            ${this.sortTh('ta-tl-table', 'Max A (ms)', 'number')}
            ${this.sortTh('ta-tl-table', 'Max B (ms)', 'number')}
            ${this.sortTh('ta-tl-table', 'Long Tasks', 'number')}
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
    } else {
      const rows = a.timeline
        .map(
          t => `<tr data-sec="${t.sec}" data-clickable="true" class="${t.sec === this.selectedSec ? 'selected' : ''}">
            <td class="num" data-value="${t.sec}">${t.sec}s</td>
            <td class="num ${t.fps < 30 ? 'ta-num-bad' : t.fps < 50 ? 'ta-num-warn' : 'ta-num-good'}" data-value="${t.fps}">${t.fps}</td>
            <td class="num ${t.mainBusyMs >= 700 ? 'ta-num-bad' : ''}" data-value="${t.mainBusyMs}">${t.mainBusyMs.toFixed(1)}</td>
            <td class="num ${t.maxTaskMs >= 50 ? 'ta-num-bad' : ''}" data-value="${t.maxTaskMs}">${t.maxTaskMs.toFixed(1)}</td>
            <td class="num ${t.longTasks > 0 ? 'ta-num-warn' : ''}" data-value="${t.longTasks}">${t.longTasks}</td>
            <td class="num" data-value="${t.gpuBusyMs}">${t.gpuBusyMs.toFixed(1)}</td>
            <td class="num" data-value="${t.gcMs}">${t.gcMs.toFixed(1)}</td>
            <td class="num" data-value="${t.netSent + t.netDone}">${t.netSent} / ${t.netDone}</td>
            <td class="num ${t.decodeMainMs > 0 ? 'ta-num-warn' : ''}" data-value="${t.decodeMainMs}">${t.decodeMainMs.toFixed(1)}</td>
            <td class="num ${t.texImage2DMs >= 100 ? 'ta-num-bad' : ''}" data-value="${t.texImage2DMs}">${t.texImage2DMs.toFixed(1)}</td>
          </tr>`,
        )
        .join('');
      wrap.innerHTML = `<div tabindex="0" role="region" aria-labelledby="ta-tl-cap" class="ta-table-wrap">
        <table id="ta-tl-table">
          <caption id="ta-tl-cap">Số liệu từng giây (${a.timeline.length} giây)</caption>
          <thead><tr>
            ${this.sortTh('ta-tl-table', 'Giây', 'number', 'ascending')}
            ${this.sortTh('ta-tl-table', 'FPS', 'number')}
            ${this.sortTh('ta-tl-table', 'Main (ms)', 'number')}
            ${this.sortTh('ta-tl-table', 'MaxTask (ms)', 'number')}
            ${this.sortTh('ta-tl-table', 'Long Tasks', 'number')}
            ${this.sortTh('ta-tl-table', 'GPU (ms)', 'number')}
            ${this.sortTh('ta-tl-table', 'GC (ms)', 'number')}
            ${this.sortTh('ta-tl-table', 'Net gửi/xong', 'number')}
            ${this.sortTh('ta-tl-table', 'Decode (ms)', 'number')}
            ${this.sortTh('ta-tl-table', 'texImage2D (ms)', 'number')}
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
    }

    const table = wrap.querySelector<HTMLTableElement>('#ta-tl-table');
    if (table) {
      wireSortableTable(table, this.el('ta-sort-status'));
      table.tBodies[0]?.addEventListener('click', ev => {
        const tr = (ev.target as HTMLElement).closest<HTMLTableRowElement>('tr[data-sec]');
        if (!tr) return;
        this.selectedSec = Number(tr.dataset.sec ?? 0);
        this.renderTimelineTab();
      });
    }
  }

  private updateChartDetail(before?: SecondBucket, after?: SecondBucket): void {
    const el = this.el('ta-chart-detail');
    const jumpBtn = this.el<HTMLButtonElement>('ta-jump-replay');
    const hasReplay = Boolean(this.sessionIds.a && (this.reports.a?.filmstrip.count ?? 0) > 0);
    jumpBtn.hidden = !hasReplay;

    if (after && before) {
      el.textContent =
        `Giây ${this.selectedSec}s · Trước (A): ${before.fps} FPS, Main ${before.mainBusyMs} ms, MaxTask ${before.maxTaskMs} ms, Long ${before.longTasks}` +
        ` | Sau (B): ${after.fps} FPS, Main ${after.mainBusyMs} ms, MaxTask ${after.maxTaskMs} ms, Long ${after.longTasks}`;
      return;
    }
    if (before) {
      el.textContent =
        `Giây ${before.sec}s · FPS: ${before.fps} (chuẩn hóa ${before.effectiveFps})` +
        ` · Main bận: ${before.mainBusyMs} ms · MaxTask: ${before.maxTaskMs} ms · Long Tasks: ${before.longTasks}` +
        ` · GPU: ${before.gpuBusyMs} ms · GC: ${before.gcMs} ms · Net: ${before.netSent}/${before.netDone} · Decode: ${before.decodeMainMs} ms · texImage2D: ${before.texImage2DMs} ms`;
      return;
    }
    el.textContent = `Giây ${this.selectedSec}s · Không có dữ liệu.`;
  }

  private findNearestFrameBySec(report: TraceReport, sec: number): number {
    return this.findNearestFrameByTs(report, sec * 1000 + 500);
  }

  private findNearestFrameByTs(report: TraceReport, targetTsMs: number): number {
    const frames = report.filmstrip.frames;
    if (frames.length === 0) return 0;
    let lo = 0;
    let hi = frames.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (frames[mid]!.tsMs < targetTsMs) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0 && Math.abs(frames[lo - 1]!.tsMs - targetTsMs) < Math.abs(frames[lo]!.tsMs - targetTsMs)) {
      return lo - 1;
    }
    return lo;
  }

  private jumpToSecInReplay(sec: number): void {
    const a = this.reports.a;
    if (!a || !this.sessionIds.a || a.filmstrip.count === 0) return;
    this.replayFrameIdx = this.findNearestFrameBySec(a, sec);
    this.selectTab('replay', true);
    this.updateReplayView();
  }

  private renderReplayTab(): void {
    const wrap = this.el('ta-replay-wrap');
    const a = this.reports.a;
    const sidA = this.sessionIds.a;
    if (!a || !sidA || a.filmstrip.count === 0) {
      wrap.innerHTML = `<div class="ta-empty">
        <strong>Trace này không có ảnh chụp màn hình (Screenshot).</strong>
        <p style="margin:8px 0 0">Khi ghi Performance Trace trong Chrome DevTools, hãy tích chọn ô <strong>Screenshots</strong> để tool có thể phát lại hình ảnh đồng bộ với Long Task và Call Stack.</p>
      </div>`;
      return;
    }

    const totalFrames = a.filmstrip.frames.length;
    this.replayFrameIdx = Math.max(0, Math.min(totalFrames - 1, this.replayFrameIdx));

    const b = this.diff ? this.reports.b : null;
    const sidB = this.diff ? this.sessionIds.b : null;
    const showAb = Boolean(b && sidB && b.filmstrip.count > 0);

    // Sample up to ~100 thumbnails plus any frame close to a Long Task
    const sampled = new Set<number>();
    const step = Math.max(1, Math.floor(totalFrames / 90));
    for (let i = 0; i < totalFrames; i += step) sampled.add(i);
    sampled.add(totalFrames - 1);
    for (const lt of a.longTasks) {
      sampled.add(this.findNearestFrameByTs(a, lt.startMs));
    }
    const thumbIndices = [...sampled].sort((x, y) => x - y);

    const frameHasLt = (tsMs: number) =>
      a.longTasks.some(lt => tsMs >= lt.startMs - 120 && tsMs <= lt.endMs + 120);

    const thumbsHtml = thumbIndices
      .map(idx => {
        const f = a.filmstrip.frames[idx]!;
        const hasLt = frameHasLt(f.tsMs);
        return `<button type="button" class="ta-thumb${hasLt ? ' has-lt' : ''}${idx === this.replayFrameIdx ? ' active' : ''}" data-fidx="${idx}" title="Khung ${idx + 1} · ${(f.tsMs / 1000).toFixed(2)}s">
          <img src="/api/sessions/${esc(sidA)}/frame/${idx}" loading="lazy" alt="Khung ${idx + 1}">
          <span>${(f.tsMs / 1000).toFixed(2)}s</span>
        </button>`;
      })
      .join('');

    const stageHtml = showAb
      ? `<div class="ta-replay-ab">
          <figure class="ta-replay-fig">
            <figcaption id="ta-rp-cap-a">Trước (A)</figcaption>
            <img id="ta-rp-img-a" class="ta-replay-img" alt="Ảnh màn hình Trace A">
          </figure>
          <figure class="ta-replay-fig">
            <figcaption id="ta-rp-cap-b">Sau (B)</figcaption>
            <img id="ta-rp-img-b" class="ta-replay-img" alt="Ảnh màn hình Trace B">
          </figure>
        </div>`
      : `<figure class="ta-replay-fig">
          <figcaption id="ta-rp-cap-a">Khung hình</figcaption>
          <img id="ta-rp-img-a" class="ta-replay-img" alt="Ảnh màn hình tại mốc thời gian đang chọn">
        </figure>`;

    wrap.innerHTML = `
      <div class="ta-replay-controls">
        <button type="button" id="ta-rp-play" class="ta-main">Phát</button>
        <select id="ta-rp-speed" class="ta-replay-speed" aria-label="Tốc độ phát lại">
          <option value="0.25">0.25×</option>
          <option value="0.5">0.5×</option>
          <option value="1" selected>1×</option>
          <option value="2">2×</option>
        </select>
        <button type="button" id="ta-rp-prev">Khung trước</button>
        <button type="button" id="ta-rp-next">Khung sau</button>
        <button type="button" id="ta-rp-lt-prev" ${a.longTasks.length === 0 ? 'disabled' : ''}>Long Task trước</button>
        <button type="button" id="ta-rp-lt-next" ${a.longTasks.length === 0 ? 'disabled' : ''}>Long Task sau</button>
      </div>
      <div class="ta-replay-scrubber">
        <input id="ta-rp-range" class="ta-range" type="range" min="0" max="${totalFrames - 1}" value="${this.replayFrameIdx}" aria-label="Thanh tua khung hình">
        <span id="ta-rp-time" class="ta-replay-time"></span>
      </div>
      <div class="ta-replay-grid">
        <div class="ta-replay-stage">${stageHtml}</div>
        <aside class="ta-replay-aside" id="ta-rp-aside" aria-label="Chẩn đoán tại khoảnh khắc đang xem"></aside>
      </div>
      <div class="ta-filmstrip" id="ta-rp-strip" role="region" aria-label="Dải ảnh thu nhỏ theo thời gian">${thumbsHtml}</div>
    `;

    wrap.querySelector('#ta-rp-play')?.addEventListener('click', () => this.toggleReplayPlay());
    wrap.querySelector<HTMLSelectElement>('#ta-rp-speed')?.addEventListener('change', e => {
      this.replaySpeed = Number((e.target as HTMLSelectElement).value) || 1;
    });
    wrap.querySelector('#ta-rp-prev')?.addEventListener('click', () => {
      this.stopReplay();
      this.setReplayFrame(this.replayFrameIdx - 1);
    });
    wrap.querySelector('#ta-rp-next')?.addEventListener('click', () => {
      this.stopReplay();
      this.setReplayFrame(this.replayFrameIdx + 1);
    });
    wrap.querySelector('#ta-rp-lt-prev')?.addEventListener('click', () => this.jumpLongTask(-1));
    wrap.querySelector('#ta-rp-lt-next')?.addEventListener('click', () => this.jumpLongTask(1));
    wrap.querySelector<HTMLInputElement>('#ta-rp-range')?.addEventListener('input', e => {
      this.stopReplay();
      this.setReplayFrame(Number((e.target as HTMLInputElement).value));
    });
    wrap.querySelector('#ta-rp-strip')?.addEventListener('click', ev => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-fidx]');
      if (!btn) return;
      this.stopReplay();
      this.setReplayFrame(Number(btn.dataset.fidx ?? 0));
    });

    this.updateReplayView();
  }

  private setReplayFrame(idx: number): void {
    const a = this.reports.a;
    if (!a || a.filmstrip.frames.length === 0) return;
    this.replayFrameIdx = Math.max(0, Math.min(a.filmstrip.frames.length - 1, idx));
    this.updateReplayView();
  }

  private updateReplayView(): void {
    const a = this.reports.a;
    const sidA = this.sessionIds.a;
    if (!a || !sidA || a.filmstrip.frames.length === 0) return;

    const frames = a.filmstrip.frames;
    const frame = frames[this.replayFrameIdx]!;
    const imgA = this.root.querySelector<HTMLImageElement>('#ta-rp-img-a');
    const capA = this.root.querySelector('#ta-rp-cap-a');
    if (imgA) imgA.src = `/api/sessions/${encodeURIComponent(sidA)}/frame/${frame.index}`;
    if (capA) {
      capA.textContent = `${this.diff ? 'Trước (A) · ' : ''}${(frame.tsMs / 1000).toFixed(2)}s · Khung ${frame.index + 1}/${frames.length}`;
    }

    const b = this.diff ? this.reports.b : null;
    const sidB = this.diff ? this.sessionIds.b : null;
    if (b && sidB && b.filmstrip.count > 0) {
      const idxB = this.findNearestFrameByTs(b, frame.tsMs);
      const frameB = b.filmstrip.frames[idxB]!;
      const imgB = this.root.querySelector<HTMLImageElement>('#ta-rp-img-b');
      const capB = this.root.querySelector('#ta-rp-cap-b');
      if (imgB) imgB.src = `/api/sessions/${encodeURIComponent(sidB)}/frame/${frameB.index}`;
      if (capB) capB.textContent = `Sau (B) · ${(frameB.tsMs / 1000).toFixed(2)}s · Khung ${frameB.index + 1}/${b.filmstrip.count}`;
    }

    const range = this.root.querySelector<HTMLInputElement>('#ta-rp-range');
    if (range) range.value = String(frame.index);
    const timeEl = this.root.querySelector('#ta-rp-time');
    if (timeEl) {
      timeEl.textContent = `${(frame.tsMs / 1000).toFixed(2)}s / ${(a.summary.durationMs / 1000).toFixed(2)}s · Khung ${frame.index + 1}/${frames.length}`;
    }

    // Highlight active thumbnail
    const strip = this.root.querySelector('#ta-rp-strip');
    if (strip) {
      for (const btn of Array.from(strip.querySelectorAll<HTMLButtonElement>('button[data-fidx]'))) {
        const isActive = Number(btn.dataset.fidx) === frame.index;
        btn.classList.toggle('active', isActive);
        if (isActive) btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }

    // Populate Moment Diagnostics
    const aside = this.root.querySelector('#ta-rp-aside');
    if (!aside) return;

    const bucket = a.timeline[frame.sec];
    const secInfo = bucket
      ? `<div><strong>Giây ${bucket.sec}s:</strong> FPS <strong>${bucket.fps}</strong> · Main ${bucket.mainBusyMs} ms · MaxTask ${bucket.maxTaskMs} ms · Long ${bucket.longTasks} · GPU ${bucket.gpuBusyMs} ms · texImage2D ${bucket.texImage2DMs} ms</div>`
      : '';

    const activeLt =
      a.longTasks.find(lt => frame.tsMs >= lt.startMs - 150 && frame.tsMs <= lt.endMs + 150) ??
      a.longTasks.find(lt => lt.sec === frame.sec);

    const ltHtml = activeLt
      ? `<div class="ta-moment-box is-lt">
          <strong>Long Task #${activeLt.index + 1} (${activeLt.durMs} ms)</strong>
          <div>Mốc: ${(activeLt.startMs / 1000).toFixed(2)}s → ${(activeLt.endMs / 1000).toFixed(2)}s · Decode Image: ${activeLt.decodeCount} lần (${activeLt.decodeMs} ms)</div>
          ${activeLt.topFunction ? `<div class="mono" style="margin-top:4px">Hàm chính: ${esc(activeLt.topFunction)}</div>` : ''}
          ${activeLt.topSrcFunction ? `<div class="mono">Mã src/: ${esc(activeLt.topSrcFunction)}</div>` : ''}
          ${activeLt.topStack?.length ? `<div class="ta-stack-frames">${esc(activeLt.topStack.slice(0, 6).join(' ← '))}</div>` : ''}
        </div>`
      : `<div class="ta-moment-box">Không có Long Task (&ge; ${a.summary.longTaskThresholdMs} ms) tại khung hình này.</div>`;

    const activeAssets = a.diagnostics.concurrentHeavyAssets.assets.filter(
      as => frame.tsMs >= as.startMs - 50 && frame.tsMs <= as.endMs + 50,
    );
    const assetsHtml =
      activeAssets.length > 0
        ? `<div class="ta-moment-box">
            <strong>Asset &gt; ${Math.round(a.diagnostics.concurrentHeavyAssets.thresholdBytes / 1024)} KB đang tải (${activeAssets.length}):</strong>
            <ul style="margin:6px 0 0;padding-left:16px">
              ${activeAssets.slice(0, 5).map(as => `<li class="mono">${esc(as.shortName)} (${Math.round(as.sizeBytes / 1024)} KB)</li>`).join('')}
            </ul>
          </div>`
        : '';

    aside.innerHTML = `
      <h3 style="margin:0">Chẩn đoán tại khoảnh khắc ${(frame.tsMs / 1000).toFixed(2)}s</h3>
      <div class="ta-moment-box">${secInfo}</div>
      ${ltHtml}
      ${assetsHtml}
    `;
  }

  private jumpLongTask(dir: -1 | 1): void {
    const a = this.reports.a;
    if (!a || a.longTasks.length === 0 || a.filmstrip.frames.length === 0) return;
    this.stopReplay();
    const curMs = a.filmstrip.frames[this.replayFrameIdx]?.tsMs ?? 0;
    let target = dir > 0
      ? a.longTasks.find(lt => lt.startMs > curMs + 150)
      : [...a.longTasks].reverse().find(lt => lt.startMs < curMs - 150);
    if (!target) target = dir > 0 ? a.longTasks[0]! : a.longTasks[a.longTasks.length - 1]!;
    this.setReplayFrame(this.findNearestFrameByTs(a, target.startMs));
  }

  private toggleReplayPlay(): void {
    if (this.replayPlaying) {
      this.stopReplay();
      return;
    }
    const a = this.reports.a;
    if (!a || a.filmstrip.frames.length <= 1) return;
    if (this.replayFrameIdx >= a.filmstrip.frames.length - 1) {
      this.replayFrameIdx = 0;
    }
    this.replayPlaying = true;
    const btn = this.root.querySelector('#ta-rp-play');
    if (btn) btn.textContent = 'Tạm dừng';
    this.scheduleNextReplayFrame();
  }

  private scheduleNextReplayFrame(): void {
    if (!this.replayPlaying) return;
    const a = this.reports.a;
    if (!a || this.replayFrameIdx >= a.filmstrip.frames.length - 1) {
      this.stopReplay();
      return;
    }
    const cur = a.filmstrip.frames[this.replayFrameIdx]!;
    const next = a.filmstrip.frames[this.replayFrameIdx + 1]!;
    const realDeltaMs = Math.max(16, Math.min(800, next.tsMs - cur.tsMs));
    const delayMs = Math.max(20, Math.round(realDeltaMs / this.replaySpeed));
    this.replayTimer = window.setTimeout(() => {
      if (!this.replayPlaying) return;
      this.setReplayFrame(this.replayFrameIdx + 1);
      this.scheduleNextReplayFrame();
    }, delayMs);
  }

  private stopReplay(): void {
    if (this.replayTimer !== null) {
      clearTimeout(this.replayTimer);
      this.replayTimer = null;
    }
    this.replayPlaying = false;
    const btn = this.root.querySelector('#ta-rp-play');
    if (btn) btn.textContent = 'Phát';
  }

  private renderHotspotsTab(): void {
    const a = this.reports.a!;
    const query = this.el<HTMLInputElement>('ta-hs-filter').value.trim().toLowerCase();
    const wrap = this.el('ta-hotspots-table-wrap');
    const stackBox = this.el('ta-stack-box');

    if (this.diff && this.hotspotScope === 'overall') {
      const list = this.diff.hotspots.filter(
        h => !query || h.functionName.toLowerCase().includes(query) || h.file.toLowerCase().includes(query),
      );
      const rows = list
        .map(
          h => `<tr>
            <td class="mono">${esc(h.functionName)}</td>
            <td class="mono wrap">${esc(h.file)}</td>
            <td class="num" data-value="${h.beforeSelfMs}">${h.beforeSelfMs.toFixed(1)}</td>
            <td class="num" data-value="${h.afterSelfMs}">${h.afterSelfMs.toFixed(1)}</td>
            <td class="num ${h.deltaSelfMs < 0 ? 'ta-num-good' : h.deltaSelfMs > 0 ? 'ta-num-bad' : ''}" data-value="${h.deltaSelfMs}">${formatSigned(h.deltaSelfMs)}</td>
            <td class="num" data-value="${h.pctChange ?? 0}">${formatPctDelta(h.pctChange)}</td>
          </tr>`,
        )
        .join('');
      wrap.innerHTML = `<div tabindex="0" role="region" aria-labelledby="ta-hs-cap" class="ta-table-wrap">
        <table id="ta-hs-table">
          <caption id="ta-hs-cap">Biến động Top Hotspots A/B (${list.length} hàm)</caption>
          <thead><tr>
            ${this.sortTh('ta-hs-table', 'Hàm', 'text')}
            ${this.sortTh('ta-hs-table', 'File', 'text')}
            ${this.sortTh('ta-hs-table', 'Trước Self (ms)', 'number')}
            ${this.sortTh('ta-hs-table', 'Sau Self (ms)', 'number')}
            ${this.sortTh('ta-hs-table', 'Delta (ms)', 'number')}
            ${this.sortTh('ta-hs-table', '%', 'number')}
          </tr></thead>
          <tbody>${rows || '<tr><td colspan="6" style="text-align:center">Không có hàm khớp bộ lọc.</td></tr>'}</tbody>
        </table>
      </div>`;
      stackBox.hidden = true;
      const t = wrap.querySelector<HTMLTableElement>('#ta-hs-table');
      if (t) wireSortableTable(t, this.el('ta-sort-status'));
      return;
    }

    if (this.hotspotScope === 'srcFiles') {
      const list = a.hotspots.srcFiles.filter(f => !query || f.file.toLowerCase().includes(query));
      const rows = list
        .map(
          f => `<tr>
            <td class="mono wrap">${esc(f.file)}</td>
            <td class="num" data-value="${f.selfMs}">${f.selfMs.toFixed(1)}</td>
            <td class="num" data-value="${f.selfPct}">${f.selfPct.toFixed(1)}%</td>
            <td class="num" data-value="${f.totalMs}">${f.totalMs.toFixed(1)}</td>
            <td class="num" data-value="${f.totalPct}">${f.totalPct.toFixed(1)}%</td>
            <td class="mono wrap">${esc(f.topFunctions.slice(0, 3).map(fn => `${fn.functionName} (${fn.selfMs}ms)`).join(', '))}</td>
          </tr>`,
        )
        .join('');
      wrap.innerHTML = `<div tabindex="0" role="region" aria-labelledby="ta-hs-cap" class="ta-table-wrap">
        <table id="ta-hs-table">
          <caption id="ta-hs-cap">Tổng hợp theo file src/ (${list.length} file)</caption>
          <thead><tr>
            ${this.sortTh('ta-hs-table', 'File src/', 'text')}
            ${this.sortTh('ta-hs-table', 'Self (ms)', 'number')}
            ${this.sortTh('ta-hs-table', 'Self %', 'number')}
            ${this.sortTh('ta-hs-table', 'Total (ms)', 'number', 'descending')}
            ${this.sortTh('ta-hs-table', 'Total %', 'number')}
            <th scope="col">Hàm chính</th>
          </tr></thead>
          <tbody>${rows || '<tr><td colspan="6" style="text-align:center">Không có file src/ nào trong CPU Profile.</td></tr>'}</tbody>
        </table>
      </div>`;
      stackBox.hidden = true;
      const t = wrap.querySelector<HTMLTableElement>('#ta-hs-table');
      if (t) wireSortableTable(t, this.el('ta-sort-status'));
      return;
    }

    const sourceList: HotspotEntry[] =
      this.hotspotScope === 'src' ? a.hotspots.srcFunctions : a.hotspots.overall;
    const filtered = sourceList.filter(
      h => !query || h.functionName.toLowerCase().includes(query) || h.file.toLowerCase().includes(query),
    );
    const rows = filtered
      .map(h => {
        const loc = h.lineNumber ? `${h.file}:${h.lineNumber}` : h.file;
        return `<tr data-hkey="${esc(h.key)}" data-clickable="true" class="${h.key === this.selectedHotspotKey ? 'selected' : ''}">
          <td class="mono">${esc(h.functionName)}</td>
          <td class="mono wrap">${esc(loc)}</td>
          <td class="num" data-value="${h.selfMs}">${h.selfMs.toFixed(1)}</td>
          <td class="num" data-value="${h.selfPct}">${h.selfPct.toFixed(1)}%</td>
          <td class="num" data-value="${h.totalMs}">${h.totalMs.toFixed(1)}</td>
          <td class="num" data-value="${h.samples}">${h.samples}</td>
        </tr>`;
      })
      .join('');

    wrap.innerHTML = `<div tabindex="0" role="region" aria-labelledby="ta-hs-cap" class="ta-table-wrap">
      <table id="ta-hs-table">
        <caption id="ta-hs-cap">Top Hotspots (${filtered.length} hàm) · Nhấp một dòng để xem Call Stack</caption>
        <thead><tr>
          ${this.sortTh('ta-hs-table', 'Hàm', 'text')}
          ${this.sortTh('ta-hs-table', 'File', 'text')}
          ${this.sortTh('ta-hs-table', 'Self (ms)', 'number', 'descending')}
          ${this.sortTh('ta-hs-table', 'Self %', 'number')}
          ${this.sortTh('ta-hs-table', 'Total (ms)', 'number')}
          ${this.sortTh('ta-hs-table', 'Samples', 'number')}
        </tr></thead>
        <tbody>${rows || '<tr><td colspan="6" style="text-align:center">Không có hàm khớp bộ lọc.</td></tr>'}</tbody>
      </table>
    </div>`;

    const table = wrap.querySelector<HTMLTableElement>('#ta-hs-table');
    if (table) {
      wireSortableTable(table, this.el('ta-sort-status'));
      table.tBodies[0]?.addEventListener('click', ev => {
        const tr = (ev.target as HTMLElement).closest<HTMLTableRowElement>('tr[data-hkey]');
        if (!tr) return;
        this.selectedHotspotKey = tr.dataset.hkey ?? '';
        for (const r of Array.from(table.tBodies[0]!.rows)) {
          r.classList.toggle('selected', r === tr);
        }
        const entry = filtered.find(h => h.key === this.selectedHotspotKey);
        this.renderCallStack(entry);
      });
    }

    const activeEntry = filtered.find(h => h.key === this.selectedHotspotKey) ?? filtered[0];
    this.renderCallStack(activeEntry);
  }

  private renderCallStack(entry?: HotspotEntry): void {
    const box = this.el('ta-stack-box');
    if (!entry || entry.topStacks.length === 0) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const loc = entry.lineNumber ? `${entry.file}:${entry.lineNumber}` : entry.file;
    this.el('ta-stack-title').textContent = `Call Stack của ${entry.functionName} (${loc}) · Self ${entry.selfMs} ms / Total ${entry.totalMs} ms`;
    this.el('ta-stack-list').innerHTML = entry.topStacks
      .map(
        (st, idx) => `<li class="ta-stack-item">
          <div><strong>#${idx + 1}</strong> · ${st.selfMs} ms (${st.samples} mẫu)</div>
          <div class="ta-stack-frames">${esc(st.stack.join('  ←  '))}</div>
        </li>`,
      )
      .join('');
  }

  private renderAssetsTab(): void {
    const r = this.reports.a!;
    const ha = r.diagnostics.concurrentHeavyAssets;
    const wrap = this.el('ta-assets-wrap');
    const durMs = Math.max(1, r.summary.durationMs);

    if (ha.assets.length === 0) {
      wrap.innerHTML = `<div class="ta-empty">Không có file asset nào lớn hơn ${Math.round(ha.thresholdBytes / 1024)} KB trong trace này.</div>`;
      return;
    }

    const isInBurst = (startMs: number, endMs: number) =>
      ha.bursts.some(b => Math.min(endMs, b.endMs) > Math.max(startMs, b.startMs));

    const rows = ha.assets
      .map(asset => {
        const leftPct = Math.max(0, Math.min(99, (asset.startMs / durMs) * 100));
        const widthPct = Math.max(0.6, Math.min(100 - leftPct, (Math.max(10, asset.durationMs) / durMs) * 100));
        const concurrent = isInBurst(asset.startMs, asset.endMs);
        return `<tr>
          <td class="mono wrap" title="${esc(asset.url)}">${esc(asset.shortName)}</td>
          <td>${esc(asset.resourceType || asset.mimeType || 'Other')}</td>
          <td class="num" data-value="${asset.sizeBytes}">${formatBytes(asset.sizeBytes)}</td>
          <td class="num" data-value="${asset.startMs}">${(asset.startMs / 1000).toFixed(2)}s</td>
          <td class="num" data-value="${asset.durationMs}">${asset.durationMs.toFixed(1)} ms</td>
          <td>
            <div class="ta-wf-track" title="${(asset.startMs / 1000).toFixed(2)}s → ${(asset.endMs / 1000).toFixed(2)}s">
              <div class="ta-wf-bar ${concurrent ? 'concurrent' : ''}" style="left:${leftPct.toFixed(2)}%;width:${widthPct.toFixed(2)}%"></div>
            </div>
          </td>
        </tr>`;
      })
      .join('');

    wrap.innerHTML = `
      <p class="ta-hint" style="margin:0">${esc(ha.summary)} Thanh màu đỏ đánh dấu các file tải chồng chéo cùng lúc.</p>
      <div tabindex="0" role="region" aria-labelledby="ta-as-cap" class="ta-table-wrap">
        <table id="ta-as-table">
          <caption id="ta-as-cap">Danh sách ${ha.assets.length} asset nặng (&gt; ${Math.round(ha.thresholdBytes / 1024)} KB)</caption>
          <thead><tr>
            ${this.sortTh('ta-as-table', 'Asset', 'text')}
            ${this.sortTh('ta-as-table', 'Loại', 'text')}
            ${this.sortTh('ta-as-table', 'Dung lượng', 'number')}
            ${this.sortTh('ta-as-table', 'Bắt đầu', 'number', 'ascending')}
            ${this.sortTh('ta-as-table', 'Thời lượng', 'number')}
            <th scope="col">Waterfall (0s → ${(durMs / 1000).toFixed(1)}s)</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;

    const table = wrap.querySelector<HTMLTableElement>('#ta-as-table');
    if (table) wireSortableTable(table, this.el('ta-sort-status'));
  }

  private renderExportTab(): void {
    const md = this.buildMarkdown();
    this.el<HTMLTextAreaElement>('ta-md-out').value = md;
  }

  private buildMarkdown(): string {
    if (this.diff) return formatMarkdownDiff(this.diff);
    if (this.reports.a) return formatMarkdownReport(this.reports.a);
    return '';
  }

  private async copyMarkdown(): Promise<void> {
    const md = this.buildMarkdown();
    if (!md) return;
    try {
      await navigator.clipboard.writeText(md);
      this.setGlobalStatus('Đã sao chép báo cáo Markdown vào clipboard.');
    } catch {
      this.selectTab('export', false);
      const ta = this.el<HTMLTextAreaElement>('ta-md-out');
      ta.focus();
      ta.select();
      this.setGlobalStatus('Đã chọn sẵn nội dung Markdown để sao chép bằng Ctrl/Cmd+C.');
    }
  }

  private downloadJson(): void {
    if (!this.reports.a) return;
    const data = this.diff
      ? { before: this.reports.a, after: this.reports.b, diff: this.diff }
      : this.reports.a;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = this.diff ? 'trace-diff.json' : `${this.reports.a.summary.fileName.replace(/\.json$/i, '')}-report.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private resetAll(): void {
    this.stopReplay();
    this.activeXhr.a?.abort();
    this.activeXhr.b?.abort();
    this.reports = { a: null, b: null };
    this.sessionIds = { a: null, b: null };
    this.diff = null;
    this.setSlotStatus('a', 'Chưa chọn file.');
    this.setSlotStatus('b', 'Chưa chọn file.');
    this.setGlobalStatus('Đã xóa kết quả. Chọn hoặc kéo-thả file Trace-*.json để phân tích mới.');
    this.recomputeAndRender();
  }

  private sortTh(tableId: string, label: string, type: 'number' | 'text', initialSort?: 'ascending' | 'descending'): string {
    const sortAttr = initialSort ? ` aria-sort="${initialSort}"` : '';
    const numClass = type === 'number' ? ' class="num"' : '';
    return `<th scope="col"${numClass} data-type="${type}"${sortAttr}><button type="button" commandfor="${tableId}" command="--sort" aria-description="Có thể sắp xếp"><span>${esc(label)}</span><span class="ta-sort-ind" aria-hidden="true"></span></button></th>`;
  }
}
