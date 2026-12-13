import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BAG_SIZE, C2S, DEFAULT_AUTO, MAIL_LIMITS, QUALITY, TOKEN_ITEM_ID, TOWN_PORTAL_ID,
  normalizeBotScenario, shouldMailFarmItem, isDaTauAccessory,
  type Item, type MailSendMsg,
} from '@vltk/shared';
import { db } from '../apps/server/src/account/db.js';
import { claimMail, deleteMail, listMailInbox, sendMail } from '../apps/server/src/world/mail.js';
import { makeItem } from '../apps/server/src/world/inventory.js';
import type { Sim } from '../apps/server/src/world/entity.js';
import { BotMailRelay } from '../tools/bots/runner/BotMailRelay.js';

function makeSim(charId: string, name: string, money = 100_000): Sim {
  return {
    id: `sess_${charId}`,
    charId,
    kind: 'player',
    money,
    knb: 0,
    bag: Array(BAG_SIZE).fill(null),
    equip: {},
    skills: new Map(),
    a: {
      name,
      level: 70,
      faction: 'tianren',
      stallTitle: '',
    },
  } as unknown as Sim;
}

function setupTwoChars() {
  db.resetMailsForTest();
  const senderId = 'test_mail_sender_char';
  const recvId = 'test_mail_recv_char';
  db.addUser({ username: 'test_mail_u1', salt: 's', hash: 'h', characters: [senderId] });
  db.addUser({ username: 'test_mail_u2', salt: 's', hash: 'h', characters: [recvId] });
  db.replaceCharacter({
    id: senderId, owner: 'test_mail_u1', name: 'NguoiGuiThu', faction: 'tianren',
    gender: 'male', level: 70, mapId: 167, x: 1000, y: 1000, series: 'hoa',
  });
  db.replaceCharacter({
    id: recvId, owner: 'test_mail_u2', name: 'ThuongNhanThu', faction: 'emei',
    gender: 'female', level: 20, mapId: 78, x: 1000, y: 1000, series: 'thuy',
  });
  return {
    sender: makeSim(senderId, 'NguoiGuiThu', 200_000),
    recv: makeSim(recvId, 'ThuongNhanThu', 50_000),
  };
}

test('Mail: gửi thư kèm đồ + tiền, nhận thư và xóa thư thành công', () => {
  const { sender, recv } = setupTwoChars();
  const ring = makeItem('ring-0-5')!;
  ring.q = QUALITY.magic;
  sender.bag![0] = ring;

  const sent = sendMail(sender, {
    toName: 'ThuongNhanThu',
    subject: 'Gửi nhẫn',
    body: 'Nhờ bán giúp',
    bagIndices: [0],
    money: 25_000,
  });
  assert.equal(sent.error, undefined);
  assert.ok(sent.mail);
  assert.equal(sender.bag![0], null);
  assert.equal(sender.money, 175_000);

  const inbox = listMailInbox(recv.charId!);
  assert.equal(inbox.unread, 1);
  assert.equal(inbox.mails.length, 1);
  assert.equal(inbox.mails[0].items.length, 1);
  assert.equal(inbox.mails[0].money, 25_000);

  // Chặn xóa khi còn đồ/tiền
  const delBeforeClaim = deleteMail(recv.charId!, inbox.mails[0].id);
  assert.ok(delBeforeClaim.error);

  const claimed = claimMail(recv, inbox.mails[0].id);
  assert.equal(claimed.error, undefined);
  assert.equal(claimed.claimedItems, 1);
  assert.equal(claimed.claimedMoney, 25_000);
  assert.equal(recv.money, 75_000);
  assert.ok(recv.bag!.some(it => it?.uid === ring.uid));

  const delAfter = deleteMail(recv.charId!, inbox.mails[0].id);
  assert.equal(delAfter.error, undefined);
  assert.equal(listMailInbox(recv.charId!).mails.length, 0);
});

test('Mail: chặn gửi Lệnh bài/Thổ Địa Phù, quá 12 món, đang bày bán, và nhận từng phần khi túi đầy', () => {
  const { sender, recv } = setupTwoChars();

  const token = makeItem(TOKEN_ITEM_ID)!;
  const portal = makeItem(TOWN_PORTAL_ID)!;
  sender.bag![0] = token;
  sender.bag![1] = portal;
  assert.ok(sendMail(sender, { toName: 'ThuongNhanThu', bagIndices: [0] }).error);
  assert.ok(sendMail(sender, { toName: 'ThuongNhanThu', bagIndices: [1] }).error);

  // Quá 12 món
  const tooMany = Array.from({ length: MAIL_LIMITS.maxItemsPerMail + 1 }, (_, i) => i + 2);
  for (const idx of tooMany) sender.bag![idx] = makeItem('ring-0-3')!;
  assert.ok(sendMail(sender, { toName: 'ThuongNhanThu', bagIndices: tooMany }).error);

  // Gửi 2 nhẫn hợp lệ
  const okSend = sendMail(sender, { toName: 'ThuongNhanThu', bagIndices: [2, 3], money: 0 });
  assert.equal(okSend.error, undefined);

  // Đang bày bán thì không nhận được
  recv.a.stallTitle = 'Bán đồ';
  assert.ok(claimMail(recv, okSend.mail!.id).error);
  recv.a.stallTitle = '';

  // Lấp đầy túi chỉ chừa đúng 1 ô trống (1x1)
  for (let i = 0; i < BAG_SIZE - 1; i++) {
    recv.bag![i] = makeItem('ring-0-1')!;
  }
  const partialClaim = claimMail(recv, okSend.mail!.id);
  assert.equal(partialClaim.error, undefined);
  assert.equal(partialClaim.claimedItems, 1);
  assert.equal(partialClaim.partial, true);
  assert.equal(listMailInbox(recv.charId!).mails[0].items.length, 1);
});

test('Bot filter: shouldMailFarmItem giữ đồ tốt + nhẫn/ngọc bội/dây chuyền Dã Tẩu, loại đồ thường & thuốc', () => {
  const whiteRing = makeItem('ring-0-3')!;
  const whitePendant = makeItem('pendant-0-4')!;
  const whiteAmulet = makeItem('amulet-0-4')!;
  const whiteArmor = makeItem('armor-0-3')!;
  const potion = makeItem('potion-2-5')!;
  const token = makeItem(TOKEN_ITEM_ID)!;

  assert.equal(isDaTauAccessory(whiteRing), true);
  assert.equal(isDaTauAccessory(whitePendant), true);
  assert.equal(isDaTauAccessory(whiteAmulet), true);
  assert.equal(isDaTauAccessory(whiteArmor), false);

  assert.equal(shouldMailFarmItem(whiteRing, { sendDaTauAccessories: true }), true);
  assert.equal(shouldMailFarmItem(whitePendant, { sendDaTauAccessories: true }), true);
  assert.equal(shouldMailFarmItem(whiteAmulet, { sendDaTauAccessories: true }), true);
  assert.equal(shouldMailFarmItem(whiteArmor, { sendDaTauAccessories: true }), false);
  assert.equal(shouldMailFarmItem(potion, { sendDaTauAccessories: true }), false);
  assert.equal(shouldMailFarmItem(token, { sendDaTauAccessories: true }), false);

  const goldItem: Item = { uid: 'g1', def: 'armor-0-7', q: QUALITY.gold };
  assert.equal(shouldMailFarmItem(goldItem, { sendDaTauAccessories: true }), true);
});

test('BotMailRelay: sender batch tối đa 12 món trong 1 gói, giãn nhịp >= 10s (< 30 msg/s) & receiver claim từng thư', () => {
  const sentMsgs: Array<{ type: string; msg: unknown }> = [];
  const bag: (Item | null)[] = Array(BAG_SIZE).fill(null);
  for (let i = 0; i < 15; i++) {
    bag[i] = makeItem('ring-0-5')!;
  }

  const senderScenario = normalizeBotScenario({
    mail: {
      mode: 'sender',
      recipients: ['ThuongNhan1', 'ThuongNhan2'],
      sendMinItems: 4,
      sendDaTauAccessories: true,
      checkIntervalSec: 5,
    },
  });

  const senderRelay = new BotMailRelay({
    name: 'FarmBot01',
    bag,
    scenario: senderScenario,
    autoSettings: { ...DEFAULT_AUTO },
    isSelling: () => false,
    isSafe: () => false,
    closeStall: () => {},
    triggerSellSoon: () => {},
    send: (type, msg) => sentMsgs.push({ type, msg }),
  });

  // Tick 1: gửi 1 gói batch tối đa 12 món, money = 0
  senderRelay.tick(10_000);
  assert.equal(sentMsgs.length, 1);
  assert.equal(sentMsgs[0].type, C2S.mailSend);
  const payload = sentMsgs[0].msg as MailSendMsg;
  assert.equal(payload.bagIndices?.length, MAIL_LIMITS.maxItemsPerMail);
  assert.equal(payload.money, 0);

  // Tick sau 6s (< 10s MIN_SEND_GAP_MS) không gửi trùng -> giữ an toàn < 30 msg/s
  senderRelay.tick(16_000);
  assert.equal(sentMsgs.length, 1);

  // Tick sau 11s: gửi tiếp batch mới tới recipient kế tiếp
  senderRelay.tick(21_000);
  assert.equal(sentMsgs.length, 2);
  assert.notEqual((sentMsgs[1].msg as MailSendMsg).toName, payload.toName);

  // Receiver test
  const recvSent: Array<{ type: string; msg: unknown }> = [];
  let sellTriggered = false;
  const recvRelay = new BotMailRelay({
    name: 'ThuongNhan1',
    bag: Array(BAG_SIZE).fill(null),
    scenario: normalizeBotScenario({ mail: { mode: 'receiver', forceStallSeller: true } }),
    autoSettings: { ...DEFAULT_AUTO },
    isSelling: () => false,
    isSafe: () => true,
    closeStall: () => {},
    triggerSellSoon: () => { sellTriggered = true; },
    send: (type, msg) => recvSent.push({ type, msg }),
  });

  recvRelay.onInbox({
    unread: 1,
    mails: [{
      id: 'm1', fromCharId: 'c1', fromName: 'FarmBot01', toCharId: 'c2', toName: 'ThuongNhan1',
      subject: 'Test', body: '', items: [makeItem('ring-0-5')!], money: 0, sentAt: 1000,
    }],
  });
  recvRelay.tick(1000);
  assert.equal(recvSent.length, 1);
  assert.equal(recvSent[0].type, C2S.mailClaim);

  // Sau khi claim xong inbox rỗng -> kích hoạt mở sạp ngay
  recvRelay.onResult({ ok: true, op: 'claim', id: 'm1' });
  recvRelay.onInbox({ unread: 0, mails: [] });
  recvRelay.tick(2000);
  assert.equal(sellTriggered, true);
});
