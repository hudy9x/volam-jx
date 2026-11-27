import type { LearnTier, SkillPack } from '../../core/types.js';
import { SKILLS } from './skills.gen.js';
import { TUNING } from './tuning.js';

/** 21 kỹ năng chính thức của Hoa Sơn (12 tầng, mỗi kỹ năng 1 icon riêng biệt). */
export const HUASHAN_LEARN: LearnTier[] = [
  { label: 'Nhập môn', level: 10, skills: [1347, 1372] },
  { label: 'Cấp 10', level: 10, skills: [1349, 1350, 1374] },
  { label: 'Cấp 20', level: 20, skills: [1375] },
  { label: 'Cấp 30', level: 30, skills: [1351, 1376] },
  { label: 'Cấp 40', level: 40, skills: [1354, 1378] },
  { label: 'Cấp 50', level: 50, skills: [1355, 1379] },
  { label: 'Cấp 60', level: 60, skills: [1360, 1380] },
  { label: 'Trấn phái', level: 60, skills: [1358] },
  { label: 'Cấp 90', level: 90, skills: [1364, 1382] },
  { label: 'Cấp 120', level: 120, skills: [1365] },
  { label: 'Thất truyền', level: 120, skills: [1370] },
  { label: 'Cấp 150', level: 150, skills: [1369, 1384] },
];

export const huashan: SkillPack = { id: 'huashan', name: 'Hoa Sơn', skills: SKILLS, learn: HUASHAN_LEARN, tuning: TUNING };
