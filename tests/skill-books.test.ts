import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  FACTIONS,
  ITEMS,
  SHOP_ITEMS,
  SKILL_BOOK_ITEMS,
  describeItem,
  getSkill,
  learnTiers,
  newProgress,
  skillBookIdFor,
  skillBooksForFaction,
} from '../packages/shared/src/index.js';
import { useBook } from '../apps/server/src/world/progress.js';
import type { World } from '../apps/server/src/world/World.js';
import type { Sim } from '../apps/server/src/world/entity.js';

test('82 bí kíp võ công 90/120/150 khớp 100% với learnTiers của 13 môn phái và có đủ 3 icon phân biệt', () => {
  const expectedIds = new Set<string>();
  for (const fk of Object.keys(FACTIONS)) {
    const tiers = learnTiers(fk).filter(t => [90, 120, 150].includes(t.level) && t.label.startsWith('Cấp'));
    for (const t of tiers) {
      for (const sid of t.skills) {
        if (!getSkill(sid)) continue;
        expectedIds.add(skillBookIdFor(t.level as 90 | 120 | 150, sid));
      }
    }
  }

  assert.equal(SKILL_BOOK_ITEMS.length, 82);
  assert.equal(expectedIds.size, 82);
  for (const id of expectedIds) {
    assert.ok(ITEMS[id], `Thiếu item ${id}`);
    assert.ok(SHOP_ITEMS.kytran.some(it => it.id === id), `${id} phải có trong Kỳ Trân Các`);
  }

  // 3 icon phân biệt theo cấp 90 / 120 / 150
  const icons = new Set<string>();
  for (const b of SKILL_BOOK_ITEMS) {
    assert.equal(b.name, `Bí kíp võ công cấp ${b.book.tier}`);
    icons.add(b.icon);
    const p = `apps/client/public/assets/${b.icon}.webp`;
    assert.equal(fs.existsSync(p), true, `Thiếu file icon ${p}`);
  }
  assert.deepEqual([...icons].sort(), [
    'items/book_120_stunt',
    'items/book_150_miji',
    'items/obj_item_lection',
  ]);
});

test('Tooltip bí kíp hiển thị Phái, Kỹ năng, và chỉ hiển thị Hệ khi có nhiều hơn 1 skill ở tầng đó', () => {
  // Thiếu Lâm 90 (Đao): có Phái, Hệ, Kỹ năng
  const tlDao = ITEMS['book-90-321'];
  assert.ok(tlDao);
  const tipTl = describeItem(tlDao);
  const linesTl = tipTl.base.map(l => l.map(s => s.text).join(''));
  assert.ok(linesTl.includes('Phái: Thiếu Lâm'));
  assert.ok(linesTl.includes('Hệ: Đao'));
  assert.ok(linesTl.includes('Kỹ năng: Vô Tướng Trảm'));

  // Thiếu Lâm 120 (chỉ 1 chiêu): có Phái, Kỹ năng, KHÔNG có Hệ
  const tl120 = ITEMS['book-120-709'];
  assert.ok(tl120);
  const lines120 = describeItem(tl120).base.map(l => l.map(s => s.text).join(''));
  assert.ok(lines120.includes('Phái: Thiếu Lâm'));
  assert.equal(lines120.some(l => l.startsWith('Hệ:')), false);
  assert.ok(lines120.includes('Kỹ năng: Đại Thừa Như Lai Chú'));

  // Ngũ Độc 120 (2 chiêu): có Hệ
  const nd120 = skillBooksForFaction('wudu', 120);
  assert.equal(nd120.length, 2);
  assert.ok(nd120.every(b => Boolean(b.book.branch)));
});

test('useBook() học đúng kỹ năng theo bí kíp, chặn sai môn phái và chặn học trùng', () => {
  const notices: string[] = [];
  const w = {
    hooks: {
      notify: (_s: Sim, msg: string) => notices.push(msg),
      skills: () => {},
    },
  } as unknown as World;

  const prog = newProgress('kim');
  prog.level = 150;
  const sim = {
    a: { faction: 'shaolin', series: 0, hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, passiveFx: [] },
    skills: new Map<number, number>(),
    states: new Map(),
    progress: { prog, series: 'kim', skillExp: new Map(), equip: {} },
    stats: {},
  } as unknown as Sim;

  // Sai môn phái (Nga My 90 trên nhân vật Thiếu Lâm) -> từ chối
  const emeiBook = ITEMS['book-90-328']!.book!;
  assert.equal(useBook(w, sim, emeiBook), false);
  assert.ok(notices.at(-1)?.includes('Nga My'));

  // Đúng môn phái (Thiếu Lâm Đao 90 #321) -> học đúng 321, không học 318
  const tlDaoBook = ITEMS['book-90-321']!.book!;
  assert.equal(useBook(w, sim, tlDaoBook), true);
  assert.equal(sim.skills.get(321), 1);
  assert.equal(sim.skills.has(318), false);

  // Dùng lại lần nữa -> chặn học trùng
  assert.equal(useBook(w, sim, tlDaoBook), false);
  assert.ok(notices.at(-1)?.includes('Đã lĩnh ngộ'));
});
