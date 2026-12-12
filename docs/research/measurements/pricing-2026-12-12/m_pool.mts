import { ITEMS } from '/Users/hudy/ws/jx-system-online/packages/shared/src/items/items.ts';
import { GOLD_SUITES } from '/Users/hudy/ws/jx-system-online/packages/shared/src/bosses/types.ts';
import cfg from '/Users/hudy/ws/jx-system-online/packages/shared/src/bosses/config.json' with { type: 'json' };
const s = (cfg as any).settings, per = s.dropRolls * s.goldRatePct / 100;
const rows: any[] = [];
for (const b of (cfg as any).bosses) {
  let pool = (b.goldDrops as string[]).filter(id => ITEMS[id]);
  let src = 'goldDrops';
  if (!pool.length) {
    const suites = new Set((GOLD_SUITES as any[]).filter(x => x.faction === b.faction).map(x => x.suite));
    pool = Object.values(ITEMS).filter((it: any) => it.gold && suites.has(it.gold.suite)).map((it: any) => it.id);
    src = 'faction';
  }
  rows.push({ id: b.id, name: b.name, tier: b.tier, lv: b.level, src, declared: b.goldDrops.length, pool: pool.length, killsPerItem: +(pool.length / per).toFixed(1) });
}
console.table(rows);
const dist: Record<number, number> = {};
for (const r of rows) dist[r.pool] = (dist[r.pool] ?? 0) + 1;
console.log('pool size histogram', dist);
console.log('items covered by goldDrops (existing):', new Set((cfg as any).bosses.flatMap((b: any) => b.goldDrops.filter((id: string) => ITEMS[id]))).size);
console.log('missing ids:', (cfg as any).bosses.flatMap((b: any) => b.goldDrops.filter((id: string) => !ITEMS[id])));
