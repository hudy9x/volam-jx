import http from 'node:http';
import { createWriteStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { pipeline } from 'node:stream/promises';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { listLocalImages, localImagePath } from './LocalImages.js';
import { ProjectStore } from './Store.js';
import { PublicationStore } from './PublicationStore.js';
import { updateManifest, ASSETS_DIR } from '../../apps/client/tools/jx/manifest.js';
import { previewAssets } from './PreviewAssets.js';
import { exportMap } from './export.js';
import sharp from 'sharp';
import { IMAGE_OPTIONS, WORLD_UPLOAD_BYTES, GROUND_UPLOAD_BYTES, groundAlpha } from './images.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.MAP_CREATOR_PORT ?? 4569);
const store = new ProjectStore(path.resolve(process.env.MAP_CREATOR_DIR ?? path.join(here, 'projects')));
const importRoot = path.resolve(process.env.MAP_CREATOR_IMPORT_DIR ?? path.join(here, 'imports'));
const publications = new PublicationStore(store, path.resolve(process.env.MAP_REGISTRY_FILE ?? path.join(here, '../../packages/shared/src/maps/custom-maps.json')), path.resolve(process.env.MAP_CREATOR_MAPS_DIR ?? path.join(ASSETS_DIR, 'maps')), id => { if (!process.env.MAP_CREATOR_MAPS_DIR) updateManifest([`map/${id}`]); });
const bundle = await build({ entryPoints: [path.join(here, 'ui/main.ts')], bundle: true, write: false, outdir: path.join(here, '.bundle'), format: 'esm', platform: 'browser', target: 'es2022', plugins: [{ name: 'tool-dialog-style', setup(b) { b.onLoad({ filter: /[/\\]ui[/\\]kit[/\\](dialog|tooltip)\.css$/ }, () => ({ contents: '', loader: 'css' })); } }] });
const files = new Map(bundle.outputFiles.map(f => [`/${path.basename(f.path)}`, f.contents]));
const page = await fs.readFile(path.join(here, 'ui/index.html'));
const exporting = new Set<number>();
let uploading = false;
let previewData: ReturnType<typeof previewAssets> | undefined;
async function body(req: http.IncomingMessage, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = []; let length = 0;
  for await (const chunk of req) { length += chunk.length; if (length > limit) throw Error('Dữ liệu vượt giới hạn upload.'); chunks.push(chunk); }
  return Buffer.concat(chunks);
}
const server = http.createServer(async (req, res) => {
  const json = (data: unknown, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(data)); };
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    const host = req.headers.host ?? '';
    if (![`localhost:${port}`, `127.0.0.1:${port}`].includes(host)) { json({ error: 'Chỉ hỗ trợ truy cập localhost.' }, 403); return; }
    const u = new URL(req.url ?? '/', `http://${host}`);
    if (!['GET', 'HEAD'].includes(req.method ?? '') && req.headers.origin && req.headers.origin !== `http://${host}`) { json({ error: 'Nguồn yêu cầu không hợp lệ.' }, 403); return; }
    if (req.method === 'GET' && u.pathname === '/') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(page); return; }
    if (req.method === 'GET' && files.has(u.pathname)) { res.setHeader('Content-Type', u.pathname.endsWith('.css') ? 'text/css' : 'text/javascript'); res.end(files.get(u.pathname)); return; }
    if (req.method === 'GET' && (u.pathname === '/api/preview' || /^\/api\/preview\/sheet\/\d+$/.test(u.pathname))) {
      previewData ??= previewAssets(ASSETS_DIR);
      if (u.pathname === '/api/preview') { json(previewData.data); return; }
      const file = previewData.files[Number(u.pathname.split('/').pop())];
      if (!file) { json({ error: 'Không có hình chơi thử.' }, 404); return; }
      res.setHeader('Content-Type', 'image/webp'); res.end(await fs.readFile(file)); return;
    }
    if (u.pathname === '/api/projects') {
      if (req.method === 'GET') { json(await store.list()); return; }
      if (req.method === 'POST') { const b = JSON.parse((await body(req, 4096)).toString()); json(await store.create(b.id, b.name)); return; }
    }
    if (u.pathname === '/api/imports' && req.method === 'GET') { json({ files: await listLocalImages(importRoot) }); return; }
    const localImport = /^\/api\/projects\/(\d+)\/import$/.exec(u.pathname);
    if (localImport && req.method === 'POST') {
      if (uploading) { json({ error: 'Đang xử lý ảnh. Vui lòng chờ.' }, 409); return; }
      uploading = true;
      try {
        const b = JSON.parse((await body(req, 4096)).toString());
        if (b.kind !== 'ground' && b.kind !== 'world') throw Error('Chọn ảnh nền hoặc ảnh vật thể.');
        const file = await localImagePath(importRoot, b.name);
        json(await store.upload(Number(localImport[1]), file, b.name, b.kind === 'ground'));
      } finally { uploading = false; }
      return;
    }
    const publication = /^\/api\/projects\/(\d+)\/publication$/.exec(u.pathname);
    if (publication) {
      const id = Number(publication[1]); await store.read(id);
      if (req.method === 'GET') { json(await publications.status(id)); return; }
      if (req.method === 'PUT') { const b = JSON.parse((await body(req, 4096)).toString()); json(await publications.set(id, b.enabled, b.projectRevision, b.revision, b.type)); return; }
    }
    const match = /^\/api\/projects\/(\d+)(?:\/(assets|export)(?:\/([a-f0-9]{64}))?)?$/.exec(u.pathname);
    if (match) {
      const id = Number(match[1]), action = match[2];
      if (!action && req.method === 'GET') { json(await store.read(id)); return; }
      if (!action && req.method === 'PUT') { json(await store.save(id, JSON.parse((await body(req, 16 * 1024 * 1024)).toString()))); return; }
      if (action === 'assets' && match[3] && req.method === 'GET') {
        const file = store.assetPath(id, match[3]);
        const tile = u.searchParams.get('tile');
        if (u.searchParams.get('view') === 'alpha') {
          const meta = await sharp(file, IMAGE_OPTIONS).metadata();
          res.setHeader('Content-Type', 'application/octet-stream'); res.end(await groundAlpha(file, meta.width!, meta.height!)); return;
        }
        if (tile !== null) {
          if (!/^\d{1,2}_\d{1,2}$/.test(tile)) throw Error('Mảnh ground không hợp lệ.');
          const [x, y] = tile.split('_').map(Number), meta = await sharp(file, IMAGE_OPTIONS).metadata();
          const left = x * 512, top = y * 512;
          if (left >= meta.width! || top >= meta.height!) throw Error('Mảnh ground nằm ngoài ảnh.');
          const image = await sharp(file, IMAGE_OPTIONS).extract({ left, top, width: Math.min(512, meta.width! - left), height: Math.min(512, meta.height! - top) }).webp({ lossless: true, effort: 1 }).toBuffer();
          res.setHeader('Content-Type', 'image/webp'); res.end(image); return;
        }
        const image = await fs.readFile(file.endsWith('.tiff') ? `${file}.webp` : file);
        res.setHeader('Content-Type', 'image/webp'); res.end(image); return;
      }
      if (action === 'assets' && !match[3] && req.method === 'POST') {
        if (uploading) { json({ error: 'Đang xử lý ảnh. Vui lòng chờ.' }, 409); return; }
        uploading = true;
        let temporary: string | undefined;
        try {
          const ground = u.searchParams.get('kind') === 'ground';
          const limit = ground ? GROUND_UPLOAD_BYTES : WORLD_UPLOAD_BYTES;
          const declared = Number(req.headers['content-length']);
          if (Number.isFinite(declared) && declared > limit) throw Error(`Ảnh tối đa ${limit / 1024 / 1024} MB.`);
          temporary = await fs.mkdtemp(path.join(tmpdir(), 'jx-map-upload-'));
          const file = path.join(temporary, 'source');
          // Bound request memory even for a 600MB PNG; image processing reads from disk.
          await pipeline(req, async function* (source) {
            let length = 0;
            for await (const chunk of source) { length += chunk.length; if (length > limit) throw Error('Dữ liệu vượt giới hạn upload.'); yield chunk; }
          }, createWriteStream(file));
          json(await store.upload(id, file, u.searchParams.get('name') ?? 'Ảnh', ground));
        } finally { if (temporary) await fs.rm(temporary, { recursive: true, force: true }); uploading = false; }
        return;
      }
      if (action === 'export' && req.method === 'POST') {
        if (exporting.has(id)) { json({ error: 'Map đang được xuất. Vui lòng chờ.' }, 409); return; }
        exporting.add(id);
        try { const p = await store.read(id); const result = await exportMap(store, p); json({ build: result, revision: p.revision, preview: `/preview/${id}/${result}` }); }
        finally { exporting.delete(id); }
        return;
      }
    }
    const preview = /^\/preview\/(\d+)\/(r\d+-[a-f0-9]{8})$/.exec(u.pathname);
    if (req.method === 'GET' && preview) { res.setHeader('Content-Type', 'image/webp'); res.end(await fs.readFile(path.join(store.folder(Number(preview[1])), 'builds', preview[2], 'preview.webp'))); return; }
    json({ error: 'Không tìm thấy.' }, 404);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    json({ error: code === 'EEXIST' ? 'ID map đã tồn tại. Chọn ID khác.' : code === 'ENOENT' ? 'Project hoặc ảnh không tồn tại.' : (e as Error).message }, 400);
  }
});
server.listen(port, '127.0.0.1', () => console.log(`Map Creator: http://localhost:${port}\nProjects: ${store.root}\nChạy độc lập game; Ctrl+C để dừng.`));
