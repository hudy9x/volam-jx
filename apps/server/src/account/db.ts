// SQLite-backed store with in-memory cache and write-behind dirty tracking.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import {
  TAX_CITY_IDS, calculateStallTax,
  type Bag, type BotTemplate, type ChatLine, type CityTreasuryRecord, type Element, type Equipment, type Gender, type Item, type MailMessage, type Progress, type TongRecord,
} from '@vltk/shared';

export interface UserRecord {
  username: string;
  salt: string;
  hash: string;
  characters: string[];
  /** Kênh chat lines this account received while online (ids into DbShape.chat.lines, oldest first; world/chat.ts). */
  chat?: number[];
  /** Made by the bot dev API (dev/botAdmin.ts): only such accounts can be reset / deleted / logged in there. */
  bot?: true;
  /** Plaintext password stored for dev bot accounts so Bot UI can inspect/copy credentials. */
  botPassword?: string;
  /** Account-shared stash (3 pages = STASH_SIZE, shared across all characters of this account). */
  stash?: Bag;
  stashMoney?: number;
  stashKnb?: number;
}

/** Bot character: the template it was made / reset with, applied when it next enters the game (world/botSetup.ts). */
export interface BotRecord {
  /** Template file name ('' = not saved as a file). */
  template: string;
  setup: BotTemplate;
  /** Level rolled from setup.level and faction picked (setup.faction 'all' / '') when it was made. */
  level: number;
  faction: string;
  pending: boolean;
}

export interface CharacterRecord {
  id: string;
  owner: string;
  name: string;
  faction: string;
  /** Xuất sư (camp 'free', red name colour); false / missing uses the faction's own camp. */
  graduated?: boolean;
  /** Bot/nhân vật đã được Dev chỉnh trang bị tay: không tự mặc đè lại đồ mặc định. */
  manualGear?: boolean;
  gender: Gender;
  level: number;
  mapId: number;
  x: number;
  y: number;
  /** Horse in the horse slot. */
  horse?: string | null;
  mounted?: boolean;
  /**
   * Hành trang: BAG_SIZE concrete items (null = empty). Builds before 2026-11-12 stored table ids (strings); they are
   * turned into items when the character enters (world/inventory.ts restoreBag). Missing before items existed.
   */
  bag?: Bag | (string | null)[];
  /** Pieces that had no room when the bag became a size grid (2026-11-12); put back into the bag when room appears. */
  bagSpill?: Item[];
  /** Worn items per slot (same note); missing = never initialised (gets the faction starter set). */
  equip?: Equipment | Record<string, string>;
  /** Levels of learned skills (id -> level); missing = default level. */
  skills?: Record<string, number>;
  lockedSkills?: number[];
  /** Tiền túi (lượng); missing = saved before money existed (gets START_MONEY). */
  money?: number;
  knb?: number;
  trainingReturn?: import('@vltk/shared').TrainingReturnPoint;
  expBuff?: { until: number; tier: import('@vltk/shared').ExpElixirTier };
  luckBuffs?: import('@vltk/shared').LuckBuffs;
  auto?: import('@vltk/shared').CharacterAuto;
  /** Hệ chosen at creation; missing on records before 2026-11-12 (= the faction's ngũ hành). */
  series?: Element;
  /** Level / exp / points (characters/progression.ts); `level` above mirrors progress.level for the character list. */
  progress?: Progress;
  /** PROGRESS_VERSION the record was saved with; older ones restart at level 1 without a faction (user, 2026-11-12). */
  progressVersion?: number;
  /** Bot characters only (dev/botAdmin.ts). */
  bot?: BotRecord;
  /** Điểm tích lũy Tống Kim (lưu bền, dùng đổi EXP / mua Quân Nhu). */
  tkAccum?: number;
  /** Điểm Tài phú tùy chỉnh từ Lệnh bài (undefined = tính theo trang bị). */
  fortuneOverride?: number;
  /** Phe Tống Kim gần nhất (để reset công trạng khi đổi phe). */
  tkCampLast?: 'tong' | 'kim';
  /** Đảo Tẩy Tủy: đã dùng lần miễn phí, quyền tẩy hiện tại và thành thị xuất phát. */
  tayTuyFreeUsed?: boolean;
  tayTuyMode?: import('@vltk/shared').TayTuyMode | null;
  tayTuyReturnMap?: number;
  /** Tiến độ 5 Nhiệm vụ & Hoạt động (Sát Thủ, Dã Tẩu, Số May Mắn, Phong Lăng Độ, Vượt Ải). */
  activities?: import('@vltk/shared').CharacterActivities;
  /** Ẩn nhân vật khỏi mọi bảng xếp hạng (cấp, tài phú…). */
  excludeFromRankings?: boolean;
  /** Bang hội hiện tại của nhân vật (nếu có). */
  tongId?: string;
}

interface DbShape {
  marketSales?: import('@vltk/shared').MarketSale[];
  cityTreasuries?: Record<string, CityTreasuryRecord>;
  expElixir?: import('@vltk/shared').ExpElixirConfig;
  luckyNumber?: import('@vltk/shared').LuckyNumberDbState;
  tongKim?: import('@vltk/shared').TkSettingsConfig;
  serverEvent?: import('@vltk/shared').ServerEventConfig;
  users: Record<string, UserRecord>;
  characters: Record<string, CharacterRecord>;
  /** Kênh chat lines (with their reactions), newest last; accounts keep the ids they saw (UserRecord.chat). */
  chat?: { nextId: number; lines: ChatLine[] };
  /** Hộp thư theo `toCharId`. */
  mails?: Record<string, MailMessage[]>;
  /** Bang hội theo `tongId`. */
  tongs?: Record<string, TongRecord>;
}

const SAVE_DEBOUNCE_MS = 2000;

export function resolveDbPaths(rawEnv?: string): { sqlitePath: string; legacyJsonPath: string } {
  const raw = resolve(rawEnv ?? 'data/db.sqlite');
  if (/\.json$/i.test(raw)) {
    return {
      sqlitePath: raw.replace(/\.json$/i, '.sqlite'),
      legacyJsonPath: raw,
    };
  }
  return {
    sqlitePath: raw,
    legacyJsonPath: /\.(sqlite|db)$/i.test(raw) ? raw.replace(/\.(sqlite|db)$/i, '.json') : `${raw}.json`,
  };
}

const { sqlitePath: SQLITE_PATH, legacyJsonPath: LEGACY_JSON_PATH } = resolveDbPaths(process.env.DB_PATH);

mkdirSync(dirname(SQLITE_PATH), { recursive: true });
const sqlite = new DatabaseSync(SQLITE_PATH);
let closed = false;

sqlite.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA temp_store = MEMORY;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS users (
    username TEXT PRIMARY KEY,
    data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS characters (
    id TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    name TEXT NOT NULL,
    data TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_characters_owner ON characters(owner);
  CREATE INDEX IF NOT EXISTS idx_characters_name ON characters(name);
  CREATE TABLE IF NOT EXISTS mails (
    id TEXT PRIMARY KEY,
    to_char_id TEXT NOT NULL,
    sent_at INTEGER NOT NULL,
    data TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_mails_to_char ON mails(to_char_id);
  CREATE TABLE IF NOT EXISTS chat_lines (
    id INTEGER PRIMARY KEY,
    data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS market_sales (
    uid TEXT PRIMARY KEY,
    at INTEGER NOT NULL,
    data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS city_treasuries (
    city_id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS kv_meta (
    key TEXT PRIMARY KEY,
    data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tongs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tong_members (
    char_id TEXT PRIMARY KEY,
    tong_id TEXT NOT NULL,
    role TEXT NOT NULL,
    joined_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_tong_members_tong ON tong_members(tong_id);
`);

const stmts = {
  upsertUser: sqlite.prepare('INSERT OR REPLACE INTO users (username, data) VALUES (?, ?)'),
  deleteUser: sqlite.prepare('DELETE FROM users WHERE username = ?'),
  upsertChar: sqlite.prepare('INSERT OR REPLACE INTO characters (id, owner, name, data) VALUES (?, ?, ?, ?)'),
  deleteChar: sqlite.prepare('DELETE FROM characters WHERE id = ?'),
  upsertMail: sqlite.prepare('INSERT OR REPLACE INTO mails (id, to_char_id, sent_at, data) VALUES (?, ?, ?, ?)'),
  deleteMail: sqlite.prepare('DELETE FROM mails WHERE id = ?'),
  clearMails: sqlite.prepare('DELETE FROM mails'),
  upsertChatLine: sqlite.prepare('INSERT OR REPLACE INTO chat_lines (id, data) VALUES (?, ?)'),
  deleteChatLine: sqlite.prepare('DELETE FROM chat_lines WHERE id = ?'),
  clearChatLines: sqlite.prepare('DELETE FROM chat_lines'),
  upsertMarketSale: sqlite.prepare('INSERT OR REPLACE INTO market_sales (uid, at, data) VALUES (?, ?, ?)'),
  clearMarketSales: sqlite.prepare('DELETE FROM market_sales'),
  upsertTreasury: sqlite.prepare('INSERT OR REPLACE INTO city_treasuries (city_id, data) VALUES (?, ?)'),
  clearTreasuries: sqlite.prepare('DELETE FROM city_treasuries'),
  upsertMeta: sqlite.prepare('INSERT OR REPLACE INTO kv_meta (key, data) VALUES (?, ?)'),
  deleteMeta: sqlite.prepare('DELETE FROM kv_meta WHERE key = ?'),
  upsertTong: sqlite.prepare('INSERT OR REPLACE INTO tongs (id, name, data) VALUES (?, ?, ?)'),
  deleteTong: sqlite.prepare('DELETE FROM tongs WHERE id = ?'),
  clearTongs: sqlite.prepare('DELETE FROM tongs'),
  upsertTongMember: sqlite.prepare('INSERT OR REPLACE INTO tong_members (char_id, tong_id, role, joined_at) VALUES (?, ?, ?, ?)'),
  deleteTongMembersByTong: sqlite.prepare('DELETE FROM tong_members WHERE tong_id = ?'),
  clearTongMembers: sqlite.prepare('DELETE FROM tong_members'),
};

function runInTransaction(fn: () => void): void {
  sqlite.exec('BEGIN IMMEDIATE');
  try {
    fn();
    sqlite.exec('COMMIT');
  } catch (err) {
    try { sqlite.exec('ROLLBACK'); } catch { /* ignore */ }
    throw err;
  }
}

function maybeMigrateLegacyJson(): void {
  const migratedRow = sqlite.prepare('SELECT data FROM kv_meta WHERE key = ?').get('migrated_from_json') as { data: string } | undefined;
  if (migratedRow || !existsSync(LEGACY_JSON_PATH)) return;

  const userCount = (sqlite.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n;
  const charCount = (sqlite.prepare('SELECT COUNT(*) AS n FROM characters').get() as { n: number }).n;
  if (userCount > 0 || charCount > 0) return;

  const raw = JSON.parse(readFileSync(LEGACY_JSON_PATH, 'utf8')) as Partial<DbShape>;
  const users = raw.users ?? {};
  const characters = raw.characters ?? {};
  const mails = raw.mails ?? {};
  const chatLines = raw.chat?.lines ?? [];
  const marketSales = raw.marketSales ?? [];
  const treasuries = raw.cityTreasuries ?? {};

  runInTransaction(() => {
    for (const [key, user] of Object.entries(users)) {
      if (!user) continue;
      stmts.upsertUser.run(key.toLowerCase(), JSON.stringify(user));
    }
    for (const [id, char] of Object.entries(characters)) {
      if (!char) continue;
      stmts.upsertChar.run(id, char.owner ?? '', char.name ?? '', JSON.stringify(char));
    }
    let mailCount = 0;
    for (const [toCharId, list] of Object.entries(mails)) {
      if (!Array.isArray(list)) continue;
      for (const m of list) {
        if (!m?.id) continue;
        stmts.upsertMail.run(m.id, toCharId, m.sentAt ?? 0, JSON.stringify(m));
        mailCount++;
      }
    }
    for (const line of chatLines) {
      if (!line || !Number.isFinite(line.id)) continue;
      stmts.upsertChatLine.run(line.id, JSON.stringify(line));
    }
    if (raw.chat && Number.isFinite(raw.chat.nextId)) {
      stmts.upsertMeta.run('chatNextId', JSON.stringify(raw.chat.nextId));
    }
    for (const sale of marketSales) {
      if (!sale?.uid) continue;
      stmts.upsertMarketSale.run(sale.uid, sale.at ?? 0, JSON.stringify(sale));
    }
    for (const [cityId, rec] of Object.entries(treasuries)) {
      if (!rec) continue;
      stmts.upsertTreasury.run(cityId, JSON.stringify(rec));
    }
    if (raw.expElixir !== undefined) stmts.upsertMeta.run('expElixir', JSON.stringify(raw.expElixir));
    if (raw.luckyNumber !== undefined) stmts.upsertMeta.run('luckyNumber', JSON.stringify(raw.luckyNumber));
    if (raw.tongKim !== undefined) stmts.upsertMeta.run('tongKim', JSON.stringify(raw.tongKim));
    if (raw.serverEvent !== undefined) stmts.upsertMeta.run('serverEvent', JSON.stringify(raw.serverEvent));
    stmts.upsertMeta.run('migrated_from_json', JSON.stringify({ from: LEGACY_JSON_PATH, at: Date.now() }));
    console.log(
      `[db] Migrated ${Object.keys(users).length} users, ${Object.keys(characters).length} chars, ` +
      `${mailCount} mails, ${chatLines.length} chat lines from ${LEGACY_JSON_PATH} -> ${SQLITE_PATH}`,
    );
  });
}

function loadFromSqlite(): DbShape {
  maybeMigrateLegacyJson();
  const users: Record<string, UserRecord> = {};
  for (const row of sqlite.prepare('SELECT username, data FROM users').all() as { username: string; data: string }[]) {
    users[row.username] = JSON.parse(row.data) as UserRecord;
  }

  const characters: Record<string, CharacterRecord> = {};
  for (const row of sqlite.prepare('SELECT id, data FROM characters').all() as { id: string; data: string }[]) {
    characters[row.id] = JSON.parse(row.data) as CharacterRecord;
  }

  const mails: Record<string, MailMessage[]> = {};
  for (const row of sqlite.prepare('SELECT to_char_id, data FROM mails ORDER BY sent_at ASC').all() as { to_char_id: string; data: string }[]) {
    (mails[row.to_char_id] ??= []).push(JSON.parse(row.data) as MailMessage);
  }

  const chatLines: ChatLine[] = [];
  for (const row of sqlite.prepare('SELECT data FROM chat_lines ORDER BY id ASC').all() as { data: string }[]) {
    chatLines.push(JSON.parse(row.data) as ChatLine);
  }

  const marketSales: import('@vltk/shared').MarketSale[] = [];
  for (const row of sqlite.prepare('SELECT data FROM market_sales ORDER BY at ASC').all() as { data: string }[]) {
    marketSales.push(JSON.parse(row.data) as import('@vltk/shared').MarketSale);
  }

  const cityTreasuries: Record<string, CityTreasuryRecord> = {};
  for (const row of sqlite.prepare('SELECT city_id, data FROM city_treasuries').all() as { city_id: string; data: string }[]) {
    cityTreasuries[row.city_id] = JSON.parse(row.data) as CityTreasuryRecord;
  }

  const tongs: Record<string, TongRecord> = {};
  for (const row of sqlite.prepare('SELECT id, data FROM tongs').all() as { id: string; data: string }[]) {
    tongs[row.id] = JSON.parse(row.data) as TongRecord;
  }

  const meta = new Map<string, string>();
  for (const row of sqlite.prepare('SELECT key, data FROM kv_meta').all() as { key: string; data: string }[]) {
    meta.set(row.key, row.data);
  }

  const chatNextRaw = meta.get('chatNextId');
  const maxChatId = chatLines.length > 0 ? chatLines[chatLines.length - 1].id + 1 : 1;
  const chatNextId = chatNextRaw ? Math.max(maxChatId, Number(JSON.parse(chatNextRaw)) || 1) : maxChatId;

  const shape: DbShape = {
    users,
    characters,
    ...(Object.keys(mails).length ? { mails } : {}),
    ...(chatLines.length || chatNextRaw ? { chat: { nextId: chatNextId, lines: chatLines } } : {}),
    ...(marketSales.length ? { marketSales } : {}),
    ...(Object.keys(cityTreasuries).length ? { cityTreasuries } : {}),
    ...(Object.keys(tongs).length ? { tongs } : {}),
  };
  if (meta.has('expElixir')) shape.expElixir = JSON.parse(meta.get('expElixir')!) as import('@vltk/shared').ExpElixirConfig;
  if (meta.has('luckyNumber')) shape.luckyNumber = JSON.parse(meta.get('luckyNumber')!) as import('@vltk/shared').LuckyNumberDbState;
  if (meta.has('tongKim')) shape.tongKim = JSON.parse(meta.get('tongKim')!) as import('@vltk/shared').TkSettingsConfig;
  if (meta.has('serverEvent')) shape.serverEvent = JSON.parse(meta.get('serverEvent')!) as import('@vltk/shared').ServerEventConfig;
  return shape;
}

const data = loadFromSqlite();
const charToTong = new Map<string, string>();
for (const t of Object.values(data.tongs ?? {})) {
  for (const m of t.members) charToTong.set(m.charId, t.id);
}
let saveTimer: NodeJS.Timeout | null = null;

// Dirty-tracking sets for row-level batched writes
const dirtyUsers = new Set<string>();
const deletedUsers = new Set<string>();
const dirtyChars = new Set<string>();
const deletedChars = new Set<string>();
const dirtyMails = new Map<string, { toCharId: string; mail: MailMessage }>();
const deletedMails = new Set<string>();
let resetMailsFlag = false;
const dirtyTreasuries = new Set<string>();
let resetTreasuriesFlag = false;
const dirtyTongs = new Set<string>();
const deletedTongs = new Set<string>();
let resetTongsFlag = false;
const dirtyMeta = new Set<string>();
const dirtyChatLines = new Set<number>();
const deletedChatLines = new Set<number>();
let chatFullSync = false;
let marketSalesDirty = false;

const flushStats = {
  count: 0,
  lastMs: 0,
  maxMs: 0,
  totalMs: 0,
  lastRows: 0,
};

function hasDirtyState(): boolean {
  return dirtyUsers.size > 0
    || deletedUsers.size > 0
    || dirtyChars.size > 0
    || deletedChars.size > 0
    || dirtyMails.size > 0
    || deletedMails.size > 0
    || resetMailsFlag
    || dirtyTreasuries.size > 0
    || resetTreasuriesFlag
    || dirtyTongs.size > 0
    || deletedTongs.size > 0
    || resetTongsFlag
    || dirtyMeta.size > 0
    || dirtyChatLines.size > 0
    || deletedChatLines.size > 0
    || chatFullSync
    || marketSalesDirty;
}

const AUTO_FLUSH_MAX_CHARS = 12;
const AUTO_FLUSH_CONT_MS = 400;

function flush(maxChars?: number): void {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (closed || !hasDirtyState()) return;

  const t0 = performance.now();
  let rows = 0;
  const flushedChars: string[] = [];
  const charLimit = maxChars !== undefined && maxChars > 0 ? maxChars : Infinity;
  for (const id of dirtyChars) {
    if (flushedChars.length >= charLimit) break;
    flushedChars.push(id);
  }

  runInTransaction(() => {
    for (const username of deletedUsers) {
      stmts.deleteUser.run(username);
      rows++;
    }
    for (const username of dirtyUsers) {
      const user = data.users[username];
      if (!user) continue;
      stmts.upsertUser.run(username, JSON.stringify(user));
      rows++;
    }

    for (const id of deletedChars) {
      dirtyChars.delete(id);
      stmts.deleteChar.run(id);
      rows++;
    }
    for (let i = 0; i < flushedChars.length; i++) {
      const id = flushedChars[i];
      const char = data.characters[id];
      if (!char) continue;
      stmts.upsertChar.run(id, char.owner ?? '', char.name ?? '', JSON.stringify(char));
      rows++;
    }

    if (resetMailsFlag) {
      stmts.clearMails.run();
      rows++;
      if (data.mails) {
        for (const [toCharId, list] of Object.entries(data.mails)) {
          for (const m of list) {
            stmts.upsertMail.run(m.id, toCharId, m.sentAt ?? 0, JSON.stringify(m));
            rows++;
          }
        }
      }
    } else {
      for (const mailId of deletedMails) {
        stmts.deleteMail.run(mailId);
        rows++;
      }
      for (const [mailId, entry] of dirtyMails) {
        stmts.upsertMail.run(mailId, entry.toCharId, entry.mail.sentAt ?? 0, JSON.stringify(entry.mail));
        rows++;
      }
    }

    if (resetTreasuriesFlag) {
      stmts.clearTreasuries.run();
      rows++;
      if (data.cityTreasuries) {
        for (const [cityId, rec] of Object.entries(data.cityTreasuries)) {
          stmts.upsertTreasury.run(cityId, JSON.stringify(rec));
          rows++;
        }
      }
    } else {
      for (const cityId of dirtyTreasuries) {
        const rec = data.cityTreasuries?.[cityId];
        if (!rec) continue;
        stmts.upsertTreasury.run(cityId, JSON.stringify(rec));
        rows++;
      }
    }

    if (resetTongsFlag) {
      stmts.clearTongMembers.run();
      stmts.clearTongs.run();
      rows += 2;
      if (data.tongs) {
        for (const rec of Object.values(data.tongs)) {
          stmts.upsertTong.run(rec.id, rec.name, JSON.stringify(rec));
          rows++;
          for (const m of rec.members) {
            stmts.upsertTongMember.run(m.charId, rec.id, m.role, m.joinedAt ?? 0);
            rows++;
          }
        }
      }
    } else {
      for (const tongId of deletedTongs) {
        stmts.deleteTongMembersByTong.run(tongId);
        stmts.deleteTong.run(tongId);
        rows += 2;
      }
      for (const tongId of dirtyTongs) {
        const rec = data.tongs?.[tongId];
        if (!rec) continue;
        stmts.upsertTong.run(rec.id, rec.name, JSON.stringify(rec));
        stmts.deleteTongMembersByTong.run(rec.id);
        rows += 2;
        for (const m of rec.members) {
          stmts.upsertTongMember.run(m.charId, rec.id, m.role, m.joinedAt ?? 0);
          rows++;
        }
      }
    }

    if (chatFullSync) {
      stmts.clearChatLines.run();
      rows++;
      if (data.chat) {
        stmts.upsertMeta.run('chatNextId', JSON.stringify(data.chat.nextId));
        rows++;
        for (const line of data.chat.lines) {
          stmts.upsertChatLine.run(line.id, JSON.stringify(line));
          rows++;
        }
      }
    } else {
      for (const id of deletedChatLines) {
        stmts.deleteChatLine.run(id);
        rows++;
      }
      if (dirtyChatLines.size > 0 && data.chat) {
        const byId = new Map(data.chat.lines.map(l => [l.id, l]));
        for (const id of dirtyChatLines) {
          const line = byId.get(id);
          if (line) {
            stmts.upsertChatLine.run(id, JSON.stringify(line));
            rows++;
          }
        }
      }
    }

    if (marketSalesDirty) {
      stmts.clearMarketSales.run();
      rows++;
      if (data.marketSales) {
        for (const sale of data.marketSales) {
          stmts.upsertMarketSale.run(sale.uid, sale.at ?? 0, JSON.stringify(sale));
          rows++;
        }
      }
    }

    for (const key of dirtyMeta) {
      if (key === 'chatNextId') {
        if (data.chat) { stmts.upsertMeta.run('chatNextId', JSON.stringify(data.chat.nextId)); rows++; }
      } else if (key === 'expElixir') {
        if (data.expElixir !== undefined) { stmts.upsertMeta.run('expElixir', JSON.stringify(data.expElixir)); rows++; }
        else { stmts.deleteMeta.run('expElixir'); rows++; }
      } else if (key === 'luckyNumber') {
        if (data.luckyNumber !== undefined) { stmts.upsertMeta.run('luckyNumber', JSON.stringify(data.luckyNumber)); rows++; }
        else { stmts.deleteMeta.run('luckyNumber'); rows++; }
      } else if (key === 'tongKim') {
        if (data.tongKim !== undefined) { stmts.upsertMeta.run('tongKim', JSON.stringify(data.tongKim)); rows++; }
        else { stmts.deleteMeta.run('tongKim'); rows++; }
      } else if (key === 'serverEvent') {
        if (data.serverEvent !== undefined) { stmts.upsertMeta.run('serverEvent', JSON.stringify(data.serverEvent)); rows++; }
        else { stmts.deleteMeta.run('serverEvent'); rows++; }
      }
    }
  });

  dirtyUsers.clear();
  deletedUsers.clear();
  for (let i = 0; i < flushedChars.length; i++) dirtyChars.delete(flushedChars[i]);
  deletedChars.clear();
  dirtyMails.clear();
  deletedMails.clear();
  resetMailsFlag = false;
  dirtyTreasuries.clear();
  resetTreasuriesFlag = false;
  dirtyTongs.clear();
  deletedTongs.clear();
  resetTongsFlag = false;
  dirtyMeta.clear();
  dirtyChatLines.clear();
  deletedChatLines.clear();
  chatFullSync = false;
  marketSalesDirty = false;

  const ms = performance.now() - t0;
  flushStats.count++;
  flushStats.lastMs = ms;
  flushStats.totalMs += ms;
  if (ms > flushStats.maxMs) flushStats.maxMs = ms;
  flushStats.lastRows = rows;

  if (dirtyChars.size > 0) scheduleSave(AUTO_FLUSH_CONT_MS);
}

/** Debounced write so frequent updates batch into a single SQLite transaction. */
function scheduleSave(delayMs = SAVE_DEBOUNCE_MS): void {
  if (closed || saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    flush(AUTO_FLUSH_MAX_CHARS);
  }, delayMs);
  saveTimer.unref?.();
}

export const db = {
  getExpElixir: (): import('@vltk/shared').ExpElixirConfig | undefined =>
    data.expElixir ? { ...data.expElixir } : undefined,
  setExpElixir(cfg: import('@vltk/shared').ExpElixirConfig): void {
    data.expElixir = { ...cfg };
    dirtyMeta.add('expElixir');
    scheduleSave();
  },
  getLuckyNumber: (): import('@vltk/shared').LuckyNumberDbState | undefined =>
    data.luckyNumber ? { ...data.luckyNumber, results: [...data.luckyNumber.results], prevResults: data.luckyNumber.prevResults ? [...data.luckyNumber.prevResults] : undefined } : undefined,
  setLuckyNumber(state: import('@vltk/shared').LuckyNumberDbState): void {
    data.luckyNumber = { ...state, results: [...state.results], prevResults: state.prevResults ? [...state.prevResults] : undefined };
    dirtyMeta.add('luckyNumber');
    scheduleSave();
  },
  getTongKimConfig: (): import('@vltk/shared').TkSettingsConfig | undefined =>
    data.tongKim ? { ...data.tongKim } : undefined,
  setTongKimConfig(cfg: import('@vltk/shared').TkSettingsConfig): void {
    data.tongKim = { ...cfg };
    dirtyMeta.add('tongKim');
    scheduleSave();
  },
  getServerEvent: (): import('@vltk/shared').ServerEventConfig | undefined =>
    data.serverEvent ? { ...data.serverEvent } : undefined,
  setServerEvent(cfg: import('@vltk/shared').ServerEventConfig): void {
    data.serverEvent = { ...cfg };
    dirtyMeta.add('serverEvent');
    scheduleSave();
  },
  getUser: (username: string): UserRecord | undefined => data.users[username.toLowerCase()],
  addUser(user: UserRecord): void {
    const key = user.username.toLowerCase();
    data.users[key] = user;
    deletedUsers.delete(key);
    dirtyUsers.add(key);
    scheduleSave();
  },
  markUserDirty(username: string): void {
    const key = username.toLowerCase();
    if (!data.users[key]) return;
    deletedUsers.delete(key);
    dirtyUsers.add(key);
    scheduleSave();
  },
  getCharacter: (id: string): CharacterRecord | undefined => data.characters[id],
  listCharacters(username: string): CharacterRecord[] {
    const user = db.getUser(username);
    return (user?.characters ?? []).map(id => data.characters[id]).filter(Boolean);
  },
  nameTaken: (name: string): boolean =>
    Object.values(data.characters).some(c => c.name.toLowerCase() === name.toLowerCase()),
  findCharacterByName(name: string): CharacterRecord | undefined {
    const target = name.trim().toLowerCase();
    if (!target) return undefined;
    return Object.values(data.characters).find(c => c.name.trim().toLowerCase() === target);
  },
  addCharacter(char: CharacterRecord): void {
    data.characters[char.id] = char;
    deletedChars.delete(char.id);
    dirtyChars.add(char.id);
    const owner = db.getUser(char.owner);
    if (owner) {
      owner.characters.push(char.id);
      dirtyUsers.add(owner.username.toLowerCase());
    }
    scheduleSave();
  },
  /** Every account (bot dev API lists its own accounts). */
  users: (): UserRecord[] => Object.values(data.users),
  allCharacters: (): CharacterRecord[] => Object.values(data.characters),
  /** Remove an account and its characters (bot dev API only). */
  deleteUser(username: string): void {
    const key = username.toLowerCase();
    const user = data.users[key];
    if (!user) return;
    for (const id of user.characters) {
      delete data.characters[id];
      dirtyChars.delete(id);
      deletedChars.add(id);
    }
    delete data.users[key];
    dirtyUsers.delete(key);
    deletedUsers.add(key);
    scheduleSave();
  },
  /** Replace a stored character (bot reset: fields it leaves out are gone). */
  replaceCharacter(char: CharacterRecord): void {
    data.characters[char.id] = char;
    deletedChars.delete(char.id);
    dirtyChars.add(char.id);
    scheduleSave();
  },
  updateCharacter(id: string, patch: Partial<CharacterRecord>): void {
    const char = data.characters[id];
    if (!char) return;
    Object.assign(char, patch);
    deletedChars.delete(id);
    dirtyChars.add(id);
    scheduleSave();
  },
  /** The chat store (created when missing); call `db.markChatDirty()` or `db.touch()` after changing it. */
  chat(): { nextId: number; lines: ChatLine[] } {
    return data.chat ??= { nextId: 1, lines: [] };
  },
  /** Line ids an account received (created when missing). */
  userChat(username: string): number[] | undefined {
    const u = db.getUser(username);
    return u ? (u.chat ??= []) : undefined;
  },
  markChatDirty(changedLineId?: number, removedLineId?: number): void {
    dirtyMeta.add('chatNextId');
    if (changedLineId !== undefined) {
      deletedChatLines.delete(changedLineId);
      dirtyChatLines.add(changedLineId);
    }
    if (removedLineId !== undefined) {
      dirtyChatLines.delete(removedLineId);
      deletedChatLines.add(removedLineId);
    }
    if (changedLineId === undefined && removedLineId === undefined) {
      chatFullSync = true;
    }
    scheduleSave();
  },
  marketSales: (): import('@vltk/shared').MarketSale[] => data.marketSales ??= [],
  markMarketSalesDirty(): void {
    marketSalesDirty = true;
    scheduleSave();
  },
  getCityTreasury(cityId: number): CityTreasuryRecord {
    const store = (data.cityTreasuries ??= {});
    const key = String(cityId);
    let rec = store[key];
    if (!rec) {
      rec = {
        cityId,
        governorCharId: null,
        governorName: null,
        governorGuild: null,
        taxMoney: 0,
        taxKnb: 0,
        txCount: 0,
        updatedAt: 0,
        byMap: {},
      };
      store[key] = rec;
    }
    return rec;
  },
  listCityTreasuries(): CityTreasuryRecord[] {
    return TAX_CITY_IDS.map(id => db.getCityTreasury(id));
  },
  recordCityTax(mapId: number, price: number, currency: 'money' | 'knb'): { cityId: number; tax: number; taxRate: number; isVillage: boolean } | null {
    const info = calculateStallTax(mapId, price);
    if (!info) return null;
    const rec = db.getCityTreasury(info.cityId);
    if (info.tax > 0) {
      if (currency === 'knb') rec.taxKnb += info.tax;
      else rec.taxMoney += info.tax;
    }
    rec.txCount++;
    rec.updatedAt = Date.now();
    const mapKey = String(mapId);
    const byMap = (rec.byMap ??= {});
    const sub = (byMap[mapKey] ??= { money: 0, knb: 0, txCount: 0 });
    if (info.tax > 0) {
      if (currency === 'knb') sub.knb += info.tax;
      else sub.money += info.tax;
    }
    sub.txCount++;
    dirtyTreasuries.add(String(info.cityId));
    scheduleSave();
    return { cityId: info.cityId, tax: info.tax, taxRate: info.taxRate, isVillage: info.isVillage };
  },
  resetCityTreasuriesForTest(): void {
    data.cityTreasuries = {};
    dirtyTreasuries.clear();
    resetTreasuriesFlag = true;
  },
  getTong(id: string): TongRecord | undefined {
    return data.tongs?.[id];
  },
  getTongByName(name: string): TongRecord | undefined {
    const low = name.trim().toLowerCase();
    for (const t of Object.values(data.tongs ?? {})) {
      if (t.name.trim().toLowerCase() === low) return t;
    }
    return undefined;
  },
  getTongByChar(charId: string): TongRecord | undefined {
    const tid = charToTong.get(charId);
    if (tid && data.tongs?.[tid]) return data.tongs[tid];
    return undefined;
  },
  listTongs(): TongRecord[] {
    return Object.values(data.tongs ?? {});
  },
  saveTong(rec: TongRecord): void {
    const prev = data.tongs?.[rec.id];
    if (prev) {
      for (const m of prev.members) {
        if (charToTong.get(m.charId) === rec.id) charToTong.delete(m.charId);
      }
    }
    for (const m of rec.members) charToTong.set(m.charId, rec.id);
    (data.tongs ??= {})[rec.id] = rec;
    deletedTongs.delete(rec.id);
    dirtyTongs.add(rec.id);
    scheduleSave();
  },
  deleteTong(id: string): boolean {
    if (!data.tongs?.[id]) return false;
    const rec = data.tongs[id];
    for (const m of rec.members) {
      if (charToTong.get(m.charId) === id) charToTong.delete(m.charId);
      const c = data.characters[m.charId];
      if (c && c.tongId === id) {
        delete c.tongId;
        dirtyChars.add(c.id);
      }
    }
    delete data.tongs[id];
    dirtyTongs.delete(id);
    deletedTongs.add(id);
    scheduleSave();
    return true;
  },
  resetTongsForTest(): void {
    data.tongs = {};
    charToTong.clear();
    dirtyTongs.clear();
    deletedTongs.clear();
    resetTongsFlag = true;
  },
  setCityOwner(
    cityId: number,
    owner: { tongId: string; tongName: string; leaderCharId: string; leaderName: string } | null,
  ): CityTreasuryRecord {
    const rec = db.getCityTreasury(cityId);
    if (owner) {
      rec.governorTongId = owner.tongId;
      rec.governorGuild = owner.tongName;
      rec.governorCharId = owner.leaderCharId;
      rec.governorName = owner.leaderName;
    } else {
      rec.governorTongId = null;
      rec.governorGuild = null;
      rec.governorCharId = null;
      rec.governorName = null;
    }
    rec.updatedAt = Date.now();
    dirtyTreasuries.add(String(cityId));
    scheduleSave();
    return rec;
  },
  claimCityTaxToTong(cityId: number, tongId: string): { ok: boolean; amount: number; error?: string } {
    const rec = db.getCityTreasury(cityId);
    if (rec.governorTongId !== tongId) {
      return { ok: false, amount: 0, error: 'Bang hội không phải chủ thành này.' };
    }
    const tong = db.getTong(tongId);
    if (!tong) return { ok: false, amount: 0, error: 'Không tìm thấy bang hội.' };
    const amount = Math.max(0, Math.floor(rec.taxMoney));
    if (amount <= 0) return { ok: false, amount: 0, error: 'Kho thuế thành thị hiện đang trống.' };
    tong.fund += amount;
    rec.taxMoney = 0;
    rec.updatedAt = Date.now();
    dirtyTreasuries.add(String(cityId));
    dirtyTongs.add(tong.id);
    scheduleSave();
    return { ok: true, amount };
  },
  getMails(charId: string): MailMessage[] {
    return (data.mails?.[charId] ?? []).map(m => ({ ...m, items: m.items.map(it => ({ ...it })) }));
  },
  addMail(toCharId: string, mail: MailMessage): void {
    const store = (data.mails ??= {});
    const list = (store[toCharId] ??= []);
    list.push(mail);
    deletedMails.delete(mail.id);
    dirtyMails.set(mail.id, { toCharId, mail });
    scheduleSave();
  },
  updateMail(toCharId: string, mailId: string, updater: (m: MailMessage) => MailMessage): boolean {
    const list = data.mails?.[toCharId];
    if (!list) return false;
    const idx = list.findIndex(m => m.id === mailId);
    if (idx < 0) return false;
    const next = updater(list[idx]);
    list[idx] = next;
    deletedMails.delete(mailId);
    dirtyMails.set(mailId, { toCharId, mail: next });
    scheduleSave();
    return true;
  },
  removeMail(toCharId: string, mailId: string): boolean {
    const list = data.mails?.[toCharId];
    if (!list) return false;
    const idx = list.findIndex(m => m.id === mailId);
    if (idx < 0) return false;
    list.splice(idx, 1);
    if (!list.length) delete data.mails![toCharId];
    dirtyMails.delete(mailId);
    deletedMails.add(mailId);
    scheduleSave();
    return true;
  },
  resetMailsForTest(): void {
    data.mails = {};
    dirtyMails.clear();
    deletedMails.clear();
    resetMailsFlag = true;
  },
  touch(): void {
    chatFullSync = true;
    marketSalesDirty = true;
    scheduleSave();
  },
  flush: () => flush(),
  stats: () => ({
    ...flushStats,
    path: SQLITE_PATH,
  }),
  close(): void {
    if (closed) return;
    flush();
    closed = true;
    sqlite.close();
  },
};

export type { StatementSync };
