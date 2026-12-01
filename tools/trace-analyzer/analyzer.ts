import fs from 'node:fs';
import { parseTraceFile, parseTraceStream, TraceJsonStreamParser } from './streamParser.js';
import type {
  AnalyzeOptions,
  ConcurrentBurst,
  CpuProfileNode,
  DiagnosticsReport,
  FilmstripFrameMeta,
  HeavyAsset,
  HotspotEntry,
  LongTaskDetail,
  PairedDecodeSample,
  RawTraceEvent,
  RawTraceMetadata,
  SecondBucket,
  SrcFileSummary,
  TraceReport,
} from './types.js';

const DEFAULT_TOP_HOTSPOTS = 25;
const DEFAULT_HEAVY_ASSET_BYTES = 500 * 1024;
const DEFAULT_LONG_TASK_MS = 50;

const GC_EVENT_NAMES = new Set([
  'MajorGC',
  'MinorGC',
  'V8.GCIncrementalMarking',
  'GCEvent',
]);

const SYNTHETIC_NOISE_FRAMES = new Set([
  '(root)',
  '(idle)',
]);

interface ProfileCollector {
  pid: number;
  tid: number;
  id: string;
  startTime?: number;
  chunks: {
    ts: number;
    seq: number;
    nodes: CpuProfileNode[];
    samples: number[];
    deltas: number[];
  }[];
}

interface NetworkCollector {
  url: string;
  resourceType: string;
  mimeType: string;
  sendTs?: number;
  recvTs?: number;
  finishTs?: number;
  encodedBytes: number;
  decodedBytes: number;
  didFail: boolean;
  fromCache: boolean;
}

interface DecodeImageRecord {
  pid: number;
  tid: number;
  ts: number;
  dur: number;
  imageType: string;
}

interface Interval {
  start: number;
  end: number;
}

function threadKey(pid: number, tid: number): string {
  return `${pid}:${tid}`;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function normalizeSourceFile(url: string | undefined): { file: string; isSrc: boolean } {
  if (!url) return { file: '[native]', isSrc: false };
  const cleanUrl = url.split('?')[0] ?? url;
  const isNodeModules = cleanUrl.includes('/node_modules/');
  const fsMarker = '/@fs/';
  const fsIdx = cleanUrl.indexOf(fsMarker);
  if (fsIdx >= 0) {
    const fsPath = cleanUrl.slice(fsIdx + fsMarker.length);
    const repoMarker = '/jx-system-online/';
    const repoIdx = fsPath.indexOf(repoMarker);
    const rel = repoIdx >= 0 ? fsPath.slice(repoIdx + repoMarker.length) : fsPath;
    return { file: rel, isSrc: !isNodeModules && rel.includes('/src/') };
  }
  try {
    const parsed = new URL(cleanUrl);
    const pathname = parsed.pathname.replace(/^\/+/, '');
    if (!pathname) return { file: parsed.host || cleanUrl, isSrc: false };
    const viteDeps = 'node_modules/.vite/deps/';
    const depsIdx = pathname.indexOf(viteDeps);
    if (depsIdx >= 0) {
      return { file: `deps/${pathname.slice(depsIdx + viteDeps.length)}`, isSrc: false };
    }
    return {
      file: pathname,
      isSrc: !isNodeModules && (pathname.startsWith('src/') || pathname.includes('/src/')),
    };
  } catch {
    return {
      file: cleanUrl,
      isSrc: !isNodeModules && (cleanUrl.startsWith('src/') || cleanUrl.includes('/src/')),
    };
  }
}

export function shortAssetName(url: string): string {
  const clean = url.split('?')[0] ?? url;
  const parts = clean.split('/').filter(Boolean);
  if (parts.length >= 2) return `${parts[parts.length - 2]}/${parts[parts.length - 1]}`;
  return parts[parts.length - 1] ?? clean;
}

/**
 * Merges overlapping or nested `[start, end)` intervals (in µs) into sorted disjoint intervals.
 */
export function mergeIntervals(intervals: Interval[]): Interval[] {
  if (intervals.length <= 1) return intervals.slice();
  const sorted = intervals
    .filter(iv => iv.end > iv.start)
    .sort((a, b) => a.start - b.start || b.end - a.end);
  if (sorted.length === 0) return [];
  const merged: Interval[] = [{ start: sorted[0]!.start, end: sorted[0]!.end }];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i]!;
    const last = merged[merged.length - 1]!;
    if (cur.start <= last.end) {
      if (cur.end > last.end) last.end = cur.end;
    } else {
      merged.push({ start: cur.start, end: cur.end });
    }
  }
  return merged;
}

/**
 * Filters sorted `RunTask` intervals to top-level tasks only (no nested child `RunTask` double-counting).
 */
function extractTopLevelTasks(rawPairs: number[] | undefined): Interval[] {
  if (!rawPairs || rawPairs.length < 2) return [];
  const tasks: Interval[] = [];
  for (let i = 0; i + 1 < rawPairs.length; i += 2) {
    const ts = rawPairs[i]!;
    const dur = rawPairs[i + 1]!;
    if (dur > 0) tasks.push({ start: ts, end: ts + dur });
  }
  tasks.sort((a, b) => a.start - b.start || b.end - a.end);
  const top: Interval[] = [];
  let currentEnd = -Infinity;
  for (const t of tasks) {
    if (t.start >= currentEnd) {
      top.push(t);
      currentEnd = t.end;
    }
  }
  return top;
}

function pairsToIntervals(rawPairs: number[] | undefined): Interval[] {
  if (!rawPairs || rawPairs.length < 2) return [];
  const out: Interval[] = [];
  for (let i = 0; i + 1 < rawPairs.length; i += 2) {
    const ts = rawPairs[i]!;
    const dur = rawPairs[i + 1]!;
    if (dur > 0) out.push({ start: ts, end: ts + dur });
  }
  return out;
}

function addIntervalToBuckets(
  buckets: SecondBucket[],
  t0: number,
  startUs: number,
  endUs: number,
  field: 'mainBusyMs' | 'gpuBusyMs' | 'gcMs' | 'decodeMainMs' | 'texImage2DMs',
): void {
  if (endUs <= startUs || buckets.length === 0) return;
  const maxSec = buckets.length - 1;
  const clampedStart = Math.max(t0, startUs);
  const clampedEnd = Math.min(t0 + buckets.length * 1_000_000, endUs);
  if (clampedEnd <= clampedStart) return;
  let sec = Math.max(0, Math.min(maxSec, Math.floor((clampedStart - t0) / 1_000_000)));
  while (sec <= maxSec) {
    const secStart = t0 + sec * 1_000_000;
    const secEnd = secStart + 1_000_000;
    const ovStart = Math.max(clampedStart, secStart);
    const ovEnd = Math.min(clampedEnd, secEnd);
    if (ovEnd > ovStart) {
      buckets[sec]![field] += (ovEnd - ovStart) / 1000;
    }
    if (clampedEnd <= secEnd) break;
    sec++;
  }
}

function overlapsNoise(task: Interval, noise: Interval[]): boolean {
  for (const n of noise) {
    // Task encloses or substantially overlaps CpuProfiler::StartProfiling
    if (task.start <= n.start + 5000 && task.end >= n.end - 5000) return true;
    const overlap = Math.min(task.end, n.end) - Math.max(task.start, n.start);
    if (overlap > 0 && overlap >= (n.end - n.start) * 0.5) return true;
  }
  return false;
}

function isTimestampInNoise(tsUs: number, noise: Interval[]): boolean {
  for (const n of noise) {
    if (tsUs >= n.start && tsUs <= n.end) return true;
  }
  return false;
}

/**
 * Streaming-capable accumulator that collects only the events required for
 * timeline, CPU profiling, and Phaser/WebGL game diagnostics.
 */
export class TraceAccumulator {
  metadata: RawTraceMetadata = {};
  totalEvents = 0;
  minNonZeroTs = Infinity;
  maxEndTs = -Infinity;

  private readonly threadNames = new Map<string, string>();
  private readonly processNames = new Map<number, string>();
  private readonly runTasksByThread = new Map<string, number[]>();
  private readonly rafByThread = new Map<string, number[]>();
  private readonly fallbackRafByThread = new Map<string, number[]>();
  private readonly gpuTasksByThread = new Map<string, number[]>();
  private readonly gcByThread = new Map<string, number[]>();
  private readonly decodeImages: DecodeImageRecord[] = [];
  private readonly screenshots: { ts: number; base64?: string }[] = [];
  private readonly startProfilingEvents: { pid: number; tid: number; ts: number; dur: number }[] = [];
  private readonly profiles = new Map<string, ProfileCollector>();
  private readonly network = new Map<string, NetworkCollector>();
  private readonly captureScreenshots: boolean;
  private chunkSeq = 0;

  constructor(opts: { captureScreenshots?: boolean } = {}) {
    this.captureScreenshots = Boolean(opts.captureScreenshots);
  }

  onMetadata(meta: RawTraceMetadata): void {
    this.metadata = meta;
  }

  onEvent(e: RawTraceEvent): void {
    this.totalEvents++;
    const ts = typeof e.ts === 'number' && Number.isFinite(e.ts) ? e.ts : 0;
    const dur = typeof e.dur === 'number' && Number.isFinite(e.dur) && e.dur > 0 ? e.dur : 0;
    const pid = typeof e.pid === 'number' ? e.pid : 0;
    const tid = typeof e.tid === 'number' ? e.tid : 0;
    const name = e.name ?? '';
    const ph = e.ph ?? '';

    if (ts > 0) {
      if (ts < this.minNonZeroTs) this.minNonZeroTs = ts;
      const end = ts + dur;
      if (end > this.maxEndTs) this.maxEndTs = end;
    }

    if (ph === 'M') {
      const argsName = (e.args as { name?: unknown } | undefined)?.name;
      if (typeof argsName === 'string') {
        if (name === 'thread_name') {
          const key = threadKey(pid, tid);
          this.threadNames.set(key, argsName);
          // Drop RunTask buffers for threads we now know are neither main nor unknown
          if (argsName !== 'CrRendererMain') this.runTasksByThread.delete(key);
          if (argsName !== 'CrGpuMain') this.gpuTasksByThread.delete(key);
        } else if (name === 'process_name') {
          this.processNames.set(pid, argsName);
        }
      }
      return;
    }

    const key = threadKey(pid, tid);
    const knownThread = this.threadNames.get(key);

    if (name === 'RunTask' && ph === 'X') {
      if (!knownThread || knownThread === 'CrRendererMain') {
        let arr = this.runTasksByThread.get(key);
        if (!arr) { arr = []; this.runTasksByThread.set(key, arr); }
        arr.push(ts, dur);
      }
      return;
    }

    if (name === 'FireAnimationFrame') {
      if (!knownThread || knownThread === 'CrRendererMain') {
        let arr = this.rafByThread.get(key);
        if (!arr) { arr = []; this.rafByThread.set(key, arr); }
        arr.push(ts);
      }
      return;
    }

    if (name === 'AnimationFrame::Presentation' || name === 'BeginMainThreadFrame') {
      if (!knownThread || knownThread === 'CrRendererMain') {
        let arr = this.fallbackRafByThread.get(key);
        if (!arr) { arr = []; this.fallbackRafByThread.set(key, arr); }
        arr.push(ts);
      }
      return;
    }

    if (name === 'GPUTask' && ph === 'X') {
      if (!knownThread || knownThread === 'CrGpuMain') {
        let arr = this.gpuTasksByThread.get(key);
        if (!arr) { arr = []; this.gpuTasksByThread.set(key, arr); }
        arr.push(ts, dur);
      }
      return;
    }

    if (GC_EVENT_NAMES.has(name) && ph === 'X') {
      if (!knownThread || knownThread === 'CrRendererMain') {
        let arr = this.gcByThread.get(key);
        if (!arr) { arr = []; this.gcByThread.set(key, arr); }
        arr.push(ts, dur);
      }
      return;
    }

    if (name === 'Decode Image' && ph === 'X') {
      const imageType = String((e.args as { imageType?: unknown } | undefined)?.imageType ?? '');
      this.decodeImages.push({ pid, tid, ts, dur, imageType });
      return;
    }

    if (name === 'Screenshot' && ts > 0) {
      const snap = (e.args as { snapshot?: unknown } | undefined)?.snapshot;
      if (typeof snap === 'string' && snap.length > 0) {
        this.screenshots.push(this.captureScreenshots ? { ts, base64: snap } : { ts });
      }
      return;
    }

    if (name === 'CpuProfiler::StartProfiling' && ph === 'X') {
      this.startProfilingEvents.push({ pid, tid, ts, dur });
      return;
    }

    if (name === 'Profile' || name === 'ProfileChunk') {
      const id = e.id !== undefined ? String(e.id) : '0x1';
      const pKey = `${pid}::${id}`;
      let collector = this.profiles.get(pKey);
      if (!collector) {
        collector = { pid, tid, id, chunks: [] };
        this.profiles.set(pKey, collector);
      }
      const data = (e.args as { data?: Record<string, unknown> } | undefined)?.data;
      if (name === 'Profile') {
        collector.tid = tid;
        const st = data?.startTime;
        if (typeof st === 'number' && Number.isFinite(st)) collector.startTime = st;
        else if (ts > 0 && collector.startTime === undefined) collector.startTime = ts;
      } else if (data) {
        const cpuProfile = data.cpuProfile as { nodes?: CpuProfileNode[]; samples?: number[] } | undefined;
        const timeDeltas = Array.isArray(data.timeDeltas) ? (data.timeDeltas as number[]) : [];
        collector.chunks.push({
          ts,
          seq: this.chunkSeq++,
          nodes: Array.isArray(cpuProfile?.nodes) ? cpuProfile.nodes : [],
          samples: Array.isArray(cpuProfile?.samples) ? cpuProfile.samples : [],
          deltas: timeDeltas,
        });
      }
      return;
    }

    if (
      name === 'ResourceSendRequest' ||
      name === 'ResourceReceiveResponse' ||
      name === 'ResourceFinish'
    ) {
      const data = (e.args as { data?: Record<string, unknown> } | undefined)?.data;
      const reqId = data?.requestId;
      if (typeof reqId !== 'string' && typeof reqId !== 'number') return;
      const id = String(reqId);
      let rec = this.network.get(id);
      if (!rec) {
        rec = {
          url: '',
          resourceType: '',
          mimeType: '',
          encodedBytes: 0,
          decodedBytes: 0,
          didFail: false,
          fromCache: false,
        };
        this.network.set(id, rec);
      }
      if (name === 'ResourceSendRequest') {
        if (typeof data?.url === 'string') rec.url = data.url;
        if (typeof data?.resourceType === 'string') rec.resourceType = data.resourceType;
        if (ts > 0 && (rec.sendTs === undefined || ts < rec.sendTs)) rec.sendTs = ts;
      } else if (name === 'ResourceReceiveResponse') {
        if (typeof data?.mimeType === 'string') rec.mimeType = data.mimeType;
        if (typeof data?.fromCache === 'boolean') rec.fromCache = data.fromCache;
        const enc = Number(data?.encodedDataLength);
        if (Number.isFinite(enc) && enc > rec.encodedBytes) rec.encodedBytes = enc;
        if (ts > 0 && rec.recvTs === undefined) rec.recvTs = ts;
      } else if (name === 'ResourceFinish') {
        if (ts > 0) rec.finishTs = ts;
        if (typeof data?.didFail === 'boolean') rec.didFail = data.didFail;
        const enc = Number(data?.encodedDataLength);
        if (Number.isFinite(enc) && enc > rec.encodedBytes) rec.encodedBytes = enc;
        const dec = Number(data?.decodedBodyLength);
        if (Number.isFinite(dec) && dec > rec.decodedBytes) rec.decodedBytes = dec;
      }
    }
  }

  private resolveMainThread(): { pid: number; tid: number } {
    const candidates = new Set<string>();
    for (const [k, name] of this.threadNames) {
      if (name === 'CrRendererMain') candidates.add(k);
    }
    if (candidates.size === 0) {
      for (const k of this.rafByThread.keys()) candidates.add(k);
      for (const p of this.profiles.values()) candidates.add(threadKey(p.pid, p.tid));
      for (const k of this.runTasksByThread.keys()) candidates.add(k);
    }
    let bestPid = 0;
    let bestTid = 0;
    let bestScore = -1;
    for (const key of candidates) {
      const [pStr, tStr] = key.split(':');
      const pid = Number(pStr);
      const tid = Number(tStr);
      let score = 0;
      for (const p of this.profiles.values()) {
        if (p.pid === pid && p.tid === tid) score += 1_000_000;
        else if (p.pid === pid) score += 500_000;
      }
      score += (this.rafByThread.get(key)?.length ?? 0) * 1000;
      score += (this.fallbackRafByThread.get(key)?.length ?? 0) * 100;
      score += (this.runTasksByThread.get(key)?.length ?? 0) / 2;
      if (this.processNames.get(pid) === 'Renderer') score += 50_000;
      if (score > bestScore) {
        bestScore = score;
        bestPid = pid;
        bestTid = tid;
      }
    }
    return { pid: bestPid, tid: bestTid };
  }

  private resolveGpuThread(): { pid?: number; tid?: number } {
    const candidates: string[] = [];
    for (const [k, name] of this.threadNames) {
      if (name === 'CrGpuMain') candidates.push(k);
    }
    if (candidates.length === 0) {
      for (const k of this.gpuTasksByThread.keys()) candidates.push(k);
    }
    let bestPid: number | undefined;
    let bestTid: number | undefined;
    let bestCount = -1;
    for (const key of candidates) {
      const count = this.gpuTasksByThread.get(key)?.length ?? 0;
      if (count > bestCount) {
        bestCount = count;
        const [pStr, tStr] = key.split(':');
        bestPid = Number(pStr);
        bestTid = Number(tStr);
      }
    }
    return { pid: bestPid, tid: bestTid };
  }

  finalize(options: AnalyzeOptions = {}): TraceReport {
    const fileName = options.fileName ?? 'trace.json';
    const topLimit = Math.max(5, Math.min(200, options.topHotspots ?? DEFAULT_TOP_HOTSPOTS));
    const heavyThreshold = options.heavyAssetBytes ?? DEFAULT_HEAVY_ASSET_BYTES;
    const longTaskThresholdMs = options.longTaskMs ?? DEFAULT_LONG_TASK_MS;
    const longTaskThresholdUs = longTaskThresholdMs * 1000;
    const filterNoise = options.filterProfilerNoise !== false;

    const main = this.resolveMainThread();
    const mainKey = threadKey(main.pid, main.tid);
    const gpu = this.resolveGpuThread();
    const gpuKey = gpu.pid !== undefined && gpu.tid !== undefined ? threadKey(gpu.pid, gpu.tid) : '';

    // 1. Noise intervals from CpuProfiler::StartProfiling on main thread
    const noiseIntervals: Interval[] = filterNoise
      ? mergeIntervals(
          this.startProfilingEvents
            .filter(sp => sp.pid === main.pid && (sp.tid === main.tid || main.tid === 0))
            .map(sp => ({ start: sp.ts, end: sp.ts + sp.dur })),
        )
      : [];

    // 2. Main thread top-level RunTasks, GPU tasks, GC tasks
    const allMainTasks = extractTopLevelTasks(this.runTasksByThread.get(mainKey));
    const mainTasks: Interval[] = [];
    let profilerNoiseRemovedUs = 0;
    for (const t of allMainTasks) {
      if (noiseIntervals.length > 0 && overlapsNoise(t, noiseIntervals)) {
        profilerNoiseRemovedUs += t.end - t.start;
        continue;
      }
      mainTasks.push(t);
    }

    const gpuTasks = gpuKey ? mergeIntervals(pairsToIntervals(this.gpuTasksByThread.get(gpuKey))) : [];
    const gcIntervals = mergeIntervals(pairsToIntervals(this.gcByThread.get(mainKey)));

    const rawRaf = this.rafByThread.get(mainKey) ?? [];
    const rafTimestamps = rawRaf.length > 0 ? rawRaf : (this.fallbackRafByThread.get(mainKey) ?? []);

    // 3. Determine t0 and tMax cleanly
    const breadcrumb = this.metadata.modifications?.initialBreadcrumb?.window;
    let earliestMainTs = Infinity;
    if (mainTasks.length > 0 && mainTasks[0]!.start < earliestMainTs) earliestMainTs = mainTasks[0]!.start;
    for (const ts of rafTimestamps) if (ts > 0 && ts < earliestMainTs) earliestMainTs = ts;
    for (const p of this.profiles.values()) {
      if (p.pid === main.pid && p.startTime && p.startTime < earliestMainTs) earliestMainTs = p.startTime;
    }

    const t0 =
      typeof breadcrumb?.min === 'number' && breadcrumb.min > 0
        ? breadcrumb.min
        : Number.isFinite(earliestMainTs)
          ? earliestMainTs
          : Number.isFinite(this.minNonZeroTs)
            ? this.minNonZeroTs
            : 0;

    let maxTracked = typeof breadcrumb?.max === 'number' && breadcrumb.max > t0 ? breadcrumb.max : t0;
    if (Number.isFinite(this.maxEndTs) && this.maxEndTs > maxTracked) {
      maxTracked = Math.max(maxTracked, this.maxEndTs);
    }
    if (mainTasks.length > 0) {
      const lastEnd = mainTasks[mainTasks.length - 1]!.end;
      if (lastEnd > maxTracked) maxTracked = lastEnd;
    }

    const durationUs = Math.max(1_000, maxTracked - t0);
    const durationMs = round1(durationUs / 1000);
    const durationSec = Math.max(1, Math.ceil(durationUs / 1_000_000));

    // 4. Initialize per-second timeline buckets
    const buckets: SecondBucket[] = Array.from({ length: durationSec }, (_, sec) => {
      const secStart = t0 + sec * 1_000_000;
      const secEnd = Math.min(maxTracked, secStart + 1_000_000);
      const bucketMs = Math.max(1, round1(Math.max(0, secEnd - secStart) / 1000));
      return {
        sec,
        bucketMs,
        fps: 0,
        effectiveFps: 0,
        mainBusyMs: 0,
        maxTaskMs: 0,
        longTasks: 0,
        gpuBusyMs: 0,
        gcMs: 0,
        netSent: 0,
        netDone: 0,
        netBytes: 0,
        decodeMainCount: 0,
        decodeMainMs: 0,
        texImage2DMs: 0,
      };
    });

    // Populate RAF FPS
    for (const ts of rafTimestamps) {
      if (ts < t0) continue;
      const sec = Math.min(durationSec - 1, Math.floor((ts - t0) / 1_000_000));
      buckets[sec]!.fps++;
    }

    // Populate Main Thread Busy, MaxTask, LongTasks
    let totalMainBusyUs = 0;
    let overallMaxTaskUs = 0;
    let totalLongTasks = 0;
    for (const t of mainTasks) {
      const durUs = t.end - t.start;
      totalMainBusyUs += durUs;
      if (durUs > overallMaxTaskUs) overallMaxTaskUs = durUs;
      const startSec = Math.max(0, Math.min(durationSec - 1, Math.floor((t.start - t0) / 1_000_000)));
      const durMs = durUs / 1000;
      if (durMs > buckets[startSec]!.maxTaskMs) buckets[startSec]!.maxTaskMs = durMs;
      if (durUs >= longTaskThresholdUs) {
        totalLongTasks++;
        buckets[startSec]!.longTasks++;
      }
      addIntervalToBuckets(buckets, t0, t.start, t.end, 'mainBusyMs');
    }

    // Populate GPU Busy & GC
    let totalGpuBusyUs = 0;
    for (const g of gpuTasks) {
      totalGpuBusyUs += g.end - g.start;
      addIntervalToBuckets(buckets, t0, g.start, g.end, 'gpuBusyMs');
    }
    let totalGcUs = 0;
    for (const gc of gcIntervals) {
      totalGcUs += gc.end - gc.start;
      addIntervalToBuckets(buckets, t0, gc.start, gc.end, 'gcMs');
    }

    // 5. Decode Image analysis (Main Thread vs Worker threads + pairing detection)
    const mainDecodes: DecodeImageRecord[] = [];
    let workerDecodeCount = 0;
    let workerDecodeUs = 0;
    let mainDecodeUs = 0;
    let mainDecodeMaxUs = 0;
    for (const d of this.decodeImages) {
      if (d.pid === main.pid && d.tid === main.tid) {
        mainDecodes.push(d);
        mainDecodeUs += d.dur;
        if (d.dur > mainDecodeMaxUs) mainDecodeMaxUs = d.dur;
        const startSec = Math.max(0, Math.min(durationSec - 1, Math.floor((d.ts - t0) / 1_000_000)));
        buckets[startSec]!.decodeMainCount++;
        addIntervalToBuckets(buckets, t0, d.ts, d.ts + d.dur, 'decodeMainMs');
      } else {
        workerDecodeCount++;
        workerDecodeUs += d.dur;
      }
    }

    mainDecodes.sort((a, b) => a.ts - b.ts);
    const pairedSamples: PairedDecodeSample[] = [];
    let pairedDecodeUs = 0;
    for (let i = 0; i + 1 < mainDecodes.length; ) {
      const a = mainDecodes[i]!;
      const b = mainDecodes[i + 1]!;
      const gapUs = b.ts - (a.ts + a.dur);
      const minDur = Math.max(1, Math.min(a.dur, b.dur));
      const maxDur = Math.max(a.dur, b.dur);
      if (gapUs >= -1000 && gapUs <= 10_000 && maxDur / minDur <= 2.2) {
        pairedDecodeUs += a.dur + b.dur;
        const sec = Math.max(0, Math.min(durationSec - 1, Math.floor((a.ts - t0) / 1_000_000)));
        pairedSamples.push({
          sec,
          firstTsMs: round1((a.ts - t0) / 1000),
          firstDurMs: round2(a.dur / 1000),
          secondDurMs: round2(b.dur / 1000),
          gapMs: round2(gapUs / 1000),
        });
        i += 2;
      } else {
        i += 1;
      }
    }

    // 6. Network & Heavy Assets (> heavyThreshold bytes)
    let totalNetSent = 0;
    let totalNetDone = 0;
    let totalNetBytes = 0;
    const heavyAssets: HeavyAsset[] = [];

    for (const req of this.network.values()) {
      if (req.sendTs !== undefined && req.sendTs >= t0) {
        const sSec = Math.max(0, Math.min(durationSec - 1, Math.floor((req.sendTs - t0) / 1_000_000)));
        buckets[sSec]!.netSent++;
        totalNetSent++;
      } else if (req.sendTs !== undefined) {
        buckets[0]!.netSent++;
        totalNetSent++;
      }
      if (req.finishTs !== undefined) {
        const fSec = Math.max(0, Math.min(durationSec - 1, Math.floor((req.finishTs - t0) / 1_000_000)));
        buckets[fSec]!.netDone++;
        buckets[fSec]!.netBytes += req.encodedBytes;
        totalNetDone++;
        totalNetBytes += req.encodedBytes;
      }

      const sizeBytes = Math.max(req.encodedBytes, req.decodedBytes);
      if (sizeBytes > heavyThreshold && req.url) {
        const startUs = req.sendTs ?? req.recvTs ?? req.finishTs ?? t0;
        const rawEndUs = req.finishTs ?? req.recvTs ?? startUs;
        const endUs = Math.max(startUs, rawEndUs);
        const startMs = round1(Math.max(0, startUs - t0) / 1000);
        const endMs = round1(Math.max(0, endUs - t0) / 1000);
        heavyAssets.push({
          url: req.url,
          shortName: shortAssetName(req.url),
          resourceType: req.resourceType || 'Other',
          mimeType: req.mimeType || '',
          encodedBytes: req.encodedBytes,
          decodedBytes: req.decodedBytes,
          sizeBytes,
          startMs,
          endMs,
          durationMs: round1(Math.max(0, endMs - startMs)),
          startSec: Math.max(0, Math.min(durationSec - 1, Math.floor((startUs - t0) / 1_000_000))),
          endSec: Math.max(0, Math.min(durationSec - 1, Math.floor((endUs - t0) / 1_000_000))),
        });
      }
    }

    heavyAssets.sort((a, b) => a.startMs - b.startMs || b.sizeBytes - a.sizeBytes);
    const { maxConcurrent, bursts } = detectConcurrentHeavyBursts(heavyAssets);

    // 6b. Build Long Tasks list (cap at 200 heaviest, sorted chronologically) & attach Decode Image stats
    const rawLongTasks = mainTasks.filter(t => t.end - t.start >= longTaskThresholdUs);
    const cappedLongTasks =
      rawLongTasks.length > 200
        ? rawLongTasks
            .slice()
            .sort((a, b) => (b.end - b.start) - (a.end - a.start))
            .slice(0, 200)
            .sort((a, b) => a.start - b.start)
        : rawLongTasks;

    interface LongTaskAcc {
      start: number;
      end: number;
      detail: LongTaskDetail;
      fnUs: Map<string, number>;
      srcFnUs: Map<string, number>;
      stackUs: Map<string, { stack: string[]; us: number }>;
    }
    const longTaskAccs: LongTaskAcc[] = cappedLongTasks.map((t, index) => ({
      start: t.start,
      end: t.end,
      detail: {
        index,
        sec: Math.max(0, Math.min(durationSec - 1, Math.floor((t.start - t0) / 1_000_000))),
        startMs: round1(Math.max(0, t.start - t0) / 1000),
        endMs: round1(Math.max(0, t.end - t0) / 1000),
        durMs: round1((t.end - t.start) / 1000),
        decodeCount: 0,
        decodeMs: 0,
      },
      fnUs: new Map(),
      srcFnUs: new Map(),
      stackUs: new Map(),
    }));

    // 2-pointer match mainDecodes -> longTaskAccs
    let decPtr = 0;
    for (const lt of longTaskAccs) {
      while (decPtr < mainDecodes.length && mainDecodes[decPtr]!.ts + mainDecodes[decPtr]!.dur < lt.start) {
        decPtr++;
      }
      let k = decPtr;
      let decUs = 0;
      while (k < mainDecodes.length && mainDecodes[k]!.ts <= lt.end) {
        const d = mainDecodes[k]!;
        if (d.ts >= lt.start || d.ts + d.dur >= lt.start) {
          lt.detail.decodeCount++;
          decUs += d.dur;
        }
        k++;
      }
      lt.detail.decodeMs = round1(decUs / 1000);
    }

    // 7. CPU Profile stitching & hotspot analysis
    const cpuResult = this.analyzeCpuProfiles(
      main.pid,
      main.tid,
      t0,
      buckets,
      noiseIntervals,
      topLimit,
      longTaskAccs,
    );
    if (cpuResult.noiseSamplesRemovedUs > 0 && profilerNoiseRemovedUs === 0) {
      profilerNoiseRemovedUs = cpuResult.noiseSamplesRemovedUs;
    }

    for (const lt of longTaskAccs) {
      let bestFn: [string, number] | undefined;
      for (const kv of lt.fnUs) if (!bestFn || kv[1] > bestFn[1]) bestFn = kv;
      let bestSrc: [string, number] | undefined;
      for (const kv of lt.srcFnUs) if (!bestSrc || kv[1] > bestSrc[1]) bestSrc = kv;
      let bestStack: { stack: string[]; us: number } | undefined;
      for (const st of lt.stackUs.values()) if (!bestStack || st.us > bestStack.us) bestStack = st;
      if (bestFn) lt.detail.topFunction = bestFn[0];
      if (bestSrc) lt.detail.topSrcFunction = bestSrc[0];
      if (bestStack) lt.detail.topStack = bestStack.stack;
    }
    const longTasks: LongTaskDetail[] = longTaskAccs.map(lt => lt.detail);

    // 7b. Sort screenshots chronologically and emit optional base64 callback
    const sortedShots = this.screenshots.slice().sort((a, b) => a.ts - b.ts);
    const filmstripFrames: FilmstripFrameMeta[] = sortedShots.map((s, index) => {
      if (s.base64 && options.onScreenshot) {
        options.onScreenshot(index, s.ts, s.base64);
      }
      return {
        index,
        tsMs: round1(Math.max(0, s.ts - t0) / 1000),
        sec: Math.max(0, Math.min(durationSec - 1, Math.floor((s.ts - t0) / 1_000_000))),
      };
    });

    // 8. Finalize bucket rounding & FPS stats
    const fullSecFps: number[] = [];
    for (const b of buckets) {
      b.effectiveFps = b.bucketMs >= 950 ? b.fps : round1((b.fps * 1000) / Math.max(1, b.bucketMs));
      b.mainBusyMs = round1(b.mainBusyMs);
      b.maxTaskMs = round1(b.maxTaskMs);
      b.gpuBusyMs = round1(b.gpuBusyMs);
      b.gcMs = round1(b.gcMs);
      b.decodeMainMs = round1(b.decodeMainMs);
      b.texImage2DMs = round1(b.texImage2DMs);
      if (b.bucketMs >= 500) {
        fullSecFps.push(b.bucketMs >= 950 ? b.fps : Math.round(b.effectiveFps));
      }
    }

    const totalRaf = buckets.reduce((s, b) => s + b.fps, 0);
    const avgFps = round1(totalRaf / Math.max(0.001, durationMs / 1000));
    const minFps = fullSecFps.length > 0 ? Math.min(...fullSecFps) : (buckets[0]?.fps ?? 0);
    const sortedFps = [...fullSecFps].sort((a, b) => a - b);
    const p50Fps = sortedFps.length > 0 ? sortedFps[Math.floor(sortedFps.length / 2)]! : avgFps;

    const mainBusyMs = round1(totalMainBusyUs / 1000);
    const gpuBusyMs = round1(totalGpuBusyUs / 1000);
    const gcMs = round1(totalGcUs / 1000);

    // 9. Build Diagnostics
    const worstWindow = computeWorstWindow(buckets);
    const mainDecodeTotalMs = round1(mainDecodeUs / 1000);
    const mainDecodeMaxMs = round1(mainDecodeMaxUs / 1000);
    const workerDecodeTotalMs = round1(workerDecodeUs / 1000);

    const syncDecodeSeverity: 'ok' | 'warn' | 'critical' =
      mainDecodeTotalMs >= 200 || mainDecodes.length >= 20 || mainDecodeMaxMs >= 50
        ? 'critical'
        : mainDecodes.length > 0
          ? 'warn'
          : 'ok';

    const syncImageDecode: DiagnosticsReport['syncImageDecode'] = {
      detected: mainDecodes.length > 0,
      severity: syncDecodeSeverity,
      mainCount: mainDecodes.length,
      mainTotalMs: mainDecodeTotalMs,
      mainMaxMs: mainDecodeMaxMs,
      workerCount: workerDecodeCount,
      workerTotalMs: workerDecodeTotalMs,
      summary:
        mainDecodes.length > 0
          ? `Phát hiện ${mainDecodes.length} lần Decode Image đồng bộ trên Main Thread (tổng ${mainDecodeTotalMs} ms, max ${mainDecodeMaxMs} ms). Cần chuyển sang fetch + createImageBitmap.`
          : `Không có Decode Image đồng bộ trên Main Thread (worker nền xử lý ${workerDecodeCount} lần / ${workerDecodeTotalMs} ms).`,
      samples: mainDecodes
        .slice()
        .sort((a, b) => b.dur - a.dur)
        .slice(0, 15)
        .map(d => ({
          sec: Math.max(0, Math.min(durationSec - 1, Math.floor((d.ts - t0) / 1_000_000))),
          tsMs: round1((d.ts - t0) / 1000),
          durMs: round2(d.dur / 1000),
          imageType: d.imageType || 'unknown',
        })),
    };

    const setFilterMs = round1(cpuResult.texBreakdown.setTextureFilterUs / 1000);
    const createTexMs = round1(cpuResult.texBreakdown.createTextureUs / 1000);
    const canvasTexMs = round1(cpuResult.texBreakdown.canvasTextureUs / 1000);
    const otherTexMs = round1(cpuResult.texBreakdown.otherUs / 1000);
    const texTotalMs = round1(cpuResult.texBreakdown.totalUs / 1000);
    const pairedDecodeTotalMs = round1(pairedDecodeUs / 1000);
    const duplicateDetected = setFilterMs >= 50 || pairedSamples.length >= 5;
    const duplicateSeverity: 'ok' | 'warn' | 'critical' =
      setFilterMs >= 200 || pairedSamples.length >= 20
        ? 'critical'
        : duplicateDetected
          ? 'warn'
          : 'ok';

    const duplicateTexImage2D: DiagnosticsReport['duplicateTexImage2D'] = {
      detected: duplicateDetected,
      severity: duplicateSeverity,
      texImage2DTotalMs: texTotalMs,
      createTextureMs: createTexMs,
      setTextureFilterMs: setFilterMs,
      canvasTextureMs: canvasTexMs,
      otherTexImage2DMs: otherTexMs,
      pairedDecodeCount: pairedSamples.length,
      pairedDecodeTotalMs,
      summary: duplicateDetected
        ? `Phát hiện upload texture lặp đôi: setTextureFilter gọi texImage2D mất ${setFilterMs} ms (trên tổng ${texTotalMs} ms) và ${pairedSamples.length} cặp Decode Image dính sát nhau (${pairedDecodeTotalMs} ms).`
        : `Không phát hiện cặp texImage2D lặp đôi do setTextureFilter (${setFilterMs} ms) hay cặp Decode Image (${pairedSamples.length} cặp).`,
      pairedSamples: pairedSamples.slice(0, 20),
      texCallers: cpuResult.texCallers,
    };

    const heavyTotalBytes = heavyAssets.reduce((s, a) => s + a.sizeBytes, 0);
    const heavyDetected = maxConcurrent >= 2;
    const heavySeverity: 'ok' | 'warn' | 'critical' =
      maxConcurrent >= 3 || (maxConcurrent >= 2 && heavyAssets.length >= 5)
        ? 'critical'
        : heavyAssets.length > 0
          ? 'warn'
          : 'ok';
    const thresholdKb = Math.round(heavyThreshold / 1024);

    const concurrentHeavyAssets: DiagnosticsReport['concurrentHeavyAssets'] = {
      detected: heavyDetected,
      severity: heavySeverity,
      thresholdBytes: heavyThreshold,
      count: heavyAssets.length,
      totalBytes: heavyTotalBytes,
      maxConcurrent,
      bursts,
      assets: heavyAssets,
      summary:
        heavyAssets.length === 0
          ? `Không có asset nặng > ${thresholdKb} KB trong trace.`
          : heavyDetected
            ? `Có ${heavyAssets.length} asset > ${thresholdKb} KB (tổng ${(heavyTotalBytes / (1024 * 1024)).toFixed(2)} MB), cao điểm tải đồng thời ${maxConcurrent} file cùng lúc (${bursts.length} đợt chồng chéo).`
            : `Có ${heavyAssets.length} asset > ${thresholdKb} KB nhưng không tải chồng chéo cùng lúc (tối đa ${maxConcurrent} file).`,
    };

    return {
      version: 1,
      analyzedAt: new Date().toISOString(),
      metadata: {
        source: this.metadata.source,
        startTime: this.metadata.startTime,
        hostDPR: this.metadata.hostDPR,
        windowMinUs: breadcrumb?.min,
        windowMaxUs: breadcrumb?.max,
      },
      summary: {
        fileName,
        fileSizeBytes: options.fileSizeBytes,
        durationSec,
        durationMs,
        avgFps,
        minFps,
        p50Fps,
        mainBusyMs,
        mainBusyPct: round1((mainBusyMs / Math.max(1, durationMs)) * 100),
        maxTaskMs: round1(overallMaxTaskUs / 1000),
        longTasks: totalLongTasks,
        longTaskThresholdMs,
        gpuBusyMs,
        gpuBusyPct: round1((gpuBusyMs / Math.max(1, durationMs)) * 100),
        gcMs,
        netSent: totalNetSent,
        netDone: totalNetDone,
        netBytes: totalNetBytes,
        cpuProfileActiveMs: round1(cpuResult.activeUs / 1000),
        cpuProfileIdleMs: round1(cpuResult.idleUs / 1000),
        cpuProfileTotalMs: round1((cpuResult.activeUs + cpuResult.idleUs) / 1000),
        threads: {
          mainPid: main.pid,
          mainTid: main.tid,
          gpuPid: gpu.pid,
          gpuTid: gpu.tid,
          profileCount: cpuResult.profileCount,
          totalEvents: this.totalEvents,
        },
      },
      timeline: buckets,
      filmstrip: {
        count: filmstripFrames.length,
        frames: filmstripFrames,
      },
      longTasks,
      hotspots: {
        overall: cpuResult.overall,
        srcFunctions: cpuResult.srcFunctions,
        srcFiles: cpuResult.srcFiles,
      },
      diagnostics: {
        syncImageDecode,
        duplicateTexImage2D,
        concurrentHeavyAssets,
        profilerNoiseRemovedMs: round1(profilerNoiseRemovedUs / 1000),
        worstWindow,
      },
    };
  }

  private analyzeCpuProfiles(
    mainPid: number,
    mainTid: number,
    t0: number,
    buckets: SecondBucket[],
    noiseIntervals: Interval[],
    topLimit: number,
    longTaskAccs: {
      start: number;
      end: number;
      fnUs: Map<string, number>;
      srcFnUs: Map<string, number>;
      stackUs: Map<string, { stack: string[]; us: number }>;
    }[],
  ): {
    profileCount: number;
    activeUs: number;
    idleUs: number;
    noiseSamplesRemovedUs: number;
    overall: HotspotEntry[];
    srcFunctions: HotspotEntry[];
    srcFiles: SrcFileSummary[];
    texBreakdown: {
      totalUs: number;
      createTextureUs: number;
      setTextureFilterUs: number;
      canvasTextureUs: number;
      otherUs: number;
    };
    texCallers: { caller: string; ms: number; pct: number }[];
  } {
    const rendererProfiles = [...this.profiles.values()].filter(p => p.pid === mainPid);
    const matchedProfiles =
      rendererProfiles.filter(p => p.tid === mainTid).length > 0
        ? rendererProfiles.filter(p => p.tid === mainTid)
        : rendererProfiles;

    interface AggNode {
      key: string;
      functionName: string;
      file: string;
      url: string;
      lineNumber?: number;
      columnNumber?: number;
      isSrc: boolean;
      selfUs: number;
      totalUs: number;
      samples: number;
      stacks: Map<string, { stack: string[]; selfUs: number; samples: number }>;
    }

    interface AggFile {
      file: string;
      selfUs: number;
      totalUs: number;
      functions: Map<string, { functionName: string; lineNumber?: number; selfUs: number; totalUs: number }>;
    }

    const hotspots = new Map<string, AggNode>();
    const srcFilesMap = new Map<string, AggFile>();
    const texCallersMap = new Map<string, number>();

    let activeUs = 0;
    let idleUs = 0;
    let noiseSamplesRemovedUs = 0;
    const texBreakdown = {
      totalUs: 0,
      createTextureUs: 0,
      setTextureFilterUs: 0,
      canvasTextureUs: 0,
      otherUs: 0,
    };

    for (const profile of matchedProfiles) {
      const nodes = new Map<number, CpuProfileNode>();
      const chunks = profile.chunks.slice().sort((a, b) => a.ts - b.ts || a.seq - b.seq);
      let curTs = profile.startTime ?? chunks[0]?.ts ?? t0;
      let ltPtr = 0;

      for (const chunk of chunks) {
        for (const n of chunk.nodes) nodes.set(n.id, n);
        const samples = chunk.samples;
        const deltas = chunk.deltas;
        for (let i = 0; i < samples.length; i++) {
          const dt = Math.max(0, deltas[i] ?? 0);
          curTs += dt;

          if (noiseIntervals.length > 0 && isTimestampInNoise(curTs, noiseIntervals)) {
            noiseSamplesRemovedUs += dt;
            continue;
          }

          const leaf = nodes.get(samples[i]!);
          if (!leaf) continue;
          const leafName = leaf.callFrame?.functionName || '(anonymous)';
          if (SYNTHETIC_NOISE_FRAMES.has(leafName)) {
            idleUs += dt;
            continue;
          }
          if (dt === 0) continue;

          activeUs += dt;

          // Build stack from leaf -> root, avoiding cycles
          const chain: CpuProfileNode[] = [];
          const visitedIds = new Set<number>();
          let cursor: CpuProfileNode | undefined = leaf;
          while (cursor && !visitedIds.has(cursor.id) && chain.length < 64) {
            visitedIds.add(cursor.id);
            const fn = cursor.callFrame?.functionName || '(anonymous)';
            if (fn !== '(root)') chain.push(cursor);
            cursor = cursor.parent !== undefined ? nodes.get(cursor.parent) : undefined;
          }
          if (chain.length === 0) continue;

          // Track texImage2D attribution & per-second curve
          let isTexSample = false;
          let texKind: 'create' | 'filter' | 'canvas' | 'other' = 'other';
          let texSrcCaller = '';
          const stackLabels: string[] = [];

          for (let cIdx = 0; cIdx < chain.length; cIdx++) {
            const node = chain[cIdx]!;
            const fn = node.callFrame?.functionName || '(anonymous)';
            const { file, isSrc } = normalizeSourceFile(node.callFrame?.url);
            if (cIdx < 12) {
              stackLabels.push(file === '[native]' ? fn : `${fn}@${file.split('/').pop()}`);
            }
            if (fn === 'texImage2D') isTexSample = true;
            if (isTexSample && cIdx > 0) {
              if (texKind === 'other') {
                if (fn === 'setTextureFilter') texKind = 'filter';
                else if (fn === 'createTextureFromSource') texKind = 'create';
                else if (fn === 'canvasToTexture' || fn === 'createCanvasTexture') texKind = 'canvas';
              }
              if (!texSrcCaller && isSrc) {
                texSrcCaller = `${fn}@${file}`;
              }
            }
          }

          if (isTexSample) {
            texBreakdown.totalUs += dt;
            if (texKind === 'filter') texBreakdown.setTextureFilterUs += dt;
            else if (texKind === 'create') texBreakdown.createTextureUs += dt;
            else if (texKind === 'canvas') texBreakdown.canvasTextureUs += dt;
            else texBreakdown.otherUs += dt;

            const callerLabel =
              texKind === 'filter'
                ? `setTextureFilter ← ${texSrcCaller || stackLabels.slice(0, 5).join(' ← ')}`
                : texSrcCaller || stackLabels.slice(0, 4).join(' ← ');
            texCallersMap.set(callerLabel, (texCallersMap.get(callerLabel) ?? 0) + dt);

            const sec = Math.max(0, Math.min(buckets.length - 1, Math.floor((curTs - t0) / 1_000_000)));
            buckets[sec]!.texImage2DMs += dt / 1000;
          }

          // Leaf self-time
          const leafMeta = normalizeSourceFile(leaf.callFrame?.url);

          // Attribute sample to overlapping LongTask (2-pointer O(1) amortized)
          while (ltPtr < longTaskAccs.length && longTaskAccs[ltPtr]!.end < curTs) {
            ltPtr++;
          }
          const activeLt = longTaskAccs[ltPtr];
          if (activeLt && curTs >= activeLt.start && curTs <= activeLt.end) {
            const fnLabel = leafMeta.file === '[native]' ? leafName : `${leafName} (${leafMeta.file.split('/').pop()})`;
            activeLt.fnUs.set(fnLabel, (activeLt.fnUs.get(fnLabel) ?? 0) + dt);
            const stKey = stackLabels.slice(0, 8).join(' <- ');
            const prevSt = activeLt.stackUs.get(stKey);
            if (prevSt) prevSt.us += dt;
            else if (activeLt.stackUs.size < 25) activeLt.stackUs.set(stKey, { stack: stackLabels.slice(0, 8), us: dt });

            for (const node of chain) {
              const m = normalizeSourceFile(node.callFrame?.url);
              if (m.isSrc) {
                const sFn = `${node.callFrame?.functionName || '(anonymous)'}@${m.file}`;
                activeLt.srcFnUs.set(sFn, (activeLt.srcFnUs.get(sFn) ?? 0) + dt);
                break;
              }
            }
          }
          const leafLine = leaf.callFrame?.lineNumber;
          const leafKey = `${leafName}|${leafMeta.file}|${leafLine ?? ''}`;
          let leafEntry = hotspots.get(leafKey);
          if (!leafEntry) {
            leafEntry = {
              key: leafKey,
              functionName: leafName,
              file: leafMeta.file,
              url: leaf.callFrame?.url ?? '',
              lineNumber: leafLine !== undefined ? leafLine + 1 : undefined,
              columnNumber: leaf.callFrame?.columnNumber !== undefined ? leaf.callFrame.columnNumber + 1 : undefined,
              isSrc: leafMeta.isSrc,
              selfUs: 0,
              totalUs: 0,
              samples: 0,
              stacks: new Map(),
            };
            hotspots.set(leafKey, leafEntry);
          }
          leafEntry.selfUs += dt;
          leafEntry.samples++;
          const stackKey = stackLabels.join(' <- ');
          const prevStack = leafEntry.stacks.get(stackKey);
          if (prevStack) {
            prevStack.selfUs += dt;
            prevStack.samples++;
          } else if (leafEntry.stacks.size < 40) {
            leafEntry.stacks.set(stackKey, { stack: stackLabels, selfUs: dt, samples: 1 });
          }

          // Inclusive time (deduplicated per function key and per src file per sample)
          const seenKeys = new Set<string>();
          const seenFiles = new Set<string>();
          for (let cIdx = 0; cIdx < chain.length; cIdx++) {
            const node = chain[cIdx]!;
            const fn = node.callFrame?.functionName || '(anonymous)';
            if (SYNTHETIC_NOISE_FRAMES.has(fn)) continue;
            const meta = normalizeSourceFile(node.callFrame?.url);
            const line = node.callFrame?.lineNumber;
            const k = `${fn}|${meta.file}|${line ?? ''}`;
            if (!seenKeys.has(k)) {
              seenKeys.add(k);
              let entry = hotspots.get(k);
              if (!entry) {
                entry = {
                  key: k,
                  functionName: fn,
                  file: meta.file,
                  url: node.callFrame?.url ?? '',
                  lineNumber: line !== undefined ? line + 1 : undefined,
                  columnNumber: node.callFrame?.columnNumber !== undefined ? node.callFrame.columnNumber + 1 : undefined,
                  isSrc: meta.isSrc,
                  selfUs: 0,
                  totalUs: 0,
                  samples: 0,
                  stacks: new Map(),
                };
                hotspots.set(k, entry);
              }
              entry.totalUs += dt;
            }

            if (meta.isSrc) {
              let fEntry = srcFilesMap.get(meta.file);
              if (!fEntry) {
                fEntry = { file: meta.file, selfUs: 0, totalUs: 0, functions: new Map() };
                srcFilesMap.set(meta.file, fEntry);
              }
              if (cIdx === 0) fEntry.selfUs += dt;
              if (!seenFiles.has(meta.file)) {
                seenFiles.add(meta.file);
                fEntry.totalUs += dt;
              }
              const fKey = `${fn}|${line ?? ''}`;
              let fFn = fEntry.functions.get(fKey);
              if (!fFn) {
                fFn = {
                  functionName: fn,
                  lineNumber: line !== undefined ? line + 1 : undefined,
                  selfUs: 0,
                  totalUs: 0,
                };
                fEntry.functions.set(fKey, fFn);
              }
              if (cIdx === 0) fFn.selfUs += dt;
              fFn.totalUs += dt;
            }
          }
        }
      }
    }

    const denomUs = Math.max(1, activeUs);
    const toEntry = (n: AggNode): HotspotEntry => ({
      key: n.key,
      functionName: n.functionName,
      file: n.file,
      url: n.url,
      lineNumber: n.lineNumber,
      columnNumber: n.columnNumber,
      isSrc: n.isSrc,
      selfMs: round1(n.selfUs / 1000),
      selfPct: round1((n.selfUs / denomUs) * 100),
      totalMs: round1(n.totalUs / 1000),
      totalPct: round1((n.totalUs / denomUs) * 100),
      samples: n.samples,
      topStacks: [...n.stacks.values()]
        .sort((a, b) => b.selfUs - a.selfUs)
        .slice(0, 5)
        .map(s => ({ stack: s.stack, selfMs: round1(s.selfUs / 1000), samples: s.samples })),
    });

    const allEntries = [...hotspots.values()];
    const overall = allEntries
      .slice()
      .sort((a, b) => b.selfUs - a.selfUs || b.totalUs - a.totalUs)
      .slice(0, topLimit)
      .map(toEntry);

    const srcFunctions = allEntries
      .filter(n => n.isSrc)
      .sort((a, b) => b.selfUs - a.selfUs || b.totalUs - a.totalUs)
      .slice(0, topLimit)
      .map(toEntry);

    const srcFiles: SrcFileSummary[] = [...srcFilesMap.values()]
      .sort((a, b) => b.totalUs - a.totalUs || b.selfUs - a.selfUs)
      .slice(0, topLimit)
      .map(f => ({
        file: f.file,
        selfMs: round1(f.selfUs / 1000),
        selfPct: round1((f.selfUs / denomUs) * 100),
        totalMs: round1(f.totalUs / 1000),
        totalPct: round1((f.totalUs / denomUs) * 100),
        topFunctions: [...f.functions.values()]
          .sort((a, b) => b.selfUs - a.selfUs || b.totalUs - a.totalUs)
          .slice(0, 5)
          .map(fn => ({
            functionName: fn.functionName,
            lineNumber: fn.lineNumber,
            selfMs: round1(fn.selfUs / 1000),
            totalMs: round1(fn.totalUs / 1000),
          })),
      }));

    const texDenom = Math.max(1, texBreakdown.totalUs);
    const texCallers = [...texCallersMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([caller, us]) => ({
        caller,
        ms: round1(us / 1000),
        pct: round1((us / texDenom) * 100),
      }));

    return {
      profileCount: matchedProfiles.length,
      activeUs,
      idleUs,
      noiseSamplesRemovedUs,
      overall,
      srcFunctions,
      srcFiles,
      texBreakdown,
      texCallers,
    };
  }
}

function detectConcurrentHeavyBursts(assets: HeavyAsset[]): {
  maxConcurrent: number;
  bursts: ConcurrentBurst[];
} {
  if (assets.length === 0) return { maxConcurrent: 0, bursts: [] };
  interface SweepPoint {
    t: number;
    delta: 1 | -1;
    idx: number;
  }
  const points: SweepPoint[] = [];
  for (let i = 0; i < assets.length; i++) {
    const a = assets[i]!;
    const start = a.startMs;
    const end = Math.max(start + 0.1, a.endMs);
    points.push({ t: start, delta: 1, idx: i });
    points.push({ t: end, delta: -1, idx: i });
  }
  // End (-1) before Start (+1) at equal timestamps so sequential downloads are not counted concurrent
  points.sort((a, b) => a.t - b.t || a.delta - b.delta);

  const active = new Set<number>();
  let maxConcurrent = 0;
  let burstStart: number | null = null;
  let burstPeak = 0;
  let burstAssetIdx = new Set<number>();
  const bursts: ConcurrentBurst[] = [];

  for (const pt of points) {
    if (pt.delta === 1) {
      active.add(pt.idx);
      if (active.size > maxConcurrent) maxConcurrent = active.size;
      if (active.size >= 2) {
        if (burstStart === null) {
          burstStart = pt.t;
          burstPeak = active.size;
          burstAssetIdx = new Set(active);
        } else {
          if (active.size > burstPeak) burstPeak = active.size;
          for (const id of active) burstAssetIdx.add(id);
        }
      }
    } else {
      active.delete(pt.idx);
      if (burstStart !== null && active.size < 2) {
        const list = [...burstAssetIdx].map(i => assets[i]!);
        bursts.push({
          startMs: round1(burstStart),
          endMs: round1(pt.t),
          sec: Math.floor(burstStart / 1000),
          concurrency: burstPeak,
          totalBytes: list.reduce((s, a) => s + a.sizeBytes, 0),
          assets: list.map(a => ({
            shortName: a.shortName,
            kb: Math.round(a.sizeBytes / 1024),
            startMs: a.startMs,
            endMs: a.endMs,
          })),
        });
        burstStart = null;
        burstPeak = 0;
        burstAssetIdx = new Set();
      }
    }
  }

  return { maxConcurrent, bursts };
}

function computeWorstWindow(buckets: SecondBucket[]): DiagnosticsReport['worstWindow'] {
  const full = buckets.filter(b => b.bucketMs >= 500);
  if (full.length === 0) return null;
  const winSize = Math.min(4, full.length);
  let bestStart = full[0]!.sec;
  let lowestAvgFps = Infinity;
  let worstScore = -1;
  let bestSummary: DiagnosticsReport['worstWindow'] = null;

  for (let i = 0; i <= full.length - winSize; i++) {
    const slice = full.slice(i, i + winSize);
    const avgFps = round1(slice.reduce((s, b) => s + b.effectiveFps, 0) / slice.length);
    const maxTaskMs = Math.max(...slice.map(b => b.maxTaskMs));
    const longTasks = slice.reduce((s, b) => s + b.longTasks, 0);
    const score = (60 - Math.min(60, avgFps)) * 10 + maxTaskMs / 5 + longTasks * 8;
    if (score > worstScore || (score === worstScore && avgFps < lowestAvgFps)) {
      worstScore = score;
      lowestAvgFps = avgFps;
      bestStart = slice[0]!.sec;
      bestSummary = {
        startSec: bestStart,
        endSec: slice[slice.length - 1]!.sec,
        avgFps,
        maxTaskMs: round1(maxTaskMs),
        longTasks,
      };
    }
  }
  return bestSummary;
}

export async function analyzeTraceStream(
  stream: AsyncIterable<Buffer | string>,
  options: AnalyzeOptions = {},
): Promise<TraceReport> {
  const acc = new TraceAccumulator({ captureScreenshots: Boolean(options.onScreenshot) });
  await parseTraceStream(stream, {
    onMetadata: meta => acc.onMetadata(meta),
    onEvent: ev => acc.onEvent(ev),
    onProgress: options.onProgress,
  });
  return acc.finalize(options);
}

export async function analyzeTraceFile(
  filePath: string,
  options: AnalyzeOptions = {},
): Promise<TraceReport> {
  const acc = new TraceAccumulator({ captureScreenshots: Boolean(options.onScreenshot) });
  const { fileSizeBytes } = await parseTraceFile(filePath, {
    onMetadata: meta => acc.onMetadata(meta),
    onEvent: ev => acc.onEvent(ev),
    onProgress: options.onProgress,
  });
  return acc.finalize({
    ...options,
    fileName: options.fileName ?? filePath.split(/[/\\]/).pop() ?? filePath,
    fileSizeBytes: options.fileSizeBytes ?? fileSizeBytes,
  });
}

export function analyzeTraceString(
  jsonText: string,
  options: AnalyzeOptions = {},
): TraceReport {
  const acc = new TraceAccumulator({ captureScreenshots: Boolean(options.onScreenshot) });
  const parser = new TraceJsonStreamParser({
    onMetadata: meta => acc.onMetadata(meta),
    onEvent: ev => acc.onEvent(ev),
  });
  parser.push(jsonText);
  parser.finish();
  return acc.finalize({
    ...options,
    fileSizeBytes: options.fileSizeBytes ?? Buffer.byteLength(jsonText, 'utf8'),
  });
}

export function analyzeTraceEvents(
  events: RawTraceEvent[],
  metadata: RawTraceMetadata = {},
  options: AnalyzeOptions = {},
): TraceReport {
  const acc = new TraceAccumulator({ captureScreenshots: Boolean(options.onScreenshot) });
  acc.onMetadata(metadata);
  for (const ev of events) acc.onEvent(ev);
  return acc.finalize(options);
}

export async function isTraceFileReadable(filePath: string): Promise<boolean> {
  try {
    const stat = await fs.promises.stat(filePath);
    return stat.isFile();
  } catch {
    return false;
  }
}
