import { rememberTrainingReturn, resolveSavedTrainingReturn, shouldBypassSavedTrainingReturn } from '../world/trainingReturn.js';
import { mapAvailable, refreshMapRegistry, resolveCharacterMap } from '../mapRegistry.js';
import { DEFAULT_AUTO, isBotSingleSkillGrind, itemDef, normalizeAuto, normalizeBotTemplate, resolveBotFactionProfile, weaponTypeOf, type CharacterAuto, type TradePostMsg } from '@vltk/shared';
import { buyKnb, marketOnline, marketOffline, marketPost, marketBuy } from '../world/market.js';
import { claimMail, deleteMail, listMailInbox, mailOffline, mailOnline, sendMail } from '../world/mail.js';
import {
  inspectStall, stallBuy, stallClose, stallOffline, stallOnline, stallOpen, stallSetPrice,
} from '../world/stalls.js';
import { Room, ServerError, type Client } from 'colyseus';
import { StateView } from '@colyseus/schema';
import {
  bestTrainingMap, trainingMaps, trainingMapsForLevel, type TrainingMap, type TrainMsg, type TeamOrderMsg, type SuggestMsg, type TokenMsg,
  SAY, type SayMsg, type SaidMsg,
  BAG_SIZE, STASH_SIZE, C2S, MAPS, MAX_MONEY, PLD_DOCK_MAP_ID, PROGRESS_VERSION, S2C, TK_SIGNUP_ENTRY, TK_SIGNUP_MAP_ID, TOKEN, TOKEN_ITEM_ID, expToNext, TICK_MS, TOWN_MAP_ID, TOWN_NPCS, combatRulesAt, getExpElixirMultiplier, getGrid, isPldBoatMap, isPldTeamClusterMap, isPldTeamClusterTransition, isTayTuyMap, isTkBattleMap, isTkTier, isVuotAiMap, isoDistance, nearestWalkable, pruneLuckBuffs,
  DEFAULT_SPEED, setActiveSpeedConfig,
  type BagMoveMsg, type BagSortMsg, type BagSplitMsg, type BagStashTransferMsg, type StashCurrencyMsg, type StashMoveMsg, type StashMsg,
  type BuyMsg, type CastMsg, type DevMoneyMsg, type DevLevelMsg, type DevSpeedMsg, type DiscardMsg, type EquipMsg, type ForgeMsg, type InventoryDeltaMsg, type InventoryMsg, type MountMsg, type AuraMsg, type ChatMsg, type ChatMoreMsg, type ChatReactMsg, type MoveMsg,
  type AddPotentialMsg, type PickupMsg, type JoinFactionMsg, type Potential, type RaiseSkillMsg, type ToggleSkillLockMsg, type StatsMsg, type LogMsg, type NoticeMsg, type OnlineMsg, type PkMsg, type SellMsg, type SkillLevelMsg, type SkillsMsg, type TeleportMsg, type TransferMsg,
  type UnequipMsg, type UseMsg, type TayTuyMsg,
  type StallBuyMsg, type StallInspectMsg, type StallOpenMsg, type StallPriceMsg,
  type TkActionMsg, type TkCamp, type TkTier,
  type ActivityActionMsg,
  type InspectMsg, type InspectResultMsg, type DevEditCharMsg, type DevEditCharStateMsg, type EnmityMsg, type FollowMsg, type VanLocMsg, type TrembleMsg,
  CITY_TAX_RATE, VILLAGE_TAX_RATE, resolveTaxJurisdiction, villagesOfCity, type CityTreasuryMsg,
  type ServerEventStateMsg, type ScavengeStateMsg,
  MAIL_LIMITS, type MailResultMsg, type MailSendMsg, type TongActionMsg,
} from '@vltk/shared';
import { verifyToken } from '../account/auth.js';
import { db } from '../account/db.js';
import { clearFollow, commandCast, commandEnmity, commandFollow, commandMove, setMounted, setPk, setSkillLevel, setSlotAura } from '../world/commands.js';
import { isHidden } from '../world/targeting.js';
import type { Sim } from '../world/entity.js';
import {
  addMoney, buyItem, devEquipFromGmBag, devReplaceEquipmentPreset, devUnequipToGmBag, discardItem, equipItem, forgeItem, forgeItems, moveBagItem, moveStashItem, restoreEquipment, restoreStash, sellItem, sellItems, sortGrid, splitGridItem, transferBetweenGrids, transferStashCurrency, unequipItem, useItem,
} from '../world/inventory.js';
import { isRankingDisqualifyingTokenOp, markCharacterExcludedFromRankings, useToken } from '../world/token.js';
import { handleVanLoc } from '../world/vanloc.js';
import { handleTremble } from '../world/tremble.js';
import { handleTayTuy } from '../world/taytuy.js';
import { teamLeaveInPlace, teamOffline, teamOnline, teamOrder } from '../world/teams.js';
import { handleTongAction, tongChatSay, tongOffline, tongOnline, tongTitleForChar } from '../world/tong.js';
import { chatHistoryFor, chatOffline, chatOlder, chatOnline, onlineCount, chatReact, chatRoomOpen, chatSay } from '../world/chat.js';
import { addPlayer, revive } from '../world/players.js';
import { applyBotSetup } from '../world/botSetup.js';
import { configureBotBuffs } from '../world/botBuffs.js';
import { pickBotTrainingSpawn } from '../world/systems/spawner.js';
import { applySuggestion, addPotential, expNext, gainExp, joinFaction, learnHighTierSkills, raiseSkill, refreshStats, setLevelDirect, toggleSkillLock, washPoints } from '../world/progress.js';
import { refreshMoveScale } from '../world/systems/effects.js';
import { pickup } from '../world/systems/drops.js';
import { tongKim, scatterTkPoint } from '../world/tongkim.js';
import { activities } from '../world/activities.js';
import { serverEvent } from '../world/serverEvent.js';
import { World, captureBagKeys, diffBagDelta } from '../world/World.js';
import { AoiManager, AOI_STAGGER_BUCKETS, filterFxForClient } from '../world/systems/aoi.js';
import { MapState } from './schema.js';
import { PATCH_RATE_MS, PERF, devTools } from '../env.js';

interface JoinOptions { mapId: number; tkTier?: TkTier | ''; token: string; charId: string; noFx?: boolean }
interface AuthData { username: string; charId: string }


export const KICK_DUPLICATE_CODE = 4001;

interface OnlineSession {
  roomId: string;
  room: MapRoom;
  sessionId: string;
  owner: string;
}

/** charId -> active session for every character currently in the world (one session per character). */
const online = new Map<string, OnlineSession>();

function clearOnlineSession(charId: string | undefined, roomId: string, sessionId?: string): void {
  if (!charId) return;
  const cur = online.get(charId);
  if (!cur || cur.roomId !== roomId) return;
  if (sessionId && cur.sessionId !== sessionId) return;
  online.delete(charId);
}
/** Bãi luyện công (maps/training.ts) of the maps this machine has (map art + grid), computed once. */
export interface TrainingTargetResult {
  targetMapId?: number;
  alreadyThere: boolean;
  message: string;
}

function hashTrainingKey(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickLeastCrowdedMap(
  candidates: TrainingMap[],
  key: string,
  populationOf: (mapId: number) => number,
): TrainingMap | undefined {
  if (candidates.length <= 1) return candidates[0];
  let best = candidates[0];
  let bestPop = populationOf(best.mapId);
  let bestTie = hashTrainingKey(`${key}:${best.mapId}`);
  for (let i = 1; i < candidates.length; i++) {
    const m = candidates[i];
    const pop = populationOf(m.mapId);
    const tie = hashTrainingKey(`${key}:${m.mapId}`);
    if (pop < bestPop || (pop === bestPop && tie < bestTie)) {
      best = m;
      bestPop = pop;
      bestTie = tie;
    }
  }
  return best;
}

export function resolveTrainingTarget(
  sim: Sim,
  currentMapId: number,
  list: TrainingMap[],
  populationOf: (mapId: number) => number = (id) => LIVE_WORLDS.get(id)?.players.size ?? 0,
): TrainingTargetResult {
  const char = sim.charId ? db.getCharacter(sim.charId) : undefined;
  const botMapCfg = char?.bot?.setup?.map;
  const level = sim.progress?.prog.level ?? 1;
  const key = sim.charId || sim.id || String(level);
  if (botMapCfg?.mode === 'village') {
    if (level < 29 && MAPS[currentMapId]?.type === 'Country' && list.some(t => t.mapId === currentMapId)) {
      return {
        alreadyThere: true,
        message: `Đang ở thôn trấn luyện công tân thủ: ${MAPS[currentMapId]?.name ?? currentMapId}.`,
      };
    }
  } else {
    const botMaps = botMapCfg?.maps;
    if (Array.isArray(botMaps) && botMaps.length > 0) {
      if (botMaps.includes(currentMapId) && !MAPS[currentMapId]?.safe) {
        return {
          alreadyThere: true,
          message: `Đang ở bản đồ thiết lập: ${MAPS[currentMapId]?.name ?? currentMapId}.`,
        };
      }
      const availableAllowed = botMaps.filter(id => mapAvailable(id, true));
      const nonSafeAllowed = availableAllowed.filter(id => !MAPS[id]?.safe);
      const candidates = list.filter(t => nonSafeAllowed.includes(t.mapId));
      const pool = candidates.length > 1 ? trainingMapsForLevel(candidates, level) : candidates;
      const best = pickLeastCrowdedMap(pool, key, populationOf) ?? bestTrainingMap(candidates, level);
      const targetMapId = best?.mapId ?? nonSafeAllowed[0] ?? availableAllowed[0];
      if (!targetMapId) {
        return {
          alreadyThere: false,
          message: 'Không tìm thấy bản đồ hợp lệ trong thiết lập nhân vật.',
        };
      }
      if (targetMapId === currentMapId) {
        return {
          alreadyThere: true,
          message: `Đang ở bản đồ thiết lập: ${MAPS[targetMapId]?.name ?? targetMapId}.`,
        };
      }
      return {
        targetMapId,
        alreadyThere: false,
        message: `Đổi sang bản đồ thiết lập: ${MAPS[targetMapId]?.name ?? targetMapId}.`,
      };
    }
  }
  const pool = trainingMapsForLevel(list, level);
  const currentInPool = pool.find(t => t.mapId === currentMapId);
  if (currentInPool) {
    return {
      alreadyThere: true,
      message: `Đang ở bãi luyện công phù hợp: ${currentInPool.name} (quái cấp ${currentInPool.lo}–${currentInPool.hi}).`,
    };
  }
  const best = pickLeastCrowdedMap(pool, key, populationOf) ?? bestTrainingMap(list, level);
  if (!best) {
    return {
      alreadyThere: false,
      message: 'Không tìm thấy bãi luyện công.',
    };
  }
  if (best.mapId === currentMapId) {
    return {
      alreadyThere: true,
      message: `Đang ở bãi luyện công phù hợp: ${best.name} (quái cấp ${best.lo}–${best.hi}).`,
    };
  }
  return {
    targetMapId: best.mapId,
    alreadyThere: false,
    message: `Đổi bãi luyện công: ${best.name} (quái cấp ${best.lo}–${best.hi}).`,
  };
}

export const SCAVENGE_MAX_PER_MAP = 3;

export function scavengeCapForActive(activePop: number): number {
  return Math.min(SCAVENGE_MAX_PER_MAP, Math.max(1, Math.ceil(activePop / 2)));
}

/**
 * Chọn bãi đông người chơi thật (không tính người đang Nhặt rác) có cấp quái an toàn
 * (`t.lo <= level` và trung bình `<= max(10, level)`) và chưa vượt trần bot Nhặt rác mỗi map.
 * Nếu mọi map an toàn đều vắng hoặc đã đủ bot Nhặt rác, fallback về `resolveTrainingTarget`.
 */
export function resolveScavengeTarget(
  sim: Sim,
  currentMapId: number,
  list: TrainingMap[],
  populationOf?: (mapId: number) => number,
  excludeMaps?: readonly number[],
  scavengerCountOf?: (mapId: number) => number,
): TrainingTargetResult {
  const activePopOf = populationOf ?? ((id: number): number => {
    const w = LIVE_WORLDS.get(id);
    if (!w) return 0;
    let n = 0;
    for (const p of w.players.values()) if (!p.a.scavenging) n++;
    return n;
  });
  const scavCountOf = scavengerCountOf ?? ((id: number): number => {
    const w = LIVE_WORLDS.get(id);
    if (!w) return 0;
    let n = 0;
    for (const p of w.players.values()) if (p.a.scavenging) n++;
    return n;
  });
  const level = sim.progress?.prog.level ?? 1;
  const key = sim.charId || sim.id || String(level);
  const selfIsScavenging = Boolean(sim.a?.scavenging);
  const safeList = list.filter(t => t.lo <= level && (t.lo + t.hi) / 2 <= Math.max(10, level));
  const pool = safeList.length
    ? safeList
    : list.length
      ? (() => {
          const minLo = Math.min(...list.map(t => t.lo));
          return list.filter(t => t.lo <= minLo + 2);
        })()
      : [];
  const pickBest = (candidates: TrainingMap[]): { best?: TrainingMap; bestPop: number } => {
    let best: TrainingMap | undefined;
    let bestScore = -1;
    let bestPop = 0;
    let bestMid = -1;
    let bestTie = Infinity;
    for (const m of candidates) {
      const otherPop = Math.max(0, activePopOf(m.mapId) - (m.mapId === currentMapId && !selfIsScavenging ? 1 : 0));
      if (otherPop <= 0) continue;
      const otherScavengers = Math.max(0, scavCountOf(m.mapId) - (m.mapId === currentMapId && selfIsScavenging ? 1 : 0));
      if (otherScavengers >= scavengeCapForActive(otherPop)) continue;
      const score = otherPop / (otherScavengers + 1);
      const mid = (m.lo + m.hi) / 2;
      const tie = hashTrainingKey(`${key}:${m.mapId}`);
      if (
        score > bestScore
        || (score === bestScore && otherPop > bestPop)
        || (score === bestScore && otherPop === bestPop && mid > bestMid)
        || (score === bestScore && otherPop === bestPop && mid === bestMid && tie < bestTie)
      ) {
        best = m;
        bestScore = score;
        bestPop = otherPop;
        bestMid = mid;
        bestTie = tie;
      }
    }
    return { best, bestPop };
  };
  let picked: { best?: TrainingMap; bestPop: number } = { best: undefined, bestPop: 0 };
  if (excludeMaps?.length) {
    const excluded = new Set(excludeMaps);
    picked = pickBest(pool.filter(m => !excluded.has(m.mapId)));
    if (!picked.best) picked = pickBest(pool.filter(m => m.mapId !== currentMapId));
  }
  if (!picked.best) picked = pickBest(pool);
  const { best, bestPop } = picked;
  if (!best) return resolveTrainingTarget(sim, currentMapId, list, populationOf);
  if (best.mapId === currentMapId) {
    return {
      alreadyThere: true,
      message: `Đang ở bãi đông người để nhặt rác: ${best.name} (${bestPop} người chơi).`,
    };
  }
  return {
    targetMapId: best.mapId,
    alreadyThere: false,
    message: `Chuyển tới bãi đông người nhặt rác: ${best.name} (${bestPop} người chơi).`,
  };
}

export const trainingList = (): TrainingMap[] => { refreshMapRegistry(); return trainingMaps(id => mapAvailable(id)); };

/** Whether a character is in the game on some map (bot dev API: reset / delete only offline bots). */
export const isOnline = (charId: string): boolean => online.has(charId);

/** Đẩy cấu hình Auto mới (VD bộ lọc đồ, Nhặt rác) xuống client/bot đang online ngay lập tức. */
export function pushAutoConfigToOnline(charId: string, auto: CharacterAuto): boolean {
  const s = online.get(charId);
  if (!s) return false;
  const client = s.room.clients.find(c => c.sessionId === s.sessionId);
  if (!client) return false;
  client.send(S2C.autoConfig, auto);
  return true;
}

/** Kick and clean up any active session of a character (also sweeps stale sims across live rooms). */
export function evictCharacterSession(charId: string, reason = 'Nhân vật đã được đăng nhập ở nơi khác.'): boolean {
  let evicted = false;
  const prev = online.get(charId);
  if (prev) {
    evicted = true;
    try {
      prev.room.kickSession(prev.sessionId, charId, reason);
    } finally {
      if (online.get(charId) === prev) online.delete(charId);
    }
  }
  for (const room of LIVE_ROOMS.values()) {
    for (const sim of [...room.liveSims()]) {
      if (sim.kind === 'player' && sim.charId === charId) {
        evicted = true;
        room.kickSession(sim.id, charId, reason);
      }
    }
  }
  return evicted;
}

/** Kick and clean up all active character sessions belonging to an account on login. */
export function evictAccountSessions(username: string, reason = 'Tài khoản đã được đăng nhập ở nơi khác.'): number {
  const charIds = new Set<string>();
  for (const [charId, sess] of online) {
    if (sess.owner === username) charIds.add(charId);
  }
  for (const room of LIVE_ROOMS.values()) {
    for (const sim of room.liveSims()) {
      if (sim.kind !== 'player' || !sim.charId) continue;
      const owner = sim.owner ?? db.getCharacter(sim.charId)?.owner;
      if (owner === username) charIds.add(sim.charId);
    }
  }
  let count = 0;
  for (const charId of charIds) {
    if (evictCharacterSession(charId, reason)) count++;
  }
  return count;
}

/** Live maps (dev tool: reload spawns after saving them). Map thường dùng LIVE_WORLDS; tất cả phòng gồm cả nhiều tầng Tống Kim dùng ALL_LIVE_WORLDS. */
export const LIVE_WORLDS = new Map<number, World>();
export const ALL_LIVE_WORLDS = new Set<World>();
/** Live rooms (cross-map inspect & DevEditChar). */
const LIVE_ROOMS = new Set<MapRoom>();

export function hasLiveTkBattleWorld(mapId: number, tier: TkTier): boolean {
  for (const w of ALL_LIVE_WORLDS) {
    if (w.meta.id === mapId && w.tkTier === tier) return true;
  }
  return false;
}

export function broadcastServerEvent(state: ServerEventStateMsg): void {
  for (const room of LIVE_ROOMS) {
    room.broadcast(S2C.serverEvent, state);
  }
}

function accountStash(sim: Sim) {
  const user = sim.owner ? db.getUser(sim.owner) : undefined;
  if (!user) return null;
  return user.stash ??= restoreStash(user.stash);
}

/**
 * One room instance per map (`filterBy(['mapId'])`). The room only checks messages and wires the network to the
 * World; all gameplay lives in ../world/ (World.ts runs the tick).
 */
export class MapRoom extends Room<{ state: MapState }> {
  maxClients = 400;
  maxMessagesPerSecond = 60;
  private world!: World;
  private tkTier?: TkTier;
  private saveTimer = 0;
  private dirtySaveTimer = 0;
  private readonly dirtySims = new Set<string>();
  private aoi = new AoiManager();
  private aoiBucket = 0;
  private markerTimer = 0;
  private lastMarkerNonEmpty = new Set<string>();
  private readonly noFxSessions = new Set<string>();
  private closeChat?: () => void;
  private readonly lastSayAt = new Map<string, number>();

  private lastMailSendAt = new Map<string, number>();

  onCreate(options: JoinOptions): void {
    const mapId = Number(options.mapId);
    refreshMapRegistry(true);
    if (!mapAvailable(mapId, true)) throw new ServerError(400, `Unknown map ${options.mapId}`);
    this.tkTier = isTkBattleMap(mapId) && isTkTier(options.tkTier) ? options.tkTier : undefined;
    this.state = new MapState();
    this.state.mapId = mapId;
    this.setPatchRate(PATCH_RATE_MS);
    this.world = new World(mapId, this.state.actors, {
      transfer: (sim, toMap, x, y, opts) => this.transfer(sim, toMap, x, y, opts),
      notify: (sim, text, tone, banner) => this.notify(sim, text, tone, banner),
      log: (sim, kind, text) => this.clientOf(sim)?.send(S2C.log, { kind, text } satisfies LogMsg),
      announce: (text, tone, banner) => {
        const msg: NoticeMsg = { text };
        if (tone) msg.tone = tone;
        if (banner) msg.banner = true;
        this.broadcast(S2C.notice, msg);
      },
      progress: sim => { const c = this.clientOf(sim); if (c) this.sendStats(c, sim); },
      skills: sim => { const c = this.clientOf(sim); if (c) this.sendSkills(c, sim); },
      inventory: (sim, delta) => {
        const c = this.clientOf(sim);
        if (c) {
          if (delta) this.sendInventoryDelta(c, sim, delta);
          else this.sendInventory(c, sim);
          this.dirtySims.add(sim.id);
        }
      },
    }, this.tkTier);
    this.world.groundSync = this.state.ground;
    if (!this.tkTier) LIVE_WORLDS.set(mapId, this.world);
    ALL_LIVE_WORLDS.add(this.world);
    LIVE_ROOMS.add(this);

    this.onMessage(C2S.move, (client, msg: MoveMsg) => {
      const sim = this.simOf(client);
      if (sim) commandMove(this.world, sim, Number(msg?.x), Number(msg?.y));
    });
    this.onMessage(C2S.cast, (client, msg: CastMsg) => {
      const sim = this.simOf(client);
      if (!sim || !Number.isInteger(msg?.skill)) return;
      const target = typeof msg.targetId === 'string' ? msg.targetId : undefined;
      const reach = Number(msg.reach);
      commandCast(this.world, sim, msg.skill, target, Number(msg.x), Number(msg.y), msg.lock === true, Number.isFinite(reach) && reach > 0 ? reach : undefined);
    });
    // Dev (DEV_TOOLS, skill panel): set a learned skill's level.
    this.onMessage(C2S.skillLevel, (client, msg: SkillLevelMsg) => {
      if (!devTools()) return;
      const sim = this.simOf(client);
      if (!sim || !setSkillLevel(sim, Number(msg?.skill), Number(msg?.level))) return;
      this.sendSkills(client, sim);
      this.saveCharacter(sim);
    });
    this.onMessage(C2S.pk, (client, msg: PkMsg) => {
      const sim = this.simOf(client);
      if (sim) setPk(this.world, sim, Number(msg?.mode) || 0);
    });
    // Kênh chat Thế giới (world/chat.ts): every map room relays every line.
    this.closeChat = chatRoomOpen((type, msg) => this.broadcast(type, msg));
    this.onMessage(C2S.autoConfig, (client, msg: CharacterAuto) => {
      const sim = this.simOf(client); if (!sim?.charId) return;
      const char = db.getCharacter(sim.charId);
      const settings = normalizeAuto(msg?.settings);
      if (char?.bot && isBotSingleSkillOff(sim, char.owner)) {
        settings.autoRotate = false;
      }
      const auto: CharacterAuto = { enabled: msg?.enabled === true, settings, revision: Date.now() };
      db.updateCharacter(sim.charId, { auto });
      client.send(S2C.autoConfig, auto);
    });
    this.onMessage(C2S.scavengeState, (client, msg: ScavengeStateMsg) => {
      const sim = this.simOf(client); if (!sim) return;
      const active = msg?.active === true;
      if (sim.a.scavenging === active) return;
      sim.a.scavenging = active;
      if (active && sim.charId && sim.a.team && sim.a.teamLeader) {
        teamLeaveInPlace(sim.charId, sim, this.state.mapId, 'chuyển sang chế độ Nhặt rác');
      }
    });
    this.onMessage(C2S.tradePost, (client, msg: TradePostMsg) => {
      const sim = this.simOf(client); if (!sim) return;
      const err = marketPost(sim, msg); client.send(S2C.tradePost, err ? { error: err } : {}); if (err) this.notify(sim, err);
    });
    this.onMessage(C2S.tradeBuy, (client, msg: { id: number }) => {
      const sim = this.simOf(client); if (!sim) return;
      const err = marketBuy(sim, Number(msg?.id)); client.send(S2C.tradeBuy, err ? { error: err } : {}); this.notify(sim, err ?? 'Mua vật phẩm thành công.');
    });
    this.onMessage(C2S.buyKnb, (client, msg: { count: number }) => {
      const sim = this.simOf(client); if (!sim) return;
      const err = buyKnb(sim, msg?.count, this.world.rules.safe);
      client.send(S2C.buyKnb, err ? { error: err } : {});
      if (err) this.notify(sim, err); else { this.sendInventory(client, sim); this.saveCharacter(sim); this.notify(sim, 'Đã mua Kim nguyên bảo.'); }
    });
    this.onMessage(C2S.chat, (client, msg: ChatMsg) => {
      const sim = this.simOf(client);
      if (!sim?.charId) return;
      const err = msg?.ch === 'tong'
        ? tongChatSay(sim.charId, sim.a.name, msg?.text)
        : chatSay(sim.charId, sim.a.name, msg?.text, Date.now(), msg?.ch === 'trade' ? 'trade' : 'world');
      if (err) this.notify(sim, err);
    });
    this.onMessage(C2S.tong, (client, msg: TongActionMsg) => {
      const sim = this.simOf(client);
      if (!sim?.charId) return;
      const res = handleTongAction(sim, msg);
      client.send(S2C.tongResult, res);
      if (res.error) this.notify(sim, res.error);
      else if (res.message) this.notify(sim, res.message);
    });
    this.onMessage(C2S.say, (client, msg: SayMsg) => {
      const sim = this.simOf(client);
      if (!sim || sim.dead) return;
      const text = String(msg?.text ?? '').replace(/\s+/g, ' ').trim().slice(0, SAY.maxLen);
      if (!text) return;
      const now = Date.now();
      if (now - (this.lastSayAt.get(sim.id) ?? 0) < SAY.gapMs) return;
      this.lastSayAt.set(sim.id, now);
      const said: SaidMsg = { id: sim.id, from: sim.a.name, text };
      for (const c of this.clients) {
        const o = this.simOf(c);
        if (!o) continue;
        if (o.id !== sim.id && isoDistance(o.a.x, o.a.y, sim.a.x, sim.a.y) > SAY.range) continue;
        c.send(S2C.said, said);
        c.send(S2C.log, { kind: 'notice', text: `[Quanh đây] ${sim.a.name}: ${text}` } satisfies LogMsg);
      }
    });
    this.onMessage(C2S.chatMore, (client, msg: ChatMoreMsg) => {
      const sim = this.simOf(client);
      const owner = sim?.charId ? db.getCharacter(sim.charId)?.owner : undefined;
      if (owner) client.send(S2C.chatOlder, chatOlder(owner, msg?.before));
    });
    this.onMessage(C2S.chatReact, (client, msg: ChatReactMsg) => {
      const sim = this.simOf(client);
      if (sim?.charId) chatReact(sim.charId, sim.a.name, msg?.id, msg?.emoji);
    });
    this.onMessage(C2S.aura, (client, msg: AuraMsg) => {
      const sim = this.simOf(client);
      if (sim) setSlotAura(this.world, sim, Number(msg?.skill) || 0);
    });
    this.onMessage(C2S.mount, (client, msg: MountMsg) => {
      const sim = this.simOf(client);
      if (!sim) return;
      setMounted(this.world, sim, !!msg?.on);
      this.saveCharacter(sim);
    });
    // Orders on the sender's Sim. inventoryOp: send inventory (or compact delta) and any recalculated stats, then save;
    // progressOp: save (world/progress.ts sends its own messages).
    const inventoryOp = <M>(
      type: string,
      op: (sim: Sim, msg: M) => boolean,
      opts?: { sendSkills?: boolean; delta?: boolean },
    ) => this.onMessage(type, (client, msg: M) => {
      const sim = this.simOf(client);
      if (!sim) return;
      const previousStats = sim.stats;
      const prevKeys = opts?.delta ? captureBagKeys(sim.bag) : null;
      const prevMoney = sim.money ?? 0;
      const prevKnb = sim.knb ?? 0;
      if (!op(sim, msg)) return;
      if (prevKeys) {
        const delta = diffBagDelta(prevKeys, sim.bag, prevMoney, sim.money ?? 0, prevKnb, sim.knb ?? 0);
        if (delta) this.sendInventoryDelta(client, sim, delta);
        else this.sendInventory(client, sim, !!opts?.sendSkills);
      } else {
        this.sendInventory(client, sim, !!opts?.sendSkills);
      }
      if (sim.stats !== previousStats) this.sendStats(client, sim);
      this.saveCharacter(sim);
    });
    const progressOp = <M>(type: string, op: (sim: Sim, msg: M) => boolean) => this.onMessage(type, (client, msg: M) => {
      const sim = this.simOf(client);
      if (sim && op(sim, msg)) this.saveCharacter(sim);
    });

    // ---- hành trang / trang bị (world/inventory.ts) ----
    inventoryOp<EquipMsg>(C2S.equip, (sim, msg) =>
      equipItem(this.world, sim, Number(msg?.index), typeof msg?.slot === 'string' ? msg.slot : undefined), { sendSkills: true });
    inventoryOp<UnequipMsg>(C2S.unequip, (sim, msg) => unequipItem(this.world, sim, String(msg?.slot)), { sendSkills: true });
    inventoryOp<BuyMsg>(C2S.buy, (sim, msg) => {
      const ok = buyItem(this.world, sim, String(msg?.item), Number(msg?.count ?? 1));
      if (ok && (this.state.mapId === TK_SIGNUP_MAP_ID || isTkBattleMap(this.state.mapId))) {
        this.broadcastTkState();
      }
      return ok;
    });
    inventoryOp<SellMsg>(C2S.sell, (sim, msg) =>
      Array.isArray(msg?.indices)
        ? sellItems(this.world, sim, msg.indices.map(Number))
        : sellItem(this.world, sim, Number(msg?.index)), { delta: true });
    inventoryOp<UseMsg>(C2S.use, (sim, msg) => useItem(this.world, sim, Number(msg?.index)), { delta: true });
    inventoryOp<DiscardMsg>(C2S.discard, (sim, msg) => discardItem(this.world, sim, Number(msg?.index)), { delta: true });
    inventoryOp<ForgeMsg>(C2S.forge, (sim, msg) => {
      const parseLines = (raw: unknown) =>
        Array.isArray(raw) ? raw.map(l => (Array.isArray(l) ? [String(l[0]), Number(l[1])] as [string, number] : null)) : [];
      if (Array.isArray(msg?.batch) && msg.batch.length) {
        return forgeItems(this.world, sim, msg.batch.map(o => ({
          item: String(o?.item), series: Number(o?.series), lines: parseLines(o?.lines),
        })), msg?.token === true);
      }
      return forgeItem(this.world, sim, String(msg?.item), Number(msg?.series), parseLines(msg?.lines), msg?.token === true);
    });
    inventoryOp<VanLocMsg>(C2S.vanloc, (sim, msg) => handleVanLoc(this.world, sim, msg));
    this.onMessage(C2S.tremble, (client, msg: TrembleMsg) => {
      const sim = this.simOf(client);
      if (!sim) return;
      const out = handleTremble(this.world, sim, msg);
      if (!out.handled) return;
      this.sendInventory(client, sim);
      this.saveCharacter(sim);
      if (out.result) client.send(S2C.trembleResult, out.result);
    });
    inventoryOp<BagMoveMsg>(C2S.bagMove, (sim, msg) => moveBagItem(sim, Number(msg?.from), Number(msg?.to)), { delta: true });
    const sendStash = (client: Client, sim: Sim) => {
      const user = sim.owner ? db.getUser(sim.owner) : undefined;
      const stash = accountStash(sim);
      if (user && stash) {
        client.send(S2C.stash, { stash, money: user.stashMoney ?? 0, knb: user.stashKnb ?? 0 } satisfies StashMsg);
      }
    };
    this.onMessage(C2S.bagSort, (client, msg: BagSortMsg) => {
      const sim = this.simOf(client);
      if (!sim) return;
      const page = Number(msg?.page);
      if (msg?.target === 'stash') {
        const stash = accountStash(sim);
        if (stash && sortGrid(stash, page, STASH_SIZE)) { if (sim.owner) db.markUserDirty(sim.owner); sendStash(client, sim); }
        return;
      }
      if (sim.a.stallTitle) return;
      if (sim.bag && sortGrid(sim.bag, page, BAG_SIZE)) { this.sendInventory(client, sim); this.saveCharacter(sim); }
    });
    this.onMessage(C2S.bagSplit, (client, msg: BagSplitMsg) => {
      const sim = this.simOf(client);
      if (!sim || sim.dead) return;
      const from = Number(msg?.from);
      const qty = Number(msg?.qty);
      const to = msg?.to !== undefined ? Number(msg.to) : -1;
      if (msg?.target === 'stash') {
        if (!combatRulesAt(this.world.meta, sim.a, this.world.rules).safe) return;
        const stash = accountStash(sim);
        if (stash && splitGridItem(stash, from, qty, STASH_SIZE, to)) { if (sim.owner) db.markUserDirty(sim.owner); sendStash(client, sim); }
        return;
      }
      if (sim.a.stallTitle) return;
      if (sim.bag && splitGridItem(sim.bag, from, qty, BAG_SIZE, to)) { this.sendInventory(client, sim); this.saveCharacter(sim); }
    });
    this.onMessage(C2S.stashMove, (client, msg: StashMoveMsg) => {
      const sim = this.simOf(client);
      const stash = sim ? accountStash(sim) : null;
      if (!sim || !stash) return;
      if (!moveStashItem(stash, Number(msg?.from), Number(msg?.to))) return;
      if (sim.owner) db.markUserDirty(sim.owner);
      sendStash(client, sim);
    });
    this.onMessage(C2S.stashCurrency, (client, msg: StashCurrencyMsg) => {
      const sim = this.simOf(client);
      const user = sim?.owner ? db.getUser(sim.owner) : undefined;
      if (!sim || !user) return;
      const op = msg?.op === 'deposit' ? 'deposit' : msg?.op === 'withdraw' ? 'withdraw' : null;
      const currency = msg?.currency === 'money' ? 'money' : msg?.currency === 'knb' ? 'knb' : null;
      if (!op || !currency) return;
      if (!transferStashCurrency(this.world, sim, user, op, currency, Number(msg?.amount))) return;
      if (sim.owner) db.markUserDirty(sim.owner);
      this.sendInventory(client, sim);
      sendStash(client, sim);
      this.saveCharacter(sim);
    });
    this.onMessage(C2S.bagToStash, (client, msg: BagStashTransferMsg) => {
      const sim = this.simOf(client);
      const stash = sim ? accountStash(sim) : null;
      if (!sim || !sim.bag || !stash || sim.a.stallTitle) return;
      const fromIdx = Number(msg?.from);
      const moving = sim.bag[fromIdx];
      if (!transferBetweenGrids(this.world, sim, sim.bag, BAG_SIZE, stash, STASH_SIZE,
        fromIdx, typeof msg?.to === 'number' ? msg.to : undefined, typeof msg?.page === 'number' ? msg.page : undefined, 'rương chứa đồ')) return;
      if (moving?.stallPrice) delete moving.stallPrice;
      if (sim.owner) db.markUserDirty(sim.owner);
      this.sendInventory(client, sim);
      sendStash(client, sim);
      this.saveCharacter(sim);
    });
    this.onMessage(C2S.stashToBag, (client, msg: BagStashTransferMsg) => {
      const sim = this.simOf(client);
      const stash = sim ? accountStash(sim) : null;
      if (!sim || !sim.bag || !stash) return;
      if (!transferBetweenGrids(this.world, sim, stash, STASH_SIZE, sim.bag, BAG_SIZE,
        Number(msg?.from), typeof msg?.to === 'number' ? msg.to : undefined, typeof msg?.page === 'number' ? msg.page : undefined, 'hành trang')) return;
      if (sim.owner) db.markUserDirty(sim.owner);
      this.sendInventory(client, sim);
      sendStash(client, sim);
      this.saveCharacter(sim);
    });
    inventoryOp<PickupMsg>(C2S.pickup, (sim, msg) => pickup(this.world, sim, String(msg?.id), !!msg?.noWalk), { delta: true });

    // ---- progression: potential points (F3), faction at level 10, skill points, suggestions (world/progress.ts) ----
    progressOp<AddPotentialMsg>(C2S.addPotential, (sim, msg) => addPotential(this.world, sim, msg?.stat as Potential, Number(msg?.n)));
    progressOp<JoinFactionMsg>(C2S.joinFaction, (sim, msg) => joinFaction(this.world, sim, String(msg?.faction)));
    progressOp<RaiseSkillMsg>(C2S.raiseSkill, (sim, msg) => raiseSkill(this.world, sim, Number(msg?.skill)));
    progressOp<ToggleSkillLockMsg>(C2S.toggleSkillLock, (sim, msg) => toggleSkillLock(this.world, sim, Number(msg?.skill)));
    this.onMessage(C2S.tayTuy, (client, msg: TayTuyMsg) => {
      const sim = this.simOf(client);
      if (!sim || !msg) return;
      if (handleTayTuy(this.world, sim, msg) && this.world.sims.has(sim.id)) this.saveCharacter(sim);
    });
    progressOp<SuggestMsg>(C2S.suggest, (sim, msg) => (msg?.kind === 'skills' || msg?.kind === 'potential')
      && applySuggestion(this.world, sim, msg.kind, typeof msg.route === 'string' ? msg.route : undefined));

    // Tổ đội (world/teams.ts): across maps (cấm trong chiến trường Tống Kim).
    this.onMessage(C2S.team, (client, msg: TeamOrderMsg) => {
      const sim = this.simOf(client);
      if (!sim?.charId || typeof msg?.op !== 'string') return;
      if (isTkBattleMap(this.state.mapId)) {
        this.notify(sim, 'Không thể lập hoặc thao tác tổ đội trong chiến trường Tống Kim.');
        return;
      }
      teamOrder(sim.charId, msg.op, typeof msg.name === 'string' ? msg.name.slice(0, 32) : '');
    });
    // Chiến trường Tống Kim (world/tongkim.ts).
    this.onMessage(C2S.tkAction, (client, msg: TkActionMsg) => {
      const sim = this.simOf(client);
      if (!sim?.charId || typeof msg?.op !== 'string') return;
      if (isPldBoatMap(this.state.mapId)) { this.notify(sim, 'Không thể rời thuyền Phong Lăng Độ bằng chức năng Tống Kim.'); return; }
      const res = tongKim.handleAction(this.world, sim, msg);
      if (res.sendInventory) this.sendInventory(client, sim);
      if (res.transfer) {
        if (res.transfer.tkTier) {
          teamOrder(sim.charId, 'leave', '');
          stallClose(sim.charId);
        }
        this.transfer(sim, res.transfer.mapId, res.transfer.x, res.transfer.y, { tkTier: res.transfer.tkTier });
        return;
      }
      if (msg.op === 'devStart' || msg.op === 'devStop' || msg.op === 'devConfig') {
        for (const r of LIVE_ROOMS) r.broadcastTkState();
      } else if (this.state.mapId === TK_SIGNUP_MAP_ID || isTkBattleMap(this.state.mapId)) {
        this.broadcastTkState();
      }
    });
    // 5 Nhiệm vụ & Hoạt động (world/activities.ts).
    this.onMessage(C2S.activityAction, (client, msg: ActivityActionMsg) => {
      const sim = this.simOf(client);
      if (!sim?.charId || typeof msg?.op !== 'string') return;
      const res = activities.handleAction(this.world, sim, msg);
      if (res.invChanged) {
        this.sendInventory(client, sim);
        if (this.world.sims.has(sim.id)) this.saveCharacter(sim);
      }
      client.send(S2C.activityState, activities.snapshotFor(sim, this.world.now));
    });
    // Bày bán trực tiếp trên hành trang (world/stalls.ts).
    this.onMessage(C2S.stallInspect, (client, msg: StallInspectMsg) => {
      const sim = this.simOf(client);
      if (sim?.charId) inspectStall(sim.charId, typeof msg?.charId === 'string' ? msg.charId : '');
    });
    this.onMessage(C2S.stallPrice, (client, msg: StallPriceMsg) => {
      const sim = this.simOf(client);
      if (sim?.charId && typeof msg?.uid === 'string') stallSetPrice(sim.charId, msg.uid, Number(msg?.price), msg?.currency);
    });
    this.onMessage(C2S.stallOpen, (client, msg: StallOpenMsg) => {
      const sim = this.simOf(client);
      if (!sim?.charId) return;
      if (isTkBattleMap(this.state.mapId)) { this.notify(sim, 'Không thể bày bán trong chiến trường Tống Kim.'); return; }
      clearFollow(this.world, sim);
      stallOpen(sim.charId, typeof msg?.title === 'string' ? msg.title : '');
    });
    this.onMessage(C2S.stallClose, client => {
      const sim = this.simOf(client);
      if (sim?.charId) stallClose(sim.charId);
    });
    this.onMessage(C2S.stallBuy, (client, msg: StallBuyMsg) => {
      const sim = this.simOf(client);
      if (sim?.charId && typeof msg?.sellerCharId === 'string' && typeof msg?.uid === 'string') {
        stallBuy(sim.charId, msg.sellerCharId, msg.uid, Number(msg?.price), msg?.currency);
      }
    });
    this.onMessage(C2S.mailList, client => {
      const sim = this.simOf(client);
      if (sim?.charId) client.send(S2C.mailInbox, listMailInbox(sim.charId));
    });
    this.onMessage(C2S.mailSend, (client, msg: MailSendMsg) => {
      const sim = this.simOf(client);
      if (!sim?.charId) return;
      const now = Date.now();
      const prev = this.lastMailSendAt.get(client.sessionId) ?? 0;
      if (now - prev < MAIL_LIMITS.sendCooldownMs) {
        client.send(S2C.mailResult, { ok: false, op: 'send', error: 'Gửi thư quá nhanh, vui lòng chờ giây lát.' } satisfies MailResultMsg);
        return;
      }
      this.lastMailSendAt.set(client.sessionId, now);
      const res = sendMail(sim, msg ?? { toName: '' });
      if (res.error) {
        client.send(S2C.mailResult, { ok: false, op: 'send', error: res.error } satisfies MailResultMsg);
        return;
      }
      this.sendInventory(client, sim);
      this.saveCharacter(sim);
      client.send(S2C.mailResult, { ok: true, op: 'send', id: res.mail?.id } satisfies MailResultMsg);
    });
    this.onMessage(C2S.mailClaim, (client, msg: { id?: string }) => {
      const sim = this.simOf(client);
      if (!sim?.charId) return;
      const mailId = typeof msg?.id === 'string' ? msg.id : '';
      const res = claimMail(sim, mailId);
      if (res.error) {
        client.send(S2C.mailResult, { ok: false, op: 'claim', id: mailId, error: res.error } satisfies MailResultMsg);
        return;
      }
      this.sendInventory(client, sim);
      this.saveCharacter(sim);
      client.send(S2C.mailInbox, listMailInbox(sim.charId));
      client.send(S2C.mailResult, {
        ok: true,
        op: 'claim',
        id: mailId,
        ...(res.partial ? { error: 'Đã nhận một phần; hành trang đã đầy.' } : {}),
      } satisfies MailResultMsg);
    });
    this.onMessage(C2S.mailDelete, (client, msg: { id?: string }) => {
      const sim = this.simOf(client);
      if (!sim?.charId) return;
      const mailId = typeof msg?.id === 'string' ? msg.id : '';
      const res = deleteMail(sim.charId, mailId);
      if (res.error) {
        client.send(S2C.mailResult, { ok: false, op: 'delete', id: mailId, error: res.error } satisfies MailResultMsg);
        return;
      }
      client.send(S2C.mailInbox, listMailInbox(sim.charId));
      client.send(S2C.mailResult, { ok: true, op: 'delete', id: mailId } satisfies MailResultMsg);
    });
    this.onMessage(C2S.cityTax, (client) => {
      const jur = resolveTaxJurisdiction(this.state.mapId) ?? { cityId: TOWN_MAP_ID, taxRate: CITY_TAX_RATE, isVillage: false };
      const rec = db.getCityTreasury(jur.cityId);
      const villages = villagesOfCity(jur.cityId).map(vid => {
        const sub = rec.byMap?.[String(vid)];
        return {
          id: vid,
          name: MAPS[vid]?.name ?? `Thôn ${vid}`,
          taxMoney: sub?.money ?? 0,
          taxKnb: sub?.knb ?? 0,
          txCount: sub?.txCount ?? 0,
        };
      });
      const payload: CityTreasuryMsg = {
        cityId: jur.cityId,
        cityName: MAPS[jur.cityId]?.name ?? `Thành ${jur.cityId}`,
        mapId: this.state.mapId,
        mapName: MAPS[this.state.mapId]?.name ?? `Map ${this.state.mapId}`,
        isVillage: jur.isVillage,
        cityTaxRate: CITY_TAX_RATE,
        villageTaxRate: VILLAGE_TAX_RATE,
        governorCharId: rec.governorCharId,
        governorName: rec.governorName,
        governorGuild: rec.governorGuild,
        taxMoney: rec.taxMoney,
        taxKnb: rec.taxKnb,
        txCount: rec.txCount,
        updatedAt: rec.updatedAt,
        villages,
      };
      client.send(S2C.cityTax, payload);
    });
    // Context menu người chơi / Bảng xếp hạng: Xem thông tin (trang bị), Cừu sát, Theo sau.
    this.onMessage(C2S.inspect, (client, msg: InspectMsg) => {
      const sim = this.simOf(client);
      if (!sim || typeof msg?.targetId !== 'string') return;
      const found = this.findLiveTarget(msg.targetId);
      if (found) {
        const { sim: target } = found;
        if (isHidden(target)) {
          this.notify(sim, 'Không tìm thấy nhân vật để xem thông tin.');
          return;
        }
        const payload: InspectResultMsg = {
          targetId: target.id,
          name: target.a.name,
          faction: target.a.faction,
          series: target.element,
          gender: target.a.gender === 'female' ? 'female' : 'male',
          level: target.a.level,
          camp: target.a.camp || 'new',
          pk: target.a.pk,
          fortune: target.fortune ?? 0,
          ...tongTitleForChar(target.charId),
          equip: target.equip ? { ...target.equip } : {},
        };
        client.send(S2C.inspect, payload);
        return;
      }
      const off = db.getCharacter(msg.targetId);
      if (!off) {
        this.notify(sim, 'Không tìm thấy nhân vật để xem thông tin.');
        return;
      }
      const payload: InspectResultMsg = {
        targetId: off.id,
        name: off.name,
        faction: off.faction,
        series: off.series ?? 'kim',
        gender: off.gender === 'female' ? 'female' : 'male',
        level: off.progress?.level ?? off.level,
        camp: off.faction ? 'neutral' : 'new',
        pk: 0,
        fortune: 0,
        ...tongTitleForChar(off.id),
        equip: restoreEquipment(off.equip),
      };
      client.send(S2C.inspect, payload);
    });
    // Dev: chỉnh sửa trực tiếp tiềm năng / kỹ năng / trang bị của người chơi khác hoặc bot (DEV_TOOLS=1, hỗ trợ xuyên map).
    this.onMessage(C2S.devEditChar, (client, msg: DevEditCharMsg) => {
      if (!devTools()) return;
      const gm = this.simOf(client);
      if (!gm || typeof msg?.op !== 'string' || typeof msg?.targetId !== 'string') return;
      const found = this.findLiveTarget(msg.targetId);
      if (!found) {
        const off = db.getCharacter(msg.targetId);
        this.notify(gm, off ? 'Nhân vật/bot đang offline — chỉ chỉnh sửa được khi đang online.' : 'Không tìm thấy nhân vật mục tiêu để chỉnh sửa.');
        return;
      }
      const { sim: target, room: targetRoom } = found;
      if (target.kind !== 'player' || target.id === gm.id || (gm.charId && target.charId === gm.charId) || !target.progress || !target.stats) {
        this.notify(gm, 'Không tìm thấy nhân vật mục tiêu để chỉnh sửa.');
        return;
      }
      if (msg.op === 'open') {
        this.sendDevEditState(client, target);
        return;
      }
      let changedTarget = false;
      let changedGmBag = false;
      if (msg.op === 'addPotential') {
        changedTarget = addPotential(targetRoom.world, target, msg.stat, Number(msg.n));
      } else if (msg.op === 'raiseSkill') {
        changedTarget = raiseSkill(targetRoom.world, target, Number(msg.skill));
      } else if (msg.op === 'suggest') {
        if (msg.kind === 'skills' || msg.kind === 'potential') {
          changedTarget = applySuggestion(targetRoom.world, target, msg.kind, typeof msg.route === 'string' ? msg.route : undefined);
        }
      } else if (msg.op === 'wash') {
        if (msg.what === 'potential' || msg.what === 'skills') {
          changedTarget = washPoints(targetRoom.world, target, msg.what);
        }
      } else if (msg.op === 'equipFromBag') {
        changedTarget = devEquipFromGmBag(this.world, gm, target, Number(msg.bagIndex), msg.slot);
        changedGmBag = changedTarget;
      } else if (msg.op === 'unequipToBag') {
        changedTarget = devUnequipToGmBag(this.world, gm, target, msg.slot, msg.to, msg.page);
        changedGmBag = changedTarget;
      } else if (msg.op === 'addFortune') {
        if (msg.amount === null) {
          target.fortuneOverride = undefined;
          refreshStats(target);
          changedTarget = true;
        } else {
          const add = Math.floor(Number(msg.amount));
          if (Number.isFinite(add) && add > 0) {
            target.fortuneOverride = Math.max(0, Math.min(TOKEN.fortuneMax, (target.fortune ?? 0) + add));
            refreshStats(target);
            changedTarget = true;
          }
        }
      } else if (msg.op === 'addMoney') {
        const add = Math.floor(Number(msg.amount));
        if (Number.isFinite(add) && add > 0) {
          target.money = Math.min(MAX_MONEY, (target.money ?? 0) + add);
          changedTarget = true;
        }
      } else if (msg.op === 'addKnb') {
        const add = Math.floor(Number(msg.amount));
        if (Number.isFinite(add) && add > 0) {
          target.knb = Math.min(MAX_MONEY, (target.knb ?? 0) + add);
          changedTarget = true;
        }
      } else if (msg.op === 'setLevel') {
        changedTarget = setLevelDirect(targetRoom.world, target, Number(msg.level));
      } else if (msg.op === 'learnHighSkills') {
        changedTarget = learnHighTierSkills(targetRoom.world, target);
      } else if (msg.op === 'replaceGear') {
        changedTarget = devReplaceEquipmentPreset(this.world, gm, target, msg.preset, msg.suite, msg.weaponId);
      }
      if (changedTarget) {
        if (msg.op === 'replaceGear' || msg.op === 'equipFromBag' || msg.op === 'unequipToBag') {
          target.manualGear = true;
        }
        targetRoom.saveCharacter(target);
        targetRoom.syncTargetClient(target);
      }
      if (changedGmBag) {
        this.sendInventory(client, gm);
        this.saveCharacter(gm);
      }
      this.sendDevEditState(client, target);
    });
    this.onMessage(C2S.enmity, (client, msg: EnmityMsg) => {
      const sim = this.simOf(client);
      if (sim) commandEnmity(this.world, sim, typeof msg?.targetId === 'string' ? msg.targetId : '');
    });
    this.onMessage(C2S.follow, (client, msg: FollowMsg) => {
      const sim = this.simOf(client);
      if (sim) commandFollow(this.world, sim, typeof msg?.targetId === 'string' ? msg.targetId : '');
    });
    // Lệnh bài (world/token.ts). Changing sex rebuilds the character on the clients: rejoin the same map.
    this.onMessage(C2S.token, (client, msg: TokenMsg) => {
      const sim = this.simOf(client);
      if (!sim || typeof msg?.op !== 'string') return;
      if (isTkBattleMap(this.state.mapId)) { this.notify(sim, 'Không thể dùng Lệnh bài GM trong chiến trường Tống Kim.'); return; }
      if (msg.op === 'serverEvent') {
        if (!sim.bag?.some(it => it?.def === TOKEN_ITEM_ID)) {
          this.notify(sim, 'Không có Lệnh bài GM trong hành trang.');
          return;
        }
        if (!devTools()) {
          this.notify(sim, 'Chỉ dùng được khi bật DEV_TOOLS.', 'danger');
          return;
        }
        serverEvent.updateConfig(msg.event ?? {});
        return;
      }
      const gender = sim.a.gender;
      const hadToken = !sim.dead && !!sim.progress && !!sim.bag?.some(it => it?.def === TOKEN_ITEM_ID);
      const changed = useToken(
        this.world,
        sim,
        msg.op,
        Number(msg.suite),
        typeof msg.faction === 'string' ? msg.faction : undefined,
        msg.fortune === null ? null : (typeof msg.fortune === 'number' ? msg.fortune : undefined),
        msg.boss && typeof msg.boss === 'object' ? msg.boss : undefined,
      );
      if (hadToken && isRankingDisqualifyingTokenOp(msg.op)) this.excludeForDevBuff(sim);
      if (changed) this.sendInventory(client, sim);
      if (msg.op === 'tkAccum' && sim.charId) {
        client.send(S2C.tkState, tongKim.snapshotFor(sim.charId));
      }
      this.saveCharacter(sim);
      if (sim.a.gender !== gender) this.transfer(sim, this.state.mapId, sim.a.x, sim.a.y);
    });
    // Dev (DEV_TOOLS): levels, to try factions / skill points quickly; money.
    this.onMessage(C2S.devLevel, (client, msg: DevLevelMsg) => {
      if (!devTools()) return;
      const sim = this.simOf(client);
      if (!sim?.progress) return;
      for (let i = 0; i < Math.min(50, Math.max(1, Math.floor(Number(msg?.levels) || 1))); i++) {
        const p = sim.progress.prog;
        gainExp(this.world, sim, expToNext(p.level) - p.exp);
      }
      this.excludeForDevBuff(sim);
      this.saveCharacter(sim);
    });
    inventoryOp<DevMoneyMsg>(C2S.devMoney, (sim, msg) => {
      if (!devTools() || !addMoney(sim, Math.min(10_000_000, Number(msg?.amount)))) return false;
      this.excludeForDevBuff(sim);
      return true;
    });
    this.onMessage(C2S.devSpeed, (client, msg: DevSpeedMsg) => {
      if (!devTools()) return;
      const sim = this.simOf(client);
      if (!sim) return;
      if (msg?.reset) {
        sim.devRunPercent = undefined;
        sim.devAttackPercent = undefined;
        setActiveSpeedConfig(DEFAULT_SPEED);
      } else {
        if (msg?.config) {
          try {
            setActiveSpeedConfig(msg.config);
          } catch (e) {
            this.notify(sim, `Lỗi cấu hình tốc độ: ${e instanceof Error ? e.message : String(e)}`);
            return;
          }
        }
        if (msg?.runPercent !== undefined) {
          sim.devRunPercent = msg.runPercent === null ? undefined : Number(msg.runPercent);
        }
        if (msg?.attackPercent !== undefined) {
          sim.devAttackPercent = msg.attackPercent === null ? undefined : Number(msg.attackPercent);
        }
        if (typeof msg?.mounted === 'boolean') {
          sim.a.mounted = msg.mounted;
        }
      }
      refreshMoveScale(this.world, sim);
      sim.a.moveScale = sim.moveScale ?? 1;
      this.notify(sim, msg?.reset ? 'Đã khôi phục tốc độ gốc.' : 'Đã áp dụng tốc độ thử nghiệm.');
    });

    // ---- map travel (Xa phu / "Bản đồ" button) ----
    this.onMessage(C2S.teleport, (client, msg: TeleportMsg) => {
      const sim = this.simOf(client);
      const mapId = Number(msg?.mapId);
      const tkCamp: TkCamp | undefined = msg?.tkCamp === 'tong' || msg?.tkCamp === 'kim' ? msg.tkCamp : undefined;
      const switchTkSignupCamp = mapId === TK_SIGNUP_MAP_ID && this.state.mapId === TK_SIGNUP_MAP_ID && !!tkCamp;
      if (!sim || (mapId === this.state.mapId && !switchTkSignupCamp)) return;
      if (isPldBoatMap(this.state.mapId)) { this.notify(sim, 'Đang ở trên thuyền Phong Lăng Độ, không thể chuyển bản đồ! Chỉ có thể xuống thuyền trong thời gian đếm ngược trước khi khởi hành.'); return; }
      if (isPldBoatMap(mapId)) { this.notify(sim, 'Hãy đến bến Phong Lăng Độ (336) gặp Thuyền phu để lên thuyền.'); return; }
      if (isTkBattleMap(this.state.mapId)) { this.notify(sim, 'Hãy dùng nút Rời chiến trường để về Điểm báo danh.'); return; }
      if (isTkBattleMap(mapId)) { this.notify(sim, 'Hãy đến Điểm báo danh Tống Kim (323) và báo danh qua Mộ Binh Quan.'); return; }
      if (isTayTuyMap(this.state.mapId)) { this.notify(sim, 'Hãy gặp Tẩy Tủy Đại Sư trên đảo để rời khỏi Đảo Tẩy Tủy.'); return; }
      if (isTayTuyMap(mapId)) { this.notify(sim, 'Hãy gặp Xa phu tại thất đại thành thị và chọn Đi Tẩy Tủy Đảo.'); return; }
      if (!mapAvailable(mapId, true)) { this.notify(sim, 'Map đã tắt hoặc không còn tồn tại.'); return; }
      if (sim.dead) { this.notify(sim, 'Đang trọng thương, không thể đi xa.'); return; }
      // Map art + grid are generated per machine (npm run gen:maps); refuse maps that are not there yet.
      let destGrid;
      try { destGrid = getGrid(mapId); } catch { this.notify(sim, `Bản đồ ${MAPS[mapId].name} chưa được tạo trên máy chủ.`); return; }
      const entry = MAPS[mapId].raw.entry;
      if (mapId === TK_SIGNUP_MAP_ID) {
        const targetEntry = tkCamp ? TK_SIGNUP_ENTRY[tkCamp] : entry;
        const p = scatterTkPoint(targetEntry, 60, 240);
        const [sx, sy] = nearestWalkable(destGrid, p.x, p.y);
        this.transfer(sim, mapId, sx, sy);
        return;
      }
      this.transfer(
        sim,
        mapId,
        entry.x,
        entry.y,
        isPldTeamClusterTransition(this.state.mapId, mapId) ? { keepTeam: true } : undefined,
      );
    });

    // Auto-play: the bãi luyện công of the character's level (shared maps/training.ts, monster levels of the spawn files).
    this.onMessage(C2S.train, (client, msg: TrainMsg) => {
      const sim = this.simOf(client);
      if (!sim || sim.dead || !sim.progress) return;
      if (isPldBoatMap(this.state.mapId)) {
        if (!msg?.quiet) this.notify(sim, 'Không thể chuyển bản đồ khi đang ở trên thuyền Phong Lăng Độ.');
        return;
      }
      if (isTkBattleMap(this.state.mapId)) {
        if (!msg?.quiet) this.notify(sim, 'Không thể tự đổi bãi luyện công trong chiến trường Tống Kim.');
        return;
      }
      const list = trainingList();
      if (msg?.scavenge) {
        const excludeMaps = Array.isArray(msg.excludeMaps)
          ? msg.excludeMaps.filter(n => typeof n === 'number' && Number.isInteger(n)).slice(0, 20)
          : undefined;
        const res = resolveScavengeTarget(sim, this.state.mapId, list, undefined, excludeMaps);
        if (res.alreadyThere) {
          if (!msg?.quiet) this.notify(sim, res.message);
          return;
        }
        if (!res.targetMapId) {
          this.notify(sim, res.message);
          return;
        }
        if (!msg?.quiet) this.notify(sim, res.message);
        const entry = MAPS[res.targetMapId].raw.entry;
        this.transfer(sim, res.targetMapId, entry.x, entry.y);
        return;
      }
      if (msg?.returnPrevious) {
        const char = sim.charId ? db.getCharacter(sim.charId) : undefined;
        if (!char) return;
        const saved = resolveSavedTrainingReturn(char, this.state.mapId);
        if (saved.error) { this.notify(sim, saved.error); return; }
        if (saved.point) {
          if (shouldBypassSavedTrainingReturn(char, saved.point.mapId, sim.progress.prog.level, list)) {
            db.updateCharacter(char.id, { trainingReturn: undefined });
          } else {
            const { mapId, x, y } = saved.point;
            this.notify(sim, saved.adjusted ? 'Vị trí cũ bị chặn: trở lại điểm đứng hợp lệ gần nhất.' : `Trở lại bãi luyện công: ${MAPS[mapId].name}.`);
            this.transfer(sim, mapId, x, y, { keepTeam: true }); return;
          }
        }
        // Existing bots in town may predate departure memory. Bootstrap within their configured maps.
        if (char.bot && char.bot.setup.map.mode !== 'village' && !char.bot.setup.map.maps.some(id => MAPS[id] && !MAPS[id].safe && mapAvailable(id, true))) { this.notify(sim, 'Không tìm thấy bãi luyện công hợp lệ trong thiết lập bot.'); return; }
        if (!char.bot && !char.auto?.settings.autoMap) { this.notify(sim, 'Chưa có điểm quay lại. Hãy đến bãi luyện công trước.'); return; }
      }
      const res = resolveTrainingTarget(sim, this.state.mapId, list);
      if (res.alreadyThere) {
        if (combatRulesAt(this.world.meta, sim.a, this.world.rules).safe && !this.world.meta.safe) {
          const outSlots = this.world.slots.filter(s => !combatRulesAt(this.world.meta, s, this.world.rules).safe);
          const clusters: typeof outSlots = [];
          for (const s of outSlots) {
            if (!clusters.some(c => isoDistance(c.x, c.y, s.x, s.y) < 800)) clusters.push(s);
          }
          if (clusters.length) {
            const pick = clusters[Math.floor(Math.random() * clusters.length)];
            commandMove(this.world, sim, pick.x, pick.y);
          } else {
            const [tx, ty] = nearestWalkable(this.world.grid, this.world.meta.raw.entry.x + 850, this.world.meta.raw.entry.y);
            commandMove(this.world, sim, tx, ty);
          }
          return;
        }
        if (!msg?.quiet) this.notify(sim, res.message);
        return;
      }
      if (!res.targetMapId) {
        this.notify(sim, res.message);
        return;
      }
      this.notify(sim, res.message);
      const isBot = !!(sim.charId && db.getCharacter(sim.charId)?.bot);
      const dest = isBot ? pickBotTrainingSpawn(res.targetMapId) : MAPS[res.targetMapId].raw.entry;
      this.transfer(sim, res.targetMapId, dest.x, dest.y);
    });

    this.onMessage(C2S.respawn, client => {
      const sim = this.simOf(client);
      if (!sim?.dead) return;
      if (isTkBattleMap(this.state.mapId)) {
        const left = sim.tkRespawnAt ? Math.max(1, Math.ceil((sim.tkRespawnAt - this.world.now) / 1000)) : 5;
        this.notify(sim, `Trong Tống Kim sẽ tự động hồi sinh tại Hậu doanh sau ${left} giây.`);
        return;
      }
      const town = MAPS[TOWN_MAP_ID].raw.entry;
      if (isPldTeamClusterMap(this.state.mapId) && sim.charId) {
        db.updateCharacter(sim.charId, { trainingReturn: undefined });
      }
      if (this.state.mapId === TOWN_MAP_ID) revive(this.world, sim, town.x, town.y);
      else this.transfer(sim, TOWN_MAP_ID, town.x, town.y);
    });

    this.setSimulationInterval(dt => this.tick(dt), TICK_MS);
    this.setPatchRate(TICK_MS);
  }

  onAuth(_client: Client, options: JoinOptions): AuthData {
    const username = verifyToken(options?.token);
    if (!username) throw new ServerError(401, 'Phiên đăng nhập không hợp lệ');
    const char = db.getCharacter(String(options.charId));
    if (!char || char.owner !== username) throw new ServerError(403, 'Không tìm thấy nhân vật');
    if (!mapAvailable(this.state.mapId, true) || this.world.meta.customBuild !== MAPS[this.state.mapId]?.customBuild) throw new ServerError(403, 'Map đã tắt hoặc được thay bằng bản mới.');
    evictCharacterSession(char.id, 'Nhân vật đã được đăng nhập ở nơi khác.');
    resolveCharacterMap(char);
    if (char.mapId !== this.state.mapId) throw new ServerError(409, 'Nhân vật không ở bản đồ này');
    return { username, charId: char.id };
  }

  private updatePlayerCount(): void {
    let players = 0;
    for (const sim of this.world.sims.values()) {
      if (sim.kind === 'player') players++;
    }
    if (this.state.playerCount !== players) this.state.playerCount = players;
  }

  onJoin(client: Client, options: JoinOptions, auth: AuthData): void {
    const char = db.getCharacter(auth.charId)!;
    online.set(char.id, { roomId: this.roomId, room: this, sessionId: client.sessionId, owner: char.owner });
    if (options?.noFx === true) this.noFxSessions.add(client.sessionId);
    try {
    const sim = addPlayer(this.world, client.sessionId, char);
    sim.a.stealth = tongKim.isDevStealth(char.id);
    sim.a.tkTopAura = tongKim.getTopAura(char.id, Date.now());
    // Bot made / reset by the dev API (dev/botAdmin.ts): its template is applied on its first entry.
    if (char.bot?.pending) {
      applyBotSetup(this.world, sim, char.bot.setup, char.bot.level, char.bot.faction);
      char.bot.pending = false;
      this.saveCharacter(sim);
    }
    client.view = new StateView();
    this.aoi.attachClient(client.sessionId, client.view, sim, this.world);
    this.updatePlayerCount();
    marketOnline(sim, () => { this.sendInventory(client, sim); this.saveCharacter(sim); });
    mailOnline(char.id, (inbox, fromName) => {
      client.send(S2C.mailInbox, inbox);
      if (fromName) this.notify(sim, `Bạn có thư mới từ ${fromName}.`);
    });
    client.send(S2C.mailInbox, listMailInbox(char.id));
    if (char.bot) {
      if (configureBotBuffs(this.world, sim, normalizeBotTemplate(char.bot.setup))) this.saveCharacter(sim);
      const auto = char.auto ?? { enabled: false, settings: { ...DEFAULT_AUTO }, revision: 0 };
      const settings = { ...normalizeAuto(auto.settings), autoBuff: normalizeBotTemplate(char.bot.setup).autoBuff };
      const singleSkill = isBotSingleSkillOff(sim, char.owner);
      if (singleSkill) settings.autoRotate = false;
      const changed = singleSkill && auto.settings?.autoRotate !== false;
      char.auto = { ...auto, settings, revision: changed ? Date.now() : auto.revision };
      if (changed) db.updateCharacter(char.id, { auto: char.auto });
    }
    client.send(S2C.autoConfig, char.auto ?? { enabled: false, settings: { ...DEFAULT_AUTO }, revision: 0 });
    this.sendInventory(client, sim);
    const user = db.getUser(char.owner);
    const userStash = accountStash(sim);
    if (user && userStash) {
      client.send(S2C.stash, { stash: userStash, money: user.stashMoney ?? 0, knb: user.stashKnb ?? 0 } satisfies StashMsg);
    }
    this.sendSkills(client, sim);
    if (char.trainingReturn && !mapAvailable(char.trainingReturn.mapId)) {
      db.updateCharacter(char.id, { trainingReturn: undefined });
    }
    tongOnline(char.id, {
      sim,
      mapId: this.state.mapId,
      send: (type, msg) => client.send(type, msg),
      notify: text => this.notify(sim, text),
      syncInventory: () => this.sendInventory(client, sim),
      syncStats: () => this.sendStats(client, sim),
      saveChar: () => this.saveCharacter(sim),
    });
    this.sendStats(client, sim);
    if (!char.equip) this.saveCharacter(sim); // persist the starter outfit
    chatOnline(char.owner);
    client.send(S2C.online, { n: onlineCount() } satisfies OnlineMsg); // gửi ngay khi vào map; sau đó đồng bộ định kỳ mỗi 60s
    client.send(S2C.chat, chatHistoryFor(char.owner));
    teamOnline(char.id, {
      sim, mapId: this.state.mapId, send: (type, msg) => client.send(type, msg), notify: text => this.notify(sim, text),
    });
    stallOnline(char.id, {
      sim, actorId: client.sessionId, mapId: this.state.mapId,
      send: (type, msg) => client.send(type, msg),
      notify: text => this.notify(sim, text),
      syncAndSave: () => { this.sendInventory(client, sim); this.saveCharacter(sim); },
      stopMove: () => { sim.path = []; sim.queuedMove = undefined; sim.pending = null; sim.a.attackTarget = ''; },
      npcPositions: () => {
        const entry = MAPS[this.state.mapId]?.raw.entry;
        const list = TOWN_NPCS[this.state.mapId];
        if (!entry || !list) return [];
        return list.map(n => ({ x: entry.x + n.dx, y: entry.y + n.dy }));
      },
    });
    if (isTkBattleMap(this.state.mapId)) {
      if (!tongKim.onEnterBattleMap(this.world, sim)) return;
    }
    if (this.state.mapId === TK_SIGNUP_MAP_ID || isTkBattleMap(this.state.mapId)) {
      client.send(S2C.tkState, tongKim.snapshotFor(char.id, Date.now(), this.tkTier));
    }
    activities.registerClient(char.id, msg => client.send(S2C.activityState, msg));
    client.send(S2C.activityState, activities.snapshotFor(sim, this.world.now));
    client.send(S2C.serverEvent, serverEvent.snapshot());
    } catch (err) {
      this.cleanupPlayer(client.sessionId, char.id, client.view);
      throw err;
    }
  }

  private sendInventory(client: Client, sim: Sim, withSkills = false): void {
    client.send(S2C.inventory, { ...(sim.pickedUp ? { pickedUp: sim.pickedUp } : {}), bag: sim.bag ?? [], equip: sim.equip ?? {}, money: sim.money ?? 0, knb: sim.knb ?? 0 } satisfies InventoryMsg);
    sim.pickedUp = undefined;
    if (withSkills) this.sendSkills(client, sim); // worn pieces change skill levels (allskill_v)
  }

  private sendInventoryDelta(client: Client, sim: Sim, delta: InventoryDeltaMsg): void {
    const payload = sim.pickedUp ? { ...delta, pickedUp: sim.pickedUp } : delta;
    sim.pickedUp = undefined;
    if (!payload.slots?.length && payload.money === undefined && payload.knb === undefined && !payload.pickedUp) return;
    client.send(S2C.inventoryDelta, payload satisfies InventoryDeltaMsg);
  }

  private sendSkills(client: Client, sim: Sim): void {
    client.send(S2C.skills, {
      levels: Object.fromEntries(sim.skills), exp: Object.fromEntries(sim.progress?.skillExp ?? []),
      bonus: Object.fromEntries(sim.skillBonus ?? []),
      locked: [...(sim.lockedSkills ?? [])],
    } satisfies SkillsMsg);
  }

  private sendStats(client: Client, sim: Sim): void {
    if (!sim.progress || !sim.stats) return;
    client.send(S2C.stats, {
      series: sim.progress.series, faction: sim.a.faction, progress: sim.progress.prog, expNext: expNext(sim), stats: sim.stats,
      fortune: sim.fortune ?? 0,
      combat: sim.combat,
      trainingReturn: sim.charId ? db.getCharacter(sim.charId)?.trainingReturn : undefined,
      expBuff: sim.expBuff && sim.expBuff.until > Date.now()
        ? { ...sim.expBuff, mul: getExpElixirMultiplier(sim.expBuff.tier) }
        : undefined,
      luckBuffs: pruneLuckBuffs(sim.luckBuffs, Date.now()),
      devTools: devTools() || undefined,
      manualGear: sim.manualGear || undefined,
      tayTuyFreeUsed: !!sim.tayTuyFreeUsed,
      tayTuyMode: sim.tayTuyMode ?? null,
      ...tongTitleForChar(sim.charId),
    } satisfies StatsMsg);
  }

  private findLiveTarget(targetId: string): { sim: Sim; room: MapRoom } | null {
    const direct = this.world.sims.get(targetId);
    if (direct?.kind === 'player') return { sim: direct, room: this };
    for (const room of LIVE_ROOMS.values()) {
      for (const s of room.world.sims.values()) {
        if (s.kind === 'player' && (s.id === targetId || s.charId === targetId)) {
          return { sim: s, room };
        }
      }
    }
    return null;
  }

  private syncTargetClient(target: Sim): void {
    const targetClient = this.clientOf(target);
    if (!targetClient) return;
    this.sendInventory(targetClient, target, true);
    this.sendStats(targetClient, target);
  }

  private sendDevEditState(client: Client, target: Sim): void {
    if (!target.progress || !target.stats) return;
    const payload: DevEditCharStateMsg = {
      targetId: target.charId ?? target.id,
      name: target.a.name,
      faction: target.a.faction,
      series: target.progress.series,
      gender: target.a.gender === 'female' ? 'female' : 'male',
      level: target.progress.prog.level,
      camp: target.a.camp || 'new',
      fortune: target.fortune ?? 0,
      money: target.money ?? 0,
      knb: target.knb ?? 0,
      progress: target.progress.prog,
      stats: target.stats,
      equip: target.equip ? { ...target.equip } : {},
      skills: Object.fromEntries(target.skills),
      skillBonus: Object.fromEntries(target.skillBonus ?? []),
    };
    client.send(S2C.devEditChar, payload);
  }

  private clientOf(sim: Sim): Client | undefined {
    return this.clients.find(c => c.sessionId === sim.sessionId);
  }

  liveSims(): IterableIterator<Sim> {
    return this.world.sims.values();
  }

  private cleanupPlayer(sessionId: string, charId?: string, view?: StateView): void {
    const sim = this.world.sims.get(sessionId);
    const resolvedCharId = sim?.charId ?? charId;
    try {
      this.aoi.detachClient(sessionId, view);
      this.lastMarkerNonEmpty.delete(sessionId);
      this.noFxSessions.delete(sessionId);
      if (!sim) return;
      const mapId = this.state.mapId;
      if (isTkBattleMap(mapId)) tongKim.onLeaveBattleMap(sim, this.tkTier);
      marketOffline(sim);
      this.lastMailSendAt.delete(sessionId);
      if (sim.charId) {
        mailOffline(sim.charId);
        stallOffline(sim.charId, sim, false);
        activities.unregisterClient(sim.charId);
      }
      this.dirtySims.delete(sim.id);
      this.saveCharacter(sim);
      if (isPldBoatMap(mapId) && sim.charId) {
        activities.onLeavePldBoat(sim.charId);
        const dock = MAPS[PLD_DOCK_MAP_ID]?.raw.entry;
        if (dock) db.updateCharacter(sim.charId, { mapId: PLD_DOCK_MAP_ID, x: dock.x, y: dock.y });
      }
      if (isVuotAiMap(mapId) && sim.charId) {
        activities.onLeaveVuotAi(sim.charId, this.world);
      }
      this.world.removeSim(sessionId);
      if (resolvedCharId) {
        teamOffline(resolvedCharId, sim, true);
        tongOffline(resolvedCharId, sim);
      }
      const owner = resolvedCharId ? db.getCharacter(resolvedCharId)?.owner : undefined;
      if (owner) chatOffline(owner);
    } catch (err) {
      console.error('[MapRoom cleanup]', err);
    } finally {
      if (this.world.sims.has(sessionId)) {
        this.world.sims.delete(sessionId);
        this.world.players.delete(sessionId);
        this.world.actors.delete(sessionId);
      }
      this.updatePlayerCount();
      clearOnlineSession(resolvedCharId, this.roomId, sessionId);
    }
  }

  kickSession(sessionId: string, charId: string, reason: string): void {
    console.warn(`[MapRoom:kick] map=${this.state.mapId} session=${sessionId} charId=${charId} reason=${reason}`);
    const client = this.clients?.find(c => c.sessionId === sessionId);
    if (client) {
      try { client.send(S2C.notice, { text: reason } satisfies NoticeMsg); } catch { /* ignore */ }
    }
    this.cleanupPlayer(sessionId, charId, client?.view);
    if (client) {
      try { client.leave(KICK_DUPLICATE_CODE, reason); } catch { /* ignore */ }
    }
  }

  onLeave(client: Client, code?: number): void {
    const authCharId = (client.auth as AuthData | undefined)?.charId;
    if (code !== undefined && code !== 4000 && code !== 1000) {
      const sim = this.world.sims.get(client.sessionId);
      const charId = sim?.charId ?? authCharId;
      const char = charId ? db.getCharacter(charId) : undefined;
      const name = sim?.a.name ?? char?.name ?? charId ?? client.sessionId;
      const numMsg = (client as { _numMessagesLastSecond?: number })._numMessagesLastSecond;
      console.warn(
        `[MapRoom:leave] map=${this.state.mapId} session=${client.sessionId} char=${name}${char?.bot ? ' (bot)' : ''} code=${code} msgsLastSec=${numMsg ?? '?'}/${this.maxMessagesPerSecond}`,
      );
    }
    this.cleanupPlayer(client.sessionId, authCharId, client.view);
  }

  onDispose(): void {
    for (const sim of [...this.world.sims.values()]) {
      if (sim.kind === 'player' || sim.charId) {
        this.cleanupPlayer(sim.id, sim.charId);
      }
    }
    for (const [charId, sess] of [...online.entries()]) {
      if (sess.roomId === this.roomId) online.delete(charId);
    }
    this.closeChat?.();
    if (LIVE_WORLDS.get(this.state.mapId) === this.world) LIVE_WORLDS.delete(this.state.mapId);
    ALL_LIVE_WORLDS.delete(this.world);
    LIVE_ROOMS.delete(this);
  }

  private tkBroadcastTimer = 0;
  private broadcastTkState(): void {
    if (this.state.mapId !== TK_SIGNUP_MAP_ID && !isTkBattleMap(this.state.mapId)) return;
    const now = Date.now();
    for (const client of this.clients) {
      const sim = this.world.sims.get(client.sessionId);
      if (sim?.kind === 'player' && sim.charId) {
        client.send(S2C.tkState, tongKim.snapshotFor(sim.charId, now, this.tkTier));
      }
    }
  }

  private unavailable = false;
  private tick(dt: number): void {
    refreshMapRegistry();
    if (!mapAvailable(this.state.mapId) || this.world.meta.customBuild !== MAPS[this.state.mapId]?.customBuild) {
      if (!this.unavailable) { this.unavailable = true; void this.lock(); }
      const entry = MAPS[TOWN_MAP_ID].raw.entry;
      for (const sim of this.world.sims.values()) if (sim.kind === 'player') {
        if (sim.charId) {
          const ch = db.getCharacter(sim.charId);
          if (ch?.trainingReturn && (ch.trainingReturn.mapId === this.state.mapId || !mapAvailable(ch.trainingReturn.mapId))) {
            db.updateCharacter(sim.charId, { trainingReturn: undefined });
          }
        }
        this.notify(sim, 'Map đã tắt hoặc không còn tồn tại. Đang chuyển về Biện Kinh.');
        this.transfer(sim, TOWN_MAP_ID, entry.x, entry.y);
      }
      return;
    }
    const t0 = performance.now();
    this.world.update(dt);
    this.updatePlayerCount();
    this.aoi.syncAll(this.clients, this.world, true, this.aoiBucket, AOI_STAGGER_BUCKETS);
    this.aoiBucket = (this.aoiBucket + 1) % AOI_STAGGER_BUCKETS;
    const events = this.world.takeEvents();
    if (events.length) {
      for (const client of this.clients) {
        if (this.noFxSessions.has(client.sessionId)) continue;
        const sim = this.world.sims.get(client.sessionId);
        if (!sim) continue;
        const filtered = filterFxForClient(events, sim, this.aoi.visibleActorsOf(client.sessionId));
        if (filtered.length) client.send(S2C.fx, filtered);
      }
    }
    this.markerTimer += dt;
    if (this.markerTimer >= 1500) {
      this.markerTimer = 0;
      const bossMarkers: { id: string; x: number; y: number; kind: 'boss'; name: string }[] = [];
      const teamMembers = new Map<string, Sim[]>();
      for (const other of this.world.sims.values()) {
        if (other.a.hp <= 0) continue;
        if (other.kind === 'monster' && other.a.boss >= 2) {
          bossMarkers.push({ id: other.id, x: other.a.x, y: other.a.y, kind: 'boss', name: other.a.name });
        } else if (other.kind === 'player' && other.a.team) {
          let list = teamMembers.get(other.a.team);
          if (!list) { list = []; teamMembers.set(other.a.team, list); }
          list.push(other);
        }
      }
      for (const client of this.clients) {
        const sim = this.world.sims.get(client.sessionId);
        if (!sim) continue;
        const teamList = sim.a.team ? teamMembers.get(sim.a.team) : undefined;
        let markers = bossMarkers;
        if (teamList && teamList.length > 1) {
          const combined: import('@vltk/shared').MapMarker[] = bossMarkers.slice();
          for (let i = 0; i < teamList.length; i++) {
            const m = teamList[i];
            if (m.id !== sim.id) combined.push({ id: m.id, x: m.a.x, y: m.a.y, kind: 'team', name: m.a.name });
          }
          markers = combined as typeof bossMarkers;
        }
        if (markers.length > 0) {
          this.lastMarkerNonEmpty.add(client.sessionId);
          client.send(S2C.mapMarkers, markers);
        } else if (this.lastMarkerNonEmpty.has(client.sessionId)) {
          this.lastMarkerNonEmpty.delete(client.sessionId);
          client.send(S2C.mapMarkers, markers);
        }
      }
    }
    if (PERF) this.recordPerf(performance.now() - t0, events.length);
    if (this.state.mapId === TK_SIGNUP_MAP_ID || isTkBattleMap(this.state.mapId)) {
      this.tkBroadcastTimer += dt;
      if (this.tkBroadcastTimer >= 1000) {
        this.tkBroadcastTimer = 0;
        this.broadcastTkState();
      }
    }
    this.dirtySaveTimer += dt;
    if (this.dirtySaveTimer >= 1_000) {
      this.dirtySaveTimer = 0;
      if (this.dirtySims.size > 0) {
        let saved = 0;
        for (const id of this.dirtySims) {
          this.dirtySims.delete(id);
          const sim = this.world.sims.get(id);
          if (sim && sim.kind === 'player') {
            this.saveCharacter(sim);
            if (++saved >= 8) break;
          }
        }
      }
    }
    this.saveTimer += dt;
    if (this.saveTimer >= 30_000) {
      this.saveTimer = 0;
      for (const sim of this.world.sims.values()) {
        if (sim.kind === 'player') this.dirtySims.add(sim.id);
      }
    }
  }

  // ---- PERF=1: log simulation cost every 10 s (for load tests with src/dev/bots.ts) ----
  private perf = { ticks: [] as number[], events: 0, since: Date.now() };

  private recordPerf(ms: number, events: number): void {
    const p = this.perf;
    p.ticks.push(ms);
    p.events += events;
    if (Date.now() - p.since < 10_000) return;
    const sorted = [...p.ticks].sort((a, b) => a - b);
    const pct = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))].toFixed(2);
    let players = 0, monsters = 0;
    for (const s of this.world.sims.values()) s.kind === 'player' ? players++ : monsters++;
    const secs = (Date.now() - p.since) / 1000;
    console.log(`[perf map ${this.state.mapId}] players=${players} monsters=${monsters} ` +
      `tick p50=${pct(0.5)}ms p99=${pct(0.99)}ms max=${sorted[sorted.length - 1].toFixed(2)}ms ` +
      `fxEvents/s=${Math.round(p.events / secs)}`);
    this.perf = { ticks: [], events: 0, since: Date.now() };
  }

  private simOf(client: Client): Sim | undefined {
    const sim = this.world.sims.get(client.sessionId);
    return sim?.kind === 'player' ? sim : undefined;
  }

  private saveCharacter(sim: Sim, at = { mapId: this.state.mapId, x: sim.a.x, y: sim.a.y }): void {
    if (!mapAvailable(at.mapId)) at = { mapId: TOWN_MAP_ID, ...MAPS[TOWN_MAP_ID].raw.entry };
    if (sim.charId) {
      db.updateCharacter(sim.charId, {
        ...at, gender: sim.a.gender as never, horse: sim.a.horse || null, mounted: sim.a.mounted, bag: sim.bag?.slice(),
        bagSpill: sim.bagSpill?.length ? sim.bagSpill.slice() : undefined, equip: { ...sim.equip },
        skills: Object.fromEntries(sim.skills),
        lockedSkills: sim.lockedSkills?.size ? [...sim.lockedSkills] : undefined,
        money: sim.money ?? 0, knb: sim.knb ?? 0,
        expBuff: sim.expBuff && sim.expBuff.until > Date.now() ? sim.expBuff : undefined,
        luckBuffs: pruneLuckBuffs(sim.luckBuffs, Date.now()),
        fortuneOverride: sim.fortuneOverride,
        manualGear: sim.manualGear || undefined,
        tayTuyFreeUsed: !!sim.tayTuyFreeUsed,
        tayTuyMode: sim.tayTuyMode ?? null,
        tayTuyReturnMap: sim.tayTuyReturnMap,
        ...(sim.progress ? {
          faction: sim.a.faction, graduated: !!sim.graduated, series: sim.progress.series, level: sim.progress.prog.level, progress: sim.progress.prog,
          progressVersion: PROGRESS_VERSION, skillExp: Object.fromEntries(sim.progress.skillExp),
        } : {}),
      });
    }
  }

  /** Move a player to another map: persist the destination, drop them here, tell the client to rejoin. */
  private transfer(sim: Sim, mapId: number, x: number, y: number, opts?: { keepTeam?: boolean; tkTier?: TkTier }): void {
    if (!this.world.sims.has(sim.id)) return;
    if (!mapAvailable(mapId, true)) { this.notify(sim, 'Map đích đã tắt hoặc không còn tồn tại.'); return; }
    rememberTrainingReturn(sim, this.state.mapId, mapId);
    const client = this.clients.find(c => c.sessionId === sim.sessionId);
    if (isTkBattleMap(this.state.mapId) && (mapId !== this.state.mapId || opts?.tkTier !== this.tkTier)) tongKim.onLeaveBattleMap(sim, this.tkTier);
    this.dirtySims.delete(sim.id);
    this.saveCharacter(sim, { mapId, x, y });
    marketOffline(sim);
    stallOffline(sim.charId!, sim, true);
    this.world.removeSim(sim.id);
    if (isVuotAiMap(this.state.mapId) && mapId !== this.state.mapId && sim.charId) {
      activities.onLeaveVuotAi(sim.charId, this.world, Date.now(), true);
    }
    if (client) {
      this.aoi.detachClient(client.sessionId, client.view);
      this.lastMarkerNonEmpty.delete(client.sessionId);
    }
    this.updatePlayerCount();
    const keepTeam = !!opts?.keepTeam;
    teamOffline(sim.charId!, sim, !keepTeam, 'đã chuyển bản đồ');
    tongOffline(sim.charId!, sim);
    const owner = db.getCharacter(sim.charId!)?.owner;
    if (owner) chatOffline(owner);
    clearOnlineSession(sim.charId, this.roomId, sim.sessionId);
    client?.send(S2C.transfer, { mapId, ...(opts?.tkTier ? { tkTier: opts.tkTier } : {}) } satisfies TransferMsg);
  }

  private excludeForDevBuff(sim: Sim): void {
    if (sim.charId && markCharacterExcludedFromRankings(sim.charId)) {
      this.notify(sim, 'Đã dùng chức năng hỗ trợ (Dev/Lệnh bài) — nhân vật sẽ không được tính vào Bảng xếp hạng.');
    }
  }

  private notify(sim: Sim, text: string, tone?: import('@vltk/shared').NoticeTone, banner?: boolean): void {
    const msg: NoticeMsg = { text };
    if (tone) msg.tone = tone;
    if (banner) msg.banner = true;
    this.clients.find(c => c.sessionId === sim.sessionId)?.send(S2C.notice, msg);
  }
}

function isBotSingleSkillOff(sim: Sim, botName: string): boolean {
  const skills: Record<number, number> = Object.fromEntries(sim.skills);
  const weaponType = weaponTypeOf(itemDef(sim.equip?.weapon));
  const level = sim.progress?.prog.level ?? sim.a.level ?? 1;
  const prof = resolveBotFactionProfile({ faction: sim.a.faction, level, botName, levels: skills, weaponType });
  if (prof && !prof.autoRotate) return true;
  if (sim.a.faction === 'tianren' && (!prof || prof.mainSkills.length === 0)) {
    return isBotSingleSkillGrind('tianren', skills, weaponType);
  }
  return !prof && isBotSingleSkillGrind(sim.a.faction, skills, weaponType);
}
