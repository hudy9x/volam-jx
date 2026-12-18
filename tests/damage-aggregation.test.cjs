const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const { transformSync } = require(process.cwd() + '/node_modules/esbuild');
const { coalesceHitEvents } = require('../apps/server/src/world/World.ts');

function loadEffectsModule() {
  const raw = fs.readFileSync('apps/client/src/game/fx/Effects.ts', 'utf8');
  const js = transformSync(raw, { loader: 'ts', format: 'cjs' }).code;
  const mod = { exports: {} };
  const fakeRequire = id => {
    if (id === 'phaser') return { default: { GameObjects: { RetroFont: { Parse: () => ({}) } } } };
    if (id === '@vltk/shared') return { getSkill: () => undefined };
    if (id === '../display') return { ui: x => x, uiPx: x => `${x}px`, textResolution: () => 2, zoomPlate: () => ({ textScale: 1 }) };
    if (id === './SkillFx') return { SkillFx: class { handle() { return false; } update() {} setCrowdLod() {} destroy() {} } };
    if (id === '../audio/fxSounds') return { fxSound: () => {} };
    return {};
  };
  vm.runInNewContext(js, { module: mod, exports: mod.exports, require: fakeRequire, Math, Map, RegExp, Number });
  return mod.exports;
}

const {
  DMG_AGG_WINDOW_MS,
  DMG_COLOR_CRIT,
  DMG_COLOR_DOT,
  DMG_COLOR_NORMAL,
  Effects,
  resolveDamageColor,
} = loadEffectsModule();

test('coalesceHitEvents merges same-(id, kind) hits in a tick without mixing crit/dot/miss', () => {
  const events = [
    { t: 'hit', id: 'm1', dmg: 120 },
    { t: 'hit', id: 'm1', dmg: 80, fatal: true },
    { t: 'hit', id: 'm1', dmg: 300, crit: true },
    { t: 'hit', id: 'm1', dmg: 200, crit: true },
    { t: 'hit', id: 'm1', dmg: 50, dot: true },
    { t: 'hit', id: 'm1', dmg: 40, dot: true },
    { t: 'hit', id: 'm1', dmg: 0, miss: true },
    { t: 'hit', id: 'm2', dmg: 99 },
  ];

  const merged = coalesceHitEvents(events);
  assert.equal(merged.length, 5);
  assert.deepEqual(merged[0], { t: 'hit', id: 'm1', dmg: 200, fatal: true });
  assert.deepEqual(merged[1], { t: 'hit', id: 'm1', dmg: 500, crit: true });
  assert.deepEqual(merged[2], { t: 'hit', id: 'm1', dmg: 90, dot: true });
  assert.deepEqual(merged[3], { t: 'hit', id: 'm1', dmg: 0, miss: true });
  assert.deepEqual(merged[4], { t: 'hit', id: 'm2', dmg: 99 });
});

test('resolveDamageColor uses red for normal, orange for crit, and green for dot', () => {
  assert.equal(DMG_COLOR_CRIT, '#ff8c1a');
  assert.equal(resolveDamageColor(false, false), DMG_COLOR_NORMAL);
  assert.equal(resolveDamageColor(true, false), DMG_COLOR_CRIT);
  assert.equal(resolveDamageColor(false, true), DMG_COLOR_DOT);
  assert.equal(resolveDamageColor(true, true), DMG_COLOR_DOT);
});

test('Effects aggregates damage over 180ms window and flushes immediately on die', () => {
  const spawned = [];
  const makeObj = (text, color, fontStyle) => {
    const obj = {
      text,
      color,
      fontStyle,
      setOrigin() { return obj; },
      setDepth() { return obj; },
      setScale() { return obj; },
      setAlpha() { return obj; },
      setVisible() { return obj; },
      setPosition() { return obj; },
      setText(v) { obj.text = v; return obj; },
      setFontSize() { return obj; },
      setColor(c) { obj.color = c; return obj; },
      setY() { return obj; },
      destroy() {},
    };
    return obj;
  };

  const scene = {
    cache: { bitmapFont: { exists: () => false } },
    add: {
      text: (_x, _y, value, style) => {
        const item = { text: value, color: style.color, fontStyle: style.fontStyle };
        spawned.push(item);
        return makeObj(value, style.color, style.fontStyle);
      },
    },
  };

  const views = new Map([
    ['m1', { id: 'm1', x: 100, y: 100, headY: 60, state: { kind: 'monster', sprite: '', gender: 'male', mounted: false } }],
  ]);

  const fx = new Effects(scene, views, 'self1', () => {});

  fx.handle([
    { t: 'hit', id: 'm1', dmg: 150 },
    { t: 'hit', id: 'm1', dmg: 250 },
    { t: 'hit', id: 'm1', dmg: 400, crit: true },
  ]);
  assert.equal(spawned.length, 0, 'must wait for aggregation window before spawning');

  fx.update(DMG_AGG_WINDOW_MS / 2);
  fx.handle([{ t: 'hit', id: 'm1', dmg: 100 }]);
  assert.equal(spawned.length, 0, 'still inside 180ms window');

  fx.update(DMG_AGG_WINDOW_MS / 2);
  assert.equal(spawned.length, 2, 'normal and crit flush separately at 180ms');
  const norm = spawned.find(s => s.text === '500');
  const crit = spawned.find(s => s.text === '400!');
  assert.ok(norm, 'normal hits summed to 500');
  assert.equal(norm.color, DMG_COLOR_NORMAL);
  assert.equal(norm.fontStyle, 'normal');
  assert.ok(crit, 'crit hit shown as 400!');
  assert.equal(crit.color, DMG_COLOR_CRIT);

  fx.handle([
    { t: 'hit', id: 'm1', dmg: 333, fatal: true },
    { t: 'die', id: 'm1' },
  ]);
  assert.equal(spawned.length, 4, 'fatal label and pending damage flush on die');
  assert.equal(spawned[2].text, 'Chí tử!');
  assert.equal(spawned[2].color, DMG_COLOR_CRIT);
  assert.equal(spawned[3].text, '333');
});

test('Effects never shows damage numbers on players (self or PK), only on monsters', () => {
  const spawned = [];
  const makeObj = text => {
    const obj = {
      text,
      setOrigin() { return obj; },
      setDepth() { return obj; },
      setScale() { return obj; },
      setAlpha() { return obj; },
      setVisible() { return obj; },
      setPosition() { return obj; },
      setText(v) { obj.text = v; return obj; },
      setFontSize() { return obj; },
      setColor() { return obj; },
      setY() { return obj; },
      destroy() {},
    };
    return obj;
  };
  const scene = {
    cache: { bitmapFont: { exists: () => false } },
    add: {
      text: (_x, _y, value) => { spawned.push(value); return makeObj(value); },
    },
  };
  const views = new Map([
    ['self1', { id: 'self1', x: 100, y: 100, headY: 60, state: { kind: 'player', sprite: '', gender: 'male', mounted: false } }],
    ['p2', { id: 'p2', x: 120, y: 100, headY: 60, state: { kind: 'player', sprite: '', gender: 'male', mounted: false } }],
    ['m1', { id: 'm1', x: 140, y: 100, headY: 60, state: { kind: 'monster', sprite: '', gender: 'male', mounted: false } }],
  ]);
  const fx = new Effects(scene, views, 'self1', () => {});

  fx.handle([
    { t: 'hit', id: 'self1', dmg: 200, crit: true, fatal: true },
    { t: 'hit', id: 'p2', dmg: 350 },
    { t: 'hit', id: 'p2', dmg: 0, miss: true },
    { t: 'hit', id: 'm1', dmg: 180 },
  ]);
  fx.update(DMG_AGG_WINDOW_MS);
  assert.deepEqual(spawned, ['180'], 'only monster hit renders');

  fx.setShowDamageNumbers(false);
  fx.handle([{ t: 'hit', id: 'm1', dmg: 999 }]);
  fx.update(DMG_AGG_WINDOW_MS);
  assert.deepEqual(spawned, ['180'], 'monster damage hides when showDamageNumbers is false');
});
