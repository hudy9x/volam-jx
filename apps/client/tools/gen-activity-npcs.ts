/**
 * Trích xuất sprite NPC hoạt động từ /Users/hudy/ws/volam-3005/Client/data/*.pak
 * -> apps/client/src/art/jx/activity-npcs.gen.ts (+ WebP sheets in public/assets/npc/).
 *
 *   npm run gen:activity-npcs -w @vltk/client
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { PakReader } from './jx/pak.js';
import { decodeSpr, unionBox, type Spr } from './jx/spr.js';
import { updateManifest } from './jx/manifest.js';
import { resolveAny } from './jx/hashindex.js';
import type { NpcAction } from '../src/art/jx/data.gen.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLIENT = path.resolve(HERE, '..');
const PUBLIC = path.join(CLIENT, 'public/assets');
const OUT_GEN = path.join(CLIENT, 'src/art/jx/activity-npcs.gen.ts');
const VOLAM_3005 = path.resolve(process.env.VOLAM_3005 ?? '/Users/hudy/ws/volam-3005');

const MAX_TEX = 4096;
type Meta = [number, number, number, number, number, number, number];

const PAK_ORDER = [
  'jxcuukiem.pak',
  'slistcache.pak',
  'updatejx02.pak',
  'updatejx01.pak',
  'update04.pak',
  'update03.pak',
  'update02.pak',
  'update01.pak',
  'update.pak',
  'spr.pak',
  'resource.pak',
];

interface NpcSpec {
  res: string;
  label: string;
  actions: Partial<Record<NpcAction, string[]>>;
}

const SPECS: NpcSpec[] = [
  {
    res: 'enemy154',
    label: 'Nhiếp Thí Trần',
    actions: {
      stand: ['\\spr\\npcres\\enemy\\enemy154\\enemy154_st.spr'],
      idle: ['\\spr\\npcres\\enemy\\enemy154\\enemy154_st.spr', '\\spr\\npcres\\enemy\\enemy154\\enemy154_pst.spr'],
    },
  },
  {
    res: 'enemy081',
    label: 'Bạch Bào Tẩu (Dã Tẩu)',
    actions: {
      stand: ['\\spr\\npcres\\enemy\\enemy081\\enemy081_st.spr'],
      idle: ['\\spr\\npcres\\enemy\\enemy081\\enemy081_st.spr', '\\spr\\npcres\\enemy\\enemy081\\enemy081_pst.spr'],
    },
  },
  {
    res: 'enemy199',
    label: 'Long Ngũ',
    actions: {
      stand: ['\\spr\\npcres\\enemy\\enemy199\\enemy199_st.spr'],
      idle: ['\\spr\\npcres\\enemy\\enemy199\\enemy199_st.spr'],
    },
  },
  {
    res: 'passerby253',
    label: 'Thần Tài',
    actions: {
      stand: ['\\spr\\npcres\\passerby\\passerby253\\caishen_st01.spr', '\\spr\\npcres\\enemy\\passerby253\\caishen_st01.spr'],
      idle: ['\\spr\\npcres\\passerby\\passerby253\\caishen_st02.spr', '\\spr\\npcres\\passerby\\passerby253\\caishen_st01.spr', '\\spr\\npcres\\enemy\\passerby253\\caishen_st01.spr'],
    },
  },
  {
    res: 'passerby043',
    label: 'Thuyền phu Phong Lăng Độ',
    actions: {
      stand: ['\\spr\\npcres\\passerby\\passerby043\\passerby043z.spr'],
      idle: ['\\spr\\npcres\\passerby\\passerby043\\passerby043z.spr'],
    },
  },
  {
    res: 'enemy205',
    label: 'Thủy Tặc / Thủy Tặc Đầu Lĩnh',
    actions: {
      stand: ['\\spr\\npcres\\enemy\\enemy205\\enemy205_st.spr'],
      run: ['\\spr\\npcres\\enemy\\enemy205\\enemy205_wlk.spr'],
      wound: ['\\spr\\npcres\\enemy\\enemy205\\enemy205_bat.spr'],
      die: ['\\spr\\npcres\\enemy\\enemy205\\enemy205_die.spr'],
    },
  },
  ...[
    ['enemy173', 'Boss Mạc Sầu'],
    ['enemy050', 'Boss Giới Lưu Phong / Hạ Hầu Phục'],
    ['enemy024', 'Boss Tử Đao Hiệp'],
    ['enemy070', 'Boss Oán Độc'],
    ['enemy201', 'Boss Thần bí Nam trung niên'],
    ['enemy017', 'Boss Ninh tướng quân'],
    ['enemy127', 'Boss Lư Thiện Tượng'],
    ['enemy004', 'Boss Từ Tự Lực'],
    ['enemy110', 'Boss Hàn Ngư Ông'],
    ['enemy200', 'Boss Không Tịch'],
    ['enemy143', 'Tiểu Kỳ Nhi'],
    ['enemy051', 'Tiếu Vô Thường'],
    ['enemy089', 'Lục Phi'],
    ['enemy206', 'Boss Liêu Định'],
  ].map(([res, label]): NpcSpec => ({
    res,
    label,
    actions: {
      stand: [`\\spr\\npcres\\enemy\\${res}\\${res}_st.spr`],
      run: [`\\spr\\npcres\\enemy\\${res}\\${res}_wlk.spr`],
      attack1: [res === 'enemy206' ? `\\spr\\npcres\\enemy\\${res}\\${res}_at01.spr` : `\\spr\\npcres\\enemy\\${res}\\${res}_at.spr`],
      wound: [`\\spr\\npcres\\enemy\\${res}\\${res}_bat.spr`],
      die: [`\\spr\\npcres\\enemy\\${res}\\${res}_die.spr`],
    },
  })),
];

async function encodeSheet(spr: Spr, out: string): Promise<Meta> {
  const dirs = Math.max(1, spr.directions);
  const per = Math.max(1, Math.floor(spr.frames.length / dirs));
  const box = unionBox(spr.frames.slice(0, per * dirs));
  const cols = Math.max(1, Math.min(per, Math.floor(MAX_TEX / box.w)));
  const rowsPerDir = Math.ceil(per / cols);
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
  await sharp(px, { raw: { width: W, height: H, channels: 4 }, limitInputPixels: false })
    .webp({ lossless: true, effort: 4 })
    .toFile(out);
  const bx = spr.centerX || spr.centerY ? box.x + (160 - spr.centerX) : box.x;
  const by = spr.centerX || spr.centerY ? box.y + (192 - spr.centerY) : box.y;
  return [box.w, box.h, bx, by, per, dirs, cols];
}

async function main() {
  const dataDir = path.join(VOLAM_3005, 'Client/data');
  const pakReaders = PAK_ORDER
    .map(name => path.join(dataDir, name))
    .filter(p => fs.existsSync(p))
    .map(p => new PakReader(p));

  const findSpr = (paths: string[]): Spr | null => {
    for (const sprPath of paths) {
      const cands = [sprPath, sprPath.toLowerCase(), sprPath.replace(/^\\/, '')];
      for (const r of pakReaders) {
        for (const cand of cands) {
          const buf = r.readSpr(cand);
          if (!buf) continue;
          try {
            const spr = decodeSpr(buf);
            const per = Math.max(1, Math.floor(spr.frames.length / Math.max(1, spr.directions)));
            const box = unionBox(spr.frames.slice(0, per * Math.max(1, spr.directions)));
            if (box.w > 0 && box.h > 0 && box.w <= 1024 && box.h <= 1024) return spr;
          } catch {
            // thử PAK tiếp theo
          }
        }
      }
      // Fallback sang data_extract của JX_CLIENT (volam-shxt) nếu PAK volam-3005 thiếu file.
      const diskPath = resolveAny(sprPath);
      if (diskPath && fs.existsSync(diskPath)) {
        try {
          const spr = decodeSpr(fs.readFileSync(diskPath));
          const per = Math.max(1, Math.floor(spr.frames.length / Math.max(1, spr.directions)));
          const box = unionBox(spr.frames.slice(0, per * Math.max(1, spr.directions)));
          if (box.w > 0 && box.h > 0 && box.w <= 1024 && box.h <= 1024) return spr;
        } catch {
          // ignore
        }
      }
    }
    return null;
  };

  const ACTIVITY_NPC_SHEETS: Record<string, Partial<Record<NpcAction, string>>> = {};
  const ACTIVITY_SHEETS: Record<string, Meta> = {};
  const manifestKeys: string[] = [];

  for (const spec of SPECS) {
    const map: Partial<Record<NpcAction, string>> = {};
    for (const [act, paths] of Object.entries(spec.actions) as [NpcAction, string[]][]) {
      const spr = findSpr(paths);
      if (!spr) {
        console.warn(`[gen:activity-npcs] MISSING ${spec.res}.${act} (${paths[0]})`);
        continue;
      }
      const key = `npc/${spec.res}_${act}`;
      const outFile = path.join(PUBLIC, `${key}.webp`);
      ACTIVITY_SHEETS[key] = await encodeSheet(spr, outFile);
      map[act] = key;
      manifestKeys.push(key);
      console.log(`[gen:activity-npcs] OK ${spec.res}.${act} -> ${key}.webp (${ACTIVITY_SHEETS[key].join(',')})`);
    }
    if (Object.keys(map).length) {
      ACTIVITY_NPC_SHEETS[spec.res] = map;
    }
  }

  fs.writeFileSync(
    OUT_GEN,
    `// Generated by apps/client/tools/gen-activity-npcs.ts from /Users/hudy/ws/volam-3005. Do not edit.
import type { NpcAction } from './data.gen';

export const ACTIVITY_NPC_SHEETS: Record<string, Partial<Record<NpcAction, string>>> = ${JSON.stringify(ACTIVITY_NPC_SHEETS, null, 2)};

export const ACTIVITY_SHEETS: Record<string, readonly number[]> = ${JSON.stringify(ACTIVITY_SHEETS, null, 2)};
`,
  );

  if (manifestKeys.length) updateManifest(manifestKeys);
  console.log(`[gen:activity-npcs] Done: ${Object.keys(ACTIVITY_NPC_SHEETS).length} NPCs -> ${path.relative(process.cwd(), OUT_GEN)}`);
}

await main();
