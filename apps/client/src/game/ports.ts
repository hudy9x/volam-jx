import type { TokenMsg, TeamOrderMsg, SuggestMsg, EquipSlot, FactionDef, MapMarker, MapMeta, NpcAction, NoticeTone, Potential, TkCamp, VanLocMsg, TrembleMsg } from '@vltk/shared';
import type { ActorState } from '../state/actor';

/**
 * The contract between the world scene (Phaser) and the interface (HTML), like the skill engine's EnginePort:
 * the scene only knows these types, never the interface's code, so the whole interface can be redone (or swapped
 * for a mobile layout) without touching game/. ui/hud/Hud.ts implements WorldUi today.
 */

/** Orders the interface may give; the scene sends them to the server, which checks everything. */
export interface WorldActions {
  /** Next PK mode (Luyện công → Chiến đấu → Đồ sát). */
  tradePost: (msg: import('@vltk/shared').TradePostMsg) => void;
  tradeBuy: (id: number) => void;
  buyKnb: (count: number) => void;
  pk: () => void;
  /** Tổ đội order. */
  team: (msg: TeamOrderMsg) => void;
  /** Bang hội order. */
  tong: (msg: import('@vltk/shared').TongActionMsg) => void;
  /** Gợi ý cộng điểm: apply the plan of a route. */
  suggest: (msg: SuggestMsg) => void;
  respawn: () => void;
  moveTo: (x: number, y: number) => void;
  mount: (on: boolean) => void;
  equip: (index: number, slot?: EquipSlot) => void;
  unequip: (slot: EquipSlot) => void;
  /** Buy `count` new pieces of a row from an NPC shop (town only, table price). */
  buy: (item: string, count?: number) => void;
  /** Sell the bag item in slot `index` to an NPC shop. */
  sell: (index: number) => void;
  /** Sell multiple bag slots in one network message. */
  sellBatch: (indices: number[]) => void;
  /** Use the bag item in slot `index` (thuốc). */
  use: (index: number) => void;
  /** Use the first bag piece of table row `defId` (keys 1–9, the quick bar), or say none is left. */
  useItem: (defId: string) => void;
  /** Kích hoạt ô phím tắt 1–9 (0–8) từ Quickbar (Web/Desktop/Mobile). */
  useKeySlot: (slot: number) => void;
  discard: (index: number) => void;
  /** Thợ rèn "Chế tạo": a blue piece of a row with ngũ hành `series` and lines per position (items/magic.ts). */
  forge: (item: string, series: number, lines: ([string, number] | null)[], token?: boolean) => void;
  /** Batch forge multiple blue pieces in a single C2S.forge message. */
  forgeBatch: (batch: Array<{ item: string; series: number; lines: ([string, number] | null)[] }>, token?: boolean) => void;
  /** Đổi / ghép / trùng luyện trang bị Vân Lộc tại Thợ Rèn. */
  vanloc: (msg: VanLocMsg) => void;
  /** Khảm nạm trang bị xanh/trắng bằng Thủy Tinh tại Thợ Rèn. */
  tremble: (msg: TrembleMsg) => void;
  /** Move a bag piece so its top-left cell is `to`. */
  bagMove: (from: number, to: number) => void;
  /** Sort/compact one page of bag or stash. */
  bagSort: (page: number, target?: 'bag' | 'stash') => void;
  bagSplit: (from: number, qty: number, target?: 'bag' | 'stash', to?: number) => void;
  /** Move/swap a piece inside the account stash. */
  stashMove: (from: number, to: number) => void;
  /** Transfer a piece from bag to account stash. */
  bagToStash: (from: number, to?: number, page?: number) => void;
  /** Transfer a piece from account stash to bag. */
  stashToBag: (from: number, to?: number, page?: number) => void;
  /** Deposit or withdraw money / KNB in the account stash. */
  stashCurrency: (op: 'deposit' | 'withdraw', currency: 'money' | 'knb', amount: number) => void;
  teleport: (mapId: number, tkCamp?: TkCamp) => void;
  returnTraining: () => void;
  /** Dev: level of a learned skill. */
  setSkillLevel: (skill: number, level: number) => void;
  /** Spend potential points (Trang bị và Thuộc tính +). */
  addPotential: (stat: Potential, n: number) => void;
  /** Join a faction of the own hệ (level 10+). */
  joinFaction: (faction: string) => void;
  /** One skill point into a point skill. */
  raiseSkill: (skill: number) => void;
  /** Lock or unlock a skill (disables passives, triggers, buffs, auto). */
  toggleSkillLock: (skill: number) => void;
  /** Dev: gain levels (server DEV_TOOLS on). */
  devLevel: (levels: number) => void;
  /** Dev: add money (server DEV_TOOLS on). */
  devMoney: (amount: number) => void;
  /** Dev: speed tuning and custom speed testing (server DEV_TOOLS on). */
  devSpeed: (msg: import('@vltk/shared').DevSpeedMsg) => void;
  /** Lệnh bài option (items/token.ts). */
  token: (msg: TokenMsg) => void;
  /** Kênh chat Thế giới: one line to every online character. */
  chat: (text: string, ch?: import('@vltk/shared').ChatChannel) => void;
  /** Put / take back a reaction on a chat line. */
  chatReact: (id: number, emoji: string) => void;
  /** Older lines of the own chat history, before line `before`. */
  chatMore: (before: number) => void;
  /** Player stall actions (world/stalls.ts). */
  stallInspect: (charId: string) => void;
  stallPrice: (uid: string, price: number, currency: import('@vltk/shared').TradeCurrency) => void;
  stallOpen: (title: string) => void;
  stallClose: () => void;
  stallBuy: (sellerCharId: string, uid: string, price: number, currency: import('@vltk/shared').TradeCurrency) => void;
  /** Hộp thư (Mail). */
  mailList: () => void;
  mailSend: (msg: import('@vltk/shared').MailSendMsg) => void;
  mailClaim: (id: string) => void;
  mailDelete: (id: string) => void;
  /** Chiến trường Tống Kim actions. */
  tkAction: (msg: import('@vltk/shared').TkActionMsg) => void;
  /** 5 Nhiệm vụ & Hoạt động actions. */
  activityAction: (msg: import('@vltk/shared').ActivityActionMsg) => void;
  /** Tra cứu ngân khố & thuế thành thị qua NPC Quan Thuế. */
  requestCityTax: () => void;
  /** Đảo Tẩy Tủy: lên đảo, tẩy điểm, cộng nhanh tiềm năng, rời đảo. */
  tayTuy: (msg: import('@vltk/shared').TayTuyMsg) => void;
  /** Context menu: Xem thông tin (trang bị), Chỉnh sửa (Dev), Cừu sát, Theo sau. */
  inspect: (targetId: string) => void;
  devEditChar: (msg: import('@vltk/shared').DevEditCharMsg) => void;
  enmity: (targetId?: string) => void;
  follow: (targetId?: string) => void;
}

/** Target descriptor passed when opening the player context menu (Ctrl + Right-click / long-press). */
export interface PlayerMenuTarget {
  id: string;
  name: string;
  level: number;
  faction: string;
  camp?: string;
  team?: string;
  battleCamp?: string;
  enmityTarget?: string;
  enmityAt?: number;
}

/** Windows the scene opens (keys, NPCs). */
export type WindowId = 'bag' | 'char' | 'skills' | 'bigmap' | 'travel' | 'shop' | 'drugstore' | 'grocer' | 'kytran' | 'tkshop' | 'horse-shop' | 'system' | 'team' | 'stash' | 'gm' | 'rankings' | 'activities' | 'mail' | 'tong';
export type ActivityTab = 'satthu' | 'datau' | 'longngu' | 'lucky' | 'pld' | 'vuotai';

/** Which window each NPC action opens. */
export const NPC_WINDOWS: Partial<Record<NpcAction, WindowId>> = { shop: 'shop', drug: 'drugstore', grocer: 'grocer', kytran: 'kytran', travel: 'travel', horse: 'horse-shop', stash: 'stash' };

/** One line of an NPC conversation. */
export interface NpcTalk {
  name: string;
  /** NPC res for the picture (tools/gen-assets.ts NPC_RES). */
  res: string;
  text: string;
  options: { label: string; run: () => void }[];
}

/** An actor as the maps draw it. */
export interface MapActor {
  id: string;
  x: number;
  y: number;
  state: { kind: string; hp: number; pk: number; camp?: string; battleCamp?: string; team?: string; boss: boolean | number; name?: string; level?: number; faction?: string };
}

export interface ViewRect { x: number; y: number; width: number; height: number }
export interface MapLabel { x: number; y: number; name: string }

/** What the world scene needs from the interface. */
export interface WorldUi {
  /** Full-screen loading text; null hides it. */
  loading(text: string | null): void;
  notice(text: string, tone?: NoticeTone, banner?: boolean): void;
  /** The scene is ready on a map: show the HUD for it. */
  show(meta: MapMeta, actions: WorldActions): void;
  /** The own character appeared. */
  setCharacter(actor: ActorState, faction: FactionDef | undefined): void;
  /** Every frame: own vitals, position, players on the map. */
  update(self: ActorState, players: number): void;
  /** Every frame (the maps throttle themselves). */
  drawMinimap(actors: Iterable<MapActor>, selfId: string, view: ViewRect, self?: MapActor): void;
  drawBigMap(actors: Iterable<MapActor>, selfId: string, labels: MapLabel[], self?: MapActor): void;
  /** True when minimap, bigmap, or nearby list needs an actor snapshot this frame. */
  needsMapActors?(now: number): boolean;
  /** True while the big map window is open. */
  isBigMapOpen?(): boolean;
  /** Update low-cadence map-wide markers (teammates, golden bosses). */
  setMapMarkers?(markers: MapMarker[]): void;
  toggleWindow(id: WindowId, open?: boolean): void;
  openActivities?(tab?: ActivityTab): void;
  openCityTax?(): void;
  openTayTuy?(view: 'enter' | 'island'): void;
  openForge?(): void;
  openTremble?(): void;
  openVanLoc?(): void;
  /** Lên / xuống ngựa (explains when there is no horse). */
  toggleMount(): void;
  talk(npc: NpcTalk): void;
  /** Tự động đánh switch (the scene runs AutoPlay while it is on). */
  readonly auto: boolean;
  openAuto(): void;
  setAuto(on: boolean, why?: string): void;
  onAuto: ((on: boolean) => void) | null;
  /** Player context menu (Ctrl + Right-click on desktop, long-press on mobile). */
  openPlayerMenu?(target: PlayerMenuTarget, clientX: number, clientY: number): void;
  closePlayerMenu?(): void;
}
