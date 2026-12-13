import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ITEMS,
  halfMaxCap,
  pickFarmBotLineCount,
  rollFarmBotArmorLines,
  rollFarmBotWeaponLines,
} from '../packages/shared/src/index.js';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('pickFarmBotLineCount phân phối ~70% 3 dòng và chỉ trả về 3..5', () => {
  const rng = mulberry32(123456);
  const counts = { 3: 0, 4: 0, 5: 0 };
  const N = 10_000;
  for (let i = 0; i < N; i++) {
    const n = pickFarmBotLineCount(rng);
    assert.ok(n === 3 || n === 4 || n === 5);
    counts[n]++;
  }
  const ratio3 = counts[3] / N;
  assert.ok(ratio3 >= 0.67 && ratio3 <= 0.73, `Tỉ lệ 3 dòng phải ~70%, nhận ${ratio3}`);
});

test('rollFarmBotArmorLines sinh 3–5 dòng đúng chẵn/lẻ hiện-ẩn và chặn trần 50% max trên 9 ô', () => {
  const rng = mulberry32(20261213);
  const defs = [
    ITEMS['helm-11-10'],
    ITEMS['armor-11-10'],
    ITEMS['belt-0-10'],
    ITEMS['boot-0-7'],
    ITEMS['cuff-0-10'],
    ITEMS['amulet-0-10'],
    ITEMS['ring-0-10'],
    ITEMS['pendant-0-10'],
  ];
  for (const def of defs) {
    assert.ok(def, 'Thiếu ItemDef mẫu');
    for (let series = 0; series < 5; series++) {
      for (let i = 0; i < 40; i++) {
        const lines = rollFarmBotArmorLines(def, series, rng);
        assert.ok(lines.length >= 3 && lines.length <= 5, `${def.id} phải có 3–5 dòng, nhận ${lines.length}`);
        lines.forEach(([attr, val, hidden], pos) => {
          if (pos % 2 === 0) assert.equal(hidden, undefined, `Dòng ${pos} của ${def.id} phải là dòng hiện`);
          else assert.equal(hidden, 1, `Dòng ${pos} của ${def.id} phải là dòng ẩn`);
          assert.ok(val <= halfMaxCap(attr), `${def.id} dòng ${attr}=${val} vượt trần 50% (${halfMaxCap(attr)})`);
        });
      }
    }
  }
  assert.equal(halfMaxCap('allres_p'), 10);
  assert.equal(halfMaxCap('allskill_v'), 1);
  assert.equal(halfMaxCap('lifemax_v'), 100);
  assert.equal(halfMaxCap('fastwalkrun_p'), 20);
});

test('rollFarmBotWeaponLines giữ tốc đánh 20–30, hút SL riêng Thiên Vương, hút NL cho phái khác và trần 50%', () => {
  const rng = mulberry32(998877);
  const weapons = [
    { def: ITEMS['melee-3-7'], faction: 'tianwang' },
    { def: ITEMS['melee-3-7'], faction: 'tianren' },
    { def: ITEMS['melee-1-7'], faction: 'kunlun' },
    { def: ITEMS['melee-0-7'], faction: 'huashan' },
    { def: ITEMS['melee-2-7'], faction: 'gaibang' },
    { def: ITEMS['range-0-7'], faction: 'tangmen' },
  ];

  for (const { def, faction } of weapons) {
    assert.ok(def, `Thiếu vũ khí cho ${faction}`);
    for (let i = 0; i < 50; i++) {
      const series = i % 5;
      const lines = rollFarmBotWeaponLines(def, series, faction, rng);
      assert.ok(lines.length >= 3 && lines.length <= 5, `${faction} ${def.id} phải có 3–5 dòng, nhận ${lines.length}`);

      assert.equal(lines[0][0], 'attackspeed_v');
      assert.ok(lines[0][1] === 20 || lines[0][1] === 30, `Tốc độ đánh phải 20 hoặc 30, nhận ${lines[0][1]}`);
      assert.equal(lines[0][2], undefined);

      if (faction === 'tianwang') {
        assert.equal(lines[2][0], 'steallifeenhance_p');
        assert.ok(lines[2][1] >= 3 && lines[2][1] <= 5);
        assert.ok(!lines.some(([a]) => a === 'stealmanaenhance_p'), 'Thiên Vương không dùng hút nội lực');
      } else {
        assert.equal(lines[2][0], 'stealmanaenhance_p');
        assert.ok(lines[2][1] >= 3 && lines[2][1] <= 5);
        assert.ok(!lines.some(([a]) => a === 'steallifeenhance_p'), `${faction} không dùng hút sinh lực`);
      }

      lines.forEach(([attr, val, hidden], pos) => {
        if (pos % 2 === 0) assert.equal(hidden, undefined, `Dòng ${pos} của ${def.id} phải hiện`);
        else assert.equal(hidden, 1, `Dòng ${pos} của ${def.id} phải ẩn`);
        if (attr !== 'attackspeed_v') {
          assert.ok(val <= halfMaxCap(attr), `${faction} ${def.id} dòng ${attr}=${val} vượt trần 50% (${halfMaxCap(attr)})`);
        }
      });
    }
  }
});
