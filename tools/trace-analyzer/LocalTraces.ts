import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export interface LocalTraceFile {
  id: string;
  name: string;
  source: 'traces' | 'downloads';
  size: number;
  mtimeMs: number;
}

export interface LocalTraceRoots {
  tracesDir: string;
  downloadsDir?: string;
}

const TRACE_JSON_RE = /\.json$/i;
const DOWNLOADS_TRACE_RE = /^Trace-.*\.json$/i;

function isSafeFilename(name: string): boolean {
  return (
    Boolean(name) &&
    !name.includes('/') &&
    !name.includes('\\') &&
    !name.includes('\0') &&
    name !== '.' &&
    name !== '..' &&
    TRACE_JSON_RE.test(name)
  );
}

export function defaultTraceRoots(hereDir: string): LocalTraceRoots {
  const tracesDir = path.resolve(process.env.TRACE_DIR ?? path.join(hereDir, 'traces'));
  const scanDownloads = process.env.TRACE_SCAN_DOWNLOADS !== '0';
  const downloadsDir = scanDownloads ? path.join(os.homedir(), 'Downloads') : undefined;
  return { tracesDir, downloadsDir };
}

async function scanDirectory(
  dir: string,
  source: 'traces' | 'downloads',
  pattern: RegExp,
  ensureExists: boolean,
): Promise<LocalTraceFile[]> {
  if (ensureExists) {
    await fs.mkdir(dir, { recursive: true });
  }
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const files: LocalTraceFile[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || !pattern.test(entry.name) || !isSafeFilename(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    try {
      const lst = await fs.lstat(fullPath);
      if (!lst.isFile()) continue;
      files.push({
        id: `${source}:${entry.name}`,
        name: entry.name,
        source,
        size: lst.size,
        mtimeMs: lst.mtimeMs,
      });
    } catch {
      // Ignore vanished files
    }
  }
  return files;
}

export async function listLocalTraces(roots: LocalTraceRoots): Promise<LocalTraceFile[]> {
  const fromTraces = await scanDirectory(roots.tracesDir, 'traces', TRACE_JSON_RE, true);
  const fromDownloads = roots.downloadsDir
    ? await scanDirectory(roots.downloadsDir, 'downloads', DOWNLOADS_TRACE_RE, false)
    : [];
  return [...fromTraces, ...fromDownloads].sort((a, b) => b.mtimeMs - a.mtimeMs || a.name.localeCompare(b.name, 'vi'));
}

export async function resolveLocalTracePath(roots: LocalTraceRoots, id: unknown): Promise<{ filePath: string; name: string }> {
  if (typeof id !== 'string') throw new Error('Mã file trace không hợp lệ.');
  const colon = id.indexOf(':');
  if (colon <= 0) throw new Error('Mã file trace không hợp lệ.');
  const source = id.slice(0, colon);
  const name = id.slice(colon + 1);
  if (!isSafeFilename(name)) throw new Error('Tên file trace không hợp lệ.');

  let rootDir: string | undefined;
  if (source === 'traces') {
    rootDir = roots.tracesDir;
  } else if (source === 'downloads') {
    if (!roots.downloadsDir || !DOWNLOADS_TRACE_RE.test(name)) {
      throw new Error('Chỉ được mở file Trace-*.json trong thư mục Downloads.');
    }
    rootDir = roots.downloadsDir;
  } else {
    throw new Error('Nguồn thư mục không hợp lệ.');
  }

  const filePath = path.resolve(rootDir, name);
  if (!filePath.startsWith(rootDir + path.sep)) {
    throw new Error('Đường dẫn file nằm ngoài thư mục cho phép.');
  }
  const stat = await fs.lstat(filePath);
  if (!stat.isFile()) {
    throw new Error('Chỉ hỗ trợ file thường, không dùng liên kết hoặc thư mục con.');
  }
  return { filePath, name };
}
