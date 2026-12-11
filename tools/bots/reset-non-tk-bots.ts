import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOT_ROSTER } from '@vltk/shared';

interface CliOptions {
  server: string;
  dryRun: boolean;
}

function parseArgs(argv: string[]): CliOptions {
  let server = 'http://localhost:2567';
  let dryRun = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--server' && i + 1 < argv.length) {
      server = argv[++i];
    } else if (arg.startsWith('--server=')) {
      server = arg.slice('--server='.length);
    }
  }
  return { server: server.replace(/\/+$/, ''), dryRun };
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Phản hồi không hợp lệ từ ${url} (HTTP ${res.status}): ${text}`);
  }
  if (!res.ok) {
    const errMsg = typeof (data as { error?: unknown })?.error === 'string'
      ? (data as { error: string }).error
      : `HTTP ${res.status}`;
    throw new Error(`Lỗi gọi ${url}: ${errMsg}`);
  }
  return data as T;
}

async function main(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2));
  const here = path.dirname(fileURLToPath(import.meta.url));
  const assignmentsPath = path.join(here, 'data', '.assignments.json');
  const templatePath = path.join(here, 'data', 'templates', 'tan-thu-cap-1.json');

  const assignments = JSON.parse(fs.readFileSync(assignmentsPath, 'utf8')) as Record<string, string>;
  const template = JSON.parse(fs.readFileSync(templatePath, 'utf8')) as Record<string, unknown>;

  const allBots = BOT_ROSTER.map(r => r.id);
  const tk15 = allBots.filter(u => assignments[u] === 'tong-kim-15-vs-15');
  const protected100 = allBots.filter(u => assignments[u] === 'hanh-trinh-1-200');
  const tk15Set = new Set(tk15);
  const protectedSet = new Set(protected100);
  const toReset = allBots.filter(u => !tk15Set.has(u) && !protectedSet.has(u));

  // Kiểm tra an toàn trước khi gọi API.
  if (tk15.length === 0) {
    throw new Error('Không tìm thấy bot nào trong kịch bản tong-kim-15-vs-15.');
  }
  if (protected100.length !== 100) {
    throw new Error(`Kỳ vọng 100 bot trong hanh-trinh-1-200 nhưng tìm thấy ${protected100.length}.`);
  }
  if (toReset.some(u => tk15Set.has(u) || protectedSet.has(u))) {
    throw new Error('Phát hiện trùng lặp danh sách bot cần giữ và danh sách cần reset.');
  }

  console.log('=== Phân nhóm bot ===');
  console.log(`- Giữ nguyên & ẩn khỏi BXH (tong-kim-15-vs-15): ${tk15.length} bot`);
  console.log(`- Giữ nguyên (hanh-trinh-1-200): ${protected100.length} bot`);
  console.log(`- Reset về cấp 1 & xóa toàn bộ trang bị (còn lại): ${toReset.length} bot`);

  if (opts.dryRun) {
    console.log('[dry-run] Không gọi API lên server.');
    return;
  }

  const excludeRes = await postJson<{ ok: boolean; updated: number; exclude: boolean }>(
    `${opts.server}/api/dev/bots/exclude-rankings`,
    { usernames: tk15, exclude: true },
  );

  const resetRes = await postJson<{ reset: string[]; skipped: string[] }>(
    `${opts.server}/api/dev/bots/reset`,
    { usernames: toReset, templateName: 'tan-thu-cap-1', template },
  );

  console.log('=== Kết quả thực thi ===');
  console.log(`- Đã ẩn khỏi bảng xếp hạng (cấp & tài phú): ${excludeRes.updated}/${tk15.length} bot tong-kim-15-vs-15`);
  console.log(`- Đã reset về cấp 1 & xóa toàn bộ trang bị: ${resetRes.reset.length}/${toReset.length} bot`);
  console.log(`- Bỏ qua do đang online: ${resetRes.skipped.length} bot${resetRes.skipped.length ? ` (${resetRes.skipped.join(', ')})` : ''}`);
  console.log(`- Xác nhận 100 bot hanh-trinh-1-200 không bị đụng tới.`);
}

main().catch(err => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
