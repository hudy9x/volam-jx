import fs from 'node:fs/promises';
import path from 'node:path';
import { analyzeTraceFile } from './analyzer.js';
import { compareTraces } from './diff.js';
import { formatMarkdownDiff, formatMarkdownReport, formatTextDiff, formatTextReport } from './format.js';

interface CliArgs {
  files: string[];
  format: 'text' | 'markdown' | 'json';
  top: number;
  heavyKb: number;
  longMs: number;
  filterNoise: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const out: CliArgs = {
    files: [],
    format: 'text',
    top: 15,
    heavyKb: 500,
    longMs: 50,
    filterNoise: true,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--help' || arg === '-h') out.help = true;
    else if (arg === '--markdown' || arg === '--md') out.format = 'markdown';
    else if (arg === '--json') out.format = 'json';
    else if (arg === '--no-noise-filter') out.filterNoise = false;
    else if (arg === '--top' && argv[i + 1]) {
      out.top = Math.max(5, Number(argv[++i]) || 15);
    } else if (arg === '--heavy-kb' && argv[i + 1]) {
      out.heavyKb = Math.max(1, Number(argv[++i]) || 500);
    } else if (arg === '--long-ms' && argv[i + 1]) {
      out.longMs = Math.max(1, Number(argv[++i]) || 50);
    } else if (arg.startsWith('--')) {
      throw new Error(`Tùy chọn không hợp lệ: ${arg}`);
    } else {
      out.files.push(arg);
    }
  }
  return out;
}

function usage(): string {
  return [
    'Cách dùng:',
    '  npm run trace:analyze -- <trace.json> [after.json] [--markdown|--json] [--top 15] [--heavy-kb 500] [--long-ms 50]',
    '',
    'Ví dụ:',
    '  npm run trace:analyze -- /Users/hudy/Downloads/Trace-20261201T001944.json',
    '  npm run trace:analyze -- before.json after.json --markdown',
    '  npm run trace:analyze -- before.json --json',
  ].join('\n');
}

async function ensureReadable(filePath: string): Promise<string> {
  const resolved = path.resolve(process.cwd(), filePath);
  const stat = await fs.stat(resolved).catch(() => null);
  if (!stat || !stat.isFile()) {
    throw new Error(`Không tìm thấy file trace: ${filePath}`);
  }
  return resolved;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || args.files.length === 0) {
    console.log(usage());
    process.exit(args.help ? 0 : 1);
  }
  if (args.files.length > 2) {
    throw new Error('Chỉ hỗ trợ 1 file hoặc 2 file (A/B).');
  }

  const opts = {
    topHotspots: Math.max(args.top, 25),
    heavyAssetBytes: args.heavyKb * 1024,
    longTaskMs: args.longMs,
    filterProfilerNoise: args.filterNoise,
  };

  const firstPath = await ensureReadable(args.files[0]!);
  const before = await analyzeTraceFile(firstPath, opts);

  if (args.files.length === 1) {
    if (args.format === 'json') {
      console.log(JSON.stringify(before, null, 2));
    } else if (args.format === 'markdown') {
      console.log(formatMarkdownReport(before, args.top));
    } else {
      console.log(formatTextReport(before, args.top));
    }
    return;
  }

  const secondPath = await ensureReadable(args.files[1]!);
  const after = await analyzeTraceFile(secondPath, opts);
  const diff = compareTraces(before, after);

  if (args.format === 'json') {
    console.log(JSON.stringify({ before, after, diff }, null, 2));
  } else if (args.format === 'markdown') {
    console.log(formatMarkdownDiff(diff));
  } else {
    console.log(formatTextDiff(diff));
  }
}

main().catch(err => {
  console.error(`Lỗi: ${(err as Error).message}`);
  process.exit(1);
});
