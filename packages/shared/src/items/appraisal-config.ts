import type { ItemKind } from './items.js';

export type AppraisalTier = 'poor' | 'fair' | 'good' | 'superb' | 'extreme';

export const APPRAISAL_TIER_LABELS: Record<AppraisalTier, string> = {
  poor: '1 sao',
  fair: '2 sao',
  good: '3 sao',
  superb: '4 sao',
  extreme: '5 sao',
};

export const APPRAISAL_TIER_STARS: Record<AppraisalTier, 1 | 2 | 3 | 4 | 5> = {
  poor: 1,
  fair: 2,
  good: 3,
  superb: 4,
  extreme: 5,
};

export interface SlotTierGates {
  /** Dây chuyền: ngưỡng [3 sao, 4 sao, 5 sao] cho Kháng tất cả & Kháng đơn. */
  amulet: {
    allRes: readonly [number, number, number];
    singleRes: readonly [number, number, number];
    altLucky: readonly [number, number, number];
    altReduce: readonly [number, number, number];
  };
  /** Áo: Phục hồi [30, 40, 40], Kháng [18, 20, 22], 5 sao cần Giảm hiệu ứng >= 40 (dòng 2 & 4) hoặc SL bù Kim/Mộc. */
  armor: {
    hitRecover: readonly [number, number, number];
    res: readonly [number, number, number];
    extremeReduce: number;
    extremeAltLife: number;
  };
  /** Giày: Tốc chạy [30, 38, 40], Kháng [16, 20, 24], 5 sao cần Giảm hiệu ứng >= 30 (dòng 2 & 4) hoặc SL bù Kim/Mộc. */
  boot: {
    walkRun: readonly [number, number, number];
    res: readonly [number, number, number];
    extremeReduce: number;
    extremeAltLife: number;
  };
  /** Mũ / Đai lưng / Bao tay / Nhẫn / Ngọc bội: Kháng [18, 20, 24] + Giảm hiệu ứng [30, 40, 40] (4★/5★ trong 4 dòng đầu). */
  other: {
    res: readonly [number, number, number];
    reduce: readonly [number, number, number];
    altLife: readonly [number, number, number];
    altLucky: readonly [number, number, number];
  };
}

export interface AppraisalConfig {
  /** Ngưỡng điểm tối thiểu để đạt 2 sao (dưới mức này là 1 sao). */
  fairMin: number;
  /** Ngưỡng điểm tối thiểu để đạt 3 sao. */
  goodMin: number;
  /** Ngưỡng % so với max tối thiểu của dòng hiếm để đạt 4 sao (0–100). */
  superbRarePct: number;
  /** Ngưỡng % so với max tối thiểu của dòng đơn giản (SL/NL) để đạt 4 sao (0–100). */
  superbSimplePct: number;
  /** Ngưỡng % so với max tối thiểu của dòng hiếm dải rộng để đạt 5 sao (0–100). */
  extremeRarePct: number;
  /** Ngưỡng % so với max tối thiểu của dòng đơn giản (SL/NL) để đạt 5 sao (0–100). */
  extremeSimplePct: number;
  /** Hệ số nhân độ gần max theo 5 bậc: [<40%, 40–59%, 60–79%, 80–94%, ≥95%]. */
  mSteps: readonly [number, number, number, number, number];
  /** Hệ số theo vị trí dòng trên trang bị. */
  kPos: {
    visible: number;
    hidden1: number;
    hidden2: number;
    hidden3: number;
  };
  /** Thưởng % tổng điểm khi đủ combo cốt lõi. */
  comboBonusPct: number;
  /** Hệ số giảm điểm Băng sát ngoại trên Song Đao (chuyên nội công). */
  dualBladeColdPenalty: number;
  /** Tốc chạy tối thiểu trên Giày; thấp hơn sẽ bị kẹp trần dưới ngưỡng 2 sao. */
  bootMinWalkRun: number;
  /** Điểm cộng khi trang bị đúng vòng Ngũ hành chuẩn bộ Vũ khí Thủy. */
  seriesBonus: number;
  /** Bắt buộc đúng vòng Ngũ hành bộ Vũ khí Thủy mới được lên 5 sao. */
  requireSeriesForExtreme: boolean;
  /** Trọng số mặc định nếu thuộc tính chưa khai báo trong `weightsByKind`. */
  defaultAttrWeight: number;
  /** Vòng Ngũ hành chuẩn bộ Vũ khí Thủy (0 Kim, 1 Mộc, 2 Thủy, 3 Hỏa, 4 Thổ). */
  preferredSeries: Partial<Record<ItemKind, readonly number[]>>;
  /** Các thuộc tính mốc rời rạc bắt buộc đạt MAX 100% khi xét cấp 5 sao. */
  mustMaxAttrs: readonly string[];
  /** Các thuộc tính đơn giản dùng ngưỡng mềm (`superbSimplePct` / `extremeSimplePct`). */
  simpleAttrs: readonly string[];
  /** Bảng trọng số từng thuộc tính theo loại trang bị (chỉnh trực tiếp tại đây). */
  weightsByKind: Partial<Record<ItemKind, Record<string, number>>>;
  /** Cổng thuộc tính bắt buộc cho 3★ / 4★ / 5★ trên phòng cụ & trang sức. */
  slotGates: SlotTierGates;
}

const BASE_ARMOR_WEIGHTS: Record<string, number> = {
  physicsres_p: 32,
  poisonres_p: 24,
  coldres_p: 24,
  fireres_p: 24,
  lightingres_p: 24,
  freezetimereduce_p: 10,
  stuntimereduce_p: 10,
  poisontimereduce_p: 10,
  lifemax_v: 20,
  manamax_v: 14,
  lifereplenish_v: 8,
  manareplenish_v: 4,
  meleedamagereturn_v: 10,
  strength_v: 5,
  dexterity_v: 5,
  vitality_v: 6,
  damage2addmana_p: 4,
};

const WEAPON_WEIGHTS: Record<string, number> = {
  allskill_v: 90,
  attackspeed_v: 34,
  addcolddamage_v: 32,
  addcoldmagic_v: 30,
  addpoisonmagic_v: 26,
  addlightingmagic_v: 26,
  steallifeenhance_p: 26,
  stealmanaenhance_p: 26,
  addphysicsdamage_p: 14,
  addphysicsmagic_v: 14,
  addfiremagic_v: 14,
  addphysicsdamage_v: 10,
  addpoisondamage_v: 8,
  attackratingenhance_v: 6,
  addfiredamage_v: 2,
  addlightingdamage_v: 2,
  lifemax_v: 6,
  manamax_v: 5,
  physicsres_p: 6,
  poisonres_p: 4,
  coldres_p: 4,
  fireres_p: 4,
  lightingres_p: 4,
  freezetimereduce_p: 2,
  stuntimereduce_p: 2,
  poisontimereduce_p: 2,
};

/** Cấu hình chấm điểm & trọng số Giám định trang bị (nguồn chỉnh sửa duy nhất cho client/shared). */
export const APPRAISAL_CONFIG: AppraisalConfig = {
  fairMin: 28,
  goodMin: 48,
  superbRarePct: 60,
  superbSimplePct: 40,
  extremeRarePct: 80,
  extremeSimplePct: 60,
  mSteps: [0.20, 0.45, 0.75, 1.10, 1.50],
  kPos: {
    visible: 1.0,
    hidden1: 1.0,
    hidden2: 0.9,
    hidden3: 0.25,
  },
  comboBonusPct: 0.15,
  dualBladeColdPenalty: 0.15,
  bootMinWalkRun: 20,
  seriesBonus: 6,
  requireSeriesForExtreme: false,
  defaultAttrWeight: 2,
  preferredSeries: {
    melee: [2],
    range: [2],
    helm: [2],
    armor: [0],
    amulet: [0],
    belt: [4],
    ring: [1, 4],
    cuff: [3],
    pendant: [3],
    boot: [1],
  },
  mustMaxAttrs: [
    'attackspeed_v',
    'fastwalkrun_p',
    'fasthitrecover_v',
    'allres_p',
    'freezetimereduce_p',
    'stuntimereduce_p',
    'poisontimereduce_p',
    'allskill_v',
  ],
  simpleAttrs: [
    'lifemax_v',
    'manamax_v',
    'staminamax_v',
    'lifereplenish_v',
    'manareplenish_v',
  ],
  weightsByKind: {
    melee: { ...WEAPON_WEIGHTS },
    range: { ...WEAPON_WEIGHTS },
    armor: { ...BASE_ARMOR_WEIGHTS, fasthitrecover_v: 24, physicsres_p: 36 },
    helm: { ...BASE_ARMOR_WEIGHTS, lifemax_v: 22 },
    boot: {
      ...BASE_ARMOR_WEIGHTS,
      fastwalkrun_p: 26,
      physicsres_p: 30,
      poisonres_p: 22,
      coldres_p: 22,
      fireres_p: 22,
      lightingres_p: 22,
      freezetimereduce_p: 10,
      stuntimereduce_p: 10,
      poisontimereduce_p: 10,
      lifemax_v: 18,
    },
    belt: { ...BASE_ARMOR_WEIGHTS, lifemax_v: 22 },
    cuff: { ...BASE_ARMOR_WEIGHTS, lifemax_v: 22 },
    amulet: { ...BASE_ARMOR_WEIGHTS, allres_p: 50, lucky_v: 40, physicsres_p: 30, lifemax_v: 18 },
    ring: { ...BASE_ARMOR_WEIGHTS, allskill_v: 90, lucky_v: 40, physicsres_p: 30 },
    pendant: { ...BASE_ARMOR_WEIGHTS, lucky_v: 40, physicsres_p: 30 },
  },
  slotGates: {
    amulet: {
      allRes: [10, 15, 20],
      singleRes: [10, 15, 20],
      altLucky: [6, 8, 10],
      altReduce: [30, 40, 40],
    },
    armor: {
      hitRecover: [30, 40, 40],
      res: [18, 20, 22],
      extremeReduce: 40,
      extremeAltLife: 180,
    },
    boot: {
      walkRun: [30, 38, 40],
      res: [16, 20, 24],
      extremeReduce: 30,
      extremeAltLife: 180,
    },
    other: {
      res: [18, 20, 24],
      reduce: [30, 40, 40],
      altLife: [120, 150, 180],
      altLucky: [6, 8, 10],
    },
  },
};
