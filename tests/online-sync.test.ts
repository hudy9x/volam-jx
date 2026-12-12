import test from 'node:test';
import assert from 'node:assert/strict';
import { S2C } from '@vltk/shared';
import {
  ONLINE_SYNC_INTERVAL_MS,
  broadcastOnlineCount,
  chatOffline,
  chatOnline,
  chatRoomOpen,
  onlineCount,
} from '../apps/server/src/world/chat.js';
import { chatOnlineCount, receiveOnlineCount } from '../apps/client/src/state/chat.js';

test('Server chỉ đồng bộ S2C.online định kỳ mỗi 60s thay vì phát ngay khi vào/rời map', (t) => {
  assert.equal(ONLINE_SYNC_INTERVAL_MS, 60_000);
  t.mock.timers.enable({ apis: ['setInterval'] });

  const room1Sent: Array<{ type: string; msg: unknown }> = [];
  const room2Sent: Array<{ type: string; msg: unknown }> = [];
  const close1 = chatRoomOpen((type, msg) => room1Sent.push({ type, msg }));
  const close2 = chatRoomOpen((type, msg) => room2Sent.push({ type, msg }));
  const onlineUsers = new Set<string>();
  const baseCount = onlineCount();

  try {
    chatOnline('alice');
    onlineUsers.add('alice');
    chatOnline('bob');
    onlineUsers.add('bob');
    chatOffline('alice');
    onlineUsers.delete('alice');

    assert.equal(onlineCount(), baseCount + 1);
    assert.equal(room1Sent.length, 0);
    assert.equal(room2Sent.length, 0);

    t.mock.timers.tick(59_999);
    assert.equal(room1Sent.length, 0);
    assert.equal(room2Sent.length, 0);

    t.mock.timers.tick(1);
    assert.equal(room1Sent.length, 1);
    assert.equal(room2Sent.length, 1);
    assert.deepEqual(room1Sent[0], { type: S2C.online, msg: { n: baseCount + 1 } });
    assert.deepEqual(room2Sent[0], { type: S2C.online, msg: { n: baseCount + 1 } });

    chatOnline('carol');
    onlineUsers.add('carol');
    assert.equal(onlineCount(), baseCount + 2);
    assert.equal(room1Sent.length, 1);

    t.mock.timers.tick(60_000);
    assert.equal(room1Sent.length, 2);
    assert.equal(room2Sent.length, 2);
    assert.deepEqual(room1Sent[1], { type: S2C.online, msg: { n: baseCount + 2 } });

    assert.equal(broadcastOnlineCount(), baseCount + 2);
    assert.equal(room1Sent.length, 3);
    assert.equal(room2Sent.length, 3);

    close1();
    close2();
    t.mock.timers.tick(120_000);
    assert.equal(room1Sent.length, 3);
    assert.equal(room2Sent.length, 3);
  } finally {
    close1();
    close2();
    for (const u of onlineUsers) chatOffline(u);
    t.mock.timers.reset();
  }
});

test('Client receiveOnlineCount bỏ qua giá trị trùng lặp và chuẩn hóa số âm/NaN', () => {
  const prev = chatOnlineCount.get();
  const seen: number[] = [];
  const stop = chatOnlineCount.watch(n => seen.push(n), false);

  try {
    receiveOnlineCount(prev);
    assert.deepEqual(seen, []);

    receiveOnlineCount(12);
    receiveOnlineCount(12);
    receiveOnlineCount('12');
    assert.deepEqual(seen, [12]);

    receiveOnlineCount(-5);
    assert.deepEqual(seen, [12, 0]);

    receiveOnlineCount(Number.NaN);
    assert.deepEqual(seen, [12, 0]);

    receiveOnlineCount(7.9);
    assert.deepEqual(seen, [12, 0, 7]);
  } finally {
    stop();
    chatOnlineCount.set(prev);
  }
});
