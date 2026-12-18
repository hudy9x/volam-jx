/**
 * Trích xuất UI khung chat từ bộ PAK của volam-3005 (/Users/hudy/ws/volam-3005/Client/data)
 * sang apps/client/public/assets/ui/chat/*.webp (lossless 1:1).
 *
 *   npx tsx apps/client/tools/gen-chat-ui.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { updateManifest } from './jx/manifest.ts';
import { PakReader } from './jx/pak.ts';
import { decodeSpr, type SprFrame } from './jx/spr.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, '../public/assets/ui/chat');
const VOLAM_CLIENT = process.env.VOLAM3005_CLIENT ?? '/Users/hudy/ws/volam-3005/Client';

function loadPaks(clientDir: string): PakReader[] {
  const pkgIni = fs.readFileSync(path.join(clientDir, 'package.ini'), 'utf8');
  const paks = [...pkgIni.matchAll(/^\d+=(.+)$/gm)].map(m => m[1].trim());
  const readers: PakReader[] = [];
  for (const p of paks) {
    const fp = path.join(clientDir, 'data', p);
    if (fs.existsSync(fp)) readers.push(new PakReader(fp));
  }
  return readers;
}

const readers = loadPaks(VOLAM_CLIENT);

function readPakSpr(gamePath: string): Buffer {
  for (const r of readers) {
    if (r.has(gamePath)) {
      const buf = r.readSpr(gamePath);
      if (buf) return buf;
    }
  }
  throw new Error(`Not found in PAKs: ${gamePath}`);
}

function renderFrame(w: number, h: number, f: SprFrame | undefined): Buffer {
  const px = Buffer.alloc(w * h * 4);
  if (!f?.w) return px;
  for (let y = 0; y < f.h; y++) {
    const ty = y + f.y;
    if (ty < 0 || ty >= h) continue;
    for (let x = 0; x < f.w; x++) {
      const tx = x + f.x;
      if (tx < 0 || tx >= w) continue;
      const s = (y * f.w + x) * 4;
      const d = (ty * w + tx) * 4;
      px[d] = f.rgba[s];
      px[d + 1] = f.rgba[s + 1];
      px[d + 2] = f.rgba[s + 2];
      px[d + 3] = f.rgba[s + 3];
    }
  }
  return px;
}

async function exportStrip(name: string, gamePath: string): Promise<void> {
  const spr = decodeSpr(readPakSpr(gamePath));
  const count = Math.max(1, spr.frames.length);
  const { width: w, height: h } = spr;
  const parts = Array.from({ length: count }, (_, i) => renderFrame(w, h, spr.frames[i]));
  const img = sharp({
    create: { width: w * count, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  }).composite(
    parts.map((px, i) => ({
      input: px,
      raw: { width: w, height: h, channels: 4 },
      left: i * w,
      top: 0,
    })),
  );
  const out = path.join(OUT, `${name}.webp`);
  const info = await img.webp({ lossless: true }).toFile(out);
  console.log(`  chat/${name}.webp ${info.width}x${info.height} (${count}f)`);
}

async function main(): Promise<void> {
  fs.mkdirSync(OUT, { recursive: true });
  console.log('Chat UI art ->', OUT);
  const entries: Record<string, string> = {
    'scroll-top': '\\Spr\\Ui3\\聊天条\\聊天条顶部改.spr',
    'scroll-mid': '\\Spr\\Ui3\\聊天条\\聊天条中部改.spr',
    'scroll-bottom': '\\Spr\\Ui3\\聊天条\\聊天条底部改.spr',
    'scroll-shadow': '\\Spr\\Ui3\\聊天条\\聊天条阴影按钮.spr',
    'scroll-thumb': '\\Spr\\Ui3\\好友qq\\通用拖动条.spr',
    'sys-up': '\\Spr\\Ui3\\聊天条\\提示信息窗－上.spr',
    'sys-down': '\\Spr\\Ui3\\聊天条\\提示信息窗－下.spr',
    'sys-switch': '\\Spr\\Ui3\\聊天条\\提示信息窗－开关.spr',
    'tab': '\\Spr\\linhtinh\\tab.spr',
    'ch-world': '\\Spr\\Ui3\\主界面\\聊天频道图示－世界频道.spr',
    'ch-city': '\\Spr\\Ui3\\主界面\\聊天频道图示－城市频道.spr',
    'ch-tong': '\\Spr\\Ui3\\主界面\\聊天频道图示－帮派频道.spr',
    'ch-gm': '\\Spr\\Ui3\\主界面\\聊天频道图示－GM频道.spr',
  };
  for (const [name, gp] of Object.entries(entries)) {
    await exportStrip(name, gp);
  }
  updateManifest(['core']);
  console.log('done');
}

main();
