import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRACTICE,
  getSkill,
  practicePerHit,
  skillExpToNext,
} from '@vltk/shared';

function simulateTierHours(skillId: number): {
  tierHours: [number, number, number, number];
  totalHours: number;
} {
  const s = getSkill(skillId);
  assert.ok(s, `Missing skill ${skillId}`);

  let lv = 1;
  let exp = 0;
  let hits = 0;
  const marks: Record<number, number> = {};

  while (lv < 20) {
    const gain = practicePerHit(s, lv);
    assert.ok(Number.isFinite(gain) && gain >= 1, `Invalid gain at lv ${lv}: ${gain}`);
    const need = skillExpToNext(s, lv);
    const neededHits = Math.ceil(Math.max(0, need - exp) / gain);
    hits += neededHits;
    exp += neededHits * gain;
    while (lv < 20 && exp >= skillExpToNext(s, lv)) {
      exp -= skillExpToNext(s, lv);
      lv++;
      marks[lv] = hits;
    }
  }

  const secPerHit = 1 / PRACTICE.hitsPerSecond;
  const h6 = (marks[6] * secPerHit) / 3600;
  const h11 = ((marks[11] - marks[6]) * secPerHit) / 3600;
  const h16 = ((marks[16] - marks[11]) * secPerHit) / 3600;
  const h20 = ((marks[20] - marks[16]) * secPerHit) / 3600;
  return {
    tierHours: [h6, h11, h16, h20],
    totalHours: (marks[20] * secPerHit) / 3600,
  };
}

test('PRACTICE.levelTiers scales time progressively across tiers (1h, 3h, 10h, 22h)', () => {
  const expected = [1, 3, 10, 22];
  const bounds: [number, number][] = [[1, 5], [6, 10], [11, 15], [16, 19]];
  for (const id of [323, 361, 372, 336, 365]) {
    const s = getSkill(id)!;
    const { tierHours } = simulateTierHours(id);
    for (let i = 0; i < expected.length; i++) {
      let tierExp = 0;
      for (let l = bounds[i][0]; l <= bounds[i][1]; l++) tierExp += skillExpToNext(s, l);
      const exactPerHit = Math.ceil(tierExp / (expected[i] * 3600 * PRACTICE.hitsPerSecond));
      const expectedActualHours = tierExp / exactPerHit / (3600 * PRACTICE.hitsPerSecond);
      assert.ok(
        Math.abs(tierHours[i] - expectedActualHours) < 0.02,
        `Skill #${id} tier ${i + 1}: expected ~${expectedActualHours.toFixed(3)}h, got ${tierHours[i].toFixed(3)}h`,
      );
      assert.ok(tierHours[i] <= expected[i] + 0.02);
    }

    const avgPerLv = [
      tierHours[0] / 5,
      tierHours[1] / 5,
      tierHours[2] / 5,
      tierHours[3] / 4,
    ];
    assert.ok(avgPerLv[0] < avgPerLv[1], `Skill #${id} avg/lv tier 1 < tier 2`);
    assert.ok(avgPerLv[1] < avgPerLv[2], `Skill #${id} avg/lv tier 2 < tier 3`);
    assert.ok(avgPerLv[2] < avgPerLv[3], `Skill #${id} avg/lv tier 3 < tier 4`);
  }
});

test('practicePerHit at level 20+ stays finite and >= 1', () => {
  for (const id of [323, 361, 372, 336, 365]) {
    const s = getSkill(id)!;
    const gain = practicePerHit(s, 20);
    assert.ok(Number.isFinite(gain) && gain >= 1);
  }
});
