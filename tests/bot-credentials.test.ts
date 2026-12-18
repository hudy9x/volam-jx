import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { buildBotReportEntry } from '../apps/server/src/dev/botAdmin.js';
import { db } from '../apps/server/src/account/db.js';
import { DEFAULT_BOT_TEMPLATE, newProgress } from '@vltk/shared';

test('buildBotReportEntry trả về password từ user.botPassword hoặc setup.password', () => {
  const username = 'bot_cred_test_1';
  const charId = 'char_cred_test_1';
  db.addUser({
    username,
    salt: 's',
    hash: 'h',
    characters: [charId],
    bot: true,
    botPassword: 'custom-bot-pass',
  });
  try {
    const entry = buildBotReportEntry(username, {
      id: charId,
      owner: username,
      name: 'BotCredTest',
      faction: 'shaolin',
      series: 'kim',
      gender: 'male',
      level: 50,
      mapId: 53,
      x: 1000,
      y: 1000,
      progress: newProgress(),
      bot: {
        template: 'test',
        setup: { ...DEFAULT_BOT_TEMPLATE, password: 'fallback-pass' },
        level: 50,
        faction: 'shaolin',
        pending: false,
      },
    });
    assert.equal(entry.username, username);
    assert.equal(entry.password, 'custom-bot-pass');

    // Khi chưa có botPassword trên UserRecord (dữ liệu cũ), fallback sang setup.password
    const entryFallback = buildBotReportEntry('bot_cred_missing_user', {
      id: 'char_cred_test_2',
      owner: 'bot_cred_missing_user',
      name: 'BotCredFallback',
      faction: 'shaolin',
      series: 'kim',
      gender: 'male',
      level: 50,
      mapId: 53,
      x: 1000,
      y: 1000,
      progress: newProgress(),
      bot: {
        template: 'test',
        setup: { ...DEFAULT_BOT_TEMPLATE, password: 'fallback-pass' },
        level: 50,
        faction: 'shaolin',
        pending: false,
      },
    });
    assert.equal(entryFallback.password, 'fallback-pass');
  } finally {
    db.deleteUser(username);
  }
});

test('BotPanel và BotReport đều gắn click tên nhân vật mở BotCredentialModal', () => {
  const panelSrc = fs.readFileSync('tools/bots/ui/BotPanel.ts', 'utf8');
  const reportSrc = fs.readFileSync('tools/bots/ui/BotReport.ts', 'utf8');
  const modalSrc = fs.readFileSync('tools/bots/ui/BotCredentialModal.ts', 'utf8');

  assert.match(panelSrc, /new BotCredentialModal\(root\)/);
  assert.match(panelSrc, /class="bp-char-link" data-cred-user="/);
  assert.match(panelSrc, /this\.credentialModal\.open\(/);

  assert.match(reportSrc, /class="bp-char-link" data-cred-user="/);
  assert.match(reportSrc, /this\.source\.onOpenCredential\?\.\(/);

  assert.match(modalSrc, /id="bc-username"/);
  assert.match(modalSrc, /id="bc-password"/);
  assert.match(modalSrc, /e\.key === 'Escape'/);
});
