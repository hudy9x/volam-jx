import { TONG_CONFIG, type TongInviteMsg, type TongResultMsg, type TongSnapshotMsg, type TongSummary } from '@vltk/shared';
import { Store } from './store';

export const myTong = new Store<TongSnapshotMsg | null>(null);
export const tongList = new Store<TongSummary[]>([]);
export const tongInvites = new Store<TongInviteMsg[]>([]);
export const tongResult = new Store<TongResultMsg | null>(null);

let pruneTimer: number | null = null;

function pruneExpiredInvites(now = Date.now()): void {
  const next = tongInvites.get().filter(i => now - i.at < TONG_CONFIG.inviteTtlMs);
  if (next.length !== tongInvites.get().length) tongInvites.set(next);
  if (!next.length && pruneTimer !== null) {
    window.clearInterval(pruneTimer);
    pruneTimer = null;
  }
}

export function receiveTong(msg: TongSnapshotMsg | null): void {
  myTong.set(msg ?? null);
}

export function receiveTongList(list: TongSummary[]): void {
  tongList.set(Array.isArray(list) ? list : []);
}

export function receiveTongInvite(inv: TongInviteMsg): void {
  if (!inv?.tongId) return;
  const now = Date.now();
  const rest = tongInvites.get().filter(i => i.tongId !== inv.tongId && now - i.at < TONG_CONFIG.inviteTtlMs);
  tongInvites.set([{ ...inv, at: now }, ...rest]);
  if (pruneTimer === null) {
    pruneTimer = window.setInterval(() => pruneExpiredInvites(), 2000);
  }
}

export function dismissTongInvite(tongId: string): void {
  tongInvites.set(tongInvites.get().filter(i => i.tongId !== tongId));
}

export function clearTongState(): void {
  myTong.set(null);
  tongList.set([]);
  tongInvites.set([]);
  tongResult.set(null);
  if (pruneTimer !== null) {
    window.clearInterval(pruneTimer);
    pruneTimer = null;
  }
}
