import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Application, NextFunction, Request, Response } from 'express';
import {
  BOT_LEVEL_BANDS, botMapIds, BOT_IDENTITIES, BOT_ROSTER, BOT_CREATE_MAX, DEFAULT_AUTO, DEFAULT_BOT_TEMPLATE, BOT_FILE_RE, FACTIONS, FACTION_IDS, ITEMS, MAX_MONEY, MAPS, PROGRESS_VERSION,
  QUALITY_NAMES, SATTHU_BY_ID, SERIES, SLOT_NAMES, TONG_CONFIG, TOWN_MAP_ID, addToBag, attrText, bestTrainingMap, combatRulesAt, defaultStarterVillage, expToNext,
  factionAllowsGender, getActiveBotFactionProfiles, getDaTauProgress, isBotSingleSkillGrind, isMapEnabled, isPldBoatMap, isTkBattleMap, isVuotAiMap, itemDef, itemQty, mapAssetSuffix, newProgress, normalizeAuto, normalizeBotScenario, normalizeBotTemplate, setActiveBotFactionProfiles, snapToMap, validateFilter, weaponTypeOf,
  type BotActivityKind, type BotInfo, type BotInspectItem, type BotInspectResult, type BotLogin, type BotMapMode, type BotReportEntry, type BotTemplate, type Element, type Gender, type Item,
} from '@vltk/shared';
import { issueToken, newPassword } from '../account/auth.js';
import { db, type CharacterRecord } from '../account/db.js';
import { BOTS_DIR, MAPS_DIR, devTools } from '../env.js';
import { ALL_LIVE_WORLDS, LIVE_WORLDS, isOnline, pushAutoConfigToOnline, trainingList } from '../net/MapRoom.js';
import { invalidateRankingsCache } from '../account/rankingRoutes.js';
import { regearCharRecordGold, regearSimGold } from '../world/botSetup.js';
import { activities } from '../world/activities.js';
import { addMoney } from '../world/inventory.js';
import { addMemberDirect, createTong, disbandTong, removeMemberFromTong, setCityOwner } from '../world/tong.js';
import { pickBotTrainingSpawn } from '../world/systems/spawner.js';

/**
 * Bot dev API (docs/bots.md; page /?bots = apps/client/src/dev/bot-panel): make bot accounts from a template, list / reset /
 * delete them, hand the runner (`npm run bots`, src/dev/bots.ts) login tokens, read / write templates and scenarios in the
 * repo's bots/. Only with DEV_TOOLS, only from this machine (BOT_API_REMOTE=1 lets the LAN in), and only on accounts it made
 * itself (UserRecord.bot). The template is applied when the bot first enters the game (world/botSetup.ts).
 */
const hasBotMapNav = (id: number): boolean =>
  isMapEnabled(id) && fs.existsSync(path.join(MAPS_DIR, mapAssetSuffix(id), 'nav.json'));

export function registerBotRoutes(app: Application): void {
  if (!devTools()) return;
  const profilesPath = path.join(BOTS_DIR, 'faction-profiles.json');
  if (fs.existsSync(profilesPath)) {
    try { setActiveBotFactionProfiles(JSON.parse(fs.readFileSync(profilesPath, 'utf8'))); } catch { /* keep defaults */ }
  }
  const local = (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket?.remoteAddress || '';
    const isLoopback = ip === '::1'
      || ip.startsWith('127.')
      || ip === '::ffff:127.0.0.1'
      || ip === '0000:0000:0000:0000:0000:0000:0000:0001'
      || ip === '0000:0000:0000:0000:0000:ffff:7f00:0001';
    if (process.env.BOT_API_REMOTE === '1' || isLoopback) { next(); return; }
    res.status(403).json({ error: 'API bot chỉ nhận yêu cầu từ máy chạy server (đặt BOT_API_REMOTE=1 để mở cho mạng LAN).' });
  };

  app.get('/api/dev/bots/maps', local, (_req, res) => { res.json(Object.keys(MAPS).map(Number).filter(hasBotMapNav).sort((a, b) => a - b)); });

  app.get('/api/dev/bots/faction-profiles', local, (_req, res) => {
    res.json(getActiveBotFactionProfiles());
  });
  app.put('/api/dev/bots/faction-profiles', local, (req, res) => {
    res.json(setActiveBotFactionProfiles(req.body));
  });

  app.get('/api/dev/bots', local, (_req, res) => {
    res.json(botUsers().map(info).filter((b): b is BotInfo => !!b));
  });

  app.get('/api/dev/bots/report', local, (req, res) => {
    const raw = typeof req.query.usernames === 'string' ? req.query.usernames : '';
    const filter = raw ? new Set(raw.split(',').map(s => s.trim()).filter(Boolean)) : null;
    const onlineSims = collectOnlineSims();
    const bots: BotReportEntry[] = [];
    for (const user of botUsers()) {
      if (filter && !filter.has(user.username)) continue;
      const char = db.getCharacter(user.characters[0] ?? '');
      if (!char) continue;
      bots.push(buildBotReportEntry(user.username, char, onlineSims.get(char.id)));
    }
    res.json({ generatedAt: Date.now(), bots });
  });

  app.get('/api/dev/bots/:username/inspect', local, (req, res) => {
    const username = String(req.params.username ?? '');
    const user = db.getUser(username);
    if (!user?.bot) { res.status(404).json({ error: 'Không tìm thấy bot.' }); return; }
    const char = db.getCharacter(user.characters[0] ?? '');
    if (!char) { res.status(404).json({ error: 'Bot chưa có nhân vật.' }); return; }
    const onlineSims = collectOnlineSims();
    res.json(buildBotInspect(username, char, onlineSims.get(char.id)));
  });

  // One action for the fixed roster: initialise unused identities or reconfigure existing offline characters.
  app.post('/api/dev/bots/configure', local, (req, res) => {
    const ids = Array.isArray(req.body?.usernames) ? [...new Set(req.body.usernames)] as string[] : [];
    if (!ids.length || ids.some(id => !BOT_IDENTITIES.has(id))) { res.status(400).json({ error: `Chọn nhân vật trong danh sách ${BOT_ROSTER.length} tên.` }); return; }
    const t = normalizeBotTemplate(req.body?.template);
    if (!BOT_LEVEL_BANDS.some(([lo, hi]) => t.level[0] === lo && t.level[1] === hi)) { res.status(400).json({ error: 'Chọn dải cấp 1–1, 1–9, 40–69, 70–90, 110–150 hoặc 150–200.' }); return; }
    if (!['starter', 'green', 'gold'].includes(t.gear) || !['training', 'town', 'both', 'village'].includes(t.map.mode)) { res.status(400).json({ error: 'Kiểm tra trang bị và loại bản đồ.' }); return; }
    const allowed = botMapIds(t.map.mode as 'training' | 'town' | 'both' | 'village').filter(hasBotMapNav);
    const requestedMaps: unknown[] = Array.isArray(req.body?.template?.map?.maps) ? req.body.template.map.maps : [];
    t.map.maps = [...new Set(requestedMaps.filter((id): id is number => typeof id === 'number' && allowed.includes(id)))];
    if (!t.map.maps.length) { res.status(400).json({ error: 'Chọn ít nhất một bản đồ đã được sinh thuộc loại xuất hiện.' }); return; }
    t.ring = false; t.horse = t.level[1] < 10 || t.gear === 'starter' ? '' : 'random';
    for (const id of ids) {
      const identity = BOT_IDENTITIES.get(id)!; const user = db.getUser(id);
      if (user && (!user.bot || db.getCharacter(user.characters[0] ?? '')?.name !== identity.name) || !user && db.nameTaken(identity.name)) {
        res.status(409).json({ error: `Tên hoặc tài khoản ${identity.name} đã được sử dụng.` }); return;
      }
    }
    const updated: string[] = [], skipped: string[] = [];
    for (const id of ids) {
      const user = db.getUser(id); const old = user && db.getCharacter(user.characters[0] ?? '');
      if (old && isOnline(old.id)) { skipped.push(id); continue; }
      if (!user) db.addUser({ username: id, ...newPassword(t.password), characters: [], bot: true, botPassword: t.password });
      const fresh = botCharacter(id, BOT_IDENTITIES.get(id)!.name, t, templateName(req.body?.templateName), Number(id.split('_')[1]));
      if (old) db.replaceCharacter({ ...fresh, id: old.id }); else db.addCharacter(fresh);
      updated.push(id);
    }
    res.json({ updated, skipped });
  });

  app.post('/api/dev/bots', local, (req, res) => {
    const t = normalizeBotTemplate(req.body?.template);
    if (Array.isArray(req.body?.usernames)) {
      const ids = [...new Set(req.body.usernames)] as string[];
      if (!ids.length || ids.some(id => !BOT_IDENTITIES.has(id))) { res.status(400).json({ error: 'Chọn nhân vật trong danh sách cố định.' }); return; }
      // Preflight every identity before writing any account; no suffixes or silent substitutions.
      for (const id of ids) {
        const identity = BOT_IDENTITIES.get(id)!;
        const user = db.getUser(id);
        if (user && (!user.bot || db.getCharacter(user.characters[0] ?? '')?.name !== identity.name)) {
          res.status(409).json({ error: `Tài khoản ${id} đã được sử dụng.` }); return;
        }
        if (!user && db.nameTaken(identity.name)) { res.status(409).json({ error: `Tên ${identity.name} đã được sử dụng.` }); return; }
      }
      const created: string[] = [];
      for (const id of ids) {
        if (db.getUser(id)) continue;
        const identity = BOT_IDENTITIES.get(id)!;
        db.addUser({ username: id, ...newPassword(t.password), characters: [], bot: true, botPassword: t.password });
        db.addCharacter(botCharacter(id, identity.name, t, templateName(req.body?.templateName), Number(id.split('_')[1])));
        created.push(id);
      }
      res.json({ created }); return;
    }
    if (t.prefix === 'botfixed') { res.status(400).json({ error: 'Tiền tố botfixed dành riêng cho danh sách nhân vật cố định. Hãy chọn tên để tạo.' }); return; }
    const count = Math.max(1, Math.min(BOT_CREATE_MAX, Math.floor(Number(req.body?.count) || 1)));
    const name = templateName(req.body?.templateName);
    let n = nextIndex(t.prefix);
    const created: string[] = [];
    for (let i = 0; i < count; i++, n++) {
      const username = `${t.prefix}_${n}`;
      if (db.getUser(username)) { i--; continue; }
      db.addUser({ username, ...newPassword(t.password), characters: [], bot: true, botPassword: t.password });
      db.addCharacter(botCharacter(username, charName(t.prefix, n), t, name, n));
      created.push(username);
    }
    console.log(`[bots] created ${created.length} bots (${t.prefix}_…) from template "${name || '-'}"`);
    res.json({ created });
  });

  // Đặt lại theo mẫu: back to a fresh level-1 character (same name) with the template pending; online bots are skipped.
  app.post('/api/dev/bots/reset', local, (req, res) => {
    const t = normalizeBotTemplate(req.body?.template);
    const name = templateName(req.body?.templateName);
    const done: string[] = [], skipped: string[] = [];
    selected(req.body?.usernames).forEach((user, i) => {
      const char = db.getCharacter(user.characters[0] ?? '');
      if (!char || isOnline(char.id)) { skipped.push(user.username); return; }
      const fresh = botCharacter(user.username, char.name, t, name, i);
      db.replaceCharacter({ ...fresh, id: char.id });
      done.push(user.username);
    });
    res.json({ reset: done, skipped });
  });

  app.post('/api/dev/bots/delete', local, (req, res) => {
    const done: string[] = [], skipped: string[] = [];
    for (const user of selected(req.body?.usernames)) {
      if (user.characters.some(isOnline)) { skipped.push(user.username); continue; }
      db.deleteUser(user.username);
      done.push(user.username);
    }
    if (done.length) console.log(`[bots] deleted ${done.length} bots`);
    res.json({ deleted: done, skipped });
  });

  // Tặng bạc cho toàn bộ bot (cả đang online trong World lẫn offline/pending trong db.json).
  app.post('/api/dev/bots/grant-money', local, (req, res) => {
    const raw = Number(req.body?.amount ?? 1_000_000);
    const amount = Number.isFinite(raw) ? Math.floor(raw) : 0;
    if (amount <= 0) { res.status(400).json({ error: 'Số lượng bạc phải > 0.' }); return; }
    const onlineSims = new Map<string, { w: NonNullable<ReturnType<typeof LIVE_WORLDS.get>>; sim: any }>();
    for (const w of ALL_LIVE_WORLDS) {
      for (const sim of w.sims.values()) {
        if (sim.kind === 'player' && sim.charId) onlineSims.set(sim.charId, { w, sim });
      }
    }
    let updated = 0;
    let onlineCount = 0;
    for (const user of botUsers()) {
      for (const charId of user.characters) {
        const char = db.getCharacter(charId);
        if (!char) continue;
        const live = onlineSims.get(charId);
        if (live) {
          addMoney(live.sim, amount);
          live.w.hooks.inventory(live.sim);
          db.updateCharacter(charId, { money: live.sim.money });
          onlineCount++;
        } else if (char.bot?.pending) {
          char.bot.setup.money = Math.min(MAX_MONEY, (char.bot.setup.money ?? 0) + amount);
          db.updateCharacter(charId, { bot: char.bot });
        } else {
          db.updateCharacter(charId, { money: Math.min(MAX_MONEY, (char.money ?? 0) + amount) });
        }
        updated++;
      }
    }
    db.flush();
    console.log(`[bots] granted +${amount.toLocaleString('vi-VN')} money to ${updated} bots (${onlineCount} online)`);
    res.json({ ok: true, amount, updated, online: onlineCount });
  });

  // Tặng vật phẩm (vd: 50x Chiến Cổ + 50x Lệnh Bài) cho toàn bộ bot (online + offline trong db.json).
  app.post('/api/dev/bots/grant-items', local, (req, res) => {
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const grants: { id: string; qty: number }[] = [];
    for (const entry of rawItems) {
      const id = typeof entry?.id === 'string' ? entry.id : '';
      const qty = Math.floor(Number(entry?.qty ?? 0));
      if (ITEMS[id] && qty > 0 && qty <= 500) grants.push({ id, qty });
    }
    if (!grants.length) { res.status(400).json({ error: 'Danh sách vật phẩm không hợp lệ.' }); return; }
    const onlineSims = new Map<string, { w: NonNullable<ReturnType<typeof LIVE_WORLDS.get>>; sim: any }>();
    for (const w of ALL_LIVE_WORLDS) {
      for (const sim of w.sims.values()) {
        if (sim.kind === 'player' && sim.charId) onlineSims.set(sim.charId, { w, sim });
      }
    }
    let updated = 0;
    let onlineCount = 0;
    for (const user of botUsers()) {
      for (const charId of user.characters) {
        const char = db.getCharacter(charId);
        if (!char) continue;
        const live = onlineSims.get(charId);
        if (live && live.sim.bag) {
          for (const g of grants) {
            const item: Item = { uid: `grant-${g.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, def: g.id, q: 0, qty: g.qty };
            if (!addToBag(live.sim.bag, item)) (live.sim.bagSpill ??= []).push(item);
          }
          live.w.hooks.inventory(live.sim);
          db.updateCharacter(charId, { bag: live.sim.bag });
          onlineCount++;
        } else {
          const bag: (Item | null)[] = Array.isArray(char.bag) ? [...char.bag] : Array(60).fill(null);
          for (const g of grants) {
            const item: Item = { uid: `grant-${g.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, def: g.id, q: 0, qty: g.qty };
            addToBag(bag, item);
          }
          db.updateCharacter(charId, { bag });
        }
        updated++;
      }
    }
    db.flush();
    console.log(`[bots] granted items (${grants.map(g => `${g.qty}x ${g.id}`).join(', ')}) to ${updated} bots (${onlineCount} online)`);
    res.json({ ok: true, grants, updated, online: onlineCount });
  });

  // Áp lại trang bị từ packages/shared/src/bots/gold-loadouts.json cho toàn bộ bot có gear = 'gold' (cả online & offline).
  app.post('/api/dev/bots/regear-gold', local, (req, res) => {
    const users = Array.isArray(req.body?.usernames) && req.body.usernames.length ? selected(req.body.usernames) : botUsers();
    let updated = 0, onlineCount = 0, pendingCount = 0;
    for (const u of users) {
      for (const charId of u.characters) {
        const char = db.getCharacter(charId);
        if (!char || char.bot?.setup?.gear !== 'gold') continue;
        if (char.bot.pending) { pendingCount++; continue; }
        let liveFound = false;
        for (const w of ALL_LIVE_WORLDS) {
          const sim = [...w.sims.values()].find(s => s.kind === 'player' && s.charId === charId);
          if (sim && regearSimGold(w, sim, !!char.bot.setup.ring)) {
            db.updateCharacter(charId, {
              equip: sim.equip,
              progress: sim.progress?.prog,
              horse: sim.equip?.horse?.def ?? char.horse,
            });
            liveFound = true; onlineCount++; break;
          }
        }
        if (!liveFound) {
          const patch = regearCharRecordGold(char);
          if (!patch) continue;
          db.updateCharacter(charId, patch);
        }
        updated++;
      }
    }
    db.flush();
    console.log(`[bots] re-geared gold loadouts for ${updated} bots (${onlineCount} online, ${pendingCount} pending)`);
    res.json({ ok: true, updated, online: onlineCount, pending: pendingCount });
  });

  // Đồng bộ autoRotate = false cho toàn bộ bot Thiếu Lâm, Thiên Vương, Thiên Nhẫn Thương pháp trong DB (cả online lẫn offline).
  app.post('/api/dev/bots/sync-auto-rotate', local, (_req, res) => {
    const onlineSims = collectOnlineSims();
    let matched = 0, updated = 0, onlineCount = 0;
    for (const u of botUsers()) {
      for (const charId of u.characters) {
        const char = db.getCharacter(charId);
        if (!char) continue;
        const live = onlineSims.get(charId)?.sim;
        const faction = live?.a?.faction ?? char.faction ?? char.bot?.faction ?? '';
        const skills: Record<number, number> = live?.skills
          ? Object.fromEntries(live.skills)
          : Object.fromEntries(Object.entries(char.skills ?? {}).map(([k, v]) => [Number(k), Number(v)]));
        const weapon = live?.equip?.weapon ?? char.equip?.weapon;
        if (!isBotSingleSkillGrind(faction, skills, weaponTypeOf(itemDef(weapon)))) continue;
        matched++;
        if (live) onlineCount++;
        const prev = char.auto ?? { enabled: false, settings: { ...DEFAULT_AUTO }, revision: 0 };
        if (prev.settings?.autoRotate === false) continue;
        db.updateCharacter(charId, {
          auto: {
            enabled: prev.enabled ?? false,
            settings: { ...normalizeAuto(prev.settings), autoRotate: false },
            revision: Date.now(),
          },
        });
        updated++;
      }
    }
    if (updated > 0) db.flush();
    console.log(`[bots] sync-auto-rotate: matched=${matched}, updated=${updated}, online=${onlineCount}`);
    res.json({ ok: true, matched, updated, online: onlineCount });
  });

  // Đồng bộ bộ lọc trang bị nâng cao & cài đặt Nhặt rác xuống DB + bot đang online (cập nhật nóng).
  app.post('/api/dev/bots/sync-item-filter', local, (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {};
    let validatedFilter: ReturnType<typeof validateFilter> | null = null;
    if (body.autoItemFilter !== undefined && body.autoItemFilter !== null) {
      validatedFilter = validateFilter(body.autoItemFilter);
      if (!validatedFilter.ok) {
        res.status(400).json({ error: validatedFilter.errors.join(' ') });
        return;
      }
    }
    const targets = Array.isArray(body.usernames) && body.usernames.length
      ? selected(body.usernames)
      : botUsers();
    let updated = 0;
    let pushedOnline = 0;
    const rev = Date.now();
    for (const u of targets) {
      for (const charId of u.characters) {
        const char = db.getCharacter(charId);
        if (!char) continue;
        const prev = char.auto ?? { enabled: false, settings: { ...DEFAULT_AUTO }, revision: 0 };
        const nextSettings = normalizeAuto({
          ...prev.settings,
          ...(typeof body.autoUseItemFilter === 'boolean' ? { autoUseItemFilter: body.autoUseItemFilter } : {}),
          ...(body.autoItemFilter === null
            ? { autoItemFilter: null }
            : validatedFilter?.ok
              ? { autoItemFilter: validatedFilter.filter }
              : {}),
          ...(typeof body.autoScavenge === 'boolean' ? { autoScavenge: body.autoScavenge } : {}),
          ...(typeof body.autoScavengeMinMoney === 'number' ? { autoScavengeMinMoney: body.autoScavengeMinMoney } : {}),
          ...(typeof body.autoScavengeTargetMoney === 'number' ? { autoScavengeTargetMoney: body.autoScavengeTargetMoney } : {}),
        });
        const nextAuto = {
          enabled: prev.enabled ?? false,
          settings: nextSettings,
          revision: rev,
        };
        db.updateCharacter(charId, { auto: nextAuto });
        updated++;
        if (pushAutoConfigToOnline(charId, nextAuto)) pushedOnline++;
      }
    }
    if (updated > 0) db.flush();
    console.log(`[bots] sync-item-filter: updated=${updated}, online=${pushedOnline}`);
    res.json({ ok: true, updated, online: pushedOnline });
  });

  app.post('/api/dev/bots/sync-maps', local, (req, res) => {
    const usernames = Array.isArray(req.body?.usernames)
      ? [...new Set((req.body.usernames as unknown[]).filter((u): u is string => typeof u === 'string' && u.length > 0))]
      : [];
    const maps = Array.isArray(req.body?.maps)
      ? (req.body.maps as unknown[]).map(Number).filter(id => Number.isInteger(id))
      : [];
    if (!usernames.length) { res.status(400).json({ error: 'Danh sách usernames không được rỗng.' }); return; }
    if (!maps.length) { res.status(400).json({ error: 'Danh sách bản đồ không được rỗng.' }); return; }
    const result = syncBotMaps(usernames, maps);
    if (!result.validMaps.length) { res.status(400).json({ error: 'Không có bản đồ hợp lệ (chưa sinh nav.json hoặc không tồn tại).' }); return; }
    console.log(`[bots] sync-maps: maps=[${result.validMaps.join(',')}], updated=${result.updated}, relocated=${result.relocated}, online=${result.skippedOnline}`);
    res.json(result);
  });

  app.post('/api/dev/activities/reset-datau', local, (req, res) => {
    const botsOnly = Boolean(req.body?.botsOnly);
    const activeOnly = Boolean(req.body?.activeOnly);
    const result = activities.resetAllDaTau({ botsOnly, activeOnly });
    console.log(`[activities] reset-datau: botsOnly=${botsOnly}, activeOnly=${activeOnly}, total=${result.total}, clearedActive=${result.clearedActive}, clearedHistory=${result.clearedHistory}`);
    res.json({ ok: true, ...result });
  });

  app.post('/api/dev/bots/exclude-rankings', local, (req, res) => {
    const usernames = Array.isArray(req.body?.usernames)
      ? [...new Set((req.body.usernames as unknown[]).filter((u): u is string => typeof u === 'string'))]
      : [];
    if (!usernames.length) { res.status(400).json({ error: 'Thiếu danh sách usernames.' }); return; }
    const exclude = Boolean(req.body?.exclude);
    let updated = 0;
    for (const u of usernames) {
      const user = db.getUser(u);
      if (!user?.bot) continue;
      for (const charId of user.characters) {
        if (!db.getCharacter(charId)) continue;
        db.updateCharacter(charId, { excludeFromRankings: exclude || undefined });
        updated++;
      }
    }
    db.flush();
    invalidateRankingsCache();
    res.json({ ok: true, updated, exclude });
  });

  app.post('/api/dev/rankings/exclude', local, (req, res) => {
    const charIds = Array.isArray(req.body?.charIds)
      ? [...new Set((req.body.charIds as unknown[]).filter((id): id is string => typeof id === 'string'))]
      : [];
    if (!charIds.length) { res.status(400).json({ error: 'Thiếu danh sách charIds.' }); return; }
    const exclude = Boolean(req.body?.exclude);
    let updated = 0;
    for (const charId of charIds) {
      if (!db.getCharacter(charId)) continue;
      db.updateCharacter(charId, { excludeFromRankings: exclude || undefined });
      updated++;
    }
    db.flush();
    invalidateRankingsCache();
    res.json({ ok: true, updated, exclude });
  });

  // Runner: tokens of the bots to connect as (no passwords needed); offline ones first, at most `count` (0 = all).
  app.post('/api/dev/bots/login', local, (req, res) => {
    const prefix = typeof req.body?.prefix === 'string' ? req.body.prefix : '';
    const count = Math.max(0, Math.floor(Number(req.body?.count) || 0));
    const explicit = Array.isArray(req.body?.usernames) ? [...new Set(req.body.usernames)] as string[] : undefined;
    if (explicit && (!explicit.length || explicit.some(id => typeof id !== 'string' || !db.getUser(id)?.bot || !db.getUser(id)?.characters.length))) {
      res.status(400).json({ error: 'Danh sách đã chọn rỗng hoặc có bot chưa được tạo. Tạo các nhân vật đã chọn trước khi chạy.' }); return;
    }
    const out: BotLogin[] = [];
    for (const user of explicit ? explicit.map(id => db.getUser(id)!) : botUsers().filter(u => u.username.startsWith(`${prefix}_`))) {
      const char = db.getCharacter(user.characters[0] ?? '');
      if (char) out.push({ username: user.username, token: issueToken(user.username), charId: char.id, mapId: char.mapId, autoBuff: normalizeBotTemplate(char.bot?.setup).autoBuff });
    }
    if (!explicit) out.sort((a, b) => Number(isOnline(a.charId)) - Number(isOnline(b.charId)) || indexOf(a.username) - indexOf(b.username));
    res.json(!explicit && count ? out.slice(0, count) : out);
  });

  // ---- templates (bots/templates/<name>.json) and scenarios (bots/<name>.json) ----
  const dirOf = (kind: string) => (kind === 'templates' ? path.join(BOTS_DIR, 'templates') : kind === 'scenarios' ? BOTS_DIR : null);
  const list = (dir: string) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort() : []);
  app.get('/api/dev/bots/files', local, (_req, res) => {
    const templates = list(dirOf('templates')!);
    const titles = Object.fromEntries(templates.map(name => { try { const raw = JSON.parse(fs.readFileSync(path.join(dirOf('templates')!, `${name}.json`), 'utf8')); return [name, raw.title || name]; } catch { return [name, name]; } }));
    const scenarios = list(dirOf('scenarios')!);
    const scenarioTitles: Record<string, string> = {};
    const tongKimScenarios: string[] = [];
    for (const name of scenarios) {
      try {
        const raw = JSON.parse(fs.readFileSync(path.join(BOTS_DIR, `${name}.json`), 'utf8'));
        scenarioTitles[name] = raw.title || name;
        if (raw.activities?.tongkim === true) tongKimScenarios.push(name);
      } catch {
        scenarioTitles[name] = name;
      }
    }
    res.json({ templates, titles, scenarios, scenarioTitles, tongKimScenarios, dir: BOTS_DIR });
  });
  app.get('/api/dev/bots/files/:kind/:name', local, (req, res) => {
    const dir = dirOf(String(req.params.kind)), name = String(req.params.name);
    const file = dir && BOT_FILE_RE.test(name) ? path.join(dir, `${name}.json`) : '';
    if (!file || !fs.existsSync(file)) { res.status(404).json({ error: 'Không có file này' }); return; }
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    res.json(req.params.kind === 'templates' ? normalizeBotTemplate(raw) : normalizeBotScenario(raw));
  });
  app.put('/api/dev/bots/files/:kind/:name', local, (req, res) => {
    const kind = String(req.params.kind), dir = dirOf(kind), name = String(req.params.name);
    if (!dir || !BOT_FILE_RE.test(name)) { res.status(400).json({ error: 'Tên file: chữ thường, số, - _ (tối đa 40 ký tự)' }); return; }
    const value = kind === 'templates' ? normalizeBotTemplate(req.body) : normalizeBotScenario(req.body);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${name}.json`), `${JSON.stringify(value, null, 2)}\n`);
    console.log(`[bots] saved ${kind}/${name}.json`);
    res.json(value);
  });

  // ---- Bang hội (Quản lý nhanh từ Bot UI) ----
  const formatTongDev = (t: ReturnType<typeof db.listTongs>[number]) => {
    const members = t.members.map(m => {
      const c = db.getCharacter(m.charId);
      return {
        ...m,
        username: c?.owner ?? '',
        name: c?.name ?? m.name,
        faction: c?.faction || c?.bot?.faction || m.faction,
        level: c?.bot?.pending ? c.bot.level : (c?.progress?.level ?? c?.level ?? m.level),
        online: isOnline(m.charId),
      };
    });
    const leader = members.find(m => m.charId === t.leaderCharId);
    return {
      ...t,
      leaderName: leader?.name ?? '',
      leaderUsername: leader?.username ?? '',
      memberCount: members.length,
      minActivityMembers: TONG_CONFIG.minActivityMembers,
      canJoinCityWar: members.length >= TONG_CONFIG.minActivityMembers,
      members,
    };
  };

  app.get('/api/dev/tongs', local, (_req, res) => {
    res.json(db.listTongs().map(formatTongDev));
  });

  app.post('/api/dev/tongs', local, (req, res) => {
    const leaderUsername = String(req.body?.leaderUsername ?? '');
    const leaderUser = db.getUser(leaderUsername);
    if (!leaderUser?.bot) { res.status(400).json({ error: 'Phải chọn 1 bot hợp lệ làm Bang chủ.' }); return; }
    const leaderChar = db.getCharacter(leaderUser.characters[0] ?? '');
    if (!leaderChar) { res.status(400).json({ error: 'Bot Bang chủ chưa được khởi tạo nhân vật.' }); return; }
    if (!leaderChar.faction && !leaderChar.bot?.faction) {
      res.status(400).json({ error: `Bot ${leaderChar.name} chưa có môn phái.` }); return;
    }
    // Nếu bot đang ở trạng thái pending (chưa vào game lần nào) nhưng có faction trong bot.faction, đồng bộ faction trước khi tạo bang.
    if (!leaderChar.faction && leaderChar.bot?.faction) {
      db.updateCharacter(leaderChar.id, { faction: leaderChar.bot.faction });
    }

    const initialFund = Math.max(0, Math.floor(Number(req.body?.initialFund ?? 500_000) || 0));
    const created = createTong(leaderChar.id, req.body?.name, req.body?.camp, {
      bypassRequirements: true,
      initialFund,
    });
    if (!created.ok || !created.tong) {
      res.status(400).json({ error: created.error ?? 'Không thể tạo bang hội.' }); return;
    }

    const added: string[] = [];
    const skipped: string[] = [];
    const addList = (usernames: unknown, role: 'elder' | 'member') => {
      if (!Array.isArray(usernames)) return;
      for (const rawU of usernames) {
        const u = String(rawU ?? '');
        if (!u || u === leaderUsername) continue;
        const user = db.getUser(u);
        const char = user?.bot ? db.getCharacter(user.characters[0] ?? '') : undefined;
        if (!char) { skipped.push(u); continue; }
        const r = addMemberDirect(created.tong!.id, char.id, role);
        if (r.ok) added.push(u);
        else skipped.push(u);
      }
    };
    addList(req.body?.elderUsernames, 'elder');
    addList(req.body?.memberUsernames, 'member');
    db.flush();
    res.json({ ok: true, tong: formatTongDev(db.getTong(created.tong.id)!), added, skipped });
  });

  app.post('/api/dev/tongs/:id/members', local, (req, res) => {
    const tong = db.getTong(String(req.params.id ?? ''));
    if (!tong) { res.status(404).json({ error: 'Không tìm thấy bang hội.' }); return; }
    const role: 'elder' | 'member' = req.body?.role === 'elder' ? 'elder' : 'member';
    const added: string[] = [];
    const removed: string[] = [];
    const skipped: string[] = [];

    if (Array.isArray(req.body?.addUsernames)) {
      for (const rawU of req.body.addUsernames) {
        const u = String(rawU ?? '');
        const user = db.getUser(u);
        const char = user?.bot ? db.getCharacter(user.characters[0] ?? '') : undefined;
        if (!char) { skipped.push(u); continue; }
        const r = addMemberDirect(tong.id, char.id, role);
        if (r.ok) added.push(u);
        else skipped.push(u);
      }
    }
    if (Array.isArray(req.body?.removeUsernames)) {
      for (const rawU of req.body.removeUsernames) {
        const u = String(rawU ?? '');
        const user = db.getUser(u);
        const char = user?.bot ? db.getCharacter(user.characters[0] ?? '') : undefined;
        if (!char) { skipped.push(u); continue; }
        const r = removeMemberFromTong(tong.id, char.id);
        if (r.ok) removed.push(u);
        else skipped.push(u);
      }
    }
    db.flush();
    const updated = db.getTong(tong.id);
    res.json({ ok: true, tong: updated ? formatTongDev(updated) : null, added, removed, skipped });
  });

  app.post('/api/dev/tongs/:id/set-city', local, (req, res) => {
    const tong = db.getTong(String(req.params.id ?? ''));
    if (!tong) { res.status(404).json({ error: 'Không tìm thấy bang hội.' }); return; }
    const cityId = Number(req.body?.cityId);
    const occupy = req.body?.occupy !== false;
    const r = setCityOwner(cityId, occupy ? tong.id : null);
    if (!r.ok) { res.status(400).json({ error: r.error }); return; }
    db.flush();
    res.json({ ok: true, tong: formatTongDev(db.getTong(tong.id)!) });
  });

  app.delete('/api/dev/tongs/:id', local, (req, res) => {
    const r = disbandTong(String(req.params.id ?? ''));
    if (!r.ok) { res.status(404).json({ error: r.error ?? 'Không tìm thấy bang hội.' }); return; }
    db.flush();
    res.json({ ok: true });
  });
}

const botUsers = () => db.users().filter(u => u.bot).sort((a, b) => a.username.localeCompare(b.username) || indexOf(a.username) - indexOf(b.username));
const indexOf = (username: string) => Number(username.slice(username.lastIndexOf('_') + 1)) || 0;
const templateName = (v: unknown) => (typeof v === 'string' && BOT_FILE_RE.test(v) ? v : '');
const selected = (names: unknown) => (Array.isArray(names) ? names : [])
  .map(n => (typeof n === 'string' ? db.getUser(n) : undefined))
  .filter((u): u is NonNullable<typeof u> => !!u?.bot);

function info(user: { username: string; characters: string[]; botPassword?: string }): BotInfo | null {
  const c = db.getCharacter(user.characters[0] ?? '');
  if (!c) return null;
  const tong = db.getTongByChar(c.id);
  const member = tong?.members.find(m => m.charId === c.id);
  const password = user.botPassword ?? c.bot?.setup.password;
  return {
    username: user.username, ...(password ? { password } : {}), charId: c.id, gender: c.gender, name: c.name, faction: c.faction || c.bot?.faction || '',
    level: c.bot?.pending ? c.bot.level : c.level, mapId: c.mapId, online: isOnline(c.id), template: c.bot?.template ?? '',
    pending: !!c.bot?.pending, gear: c.bot?.setup.gear, horse: c.bot?.pending ? c.bot.setup.horse : c.horse || c.bot?.setup.horse, templateTitle: c.bot?.setup.title || c.bot?.template,
    ...(tong && member ? { tongId: tong.id, tongName: tong.name, tongRole: member.role, tongCamp: tong.camp } : {}),
  };
}

function nextIndex(prefix: string): number {
  let max = 0;
  for (const u of db.users()) if (u.username.startsWith(`${prefix}_`)) max = Math.max(max, indexOf(u.username));
  return max + 1;
}

/** Character name: Bot12 (capitalised prefix + number), another letter when taken (2–16 characters). */
function charName(prefix: string, n: number): string {
  const base = `${prefix[0].toUpperCase()}${prefix.slice(1)}${n}`.slice(0, 15);
  if (!db.nameTaken(base)) return base;
  for (const c of 'abcdefghijklmnopqrstuvwxyz') if (!db.nameTaken(`${base}${c}`)) return `${base}${c}`;
  return `${base.slice(0, 8)}${randomUUID().slice(0, 6)}`;
}

/**
 * A fresh level-1 character for a bot (as POST /api/characters makes one) with the template pending: level rolled in the
 * template's range, faction 'all' = the n-th faction, sex by the template (or the faction's), where it appears.
 */
function botCharacter(owner: string, name: string, t: BotTemplate, template: string, n: number): CharacterRecord {
  const level = t.level[0] + Math.floor(Math.random() * (t.level[1] - t.level[0] + 1));
  const faction = t.faction === 'all' ? FACTION_IDS[n % FACTION_IDS.length] : t.faction;
  let gender: Gender = t.gender === 'mix' ? (n % 2 ? 'female' : 'male') : t.gender;
  if (faction && !factionAllowsGender(faction, gender)) gender = gender === 'male' ? 'female' : 'male';
  const identity = BOT_IDENTITIES.get(owner);
  if (identity) { gender = identity.gender; }
  const fixedFaction = identity?.faction ?? faction;
  const series: Element = fixedFaction ? FACTIONS[fixedFaction].element as Element : SERIES[n % SERIES.length];
  const mapId = placeMap(t, level, n, series);
  const entry = pickBotTrainingSpawn(mapId);
  const a = Math.random() * Math.PI * 2, r = Math.random() * t.map.radius;
  const [x, y] = snapToMap(mapId, entry.x + Math.cos(a) * r, entry.y + (Math.sin(a) * r) / 2);
  return {
    id: randomUUID(), owner, name, faction: '', series, gender, level: 1, mapId, x, y,
    progress: newProgress(), progressVersion: PROGRESS_VERSION,
    bot: { template, setup: t, level, faction: fixedFaction, pending: true },
  };
}

/** Map the bot appears on: starter village by series, town, the bãi luyện công of its level, or the n-th of the list. */
function placeMap(t: BotTemplate, level: number, n: number, series: Element = 'kim'): number {
  const has = hasBotMapNav;
  if (t.map.mode === 'village') {
    const preferred = defaultStarterVillage(series);
    if (t.map.maps.includes(preferred) && has(preferred)) return preferred;
    const selected = t.map.maps.filter(id => has(id) && MAPS[id]?.type === 'Country');
    if (selected.length) return selected[n % selected.length];
    return has(preferred) ? preferred : TOWN_MAP_ID;
  }
  if (t.map.mode === 'training' || t.map.mode === 'town' || t.map.mode === 'both') {
    const selected = t.map.maps.filter(id => has(id) && (t.map.mode === 'both' ? MAPS[id] : t.map.mode === 'town' ? MAPS[id]?.safe : MAPS[id] && !MAPS[id].safe));
    if (selected.length) return selected[n % selected.length];
    return t.map.mode === 'training' ? bestTrainingMap(trainingList(), level)?.mapId ?? TOWN_MAP_ID : TOWN_MAP_ID;
  }
  if (t.map.mode === 'list') {
    const id = t.map.maps[n % t.map.maps.length];
    return id && has(id) ? id : TOWN_MAP_ID;
  }
  return TOWN_MAP_ID;
}

function collectOnlineSims(): Map<string, { w: NonNullable<ReturnType<typeof LIVE_WORLDS.get>>; sim: any }> {
  const map = new Map<string, { w: NonNullable<ReturnType<typeof LIVE_WORLDS.get>>; sim: any }>();
  for (const w of LIVE_WORLDS.values()) {
    for (const sim of w.sims.values()) {
      if (sim.kind === 'player' && sim.charId) map.set(sim.charId, { w, sim });
    }
  }
  return map;
}

export function buildBotReportEntry(
  username: string,
  char: CharacterRecord,
  live?: { w: NonNullable<ReturnType<typeof LIVE_WORLDS.get>>; sim: any },
): BotReportEntry {
  const sim = live?.sim;
  const mapId = live ? live.w.meta.id : char.mapId;
  const meta = MAPS[mapId];
  const x = Math.round(sim ? sim.a.x : char.x);
  const y = Math.round(sim ? sim.a.y : char.y);
  const faction = (sim ? sim.a.faction : char.faction) || '';
  const series = ((sim ? sim.a.series : char.series) || (faction ? FACTIONS[faction]?.element : '') || 'kim') as Element;
  const level = sim?.progress?.prog.level ?? (char.bot?.pending ? char.bot.level : char.level);
  const exp = Math.max(0, Math.floor(sim?.progress?.prog.exp ?? char.progress?.exp ?? 0));
  const nextRaw = expToNext(level);
  const next = Number.isFinite(nextRaw) ? nextRaw : 0;
  const expPct = next > 0 ? Math.min(100, Math.round((exp / next) * 1000) / 10) : 100;
  const money = Math.max(0, Math.floor(sim ? (sim.money ?? 0) : (char.money ?? (char.bot?.pending ? char.bot.setup.money : 0))));
  const knb = Math.max(0, Math.floor(sim ? (sim.knb ?? 0) : (char.knb ?? 0)));
  const hp = sim ? Math.max(0, Math.round(sim.a.hp)) : 0;
  const maxHp = sim ? Math.max(1, Math.round(sim.a.maxHp)) : 0;
  const mp = sim ? Math.max(0, Math.round(sim.a.mp)) : 0;
  const maxMp = sim ? Math.max(1, Math.round(sim.a.maxMp)) : 0;
  const stallTitle = (sim ? sim.a.stallTitle : '') || '';
  const equipSource = (sim?.equip ?? char.equip ?? {}) as Record<string, unknown>;
  const equipCount = Object.values(equipSource).filter(Boolean).length;

  let activityKind: BotActivityKind = 'grind';
  let activityLabel = 'Luyện công';
  let questLabel = '';

  const act = char.activities;
  const bossId = act?.satThu?.targetBossId;
  const dt = act?.daTau?.active;

  if (sim && sim.a.hp <= 0) {
    activityKind = 'dead';
    activityLabel = 'Trọng thương';
  } else if (isVuotAiMap(mapId)) {
    activityKind = 'vuotai';
    activityLabel = 'Vượt Ải';
  } else if (isTkBattleMap(mapId)) {
    activityKind = 'tongkim';
    activityLabel = 'Tống Kim';
    questLabel = sim?.a.battleCamp === 'tong' ? 'Phe Tống' : sim?.a.battleCamp === 'kim' ? 'Phe Kim' : '';
  } else if (isPldBoatMap(mapId)) {
    activityKind = 'pld';
    activityLabel = 'Phong Lăng Độ';
  } else if (stallTitle) {
    activityKind = 'stall';
    activityLabel = 'Bày bán';
    questLabel = stallTitle;
  } else if (bossId && SATTHU_BY_ID[bossId]) {
    activityKind = 'satthu';
    activityLabel = 'Săn Boss Sát Thủ';
    questLabel = SATTHU_BY_ID[bossId].name;
  } else if (dt) {
    activityKind = 'datau';
    activityLabel = 'Dã Tẩu';
    const prog = getDaTauProgress(dt, money);
    questLabel = `${dt.title} (${prog.current}/${prog.target}) · Chuỗi ${act?.daTau?.streak ?? 0}`;
  } else if (meta && combatRulesAt(meta, { x, y }).safe) {
    activityKind = 'town';
    activityLabel = meta.type === 'Country' ? 'Trong thôn trấn' : 'Trong thành';
  }

  const password = db.getUser(username)?.botPassword ?? char.bot?.setup.password;

  return {
    username,
    ...(password ? { password } : {}),
    charId: char.id,
    name: char.name,
    gender: char.gender,
    series,
    faction,
    factionName: faction ? (FACTIONS[faction]?.name ?? faction) : 'Tân thủ',
    level,
    exp,
    expToNext: next,
    expPct,
    mapId,
    mapName: meta?.name ?? `Map ${mapId}`,
    x,
    y,
    online: !!sim,
    hp,
    maxHp,
    mp,
    maxMp,
    money,
    knb,
    equipCount,
    activityKind,
    activityLabel,
    questLabel,
    stallTitle,
  };
}

export function buildBotInspect(
  username: string,
  char: CharacterRecord,
  live?: { w: NonNullable<ReturnType<typeof LIVE_WORLDS.get>>; sim: any },
): BotInspectResult {
  const bot = buildBotReportEntry(username, char, live);
  const sim = live?.sim;
  const prog = sim?.progress?.prog ?? char.progress;
  const added = prog?.added ?? { str: 0, dex: 0, vit: 0, eng: 0 };
  const equipObj = (sim?.equip ?? char.equip ?? {}) as Record<string, Item | string | undefined>;
  const equip: BotInspectItem[] = [];

  for (const [slot, raw] of Object.entries(equipObj)) {
    if (!raw) continue;
    const item: Item | null = typeof raw === 'string' ? { uid: raw, def: raw, q: 0 } : raw;
    const def = itemDef(item);
    if (!def) continue;
    const q = item.q ?? (def.gold ? 3 : 0);
    const magicLines = (item.magic ?? [])
      .filter(l => Array.isArray(l) && l[1] !== 0)
      .map(([attr, value, hidden]) => ({ text: attrText(attr, value), hidden: !!hidden }));
    equip.push({
      slot,
      slotName: SLOT_NAMES[slot as keyof typeof SLOT_NAMES] ?? slot,
      defId: def.id,
      name: def.name,
      quality: q,
      qualityName: QUALITY_NAMES[q] ?? '',
      level: def.level,
      magicLines,
    });
  }

  const rawBag = (sim?.bag ?? char.bag ?? []) as (Item | string | null)[];
  const bagItems: { name: string; quality: number; qty: number; level: number }[] = [];
  let bagUsed = 0;
  for (const raw of rawBag) {
    if (!raw) continue;
    bagUsed++;
    const item: Item | null = typeof raw === 'string' ? { uid: raw, def: raw, q: 0 } : raw;
    const def = itemDef(item);
    if (!def) continue;
    bagItems.push({
      name: def.name,
      quality: item.q ?? (def.gold ? 3 : 0),
      qty: itemQty(item),
      level: def.level,
    });
  }

  return {
    bot,
    potential: {
      str: added.str ?? 0,
      dex: added.dex ?? 0,
      vit: added.vit ?? 0,
      eng: added.eng ?? 0,
      free: prog?.potentialPoints ?? 0,
      skillPoints: prog?.skillPoints ?? 0,
    },
    equip,
    bagUsed,
    bagTotal: rawBag.length || 60,
    bagItems,
  };
}

export interface SyncBotMapsResult {
  ok: true;
  validMaps: number[];
  updated: number;
  relocated: number;
  skippedOnline: number;
}

/**
 * Đồng bộ riêng danh sách bản đồ hoạt động (`setup.map.maps`) cho các bot theo kịch bản,
 * rải đều bot offline sang map mới nếu đang đứng ngoài danh sách, và giữ nguyên cấp/đồ/tiền/kỹ năng.
 */
export function syncBotMaps(
  usernames: string[],
  maps: number[],
  opts?: { hasNav?: (id: number) => boolean },
): SyncBotMapsResult {
  const hasNav = opts?.hasNav ?? hasBotMapNav;
  const validMaps = [...new Set(maps.map(Number).filter(id => Number.isInteger(id) && !!MAPS[id] && hasNav(id)))];
  if (!validMaps.length) {
    return { ok: true, validMaps: [], updated: 0, relocated: 0, skippedOnline: 0 };
  }
  const allSafe = validMaps.every(id => !!MAPS[id]?.safe);
  const anySafe = validMaps.some(id => !!MAPS[id]?.safe);
  const nextMode: BotMapMode = allSafe ? 'town' : anySafe ? 'both' : 'training';

  let updated = 0;
  let relocated = 0;
  let skippedOnline = 0;
  const uniqueUsers = [...new Set(usernames.filter(u => typeof u === 'string' && u.length > 0))];

  for (const username of uniqueUsers) {
    const user = db.getUser(username);
    if (!user?.bot) continue;
    for (const charId of user.characters) {
      const char = db.getCharacter(charId);
      if (!char) continue;
      const prevBot = char.bot;
      const prevSetup = normalizeBotTemplate(prevBot?.setup ?? DEFAULT_BOT_TEMPLATE);
      const radius = Math.max(0, Math.min(2000, prevSetup.map.radius ?? 200));
      const nextBot: NonNullable<CharacterRecord['bot']> = {
        template: prevBot?.template ?? '',
        setup: {
          ...prevSetup,
          map: { ...prevSetup.map, mode: nextMode, maps: validMaps },
        },
        level: prevBot?.level ?? char.level,
        faction: prevBot?.faction ?? char.faction,
        pending: prevBot?.pending ?? false,
      };
      const clearReturn = !!(char.trainingReturn && !validMaps.includes(char.trainingReturn.mapId));
      if (isOnline(char.id)) {
        db.updateCharacter(char.id, {
          bot: nextBot,
          ...(clearReturn ? { trainingReturn: undefined } : {}),
        });
        updated++;
        skippedOnline++;
        continue;
      }
      if (!validMaps.includes(char.mapId)) {
        const targetMapId = validMaps[relocated % validMaps.length];
        const entry = pickBotTrainingSpawn(targetMapId);
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * radius;
        let x = Math.round(entry.x);
        let y = Math.round(entry.y);
        try {
          [x, y] = snapToMap(targetMapId, entry.x + Math.cos(a) * r, entry.y + (Math.sin(a) * r) / 2);
        } catch { /* fallback to map entry when nav loader is not initialized in unit tests */ }
        db.updateCharacter(char.id, {
          mapId: targetMapId,
          x,
          y,
          trainingReturn: undefined,
          bot: nextBot,
        });
        relocated++;
      } else {
        db.updateCharacter(char.id, {
          bot: nextBot,
          ...(clearReturn ? { trainingReturn: undefined } : {}),
        });
      }
      updated++;
    }
  }
  if (updated > 0) db.flush();
  return { ok: true, validMaps, updated, relocated, skippedOnline };
}
