import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  analyzeTraceEvents,
  analyzeTraceStream,
  analyzeTraceString,
} from '../tools/trace-analyzer/analyzer.js';
import { compareTraces } from '../tools/trace-analyzer/diff.js';
import {
  formatMarkdownDiff,
  formatMarkdownReport,
  formatTextDiff,
  formatTextReport,
} from '../tools/trace-analyzer/format.js';
import { listLocalTraces, resolveLocalTracePath } from '../tools/trace-analyzer/LocalTraces.js';
import { parseTraceStream } from '../tools/trace-analyzer/streamParser.js';
import type { RawTraceEvent } from '../tools/trace-analyzer/types.js';

async function* chunkBuffer(buf: Buffer, size: number): AsyncGenerator<Buffer> {
  for (let i = 0; i < buf.length; i += size) {
    yield buf.subarray(i, i + size);
  }
}

test('streamParser: parses 7-byte chunks with UTF-8, escapes, reversed key order, and bare arrays', async () => {
  const payload = {
    extraHugeNumber: 123456,
    extraNested: { arr: [1, 2, { s: 'bỏ qua \\"escape\\"' }], flag: true },
    traceEvents: [
      { ph: 'M', name: 'thread_name', pid: 10, tid: 1, args: { name: 'CrRendererMain' } },
      { ph: 'X', name: 'RunTask', pid: 10, tid: 1, ts: 1_000_000, dur: 12_000, args: { note: 'Tiếng Việt "UTF-8"' } },
    ],
    metadata: {
      source: 'DevTools',
      modifications: { initialBreadcrumb: { window: { min: 1_000_000, max: 2_000_000 } } },
    },
  };
  const buf = Buffer.from(JSON.stringify(payload), 'utf8');
  const events: RawTraceEvent[] = [];
  let metaSource = '';

  const count = await parseTraceStream(chunkBuffer(buf, 7), {
    onMetadata: m => {
      metaSource = m.source ?? '';
    },
    onEvent: e => events.push(e),
  });

  assert.equal(count, 2);
  assert.equal(events.length, 2);
  assert.equal(metaSource, 'DevTools');
  assert.equal((events[1]!.args as { note: string }).note, 'Tiếng Việt "UTF-8"');

  // Bare array format
  const bareBuf = Buffer.from(JSON.stringify(payload.traceEvents), 'utf8');
  const bareEvents: RawTraceEvent[] = [];
  await parseTraceStream(chunkBuffer(bareBuf, 5), { onEvent: e => bareEvents.push(e) });
  assert.equal(bareEvents.length, 2);

  // Truncated JSON must throw
  await assert.rejects(
    () => parseTraceStream(chunkBuffer(Buffer.from('{"traceEvents":[{"a":1}', 'utf8'), 4), { onEvent: () => {} }),
    /không hợp lệ|cắt ngang/i,
  );
});

test('analyzer: timeline clipping across second boundary, FPS, GPU, GC dedup, and StartProfiling noise removal', () => {
  const t0 = 10_000_000; // 10s in us
  const events: RawTraceEvent[] = [
    { ph: 'M', name: 'thread_name', pid: 1, tid: 101, args: { name: 'CrRendererMain' } },
    { ph: 'M', name: 'thread_name', pid: 2, tid: 201, args: { name: 'CrGpuMain' } },

    // Profiler startup noise at 0s (~340ms) should be filtered out
    { ph: 'X', name: 'RunTask', pid: 1, tid: 101, ts: t0 + 10_000, dur: 345_000 },
    { ph: 'X', name: 'CpuProfiler::StartProfiling', pid: 1, tid: 101, ts: t0 + 11_000, dur: 340_000 },

    // Real RunTask spanning 0.9s -> 1.3s (400ms total: 100ms in sec 0, 300ms in sec 1)
    { ph: 'X', name: 'RunTask', pid: 1, tid: 101, ts: t0 + 900_000, dur: 400_000 },
    // Nested RunTask inside above should NOT double-count
    { ph: 'X', name: 'RunTask', pid: 1, tid: 101, ts: t0 + 950_000, dur: 50_000 },

    // Regular short RunTask in sec 1 (20ms)
    { ph: 'X', name: 'RunTask', pid: 1, tid: 101, ts: t0 + 1_500_000, dur: 20_000 },

    // RAF FPS: 60 in sec 0, 20 in sec 1
    ...Array.from({ length: 60 }, (_, i) => ({
      ph: 'X',
      name: 'FireAnimationFrame',
      pid: 1,
      tid: 101,
      ts: t0 + i * 16_000,
      dur: 1_000,
    })),
    ...Array.from({ length: 20 }, (_, i) => ({
      ph: 'X',
      name: 'FireAnimationFrame',
      pid: 1,
      tid: 101,
      ts: t0 + 1_000_000 + i * 45_000,
      dur: 1_000,
    })),

    // GPU tasks in sec 1
    { ph: 'X', name: 'GPUTask', pid: 2, tid: 201, ts: t0 + 1_100_000, dur: 150_000 },
    // Overlapping GC in sec 1 (10ms + 5ms overlapping => merged 12ms)
    { ph: 'X', name: 'MajorGC', pid: 1, tid: 101, ts: t0 + 1_200_000, dur: 10_000 },
    { ph: 'X', name: 'V8.GCIncrementalMarking', pid: 1, tid: 101, ts: t0 + 1_205_000, dur: 7_000 },

    // Network events
    { ph: 'I', name: 'ResourceSendRequest', pid: 1, tid: 101, ts: t0 + 100_000, args: { data: { requestId: 'r1', url: 'http://localhost:5173/a.webp' } } },
    { ph: 'I', name: 'ResourceFinish', pid: 1, tid: 101, ts: t0 + 1_150_000, args: { data: { requestId: 'r1', encodedDataLength: 2048, decodedBodyLength: 2048 } } },
  ];

  const report = analyzeTraceEvents(events, {
    modifications: { initialBreadcrumb: { window: { min: t0, max: t0 + 2_000_000 } } },
  });

  assert.equal(report.timeline.length, 2);
  assert.equal(report.diagnostics.profilerNoiseRemovedMs, 345);

  const s0 = report.timeline[0]!;
  const s1 = report.timeline[1]!;
  assert.equal(s0.fps, 60);
  assert.equal(s0.mainBusyMs, 100);
  assert.equal(s0.maxTaskMs, 400);
  assert.equal(s0.longTasks, 1);
  assert.equal(s0.netSent, 1);
  assert.equal(s0.netDone, 0);

  assert.equal(s1.fps, 20);
  assert.equal(s1.mainBusyMs, 320); // 300ms spillover + 20ms
  assert.equal(s1.maxTaskMs, 20);
  assert.equal(s1.longTasks, 0);
  assert.equal(s1.gpuBusyMs, 150);
  assert.equal(s1.gcMs, 12);
  assert.equal(s1.netSent, 0);
  assert.equal(s1.netDone, 1);
});

test('analyzer: stitches Profile + ProfileChunk across v8:ProfEvntProc tid, removes StartProfiling CPU samples, detects 3 game issues', () => {
  const t0 = 5_000_000;
  const events: RawTraceEvent[] = [
    { ph: 'M', name: 'thread_name', pid: 32, tid: 100, args: { name: 'CrRendererMain' } },
    { ph: 'M', name: 'thread_name', pid: 32, tid: 999, args: { name: 'v8:ProfEvntProc' } },
    { ph: 'M', name: 'thread_name', pid: 32, tid: 300, args: { name: 'ThreadPoolForegroundWorker' } },

    { ph: 'X', name: 'CpuProfiler::StartProfiling', pid: 32, tid: 100, ts: t0, dur: 300_000 },
    { ph: 'X', name: 'RunTask', pid: 32, tid: 100, ts: t0 + 400_000, dur: 120_000 },

    // Profile on CrRendererMain (tid 100), ProfileChunk on v8:ProfEvntProc (tid 999) matched by pid+id
    { ph: 'P', name: 'Profile', pid: 32, tid: 100, id: '0x1', ts: t0, args: { data: { startTime: t0 } } },
    {
      ph: 'P',
      name: 'ProfileChunk',
      pid: 32,
      tid: 999,
      id: '0x1',
      ts: t0 + 500_000,
      args: {
        data: {
          cpuProfile: {
            nodes: [
              { id: 1, callFrame: { functionName: '(root)', scriptId: 0 } },
              { id: 2, parent: 1, callFrame: { functionName: 'ws.onmessage', url: 'http://localhost:5173/node_modules/.vite/deps/colyseus.js', lineNumber: 10 } },
              { id: 3, parent: 1, callFrame: { functionName: 'update', url: 'http://localhost:5173/src/game/WorldScene.ts?t=123', lineNumber: 752 } },
              { id: 4, parent: 3, callFrame: { functionName: 'drain', url: 'http://localhost:5173/src/game/textureQueue.ts?t=123', lineNumber: 40 } },
              { id: 5, parent: 4, callFrame: { functionName: 'createTextureFromSource', url: 'http://localhost:5173/node_modules/.vite/deps/phaser.js', lineNumber: 100 } },
              { id: 6, parent: 5, callFrame: { functionName: 'texImage2D', codeType: 'JS', scriptId: 0 } },
              { id: 7, parent: 4, callFrame: { functionName: 'setTextureFilter', url: 'http://localhost:5173/node_modules/.vite/deps/phaser.js', lineNumber: 200 } },
              { id: 8, parent: 7, callFrame: { functionName: 'texImage2D', codeType: 'JS', scriptId: 0 } },
            ],
            // Sample 0 inside StartProfiling noise (300ms); Sample 1 & 2 real (60ms create + 220ms setTextureFilter)
            samples: [2, 6, 8],
          },
          timeDeltas: [300_000, 160_000, 220_000],
        },
      },
    },

    // Issue 1 & 2: Sync Decode Image on CrRendererMain with paired back-to-back events
    ...Array.from({ length: 6 }, (_, i) => [
      { ph: 'X', name: 'Decode Image', pid: 32, tid: 100, ts: t0 + 400_000 + i * 30_000, dur: 12_000, args: { imageType: 'webp' } },
      { ph: 'X', name: 'Decode Image', pid: 32, tid: 100, ts: t0 + 412_500 + i * 30_000, dur: 11_800, args: { imageType: 'webp' } },
    ]).flat(),

    // Issue 3: 2 concurrent heavy assets > 500 KB
    { ph: 'I', name: 'ResourceSendRequest', pid: 32, tid: 100, ts: t0 + 400_000, args: { data: { requestId: 'h1', url: 'http://localhost:5173/assets/char/m638_fly.webp', resourceType: 'Image' } } },
    { ph: 'I', name: 'ResourceSendRequest', pid: 32, tid: 100, ts: t0 + 420_000, args: { data: { requestId: 'h2', url: 'http://localhost:5173/assets/char/m642_fly.webp', resourceType: 'Image' } } },
    { ph: 'I', name: 'ResourceFinish', pid: 32, tid: 100, ts: t0 + 500_000, args: { data: { requestId: 'h1', encodedDataLength: 900_000, decodedBodyLength: 900_000 } } },
    { ph: 'I', name: 'ResourceFinish', pid: 32, tid: 100, ts: t0 + 510_000, args: { data: { requestId: 'h2', encodedDataLength: 800_000, decodedBodyLength: 800_000 } } },
  ];

  const report = analyzeTraceEvents(events, {
    modifications: { initialBreadcrumb: { window: { min: t0, max: t0 + 1_000_000 } } },
  });

  // Noise sample (300ms ws.onmessage) must be excluded!
  assert.equal(report.hotspots.overall.some(h => h.functionName === 'ws.onmessage'), false);
  assert.equal(report.summary.cpuProfileActiveMs, 380); // 160 + 220

  // Src hotspots normalized cleanly
  const drainSrc = report.hotspots.srcFunctions.find(h => h.functionName === 'drain');
  assert.ok(drainSrc);
  assert.equal(drainSrc.file, 'src/game/textureQueue.ts');
  assert.equal(drainSrc.totalMs, 380);

  // Diagnostics: 1. Sync Decode Image
  assert.equal(report.diagnostics.syncImageDecode.detected, true);
  assert.equal(report.diagnostics.syncImageDecode.mainCount, 12);

  // Diagnostics: 2. Duplicate texImage2D (setTextureFilter + paired decodes)
  assert.equal(report.diagnostics.duplicateTexImage2D.detected, true);
  assert.equal(report.diagnostics.duplicateTexImage2D.createTextureMs, 160);
  assert.equal(report.diagnostics.duplicateTexImage2D.setTextureFilterMs, 220);
  assert.equal(report.diagnostics.duplicateTexImage2D.pairedDecodeCount, 6);

  // Diagnostics: 3. Concurrent heavy assets (> 500 KB)
  assert.equal(report.diagnostics.concurrentHeavyAssets.detected, true);
  assert.equal(report.diagnostics.concurrentHeavyAssets.count, 2);
  assert.equal(report.diagnostics.concurrentHeavyAssets.maxConcurrent, 2);
  assert.equal(report.diagnostics.concurrentHeavyAssets.bursts.length, 1);
});

test('diff & formatters: compares A/B traces and produces clean text & markdown', () => {
  const t0 = 1_000_000;
  const before = analyzeTraceString(
    JSON.stringify({
      metadata: { modifications: { initialBreadcrumb: { window: { min: t0, max: t0 + 1_000_000 } } } },
      traceEvents: [
        { ph: 'M', name: 'thread_name', pid: 1, tid: 1, args: { name: 'CrRendererMain' } },
        ...Array.from({ length: 20 }, (_, i) => ({ ph: 'X', name: 'FireAnimationFrame', pid: 1, tid: 1, ts: t0 + i * 45_000, dur: 1_000 })),
        { ph: 'X', name: 'RunTask', pid: 1, tid: 1, ts: t0 + 100_000, dur: 250_000 },
        { ph: 'X', name: 'Decode Image', pid: 1, tid: 1, ts: t0 + 110_000, dur: 60_000, args: { imageType: 'webp' } },
      ],
    }),
    { fileName: 'before.json' },
  );

  const after = analyzeTraceString(
    JSON.stringify({
      metadata: { modifications: { initialBreadcrumb: { window: { min: t0, max: t0 + 1_000_000 } } } },
      traceEvents: [
        { ph: 'M', name: 'thread_name', pid: 1, tid: 1, args: { name: 'CrRendererMain' } },
        ...Array.from({ length: 60 }, (_, i) => ({ ph: 'X', name: 'FireAnimationFrame', pid: 1, tid: 1, ts: t0 + i * 16_000, dur: 1_000 })),
        { ph: 'X', name: 'RunTask', pid: 1, tid: 1, ts: t0 + 100_000, dur: 12_000 },
      ],
    }),
    { fileName: 'after.json' },
  );

  const diff = compareTraces(before, after);
  const fpsMetric = diff.metrics.find(m => m.key === 'avgFps')!;
  assert.equal(fpsMetric.verdict, 'improved');
  assert.equal(fpsMetric.delta, 40);

  const maxTaskMetric = diff.metrics.find(m => m.key === 'maxTaskMs')!;
  assert.equal(maxTaskMetric.verdict, 'improved');

  const syncDiag = diff.diagnostics.find(d => d.id === 'syncImageDecode')!;
  assert.equal(syncDiag.status, 'resolved');

  assert.match(formatTextReport(before), /Decode Image đồng bộ/);
  assert.match(formatMarkdownReport(before), /\| Giây \| FPS \|/);
  assert.match(formatTextDiff(diff), /SO SÁNH A\/B CHROME TRACE/);
  assert.match(formatMarkdownDiff(diff), /So sánh A\/B Chrome Trace/);
});

test('LocalTraces: rejects path traversal, symlinks, and non-Trace downloads', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'jx-trace-local-'));
  const tracesDir = path.join(tmp, 'traces');
  const downloadsDir = path.join(tmp, 'downloads');
  await fs.mkdir(tracesDir, { recursive: true });
  await fs.mkdir(downloadsDir, { recursive: true });

  await fs.writeFile(path.join(tracesDir, 'custom.json'), '{}');
  await fs.writeFile(path.join(downloadsDir, 'Trace-20261201.json'), '{}');
  await fs.writeFile(path.join(downloadsDir, 'other.json'), '{}');
  await fs.symlink(path.join(tracesDir, 'custom.json'), path.join(tracesDir, 'link.json'));

  const roots = { tracesDir, downloadsDir };
  const listed = await listLocalTraces(roots);
  assert.deepEqual(
    listed.map(x => x.id).sort(),
    ['downloads:Trace-20261201.json', 'traces:custom.json'],
  );

  const ok = await resolveLocalTracePath(roots, 'downloads:Trace-20261201.json');
  assert.equal(ok.name, 'Trace-20261201.json');

  await assert.rejects(() => resolveLocalTracePath(roots, 'traces:../secret.json'), /không hợp lệ/);
  await assert.rejects(() => resolveLocalTracePath(roots, 'traces:link.json'), /liên kết|file thường/i);
  await assert.rejects(() => resolveLocalTracePath(roots, 'downloads:other.json'), /Trace-\*\.json/);

  await fs.rm(tmp, { recursive: true, force: true });
});

test('analyzer: extracts Screenshot filmstrip in ts order and enriches LongTaskDetail with decode & CPU stack', () => {
  const t0 = 2_000_000;
  const events: RawTraceEvent[] = [
    { ph: 'M', name: 'thread_name', pid: 5, tid: 10, args: { name: 'CrRendererMain' } },
    { ph: 'M', name: 'thread_name', pid: 5, tid: 11, args: { name: 'v8:ProfEvntProc' } },
    // Out-of-order Screenshot events
    { ph: 'I', name: 'Screenshot', pid: 5, tid: 10, ts: t0 + 800_000, args: { snapshot: 'AAAA' } },
    { ph: 'I', name: 'Screenshot', pid: 5, tid: 10, ts: t0 + 200_000, args: { snapshot: 'BBBB' } },
    // Long task 200ms with 2 Decode Image events inside
    { ph: 'X', name: 'RunTask', pid: 5, tid: 10, ts: t0 + 300_000, dur: 200_000 },
    { ph: 'X', name: 'Decode Image', pid: 5, tid: 10, ts: t0 + 320_000, dur: 25_000, args: { imageType: 'webp' } },
    { ph: 'X', name: 'Decode Image', pid: 5, tid: 10, ts: t0 + 350_000, dur: 15_000, args: { imageType: 'webp' } },
    // CPU profile sample inside that Long Task
    { ph: 'P', name: 'Profile', pid: 5, tid: 10, id: '0x1', ts: t0, args: { data: { startTime: t0 } } },
    {
      ph: 'P',
      name: 'ProfileChunk',
      pid: 5,
      tid: 11,
      id: '0x1',
      ts: t0 + 600_000,
      args: {
        data: {
          cpuProfile: {
            nodes: [
              { id: 1, callFrame: { functionName: '(root)', scriptId: 0 } },
              { id: 2, parent: 1, callFrame: { functionName: 'update', url: 'http://localhost:5173/src/game/WorldScene.ts', lineNumber: 10 } },
              { id: 3, parent: 2, callFrame: { functionName: 'texImage2D', codeType: 'JS', scriptId: 0 } },
            ],
            samples: [3],
          },
          timeDeltas: [400_000],
        },
      },
    },
  ];

  // Without onScreenshot: metadata count/frames present, no callback fired
  const metaOnly = analyzeTraceEvents(events, {
    modifications: { initialBreadcrumb: { window: { min: t0, max: t0 + 1_000_000 } } },
  });
  assert.equal(metaOnly.filmstrip.count, 2);
  assert.equal(metaOnly.filmstrip.frames[0]!.tsMs, 200);
  assert.equal(metaOnly.filmstrip.frames[1]!.tsMs, 800);

  // With onScreenshot: sorted indices match ts order (BBBB first, AAAA second)
  const captured: { index: number; tsUs: number; base64: string }[] = [];
  const full = analyzeTraceEvents(
    events,
    { modifications: { initialBreadcrumb: { window: { min: t0, max: t0 + 1_000_000 } } } },
    {
      onScreenshot: (index, tsUs, base64) => captured.push({ index, tsUs, base64 }),
    },
  );
  assert.deepEqual(
    captured.map(c => [c.index, c.base64]),
    [
      [0, 'BBBB'],
      [1, 'AAAA'],
    ],
  );
  assert.equal(full.longTasks.length, 1);
  const lt = full.longTasks[0]!;
  assert.equal(lt.durMs, 200);
  assert.equal(lt.decodeCount, 2);
  assert.equal(lt.decodeMs, 40);
  assert.equal(lt.topFunction, 'texImage2D');
  assert.equal(lt.topSrcFunction, 'update@src/game/WorldScene.ts');
  assert.ok(lt.topStack?.includes('texImage2D'));
});
