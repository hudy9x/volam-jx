import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankCharacters, rankingSnapshot } from '../apps/server/src/account/rankings.ts';
import { START_MONEY, type RankingEntry } from '@vltk/shared';
import type { CharacterRecord } from '../apps/server/src/account/db.ts';
const row = (id: string, level = 10, exp = 0, money = 0, faction = 'shaolin'): RankingEntry => ({ id, name: id, level, exp, money, faction });
test('level precedes exp, ties have a deterministic order; input is not mutated', () => {
  const input = [row('c', 10, 90), row('b', 11, 0), row('a', 11, 0)];
  assert.deepEqual(rankCharacters(input, 'level').map(r => r.id), ['a', 'b', 'c']);
  assert.equal(input[0].id, 'c');
  assert.deepEqual(rankCharacters([row('a', 10, 2), row('b', 10, 4)], 'level').map(r => r.id), ['b', 'a']);
});
test('wealth uses wallet, filters before top 100 and includes zero balances', () => {
  const input = Array.from({ length: 110 }, (_, i) => row(String(i), 10, 0, i, 'shaolin'));
  input.push(row('other', 10, 0, 0, 'emei'));
  assert.equal(rankCharacters(input, 'wealth').length, 100);
  assert.equal(rankCharacters(input, 'wealth')[0].money, 109);
  assert.deepEqual(rankCharacters(input, 'wealth', 'emei').map(r => r.id), ['other']);
});
test('snapshot overlays online values, retains offline and excludes non-character actors', () => {
  const records = [row('a', 10, 1, 20), row('b', 12, 4, 30)] as unknown as CharacterRecord[];
  const result = rankingSnapshot(records, [row('a', 15, 5, 300), row('monster', 999)]);
  assert.deepEqual(result.map(r => [r.id, r.level, r.money]), [['a', 15, 300], ['b', 12, 30]]);
  assert.equal(records[0].level, 10);
  assert.equal('owner' in result[0], false);
});
test('legacy missing wallet uses starter amount and explicit zero remains zero', () => {
  const a = { ...row('a'), money: undefined } as unknown as CharacterRecord;
  const b = row('b') as unknown as CharacterRecord;
  assert.deepEqual(rankingSnapshot([a, b], []).map(r => r.money), [START_MONEY, 0]);
});
test('HTTP endpoint requires authentication, validates filters and returns public ranked data', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'jx-rankings-'));
  process.env.DB_PATH = join(dir, 'db.json');
  process.env.AUTH_SECRET = 'rankings-test-only';
  const { default: express } = await import('express');
  const { registerRankingRoutes } = await import('../apps/server/src/account/rankingRoutes.ts');
  const { issueToken } = await import('../apps/server/src/account/auth.ts');
  const { db } = await import('../apps/server/src/account/db.ts');
  db.addUser({ username: 'tester', salt: '', hash: '', characters: [] });
  db.addCharacter({ ...row('test-character', 20, 5, 999), owner: 'tester', gender: 'male', mapId: 37, x: 0, y: 0 } as CharacterRecord);
  const app = express();
  registerRankingRoutes(app, () => [row('test-character', 21, 9, 1200)]);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address() as { port: number };
  const url = `http://127.0.0.1:${address.port}/api/rankings`;
  const headers = { Authorization: `Bearer ${issueToken('tester')}` };
  try {
    assert.equal((await fetch(`${url}?kind=level`)).status, 401);
    assert.equal((await fetch(`${url}?kind=power`, { headers })).status, 400);
    assert.equal((await fetch(`${url}?kind=wealth&faction=invalid`, { headers })).status, 400);
    const result = await (await fetch(`${url}?kind=wealth`, { headers })).json();
    assert.equal(result.rows[0].money, 1200);
    assert.equal(result.rows[0].level, 21);
    assert.equal('owner' in result.rows[0], false);
    const empty = await (await fetch(`${url}?kind=level&faction=emei`, { headers })).json();
    assert.deepEqual(empty.rows, []);
    assert.equal(empty.updatedAt, result.updatedAt);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
    db.flush();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('excludeFromRankings loại bỏ nhân vật khỏi cả bảng cấp lẫn tài phú (offline & online)', () => {
  const records = [
    { ...row('bot-tk', 200, 9999, 999999), excludeFromRankings: true },
    row('player-1', 15, 10, 500),
  ] as unknown as CharacterRecord[];
  const snap = rankingSnapshot(records, [
    row('bot-tk', 200, 9999, 999999),
    row('player-1', 16, 20, 600),
  ]);
  assert.deepEqual(rankCharacters(snap, 'level').map(r => r.id), ['player-1']);
  assert.deepEqual(rankCharacters(snap, 'wealth').map(r => r.id), ['player-1']);
});

test('POST /api/dev/bots/exclude-rankings ẩn bot khỏi /api/rankings ngay lập tức và bỏ qua tài khoản thường', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'jx-rankings-exclude-'));
  process.env.DB_PATH ??= join(dir, 'db.json');
  process.env.AUTH_SECRET ??= 'rankings-test-only';
  const { default: express } = await import('express');
  const { registerRankingRoutes } = await import('../apps/server/src/account/rankingRoutes.ts');
  const { registerBotRoutes } = await import('../apps/server/src/dev/botAdmin.ts');
  const { issueToken } = await import('../apps/server/src/account/auth.ts');
  const { db } = await import('../apps/server/src/account/db.ts');

  db.addUser({ username: 'real_user', salt: '', hash: '', characters: [] });
  db.addCharacter({ ...row('real-char', 50, 0, 5000), owner: 'real_user', gender: 'male', mapId: 37, x: 0, y: 0 } as CharacterRecord);
  db.addUser({ username: 'tk_bot', salt: '', hash: '', characters: [], bot: true });
  db.addCharacter({ ...row('tk-char', 200, 0, 999999), owner: 'tk_bot', gender: 'male', mapId: 37, x: 0, y: 0, bot: { template: '', setup: {} as never, level: 200, faction: 'shaolin', pending: false } } as CharacterRecord);

  const app = express();
  app.use(express.json());
  registerRankingRoutes(app, () => [row('tk-char', 200, 0, 999999)]);
  registerBotRoutes(app);

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const headers = { Authorization: `Bearer ${issueToken('real_user')}`, 'Content-Type': 'application/json' };
  try {
    // Khởi tạo cache ban đầu: tk-char vẫn đang nằm trong BXH.
    const before = await (await fetch(`${baseUrl}/api/rankings?kind=level`, { headers })).json();
    assert.ok(before.rows.some((r: RankingEntry) => r.id === 'tk-char'));

    // Gọi exclude-rankings cho cả bot lẫn tài khoản người chơi thật.
    const res = await fetch(`${baseUrl}/api/dev/bots/exclude-rankings`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ usernames: ['tk_bot', 'real_user'], exclude: true }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.updated, 1);
    assert.equal(db.getCharacter('tk-char')?.excludeFromRankings, true);
    assert.equal(db.getCharacter('real-char')?.excludeFromRankings, undefined);

    // Cache BXH được xóa ngay: cả level và wealth đều không còn tk-char.
    const afterLevel = await (await fetch(`${baseUrl}/api/rankings?kind=level`, { headers })).json();
    const afterWealth = await (await fetch(`${baseUrl}/api/rankings?kind=wealth`, { headers })).json();
    assert.equal(afterLevel.rows.some((r: RankingEntry) => r.id === 'tk-char'), false);
    assert.equal(afterLevel.rows.some((r: RankingEntry) => r.id === 'real-char'), true);
    assert.equal(afterWealth.rows.some((r: RankingEntry) => r.id === 'tk-char'), false);
    assert.equal(afterWealth.rows.some((r: RankingEntry) => r.id === 'real-char'), true);

    // Gọi POST /api/dev/rankings/exclude cho nhân vật tài khoản thường.
    const resChar = await fetch(`${baseUrl}/api/dev/rankings/exclude`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ charIds: ['real-char'], exclude: true }),
    });
    assert.equal(resChar.status, 200);
    const bodyChar = await resChar.json();
    assert.equal(bodyChar.updated, 1);
    assert.equal(db.getCharacter('real-char')?.excludeFromRankings, true);

    const afterCharLevel = await (await fetch(`${baseUrl}/api/rankings?kind=level`, { headers })).json();
    const afterCharWealth = await (await fetch(`${baseUrl}/api/rankings?kind=wealth`, { headers })).json();
    assert.equal(afterCharLevel.rows.some((r: RankingEntry) => r.id === 'real-char'), false);
    assert.equal(afterCharWealth.rows.some((r: RankingEntry) => r.id === 'real-char'), false);

    // Kiểm chứng markCharacterExcludedFromRankings (idempotent) và xóa cache tức thì.
    const { isRankingDisqualifyingTokenOp, markCharacterExcludedFromRankings } = await import('../apps/server/src/world/token.ts');
    for (const op of ['level', 'exp', 'money', 'gold', 'skills', 'fortune', 'ring', 'horse150', 'tkAccum', 'trangbiThach', 'vanlocMaterials', 'huyenvienMaterials', 'kimoMaterials', 'potionMax', 'resetVuotAi'] as const) {
      assert.equal(isRankingDisqualifyingTokenOp(op), true, `op ${op} phải loại khỏi BXH`);
    }
    for (const op of ['sellAllEquip', 'sellAllEquipAndTk', 'arrangeBots', 'serverEvent', 'washPotential', 'washSkills', 'faction', 'gender', 'graduate'] as const) {
      assert.equal(isRankingDisqualifyingTokenOp(op), false, `op ${op} không được loại khỏi BXH`);
    }

    const { invalidateRankingsCache } = await import('../apps/server/src/account/rankingRoutes.ts');
    db.addUser({ username: 'normal_p', salt: '', hash: '', characters: [] });
    db.addCharacter({ ...row('normal-char', 25, 0, 50000), owner: 'normal_p', gender: 'male', mapId: 53, x: 0, y: 0 } as CharacterRecord);
    invalidateRankingsCache();
    const beforeNormal = await (await fetch(`${baseUrl}/api/rankings?kind=level`, { headers })).json();
    assert.equal(beforeNormal.rows.some((r: RankingEntry) => r.id === 'normal-char'), true);

    assert.equal(markCharacterExcludedFromRankings('normal-char'), true);
    assert.equal(markCharacterExcludedFromRankings('normal-char'), false);
    assert.equal(db.getCharacter('normal-char')?.excludeFromRankings, true);

    const afterNormal = await (await fetch(`${baseUrl}/api/rankings?kind=level`, { headers })).json();
    assert.equal(afterNormal.rows.some((r: RankingEntry) => r.id === 'normal-char'), false);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
    db.flush();
    rmSync(dir, { recursive: true, force: true });
    rmSync(process.env.DB_PATH!, { force: true });
  }
});
