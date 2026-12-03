import test from 'node:test';
import assert from 'node:assert/strict';
import { describeSkill, getSkill, maxLevelOf, type TipLine } from '@vltk/shared';
import { mergeSkillTipLines } from '../apps/client/src/ui/tips/skillTipMerge.ts';

const line = (text: string): TipLine => [{ text }];

test('merges changed single values inline with muted arrow', () => {
  const cur = [line('Sát thương vật lý: 45%'), line('Tiêu hao nội lực: 3')];
  const nxt = [line('Sát thương vật lý: 55%'), line('Tiêu hao nội lực: 4')];
  const merged = mergeSkillTipLines(cur, nxt);

  assert.deepEqual(merged, [
    [{ text: 'Sát thương vật lý: 45%' }, { text: ' → 55%', muted: true }],
    [{ text: 'Tiêu hao nội lực: 3' }, { text: ' → 4', muted: true }],
  ]);
});

test('does not emit arrow when next-level value is unchanged', () => {
  const cur = [line('Phạm vi hiệu quả: 90'), line('Thời gian giãn cách: 0.3 giây')];
  const nxt = [line('Phạm vi hiệu quả: 90'), line('Thời gian giãn cách: 0.3 giây')];
  const merged = mergeSkillTipLines(cur, nxt);

  assert.deepEqual(merged, [
    [{ text: 'Phạm vi hiệu quả: 90' }],
    [{ text: 'Thời gian giãn cách: 0.3 giây' }],
  ]);
});

test('merges Vietnamese min-max range tokens cleanly', () => {
  const cur = [line('Băng sát: 19 đến 19 điểm')];
  const nxt = [line('Băng sát: 22 đến 22 điểm')];
  const merged = mergeSkillTipLines(cur, nxt);

  assert.deepEqual(merged, [
    [{ text: 'Băng sát: 19 đến 19' }, { text: ' → 22 đến 22', muted: true }, { text: ' điểm' }],
  ]);
});

test('emits no muted spans when skill is at max level (next is null)', () => {
  const cur = [line('Sát thương vật lý: 141%')];
  const merged = mergeSkillTipLines(cur, null);

  assert.deepEqual(merged, [[{ text: 'Sát thương vật lý: 141%' }]]);
});

test('merges real skills from @vltk/shared without dropping lines', () => {
  for (const id of [14, 16, 19, 716]) {
    const s = getSkill(id);
    assert.ok(s, `skill ${id} should exist`);
    const tip = describeSkill(s, 5, maxLevelOf(s));
    const merged = mergeSkillTipLines(tip.current, tip.next);
    assert.ok(merged.length >= tip.current.length);
    assert.ok(merged.some(l => l.some(span => span.muted && span.text.includes('→'))));
  }
});
