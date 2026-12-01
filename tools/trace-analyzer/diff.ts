import type {
  DiagnosticDiff,
  DiffReport,
  HotspotDiffEntry,
  MetricDelta,
  TimelineDiffBucket,
  TraceReport,
} from './types.js';

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function makeDelta(
  key: string,
  label: string,
  unit: string,
  before: number,
  after: number,
  direction: MetricDelta['direction'],
  deadband = 0.05,
): MetricDelta {
  const delta = round1(after - before);
  const pctChange = before === 0 ? (after === 0 ? 0 : null) : round1(((after - before) / Math.abs(before)) * 100);
  let verdict: MetricDelta['verdict'] = 'unchanged';
  if (direction !== 'neutral' && Math.abs(delta) > deadband) {
    const isHigher = delta > 0;
    if (direction === 'higher-better') verdict = isHigher ? 'improved' : 'regressed';
    else verdict = isHigher ? 'regressed' : 'improved';
  }
  return { key, label, unit, before: round1(before), after: round1(after), delta, pctChange, direction, verdict };
}

function severityRank(s: 'ok' | 'warn' | 'critical'): number {
  return s === 'ok' ? 0 : s === 'warn' ? 1 : 2;
}

function diagnosticStatus(
  beforeSeverity: 'ok' | 'warn' | 'critical',
  afterSeverity: 'ok' | 'warn' | 'critical',
  beforeMetric: number,
  afterMetric: number,
): DiagnosticDiff['status'] {
  if (beforeSeverity === 'ok' && afterSeverity === 'ok') return 'clean';
  if (beforeSeverity !== 'ok' && afterSeverity === 'ok') return 'resolved';
  const bRank = severityRank(beforeSeverity);
  const aRank = severityRank(afterSeverity);
  if (aRank < bRank) return 'improved';
  if (aRank > bRank) return 'regressed';
  if (afterMetric < beforeMetric * 0.85) return 'improved';
  if (afterMetric > beforeMetric * 1.15) return 'regressed';
  return 'unchanged';
}

export function compareTraces(before: TraceReport, after: TraceReport): DiffReport {
  const metrics: MetricDelta[] = [
    makeDelta('avgFps', 'FPS trung bình (RAF/s)', 'FPS', before.summary.avgFps, after.summary.avgFps, 'higher-better', 0.5),
    makeDelta('minFps', 'FPS thấp nhất', 'FPS', before.summary.minFps, after.summary.minFps, 'higher-better', 0.5),
    makeDelta('p50Fps', 'FPS trung vị (P50)', 'FPS', before.summary.p50Fps, after.summary.p50Fps, 'higher-better', 0.5),
    makeDelta('mainBusyMs', 'Main Thread bận', 'ms', before.summary.mainBusyMs, after.summary.mainBusyMs, 'lower-better', 5),
    makeDelta('mainBusyPct', 'Tỷ lệ Main Thread bận', '%', before.summary.mainBusyPct, after.summary.mainBusyPct, 'lower-better', 0.5),
    makeDelta('maxTaskMs', 'MaxTask dài nhất', 'ms', before.summary.maxTaskMs, after.summary.maxTaskMs, 'lower-better', 1),
    makeDelta('longTasks', 'Số Long Tasks (≥ 50 ms)', 'tasks', before.summary.longTasks, after.summary.longTasks, 'lower-better', 0),
    makeDelta('gpuBusyMs', 'GPU Thread bận', 'ms', before.summary.gpuBusyMs, after.summary.gpuBusyMs, 'lower-better', 5),
    makeDelta('gcMs', 'GC trên Main Thread', 'ms', before.summary.gcMs, after.summary.gcMs, 'lower-better', 1),
    makeDelta(
      'decodeMainMs',
      'Decode Image đồng bộ (Main)',
      'ms',
      before.diagnostics.syncImageDecode.mainTotalMs,
      after.diagnostics.syncImageDecode.mainTotalMs,
      'lower-better',
      1,
    ),
    makeDelta(
      'decodeMainCount',
      'Số lần Decode Image (Main)',
      'lần',
      before.diagnostics.syncImageDecode.mainCount,
      after.diagnostics.syncImageDecode.mainCount,
      'lower-better',
      0,
    ),
    makeDelta(
      'texImage2DMs',
      'texImage2D tổng thời gian',
      'ms',
      before.diagnostics.duplicateTexImage2D.texImage2DTotalMs,
      after.diagnostics.duplicateTexImage2D.texImage2DTotalMs,
      'lower-better',
      2,
    ),
    makeDelta(
      'setTextureFilterMs',
      'texImage2D lặp từ setTextureFilter',
      'ms',
      before.diagnostics.duplicateTexImage2D.setTextureFilterMs,
      after.diagnostics.duplicateTexImage2D.setTextureFilterMs,
      'lower-better',
      2,
    ),
    makeDelta(
      'heavyConcurrent',
      'Asset > 500 KB tải đồng thời tối đa',
      'file',
      before.diagnostics.concurrentHeavyAssets.maxConcurrent,
      after.diagnostics.concurrentHeavyAssets.maxConcurrent,
      'lower-better',
      0,
    ),
    makeDelta('netDone', 'Request mạng hoàn tất', 'req', before.summary.netDone, after.summary.netDone, 'neutral'),
  ];

  const diagnostics: DiagnosticDiff[] = [
    {
      id: 'syncImageDecode',
      label: 'Decode Image đồng bộ trên Main Thread',
      beforeSeverity: before.diagnostics.syncImageDecode.severity,
      afterSeverity: after.diagnostics.syncImageDecode.severity,
      beforeSummary: before.diagnostics.syncImageDecode.summary,
      afterSummary: after.diagnostics.syncImageDecode.summary,
      status: diagnosticStatus(
        before.diagnostics.syncImageDecode.severity,
        after.diagnostics.syncImageDecode.severity,
        before.diagnostics.syncImageDecode.mainTotalMs,
        after.diagnostics.syncImageDecode.mainTotalMs,
      ),
    },
    {
      id: 'duplicateTexImage2D',
      label: 'Cặp texImage2D lặp đôi / setTextureFilter',
      beforeSeverity: before.diagnostics.duplicateTexImage2D.severity,
      afterSeverity: after.diagnostics.duplicateTexImage2D.severity,
      beforeSummary: before.diagnostics.duplicateTexImage2D.summary,
      afterSummary: after.diagnostics.duplicateTexImage2D.summary,
      status: diagnosticStatus(
        before.diagnostics.duplicateTexImage2D.severity,
        after.diagnostics.duplicateTexImage2D.severity,
        before.diagnostics.duplicateTexImage2D.setTextureFilterMs + before.diagnostics.duplicateTexImage2D.pairedDecodeTotalMs,
        after.diagnostics.duplicateTexImage2D.setTextureFilterMs + after.diagnostics.duplicateTexImage2D.pairedDecodeTotalMs,
      ),
    },
    {
      id: 'concurrentHeavyAssets',
      label: 'Asset nặng (> 500 KB) tải về cùng lúc',
      beforeSeverity: before.diagnostics.concurrentHeavyAssets.severity,
      afterSeverity: after.diagnostics.concurrentHeavyAssets.severity,
      beforeSummary: before.diagnostics.concurrentHeavyAssets.summary,
      afterSummary: after.diagnostics.concurrentHeavyAssets.summary,
      status: diagnosticStatus(
        before.diagnostics.concurrentHeavyAssets.severity,
        after.diagnostics.concurrentHeavyAssets.severity,
        before.diagnostics.concurrentHeavyAssets.maxConcurrent,
        after.diagnostics.concurrentHeavyAssets.maxConcurrent,
      ),
    },
  ];

  const maxSecs = Math.max(before.timeline.length, after.timeline.length);
  const timeline: TimelineDiffBucket[] = [];
  for (let sec = 0; sec < maxSecs; sec++) {
    const b = before.timeline[sec];
    const a = after.timeline[sec];
    timeline.push({
      sec,
      before: b,
      after: a,
      fpsDelta: round1((a?.fps ?? 0) - (b?.fps ?? 0)),
      mainBusyDeltaMs: round1((a?.mainBusyMs ?? 0) - (b?.mainBusyMs ?? 0)),
      maxTaskDeltaMs: round1((a?.maxTaskMs ?? 0) - (b?.maxTaskMs ?? 0)),
      longTasksDelta: (a?.longTasks ?? 0) - (b?.longTasks ?? 0),
      gpuBusyDeltaMs: round1((a?.gpuBusyMs ?? 0) - (b?.gpuBusyMs ?? 0)),
    });
  }

  // Merge hotspots by normalized function+file (strip lineNumber variation across builds)
  const merged = new Map<string, HotspotDiffEntry>();
  const normKey = (fn: string, file: string) => `${fn}|${file}`;

  for (const h of before.hotspots.overall) {
    const k = normKey(h.functionName, h.file);
    const cur = merged.get(k);
    if (cur) {
      cur.beforeSelfMs = round1(cur.beforeSelfMs + h.selfMs);
      cur.beforeTotalMs = round1(cur.beforeTotalMs + h.totalMs);
    } else {
      merged.set(k, {
        key: k,
        functionName: h.functionName,
        file: h.file,
        isSrc: h.isSrc,
        beforeSelfMs: h.selfMs,
        afterSelfMs: 0,
        deltaSelfMs: 0,
        beforeTotalMs: h.totalMs,
        afterTotalMs: 0,
        deltaTotalMs: 0,
        pctChange: null,
      });
    }
  }
  for (const h of after.hotspots.overall) {
    const k = normKey(h.functionName, h.file);
    const cur = merged.get(k);
    if (cur) {
      cur.afterSelfMs = round1(cur.afterSelfMs + h.selfMs);
      cur.afterTotalMs = round1(cur.afterTotalMs + h.totalMs);
    } else {
      merged.set(k, {
        key: k,
        functionName: h.functionName,
        file: h.file,
        isSrc: h.isSrc,
        beforeSelfMs: 0,
        afterSelfMs: h.selfMs,
        deltaSelfMs: 0,
        beforeTotalMs: 0,
        afterTotalMs: h.totalMs,
        deltaTotalMs: 0,
        pctChange: null,
      });
    }
  }

  const hotspots = [...merged.values()]
    .map(item => {
      const deltaSelfMs = round1(item.afterSelfMs - item.beforeSelfMs);
      const deltaTotalMs = round1(item.afterTotalMs - item.beforeTotalMs);
      const pctChange =
        item.beforeSelfMs === 0
          ? item.afterSelfMs === 0
            ? 0
            : null
          : round1((deltaSelfMs / item.beforeSelfMs) * 100);
      return { ...item, deltaSelfMs, deltaTotalMs, pctChange };
    })
    .sort((a, b) => Math.abs(b.deltaSelfMs) - Math.abs(a.deltaSelfMs) || Math.max(b.beforeSelfMs, b.afterSelfMs) - Math.max(a.beforeSelfMs, a.afterSelfMs))
    .slice(0, 30);

  return {
    version: 1,
    comparedAt: new Date().toISOString(),
    before: before.summary,
    after: after.summary,
    metrics,
    diagnostics,
    timeline,
    hotspots,
  };
}
