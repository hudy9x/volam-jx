import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import {
  C2S,
  DEFAULT_AUTO,
  DEFAULT_BOT_FACTION_PROFILES,
  FACTION_IDS,
  normalizeBotFactionProfiles,
  normalizeBotScenario,
  pickBotProfileRoute,
  resetActiveBotFactionProfiles,
  resolveBotFactionProfile,
} from '../packages/shared/src/index.js';
import { BotClient, type RunStats } from '../tools/bots/runner/BotClient.js';
import { makeBehavior } from '../tools/bots/runner/behaviors.js';
import { requiredWeaponType } from '../tools/bots/runner/BotProgression.js';
import { handleFactionProfileRequest } from '../tools/bots/ProfileRoutes.js';

function rigBot(faction: string, levels: Record<number, number>, level: number, weaponDef: string | null, botName = 'botfixed_1') {
  const sc = normalizeBotScenario({
    buffVersion: 1,
    activities: { grind: true },
    auto: {
      ...DEFAULT_AUTO,
      autoRotate: true,
      autoMap: false,
      autoBuff: false,
      autoPickup: false,
      autoMoney: false,
      autoHp: 0,
      autoMp: 0,
      autoJunk: false,
    },
  });
  const stats: RunStats = { orders: 0, dropped: 0, deaths: 0, rejoins: 0, transfers: 0, errors: 0, lastError: '' };
  const bot = new BotClient({ username: botName, token: '', charId: botName, mapId: 140 }, sc, () => 0, stats);
  const self = {
    kind: 'player', faction, gender: 'male', level, hp: 10000, maxHp: 10000, mp: 10000, maxMp: 10000,
    mounted: true, horse: 'horse-22', states: [] as number[], x: 0, y: 0, boss: 0, sprite: '',
  };
  const enemy = { ...self, kind: 'monster', level: 40, mounted: false, x: 80 };
  bot.room = { sessionId: 'self', state: { actors: new Map([['self', self], ['enemy', enemy]]) }, send: () => {} } as any;
  bot.online = true;
  bot.levels = levels;
  bot.equip = weaponDef ? { weapon: { uid: 'w-1', def: weaponDef }, horse: { uid: 'h-1', def: 'horse-22' } } : { horse: { uid: 'h-1', def: 'horse-22' } };
  const sent: { type: string; msg: any }[] = [];
  bot.send = (type, msg) => { sent.push({ type, msg }); };
  bot.host.safe = () => false;
  (bot as any).layoutBar();
  bot.behavior = makeBehavior(bot, sc);
  bot.behavior.onMap(0);
  return { bot, self, enemy, sent, sc };
}

test('DEFAULT_BOT_FACTION_PROFILES covers all 13 factions and normalizes cleanly', () => {
  const normalized = normalizeBotFactionProfiles(DEFAULT_BOT_FACTION_PROFILES);
  for (const fid of FACTION_IDS) {
    assert.ok(normalized.factions[fid], `missing faction profile for ${fid}`);
    assert.ok(normalized.factions[fid].phases.length >= 2, `${fid} should have >= 2 phases`);
  }
});

test('pickBotProfileRoute distributes evenly across Shaolin 90+ branches', () => {
  const counts: Record<string, number> = { blade: 0, staff: 0, fist: 0 };
  for (let i = 1; i <= 300; i++) {
    const picked = pickBotProfileRoute(`botfixed_${i}`, ['blade', 'staff', 'fist'])!;
    counts[picked] = (counts[picked] ?? 0) + 1;
  }
  assert.ok(counts.blade >= 90 && counts.blade <= 110, `unexpected blade count ${counts.blade}`);
  assert.ok(counts.staff >= 90 && counts.staff <= 110, `unexpected staff count ${counts.staff}`);
  assert.ok(counts.fist >= 90 && counts.fist <= 110, `unexpected fist count ${counts.fist}`);
});

test('Shaolin level 1-89 uses Hàng Long Bất Vũ (#14) mounted without weapon even when #271/#20 are learned', () => {
  const decision = resolveBotFactionProfile({ faction: 'shaolin', level: 55, botName: 'botfixed_1', levels: { 14: 20, 20: 10, 271: 20 } });
  assert.ok(decision);
  assert.deepEqual(decision.mainSkills, [14]);
  assert.equal(decision.autoRotate, false);
  assert.equal(decision.mountMode, 'prefer_mounted');
  assert.equal(decision.weaponMode, 'none');
  assert.equal(requiredWeaponType('shaolin', { 14: 20, 20: 10, 271: 20 }, 55, 'botfixed_1'), null);

  const r = rigBot('shaolin', { 14: 20, 20: 10, 271: 20 }, 55, null, 'botfixed_1');
  assert.equal(r.bot.autoSettings.autoRotate, false);
  assert.equal(r.bot.left, 14);
  assert.deepEqual(r.bot.attacks(), [14]);
  assert.equal(r.bot.prepareCombat(1000), false, 'must stay mounted with Hàng Long Bất Vũ');
  assert.equal(r.bot.prefersMountedCombat(), true);

  for (let i = 0; i < 10; i++) r.bot.behavior.update(1000 + i * 1000);
  const casts = r.sent.filter(x => x.type === C2S.cast).map(x => x.msg.skill);
  assert.ok(casts.length > 0);
  assert.ok(casts.every(id => id === 14), `expected only skill 14, got ${casts.join(',')}`);
  assert.equal(r.sent.some(x => x.type === C2S.mount && x.msg.on === false), false);
});

test('Shaolin level 90+ branches evenly into blade/staff/fist with matching weapon and single main skill', () => {
  const sampleByRoute: Record<string, string> = {};
  for (let i = 1; i <= 50; i++) {
    const name = `botfixed_${i}`;
    const d = resolveBotFactionProfile({ faction: 'shaolin', level: 95, botName: name, levels: { 8: 20, 14: 20 } });
    if (d?.routeId && !sampleByRoute[d.routeId]) sampleByRoute[d.routeId] = name;
  }
  assert.ok(sampleByRoute.blade && sampleByRoute.staff && sampleByRoute.fist);

  assert.equal(requiredWeaponType('shaolin', { 8: 20, 14: 20 }, 95, sampleByRoute.blade), 1);
  assert.equal(requiredWeaponType('shaolin', { 8: 20, 14: 20 }, 95, sampleByRoute.staff), 2);
  assert.equal(requiredWeaponType('shaolin', { 8: 20, 14: 20 }, 95, sampleByRoute.fist), null);

  const bladeBot = rigBot('shaolin', { 14: 20, 19: 20, 321: 20 }, 95, 'melee-1-1', sampleByRoute.blade);
  assert.equal(bladeBot.bot.left, 321);
  assert.deepEqual(bladeBot.bot.attacks(), [321]);
  assert.equal(bladeBot.bot.autoSettings.autoRotate, false);
});

test('ProfileRoutes GET / PUT / reset persists faction-profiles.json cleanly', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jx-profiles-'));
  try {
    const runReq = (method: string, pathname: string, body?: unknown) => new Promise<{ status: number; json: any }>((resolve) => {
      const req: any = new EventEmitter();
      req.method = method;
      req.headers = { host: 'localhost:4568' };
      let out = '';
      const res: any = {
        statusCode: 200,
        headers: {} as Record<string, string>,
        setHeader(k: string, v: string) { this.headers[k] = v; },
        writeHead(code: number) { this.statusCode = code; },
        end(chunk?: string) {
          if (chunk) out += chunk;
          resolve({ status: this.statusCode, json: JSON.parse(out) });
        },
      };
      const handled = handleFactionProfileRequest(req, res, pathname, tmpDir, 'http://127.0.0.1:59999');
      assert.equal(handled, true);
      if (method !== 'GET') {
        req.emit('data', JSON.stringify(body ?? {}));
        req.emit('end');
      }
    });

    const getRes = await runReq('GET', '/api/faction-profiles');
    assert.equal(getRes.status, 200);
    assert.deepEqual(getRes.json.profiles.factions.shaolin.phases[0].mainSkills, [14]);

    const edited = normalizeBotFactionProfiles(DEFAULT_BOT_FACTION_PROFILES);
    edited.factions.shaolin.phases[0].autoRotate = true;
    const putRes = await runReq('PUT', '/api/faction-profiles', { profiles: edited });
    assert.equal(putRes.status, 200);
    assert.equal(putRes.json.profiles.factions.shaolin.phases[0].autoRotate, true);
    assert.equal(fs.existsSync(path.join(tmpDir, 'faction-profiles.json')), true);

    const resetRes = await runReq('POST', '/api/faction-profiles/reset', { faction: 'shaolin' });
    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.json.profiles.factions.shaolin.phases[0].autoRotate, false);
  } finally {
    resetActiveBotFactionProfiles();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
