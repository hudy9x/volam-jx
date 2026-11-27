import { isoDistance } from '../geometry.js';
import { getSkill, skillCategory } from '../skills/index.js';

export const TACTICAL_SKILL_IDS = {
  DOAN_HON_THICH: 40,
  ME_ANH_TUNG: 710,
  NGU_TUYET_AN: 713,
  MA_AM_PHE_PHACH: 715,
  XUAT_U_BAT_NHIEM: 716,
  XUAT_U_STATE: 738,
  TAP_DAP_LUU_TINH: 2118,
} as const;

export const TACTICAL_GAP_MS = 800;
/** #40 Đoạn Hồn Thích không có skill_mintimepercast_v trong dữ liệu gốc nên tự giãn nhịp để tránh spam. */
export const TACTICAL_DASH_RETRY_MS = 2500;

export interface TacticalEnemy {
  id: string;
  x: number;
  y: number;
  isPlayer?: boolean;
  isTower?: boolean;
}

export interface TacticalContext {
  me: {
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    mounted?: boolean;
    states?: Iterable<number>;
    sp?: number;
  };
  target: TacticalEnemy | null;
  enemies: readonly TacticalEnemy[];
  retreatAnchor?: { x: number; y: number } | null;
  readyIgnoreMount: (skillId: number) => boolean;
  allowStealthEngage?: boolean;
}

export interface TacticalAction {
  skill: number;
  targetId?: string;
  x: number;
  y: number;
  lock?: boolean;
  reach?: number;
  needDismount?: boolean;
  reason: 'cleanse' | 'escape' | 'cc' | 'stealth' | 'engage';
}

function blinkPointAway(
  me: { x: number; y: number },
  threat: { x: number; y: number },
  retreatAnchor: { x: number; y: number } | null | undefined,
  maxDist: number,
): { x: number; y: number } {
  const useAnchor = retreatAnchor && isoDistance(me.x, me.y, retreatAnchor.x, retreatAnchor.y) > 80;
  const dx = useAnchor ? retreatAnchor.x - me.x : me.x - threat.x;
  const dy = useAnchor ? (retreatAnchor.y - me.y) * 2 : (me.y - threat.y) * 2;
  const len = Math.hypot(dx, dy) || 1;
  return {
    x: Math.round(me.x + (dx / len) * maxDist),
    y: Math.round(me.y + ((dy / len) * maxDist) * 0.5),
  };
}

function blinkPointToward(
  me: { x: number; y: number },
  target: { x: number; y: number },
  stopDist: number,
  maxDist: number,
): { x: number; y: number } {
  const dist = isoDistance(me.x, me.y, target.x, target.y);
  const travel = Math.min(maxDist, Math.max(40, dist - stopDist));
  const dx = target.x - me.x;
  const dy = (target.y - me.y) * 2;
  const len = Math.hypot(dx, dy) || 1;
  return {
    x: Math.round(me.x + (dx / len) * travel),
    y: Math.round(me.y + ((dy / len) * travel) * 0.5),
  };
}

/**
 * Chọn tối đa 1 kỹ năng chiến thuật / cơ động theo tình huống giao tranh.
 * Không đưa vào vòng buff duy trì để tránh xả nhầm ngoài giao tranh hoặc lúc đứng yên.
 */
export function pickTacticalSkill(ctx: TacticalContext): TacticalAction | null {
  const { me, target, enemies, retreatAnchor, readyIgnoreMount } = ctx;
  const hpRatio = me.maxHp > 0 ? me.hp / me.maxHp : 1;
  const states = new Set(me.states ?? []);

  let nearestThreat: TacticalEnemy | null = null;
  let nearestThreatDist = Infinity;
  let countWithin180 = 0;
  let countWithin280 = 0;
  let countWithin360 = 0;
  let countWithin450 = 0;

  for (const e of enemies) {
    if (e.isTower) continue;
    const d = isoDistance(me.x, me.y, e.x, e.y);
    if (d < nearestThreatDist) {
      nearestThreatDist = d;
      nearestThreat = e;
    }
    if (d <= 180) countWithin180++;
    if (d <= 280) countWithin280++;
    if (d <= 360) countWithin360++;
    if (d <= 450) countWithin450++;
  }

  // 1. Giải / miễn khống chế (#716 Xuất Ứ Bất Nhiễm -> #738)
  if (!states.has(TACTICAL_SKILL_IDS.XUAT_U_STATE) && readyIgnoreMount(TACTICAL_SKILL_IDS.XUAT_U_BAT_NHIEM)) {
    let hasDebuff = false;
    for (const st of states) {
      const sk = getSkill(st);
      if (sk && skillCategory(sk) === 'debuff') {
        hasDebuff = true;
        break;
      }
    }
    const targetDist = target && !target.isTower ? isoDistance(me.x, me.y, target.x, target.y) : Infinity;
    const inCombatDanger = (countWithin360 > 0 || targetDist <= 420) && (hpRatio < 0.75 || countWithin280 >= 2);
    if (hasDebuff || inCombatDanger) {
      return {
        skill: TACTICAL_SKILL_IDS.XUAT_U_BAT_NHIEM,
        x: me.x,
        y: me.y,
        lock: false,
        needDismount: Boolean(getSkill(TACTICAL_SKILL_IDS.XUAT_U_BAT_NHIEM)?.noHorse && me.mounted),
        reason: 'cleanse',
      };
    }
  }

  // 2. Tàng hình thoát thân (#713 Ngự Tuyết Ẩn)
  if (!states.has(TACTICAL_SKILL_IDS.NGU_TUYET_AN) && readyIgnoreMount(TACTICAL_SKILL_IDS.NGU_TUYET_AN)) {
    if (hpRatio < 0.50 && countWithin450 > 0) {
      return {
        skill: TACTICAL_SKILL_IDS.NGU_TUYET_AN,
        x: me.x,
        y: me.y,
        lock: false,
        needDismount: Boolean(me.mounted),
        reason: 'escape',
      };
    }
  }

  // 3. Dịch chuyển thoát thân (#710 Mê Ảnh Tung, #2118 Táp Đạp Lưu Tinh)
  if (nearestThreat) {
    if (readyIgnoreMount(TACTICAL_SKILL_IDS.ME_ANH_TUNG) && nearestThreatDist <= 400 && (hpRatio < 0.45 || nearestThreatDist <= 160)) {
      const pt = blinkPointAway(me, nearestThreat, retreatAnchor, 500);
      return {
        skill: TACTICAL_SKILL_IDS.ME_ANH_TUNG,
        x: pt.x,
        y: pt.y,
        lock: false,
        reason: 'escape',
      };
    }
    if (readyIgnoreMount(TACTICAL_SKILL_IDS.TAP_DAP_LUU_TINH) && nearestThreatDist <= 380 && hpRatio < 0.40) {
      const pt = blinkPointAway(me, nearestThreat, retreatAnchor, 280);
      return {
        skill: TACTICAL_SKILL_IDS.TAP_DAP_LUU_TINH,
        x: pt.x,
        y: pt.y,
        lock: false,
        needDismount: Boolean(me.mounted),
        reason: 'escape',
      };
    }
  }

  // 4. Khống chế diện rộng (#715 Ma Âm Phệ Phách -> #723 Hoảng loạn, tầm 180 px)
  if (countWithin180 > 0 && readyIgnoreMount(TACTICAL_SKILL_IDS.MA_AM_PHE_PHACH)) {
    return {
      skill: TACTICAL_SKILL_IDS.MA_AM_PHE_PHACH,
      x: me.x,
      y: me.y,
      lock: false,
      needDismount: Boolean(getSkill(TACTICAL_SKILL_IDS.MA_AM_PHE_PHACH)?.noHorse && me.mounted),
      reason: 'cc',
    };
  }

  // 5. Tàng hình áp sát bất ngờ (#713 Ngự Tuyết Ẩn)
  if (
    ctx.allowStealthEngage !== false
    && !states.has(TACTICAL_SKILL_IDS.NGU_TUYET_AN)
    && readyIgnoreMount(TACTICAL_SKILL_IDS.NGU_TUYET_AN)
    && target?.isPlayer
    && !target.isTower
    && hpRatio >= 0.50
  ) {
    const dist = isoDistance(me.x, me.y, target.x, target.y);
    if (dist >= 240 && dist <= 650) {
      return {
        skill: TACTICAL_SKILL_IDS.NGU_TUYET_AN,
        x: me.x,
        y: me.y,
        lock: false,
        needDismount: Boolean(me.mounted),
        reason: 'stealth',
      };
    }
  }

  // 6. Lao vào tấn công bất ngờ (#40 Đoạn Hồn Thích, #2118 Táp Đạp Lưu Tinh)
  if (target && !target.isTower) {
    const dist = isoDistance(me.x, me.y, target.x, target.y);
    if (hpRatio >= 0.35 && readyIgnoreMount(TACTICAL_SKILL_IDS.DOAN_HON_THICH) && dist >= 105 && dist <= 200) {
      return {
        skill: TACTICAL_SKILL_IDS.DOAN_HON_THICH,
        targetId: target.id,
        x: target.x,
        y: target.y,
        lock: true,
        reach: 195,
        reason: 'engage',
      };
    }
    if (hpRatio >= 0.50 && readyIgnoreMount(TACTICAL_SKILL_IDS.TAP_DAP_LUU_TINH) && dist >= 160 && dist <= 320) {
      const pt = blinkPointToward(me, target, 45, 280);
      return {
        skill: TACTICAL_SKILL_IDS.TAP_DAP_LUU_TINH,
        x: pt.x,
        y: pt.y,
        lock: false,
        needDismount: Boolean(me.mounted),
        reason: 'engage',
      };
    }
  }

  return null;
}
