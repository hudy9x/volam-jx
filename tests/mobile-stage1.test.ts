import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { isPortraitViewport, isTouchDevice, shouldShowRotateHint } from '../apps/client/src/platform/mobile';

const ROOT = path.resolve(import.meta.dirname, '..');

test('isTouchDevice nhận diện đúng thiết bị cảm ứng vs desktop', () => {
  assert.equal(isTouchDevice({ coarsePointer: true, maxTouchPoints: 5, minSide: 390 }), true);
  assert.equal(isTouchDevice({ coarsePointer: false, maxTouchPoints: 5, minSide: 800 }), true);
  assert.equal(isTouchDevice({ coarsePointer: false, maxTouchPoints: 0, minSide: 1920 }), false);
  assert.equal(isTouchDevice({ coarsePointer: false, maxTouchPoints: 10, minSide: 1440 }), false);
});

test('isPortraitViewport và shouldShowRotateHint chỉ hiện khi touch + dọc + chưa ẩn', () => {
  assert.equal(isPortraitViewport(390, 844), true);
  assert.equal(isPortraitViewport(844, 390), false);

  assert.equal(shouldShowRotateHint(true, 390, 844, false), true);
  assert.equal(shouldShowRotateHint(true, 390, 844, true), false);
  assert.equal(shouldShowRotateHint(true, 844, 390, false), false);
  assert.equal(shouldShowRotateHint(false, 390, 844, false), false);
});

test('manifest.webmanifest và index.html có đủ cấu hình PWA + viewport-fit=cover', () => {
  const manifestPath = path.join(ROOT, 'apps/client/public/manifest.webmanifest');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
    name?: string;
    display?: string;
    orientation?: string;
  };
  assert.equal(manifest.display, 'fullscreen');
  assert.equal(manifest.orientation, 'landscape');
  assert.ok(manifest.name && manifest.name.length > 0);

  const html = fs.readFileSync(path.join(ROOT, 'apps/client/index.html'), 'utf8');
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /user-scalable=no/);
  assert.match(html, /rel="manifest"\s+href="\/manifest\.webmanifest"/);
});
