import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { parseWorldCoords } from '../apps/client/src/ui/hud/minimapCoords.js';

const MAP_SIZE = { width: 25600, height: 16896 };

test('parseWorldCoords accepts valid world x,y and boundary coordinates', () => {
  assert.deepEqual(parseWorldCoords('2312,3493', MAP_SIZE), { x: 2312, y: 3493 });
  assert.deepEqual(parseWorldCoords('  2312 , 3493  ', MAP_SIZE), { x: 2312, y: 3493 });
  assert.deepEqual(parseWorldCoords('0,0', MAP_SIZE), { x: 0, y: 0 });
  assert.deepEqual(parseWorldCoords('25599,16895', MAP_SIZE), { x: 25599, y: 16895 });
});

test('parseWorldCoords rejects out-of-bounds coordinates', () => {
  const outX = parseWorldCoords('25600,0', MAP_SIZE);
  assert.ok('error' in outX);
  assert.match(outX.error, /ngoài phạm vi/);

  const outY = parseWorldCoords('0,16896', MAP_SIZE);
  assert.ok('error' in outY);
  assert.match(outY.error, /ngoài phạm vi/);
});

test('parseWorldCoords rejects empty or malformed input', () => {
  for (const raw of ['', '   ', '2312/3493', '2312 3493', '-10,20', '2312.5,3493', 'abc,123', '1,2,3', '2312,']) {
    const res = parseWorldCoords(raw, MAP_SIZE);
    assert.ok('error' in res, `expected error for ${JSON.stringify(raw)}`);
  }
});

test('minimap hud-pos button opens CoordDialog and Hud plants flag + moves to coordinate', () => {
  const minimapSrc = fs.readFileSync(path.resolve('apps/client/src/ui/hud/minimap.ts'), 'utf8');
  const hudSrc = fs.readFileSync(path.resolve('apps/client/src/ui/hud/Hud.ts'), 'utf8');

  assert.match(minimapSrc, /<button[^>]*id="hud-pos"/);
  assert.match(minimapSrc, /\$\('hud-pos'\)\.addEventListener\('click',\s*\(\)\s*=>\s*handlers\.openCoords\(\)\)/);
  assert.match(hudSrc, /new CoordDialog\(root,\s*\(x,\s*y\)\s*=>\s*\{[\s\S]*?this\.minimap\.plant\(x,\s*y\)[\s\S]*?this\.bigmap\.dirty\(\)[\s\S]*?this\.actions\?\.moveTo\(x,\s*y\)/);
  assert.match(hudSrc, /openCoords:\s*\(\)\s*=>\s*\{\s*if\s*\(this\.currentMeta\)\s*this\.coordDlg\.open\(this\.currentMeta\)/);
});
