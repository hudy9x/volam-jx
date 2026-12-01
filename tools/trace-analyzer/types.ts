export interface RawTraceMetadata {
  source?: string;
  startTime?: string;
  dataOrigin?: string;
  hostDPR?: number;
  modifications?: {
    initialBreadcrumb?: {
      window?: {
        min?: number;
        max?: number;
        range?: number;
      };
    };
  };
}

export interface CpuCallFrame {
  functionName?: string;
  scriptId?: number | string;
  url?: string;
  lineNumber?: number;
  columnNumber?: number;
  codeType?: string;
}

export interface CpuProfileNode {
  id: number;
  parent?: number;
  callFrame?: CpuCallFrame;
}

export interface RawTraceEvent {
  ph?: string;
  name?: string;
  cat?: string;
  pid?: number;
  tid?: number;
  ts?: number;
  dur?: number;
  id?: string | number;
  args?: Record<string, unknown>;
}

export interface AnalyzeOptions {
  /** Label / filename shown in reports. */
  fileName?: string;
  /** File byte size if known. */
  fileSizeBytes?: number;
  /** Number of top hotspots to keep in overall / src lists. Default: 25. */
  topHotspots?: number;
  /** Byte threshold for heavy asset detection. Default: 500 * 1024 (512000). */
  heavyAssetBytes?: number;
  /** Duration threshold (ms) for Long Task detection. Default: 50. */
  longTaskMs?: number;
  /** Whether to exclude CpuProfiler::StartProfiling startup noise. Default: true. */
  filterProfilerNoise?: boolean;
  /** Optional progress callback (bytesRead). */
  onProgress?: (bytesRead: number) => void;
  /** Optional callback receiving sorted Screenshot base64 frames (only retained when provided). */
  onScreenshot?: (index: number, tsUs: number, base64: string) => void;
}

export interface FilmstripFrameMeta {
  index: number;
  tsMs: number;
  sec: number;
}

export interface LongTaskDetail {
  index: number;
  sec: number;
  startMs: number;
  endMs: number;
  durMs: number;
  decodeCount: number;
  decodeMs: number;
  topFunction?: string;
  topSrcFunction?: string;
  topStack?: string[];
}

export interface TraceMetadata {
  source?: string;
  startTime?: string;
  hostDPR?: number;
  windowMinUs?: number;
  windowMaxUs?: number;
}

export interface SecondBucket {
  /** 0-based second index from trace start. */
  sec: number;
  /** Actual tracked duration of this bucket in ms (1000 except possibly trailing partial second). */
  bucketMs: number;
  /** Rendered animation frames (RAF/s). */
  fps: number;
  /** Normalized FPS extrapolated if trailing second is partial (< 1000ms), else same as fps. */
  effectiveFps: number;
  /** Main thread busy duration clipped to this second (ms). */
  mainBusyMs: number;
  /** Longest top-level RunTask starting in this second (ms). */
  maxTaskMs: number;
  /** Count of top-level RunTasks >= longTaskMs starting in this second. */
  longTasks: number;
  /** GPU thread (CrGpuMain) GPUTask busy duration clipped to this second (ms). */
  gpuBusyMs: number;
  /** GC duration on main thread clipped to this second (ms). */
  gcMs: number;
  /** Network requests sent in this second. */
  netSent: number;
  /** Network requests finished in this second. */
  netDone: number;
  /** Total encoded bytes finished in this second. */
  netBytes: number;
  /** Sync Decode Image events on main thread starting in this second. */
  decodeMainCount: number;
  /** Sync Decode Image duration on main thread clipped to this second (ms). */
  decodeMainMs: number;
  /** CPU profile time spent in texImage2D during this second (ms). */
  texImage2DMs: number;
}

export interface HotspotCallStack {
  stack: string[];
  selfMs: number;
  samples: number;
}

export interface HotspotEntry {
  key: string;
  functionName: string;
  file: string;
  url: string;
  lineNumber?: number;
  columnNumber?: number;
  isSrc: boolean;
  selfMs: number;
  selfPct: number;
  totalMs: number;
  totalPct: number;
  samples: number;
  topStacks: HotspotCallStack[];
}

export interface SrcFileSummary {
  file: string;
  selfMs: number;
  selfPct: number;
  totalMs: number;
  totalPct: number;
  topFunctions: {
    functionName: string;
    lineNumber?: number;
    selfMs: number;
    totalMs: number;
  }[];
}

export interface SyncImageDecodeDiagnostic {
  detected: boolean;
  severity: 'ok' | 'warn' | 'critical';
  mainCount: number;
  mainTotalMs: number;
  mainMaxMs: number;
  workerCount: number;
  workerTotalMs: number;
  summary: string;
  samples: {
    sec: number;
    tsMs: number;
    durMs: number;
    imageType: string;
  }[];
}

export interface PairedDecodeSample {
  sec: number;
  firstTsMs: number;
  firstDurMs: number;
  secondDurMs: number;
  gapMs: number;
}

export interface DuplicateTexImage2DDiagnostic {
  detected: boolean;
  severity: 'ok' | 'warn' | 'critical';
  texImage2DTotalMs: number;
  createTextureMs: number;
  setTextureFilterMs: number;
  canvasTextureMs: number;
  otherTexImage2DMs: number;
  pairedDecodeCount: number;
  pairedDecodeTotalMs: number;
  summary: string;
  pairedSamples: PairedDecodeSample[];
  texCallers: {
    caller: string;
    ms: number;
    pct: number;
  }[];
}

export interface HeavyAsset {
  url: string;
  shortName: string;
  resourceType: string;
  mimeType: string;
  encodedBytes: number;
  decodedBytes: number;
  sizeBytes: number;
  startMs: number;
  endMs: number;
  durationMs: number;
  startSec: number;
  endSec: number;
}

export interface ConcurrentBurst {
  startMs: number;
  endMs: number;
  sec: number;
  concurrency: number;
  totalBytes: number;
  assets: {
    shortName: string;
    kb: number;
    startMs: number;
    endMs: number;
  }[];
}

export interface ConcurrentHeavyAssetsDiagnostic {
  detected: boolean;
  severity: 'ok' | 'warn' | 'critical';
  thresholdBytes: number;
  count: number;
  totalBytes: number;
  maxConcurrent: number;
  bursts: ConcurrentBurst[];
  assets: HeavyAsset[];
  summary: string;
}

export interface DiagnosticsReport {
  syncImageDecode: SyncImageDecodeDiagnostic;
  duplicateTexImage2D: DuplicateTexImage2DDiagnostic;
  concurrentHeavyAssets: ConcurrentHeavyAssetsDiagnostic;
  profilerNoiseRemovedMs: number;
  worstWindow: {
    startSec: number;
    endSec: number;
    avgFps: number;
    maxTaskMs: number;
    longTasks: number;
  } | null;
}

export interface TraceSummary {
  fileName: string;
  fileSizeBytes?: number;
  durationSec: number;
  durationMs: number;
  avgFps: number;
  minFps: number;
  p50Fps: number;
  mainBusyMs: number;
  mainBusyPct: number;
  maxTaskMs: number;
  longTasks: number;
  longTaskThresholdMs: number;
  gpuBusyMs: number;
  gpuBusyPct: number;
  gcMs: number;
  netSent: number;
  netDone: number;
  netBytes: number;
  cpuProfileActiveMs: number;
  cpuProfileIdleMs: number;
  cpuProfileTotalMs: number;
  threads: {
    mainPid: number;
    mainTid: number;
    gpuPid?: number;
    gpuTid?: number;
    profileCount: number;
    totalEvents: number;
  };
}

export interface TraceReport {
  version: 1;
  analyzedAt: string;
  metadata: TraceMetadata;
  summary: TraceSummary;
  timeline: SecondBucket[];
  filmstrip: {
    count: number;
    frames: FilmstripFrameMeta[];
  };
  longTasks: LongTaskDetail[];
  hotspots: {
    overall: HotspotEntry[];
    srcFunctions: HotspotEntry[];
    srcFiles: SrcFileSummary[];
  };
  diagnostics: DiagnosticsReport;
}

export interface MetricDelta {
  key: string;
  label: string;
  unit: string;
  before: number;
  after: number;
  delta: number;
  pctChange: number | null;
  direction: 'higher-better' | 'lower-better' | 'neutral';
  verdict: 'improved' | 'regressed' | 'unchanged';
}

export interface DiagnosticDiff {
  id: 'syncImageDecode' | 'duplicateTexImage2D' | 'concurrentHeavyAssets';
  label: string;
  beforeSeverity: 'ok' | 'warn' | 'critical';
  afterSeverity: 'ok' | 'warn' | 'critical';
  beforeSummary: string;
  afterSummary: string;
  status: 'resolved' | 'improved' | 'unchanged' | 'regressed' | 'clean';
}

export interface TimelineDiffBucket {
  sec: number;
  before?: SecondBucket;
  after?: SecondBucket;
  fpsDelta: number;
  mainBusyDeltaMs: number;
  maxTaskDeltaMs: number;
  longTasksDelta: number;
  gpuBusyDeltaMs: number;
}

export interface HotspotDiffEntry {
  key: string;
  functionName: string;
  file: string;
  isSrc: boolean;
  beforeSelfMs: number;
  afterSelfMs: number;
  deltaSelfMs: number;
  beforeTotalMs: number;
  afterTotalMs: number;
  deltaTotalMs: number;
  pctChange: number | null;
}

export interface DiffReport {
  version: 1;
  comparedAt: string;
  before: TraceSummary;
  after: TraceSummary;
  metrics: MetricDelta[];
  diagnostics: DiagnosticDiff[];
  timeline: TimelineDiffBucket[];
  hotspots: HotspotDiffEntry[];
}
