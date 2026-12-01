/**
 * Trích xuất sprite ngoại hình mặc nhân vật (Vũ khí, Áo, Mũ) cho 4 bậc:
 * Xích Lân, Minh Phượng, Đằng Long, Tinh Sương
 * -> apps/client/src/art/jx/high-gold.gen.ts (+ WebP sheets in public/assets/char/{man,woman}/).
 *
 *   npm run gen:high-gold-sprites -w @vltk/client
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { PakReader } from './jx/pak.js';
import { decodeSpr, unionBox, type Spr } from './jx/spr.js';
import { updateManifest } from './jx/manifest.js';
import { JX_ASSOC, JX_PARTS, JX_SHEETS, type AssocKey, type Sx } from '../src/art/jx/data.gen.js';
import { XIAOYAO_ASSOC, XIAOYAO_PARTS, XIAOYAO_SHEETS } from '../src/art/jx/xiaoyao.gen.js';
import { VUHON_ASSOC, VUHON_PARTS, VUHON_SHEETS } from '../src/art/jx/vuhon.gen.js';
import { KIMO_ASSOC, KIMO_PARTS, KIMO_SHEETS } from '../src/art/jx/kimo.gen.js';
import { XICHLAN_GOLD } from '../../../packages/shared/src/items/xichlan.gen.js';
import { MINHPHUONG_GOLD } from '../../../packages/shared/src/items/minhphuong.gen.js';
import { DANGLONG_GOLD } from '../../../packages/shared/src/items/danglong.gen.js';
import { TINHSUONG_GOLD } from '../../../packages/shared/src/items/tinhsuong.gen.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLIENT = path.resolve(HERE, '..');
const PUBLIC = path.join(CLIENT, 'public/assets');
const OUT_GEN = path.join(CLIENT, 'src/art/jx/high-gold.gen.ts');
const VOLAM_3005 = path.resolve(process.env.VOLAM_3005 ?? '/Users/hudy/ws/volam-3005');
const NPCRES_DIR = path.join(VOLAM_3005, 'Client/Settings/NpcRes');

const MAX_TEX = 4096;
const CONCURRENCY = 8;
const gbk = new TextDecoder('gbk');

type Meta = [number, number, number, number, number, number, number];

const PAK_ORDER = [
  'jxcuukiem.pak',
  'slistcache.pak',
  'updatejx16.pak',
  'updatejx15.pak',
  'updatejx14.pak',
  'updatejx08.pak',
  'updatejx05.pak',
  'updatejx04.pak',
  'update02.pak',
  'update01.pak',
  'update.pak',
  'spr.pak',
] as const;

const ASSOC_KEYS: Record<string, AssocKey> = {
  FightStand: 'stand',
  NormalStand1: 'idle',
  NormalStand2: 'idle2',
  FightRun: 'run',
  NormalRun: 'townRun',
  Wound: 'wound',
  Die: 'die',
  Attack1: 'attack1',
  Attack2: 'attack2',
  Magic: 'magic',
  JunpFly: 'jump',
  JumpFly: 'jump',
};

const TBLS: Record<Sx, { folder: string; sprPrefix: string; assoc: [string, string]; parts: [number, string][] }> = {
  m: {
    folder: 'man',
    sprPrefix: '\\spr\\npcres\\man\\',
    assoc: ['ÄÐÖ÷½ÇÎ´ÆïÂí¹ØÁª±í.txt', 'ÄÐÖ÷½ÇÆïÂí¹ØÁª±í.txt'],
    parts: [
      [0, 'ÄÐÖ÷½ÇÍ·²¿.txt'],
      [1, 'ÄÐÖ÷½Ç·¢ÐÍ.txt'],
      [4, 'ÄÐÖ÷½Ç¼ç°ò.txt'],
      [5, 'ÄÐÖ÷½ÇÇûÌå.txt'],
      [6, 'ÄÐÖ÷½Ç×óÊÖ.txt'],
      [7, 'ÄÐÖ÷½ÇÓÒÊÖ.txt'],
      [8, 'ÄÐÖ÷½Ç×óÊÖÎäÆ÷.txt'],
      [9, 'ÄÐÖ÷½ÇÓÒÊÖÎäÆ÷.txt'],
    ],
  },
  f: {
    folder: 'woman',
    sprPrefix: '\\spr\\npcres\\woman\\',
    assoc: ['Å®Ö÷½ÇÎ´ÆïÂí¹ØÁª±í.txt', 'Å®Ö÷½ÇÆïÂí¹ØÁª±í.txt'],
    parts: [
      [0, 'Å®Ö÷½ÇÍ·²¿.txt'],
      [1, 'Å®Ö÷½Ç·¢ÐÍ.txt'],
      [4, 'Å®Ö÷½Ç¼ç°ò.txt'],
      [5, 'Å®Ö÷½ÇÇûÌå.txt'],
      [6, 'Å®Ö÷½Ç×óÊÖ.txt'],
      [7, 'Å®Ö÷½ÇÓÒÊÖ.txt'],
      [8, 'Å®Ö÷½Ç×óÊÖÎäÆ÷.txt'],
      [9, 'Å®Ö÷½ÇÓÒÊÖÎäÆ÷.txt'],
    ],
  },
};

function readTxt(file: string): string[][] {
  return gbk
    .decode(fs.readFileSync(path.join(NPCRES_DIR, file)))
    .split(/\r?\n/)
    .filter(l => l.trim())
    .map(l => l.split('\t'));
}

function existingMeta(key: string): readonly number[] | undefined {
  return JX_SHEETS[key] ?? XIAOYAO_SHEETS[key] ?? VUHON_SHEETS[key] ?? KIMO_SHEETS[key];
}

function hasExistingPart(sx: Sx, part: number, row: number): boolean {
  return !!(JX_PARTS[sx][part]?.[row] ?? XIAOYAO_PARTS[sx][part]?.[row] ?? VUHON_PARTS[sx][part]?.[row] ?? KIMO_PARTS[sx][part]?.[row]);
}

function hasExistingAssoc(sx: Sx, row: number): boolean {
  return !!(JX_ASSOC[sx][row] ?? XIAOYAO_ASSOC[sx][row] ?? VUHON_ASSOC[sx][row] ?? KIMO_ASSOC[sx][row]);
}

function collectMissingRows(): { helmRows: number[]; armorRows: number[]; weaponRows: number[] } {
  const helms = new Set<number>();
  const armors = new Set<number>();
  const weapons = new Set<number>();
  for (const list of [XICHLAN_GOLD, MINHPHUONG_GOLD, DANGLONG_GOLD, TINHSUONG_GOLD]) {
    for (const item of list) {
      if (item.look === undefined) continue;
      if (item.kind === 'helm' && (!hasExistingPart('m', 0, item.look) || !hasExistingPart('f', 0, item.look))) {
        helms.add(item.look);
      } else if (item.kind === 'armor' && (!hasExistingPart('m', 5, item.look) || !hasExistingPart('f', 5, item.look))) {
        armors.add(item.look);
      } else if ((item.kind === 'melee' || item.kind === 'range') && (!hasExistingAssoc('m', item.look) || !hasExistingAssoc('f', item.look))) {
        weapons.add(item.look);
      }
    }
  }
  return {
    helmRows: [...helms].sort((a, b) => a - b),
    armorRows: [...armors].sort((a, b) => a - b),
    weaponRows: [...weapons].sort((a, b) => a - b),
  };
}

function isCustomWeaponAction(act: string): boolean {
  return act.startsWith('GuqinW') || act.startsWith('SwordShieldW') || act.startsWith('ShieldSwordW');
}

async function encodeSheet(spr: Spr, out: string, writeFile: boolean): Promise<Meta> {
  const dirs = spr.directions;
  const per = Math.max(1, Math.floor(spr.frames.length / dirs));
  const box = unionBox(spr.frames.slice(0, per * dirs));
  const cols = Math.max(1, Math.min(per, Math.floor(MAX_TEX / box.w)));
  const rowsPerDir = Math.ceil(per / cols);
  if (writeFile) {
    const W = cols * box.w;
    const H = dirs * rowsPerDir * box.h;
    const px = Buffer.alloc(W * H * 4);
    for (let d = 0; d < dirs; d++) {
      for (let f = 0; f < per; f++) {
        const fr = spr.frames[d * per + f];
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
    await sharp(px, { raw: { width: W, height: H, channels: 4 }, limitInputPixels: false }).webp({ lossless: true, effort: 4 }).toFile(out);
  }
  return [box.w, box.h, box.x, box.y, per, dirs, cols];
}

async function main() {
  const { helmRows, armorRows, weaponRows } = collectMissingRows();
  console.log(`Missing rows -> helm: ${helmRows.length}, armor: ${armorRows.length}, weapon: ${weaponRows.length}`);

  const pakReaders = PAK_ORDER.map(name => ({
    name,
    r: new PakReader(path.join(VOLAM_3005, 'Client/data', name)),
  }));

  const findAndDecodeSpr = (sprPath: string): Spr | null => {
    const cands = [sprPath, sprPath.toLowerCase()];
    for (const { r } of pakReaders) {
      for (const cand of cands) {
        const buf = r.readSpr(cand);
        if (!buf) continue;
        try {
          const spr = decodeSpr(buf);
          const per = Math.max(1, Math.floor(spr.frames.length / Math.max(1, spr.directions)));
          const box = unionBox(spr.frames.slice(0, per * spr.directions));
          if (box.w > 0 && box.h > 0 && box.w <= 1024 && box.h <= 1024) return spr;
        } catch {
          // Thử PAK tiếp theo nếu bản trong PAK ưu tiên lỗi
        }
      }
    }
    return null;
  };

  const HIGH_GOLD_SHEETS: Record<string, Meta> = {};
  const HIGH_GOLD_ASSOC: Record<Sx, Record<number, [Partial<Record<AssocKey, string>>, Partial<Record<AssocKey, string>>]>> = {
    m: {},
    f: {},
  };
  const HIGH_GOLD_PARTS: Record<Sx, Record<number, Record<number, Record<string, string>>>> = {
    m: {},
    f: {},
  };

  const queued = new Map<string, { sprPath: string; outPath: string; writeFile: boolean }>();
  const resolved = new Map<string, boolean>();

  const ensureKey = (folder: string, sprPrefix: string, sprName: string): string | null => {
    const clean = sprName.trim();
    if (!clean) return null;
    const base = path.basename(clean.replace(/\\/g, '/'), '.spr').toLowerCase();
    const key = `char/${folder}/${base}`;
    if (existingMeta(key)) {
      resolved.set(key, true);
      return key;
    }
    if (!queued.has(key)) {
      const outPath = path.join(PUBLIC, `${key}.webp`);
      queued.set(key, {
        sprPath: sprPrefix + clean,
        outPath,
        writeFile: !fs.existsSync(outPath),
      });
    }
    return key;
  };

  for (const sx of ['m', 'f'] as const) {
    const cfg = TBLS[sx];
    const walkRows = readTxt(cfg.assoc[0]);
    const rideRows = readTxt(cfg.assoc[1]);

    const outfitActions = new Set<string>();
    for (const set of Object.values(JX_ASSOC[sx])) {
      for (const side of set) {
        for (const act of Object.values(side)) {
          if (act && !isCustomWeaponAction(act)) outfitActions.add(act);
        }
      }
    }
    for (const set of Object.values(KIMO_ASSOC[sx])) {
      for (const side of set) {
        for (const act of Object.values(side)) {
          if (act && !isCustomWeaponAction(act)) outfitActions.add(act);
        }
      }
    }

    const extractAssoc = (rows: string[][], wr: number): Partial<Record<AssocKey, string>> => {
      const hdr = rows[0];
      const r = rows[wr + 1];
      const out: Partial<Record<AssocKey, string>> = {};
      if (!r) return out;
      for (let c = 1; c < hdr.length; c++) {
        const mapped = ASSOC_KEYS[hdr[c]?.trim() ?? ''];
        const act = r[c]?.trim();
        if (mapped && act) {
          out[mapped] = act;
          if (!isCustomWeaponAction(act)) outfitActions.add(act);
        }
      }
      return out;
    };

    const weaponActionsByRow = new Map<number, Set<string>>();
    for (const wr of weaponRows) {
      const walk = extractAssoc(walkRows, wr);
      const ride = extractAssoc(rideRows, wr);
      HIGH_GOLD_ASSOC[sx][wr] = [walk, ride];
      const set = new Set<string>();
      for (const a of Object.values(walk)) if (a) set.add(a);
      for (const a of Object.values(ride)) if (a) set.add(a);
      weaponActionsByRow.set(wr, set);
    }

    for (const [partId, fname] of cfg.parts) {
      const rows = readTxt(fname);
      const hdr = rows[0];
      const colOf = new Map<string, number>();
      for (let c = 1; c < hdr.length; c++) {
        const h = hdr[c]?.trim();
        if (h) colOf.set(h, c);
      }

      const targetRows: readonly number[] = partId <= 1 ? helmRows : partId <= 7 ? armorRows : weaponRows;
      HIGH_GOLD_PARTS[sx][partId] = {};

      for (const rowIdx of targetRows) {
        const row = rows[rowIdx + 1];
        if (!row) continue;
        const actions = partId >= 8 ? (weaponActionsByRow.get(rowIdx) ?? new Set<string>()) : outfitActions;
        const actMap: Record<string, string> = {};
        for (const act of actions) {
          let col = colOf.get(act);
          if (col === undefined && act === 'JumpFly') col = colOf.get('Jump');
          if (col === undefined) continue;
          const sprName = (row[col] ?? '').trim();
          if (!sprName) continue;
          const key = ensureKey(cfg.folder, cfg.sprPrefix, sprName);
          if (key) actMap[act] = key;
        }
        if (Object.keys(actMap).length) HIGH_GOLD_PARTS[sx][partId][rowIdx] = actMap;
      }
    }
  }

  console.log(`Processing ${queued.size} high-gold character sheets...`);
  const entries = [...queued.entries()];
  let idx = 0;
  let written = 0;
  let missingCount = 0;

  const worker = async () => {
    while (idx < entries.length) {
      const [key, job] = entries[idx++];
      const spr = findAndDecodeSpr(job.sprPath);
      if (!spr) {
        resolved.set(key, false);
        missingCount++;
        continue;
      }
      const meta = await encodeSheet(spr, job.outPath, job.writeFile);
      HIGH_GOLD_SHEETS[key] = meta;
      resolved.set(key, true);
      if (job.writeFile) written++;
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  for (const { r } of pakReaders) r.close();

  // Loại bỏ key không tìm thấy SPR trong PAK khỏi HIGH_GOLD_PARTS để poseFor không tham chiếu sheet rỗng
  for (const sx of ['m', 'f'] as const) {
    for (const partMap of Object.values(HIGH_GOLD_PARTS[sx])) {
      for (const [rowKey, actMap] of Object.entries(partMap)) {
        for (const [act, key] of Object.entries(actMap)) {
          if (!resolved.get(key)) delete actMap[act];
        }
        if (!Object.keys(actMap).length) delete partMap[Number(rowKey)];
      }
    }
  }

  const sortedSheets = Object.fromEntries(Object.entries(HIGH_GOLD_SHEETS).sort(([a], [b]) => a.localeCompare(b)));

  fs.writeFileSync(
    OUT_GEN,
    `// Generated by apps/client/tools/gen-high-gold-sprites.ts from volam-3005 (NpcRes + PAKs). Do not edit by hand.
/* eslint-disable */
import type { AssocKey, Sx } from './data.gen';

export const HIGH_GOLD_SHEETS: Record<string, readonly number[]> = ${JSON.stringify(sortedSheets)};
export const HIGH_GOLD_ASSOC: Record<Sx, Record<number, [Partial<Record<AssocKey, string>>, Partial<Record<AssocKey, string>>]>> = ${JSON.stringify(HIGH_GOLD_ASSOC)};
export const HIGH_GOLD_PARTS: Record<Sx, Record<number, Record<number, Record<string, string>>>> = ${JSON.stringify(HIGH_GOLD_PARTS)};
`,
  );

  console.log(`high-gold.gen.ts: ${Object.keys(sortedSheets).length} sheets, ${written} webp written, ${missingCount} missing SPRs skipped`);
  if (written) updateManifest(['char']);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
