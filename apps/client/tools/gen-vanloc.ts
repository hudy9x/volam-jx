/**
 * Trang bị Hoàng Kim Vân Lộc (27 bộ · 270 món) -> packages/shared/src/items/vanloc.gen.ts (+ missing icons in public/assets/items).
 *
 *   npm run gen:vanloc -w @vltk/client
 *
 * Sources (read only, VOLAM_3005=/Users/hudy/ws/volam-3005):
 *   - Unpacked 250 món (phái 0..10): Server/settings/item/GoldEquip.txt + magicattrib_ge.txt + Client/Settings/item/GoldEquipRes.txt
 *   - Packed 20 món (Vũ Hồn, phái 11): Client/data/slistcache.pak (\settings\item\004\goldequip.txt + magicattrib_ge.txt)
 *   - Missing icons: updatejx15.pak (8 Vũ Hồn), updatejx04.pak (yunluling.spr), updatejx08.pak (yunlushi.spr)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { PakReader } from './jx/pak.js';
import { decodeSpr } from './jx/spr.js';
import { tcvn3 } from './jx/source.js';
import { updateManifest } from './jx/manifest.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VOLAM_3005 = path.resolve(process.env.VOLAM_3005 ?? '/Users/hudy/ws/volam-3005');
const OUT = path.resolve(HERE, '../../../packages/shared/src/items/vanloc.gen.ts');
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
  121: 'addphysicsdamage_v',
  123: 'addcolddamage_v',
  139: 'allskill_v',
  169: 'addcoldmagic_v',
  170: 'addfiremagic_v',
  171: 'addlightingmagic_v',
  172: 'addpoisonmagic_v',
  // New-gen / Yan attrs (verified from volam-3005/Client/CoreClient.dll + MagicDesc.ini)
  226: 'block_rate',
  227: 'enhancehit_rate',
  228: 'poisonres_yan_p',
  229: 'lightingres_yan_p',
  230: 'fireres_yan_p',
  231: 'physicsres_yan_p',
  232: 'coldres_yan_p',
  233: 'lifemax_yan_v',
  235: 'manamax_yan_v',
  237: 'sorbdamage_yan_p',
  239: 'attackspeed_yan_v',
  240: 'castspeed_yan_v',
  241: 'allres_yan_p',
  243: 'skill_enhance',
  245: 'fasthitrecover_yan_v',
};

const num = (r: string[], i: number) => {
  const n = parseInt((r[i] ?? '').trim(), 10);
  return Number.isFinite(n) ? n : 0;
};

const attrName = (id: number): string => {
  const n = ATTR_NAMES[id];
  if (!n) throw new Error(`Unknown Van Loc attribute ID: ${id}`);
  return n;
};

function parseMagicLine(g: string[]): [string, number[], number[]] {
  const aid = num(g, 4);
  return [attrName(aid), [num(g, 5), num(g, 7), num(g, 9)], [num(g, 6), num(g, 8), num(g, 10)]];
}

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

  const slist = new PakReader(path.join(VOLAM_3005, 'Client/data/slistcache.pak'));
  const packedGe = slist.readSpr('\\settings\\item\\004\\goldequip.txt')!.toString('latin1').split(/\r?\n/);
  const packedMa = gbk.decode(slist.readSpr('\\settings\\item\\004\\magicattrib_ge.txt')!).split(/\r?\n/).map(l => l.split('\t'));
  slist.close();

  const out: unknown[] = [];
  const iconSprs = new Map<string, string>(); // iconKey -> sprPath

  const pushRow = (lineNo: number, r: string[], ma: string[][], colShift: number, isVuHon: boolean) => {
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
      if (!idx || !ma[idx]) continue;
      lines.push(parseMagicLine(ma[idx]));
    }

    const suite = num(r, 51 + colShift);
    const need1 = num(r, 52 + colShift) || 4;
    const need2 = num(r, 53 + colShift) || 7;
    const expand: [string, number[], number[]][] = [];
    for (const c of [55, 56]) {
      const idx = num(r, c);
      if (!idx || !ma[idx]) continue;
      expand.push(parseMagicLine(ma[idx]));
    }

    const particular = num(r, 3);
    let look: number | undefined;
    if (isVuHon) {
      if (kind === 'armor' || kind === 'helm') look = 156;
      else if (kind === 'melee') look = particular === 7 ? 246 : 245;
    } else {
      const part = resMap.get(goldId);
      if (part && part > 0) look = part - 2;
    }

    out.push({
      id: `gold-vl-${goldId}`,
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
        tier: 'vanloc' as const,
        needToActive: [need1, need2] as [number, number],
        ...(expand.length ? { expand } : {}),
      },
    });
  };

  for (let ln = 1136; ln <= 1365; ln++) pushRow(ln, unpackedGe[ln - 1].split('\t'), unpackedMa, 0, false);
  for (let ln = 4654; ln <= 4673; ln++) pushRow(ln, unpackedGe[ln - 1].split('\t'), unpackedMa, 0, false);
  for (let ln = 7079; ln <= 7098; ln++) pushRow(ln, packedGe[ln - 1].split('\t'), packedMa, 1, true);

  // Also ensure material icons exist (Vân Lộc Lệnh + Vân Lộc Thạch)
  const extraSprites: [string, string, string][] = [
    ['yunluling', '\\spr\\item\\script\\yunluling.spr', 'updatejx04.pak'],
    ['yunlushi', '\\spr\\item\\zhuangbeilingshi\\yunlushi.spr', 'updatejx08.pak'],
  ];

  const pak15 = new PakReader(path.join(VOLAM_3005, 'Client/data/updatejx15.pak'));
  const pak04 = new PakReader(path.join(VOLAM_3005, 'Client/data/updatejx04.pak'));
  const pak08 = new PakReader(path.join(VOLAM_3005, 'Client/data/updatejx08.pak'));
  let written = 0;

  const extractIcon = async (iconBase: string, sprPath: string, pak: PakReader) => {
    const dest = path.join(ITEMS_DIR, `${iconBase}.webp`);
    if (fs.existsSync(dest)) return;
    const buf = pak.readSpr(sprPath);
    if (!buf) throw new Error(`Missing SPR ${sprPath} for ${iconBase}`);
    const f = decodeSpr(buf).frames.find(fr => fr.w > 0 && fr.h > 0);
    if (!f) throw new Error(`No valid frame in ${sprPath}`);
    await sharp(Buffer.from(f.rgba), { raw: { width: f.w, height: f.h, channels: 4 } })
      .webp({ lossless: true })
      .toFile(dest);
    written++;
  };

  for (const [iconBase, sprPath] of iconSprs) {
    await extractIcon(iconBase, sprPath, pak15);
  }
  for (const [iconBase, sprPath, pakName] of extraSprites) {
    const pak = pakName === 'updatejx04.pak' ? pak04 : pak08;
    await extractIcon(iconBase, sprPath, pak);
  }

  pak15.close();
  pak04.close();
  pak08.close();

  fs.writeFileSync(
    OUT,
    `// Generated by apps/client/tools/gen-vanloc.ts from volam-3005 (GoldEquip.txt + slistcache.pak + magicattrib_ge.txt).
// Do not edit by hand.
/* eslint-disable */
import type { GenItem } from './items.gen.js';
import type { GoldDataExt } from './gold.js';

export const VANLOC_GOLD: (GenItem & { gold: GoldDataExt })[] = [
${out.map(o => `  ${JSON.stringify(o)}`).join(',\n')}
];
`,
  );

  console.log(`vanloc.gen.ts: ${out.length} pieces, ${written} icons written`);
  if (written) updateManifest(['items']);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
