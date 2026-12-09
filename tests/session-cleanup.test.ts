import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import {
  PROGRESS_VERSION,
  TOWN_MAP_ID,
  newProgress,
  setNavLoader,
  setSpawnLoader,
  type NavFile,
} from '@vltk/shared';

const TMP_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'jx-session-cleanup-'));
process.env.DB_PATH = path.join(TMP_ROOT, 'db.json');
process.env.AUTH_SECRET = 'session-cleanup-test-secret';

let db: typeof import('../apps/server/src/account/db.js').db;
let issueToken: typeof import('../apps/server/src/account/auth.js').issueToken;
let newPassword: typeof import('../apps/server/src/account/auth.js').newPassword;
let registerAuthRoutes: typeof import('../apps/server/src/account/auth.js').registerAuthRoutes;
let KICK_DUPLICATE_CODE: typeof import('../apps/server/src/net/MapRoom.js').KICK_DUPLICATE_CODE;
let MapRoom: typeof import('../apps/server/src/net/MapRoom.js').MapRoom;
let evictAccountSessions: typeof import('../apps/server/src/net/MapRoom.js').evictAccountSessions;
let evictCharacterSession: typeof import('../apps/server/src/net/MapRoom.js').evictCharacterSession;
let isOnline: typeof import('../apps/server/src/net/MapRoom.js').isOnline;

test.before(async () => {
  const sharedEsm = await import('@vltk/shared');
  const nav = JSON.parse(fs.readFileSync(path.resolve('apps/client/public/assets/maps/37/nav.json'), 'utf8')) as NavFile;
  sharedEsm.registerNav(TOWN_MAP_ID, nav.navigation);
  sharedEsm.setSpawnLoader(() => null);
  ({ db } = await import('../apps/server/src/account/db.js'));
  ({ issueToken, newPassword, registerAuthRoutes } = await import('../apps/server/src/account/auth.js'));
  ({
    KICK_DUPLICATE_CODE,
    MapRoom,
    evictAccountSessions,
    evictCharacterSession,
    isOnline,
  } = await import('../apps/server/src/net/MapRoom.js'));
});

interface MockClient {
  sessionId: string;
  auth?: { username: string; charId: string };
  view?: unknown;
  sent: { type: string | number; msg: unknown }[];
  left?: { code?: number; reason?: string };
  send(type: string | number, msg: unknown): void;
  leave(code?: number, reason?: string): void;
}

function makeClient(sessionId: string, auth?: { username: string; charId: string }): MockClient {
  return {
    sessionId,
    auth,
    sent: [],
    send(type, msg) {
      this.sent.push({ type, msg });
    },
    leave(code, reason) {
      this.left = { code, reason };
    },
  };
}

function makeRoom(roomId: string): InstanceType<typeof MapRoom> & {
  roomId: string;
  clients: MockClient[];
  onCreate(opts: { mapId: number; token: string; charId: string }): void;
} {
  const room = new MapRoom() as unknown as InstanceType<typeof MapRoom> & {
    roomId: string;
    clients: MockClient[];
    setSimulationInterval(cb: (dt: number) => void, ms: number): void;
    setPatchRate(ms: number): void;
    lock(): Promise<void>;
    broadcast(type: string | number, msg: unknown): void;
  };
  room.roomId = roomId;
  room.clients = [];
  room.setSimulationInterval = () => {};
  room.setPatchRate = () => {};
  room.lock = async () => {};
  room.broadcast = () => {};
  room.onCreate({ mapId: TOWN_MAP_ID, token: '', charId: '' });
  return room;
}

function ensureUserAndChar(username: string, charId: string, name: string): void {
  if (!db.getUser(username)) {
    db.addUser({ username, ...newPassword('test1234'), characters: [] });
  }
  if (!db.getCharacter(charId)) {
    db.addCharacter({
      id: charId,
      owner: username,
      name,
      faction: 'emei',
      series: 'thuy',
      gender: 'female',
      level: 100,
      mapId: TOWN_MAP_ID,
      x: 1600,
      y: 1600,
      progress: newProgress(),
      progressVersion: PROGRESS_VERSION,
    });
  }
}

test.after(() => {
  fs.rmSync(TMP_ROOT, { recursive: true, force: true });
});

test('1. MapRoom.maxMessagesPerSecond = 60', () => {
  const room = makeRoom('room-rate-60');
  try {
    assert.equal(room.maxMessagesPerSecond, 60);
  } finally {
    room.onDispose();
  }
});

test('2. onLeave vẫn xóa online ngay cả khi bước dọn ném lỗi hoặc khi chưa có sim', () => {
  ensureUserAndChar('acc_leave_err', 'char-leave-err', 'LeaveErr');
  const room = makeRoom('room-leave-err');
  try {
    const client = makeClient('sess-err', { username: 'acc_leave_err', charId: 'char-leave-err' });
    room.clients.push(client);
    const auth = room.onAuth(client as never, {
      mapId: TOWN_MAP_ID,
      token: issueToken('acc_leave_err'),
      charId: 'char-leave-err',
    });
    room.onJoin(client as never, { mapId: TOWN_MAP_ID, token: '', charId: 'char-leave-err' }, auth);
    assert.equal(isOnline('char-leave-err'), true);

    // Gây lỗi giả lập ở saveCharacter để kiểm tra nhánh finally trong cleanupPlayer
    (room as unknown as { saveCharacter: () => void }).saveCharacter = () => {
      throw new Error('simulated save failure');
    };
    assert.doesNotThrow(() => room.onLeave(client as never));
    assert.equal(isOnline('char-leave-err'), false);

    // Trường hợp !sim nhưng client.auth vẫn còn charId
    const clientNoSim = makeClient('sess-nosim', { username: 'acc_leave_err', charId: 'char-leave-err' });
    room.onJoin(clientNoSim as never, { mapId: TOWN_MAP_ID, token: '', charId: 'char-leave-err' }, auth);
    assert.equal(isOnline('char-leave-err'), true);
    for (const s of [...room.liveSims()]) {
      if (s.id === 'sess-nosim') {
        (room as unknown as { world: { removeSim: (id: string) => void } }).world.removeSim(s.id);
      }
    }
    room.onLeave(clientNoSim as never);
    assert.equal(isOnline('char-leave-err'), false);
  } finally {
    room.onDispose();
  }
});

test('3. onDispose xóa sạch mọi phiên online thuộc phòng bị hủy', () => {
  ensureUserAndChar('acc_dispose', 'char-dispose-1', 'DisposeOne');
  const room = makeRoom('room-dispose');
  const client = makeClient('sess-dispose', { username: 'acc_dispose', charId: 'char-dispose-1' });
  room.clients.push(client);
  const auth = room.onAuth(client as never, {
    mapId: TOWN_MAP_ID,
    token: issueToken('acc_dispose'),
    charId: 'char-dispose-1',
  });
  room.onJoin(client as never, { mapId: TOWN_MAP_ID, token: '', charId: 'char-dispose-1' }, auth);
  assert.equal(isOnline('char-dispose-1'), true);

  room.onDispose();
  assert.equal(isOnline('char-dispose-1'), false);
});

test('4. onAuth tự đá phiên cũ (code 4001) và onLeave trễ của client cũ không xóa nhầm phiên mới', () => {
  ensureUserAndChar('acc_dup', 'char-dup-1', 'DupChar');
  const room = makeRoom('room-dup');
  try {
    const oldClient = makeClient('sess-old', { username: 'acc_dup', charId: 'char-dup-1' });
    room.clients.push(oldClient);
    const auth1 = room.onAuth(oldClient as never, {
      mapId: TOWN_MAP_ID,
      token: issueToken('acc_dup'),
      charId: 'char-dup-1',
    });
    room.onJoin(oldClient as never, { mapId: TOWN_MAP_ID, token: '', charId: 'char-dup-1' }, auth1);
    assert.equal(isOnline('char-dup-1'), true);

    const newClient = makeClient('sess-new', { username: 'acc_dup', charId: 'char-dup-1' });
    room.clients.push(newClient);
    const auth2 = room.onAuth(newClient as never, {
      mapId: TOWN_MAP_ID,
      token: issueToken('acc_dup'),
      charId: 'char-dup-1',
    });
    assert.equal(oldClient.left?.code, KICK_DUPLICATE_CODE);
    assert.equal(isOnline('char-dup-1'), false);

    room.onJoin(newClient as never, { mapId: TOWN_MAP_ID, token: '', charId: 'char-dup-1' }, auth2);
    assert.equal(isOnline('char-dup-1'), true);

    // Nếu Colyseus gọi onLeave cho oldClient sau khi newClient đã vào cùng roomId,
    // phiên mới vẫn phải giữ nguyên trạng thái online.
    room.onLeave(oldClient as never);
    assert.equal(isOnline('char-dup-1'), true);

    assert.equal(evictCharacterSession('char-dup-1'), true);
    assert.equal(newClient.left?.code, KICK_DUPLICATE_CODE);
    assert.equal(isOnline('char-dup-1'), false);
  } finally {
    room.onDispose();
  }
});

test('5. Đăng nhập POST /api/login xóa toàn bộ phiên đang chạy của tài khoản', async () => {
  ensureUserAndChar('acc_login_evict', 'char-login-1', 'LoginOne');
  ensureUserAndChar('acc_login_evict', 'char-login-2', 'LoginTwo');
  ensureUserAndChar('acc_other', 'char-other-1', 'OtherOne');

  const room = makeRoom('room-login-evict');
  const c1 = makeClient('sess-l1', { username: 'acc_login_evict', charId: 'char-login-1' });
  const c2 = makeClient('sess-l2', { username: 'acc_login_evict', charId: 'char-login-2' });
  const cOther = makeClient('sess-other', { username: 'acc_other', charId: 'char-other-1' });
  room.clients.push(c1, c2, cOther);

  for (const [cl, u, cid] of [
    [c1, 'acc_login_evict', 'char-login-1'],
    [c2, 'acc_login_evict', 'char-login-2'],
    [cOther, 'acc_other', 'char-other-1'],
  ] as const) {
    const a = room.onAuth(cl as never, { mapId: TOWN_MAP_ID, token: issueToken(u), charId: cid });
    room.onJoin(cl as never, { mapId: TOWN_MAP_ID, token: '', charId: cid }, a);
  }
  assert.equal(isOnline('char-login-1'), true);
  assert.equal(isOnline('char-login-2'), true);
  assert.equal(isOnline('char-other-1'), true);

  const app = express();
  registerAuthRoutes(app, { onLogin: username => { evictAccountSessions(username); } });
  const srv = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => srv.once('listening', () => resolve()));
  const addr = srv.address() as { port: number };
  try {
    const res = await fetch(`http://127.0.0.1:${addr.port}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'acc_login_evict', password: 'test1234' }),
    });
    assert.equal(res.status, 200);
    assert.equal(isOnline('char-login-1'), false);
    assert.equal(isOnline('char-login-2'), false);
    assert.equal(c1.left?.code, KICK_DUPLICATE_CODE);
    assert.equal(c2.left?.code, KICK_DUPLICATE_CODE);
    assert.equal(isOnline('char-other-1'), true);
    assert.equal(cOther.left, undefined);
  } finally {
    srv.close();
    room.onDispose();
  }
});
