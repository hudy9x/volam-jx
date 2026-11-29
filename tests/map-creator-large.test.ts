import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { ProjectStore } from '../tools/map-creator/Store.js';
import { blankProject, validateProject } from '../tools/map-creator/model.js';
import { exportMap } from '../tools/map-creator/export.js';
import { groundAlpha, IMAGE_OPTIONS } from '../tools/map-creator/images.js';
import { validateMapRegistry } from '../packages/shared/src/maps/registry.js';
import { PublicationStore } from '../tools/map-creator/PublicationStore.js';

test('large-map limits agree between editor and game registry; world assets stay bounded', () => {
  const p = blankProject(91322, 'Trường Bạch Bắc');
  p.width = 18432; p.height = 17920; p.entry = { x: 9200, y: 8968 };
  p.ground = { id: 'a'.repeat(64), name: 'Ground', width: p.width, height: p.height };
  validateProject(p);
  const m = { id: p.id, name: p.name, type: 'Field', region: '', size: { width: p.width, height: p.height }, entry: p.entry, build: 'r1-12345678', projectRevision: 1, enabled: true };
  const registry = { version: 1, maps: { [p.id]: m } };
  validateMapRegistry(registry, new Set());
  p.assets = [p.ground]; assert.throws(() => validateProject(p), /world/); p.assets = [];
  for (const [width, height] of [[18433, 17920], [18432, 17919], [24576, 24576], [24608, 32]]) {
    p.width = width; p.height = height; p.ground!.width = width; p.ground!.height = height;
    assert.throws(() => validateProject(p), /Kích thước/);
    m.size = { width, height }; assert.throws(() => validateMapRegistry(registry, new Set()), /Kích thước/);
  }
});

test('alpha sampling uses exact navigation centers across strip boundaries', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'jx-alpha-'));
  try {
    const pixels = Buffer.alloc(64 * 528 * 4, 255);
    pixels[(8 * 64 + 16) * 4 + 3] = 0;
    pixels[(520 * 64 + 48) * 4 + 3] = 127;
    const file = path.join(dir, 'alpha.png');
    await sharp(pixels, { raw: { width: 64, height: 528, channels: 4 } }).png().toFile(file);
    const alpha = await groundAlpha(file, 64, 528);
    assert.equal(alpha.length, 66); assert.equal(alpha[0], 0); assert.equal(alpha[65], 127);
    assert.ok(alpha.subarray(1, 65).every(a => a === 255));
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test('native 18432×17920 ground survives upload, save/reopen and full tile/nav export', { timeout: 300000 }, async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'jx-large-ground-'));
  const store = new ProjectStore(dir);
  try {
    let p = await store.create(91322, 'Trường Bạch Bắc');
    const width = 18432, height = 17920;
    const corner = await sharp({ create: { width: 32, height: 16, channels: 4, background: '#ef3621' } }).png().toBuffer();
    const bytes = await sharp({ ...IMAGE_OPTIONS, create: { width, height, channels: 4, background: '#567843' } })
      .composite([{ input: corner, left: width - 32, top: height - 16 }]).png().toBuffer();
    await assert.rejects(store.upload(p.id, bytes, 'too-large-world.png'));
    const a = await store.upload(p.id, bytes, 'ground.png', true);
    assert.deepEqual([a.width, a.height], [width, height]);
    const duplicate = await store.upload(p.id, bytes, 'again.png', true); assert.equal(duplicate.id, a.id);
    const file = path.join(dir, 'upload.png'); await fs.writeFile(file, bytes);
    const streamed = await store.upload(p.id, file, 'streamed.png', true);
    assert.equal(streamed.id, a.id); assert.deepEqual([streamed.width, streamed.height], [width, height]);
    p.ground = a; p.width = width; p.height = height; p.entry = { x: width - 16, y: height - 8 };
    p = await store.save(p.id, p);
    assert.deepEqual(await store.read(p.id), p);
    const meta = await sharp(store.assetPath(p.id, a.id), IMAGE_OPTIONS).metadata();
    assert.equal(meta.format, 'tiff'); assert.deepEqual([meta.width, meta.height], [width, height]);
    const overview = await sharp(`${store.assetPath(p.id, a.id)}.webp`).metadata();
    assert.ok(overview.width! <= 4096 && overview.height! <= 4096);
    const build = await exportMap(store, p), output = path.join(store.folder(p.id), 'builds', build);
    assert.equal((await fs.readdir(path.join(output, 'ground'))).length, 1260);
    const map = JSON.parse(await fs.readFile(path.join(output, 'map.json'), 'utf8'));
    assert.deepEqual([map.width, map.height, map.cols, map.rows], [width, height, 36, 35]);
    const nav = JSON.parse(await fs.readFile(path.join(output, 'nav.json'), 'utf8'));
    assert.deepEqual([nav.navigation.columns, nav.navigation.rows], [576, 1120]);
    const edge = await sharp(path.join(output, 'ground/35_34.webp')).extract({ left: 511, top: 511, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
    assert.deepEqual([...edge], [239, 54, 33]);
    const preview = await sharp(path.join(output, 'preview.webp')).metadata();
    assert.ok(preview.width! <= 4096 && preview.height! <= 4096);
    const publication = new PublicationStore(store, path.join(dir, 'registry.json'), path.join(dir, 'published'));
    const state = await publication.status(p.id);
    const enabled = await publication.set(p.id, true, p.revision, state.revision);
    assert.equal(enabled.map?.enabled, true);
    assert.deepEqual(enabled.map?.size, { width, height });
    await fs.access(path.join(dir, 'published', String(p.id), build, 'ground/35_34.webp'));
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});
