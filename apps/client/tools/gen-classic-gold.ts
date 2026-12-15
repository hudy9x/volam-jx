/**
 * Cổ điển Hoàng Kim (Thiên Hoàng, Kim Phong, Hiệp Cốt, Nhu Tình: row 168..193)
 * -> packages/shared/src/items/gold-classic.gen.ts (+ missing icons in public/assets/items).
 *
 *   JX_CLIENT=/Users/hudy/ws/volam-shxt/Client_VLTK_SHXT npm run gen:classic-gold -w @vltk/client
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { updateManifest } from './jx/manifest.ts';
import { CLIENT_ROOT, readTable, tcvn3 } from './jx/source.ts';
import { resolveAny } from './jx/hashindex.ts';
import { decodeSpr } from './jx/spr.ts';
import { VERIFIED_MAX, readMagicAttribNames } from './jx/magicattr.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, '../../../packages/shared/src/items/gold-classic.gen.ts');
const PUBLIC = path.resolve(HERE, '../public/assets');
const KINDS = ['melee', 'range', 'armor', 'ring', 'amulet', 'boot', 'belt', 'helm', 'cuff', 'pendant'];
const ATTR = readMagicAttribNames(CLIENT_ROOT);
const attrName = (id: number) => (id <= VERIFIED_MAX && ATTR[id] ? ATTR[id] : `attr${id}`);

const itemDir = fs.existsSync(`${CLIENT_ROOT}/settings/item/004/goldequip.txt`)
  ? `${CLIENT_ROOT}/settings/item/004`
  : `${CLIENT_ROOT}/settings/item`;

const rows = (f: string) =>
  fs.readFileSync(`${itemDir}/${f}`).toString('latin1').split(/\r?\n/).filter(l => l.length).map(l => l.split('\t'));
const num = (r: string[], i: number) => {
  const n = parseInt((r[i] ?? '').trim(), 10);
  return Number.isFinite(n) ? n : 0;
};

const GE = rows('magicattrib_ge.txt');
const resRows = fs.existsSync(`${itemDir}/goldequipres.txt`)
  ? rows('goldequipres.txt').slice(1)
  : readTable('\\settings\\item\\goldequipres.txt').rows;
const res = new Map(resRows.map(r => [Number(r[0]), Number(r[1]) || 0]));

interface ClassicSpec {
  suite: number;
  size: number;
  minReqLevel?: number;
}

function classicSpecForRow(row: number): ClassicSpec | null {
  if (row >= 168 && row <= 176) return { suite: 41, size: 9, minReqLevel: 20 }; // Thiên Hoàng (cấp 20+)
  if (row >= 177 && row <= 185) return { suite: 42, size: 9 };                  // Kim Phong
  if (row >= 186 && row <= 189) return { suite: 43, size: 4 };                  // Hiệp Cốt
  if (row >= 190 && row <= 193) return { suite: 44, size: 4 };                  // Nhu Tình
  return null;
}

const out: unknown[] = [];
const icons = new Map<string, string>();
const geEquipRows = rows('goldequip.txt');

for (let row = 168; row <= 193; row++) {
  const r = geEquipRows[row];
  const spec = classicSpecForRow(row);
  if (!r || !spec) throw new Error(`Missing row ${row} in goldequip.txt`);
  const name = tcvn3(r[0] ?? '').replace(/\s+/g, ' ').trim();
  const kind = KINDS[num(r, 2)];
  if (!kind) throw new Error(`Unknown kind at row ${row}: ${r[2]}`);

  const base: [string, number, number][] = [];
  for (let c = 13; c <= 31; c += 3) {
    if (num(r, c)) base.push([attrName(num(r, c)), num(r, c + 1), num(r, c + 2)]);
  }

  const req: [string, number][] = [];
  for (let c = 34; c <= 44; c += 2) {
    if (!num(r, c)) continue;
    const attr = attrName(num(r, c));
    let val = num(r, c + 1);
    if (attr === 'requirelevel' && spec.minReqLevel !== undefined) val = spec.minReqLevel;
    req.push([attr, val]);
  }
  if (spec.minReqLevel !== undefined && !req.some(([a]) => a === 'requirelevel')) {
    req.push(['requirelevel', spec.minReqLevel]);
  }

  const lines: [string, number[], number[]][] = [];
  for (let c = 46; c <= 51; c++) {
    const mid = num(r, c);
    const g = GE[mid];
    if (!mid || !g) continue;
    lines.push([attrName(num(g, 4)), [num(g, 5), num(g, 7), num(g, 9)], [num(g, 6), num(g, 8), num(g, 10)]]);
  }

  const iconPath = (r[4] ?? '').trim();
  const baseName = path.basename(iconPath.replace(/\\/g, '/'), '.spr').toLowerCase();
  const icon = `items/${baseName}`;
  icons.set(iconPath, icon);

  const part = res.get(row);
  out.push({
    id: `gold-${row}`,
    kind,
    type: num(r, 3),
    level: num(r, 11) || 10,
    name,
    icon,
    price: num(r, 10),
    size: [num(r, 6) || 1, num(r, 7) || 1],
    desc: tcvn3(r[8] ?? '').trim(),
    base,
    req,
    ...(part ? { look: part - 2 } : {}),
    gold: { suite: spec.suite, size: spec.size, series: num(r, 9), lines },
  });
}

// Icon Lễ bao trang bị (eventitem.txt: \spr\item\twzhuanyun\zhuanyunbao_big.spr)
icons.set('\\spr\\item\\twzhuanyun\\zhuanyunbao_big.spr', 'items/zhuanyunbao_big');

let written = 0;
for (const [gameFile, key] of icons) {
  const file = path.join(PUBLIC, `${key}.webp`);
  if (fs.existsSync(file)) continue;
  const src = resolveAny(gameFile);
  if (!src) {
    console.warn(`WARN: missing SPR for ${key}: ${gameFile}`);
    continue;
  }
  const f = decodeSpr(fs.readFileSync(src)).frames.find(fr => fr.w > 0);
  if (!f) continue;
  await sharp(Buffer.from(f.rgba), { raw: { width: f.w, height: f.h, channels: 4 } }).webp({ lossless: true }).toFile(file);
  written++;
}

fs.writeFileSync(
  OUT,
  `// Generated by apps/client/tools/gen-classic-gold.ts from goldequip.txt + magicattrib_ge.txt + goldequipres.txt.
// Do not edit by hand.
/* eslint-disable */
import type { GenItem } from './items.gen.js';
import type { GoldDataExt } from './gold.js';

export const CLASSIC_GOLD_SUITES = {
  thienhoang: 41,
  kimphong: 42,
  hiepcot: 43,
  nhutinh: 44,
} as const;

export const CLASSIC_GOLD_ITEMS: (GenItem & { gold: GoldDataExt })[] = [
${out.map(o => `  ${JSON.stringify(o)}`).join(',\n')}
];
`,
);

console.log(`gold-classic.gen.ts: ${out.length} pieces, ${written} icons written`);
if (written) updateManifest(['items']);
