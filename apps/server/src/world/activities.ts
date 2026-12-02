import {
  DATAU_MAX_PER_DAY,
  DATAU_MILESTONES,
  DATAU_MIN_LEVEL,
  DATAU_SHXT_CANCEL_COST,
  ITEMS,
  LUCKY_BET_MONEY,
  LUCKY_DRAW_HOUR,
  LUCKY_DRAW_MINUTE,
  LUCKY_MAX_PICKS,
  LUCKY_REWARD_EXP,
  LUCKY_REWARD_MONEY,
  MAPS,
  PHUQUY_CAMHAP_ID,
  PLD_BOARDING_SEC,
  PLD_BOSS_EXP,
  PLD_BOSS_HP,
  PLD_BOSS_SPRITE,
  PLD_DOCK_MAP_ID,
  PLD_MOB_COUNT,
  PLD_MOB_EXP,
  PLD_MOB_HP,
  PLD_MOB_SPRITE,
  PLD_SAILING_SEC,
  PLD_SCHEDULE,
  SATTHU_BOSSES,
  SATTHU_BOSS_HP,
  SATTHU_BOSS_LEVEL,
  SATTHU_BY_ID,
  SATTHU_BY_MAP,
  SATTHU_EXP,
  SATTHU_GIAN_ID,
  SATTHU_MAX_PER_DAY,
  SATTHU_MIN_LEVEL,
  SATTHU_RESPAWN_MS,
  SHXT_PIECE_ID,
  TOWN_MAP_ID,
  VUOTAI_DURATION_SEC,
  VUOTAI_ENTRY_FEE,
  VUOTAI_MAX_PER_DAY,
  VUOTAI_MIN_LEVEL,
  VUOTAI_SCHEDULE,
  VUOTAI_SIGNUP_SEC,
  VUOTAI_TOTAL_WAVES,
  addToBag,
  availablePldBoatMapIds,
  availableVuotAiMapIds,
  countLuckyMatches,
  drawLuckyNumbers,
  formatDayKey,
  nearestWalkable,
  normalizeCharacterActivities,
  rollDaTauQuest,
  vuotAiWaveSpec,
  type ActivityActionMsg,
  type ActivityStateMsg,
  type Bag,
  type CharacterActivities,
  type Element,
  type LuckyNumberDbState,
  type MonsterDef,
  type NoticeTone,
  type PldPhase,
  type VuotAiPhase,
} from '@vltk/shared';
import { db } from '../account/db.js';
import { devTools } from '../env.js';
import { Actor } from '../net/schema.js';
import { BASIC_ATTACK, makeSim, type Sim } from './entity.js';
import { addMoney, makeItem } from './inventory.js';
import { gainExp } from './progress.js';
import { refreshMonsterCombat } from './systems/effects.js';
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
): MonsterDef {
  return {
    id,
    name,
    sprite,
    element,
    level,
    hp,
    damage,
    resist: 25,
    speed: 110,
    boss: boss || undefined,
    scale: boss >= 2 ? 1.15 : 1,
    skills: [[BASIC_ATTACK, 1]],
    vision: 320,
    leash: 900,
    attackCooldown: 1.2,
  };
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

  // Phong Lăng Độ
  private pldPhase: PldPhase = 'closed';
  private pldEndsAt = 0;
  private pldLastSlot = '';
  private pldBoatSpawned = new Set<number>();
  private pldBossSpawned = new Set<number>();
  private pldBossAlive = false;

  // Vượt Ải
  private vuotAiPhase: VuotAiPhase = 'closed';
  private vuotAiSignupEndsAt = 0;
  private vuotAiLastSlot = '';
  private vuotAiRooms = new Map<number, VuotAiRoomState>();

  // Lucky number auto-draw guard
  private luckyLastDrawDay = '';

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

  private announceAll(text: string, tone: NoticeTone = 'default'): void {
    for (const w of this.worldsProvider()) {
      w.hooks.announce(text, tone);
    }
  }

  private getCharActivities(sim: Sim, now = Date.now()): CharacterActivities {
    const dayKey = formatDayKey(now);
    const char = sim.charId ? db.getCharacter(sim.charId) : undefined;
    const norm = normalizeCharacterActivities(char?.activities, dayKey);
    if (char && (!char.activities || char.activities.dayKey !== dayKey)) {
      db.updateCharacter(char.id, { activities: norm });
    }
    return norm;
  }

  private saveCharActivities(sim: Sim, act: CharacterActivities): void {
    if (!sim.charId) return;
    db.updateCharacter(sim.charId, { activities: act });
    this.pushToSim(sim);
  }

  private getLuckyDb(now = Date.now()): LuckyNumberDbState {
    const dayKey = formatDayKey(now);
    const cur = db.getLuckyNumber();
    if (!cur) {
      const init: LuckyNumberDbState = { round: 1, dayKey, hasResult: false, results: [] };
      db.setLuckyNumber(init);
      return init;
    }
    if (cur.dayKey !== dayKey) {
      const next: LuckyNumberDbState = {
        round: cur.round,
        dayKey,
        hasResult: false,
        results: [],
        prevRound: cur.hasResult ? cur.round : cur.prevRound,
        prevResults: cur.hasResult ? cur.results : cur.prevResults,
      };
      db.setLuckyNumber(next);
      return next;
    }
    return cur;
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
    const lucky = this.getLuckyDb(now);
    const boatIds = availablePldBoatMapIds();
    let playersOnBoats = 0;
    for (const w of this.worldsProvider()) {
      if (boatIds.includes(w.meta.id)) {
        for (const s of w.sims.values()) if (s.kind === 'player') playersOnBoats++;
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
      lucky: {
        round: lucky.round,
        hasResult: lucky.hasResult,
        results: lucky.results,
        prevRound: lucky.prevRound,
        prevResults: lucky.prevResults,
        scheduleText: `${String(LUCKY_DRAW_HOUR).padStart(2, '0')}:${String(LUCKY_DRAW_MINUTE).padStart(2, '0')}`,
      },
      pld: {
        phase: this.pldPhase,
        remainSec: pldRemainSec,
        boatMapIds: boatIds,
        playersOnBoats,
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

  /** Chạy mỗi giây trên server để kích hoạt lịch 24h (Số May Mắn, Phong Lăng Độ, Vượt Ải). */
  tick(now = Date.now()): void {
    const d = new Date(now);
    const dayKey = formatDayKey(now);
    const slot = timeSlotKey(now);

    // 1. Con Số May Mắn: 16:45 quay thưởng
    if (d.getHours() === LUCKY_DRAW_HOUR && d.getMinutes() === LUCKY_DRAW_MINUTE && this.luckyLastDrawDay !== dayKey) {
      this.luckyLastDrawDay = dayKey;
      this.drawLuckyRound(now);
    }

    // 2. Phong Lăng Độ: chuyển pha & lịch 8 khung giờ
    if (this.pldPhase === 'closed' && PLD_SCHEDULE.includes(slot) && this.pldLastSlot !== `${dayKey}-${slot}`) {
      this.pldLastSlot = `${dayKey}-${slot}`;
      this.startPhongLangDo(now);
    } else if (this.pldPhase === 'boarding' && now >= this.pldEndsAt) {
      this.pldPhase = 'sailing';
      this.pldEndsAt = now + PLD_SAILING_SEC * 1000;
      this.pldBoatSpawned.clear();
      this.pldBossSpawned.clear();
      this.announceAll('Thuyền Phong Lăng Độ đã rời bến, quý hiệp khách xin ổn định chỗ ngồi!', 'default');
    } else if (this.pldPhase === 'sailing' && now >= this.pldEndsAt) {
      this.endPhongLangDo();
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
    }

    // 2. Phong Lăng Độ trên các map thuyền
    if (availablePldBoatMapIds().includes(w.meta.id)) {
      if (this.pldPhase === 'sailing') {
        if (!this.pldBoatSpawned.has(w.meta.id)) {
          this.pldBoatSpawned.add(w.meta.id);
          this.spawnPldWave(w);
        }
        const elapsed = PLD_SAILING_SEC * 1000 - Math.max(0, this.pldEndsAt - now);
        if (!this.pldBossSpawned.has(w.meta.id) && elapsed >= (PLD_SAILING_SEC * 1000) / 3) {
          this.pldBossSpawned.add(w.meta.id);
          this.spawnPldBoss(w);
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
    if (target.kind === 'monster' && target.activityTag) {
      const tag = target.activityTag;
      if (tag.kind === 'satthu' && tag.bossId) {
        this.satThuRespawns.set(tag.bossId, w.now + SATTHU_RESPAWN_MS);
        this.handleSatThuKill(w, tag.bossId, killer);
      } else if (tag.kind === 'pld') {
        if (tag.isBoss) {
          this.pldBossAlive = false;
          if (killer?.kind === 'player') {
            const act = this.getCharActivities(killer, w.now);
            act.phongLangDo.bossKills++;
            this.saveCharActivities(killer, act);
            gainExp(w, killer, PLD_BOSS_EXP);
            giveBagItem(killer, SHXT_PIECE_ID, 5);
            w.hooks.inventory(killer);
            w.hooks.notify(killer, `Hạ Thủy Tặc Đầu Lĩnh! Nhận ${PLD_BOSS_EXP.toLocaleString('vi-VN')} EXP & 5 Mảnh SHXT.`, 'victory');
            w.hooks.announce(`${killer.a.name} đã tiêu diệt Thủy Tặc Đầu Lĩnh trên Phong Lăng Độ!`, 'victory');
          }
        } else if (killer?.kind === 'player') {
          gainExp(w, killer, PLD_MOB_EXP);
        }
      } else if (tag.kind === 'vuotai') {
        const room = this.vuotAiRooms.get(w.meta.id);
        if (room) {
          room.aliveMobIds.delete(target.id);
          if (room.aliveMobIds.size === 0 && room.finishedAt === 0) {
            this.onVuotAiWaveCleared(w, room);
          }
        }
      }
    }

    // Dã Tẩu: tiến độ đánh quái / tìm Địa Đồ Chí / rớt mảnh SHXT
    if (target.kind === 'monster' && killer?.kind === 'player') {
      const act = this.getCharActivities(killer, w.now);
      const q = act.daTau.active;
      let changed = false;
      if (q) {
        if (q.kind === 'kill' && (!q.mapId || q.mapId === w.meta.id) && q.progress < q.target) {
          q.progress++;
          changed = true;
          if (q.progress >= q.target) {
            w.hooks.notify(killer, `Hoàn thành tiến độ Dã Tẩu (${q.progress}/${q.target})! Hãy trả nhiệm vụ.`, 'victory');
          }
        } else if (q.kind === 'map_find' && q.mapId === w.meta.id && q.progress < q.target && Math.random() < 0.45) {
          q.progress++;
          changed = true;
          w.hooks.notify(killer, `Tìm được Địa Đồ Chí (${q.progress}/${q.target})!`, 'victory');
          if (q.progress >= q.target) {
            w.hooks.notify(killer, `Hoàn thành tiến độ Dã Tẩu (${q.progress}/${q.target})! Hãy trả nhiệm vụ.`, 'victory');
          }
        }
      }
      if (Math.random() < 0.10 && giveBagItem(killer, SHXT_PIECE_ID, 1)) {
        w.hooks.inventory(killer);
        w.hooks.log(killer, 'item', 'Nhặt được 1 Mảnh Sơn Hà Xã Tắc.');
      }
      if (changed) this.saveCharActivities(killer, act);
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
        return this.satthuTeleport(w, sim, now);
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
      case 'luckyBet':
        return this.luckyBet(w, sim, msg.numbers ?? [], now);
      case 'luckyClaim':
        return this.luckyClaim(w, sim, now);
      case 'luckyDevDraw':
        if (!devTools()) { w.hooks.notify(sim, 'Chỉ dùng được khi bật DEV_TOOLS.', 'danger'); return { ok: false }; }
        this.drawLuckyRound(now);
        return { ok: true };
      case 'pldEnterDock': {
        const dock = MAPS[PLD_DOCK_MAP_ID];
        if (!dock) return { ok: false };
        const [x, y] = [dock.raw.entry.x, dock.raw.entry.y];
        w.hooks.transfer(sim, PLD_DOCK_MAP_ID, x, y);
        return { ok: true };
      }
      case 'pldBoard':
        return this.pldBoard(w, sim, msg.boatIndex ?? 0, now);
      case 'pldLeave': {
        const dock = MAPS[PLD_DOCK_MAP_ID];
        if (!dock) return { ok: false };
        w.hooks.transfer(sim, PLD_DOCK_MAP_ID, dock.raw.entry.x, dock.raw.entry.y);
        return { ok: true };
      }
      case 'pldDevStart':
        if (!devTools()) { w.hooks.notify(sim, 'Chỉ dùng được khi bật DEV_TOOLS.', 'danger'); return { ok: false }; }
        this.startPhongLangDo(now);
        return { ok: true };
      case 'vuotAiEnter':
        return this.vuotAiEnter(w, sim, now);
      case 'vuotAiLeave': {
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
    const def = makeActivityMonsterDef(
      9000 + spec.id,
      `${spec.name} (Sát Thủ)`,
      spec.sprite,
      spec.element,
      SATTHU_BOSS_LEVEL,
      SATTHU_BOSS_HP,
      SATTHU_EXP,
      [350, 520],
      1,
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

  private handleSatThuKill(w: World, bossId: number, killer?: Sim): void {
    if (!killer || killer.kind !== 'player') return;
    const candidates: Sim[] = [killer];
    if (killer.a.team) {
      for (const s of w.sims.values()) {
        if (s.kind === 'player' && s.id !== killer.id && s.a.team === killer.a.team) candidates.push(s);
      }
    }
    for (const p of candidates) {
      const act = this.getCharActivities(p, w.now);
      if (act.satThu.targetBossId !== bossId) continue;
      act.satThu.targetBossId = null;
      act.satThu.completedToday++;
      act.satThu.totalCompleted++;
      gainExp(w, p, SATTHU_EXP);
      const gotToken = giveBagItem(p, SATTHU_GIAN_ID, 1);
      if (gotToken) w.hooks.inventory(p);
      this.saveCharActivities(p, act);
      w.hooks.notify(
        p,
        `Hoàn thành Nhiệm vụ Sát Thủ! +${SATTHU_EXP.toLocaleString('vi-VN')} EXP${gotToken ? ' & 1 Sát Thủ Giản' : ' (hành trang đầy)'}.`,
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
      : SATTHU_BOSSES[Math.floor(Math.random() * SATTHU_BOSSES.length)];
    act.satThu.targetBossId = picked.id;
    this.saveCharActivities(sim, act);
    const mapName = MAPS[picked.mapId]?.name ?? `Map ${picked.mapId}`;
    w.hooks.notify(sim, `Đã nhận lệnh truy sát ${picked.name} tại ${mapName}!`, 'default');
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

  // ==================== 2. NHIỆM VỤ DÃ TẨU ====================

  private datauAccept(w: World, sim: Sim, now: number): { ok: boolean } {
    const lv = sim.progress?.prog.level ?? 1;
    if (lv < DATAU_MIN_LEVEL) {
      w.hooks.notify(sim, `Cần đạt cấp ${DATAU_MIN_LEVEL} trở lên để nhận nhiệm vụ Dã Tẩu.`, 'danger');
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
    const q = rollDaTauQuest(lv);
    if (q.kind === 'exp') q.startExp = sim.progress?.prog.exp ?? 0;
    act.daTau.active = q;
    this.saveCharActivities(sim, act);
    w.hooks.notify(sim, `Dã Tẩu giao nhiệm vụ: ${q.title}`, 'default');
    return { ok: true };
  }

  private datauComplete(w: World, sim: Sim, rewardChoice: 'exp' | 'money' | 'item' | 'random', now: number): { ok: boolean; invChanged?: boolean } {
    const act = this.getCharActivities(sim, now);
    const q = act.daTau.active;
    if (!q) {
      w.hooks.notify(sim, 'Hiện không có nhiệm vụ Dã Tẩu nào.', 'danger');
      return { ok: false };
    }
    if (q.kind === 'money') {
      if ((sim.money ?? 0) < q.target) {
        w.hooks.notify(sim, `Không đủ ${q.target.toLocaleString('vi-VN')} lượng để hoàn thành nhiệm vụ.`, 'danger');
        return { ok: false };
      }
      addMoney(sim, -q.target);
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

    let invChanged = q.kind === 'money';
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

    return { ok: true, invChanged };
  }

  private datauCancel(w: World, sim: Sim, now: number): { ok: boolean } {
    const act = this.getCharActivities(sim, now);
    if (!act.daTau.active) return { ok: false };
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
    act.daTau.active = null;
    this.saveCharActivities(sim, act);
    w.hooks.notify(sim, 'Đã dùng 100 Mảnh Sơn Hà Xã Tắc hủy nhiệm vụ (giữ nguyên chuỗi).', 'default');
    return { ok: true, invChanged: true };
  }

  private datauClaimMilestone(w: World, sim: Sim, milestone: number, now: number): { ok: boolean; invChanged?: boolean } {
    const spec = DATAU_MILESTONES.find(m => m.count === milestone);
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
    addMoney(sim, spec.money);
    giveBagItem(sim, SHXT_PIECE_ID, spec.shxtPieces);
    if (spec.elixirId) giveBagItem(sim, spec.elixirId, 1);
    if (spec.horseId) giveBagItem(sim, spec.horseId, 1);
    act.daTau.claimedMilestones.push(spec.count);
    this.saveCharActivities(sim, act);
    this.announceAll(`${sim.a.name} đã đạt mốc ${spec.count} nhiệm vụ Dã Tẩu và nhận phần thưởng quý!`, 'victory');
    return { ok: true, invChanged: true };
  }

  // ==================== 3. CON SỐ MAY MẮN ====================

  drawLuckyRound(now = Date.now()): LuckyNumberDbState {
    const cur = this.getLuckyDb(now);
    const results = drawLuckyNumbers();
    const next: LuckyNumberDbState = {
      round: cur.hasResult ? cur.round + 1 : cur.round,
      dayKey: formatDayKey(now),
      hasResult: true,
      results,
      prevRound: cur.hasResult ? cur.round : cur.prevRound,
      prevResults: cur.hasResult ? cur.results : cur.prevResults,
      drawnAt: now,
    };
    db.setLuckyNumber(next);
    this.announceAll(
      `Đã có kết quả Con Số May Mắn kỳ #${next.round}: [${results.map(n => String(n).padStart(2, '0')).join(', ')}]. Xem tại Thần Tài (Biện Kinh)!`,
      'victory',
    );
    for (const w of this.worldsProvider()) {
      for (const s of w.sims.values()) if (s.kind === 'player') this.pushToSim(s, now);
    }
    return next;
  }

  private luckyBet(w: World, sim: Sim, numbers: number[], now: number): { ok: boolean; invChanged?: boolean } {
    const clean = [...new Set(numbers.map(n => Math.floor(Number(n))).filter(n => Number.isInteger(n) && n >= 0 && n <= 99))];
    if (clean.length < 1 || clean.length > LUCKY_MAX_PICKS) {
      w.hooks.notify(sim, `Vui lòng chọn từ 1 đến ${LUCKY_MAX_PICKS} số khác nhau (00–99).`, 'danger');
      return { ok: false };
    }
    const lucky = this.getLuckyDb(now);
    const targetRound = lucky.hasResult ? lucky.round + 1 : lucky.round;
    const usedItem = consumeBagItem(sim.bag, PHUQUY_CAMHAP_ID, 1);
    if (!usedItem) {
      if ((sim.money ?? 0) < LUCKY_BET_MONEY) {
        w.hooks.notify(sim, `Cần 1 Phú Quý Cẩm Hạp hoặc ${LUCKY_BET_MONEY.toLocaleString('vi-VN')} lượng để dự đoán.`, 'danger');
        return { ok: false };
      }
      addMoney(sim, -LUCKY_BET_MONEY);
    }
    const act = this.getCharActivities(sim, now);
    act.luckyNumber = { round: targetRound, picks: clean.sort((a, b) => a - b), claimedRound: act.luckyNumber.claimedRound };
    this.saveCharActivities(sim, act);
    w.hooks.notify(
      sim,
      `Đã ghi bộ số [${act.luckyNumber.picks.map(n => String(n).padStart(2, '0')).join(', ')}] cho kỳ #${targetRound}.`,
      'default',
    );
    return { ok: true, invChanged: true };
  }

  private luckyClaim(w: World, sim: Sim, now: number): { ok: boolean; invChanged?: boolean } {
    const lucky = this.getLuckyDb(now);
    const act = this.getCharActivities(sim, now);
    if (!lucky.hasResult) {
      w.hooks.notify(sim, 'Kỳ hiện tại chưa quay số.', 'danger');
      return { ok: false };
    }
    if (act.luckyNumber.round !== lucky.round || !act.luckyNumber.picks.length) {
      w.hooks.notify(sim, `Bạn chưa đặt số cho kỳ #${lucky.round}.`, 'danger');
      return { ok: false };
    }
    if (act.luckyNumber.claimedRound === lucky.round) {
      w.hooks.notify(sim, 'Bạn đã nhận thưởng kỳ này rồi.', 'danger');
      return { ok: false };
    }
    const hits = countLuckyMatches(act.luckyNumber.picks, lucky.results);
    act.luckyNumber.claimedRound = lucky.round;
    this.saveCharActivities(sim, act);
    if (hits === 0) {
      w.hooks.notify(sim, 'Rất tiếc, không có số nào trùng khớp trong kỳ này.', 'default');
      return { ok: true };
    }
    const money = LUCKY_REWARD_MONEY[hits] ?? 0;
    const exp = LUCKY_REWARD_EXP[hits] ?? 0;
    if (money > 0) addMoney(sim, money);
    if (exp > 0) gainExp(w, sim, exp);
    w.hooks.notify(
      sim,
      `Chúc mừng trúng ${hits} số! Nhận ${money.toLocaleString('vi-VN')} lượng & ${exp.toLocaleString('vi-VN')} EXP.`,
      'victory',
    );
    return { ok: true, invChanged: money > 0 };
  }

  // ==================== 4. PHONG LĂNG ĐỘ ====================

  startPhongLangDo(now = Date.now()): void {
    this.pldPhase = 'boarding';
    this.pldEndsAt = now + PLD_BOARDING_SEC * 1000;
    this.pldBoatSpawned.clear();
    this.pldBossSpawned.clear();
    this.pldBossAlive = false;
    this.announceAll('Bến Phong Lăng Độ đã mở! Các hiệp sĩ hãy tới gặp Thuyền Phu (map 336) để lên thuyền.', 'victory');
  }

  private endPhongLangDo(): void {
    this.pldPhase = 'closed';
    this.pldEndsAt = 0;
    this.pldBossAlive = false;
    for (const w of this.worldsProvider()) {
      if (availablePldBoatMapIds().includes(w.meta.id)) {
        this.evacuatePldBoat(w);
      }
    }
    this.announceAll('Chuyến thuyền Phong Lăng Độ đã cập bến an toàn.', 'default');
  }

  private pldBoard(w: World, sim: Sim, boatIndex: number, now: number): { ok: boolean } {
    if (this.pldPhase !== 'boarding') {
      w.hooks.notify(sim, 'Hiện không phải thời gian lên thuyền Phong Lăng Độ.', 'danger');
      return { ok: false };
    }
    const boats = availablePldBoatMapIds();
    const mapId = boats[Math.max(0, Math.min(boats.length - 1, boatIndex))];
    const meta = MAPS[mapId];
    if (!meta) return { ok: false };
    const act = this.getCharActivities(sim, now);
    act.phongLangDo.runsToday++;
    this.saveCharActivities(sim, act);
    w.hooks.transfer(sim, mapId, meta.raw.entry.x, meta.raw.entry.y);
    return { ok: true };
  }

  private spawnPldWave(w: World): void {
    const def = makeActivityMonsterDef(724, 'Thủy Tặc', PLD_MOB_SPRITE, 'thuy', 100, PLD_MOB_HP, PLD_MOB_EXP, [220, 340], 0);
    for (let i = 0; i < PLD_MOB_COUNT; i++) {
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

  private spawnPldBoss(w: World): void {
    const def = makeActivityMonsterDef(725, 'Thủy Tặc Đầu Lĩnh', PLD_BOSS_SPRITE, 'thuy', 100, PLD_BOSS_HP, PLD_BOSS_EXP, [450, 680], 2);
    const [x, y] = nearestWalkable(w.grid, w.meta.raw.size.width * 0.5, w.meta.raw.size.height * 0.5);
    const id = `pld_boss_${w.nextMonsterId++}`;
    const a = new Actor();
    Object.assign(a, {
      kind: 'monster', name: def.name, sprite: def.sprite, faction: '', series: def.element, level: def.level,
      x: Math.round(x), y: Math.round(y), dir: 1, anim: 'idle', animSeq: 0, jumpMs: 0, moveScale: 1,
      hp: def.hp, maxHp: def.hp, mp: 0, maxMp: 0, pk: 0, camp: '', team: '', boss: 2, scale: 1.18, protectedUntil: 0, mantle: -1,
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
    sim.activityTag = { kind: 'pld', isBoss: true, boatMapId: w.meta.id };
    refreshMonsterCombat(sim);
    w.add(sim);
    this.pldBossAlive = true;
    w.hooks.announce('Thủy Tặc Đầu Lĩnh đã xuất hiện trên thuyền Phong Lăng Độ!', 'danger');
  }

  private evacuatePldBoat(w: World): void {
    for (const sim of [...w.sims.values()]) {
      if (sim.activityTag?.kind === 'pld') w.removeSim(sim.id);
      else if (sim.kind === 'player') {
        const dock = MAPS[PLD_DOCK_MAP_ID];
        if (dock) w.hooks.transfer(sim, PLD_DOCK_MAP_ID, dock.raw.entry.x, dock.raw.entry.y);
      }
    }
  }

  // ==================== 5. VƯỢT ẢI (THÁCH THỨC THỜI GIAN) ====================

  startVuotAiSignup(now = Date.now()): void {
    this.vuotAiPhase = 'signup';
    this.vuotAiSignupEndsAt = now + VUOTAI_SIGNUP_SEC * 1000;
    this.announceAll('Báo danh Vượt Ải (Thách Thức Thời Gian) đã mở! Gặp Nhiếp Thí Trần để vào ải.', 'victory');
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
    if (sim.a.team) {
      for (const s of w.sims.values()) {
        if (s.kind === 'player' && s.id !== sim.id && s.a.team === sim.a.team) playersToMove.push(s);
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

  private spawnVuotAiWave(w: World, room: VuotAiRoomState): void {
    const spec = vuotAiWaveSpec(room.wave);
    const def = makeActivityMonsterDef(
      1000 + room.wave,
      spec.name,
      spec.sprite,
      (['kim', 'moc', 'thuy', 'hoa', 'tho'] as const)[room.wave % 5],
      spec.level,
      spec.hp,
      Math.round(spec.clearExp / Math.max(1, spec.count)),
      [250 + room.wave * 8, 380 + room.wave * 10],
      spec.isBoss ? 1 : 0,
    );
    const cx = w.meta.raw.entry.x;
    const cy = w.meta.raw.entry.y;
    for (let i = 0; i < spec.count; i++) {
      const ang = (Math.PI * 2 * i) / Math.max(1, spec.count);
      const dist = 180 + (i % 3) * 70;
      const [x, y] = nearestWalkable(w.grid, cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist * 0.6);
      const id = `va_${room.wave}_${w.nextMonsterId++}`;
      const a = new Actor();
      Object.assign(a, {
        kind: 'monster', name: def.name, sprite: def.sprite, faction: '', series: def.element, level: def.level,
        x: Math.round(x), y: Math.round(y), dir: 1, anim: 'idle', animSeq: 0, jumpMs: 0, moveScale: 1,
        hp: def.hp, maxHp: def.hp, mp: 0, maxMp: 0, pk: 0, camp: '', team: '', boss: def.boss, scale: spec.isBoss ? 1.15 : 1, protectedUntil: 0, mantle: -1,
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
      sim.activityTag = { kind: 'vuotai', wave: room.wave, isBoss: spec.isBoss };
      refreshMonsterCombat(sim);
      w.add(sim);
      room.aliveMobIds.add(id);
    }
    w.hooks.announce(`Vượt Ải — Đợt ${room.wave}/${VUOTAI_TOTAL_WAVES}: ${spec.name} đã xuất hiện!`, 'default');
  }

  private onVuotAiWaveCleared(w: World, room: VuotAiRoomState): void {
    const spec = vuotAiWaveSpec(room.wave);
    for (const sim of w.sims.values()) {
      if (sim.kind === 'player') {
        gainExp(w, sim, spec.clearExp);
        w.hooks.notify(sim, `Qua ải ${room.wave}/${VUOTAI_TOTAL_WAVES}! Nhận +${spec.clearExp.toLocaleString('vi-VN')} EXP.`, 'victory');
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
      const bonusExp = vuotAiWaveSpec(VUOTAI_TOTAL_WAVES).clearExp;
      for (const sim of w.sims.values()) {
        if (sim.kind !== 'player') continue;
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
      this.announceAll(`Tổ đội đã hoàn thành ${VUOTAI_TOTAL_WAVES} ải Thách Thức Thời Gian trong ${elapsedSec} giây!`, 'victory');
    } else {
      w.hooks.announce('Đã hết thời gian 30 phút Vượt Ải!', 'danger');
    }
  }

  private evacuateVuotAiRoom(w: World, room: VuotAiRoomState): void {
    for (const sim of [...w.sims.values()]) {
      if (sim.activityTag?.kind === 'vuotai') w.removeSim(sim.id);
      else if (sim.kind === 'player') {
        const town = MAPS[TOWN_MAP_ID];
        if (town) w.hooks.transfer(sim, TOWN_MAP_ID, town.raw.entry.x, town.raw.entry.y);
      }
    }
    this.vuotAiRooms.delete(room.mapId);
    if (this.vuotAiRooms.size === 0 && this.vuotAiPhase === 'running') {
      this.vuotAiPhase = 'closed';
    }
  }
}

export const activities = new ActivityManager();
