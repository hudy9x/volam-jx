// Báo cáo chạy khô "mỗi bot đang thiếu gì" (docs/research/bot-needs-spec.md, bước 3).
// CHỈ ĐỌC file DB (không ghi), không kết nối server, không đổi hành vi bot.
//   npx tsx tools/bots/needs-report.ts [--db apps/server/data/db.sqlite] [--json] [--min-level 20]
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  KNB_PRICE, evaluateNeeds, buildKindOf, incomePerHour, resolveBotFactionProfile, seriesOf, weaponTypeOf,
  type Equipment, type EquipSlot, type Item,
} from '@vltk/shared';
import { requiredWeaponType } from './runner/BotProgression.js';
import { NEEDS_CONTENT, SHOP_BUDGET_HOURS } from './runner/BotNeeds.js';

const args = process.argv.slice(2);
const arg = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const candidates = [arg('--db'), 'apps/server/data/db.sqlite', 'data/db.sqlite', 'apps/server/data/db.json', 'data/db.json'].filter((p): p is string => !!p);
const dbFile = candidates.map(p => path.resolve(p)).find(p => fs.existsSync(p));
if (!dbFile) { console.error('Không tìm thấy file DB. Dùng --db <đường dẫn>.'); process.exit(1); }
const minLevel = Number(arg('--min-level') ?? 10);

interface CharRecord {
  name: string; faction: string; series?: string; level: number; money?: number; knb?: number;
  equip?: Record<string, Item | string>; skills?: Record<string, number>; bot?: unknown;
}
let characters: CharRecord[];
if (/\.(sqlite|db)$/i.test(dbFile)) {
  const sqlite = new DatabaseSync(dbFile, { readOnly: true });
  try {
    const rowsDb = sqlite.prepare('SELECT data FROM characters').all() as { data: string }[];
    characters = rowsDb.map(r => JSON.parse(r.data) as CharRecord);
  } finally {
    sqlite.close();
  }
} else {
  const parsed = JSON.parse(fs.readFileSync(dbFile, 'utf8')) as { characters: Record<string, CharRecord> };
  characters = Object.values(parsed.characters);
}

const rows: { name: string; faction: string; level: number; kind: string; mode: string; satisfaction: number; wealth: number; worst: string }[] = [];
for (const c of characters) {
  if (!c.bot || !c.faction || c.level < minLevel || !c.equip) continue;
  const equip: Equipment = {};
  for (const [slot, it] of Object.entries(c.equip)) if (it && typeof it === 'object') equip[slot as EquipSlot] = it;
  const levels = Object.fromEntries(Object.entries(c.skills ?? {}).map(([k, v]) => [Number(k), v]));
  const prof = resolveBotFactionProfile({ faction: c.faction, level: c.level, botName: c.name, levels });
  const wt = requiredWeaponType(c.faction, levels, c.level, c.name);
  const report = evaluateNeeds({
    equip, charSeries: seriesOf(c.series), kind: buildKindOf(c.faction, prof?.routeId, levels),
    weaponOk: def => wt !== null && weaponTypeOf(def) === wt,
    ...(wt === null ? { skipSlots: ['weapon'] as EquipSlot[] } : {}),
  });
  const wealth = (c.money ?? 0) + (c.knb ?? 0) * KNB_PRICE;
  const mode = report.satisfaction >= NEEDS_CONTENT ? 'content' : wealth >= incomePerHour(c.level) * SHOP_BUDGET_HOURS ? 'shop' : 'earn';
  rows.push({
    name: c.name, faction: c.faction, level: c.level, kind: report.kind, mode,
    satisfaction: Math.round(report.satisfaction * 100), wealth,
    worst: report.worst ? `${report.worst.slot}${report.worst.empty ? ' (trống/sai loại)' : ''}: ${report.worst.missing.slice(0, 2).join(', ')}` : '-',
  });
}
rows.sort((a, b) => a.satisfaction - b.satisfaction);
if (args.includes('--json')) { console.log(JSON.stringify(rows, null, 2)); process.exit(0); }
console.log(`DB: ${dbFile} · ${rows.length} bot (cấp ≥ ${minLevel}, đã khởi tạo đồ)`);
const count = (m: string) => rows.filter(r => r.mode === m).length;
console.log(`Chế độ: kiếm tiền ${count('earn')} · đi chợ ${count('shop')} · đủ đồ ${count('content')}`);
for (const r of rows) {
  console.log(`${r.name.padEnd(16)} ${r.faction.padEnd(10)} lv${String(r.level).padStart(3)} ${r.kind === 'external' ? 'ngoại' : 'nội  '} `
    + `${String(r.satisfaction).padStart(3)}% ${r.mode.padEnd(7)} ${(r.wealth / 10000).toFixed(0).padStart(7)} vạn · ${r.worst}`);
}
