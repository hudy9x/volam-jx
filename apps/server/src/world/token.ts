import {
  CAMP_NAMES, CANKHON_RING_ID, ELEMENT_NAMES, FACTIONS, GOLD_TIER_CONFIG, ITEMS, KIND_SLOTS, LEVEL, MAX_BAG_POTIONS, MAX_MONEY, MONSTERS, SATTHU_BOSSES, SATTHU_DAMAGE_MUL, SATTHU_HP_MUL, SATTHU_RESIST, SERIES_KEYS, TOKEN, TOKEN_BLUE_BOSS_LEVELS, TOKEN_ITEM, TOKEN_ITEM_ID, TRANGBI_LENH_ID, TRANGBI_THACH_ID, addToBag, bagPotionCount, campOf, canStandAt, classicGiftBoxForSuite, combatRulesAt, createGold, createItem, expToNext, factionAllowsGender, factionSuites, findPlace, getSkill,
  isTayTuyMap, isoDistance, itemDef, learnTiers, levelCap, maxLevelOf, monsterAt, monsterCurve, nearestWalkable, pointsAtLevel, roomFor, type Element, type GoldTier, type Item, type MonsterDef, type TokenBlueBossSpec, type TokenOp,
} from '@vltk/shared';
import { Actor } from '../net/schema.js';
import { db } from '../account/db.js';
import { invalidateRankingsCache } from '../account/rankingRoutes.js';
import { activities } from './activities.js';
import { BASIC_ATTACK, makeSim, type Sim } from './entity.js';
import { addMoney, makeItem, newItemUid, sellItems } from './inventory.js';
import { gainExp, refreshStats, unlockSkills, washPoints } from './progress.js';
import { AOI_ACTOR_ENTER } from './systems/aoi.js';
import { refreshMonsterCombat } from './systems/effects.js';
import { refreshCamp } from './teams.js';
import type { World } from './World.js';

// Lệnh bài (USER 2026-11-12; packages/shared/src/items/token.ts): every character carries one; its menu options run here.

export const RANKING_DISQUALIFYING_TOKEN_OPS: ReadonlySet<TokenOp> = new Set<TokenOp>([
  'level',
  'exp',
  'skills',
  'money',
  'gold',
  'classicGold',
  'trangbiThach',
  'vanlocMaterials',
  'huyenvienMaterials',
  'kimoMaterials',
  'ring',
  'tkAccum',
  'fortune',
  'horse150',
  'potionMax',
  'resetVuotAi',
  'spawnBlueBoss',
]);

/** Kiểm tra thao tác Lệnh bài có thuộc nhóm buff/hỗ trợ Dev làm mất tư cách Bảng xếp hạng hay không. */
export function isRankingDisqualifyingTokenOp(op: TokenOp): boolean {
  return RANKING_DISQUALIFYING_TOKEN_OPS.has(op);
}

/** Đánh dấu nhân vật ẩn khỏi mọi Bảng xếp hạng; trả về true chỉ ở lần đầu tiên chuyển trạng thái. */
export function markCharacterExcludedFromRankings(charId: string): boolean {
  const char = db.getCharacter(charId);
  if (!char || char.excludeFromRankings) return false;
  db.updateCharacter(charId, { excludeFromRankings: true });
  invalidateRankingsCache();
  return true;
}

/** Give the lệnh bài back when the character has none (bag or worn); false when the bag is full. */
export function ensureToken(sim: Sim): boolean {
  if (sim.bag?.some(it => it?.def === TOKEN_ITEM.id) || sim.bagSpill?.some(it => it.def === TOKEN_ITEM.id)) return false;
  return addToBag(sim.bag!, { uid: newItemUid(), def: TOKEN_ITEM.id });
}

/** One option of the lệnh bài menu (the character must carry it). Returns true when the inventory changed. */
export function useToken(
  w: World,
  sim: Sim,
  op: TokenOp,
  suite?: number,
  faction?: string,
  fortune?: number | null,
  boss?: Partial<TokenBlueBossSpec>,
): boolean {
  if (sim.dead || !sim.progress) return false;
  if (!sim.bag?.some(it => it?.def === TOKEN_ITEM_ID)) { w.hooks.notify(sim, 'Không có Lệnh bài GM trong hành trang.'); return false; }
  const p = sim.progress.prog;
  switch (op) {
    case 'level': {
      const to = Math.min(LEVEL.max, TOKEN.level);
      if (p.level >= to) { w.hooks.notify(sim, `Đã đạt cấp ${p.level}.`); return false; }
      while (p.level < to) if (!gainExp(w, sim, expToNext(p.level) - p.exp)) break;
      return false;
    }
    case 'exp': {
      const gain = TOKEN.expMin + Math.floor(Math.random() * (TOKEN.expMax - TOKEN.expMin + 1));
      w.hooks.notify(sim, `Nhận được ${gain.toLocaleString('vi-VN')} điểm kinh nghiệm.`);
      gainExp(w, sim, gain);
      return false;
    }
    case 'skills':
      learnTierSkills(w, sim);
      return false;
    case 'money': {
      if ((sim.money ?? 0) >= MAX_MONEY) { w.hooks.notify(sim, 'Ngân lượng đã đầy.'); return false; }
      addMoney(sim, TOKEN.money);
      w.hooks.notify(sim, `Nhận được ${TOKEN.money / 10_000} vạn lượng.`);
      return true;
    }
    case 'tkAccum': {
      if (!sim.charId) return false;
      const char = db.getCharacter(sim.charId);
      if (!char) return false;
      const next = Math.max(0, Math.floor(char.tkAccum ?? 0)) + TOKEN.tkAccum;
      db.updateCharacter(sim.charId, { tkAccum: next });
      w.hooks.notify(sim, `Nhận được ${TOKEN.tkAccum.toLocaleString('vi-VN')} điểm tích lũy Tống Kim (hiện có ${next.toLocaleString('vi-VN')}).`);
      return false;
    }
    case 'resetVuotAi':
      activities.resetVuotAiDaily(w, sim);
      return false;
    case 'fortune': {
      if (fortune === null || fortune === undefined || (typeof fortune === 'number' && fortune < 0)) {
        sim.fortuneOverride = undefined;
        refreshStats(sim);
        w.hooks.progress(sim);
        w.hooks.notify(sim, `Đã trả Tài phú về mặc định theo trang bị (hiện tại: ${(sim.fortune ?? 0).toLocaleString('vi-VN')}).`);
        return false;
      }
      if (!Number.isFinite(fortune)) return false;
      const next = Math.max(0, Math.min(TOKEN.fortuneMax, Math.floor(fortune)));
      sim.fortuneOverride = next;
      refreshStats(sim);
      w.hooks.progress(sim);
      w.hooks.notify(sim, `Đã đặt điểm Tài phú thành ${next.toLocaleString('vi-VN')}.`);
      return false;
    }
    case 'gold':
      return giveSuite(w, sim, Number(suite));
    case 'classicGold':
      return giveClassicGiftBox(w, sim, Number(suite));
    case 'trangbiThach':
      return giveTrangBiMaterials(w, sim, TOKEN.trangbiLenhQty, TOKEN.trangbiThachQty);
    case 'vanlocMaterials':
      return giveTierMaterials(w, sim, 'vanloc', TOKEN.vanlocLenhQty, TOKEN.vanlocThachQty);
    case 'huyenvienMaterials':
      return giveTierMaterials(w, sim, 'huyenvien', TOKEN.huyenvienLenhQty, TOKEN.huyenvienThachQty);
    case 'kimoMaterials':
      return giveTierMaterials(w, sim, 'kimo', TOKEN.kimoLenhQty, TOKEN.kimoThachQty);
    case 'faction':
      return changeFaction(w, sim, String(faction ?? ''));
    case 'gender':
      return changeGender(w, sim);
    case 'ring': {
      const made = makeItem(CANKHON_RING_ID);
      if (!made || !addToBag(sim.bag!, made)) { w.hooks.notify(sim, 'Hành trang không đủ chỗ.'); return false; }
      w.hooks.notify(sim, 'Nhận được Càn Khôn Giới Chỉ.');
      return true;
    }
    case 'horse150': {
      const defId = TOKEN.horsePool[Math.floor(Math.random() * TOKEN.horsePool.length)];
      const def = ITEMS[defId];
      const made = makeItem(defId);
      if (!def || !made || !addToBag(sim.bag!, made)) { w.hooks.notify(sim, 'Hành trang không đủ chỗ.'); return false; }
      w.hooks.notify(sim, `Nhận được ngựa ${def.name}.`);
      return true;
    }
    case 'potionMax': {
      const def = ITEMS[TOKEN.potionId];
      if (!def) return false;
      const room = roomFor(sim.bag!, def, TOKEN.potionMax);
      if (room <= 0) {
        w.hooks.notify(
          sim,
          bagPotionCount(sim.bag!) >= MAX_BAG_POTIONS
            ? `Hành trang đã đạt tối đa ${MAX_BAG_POTIONS} bình thuốc.`
            : 'Hành trang không đủ chỗ.',
        );
        return false;
      }
      addToBag(sim.bag!, { uid: newItemUid(), def: TOKEN.potionId, qty: room });
      w.hooks.notify(sim, `Nhận được ${room} × ${def.name}.`);
      return true;
    }
    case 'washPotential':
    case 'washSkills':
      washPoints(w, sim, op === 'washPotential' ? 'potential' : 'skills');
      return false;
    case 'graduate':
      return toggleGraduate(w, sim);
    case 'sellAllEquip':
      return sellAllBagEquip(w, sim, false);
    case 'sellAllEquipAndTk':
      return sellAllBagEquip(w, sim, true);
    case 'arrangeBots':
      arrangeVisibleBots(w, sim);
      return false;
    case 'spawnBlueBoss':
      spawnGmBlueBosses(w, sim, boss);
      return false;
  }
  return false;
}

/** Sắp xếp lại vị trí các bot đang đứng trong phạm vi nhìn thấy của người chơi, không đè lên nhau và tránh xa portal. */
export function arrangeVisibleBots(w: World, sim: Sim): number {
  const bots: { bot: Sim; dist: number }[] = [];
  for (const s of w.sims.values()) {
    if (s === sim || s.kind !== 'player' || s.dead || !s.charId) continue;
    if (!db.getCharacter(s.charId)?.bot) continue;
    const dist = isoDistance(sim.a.x, sim.a.y, s.a.x, s.a.y);
    if (dist <= AOI_ACTOR_ENTER) bots.push({ bot: s, dist });
  }
  if (!bots.length) {
    w.hooks.notify(sim, 'Không có bot nào trong phạm vi nhìn thấy.');
    return 0;
  }
  bots.sort((a, b) => a.dist - b.dist);

  const portals = w.meta?.portals ?? [];
  const stepX = 112;
  const stepY = 56;
  const maxRadius = 1200;
  const cols = Math.ceil(maxRadius / stepX);
  const rows = Math.ceil(maxRadius / stepY);
  const candidates: { x: number; y: number; dist: number }[] = [];

  for (let iy = -rows; iy <= rows; iy++) {
    for (let ix = -cols; ix <= cols; ix++) {
      const x = Math.round(sim.a.x + ix * stepX);
      const y = Math.round(sim.a.y + iy * stepY);
      const dist = isoDistance(sim.a.x, sim.a.y, x, y);
      if (dist < 96 || dist > maxRadius) continue;
      if (!canStandAt(w.grid, x, y)) continue;
      if (portals.some(p => isoDistance(x, y, p.x, p.y) <= Math.max(p.radius, 64) + 260)) continue;
      candidates.push({ x, y, dist });
    }
  }
  candidates.sort((a, b) => a.dist - b.dist);

  const placed: { x: number; y: number }[] = [];
  let moved = 0;
  for (const { bot } of bots) {
    const spot = candidates.find(c => placed.every(p => isoDistance(c.x, c.y, p.x, p.y) >= 96));
    if (!spot) break;
    placed.push({ x: spot.x, y: spot.y });
    bot.a.x = spot.x;
    bot.a.y = spot.y;
    bot.path = [];
    if (bot.charId) db.updateCharacter(bot.charId, { mapId: w.meta.id, x: spot.x, y: spot.y });
    moved++;
  }
  w.hooks.notify(sim, `Đã sắp xếp lại ${moved}/${bots.length} bot xung quanh (tránh cổng chuyển map).`);
  return moved;
}

/** Bán toàn bộ trang bị (và tùy chọn vật phẩm Tống Kim) đang nằm trong Hành trang. */
function sellAllBagEquip(w: World, sim: Sim, includeTk: boolean): boolean {
  if (sim.a.stallTitle) { w.hooks.notify(sim, 'Hãy ngưng bày bán trước khi bán trang bị.'); return false; }
  const bag = sim.bag;
  if (!bag) return false;
  const indices: number[] = [];
  for (let i = 0; i < bag.length; i++) {
    const def = itemDef(bag[i]);
    if (def && (KIND_SLOTS[def.kind].length > 0 || (includeTk && !!def.tkItem))) indices.push(i);
  }
  if (!indices.length) {
    w.hooks.notify(sim, includeTk ? 'Không có trang bị hoặc vật phẩm Tống Kim nào trong hành trang để bán.' : 'Không có trang bị nào trong hành trang để bán.');
    return false;
  }
  return sellItems(w, sim, indices);
}

/** Cấp Trang Bị Lệnh & Trang Bị Thạch (dùng chung cho mọi bậc Hoàng Kim) vào hành trang. */
function giveTrangBiMaterials(w: World, sim: Sim, lenhQty: number, thachQty: number): boolean {
  const lenhDef = ITEMS[TRANGBI_LENH_ID];
  const thachDef = ITEMS[TRANGBI_THACH_ID];
  if (!lenhDef || !thachDef) return false;
  const copy = sim.bag!.map(it => (it ? { ...it } : null));
  const lenhItem = createItem(lenhDef, newItemUid());
  lenhItem.qty = lenhQty;
  const thachItem = createItem(thachDef, newItemUid());
  thachItem.qty = thachQty;
  if (!addToBag(copy, lenhItem) || !addToBag(copy, thachItem)) {
    w.hooks.notify(sim, 'Hành trang không đủ chỗ.');
    return false;
  }
  addToBag(sim.bag!, { ...lenhItem, uid: newItemUid() });
  addToBag(sim.bag!, { ...thachItem, uid: newItemUid() });
  w.hooks.notify(sim, `Nhận được ${lenhQty} × ${lenhDef.name} và ${thachQty} × ${thachDef.name}.`);
  return true;
}

/** Cấp Lệnh & Bảo Thạch của bậc Hoàng Kim tương ứng vào hành trang. */
function giveTierMaterials(w: World, sim: Sim, tier: GoldTier, lenhQty: number, thachQty: number): boolean {
  const cfg = GOLD_TIER_CONFIG[tier];
  const lenhDef = ITEMS[cfg.tokenId];
  const thachDef = ITEMS[cfg.stoneId];
  if (!lenhDef || !thachDef) return false;
  const copy = sim.bag!.map(it => (it ? { ...it } : null));
  const lenhItem = createItem(lenhDef, newItemUid());
  lenhItem.qty = lenhQty;
  const thachItem = createItem(thachDef, newItemUid());
  thachItem.qty = thachQty;
  if (!addToBag(copy, lenhItem) || !addToBag(copy, thachItem)) {
    w.hooks.notify(sim, 'Hành trang không đủ chỗ.');
    return false;
  }
  addToBag(sim.bag!, { ...lenhItem, uid: newItemUid() });
  addToBag(sim.bag!, { ...thachItem, uid: newItemUid() });
  w.hooks.notify(sim, `Nhận được ${lenhQty} × ${cfg.tokenName} và ${thachQty} × ${cfg.stoneName}.`);
  return true;
}

/** Xuất sư (camp 'free', red name colour) / trở về trận doanh môn phái. */
function toggleGraduate(w: World, sim: Sim): boolean {
  if (!sim.a.faction) { w.hooks.notify(sim, 'Phải gia nhập môn phái trước.'); return false; }
  sim.graduated = !sim.graduated;
  refreshCamp(sim);
  if (sim.graduated) {
    w.hooks.notify(sim, 'Đã xuất sư (màu đỏ — trận doanh Xuất sư).');
  } else {
    const camp = campOf(sim.a.faction, false);
    w.hooks.notify(sim, `Đã trở về trận doanh ${CAMP_NAMES[camp]} (${FACTIONS[sim.a.faction]?.name ?? sim.a.faction}).`);
  }
  return false;
}

/**
 * Raises the character to level 150 (if below) and learns every skill of the faction's 90 / 120 / 150 tiers
 * at the highest level allowed (skills/core/learning.ts levelCap) — no bí kíp, no thục luyện.
 */
function learnTierSkills(w: World, sim: Sim): void {
  if (!sim.a.faction) { w.hooks.notify(sim, 'Phải gia nhập môn phái trước.'); return; }
  const p = sim.progress!.prog;
  const targetLv = Math.min(LEVEL.max, TOKEN.level);
  if (p.level < targetLv) {
    while (p.level < targetLv) if (!gainExp(w, sim, expToNext(p.level) - p.exp)) break;
  }
  const level = p.level;
  const ids = learnTiers(sim.a.faction)
    .filter(t => (TOKEN.tiers as readonly number[]).includes(t.level) && t.label.startsWith('Cấp'))
    .flatMap(t => t.skills);
  const names: string[] = [];
  let low = 0;
  for (const id of ids) {
    const s = getSkill(id);
    if (!s) continue;
    const cap = levelCap(s, level);
    if (cap < 1) { low++; continue; }
    if ((sim.skills.get(id) ?? 0) >= cap) continue;
    sim.skills.set(id, cap);
    sim.progress!.skillExp.delete(id);
    names.push(`${s.name} (${cap})`);
  }
  if (names.length) {
    refreshStats(sim);
    w.hooks.skills(sim);
    w.hooks.notify(sim, `Đã học: ${names.join(', ')}.`);
  } else w.hooks.notify(sim, 'Không còn kỹ năng cấp 90 / 120 / 150 nào để học thêm.');
  if (low) w.hooks.notify(sim, `${low} kỹ năng chưa đủ cấp nhân vật để học (thăng cấp rồi dùng lại).`);
}

/** A whole hoàng kim môn phái set of the own faction (5 pieces, rolled with the character's luck) into the bag. */
function giveSuite(w: World, sim: Sim, suite: number): boolean {
  if (!sim.a.faction) { w.hooks.notify(sim, 'Phải gia nhập môn phái trước.'); return false; }
  const set = factionSuites(sim.a.faction, sim.a.gender, true).find(s => s.suite === suite);
  if (!set) { w.hooks.notify(sim, 'Bộ trang bị không thuộc môn phái của bạn.'); return false; }
  const bag = sim.bag!;
  const copy = [...bag];
  const pieces: Item[] = set.pieces.map(def => createGold(def, newItemUid(), sim.stats?.luck ?? 5));
  for (const it of pieces) {
    const at = findPlace(copy, set.pieces.find(d => d.id === it.def));
    if (at < 0) { w.hooks.notify(sim, `Hành trang (cả rương) không đủ chỗ cho ${pieces.length} món.`); return false; }
    copy[at] = it;
  }
  for (const it of pieces) addToBag(bag, it);
  w.hooks.notify(sim, `Nhận được bộ ${set.name} (${pieces.length} món).`);
  return true;
}

/** Cấp Lễ bao trang bị cổ điển (Thiên Hoàng / Kim Phong / Hiệp Cốt / Nhu Tình) vào hành trang để test. */
function giveClassicGiftBox(w: World, sim: Sim, suite: number): boolean {
  const def = classicGiftBoxForSuite(suite);
  if (!def) { w.hooks.notify(sim, 'Lễ bao trang bị không hợp lệ.'); return false; }
  const made = makeItem(def.id);
  if (!made || !addToBag(sim.bag!, made)) {
    w.hooks.notify(sim, 'Hành trang không đủ chỗ.');
    return false;
  }
  w.hooks.notify(sim, `Nhận được ${def.name} (nhấn chuột phải trong hành trang để mở).`);
  return true;
}

/**
 * Potential and skill points back to their defaults (every point the level gave, unspent), skills of the faction learned
 * again from scratch (start levels; tiers 90 / 120 / 150 need bí kíp again). Items and level stay.
 */
function resetPoints(sim: Sim): void {
  const p = sim.progress!.prog;
  const pts = pointsAtLevel(p.level);
  p.added = { str: 0, dex: 0, vit: 0, eng: 0 };
  p.potentialPoints = pts.potential;
  p.skillPoints = pts.skill;
  sim.skills.clear();
  sim.lockedSkills?.clear();
  sim.progress!.skillExp.clear();
  unlockSkills(sim);
  refreshStats(sim, true);
}

/** Đổi phái: any faction that takes the character's sex (the hệ becomes the faction's); level ≥ the joining level. */
function changeFaction(w: World, sim: Sim, faction: string): boolean {
  const f = FACTIONS[faction];
  if (!f) { w.hooks.notify(sim, 'Môn phái không tồn tại.'); return false; }
  if (faction === sim.a.faction) { w.hooks.notify(sim, `Đang ở ${f.name}.`); return false; }
  if (sim.progress!.prog.level < LEVEL.factionJoin) { w.hooks.notify(sim, `Cần đạt cấp ${LEVEL.factionJoin}.`); return false; }
  if (!factionAllowsGender(faction, sim.a.gender as never)) { w.hooks.notify(sim, `${f.name} chỉ nhận đệ tử ${f.gender === 'male' ? 'nam' : 'nữ'}.`); return false; }
  sim.a.faction = faction;
  sim.graduated = false;
  sim.progress!.series = f.element as Element;
  refreshCamp(sim);
  resetPoints(sim);
  w.hooks.notify(sim, `Đã chuyển sang ${f.name}. Điểm tiềm năng và kỹ năng đã trả về để cộng lại.`);
  w.hooks.progress(sim);
  w.hooks.skills(sim);
  return true;
}

/** Đổi giới tính: refused when the faction takes only the current sex (change faction first). */
function changeGender(w: World, sim: Sim): boolean {
  const next = sim.a.gender === 'female' ? 'male' : 'female';
  const f = FACTIONS[sim.a.faction];
  if (f && !factionAllowsGender(f.id, next as never)) { w.hooks.notify(sim, `${f.name} chỉ nhận đệ tử ${f.gender === 'male' ? 'nam' : 'nữ'}: đổi phái trước.`); return false; }
  sim.a.gender = next;
  resetPoints(sim);
  w.hooks.notify(sim, `Đã đổi sang nhân vật ${next === 'female' ? 'nữ' : 'nam'}. Điểm tiềm năng và kỹ năng đã trả về để cộng lại.`);
  w.hooks.progress(sim);
  w.hooks.skills(sim);
  return true;
}

function normalizeBlueBossLevel(raw?: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 90;
  let best: number = TOKEN_BLUE_BOSS_LEVELS[0];
  let bestDiff = Math.abs(n - best);
  for (const lv of TOKEN_BLUE_BOSS_LEVELS) {
    const diff = Math.abs(n - lv);
    if (diff < bestDiff) {
      best = lv;
      bestDiff = diff;
    }
  }
  return best;
}

/**
 * Gọi Boss Xanh hoặc Boss Sát Thủ xung quanh nhân vật từ Lệnh bài GM.
 * Chỉ gọi được ngoài thành (không safe, không phải Đảo Tẩy Tủy); quái có `gmSummoned = true` (không hồi sinh, chết vẫn rơi đồ & EXP).
 */
export function spawnGmBlueBosses(w: World, sim: Sim, raw?: Partial<TokenBlueBossSpec>): number {
  if (combatRulesAt(w.meta, sim.a, w.rules).safe || isTayTuyMap(w.meta.id)) {
    w.hooks.notify(sim, 'Không thể gọi Boss Xanh trong vùng an toàn hoặc Đảo Tẩy Tủy. Hãy ra ngoài thành.');
    return 0;
  }

  const kind = raw?.kind === 'satthu' ? 'satthu' : 'blue';
  const level = normalizeBlueBossLevel(raw?.level);
  const rawEl = raw?.element;
  const element = rawEl && (SERIES_KEYS as readonly string[]).includes(rawEl) ? rawEl as Element : 'random';
  const reqCount = Math.floor(Number(raw?.count ?? TOKEN.blueBossDefaultCount));
  const count = Math.max(1, Math.min(TOKEN.blueBossMaxCount, Number.isFinite(reqCount) ? reqCount : TOKEN.blueBossDefaultCount));

  let aliveGm = 0;
  for (const s of w.sims.values()) {
    if (s.kind === 'monster' && s.gmSummoned && !s.dead) aliveGm++;
  }
  if (aliveGm >= TOKEN.blueBossMapCap) {
    w.hooks.notify(sim, `Bản đồ đã đạt tối đa ${TOKEN.blueBossMapCap} Boss GM đang hoạt động.`);
    return 0;
  }
  const toSpawn = Math.min(count, TOKEN.blueBossMapCap - aliveGm);

  const mapPool: MonsterDef[] = [];
  if (kind === 'blue') {
    const seenIds = new Set<number>();
    for (const slot of w.slots ?? []) {
      const def = MONSTERS[slot.monsterId];
      if (!def || def.boss || def.dummy || def.wildHorse || seenIds.has(def.id)) continue;
      seenIds.add(def.id);
      mapPool.push(def);
    }
    if (!mapPool.length) {
      for (const def of Object.values(MONSTERS)) {
        if (!def.boss && !def.dummy && !def.wildHorse && def.sprite.startsWith('enemy')) {
          mapPool.push(def);
        }
      }
    }
  }

  for (let i = 0; i < toSpawn; i++) {
    const el: Element = element === 'random'
      ? (SERIES_KEYS[Math.floor(Math.random() * SERIES_KEYS.length)] as Element)
      : element;
    const angle = (Math.PI * 2 * i) / toSpawn;
    const dist = 130 + (i % 2) * 55;
    const rawX = Math.round(sim.a.x + Math.cos(angle) * dist);
    const rawY = Math.round(sim.a.y + Math.sin(angle) * dist * 0.5);
    const [x, y] = w.grid ? nearestWalkable(w.grid, rawX, rawY) : [rawX, rawY];

    let def: MonsterDef;
    let hp: number;
    let damage: [number, number];
    let skills: [number, number][];
    let scale = 1;

    if (kind === 'satthu') {
      const matching = SATTHU_BOSSES.filter(b => b.element === el);
      const specPool = matching.length ? matching : SATTHU_BOSSES;
      const spec = specPool[i % specPool.length]!;
      const c = monsterCurve(level);
      hp = Math.max(1, c.life * SATTHU_HP_MUL);
      damage = [Math.round(c.damage * SATTHU_DAMAGE_MUL[0]), Math.round(c.damage * SATTHU_DAMAGE_MUL[1])];
      scale = 1.08;
      skills = [[BASIC_ATTACK, 1]];
      def = {
        id: 9500 + spec.id,
        name: `${spec.name} (Sát Thủ)`,
        sprite: spec.sprite,
        level,
        element: el,
        hp,
        damage,
        resist: SATTHU_RESIST,
        speed: 110,
        skills,
        attackCooldown: 1.2,
        vision: 320,
        leash: 900,
        scale,
        boss: 1,
      };
    } else {
      const baseDef = mapPool[i % mapPool.length]!;
      const stats = monsterAt(baseDef, level, 1);
      def = baseDef;
      hp = stats.hp;
      damage = stats.damage;
      skills = stats.skills
        .filter(([sid]) => getSkill(sid))
        .map(([sid, lvl]) => [sid, Math.min(lvl, maxLevelOf(getSkill(sid)!))] as [number, number]);
      if (!skills.length) skills.push([BASIC_ATTACK, 1]);
      scale = baseDef.scale;
    }

    const id = `gm_b_${w.nextMonsterId++}`;
    const a = new Actor();
    Object.assign(a, {
      kind: 'monster',
      name: def.name,
      sprite: def.sprite,
      faction: '',
      series: el,
      level,
      x: Math.round(x),
      y: Math.round(y),
      dir: Math.floor(Math.random() * 8),
      anim: 'idle',
      animSeq: 0,
      jumpMs: 0,
      moveScale: 1,
      hp,
      maxHp: hp,
      mp: 0,
      maxMp: 0,
      pk: 0,
      camp: '',
      team: '',
      boss: 1,
      scale,
      protectedUntil: 0,
      mantle: -1,
    });
    const monsterSim = makeSim(id, 'monster', a, el, def.speed);
    monsterSim.hp = hp;
    monsterSim.def = def;
    monsterSim.skills = new Map(skills);
    monsterSim.baseDamage = damage;
    monsterSim.home = { x, y };
    monsterSim.target = null;
    monsterSim.nextAttack = 0;
    monsterSim.wanderAt = w.now + 2000 + Math.random() * 3000;
    monsterSim.gmSummoned = true;
    refreshMonsterCombat(monsterSim);
    w.add(monsterSim);
  }

  const elLabel = element === 'random' ? 'Ngẫu nhiên' : ELEMENT_NAMES[element];
  const kindLabel = kind === 'satthu' ? 'Boss Sát Thủ' : 'Boss Xanh';
  w.hooks.notify(sim, `Đã gọi ${toSpawn} ${kindLabel} cấp ${level} (hệ ${elLabel}).`);
  return toSpawn;
}
