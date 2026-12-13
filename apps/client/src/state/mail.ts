import type { MailInboxMsg, MailMessage, MailResultMsg } from '@vltk/shared';
import { Store } from './store';

export const mailInbox = new Store<MailInboxMsg>({ mails: [], unread: 0 });
export const mailResult = new Store<MailResultMsg | null>(null);

export function setMailInbox(msg: MailInboxMsg): void {
  const mails: MailMessage[] = Array.isArray(msg?.mails) ? msg.mails : [];
  const unread = Number.isFinite(msg?.unread)
    ? Number(msg.unread)
    : mails.filter(m => !m.read || m.items.length > 0 || m.money > 0).length;
  mailInbox.set({ mails, unread });
}
