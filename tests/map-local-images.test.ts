import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { listLocalImages, localImagePath } from '../tools/map-creator/LocalImages.js';
import { ProjectStore } from '../tools/map-creator/Store.js';

test('folder import preserves source, deduplicates uploads and survives source removal after save', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'jx-local-images-'));
  try {
    const imports = path.join(root, 'imports');
    assert.deepEqual(await listLocalImages(imports), []);
    const source = await sharp({ create: { width: 64, height: 32, channels: 4, background: '#567843' } }).png().toBuffer();
    await fs.writeFile(path.join(imports, 'Nền gốc.png'), source);
    await fs.writeFile(path.join(imports, 'notes.txt'), 'ignored');
    const files = await listLocalImages(imports);
    assert.deepEqual(files, [{ name: 'Nền gốc.png', size: source.length }]);
    const store = new ProjectStore(path.join(root, 'projects'));
    let p = await store.create(9100, 'Local import');
    const asset = await store.upload(p.id, await localImagePath(imports, files[0].name), files[0].name, true);
    assert.equal(asset.id, (await store.upload(p.id, source, files[0].name, true)).id);
    assert.deepEqual(await fs.readFile(path.join(imports, files[0].name)), source);
    p.ground = asset; p.width = 64; p.height = 32; p.entry = { x: 32, y: 16 };
    p = await store.save(p.id, p);
    await fs.rm(imports, { recursive: true });
    assert.deepEqual((await store.read(p.id)).ground, asset);
    assert.equal((await sharp(store.assetPath(p.id, asset.id)).metadata()).width, 64);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('folder import rejects traversal, symlinks, subfolders and invalid images', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'jx-local-images-'));
  try {
    const imports = path.join(root, 'imports'); await fs.mkdir(imports);
    await fs.writeFile(path.join(root, 'outside.png'), 'not image');
    await fs.symlink(path.join(root, 'outside.png'), path.join(imports, 'link.png'));
    await fs.mkdir(path.join(imports, 'folder.png'));
    assert.deepEqual(await listLocalImages(imports), []);
    for (const name of ['../outside.png', '..\\outside.png', '/outside.png', 'image.svg', 'x\0.png', null, 'link.png', 'folder.png']) {
      await assert.rejects(localImagePath(imports, name));
    }
    await fs.writeFile(path.join(imports, 'fake.png'), 'not image');
    const store = new ProjectStore(path.join(root, 'projects')); await store.create(9100, 'Invalid image');
    await assert.rejects(store.upload(9100, await localImagePath(imports, 'fake.png'), 'fake.png', true));
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
