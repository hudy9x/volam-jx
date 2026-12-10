import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { MAPS, MONSTERS } from '@vltk/shared';
import { onMonsterKilled } from '../apps/server/src/world/ai/boss.js';
import { updateSlots } from '../apps/server/src/world/systems/spawner.js';
import { Actor } from '../apps/server/src/net/schema.js';
import { makeSim } from '../apps/server/src/world/entity.js';
import type { World } from '../apps/server/src/world/World.js';

function read(rel: string): string {
  return fs.readFileSync(path.resolve(rel), 'utf8');
}

test('Tống Kim: chỉ thông báo Nguyên Soái bật banner, các thông báo khác chỉ vào tab Hệ thống', () => {
  const src = read('apps/server/src/world/tongkim.ts');
  const announceCalls = [...src.matchAll(/w\??\.hooks\.announce\(([^;]+)\);/g)].map(m => m[1]);
  assert.ok(announceCalls.length >= 9);

  const bannerCalls = announceCalls.filter(args => /,\s*true\s*$/.test(args));
  assert.equal(bannerCalls.length, 3);
  for (const args of bannerCalls) {
    assert.match(args, /Nguyên Soái/);
  }

  const nonBannerCalls = announceCalls.filter(args => !/,\s*true\s*$/.test(args));
  assert.ok(nonBannerCalls.some(args => args.includes('KHAI CHIẾN')));
  assert.ok(nonBannerCalls.some(args => args.includes('nửa thời gian')));
  assert.ok(nonBannerCalls.some(args => args.includes('phá hủy')));
  assert.ok(nonBannerCalls.some(args => args.includes('thăng hàm')));
  assert.ok(nonBannerCalls.some(args => args.includes('KẾT THÚC TỐNG KIM')));

  // notify() trong Tống Kim không đặt banner=true để không đè màn hình
  const notifyBannerCalls = [...src.matchAll(/w\??\.hooks\.notify\([^;]+,\s*true\s*\)/g)];
  assert.equal(notifyBannerCalls.length, 0);
});

test('Boss Hoàng Kim: spawn (boss === 2) và bị hạ gục đều phát announce với banner=true', () => {
  const goldenMonsterId = Number(Object.keys(MONSTERS).find(id => MONSTERS[Number(id)]?.boss === 2));
  const normalMonsterId = Number(Object.keys(MONSTERS).find(id => {
    const m = MONSTERS[Number(id)];
    return !!m && !m.boss && !m.dummy;
  }));
  assert.ok(Number.isFinite(goldenMonsterId) && !!MONSTERS[goldenMonsterId]);
  assert.ok(Number.isFinite(normalMonsterId) && !!MONSTERS[normalMonsterId]);

  const announced: Array<{ text: string; tone?: string; banner?: boolean }> = [];
  const fakeWorld = {
    meta: MAPS[53] ?? { id: 53, name: 'Ba Lăng Huyện' },
    now: 100_000,
    nextMonsterId: 1,
    slots: [
      {
        monsterId: goldenMonsterId,
        level: 90,
        x: 500,
        y: 500,
        respawnMs: 60_000,
        respawnAt: 0,
        simId: null,
        boss: 2 as const,
        fixed: true,
      },
      {
        monsterId: normalMonsterId,
        level: 10,
        x: 600,
        y: 600,
        respawnMs: 10_000,
        respawnAt: 0,
        simId: null,
        boss: 0 as const,
        fixed: true,
      },
    ],
    hooks: {
      announce(text: string, tone?: string, banner?: boolean) {
        announced.push({ text, tone, banner });
      },
    },
    add() {},
  } as unknown as World;

  updateSlots(fakeWorld);
  assert.equal(announced.length, 1);
  assert.equal(announced[0].banner, true);
  assert.equal(announced[0].tone, 'danger');
  assert.match(announced[0].text, /Boss Hoàng Kim/);
  assert.match(announced[0].text, /đã xuất hiện/);

  announced.length = 0;
  const killerActor = new Actor();
  killerActor.name = 'CaoThuTest';
  const killer = makeSim('p1', 'player', killerActor, 'kim', 120);

  const bossActor = new Actor();
  bossActor.name = MONSTERS[goldenMonsterId].name;
  bossActor.boss = 2;
  const bossSim = makeSim('m1', 'monster', bossActor, 'hoa', 100);

  onMonsterKilled(fakeWorld, bossSim, killer);
  assert.equal(announced.length, 1);
  assert.equal(announced[0].banner, true);
  assert.equal(announced[0].tone, 'victory');
  assert.match(announced[0].text, /CaoThuTest đã hạ gục Boss Hoàng Kim/);
});

test('Vượt Ải & Phong Lăng Độ: chỉ các mốc quan trọng và Boss bật banner', () => {
  const src = read('apps/server/src/world/activities.ts');
  assert.match(src, /private announceAll\(text: string, tone: NoticeTone = 'default', banner = false\)/);
  assert.match(src, /Bến Phong Lăng Độ đã mở!.*'victory',\s*true\)/);
  assert.match(src, /Boss Xanh Thủy Tặc Đầu Lĩnh đã xuất hiện trên thuyền Phong Lăng Độ!.*'danger',\s*true\)/);
  assert.match(src, /Báo danh Vượt Ải \(Thách Thức Thời Gian\) đã mở!.*'victory',\s*true\)/);
  assert.match(src, /Vượt Ải — Đợt \$\{room\.wave\}\/\$\{VUOTAI_TOTAL_WAVES\}.*spec\.boss \? 'danger' : 'default',\s*Boolean\(spec\.boss\)\)/);
  assert.match(src, /Tổ đội đã hoàn thành \$\{VUOTAI_TOTAL_WAVES\} ải Thách Thức Thời Gian.*'victory',\s*true\)/);
  assert.match(src, /Đã hết thời gian 30 phút Vượt Ải!.*'danger',\s*true\)/);
});

test('Client routing: mọi notice vào addSyslog và chỉ hiện banner khi banner === true', () => {
  const sceneSrc = read('apps/client/src/game/WorldScene.ts');
  const hudSrc = read('apps/client/src/ui/hud/Hud.ts');
  const cssSrc = read('apps/client/src/ui/hud/chat.css');

  assert.match(sceneSrc, /onMessage\(S2C\.notice,\s*\(msg:\s*NoticeMsg\)\s*=>\s*this\.ui\.notice\(msg\.text,\s*msg\.tone,\s*msg\.banner\)\)/);
  assert.match(hudSrc, /notice\(text: string, tone\?: NoticeTone, banner = false\): void[\s\S]*?addSyslog\(\{ kind, text \}\);[\s\S]*?if \(banner\) this\.notices\.notice\(text, tone\);/);
  assert.match(cssSrc, /\.sys-notice \.chat-text/);
  assert.match(cssSrc, /\.sys-danger \.chat-text/);
  assert.match(cssSrc, /\.sys-victory \.chat-text/);
});
