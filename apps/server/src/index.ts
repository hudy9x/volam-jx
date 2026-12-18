import { monitorEventLoopDelay } from 'node:perf_hooks';
import { Server } from 'colyseus';
import { refreshMapRegistry, registrySnapshot } from './mapRegistry.js';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { Encoder } from '@colyseus/schema';
import fs from 'node:fs';
import path from 'node:path';
import { isTkTier, MAP_ROOM, getExpElixirConfig, mapAssetSuffix, setExpElixirConfig, setNavLoader, setSpawnLoader, type NavFile, type SpawnFile, type TkTier } from '@vltk/shared';
import { registerAuthRoutes } from './account/auth.js';
import { db } from './account/db.js';
import { registerDevRoutes } from './dev/devtools.js';
import { registerBotRoutes } from './dev/botAdmin.js';
import { MAPS_DIR, PERF, PORT, SPAWNS_DIR, TRANSPORT, devTools, type TransportKind } from './env.js';
import { registerRankingRoutes } from './account/rankingRoutes.js';
import { ALL_LIVE_WORLDS, MapRoom, broadcastServerEvent, evictAccountSessions, hasLiveTkBattleWorld } from './net/MapRoom.js';
import { tongKim } from './world/tongkim.js';
import { setExpGainHook } from './world/progress.js';
import { activities } from './world/activities.js';
import { serverEvent } from './world/serverEvent.js';

// Training maps hold 100–300 monsters (packages/shared/spawns): the full state of a room is far above the
// default 8 KB encode buffer.
Encoder.BUFFER_SIZE = 256 * 1024;

refreshMapRegistry(true);

// Map grids live next to the generated map art (env.ts MAPS_DIR); monster spawns in SPAWNS_DIR.
setNavLoader(mapId => {
  const file = path.join(MAPS_DIR, mapAssetSuffix(mapId), 'nav.json');
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as NavFile).navigation : null;
});

setSpawnLoader(mapId => {
  const file = path.join(SPAWNS_DIR, `${mapId}.json`);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) as SpawnFile : null;
});

let activeTransport: TransportKind = 'ws';
let transport: import('@colyseus/core').Transport;
if (TRANSPORT === 'uws') {
  try {
    const { uWebSocketsTransport } = await import('@colyseus/uwebsockets-transport');
    transport = new uWebSocketsTransport({
      maxPayloadLength: 64 * 1024,
      idleTimeout: 20,
    });
    activeTransport = 'uws';
  } catch (err) {
    console.warn('[server] Không thể khởi tạo uWebSocketsTransport, tự động quay về WebSocketTransport (ws):', err);
    transport = new WebSocketTransport({
      pingInterval: 5000,
      pingMaxRetries: 4,
      maxPayload: 64 * 1024,
    });
  }
} else {
  transport = new WebSocketTransport({
    pingInterval: 5000,
    pingMaxRetries: 4,
    maxPayload: 64 * 1024,
  });
}

const server = new Server({
  transport,
  greet: false,
  express: app => {
    registerAuthRoutes(app, { onLogin: username => { evictAccountSessions(username); } });
    registerRankingRoutes(app, function* () {
      for (const world of ALL_LIVE_WORLDS) for (const sim of world.sims.values()) {
        if (!sim.charId) continue;
        yield { id: sim.charId, name: sim.a.name, faction: sim.a.faction,
          level: sim.progress?.prog.level ?? sim.a.level, exp: sim.progress?.prog.exp ?? 0,
          money: sim.money ?? 0 };
      }
    });
    registerDevRoutes(app, SPAWNS_DIR);
    registerBotRoutes(app);
    const savedElixir = db.getExpElixir();
    if (savedElixir) setExpElixirConfig(savedElixir);
    app.get('/api/exp-elixir', (_req, res) => { res.json({ config: getExpElixirConfig() }); });
    app.put('/api/exp-elixir', (req, res) => {
      const body = req.body as { normal?: number; special?: number };
      const next = setExpElixirConfig({ normal: body?.normal, special: body?.special });
      db.setExpElixir(next);
      for (const world of ALL_LIVE_WORLDS) {
        for (const sim of world.sims.values()) {
          if (sim.kind === 'player' && sim.expBuff && sim.expBuff.until > Date.now()) world.hooks.progress(sim);
        }
      }
      res.json({ ok: true, config: next });
    });
    app.get('/api/maps', (_req, res) => { refreshMapRegistry(true); res.setHeader('Cache-Control', 'no-store'); res.json(registrySnapshot()); });
    app.get('/api/health', (_req, res) => { res.json({ ok: true }); });
    app.get('/api/dev/tongkim/status', (_req, res) => {
      res.json(tongKim.snapshotFor());
    });
    app.post('/api/dev/tongkim/start', (req, res) => {
      if (!devTools()) { res.status(403).json({ error: 'DEV_TOOLS tắt.' }); return; }
      const b = (req.body ?? {}) as { tier?: TkTier | 'all'; battleMapId?: number; mode?: 1 | 2 | 3; signupSec?: number; durationSec?: number; marshalDelaySec?: number; endSec?: number; allowSolo?: boolean; respawnStepsSec?: number[] };
      const tier = b.tier === 'all' ? 'all' : isTkTier(b.tier) ? b.tier : 'cao';
      const r = tongKim.startMatch({
        tier,
        battleMapId: b.battleMapId,
        mode: b.mode === 3 ? 3 : b.mode === 2 ? 2 : 1,
        signupSec: b.signupSec,
        durationSec: b.durationSec,
        marshalDelaySec: b.marshalDelaySec,
        endSec: b.endSec,
        allowSolo: b.allowSolo ?? true,
        respawnStepsSec: b.respawnStepsSec,
      });
      res.status(r.ok ? 200 : 409).json(r);
    });
    app.post('/api/dev/tongkim/stop', (req, res) => {
      if (!devTools()) { res.status(403).json({ error: 'DEV_TOOLS tắt.' }); return; }
      const b = (req.body ?? {}) as { tier?: TkTier | 'all' };
      const tier = isTkTier(b.tier) ? b.tier : 'all';
      res.json(tongKim.stopMatch(tier));
    });
    app.put('/api/dev/tongkim/config', (req, res) => {
      if (!devTools()) { res.status(403).json({ error: 'DEV_TOOLS tắt.' }); return; }
      const b = (req.body ?? {}) as { durationSec?: number; marshalDelaySec?: number; bossDamagePercent?: number };
      const config = tongKim.updateSettings({
        durationSec: b.durationSec,
        marshalDelaySec: b.marshalDelaySec,
        bossDamagePercent: b.bossDamagePercent,
      });
      res.json({ ok: true, config });
    });
    app.get('/api/dev/server-event', (_req, res) => {
      res.json(serverEvent.snapshot());
    });
    app.put('/api/dev/server-event', (req, res) => {
      if (!devTools()) { res.status(403).json({ error: 'DEV_TOOLS tắt.' }); return; }
      const snap = serverEvent.updateConfig((req.body ?? {}) as Record<string, unknown>);
      res.json({ ok: true, ...snap });
    });
  },
});

tongKim.setWorldProvider(() => ALL_LIVE_WORLDS);
activities.setWorldProvider(() => ALL_LIVE_WORLDS);
serverEvent.setWorldProvider(() => ALL_LIVE_WORLDS);
serverEvent.setStateBroadcaster(broadcastServerEvent);
activities.setStatePusher(sim => {
  const w = [...ALL_LIVE_WORLDS].find(world => world.sims.has(sim.id));
  if (w) w.hooks.progress(sim);
});
setExpGainHook((w, sim, gain) => activities.onExpGain(w, sim, gain));

// Đồng hồ Tống Kim & Hoạt động chạy nền.
setInterval(() => {
  const now = Date.now();
  tongKim.tickAllBackground(hasLiveTkBattleWorld, now);
  activities.tick(now);
  serverEvent.tick(now);
}, 1000).unref();

// One room per (mapId, tkTier): clients join with { mapId, tkTier } and Colyseus routes them to that instance.
server.define(MAP_ROOM, MapRoom).filterBy(['mapId', 'tkTier']);

server.onShutdown(() => db.close());

if (PERF) {
  const loopDelay = monitorEventLoopDelay({ resolution: 10 });
  loopDelay.enable();
  setInterval(() => {
    const st = db.stats();
    const toMs = (ns: number) => (ns / 1e6).toFixed(2);
    console.log(
      `[perf loop] lag p50=${toMs(loopDelay.percentile(50))}ms p99=${toMs(loopDelay.percentile(99))}ms max=${toMs(loopDelay.max)}ms` +
      ` | db flushes=${st.count} last=${st.lastMs.toFixed(2)}ms max=${st.maxMs.toFixed(2)}ms rows=${st.lastRows}`,
    );
    loopDelay.reset();
  }, 10_000).unref();
}

await server.listen(PORT);
if (activeTransport === 'uws') {
  console.log(`[server] Colyseus listening on ws://localhost:${PORT} (transport: uws — uWebSockets C++ native)`);
  console.log('[server] Hướng dẫn: chạy "npm run dev" (hoặc bỏ TRANSPORT=uws) để chuyển về WebSocket (ws) mặc định.');
} else {
  console.log(`[server] Colyseus listening on ws://localhost:${PORT} (transport: ws — mặc định)`);
  console.log('[server] Hướng dẫn: chạy "npm run dev:uws" (hoặc TRANSPORT=uws) để chuyển sang uWebSockets (C++ native).');
}
