import { randomBytes } from 'node:crypto';
import {
  CHAT, MAX_MONEY, MAPS, S2C, TAX_CITY_IDS, TONG_CONFIG, TONG_ROLE_NAMES,
  canManageMembers, canRegisterCityWar, formatTongTitle, isTongCamp, isTongNameValid, normalizeTongName, tongRoleRank,
  type ChatLine, type TongActionMsg, type TongCamp, type TongInviteMsg, type TongMemberRecord, type TongRecord, type TongResultMsg, type TongRole, type TongSnapshotMsg, type TongSummary,
} from '@vltk/shared';
import { db, type CharacterRecord } from '../account/db.js';
import type { Sim } from './entity.js';
import { addMoney } from './inventory.js';
import { refreshCamp } from './teams.js';

export interface TongSeat {
  sim: Sim;
  mapId: number;
  send(type: string, msg: unknown): void;
  notify(text: string): void;
  syncInventory(): void;
  syncStats(): void;
  saveChar(): void;
}

const seats = new Map<string, TongSeat>(); // charId -> online seat
const invites = new Map<string, Map<string, { tongId: string; tongName: string; camp: TongCamp; fromName: string; at: number }>>();
const lastChatAt = new Map<string, number>();
const tongChatHistory = new Map<string, ChatLine[]>();
const broadcastTimers = new Map<string, NodeJS.Timeout>();
let nextTongChatId = 1_000_000_000;
const TONG_CHAT_KEEP = 100;
const TONG_BROADCAST_DEBOUNCE_MS = 1500;

function trimNotice(raw: unknown): string {
  return String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, TONG_CONFIG.noticeMaxLen);
}

function makeTongId(): string {
  return `tong_${randomBytes(6).toString('hex')}`;
}

function liveCharSnapshot(charId: string): { name: string; faction: string; level: number } {
  const seat = seats.get(charId);
  if (seat) {
    return { name: seat.sim.a.name, faction: seat.sim.a.faction, level: seat.sim.a.level };
  }
  const c = db.getCharacter(charId);
  return {
    name: c?.name ?? charId,
    faction: c?.faction ?? '',
    level: c?.progress?.level ?? c?.level ?? 1,
  };
}

function hydrateMembers(tong: TongRecord): TongMemberRecord[] {
  return tong.members.map(m => {
    const seat = seats.get(m.charId);
    const snap = liveCharSnapshot(m.charId);
    return {
      ...m,
      name: snap.name,
      faction: snap.faction,
      level: snap.level,
      online: !!seat,
      mapId: seat?.mapId,
    };
  }).sort((a, b) => {
    const dr = tongRoleRank(b.role) - tongRoleRank(a.role);
    if (dr !== 0) return dr;
    if (!!b.online !== !!a.online) return b.online ? 1 : -1;
    return a.joinedAt - b.joinedAt;
  });
}

export function buildTongSnapshot(tong: TongRecord, viewerCharId: string, preHydrated?: TongMemberRecord[]): TongSnapshotMsg | null {
  const me = tong.members.find(m => m.charId === viewerCharId);
  if (!me) return null;
  const members = preHydrated ?? hydrateMembers(tong);
  return {
    id: tong.id,
    name: tong.name,
    camp: tong.camp,
    leaderCharId: tong.leaderCharId,
    myRole: me.role,
    fund: tong.fund,
    createdAt: tong.createdAt,
    notice: tong.notice ?? '',
    occupyCityIds: [...(tong.occupyCityIds ?? [])],
    cityWarRegisteredCities: [...(tong.cityWarRegisteredCities ?? [])],
    canJoinCityWar: members.length >= TONG_CONFIG.minActivityMembers,
    minActivityMembers: TONG_CONFIG.minActivityMembers,
    members,
    requests: [...(tong.requests ?? [])],
  };
}

export function listTongSummaries(): TongSummary[] {
  return db.listTongs().map(t => {
    const leader = t.members.find(m => m.charId === t.leaderCharId);
    return {
      id: t.id,
      name: t.name,
      camp: t.camp,
      leaderName: leader?.name ?? liveCharSnapshot(t.leaderCharId).name,
      memberCount: t.members.length,
      fund: t.fund,
      occupyCityIds: [...(t.occupyCityIds ?? [])],
      canJoinCityWar: t.members.length >= TONG_CONFIG.minActivityMembers,
    };
  }).sort((a, b) => b.memberCount - a.memberCount || a.name.localeCompare(b.name, 'vi'));
}

export function broadcastTong(tongId: string): void {
  const pending = broadcastTimers.get(tongId);
  if (pending) {
    clearTimeout(pending);
    broadcastTimers.delete(tongId);
  }
  const tong = db.getTong(tongId);
  if (!tong) return;
  let onlineCount = 0;
  for (const m of tong.members) {
    if (seats.has(m.charId)) onlineCount++;
  }
  if (onlineCount === 0) return;
  const members = hydrateMembers(tong);
  for (const m of tong.members) {
    const seat = seats.get(m.charId);
    if (!seat) continue;
    seat.send(S2C.tong, buildTongSnapshot(tong, m.charId, members));
  }
}

function scheduleBroadcastTong(tongId: string, delayMs = TONG_BROADCAST_DEBOUNCE_MS): void {
  if (broadcastTimers.has(tongId)) return;
  const timer = setTimeout(() => {
    broadcastTimers.delete(tongId);
    broadcastTong(tongId);
  }, delayMs);
  (timer as { unref?: () => void }).unref?.();
  broadcastTimers.set(tongId, timer);
}

export function syncMemberActor(charId: string): void {
  const seat = seats.get(charId);
  if (!seat) return;
  const tong = db.getTongByChar(charId);
  const member = tong?.members.find(m => m.charId === charId);
  if (tong && member) {
    seat.sim.a.tongId = tong.id;
    seat.sim.a.tongName = tong.name;
    seat.sim.a.tongRole = member.role;
  } else {
    seat.sim.a.tongId = '';
    seat.sim.a.tongName = '';
    seat.sim.a.tongRole = '';
  }
  refreshCamp(seat.sim);
  seat.syncStats();
  if (tong && member) {
    seat.send(S2C.tong, buildTongSnapshot(tong, charId));
  } else {
    seat.send(S2C.tong, null);
  }
}

export function tongOnline(charId: string, seat: TongSeat): void {
  seats.set(charId, seat);
  const tong = db.getTongByChar(charId);
  const member = tong?.members.find(m => m.charId === charId);
  if (tong && member) {
    // Cập nhật tên/cấp/phái mới nhất nếu nhân vật vừa thay đổi
    member.name = seat.sim.a.name;
    member.faction = seat.sim.a.faction;
    member.level = seat.sim.a.level;
    seat.sim.a.tongId = tong.id;
    seat.sim.a.tongName = tong.name;
    seat.sim.a.tongRole = member.role;
    refreshCamp(seat.sim);
    seat.send(S2C.tong, buildTongSnapshot(tong, charId));
    scheduleBroadcastTong(tong.id);
    const hist = tongChatHistory.get(tong.id);
    if (hist?.length) {
      for (const line of hist.slice(-20)) seat.send(S2C.chat, line);
    }
  } else {
    seat.sim.a.tongId = '';
    seat.sim.a.tongName = '';
    seat.sim.a.tongRole = '';
    refreshCamp(seat.sim);
    seat.send(S2C.tong, null);
  }
}

export function tongOffline(charId: string, sim: Sim): void {
  const seat = seats.get(charId);
  if (seat?.sim !== sim) return;
  seats.delete(charId);
  invites.delete(charId);
  const tong = db.getTongByChar(charId);
  if (tong) scheduleBroadcastTong(tong.id);
}

export function tongCampForChar(charId?: string): TongCamp | null {
  if (!charId) return null;
  return db.getTongByChar(charId)?.camp ?? null;
}

export function tongTitleForChar(charId?: string): { tongId?: string; tongName?: string; tongRole?: TongRole; tongTitle?: string } {
  if (!charId) return {};
  const tong = db.getTongByChar(charId);
  const member = tong?.members.find(m => m.charId === charId);
  if (!tong || !member) return {};
  return {
    tongId: tong.id,
    tongName: tong.name,
    tongRole: member.role,
    tongTitle: formatTongTitle(tong.name, member.role),
  };
}

export function createTong(
  charId: string,
  rawName: unknown,
  rawCamp: unknown,
  opts?: { bypassRequirements?: boolean; initialFund?: number },
): { ok: boolean; tong?: TongRecord; error?: string } {
  const char = db.getCharacter(charId);
  const seat = seats.get(charId);
  if (!char && !seat) return { ok: false, error: 'Không tìm thấy nhân vật.' };

  if (db.getTongByChar(charId)) {
    return { ok: false, error: 'Nhân vật đã gia nhập bang hội khác.' };
  }

  const name = normalizeTongName(rawName);
  if (!isTongNameValid(name)) {
    return { ok: false, error: `Tên bang hội phải từ ${TONG_CONFIG.nameMinLen}–${TONG_CONFIG.nameMaxLen} ký tự.` };
  }
  if (db.getTongByName(name)) {
    return { ok: false, error: `Tên bang hội "${name}" đã tồn tại.` };
  }
  if (!isTongCamp(rawCamp)) {
    return { ok: false, error: 'Trận doanh bang hội không hợp lệ.' };
  }

  const snap = liveCharSnapshot(charId);
  if (!opts?.bypassRequirements) {
    if (TONG_CONFIG.requireFaction && !snap.faction) {
      return { ok: false, error: 'Cần gia nhập môn phái trước khi lập bang.' };
    }
    if (snap.level < TONG_CONFIG.minCreateLevel) {
      return { ok: false, error: `Cần đạt cấp ${TONG_CONFIG.minCreateLevel} để lập bang.` };
    }
    const currentMoney = seat ? (seat.sim.money ?? 0) : (char?.money ?? 0);
    if (currentMoney < TONG_CONFIG.createFee) {
      return { ok: false, error: `Cần ${TONG_CONFIG.createFee.toLocaleString('vi-VN')} lượng để lập bang.` };
    }
    if (seat) {
      seat.sim.money = currentMoney - TONG_CONFIG.createFee;
      seat.syncInventory();
      seat.saveChar();
    } else if (char) {
      db.updateCharacter(char.id, { money: currentMoney - TONG_CONFIG.createFee });
    }
  } else if (TONG_CONFIG.requireFaction && !snap.faction) {
    return { ok: false, error: `Nhân vật ${snap.name} chưa gia nhập môn phái.` };
  }

  const now = Date.now();
  const initialFund = Math.max(0, Math.floor(Number(opts?.initialFund ?? 0) || 0));
  const tong: TongRecord = {
    id: makeTongId(),
    name,
    camp: rawCamp,
    leaderCharId: charId,
    fund: initialFund,
    createdAt: now,
    notice: '',
    occupyCityIds: [],
    cityWarRegisteredCities: [],
    members: [{
      charId,
      name: snap.name,
      role: 'leader',
      faction: snap.faction,
      level: snap.level,
      joinedAt: now,
    }],
    requests: [],
  };

  db.saveTong(tong);
  if (char) {
    db.updateCharacter(char.id, { tongId: tong.id });
  }
  syncMemberActor(charId);
  return { ok: true, tong };
}

export function addMemberDirect(
  tongId: string,
  charId: string,
  role: 'elder' | 'member' = 'member',
): { ok: boolean; error?: string } {
  const tong = db.getTong(tongId);
  if (!tong) return { ok: false, error: 'Không tìm thấy bang hội.' };
  if (db.getTongByChar(charId)) return { ok: false, error: 'Nhân vật đã thuộc bang hội khác.' };
  if (tong.members.length >= TONG_CONFIG.maxMembers) return { ok: false, error: 'Bang hội đã đầy thành viên.' };

  const actualRole: TongRole = role === 'elder' && tong.members.filter(m => m.role === 'elder').length < TONG_CONFIG.maxElders
    ? 'elder'
    : 'member';

  const char = db.getCharacter(charId);
  const snap = liveCharSnapshot(charId);
  if (!char && !seats.has(charId)) return { ok: false, error: 'Không tìm thấy nhân vật.' };

  tong.members.push({
    charId,
    name: snap.name,
    role: actualRole,
    faction: snap.faction,
    level: snap.level,
    joinedAt: Date.now(),
  });
  tong.requests = tong.requests.filter(r => r.charId !== charId);
  db.saveTong(tong);
  if (char) {
    db.updateCharacter(char.id, { tongId: tong.id });
  }
  syncMemberActor(charId);
  broadcastTong(tong.id);
  return { ok: true };
}

export function removeMemberFromTong(
  tongId: string,
  targetCharId: string,
  opts?: { forceLeader?: boolean },
): { ok: boolean; disbanded?: boolean; error?: string } {
  const tong = db.getTong(tongId);
  if (!tong) return { ok: false, error: 'Không tìm thấy bang hội.' };
  const idx = tong.members.findIndex(m => m.charId === targetCharId);
  if (idx < 0) return { ok: false, error: 'Nhân vật không ở trong bang hội.' };

  if (tong.leaderCharId === targetCharId) {
    if (tong.members.length > 1 && !opts?.forceLeader) {
      return { ok: false, error: 'Bang chủ cần nhường chức trước khi rời bang (hoặc chọn Giải tán).' };
    }
    if (tong.members.length <= 1) {
      return disbandTong(tong.id, tong.leaderCharId);
    }
  }

  tong.members.splice(idx, 1);
  if (tong.leaderCharId === targetCharId && tong.members.length > 0) {
    const nextLeader = tong.members.find(m => m.role === 'elder') ?? tong.members[0];
    nextLeader.role = 'leader';
    tong.leaderCharId = nextLeader.charId;
  }

  db.saveTong(tong);
  const char = db.getCharacter(targetCharId);
  if (char && char.tongId === tongId) {
    db.updateCharacter(targetCharId, { tongId: undefined });
  }
  syncMemberActor(targetCharId);
  broadcastTong(tong.id);
  return { ok: true };
}

export function disbandTong(tongId: string, actorCharId?: string): { ok: boolean; disbanded?: boolean; error?: string } {
  const tong = db.getTong(tongId);
  if (!tong) return { ok: false, error: 'Không tìm thấy bang hội.' };
  if (actorCharId && tong.leaderCharId !== actorCharId) {
    return { ok: false, error: 'Chỉ Bang chủ mới có quyền giải tán bang hội.' };
  }
  const memberIds = tong.members.map(m => m.charId);
  for (const cityId of tong.occupyCityIds ?? []) {
    db.setCityOwner(cityId, null);
  }
  const pending = broadcastTimers.get(tongId);
  if (pending) {
    clearTimeout(pending);
    broadcastTimers.delete(tongId);
  }
  db.deleteTong(tongId);
  for (const id of memberIds) {
    syncMemberActor(id);
    seats.get(id)?.notify(`Bang hội ${tong.name} đã giải tán.`);
  }
  tongChatHistory.delete(tongId);
  return { ok: true, disbanded: true };
}

export function setCityOwner(cityId: number, tongId: string | null): { ok: boolean; error?: string } {
  if (!(TAX_CITY_IDS as readonly number[]).includes(cityId)) {
    return { ok: false, error: 'Thành thị không hợp lệ.' };
  }
  const treasury = db.getCityTreasury(cityId);
  const prevTongId = treasury.governorTongId ?? null;
  if (prevTongId && prevTongId !== tongId) {
    const prev = db.getTong(prevTongId);
    if (prev) {
      prev.occupyCityIds = (prev.occupyCityIds ?? []).filter(id => id !== cityId);
      db.saveTong(prev);
      broadcastTong(prev.id);
    }
  }
  if (!tongId) {
    db.setCityOwner(cityId, null);
    return { ok: true };
  }
  const tong = db.getTong(tongId);
  if (!tong) return { ok: false, error: 'Không tìm thấy bang hội.' };
  const leaderSnap = liveCharSnapshot(tong.leaderCharId);
  if (!(tong.occupyCityIds ?? []).includes(cityId)) {
    tong.occupyCityIds = [...(tong.occupyCityIds ?? []), cityId];
  }
  db.saveTong(tong);
  db.setCityOwner(cityId, {
    tongId: tong.id,
    tongName: tong.name,
    leaderCharId: tong.leaderCharId,
    leaderName: leaderSnap.name,
  });
  broadcastTong(tong.id);
  return { ok: true };
}

export function registerCityWar(tongId: string, actorCharId: string, cityId: number): { ok: boolean; error?: string; message?: string } {
  const tong = db.getTong(tongId);
  if (!tong) return { ok: false, error: 'Không tìm thấy bang hội.' };
  const actor = tong.members.find(m => m.charId === actorCharId);
  if (!actor || !canRegisterCityWar(actor.role)) {
    return { ok: false, error: 'Chỉ Bang chủ hoặc Trưởng lão mới có thể đăng ký Công Thành.' };
  }
  if (!(TAX_CITY_IDS as readonly number[]).includes(cityId)) {
    return { ok: false, error: 'Thành thị Công Thành không hợp lệ.' };
  }
  if (tong.members.length < TONG_CONFIG.minActivityMembers) {
    return { ok: false, error: `Cần tối thiểu ${TONG_CONFIG.minActivityMembers} thành viên để tham gia Công Thành (hiện có ${tong.members.length}).` };
  }
  const registered = (tong.cityWarRegisteredCities ??= []);
  if (registered.includes(cityId)) {
    return { ok: false, error: `Bang đã đăng ký Công Thành ${MAPS[cityId]?.name ?? cityId}.` };
  }
  if (tong.fund < TONG_CONFIG.cityWarSignUpFee) {
    return { ok: false, error: `Ngân quỹ bang cần tối thiểu ${TONG_CONFIG.cityWarSignUpFee.toLocaleString('vi-VN')} lượng.` };
  }
  tong.fund -= TONG_CONFIG.cityWarSignUpFee;
  registered.push(cityId);
  db.saveTong(tong);
  broadcastTong(tong.id);
  const cityName = MAPS[cityId]?.name ?? String(cityId);
  return { ok: true, message: `Đã đăng ký Công Thành ${cityName} (-${TONG_CONFIG.cityWarSignUpFee.toLocaleString('vi-VN')} lượng từ quỹ bang).` };
}

export function tongChatSay(charId: string, name: string, rawText: unknown, now = Date.now()): string | null {
  const tong = db.getTongByChar(charId);
  if (!tong) return 'Bạn chưa gia nhập bang hội nào.';
  const text = String(rawText ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CHAT.maxLength);
  if (!text) return null;
  const last = lastChatAt.get(charId);
  const wait = last === undefined ? 0 : last + CHAT.minGapMs - now;
  if (wait > 0) return `Nói chậm thôi: chờ ${Math.ceil(wait / 1000)} giây nữa.`;
  lastChatAt.set(charId, now);

  const line: ChatLine = { id: nextTongChatId++, ch: 'tong', tongId: tong.id, from: name, text, at: now };
  let hist = tongChatHistory.get(tong.id);
  if (!hist) { hist = []; tongChatHistory.set(tong.id, hist); }
  hist.push(line);
  if (hist.length > TONG_CHAT_KEEP) hist.splice(0, hist.length - TONG_CHAT_KEEP);

  for (const m of tong.members) {
    seats.get(m.charId)?.send(S2C.chat, line);
  }
  return null;
}

function findOnlineSeatByName(targetName: string): { charId: string; seat: TongSeat } | undefined {
  const low = targetName.trim().toLowerCase();
  if (!low) return undefined;
  for (const [id, seat] of seats) {
    if (seat.sim.a.name.toLowerCase() === low) return { charId: id, seat };
  }
  return undefined;
}

export function handleTongAction(sim: Sim, msg: TongActionMsg): TongResultMsg {
  const charId = sim.charId;
  if (!charId) return { ok: false, op: msg?.op ?? 'unknown', error: 'Chưa xác thực nhân vật.' };
  if (!msg || typeof msg.op !== 'string') return { ok: false, op: 'unknown', error: 'Thao tác không hợp lệ.' };
  const mySeat = seats.get(charId);

  if (msg.op === 'list') {
    mySeat?.send(S2C.tongList, listTongSummaries());
    return { ok: true, op: 'list' };
  }

  if (msg.op === 'create') {
    const res = createTong(charId, msg.name, msg.camp);
    if (!res.ok) return { ok: false, op: 'create', error: res.error };
    mySeat?.send(S2C.tongList, listTongSummaries());
    return { ok: true, op: 'create', message: `Đã thành lập bang hội ${res.tong!.name}!` };
  }

  if (msg.op === 'apply') {
    if (db.getTongByChar(charId)) return { ok: false, op: 'apply', error: 'Bạn đã ở trong một bang hội.' };
    const tong = db.getTong(String(msg.tongId ?? ''));
    if (!tong) return { ok: false, op: 'apply', error: 'Không tìm thấy bang hội.' };
    if (tong.members.length >= TONG_CONFIG.maxMembers) return { ok: false, op: 'apply', error: 'Bang hội đã đầy.' };
    if (!tong.requests.some(r => r.charId === charId)) {
      tong.requests.push({
        charId,
        name: sim.a.name,
        faction: sim.a.faction,
        level: sim.a.level,
        at: Date.now(),
      });
      db.saveTong(tong);
      broadcastTong(tong.id);
    }
    return { ok: true, op: 'apply', message: `Đã gửi đơn xin gia nhập bang ${tong.name}.` };
  }

  if (msg.op === 'acceptInvite') {
    const pendingMap = invites.get(charId);
    const inv = pendingMap?.get(String(msg.tongId ?? ''));
    pendingMap?.delete(String(msg.tongId ?? ''));
    if (!inv || Date.now() - inv.at > TONG_CONFIG.inviteTtlMs) {
      return { ok: false, op: 'acceptInvite', error: 'Lời mời đã hết hạn.' };
    }
    if (!msg.accept) return { ok: true, op: 'acceptInvite', message: `Đã từ chối lời mời vào bang ${inv.tongName}.` };
    const res = addMemberDirect(inv.tongId, charId, 'member');
    if (!res.ok) return { ok: false, op: 'acceptInvite', error: res.error };
    return { ok: true, op: 'acceptInvite', message: `Đã gia nhập bang hội ${inv.tongName}.` };
  }

  const tong = db.getTongByChar(charId);
  const me = tong?.members.find(m => m.charId === charId);
  if (!tong || !me) return { ok: false, op: msg.op, error: 'Bạn chưa gia nhập bang hội.' };

  switch (msg.op) {
    case 'approve': {
      if (!canManageMembers(me.role)) return { ok: false, op: 'approve', error: 'Không đủ quyền duyệt đơn.' };
      const targetId = String(msg.charId ?? '');
      const req = tong.requests.find(r => r.charId === targetId);
      if (!req) return { ok: false, op: 'approve', error: 'Đơn xin gia nhập không còn tồn tại.' };
      tong.requests = tong.requests.filter(r => r.charId !== targetId);
      if (!msg.accept) {
        db.saveTong(tong);
        broadcastTong(tong.id);
        seats.get(targetId)?.notify(`Đơn gia nhập bang ${tong.name} đã bị từ chối.`);
        return { ok: true, op: 'approve', message: `Đã từ chối ${req.name}.` };
      }
      const res = addMemberDirect(tong.id, targetId, 'member');
      if (!res.ok) return { ok: false, op: 'approve', error: res.error };
      seats.get(targetId)?.notify(`Bạn đã gia nhập bang hội ${tong.name}!`);
      return { ok: true, op: 'approve', message: `Đã duyệt ${req.name} vào bang.` };
    }

    case 'invite': {
      if (!canManageMembers(me.role)) return { ok: false, op: 'invite', error: 'Chỉ Bang chủ hoặc Trưởng lão mới có thể mời thành viên.' };
      if (tong.members.length >= TONG_CONFIG.maxMembers) return { ok: false, op: 'invite', error: 'Bang hội đã đầy thành viên.' };
      const target = findOnlineSeatByName(String(msg.targetName ?? ''));
      if (!target) return { ok: false, op: 'invite', error: 'Người chơi không trực tuyến.' };
      if (db.getTongByChar(target.charId)) return { ok: false, op: 'invite', error: `${target.seat.sim.a.name} đã có bang hội.` };
      let map = invites.get(target.charId);
      if (!map) { map = new Map(); invites.set(target.charId, map); }
      const inv: TongInviteMsg = { tongId: tong.id, tongName: tong.name, camp: tong.camp, fromName: sim.a.name, at: Date.now() };
      map.set(tong.id, inv);
      target.seat.send(S2C.tongInvite, inv);
      return { ok: true, op: 'invite', message: `Đã gửi lời mời tới ${target.seat.sim.a.name}.` };
    }

    case 'leave': {
      const res = removeMemberFromTong(tong.id, charId);
      if (!res.ok) return { ok: false, op: 'leave', error: res.error };
      return { ok: true, op: 'leave', message: res.disbanded ? `Đã giải tán bang ${tong.name}.` : `Đã rời khỏi bang ${tong.name}.` };
    }

    case 'kick': {
      if (!canManageMembers(me.role)) return { ok: false, op: 'kick', error: 'Không đủ quyền khai trừ thành viên.' };
      const targetId = String(msg.charId ?? '');
      if (targetId === charId) return { ok: false, op: 'kick', error: 'Không thể tự khai trừ chính mình.' };
      const target = tong.members.find(m => m.charId === targetId);
      if (!target) return { ok: false, op: 'kick', error: 'Không tìm thấy thành viên.' };
      if (tongRoleRank(target.role) >= tongRoleRank(me.role)) {
        return { ok: false, op: 'kick', error: 'Không thể khai trừ người có chức vụ ngang hoặc cao hơn.' };
      }
      const res = removeMemberFromTong(tong.id, targetId);
      if (!res.ok) return { ok: false, op: 'kick', error: res.error };
      seats.get(targetId)?.notify(`Bạn đã bị khai trừ khỏi bang ${tong.name}.`);
      return { ok: true, op: 'kick', message: `Đã khai trừ ${target.name}.` };
    }

    case 'setRole': {
      if (me.role !== 'leader') return { ok: false, op: 'setRole', error: 'Chỉ Bang chủ mới có quyền bổ nhiệm chức vụ.' };
      const targetId = String(msg.charId ?? '');
      if (targetId === charId) return { ok: false, op: 'setRole', error: 'Không thể đổi chức vụ của Bang chủ tại đây.' };
      const target = tong.members.find(m => m.charId === targetId);
      if (!target) return { ok: false, op: 'setRole', error: 'Không tìm thấy thành viên.' };
      const nextRole = msg.role === 'elder' ? 'elder' : 'member';
      if (nextRole === 'elder' && target.role !== 'elder') {
        const elders = tong.members.filter(m => m.role === 'elder').length;
        if (elders >= TONG_CONFIG.maxElders) {
          return { ok: false, op: 'setRole', error: `Bang chỉ có tối đa ${TONG_CONFIG.maxElders} Trưởng lão.` };
        }
      }
      target.role = nextRole;
      db.saveTong(tong);
      syncMemberActor(targetId);
      broadcastTong(tong.id);
      return { ok: true, op: 'setRole', message: `Đã bổ nhiệm ${target.name} làm ${TONG_ROLE_NAMES[nextRole]}.` };
    }

    case 'transferLeader': {
      if (me.role !== 'leader') return { ok: false, op: 'transferLeader', error: 'Chỉ Bang chủ mới có quyền nhường ngôi.' };
      const targetId = String(msg.charId ?? '');
      if (targetId === charId) return { ok: false, op: 'transferLeader', error: 'Bạn đang là Bang chủ.' };
      const target = tong.members.find(m => m.charId === targetId);
      if (!target) return { ok: false, op: 'transferLeader', error: 'Không tìm thấy thành viên.' };
      me.role = 'elder';
      target.role = 'leader';
      tong.leaderCharId = target.charId;
      db.saveTong(tong);
      syncMemberActor(charId);
      syncMemberActor(targetId);
      broadcastTong(tong.id);
      return { ok: true, op: 'transferLeader', message: `Đã nhường chức Bang chủ cho ${target.name}.` };
    }

    case 'disband': {
      const res = disbandTong(tong.id, charId);
      if (!res.ok) return { ok: false, op: 'disband', error: res.error };
      return { ok: true, op: 'disband', message: `Đã giải tán bang ${tong.name}.` };
    }

    case 'deposit': {
      const amount = Math.floor(Number(msg.amount ?? 0));
      if (!Number.isFinite(amount) || amount < TONG_CONFIG.minFundTransfer) {
        return { ok: false, op: 'deposit', error: `Nạp quỹ tối thiểu ${TONG_CONFIG.minFundTransfer.toLocaleString('vi-VN')} lượng.` };
      }
      if ((sim.money ?? 0) < amount) return { ok: false, op: 'deposit', error: 'Ngân lượng trong hành trang không đủ.' };
      sim.money = (sim.money ?? 0) - amount;
      tong.fund += amount;
      db.saveTong(tong);
      mySeat?.syncInventory();
      mySeat?.saveChar();
      broadcastTong(tong.id);
      return { ok: true, op: 'deposit', message: `Đã nạp ${amount.toLocaleString('vi-VN')} lượng vào Ngân quỹ Bang.` };
    }

    case 'withdraw': {
      if (me.role !== 'leader') return { ok: false, op: 'withdraw', error: 'Chỉ Bang chủ mới có quyền rút Ngân quỹ Bang.' };
      const amount = Math.floor(Number(msg.amount ?? 0));
      if (!Number.isFinite(amount) || amount < TONG_CONFIG.minFundTransfer) {
        return { ok: false, op: 'withdraw', error: `Rút quỹ tối thiểu ${TONG_CONFIG.minFundTransfer.toLocaleString('vi-VN')} lượng.` };
      }
      if (tong.fund < amount) return { ok: false, op: 'withdraw', error: 'Ngân quỹ Bang không đủ.' };
      if ((sim.money ?? 0) + amount > MAX_MONEY) {
        return { ok: false, op: 'withdraw', error: 'Ngân lượng hành trang sẽ vượt giới hạn tối đa.' };
      }
      tong.fund -= amount;
      addMoney(sim, amount);
      db.saveTong(tong);
      mySeat?.syncInventory();
      mySeat?.saveChar();
      broadcastTong(tong.id);
      return { ok: true, op: 'withdraw', message: `Đã rút ${amount.toLocaleString('vi-VN')} lượng từ Ngân quỹ Bang.` };
    }

    case 'setNotice': {
      if (!canManageMembers(me.role)) return { ok: false, op: 'setNotice', error: 'Không đủ quyền sửa thông báo bang.' };
      tong.notice = trimNotice(msg.notice);
      db.saveTong(tong);
      broadcastTong(tong.id);
      return { ok: true, op: 'setNotice', message: 'Đã cập nhật thông báo bang hội.' };
    }

    case 'registerCityWar': {
      const res = registerCityWar(tong.id, charId, Number(msg.cityId));
      return res.ok ? { ok: true, op: 'registerCityWar', message: res.message } : { ok: false, op: 'registerCityWar', error: res.error };
    }

    case 'claimCityTax': {
      if (me.role !== 'leader') return { ok: false, op: 'claimCityTax', error: 'Chỉ Bang chủ mới có quyền thu thuế thành thị.' };
      const cityId = Number(msg.cityId);
      const res = db.claimCityTaxToTong(cityId, tong.id);
      if (!res.ok) return { ok: false, op: 'claimCityTax', error: res.error };
      broadcastTong(tong.id);
      return { ok: true, op: 'claimCityTax', message: `Đã thu ${res.amount.toLocaleString('vi-VN')} lượng thuế từ ${MAPS[cityId]?.name ?? cityId} vào Ngân quỹ Bang.` };
    }

    default:
      return { ok: false, op: 'unknown', error: 'Thao tác không hợp lệ.' };
  }
}

export function clearTongStateForTest(): void {
  for (const t of broadcastTimers.values()) clearTimeout(t);
  broadcastTimers.clear();
  seats.clear();
  invites.clear();
  lastChatAt.clear();
  tongChatHistory.clear();
}

export function getCharRecordForTong(charId: string): CharacterRecord | undefined {
  return db.getCharacter(charId);
}
