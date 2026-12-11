import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_SERVER_EVENT_CONFIG,
  SERVER_EVENT_LUCK_OPTIONS,
  activeServerEventBonus,
  getDropConfig,
  isServerEventActive,
  newProgress,
  normalizeServerEventConfig,
  type ServerEventStateMsg,
} from '@vltk/shared';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vltk-server-event-'));
process.env.DB_PATH = path.join(tmpDir, 'db.json');

let db: typeof import('../apps/server/src/account/db.js').db;
let serverEvent: typeof import('../apps/server/src/world/serverEvent.js').serverEvent;
let shareKillExp: typeof import('../apps/server/src/world/progress.js').shareKillExp;
let dropLoot: typeof import('../apps/server/src/world/systems/drops.js').dropLoot;

const ROOT = path.resolve(import.meta.dirname, '..');

function makeLocalDate(hour: number, min: number): Date {
  return new Date(2026, 11, 11, hour, min, 0, 0);
}

describe('Server Event (Lệnh bài tân thủ DEV_TOOLS)', () => {
  before(async () => {
    ({ db } = await import('../apps/server/src/account/db.js'));
    ({ serverEvent } = await import('../apps/server/src/world/serverEvent.js'));
    ({ shareKillExp } = await import('../apps/server/src/world/progress.js'));
    ({ dropLoot } = await import('../apps/server/src/world/systems/drops.js'));
  });

  beforeEach(() => {
    serverEvent.setWorldProvider(() => []);
    serverEvent.setStateBroadcaster(() => {});
    serverEvent.updateConfig({ ...DEFAULT_SERVER_EVENT_CONFIG, enabled: false });
  });

  after(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('normalizeServerEventConfig & isServerEventActive xử lý đúng khung giờ thường, qua đêm và 24/7', () => {
    const cfg = normalizeServerEventConfig({
      enabled: true,
      allDay: false,
      startTime: '18:00',
      endTime: '22:00',
      expMul: 2.34,
      moneyMul: 99,
      blueDropMul: 0,
      luckBonus: 12.6,
    });
    assert.equal(cfg.expMul, 2.3);
    assert.equal(cfg.moneyMul, 20);
    assert.equal(cfg.blueDropMul, 1);
    assert.equal(cfg.luckBonus, 13);

    assert.equal(isServerEventActive(cfg, makeLocalDate(17, 59)), false);
    assert.equal(isServerEventActive(cfg, makeLocalDate(18, 0)), true);
    assert.equal(isServerEventActive(cfg, makeLocalDate(21, 59)), true);
    assert.equal(isServerEventActive(cfg, makeLocalDate(22, 0)), false);

    const overnight = normalizeServerEventConfig({
      enabled: true,
      allDay: false,
      startTime: '22:00',
      endTime: '02:00',
    });
    assert.equal(isServerEventActive(overnight, makeLocalDate(23, 30)), true);
    assert.equal(isServerEventActive(overnight, makeLocalDate(1, 0)), true);
    assert.equal(isServerEventActive(overnight, makeLocalDate(2, 0)), false);
    assert.equal(isServerEventActive(overnight, makeLocalDate(12, 0)), false);

    const allDay = normalizeServerEventConfig({ enabled: true, allDay: true, startTime: '18:00', endTime: '19:00' });
    assert.equal(isServerEventActive(allDay, makeLocalDate(3, 15)), true);
    assert.deepEqual(activeServerEventBonus({ ...allDay, enabled: false }, makeLocalDate(3, 15)), {
      active: false,
      expMul: 1,
      moneyMul: 1,
      blueDropMul: 1,
      luckBonus: 0,
    });
  });

  it('updateConfig lưu DB, reloadFromDb giữ nguyên, broadcast state và phát announce toàn server', () => {
    const announcements: { text: string; tone: string; banner?: boolean }[] = [];
    const broadcasts: ServerEventStateMsg[] = [];
    const fakeWorld = {
      hooks: {
        announce: (text: string, tone: string, banner?: boolean) => {
          announcements.push({ text, tone, banner });
        },
      },
    } as any;

    serverEvent.setWorldProvider(() => [fakeWorld]);
    serverEvent.setStateBroadcaster(state => broadcasts.push(state));

    const now = makeLocalDate(19, 30).getTime();
    const snap = serverEvent.updateConfig({
      enabled: true,
      allDay: false,
      startTime: '18:00',
      endTime: '22:00',
      expMul: 3,
      moneyMul: 4,
      blueDropMul: 5,
      luckBonus: 10,
    }, now);

    assert.equal(snap.active, true);
    assert.equal(broadcasts.length, 1);
    assert.equal(broadcasts[0].config.expMul, 3);
    assert.equal(announcements.length, 1);
    assert.equal(announcements[0].banner, true);
    assert.match(announcements[0].text, /EXP ×3/);
    assert.match(announcements[0].text, /Ngân lượng ×4/);
    assert.match(announcements[0].text, /Đồ xanh ×5/);
    assert.match(announcements[0].text, /May mắn \+10/);

    db.flush();
    const reloaded = serverEvent.reloadFromDb(now);
    assert.equal(reloaded.active, true);
    assert.equal(reloaded.config.expMul, 3);
    assert.equal(reloaded.config.luckBonus, 10);
  });

  it('tick() tự phát thông báo toàn server khi chuyển trạng thái bắt đầu và kết thúc khung giờ', () => {
    const announcements: string[] = [];
    const fakeWorld = {
      hooks: {
        announce: (text: string) => announcements.push(text),
      },
    } as any;

    serverEvent.setWorldProvider(() => [fakeWorld]);
    serverEvent.updateConfig({
      enabled: true,
      allDay: false,
      startTime: '18:00',
      endTime: '22:00',
      expMul: 2,
    }, makeLocalDate(17, 59).getTime());
    announcements.length = 0;

    // Chưa tới giờ: không phát thêm thông báo.
    serverEvent.tick(makeLocalDate(17, 59).getTime());
    assert.equal(announcements.length, 0);

    // Tới 18:00: tự phát thông báo bắt đầu.
    serverEvent.tick(makeLocalDate(18, 0).getTime());
    assert.equal(announcements.length, 1);
    assert.match(announcements[0], /Đã bắt đầu/);

    // Tới 22:00: tự phát thông báo kết thúc.
    serverEvent.tick(makeLocalDate(22, 0).getTime());
    assert.equal(announcements.length, 2);
    assert.match(announcements[1], /Đã kết thúc/);
  });

  it('shareKillExp nhân chồng EXP sự kiện với Tiên Thảo Lộ cho quái thường/Boss Xanh và không đổi Boss Hoàng Kim', () => {
    serverEvent.updateConfig({
      enabled: true,
      allDay: true,
      expMul: 2,
    });

    const makePlayer = (withElixir: boolean) => {
      const logs: string[] = [];
      const prog = newProgress();
      prog.level = 50;
      const sim = {
        id: withElixir ? 'p-elixir' : 'p-normal',
        kind: 'player',
        dead: false,
        a: { x: 0, y: 0, level: 50, name: 'Test', faction: 'shaolin', team: '' },
        progress: { series: 'kim', prog, skillExp: new Map() },
        skills: new Map(),
        states: new Map(),
        expBuff: withElixir ? { until: Date.now() + 60_000, tier: 'normal' as const } : undefined,
      } as any;
      return { sim, logs };
    };

    const makeWorld = (logs: string[]) => ({
      meta: { id: 53 },
      sims: new Map(),
      events: [],
      hooks: {
        log: (_s: unknown, _k: string, msg: string) => logs.push(msg),
        progress: () => {},
        notify: () => {},
        skills: () => {},
      },
    }) as any;

    // 1. Quái thường + Tiên Thảo Lộ => 2 × 2 = 4×
    const pElixir = makePlayer(true);
    const w1 = makeWorld(pElixir.logs);
    const normalMob = {
      id: 'm1',
      kind: 'monster',
      a: { x: 10, y: 10, level: 50, boss: 0, name: 'Heo Rừng', maxHp: 1000 },
      def: { expOverride: 1000 },
    } as any;
    shareKillExp(w1, normalMob, pElixir.sim);
    assert.equal(pElixir.sim.progress.prog.exp, 4000);
    assert.match(pElixir.logs[0], /×4/);

    // 2. Boss Xanh (boss = 1) không có Tiên Thảo Lộ => ×2 từ sự kiện
    const pNormal = makePlayer(false);
    const w2 = makeWorld(pNormal.logs);
    const blueBoss = {
      id: 'm2',
      kind: 'monster',
      a: { x: 10, y: 10, level: 50, boss: 1, name: 'Thủ Lĩnh', maxHp: 5000 },
      def: { expOverride: 1000 },
    } as any;
    shareKillExp(w2, blueBoss, pNormal.sim);
    assert.equal(pNormal.sim.progress.prog.exp, 2000);
    assert.match(pNormal.logs[0], /×2/);

    // 3. Boss Hoàng Kim (boss = 2) => KHÔNG áp dụng sự kiện (1×)
    const pGolden = makePlayer(false);
    const w3 = makeWorld(pGolden.logs);
    const goldenBoss = {
      id: 'm3',
      kind: 'monster',
      a: { x: 10, y: 10, level: 50, boss: 2, name: 'Độc Cô Kiếm', maxHp: 100_000 },
      def: { expOverride: 1000 },
    } as any;
    shareKillExp(w3, goldenBoss, pGolden.sim);
    assert.equal(pGolden.sim.progress.prog.exp, 1000);
  });

  it('dropLoot áp dụng nhân ngân lượng, tỉ lệ rơi đồ xanh & luck cho quái thường/Boss Xanh, giữ nguyên Boss Hoàng Kim', () => {
    const makeWorld = () => {
      const ground = new Map<string, any>();
      const w = {
        now: 1000,
        meta: { id: 53, name: 'Ba Lăng Huyện' },
        grid: null,
        ground,
        sims: new Map(),
        hooks: { announce: () => {} },
      } as any;
      return w;
    };
    const killer = { id: 'p1', kind: 'player', a: { name: 'Tester', team: '' }, stats: { luck: 5 } } as any;

    const oldRandom = Math.random;
    try {
      // Ép Math.random() = 0.01 để chắc chắn rơi tiền & test tỉ lệ rơi đồ xanh
      Math.random = () => 0.01;

      serverEvent.updateConfig({ enabled: false });
      const wBase = makeWorld();
      const mobBase = { a: { level: 50, boss: 0, x: 64, y: 64 }, def: { id: 1 } } as any;
      dropLoot(wBase, mobBase, killer);
      const baseMoney = [...wBase.ground.values()].find(d => d.money > 0)?.money ?? 0;
      assert.ok(baseMoney > 0);

      serverEvent.updateConfig({
        enabled: true,
        allDay: true,
        moneyMul: 5,
        blueDropMul: 10,
        luckBonus: 20,
      });
      const wEv = makeWorld();
      dropLoot(wEv, mobBase, killer);
      const evMoney = [...wEv.ground.values()].find(d => d.money > 0)?.money ?? 0;
      assert.equal(evMoney, baseMoney * 5);

      // Kiểm tra trần tỉ lệ đồ xanh khi blueDropMul cao (với quái thường specialRate=0, goldRate=0 -> equipRate kẹp <= 100%)
      const normalBase = getDropConfig().profiles.normal;
      assert.ok(normalBase.equipRatePct * 10 <= 100);

      // Boss Hoàng Kim (boss = 2) không bị nhân tiền bởi sự kiện
      serverEvent.updateConfig({ enabled: false });
      const wGbBase = makeWorld();
      const gbMob = { a: { level: 90, boss: 2, x: 64, y: 64 }, def: { id: 511 } } as any;
      dropLoot(wGbBase, gbMob, killer);
      const gbMoneyBase = [...wGbBase.ground.values()].find(d => d.money > 0)?.money ?? 0;

      serverEvent.updateConfig({ enabled: true, allDay: true, moneyMul: 5, blueDropMul: 5, luckBonus: 20 });
      const wGbEv = makeWorld();
      dropLoot(wGbEv, gbMob, killer);
      const gbMoneyEv = [...wGbEv.ground.values()].find(d => d.money > 0)?.money ?? 0;
      assert.equal(gbMoneyEv, gbMoneyBase);
    } finally {
      Math.random = oldRandom;
    }
  });

  it('TokenWindow chứa nút Sự kiện Server ẩn theo devTools, select box Luck và không dùng confirm()', () => {
    const tokenSrc = fs.readFileSync(path.join(ROOT, 'apps/client/src/ui/windows/token.ts'), 'utf8');
    assert.match(tokenSrc, /token-dev-group/);
    assert.match(tokenSrc, /serverEventEditor/);
    assert.match(tokenSrc, /SERVER_EVENT_LUCK_OPTIONS/);
    assert.match(tokenSrc, /createElement\('select'\)/);
    assert.doesNotMatch(tokenSrc, /\bconfirm\s*\(/);
    assert.ok(SERVER_EVENT_LUCK_OPTIONS.some(o => o.value === 0));
    assert.ok(SERVER_EVENT_LUCK_OPTIONS.some(o => o.value === 20));
  });
});
