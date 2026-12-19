import {
  C2S, MAIL_LIMITS, isDaTauAccessory, itemDef, shouldMailFarmItem, valueMarketItem,
  TOKEN_ITEM_ID, TOWN_PORTAL_ID, KIND_SLOTS,
  type AutoSettings, type BotScenario, type Item, type MailInboxMsg, type MailMessage, type MailResultMsg,
} from '@vltk/shared';

const MIN_SEND_GAP_MS = 10_000;
const MIN_CLAIM_GAP_MS = 700;
const RESTOCK_STALL_GAP_MS = 25 * 60_000;

export interface BotMailRelayHost {
  readonly name: string;
  readonly bag: readonly (Item | null)[];
  readonly scenario: BotScenario;
  readonly autoSettings: AutoSettings;
  isSelling(): boolean;
  isSafe(): boolean;
  closeStall(): void;
  triggerSellSoon(): void;
  send(type: string, msg: unknown): void;
}

function hashName(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class BotMailRelay {
  private mails: MailMessage[] = [];
  private nextCheckAt = 0;
  private lastSendAt = 0;
  private lastClaimAt = 0;
  private lastRestockAt = 0;
  private recipientCursor = 0;
  private bagFullBlockedUntil = 0;
  private claimedSinceLastSell = false;

  constructor(private readonly host: BotMailRelayHost) {
    this.recipientCursor = hashName(host.name);
  }

  onInbox(msg: MailInboxMsg): void {
    this.mails = Array.isArray(msg?.mails) ? msg.mails : [];
  }

  onResult(msg: MailResultMsg): void {
    if (!msg) return;
    if (msg.op === 'claim') {
      if (msg.ok) {
        this.claimedSinceLastSell = true;
        if (!msg.error) this.bagFullBlockedUntil = 0;
        else this.bagFullBlockedUntil = Date.now() + 30_000;
      } else {
        this.bagFullBlockedUntil = Date.now() + 30_000;
      }
    }
  }

  tick(now: number): void {
    const cfg = this.host.scenario.mail;
    if (!cfg || cfg.mode === 'none') return;
    if (cfg.mode === 'sender') {
      this.tickSender(now);
      return;
    }
    if (cfg.mode === 'receiver') {
      this.tickReceiver(now);
    }
  }

  private tickSender(now: number): void {
    const cfg = this.host.scenario.mail!;
    const recipients = cfg.recipients ?? [];
    if (!recipients.length) return;
    if (this.host.isSelling()) return;
    const intervalMs = Math.max(5000, (cfg.checkIntervalSec ?? 25) * 1000);
    if (now < this.nextCheckAt) return;
    this.nextCheckAt = now + intervalMs;

    if (now - this.lastSendAt < MIN_SEND_GAP_MS) return;

    const minItems = Math.max(1, Math.min(MAIL_LIMITS.maxItemsPerMail, cfg.sendMinItems ?? 4));
    const bagIndices: number[] = [];
    for (let i = 0; i < this.host.bag.length; i++) {
      const it = this.host.bag[i];
      if (!it) continue;
      if (shouldMailFarmItem(it, {
        sendDaTauAccessories: cfg.sendDaTauAccessories !== false,
        autoUseAppraisalFilter: this.host.autoSettings.autoUseAppraisalFilter,
        autoAppraisalFilter: this.host.autoSettings.autoAppraisalFilter,
      })) {
        bagIndices.push(i);
        if (bagIndices.length >= MAIL_LIMITS.maxItemsPerMail) break;
      }
    }

    const threshold = this.host.isSafe() ? 1 : minItems;
    if (bagIndices.length < threshold) return;

    const toName = recipients[this.recipientCursor % recipients.length];
    this.recipientCursor = (this.recipientCursor + 1) >>> 0;
    if (!toName || toName === this.host.name) return;

    this.lastSendAt = now;
    this.host.send(C2S.mailSend, {
      toName,
      subject: `Đồ farm (${bagIndices.length} món)`,
      body: `Gửi từ ${this.host.name}`,
      bagIndices,
      money: 0,
    });
  }

  private tickReceiver(now: number): void {
    const pending = this.mails.filter(m => m.items.length > 0 || m.money > 0);
    if (!pending.length) {
      if (this.claimedSinceLastSell && !this.host.isSelling()) {
        this.claimedSinceLastSell = false;
        this.host.triggerSellSoon();
      }
      return;
    }

    const freeSlots = this.host.bag.reduce((n, it) => n + (it ? 0 : 1), 0);
    if (this.host.isSelling()) {
      if (pending.length >= 3 && freeSlots >= 8 && now - this.lastRestockAt >= RESTOCK_STALL_GAP_MS) {
        this.lastRestockAt = now;
        this.host.closeStall();
      }
      return;
    }

    if (now < this.bagFullBlockedUntil || freeSlots < 4) {
      this.sellExcessLowValue(now);
      if (now < this.bagFullBlockedUntil) return;
    }

    if (now - this.lastClaimAt < MIN_CLAIM_GAP_MS) return;
    this.lastClaimAt = now;
    this.host.send(C2S.mailClaim, { id: pending[0].id });
  }

  private sellExcessLowValue(now: number): void {
    if (now - this.lastClaimAt < MIN_CLAIM_GAP_MS) return;
    const junk: number[] = [];
    for (let i = 0; i < this.host.bag.length; i++) {
      const it = this.host.bag[i];
      if (!it || it.def === TOKEN_ITEM_ID || it.def === TOWN_PORTAL_ID) continue;
      const def = itemDef(it);
      if (!def || !KIND_SLOTS[def.kind]?.length || def.kind === 'horse') continue;
      if (def.gold || isDaTauAccessory(it) || valueMarketItem(it)) continue;
      junk.push(i);
      if (junk.length >= 6) break;
    }
    if (junk.length) {
      this.lastClaimAt = now;
      this.host.send(C2S.sell, { indices: junk });
      this.bagFullBlockedUntil = now + 1500;
    }
  }
}
