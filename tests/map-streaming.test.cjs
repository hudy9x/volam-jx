const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { transformSync } = require('esbuild');

const code = transformSync(fs.readFileSync('apps/client/src/game/map/MapView.ts', 'utf8').replace(/^import .*;\n/gm, ''), { loader: 'ts', format: 'cjs', target: 'es2022' }).code;
const flush = () => new Promise(resolve => setImmediate(resolve));
class Rectangle {
  constructor(x, y, width, height) { Object.assign(this, { x, y, width, height }); }
  get right() { return this.x + this.width; }
  get bottom() { return this.y + this.height; }
}
function fixture({ custom = true, failPreview = false, holdPreview = false } = {}) {
  const pending = [], requests = [], textures = new Map(), images = [];
  let previewRequest;
  class Image {
    width = 512; height = 512;
    decoded = false;
    async decode() { await flush(); this.decoded = true; }
    set src(url) {
      requests.push(url);
      if (url.endsWith('minimap.webp')) {
        this.width = this.height = 512; previewRequest = this;
        if (!holdPreview) setImmediate(() => failPreview ? this.onerror() : this.onload());
      } else pending.push(this);
    }
  }
  const scene = {
    cameras: { main: { width: 1280, height: 720, zoom: 1 } },
    textures: { exists: key => textures.has(key), addImage: (key, image) => { assert.equal(image.decoded, true, 'decode must finish before GPU upload'); textures.set(key, image); }, remove: key => textures.delete(key) },
    add: { image(x, y, key) {
      const source = textures.get(key);
      const image = { x, y, key, width: source.width, height: source.height, visible: true, destroyed: false,
        setOrigin() { return this; }, setDepth(depth) { this.depth = depth; return this; },
        setDisplaySize(width, height) { this.width = width; this.height = height; return this; },
        setVisible(visible) { this.visible = visible; return this; }, destroy() { this.destroyed = true; },
      }; images.push(image); return image;
    } },
  };
  const module = { exports: {} };
  vm.runInNewContext(code, { module, exports: module.exports, Phaser: { Geom: { Rectangle } }, Image, assetUrl: url => url,
    Uint8Array, atob, console: { warn() {} }, fetch: async () => ({ ok: true, json: async () => ({ id: 9100, width: 4096, height: 4096, cols: 8, rows: 8, regionSize: 512, chunk: 4, regions: Buffer.alloc(8, 255).toString('base64'), chunks: [] }) }),
  });
  const view = new module.exports.MapView(scene, { id: 9100, assets: '/assets/maps/9100/r1-test', ...(custom ? { customBuild: 'r1-test' } : {}) });
  const drain = async () => { while (pending.length) { for (const image of pending.splice(0)) image.onload(); await flush(); } };
  return { view, pending, requests, textures, images, drain, get previewRequest() { return previewRequest; } };
}

test('custom ground becomes playable on preview, streams only the camera area, and hides preview once sharp', async () => {
  const f = fixture(); await f.view.ready(2048, 2048);
  const preview = f.images.find(image => image.key.endsWith('-preview'));
  assert.ok(preview); assert.equal(preview.width, 4096); assert.equal(preview.height, 4096);
  assert.ok(preview.depth < -1e7); assert.ok(f.pending.length > 0 && f.pending.length <= 6);
  assert.ok(f.pending.length + f.view.queue.length < 64, 'must not request all map regions');
  const area = new Rectangle(1408, 1688, 1280, 720);
  f.view.update(area); assert.equal(preview.visible, true);
  await f.drain(); f.view.update(area); assert.equal(preview.visible, false);
  // A pending region just ahead of the camera must be covered before its first pixels enter view.
  f.view.update(new Rectangle(2295, 1688, 1280, 720)); assert.equal(preview.visible, true);
  f.view.update(new Rectangle(2307, 1688, 1280, 720)); assert.equal(preview.visible, true);
  await f.drain(); f.view.update(new Rectangle(2307, 1688, 1280, 720)); assert.equal(preview.visible, false);
  // A fresh area uses preview immediately while its detail is still in flight.
  const far = new Rectangle(0, 0, 1280, 720);
  f.view.update(far); assert.equal(preview.visible, true);
  await f.drain(); f.view.update(far); assert.equal(preview.visible, false);
  f.view.destroy(); assert.equal(f.textures.size, 0); assert.ok(f.images.every(image => image.destroyed));
});

test('original maps keep blocking until detail is loaded and never request a preview', async () => {
  const f = fixture({ custom: false }); let ready = false;
  const loading = f.view.ready(2048, 2048).then(() => { ready = true; });
  await flush(); assert.equal(ready, false);
  await f.drain(); await loading; assert.equal(ready, true);
  assert.ok(f.requests.every(url => !url.endsWith('minimap.webp'))); f.view.destroy();
});

test('failed custom preview falls back to waiting for native detail', async () => {
  const f = fixture({ failPreview: true }); let ready = false;
  const loading = f.view.ready(2048, 2048).then(() => { ready = true; });
  await flush(); await flush(); assert.equal(ready, false);
  await f.drain(); await loading; assert.equal(ready, true);
  assert.ok(f.images.every(image => !image.key.endsWith('-preview'))); f.view.destroy();
});

test('leaving while preview is loading cannot create late textures or start background region work', async () => {
  const f = fixture({ holdPreview: true }); const loading = f.view.ready(2048, 2048);
  await flush(); assert.ok(f.previewRequest); f.view.destroy(); f.previewRequest.onload(); await loading;
  assert.equal(f.textures.size, 0); assert.equal(f.images.length, 0); assert.equal(f.pending.length, 0);
});
