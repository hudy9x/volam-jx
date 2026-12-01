/**
 * Trang bị Hoàng Kim bậc cao: Xích Lân, Minh Phượng, Đằng Long, Tinh Sương (29 bộ · 290 món / bậc, 13/13 môn phái)
 * -> packages/shared/src/items/{xichlan,minhphuong,danglong,tinhsuong}.gen.ts (+ missing icons in public/assets/items).
 *
 *   npm run gen:high-gold -w @vltk/client
 *
 * Sources (read only, VOLAM_3005=/Users/hudy/ws/volam-3005):
 *   - Unpacked 250 món/bậc (phái 0..10): Server/settings/item/GoldEquip.txt + magicattrib_ge.txt + Client/Settings/item/GoldEquipRes.txt
 *   - Packed 40 món/bậc (Vũ Hồn phái 11 + Tiêu Dao phái 12): Client/data/slistcache.pak (\settings\item\004\goldequip.txt + magicattrib_ge.txt)
 *   - Missing icons: extracted in package.ini priority order from volam-3005/Client/data/*.pak
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { PakReader } from './jx/pak.js';
import { decodeSpr } from './jx/spr.js';
import { tcvn3 } from './jx/source.js';
import { updateManifest } from './jx/manifest.js';
import type { GoldTier } from '../../../packages/shared/src/items/gold.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VOLAM_3005 = path.resolve(process.env.VOLAM_3005 ?? '/Users/hudy/ws/volam-3005');
const ITEMS_SRC = path.resolve(HERE, '../../../packages/shared/src/items');
const PUBLIC = path.resolve(HERE, '../public/assets');
const ITEMS_DIR = path.join(PUBLIC, 'items');

const KINDS = ['melee', 'range', 'armor', 'ring', 'amulet', 'boot', 'belt', 'helm', 'cuff', 'pendant'] as const;
const gbk = new TextDecoder('gbk');

const ATTR_NAMES: Record<number, string> = {
  // Base attrs
  28: 'weapondamagemin_v',
  29: 'weapondamagemax_v',
  30: 'armordefense_v',
  31: 'durability_v',
  167: 'attackratingenhance_p',
  // Req attrs
  36: 'requirelevel',
  39: 'requiremenpai',
  // Standard magic attrs
  106: 'freezetimereduce_p',
  108: 'poisontimereduce_p',
  110: 'stuntimereduce_p',
  111: 'fastwalkrun_p',
  120: 'rangedamagereturn_p',
  121: 'addphysicsdamage_v',
  123: 'addcolddamage_v',
  126: 'addphysicsdamage_p',
  139: 'allskill_v',
  161: 'coldenhance_p',
  164: 'poisonenhance_p',
  169: 'addcoldmagic_v',
  170: 'addfiremagic_v',
  171: 'addlightingmagic_v',
  172: 'addpoisonmagic_v',
  190: 'lifereplenish_p',
  220: 'anti_stuntimereduce_p',
  // New-gen / Yan attrs (verified from volam-3005/Client/CoreClient.dll + MagicDesc.ini)
  226: 'block_rate',
  227: 'enhancehit_rate',
  228: 'poisonres_yan_p',
  229: 'lightingres_yan_p',
  230: 'fireres_yan_p',
  231: 'physicsres_yan_p',
  232: 'coldres_yan_p',
  233: 'lifemax_yan_v',
  234: 'lifemax_yan_p',
  235: 'manamax_yan_v',
  237: 'sorbdamage_yan_p',
  239: 'attackspeed_yan_v',
  240: 'castspeed_yan_v',
  241: 'allres_yan_p',
  243: 'skill_enhance',
  245: 'fasthitrecover_yan_v',
  248: 'manareplenish_p',
  261: 'do_stun_p',
  269: 'add_damage_p',
  270: 'anti_block_rate',
};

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

const num = (r: string[], i: number) => {
  const n = parseInt((r[i] ?? '').trim(), 10);
  return Number.isFinite(n) ? n : 0;
};

const attrName = (id: number): string => {
  const n = ATTR_NAMES[id];
  if (!n) throw new Error(`Unknown attribute ID: ${id}`);
  return n;
};

function parseMagicLine(g: string[]): [string, number[], number[]] {
  const aid = num(g, 4);
  return [attrName(aid), [num(g, 5), num(g, 7), num(g, 9)], [num(g, 6), num(g, 8), num(g, 10)]];
}

interface TierSpec {
  tier: Extract<GoldTier, 'xichlan' | 'minhphuong' | 'danglong' | 'tinhsuong'>;
  idPrefix: string;
  constName: string;
  outFile: string;
  unpackedRanges: [number, number][];
  vuhonRanges: [number, number][];
  xiaoyaoRanges: [number, number][];
  vuhonLook: number;
  xiaoyaoOutfitLook: number;
  xiaoyaoMeleeLook: number;
  xiaoyaoRangeLook: number;
}

const SPECS: TierSpec[] = [
  {
    tier: 'xichlan',
    idPrefix: 'gold-xl',
    constName: 'XICHLAN_GOLD',
    outFile: path.join(ITEMS_SRC, 'xichlan.gen.ts'),
    unpackedRanges: [[2516, 2745], [4774, 4793]],
    vuhonRanges: [[7199, 7218]],
    xiaoyaoRanges: [[7390, 7409]],
    vuhonLook: 157,
    xiaoyaoOutfitLook: 161,
    xiaoyaoMeleeLook: 247,
    xiaoyaoRangeLook: 251,
  },
  {
    tier: 'minhphuong',
    idPrefix: 'gold-mp',
    constName: 'MINHPHUONG_GOLD',
    outFile: path.join(ITEMS_SRC, 'minhphuong.gen.ts'),
    unpackedRanges: [[2746, 2975], [4794, 4813]],
    vuhonRanges: [[7219, 7238]],
    xiaoyaoRanges: [[7410, 7429]],
    vuhonLook: 158,
    xiaoyaoOutfitLook: 162,
    xiaoyaoMeleeLook: 248,
    xiaoyaoRangeLook: 252,
  },
  {
    tier: 'danglong',
    idPrefix: 'gold-dl',
    constName: 'DANGLONG_GOLD',
    outFile: path.join(ITEMS_SRC, 'danglong.gen.ts'),
    unpackedRanges: [[2976, 3205], [4814, 4833]],
    vuhonRanges: [[7239, 7258]],
    xiaoyaoRanges: [[7520, 7539]],
    vuhonLook: 159,
    xiaoyaoOutfitLook: 163,
    xiaoyaoMeleeLook: 249,
    xiaoyaoRangeLook: 253,
  },
  {
    tier: 'tinhsuong',
    idPrefix: 'gold-ts',
    constName: 'TINHSUONG_GOLD',
    outFile: path.join(ITEMS_SRC, 'tinhsuong.gen.ts'),
    unpackedRanges: [[5380, 5629]],
    vuhonRanges: [[7259, 7278]],
    xiaoyaoRanges: [[7430, 7449]],
    vuhonLook: 160,
    xiaoyaoOutfitLook: 164,
    xiaoyaoMeleeLook: 250,
    xiaoyaoRangeLook: 254,
  },
];

async function main() {
  const unpackedGe = fs.readFileSync(path.join(VOLAM_3005, 'Server/settings/item/GoldEquip.txt'), 'latin1').split(/\r?\n/);
  const unpackedMa = gbk.decode(fs.readFileSync(path.join(VOLAM_3005, 'Server/settings/item/magicattrib_ge.txt'))).split(/\r?\n/).map(l => l.split('\t'));
  const resLines = fs.readFileSync(path.join(VOLAM_3005, 'Client/Settings/item/GoldEquipRes.txt'), 'latin1').split(/\r?\n/);
  const resMap = new Map<number, number>();
  for (const l of resLines.slice(1)) {
    if (!l.trim()) continue;
    const c = l.split('\t');
    resMap.set(num(c, 0), num(c, 1));
  }

  const pakReaders = new Map<string, PakReader>();
  for (const name of PAK_ORDER) {
    pakReaders.set(name, new PakReader(path.join(VOLAM_3005, 'Client/data', name)));
  }

  const slist = pakReaders.get('slistcache.pak')!;
  const packedGe = slist.readSpr('\\settings\\item\\004\\goldequip.txt')!.toString('latin1').split(/\r?\n/);
  const packedMa = gbk.decode(slist.readSpr('\\settings\\item\\004\\magicattrib_ge.txt')!).split(/\r?\n/).map(l => l.split('\t'));

  const iconSprs = new Map<string, string>(); // iconBase -> sprPath

  for (const spec of SPECS) {
    const out: unknown[] = [];

    const pushRow = (
      lineNo: number,
      r: string[],
      ma: string[][],
      colShift: number,
      source: 'unpacked' | 'vuhon' | 'xiaoyao',
    ) => {
      const goldId = lineNo - 1;
      const kind = KINDS[num(r, 2)];
      if (!kind) throw new Error(`Unknown kind ${r[2]} at line ${lineNo}`);
      const name = tcvn3(r[0] ?? '').replace(/\s+/g, ' ').trim();
      const desc = tcvn3(r[8] ?? '').replace(/\s+/g, ' ').trim();
      const iconPath = (r[4] ?? '').trim();
      const iconBase = path.basename(iconPath.replace(/\\/g, '/'), '.spr').toLowerCase();
      const icon = `items/${iconBase}`;
      if (iconPath && !iconSprs.has(iconBase)) iconSprs.set(iconBase, iconPath);

      const baseStart = 12 + colShift;
      const base: [string, number, number][] = [];
      for (let c = baseStart; c <= baseStart + 18; c += 3) {
        if (num(r, c)) base.push([attrName(num(r, c)), num(r, c + 1), num(r, c + 2)]);
      }

      const reqStart = 33 + colShift;
      const req: [string, number][] = [];
      for (let c = reqStart; c <= reqStart + 10; c += 2) {
        if (num(r, c)) req.push([attrName(num(r, c)), num(r, c + 1)]);
      }

      const defStart = 45 + colShift;
      const lines: [string, number[], number[]][] = [];
      for (let c = defStart; c <= defStart + 5; c++) {
        const idx = num(r, c);
        if (!idx || !ma[idx] || !num(ma[idx], 4)) continue;
        lines.push(parseMagicLine(ma[idx]));
      }

      const suite = num(r, 51 + colShift);
      // Trong slistcache.pak (Vũ Hồn & Tiêu Dao), cột 53/54 là 扩展套装/序号, không phải NeedToActive1/2.
      const isPacked = source !== 'unpacked';
      const need1 = isPacked ? 4 : (num(r, 52 + colShift) || 4);
      const need2 = isPacked ? 7 : (num(r, 53 + colShift) || 7);
      const expand: [string, number[], number[]][] = [];
      for (const c of [55, 56]) {
        const idx = num(r, c);
        if (!idx || !ma[idx] || !num(ma[idx], 4)) continue;
        expand.push(parseMagicLine(ma[idx]));
      }

      const particular = num(r, 3);
      let look: number | undefined;
      if (source === 'vuhon') {
        if (kind === 'armor' || kind === 'helm') look = spec.vuhonLook;
        else if (kind === 'melee') look = particular === 7 ? 246 : 245;
      } else if (source === 'xiaoyao') {
        if (kind === 'armor' || kind === 'helm') look = spec.xiaoyaoOutfitLook;
        else if (kind === 'melee') look = spec.xiaoyaoMeleeLook;
        else if (kind === 'range') look = spec.xiaoyaoRangeLook;
      } else {
        const part = resMap.get(goldId);
        if (part && part > 0) look = part - 2;
      }

      out.push({
        id: `${spec.idPrefix}-${goldId}`,
        kind,
        type: particular,
        level: num(r, 11) || 10,
        name,
        icon,
        price: num(r, 10) || 99999,
        size: [num(r, 6) || 1, num(r, 7) || 1],
        desc,
        base,
        req,
        ...(look !== undefined ? { look } : {}),
        gold: {
          suite,
          series: num(r, 9),
          lines,
          size: 10,
          tier: spec.tier,
          needToActive: [need1, need2] as [number, number],
          ...(expand.length ? { expand } : {}),
        },
      });
    };

    for (const [lo, hi] of spec.unpackedRanges) {
      for (let ln = lo; ln <= hi; ln++) pushRow(ln, unpackedGe[ln - 1].split('\t'), unpackedMa, 0, 'unpacked');
    }
    for (const [lo, hi] of spec.vuhonRanges) {
      for (let ln = lo; ln <= hi; ln++) pushRow(ln, packedGe[ln - 1].split('\t'), packedMa, 1, 'vuhon');
    }
    for (const [lo, hi] of spec.xiaoyaoRanges) {
      for (let ln = lo; ln <= hi; ln++) pushRow(ln, packedGe[ln - 1].split('\t'), packedMa, 1, 'xiaoyao');
    }

    fs.writeFileSync(
      spec.outFile,
      `// Generated by apps/client/tools/gen-high-gold.ts from volam-3005 (GoldEquip.txt + slistcache.pak + magicattrib_ge.txt).
// Do not edit by hand.
/* eslint-disable */
import type { GenItem } from './items.gen.js';
import type { GoldDataExt } from './gold.js';

export const ${spec.constName}: (GenItem & { gold: GoldDataExt })[] = [
${out.map(o => `  ${JSON.stringify(o)}`).join(',\n')}
];
`,
    );
    console.log(`${path.basename(spec.outFile)}: ${out.length} pieces`);
  }

  // Material icons (Trang Bị Lệnh/Thạch + Xích Lân / Minh Phượng / Đằng Long / Tinh Sương)
  const extraSprites: [string, string][] = [
    ['canglangling', '\\spr\\item\\script\\canglangling.spr'],
    ['canglangshi', '\\spr\\item\\zhuangbeilingshi\\canglangshi.spr'],
    ['chilinling', '\\spr\\item\\script\\chilinling.spr'],
    ['chilinshi', '\\spr\\item\\zhuangbeilingshi\\chilinshi.spr'],
    ['mingfengling', '\\spr\\item\\script\\mingfengling.spr'],
    ['mingfengshi', '\\spr\\item\\zhuangbeilingshi\\mingfengshi.spr'],
    ['tenglongling', '\\spr\\item\\script\\tenglongling.spr'],
    ['tenglongshi', '\\spr\\item\\zhuangbeilingshi\\tenglongshi.spr'],
    ['baihuling', '\\spr\\item\\script\\baihuling.spr'],
    ['baihushi', '\\spr\\item\\zhuangbeilingshi\\baihushi.spr'],
  ];
  for (const [iconBase, sprPath] of extraSprites) {
    if (!iconSprs.has(iconBase)) iconSprs.set(iconBase, sprPath);
  }

  let written = 0;
  for (const [iconBase, sprPath] of iconSprs) {
    const dest = path.join(ITEMS_DIR, `${iconBase}.webp`);
    if (fs.existsSync(dest)) continue;
    const candidates = [sprPath, sprPath.toLowerCase()];
    let decodedFrame: ReturnType<typeof decodeSpr>['frames'][number] | undefined;
    for (const pakName of PAK_ORDER) {
      const pak = pakReaders.get(pakName)!;
      for (const cand of candidates) {
        const buf = pak.readSpr(cand);
        if (!buf) continue;
        try {
          const f = decodeSpr(buf).frames.find(fr => fr.w > 0 && fr.h > 0);
          if (f) { decodedFrame = f; break; }
        } catch {
          // Thử PAK tiếp theo nếu bản trong PAK ưu tiên bị lỗi header/truncated
        }
      }
      if (decodedFrame) break;
    }
    if (!decodedFrame) throw new Error(`Missing or invalid SPR ${sprPath} for ${iconBase}`);
    const f = decodedFrame;
    await sharp(Buffer.from(f.rgba), { raw: { width: f.w, height: f.h, channels: 4 } })
      .webp({ lossless: true })
      .toFile(dest);
    written++;
  }

  for (const pak of pakReaders.values()) pak.close();

  console.log(`high-gold icons written: ${written}`);
  if (written) updateManifest(['items']);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
