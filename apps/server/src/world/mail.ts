import { randomUUID } from 'node:crypto';
import {
  addToBag, BAG_SIZE, MAIL_LIMITS, TOKEN_ITEM_ID, TOWN_PORTAL_ID,
  type Item, type MailInboxMsg, type MailMessage, type MailSendMsg,
} from '@vltk/shared';
import { db } from '../account/db.js';
import type { Sim } from './entity.js';
import { addMoney } from './inventory.js';

type MailNotifyFn = (inbox: MailInboxMsg, fromName?: string) => void;
const onlineRecipients = new Map<string, MailNotifyFn>();

export function mailOnline(charId: string, notify: MailNotifyFn): void {
  onlineRecipients.set(charId, notify);
}

export function mailOffline(charId: string): void {
  onlineRecipients.delete(charId);
}

export function listMailInbox(charId: string): MailInboxMsg {
  const mails = db.getMails(charId).sort((a, b) => b.sentAt - a.sentAt);
  const unread = mails.filter(m => !m.read || m.items.length > 0 || m.money > 0).length;
  return { mails, unread };
}

function notifyMailRecipient(charId: string, fromName: string): void {
  const fn = onlineRecipients.get(charId);
  if (fn) fn(listMailInbox(charId), fromName);
}

export function sendMail(sim: Sim, msg: MailSendMsg): { error?: string; mail?: MailMessage } {
  const fromCharId = sim.charId;
  if (!fromCharId) return { error: 'Nhân vật không hợp lệ.' };
  if (sim.a.stallTitle) return { error: 'Đang bày bán, không thể gửi thư.' };
  const toName = typeof msg.toName === 'string' ? msg.toName.trim() : '';
  if (!toName) return { error: 'Chưa nhập tên người nhận.' };

  const target = db.findCharacterByName(toName);
  if (!target) return { error: `Không tìm thấy nhân vật "${toName}".` };
  if (target.id === sim.charId) return { error: 'Không thể tự gửi thư cho chính mình.' };

  const currentInbox = db.getMails(target.id);
  if (currentInbox.length >= MAIL_LIMITS.maxInbox) {
    return { error: `Hộp thư của ${target.name} đã đầy (${MAIL_LIMITS.maxInbox} thư).` };
  }

  const subject = typeof msg.subject === 'string'
    ? msg.subject.trim().slice(0, MAIL_LIMITS.maxSubject)
    : '';
  const body = typeof msg.body === 'string'
    ? msg.body.trim().slice(0, MAIL_LIMITS.maxBody)
    : '';

  const money = msg.money === undefined ? 0 : Math.floor(Number(msg.money));
  if (!Number.isFinite(money) || money < 0) return { error: 'Số ngân lượng không hợp lệ.' };
  const curMoney = sim.money ?? 0;
  if (money > curMoney) return { error: 'Không đủ ngân lượng trong hành trang.' };

  const rawIndices = Array.isArray(msg.bagIndices) ? msg.bagIndices : [];
  const indices: number[] = [];
  const seen = new Set<number>();
  for (const raw of rawIndices) {
    const idx = Math.floor(Number(raw));
    if (!Number.isInteger(idx) || idx < 0 || idx >= BAG_SIZE) {
      return { error: 'Vị trí vật phẩm trong hành trang không hợp lệ.' };
    }
    if (seen.has(idx)) continue;
    seen.add(idx);
    indices.push(idx);
  }
  if (indices.length > MAIL_LIMITS.maxItemsPerMail) {
    return { error: `Mỗi thư chỉ gửi tối đa ${MAIL_LIMITS.maxItemsPerMail} vật phẩm.` };
  }

  const bag = sim.bag ?? [];
  const picked: Item[] = [];
  for (const idx of indices) {
    const item = bag[idx];
    if (!item) return { error: 'Có vật phẩm đã chọn không còn trong hành trang.' };
    if (item.def === TOKEN_ITEM_ID || item.def === TOWN_PORTAL_ID) {
      return { error: 'Không thể gửi Lệnh bài hoặc Thổ Địa Phù qua thư.' };
    }
    picked.push(item);
  }

  if (!picked.length && money <= 0 && !subject && !body) {
    return { error: 'Thư phải có nội dung, ngân lượng hoặc vật phẩm đính kèm.' };
  }

  // Thực hiện nguyên tử: xóa khỏi túi và trừ ngân lượng
  const items: Item[] = picked.map(it => {
    const copy: Item = { ...it };
    delete copy.stallPrice;
    return copy;
  });
  for (const idx of indices) {
    bag[idx] = null;
  }
  if (money > 0) sim.money = (sim.money ?? 0) - money;

  const mail: MailMessage = {
    id: randomUUID(),
    fromCharId,
    fromName: sim.a.name,
    toCharId: target.id,
    toName: target.name,
    subject: subject || (items.length ? `Gửi ${items.length} vật phẩm` : 'Thư mới'),
    body,
    items,
    money,
    sentAt: Date.now(),
    read: false,
  };

  db.addMail(target.id, mail);
  notifyMailRecipient(target.id, sim.a.name);
  return { mail };
}

export function claimMail(sim: Sim, mailId: string): {
  error?: string;
  claimedItems: number;
  claimedMoney: number;
  partial?: boolean;
} {
  const charId = sim.charId;
  if (!charId) {
    return { error: 'Nhân vật không hợp lệ.', claimedItems: 0, claimedMoney: 0 };
  }
  if (sim.a.stallTitle) {
    return { error: 'Đang bày bán, không thể nhận đồ từ thư.', claimedItems: 0, claimedMoney: 0 };
  }
  if (typeof mailId !== 'string' || !mailId) {
    return { error: 'Mã thư không hợp lệ.', claimedItems: 0, claimedMoney: 0 };
  }
  const mail = db.getMails(charId).find(m => m.id === mailId);
  if (!mail) {
    return { error: 'Thư không tồn tại hoặc đã bị xóa.', claimedItems: 0, claimedMoney: 0 };
  }
  if (!mail.items.length && mail.money <= 0) {
    db.updateMail(charId, mailId, m => ({ ...m, read: true }));
    return { error: 'Thư này không còn vật phẩm hay ngân lượng để nhận.', claimedItems: 0, claimedMoney: 0 };
  }

  let claimedMoney = 0;
  let remainingMoney = mail.money;
  if (mail.money > 0) {
    const before = sim.money ?? 0;
    if (addMoney(sim, mail.money)) {
      claimedMoney = (sim.money ?? 0) - before;
      remainingMoney = Math.max(0, mail.money - claimedMoney);
    }
  }

  const bag = (sim.bag ??= Array(BAG_SIZE).fill(null));
  const remainingItems: Item[] = [];
  let claimedItems = 0;
  for (const item of mail.items) {
    if (addToBag(bag, { ...item })) {
      claimedItems++;
    } else {
      remainingItems.push(item);
    }
  }

  if (claimedItems === 0 && claimedMoney === 0) {
    return { error: 'Hành trang đã đầy, không thể nhận thêm vật phẩm.', claimedItems: 0, claimedMoney: 0 };
  }

  db.updateMail(charId, mailId, m => ({
    ...m,
    items: remainingItems,
    money: remainingMoney,
    read: true,
  }));

  const partial = remainingItems.length > 0 || remainingMoney > 0;
  return { claimedItems, claimedMoney, partial };
}

export function deleteMail(charId: string, mailId: string): { error?: string } {
  if (typeof mailId !== 'string' || !mailId) return { error: 'Mã thư không hợp lệ.' };
  const mail = db.getMails(charId).find(m => m.id === mailId);
  if (!mail) return { error: 'Thư không tồn tại.' };
  if (mail.items.length > 0 || mail.money > 0) {
    return { error: 'Hãy nhận hết vật phẩm và ngân lượng trước khi xóa thư.' };
  }
  db.removeMail(charId, mailId);
  return {};
}
