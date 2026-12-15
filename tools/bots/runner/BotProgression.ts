import {
  BOT_IDENTITIES, C2S, DATAU_MILESTONES, NEED_SLOTS, HORSES, ITEMS, KIND_SLOTS, LEVEL, SHOP_ITEMS, TOWN_MAP_ID, TOWN_PORTAL_ID,
  botHorsePool, factionsFor, getSkill, guessRoute, isBotSupportAttack, isCastable, itemDef, learnTiers, planSkills, resolveBotFactionProfile, skillCategory, skillGrowth, skillRoutes, weaponTypeOf,
  type EquipSlot, type Item, type ItemDef, type SkillDef,
} from '@vltk/shared';
import type { BotClient } from './BotClient.js';
import { NEEDS_STATS } from './BotNeeds.js';

const ACTION_GAP_MS = 1500;
const GEAR_SCAN_MS = 10_000;
const GO_TOWN_WEAPON_GAP_MS = 20_000;
const GO_TOWN_BOOK_GAP_MS = 30_000;
/** Quỹ dự phòng tối thiểu phải giữ lại khi mua bí kíp / ngựa để bot còn tiền mua thuốc, tránh rơi vào Nhặt rác. */
export const BOT_SHOP_RESERVE_MONEY = 10_000;

/**
 * Xác định loại vũ khí dựa trên kỹ năng tấn công hiện tại mà bot đang sử dụng:
 * - `>= 0`: loại vũ khí bắt buộc phải cầm để xuất chiêu (Kiếm 0, Đao 1, Côn 2, Thương 3, Chùy 4, Phi tiêu 100, Cầm 103...)
 * - `null`: kỹ năng đang dùng không yêu cầu vũ khí (VD: Hàng Long Bất Vũ / Quyền pháp `-1`, Chưởng, Khí, Bùa, Bẫy) → không mua/không mặc vũ khí.
 */
export function requiredWeaponType(
  faction: string,
  levels: Record<number, number>,
  level?: number,
  botName?: string,
): number | null {
  if (!faction) return null;
  const prof = level !== undefined
    ? resolveBotFactionProfile({ faction, level, botName, levels })
    : null;
  if (prof) {
    if (prof.weaponMode === 'none') return null;
    if (prof.mainSkills.length > 0) {
      const mainSkill = getSkill(prof.mainSkills[0]);
      if (mainSkill) return mainSkill.weapon !== undefined && mainSkill.weapon >= 0 ? mainSkill.weapon : null;
    }
    if (prof.routeId) {
      const routeObj = skillRoutes(faction).find(r => r.id === prof.routeId);
      if (routeObj) {
        const routeSkill = routeObj.skills
          .map(id => getSkill(id))
          .filter((s): s is SkillDef => !!s && isCastable(s) && skillCategory(s) === 'attack' && !isBotSupportAttack(s.id) && s.weapon !== undefined && s.weapon >= 0)
          .sort((a, b) => (b.reqLevel ?? 0) - (a.reqLevel ?? 0))[0];
        if (routeSkill) return routeSkill.weapon!;
      }
    }
  }

  const learnedAttacks = Object.entries(levels)
    .filter(([id, lv]) => Number(id) !== 1 && lv > 0)
    .map(([id]) => getSkill(Number(id)))
    .filter((s): s is SkillDef => !!s && isCastable(s) && s.pack !== 'common' && !s.aura && skillCategory(s) === 'attack')
    .sort((a, b) => (b.reqLevel ?? 0) - (a.reqLevel ?? 0) || (levels[b.id] ?? 0) - (levels[a.id] ?? 0));

  if (learnedAttacks.length > 0) {
    const primaryCandidates = learnedAttacks.filter(s => !isBotSupportAttack(s.id));
    const primary = primaryCandidates[0] ?? learnedAttacks[0];
    return primary.weapon !== undefined && primary.weapon >= 0 ? primary.weapon : null;
  }

  const route = guessRoute(faction, levels);
  if (!route) return null;
  const routeMatch = route.skills
    .map(id => getSkill(id))
    .find(s => s && (s.reqLevel ?? 1) <= 30 && isCastable(s) && skillCategory(s) === 'attack' && s.weapon !== undefined && s.weapon >= 0);
  return routeMatch?.weapon ?? null;
}

/** Danh sách kỹ năng thuộc tầng bí kíp (`90 / 120 / 150`) của môn phái, khớp với `useBook()` trên server. */
export function tierSkillsForFaction(faction: string, tier: 90 | 120 | 150): number[] {
  if (!faction) return [];
  return learnTiers(faction)
    .filter(t => t.level === tier && t.label.startsWith('Cấp'))
    .flatMap(t => t.skills)
    .filter(id => !!getSkill(id));
}

export const BOT_SKILL_MASTERY_TARGET_LEVEL = 16;

/**
 * Bot đang trong giai đoạn ưu tiên kiếm tiền mua bí kíp 90 và luyện thục luyện skill 90 chính lên cấp 16.
 * Trả về true khi cấp >= 80, đã vào phái và (còn chiêu 90 chưa học HOẶC chưa có chiêu 90 luyện thục luyện chính đạt cấp 16).
 */
export function isBotFocusingSkillMastery(
  faction: string,
  level: number,
  levels: Record<number, number>,
): boolean {
  if (!faction || level < 80) return false;
  const skills = tierSkillsForFaction(faction, 90);
  if (!skills.length) return false;
  if (skills.some(id => (levels[id] ?? 0) <= 0)) return true;
  const practiceSkills = skills.filter(id => {
    const s = getSkill(id);
    return !!s && skillGrowth(s) === 'practice';
  });
  if (!practiceSkills.length) return false;
  const attackPractice = practiceSkills.filter(id => {
    const s = getSkill(id)!;
    return isCastable(s) && skillCategory(s) === 'attack';
  });
  const tracked = attackPractice.length ? attackPractice : practiceSkills;
  return !tracked.some(id => (levels[id] ?? 0) >= BOT_SKILL_MASTERY_TARGET_LEVEL);
}

/** Điểm đánh giá trang bị đơn giản để bot tự nâng cấp đồ mạnh hơn trong hành trang. */
export function botItemScore(item: Item, def: ItemDef): number {
  const magicLines = item.magic?.filter(l => l[1] !== 0).length ?? 0;
  const horseSpeed = HORSES[def.id]?.speedPct ?? 0;
  return (def.gold ? 5000 : 0) + (item.q ?? 0) * 1000 + def.level * 20 + magicLines * 50 + horseSpeed * 10;
}

/**
 * Tự động hóa hành trình trưởng thành cấp 1 → 200 cho bot:
 * gia nhập môn phái ở cấp 10, cộng tiềm năng/kỹ năng, mua & mặc vũ khí đúng môn phái,
 * mua Thổ Địa Phù / đồ cơ bản / ngựa / bí kíp, mặc đồ tốt hơn trong túi và nhận thưởng mốc Dã Tẩu.
 * Mỗi lượt giãn nhịp >= 1500 ms để luôn xa dưới giới hạn < 30 msg/s.
 */
export class BotProgression {
  private nextActionAt = 0;
  private nextGearScanAt = 0;
  private lastBagSig = '';
  private nextGoTownForWeaponAt = 0;
  private nextGoTownForBookAt = 0;
  private lastSkillSuggestKey = '';

  constructor(private bot: BotClient) {}

  update(now: number): boolean {
    if (!this.bot.online || this.bot.stopped || now < this.nextActionAt) return false;
    const me = this.bot.me();
    const stats = this.bot.stats;
    if (!me || me.hp <= 0 || !stats) return false;

    const level = stats.progress.level ?? me.level ?? 1;

    // 1. Tự gia nhập môn phái khi đạt cấp 10
    if (level >= LEVEL.factionJoin && !me.faction) {
      const faction = this.resolveFaction(stats.series, me.gender);
      if (faction) {
        this.bot.send(C2S.joinFaction, { faction });
        this.nextActionAt = now + ACTION_GAP_MS;
        return true;
      }
    }

    const prof = this.bot.profileDecision?.() ?? null;

    // 2. Tự cộng Tiềm năng (tân thủ lv 1–9 gom mỗi ~2 cấp = 10 điểm; từ lv 10+ cộng ngay) & Kỹ năng
    const minPotBatch = level < LEVEL.factionJoin ? 10 : 1;
    if (stats.progress.potentialPoints >= minPotBatch) {
      this.bot.send(C2S.suggest, { kind: 'potential', route: prof?.routeId });
      this.nextActionAt = now + ACTION_GAP_MS;
      return true;
    }
    if (stats.progress.skillPoints > 0 && me.faction) {
      const hasSkills = Object.keys(this.bot.levels).length > 0;
      const skillKey = `${me.faction}:${level}:${stats.progress.skillPoints}:${prof?.routeId ?? ''}`;
      const canSpend = hasSkills
        ? planSkills(me.faction, prof?.routeId, this.bot.levels, level, stats.progress.skillPoints).spent > 0
        : this.lastSkillSuggestKey !== skillKey;
      if (canSpend) {
        this.lastSkillSuggestKey = skillKey;
        this.bot.send(C2S.suggest, { kind: 'skills', route: prof?.routeId });
        this.nextActionAt = now + ACTION_GAP_MS;
        return true;
      }
    }

    // 3. Tự tháo vũ khí nếu kỹ năng hiện tại không dùng vũ khí; ngược lại mặc đồ mạnh hơn trong túi
    const reqWt = requiredWeaponType(me.faction, this.bot.levels, level, this.bot.name);
    if (me.faction && reqWt === null && this.bot.equip.weapon && this.bot.bag.some(it => !it)) {
      this.bot.send(C2S.unequip, { slot: 'weapon' });
      this.nextActionAt = now + ACTION_GAP_MS;
      return true;
    }

    const bagSig = this.bot.bag.map(it => it?.uid ?? '').join(',');
    if (now >= this.nextGearScanAt || bagSig !== this.lastBagSig) {
      this.nextGearScanAt = now + GEAR_SCAN_MS;
      this.lastBagSig = bagSig;
      const upgrade = this.findBetterEquip(me.faction);
      if (upgrade) {
        this.bot.send(C2S.equip, { index: upgrade.index, slot: upgrade.slot });
        this.nextActionAt = now + ACTION_GAP_MS;
        return true;
      }
    }

    // 4. Đảm bảo phái yêu cầu vũ khí (Kiếm/Đao/Thương/Côn/Chùy/Tiêu/Cầm...) có vũ khí đúng loại để xuất chiêu
    if (me.faction && reqWt !== null && !this.hasRequiredWeaponEquipped(reqWt) && !this.hasMatchingWeaponInBag(reqWt)) {
      const weaponId = this.findWeaponToBuy(me.faction, reqWt);
      if (weaponId) {
        if (this.bot.safe()) {
          this.bot.send(C2S.buy, { item: weaponId, count: 1 });
          this.nextActionAt = now + ACTION_GAP_MS;
          return true;
        }
        if (now >= this.nextGoTownForWeaponAt) {
          this.nextGoTownForWeaponAt = now + GO_TOWN_WEAPON_GAP_MS;
          const portalIdx = this.bot.bag.findIndex(it => it?.def === TOWN_PORTAL_ID);
          if (portalIdx >= 0) this.bot.send(C2S.use, { index: portalIdx });
          else this.bot.send(C2S.teleport, { mapId: TOWN_MAP_ID });
          this.nextActionAt = now + ACTION_GAP_MS;
          return true;
        }
      }
    }

    // 5. Tự dùng bí kíp 90/120/150 đang có trong túi
    const bookIndex = this.findUsableBookIndex(me.faction, level);
    if (bookIndex >= 0) {
      this.bot.send(C2S.use, { index: bookIndex });
      this.nextActionAt = now + ACTION_GAP_MS;
      return true;
    }

    // 5b. Đang ở bãi mà đã đủ tiền mua bí kíp tầng mới và túi còn chỗ -> chủ động về thành mua & học ngay
    if (
      !this.bot.safe()
      && me.faction
      && this.bot.bag.some(it => !it)
      && this.findBookToBuy(me.faction, level) !== null
      && now >= this.nextGoTownForBookAt
    ) {
      this.nextGoTownForBookAt = now + GO_TOWN_BOOK_GAP_MS;
      const portalIdx = this.bot.bag.findIndex(it => it?.def === TOWN_PORTAL_ID);
      if (portalIdx >= 0) this.bot.send(C2S.use, { index: portalIdx });
      else this.bot.send(C2S.teleport, { mapId: TOWN_MAP_ID });
      this.nextActionAt = now + ACTION_GAP_MS;
      return true;
    }

    // 6. Nhận thưởng mốc Dã Tẩu nếu đủ điều kiện
    const dt = this.bot.currentActivityState?.me.daTau;
    if (dt) {
      const claimed = new Set(dt.claimedMilestones);
      const nextMilestone = DATAU_MILESTONES.find(m => dt.totalCompleted >= m.count && !claimed.has(m.count));
      if (nextMilestone) {
        this.bot.send(C2S.activityAction, { op: 'datauClaimMilestone', milestone: nextMilestone.count });
        this.nextActionAt = now + ACTION_GAP_MS;
        return true;
      }
    }

    // 7. Các giao dịch mua sắm trong vùng an toàn (ưu tiên Thổ Địa Phù & bí kíp trước giáp/ngựa)
    if (this.bot.safe()) {
      const portalDef = ITEMS[TOWN_PORTAL_ID];
      const hasPortal = this.bot.bag.some(it => it?.def === TOWN_PORTAL_ID);
      if (!hasPortal && portalDef && this.bot.money >= portalDef.price) {
        this.bot.send(C2S.buy, { item: TOWN_PORTAL_ID, count: 1 });
        this.nextActionAt = now + ACTION_GAP_MS;
        return true;
      }

      const buyBook = this.findBookToBuy(me.faction, level);
      if (buyBook) {
        this.bot.send(C2S.buy, { item: buyBook, count: 1 });
        this.nextActionAt = now + ACTION_GAP_MS;
        return true;
      }

      const savingForBook90 = Boolean(me.faction && level >= 80 && this.hasUnlearnedTierSkill(me.faction, 90));
      if (!savingForBook90) {
        const buyArmor = this.findBasicArmorToBuy(level);
        if (buyArmor) {
          this.bot.send(C2S.buy, { item: buyArmor, count: 1 });
          this.nextActionAt = now + ACTION_GAP_MS;
          return true;
        }

        const buyHorse = this.findHorseToBuy(level);
        if (buyHorse) {
          this.bot.send(C2S.buy, { item: buyHorse, count: 1 });
          this.nextActionAt = now + ACTION_GAP_MS;
          return true;
        }
      }
    }

    return false;
  }

  private hasRequiredWeaponEquipped(reqWt: number): boolean {
    const curDef = itemDef(this.bot.equip.weapon);
    return !!curDef && weaponTypeOf(curDef) === reqWt;
  }

  private hasMatchingWeaponInBag(reqWt: number | null): boolean {
    return this.bot.bag.some(it => {
      if (!it) return false;
      const def = itemDef(it);
      if (!def || (def.kind !== 'melee' && def.kind !== 'range')) return false;
      if (!this.bot.host.wearable(def)) return false;
      return reqWt === null || weaponTypeOf(def) === reqWt;
    });
  }

  private findWeaponToBuy(_faction: string, reqWt: number | null): string | null {
    const candidates = SHOP_ITEMS.smith
      .filter(d => (d.kind === 'melee' || d.kind === 'range')
        && (reqWt === null || weaponTypeOf(d) === reqWt)
        && d.price <= this.bot.money
        && this.bot.host.wearable(d));
    if (!candidates.length) return null;
    const budget = Math.max(500, this.bot.money * 0.5);
    const affordable = candidates.filter(d => d.price <= budget);
    const pool = affordable.length ? affordable : candidates;
    pool.sort((a, b) => b.level - a.level || a.price - b.price);
    return pool[0]?.id ?? null;
  }

  private findBasicArmorToBuy(level: number): string | null {
    if (level < 5 || this.bot.money < 2000) return null;
    const maxPrice = Math.min(1500, Math.floor(this.bot.money * 0.25));
    for (const slot of ['armor', 'helm', 'boot', 'belt'] as const) {
      if (this.bot.equip[slot]) continue;
      const inBag = this.bot.bag.some(it => {
        const def = itemDef(it);
        return !!def && def.kind === slot && this.bot.host.wearable(def);
      });
      if (inBag) continue;
      const match = SHOP_ITEMS.smith
        .filter(d => d.kind === slot && d.price <= maxPrice && this.bot.host.wearable(d))
        .sort((a, b) => b.level - a.level || a.price - b.price)[0];
      if (match) return match.id;
    }
    return null;
  }

  private resolveFaction(series: string, gender: string): string {
    const fixed = BOT_IDENTITIES.get(this.bot.name)?.faction;
    if (fixed) return fixed;
    const list = factionsFor(series as any, gender as any);
    return list[0]?.id ?? '';
  }

  private findUsableBookIndex(faction: string, level: number): number {
    if (!faction) return -1;
    for (let i = 0; i < this.bot.bag.length; i++) {
      const item = this.bot.bag[i];
      if (!item) continue;
      const def = itemDef(item);
      if (!def?.book || def.book.kind !== 'learn') continue;
      const reqLv = def.book.tier === 90 ? 80 : def.book.tier;
      if (level < reqLv) continue;
      if (this.hasUnlearnedTierSkill(faction, def.book.tier)) return i;
    }
    return -1;
  }

  private findBookToBuy(faction: string, level: number): string | null {
    if (!faction) return null;
    for (const [tier, reqLv] of [[90, 80], [120, 120], [150, 150]] as const) {
      if (level < reqLv || !this.hasUnlearnedTierSkill(faction, tier)) continue;
      const bookId = `book-learn-${tier}`;
      if (this.bot.bag.some(it => it?.def === bookId)) continue;
      const def = ITEMS[bookId];
      if (def && this.bot.money >= def.price + BOT_SHOP_RESERVE_MONEY) return bookId;
    }
    return null;
  }

  private hasUnlearnedTierSkill(faction: string, tier: 90 | 120 | 150): boolean {
    const skills = tierSkillsForFaction(faction, tier);
    if (!skills.length) return false;
    return skills.some(id => (this.bot.levels[id] ?? 0) <= 0);
  }

  private findHorseToBuy(level: number): string | null {
    const pool = botHorsePool(level);
    if (!pool.length) return null;
    const curHorse = this.bot.equip.horse ? (HORSES[this.bot.equip.horse.def]?.speedPct ?? 0) : 0;
    const best = pool
      .map(id => ITEMS[id])
      .filter((d): d is ItemDef => !!d && !this.bot.bag.some(it => it?.def === d.id))
      .sort((a, b) => (HORSES[b.id]?.speedPct ?? 0) - (HORSES[a.id]?.speedPct ?? 0))[0];
    if (!best) return null;
    const needUpgrade = !this.bot.equip.horse || (HORSES[best.id]?.speedPct ?? 0) >= curHorse + 10;
    return needUpgrade && this.bot.money >= best.price + BOT_SHOP_RESERVE_MONEY ? best.id : null;
  }

  private findBetterEquip(faction = ''): { index: number; slot: EquipSlot } | null {
    // Lớp nhu cầu quyết định các ô trang bị chính (theo dòng hợp tuyến, kể cả dòng ẩn sáng theo ngũ hành).
    const needs = this.bot.needs;
    if (needs?.input()) {
      const pick = needs.bestEquipFromBag();
      if (pick) { NEEDS_STATS.equips++; return pick; }
    }
    const reqWt = requiredWeaponType(faction, this.bot.levels);
    let best: { index: number; slot: EquipSlot; gain: number } | null = null;
    for (let i = 0; i < this.bot.bag.length; i++) {
      const item = this.bot.bag[i];
      if (!item) continue;
      const def = itemDef(item);
      if (!def) continue;
      const slots = KIND_SLOTS[def.kind];
      if (!slots?.length || !this.bot.host.wearable(def)) continue;
      if (needs?.input() && slots.every(sl => NEED_SLOTS.includes(sl))) continue;
      if ((def.kind === 'melee' || def.kind === 'range') && (reqWt === null || weaponTypeOf(def) !== reqWt)) {
        continue;
      }
      const candidateScore = botItemScore(item, def);
      let bestSlot: EquipSlot | null = null;
      let lowestCur = Infinity;
      for (const slot of slots) {
        const cur = this.bot.equip[slot];
        const curDef = cur ? itemDef(cur) : undefined;
        const mismatchWeapon = slot === 'weapon' && reqWt !== null && (!curDef || weaponTypeOf(curDef) !== reqWt);
        const curScore = !mismatchWeapon && cur && curDef ? botItemScore(cur, curDef) : -1;
        if (candidateScore > curScore && curScore < lowestCur) {
          lowestCur = curScore;
          bestSlot = slot;
        }
      }
      if (bestSlot) {
        const gain = candidateScore - lowestCur;
        if (!best || gain > best.gain) best = { index: i, slot: bestSlot, gain };
      }
    }
    return best ? { index: best.index, slot: best.slot } : null;
  }
}
