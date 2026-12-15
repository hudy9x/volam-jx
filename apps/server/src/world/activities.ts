import {
  DATAU_MAX_PER_DAY,
  DATAU_MIN_LEVEL,
  DATAU_MONEY_MAX,
  DATAU_NPC_RANGE,
  DATAU_SHXT_CANCEL_COST,
  LONGNGU_MIN_LEVEL,
  LONGNGU_NPC_RANGE,
  LONGNGU_RESPAWN_MS,
  LONGNGU_STAGE_BY_ID,
  LONGNGU_STAGES,
  SUITES,
  combatRulesAt,
  countDaTauItemInBag,
  findDaTauMilestoneSpec,
  getLongNguNpcRawPos,
  longNguBossStats,
  nextLongNguStage,
  HUYENVIEN_THACH_ID,
  ITEMS,
  KIMO_THACH_ID,
  LUCKY_BET_MONEY,
  LUCKY_PICK_COUNT,
  LUCKY_SPIN_COOLDOWN_MS,
  MAPS,
  MINHPHUONG_THACH_ID,
  PHUQUY_CAMHAP_ID,
  PLD_ARRIVING_SEC,
  PLD_BOARDING_SEC,
  PLD_BOSS_9X_SKILLS,
  PLD_BOSS_ATTACK_COOLDOWN,
  PLD_BOSS_ATTACK_CYCLE_MS,
  PLD_BOSS_BASE_DAMAGE,
  PLD_BOSS_CONTROL_REDUCTION,
  PLD_BOSS_COUNT,
  PLD_BOSS_EXP,
  PLD_BOSS_HP,
  PLD_BOSS_SPRITE,
  PLD_DOCK_MAP_ID,
  PLD_ELEMENTS,
  PLD_MAX_ALIVE_MOBS,
  PLD_MIN_LEVEL,
  PLD_MOB_ATTACK_COOLDOWN,
  PLD_MOB_ATTACK_CYCLE_MS,
  PLD_MOB_BASE_DAMAGE,
  PLD_MOB_CONTROL_REDUCTION,
  PLD_MOB_EXP,
  PLD_MOB_HP,
  PLD_MOB_SPRITE,
  PLD_NORTH_BANK_POS,
  PLD_SAILING_SEC,
  PLD_SCHEDULE,
  PLD_WAVE_ADD_COUNT,
  PLD_WAVE_INITIAL_COUNT,
  PLD_WAVE_INTERVAL_MS,
  SATTHU_BOSSES,
  SAY,
  SATTHU_REWARD_RANGE,
  SATTHU_REWARD_WINDOW_MS,
  satThuBossStats,
  satThuBossTier,
  satThuTierForLevel,
  SATTHU_BY_ID,
  SATTHU_BY_MAP,
  SATTHU_EXP,
  SATTHU_GIAN_ID,
  SATTHU_MAX_PER_DAY,
  SATTHU_MIN_LEVEL,
  SATTHU_RESPAWN_MS,
  SHXT_PIECE_ID,
  TAYTUY_STONE_IDS,
  THUY_TINH_IDS,
  TINH_HONG_ID,
  TOWN_MAP_ID,
  TOWN_NPCS,
  TRANGBI_THACH_ID,
  VANLOC_THACH_ID,
  VUOTAI_120_SKILLS,
  VUOTAI_150_SKILLS,
  VUOTAI_3X_SKILLS,
  VUOTAI_6X_SKILLS,
  VUOTAI_9X_SKILLS,
  VUOTAI_DURATION_SEC,
  VUOTAI_ELEMENTS,
  VUOTAI_ENTRY_FEE,
  VUOTAI_GENERATING_ELEMENT,
  VUOTAI_MAX_PER_DAY,
  VUOTAI_MAX_TEAM_SIZE,
  VUOTAI_MIN_LEVEL,
  VUOTAI_SCHEDULE,
  VUOTAI_SIGNUP_SEC,
  VUOTAI_SKILL_LEVEL_90_150,
  VUOTAI_TOTAL_WAVES,
  XICHLAN_THACH_ID,
  addToBag,
  availablePldBoatMapIds,
  availableVuotAiMapIds,
  countLuckyMatches,
  createGold,
  drawLuckyNumbers,
  findPlace,
  formatDayKey,
  getLuckyReward,
  getSkill,
  isPldBoatMap,
  isPldTeamClusterTransition,
  isoDistance,
  maxLevelOf,
  nearestWalkable,
  normalizeCharacterActivities,
  normalizeLuckyPicks,
  pldWaveScaling,
  rollDaTauQuest,
  vuotAiWaveExp,
  vuotAiWaveSpec,
  type ActivityActionMsg,
  type ActivityStateMsg,
  type Bag,
  type CharacterActivities,
  type Element,
  type LongNguBranch,
  type MonsterDef,
  type NoticeTone,
  type PldPhase,
  type VuotAiPhase,
} from '@vltk/shared';
import { db } from '../account/db.js';
import { devTools } from '../env.js';
import { Actor } from '../net/schema.js';
import { BASIC_ATTACK, makeSim, type Sim } from './entity.js';
import { addMoney, makeItem, newItemUid } from './inventory.js';
import { gainExp } from './progress.js';
import { dropBattleItem, dropLoot } from './systems/drops.js';
import { refreshMonsterCombat } from './systems/effects.js';
import { getTeamMemberIds } from './teams.js';
import type { World } from './World.js';

interface VuotAiRoomState {
  mapId: number;
  wave: number;
  startedAt: number;
  expiresAt: number;
  nextWaveAt: number;
  finishedAt: number;
  aliveMobIds: Set<string>;
  participants: Set<string>;
}

function countBagItem(bag: Bag | undefined, defId: string): number {
  if (!bag) return 0;
  let total = 0;
  for (const it of bag) {
    if (it && it.def === defId) total += it.qty ?? 1;
  }
  return total;
}

function consumeBagItem(bag: Bag | undefined, defId: string, qty: number): boolean {
  if (!bag || qty <= 0 || countBagItem(bag, defId) < qty) return false;
  let left = qty;
  for (let i = 0; i < bag.length && left > 0; i++) {
    const it = bag[i];
    if (!it || it.def !== defId) continue;
    const have = it.qty ?? 1;
    if (have <= left) {
      left -= have;
      bag[i] = null;
    } else {
      it.qty = have - left;
      left = 0;
    }
  }
  return left === 0;
}

function giveBagItem(sim: Sim, defId: string, qty = 1): boolean {
  if (!sim.bag || !ITEMS[defId]) return false;
  const item = makeItem(defId);
  if (!item) return false;
  if ((ITEMS[defId].maxStack ?? 1) > 1) item.qty = qty;
  return addToBag(sim.bag, item);
}

function makeActivityMonsterDef(
  id: number,
  name: string,
  sprite: string,
  element: Element,
  level: number,
  hp: number,
  _exp: number,
  damage: [number, number],
  boss: 0 | 1 | 2,
  resist = 25,
): MonsterDef {
  return {
    id,
    name,
    sprite,
    element,
    level,
    hp,
    damage,
    resist,
    speed: 110,
    boss: boss || undefined,
    scale: boss >= 2 ? 1.15 : 1,
    skills: [[BASIC_ATTACK, 1]],
    vision: 320,
    leash: 900,
    attackCooldown: 1.2,
  };
}

function pickSatThuBoss(tier: number) {
  const pool = SATTHU_BOSSES.filter(b => satThuBossTier(b) === tier);
  return pool[Math.floor(Math.random() * pool.length)]!;
}

function timeSlotKey(now: number): string {
  const d = new Date(now);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export class ActivityManager {
  private worldsProvider: () => Iterable<World> = () => [];
  private statePusher: ((sim: Sim) => void) | null = null;
  private clientSenders = new Map<string, (msg: ActivityStateMsg) => void>();

  // Sát Thủ boss respawn timers: bossId -> respawnAt (ms)
  private satThuRespawns = new Map<number, number>();
  // Long Ngũ boss respawn timers: stageId -> respawnAt (ms)
  private longNguRespawns = new Map<string, number>();
  /** bossId → charId → lần cuối đứng gần boss với cùng mục tiêu (cửa sổ thưởng khi có người chết/rời đội). */
  private satThuNear = new Map<number, Map<string, number>>();
  private satThuNearAt = 0;
  // Bản đồ Dã Tẩu vừa hủy theo charId để tránh giao lại đúng map quá khó ở lượt kế
  private lastCancelledDaTauMap = new Map<string, number>();

  // Phong Lăng Độ
  private pldPhase: PldPhase = 'closed';
  private pldEndsAt = 0;
  private pldLastSlot = '';
  private pldBoatSpawned = new Set<number>();
  private pldBossSpawned = new Set<number>();
  private pldBossAlive = false;
  private pldParticipants = new Set<string>();
  private pldNextWaveAt = new Map<number, number>();
  private pldElementCursor = 0;

  // Vượt Ải
  private vuotAiPhase: VuotAiPhase = 'closed';
  private vuotAiSignupEndsAt = 0;
  private vuotAiLastSlot = '';
  private vuotAiRooms = new Map<number, VuotAiRoomState>();

  // Lucky number spin cooldown
  private luckyLastSpinAt = new Map<string, number>();

  setWorldProvider(fn: () => Iterable<World>): void {
    this.worldsProvider = fn;
  }

  setStatePusher(fn: (sim: Sim) => void): void {
    this.statePusher = fn;
  }

  registerClient(charId: string, send: (msg: ActivityStateMsg) => void): void {
    this.clientSenders.set(charId, send);
  }

  unregisterClient(charId: string): void {
    this.clientSenders.delete(charId);
  }

  private pushToSim(sim: Sim, now = Date.now()): void {
    if (sim.charId) {
      const send = this.clientSenders.get(sim.charId);
      if (send) {
        send(this.snapshotFor(sim, now));
        return;
      }
    }
    this.statePusher?.(sim);
  }

  isOnActivePldBoat(charId: string): boolean {
    return this.pldPhase !== 'closed' && this.pldParticipants.has(charId);
  }

  onLeavePldBoat(charId: string): void {
    this.pldParticipants.delete(charId);
  }

  private pushPldBoatPlayers(now = Date.now()): void {
    for (const w of this.worldsProvider()) {
      if (!isPldBoatMap(w.meta.id)) continue;
      for (const s of w.sims.values()) {
        if (s.kind === 'player') this.pushToSim(s, now);
      }
    }
  }

  private announceAll(text: string, tone: NoticeTone = 'default', banner = false): void {
    for (const w of this.worldsProvider()) {
      w.hooks.announce(text, tone, banner);
    }
  }

  private getCharActivities(sim: Sim, now = Date.now()): CharacterActivities {
    const dayKey = formatDayKey(now);
    const char = sim.charId ? db.getCharacter(sim.charId) : undefined;
    const norm = normalizeCharacterActivities(char?.activities, dayKey);
    let migrated = false;
    // Di trú: nhiệm vụ ủng hộ ngân lượng cũ vượt trần → đổi sang nhiệm vụ khác (không phải ngân lượng).
    const cur = norm.daTau.active;
    if (cur && cur.kind === 'money' && cur.target > DATAU_MONEY_MAX) {
      const lv = sim.progress?.prog.level ?? DATAU_MIN_LEVEL;
      const q = rollDaTauQuest(lv, () => Math.random() * 0.78); // < 0.78 ⇒ kill / map_find / exp
      if (q.kind === 'exp') q.startExp = sim.progress?.prog.exp ?? 0;
      norm.daTau.active = q;
      migrated = true;
    }
    if (char && (migrated || !char.activities || char.activities.dayKey !== dayKey)) {
      db.updateCharacter(char.id, { activities: norm });
    }
    return norm;
  }

  private saveCharActivities(sim: Sim, act: CharacterActivities): void {
    if (!sim.charId) return;
    db.updateCharacter(sim.charId, { activities: act });
    this.pushToSim(sim);
  }

  snapshotFor(sim: Sim, now = Date.now()): ActivityStateMsg {
    const me = this.getCharActivities(sim, now);
    if (me.daTau.active?.kind === 'exp') {
      const legacyGained = Math.max(0, (sim.progress?.prog.exp ?? 0) - (me.daTau.active.startExp ?? 0));
      if (legacyGained > me.daTau.active.progress) {
        me.daTau.active = {
          ...me.daTau.active,
          progress: Math.min(me.daTau.active.target, legacyGained),
        };
      }
    }
    const boatIds = availablePldBoatMapIds();
    let playersOnBoats = 0;
    let alivePldMobs = 0;
    for (const w of this.worldsProvider()) {
      if (isPldBoatMap(w.meta.id)) {
        for (const s of w.sims.values()) {
          if (s.kind === 'player') playersOnBoats++;
          else if (s.kind === 'monster' && s.activityTag?.kind === 'pld' && !s.activityTag.isBoss && !s.dead) alivePldMobs++;
        }
      }
    }
    let inRoom = false;
    let roomMapId: number | undefined;
    let wave = 0;
    let aliveMobs = 0;
    for (const [mId, room] of this.vuotAiRooms) {
      if (sim.charId && room.participants.has(sim.charId)) {
        inRoom = true;
        roomMapId = mId;
        wave = room.wave;
        aliveMobs = room.aliveMobIds.size;
        break;
      }
    }
    const pldRemainSec = this.pldPhase === 'closed' ? 0 : Math.max(0, Math.ceil((this.pldEndsAt - now) / 1000));
    const vuotAiRemainSec = this.vuotAiPhase === 'signup'
      ? Math.max(0, Math.ceil((this.vuotAiSignupEndsAt - now) / 1000))
      : inRoom && roomMapId && this.vuotAiRooms.has(roomMapId)
        ? Math.max(0, Math.ceil((this.vuotAiRooms.get(roomMapId)!.expiresAt - now) / 1000))
        : 0;

    return {
      me,
      satThuTokens: countBagItem(sim.bag, SATTHU_GIAN_ID),
      shxtPieces: countBagItem(sim.bag, SHXT_PIECE_ID),
      luckyItems: countBagItem(sim.bag, PHUQUY_CAMHAP_ID),
      pld: {
        phase: this.pldPhase,
        remainSec: pldRemainSec,
        boatMapIds: boatIds,
        playersOnBoats,
        aliveMobs: alivePldMobs,
        bossSpawned: this.pldBossSpawned.size > 0,
        bossAlive: this.pldBossAlive,
        schedule: PLD_SCHEDULE,
      },
      vuotAi: {
        phase: inRoom ? 'running' : this.vuotAiPhase,
        remainSec: vuotAiRemainSec,
        inRoom,
        roomMapId,
        wave,
        totalWaves: VUOTAI_TOTAL_WAVES,
        aliveMobs,
        schedule: VUOTAI_SCHEDULE,
      },
      devTools: devTools(),
    };
  }

  /** Chạy mỗi giây trên server để kích hoạt lịch 24h (Phong Lăng Độ, Vượt Ải). */
  tick(now = Date.now()): void {
    const dayKey = formatDayKey(now);
    const slot = timeSlotKey(now);

    // 1. Phong Lăng Độ: chuyển pha & lịch 8 khung giờ
    if (this.pldPhase === 'closed' && PLD_SCHEDULE.includes(slot) && this.pldLastSlot !== `${dayKey}-${slot}`) {
      this.pldLastSlot = `${dayKey}-${slot}`;
      this.startPhongLangDo(now);
    } else if (this.pldPhase === 'boarding' && now >= this.pldEndsAt) {
      this.pldPhase = 'sailing';
      this.pldEndsAt = now + PLD_SAILING_SEC * 1000;
      this.pldBoatSpawned.clear();
      this.pldBossSpawned.clear();
      this.pldNextWaveAt.clear();
      this.announceAll('Thuyền Phong Lăng Độ đã rời bến, quý hiệp khách xin ổn định chỗ ngồi!', 'default');
      this.pushPldBoatPlayers(now);
    } else if (this.pldPhase === 'sailing' && now >= this.pldEndsAt) {
      this.beginPldArrival(now);
    } else if (this.pldPhase === 'arriving' && now >= this.pldEndsAt) {
      this.endPhongLangDo();
    }
    if (this.pldPhase !== 'closed') {
      this.pushPldBoatPlayers(now);
    }

    // 3. Vượt Ải: lịch 18 khung giờ
    if (this.vuotAiPhase === 'closed' && VUOTAI_SCHEDULE.includes(slot) && this.vuotAiLastSlot !== `${dayKey}-${slot}`) {
      this.vuotAiLastSlot = `${dayKey}-${slot}`;
      this.startVuotAiSignup(now);
    } else if (this.vuotAiPhase === 'signup' && now >= this.vuotAiSignupEndsAt) {
      this.vuotAiPhase = this.vuotAiRooms.size > 0 ? 'running' : 'closed';
      if (this.vuotAiPhase === 'closed') {
        this.announceAll('Đợt báo danh Vượt Ải (Thách Thức Thời Gian) đã khép lại.', 'default');
      }
    }
    if (this.vuotAiRooms.size > 0) {
      this.pushVuotAiRoomPlayers(now);
    }
  }

  /** Chạy mỗi tick trong từng World: spawn Boss Sát Thủ, Thủy Tặc Phong Lăng Độ, đợt Vượt Ải. */
  tickWorld(w: World, now = Date.now()): void {
    // 1. Sát Thủ Bosses trên 5 map luyện công
    const satThuList = SATTHU_BY_MAP[w.meta.id];
    if (satThuList?.length) {
      for (const spec of satThuList) {
        const respawnAt = this.satThuRespawns.get(spec.id) ?? 0;
        if (now < respawnAt) continue;
        let alive = false;
        for (const sim of w.sims.values()) {
          if (sim.activityTag?.kind === 'satthu' && sim.activityTag.bossId === spec.id && !sim.dead) {
            alive = true;
            break;
          }
        }
        if (!alive) {
          this.spawnSatThuBoss(w, spec.id);
        }
      }
      this.markSatThuNear(w, satThuList.map(b => b.id), now);
    }

    // 1b. Boss Nhiệm vụ Long Ngũ (spawn theo yêu cầu khi có người đang làm chặng trên map)
    if (LONGNGU_STAGES.some(s => s.mapId === w.meta.id)) {
      const neededStageIds = new Set<string>();
      for (const p of w.sims.values()) {
        if (p.kind !== 'player' || !p.charId) continue;
        const active = this.getCharActivities(p, now).longNgu.active;
        if (!active || active.killed) continue;
        const stg = LONGNGU_STAGE_BY_ID[active.stageId];
        if (stg && stg.mapId === w.meta.id) neededStageIds.add(stg.id);
      }
      for (const stageId of neededStageIds) {
        const respawnAt = this.longNguRespawns.get(stageId) ?? 0;
        if (now < respawnAt) continue;
        let alive = false;
        for (const sim of w.sims.values()) {
          if (sim.activityTag?.kind === 'longngu' && sim.activityTag.stageId === stageId && !sim.dead) {
            alive = true;
            break;
          }
        }
        if (!alive) this.spawnLongNguBoss(w, stageId);
      }
    }

    // 2. Phong Lăng Độ trên các map thuyền
    if (availablePldBoatMapIds().includes(w.meta.id)) {
      if (this.pldPhase === 'sailing') {
        const totalMs = PLD_SAILING_SEC * 1000;
        const elapsed = totalMs - Math.max(0, this.pldEndsAt - now);
        const progress = Math.max(0, Math.min(1, elapsed / totalMs));
        if (!this.pldBoatSpawned.has(w.meta.id)) {
          this.pldBoatSpawned.add(w.meta.id);
          this.spawnPldWave(w, PLD_WAVE_INITIAL_COUNT, progress);
          this.pldNextWaveAt.set(w.meta.id, now + PLD_WAVE_INTERVAL_MS);
          this.pushPldBoatPlayers(now);
        } else if (now >= (this.pldNextWaveAt.get(w.meta.id) ?? Infinity)) {
          this.pldNextWaveAt.set(w.meta.id, now + PLD_WAVE_INTERVAL_MS);
          let aliveMobs = 0;
          for (const s of w.sims.values()) {
            if (s.kind === 'monster' && s.activityTag?.kind === 'pld' && !s.activityTag.isBoss && !s.dead) aliveMobs++;
          }
          const toSpawn = Math.min(PLD_WAVE_ADD_COUNT, Math.max(0, PLD_MAX_ALIVE_MOBS - aliveMobs));
          if (toSpawn > 0) {
            this.spawnPldWave(w, toSpawn, progress);
            this.pushPldBoatPlayers(now);
          }
        }
        if (!this.pldBossSpawned.has(w.meta.id) && elapsed >= totalMs / 2) {
          this.pldBossSpawned.add(w.meta.id);
          this.spawnPldBosses(w);
          this.pushPldBoatPlayers(now);
        }
      } else if (this.pldPhase === 'closed') {
        this.evacuatePldBoat(w);
      }
    }

    // 3. Vượt Ải trong map phụ bản
    const room = this.vuotAiRooms.get(w.meta.id);
    if (room) {
      if (now >= room.expiresAt) {
        this.finishVuotAiRoom(w, room, false);
        return;
      }
      if (room.finishedAt > 0 && now >= room.finishedAt) {
        this.evacuateVuotAiRoom(w, room);
        return;
      }
      if (room.finishedAt === 0 && room.aliveMobIds.size === 0 && room.nextWaveAt > 0 && now >= room.nextWaveAt) {
        room.nextWaveAt = 0;
        this.spawnVuotAiWave(w, room);
      }
    }
  }

  /** Xử lý khi quái hoặc người chơi chết. */
  onEntityDeath(w: World, target: Sim, killer?: Sim): void {
    if (target.kind === 'player' && target.charId && this.vuotAiRooms.has(w.meta.id)) {
      this.onLeaveVuotAi(target.charId, w, w.now);
      this.pushToSim(target, w.now);
      return;
    }
    if (target.kind === 'monster' && target.activityTag) {
      const tag = target.activityTag;
      if (tag.kind === 'satthu' && tag.bossId) {
        this.satThuRespawns.set(tag.bossId, w.now + SATTHU_RESPAWN_MS);
        this.handleSatThuKill(w, tag.bossId, killer);
      } else if (tag.kind === 'longngu' && tag.stageId) {
        this.longNguRespawns.set(tag.stageId, w.now + LONGNGU_RESPAWN_MS);
        this.handleLongNguKill(w, tag.stageId, killer);
      } else if (tag.kind === 'pld') {
        if (tag.isBoss) {
          let aliveBosses = 0;
          for (const s of w.sims.values()) {
            if (s !== target && s.kind === 'monster' && s.activityTag?.kind === 'pld' && s.activityTag.isBoss && !s.dead) {
              aliveBosses++;
            }
          }
          this.pldBossAlive = aliveBosses > 0;
          if (killer?.kind === 'player') {
            const act = this.getCharActivities(killer, w.now);
            act.phongLangDo.bossKills++;
            this.saveCharActivities(killer, act);
            gainExp(w, killer, target.def?.expOverride ?? PLD_BOSS_EXP);
            giveBagItem(killer, SHXT_PIECE_ID, 5);
            w.hooks.inventory(killer);
            w.hooks.notify(killer, `Hạ ${target.a.name}! Nhận ${(target.def?.expOverride ?? PLD_BOSS_EXP).toLocaleString('vi-VN')} EXP & 5 Mảnh SHXT.`, 'victory');
            w.hooks.announce(`${killer.a.name} đã tiêu diệt ${target.a.name} trên Phong Lăng Độ!`, 'victory');
          }
          dropLoot(w, target, killer);
        } else {
          if (killer?.kind === 'player') {
            gainExp(w, killer, target.def?.expOverride ?? PLD_MOB_EXP);
          }
          dropLoot(w, target, killer);
        }
        this.pushPldBoatPlayers(w.now);
      } else if (tag.kind === 'vuotai') {
        const wave = tag.wave ?? 1;
        if (wave >= 20) {
          this.dropVuotAiRewards(w, target, wave, Boolean(tag.isBoss), killer?.id ?? '');
        }
        const room = this.vuotAiRooms.get(w.meta.id);
        if (room) {
          room.aliveMobIds.delete(target.id);
          if (room.aliveMobIds.size === 0 && room.finishedAt === 0) {
            this.onVuotAiWaveCleared(w, room);
          }
          this.pushVuotAiRoomPlayers(w.now);
        }
      }
    }

    // Dã Tẩu: tiến độ đánh quái / tìm Địa Đồ Chí (chia cho đồng đội cùng bản đồ) & rớt mảnh SHXT
    if (target.kind === 'monster' && killer?.kind === 'player') {
      const recipients: Sim[] = [killer];
      if (killer.a.team) {
        for (const p of w.players.values()) {
          if (p === killer || p.dead || p.a.team !== killer.a.team) continue;
          if (isoDistance(p.a.x, p.a.y, target.a.x, target.a.y) <= 1200) recipients.push(p);
        }
      }
      for (const member of recipients) {
        const act = this.getCharActivities(member, w.now);
        const q = act.daTau.active;
        let changed = false;
        if (q) {
          if (q.kind === 'kill' && (!q.mapId || q.mapId === w.meta.id) && q.progress < q.target) {
            q.progress++;
            changed = true;
            if (q.progress >= q.target) {
              w.hooks.notify(member, `Hoàn thành tiến độ Dã Tẩu (${q.progress}/${q.target})! Hãy trả nhiệm vụ.`, 'victory');
            }
          } else if (q.kind === 'map_find' && q.mapId === w.meta.id && q.progress < q.target && Math.random() < 0.45) {
            q.progress++;
            changed = true;
            w.hooks.notify(member, `Tìm được Địa Đồ Chí (${q.progress}/${q.target})!`, 'victory');
            if (q.progress >= q.target) {
              w.hooks.notify(member, `Hoàn thành tiến độ Dã Tẩu (${q.progress}/${q.target})! Hãy trả nhiệm vụ.`, 'victory');
            }
          }
        }
        if (changed) this.saveCharActivities(member, act);
      }
      if (Math.random() < 0.10 && giveBagItem(killer, SHXT_PIECE_ID, 1)) {
        w.hooks.inventory(killer);
        w.hooks.log(killer, 'item', 'Nhặt được 1 Mảnh Sơn Hà Xã Tắc.');
      }
    }
  }

  /** Cập nhật tiến độ nhiệm vụ Dã Tẩu loại tích lũy EXP khi người chơi nhận kinh nghiệm (kể cả khi lên cấp). */
  onExpGain(w: World, sim: Sim, gain: number): void {
    if (sim.kind !== 'player' || !sim.charId || gain <= 0) return;
    const act = this.getCharActivities(sim, w.now);
    const q = act.daTau.active;
    if (!q || q.kind !== 'exp' || q.progress >= q.target) return;
    q.progress = Math.min(q.target, Math.max(0, Math.floor((q.progress ?? 0) + gain)));
    this.saveCharActivities(sim, act);
    if (q.progress >= q.target) {
      w.hooks.notify(sim, `Hoàn thành tiến độ Dã Tẩu (${q.progress.toLocaleString('vi-VN')}/${q.target.toLocaleString('vi-VN')} EXP)! Hãy trả nhiệm vụ.`, 'victory');
    }
  }

  /** Xử lý tất cả thao tác C2S.activityAction. */
  handleAction(w: World, sim: Sim, msg: ActivityActionMsg): { ok: boolean; invChanged?: boolean } {
    const now = w.now || Date.now();
    switch (msg.op) {
      case 'sync':
        return { ok: true };
      case 'satthuAccept':
        return this.satthuAccept(w, sim, msg.bossId, now);
      case 'satthuTeleport':
        if (isPldBoatMap(w.meta.id)) {
          w.hooks.notify(sim, this.pldBoatBlockedReason(), 'danger');
          return { ok: false };
        }
        return this.satthuTeleport(w, sim, now);
      case 'satthuAssist':
        return this.satthuAssist(w, sim, msg.owner, now);
      case 'satthuCancel':
        return this.satthuCancel(w, sim, now);
      case 'datauAccept':
        return this.datauAccept(w, sim, now);
      case 'datauComplete':
        return this.datauComplete(w, sim, msg.rewardChoice ?? 'exp', now);
      case 'datauCancel':
        return this.datauCancel(w, sim, now);
      case 'datauCancelShxt':
        return this.datauCancelShxt(w, sim, now);
      case 'datauClaimMilestone':
        return this.datauClaimMilestone(w, sim, Number(msg.milestone), now);
      case 'longnguAccept':
        return this.longnguAccept(w, sim, msg.branch ?? 'chinh', now);
      case 'longnguTeleport':
        if (isPldBoatMap(w.meta.id)) {
          w.hooks.notify(sim, this.pldBoatBlockedReason(), 'danger');
          return { ok: false };
        }
        return this.longnguTeleport(w, sim, now);
      case 'longnguComplete':
        return this.longnguComplete(w, sim, now);
      case 'longnguCancel':
        return this.longnguCancel(w, sim, now);
      case 'luckySpin':
        return this.luckySpin(w, sim, msg.numbers ?? [], now);
      case 'pldEnterDock': {
        if (isPldBoatMap(w.meta.id)) {
          w.hooks.notify(sim, this.pldBoatBlockedReason(), 'danger');
          return { ok: false };
        }
        const dock = MAPS[PLD_DOCK_MAP_ID];
        if (!dock) return { ok: false };
        const [x, y] = [dock.raw.entry.x, dock.raw.entry.y];
        w.hooks.transfer(sim, PLD_DOCK_MAP_ID, x, y);
        return { ok: true };
      }
      case 'pldBoard':
        if (isPldBoatMap(w.meta.id)) {
          w.hooks.notify(sim, this.pldBoatBlockedReason(), 'danger');
          return { ok: false };
        }
        return this.pldBoard(w, sim, msg.boatIndex ?? 0, now);
      case 'pldLeave': {
        if (!isPldBoatMap(w.meta.id)) {
          w.hooks.notify(sim, 'Bạn hiện không ở trên thuyền Phong Lăng Độ.', 'danger');
          return { ok: false };
        }
        if (this.isPldLockedOnBoat()) {
          w.hooks.notify(sim, 'Thuyền đang vượt sông, không thể xuống thuyền lúc này! Hãy đợi hết chuyến.', 'danger');
          return { ok: false };
        }
        const dock = MAPS[PLD_DOCK_MAP_ID];
        if (!dock) return { ok: false };
        if (sim.charId) this.pldParticipants.delete(sim.charId);
        w.hooks.notify(sim, 'Đã xuống thuyền quay về bến Phong Lăng Độ.');
        w.hooks.transfer(
          sim,
          PLD_DOCK_MAP_ID,
          dock.raw.entry.x,
          dock.raw.entry.y,
          isPldTeamClusterTransition(w.meta.id, PLD_DOCK_MAP_ID) ? { keepTeam: true } : undefined,
        );
        return { ok: true };
      }
      case 'pldDevStart':
        if (!devTools()) { w.hooks.notify(sim, 'Chỉ dùng được khi bật DEV_TOOLS.', 'danger'); return { ok: false }; }
        this.startPhongLangDo(now);
        return { ok: true };
      case 'pldDevSail':
        if (!devTools()) { w.hooks.notify(sim, 'Chỉ dùng được khi bật DEV_TOOLS.', 'danger'); return { ok: false }; }
        if (this.pldPhase !== 'boarding') {
          w.hooks.notify(sim, 'Chỉ có thể cho thuyền rời bến khi đang ở pha chờ lên thuyền.', 'danger');
          return { ok: false };
        }
        this.pldPhase = 'sailing';
        this.pldEndsAt = now + PLD_SAILING_SEC * 1000;
        this.pldBoatSpawned.clear();
        this.pldBossSpawned.clear();
        this.pldNextWaveAt.clear();
        this.announceAll('Thuyền Phong Lăng Độ đã rời bến, quý hiệp khách xin ổn định chỗ ngồi!', 'default');
        this.pushPldBoatPlayers(now);
        return { ok: true };
      case 'vuotAiEnter':
        if (isPldBoatMap(w.meta.id)) {
          w.hooks.notify(sim, this.pldBoatBlockedReason(), 'danger');
          return { ok: false };
        }
        return this.vuotAiEnter(w, sim, now);
      case 'vuotAiLeave': {
        if (sim.charId) this.onLeaveVuotAi(sim.charId, w, now, true);
        this.pushToSim(sim, now);
        const town = MAPS[TOWN_MAP_ID];
        if (town) w.hooks.transfer(sim, TOWN_MAP_ID, town.raw.entry.x, town.raw.entry.y);
        return { ok: true };
      }
      case 'vuotAiDevStart':
        if (!devTools()) { w.hooks.notify(sim, 'Chỉ dùng được khi bật DEV_TOOLS.', 'danger'); return { ok: false }; }
        this.startVuotAiSignup(now);
        return { ok: true };
      default:
        return { ok: false };
    }
  }

  // ==================== 1. NHIỆM VỤ SÁT THỦ ====================

  private spawnSatThuBoss(w: World, bossId: number): void {
    const spec = SATTHU_BY_ID[bossId];
    if (!spec) return;
    const rawX = Math.round(w.meta.raw.size.width * spec.rx);
    const rawY = Math.round(w.meta.raw.size.height * spec.ry);
    const [x, y] = nearestWalkable(w.grid, rawX, rawY);
    const id = `st_${spec.id}_${w.nextMonsterId++}`;
    const stats = satThuBossStats(satThuBossTier(spec));
    const def = makeActivityMonsterDef(
      9000 + spec.id,
      `${spec.name} (Sát Thủ)`,
      spec.sprite,
      spec.element,
      stats.level,
      stats.hp,
      SATTHU_EXP,
      stats.damage,
      1,
      stats.resist,
    );
    const a = new Actor();
    Object.assign(a, {
      kind: 'monster',
      name: def.name,
      sprite: def.sprite,
      faction: '',
      series: def.element,
      level: def.level,
      x: Math.round(x),
      y: Math.round(y),
      dir: 1,
      anim: 'idle',
      animSeq: 0,
      jumpMs: 0,
      moveScale: 1,
      hp: def.hp,
      maxHp: def.hp,
      mp: 0,
      maxMp: 0,
      pk: 0,
      camp: '',
      team: '',
      boss: 1,
      scale: 1.08,
      protectedUntil: 0,
      mantle: -1,
    });
    const sim = makeSim(id, 'monster', a, def.element, def.speed);
    sim.hp = def.hp;
    sim.def = def;
    sim.skills = new Map([[BASIC_ATTACK, 1]]);
    sim.baseDamage = def.damage;
    sim.home = { x, y };
    sim.target = null;
    sim.nextAttack = 0;
    sim.wanderAt = w.now + 3000;
    sim.activityTag = { kind: 'satthu', bossId: spec.id };
    refreshMonsterCombat(sim);
    w.add(sim);
  }

  /** Mỗi ~1s ghi nhận người có mục tiêu = boss này đang đứng gần boss. */
  private markSatThuNear(w: World, bossIds: number[], now: number): void {
    if (now - this.satThuNearAt < 1000) return;
    this.satThuNearAt = now;
    const bosses: Sim[] = [];
    for (const s of w.sims.values()) {
      if (s.activityTag?.kind === 'satthu' && !s.dead) bosses.push(s);
    }
    if (!bosses.length) return;
    for (const p of w.sims.values()) {
      if (p.kind !== 'player' || !p.charId) continue;
      const tid = this.getCharActivities(p, now).satThu.targetBossId;
      if (!tid || !bossIds.includes(tid)) continue;
      const b = bosses.find(x => x.activityTag?.kind === 'satthu' && x.activityTag.bossId === tid);
      if (!b || isoDistance(p.a.x, p.a.y, b.a.x, b.a.y) > SATTHU_REWARD_RANGE) continue;
      let m = this.satThuNear.get(tid);
      if (!m) this.satThuNear.set(tid, m = new Map());
      m.set(p.charId, now);
    }
  }

  private handleSatThuKill(w: World, bossId: number, killer?: Sim): void {
    if (!killer || killer.kind !== 'player') return;
    const candidates: Sim[] = [killer];
    if (killer.a.team) {
      for (const s of w.sims.values()) {
        if (s.kind === 'player' && s.id !== killer.id && s.a.team === killer.a.team) candidates.push(s);
      }
    }
    // Cửa sổ thưởng: người từng đứng gần boss (cùng mục tiêu) trong SATTHU_REWARD_WINDOW_MS, kể cả vừa chết / rời đội.
    const near = this.satThuNear.get(bossId);
    if (near) {
      const have = new Set(candidates.map(c => c.charId));
      for (const [charId, at] of near) {
        if (have.has(charId) || w.now - at > SATTHU_REWARD_WINDOW_MS) continue;
        for (const world of this.worldsProvider()) {
          const s = [...world.sims.values()].find(x => x.kind === 'player' && x.charId === charId);
          if (s) { candidates.push(s); break; }
        }
      }
      this.satThuNear.delete(bossId);
    }
    for (const p of candidates) {
      const act = this.getCharActivities(p, w.now);
      if (act.satThu.targetBossId !== bossId) continue;
      act.satThu.targetBossId = null;
      act.satThu.completedToday++;
      act.satThu.totalCompleted++;
      gainExp(w, p, SATTHU_EXP);
      const gotToken = giveBagItem(p, SATTHU_GIAN_ID, 1);
      let bonusStoneName = '';
      if (Math.random() < 0.2) {
        const stoneId = TAYTUY_STONE_IDS[Math.floor(Math.random() * TAYTUY_STONE_IDS.length)];
        if (giveBagItem(p, stoneId, 1)) bonusStoneName = ITEMS[stoneId]?.name ?? stoneId;
      }
      if (gotToken || bonusStoneName) w.hooks.inventory(p);
      this.saveCharActivities(p, act);
      w.hooks.notify(
        p,
        `Hoàn thành Nhiệm vụ Sát Thủ! +${SATTHU_EXP.toLocaleString('vi-VN')} EXP${gotToken ? ' & 1 Sát Thủ Giản' : ' (hành trang đầy)'}${bonusStoneName ? ` & 1 ${bonusStoneName}` : ''}.`,
        'victory',
      );
    }
  }

  private satthuAccept(w: World, sim: Sim, bossId: number | undefined, now: number): { ok: boolean } {
    const lv = sim.progress?.prog.level ?? 1;
    if (lv < SATTHU_MIN_LEVEL) {
      w.hooks.notify(sim, `Cần đạt cấp ${SATTHU_MIN_LEVEL} trở lên mới có thể nhận Nhiệm vụ Sát Thủ.`, 'danger');
      return { ok: false };
    }
    const act = this.getCharActivities(sim, now);
    if (act.satThu.targetBossId) {
      w.hooks.notify(sim, 'Bạn đang có Nhiệm vụ Sát Thủ chưa hoàn thành.', 'danger');
      return { ok: false };
    }
    if (act.satThu.completedToday >= SATTHU_MAX_PER_DAY) {
      w.hooks.notify(sim, `Hôm nay đã hoàn thành tối đa ${SATTHU_MAX_PER_DAY} Nhiệm vụ Sát Thủ.`, 'danger');
      return { ok: false };
    }
    const picked = (bossId && SATTHU_BY_ID[bossId])
      ? SATTHU_BY_ID[bossId]
      : pickSatThuBoss(satThuTierForLevel(lv));
    act.satThu.targetBossId = picked.id;
    this.saveCharActivities(sim, act);
    const mapName = MAPS[picked.mapId]?.name ?? `Map ${picked.mapId}`;
    w.hooks.notify(sim, `Đã nhận lệnh truy sát ${picked.name} tại ${mapName}!`, 'default');
    return { ok: true };
  }

  /** Trợ giúp: nhận cùng boss với người đang giữ nhiệm vụ (cùng bản đồ, trong tầm nghe) để được tính thưởng khi hạ boss. */
  private satthuAssist(w: World, sim: Sim, ownerName: string | undefined, now: number): { ok: boolean } {
    const lv = sim.progress?.prog.level ?? 1;
    if (lv < SATTHU_MIN_LEVEL) {
      w.hooks.notify(sim, `Cần đạt cấp ${SATTHU_MIN_LEVEL} trở lên mới có thể trợ giúp Nhiệm vụ Sát Thủ.`, 'danger');
      return { ok: false };
    }
    const act = this.getCharActivities(sim, now);
    if (act.satThu.targetBossId) {
      w.hooks.notify(sim, 'Bạn đang có Nhiệm vụ Sát Thủ chưa hoàn thành.', 'danger');
      return { ok: false };
    }
    if (act.satThu.completedToday >= SATTHU_MAX_PER_DAY) {
      w.hooks.notify(sim, `Hôm nay đã hoàn thành tối đa ${SATTHU_MAX_PER_DAY} Nhiệm vụ Sát Thủ.`, 'danger');
      return { ok: false };
    }
    const owner = ownerName
      ? [...w.sims.values()].find(s => s.kind === 'player' && s.id !== sim.id && s.a.name === ownerName)
      : undefined;
    if (!owner || isoDistance(owner.a.x, owner.a.y, sim.a.x, sim.a.y) > SAY.range) {
      w.hooks.notify(sim, 'Không tìm thấy người cần trợ giúp ở gần.', 'danger');
      return { ok: false };
    }
    const bossId = this.getCharActivities(owner, now).satThu.targetBossId;
    if (!bossId || !SATTHU_BY_ID[bossId]) {
      w.hooks.notify(sim, `${ownerName} chưa có Nhiệm vụ Sát Thủ.`, 'danger');
      return { ok: false };
    }
    act.satThu.targetBossId = bossId;
    this.saveCharActivities(sim, act);
    const spec = SATTHU_BY_ID[bossId];
    w.hooks.notify(sim, `Đã nhận trợ giúp ${ownerName} truy sát ${spec.name} tại ${MAPS[spec.mapId]?.name ?? `Map ${spec.mapId}`}!`, 'default');
    return { ok: true };
  }

  private satthuTeleport(w: World, sim: Sim, now: number): { ok: boolean } {
    const act = this.getCharActivities(sim, now);
    const boss = act.satThu.targetBossId ? SATTHU_BY_ID[act.satThu.targetBossId] : undefined;
    if (!boss) {
      w.hooks.notify(sim, 'Bạn chưa nhận Nhiệm vụ Sát Thủ nào.', 'danger');
      return { ok: false };
    }
    const meta = MAPS[boss.mapId];
    if (!meta) return { ok: false };
    const tx = Math.round(meta.raw.size.width * boss.rx);
    const ty = Math.round(meta.raw.size.height * boss.ry);
    w.hooks.transfer(sim, boss.mapId, tx, ty);
    return { ok: true };
  }

  private satthuCancel(w: World, sim: Sim, now: number): { ok: boolean } {
    const act = this.getCharActivities(sim, now);
    if (!act.satThu.targetBossId) return { ok: false };
    act.satThu.targetBossId = null;
    this.saveCharActivities(sim, act);
    w.hooks.notify(sim, 'Đã hủy Nhiệm vụ Sát Thủ hiện tại.', 'default');
    return { ok: true };
  }

  // ==================== 1b. NHIỆM VỤ LONG NGŨ (2x–6x) ====================

  private requireNearLongNguNpc(w: World, sim: Sim): boolean {
    const pos = getLongNguNpcRawPos(w.meta.id);
    if (!pos) {
      w.hooks.notify(sim, 'Chỉ có thể nhận hoặc trả Nhiệm vụ Long Ngũ tại thành thị hoặc thôn trấn.', 'danger');
      return false;
    }
    const [nx, ny] = nearestWalkable(w.grid, pos.x, pos.y);
    if (isoDistance(sim.a.x, sim.a.y, nx, ny) > LONGNGU_NPC_RANGE) {
      w.hooks.notify(sim, `Hãy lại gần ${pos.name} để nhận hoặc trả nhiệm vụ.`, 'danger');
      return false;
    }
    return true;
  }

  private spawnLongNguBoss(w: World, stageId: string): void {
    const spec = LONGNGU_STAGE_BY_ID[stageId];
    if (!spec || spec.mapId !== w.meta.id) return;
    const [x, y] = nearestWalkable(w.grid, spec.x, spec.y);
    const id = `ln_${spec.id}_${w.nextMonsterId++}`;
    const stats = longNguBossStats(spec.reqLevel);
    const def = makeActivityMonsterDef(
      9100 + LONGNGU_STAGES.indexOf(spec),
      `${spec.bossName} (Long Ngũ)`,
      spec.sprite,
      spec.element,
      stats.level,
      stats.hp,
      Math.round(spec.rewardExp * 0.1),
      stats.damage,
      1,
      stats.resist,
    );
    const a = new Actor();
    Object.assign(a, {
      kind: 'monster',
      name: def.name,
      sprite: def.sprite,
      faction: '',
      series: def.element,
      level: def.level,
      x: Math.round(x),
      y: Math.round(y),
      dir: 1,
      anim: 'idle',
      animSeq: 0,
      jumpMs: 0,
      moveScale: 1,
      hp: def.hp,
      maxHp: def.hp,
      mp: 0,
      maxMp: 0,
      pk: 0,
      camp: '',
      team: '',
      boss: 1,
      scale: 1.06,
      protectedUntil: 0,
      mantle: -1,
    });
    const sim = makeSim(id, 'monster', a, def.element, def.speed);
    sim.hp = def.hp;
    sim.def = def;
    sim.skills = new Map([[BASIC_ATTACK, 1]]);
    sim.baseDamage = def.damage;
    sim.home = { x, y };
    sim.target = null;
    sim.nextAttack = 0;
    sim.wanderAt = w.now + 3000;
    sim.activityTag = { kind: 'longngu', stageId: spec.id };
    refreshMonsterCombat(sim);
    w.add(sim);
  }

  private handleLongNguKill(w: World, stageId: string, killer?: Sim): void {
    if (!killer || killer.kind !== 'player') return;
    const candidates: Sim[] = [killer];
    if (killer.a.team) {
      for (const s of w.sims.values()) {
        if (s.kind === 'player' && s.id !== killer.id && s.a.team === killer.a.team) candidates.push(s);
      }
    }
    const spec = LONGNGU_STAGE_BY_ID[stageId];
    for (const p of candidates) {
      const act = this.getCharActivities(p, w.now);
      if (!act.longNgu.active || act.longNgu.active.stageId !== stageId || act.longNgu.active.killed) continue;
      act.longNgu.active.killed = true;
      this.saveCharActivities(p, act);
      w.hooks.notify(
        p,
        `Đã hạ ${spec?.bossName ?? 'mục tiêu'}! Hãy quay về gặp Long Ngũ để trả nhiệm vụ.`,
        'victory',
      );
      this.pushToSim(p, w.now);
    }
  }

  private longnguAccept(w: World, sim: Sim, branch: LongNguBranch, now: number): { ok: boolean } {
    if (!this.requireNearLongNguNpc(w, sim)) return { ok: false };
    const lv = sim.progress?.prog.level ?? 1;
    if (lv < LONGNGU_MIN_LEVEL) {
      w.hooks.notify(sim, `Cần đạt cấp ${LONGNGU_MIN_LEVEL} trở lên mới có thể nhận Nhiệm vụ Long Ngũ.`, 'danger');
      return { ok: false };
    }
    if (!sim.a.faction) {
      w.hooks.notify(sim, 'Hãy gia nhập môn phái trước khi nhận Nhiệm vụ Long Ngũ.', 'danger');
      return { ok: false };
    }
    const act = this.getCharActivities(sim, now);
    if (act.longNgu.active) {
      w.hooks.notify(sim, 'Bạn đang có Nhiệm vụ Long Ngũ chưa hoàn thành.', 'danger');
      return { ok: false };
    }
    const validBranch: LongNguBranch = branch === 'trung' || branch === 'ta' ? branch : 'chinh';
    const next = nextLongNguStage(act.longNgu.branches, validBranch);
    if (!next) {
      w.hooks.notify(sim, 'Bạn đã hoàn thành toàn bộ nhánh nhiệm vụ này!', 'default');
      return { ok: false };
    }
    if (lv < next.reqLevel) {
      w.hooks.notify(sim, `Cần đạt cấp ${next.reqLevel} để nhận chặng "${next.title}".`, 'danger');
      return { ok: false };
    }
    act.longNgu.active = { stageId: next.id, branch: validBranch, killed: false };
    this.saveCharActivities(sim, act);
    const mapName = MAPS[next.mapId]?.name ?? `Map ${next.mapId}`;
    w.hooks.notify(sim, `Long Ngũ giao nhiệm vụ: ${next.title} — đánh bại ${next.bossName} tại ${mapName}!`, 'default');
    return { ok: true };
  }

  private longnguTeleport(w: World, sim: Sim, now: number): { ok: boolean } {
    const act = this.getCharActivities(sim, now);
    const active = act.longNgu.active;
    if (!active) {
      w.hooks.notify(sim, 'Bạn chưa nhận Nhiệm vụ Long Ngũ nào.', 'danger');
      return { ok: false };
    }
    if (active.killed) {
      w.hooks.notify(sim, 'Đã hạ mục tiêu! Hãy về gặp Long Ngũ để trả nhiệm vụ.', 'default');
      return { ok: false };
    }
    const spec = LONGNGU_STAGE_BY_ID[active.stageId];
    if (!spec) return { ok: false };
    const meta = MAPS[spec.mapId];
    if (!meta) return { ok: false };
    if (w.meta.id === spec.mapId) {
      const [nx, ny] = nearestWalkable(w.grid, spec.x, spec.y);
      sim.a.x = nx;
      sim.a.y = ny;
      sim.path = [];
      sim.pending = null;
      sim.lockedAttack = undefined;
      sim.a.attackTarget = '';
      if (sim.charId) db.updateCharacter(sim.charId, { mapId: w.meta.id, x: nx, y: ny });
      let alive = false;
      for (const m of w.sims.values()) {
        if (m.activityTag?.kind === 'longngu' && m.activityTag.stageId === spec.id && !m.dead) {
          alive = true;
          break;
        }
      }
      if (!alive) this.spawnLongNguBoss(w, spec.id);
      return { ok: true };
    }
    w.hooks.transfer(sim, spec.mapId, spec.x, spec.y);
    return { ok: true };
  }

  private longnguComplete(w: World, sim: Sim, now: number): { ok: boolean; invChanged?: boolean } {
    if (!this.requireNearLongNguNpc(w, sim)) return { ok: false };
    const act = this.getCharActivities(sim, now);
    const active = act.longNgu.active;
    if (!active) {
      w.hooks.notify(sim, 'Bạn chưa có Nhiệm vụ Long Ngũ nào.', 'danger');
      return { ok: false };
    }
    if (!active.killed) {
      w.hooks.notify(sim, 'Bạn chưa đánh bại mục tiêu nhiệm vụ!', 'danger');
      return { ok: false };
    }
    const spec = LONGNGU_STAGE_BY_ID[active.stageId];
    if (!spec) return { ok: false };

    let rewardDef = spec.rewardItemId ? ITEMS[spec.rewardItemId] : undefined;
    if (!rewardDef && spec.rewardRandomSuite) {
      const pool = SUITES[spec.rewardRandomSuite] ?? [];
      if (pool.length) rewardDef = pool[Math.floor(Math.random() * pool.length)];
    }

    let invChanged = false;
    if (rewardDef && sim.bag) {
      if (findPlace(sim.bag, rewardDef) < 0) {
        w.hooks.notify(sim, `Hành trang không đủ chỗ trống để nhận ${rewardDef.name}.`, 'danger');
        return { ok: false };
      }
      const piece = createGold(rewardDef, newItemUid(), sim.stats?.luck ?? 5);
      addToBag(sim.bag, piece);
      invChanged = true;
    }

    gainExp(w, sim, spec.rewardExp);
    act.longNgu.branches[active.branch] = Math.min(5, (act.longNgu.branches[active.branch] ?? 0) + 1);
    act.longNgu.active = null;
    this.saveCharActivities(sim, act);
    w.hooks.notify(
      sim,
      `Hoàn thành "${spec.title}"! +${spec.rewardExp.toLocaleString('vi-VN')} EXP${rewardDef ? ` & ${rewardDef.name}` : ''}.`,
      'victory',
    );
    return { ok: true, invChanged };
  }

  private longnguCancel(w: World, sim: Sim, now: number): { ok: boolean } {
    const act = this.getCharActivities(sim, now);
    if (!act.longNgu.active) return { ok: false };
    act.longNgu.active = null;
    this.saveCharActivities(sim, act);
    w.hooks.notify(sim, 'Đã hủy Nhiệm vụ Long Ngũ hiện tại.', 'default');
    return { ok: true };
  }

  // ==================== 2. NHIỆM VỤ DÃ TẨU ====================

  private requireNearDaTauNpc(w: World, sim: Sim): boolean {
    const isSafeSpot = combatRulesAt(w.meta, sim.a, w.rules).safe;
    const npc = isSafeSpot ? TOWN_NPCS[w.meta.id]?.find(n => n.action === 'datau') : undefined;
    if (!npc) {
      w.hooks.notify(sim, 'Hãy về thành hoặc thôn trấn (khu an toàn) và đứng gần Bạch Bào Tẩu (Dã Tẩu) để nhận hoặc trả nhiệm vụ.', 'danger');
      return false;
    }
    const [nx, ny] = nearestWalkable(w.grid, w.meta.raw.entry.x + npc.dx, w.meta.raw.entry.y + npc.dy);
    const dist = isoDistance(sim.a.x, sim.a.y, nx, ny);
    if (!Number.isFinite(dist) || dist > DATAU_NPC_RANGE) {
      w.hooks.notify(sim, 'Hãy đến gần Bạch Bào Tẩu (Dã Tẩu) trong thành hoặc thôn trấn để nhận hoặc trả nhiệm vụ.', 'danger');
      return false;
    }
    return true;
  }

  private datauAccept(w: World, sim: Sim, now: number): { ok: boolean } {
    if (!this.requireNearDaTauNpc(w, sim)) return { ok: false };
    const lv = sim.progress?.prog.level ?? 1;
    if (lv < DATAU_MIN_LEVEL) {
      w.hooks.notify(sim, `Cần đạt cấp ${DATAU_MIN_LEVEL} trở lên để nhận nhiệm vụ Dã Tẩu.`, 'danger');
      return { ok: false };
    }
    if (!sim.a.faction) {
      w.hooks.notify(sim, 'Cần gia nhập môn phái trước khi nhận nhiệm vụ Dã Tẩu.', 'danger');
      return { ok: false };
    }
    const act = this.getCharActivities(sim, now);
    if (act.daTau.active) {
      w.hooks.notify(sim, 'Bạn đang có nhiệm vụ Dã Tẩu chưa hoàn thành.', 'danger');
      return { ok: false };
    }
    if (act.daTau.completedToday >= DATAU_MAX_PER_DAY) {
      w.hooks.notify(sim, `Hôm nay đã hoàn thành tối đa ${DATAU_MAX_PER_DAY} nhiệm vụ Dã Tẩu.`, 'danger');
      return { ok: false };
    }
    const avoidMapId = sim.charId ? this.lastCancelledDaTauMap.get(sim.charId) : undefined;
    const q = rollDaTauQuest(lv, Math.random, avoidMapId);
    if (sim.charId) this.lastCancelledDaTauMap.delete(sim.charId);
    if (q.kind === 'exp') q.startExp = sim.progress?.prog.exp ?? 0;
    act.daTau.active = q;
    this.saveCharActivities(sim, act);
    w.hooks.notify(sim, `Dã Tẩu giao nhiệm vụ: ${q.title}`, 'default');
    return { ok: true };
  }

  private datauComplete(w: World, sim: Sim, rewardChoice: 'exp' | 'money' | 'item' | 'random', now: number): { ok: boolean; invChanged?: boolean } {
    if (!this.requireNearDaTauNpc(w, sim)) return { ok: false };
    const act = this.getCharActivities(sim, now);
    const q = act.daTau.active;
    if (!q) {
      w.hooks.notify(sim, 'Hiện không có nhiệm vụ Dã Tẩu nào.', 'danger');
      return { ok: false };
    }
    let itemConsumed = false;
    if (q.kind === 'money') {
      if ((sim.money ?? 0) < q.target) {
        w.hooks.notify(sim, `Không đủ ${q.target.toLocaleString('vi-VN')} lượng để hoàn thành nhiệm vụ.`, 'danger');
        return { ok: false };
      }
      addMoney(sim, -q.target);
    } else if (q.kind === 'item') {
      const need = Math.max(1, Math.floor(q.target));
      const itemId = q.itemId;
      const itemName = (itemId && ITEMS[itemId]?.name) || itemId || 'vật phẩm';
      const have = countDaTauItemInBag(sim.bag, itemId);
      if (!itemId || !sim.bag || have < need) {
        w.hooks.notify(sim, `Thiếu vật phẩm nhiệm vụ (${have}/${need} ${itemName}).`, 'danger');
        return { ok: false };
      }
      const candidates: Array<{ slot: number; priced: number; q: number; magicLen: number }> = [];
      for (let i = 0; i < sim.bag.length; i++) {
        const it = sim.bag[i];
        if (!it || it.def !== itemId) continue;
        candidates.push({
          slot: i,
          priced: it.stallPrice ? 1 : 0,
          q: it.q ?? 0,
          magicLen: it.magic?.length ?? 0,
        });
      }
      candidates.sort((a, b) => a.priced - b.priced || a.q - b.q || a.magicLen - b.magicLen);
      for (let k = 0; k < need; k++) {
        sim.bag[candidates[k].slot] = null;
      }
      itemConsumed = true;
    } else if (q.kind === 'exp') {
      const gained = Math.max(q.progress ?? 0, Math.max(0, (sim.progress?.prog.exp ?? 0) - (q.startExp ?? 0)));
      if (gained < q.target) {
        w.hooks.notify(sim, `Cần tích lũy thêm ${(q.target - gained).toLocaleString('vi-VN')} EXP nữa.`, 'danger');
        return { ok: false };
      }
    } else if (q.progress < q.target) {
      w.hooks.notify(sim, `Tiến độ chưa đủ (${q.progress}/${q.target}).`, 'danger');
      return { ok: false };
    }

    const rewardExp = q.rewardExp;
    const rewardMoney = q.rewardMoney;
    act.daTau.active = null;
    act.daTau.completedToday++;
    act.daTau.streak++;
    act.daTau.totalCompleted++;
    this.saveCharActivities(sim, act);

    let invChanged = q.kind === 'money' || itemConsumed;
    const choice = rewardChoice === 'random'
      ? (['exp', 'money', 'item'] as const)[Math.floor(Math.random() * 3)]
      : rewardChoice;
    if (choice === 'exp') {
      gainExp(w, sim, rewardExp);
      w.hooks.notify(sim, `Hoàn thành Dã Tẩu! Nhận +${rewardExp.toLocaleString('vi-VN')} EXP.`, 'victory');
    } else if (choice === 'money') {
      addMoney(sim, rewardMoney);
      invChanged = true;
      w.hooks.notify(sim, `Hoàn thành Dã Tẩu! Nhận +${rewardMoney.toLocaleString('vi-VN')} lượng.`, 'victory');
    } else {
      const pieces = 3 + Math.floor(Math.random() * 4);
      giveBagItem(sim, SHXT_PIECE_ID, pieces);
      invChanged = true;
      w.hooks.notify(sim, `Hoàn thành Dã Tẩu! Nhận ${pieces} Mảnh Sơn Hà Xã Tắc.`, 'victory');
    }

    if (Math.random() < 0.15) {
      const stoneId = TAYTUY_STONE_IDS[Math.floor(Math.random() * TAYTUY_STONE_IDS.length)];
      if (giveBagItem(sim, stoneId, 1)) {
        invChanged = true;
        w.hooks.notify(sim, `Dã Tẩu tặng thêm 1 ${ITEMS[stoneId]?.name ?? stoneId}!`, 'victory');
      }
    }

    return { ok: true, invChanged };
  }

  private datauCancel(w: World, sim: Sim, now: number): { ok: boolean } {
    const act = this.getCharActivities(sim, now);
    if (!act.daTau.active) return { ok: false };
    if (sim.charId && act.daTau.active.mapId) {
      this.lastCancelledDaTauMap.set(sim.charId, act.daTau.active.mapId);
    }
    act.daTau.active = null;
    act.daTau.streak = 0;
    this.saveCharActivities(sim, act);
    w.hooks.notify(sim, 'Đã hủy nhiệm vụ Dã Tẩu (chuỗi nhiệm vụ trở về 0).', 'default');
    return { ok: true };
  }

  private datauCancelShxt(w: World, sim: Sim, now: number): { ok: boolean; invChanged?: boolean } {
    const act = this.getCharActivities(sim, now);
    if (!act.daTau.active) return { ok: false };
    if (!consumeBagItem(sim.bag, SHXT_PIECE_ID, DATAU_SHXT_CANCEL_COST)) {
      w.hooks.notify(sim, `Cần ${DATAU_SHXT_CANCEL_COST} Mảnh Sơn Hà Xã Tắc để hủy mà giữ nguyên chuỗi.`, 'danger');
      return { ok: false };
    }
    if (sim.charId && act.daTau.active.mapId) {
      this.lastCancelledDaTauMap.set(sim.charId, act.daTau.active.mapId);
    }
    act.daTau.active = null;
    this.saveCharActivities(sim, act);
    w.hooks.notify(sim, 'Đã dùng 100 Mảnh Sơn Hà Xã Tắc hủy nhiệm vụ (giữ nguyên chuỗi).', 'default');
    return { ok: true, invChanged: true };
  }

  /** Reset trạng thái & nhiệm vụ Dã Tẩu (mặc định toàn bộ; có thể lọc `botsOnly` và `activeOnly`) và đẩy lại state cho người đang online. */
  resetAllDaTau(opts?: { botsOnly?: boolean; activeOnly?: boolean }): { total: number; clearedActive: number; clearedHistory: number } {
    const botsOnly = Boolean(opts?.botsOnly);
    const activeOnly = Boolean(opts?.activeOnly);
    if (!botsOnly && !activeOnly) this.lastCancelledDaTauMap.clear();
    let total = 0;
    let clearedActive = 0;
    let clearedHistory = 0;
    for (const char of db.allCharacters()) {
      if (botsOnly && !char.bot) continue;
      total++;
      const dt = char.activities?.daTau;
      if (!dt) continue;
      if (dt.active) clearedActive++;
      if (!activeOnly && (dt.completedToday > 0 || dt.totalCompleted > 0 || dt.streak > 0 || (dt.claimedMilestones?.length ?? 0) > 0)) {
        clearedHistory++;
      }
      this.lastCancelledDaTauMap.delete(char.id);
      db.updateCharacter(char.id, {
        activities: {
          ...char.activities!,
          daTau: activeOnly
            ? { ...dt, active: null }
            : {
                active: null,
                completedToday: 0,
                streak: 0,
                totalCompleted: 0,
                claimedMilestones: [],
              },
        },
      });
    }
    db.flush();
    for (const w of this.worldsProvider()) {
      for (const sim of w.players.values()) this.pushToSim(sim);
    }
    return { total, clearedActive, clearedHistory };
  }

  private datauClaimMilestone(w: World, sim: Sim, milestone: number, now: number): { ok: boolean; invChanged?: boolean } {
    const spec = findDaTauMilestoneSpec(milestone);
    if (!spec) return { ok: false };
    const act = this.getCharActivities(sim, now);
    if (act.daTau.totalCompleted < spec.count) {
      w.hooks.notify(sim, `Cần tích lũy đủ ${spec.count} nhiệm vụ Dã Tẩu.`, 'danger');
      return { ok: false };
    }
    if (act.daTau.claimedMilestones.includes(spec.count)) {
      w.hooks.notify(sim, 'Bạn đã nhận mốc thưởng này rồi.', 'danger');
      return { ok: false };
    }
    let bonusGoldName = '';
    if (spec.classicSuite && sim.bag) {
      const pool = SUITES[spec.classicSuite] ?? [];
      if (pool.length) {
        const picked = pool[Math.floor(Math.random() * pool.length)];
        const piece = createGold(picked, newItemUid(), sim.stats?.luck ?? 5);
        if (!addToBag(sim.bag, piece)) {
          w.hooks.notify(sim, `Hành trang không đủ chỗ trống để nhận ${picked.name}.`, 'danger');
          return { ok: false };
        }
        bonusGoldName = picked.name;
      }
    }
    addMoney(sim, spec.money);
    giveBagItem(sim, SHXT_PIECE_ID, spec.shxtPieces);
    if (spec.elixirId) giveBagItem(sim, spec.elixirId, 1);
    if (spec.horseId) giveBagItem(sim, spec.horseId, 1);
    if (spec.tayTuyStones) {
      if (spec.tayTuyStones.tinhHong > 0) giveBagItem(sim, TINH_HONG_ID, spec.tayTuyStones.tinhHong);
      for (let i = 0; i < spec.tayTuyStones.thuyTinh; i++) {
        const tid = THUY_TINH_IDS[Math.floor(Math.random() * THUY_TINH_IDS.length)];
        giveBagItem(sim, tid, 1);
      }
    }
    act.daTau.claimedMilestones.push(spec.count);
    this.saveCharActivities(sim, act);
    if (bonusGoldName) {
      w.hooks.notify(sim, `Nhận thưởng mốc ${spec.count}: ${bonusGoldName}!`, 'victory');
    }
    this.announceAll(`${sim.a.name} đã đạt mốc ${spec.count} nhiệm vụ Dã Tẩu và nhận phần thưởng quý!`, 'victory');
    return { ok: true, invChanged: true };
  }

  // ==================== 3. CON SỐ MAY MẮN ====================

  private luckySpin(w: World, sim: Sim, numbers: number[], now: number): { ok: boolean; invChanged?: boolean } {
    const key = sim.charId || sim.id;
    const lastAt = this.luckyLastSpinAt.get(key) ?? 0;
    if (now - lastAt < LUCKY_SPIN_COOLDOWN_MS) {
      w.hooks.notify(sim, 'Vui lòng chờ giây lát trước khi quay lượt tiếp theo.', 'danger');
      return { ok: false };
    }

    const picks = normalizeLuckyPicks(numbers);
    if (numbers.length !== LUCKY_PICK_COUNT || picks.length !== LUCKY_PICK_COUNT) {
      w.hooks.notify(sim, `Vui lòng chọn đúng ${LUCKY_PICK_COUNT} số khác nhau từ 0 đến 9.`, 'danger');
      return { ok: false };
    }

    const usedItem = consumeBagItem(sim.bag, PHUQUY_CAMHAP_ID, 1);
    if (!usedItem) {
      if ((sim.money ?? 0) < LUCKY_BET_MONEY) {
        w.hooks.notify(sim, `Cần 1 Phú Quý Cẩm Hạp hoặc ${LUCKY_BET_MONEY.toLocaleString('vi-VN')} lượng để quay số.`, 'danger');
        return { ok: false };
      }
      sim.money = (sim.money ?? 0) - LUCKY_BET_MONEY;
    }

    this.luckyLastSpinAt.set(key, now);
    const results = drawLuckyNumbers();
    const hits = countLuckyMatches(picks, results);
    const reward = getLuckyReward(hits);

    if (reward.money > 0) addMoney(sim, reward.money);
    if (reward.exp > 0) gainExp(w, sim, reward.exp);
    if (reward.shxtPieces > 0) giveBagItem(sim, SHXT_PIECE_ID, reward.shxtPieces);

    const act = this.getCharActivities(sim, now);
    const totalSpins = act.luckyNumber.totalSpins + 1;
    act.luckyNumber = {
      spinsToday: act.luckyNumber.spinsToday + 1,
      totalSpins,
      totalWins: act.luckyNumber.totalWins + (hits > 0 ? 1 : 0),
      lastSpin: {
        spinId: totalSpins,
        spunAt: now,
        picks,
        results,
        hits,
        money: reward.money,
        exp: reward.exp,
        shxtPieces: reward.shxtPieces,
        usedItem,
      },
    };
    this.saveCharActivities(sim, act);

    if (hits === 0) {
      w.hooks.notify(sim, `Kết quả [${results.join(' - ')}]: chưa trùng số nào, chúc bạn may mắn lần sau!`, 'default');
    } else {
      const parts: string[] = [];
      if (reward.money > 0) parts.push(`${reward.money.toLocaleString('vi-VN')} lượng`);
      if (reward.exp > 0) parts.push(`${reward.exp.toLocaleString('vi-VN')} EXP`);
      if (reward.shxtPieces > 0) parts.push(`${reward.shxtPieces} Mảnh SHXT`);
      w.hooks.notify(sim, `${reward.label}! Nhận ${parts.join(' + ')}.`, 'victory');
      if (hits === LUCKY_PICK_COUNT) {
        this.announceAll(`${sim.a.name} vừa trúng Độc Đắc 3/3 số Thần Tài [${results.join(' - ')}]!`, 'victory');
      }
    }
    return { ok: true, invChanged: true };
  }

  // ==================== 4. PHONG LĂNG ĐỘ ====================

  startPhongLangDo(now = Date.now()): void {
    this.pldPhase = 'boarding';
    this.pldEndsAt = now + PLD_BOARDING_SEC * 1000;
    this.pldBoatSpawned.clear();
    this.pldBossSpawned.clear();
    this.pldNextWaveAt.clear();
    this.pldBossAlive = false;
    this.pldParticipants.clear();
    this.announceAll('Bến Phong Lăng Độ đã mở! Các hiệp sĩ hãy tới gặp Thuyền Phu (map 336) để lên thuyền.', 'victory', true);
    this.pushPldBoatPlayers(now);
  }

  private isPldLockedOnBoat(): boolean {
    return this.pldPhase === 'sailing' || this.pldPhase === 'arriving';
  }

  private pldBoatBlockedReason(): string {
    return this.isPldLockedOnBoat()
      ? 'Thuyền đang vượt sông, không thể rời thuyền hay chuyển bản đồ!'
      : 'Đang ở trên thuyền Phong Lăng Độ. Chỉ có thể chọn Xuống thuyền trong thời gian đếm ngược.';
  }

  private beginPldArrival(now: number): void {
    this.pldPhase = 'arriving';
    this.pldEndsAt = now + PLD_ARRIVING_SEC * 1000;
    this.pldBossAlive = false;
    const boatIds = availablePldBoatMapIds();
    for (const w of this.worldsProvider()) {
      if (boatIds.includes(w.meta.id)) {
        this.clearPldMonsters(w);
      }
    }
    this.announceAll('Hết thời gian vượt sông! Toàn bộ Thủy Tặc đã rút lui, thuyền sẽ cập bến bờ Bắc sau 5 giây.', 'victory');
    this.pushPldBoatPlayers(now);
  }

  private endPhongLangDo(): void {
    this.pldPhase = 'closed';
    this.pldEndsAt = 0;
    this.pldBossAlive = false;
    for (const w of this.worldsProvider()) {
      if (availablePldBoatMapIds().includes(w.meta.id)) {
        this.evacuatePldBoat(w, true);
      }
    }
    this.pldParticipants.clear();
    this.announceAll('Chuyến thuyền Phong Lăng Độ đã cập bến an toàn.', 'default');
  }

  private pldBoard(w: World, sim: Sim, boatIndex: number, now: number): { ok: boolean } {
    if (this.pldPhase !== 'boarding') {
      w.hooks.notify(sim, 'Hiện không phải thời gian lên thuyền Phong Lăng Độ.', 'danger');
      return { ok: false };
    }
    const level = sim.progress?.prog.level ?? sim.a.level;
    if (level < PLD_MIN_LEVEL) {
      w.hooks.notify(sim, `Trên thuyền thật sự rất nguy hiểm, cần đạt cấp ${PLD_MIN_LEVEL} mới có thể lên thuyền Phong Lăng Độ.`, 'danger');
      return { ok: false };
    }
    const boats = availablePldBoatMapIds();
    const mapId = boats[Math.max(0, Math.min(boats.length - 1, boatIndex))];
    const meta = MAPS[mapId];
    if (!meta) return { ok: false };
    const act = this.getCharActivities(sim, now);
    act.phongLangDo.runsToday++;
    this.saveCharActivities(sim, act);
    if (sim.charId) this.pldParticipants.add(sim.charId);
    w.hooks.transfer(
      sim,
      mapId,
      meta.raw.entry.x,
      meta.raw.entry.y,
      isPldTeamClusterTransition(w.meta.id, mapId) ? { keepTeam: true } : undefined,
    );
    return { ok: true };
  }

  private spawnPldWave(w: World, count: number, progress: number): void {
    const scale = pldWaveScaling(progress);
    const hp = Math.round(PLD_MOB_HP * scale.hpMul);
    const dmg: [number, number] = [Math.round(PLD_MOB_BASE_DAMAGE[0] * scale.dmgMul), Math.round(PLD_MOB_BASE_DAMAGE[1] * scale.dmgMul)];
    const exp = Math.round(PLD_MOB_EXP * scale.expMul);
    for (let i = 0; i < count; i++) {
      const element = PLD_ELEMENTS[this.pldElementCursor++ % PLD_ELEMENTS.length];
      const def: MonsterDef = {
        ...makeActivityMonsterDef(724, 'Thủy Tặc', PLD_MOB_SPRITE, element, 100, hp, exp, dmg, 0),
        attackCooldown: PLD_MOB_ATTACK_COOLDOWN,
        attackCycleMs: PLD_MOB_ATTACK_CYCLE_MS,
        hitRecover: PLD_MOB_CONTROL_REDUCTION.hurt,
        controlReduction: {
          cold: PLD_MOB_CONTROL_REDUCTION.cold,
          stun: PLD_MOB_CONTROL_REDUCTION.stun,
          poison: PLD_MOB_CONTROL_REDUCTION.poison,
        },
      };
      const rx = 0.2 + Math.random() * 0.6;
      const ry = 0.25 + Math.random() * 0.5;
      const [x, y] = nearestWalkable(w.grid, w.meta.raw.size.width * rx, w.meta.raw.size.height * ry);
      const id = `pld_${w.nextMonsterId++}`;
      const a = new Actor();
      Object.assign(a, {
        kind: 'monster', name: def.name, sprite: def.sprite, faction: '', series: def.element, level: def.level,
        x: Math.round(x), y: Math.round(y), dir: Math.floor(Math.random() * 8), anim: 'idle', animSeq: 0, jumpMs: 0, moveScale: 1,
        hp: def.hp, maxHp: def.hp, mp: 0, maxMp: 0, pk: 0, camp: '', team: '', boss: 0, scale: 1, protectedUntil: 0, mantle: -1,
      });
      const sim = makeSim(id, 'monster', a, def.element, def.speed);
      sim.hp = def.hp;
      sim.def = def;
      sim.skills = new Map([[BASIC_ATTACK, 1]]);
      sim.baseDamage = def.damage;
      sim.home = { x, y };
      sim.target = null;
      sim.nextAttack = 0;
      sim.wanderAt = w.now + 2000;
      sim.activityTag = { kind: 'pld', isBoss: false, boatMapId: w.meta.id };
      refreshMonsterCombat(sim);
      w.add(sim);
    }
  }

  private spawnPldBosses(w: World): void {
    const offsets: [number, number][] = [
      [0.38, 0.42],
      [0.62, 0.42],
      [0.38, 0.58],
      [0.62, 0.58],
    ];
    for (let i = 0; i < PLD_BOSS_COUNT; i++) {
      const element = PLD_ELEMENTS[(this.pldElementCursor + i) % PLD_ELEMENTS.length];
      const def: MonsterDef = {
        ...makeActivityMonsterDef(725, 'Thủy Tặc Đầu Lĩnh', PLD_BOSS_SPRITE, element, 100, PLD_BOSS_HP, PLD_BOSS_EXP, [PLD_BOSS_BASE_DAMAGE[0], PLD_BOSS_BASE_DAMAGE[1]], 1),
        vision: 520,
        leash: 900,
        attackCooldown: PLD_BOSS_ATTACK_COOLDOWN,
        attackCycleMs: PLD_BOSS_ATTACK_CYCLE_MS,
        hitRecover: PLD_BOSS_CONTROL_REDUCTION.hurt,
        controlReduction: {
          cold: PLD_BOSS_CONTROL_REDUCTION.cold,
          stun: PLD_BOSS_CONTROL_REDUCTION.stun,
          poison: PLD_BOSS_CONTROL_REDUCTION.poison,
        },
      };
      const [rx, ry] = offsets[i % offsets.length];
      const [x, y] = nearestWalkable(w.grid, w.meta.raw.size.width * rx, w.meta.raw.size.height * ry);
      const id = `pld_boss_${w.nextMonsterId++}`;
      const a = new Actor();
      Object.assign(a, {
        kind: 'monster', name: def.name, sprite: def.sprite, faction: '', series: def.element, level: def.level,
        x: Math.round(x), y: Math.round(y), dir: 1, anim: 'idle', animSeq: 0, jumpMs: 0, moveScale: 1,
        hp: def.hp, maxHp: def.hp, mp: 0, maxMp: 0, pk: 0, camp: '', team: '', boss: 1, scale: 1.15, protectedUntil: 0, mantle: -1,
      });
      const sim = makeSim(id, 'monster', a, def.element, def.speed);
      sim.hp = def.hp;
      sim.def = def;
      const skills = new Map<number, number>([[BASIC_ATTACK, 1]]);
      for (const sid of PLD_BOSS_9X_SKILLS[element]) {
        const sk = getSkill(sid);
        if (sk) skills.set(sid, Math.min(5, maxLevelOf(sk)));
      }
      sim.skills = skills;
      sim.baseDamage = def.damage;
      sim.home = { x, y };
      sim.target = null;
      sim.nextAttack = 0;
      sim.wanderAt = w.now + 2000;
      sim.activityTag = { kind: 'pld', isBoss: true, boatMapId: w.meta.id };
      refreshMonsterCombat(sim);
      w.add(sim);
    }
    this.pldBossAlive = true;
    w.hooks.announce(`${PLD_BOSS_COUNT} Boss Xanh Thủy Tặc Đầu Lĩnh đã xuất hiện trên thuyền Phong Lăng Độ!`, 'danger', true);
  }

  private clearPldMonsters(w: World): void {
    for (const sim of [...w.sims.values()]) {
      if (sim.activityTag?.kind === 'pld') w.removeSim(sim.id);
    }
  }

  private evacuatePldBoat(w: World, toNorthBank = false): void {
    for (const sim of [...w.sims.values()]) {
      if (sim.activityTag?.kind === 'pld') w.removeSim(sim.id);
      else if (sim.kind === 'player') {
        const dock = MAPS[PLD_DOCK_MAP_ID];
        if (dock) {
          const dest = toNorthBank ? PLD_NORTH_BANK_POS : dock.raw.entry;
          w.hooks.transfer(
            sim,
            PLD_DOCK_MAP_ID,
            dest.x,
            dest.y,
            isPldTeamClusterTransition(w.meta.id, PLD_DOCK_MAP_ID) ? { keepTeam: true } : undefined,
          );
        }
      }
    }
  }

  // ==================== 5. VƯỢT ẢI (THÁCH THỨC THỜI GIAN) ====================

  startVuotAiSignup(now = Date.now()): void {
    this.vuotAiPhase = 'signup';
    this.vuotAiSignupEndsAt = now + VUOTAI_SIGNUP_SEC * 1000;
    this.announceAll('Báo danh Vượt Ải (Thách Thức Thời Gian) đã mở! Gặp Nhiếp Thí Trần để vào ải.', 'victory', true);
  }

  resetVuotAiDaily(w: World, sim: Sim, now = w.now || Date.now()): boolean {
    const act = this.getCharActivities(sim, now);
    act.vuotAi.completedToday = 0;
    this.saveCharActivities(sim, act);
    w.hooks.notify(sim, `Đã đặt lại số lần Vượt Ải hôm nay về 0/${VUOTAI_MAX_PER_DAY}.`, 'victory');
    return true;
  }

  private vuotAiEnter(w: World, sim: Sim, now: number): { ok: boolean; invChanged?: boolean } {
    if (this.vuotAiPhase !== 'signup' && !devTools()) {
      w.hooks.notify(sim, 'Hiện chưa đến giờ báo danh Vượt Ải.', 'danger');
      return { ok: false };
    }
    const lv = sim.progress?.prog.level ?? 1;
    if (lv < VUOTAI_MIN_LEVEL) {
      w.hooks.notify(sim, `Cần đạt cấp ${VUOTAI_MIN_LEVEL} trở lên để tham gia Vượt Ải.`, 'danger');
      return { ok: false };
    }
    const act = this.getCharActivities(sim, now);
    if (act.vuotAi.completedToday >= VUOTAI_MAX_PER_DAY) {
      w.hooks.notify(sim, `Hôm nay đã đạt tối đa ${VUOTAI_MAX_PER_DAY} lượt Vượt Ải.`, 'danger');
      return { ok: false };
    }
    const memberIds = sim.charId ? getTeamMemberIds(sim.charId) : [];
    if (memberIds.length > VUOTAI_MAX_TEAM_SIZE) {
      w.hooks.notify(sim, `Tổ đội Vượt Ải tối đa ${VUOTAI_MAX_TEAM_SIZE} người.`, 'danger');
      return { ok: false };
    }
    if ((sim.money ?? 0) < VUOTAI_ENTRY_FEE) {
      w.hooks.notify(sim, `Không đủ ${VUOTAI_ENTRY_FEE.toLocaleString('vi-VN')} lượng phí báo danh Vượt Ải.`, 'danger');
      return { ok: false };
    }
    if (!consumeBagItem(sim.bag, SATTHU_GIAN_ID, 1)) {
      w.hooks.notify(sim, 'Cần có 1 Sát Thủ Giản trong hành trang để tham gia Vượt Ải.', 'danger');
      return { ok: false };
    }

    const candidates = availableVuotAiMapIds();
    const mapId = candidates.find(id => !this.vuotAiRooms.has(id));
    if (!mapId || !MAPS[mapId]) {
      giveBagItem(sim, SATTHU_GIAN_ID, 1);
      w.hooks.notify(sim, 'Tất cả phòng Vượt Ải hiện đang bận, vui lòng thử lại sau.', 'danger');
      return { ok: false };
    }

    addMoney(sim, -VUOTAI_ENTRY_FEE);
    const participants = new Set<string>();
    const playersToMove: Sim[] = [sim];
    const memberSet = new Set(memberIds);
    for (const world of this.worldsProvider()) {
      for (const s of world.sims.values()) {
        if (s.kind === 'player' && s.id !== sim.id && s.charId && memberSet.has(s.charId)) {
          playersToMove.push(s);
        }
      }
    }
    for (const p of playersToMove) {
      if (p.charId) participants.add(p.charId);
    }

    const room: VuotAiRoomState = {
      mapId,
      wave: 1,
      startedAt: now,
      expiresAt: now + VUOTAI_DURATION_SEC * 1000,
      nextWaveAt: now + 1500,
      finishedAt: 0,
      aliveMobIds: new Set(),
      participants,
    };
    this.vuotAiRooms.set(mapId, room);
    this.vuotAiPhase = 'running';

    const meta = MAPS[mapId];
    for (const p of playersToMove) {
      w.hooks.transfer(p, mapId, meta.raw.entry.x, meta.raw.entry.y);
    }
    return { ok: true, invChanged: true };
  }

  private pushVuotAiRoomPlayers(now = Date.now()): void {
    for (const w of this.worldsProvider()) {
      if (!this.vuotAiRooms.has(w.meta.id)) continue;
      for (const s of w.sims.values()) {
        if (s.kind === 'player') this.pushToSim(s, now);
      }
    }
  }

  private addVuotAiSkills(
    skills: Map<number, number>,
    element: Element,
    opts: { uses3x?: boolean; uses6x: boolean; uses9x?: boolean; uses120?: boolean; uses150?: boolean; multiSchool?: boolean },
  ): void {
    const addList = (ids: readonly number[], cap: number) => {
      for (const sid of ids) {
        const sk = getSkill(sid);
        if (sk) skills.set(sid, Math.min(cap, maxLevelOf(sk)));
      }
    };
    if (opts.uses3x) addList(VUOTAI_3X_SKILLS[element], 20);
    if (opts.uses6x) addList(VUOTAI_6X_SKILLS[element], 20);
    if (opts.uses9x) {
      addList(VUOTAI_9X_SKILLS[element], VUOTAI_SKILL_LEVEL_90_150);
      if (opts.multiSchool) {
        const genEl = VUOTAI_GENERATING_ELEMENT[element];
        addList(VUOTAI_9X_SKILLS[genEl], VUOTAI_SKILL_LEVEL_90_150);
      }
    }
    if (opts.uses120) addList(VUOTAI_120_SKILLS, 20);
    if (opts.uses150) addList(VUOTAI_150_SKILLS.slice(0, 4), VUOTAI_SKILL_LEVEL_90_150);
  }

  private spawnVuotAiWave(w: World, room: VuotAiRoomState): void {
    const spec = vuotAiWaveSpec(room.wave);
    const baseElement = VUOTAI_ELEMENTS[room.wave % VUOTAI_ELEMENTS.length];
    const cx = w.meta.raw.entry.x;
    const cy = w.meta.raw.entry.y;
    for (let i = 0; i < spec.count; i++) {
      const mobEl = room.wave >= 20 ? VUOTAI_ELEMENTS[i % VUOTAI_ELEMENTS.length] : baseElement;
      const def: MonsterDef = {
        ...makeActivityMonsterDef(
          1000 + room.wave,
          spec.name,
          spec.sprite,
          mobEl,
          spec.level,
          spec.hp,
          Math.round(spec.clearExp / Math.max(1, spec.count)),
          spec.damage,
          spec.isBoss && !spec.boss ? 1 : 0,
        ),
        resist: spec.resist,
        attackCooldown: spec.attackCooldown,
        attackCycleMs: spec.attackCycleMs,
        hitRecover: spec.hitRecover,
        controlReduction: { ...spec.controlReduction },
      };
      const ang = (Math.PI * 2 * i) / Math.max(1, spec.count);
      const dist = 180 + (i % 3) * 70;
      const [x, y] = nearestWalkable(w.grid, cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist * 0.6);
      const id = `va_${room.wave}_${w.nextMonsterId++}`;
      const a = new Actor();
      Object.assign(a, {
        kind: 'monster', name: def.name, sprite: def.sprite, faction: '', series: def.element, level: def.level,
        x: Math.round(x), y: Math.round(y), dir: 1, anim: 'idle', animSeq: 0, jumpMs: 0, moveScale: 1,
        hp: def.hp, maxHp: def.hp, mp: 0, maxMp: 0, pk: 0, camp: '', team: '', boss: def.boss, scale: spec.isBoss && !spec.boss ? 1.15 : 1, protectedUntil: 0, mantle: -1,
      });
      const sim = makeSim(id, 'monster', a, def.element, def.speed);
      sim.hp = def.hp;
      sim.def = def;
      const skills = new Map<number, number>([[BASIC_ATTACK, 1]]);
      this.addVuotAiSkills(skills, mobEl, { uses3x: spec.uses3x, uses6x: spec.uses6x });
      sim.skills = skills;
      sim.baseDamage = def.damage;
      sim.home = { x, y };
      sim.target = null;
      sim.nextAttack = 0;
      sim.wanderAt = w.now + 2000;
      sim.activityTag = { kind: 'vuotai', wave: room.wave, isBoss: Boolean(def.boss) };
      refreshMonsterCombat(sim);
      w.add(sim);
      room.aliveMobIds.add(id);
    }

    if (spec.boss) {
      const b = spec.boss;
      for (let i = 0; i < b.count; i++) {
        const bossEl = VUOTAI_ELEMENTS[(room.wave + i) % VUOTAI_ELEMENTS.length];
        const bossDef: MonsterDef = {
          ...makeActivityMonsterDef(
            1100 + room.wave,
            b.name,
            b.sprite,
            bossEl,
            b.level,
            b.hp,
            Math.round(spec.clearExp / 2),
            b.damage,
            b.bossTier,
          ),
          resist: b.resist,
          vision: 520,
          leash: 900,
          attackCooldown: b.attackCooldown,
          attackCycleMs: b.attackCycleMs,
          hitRecover: b.hitRecover,
          controlReduction: { ...b.controlReduction },
        };
        const [bx, by] = nearestWalkable(w.grid, cx + (i - (b.count - 1) / 2) * 140, cy - 120);
        const bid = `va_boss_${room.wave}_${w.nextMonsterId++}`;
        const ba = new Actor();
        Object.assign(ba, {
          kind: 'monster', name: bossDef.name, sprite: bossDef.sprite, faction: '', series: bossDef.element, level: bossDef.level,
          x: Math.round(bx), y: Math.round(by), dir: 1, anim: 'idle', animSeq: 0, jumpMs: 0, moveScale: 1,
          hp: bossDef.hp, maxHp: bossDef.hp, mp: 0, maxMp: 0, pk: 0, camp: '', team: '', boss: bossDef.boss, scale: b.bossTier >= 2 ? 1.25 : 1.15, protectedUntil: 0, mantle: -1,
        });
        const bSim = makeSim(bid, 'monster', ba, bossDef.element, bossDef.speed);
        bSim.hp = bossDef.hp;
        bSim.def = bossDef;
        const bSkills = new Map<number, number>([[BASIC_ATTACK, 1]]);
        this.addVuotAiSkills(bSkills, bossEl, {
          uses3x: true,
          uses6x: b.uses6x,
          uses9x: b.uses9x,
          uses120: b.uses120,
          uses150: b.uses150,
          multiSchool: room.wave >= 25,
        });
        bSim.skills = bSkills;
        bSim.baseDamage = bossDef.damage;
        bSim.home = { x: bx, y: by };
        bSim.target = null;
        bSim.nextAttack = 0;
        bSim.wanderAt = w.now + 2000;
        bSim.activityTag = { kind: 'vuotai', wave: room.wave, isBoss: true };
        refreshMonsterCombat(bSim);
        w.add(bSim);
        room.aliveMobIds.add(bid);
      }
    }

    w.hooks.announce(`Vượt Ải — Đợt ${room.wave}/${VUOTAI_TOTAL_WAVES}: ${spec.boss ? spec.boss.name : spec.name} đã xuất hiện!`, spec.boss ? 'danger' : 'default', Boolean(spec.boss));
    this.pushVuotAiRoomPlayers(w.now);
  }

  private dropVuotAiRewards(w: World, target: Sim, wave: number, isBoss: boolean, ownerId: string): void {
    const stonePool = wave >= 25
      ? [KIMO_THACH_ID, HUYENVIEN_THACH_ID, XICHLAN_THACH_ID, MINHPHUONG_THACH_ID]
      : [VANLOC_THACH_ID, HUYENVIEN_THACH_ID, KIMO_THACH_ID, TRANGBI_THACH_ID];

    const stoneCount = isBoss && wave >= 25 ? 3 : wave >= 25 ? 2 : 1;
    for (let i = 0; i < stoneCount; i++) {
      const stoneId = stonePool[Math.floor(Math.random() * stonePool.length)];
      const stone = makeItem(stoneId);
      if (stone) dropBattleItem(w, target.a.x, target.a.y, stone, ownerId);
    }

    const goldDefs = Object.values(ITEMS).filter(d => {
      if (!d.gold) return false;
      const tier = d.gold.tier;
      if (isBoss && wave >= 25) return tier === 'kimo' || tier === 'xichlan' || tier === 'minhphuong' || tier === 'huyenvien';
      return tier === 'vanloc' || tier === 'huyenvien' || tier === 'kimo';
    });
    const fallbackPool = goldDefs.length ? goldDefs : Object.values(ITEMS).filter(d => Boolean(d.gold));
    if (!fallbackPool.length) return;

    if (isBoss && wave >= 25) {
      const equipCount = wave === VUOTAI_TOTAL_WAVES ? 3 : 2;
      for (let i = 0; i < equipCount; i++) {
        const def = fallbackPool[Math.floor(Math.random() * fallbackPool.length)];
        // Boss ải 25+ rơi trang bị Hoàng Kim phẩm chất rất tốt (gq 8..10)
        const item = createGold(def, newItemUid(), 1000, () => 0.8 + Math.random() * 0.2);
        dropBattleItem(w, target.a.x, target.a.y, item, ownerId);
      }
    } else if (Math.random() < (wave >= 25 ? 0.45 : 0.25)) {
      const def = fallbackPool[Math.floor(Math.random() * fallbackPool.length)];
      const item = createGold(def, newItemUid(), wave >= 25 ? 300 : 100);
      dropBattleItem(w, target.a.x, target.a.y, item, ownerId);
    }
  }

  private onVuotAiWaveCleared(w: World, room: VuotAiRoomState): void {
    for (const sim of w.sims.values()) {
      if (sim.kind === 'player') {
        const exp = vuotAiWaveExp(room.wave, sim.progress?.prog.level ?? 80);
        gainExp(w, sim, exp);
        w.hooks.notify(sim, `Qua ải ${room.wave}/${VUOTAI_TOTAL_WAVES}! Nhận +${exp.toLocaleString('vi-VN')} EXP.`, 'victory');
      }
    }
    if (room.wave >= VUOTAI_TOTAL_WAVES) {
      this.finishVuotAiRoom(w, room, true);
    } else {
      room.wave++;
      room.nextWaveAt = w.now + 2500;
    }
  }

  private finishVuotAiRoom(w: World, room: VuotAiRoomState, cleared: boolean): void {
    if (room.finishedAt > 0) return;
    room.finishedAt = w.now + 4000;
    if (cleared) {
      const elapsedSec = Math.max(1, Math.round((w.now - room.startedAt) / 1000));
      for (const sim of w.sims.values()) {
        if (sim.kind !== 'player') continue;
        const bonusExp = vuotAiWaveExp(VUOTAI_TOTAL_WAVES, sim.progress?.prog.level ?? 80);
        const act = this.getCharActivities(sim, w.now);
        const isNewRecord = !act.vuotAi.bestSec || elapsedSec < act.vuotAi.bestSec;
        act.vuotAi.completedToday++;
        act.vuotAi.totalCleared++;
        if (isNewRecord) act.vuotAi.bestSec = elapsedSec;
        act.vuotAi.lastClear = {
          clearedAt: w.now,
          elapsedSec,
          totalWaves: VUOTAI_TOTAL_WAVES,
          bonusExp,
          isNewRecord,
        };
        this.saveCharActivities(sim, act);
      }
      this.announceAll(`Tổ đội đã hoàn thành ${VUOTAI_TOTAL_WAVES} ải Thách Thức Thời Gian trong ${elapsedSec} giây!`, 'victory', true);
    } else {
      w.hooks.announce('Đã hết thời gian 30 phút Vượt Ải!', 'danger', true);
    }
  }

  onLeaveVuotAi(charId: string, w?: World, now = Date.now(), skipTransferSelf = false): void {
    const roomsToCheck: VuotAiRoomState[] = [];
    if (w && this.vuotAiRooms.has(w.meta.id)) {
      roomsToCheck.push(this.vuotAiRooms.get(w.meta.id)!);
    }
    for (const room of this.vuotAiRooms.values()) {
      if (!roomsToCheck.includes(room)) roomsToCheck.push(room);
    }

    for (const room of roomsToCheck) {
      if (!room.participants.delete(charId)) continue;
      if (room.participants.size === 0) {
        let roomWorld = w?.meta.id === room.mapId ? w : undefined;
        if (!roomWorld) {
          for (const candidate of this.worldsProvider()) {
            if (candidate.meta.id === room.mapId) { roomWorld = candidate; break; }
          }
        }
        if (roomWorld) {
          this.evacuateVuotAiRoom(roomWorld, room, skipTransferSelf ? charId : undefined);
        } else {
          this.vuotAiRooms.delete(room.mapId);
          if (this.vuotAiRooms.size === 0 && this.vuotAiPhase === 'running') {
            this.vuotAiPhase = 'closed';
          }
        }
      }
      if (w) {
        for (const s of w.sims.values()) {
          if (s.kind === 'player' && s.charId === charId) {
            this.pushToSim(s, now);
            break;
          }
        }
      }
      break;
    }
  }

  private evacuateVuotAiRoom(w: World, room: VuotAiRoomState, skipCharId?: string): void {
    this.vuotAiRooms.delete(room.mapId);
    room.participants.clear();
    if (this.vuotAiRooms.size === 0 && this.vuotAiPhase === 'running') {
      this.vuotAiPhase = 'closed';
    }
    const town = MAPS[TOWN_MAP_ID];
    for (const sim of [...w.sims.values()]) {
      if (sim.activityTag?.kind === 'vuotai') w.removeSim(sim.id);
      else if (sim.kind === 'player' && (!skipCharId || sim.charId !== skipCharId)) {
        if (town) w.hooks.transfer(sim, TOWN_MAP_ID, town.raw.entry.x, town.raw.entry.y);
      }
    }
  }
}

export const activities = new ActivityManager();
