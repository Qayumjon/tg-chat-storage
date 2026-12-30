import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import {
  normalizeInlineButtons,
  normalizeTelegramMessage,
  normalizeTextEntities,
  parseTelegramTimestamp,
  readChatHeaderFromStream,
  streamMessageBatches,
} from './telegram-export.parser';
import { isSafeExternalUrl, sanitizeExportRelPath } from '../common/security';

test('normalizeTextEntities prefers text_entities and falls back to mixed text array', () => {
  const fromEntities = normalizeTextEntities(
    [
      { type: 'bold', text: 'Salom' },
      { type: 'plain', text: ' ' },
      { type: 'text_link', text: 'sayt', href: 'https://example.com' },
    ],
    ['ignored'],
  );
  assert.deepEqual(fromEntities, [
    { type: 'bold', text: 'Salom' },
    { type: 'plain', text: ' ' },
    { type: 'text_link', text: 'sayt', href: 'https://example.com' },
  ]);

  const fromMixedText = normalizeTextEntities(undefined, [
    { type: 'bot_command', text: '/start' },
    ' xush kelibsiz',
  ]);
  assert.deepEqual(fromMixedText, [
    { type: 'bot_command', text: '/start' },
    { type: 'plain', text: ' xush kelibsiz' },
  ]);
});

test('parseTelegramTimestamp uses date_unixtime as UTC exact timestamp', () => {
  const d = parseTelegramTimestamp('1711457178', '2024-03-26T17:46:18');
  assert.equal(d.toISOString(), '2024-03-26T12:46:18.000Z');
});

test('sanitizeExportRelPath blocks traversal and preserves Cyrillic/space filenames', () => {
  assert.equal(sanitizeExportRelPath('../secret.txt'), null);
  assert.equal(sanitizeExportRelPath('photos/../../etc/passwd'), null);
  assert.equal(sanitizeExportRelPath('/abs/path.jpg'), null);
  assert.equal(sanitizeExportRelPath('C:\\Windows\\system32\\cmd.exe'), null);
  assert.equal(
    sanitizeExportRelPath('video_files/Ренеиминг TON Wallet_v.2.mp4'),
    'video_files/Ренеиминг TON Wallet_v.2.mp4',
  );
  assert.equal(
    sanitizeExportRelPath('video_files/wallet_earn_uz (1).mp4'),
    'video_files/wallet_earn_uz (1).mp4',
  );
});

test('isSafeExternalUrl allows only http, https, tg', () => {
  assert.equal(isSafeExternalUrl('https://t.me/wallet'), true);
  assert.equal(isSafeExternalUrl('http://example.com'), true);
  assert.equal(isSafeExternalUrl('tg://resolve?domain=wallet'), true);
  assert.equal(isSafeExternalUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalUrl('data:text/html,<script>'), false);
});

test('normalizeTelegramMessage handles real bot_chat photo + inline_bot_buttons shape', () => {
  const msg = normalizeTelegramMessage({
    id: 189175,
    type: 'message',
    date: '2024-03-26T17:46:18',
    date_unixtime: '1711457178',
    from: 'Test Bot',
    from_id: 'user123456',
    photo: 'photos/photo_1@26-03-2024_17-46-18.jpg',
    photo_file_size: 231563,
    width: 2000,
    height: 2000,
    text: [{ type: 'bold', text: 'Header' }, ' body'],
    text_entities: [
      { type: 'bold', text: 'Header' },
      { type: 'plain', text: ' body' },
    ],
    inline_bot_buttons: [[{ type: 'url', text: 'Open', data: 'https://example.com/open' }]],
  });

  assert.ok(msg);
  assert.equal(msg.telegramMsgId, 189175n);
  assert.equal(msg.telegramSenderId, 'user123456');
  assert.equal(msg.plainText, 'Header body');
  assert.equal(msg.attachments.length, 1);
  assert.equal(msg.attachments[0].mediaType, 'photo');
  assert.equal(msg.attachments[0].width, 2000);
  assert.equal(msg.attachments[0].height, 2000);
  assert.equal(msg.attachments[0].isMissing, false);
  assert.equal(msg.inlineButtons?.[0]?.[0]?.data, 'https://example.com/open');
});

test('normalizeTelegramMessage marks File not included attachments as missing', () => {
  const msg = normalizeTelegramMessage({
    id: 10,
    type: 'message',
    date_unixtime: '1711457178',
    photo: '(File not included. Change data exporting settings to download.)',
    photo_file_size: 99999,
    text: '',
  });
  assert.ok(msg);
  assert.equal(msg.attachments[0].isMissing, true);
  assert.equal(msg.attachments[0].exportPath, null);
});

test('normalizeInlineButtons filters invalid rows cleanly', () => {
  assert.equal(normalizeInlineButtons([]), null);
  assert.deepEqual(
    normalizeInlineButtons([[{ type: 'url', text: 'Go', data: 'https://example.com' }]]),
    [[{ type: 'url', text: 'Go', data: 'https://example.com' }]],
  );
});

test('readChatHeaderFromStream & streamMessageBatches work with bot_chat export JSON', async () => {
  const sample = JSON.stringify({
    name: 'Sample Bot',
    type: 'bot_chat',
    id: 99887766,
    messages: [
      { id: 1, type: 'message', date_unixtime: '1700000001', from: 'A', from_id: 'user1', text: 'hi' },
      { id: 2, type: 'message', date_unixtime: '1700000002', from: 'B', from_id: 'user2', text: 'salom' },
      { id: 3, type: 'service', action: 'pin_message', date_unixtime: '1700000003', actor: 'A', actor_id: 'user1', text: '' },
    ],
  });

  const header = await readChatHeaderFromStream(Readable.from([sample]));
  assert.equal(header.telegramChatId, 99887766n);
  assert.equal(header.type, 'bot_chat');
  assert.equal(header.title, 'Sample Bot');

  const batches: number[] = [];
  const { totalParsed } = await streamMessageBatches(Readable.from([sample]), 2, async (b) => {
    batches.push(b.length);
  });
  assert.equal(totalParsed, 3);
  assert.deepEqual(batches, [2, 1]);
});
