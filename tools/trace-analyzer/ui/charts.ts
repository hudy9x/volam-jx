import type { SecondBucket } from '../types.js';

function esc(v: string): string {
  return v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

export interface TimelineChartOptions {
  before: SecondBucket[];
  after?: SecondBucket[];
  selectedSec: number;
}

/**
 * Renders a crisp, zero-dependency interactive SVG timeline chart.
 * Single mode: Main Busy bars + GPU line + FPS line + Long Task markers.
 * A/B mode: Before FPS (dashed) vs After FPS (solid) + Main Busy Before vs After bars.
 */
export function renderTimelineSvg(opts: TimelineChartOptions): string {
  const { before, after, selectedSec } = opts;
  const maxSecs = Math.max(before.length, after?.length ?? 0, 1);
  const W = 1000;
  const H = 260;
  const padL = 46;
  const padR = 46;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const isAb = Boolean(after && after.length > 0);

  let maxBusy = 1000;
  let maxFps = 60;
  for (let i = 0; i < maxSecs; i++) {
    const b = before[i];
    const a = after?.[i];
    if (b) {
      if (b.effectiveFps > maxFps) maxFps = Math.ceil(b.effectiveFps / 10) * 10;
      if (b.mainBusyMs > maxBusy) maxBusy = b.mainBusyMs;
    }
    if (a) {
      if (a.effectiveFps > maxFps) maxFps = Math.ceil(a.effectiveFps / 10) * 10;
      if (a.mainBusyMs > maxBusy) maxBusy = a.mainBusyMs;
    }
  }
  maxFps = Math.max(60, maxFps);

  const slotW = plotW / maxSecs;
  const xCenter = (sec: number) => padL + (sec + 0.5) * slotW;
  const yFps = (fps: number) => padT + plotH - (Math.min(maxFps, Math.max(0, fps)) / maxFps) * plotH;
  const yMs = (ms: number) => padT + plotH - (Math.min(maxBusy, Math.max(0, ms)) / maxBusy) * plotH;

  const gridLines: string[] = [];
  for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
    const y = (padT + plotH * (1 - frac)).toFixed(1);
    const fpsVal = Math.round(maxFps * frac);
    const msVal = Math.round(maxBusy * frac);
    gridLines.push(
      `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#262e28" stroke-width="1"/>`,
      `<text x="${padL - 6}" y="${Number(y) + 4}" text-anchor="end" fill="#9ba69e" font-size="11">${fpsVal}</text>`,
      `<text x="${W - padR + 6}" y="${Number(y) + 4}" text-anchor="start" fill="#9ba69e" font-size="11">${msVal}</text>`,
    );
  }

  const bars: string[] = [];
  const xLabels: string[] = [];
  const hitCols: string[] = [];
  const labelEvery = maxSecs > 40 ? 5 : maxSecs > 20 ? 2 : 1;

  for (let i = 0; i < maxSecs; i++) {
    const b = before[i];
    const a = after?.[i];
    const x0 = padL + i * slotW;
    const activeBg = i === selectedSec ? 'fill="#263a2c" fill-opacity="0.65"' : 'fill="transparent"';

    if (isAb) {
      const bw = Math.max(2, slotW * 0.34);
      if (b) {
        const yB = yMs(b.mainBusyMs);
        bars.push(
          `<rect x="${(x0 + slotW * 0.14).toFixed(1)}" y="${yB.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, padT + plotH - yB).toFixed(1)}" fill="#8a6c56" opacity="0.65"/>`,
        );
      }
      if (a) {
        const yA = yMs(a.mainBusyMs);
        bars.push(
          `<rect x="${(x0 + slotW * 0.52).toFixed(1)}" y="${yA.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, padT + plotH - yA).toFixed(1)}" fill="#4b7c59" opacity="0.7"/>`,
        );
      }
    } else if (b) {
      const bw = Math.max(3, slotW * 0.58);
      const yB = yMs(b.mainBusyMs);
      const fill = b.longTasks > 0 && b.fps < 30 ? '#c96f60' : '#426b4e';
      bars.push(
        `<rect x="${(x0 + (slotW - bw) / 2).toFixed(1)}" y="${yB.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, padT + plotH - yB).toFixed(1)}" fill="${fill}" opacity="0.65"/>`,
      );
      if (b.texImage2DMs > 0) {
        const yT = yMs(b.texImage2DMs);
        bars.push(
          `<rect x="${(x0 + (slotW - bw) / 2).toFixed(1)}" y="${yT.toFixed(1)}" width="${Math.max(2, bw * 0.35).toFixed(1)}" height="${Math.max(0, padT + plotH - yT).toFixed(1)}" fill="#e5b869" opacity="0.85"/>`,
        );
      }
    }

    if (i % labelEvery === 0) {
      xLabels.push(
        `<text x="${xCenter(i).toFixed(1)}" y="${H - 10}" text-anchor="middle" fill="#9ba69e" font-size="11">${i}s</text>`,
      );
    }

    const tip = isAb
      ? `${i}s · FPS A=${b?.fps ?? '-'} B=${a?.fps ?? '-'} · Main A=${b?.mainBusyMs.toFixed(1) ?? '-'}ms B=${a?.mainBusyMs.toFixed(1) ?? '-'}ms`
      : `${i}s · FPS=${b?.fps ?? 0} · Main=${b?.mainBusyMs.toFixed(1) ?? 0}ms · Max=${b?.maxTaskMs.toFixed(1) ?? 0}ms · GPU=${b?.gpuBusyMs.toFixed(1) ?? 0}ms`;

    hitCols.push(
      `<rect class="ta-chart-hit" data-sec="${i}" x="${x0.toFixed(1)}" y="${padT}" width="${slotW.toFixed(1)}" height="${plotH}" ${activeBg} style="cursor:pointer"><title>${esc(tip)}</title></rect>`,
    );
  }

  const linePath = (arr: SecondBucket[], getVal: (s: SecondBucket) => number) =>
    arr
      .map((s, idx) => `${idx === 0 ? 'M' : 'L'}${xCenter(s.sec).toFixed(1)},${getVal(s).toFixed(1)}`)
      .join(' ');

  const lines: string[] = [];
  if (isAb && after) {
    lines.push(
      `<path d="${linePath(before, s => yFps(s.effectiveFps))}" fill="none" stroke="#f2ad9b" stroke-width="2" stroke-dasharray="5 4"/>`,
      `<path d="${linePath(after, s => yFps(s.effectiveFps))}" fill="none" stroke="#b9d8bf" stroke-width="2.4"/>`,
    );
  } else {
    lines.push(
      `<path d="${linePath(before, s => yMs(s.gpuBusyMs))}" fill="none" stroke="#7cb4e8" stroke-width="1.8" opacity="0.85"/>`,
      `<path d="${linePath(before, s => yFps(s.effectiveFps))}" fill="none" stroke="#b9d8bf" stroke-width="2.4"/>`,
    );
    for (const s of before) {
      if (s.fps < 30 || s.longTasks >= 3) {
        lines.push(
          `<circle cx="${xCenter(s.sec).toFixed(1)}" cy="${yFps(s.effectiveFps).toFixed(1)}" r="4" fill="#f2ad9b" stroke="#101211" stroke-width="1.5"/>`,
        );
      }
    }
  }

  return `<svg class="ta-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ FPS và thời gian bận theo giây">
    <text x="8" y="13" fill="#9ba69e" font-size="11">FPS</text>
    <text x="${W - 8}" y="13" text-anchor="end" fill="#9ba69e" font-size="11">ms</text>
    ${gridLines.join('')}
    ${hitCols.join('')}
    ${bars.join('')}
    ${lines.join('')}
    ${xLabels.join('')}
  </svg>`;
}
