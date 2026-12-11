import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getSkill, guessRoute, learnableSkills, levelCap, planPotential, planSkills, raiseError, skillRoutes,
} from '../packages/shared/src/index.js';

const zero = { str: 0, dex: 0, vit: 0, eng: 0 };

const known = (faction: string, level: number, exclude: number[] = []) => Object.fromEntries(
  learnableSkills(faction)
    .filter(id => (getSkill(id)!.reqLevel ?? 1) <= level && !exclude.includes(id))
    .map(id => [id, 0]),
);

const EXPECTED_SUPPORT: Record<string, { tranPhai: number; support: number[]; excluded: number[] }> = {
  shaolin: {
    tranPhai: 273,
    support: [15, 16, 20, 21, 709],
    excluded: [1220],
  },
  gaibang: {
    tranPhai: 130,
    support: [129, 277, 360, 714],
    excluded: [1227, 1072],
  },
  tianwang: {
    tranPhai: 36,
    support: [33, 40, 42, 708],
    excluded: [1221],
  },
};

test('skillRoutes includes all support skills and excludes lost/unwanted skills for shaolin, gaibang, tianwang', () => {
  for (const [faction, cfg] of Object.entries(EXPECTED_SUPPORT)) {
    const routes = skillRoutes(faction);
    assert.ok(routes.length > 0, `${faction} must have routes`);
    for (const route of routes) {
      assert.ok(route.skills.includes(cfg.tranPhai), `${faction}/${route.id} missing trấn phái ${cfg.tranPhai}`);
      for (const id of cfg.support) {
        assert.ok(route.skills.includes(id), `${faction}/${route.id} missing support skill ${id}`);
      }
      for (const id of cfg.excluded) {
        assert.equal(route.skills.includes(id), false, `${faction}/${route.id} should not include ${id}`);
      }
    }
  }
});

test('planSkills keeps Trấn Phái -> level 10 -> rest + support priority and handles unlearned 120 skills', () => {
  for (const [faction, cfg] of Object.entries(EXPECTED_SUPPORT)) {
    const skill120 = cfg.support[cfg.support.length - 1];
    for (const route of skillRoutes(faction)) {
      const levels = known(faction, 200);
      const first = planSkills(faction, route.id, levels, 200, 30);
      assert.equal(first.rows.find(r => r.id === cfg.tranPhai)?.to, 30);
      for (const id of cfg.support) {
        assert.equal(first.rows.find(r => r.id === id)?.to, 0, `${faction}/${route.id} support ${id} must stay 0 after 30 pts`);
      }

      const lv10 = route.skills.filter(id => getSkill(id)?.reqLevel === 10);
      const second = planSkills(faction, route.id, levels, 200, 30 + lv10.length * 20);
      for (const id of lv10) {
        assert.equal(second.rows.find(r => r.id === id)?.to, 20);
      }
      for (const id of cfg.support) {
        assert.equal(second.rows.find(r => r.id === id)?.to, 0, `${faction}/${route.id} support ${id} must stay 0 before lv10 done`);
      }

      const full = planSkills(faction, route.id, levels, 200, 1000);
      assert.ok(full.remaining > 0);
      assert.equal(full.spent + full.remaining, 1000);
      for (const id of route.skills) {
        assert.equal(full.rows.find(r => r.id === id)?.to, levelCap(getSkill(id)!, 200));
      }

      const without120 = known(faction, 200, [skill120]);
      const planNo120 = planSkills(faction, route.id, without120, 200, 1000);
      const row120 = planNo120.rows.find(r => r.id === skill120);
      assert.equal(row120?.to, 0, `${faction}/${route.id} unlearned 120 skill ${skill120} must stay 0`);

      const applied = { ...without120 };
      let left = 1000;
      for (const row of planNo120.rows) {
        for (let k = row.before; k < row.to; k++) {
          assert.equal(raiseError(row.id, applied, 200, left), null);
          applied[row.id]++;
          left--;
        }
      }
      assert.equal(left, planNo120.remaining);
    }
  }
});

test('guessRoute ignores support skills so shared buffs do not skew weapon route detection', () => {
  const shaolinLevels = { ...known('shaolin', 200), 15: 20, 16: 20, 20: 20, 21: 20, 709: 20, 6: 1 };
  assert.equal(guessRoute('shaolin', shaolinLevels)?.id, 'blade');

  const gaibangLevels = { ...known('gaibang', 200), 129: 20, 277: 20, 360: 20, 714: 20, 116: 1 };
  assert.equal(guessRoute('gaibang', gaibangLevels)?.id, 'palm');

  const tianwangLevels = { ...known('tianwang', 200), 33: 20, 40: 20, 42: 20, 708: 20, 24: 1 };
  assert.equal(guessRoute('tianwang', tianwangLevels)?.id, 'blade');
});

test('planPotential preserves internal/external classification for all routes of the 3 factions', () => {
  const expected: Record<string, Record<string, 'external' | 'internal'>> = {
    shaolin: { staff: 'external', blade: 'external', fist: 'external' },
    gaibang: { staff: 'external', palm: 'internal' },
    tianwang: { spear: 'external', blade: 'external', hammer: 'external' },
  };
  for (const [faction, routes] of Object.entries(expected)) {
    const levels = known(faction, 200);
    for (const [routeId, kind] of Object.entries(routes)) {
      const plan = planPotential(faction, routeId, levels, zero, zero, zero, 100);
      const actual = plan.weights.eng > 0 && plan.weights.str === 0 ? 'internal' : 'external';
      assert.equal(actual, kind, `${faction}/${routeId} potential classification changed`);
    }
  }
});
