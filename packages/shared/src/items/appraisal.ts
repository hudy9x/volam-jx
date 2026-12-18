import {
  APPRAISAL_CONFIG,
  APPRAISAL_TIER_LABELS,
  APPRAISAL_TIER_STARS,
  type AppraisalConfig,
  type AppraisalTier,
} from './appraisal-config.js';
import { attrText } from './describe.js';
import { KIND_SLOTS, QUALITY, itemDef, type Item, type ItemKind } from './items.js';
import { MAGIC_KINDS, magicRange } from './magic.js';

export interface AppraisalLineDetail {
  text: string;
  points: number;
}

export interface EquipAppraisal {
  tier: AppraisalTier;
  stars: 1 | 2 | 3 | 4 | 5;
  label: string;
  score: number;
  special?: boolean;
  lines: AppraisalLineDetail[];
  notes: string[];
}

interface ComboReq {
  label: string;
  attrs: readonly string[];
  rare: boolean;
}

interface ComboSpec {
  name: string;
  reqs: ComboReq[];
}

const TIER_RANK: Record<AppraisalTier, number> = {
  poor: 1,
  fair: 2,
  good: 3,
  superb: 4,
  extreme: 5,
};

/** Kiểm tra hạng giám định `tier` có đạt từ ngưỡng `min` trở lên hay không. */
export function isAppraisalTierAtLeast(tier: AppraisalTier, min: AppraisalTier): boolean {
  return TIER_RANK[tier] >= TIER_RANK[min];
}

const RES_ELEMENTAL = ['poisonres_p', 'coldres_p', 'fireres_p', 'lightingres_p'] as const;
const RES_ALL_SINGLE = ['physicsres_p', ...RES_ELEMENTAL] as const;
const REDUCE_ATTRS = ['freezetimereduce_p', 'stuntimereduce_p', 'poisontimereduce_p'] as const;

function nearMaxMultiplier(ratio: number, cfg: AppraisalConfig): number {
  if (ratio >= 0.95) return cfg.mSteps[4];
  if (ratio >= 0.80) return cfg.mSteps[3];
  if (ratio >= 0.60) return cfg.mSteps[2];
  if (ratio >= 0.40) return cfg.mSteps[1];
  return cfg.mSteps[0];
}

function posMultiplier(pos: number, hidden: boolean, cfg: AppraisalConfig): number {
  if (!hidden) return cfg.kPos.visible;
  if (pos === 1) return cfg.kPos.hidden1;
  if (pos === 3) return cfg.kPos.hidden2;
  return cfg.kPos.hidden3;
}

function attrMaxValue(attr: string, prefix: boolean, fallback: number): number {
  if (attr === 'allskill_v') return 2;
  const range = magicRange(attr, prefix);
  return Math.max(1, range?.[1] ?? fallback);
}

function comboSpecsFor(kind: ItemKind, isSongDao: boolean): ComboSpec[] {
  if (kind === 'melee' || kind === 'range') {
    const specs: ComboSpec[] = [
      {
        name: 'Vũ khí nội công chuẩn',
        reqs: [
          { label: 'Sát thương nội công', attrs: ['addcoldmagic_v', 'addpoisonmagic_v', 'addlightingmagic_v'], rare: true },
          { label: 'Hút NL/SL', attrs: ['stealmanaenhance_p', 'steallifeenhance_p'], rare: true },
        ],
      },
      {
        name: 'Đột biến Kỹ năng vốn có',
        reqs: [{ label: 'Kỹ năng vốn có', attrs: ['allskill_v'], rare: true }],
      },
    ];
    if (!isSongDao) {
      specs.unshift({
        name: 'Tốc đánh + Băng sát + Hút SL/NL',
        reqs: [
          { label: 'Tốc độ đánh', attrs: ['attackspeed_v'], rare: true },
          { label: 'Băng sát ngoại', attrs: ['addcolddamage_v'], rare: true },
          { label: 'Hút NL/SL', attrs: ['stealmanaenhance_p', 'steallifeenhance_p'], rare: true },
        ],
      });
    }
    return specs;
  }
  if (kind === 'armor') {
    return [
      {
        name: 'Phục hồi + Kháng + Giảm hiệu ứng',
        reqs: [
          { label: 'Thời gian phục hồi', attrs: ['fasthitrecover_v'], rare: true },
          { label: 'Kháng', attrs: RES_ALL_SINGLE, rare: true },
          { label: 'Giảm hiệu ứng', attrs: REDUCE_ATTRS, rare: true },
        ],
      },
      {
        name: 'Phục hồi + Kháng + SL tối đa',
        reqs: [
          { label: 'Thời gian phục hồi', attrs: ['fasthitrecover_v'], rare: true },
          { label: 'Kháng', attrs: RES_ALL_SINGLE, rare: true },
          { label: 'SL tối đa', attrs: ['lifemax_v'], rare: false },
        ],
      },
    ];
  }
  if (kind === 'amulet') {
    return [
      {
        name: 'Kháng tất cả + Kháng ngũ hành',
        reqs: [
          { label: 'Kháng tất cả', attrs: ['allres_p'], rare: true },
          { label: 'Kháng ngũ hành', attrs: RES_ELEMENTAL, rare: true },
        ],
      },
      {
        name: 'Kháng tất cả + May mắn',
        reqs: [
          { label: 'Kháng tất cả', attrs: ['allres_p'], rare: true },
          { label: 'May mắn', attrs: ['lucky_v'], rare: true },
        ],
      },
    ];
  }
  if (kind === 'boot') {
    return [
      {
        name: 'Tốc chạy + Kháng + Giảm hiệu ứng',
        reqs: [
          { label: 'Tốc độ di chuyển', attrs: ['fastwalkrun_p'], rare: true },
          { label: 'Kháng', attrs: RES_ALL_SINGLE, rare: true },
          { label: 'Giảm hiệu ứng', attrs: REDUCE_ATTRS, rare: true },
        ],
      },
      {
        name: 'Tốc chạy + Kháng + SL tối đa',
        reqs: [
          { label: 'Tốc độ di chuyển', attrs: ['fastwalkrun_p'], rare: true },
          { label: 'Kháng', attrs: RES_ALL_SINGLE, rare: true },
          { label: 'SL tối đa', attrs: ['lifemax_v'], rare: false },
        ],
      },
    ];
  }
  if (kind === 'ring') {
    return [
      { name: 'Đột biến Kỹ năng vốn có', reqs: [{ label: 'Kỹ năng vốn có', attrs: ['allskill_v'], rare: true }] },
      {
        name: 'May mắn + Kháng',
        reqs: [
          { label: 'May mắn', attrs: ['lucky_v'], rare: true },
          { label: 'Kháng', attrs: RES_ALL_SINGLE, rare: true },
        ],
      },
      {
        name: 'SL tối đa + Kháng + Giảm hiệu ứng',
        reqs: [
          { label: 'SL tối đa', attrs: ['lifemax_v'], rare: false },
          { label: 'Kháng', attrs: RES_ALL_SINGLE, rare: true },
          { label: 'Giảm hiệu ứng', attrs: REDUCE_ATTRS, rare: true },
        ],
      },
    ];
  }
  if (kind === 'pendant') {
    return [
      {
        name: 'May mắn + Kháng',
        reqs: [
          { label: 'May mắn', attrs: ['lucky_v'], rare: true },
          { label: 'Kháng', attrs: RES_ALL_SINGLE, rare: true },
        ],
      },
      {
        name: 'SL tối đa + Kháng + Giảm hiệu ứng',
        reqs: [
          { label: 'SL tối đa', attrs: ['lifemax_v'], rare: false },
          { label: 'Kháng', attrs: RES_ALL_SINGLE, rare: true },
          { label: 'Giảm hiệu ứng', attrs: REDUCE_ATTRS, rare: true },
        ],
      },
      {
        name: 'SL tối đa + Giảm hiệu ứng',
        reqs: [
          { label: 'SL tối đa', attrs: ['lifemax_v'], rare: false },
          { label: 'Giảm hiệu ứng', attrs: REDUCE_ATTRS, rare: true },
        ],
      },
    ];
  }
  return [
    {
      name: 'SL tối đa + Kháng + Giảm hiệu ứng',
      reqs: [
        { label: 'SL tối đa', attrs: ['lifemax_v'], rare: false },
        { label: 'Kháng', attrs: RES_ALL_SINGLE, rare: true },
        { label: 'Giảm hiệu ứng', attrs: REDUCE_ATTRS, rare: true },
      ],
    },
  ];
}

function evaluateComboTier(
  kind: ItemKind,
  rawLines: { attr: string; val: number; hidden: boolean }[],
  isSongDao: boolean,
  total: number,
  seriesMatch: boolean,
  cfg: AppraisalConfig,
): { tier: 'superb' | 'extreme'; specName: string; missedSeries: boolean } | null {
  const specs = comboSpecsFor(kind, isSongDao);
  const supRareCut = cfg.superbRarePct / 100;
  const supSimpleCut = cfg.superbSimplePct / 100;
  const extRareCut = cfg.extremeRarePct / 100;
  const extSimpleCut = cfg.extremeSimplePct / 100;
  const simpleSet = new Set(cfg.simpleAttrs);
  const mustMaxSet = new Set(cfg.mustMaxAttrs);
  let bestMatch: { tier: 'superb' | 'extreme'; specName: string; missedSeries: boolean } | null = null;

  for (const spec of specs) {
    const isAllSkill = spec.reqs.length === 1 && spec.reqs[0].attrs.includes('allskill_v');
    if (!isAllSkill && total < cfg.goodMin) continue;

    let ok = true;
    let allExtreme = true;
    for (const req of spec.reqs) {
      let bestLine: { attr: string; val: number; hidden: boolean } | null = null;
      let bestMax = 1;
      let bestRatio = -1;
      for (const l of rawLines) {
        if (!req.attrs.includes(l.attr)) continue;
        const maxV = attrMaxValue(l.attr, !l.hidden, l.val);
        const ratio = l.val / maxV;
        if (ratio > bestRatio) {
          bestRatio = ratio;
          bestMax = maxV;
          bestLine = l;
        }
      }
      if (!bestLine) {
        ok = false;
        break;
      }
      const isSimple = simpleSet.has(bestLine.attr) || !req.rare;
      const needSuperb = isAllSkill ? 0.5 : (isSimple ? supSimpleCut : supRareCut);
      if (bestRatio < needSuperb) {
        ok = false;
        break;
      }
      const isExtremeLine = mustMaxSet.has(bestLine.attr)
        ? bestLine.val >= bestMax
        : bestRatio >= (isSimple ? extSimpleCut : extRareCut);
      if (!isExtremeLine) allExtreme = false;
    }
    if (!ok) continue;

    const missedSeries = allExtreme && cfg.requireSeriesForExtreme && !seriesMatch;
    const tier: 'superb' | 'extreme' = (allExtreme && !missedSeries) ? 'extreme' : 'superb';
    if (!bestMatch || TIER_RANK[tier] > TIER_RANK[bestMatch.tier]) {
      bestMatch = { tier, specName: spec.name, missedSeries };
    }
  }
  return bestMatch;
}

type DefenseGateResult =
  | { tier: 'good' | 'superb' | 'extreme'; note?: string }
  | { tier: null; capReason: string };

/** Đánh giá cổng thuộc tính bắt buộc 3★ / 4★ / 5★ cho phòng cụ & trang sức (ẩn 4★/5★ giới hạn trong 4 dòng đầu). */
function evaluateDefenseSlotTier(
  kind: ItemKind,
  series: number | undefined,
  rawLines: { attr: string; val: number; hidden: boolean; pos: number }[],
  seriesMatch: boolean,
  cfg: AppraisalConfig,
): DefenseGateResult {
  const g = cfg.slotGates;
  const maxOf = (attrs: readonly string[], maxPos = 5): number => {
    let best = 0;
    for (const l of rawLines) {
      if (l.pos <= maxPos && attrs.includes(l.attr) && l.val > best) best = l.val;
    }
    return best;
  };
  const tierLabels: readonly ['good', 'superb', 'extreme'] = ['good', 'superb', 'extreme'];
  const finish = (idx: 0 | 1 | 2, specNote?: string): DefenseGateResult => {
    let tier = tierLabels[idx];
    let note = specNote;
    if (tier === 'extreme' && cfg.requireSeriesForExtreme && !seriesMatch) {
      tier = 'superb';
      note = specNote ? `4 sao (${specNote} · lệch Ngũ hành bộ Thủy)` : '4 sao (lệch Ngũ hành bộ Thủy)';
    } else if (tier === 'extreme') {
      note = specNote ? `5 sao (${specNote})` : undefined;
    } else if (tier === 'superb') {
      note = specNote ? `4 sao (${specNote})` : undefined;
    }
    return { tier, note };
  };

  if (kind === 'amulet') {
    for (const idx of [2, 1, 0] as const) {
      const hiddenCap = idx >= 1 ? 3 : 5;
      const allResOk = maxOf(['allres_p']) >= g.amulet.allRes[idx];
      const singleOk = maxOf(RES_ALL_SINGLE, hiddenCap) >= g.amulet.singleRes[idx]
        || (series === 1 && maxOf(['lucky_v'], hiddenCap) >= g.amulet.altLucky[idx])
        || (series === 3 && maxOf(REDUCE_ATTRS, hiddenCap) >= g.amulet.altReduce[idx]);
      if (allResOk && singleOk) {
        return finish(idx, idx >= 1 ? `Kháng tất cả ≥ ${g.amulet.allRes[idx]}% & Kháng` : undefined);
      }
    }
    return { tier: null, capReason: `Tối đa 2 sao (cần Kháng tất cả ≥ ${g.amulet.allRes[0]}% & Kháng ≥ ${g.amulet.singleRes[0]}%)` };
  }

  if (kind === 'armor') {
    const isKimOrMoc = series === 0 || series === 1;
    for (const idx of [2, 1, 0] as const) {
      const hiddenCap = idx >= 1 ? 3 : 5;
      const hitOk = maxOf(['fasthitrecover_v']) >= g.armor.hitRecover[idx];
      const resOk = maxOf(RES_ALL_SINGLE, hiddenCap) >= g.armor.res[idx];
      const extOk = idx < 2
        || maxOf(REDUCE_ATTRS, 3) >= g.armor.extremeReduce
        || (isKimOrMoc && maxOf(['lifemax_v']) >= g.armor.extremeAltLife);
      if (hitOk && resOk && extOk) {
        return finish(idx, idx === 2 ? 'Phục hồi + Kháng + Giảm hiệu ứng' : idx === 1 ? 'Phục hồi + Kháng' : undefined);
      }
    }
    return { tier: null, capReason: `Tối đa 2 sao (cần Phục hồi ≥ ${g.armor.hitRecover[0]} & Kháng ≥ ${g.armor.res[0]}%)` };
  }

  if (kind === 'boot') {
    const isKimOrMoc = series === 0 || series === 1;
    for (const idx of [2, 1, 0] as const) {
      const hiddenCap = idx >= 1 ? 3 : 5;
      const walkOk = maxOf(['fastwalkrun_p']) >= g.boot.walkRun[idx];
      const resOk = maxOf(RES_ALL_SINGLE, hiddenCap) >= g.boot.res[idx];
      const extOk = idx < 2
        || maxOf(REDUCE_ATTRS, 3) >= g.boot.extremeReduce
        || (isKimOrMoc && maxOf(['lifemax_v']) >= g.boot.extremeAltLife);
      if (walkOk && resOk && extOk) {
        return finish(idx, idx === 2 ? 'Tốc chạy + Kháng + Giảm hiệu ứng' : idx === 1 ? 'Tốc chạy + Kháng' : undefined);
      }
    }
    return { tier: null, capReason: `Tối đa 2 sao (cần Tốc chạy ≥ ${g.boot.walkRun[0]}% & Kháng ≥ ${g.boot.res[0]}%)` };
  }

  // Mũ, Đai lưng, Bao tay, Nhẫn, Ngọc bội
  const isJewelry = kind === 'ring' || kind === 'pendant';
  const isKimOrMoc = series === 0 || series === 1;
  const isFireJewelry = isJewelry && series === 3;
  const allSkill = kind === 'ring' ? maxOf(['allskill_v']) : 0;

  let best: DefenseGateResult | null = null;
  if (allSkill >= 2) best = finish(2, 'Đột biến Kỹ năng vốn có +2');
  else if (allSkill >= 1) best = finish(1, 'Đột biến Kỹ năng vốn có +1');

  if (!best || best.tier !== 'extreme') {
    for (const idx of [2, 1, 0] as const) {
      const hiddenCap = idx >= 1 ? 3 : 5;
      const resOk = maxOf(RES_ALL_SINGLE, hiddenCap) >= g.other.res[idx];
      const reduceOk = maxOf(REDUCE_ATTRS, hiddenCap) >= g.other.reduce[idx];
      const kimMocOk = isKimOrMoc && resOk && (
        maxOf(['lifemax_v']) >= g.other.altLife[idx]
        || (isJewelry && series === 1 && maxOf(['lucky_v'], hiddenCap) >= g.other.altLucky[idx])
      );
      const fireJewelOk = isFireJewelry
        && maxOf(['freezetimereduce_p'], 3) >= 40
        && maxOf(['lifemax_v']) >= g.other.altLife[idx];

      if ((resOk && reduceOk) || kimMocOk || fireJewelOk) {
        const candidate = finish(idx, idx >= 1 ? 'Kháng + Giảm hiệu ứng' : undefined);
        if (!best || (candidate.tier !== null && TIER_RANK[candidate.tier] > TIER_RANK[best.tier!])) {
          best = candidate;
        }
        break;
      }
    }
  }

  return best ?? { tier: null, capReason: `Tối đa 2 sao (cần Kháng ≥ ${g.other.res[0]}% & Giảm hiệu ứng ≥ ${g.other.reduce[0]}%)` };
}

/** Giám định trang bị theo bảng trọng số & ngưỡng cấu hình (`APPRAISAL_CONFIG`). */
export function appraiseEquip(
  item: Item | null | undefined,
  cfg: AppraisalConfig = APPRAISAL_CONFIG,
): EquipAppraisal | null {
  if (!item) return null;
  const def = itemDef(item);
  if (!def || KIND_SLOTS[def.kind].length === 0) return null;
  const q = item.q ?? QUALITY.normal;

  if (q >= QUALITY.purple || Boolean(def.gold) || Boolean(def.fixedMagic)) {
    const labelNote = q === QUALITY.platinum
      ? 'Trang bị Bạch Kim'
      : Boolean(def.gold) || q === QUALITY.gold
        ? 'Trang bị Hoàng Kim'
        : q === QUALITY.purple
          ? 'Trang bị Tím'
          : 'Trang bị thuộc tính cố định';
    return {
      tier: 'extreme',
      stars: APPRAISAL_TIER_STARS.extreme,
      label: APPRAISAL_TIER_LABELS.extreme,
      score: 0,
      special: true,
      lines: [],
      notes: [labelNote],
    };
  }

  if (!MAGIC_KINDS.includes(def.kind)) return null;
  if (q === QUALITY.normal) {
    return {
      tier: 'poor',
      stars: APPRAISAL_TIER_STARS.poor,
      label: APPRAISAL_TIER_LABELS.poor,
      score: 0,
      lines: [],
      notes: ['Trang bị trắng (không có dòng ma thuật)'],
    };
  }

  const slotW = cfg.weightsByKind[def.kind] ?? {};
  const isSongDao = def.id.startsWith('melee-5-') || def.name.includes('Song Đao');
  const notes: string[] = [];
  const lineDetails: AppraisalLineDetail[] = [];
  const rawLines: { attr: string; val: number; hidden: boolean; pos: number }[] = [];
  let raw = 0;

  (item.magic ?? []).forEach(([attr, val, hiddenFlag], pos) => {
    if (!val) return;
    const hidden = Boolean(hiddenFlag);
    rawLines.push({ attr, val, hidden, pos });
    const w = slotW[attr] ?? cfg.defaultAttrWeight;
    const maxV = attrMaxValue(attr, !hidden, val);
    const ratio = Math.min(1, val / maxV);
    let pts = w * nearMaxMultiplier(ratio, cfg) * posMultiplier(pos, hidden, cfg);
    if (isSongDao && attr === 'addcolddamage_v') {
      pts *= cfg.dualBladeColdPenalty;
      notes.push(`Song Đao: giảm Băng sát ngoại (×${cfg.dualBladeColdPenalty})`);
    }
    raw += pts;
    lineDetails.push({
      text: attrText(attr, val),
      points: Math.round(pts * 10) / 10,
    });
  });

  const has = (attr: string, minVal: number, maxPos = 5) =>
    rawLines.some(l => l.pos <= maxPos && l.attr === attr && l.val >= minVal);

  let bonusPct = 0;
  if (def.kind === 'melee' || def.kind === 'range') {
    const speedOk = has('attackspeed_v', 20);
    const coldOutOk = !isSongDao && has('addcolddamage_v', 70);
    const stealOk = has('steallifeenhance_p', 5) || has('stealmanaenhance_p', 5);
    if (speedOk && (coldOutOk || stealOk)) {
      bonusPct += cfg.comboBonusPct;
      notes.push(`Combo vũ khí ngoại (+${Math.round(cfg.comboBonusPct * 100)}%)`);
    }
  }

  if (def.kind === 'armor' || def.kind === 'boot' || def.kind === 'amulet') {
    const coreOk = (def.kind === 'armor' && has('fasthitrecover_v', 30, 3))
      || (def.kind === 'boot' && has('fastwalkrun_p', 30, 3))
      || (def.kind === 'amulet' && has('allres_p', 15, 3));
    const subOk = def.kind === 'amulet'
      ? RES_ELEMENTAL.some(a => has(a, 15, 3))
      : RES_ALL_SINGLE.some(a => has(a, 20, 3));
    if (coreOk && subOk) {
      bonusPct += cfg.comboBonusPct;
      notes.push(`Combo 4 dòng đầu (+${Math.round(cfg.comboBonusPct * 100)}%)`);
    }
  }

  const preferred = cfg.preferredSeries[def.kind];
  const seriesMatch = item.series !== undefined && Boolean(preferred?.includes(item.series));
  let total = raw * (1 + bonusPct);
  let bootCapped = false;

  if (def.kind === 'boot' && !has('fastwalkrun_p', cfg.bootMinWalkRun)) {
    const cap = Math.max(0, cfg.fairMin - 1);
    bootCapped = true;
    if (total > cap) total = cap;
    notes.push(`Giày thiếu tốc chạy ≥ ${cfg.bootMinWalkRun}%`);
  }

  if (!bootCapped && seriesMatch && cfg.seriesBonus > 0) {
    total += cfg.seriesBonus;
    notes.push(`Đúng Ngũ hành bộ Thủy (+${cfg.seriesBonus}đ)`);
  }

  total = Math.round(total * 10) / 10;
  let tier: AppraisalTier = total >= cfg.goodMin ? 'good' : total >= cfg.fairMin ? 'fair' : 'poor';

  if (!bootCapped) {
    if (def.kind === 'melee' || def.kind === 'range') {
      const combo = evaluateComboTier(def.kind, rawLines, isSongDao, total, seriesMatch, cfg);
      if (combo) {
        tier = combo.tier;
        notes.unshift(combo.tier === 'extreme'
          ? `5 sao (${combo.specName} · MAX mốc${cfg.requireSeriesForExtreme ? ' & đúng Ngũ hành' : ''})`
          : combo.missedSeries
            ? `4 sao (${combo.specName} · lệch Ngũ hành bộ Thủy)`
            : `4 sao (${combo.specName})`);
      }
    } else {
      const gate = evaluateDefenseSlotTier(def.kind, item.series, rawLines, seriesMatch, cfg);
      if (gate.tier !== null) {
        tier = gate.tier;
        if (gate.note) notes.unshift(gate.note);
      } else {
        tier = total >= cfg.fairMin ? 'fair' : 'poor';
        if (total >= cfg.goodMin) notes.unshift(gate.capReason);
      }
    }
  }

  return {
    tier,
    stars: APPRAISAL_TIER_STARS[tier],
    label: APPRAISAL_TIER_LABELS[tier],
    score: total,
    lines: lineDetails,
    notes,
  };
}
