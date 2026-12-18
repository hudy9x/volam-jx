import { beginCharacterAuto, receiveCharacterAuto } from '../state/characterAuto';
import { C2S, type CharacterAuto } from '@vltk/shared';
import { Client, type Room } from '@colyseus/sdk';
import { marketResult, knbPurchaseResult } from '../state/market';
import { clearTeamInvites, receiveTeam, receiveTeamInvite } from '../state/team';
import { receiveChat, receiveOlder, receiveOnlineCount, receiveReacts } from '../state/chat';
import { addSyslog } from '../state/syslog';
import { MAP_ROOM, S2C, applyInventoryDelta, type InventoryDeltaMsg, type InventoryMsg, type StashMsg, type SkillsMsg, type StatsMsg, type ChatLine, type ChatOlderMsg, type ChatReactsMsg, type LogMsg, type OnlineMsg, type StallClosedMsg, type StallDetailMsg, type TkStateMsg, type ActivityStateMsg, type InspectResultMsg, type DevEditCharStateMsg, type ServerEventStateMsg, type CityTreasuryMsg, type MailInboxMsg, type MailResultMsg, type TeamInviteMsg, type TrembleResultMsg } from '@vltk/shared';
import { trembleResult } from '../state/tremble';
import { cityTaxState } from '../state/cityTax';
import { mailResult, setMailInbox } from '../state/mail';
import { receiveTong, receiveTongInvite, receiveTongList, tongResult } from '../state/tong';
import { inventory } from '../state/inventory';
import { stash } from '../state/stash';
import { stallClosed, stallDetail, stallDetailVersion } from '../state/stall';
import { tkState } from '../state/tongkim';
import { activityState } from '../state/activities';
import { inspectResult } from '../state/inspect';
import { devEditState } from '../state/devEdit';
import { serverEventState } from '../state/serverEvent';
import { progress } from '../state/progress';
import { skillbar } from '../state/skillbar';
import { SERVER_URL, currentToken, Api, syncMapRegistry } from './api';
import { logDiag } from '../app/diagLog';

// WebSocket side: one Colyseus room per map. Messages about the own character go into state/; the world scene
// listens to the rest (fx, notices, transfer) itself.

const colyseus = new Client(SERVER_URL);

export async function joinMap(mapId: number, charId: string): Promise<Room> {
  await syncMapRegistry();
  const entered = await Api.enterMap(charId);
  mapId = entered.mapId;
  const room = await colyseus.joinOrCreate(MAP_ROOM, { mapId, tkTier: entered.tkTier ?? '', charId, token: currentToken() });
  clearTeamInvites();
  room.onError((code, message) => logDiag('room:error', { mapId, charId, code, message }));
  room.onLeave(code => logDiag('room:leave', { mapId, charId, code }));
  beginCharacterAuto(charId, value => room.send(C2S.autoConfig, value));
  room.onMessage(S2C.autoConfig, (msg: CharacterAuto) => receiveCharacterAuto(msg));
  // The server sends the bag right after joining, before the scene exists: listen immediately.
  room.onMessage(S2C.buyKnb, (msg: { error?: string }) => knbPurchaseResult.set(msg));
  room.onMessage(S2C.tradePost, (msg: { error?: string }) => marketResult.set({ kind: 'post', ...msg }));
  room.onMessage(S2C.tradeBuy, (msg: { error?: string }) => marketResult.set({ kind: 'buy', ...msg }));
  room.onMessage(S2C.inventory, (msg: InventoryMsg) => inventory.set(msg));
  room.onMessage(S2C.inventoryDelta, (msg: InventoryDeltaMsg) => inventory.set(applyInventoryDelta(inventory.get(), msg)));
  room.onMessage(S2C.stash, (msg: StashMsg) => stash.set(msg));
  room.onMessage(S2C.skills, (msg: SkillsMsg) => skillbar.setLevels(msg.levels, msg.exp, msg.bonus, msg.locked));
  room.onMessage(S2C.stats, (msg: StatsMsg) => progress.set(msg));
  room.onMessage(S2C.team, receiveTeam);
  room.onMessage(S2C.chat, (msg: ChatLine | ChatLine[]) => receiveChat(msg));
  room.onMessage(S2C.chatReacts, (msg: ChatReactsMsg) => receiveReacts(msg));
  room.onMessage(S2C.chatOlder, (msg: ChatOlderMsg) => receiveOlder(msg));
  room.onMessage(S2C.log, (msg: LogMsg) => addSyslog(msg));
  room.onMessage(S2C.online, (msg: OnlineMsg) => receiveOnlineCount(msg?.n));
  room.onMessage(S2C.teamInvite, (msg: TeamInviteMsg) => receiveTeamInvite(msg));
  room.onMessage(S2C.stallDetail, (msg: StallDetailMsg) => {
    stallDetailVersion.value++;
    stallDetail.set(msg);
  });
  room.onMessage(S2C.stallClosed, (msg: StallClosedMsg) => stallClosed.set(msg));
  room.onMessage(S2C.tkState, (msg: TkStateMsg) => tkState.set(msg));
  room.onMessage(S2C.activityState, (msg: ActivityStateMsg) => activityState.set(msg));
  room.onMessage(S2C.inspect, (msg: InspectResultMsg) => inspectResult.set(msg));
  room.onMessage(S2C.devEditChar, (msg: DevEditCharStateMsg) => devEditState.set(msg));
  room.onMessage(S2C.serverEvent, (msg: ServerEventStateMsg) => serverEventState.set(msg));
  room.onMessage(S2C.cityTax, (msg: CityTreasuryMsg) => cityTaxState.set(msg));
  room.onMessage(S2C.mailInbox, (msg: MailInboxMsg) => setMailInbox(msg));
  room.onMessage(S2C.mailResult, (msg: MailResultMsg) => mailResult.set(msg));
  room.onMessage(S2C.trembleResult, (msg: TrembleResultMsg) => trembleResult.set(msg));
  room.onMessage(S2C.tong, (msg: import('@vltk/shared').TongSnapshotMsg | null) => receiveTong(msg));
  room.onMessage(S2C.tongList, (msg: import('@vltk/shared').TongSummary[]) => receiveTongList(msg));
  room.onMessage(S2C.tongInvite, (msg: import('@vltk/shared').TongInviteMsg) => receiveTongInvite(msg));
  room.onMessage(S2C.tongResult, (msg: import('@vltk/shared').TongResultMsg) => tongResult.set(msg));
  return room;
}
