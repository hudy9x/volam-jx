import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function runInChild(env: Record<string, string>, script: string): string {
  return execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], {
    cwd: process.cwd(),
    env: { ...process.env, ...env },
    encoding: 'utf8',
  });
}

test('auto-migrates legacy db.json once without deleting it and preserves all tables', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jx-sqlite-migrate-'));
  const jsonPath = join(dir, 'db.json');
  const sqlitePath = join(dir, 'db.sqlite');
  const legacyPayload = {
    users: {
      alice: { username: 'alice', salt: 's1', hash: 'h1', characters: ['c1'], chat: [10], stashMoney: 5000, stashKnb: 3 },
    },
    characters: {
      c1: { id: 'c1', owner: 'alice', name: 'Alice', faction: 'shaolin', gender: 'male', level: 80, mapId: 78, x: 100, y: 200, money: 12345 },
    },
    mails: {
      c1: [{ id: 'm1', fromCharId: 'c2', fromName: 'Bob', toCharId: 'c1', sentAt: 1000, money: 500, items: [], read: false, claimed: false }],
    },
    chat: {
      nextId: 11,
      lines: [{ id: 10, ch: 'world', from: 'Alice', text: 'Xin chao', at: 2000 }],
    },
    marketSales: [
      { at: 3000, offerId: 10, uid: 'u1', def: 'melee-1-1', group: 'weapon', score: 5, currency: 'money', price: 1000, buyer: 'c1', seller: 'c2', eligible: true },
    ],
    cityTreasuries: {
      '78': { cityId: 78, governorCharId: null, governorName: null, governorGuild: null, taxMoney: 999, taxKnb: 2, txCount: 1, updatedAt: 4000, byMap: {} },
    },
    expElixir: { normal: 2, special: 3 },
    luckyNumber: { roundId: 5, numbers: [1, 2], results: [1], startedAt: 5000, endsAt: 6000 },
    tongKim: { durationSec: 900, marshalDelaySec: 300, bossDamagePercent: 10 },
    serverEvent: { enabled: true, expMultiplier: 2 },
  };
  const originalRaw = JSON.stringify(legacyPayload, null, 2);
  writeFileSync(jsonPath, originalRaw);

  try {
    const out = runInChild(
      { DB_PATH: jsonPath },
      `
        import { db } from './apps/server/src/account/db.ts';
        const u = db.getUser('alice');
        const c = db.getCharacter('c1');
        const mails = db.getMails('c1');
        const chat = db.chat();
        const sales = db.marketSales();
        const tr = db.getCityTreasury(78);
        console.log(JSON.stringify({
          userStashMoney: u?.stashMoney,
          charName: c?.name,
          mailCount: mails.length,
          mailMoney: mails[0]?.money,
          chatNextId: chat.nextId,
          chatText: chat.lines[0]?.text,
          salesCount: sales.length,
          taxMoney: tr.taxMoney,
          expNormal: db.getExpElixir()?.normal,
          tkDuration: db.getTongKimConfig()?.durationSec,
          evMult: db.getServerEvent()?.expMultiplier,
        }));
      `,
    );
    const parsed = JSON.parse(out.trim().split('\n').pop()!);
    assert.equal(parsed.userStashMoney, 5000);
    assert.equal(parsed.charName, 'Alice');
    assert.equal(parsed.mailCount, 1);
    assert.equal(parsed.mailMoney, 500);
    assert.equal(parsed.chatNextId, 11);
    assert.equal(parsed.chatText, 'Xin chao');
    assert.equal(parsed.salesCount, 1);
    assert.equal(parsed.taxMoney, 999);
    assert.equal(parsed.expNormal, 2);
    assert.equal(parsed.tkDuration, 900);
    assert.equal(parsed.evMult, 2);
    assert.equal(existsSync(sqlitePath), true);
    assert.equal(readFileSync(jsonPath, 'utf8'), originalRaw);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('persists dirty-tracked mutations across process restarts', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jx-sqlite-persist-'));
  const dbPath = join(dir, 'db.sqlite');
  try {
    runInChild(
      { DB_PATH: dbPath },
      `
        import { db } from './apps/server/src/account/db.ts';
        db.addUser({ username: 'bob', salt: 's', hash: 'h', characters: [], stashMoney: 100 });
        db.addUser({ username: 'temp', salt: 's', hash: 'h', characters: [] });
        db.addCharacter({ id: 'c_bob', owner: 'bob', name: 'Bob', faction: 'wudang', gender: 'male', level: 50, mapId: 1, x: 10, y: 20, money: 500 });
        db.updateCharacter('c_bob', { money: 900, level: 51 });
        const u = db.getUser('bob');
        u.stashMoney = 777;
        db.markUserDirty('bob');
        db.deleteUser('temp');
        db.addMail('c_bob', { id: 'm1', fromCharId: 'x', fromName: 'X', toCharId: 'c_bob', sentAt: 10, money: 100, items: [], read: false, claimed: false });
        db.addMail('c_bob', { id: 'm2', fromCharId: 'x', fromName: 'X', toCharId: 'c_bob', sentAt: 20, money: 200, items: [], read: false, claimed: false });
        db.updateMail('c_bob', 'm1', m => ({ ...m, read: true }));
        db.removeMail('c_bob', 'm2');
        const chat = db.chat();
        chat.lines.push({ id: chat.nextId++, ch: 'world', from: 'Bob', text: 'hi', at: 100 });
        db.markChatDirty(1);
        db.marketSales().push({ at: 200, offerId: 1, uid: 'u9', def: 'melee-1-1', group: 'weapon', score: 1, currency: 'money', price: 50, buyer: 'c_bob', seller: 'x', eligible: true });
        db.markMarketSalesDirty();
        db.recordCityTax(78, 10000, 'money');
        db.close();
      `,
    );

    const verifyOut = runInChild(
      { DB_PATH: dbPath },
      `
        import { db } from './apps/server/src/account/db.ts';
        console.log(JSON.stringify({
          bobStash: db.getUser('bob')?.stashMoney,
          tempExists: !!db.getUser('temp'),
          charMoney: db.getCharacter('c_bob')?.money,
          charLevel: db.getCharacter('c_bob')?.level,
          mails: db.getMails('c_bob').map(m => ({ id: m.id, read: m.read })),
          chatCount: db.chat().lines.length,
          chatNextId: db.chat().nextId,
          salesCount: db.marketSales().length,
          taxTx: db.getCityTreasury(78).txCount,
        }));
      `,
    );
    const res = JSON.parse(verifyOut.trim().split('\n').pop()!);
    assert.equal(res.bobStash, 777);
    assert.equal(res.tempExists, false);
    assert.equal(res.charMoney, 900);
    assert.equal(res.charLevel, 51);
    assert.deepEqual(res.mails, [{ id: 'm1', read: true }]);
    assert.equal(res.chatCount, 1);
    assert.equal(res.chatNextId, 2);
    assert.equal(res.salesCount, 1);
    assert.equal(res.taxTx, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('dirty flush with 350 characters and 3000 mails completes in under 30ms', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jx-sqlite-bench-'));
  const dbPath = join(dir, 'db.sqlite');
  try {
    const out = runInChild(
      { DB_PATH: dbPath },
      `
        import { db } from './apps/server/src/account/db.ts';
        for (let i = 0; i < 350; i++) {
          const u = 'bot_' + i;
          db.addUser({ username: u, salt: 's', hash: 'h', characters: [] });
          db.addCharacter({
            id: 'c_' + i, owner: u, name: 'Bot_' + i, faction: 'shaolin', gender: 'male',
            level: 80, mapId: 78, x: 100, y: 100, money: 50000,
            bag: new Array(120).fill(null),
          });
        }
        for (let i = 0; i < 3000; i++) {
          db.addMail('c_' + (i % 30), {
            id: 'mail_' + i, fromCharId: 'c_100', fromName: 'Bot_100', toCharId: 'c_' + (i % 30),
            sentAt: 1000 + i, money: 0, items: [{ uid: 'it_' + i, def: 'melee-1-1', series: 'gold', lines: [] }],
            read: false, claimed: false,
          });
        }
        db.flush();
        for (let i = 0; i < 10; i++) {
          db.updateCharacter('c_' + i, { x: 200 + i, y: 300 + i, money: 99999 });
        }
        const t0 = performance.now();
        db.flush();
        const elapsed = performance.now() - t0;
        const st = db.stats();
        console.log(JSON.stringify({ elapsed, lastRows: st.lastRows }));
        db.close();
      `,
    );
    const { elapsed, lastRows } = JSON.parse(out.trim().split('\n').pop()!);
    assert.equal(lastRows, 10);
    assert.ok(elapsed < 30, `Expected dirty flush < 30ms, got ${elapsed.toFixed(2)}ms`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('mapAvailable caches repeated lookups and force=true reflects disabled-maps changes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jx-map-cache-'));
  const disabledFile = join(dir, 'disabled-maps.json');
  writeFileSync(disabledFile, JSON.stringify({ version: 1, disabled: [] }));
  try {
    const out = runInChild(
      { MAP_DISABLED_FILE: disabledFile },
      `
        import { writeFileSync } from 'node:fs';
        import { mapAvailable } from './apps/server/src/mapRegistry.ts';
        const first = mapAvailable(53, true);
        const cached = mapAvailable(53, false);
        writeFileSync(${JSON.stringify(disabledFile)}, JSON.stringify({ version: 1, disabled: [53] }));
        const stillCached = mapAvailable(53, false);
        const forced = mapAvailable(53, true);
        console.log(JSON.stringify({ first, cached, stillCached, forced }));
      `,
    );
    const res = JSON.parse(out.trim().split('\n').pop()!);
    assert.equal(res.first, true);
    assert.equal(res.cached, true);
    assert.equal(res.stillCached, true);
    assert.equal(res.forced, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
