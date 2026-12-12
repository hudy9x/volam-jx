import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  DEFAULT_BOT_FACTION_PROFILES,
  normalizeBotFactionProfiles,
  setActiveBotFactionProfiles,
  type BotFactionProfilesFile,
} from '@vltk/shared';

function readProfilesFile(dataDir: string): BotFactionProfilesFile {
  const file = path.join(dataDir, 'faction-profiles.json');
  if (!fs.existsSync(file)) return DEFAULT_BOT_FACTION_PROFILES;
  try {
    return normalizeBotFactionProfiles(JSON.parse(fs.readFileSync(file, 'utf8')));
  } catch {
    return DEFAULT_BOT_FACTION_PROFILES;
  }
}

function writeProfilesFile(dataDir: string, profiles: BotFactionProfilesFile): void {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'faction-profiles.json'), `${JSON.stringify(profiles, null, 2)}\n`);
}

async function syncToGameServer(gameServerUrl: string, profiles: BotFactionProfilesFile): Promise<void> {
  try {
    await fetch(`${gameServerUrl.replace(/\/+$/, '')}/api/dev/bots/faction-profiles`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profiles),
    });
  } catch {
    // Game server có thể chưa bật — bỏ qua không làm lỗi thao tác lưu.
  }
}

export function handleFactionProfileRequest(
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
  dataDir: string,
  gameServerUrl: string,
): boolean {
  if (pathname !== '/api/faction-profiles' && pathname !== '/api/faction-profiles/reset') return false;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const fail = (error: unknown) => {
    res.writeHead(400);
    res.end(JSON.stringify({ error: (error as Error).message }));
  };

  if (pathname === '/api/faction-profiles' && req.method === 'GET') {
    const profiles = readProfilesFile(dataDir);
    setActiveBotFactionProfiles(profiles);
    res.end(JSON.stringify({ profiles, defaults: DEFAULT_BOT_FACTION_PROFILES }));
    return true;
  }

  if (!['PUT', 'POST'].includes(req.method ?? '') || (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`)) {
    res.writeHead(403);
    res.end(JSON.stringify({ error: 'Yêu cầu không hợp lệ.' }));
    return true;
  }

  let raw = '';
  req.on('data', chunk => {
    raw += chunk;
    if (raw.length > 262_144) req.destroy();
  });
  req.on('end', async () => {
    try {
      const body = raw.trim() ? JSON.parse(raw) : {};
      if (pathname === '/api/faction-profiles/reset') {
        const faction = typeof body?.faction === 'string' ? body.faction : '';
        const current = readProfilesFile(dataDir);
        const next = faction && DEFAULT_BOT_FACTION_PROFILES.factions[faction]
          ? normalizeBotFactionProfiles({
            ...current,
            factions: { ...current.factions, [faction]: DEFAULT_BOT_FACTION_PROFILES.factions[faction] },
          })
          : normalizeBotFactionProfiles(DEFAULT_BOT_FACTION_PROFILES);
        writeProfilesFile(dataDir, next);
        setActiveBotFactionProfiles(next);
        await syncToGameServer(gameServerUrl, next);
        res.end(JSON.stringify({ profiles: next, defaults: DEFAULT_BOT_FACTION_PROFILES }));
        return;
      }

      if (req.method !== 'PUT') {
        res.writeHead(405);
        res.end(JSON.stringify({ error: 'Phương thức không hợp lệ.' }));
        return;
      }
      const next = normalizeBotFactionProfiles(body?.profiles ?? body);
      writeProfilesFile(dataDir, next);
      setActiveBotFactionProfiles(next);
      await syncToGameServer(gameServerUrl, next);
      res.end(JSON.stringify({ profiles: next, defaults: DEFAULT_BOT_FACTION_PROFILES }));
    } catch (error) {
      fail(error);
    }
  });
  return true;
}
