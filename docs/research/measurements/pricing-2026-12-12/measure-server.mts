import fs from 'node:fs';
await import('/Users/hudy/ws/jx-system-online/apps/server/src/index.ts');
const { LIVE_WORLDS } = await import('/Users/hudy/ws/jx-system-online/apps/server/src/net/MapRoom.js');
const out = fs.createWriteStream('/tmp/jx-measure/boss-samples.jsonl', { flags: 'a' });
setInterval(() => {
  const t = Date.now();
  for (const [mapId, w] of LIVE_WORLDS) {
    const players = [...w.sims.values()].filter((s: any) => s.kind === 'player');
    for (const s of w.sims.values() as any) {
      if (s.kind !== 'monster' || !s.a || s.a.boss < 2) continue;
      const near = players.filter((p: any) => Math.hypot(p.a.x - s.a.x, (p.a.y - s.a.y) * 2) < 900);
      out.write(JSON.stringify({ t, mapId, id: s.def?.id, name: s.a.name, hp: s.a.hp, maxHp: s.a.maxHp, dead: !!s.dead || s.a.hp <= 0, near: near.length, nearAlive: near.filter((p: any) => p.a.hp > 0).length }) + '\n');
    }
  }
}, 1000);
console.log('[measure] hook on');
