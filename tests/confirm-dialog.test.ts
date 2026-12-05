import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

function walkTs(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkTs(full, out);
    else if (entry.isFile() && entry.name.endsWith('.ts')) out.push(full);
  }
  return out;
}

test('client source does not call native confirm(), window.confirm(), or globalThis.confirm()', () => {
  const clientSrc = path.resolve('apps/client/src');
  const files = walkTs(clientSrc);
  assert.ok(files.length > 0);

  // Match bare `confirm(`, `window.confirm(`, `globalThis.confirm(`, or `self.confirm(`
  // while ignoring method calls (`this.ctx.confirm(`) and TS method declarations (`confirm(ask: ...): void`).
  const nativeConfirmRe = /(?:^|[^\w.$])(?:(?:window|globalThis|self)\.)?confirm\s*\(/;
  const methodDeclRe = /\b(?:private|public|protected)?\s*confirm\s*\([^)]*\)\s*:\s*void/;
  const offenders: string[] = [];

  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const hit = src.split('\n').some(line => nativeConfirmRe.test(line) && !methodDeclRe.test(line));
    if (hit) offenders.push(path.relative(process.cwd(), file));
  }

  assert.deepEqual(offenders, []);
});

test('SkillsWindow and TeamWindow use shared this.ctx.confirm() dialog', () => {
  const skillsSrc = fs.readFileSync(path.resolve('apps/client/src/ui/windows/skills.ts'), 'utf8');
  const teamSrc = fs.readFileSync(path.resolve('apps/client/src/ui/windows/team.ts'), 'utf8');

  assert.match(skillsSrc, /this\.ctx\.confirm\s*\(/);
  assert.match(teamSrc, /this\.ctx\.confirm\s*\(/);
});
