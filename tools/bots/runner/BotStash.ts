import {
  QUALITY,
  STASH_SIZE,
  TAYTUY_STONE_IDS,
  appraiseEquip,
  isAppraisalTierAtLeast,
  isStackablePotion,
  itemDef,
  roomFor,
  type Item,
  type ItemDef,
} from '@vltk/shared';

export const BOT_STASH_GAP_MS = 350;
export const BOT_STASH_RETRY_MS = 30_000;
export const BOT_STASH_STALL_BAG_FILL_RATIO = 0.75;

const TAYTUY_SET = new Set<string>(TAYTUY_STONE_IDS);

export interface BotStashHost {
  safe(): boolean;
  alive(): boolean;
  isStalling(): boolean;
  bag(): readonly (Item | null)[];
  stash(): readonly (Item | null)[];
  stallEnabled(): boolean;
  activeDaTauItemId(): string | null;
  shouldKeepForEquip(item: Item): boolean;
  sendBagToStash(from: number): void;
}

export interface StashCandidateOpts {
  activeDaTauItemId?: string | null;
  shouldKeepForEquip?: (item: Item) => boolean;
}

/** Kiểm tra vật phẩm trong hành trang bot có nên tự động cất vào rương khi ở trong thành hay không. */
export function isBotStashCandidate(
  item: Item,
  def: ItemDef,
  opts: StashCandidateOpts = {},
): boolean {
  if (
    isStackablePotion(def)
    || def.kind === 'potion'
    || def.id === 'guihuajiu'
    || def.id === 'tianshanyulu'
    || def.id.startsWith('exp-elixir')
    || def.kind === 'portal'
    || def.id === 'token-lenhbai'
    || def.id === 'token-entry'
    || def.id.startsWith('lebao-')
    || def.tkItem
    || def.id === 'shxt-piece'
    || def.id === 'satthu-gian'
  ) {
    return false;
  }

  if (opts.activeDaTauItemId && item.def === opts.activeDaTauItemId) return false;
  if (opts.shouldKeepForEquip?.(item)) return false;

  const q = item.q ?? QUALITY.normal;
  if (q >= QUALITY.purple || Boolean(def.gold) || Boolean(def.fixedMagic)) return true;
  if (q === QUALITY.magic) {
    const res = appraiseEquip(item);
    return Boolean(res && isAppraisalTierAtLeast(res.tier, 'good'));
  }
  if (def.kind === 'horse') return true;
  if (TAYTUY_SET.has(def.id) || def.id.endsWith('-lenh') || def.id.endsWith('-thach') || def.kind === 'book') {
    return true;
  }
  return false;
}

/** Quản lý tự động cất vật phẩm giá trị từ hành trang vào rương tài khoản khi bot đứng trong thành. */
export class BotStashManager {
  private lastSentAt = -Infinity;
  private triedAt = new Map<string, number>();

  constructor(private host: BotStashHost) {}

  reset(): void {
    this.triedAt.clear();
  }

  update(now: number): boolean {
    if (!this.host.safe() || !this.host.alive() || this.host.isStalling()) return false;
    const stash = this.host.stash();
    if (stash.length === 0) return false;
    if (now - this.lastSentAt < BOT_STASH_GAP_MS) return false;

    const bag = this.host.bag();
    if (this.host.stallEnabled() && bag.length > 0) {
      let occupied = 0;
      for (const it of bag) {
        if (!it) continue;
        const d = itemDef(it);
        const [w, h] = d?.size ?? [1, 1];
        occupied += w * h;
      }
      if (occupied / bag.length < BOT_STASH_STALL_BAG_FILL_RATIO) return false;
    }

    const activeDaTauItemId = this.host.activeDaTauItemId();
    const shouldKeepForEquip = (it: Item) => this.host.shouldKeepForEquip(it);
    const stashCopy = [...stash];

    for (let i = 0; i < bag.length; i++) {
      const it = bag[i];
      if (!it) continue;
      const def = itemDef(it);
      if (!def) continue;
      const prevTried = this.triedAt.get(it.uid);
      if (prevTried !== undefined && now - prevTried < BOT_STASH_RETRY_MS) continue;
      if (!isBotStashCandidate(it, def, { activeDaTauItemId, shouldKeepForEquip })) continue;
      if (roomFor(stashCopy, def, 1, STASH_SIZE) <= 0) continue;

      this.lastSentAt = now;
      this.triedAt.set(it.uid, now);
      this.host.sendBagToStash(i);
      return true;
    }
    return false;
  }
}
