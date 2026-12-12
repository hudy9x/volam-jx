import { rollMoneyWithProfile } from '/Users/hudy/ws/jx-system-online/packages/shared/src/formulas/drops.ts';
import { resolveDropProfile } from '/Users/hudy/ws/jx-system-online/packages/shared/src/drops/config.ts';
const N = 200000;
for (const tier of [0, 1, 2] as const) {
  const p = resolveDropProfile(tier, undefined, tier === 2 ? 'major' : undefined, tier === 2 ? { dropRolls: 30, blueRatePct: 73.6, specialRatePct: 19.9, goldRatePct: 3.4 } as any : undefined);
  const out: string[] = [];
  for (const lv of [40, 70, 100, 150, 200]) {
    let s = 0; for (let i = 0; i < N; i++) s += rollMoneyWithProfile(lv, 50, p.moneyRatePct, p.moneyMul, Math.random);
    out.push(`lv${lv}:${(s / N).toFixed(0)}`);
  }
  console.log(`tier${tier} moneyRate=${p.moneyRatePct}% mul=${p.moneyMul} → TB tiền/lần hạ`, out.join('  '));
}
