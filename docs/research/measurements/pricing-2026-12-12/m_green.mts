import { ITEMS } from '/Users/hudy/ws/jx-system-online/packages/shared/src/items/items.ts';
import { rollMagicLines } from '/Users/hudy/ws/jx-system-online/packages/shared/src/formulas/drops.ts';
const N = 300000;
function run(id: string, series: number, luck: number, conds: Record<string, [string, number, boolean?]>) {
  const def = ITEMS[id]; if (!def) { console.log('missing', id); return; }
  const lines = new Array(7).fill(0); const hit: Record<string, number> = {}; let allHit = 0;
  for (let i = 0; i < N; i++) {
    const m = rollMagicLines(def, series, luck, Math.random);
    lines[m.length]++;
    for (const [k, [a, v, hid]] of Object.entries(conds)) if (m.some(l => l[0] === a && l[1] >= v && (hid === undefined || !!l[2] === hid))) hit[k] = (hit[k] ?? 0) + 1;
  }
  console.log(`${id} (${def.name}) series=${series} luck=${luck}`);
  console.log('  số dòng 0..6 (%):', lines.map(x => (x / N * 100).toFixed(1)).join(' '));
  for (const k of Object.keys(conds)) console.log(`  P(${k}) = ${((hit[k] ?? 0) / N * 100).toFixed(3)}%  (1/${Math.round(N / Math.max(1, hit[k] ?? 0))})`);
}
const wpn = { 'tốc đánh>=30': ['attackspeed_v', 30], 'tốc đánh>=25': ['attackspeed_v', 25], 'hút sinh lực>=4': ['steallifeenhance_p', 4], 'hút nội lực>=4': ['stealmanaenhance_p', 4], 'hút sinh lực>=8': ['steallifeenhance_p', 8], 'băng sát ngoại>=60': ['addcolddamage_v', 60], 'băng sát ngoại>=90': ['addcolddamage_v', 90], 'sát thương VL%>=60': ['addphysicsdamage_p', 60] } as any;
for (const luck of [5, 8]) run('melee-0-10', 0, luck, wpn);
run('melee-0-10', 2, 5, wpn);
run('boot-0-10', 1, 5, { 'tốc chạy>=40': ['fastwalkrun_p', 40], 'tốc chạy>=30': ['fastwalkrun_p', 30] } as any);
run('armor-0-10', 1, 5, { 'phục hồi>=40': ['fasthitrecover_v', 40], 'giảm choáng>=40 (ẩn)': ['stuntimereduce_p', 40, true] } as any);
run('amulet-0-10', 1, 5, { 'kháng tất cả>=15': ['allres_p', 15] } as any);
