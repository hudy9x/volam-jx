import { createGold } from '/Users/hudy/ws/jx-system-online/packages/shared/src/items/gold.ts';
import { luckFactor, rollProfileItem } from '/Users/hudy/ws/jx-system-online/packages/shared/src/formulas/drops.ts';
import { ITEMS } from '/Users/hudy/ws/jx-system-online/packages/shared/src/items/items.ts';
import { rollGoldenBossItemWithRates } from '/Users/hudy/ws/jx-system-online/packages/shared/src/bosses/index.ts';
import { resolveDropProfile } from '/Users/hudy/ws/jx-system-online/packages/shared/src/drops/config.ts';
import cfg from '/Users/hudy/ws/jx-system-online/packages/shared/src/bosses/config.json' with { type: 'json' };
const def = ITEMS['gold-1']!;
for (const luck of [5, 8, 10]) {
  const N = 200000, h = new Array(11).fill(0);
  for (let i = 0; i < N; i++) h[createGold(def, 'u', luck).gq!]++;
  console.log('luck', luck, 'factor', luckFactor(luck).toFixed(2), 'P(gq=k):', h.map(x => (x / N * 100).toFixed(1)).join(' '));
}
// gold items per boss kill
const s = (cfg as any).settings;
const boss = (cfg as any).bosses.find((b: any) => b.id === 740);
const prof = resolveDropProfile(2, 740, boss.tier, s);
console.log('profile', JSON.stringify(prof));
const K = 100000; let gold = 0; const per: Record<string, number> = {};
for (let k = 0; k < K; k++) for (let i = 0; i < prof.rolls; i++) {
  const d = rollGoldenBossItemWithRates(740, 150, { goldRatePct: prof.goldRatePct, specialRatePct: prof.specialRatePct, equipRatePct: prof.equipRatePct, specialItems: prof.specialItems }, Math.random);
  if (d?.gold) { gold++; per[d.id] = (per[d.id] ?? 0) + 1; }
}
console.log('boss740 pool', boss.goldDrops.length, 'gold items/kill', (gold / K).toFixed(3), 'per item/kill', Object.entries(per).map(([k, v]) => k + ':' + (v / K).toFixed(3)).join(' '));
