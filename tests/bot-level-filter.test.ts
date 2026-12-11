import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matchesLevelFilter } from '../tools/bots/ui/levelFilter.ts';

test('matchesLevelFilter lọc chính xác theo toán tử > và <', () => {
  // Rỗng hoặc không hợp lệ -> không lọc
  assert.equal(matchesLevelFilter(1, '>', ''), true);
  assert.equal(matchesLevelFilter(50, '<', '   '), true);
  assert.equal(matchesLevelFilter(50, '>', 'abc'), true);

  // Lớn hơn (>)
  assert.equal(matchesLevelFilter(21, '>', '20'), true);
  assert.equal(matchesLevelFilter(20, '>', '20'), false);
  assert.equal(matchesLevelFilter(19, '>', '20'), false);

  // Nhỏ hơn (<)
  assert.equal(matchesLevelFilter(19, '<', '20'), true);
  assert.equal(matchesLevelFilter(20, '<', '20'), false);
  assert.equal(matchesLevelFilter(21, '<', '20'), false);
});

test('BotPanel.ts gắn đủ 2 input lọc level (#bl-level-op, #bl-level-val) trong mục Chọn nhân vật', () => {
  const src = readFileSync(new URL('../tools/bots/ui/BotPanel.ts', import.meta.url), 'utf8');
  assert.match(src, /id="bl-level-op"/);
  assert.match(src, /<option value=">">/);
  assert.match(src, /<option value="<">/);
  assert.match(src, /id="bl-level-val"/);
  assert.match(src, /matchesLevelFilter\(b\.level,\s*lvOp,\s*lvVal\)/);
});
