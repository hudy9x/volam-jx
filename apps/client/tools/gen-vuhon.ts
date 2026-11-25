/**
 * Extracts Vũ Hồn (武魂堂 / vuhontang) assets & data from volam-3005 (updatejx15.pak + Client/Settings + Server/script/skill)
 * into standalone overlay *.gen.ts files so the 12 existing factions remain untouched.
 *
 *   VOLAM_3005=/Users/hudy/ws/volam-3005 JX_CLIENT=/Users/hudy/ws/volam-shxt/Client_VLTK_SHXT npm run gen:vuhon -w @vltk/client
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { PakReader } from './jx/pak.js';
import { readLuaTable, type LuaTable, type LuaValue } from './jx/lua.js';
import { decodeSpr, unionBox } from './jx/spr.js';
import { tcvn3 } from './jx/source.js';
import { resolveAny } from './jx/hashindex.js';
import { updateManifest } from './jx/manifest.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLIENT = path.resolve(HERE, '..');
const PUBLIC = path.join(CLIENT, 'public/assets');
const SHARED = path.resolve(CLIENT, '../../packages/shared/src');
const VOLAM_3005 = path.resolve(process.env.VOLAM_3005 ?? '/Users/hudy/ws/volam-3005');
const SETTINGS = path.join(VOLAM_3005, 'Client/Settings');
const SERVER_SKILLS = path.join(VOLAM_3005, 'Server/script/skill');
const MAX_TEX = 4096;
const CONCURRENCY = 8;
const FORCE = process.argv.includes('--force');

const gbk = new TextDecoder('gbk');
const pak15 = new PakReader(path.join(VOLAM_3005, 'Client/data/updatejx15.pak'));
const pak16 = new PakReader(path.join(VOLAM_3005, 'Client/data/updatejx16.pak'));

// ======================= helpers =======================

const npcresByGbk = new Map<string, string>();
for (const f of fs.readdirSync(path.join(SETTINGS, 'npcres'))) {
  npcresByGbk.set(gbk.decode(Buffer.from(f, 'latin1')), path.join(SETTINGS, 'npcres', f));
}

function readTextTable(filePath: string): { header: string[]; latin: string[][]; gbk: string[][] } {
  const buf = fs.readFileSync(filePath);
  const split = (s: string) => s.split(/\r?\n/).filter(Boolean).map(l => l.split('\t'));
  const latin = split(buf.toString('latin1'));
  const g = split(gbk.decode(buf));
  return { header: latin[0].map(s => s.trim()), latin: latin.slice(1), gbk: g.slice(1) };
}

function readSprBuffer(gamePath: string): Buffer | null {
  const norm = gamePath.trim().replace(/\//g, '\\').replace(/^([^\\])/, '\\$1');
  const fromPak15 = pak15.readSpr(norm);
  if (fromPak15) return fromPak15;
  const fromPak16 = pak16.readSpr(norm);
  if (fromPak16) return fromPak16;
  const fromShxt = resolveAny(norm);
  if (fromShxt && fs.existsSync(fromShxt)) return fs.readFileSync(fromShxt);
  return null;
}

const jobs: Array<() => Promise<void>> = [];
async function runJobs(): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      await job();
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  jobs.length = 0;
}

// ======================= 1. Skills & Missiles & FX =======================

const SK = readTextTable(path.join(SETTINGS, 'Skills.txt'));
const MS = readTextTable(path.join(SETTINGS, 'Missles.txt'));
const skCol = (n: string) => SK.header.indexOf(n);
const msCol = (n: string) => MS.header.indexOf(n);
const skCell = (r: number, n: string, asGbk = false) => ((asGbk ? SK.gbk : SK.latin)[r]?.[skCol(n)] ?? '').trim();
const skNum = (r: number, n: string, fb = 0) => { const v = skCell(r, n); const x = Number(v); return v !== '' && Number.isFinite(x) ? x : fb; };
const msCell = (r: number, n: string, asGbk = false) => ((asGbk ? MS.gbk : MS.latin)[r]?.[msCol(n)] ?? '').trim();
const msNum = (r: number, n: string, fb = 0) => { const v = msCell(r, n); const x = Number(v); return v !== '' && Number.isFinite(x) ? x : fb; };

const whLua = readLuaTable(fs.readFileSync(path.join(SERVER_SKILLS, 'wuhuntang.lua'), 'latin1'), 'SKILLS');
const advLua = readLuaTable(fs.readFileSync(path.join(SERVER_SKILLS, 'advancedskill.lua'), 'latin1'), 'SKILLS');

type Curve = [number, number][];
function toCurve(v: LuaValue): Curve | null {
  if (!v || typeof v !== 'object') return null;
  const pts: Curve = [];
  for (let i = 1; v[String(i)] !== undefined; i++) {
    const p = v[String(i)];
    if (p && typeof p === 'object' && typeof p['1'] === 'number' && typeof p['2'] === 'number') pts.push([p['1'], p['2']]);
  }
  return pts.length ? pts : null;
}
function toAttr(v: LuaValue): [Curve | null, Curve | null, Curve | null] | null {
  if (!v || typeof v !== 'object') return null;
  const a: [Curve | null, Curve | null, Curve | null] = [toCurve(v['1']), toCurve(v['2']), toCurve(v['3'])];
  return a.some(Boolean) ? a : null;
}

const fxMeta: Record<string, number[]> = {};
const queuedFx = new Set<string>();

function queueFxSheet(gamePath: string, key: string, opts?: { forceDirs?: number; centerIfZero?: boolean }): string | null {
  if (queuedFx.has(key)) return key;
  const buf = readSprBuffer(gamePath);
  if (!buf) {
    console.warn(`  [warn] missing fx spr: ${gamePath}`);
    return null;
  }
  queuedFx.add(key);
  const spr = decodeSpr(buf);
  const dirs = opts?.forceDirs ?? spr.directions;
  const per = Math.max(1, Math.floor(spr.frames.length / dirs));
  const used = spr.frames.slice(0, per * dirs);
  const box = unionBox(used);
  const cols = Math.max(1, Math.min(per, Math.floor(MAX_TEX / box.w)));
  const rowsPerPage = Math.max(1, Math.floor(MAX_TEX / box.h));
  const pp = cols * rowsPerPage;
  const total = per * dirs;
  const pages = Math.max(1, Math.ceil(total / pp));
  const cxSpr = opts?.centerIfZero && spr.centerX === 0 && spr.centerY === 0 ? Math.floor(spr.width / 2) : spr.centerX;
  const cySpr = opts?.centerIfZero && spr.centerX === 0 && spr.centerY === 0 ? Math.floor(spr.height / 2) : spr.centerY;
  const meta = [box.w, box.h, box.x - cxSpr, box.y - cySpr, per, dirs, cols, spr.additive ? 1 : 0, spr.interval, pages];
  fxMeta[key] = meta;

  const firstOut = path.join(PUBLIC, `${key}.webp`);
  if (!FORCE && fs.existsSync(firstOut)) return key;

  jobs.push(async () => {
    for (let p = 0; p < pages; p++) {
      const start = p * pp;
      const count = Math.min(pp, total - start);
      const rows = Math.ceil(count / cols);
      const W = Math.min(count, cols) * box.w;
      const H = rows * box.h;
      const px = Buffer.alloc(W * H * 4);
      for (let i = 0; i < count; i++) {
        const fr = used[start + i];
        if (!fr?.w) continue;
        const cx = (i % cols) * box.w + fr.x - box.x;
        const cy = Math.floor(i / cols) * box.h + fr.y - box.y;
        for (let y = 0; y < fr.h; y++) {
          const src = y * fr.w * 4;
          px.set(fr.rgba.subarray(src, src + fr.w * 4), ((cy + y) * W + cx) * 4);
        }
      }
      const out = path.join(PUBLIC, `${key}${p ? `.${p}` : ''}.webp`);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      await sharp(px, { raw: { width: W, height: H, channels: 4 } }).webp({ lossless: true, effort: 4 }).toFile(out);
    }
  });
  return key;
}

function queueIcon(gamePath: string, key: string): string | null {
  const out = path.join(PUBLIC, `${key}.webp`);
  if (!FORCE && fs.existsSync(out)) return key;
  const buf = readSprBuffer(gamePath);
  if (!buf) {
    console.warn(`  [warn] missing icon spr: ${gamePath}`);
    return null;
  }
  const spr = decodeSpr(buf);
  const fr = spr.frames[0];
  if (!fr?.w || !fr?.h) return null;
  jobs.push(async () => {
    const W = spr.width || fr.w;
    const H = spr.height || fr.h;
    const px = Buffer.alloc(W * H * 4);
    for (let y = 0; y < fr.h; y++) {
      const dy = fr.y + y;
      if (dy < 0 || dy >= H) continue;
      for (let x = 0; x < fr.w; x++) {
        const dx = fr.x + x;
        if (dx < 0 || dx >= W) continue;
        const s = (y * fr.w + x) * 4;
        const d = (dy * W + dx) * 4;
        px[d] = fr.rgba[s]; px[d + 1] = fr.rgba[s + 1]; px[d + 2] = fr.rgba[s + 2]; px[d + 3] = fr.rgba[s + 3];
      }
    }
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await sharp(px, { raw: { width: W, height: H, channels: 4 } }).webp({ lossless: true, effort: 4 }).toFile(out);
  });
  return key;
}

const STATE_FX_MAP: Record<number, { spr: string; key: string; at: 'head' | 'body' | 'foot' }> = {
  234: { spr: '\\spr\\skill\\wuhuntang\\武穆遗志虚影出现.spr', key: 'skill/vuhon/st_234', at: 'body' },
  235: { spr: '\\spr\\skill\\wuhuntang\\精忠报国.spr', key: 'skill/vuhon/st_235', at: 'body' },
  237: { spr: '\\spr\\skill\\wuhuntang\\忠武流风.spr', key: 'skill/vuhon/st_237', at: 'foot' },
  238: { spr: '\\spr\\skill\\wuhuntang\\掉血BUFF.spr', key: 'skill/vuhon/st_238', at: 'body' },
  239: { spr: '\\spr\\skill\\wuhuntang\\减速状态.spr', key: 'skill/vuhon/st_239', at: 'head' },
  240: { spr: '\\spr\\skill\\wuhuntang\\减速状态.spr', key: 'skill/vuhon/st_239', at: 'head' },
};

// Missile direction overrides (M523 & M527 header D=1 but AnimFileInfo = 192,16,3 / 160,16,3)
const MISSILE_FORCE_DIRS: Record<number, number> = { 523: 16, 527: 16 };

// Extract Vũ Hồn missiles
const vuhonMissiles: any[] = [];
const neededMissileIds = new Set([523, 525, 526, 527, 528, 529, 531, 574, 575, 576, 577, 578, 579, 580]);

for (let r = 0; r < MS.latin.length; r++) {
  const id = msNum(r, 'MissleId', NaN);
  if (!neededMissileIds.has(id)) continue;
  const move = msNum(r, 'MoveKind');
  const height = msNum(r, 'MissleHeight');
  const collide = msNum(r, 'CollidRange', 1);
  const rangeDmg = msNum(r, 'IsRangeDmg') === 1;
  const dmgRange = msNum(r, 'DmgRange');
  const dmgInterval = msNum(r, 'DmgInterval');
  const life = msNum(r, 'LifeTime', 1);
  const speed = msNum(r, 'Speed');
  const zSpeed = msNum(r, 'ZSpeed');
  const zAcc = msNum(r, 'ZAcc');
  const loop = msNum(r, 'LoopPlay') === 1;
  const colVanish = msNum(r, 'ColVanish') === 1;
  const autoExplode = msNum(r, 'AutoExplode') === 1;

  const fx: Record<string, { key: string; tpf: number }> = {};
  const slots: Array<[string, string, string]> = [
    ['wait', 'AnimFile1', 'AnimFileInfo1'],
    ['fly', 'AnimFile2', 'AnimFileInfo2'],
    ['vanish', 'AnimFile3', 'AnimFileInfo3'],
    ['collide', 'AnimFile4', 'AnimFileInfo4'],
  ];
  for (const [slot, fCol, infoCol] of slots) {
    const sprPath = msCell(r, fCol, true);
    if (!sprPath) continue;
    const info = msCell(r, infoCol).split(',').map(Number);
    const tpf = info[2] > 0 ? info[2] : 1;
    const forceDirs = slot === 'fly' ? MISSILE_FORCE_DIRS[id] : undefined;
    const key = queueFxSheet(sprPath, `skill/vuhon/m${id}_${slot}`, {
      ...(forceDirs ? { forceDirs } : {}),
      ...(id === 529 && slot === 'fly' ? { centerIfZero: true } : {}),
    });
    if (key) fx[slot] = { key, tpf };
  }

  const m: any = { id, name: tcvn3(msCell(r, 'MissleName')) || `m${id}` };
  if (move) m.move = move;
  if (height) m.height = height;
  if (collide !== 1) m.collide = collide;
  if (rangeDmg) m.rangeDmg = true;
  if (dmgRange) m.dmgRange = dmgRange;
  if (dmgInterval) m.dmgInterval = dmgInterval;
  if (life) m.life = life;
  if (speed) m.speed = speed;
  if (zSpeed) m.zSpeed = zSpeed;
  if (zAcc) m.zAcc = zAcc;
  if (loop) m.loop = true;
  if (colVanish) m.colVanish = true;
  if (autoExplode) m.autoExplode = true;
  if (Object.keys(fx).length) m.fx = fx;
  vuhonMissiles.push(m);
}

const VUHON_SKILL_IDS = new Set([
  1733, 1734, 1963, 1964, 1965, 1966, 1967, 1968, 1969, 1970,
  1971, 1972, 1973, 1974, 1975, 1976, 1977, 1978, 1979, 1980,
  1981, 1982, 1983, 1984, 1985, 1986, 1987, 1988, 1989, 1990,
  1991, 1992,
]);

const vuhonSkills: any[] = [];
for (let r = 0; r < SK.latin.length; r++) {
  const id = skNum(r, 'SkillId', NaN);
  if (!VUHON_SKILL_IDS.has(id)) continue;
  const name = tcvn3(skCell(r, 'SkillName')).trim();
  const desc = tcvn3(skCell(r, 'SkillDesc')).trim();
  const style = skNum(r, 'SkillStyle');
  const form = skNum(r, 'MisslesForm');
  const gen = skNum(r, 'MslsGenerate');
  const genData = skNum(r, 'MslsGenerateData');
  const child = skNum(r, 'ChildSkillId');
  const childNum = skNum(r, 'ChildSkillNum');
  const childLevel = skNum(r, 'ChildSkillLevel');
  const anim = skNum(r, 'CharAnimId');
  const radius = skNum(r, 'AttackRadius');
  const wait = skNum(r, 'WaitTime');
  const cooldown = skNum(r, 'TimePerCast');
  const melee = skNum(r, 'IsMelee') === 1;
  const weapon = skNum(r, 'EqtLimit', -2);
  const noHorse = skNum(r, 'HorseLimit') === 1;
  const p1 = skNum(r, 'Param1');
  const p2 = skNum(r, 'Param2');
  const series = skNum(r, 'Series', -1);
  const maxLevel = skNum(r, 'MaxLevel');
  const reqLevel = skNum(r, 'ReqLevel');
  const target = (skNum(r, 'TargetEnemy') ? 1 : 0) | (skNum(r, 'TargetAlly') ? 2 : 0) | (skNum(r, 'TargetSelf') ? 4 : 0);
  const aura = skNum(r, 'IsAura') === 1;
  const physical = skNum(r, 'IsPhysical') === 1;
  const costType = skNum(r, 'SkillCostType');
  const attrib = skNum(r, 'Attrib');
  const expSkill = skNum(r, 'IsExpSkill') === 1;
  const useAR = skNum(r, 'IsUseAR') === 1;
  const doHurt = skNum(r, 'DoHurt');

  const events: Record<string, number> = {};
  const startEv = skNum(r, 'StartEvent') ? skNum(r, 'StartSkillId') : 0;
  const flyEv = skNum(r, 'FlyEvent') ? skNum(r, 'FlySkillId') : 0;
  const flyTicks = skNum(r, 'FlyEventTime');
  const colEv = skNum(r, 'CollideEvent') ? skNum(r, 'CollidSkillId') : 0;
  const vanEv = skNum(r, 'VanishedEvent') ? skNum(r, 'VanishedSkillId') : 0;
  if (startEv) events.start = startEv;
  if (flyEv) { events.fly = flyEv; if (flyTicks) events.flyTicks = flyTicks; }
  if (colEv) events.collide = colEv;
  if (vanEv) events.vanish = vanEv;

  const preSpr = skCell(r, 'PreCastSpr', true);
  let pre: string | undefined;
  if (preSpr) {
    pre = queueFxSheet(preSpr, `skill/vuhon/pre_${id}`) ?? undefined;
  }

  const iconSpr = skCell(r, 'SkillIcon', true);
  let icon: string | undefined;
  if (iconSpr && iconSpr.toLowerCase().endsWith('.spr')) {
    icon = queueIcon(iconSpr, `skill/vuhon/ic_${id}`) ?? undefined;
  }

  const stateId = skNum(r, 'StateSpecialId');
  let stateFx: { key: string; at: 'head' | 'body' | 'foot' } | undefined;
  if (stateId && STATE_FX_MAP[stateId]) {
    const info = STATE_FX_MAP[stateId];
    const k = queueFxSheet(info.spr, info.key);
    if (k) stateFx = { key: k, at: info.at };
  }

  const scriptPath = skCell(r, 'LvlSetScript').toLowerCase();
  const luaTable: LuaTable | null = scriptPath.includes('advancedskill') ? advLua : scriptPath.includes('wuhuntang') ? whLua : null;
  const attrs: Record<string, [Curve | null, Curve | null, Curve | null]> = {};
  if (luaTable) {
    for (let i = 1; i <= 20; i++) {
      const attrName = skCell(r, `LvlSetting${i}`);
      const dataKey = skCell(r, `LvlData${i}`);
      if (!attrName || !dataKey) continue;
      if (attrName === 'skill_desc' || attrName === 'addskillexp1') continue;
      const entry = luaTable[dataKey];
      if (!entry || typeof entry !== 'object') continue;
      const curve = toAttr(entry[attrName]);
      if (curve) attrs[attrName] = curve;
    }
  }

  const s: any = { id, name, style };
  if (desc) s.desc = desc;
  if (form) s.form = form;
  if (gen) s.gen = gen;
  if (genData) s.genData = genData;
  if (child) s.child = child;
  if (childNum) s.childNum = childNum;
  if (childLevel) s.childLevel = childLevel;
  if (anim) s.anim = anim;
  if (radius) s.radius = radius;
  if (wait) s.wait = wait;
  if (cooldown) s.cooldown = cooldown;
  if (melee) s.melee = true;
  if (weapon !== -2) s.weapon = weapon;
  if (noHorse) s.noHorse = true;
  if (p1) s.p1 = p1;
  if (p2) s.p2 = p2;
  if (series >= 0) s.series = series;
  if (maxLevel) s.maxLevel = maxLevel;
  if (reqLevel) s.reqLevel = reqLevel;
  if (target) s.target = target;
  if (aura) s.aura = true;
  if (physical) s.physical = true;
  if (costType) s.costType = costType;
  if (Object.keys(events).length) s.events = events;
  if (pre) s.pre = pre;
  if (icon) s.icon = icon;
  if (stateFx) s.stateFx = stateFx;
  if (Object.keys(attrs).length) s.attrs = attrs;
  if (attrib) s.attrib = attrib;
  if (expSkill) s.expSkill = true;
  if (useAR) s.useAR = true;
  if (doHurt) s.doHurt = doHurt;
  vuhonSkills.push(s);
}

const LEARN = [
  { label: 'Cấp 10', level: 10, skills: [1734, 1975, 1733, 1964] },
  { label: 'Cấp 20', level: 20, skills: [1976] },
  { label: 'Cấp 30', level: 30, skills: [1977, 1965] },
  { label: 'Cấp 40', level: 40, skills: [1979, 1963] },
  { label: 'Cấp 50', level: 50, skills: [1980] },
  { label: 'Cấp 60', level: 60, skills: [1981, 1971] },
  { label: 'Trấn phái', level: 60, skills: [1982] },
  { label: 'Cấp 90', level: 90, skills: [1983, 1967] },
  { label: 'Cấp 120', level: 120, skills: [1984] },
  { label: 'Cấp 150', level: 150, skills: [1985, 1969] },
  { label: 'Cấp 180', level: 180, skills: [1986] },
];

// ======================= 2. Vũ Hồn Weapons (melee-7-1..10 & melee-8-1..10) =======================

const MW = readTextTable(path.join(SETTINGS, 'item/meleeweapon.txt'));
const vuhonItems: any[] = [];
const SHIELD_SPRS: Array<[string, string]> = [
  ['\\spr\\item\\equip\\closeweapon\\obj-shield01.spr', 'items/obj-shield01'],
  ['\\spr\\item\\equip\\closeweapon\\obj-shield02.spr', 'items/obj-shield02'],
  ['\\spr\\item\\equip\\closeweapon\\obj-shield03.spr', 'items/obj-shield03'],
  ['\\spr\\item\\equip\\closeweapon\\obj-shield04.spr', 'items/obj-shield04'],
  ['\\spr\\item\\equip\\closeweapon\\obj-shield05.spr', 'items/obj-shield05'],
];
const shieldIcons = SHIELD_SPRS.map(([spr, key]) => queueIcon(spr, key) ?? 'items/obj-shield01');
const shieldIconForLevel = (lv: number) => shieldIcons[Math.min(shieldIcons.length - 1, Math.floor((lv - 1) / 2))];

const BLADE_SHIELD_LOOKS = [243, 243, 235, 235, 237, 237, 239, 239, 241, 246];
const SHIELD_BLADE_LOOKS = [244, 244, 236, 236, 238, 238, 240, 240, 242, 245];

const ATTR_CODE_MAP: Record<number, string> = {
  28: 'attackrating_v',
  29: 'weapondamagemin_v',
  30: 'weapondamagemax_v',
  31: 'durability_v',
  32: 'requirestr',
  33: 'requiredex',
  36: 'requirelevel',
  39: 'requiremenpai',
  167: 'attackspeed_v',
};

for (let i = 0; i < MW.latin.length; i++) {
  const r = MW.latin[i];
  const particular = Number(r[3]);
  const level = Number(r[11]);
  if ((particular !== 7 && particular !== 8) || !(level >= 1 && level <= 10)) continue;
  const num = (c: number) => parseInt((r[c] ?? '').trim(), 10);
  const price = num(10) || level * 600;
  const w = num(6) || 2;
  const h = num(7) || 4;
  const name = tcvn3((r[0] ?? '').trim()) || (particular === 7 ? `Đao Thuẫn cấp ${level}` : `Thuẫn Đao cấp ${level}`);
  const desc = tcvn3((r[8] ?? '').replace(/^"|"$/g, '')).trim();

  const base: [string, number, number][] = [];
  for (let b = 0; b < 7; b++) {
    const code = num(12 + b * 3);
    const min = num(13 + b * 3);
    const max = num(14 + b * 3);
    const key = ATTR_CODE_MAP[code];
    if (key && Number.isFinite(min) && Number.isFinite(max)) base.push([key, min, max]);
  }
  const req: [string, number][] = [];
  for (let q = 0; q < 6; q++) {
    const code = num(33 + q * 2);
    const val = num(34 + q * 2);
    const key = ATTR_CODE_MAP[code];
    if (key && Number.isFinite(val) && (key !== 'requirelevel' || val > 0)) req.push([key, val]);
  }

  vuhonItems.push({
    id: `melee-${particular}-${level}`,
    kind: 'melee',
    type: particular,
    level,
    name: level === 1 ? name : `${name} (Cấp ${level})`,
    icon: shieldIconForLevel(level),
    price,
    size: [w, h],
    desc: desc || 'Binh khí song thủ Đao Thuẫn của Vũ Hồn Phái.',
    base,
    req,
    look: (particular === 7 ? BLADE_SHIELD_LOOKS : SHIELD_BLADE_LOOKS)[level - 1],
  });
}

// ======================= 3. Character Paper-Doll (SwordShieldW + ShieldSwordW) =======================

type Sx = 'm' | 'f';
const ASSOC_KEYS: Record<string, string> = {
  FightStand: 'stand', NormalStand1: 'idle', NormalStand2: 'idle2', FightRun: 'run', NormalRun: 'townRun',
  Wound: 'wound', Die: 'die', Attack1: 'attack1', Attack2: 'attack2', Magic: 'magic', JunpFly: 'jump', JumpFly: 'jump',
};

const PARTS = [
  { id: 0, m: '男主角头部.txt', f: '女主角头部.txt', slot: 'helm' },
  { id: 1, m: '男主角发型.txt', f: '女主角发型.txt', slot: 'helm' },
  { id: 4, m: '男主角肩膀.txt', f: '女主角肩膀.txt', slot: 'armor' },
  { id: 5, m: '男主角躯体.txt', f: '女主角躯体.txt', slot: 'armor' },
  { id: 6, m: '男主角左手.txt', f: '女主角左手.txt', slot: 'armor' },
  { id: 7, m: '男主角右手.txt', f: '女主角右手.txt', slot: 'armor' },
  { id: 8, m: '男主角左手武器.txt', f: '女主角左手武器.txt', slot: 'weapon' },
  { id: 9, m: '男主角右手武器.txt', f: '女主角右手武器.txt', slot: 'weapon' },
] as const;

const charSheets: Record<string, [number, number, number, number, number, number, number]> = {};
const queuedChar = new Set<string>();

function queueCharSheet(folder: string, sprName: string): string | null {
  if (!sprName || !sprName.toLowerCase().endsWith('.spr')) return null;
  const base = sprName.replace(/\.spr$/i, '').toLowerCase();
  const key = `char/${folder}/${base}`;
  if (queuedChar.has(key)) return key;
  const gamePath = `\\spr\\npcres\\${folder}\\${sprName}`;
  const buf = readSprBuffer(gamePath);
  if (!buf) return null;
  queuedChar.add(key);
  const spr = decodeSpr(buf);
  const dirs = spr.directions;
  const per = Math.max(1, Math.floor(spr.frames.length / dirs));
  const used = spr.frames.slice(0, per * dirs);
  const box = unionBox(used);
  const cols = Math.max(1, Math.min(per, Math.floor(MAX_TEX / box.w)));
  const rowsPerDir = Math.ceil(per / cols);
  charSheets[key] = [box.w, box.h, box.x, box.y, per, dirs, cols];

  const out = path.join(PUBLIC, `${key}.webp`);
  if (!FORCE && fs.existsSync(out)) return key;

  jobs.push(async () => {
    const W = cols * box.w;
    const H = dirs * rowsPerDir * box.h;
    const px = Buffer.alloc(W * H * 4);
    for (let d = 0; d < dirs; d++) {
      for (let f = 0; f < per; f++) {
        const fr = used[d * per + f];
        if (!fr?.w) continue;
        const cx = (f % cols) * box.w + fr.x - box.x;
        const cy = (d * rowsPerDir + Math.floor(f / cols)) * box.h + fr.y - box.y;
        for (let y = 0; y < fr.h; y++) {
          const src = y * fr.w * 4;
          px.set(fr.rgba.subarray(src, src + fr.w * 4), ((cy + y) * W + cx) * 4);
        }
      }
    }
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await sharp(px, { raw: { width: W, height: H, channels: 4 } }).webp({ lossless: true, effort: 4 }).toFile(out);
  });
  return key;
}

function parseSort(text: string): Record<string, { dirs: (number[] | null)[]; lines: Record<number, number[]> }> {
  const out: Record<string, { dirs: (number[] | null)[]; lines: Record<number, number[]> }> = {};
  let cur: { dirs: (number[] | null)[]; lines: Record<number, number[]> } | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const sec = /^\[(.+)\]$/.exec(line);
    if (sec) { cur = out[sec[1]] = { dirs: [], lines: {} }; continue; }
    const kv = /^(Dir|Line)(\d+)=(.*)$/.exec(line);
    if (!cur || !kv) continue;
    const nums = kv[3].split(',').map(Number);
    if (kv[1] === 'Dir') cur.dirs[Number(kv[2]) - 1] = nums.slice(1);
    else cur.lines[nums[0]] = nums.slice(1);
  }
  return out;
}

const VH_ASSOC: Record<Sx, Record<number, [Record<string, string>, Record<string, string>]>> = { m: {}, f: {} };
const VH_PARTS: Record<Sx, Record<number, Record<number, Record<string, string>>>> = { m: {}, f: {} };
const VH_SORT: Record<Sx, Record<string, { dirs: (number[] | null)[]; lines: Record<number, number[]> }>> = { m: {}, f: {} };
const VH_SHADOWS: Record<Sx, Record<string, string>> = { m: {}, f: {} };

const WEAPON_ROWS = [235, 236, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246];
const OUTFIT_ROWS = [156, 157, 158, 159, 160];

const isVuhonAction = (act: string) => act.startsWith('SwordShieldW') || act.startsWith('ShieldSwordW');
const shadowTable = readTextTable(npcresByGbk.get('主角动作阴影对应表.txt')!);

for (const sx of ['m', 'f'] as Sx[]) {
  const folder = sx === 'm' ? 'man' : 'woman';
  const charName = sx === 'm' ? 'MainMan' : 'MainLady';
  const walkT = readTextTable(npcresByGbk.get(sx === 'm' ? '男主角未骑马关联表.txt' : '女主角未骑马关联表.txt')!);
  const rideT = readTextTable(npcresByGbk.get(sx === 'm' ? '男主角骑马关联表.txt' : '女主角骑马关联表.txt')!);
  const sortAll = parseSort(fs.readFileSync(npcresByGbk.get(sx === 'm' ? '男主角贴图顺序表.txt' : '女主角贴图顺序表.txt')!, 'latin1'));

  const shadowRow = shadowTable.latin.find(r => r[0]?.trim() === charName);
  if (shadowRow) {
    for (let i = 1; i < shadowTable.header.length; i += 2) {
      const act = shadowTable.header[i]?.trim();
      const sprName = shadowRow[i]?.trim();
      if (!act || !sprName || !isVuhonAction(act)) continue;
      const key = queueCharSheet(folder, sprName);
      if (key) VH_SHADOWS[sx][act] = key;
    }
  }

  const neededActions = new Set<string>();
  const extractAssoc = (t: typeof walkT, rowIdx: number) => {
    const out: Record<string, string> = {};
    const row = t.latin[rowIdx];
    if (!row) return out;
    for (let c = 1; c < t.header.length; c++) {
      const mapped = ASSOC_KEYS[t.header[c]];
      const act = (row[c] ?? '').trim();
      if (mapped && act) {
        out[mapped] = act;
        neededActions.add(act);
      }
    }
    return out;
  };

  for (const wr of WEAPON_ROWS) {
    VH_ASSOC[sx][wr] = [extractAssoc(walkT, wr), extractAssoc(rideT, wr)];
  }
  for (const [sec, val] of Object.entries(sortAll)) {
    if (isVuhonAction(sec)) VH_SORT[sx][sec] = val;
  }

  for (const p of PARTS) {
    const t = readTextTable(npcresByGbk.get(sx === 'm' ? p.m : p.f)!);
    const targetRows = p.slot === 'weapon' ? WEAPON_ROWS : OUTFIT_ROWS;
    VH_PARTS[sx][p.id] = {};
    for (const rowIdx of targetRows) {
      const row = t.latin[rowIdx];
      if (!row) continue;
      const actMap: Record<string, string> = {};
      for (const act of neededActions) {
        let col = t.header.indexOf(act);
        if (col < 0 && act === 'JumpFly') col = t.header.indexOf('Jump');
        if (col < 0) continue;
        const sprName = (row[col] ?? '').trim();
        if (!sprName) continue;
        const key = queueCharSheet(folder, sprName);
        if (key) actMap[act] = key;
      }
      if (Object.keys(actMap).length) VH_PARTS[sx][p.id][rowIdx] = actMap;
    }
  }
}

console.log(`Encoding ${jobs.length} Vũ Hồn WebP sheets/icons...`);
await runJobs();

// ======================= 3b. Sound effects =======================

const VUHON_SKILL_CAST: Record<number, [string, string]> = {
  1733: ['sound/skill/sound_k005', 'sound/skill/sound_k010'],
  1734: ['sound/skill/sound_k005', 'sound/skill/sound_k010'],
  1963: ['sound/skill/sound_k005', 'sound/skill/sound_k010'],
  1965: ['sound/skill/sound_k001', 'sound/skill/sound_k006'],
  1967: ['sound/skill/sound_k005', 'sound/skill/sound_k010'],
  1969: ['sound/skill/sound_k005', 'sound/skill/sound_k010'],
  1971: ['sound/skill/sound_k001', 'sound/skill/sound_k006'],
  1977: ['sound/skill/sound_k005', 'sound/skill/sound_k010'],
  1979: ['sound/skill/sound_k005', 'sound/skill/sound_k010'],
  1981: ['sound/skill/sound_k005', 'sound/skill/sound_k010'],
  1982: ['sound/skill/sound_k001', 'sound/skill/sound_k006'],
  1983: ['sound/skill/sound_k005', 'sound/skill/sound_k010'],
  1985: ['sound/skill/sound_k005', 'sound/skill/sound_k010'],
};
const VUHON_MISSILE_SND: Record<number, [string, string, string, string]> = {};

pak15.close();
pak16.close();

// ======================= 4. Write generated TypeScript files =======================

const banner = '// Generated by apps/client/tools/gen-vuhon.ts from volam-3005 (updatejx15.pak). Do not edit by hand.\n';

fs.mkdirSync(path.join(SHARED, 'skills/factions/vuhontang'), { recursive: true });
fs.writeFileSync(
  path.join(SHARED, 'skills/factions/vuhontang/skills.gen.ts'),
  `${banner}import type { LearnTier, SkillDef } from '../../core/types.js';\n\nexport const SKILLS: SkillDef[] = ${JSON.stringify(vuhonSkills, null, 2)};\n\nexport const LEARN: LearnTier[] = ${JSON.stringify(LEARN, null, 2)};\n`,
);

fs.writeFileSync(
  path.join(SHARED, 'skills/factions/vuhontang/missiles.gen.ts'),
  `${banner}import type { MissileDef } from '../../core/types.js';\n\nexport const VUHON_MISSILES: MissileDef[] = ${JSON.stringify(vuhonMissiles, null, 2)};\n`,
);

fs.writeFileSync(
  path.join(SHARED, 'items/vuhon-items.gen.ts'),
  `${banner}import type { ItemDef } from './items.js';\n\nexport const VUHON_ITEMS: ItemDef[] = ${JSON.stringify(vuhonItems, null, 2)};\n`,
);

fs.writeFileSync(
  path.join(CLIENT, 'src/game/fx/vuhon-fx.gen.ts'),
  `${banner}export const VUHON_SKILL_FX: Record<string, readonly number[]> = ${JSON.stringify(fxMeta, null, 2)};\n`,
);

fs.writeFileSync(
  path.join(CLIENT, 'src/art/jx/vuhon.gen.ts'),
  `${banner}import type { AssocKey, Sx } from './data.gen';\n\nexport const VUHON_SHEETS: Record<string, readonly number[]> = ${JSON.stringify(charSheets)};\nexport const VUHON_ASSOC: Record<Sx, Record<number, [Partial<Record<AssocKey, string>>, Partial<Record<AssocKey, string>>]>> = ${JSON.stringify(VH_ASSOC)};\nexport const VUHON_PARTS: Record<Sx, Record<number, Record<number, Record<string, string>>>> = ${JSON.stringify(VH_PARTS)};\nexport const VUHON_SORT: Record<Sx, Record<string, { dirs: (number[] | null)[]; lines: Record<number, number[]> }>> = ${JSON.stringify(VH_SORT)};\nexport const VUHON_SHADOWS: Record<Sx, Record<string, string>> = ${JSON.stringify(VH_SHADOWS)};\n`,
);

fs.writeFileSync(
  path.join(CLIENT, 'src/game/audio/vuhon-sounds.gen.ts'),
  `${banner}export const VUHON_SKILL_CAST: Record<number, [string, string]> = ${JSON.stringify(VUHON_SKILL_CAST)};\nexport const VUHON_MISSILE_SND: Record<number, [string, string, string, string]> = ${JSON.stringify(VUHON_MISSILE_SND)};\n`,
);

updateManifest(PUBLIC);
console.log(
  `Done! skills=${vuhonSkills.length}, missiles=${vuhonMissiles.length}, items=${vuhonItems.length}, fx=${Object.keys(fxMeta).length}, charSheets=${Object.keys(charSheets).length}`,
);
