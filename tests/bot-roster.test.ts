import assert from 'node:assert/strict';
import { botGreenLines, forgedMagic, magicRange, BOT_DUAL_POTION, ITEMS, SHOP_ITEMS, potionTotal, BOT_LEVEL_BANDS, DEFAULT_BOT_TEMPLATE, HORSES, MAPS, botHorsePool, botMapIds, normalizeBotTemplate, BOT_ROSTER, FACTIONS, factionAllowsGender, normalizeBotScenario, selectBotsBalanced } from '../packages/shared/src/index.js';

// Roster edits must keep every saved scenario's identity stable and every character valid.
assert.equal(BOT_ROSTER.length, 218);
assert.equal(new Set(BOT_ROSTER.map(b => b.id)).size, 218);
assert.equal(new Set(BOT_ROSTER.map(b => b.name.toLowerCase())).size, 218);
for (const b of BOT_ROSTER) {
  assert.match(b.id, /^botfixed_\d{3}$/);
  assert.ok(b.name.trim().length >= 2 && b.name.length <= 16, b.name);
  assert.ok(FACTIONS[b.faction], b.name);
  assert.ok(factionAllowsGender(b.faction, b.gender), b.name);
}
const counts = Object.keys(FACTIONS).map(id => BOT_ROSTER.filter(b => b.faction === id).length);
assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, 'All twelve factions should be represented evenly');

const ids = ['botfixed_200', 'botfixed_001'];
assert.deepEqual(normalizeBotScenario({ bots: { usernames: [...ids, ids[0]] } }).bots.usernames, ids);
// Explicit empty selection must never fall back to "all prefix bots".
assert.deepEqual(normalizeBotScenario({ bots: { usernames: [] } }).bots.usernames, []);
assert.equal(normalizeBotScenario({ bots: { prefix: 'bot', count: 10 } }).bots.usernames, undefined);
assert.deepEqual(normalizeBotScenario({ bots: { usernames: ['<script>', 1, ...ids] } }).bots.usernames, ids);
console.log('Bot roster and scenario compatibility checks passed');

assert.deepEqual(BOT_LEVEL_BANDS, [[40, 69], [70, 90], [110, 150], [150, 200]]);
assert.equal(DEFAULT_BOT_TEMPLATE.tiers, true);
assert.equal(DEFAULT_BOT_TEMPLATE.ring, false);
assert.equal(normalizeBotTemplate({ gear: 'green', title: 'Luyện công' }).gear, 'green');
assert.equal(normalizeBotTemplate({ title: 'Luyện công' }).title, 'Luyện công');
for (const level of [40, 69, 70, 90, 110, 150]) {
  const pool = botHorsePool(level); assert.ok(pool.length > 0);
  for (const id of pool) assert.ok(Number(HORSES[id].req.find(([k]) => k === 'requirelevel')?.[1] ?? 0) <= level);
  if (level >= 110) { const eligible = Object.values(HORSES).filter(h => Number(h.req.find(([k]) => k === 'requirelevel')?.[1] ?? 0) <= level); const strongest = Math.max(...eligible.map(h => h.speedPct)); assert.ok(pool.every(id => HORSES[id].speedPct >= strongest - 10)); }
}
assert.ok(botMapIds('town').every(id => MAPS[id].safe));
assert.ok(botMapIds('training').every(id => !MAPS[id].safe));
assert.ok(botMapIds('town').length && botMapIds('training').length);
console.log('Bot level bands, template titles, horse eligibility/strength and map groups passed');

// USER: both mandatory weapon prefixes must survive the six-line selection even on low-tier weapons.
for (const def of SHOP_ITEMS.smith.filter(d => d.kind === 'melee' || d.kind === 'range')) {
  for (let series = 0; series < 5; series++) {
    const lines = botGreenLines(def, series);
    const magic = forgedMagic(lines);
    for (const attr of ['steallifeenhance_p', 'stealmanaenhance_p']) {
      const line = magic.find(l => l[0] === attr);
      assert.ok(line, `${def.id}: missing ${attr}`);
      assert.equal(line[1], magicRange(attr, true)![1]);
      assert.equal(line[2], undefined, 'Steals must be always-active prefixes');
    }
    const attrs = magic.map(l => l[0]);
    assert.equal(new Set(attrs).size, attrs.length);
    assert.ok(magic.length <= 6);
  }
}
assert.equal(DEFAULT_BOT_TEMPLATE.hpPotion, BOT_DUAL_POTION);
assert.equal(DEFAULT_BOT_TEMPLATE.mpPotion, BOT_DUAL_POTION);
assert.ok(DEFAULT_BOT_TEMPLATE.hpCount + DEFAULT_BOT_TEMPLATE.mpCount > 0);
assert.equal(potionTotal(ITEMS[BOT_DUAL_POTION], 'hp'), 5000);
assert.equal(potionTotal(ITEMS[BOT_DUAL_POTION], 'mp'), 5000);
assert.equal(normalizeBotTemplate({}).hpPotion, BOT_DUAL_POTION);
assert.equal(normalizeBotTemplate({ hpPotion: '', hpCount: 0 }).hpCount, 0);
console.log('All smith weapon types/tiers/elements retain max active HP/MP steals; dual potion defaults passed');

// Balanced faction selection (randomized round-robin)
const makeRng = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
};
const countByFaction = (list: readonly { faction: string }[]) => {
  const m = new Map<string, number>();
  for (const b of list) m.set(b.faction, (m.get(b.faction) ?? 0) + 1);
  return m;
};

// Pick 20 from 218 bots across 12 factions -> all 12 factions (including xiaoyao), 1..2 per faction
const pick20 = selectBotsBalanced(BOT_ROSTER, 20, makeRng(1));
assert.equal(pick20.length, 20);
assert.equal(new Set(pick20.map(b => b.id)).size, 20);
const pick20Counts = countByFaction(pick20);
assert.equal(pick20Counts.size, 12);
assert.ok((pick20Counts.get('xiaoyao') ?? 0) >= 1, 'xiaoyao must be included when picking 20');
assert.ok(Math.max(...pick20Counts.values()) - Math.min(...pick20Counts.values()) <= 1);

// Pick 24 from 218 bots -> exactly 2 per faction
const pick24 = selectBotsBalanced(BOT_ROSTER, 24, makeRng(2));
assert.equal(pick24.length, 24);
const pick24Counts = countByFaction(pick24);
assert.equal(pick24Counts.size, 12);
assert.ok([...pick24Counts.values()].every(c => c === 2));

// Uneven pool: A has 1, B has 5, C has 5 -> pick 8 gives A=1 and B/C split 3 and 4
const uneven = [
  { id: 'a1', faction: 'a' },
  ...[1, 2, 3, 4, 5].map(i => ({ id: `b${i}`, faction: 'b' })),
  ...[1, 2, 3, 4, 5].map(i => ({ id: `c${i}`, faction: 'c' })),
];
const pick8 = selectBotsBalanced(uneven, 8, makeRng(3));
assert.equal(pick8.length, 8);
const pick8Counts = countByFaction(pick8);
assert.equal(pick8Counts.get('a'), 1);
assert.deepEqual([pick8Counts.get('b'), pick8Counts.get('c')].sort(), [3, 4]);

// Edge cases: count <= 0, empty list, count > length
assert.deepEqual(selectBotsBalanced(BOT_ROSTER, 0, makeRng(4)), []);
assert.deepEqual(selectBotsBalanced(BOT_ROSTER, -5, makeRng(4)), []);
assert.deepEqual(selectBotsBalanced([], 10, makeRng(4)), []);
assert.equal(selectBotsBalanced(uneven, 99, makeRng(4)).length, uneven.length);

// Different PRNG seeds yield different remainder distributions / bot selections
const pick20SeedA = selectBotsBalanced(BOT_ROSTER, 20, makeRng(101)).map(b => b.id).sort();
const pick20SeedB = selectBotsBalanced(BOT_ROSTER, 20, makeRng(202)).map(b => b.id).sort();
assert.notDeepEqual(pick20SeedA, pick20SeedB);
console.log('Balanced faction selection checks passed');
