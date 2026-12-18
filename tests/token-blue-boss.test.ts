import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  BAG_SIZE,
  BLUE_BOSS_LIFE,
  MAPS,
  SATTHU_HP_MUL,
  SERIES_KEYS,
  TOKEN,
  TOKEN_ITEM_ID,
  monsterCurve,
} from '@vltk/shared';
import type { World } from '../apps/server/src/world/World.js';
import type { Sim } from '../apps/server/src/world/entity.js';
import { spawnGmBlueBosses, useToken } from '../apps/server/src/world/token.js';

function makeWorldEnv(opts?: { safe?: boolean; mapId?: number }) {
  const notices: string[] = [];
  const sims = new Map<string, Sim>();
  const mapId = opts?.mapId ?? 319;
  const meta = MAPS[mapId] ?? { id: mapId, name: 'Test Map', safe: false, type: 'Field', raw: { entry: { x: 5000, y: 5000 } } };
  const safe = opts?.safe ?? false;

  const entry = meta.raw?.entry ?? { x: 5000, y: 5000 };

  const bag = Array(BAG_SIZE).fill(null);
  bag[0] = { uid: 'u-token', def: TOKEN_ITEM_ID };

  const player = {
    id: 'p-1',
    charId: 'char-1',
    kind: 'player',
    dead: false,
    bag,
    progress: { prog: { level: 120, exp: 0 } },
    a: { x: entry.x, y: entry.y, faction: 'shaolin', gender: 'male', stallTitle: '' },
    skills: new Map(),
  } as unknown as Sim;
  sims.set(player.id, player);

  const world = {
    sims,
    slots: [],
    grid: null,
    now: 10_000,
    nextMonsterId: 1,
    meta: { ...meta, safe },
    rules: { safe, pkAllowed: !safe, freePk: false, expMul: 1, dropMul: 1 },
    add(s: Sim) { sims.set(s.id, s); },
    hooks: {
      notify: (_s: Sim, text: string) => { notices.push(text); },
      log: () => {},
      skills: () => {},
      progress: () => {},
    },
  } as unknown as World;

  return { world, player, sims, notices };
}

test('useToken spawnBlueBoss gọi mặc định 5 Boss Xanh theo đúng cấp (10..100) và hệ ngũ hành', () => {
  const { world, player, sims, notices } = makeWorldEnv();
  const changed = useToken(world, player, 'spawnBlueBoss', undefined, undefined, undefined, {
    kind: 'blue',
    level: 30,
    element: 'thuy',
  });
  assert.equal(changed, false);

  const spawned = [...sims.values()].filter(s => s.kind === 'monster');
  assert.equal(spawned.length, TOKEN.blueBossDefaultCount);
  const expectedHp = monsterCurve(30).life * BLUE_BOSS_LIFE;
  for (const m of spawned) {
    assert.equal(m.gmSummoned, true);
    assert.equal(m.a.boss, 1);
    assert.equal(m.a.level, 30);
    assert.equal(m.a.series, 'thuy');
    assert.equal(m.element, 'thuy');
    assert.equal(m.hp, expectedHp);
    assert.equal(m.a.maxHp, expectedHp);
  }
  assert.match(notices[0] ?? '', /Đã gọi 5 Boss Xanh cấp 30 \(hệ Thủy\)\./);
});

test('spawnGmBlueBosses hỗ trợ Boss Sát Thủ theo cấp, hệ ngũ hành, số lượng & random hệ', () => {
  const { world, player, sims, notices } = makeWorldEnv();
  const count = spawnGmBlueBosses(world, player, {
    kind: 'satthu',
    level: 80,
    element: 'hoa',
    count: 3,
  });
  assert.equal(count, 3);

  const spawned = [...sims.values()].filter(s => s.kind === 'monster');
  assert.equal(spawned.length, 3);
  const expectedHp = monsterCurve(80).life * SATTHU_HP_MUL;
  for (const m of spawned) {
    assert.equal(m.gmSummoned, true);
    assert.equal(m.activityTag, undefined);
    assert.equal(m.a.boss, 1);
    assert.equal(m.a.level, 80);
    assert.equal(m.a.series, 'hoa');
    assert.match(m.a.name, /\(Sát Thủ\)$/);
    assert.equal(m.hp, expectedHp);
  }
  assert.match(notices[0] ?? '', /Đã gọi 3 Boss Sát Thủ cấp 80 \(hệ Hỏa\)\./);

  // Random element & làm tròn cấp 10..100
  const n2 = spawnGmBlueBosses(world, player, {
    kind: 'blue',
    level: 105,
    element: 'random',
    count: 4,
  });
  assert.equal(n2, 4);
  const lv100 = [...sims.values()].filter(s => s.kind === 'monster' && s.a.level === 100);
  assert.equal(lv100.length, 4);
  for (const m of lv100) {
    assert.ok((SERIES_KEYS as readonly string[]).includes(m.element));
  }
});

test('spawnGmBlueBosses chặn vùng an toàn / Đảo Tẩy Tủy và kẹp trần số lượng trên map', () => {
  const safeEnv = makeWorldEnv({ safe: true, mapId: 53 });
  assert.equal(spawnGmBlueBosses(safeEnv.world, safeEnv.player, { kind: 'blue', level: 50, element: 'kim', count: 5 }), 0);
  assert.match(safeEnv.notices[0] ?? '', /Không thể gọi Boss Xanh trong vùng an toàn/);

  const tayTuyEnv = makeWorldEnv({ safe: false, mapId: 242 });
  assert.equal(spawnGmBlueBosses(tayTuyEnv.world, tayTuyEnv.player, { kind: 'blue', level: 50, element: 'kim', count: 5 }), 0);
  assert.match(tayTuyEnv.notices[0] ?? '', /Đảo Tẩy Tủy/);

  const capEnv = makeWorldEnv();
  // Gọi vượt max/lần (99 -> kẹp về 20)
  assert.equal(spawnGmBlueBosses(capEnv.world, capEnv.player, { kind: 'blue', level: 40, element: 'moc', count: 99 }), 20);
  assert.equal(spawnGmBlueBosses(capEnv.world, capEnv.player, { kind: 'blue', level: 40, element: 'tho', count: 20 }), 20);
  // Đạt trần 40 -> từ chối
  assert.equal(spawnGmBlueBosses(capEnv.world, capEnv.player, { kind: 'blue', level: 40, element: 'kim', count: 5 }), 0);
  assert.match(capEnv.notices.at(-1) ?? '', /đạt tối đa 40 Boss GM/);
});

test('combat.ts chia EXP/rơi đồ cho gmSummoned và TokenWindow có giao diện gọi Boss Xanh / Sát Thủ', () => {
  const combatSrc = fs.readFileSync(path.resolve('apps/server/src/world/systems/combat.ts'), 'utf8');
  assert.ok(combatSrc.includes('else if (target.gmSummoned)'), 'combat.ts phải xử lý rơi đồ & EXP cho boss GM gọi');

  const tokenUiSrc = fs.readFileSync(path.resolve('apps/client/src/ui/windows/token.ts'), 'utf8');
  assert.ok(tokenUiSrc.includes("itemBtn('spawnBlueBoss'"), 'TokenWindow phải có nút Gọi Boss Xanh / Sát Thủ');
  assert.ok(tokenUiSrc.includes("op: 'spawnBlueBoss'"), 'TokenWindow phải gửi op spawnBlueBoss');
});
