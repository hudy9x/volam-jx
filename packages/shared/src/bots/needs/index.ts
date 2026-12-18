// Nhu cầu trang bị của bot (docs/research/bot-needs-spec.md). Hàm thuần dữ liệu: KHÔNG gửi lệnh, KHÔNG đụng mạng.
// Runner bot (tools/bots) gọi trong tiến trình tool; server không chạy module này.
import { appraiseEquip } from '../../items/appraisal.js';
import type { AppraisalTier } from '../../items/appraisal-config.js';
import { attrText } from '../../items/describe.js';
import { baseValue, itemDef, KIND_SLOTS, QUALITY, type EquipSlot, type Equipment, type Item, type ItemDef } from '../../items/items.js';
import {
  CLASSIC_SUITE_HIEPCOT, CLASSIC_SUITE_KIMPHONG, CLASSIC_SUITE_NHUTINH, CLASSIC_SUITE_THIENHOANG,
} from '../../items/classic-gold.js';
import { activeHidden, activeLines, type MagicLine } from '../../items/magic.js';
import { guessRoute, skillRoutes } from '../../characters/suggest.js';
import { getSkill } from '../../skills/core/registry.js';
import { isExternal } from '../../formulas/damage.js';
import type { BotTrainingStage } from '../profiles.js';
import profilesRaw from './build-profiles.json' with { type: 'json' };

export type BuildKind = 'external' | 'internal';
export type NeedsPurpose = 'combat' | 'boss_hunt';
export interface NeedSpec { attrs: string[]; target: number; weight: number }

/** Các ô trang bị mà lớp nhu cầu xét (không xét ngựa, mặt nạ, phi phong…). */
export const NEED_SLOTS: EquipSlot[] = ['weapon', 'armor', 'helm', 'boot', 'belt', 'cuff', 'amulet', 'ring1', 'ring2', 'pendant'];

const CLASSIC_SUITES = new Set<number>([
  CLASSIC_SUITE_THIENHOANG,
  CLASSIC_SUITE_KIMPHONG,
  CLASSIC_SUITE_HIEPCOT,
  CLASSIC_SUITE_NHUTINH,
]);

/** Bậc trang bị kỳ vọng (1..10) tương ứng cấp độ nhân vật. */
export function expectedEquipTier(level: number): number {
  const lv = Number.isFinite(level) ? Math.max(1, level) : 1;
  return Math.max(1, Math.min(10, Math.floor(lv / 10) + 1));
}

/** Kiểm tra món đồ có thuộc 4 bộ Hoàng Kim cổ điển (Thiên Hoàng, Kim Phong, Hiệp Cốt, Nhu Tình) hay không. */
export function isClassicGoldItem(def: ItemDef | undefined): boolean {
  const suite = def?.gold?.suite;
  return suite !== undefined && CLASSIC_SUITES.has(suite);
}

interface ProfilesFile {
  version: number;
  slotWeights: Record<string, number | string>;
  totals: { weight: number; items: NeedSpec[] };
  common: Record<string, NeedSpec[]>;
  external: Record<string, NeedSpec[] | string>;
  internal: Record<string, NeedSpec[] | string>;
}
const PROFILES = profilesRaw as unknown as ProfilesFile;

function validSpec(s: NeedSpec): boolean {
  return Array.isArray(s.attrs) && s.attrs.length > 0 && s.attrs.every(a => typeof a === 'string')
    && Number.isFinite(s.target) && s.target > 0 && Number.isFinite(s.weight) && s.weight > 0;
}
(function validate(): void {
  const lists: NeedSpec[][] = [PROFILES.totals.items, ...Object.values(PROFILES.common)];
  for (const kind of ['external', 'internal'] as const) {
    for (const [k, v] of Object.entries(PROFILES[kind])) if (k !== '_doc') lists.push(v as NeedSpec[]);
  }
  if (!lists.every(l => Array.isArray(l) && l.every(validSpec))) throw Error('build-profiles.json: spec không hợp lệ.');
  for (const slot of NEED_SLOTS) {
    const w = PROFILES.slotWeights[slot];
    if (typeof w !== 'number' || !(w > 0)) throw Error(`build-profiles.json: thiếu trọng số ô ${slot}.`);
  }
})();

/** Spec mục tiêu của một ô theo tuyến (riêng tuyến ghi đè chung). */
export function slotSpecs(slot: EquipSlot, kind: BuildKind): NeedSpec[] {
  const own = PROFILES[kind][slot];
  if (Array.isArray(own)) return own;
  return PROFILES.common[slot] ?? [];
}

/** Lọc spec theo môn phái, giai đoạn & mục đích (sát thương phép đúng hệ, vũ khí Thủy giai đoạn train, May mắn khi săn boss). */
function effectiveSlotSpecs(
  slot: EquipSlot,
  kind: BuildKind,
  faction: string | undefined,
  purpose: NeedsPurpose,
  def: ItemDef | undefined,
  stage: BotTrainingStage,
): NeedSpec[] {
  let specs = slotSpecs(slot, kind);
  if (slot === 'weapon' && kind === 'external' && stage === 'train') {
    specs = specs.map(s => {
      if (s.attrs.includes('attackspeed_v')) return { ...s, weight: 4.0 };
      if (s.attrs.includes('addcolddamage_v')) return { ...s, weight: 4.0 };
      if (s.attrs.includes('stealmanaenhance_p')) return { ...s, weight: 2.5 };
      if (s.attrs.includes('steallifeenhance_p')) return { ...s, weight: 2.5 };
      return s;
    });
  }
  if (slot === 'weapon' && kind === 'internal' && faction) {
    const f = faction.toLowerCase();
    specs = specs.map(s => {
      if (!s.attrs.includes('addcoldmagic_v')) return s;
      if (f === 'cuiyan' || f === 'emei') return { ...s, attrs: ['addcoldmagic_v'], target: 200 };
      if (f === 'wudu') return { ...s, attrs: ['addpoisonmagic_v'], target: 50 };
      if (f === 'kunlun' || f === 'wudang') return { ...s, attrs: ['addlightingmagic_v'], target: 200 };
      return s;
    });
  }
  if (purpose === 'boss_hunt') {
    if (slot === 'amulet' || slot === 'ring1' || slot === 'ring2' || slot === 'pendant') {
      specs = [...specs, { attrs: ['lucky_v'], target: 10, weight: 5 }];
    } else if (def?.gold?.suite === CLASSIC_SUITE_THIENHOANG) {
      specs = [...specs, { attrs: ['lucky_v'], target: 3, weight: 2.5 }];
    }
  }
  return specs;
}

/** Ngoại công hay nội công, cùng luật với gợi ý tiềm năng (`planPotential`). */
export function buildKindOf(faction: string | undefined, routeId: string | undefined, levels: Record<number, number>): BuildKind {
  if (!faction) return 'external';
  const route = skillRoutes(faction).find(r => r.id === routeId) ?? guessRoute(faction, levels);
  if (route?.damageKind) return route.damageKind;
  return route?.skills.some(id => { const s = getSkill(id); return !!s && isExternal(s, 1); }) ? 'external' : 'internal';
}

function itemLines(item: Item): MagicLine[] {
  if (item.magic?.length) return item.magic;
  const def = itemDef(item);
  return (def?.gold?.lines ?? []).map(([attr, lo, hi], i) => {
    const v = Math.max(lo[0], hi[0]);
    return (i % 2 === 1 ? [attr, v, 1] : [attr, v]) as MagicLine;
  });
}

const RESIST_ATTRS = ['physicsres_p', 'poisonres_p', 'coldres_p', 'fireres_p', 'lightingres_p'];
/** Hệ Dương (`*_yan_*`, đồ hoàng kim volam-3005) được công thức cộng thẳng vào thuộc tính thường (formulas/character.ts, combat.ts, speed.ts). */
const baseAttr = (attr: string): string => attr.replace('_yan_', '_');

/** Tổng từng thuộc tính trên món đang ở `slot` (dòng hiện + dòng ẩn đang sáng), đã gộp hệ Dương và kháng tất cả như công thức game. */
function slotValues(equip: Equipment, slot: EquipSlot, charSeries: number): Map<string, number> {
  const out = new Map<string, number>();
  const item = equip[slot];
  if (!item) return out;
  const lines = itemLines(item);
  const active = activeLines({ ...item, magic: lines }, activeHidden(equip, slot, charSeries));
  lines.forEach(([attr, value, hidden], i) => {
    if (!(value > 0) || (hidden && !active.has(i))) return;
    const key = baseAttr(attr);
    out.set(key, (out.get(key) ?? 0) + value);
  });
  const all = out.get('allres_p') ?? 0;
  if (all > 0) for (const r of RESIST_ATTRS) out.set(r, (out.get(r) ?? 0) + all);
  return out;
}

function scoreSpecs(
  specs: NeedSpec[],
  get: (attr: string) => number,
  targetScale = 1,
): { score: number; missing: string[] } {
  let total = 0, weight = 0;
  const missing: string[] = [];
  for (const s of specs) {
    const v = Math.max(0, ...s.attrs.map(get));
    const effectiveTarget = Math.max(1, s.target * targetScale);
    const ratio = Math.min(1, v / effectiveTarget);
    total += s.weight * ratio;
    weight += s.weight;
    if (ratio < 0.5) missing.push(attrText(s.attrs[0], s.target));
  }
  return { score: weight ? total / weight : 1, missing };
}

/** Tính điểm chỉ số gốc (`base`) theo bậc kỳ vọng; chỉ áp dụng cho các ô có chỉ số chiến đấu gốc. */
function slotBaseScore(
  slot: EquipSlot,
  item: Item,
  def: ItemDef,
  expectedTier: number,
  kind: BuildKind,
): { ratio: number; weight: number } | null {
  if (slot === 'weapon') {
    const minD = baseValue(def, item, 'weapondamagemin_v') ?? 0;
    const maxD = baseValue(def, item, 'weapondamagemax_v') ?? 0;
    const avgDmg = (minD + maxD) / 2;
    const expectedDmg = expectedTier * 6;
    const ratio = Math.min(1, avgDmg / Math.max(1, expectedDmg));
    return { ratio, weight: kind === 'external' ? 0.35 : 0.15 };
  }
  if (slot === 'armor' || slot === 'helm' || slot === 'boot' || slot === 'belt' || slot === 'cuff') {
    const defVal = baseValue(def, item, 'armordefense_v') ?? 0;
    const perTier = slot === 'armor' ? 50 : slot === 'helm' ? 25 : 12;
    const ratio = Math.min(1, defVal / Math.max(1, expectedTier * perTier));
    return { ratio, weight: 0.25 };
  }
  return null;
}

export interface NeedsInput {
  equip: Equipment;
  /** Ngũ hành nhân vật (0–4); -1 nếu chưa biết (dòng ẩn chỉ sáng theo trang bị). */
  charSeries: number;
  kind: BuildKind;
  /** Cấp độ nhân vật (dùng để tính bậc trang bị kỳ vọng & co giãn target). */
  level?: number;
  /** Môn phái nhân vật (để lọc đúng hệ sát thương nội công). */
  faction?: string;
  /** Mục đích sử dụng: đánh quái/chiến đấu thường hay săn Boss (cần May mắn). */
  purpose?: NeedsPurpose;
  /** Giai đoạn luyện cấp (`train`: ưu tiên vũ khí Thủy tốc đánh + băng sát + hút NL/SL) hay đã thành tài (`mastered`). */
  stage?: BotTrainingStage;
  /** Vũ khí có dùng được với chiêu chính không (tool cung cấp); sai loại thì ô vũ khí tính 0 điểm. */
  weaponOk?: (def: ItemDef) => boolean;
  /** Ô bỏ qua hoàn toàn (vd. vũ khí khi chiêu chính không dùng vũ khí). */
  skipSlots?: EquipSlot[];
}
export interface SlotNeed { slot: EquipSlot; score: number; deficit: number; empty: boolean; missing: string[] }
export interface TotalNeed { attr: string; value: number; target: number }
export interface NeedsReport {
  kind: BuildKind;
  /** 0..1 — mức hài lòng với bộ đồ hiện tại. */
  satisfaction: number;
  slots: SlotNeed[];
  totals: TotalNeed[];
  /** Ô thiếu nặng nhất (theo thiếu hụt × trọng số ô). */
  worst?: SlotNeed;
}

const APPRAISAL_NEED_BONUS: Record<AppraisalTier, number> = {
  poor: 0,
  fair: 0.03,
  good: 0.08,
  superb: 0.13,
  extreme: 0.18,
};

/** Đánh giá bộ đồ đang mặc: ô nào thiếu, thiếu gì, mức hài lòng chung. */
export function evaluateNeeds(input: NeedsInput): NeedsReport {
  const { equip, charSeries, kind } = input;
  const purpose: NeedsPurpose = input.purpose ?? 'combat';
  const stage: BotTrainingStage = input.stage ?? 'mastered';
  const expectedTier = input.level !== undefined ? expectedEquipTier(input.level) : 10;
  const targetScale = input.level !== undefined ? Math.max(0.35, Math.min(1, input.level / 100)) : 1;
  const slots: SlotNeed[] = [];
  const sums = new Map<string, number>();
  let total = 0, weight = 0;
  let worst: { need: SlotNeed; w: number } | undefined;
  for (const slot of NEED_SLOTS) {
    if (input.skipSlots?.includes(slot)) continue;
    const item = equip[slot];
    const def = item ? itemDef(item) : undefined;
    const values = slotValues(equip, slot, charSeries);
    for (const [a, v] of values) sums.set(a, (sums.get(a) ?? 0) + v);
    const badWeapon = slot === 'weapon' && !!def && !!input.weaponOk && !input.weaponOk(def);
    const specs = effectiveSlotSpecs(slot, kind, input.faction, purpose, def, stage);
    let score = 0;
    let missing: string[] = [];
    if (item && def && !badWeapon) {
      const magic = scoreSpecs(specs, a => values.get(a) ?? 0, targetScale);
      let magicScore = magic.score;
      missing = magic.missing;
      if (slot === 'boot' && !isClassicGoldItem(def) && (values.get('fastwalkrun_p') ?? 0) < 20) {
        magicScore *= 0.35;
      }
      const base = slotBaseScore(slot, item, def, expectedTier, kind);
      score = base ? base.ratio * base.weight + magicScore * (1 - base.weight) : magicScore;
      if (slot === 'weapon' && stage === 'train' && kind === 'external' && item.series === 2) {
        score = Math.min(1, score + 0.12);
      }
      if ((item.q ?? QUALITY.normal) === QUALITY.magic) {
        const ap = appraiseEquip(item);
        if (ap) score = Math.min(1, score + APPRAISAL_NEED_BONUS[ap.tier]);
      }
      if (isClassicGoldItem(def)) {
        const suite = def.gold?.suite;
        const classicBonus = suite === CLASSIC_SUITE_THIENHOANG
          ? (purpose === 'boss_hunt' ? 0.12 : 0.06)
          : 0.10;
        score = Math.min(1, score + classicBonus);
      }
    } else {
      missing = specs.map(s => attrText(s.attrs[0], s.target));
    }
    const need: SlotNeed = { slot, score, deficit: 1 - score, empty: !item || badWeapon, missing };
    slots.push(need);
    const w = PROFILES.slotWeights[slot] as number;
    total += w * score; weight += w;
    if (need.deficit > 0 && (!worst || need.deficit * w > worst.need.deficit * worst.w)) worst = { need, w };
  }
  const totals: TotalNeed[] = [];
  let tScore = 0, tWeight = 0;
  for (const s of PROFILES.totals.items) {
    const value = Math.max(0, ...s.attrs.map(a => sums.get(a) ?? 0));
    totals.push({ attr: s.attrs[0], value, target: s.target });
    tScore += s.weight * Math.min(1, value / s.target); tWeight += s.weight;
  }
  if (tWeight) { total += PROFILES.totals.weight * (tScore / tWeight); weight += PROFILES.totals.weight; }
  return { kind, satisfaction: weight ? total / weight : 1, slots, totals, ...(worst ? { worst: worst.need } : {}) };
}

/** Mức tăng độ hài lòng nếu mặc `item` vào `slot` (âm = tệ hơn). Tính cả dòng ẩn của các ô bên cạnh. */
export function upgradeGain(input: NeedsInput, item: Item, slot: EquipSlot, base?: NeedsReport): number {
  const before = base ?? evaluateNeeds(input);
  const after = evaluateNeeds({ ...input, equip: { ...input.equip, [slot]: item } });
  return after.satisfaction - before.satisfaction;
}

/** Ô tốt nhất cho `item` trong các ô nhu cầu, kèm mức tăng; null nếu món không mặc vào ô nhu cầu nào. */
export function bestSlotFor(input: NeedsInput, item: Item, base?: NeedsReport): { slot: EquipSlot; gain: number } | null {
  const def = itemDef(item);
  if (!def) return null;
  if ((def.kind === 'melee' || def.kind === 'range') && input.weaponOk && !input.weaponOk(def)) return null;
  const before = base ?? evaluateNeeds(input);
  let best: { slot: EquipSlot; gain: number } | null = null;
  for (const slot of KIND_SLOTS[def.kind] ?? []) {
    if (!NEED_SLOTS.includes(slot) || input.skipSlots?.includes(slot)) continue;
    const gain = upgradeGain(input, item, slot, before);
    if (!best || gain > best.gain) best = { slot, gain };
  }
  return best;
}
