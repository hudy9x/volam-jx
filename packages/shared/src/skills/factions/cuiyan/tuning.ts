import type { SkillTuning } from '../../core/types.js';

/**
 * Hand adjustments for Thúy Yên (kept when gen:skills runs again). Keys are original skill ids, e.g.
 *   29: { damage: 1.2 },          // Trảm Long Quyết hits 20% harder
 *   40: { disabled: 'Chưa hỗ trợ' },
 */
export const TUNING: Record<number, SkillTuning> = {
  // Băng Tước Hoạt Kỳ giữ 3 tia như volam-3005 (skill-overrides.ts), hạ hệ số sát thương về mặt bằng ~5.000–5.800/tia
  // (tránh gộp cả hệ số nhân SHXT 1 tia lẫn 3 tia của 3005).
  1063: { damage: 0.48 },
};
