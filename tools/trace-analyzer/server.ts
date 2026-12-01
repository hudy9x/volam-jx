import { randomUUID } from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { analyzeTraceFile, analyzeTraceStream } from './analyzer.js';
import { compareTraces } from './diff.js';
import { formatMarkdownDiff, formatMarkdownReport } from './format.js';
import { defaultTraceRoots, listLocalTraces, resolveLocalTracePath } from './LocalTraces.js';
import type { AnalyzeOptions, TraceReport } from './types.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.TRACE_UI_PORT ?? 4571);
const MAX_UPLOAD_BYTES = Number(process.env.TRACE_MAX_BYTES ?? 512 * 1024 * 1024);
const MAX_ACTIVE_ANALYSES = 4;

const roots = defaultTraceRoots(HERE);

// Bundle UI once at startup: independent of game dev server / Vite / Phaser.
const bundle = await build({
  entryPoints: [path.join(HERE, 'ui/main.ts')],
  bundle: true,
  write: false,
  outdir: path.join(HERE, '.bundle'),
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: false,
});

const assets = new Map(bundle.outputFiles.map(f => [`/${path.basename(f.path)}`, f.contents]));

const PAGE = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Phân tích Chrome Performance Trace</title>
  <link rel="stylesheet" href="/main.css">
</head>
<body>
  <script type="module" src="/main.js"></script>
</body>
</html>`;

let activeAnalyses = 0;

interface StoredFrame {
  mime: string;
  data: Buffer;
}

class ScreenshotStore {
  private readonly maxSessions = 4;
  private readonly sessions = new Map<string, StoredFrame[]>();

  createCollector(): { onScreenshot: (index: number, tsUs: number, base64: string) => void; commit: () => string | null } {
    const frames: StoredFrame[] = [];
    return {
      onScreenshot: (index, _tsUs, base64) => {
        const clean = base64.startsWith('data:') ? base64.slice(base64.indexOf(',') + 1) : base64;
        const mime = clean.startsWith('iVBOR') ? 'image/png' : 'image/jpeg';
        frames[index] = { mime, data: Buffer.from(clean, 'base64') };
      },
      commit: () => {
        if (frames.length === 0) return null;
        const id = randomUUID();
        this.sessions.set(id, frames);
        while (this.sessions.size > this.maxSessions) {
          const oldest = this.sessions.keys().next().value;
          if (oldest) this.sessions.delete(oldest);
          else break;
        }
        return id;
      },
    };
  }

  getFrame(sessionId: string, index: number): StoredFrame | null {
    const frames = this.sessions.get(sessionId);
    if (!frames) return null;
    // Touch LRU order
    this.sessions.delete(sessionId);
    this.sessions.set(sessionId, frames);
    if (!Number.isInteger(index) || index < 0 || index >= frames.length) return null;
    return frames[index] ?? null;
  }
}

const screenshotStore = new ScreenshotStore();

function sendJson(res: http.ServerResponse, data: unknown, status = 200): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function readJsonBody(req: http.IncomingMessage, limitBytes: number): Promise<unknown> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > limitBytes) throw new Error('Dữ liệu gửi lên vượt giới hạn cho phép.');
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return JSON.parse(text);
}

async function* boundedStream(
  req: http.IncomingMessage,
  limitBytes: number,
): AsyncGenerator<Buffer, void, unknown> {
  let received = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    received += buf.length;
    if (received > limitBytes) {
      throw new Error(`File trace vượt giới hạn ${Math.round(limitBytes / (1024 * 1024))} MB.`);
    }
    yield buf;
  }
}

function parseAnalyzeOptions(params: URLSearchParams, rawName?: string): AnalyzeOptions {
  const top = Number(params.get('top'));
  const heavyKb = Number(params.get('heavyKb'));
  const longMs = Number(params.get('longMs'));
  const filterNoiseParam = params.get('filterNoise');
  return {
    fileName: rawName && rawName.trim() ? rawName.trim() : 'trace.json',
    topHotspots: Number.isFinite(top) && top >= 5 ? Math.min(200, Math.round(top)) : 25,
    heavyAssetBytes: Number.isFinite(heavyKb) && heavyKb >= 1 ? Math.round(heavyKb * 1024) : 500 * 1024,
    longTaskMs: Number.isFinite(longMs) && longMs >= 1 ? Math.round(longMs) : 50,
    filterProfilerNoise: filterNoiseParam !== '0' && filterNoiseParam !== 'false',
  };
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  try {
    const host = req.headers.host ?? '';
    if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(host)) {
      sendJson(res, { error: 'Chỉ hỗ trợ truy cập localhost.' }, 403);
      return;
    }

    const url = new URL(req.url ?? '/', `http://${host}`);
    if (!['GET', 'HEAD'].includes(req.method ?? '') && req.headers.origin && req.headers.origin !== `http://${host}`) {
      sendJson(res, { error: 'Nguồn yêu cầu không hợp lệ.' }, 403);
      return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : PAGE);
      return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && assets.has(url.pathname)) {
      res.writeHead(200, {
        'Content-Type': url.pathname.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8',
      });
      res.end(req.method === 'HEAD' ? undefined : assets.get(url.pathname));
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/health') {
      sendJson(res, { ok: true, port: PORT, maxUploadMb: Math.round(MAX_UPLOAD_BYTES / (1024 * 1024)) });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/local-traces') {
      const files = await listLocalTraces(roots);
      sendJson(res, { files });
      return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname.startsWith('/api/sessions/')) {
      const m = /^\/api\/sessions\/([a-f0-9-]{8,64})\/frame\/(\d+)$/.exec(url.pathname);
      if (!m) {
        sendJson(res, { error: 'Đường dẫn khung hình không hợp lệ.' }, 400);
        return;
      }
      const frame = screenshotStore.getFrame(m[1]!, Number(m[2]));
      if (!frame) {
        sendJson(res, { error: 'Không tìm thấy khung hình hoặc phiên đã hết hạn.' }, 404);
        return;
      }
      res.writeHead(200, {
        'Content-Type': frame.mime,
        'Content-Length': frame.data.length,
        'Cache-Control': 'public, max-age=3600, immutable',
      });
      res.end(req.method === 'HEAD' ? undefined : frame.data);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/analyze') {
      if (activeAnalyses >= MAX_ACTIVE_ANALYSES) {
        sendJson(res, { error: 'Đang có quá nhiều lượt phân tích chạy song song. Vui lòng chờ giây lát.' }, 429);
        return;
      }
      const declared = Number(req.headers['content-length']);
      if (Number.isFinite(declared) && declared > MAX_UPLOAD_BYTES) {
        sendJson(res, { error: `File trace vượt giới hạn ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB.` }, 413);
        return;
      }
      activeAnalyses++;
      try {
        const collector = screenshotStore.createCollector();
        const opts = parseAnalyzeOptions(url.searchParams, url.searchParams.get('name') ?? undefined);
        opts.onScreenshot = collector.onScreenshot;
        if (Number.isFinite(declared) && declared > 0) opts.fileSizeBytes = declared;
        const report = await analyzeTraceStream(boundedStream(req, MAX_UPLOAD_BYTES), opts);
        const sessionId = collector.commit();
        const markdown = formatMarkdownReport(report);
        sendJson(res, { report, markdown, sessionId });
      } finally {
        activeAnalyses--;
      }
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/analyze-local') {
      if (activeAnalyses >= MAX_ACTIVE_ANALYSES) {
        sendJson(res, { error: 'Đang có quá nhiều lượt phân tích chạy song song. Vui lòng chờ giây lát.' }, 429);
        return;
      }
      const body = (await readJsonBody(req, 16 * 1024)) as {
        id?: unknown;
        top?: number;
        heavyKb?: number;
        longMs?: number;
        filterNoise?: boolean;
      };
      const { filePath, name } = await resolveLocalTracePath(roots, body.id);
      const params = new URLSearchParams();
      if (body.top !== undefined) params.set('top', String(body.top));
      if (body.heavyKb !== undefined) params.set('heavyKb', String(body.heavyKb));
      if (body.longMs !== undefined) params.set('longMs', String(body.longMs));
      if (body.filterNoise !== undefined) params.set('filterNoise', body.filterNoise ? '1' : '0');
      activeAnalyses++;
      try {
        const collector = screenshotStore.createCollector();
        const opts = parseAnalyzeOptions(params, name);
        opts.onScreenshot = collector.onScreenshot;
        const report = await analyzeTraceFile(filePath, opts);
        const sessionId = collector.commit();
        const markdown = formatMarkdownReport(report);
        sendJson(res, { report, markdown, sessionId });
      } finally {
        activeAnalyses--;
      }
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/diff') {
      const body = (await readJsonBody(req, 32 * 1024 * 1024)) as {
        before?: TraceReport;
        after?: TraceReport;
      };
      if (!body.before || !body.after) {
        sendJson(res, { error: 'Cần đủ dữ liệu Trace A (Trước) và Trace B (Sau) để so sánh.' }, 400);
        return;
      }
      const diff = compareTraces(body.before, body.after);
      const markdown = formatMarkdownDiff(diff);
      sendJson(res, { diff, markdown });
      return;
    }

    sendJson(res, { error: 'Không tìm thấy endpoint.' }, 404);
  } catch (err) {
    const message = (err as Error).message || 'Lỗi xử lý yêu cầu.';
    sendJson(res, { error: message }, 400);
  }
});

server.requestTimeout = 0; // Allow large trace uploads without premature timeout

server.listen(PORT, '127.0.0.1', () => {
  console.log(
    `Trace Analyzer UI: http://localhost:${PORT}\n` +
      `Thư mục trace cục bộ: ${roots.tracesDir}\n` +
      `Chạy độc lập với game; Ctrl+C để dừng.`,
  );
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  });
}
