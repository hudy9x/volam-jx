import type { DiffReport, MetricDelta, TraceReport } from './types.js';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatSigned(value: number, unit = ''): string {
  const sign = value > 0 ? '+' : '';
  const num = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return unit ? `${sign}${num} ${unit}` : `${sign}${num}`;
}

export function formatPctDelta(pct: number | null): string {
  if (pct === null) return 'mới';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
}

function verdictText(m: MetricDelta): string {
  if (m.verdict === 'improved') return 'Cải thiện';
  if (m.verdict === 'regressed') return 'Kém hơn';
  return 'Không đổi';
}

function severityBadge(sev: 'ok' | 'warn' | 'critical'): string {
  if (sev === 'critical') return '[NGHIÊM TRỌNG]';
  if (sev === 'warn') return '[CẢNH BÁO]';
  return '[ỔN]';
}

function padL(s: string, w: number): string {
  return s.length >= w ? s : ' '.repeat(w - s.length) + s;
}

function padR(s: string, w: number): string {
  return s.length >= w ? s : s + ' '.repeat(w - s.length);
}

function truncate(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, Math.max(1, max - 1))}…`;
}

export function formatTextReport(r: TraceReport, topN = 12): string {
  const lines: string[] = [];
  const s = r.summary;
  const d = r.diagnostics;

  lines.push(`=== PHÂN TÍCH CHROME TRACE: ${s.fileName} ===`);
  lines.push(
    `Thời lượng: ${(s.durationMs / 1000).toFixed(2)}s (${s.durationSec} buckets)` +
      (s.fileSizeBytes ? ` · Dung lượng: ${formatBytes(s.fileSizeBytes)}` : '') +
      ` · Sự kiện: ${s.threads.totalEvents.toLocaleString('en-US')}`,
  );
  lines.push(
    `Luồng chính: CrRendererMain (pid=${s.threads.mainPid}, tid=${s.threads.mainTid})` +
      (s.threads.gpuPid !== undefined ? ` · GPU: CrGpuMain (pid=${s.threads.gpuPid}, tid=${s.threads.gpuTid})` : '') +
      ` · CPU Profile: ${s.threads.profileCount}`,
  );
  lines.push(
    `FPS (RAF/s): avg ${s.avgFps} | p50 ${s.p50Fps} | min ${s.minFps}` +
      ` · Main bận: ${s.mainBusyMs} ms (${s.mainBusyPct}%) · MaxTask: ${s.maxTaskMs} ms · Long Tasks (≥${s.longTaskThresholdMs}ms): ${s.longTasks}`,
  );
  lines.push(
    `GPU bận: ${s.gpuBusyMs} ms (${s.gpuBusyPct}%) · GC Main: ${s.gcMs} ms` +
      ` · Network: ${s.netSent} gửi / ${s.netDone} xong (${formatBytes(s.netBytes)})`,
  );
  if (d.profilerNoiseRemovedMs > 0) {
    lines.push(`Đã lọc nhiễu CpuProfiler::StartProfiling: ${d.profilerNoiseRemovedMs} ms`);
  }
  if (d.worstWindow) {
    const w = d.worstWindow;
    lines.push(
      `Đoạn nặng nhất (${w.startSec}–${w.endSec}s): avg ${w.avgFps} FPS · MaxTask ${w.maxTaskMs} ms · ${w.longTasks} Long Tasks`,
    );
  }

  lines.push('');
  lines.push('--- CHẨN ĐOÁN LỖI ĐẶC THÙ GAME ---');
  lines.push(`1. ${severityBadge(d.syncImageDecode.severity)} Decode Image đồng bộ: ${d.syncImageDecode.summary}`);
  lines.push(`2. ${severityBadge(d.duplicateTexImage2D.severity)} texImage2D lặp đôi: ${d.duplicateTexImage2D.summary}`);
  if (d.duplicateTexImage2D.texImage2DTotalMs > 0) {
    lines.push(
      `   Chi tiết texImage2D: createTextureFromSource=${d.duplicateTexImage2D.createTextureMs} ms` +
        ` · setTextureFilter=${d.duplicateTexImage2D.setTextureFilterMs} ms` +
        ` · canvas/Text=${d.duplicateTexImage2D.canvasTextureMs} ms`,
    );
  }
  lines.push(`3. ${severityBadge(d.concurrentHeavyAssets.severity)} Asset nặng (> ${Math.round(d.concurrentHeavyAssets.thresholdBytes / 1024)} KB): ${d.concurrentHeavyAssets.summary}`);
  for (const b of d.concurrentHeavyAssets.bursts.slice(0, 5)) {
    const names = b.assets.slice(0, 4).map(a => `${a.shortName} (${a.kb}KB)`).join(', ');
    const more = b.assets.length > 4 ? `, +${b.assets.length - 4} file` : '';
    lines.push(`   Đợt tải @${b.sec}s (${b.concurrency} file cùng lúc, ${formatBytes(b.totalBytes)}): ${names}${more}`);
  }

  lines.push('');
  lines.push('--- TIMELINE THEO GIÂY ---');
  lines.push(
    `${padL('Giây', 4)} | ${padL('FPS', 4)} | ${padL('Main(ms)', 8)} | ${padL('Max(ms)', 7)} | ${padL('Long', 4)} | ${padL('GPU(ms)', 8)} | ${padL('GC(ms)', 6)} | ${padL('Net', 7)} | ${padL('Dec(ms)', 7)} | ${padL('Tex(ms)', 7)}`,
  );
  for (const b of r.timeline) {
    const net = `${b.netSent}/${b.netDone}`;
    lines.push(
      `${padL(`${b.sec}s`, 4)} | ${padL(String(b.fps), 4)} | ${padL(b.mainBusyMs.toFixed(1), 8)} | ${padL(b.maxTaskMs.toFixed(1), 7)} | ${padL(String(b.longTasks), 4)} | ${padL(b.gpuBusyMs.toFixed(1), 8)} | ${padL(b.gcMs.toFixed(1), 6)} | ${padL(net, 7)} | ${padL(b.decodeMainMs.toFixed(1), 7)} | ${padL(b.texImage2DMs.toFixed(1), 7)}`,
    );
  }

  if (r.hotspots.overall.length > 0) {
    lines.push('');
    lines.push(`--- TOP HOTSPOTS TOÀN TRACE (CPU active: ${s.cpuProfileActiveMs} ms) ---`);
    lines.push(`${padL('#', 2)} | ${padL('Self(ms)', 8)} | ${padL('Self%', 5)} | ${padL('Incl(ms)', 8)} | ${padR('Hàm', 28)} | File`);
    for (const [i, h] of r.hotspots.overall.slice(0, topN).entries()) {
      const loc = h.lineNumber ? `${h.file}:${h.lineNumber}` : h.file;
      lines.push(
        `${padL(String(i + 1), 2)} | ${padL(h.selfMs.toFixed(1), 8)} | ${padL(h.selfPct.toFixed(1), 5)} | ${padL(h.totalMs.toFixed(1), 8)} | ${padR(truncate(h.functionName, 28), 28)} | ${truncate(loc, 56)}`,
      );
      if (i < 3 && h.topStacks[0]) {
        lines.push(`     ↳ stack (${h.topStacks[0].selfMs} ms): ${h.topStacks[0].stack.slice(0, 6).join(' ← ')}`);
      }
    }
  }

  if (r.hotspots.srcFunctions.length > 0) {
    lines.push('');
    lines.push('--- TOP HOTSPOTS TRONG SRC/ GAME ---');
    lines.push(`${padL('#', 2)} | ${padL('Self(ms)', 8)} | ${padL('Incl(ms)', 8)} | ${padR('Hàm', 28)} | File`);
    for (const [i, h] of r.hotspots.srcFunctions.slice(0, topN).entries()) {
      const loc = h.lineNumber ? `${h.file}:${h.lineNumber}` : h.file;
      lines.push(
        `${padL(String(i + 1), 2)} | ${padL(h.selfMs.toFixed(1), 8)} | ${padL(h.totalMs.toFixed(1), 8)} | ${padR(truncate(h.functionName, 28), 28)} | ${truncate(loc, 56)}`,
      );
    }
  }

  return lines.join('\n');
}

export function formatMarkdownReport(r: TraceReport, topN = 12): string {
  const s = r.summary;
  const d = r.diagnostics;
  const out: string[] = [];

  out.push(`## Phân tích Chrome Trace: \`${s.fileName}\``);
  out.push('');
  out.push(
    `- **Thời lượng:** ${(s.durationMs / 1000).toFixed(2)}s · **FPS (RAF/s):** avg **${s.avgFps}** / p50 **${s.p50Fps}** / min **${s.minFps}**`,
  );
  out.push(
    `- **Main Thread:** bận **${s.mainBusyMs} ms** (${s.mainBusyPct}%) · MaxTask **${s.maxTaskMs} ms** · Long Tasks (≥${s.longTaskThresholdMs}ms): **${s.longTasks}**`,
  );
  out.push(
    `- **GPU Thread:** bận **${s.gpuBusyMs} ms** (${s.gpuBusyPct}%) · **GC Main:** ${s.gcMs} ms · **Network:** ${s.netSent}/${s.netDone} (${formatBytes(s.netBytes)})`,
  );
  if (d.profilerNoiseRemovedMs > 0) {
    out.push(`- **Nhiễu profiler đã lọc:** \`CpuProfiler::StartProfiling\` (${d.profilerNoiseRemovedMs} ms)`);
  }
  if (d.worstWindow) {
    out.push(
      `- **Đoạn nặng nhất (${d.worstWindow.startSec}–${d.worstWindow.endSec}s):** avg ${d.worstWindow.avgFps} FPS, MaxTask ${d.worstWindow.maxTaskMs} ms, ${d.worstWindow.longTasks} Long Tasks`,
    );
  }

  out.push('');
  out.push('### Chẩn đoán lỗi game');
  out.push('');
  out.push(`1. **${severityBadge(d.syncImageDecode.severity)} Decode Image đồng bộ:** ${d.syncImageDecode.summary}`);
  out.push(`2. **${severityBadge(d.duplicateTexImage2D.severity)} texImage2D lặp đôi:** ${d.duplicateTexImage2D.summary}`);
  out.push(`3. **${severityBadge(d.concurrentHeavyAssets.severity)} Asset nặng (> ${Math.round(d.concurrentHeavyAssets.thresholdBytes / 1024)} KB):** ${d.concurrentHeavyAssets.summary}`);

  out.push('');
  out.push('### Timeline theo giây');
  out.push('');
  out.push('| Giây | FPS | Main bận (ms) | MaxTask (ms) | Long Tasks | GPU (ms) | GC (ms) | Net gửi/xong | Decode (ms) | texImage2D (ms) |');
  out.push('|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const b of r.timeline) {
    out.push(
      `| ${b.sec}s | ${b.fps} | ${b.mainBusyMs.toFixed(1)} | ${b.maxTaskMs.toFixed(1)} | ${b.longTasks} | ${b.gpuBusyMs.toFixed(1)} | ${b.gcMs.toFixed(1)} | ${b.netSent}/${b.netDone} | ${b.decodeMainMs.toFixed(1)} | ${b.texImage2DMs.toFixed(1)} |`,
    );
  }

  if (r.hotspots.overall.length > 0) {
    out.push('');
    out.push('### Top Hotspots (Toàn trace)');
    out.push('');
    out.push('| # | Hàm | File | Self (ms) | Self % | Total (ms) |');
    out.push('|---:|---|---|---:|---:|---:|');
    for (const [i, h] of r.hotspots.overall.slice(0, topN).entries()) {
      const loc = h.lineNumber ? `${h.file}:${h.lineNumber}` : h.file;
      out.push(`| ${i + 1} | \`${h.functionName}\` | \`${loc}\` | ${h.selfMs.toFixed(1)} | ${h.selfPct.toFixed(1)}% | ${h.totalMs.toFixed(1)} |`);
    }
  }

  if (r.hotspots.srcFunctions.length > 0) {
    out.push('');
    out.push('### Top Hotspots trong `src/`');
    out.push('');
    out.push('| # | Hàm | File | Self (ms) | Total (ms) |');
    out.push('|---:|---|---|---:|---:|');
    for (const [i, h] of r.hotspots.srcFunctions.slice(0, topN).entries()) {
      const loc = h.lineNumber ? `${h.file}:${h.lineNumber}` : h.file;
      out.push(`| ${i + 1} | \`${h.functionName}\` | \`${loc}\` | ${h.selfMs.toFixed(1)} | ${h.totalMs.toFixed(1)} |`);
    }
  }

  return out.join('\n');
}

export function formatTextDiff(diff: DiffReport): string {
  const lines: string[] = [];
  lines.push(`=== SO SÁNH A/B CHROME TRACE ===`);
  lines.push(`Trước (A): ${diff.before.fileName} (${(diff.before.durationMs / 1000).toFixed(2)}s)`);
  lines.push(`Sau   (B): ${diff.after.fileName} (${(diff.after.durationMs / 1000).toFixed(2)}s)`);
  lines.push('');
  lines.push(`${padR('Chỉ số', 36)} | ${padL('Trước (A)', 10)} | ${padL('Sau (B)', 10)} | ${padL('Chênh lệch', 12)} | ${padL('%', 8)} | Đánh giá`);
  for (const m of diff.metrics) {
    lines.push(
      `${padR(truncate(m.label, 36), 36)} | ${padL(`${m.before}`, 10)} | ${padL(`${m.after}`, 10)} | ${padL(formatSigned(m.delta, m.unit), 12)} | ${padL(formatPctDelta(m.pctChange), 8)} | ${verdictText(m)}`,
    );
  }

  lines.push('');
  lines.push('--- CHẨN ĐOÁN LỖI GAME (TRƯỚC → SAU) ---');
  for (const dg of diff.diagnostics) {
    lines.push(`- ${dg.label}: ${severityBadge(dg.beforeSeverity)} → ${severityBadge(dg.afterSeverity)} (${dg.status})`);
    lines.push(`  A: ${dg.beforeSummary}`);
    lines.push(`  B: ${dg.afterSummary}`);
  }

  if (diff.hotspots.length > 0) {
    lines.push('');
    lines.push('--- BIẾN ĐỘNG HOTSPOTS LỚN NHẤT (Self ms) ---');
    lines.push(`${padR('Hàm', 28)} | ${padL('A (ms)', 8)} | ${padL('B (ms)', 8)} | ${padL('Delta', 9)} | File`);
    for (const h of diff.hotspots.slice(0, 12)) {
      lines.push(
        `${padR(truncate(h.functionName, 28), 28)} | ${padL(h.beforeSelfMs.toFixed(1), 8)} | ${padL(h.afterSelfMs.toFixed(1), 8)} | ${padL(formatSigned(h.deltaSelfMs), 9)} | ${truncate(h.file, 45)}`,
      );
    }
  }

  return lines.join('\n');
}

export function formatMarkdownDiff(diff: DiffReport): string {
  const out: string[] = [];
  out.push(`## So sánh A/B Chrome Trace: \`${diff.before.fileName}\` → \`${diff.after.fileName}\``);
  out.push('');
  out.push('| Chỉ số | Trước (A) | Sau (B) | Chênh lệch | % | Kết quả |');
  out.push('|---|---:|---:|---:|---:|---|');
  for (const m of diff.metrics) {
    out.push(
      `| ${m.label} | ${m.before} ${m.unit} | ${m.after} ${m.unit} | ${formatSigned(m.delta, m.unit)} | ${formatPctDelta(m.pctChange)} | ${verdictText(m)} |`,
    );
  }

  out.push('');
  out.push('### Trạng thái lỗi game');
  out.push('');
  for (const dg of diff.diagnostics) {
    out.push(`- **${dg.label}:** ${dg.beforeSeverity} → ${dg.afterSeverity} (\`${dg.status}\`)`);
    out.push(`  - Trước: ${dg.beforeSummary}`);
    out.push(`  - Sau: ${dg.afterSummary}`);
  }

  if (diff.hotspots.length > 0) {
    out.push('');
    out.push('### Biến động Hotspots');
    out.push('');
    out.push('| Hàm | File | Trước (ms) | Sau (ms) | Delta (ms) | % |');
    out.push('|---|---|---:|---:|---:|---:|');
    for (const h of diff.hotspots.slice(0, 12)) {
      out.push(`| \`${h.functionName}\` | \`${h.file}\` | ${h.beforeSelfMs.toFixed(1)} | ${h.afterSelfMs.toFixed(1)} | ${formatSigned(h.deltaSelfMs)} | ${formatPctDelta(h.pctChange)} |`);
    }
  }

  return out.join('\n');
}
