'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('events');
const { createUpdater } = require('../src/lib/updater');
const { sessionEnv } = require('../src/lib/claude-path');

function fake() {
  const au = new EventEmitter();
  au.calls = [];
  au.checkForUpdates = async () => au.calls.push('check');
  au.downloadUpdate = async () => au.calls.push('download');
  au.quitAndInstall = () => au.calls.push('install');
  const seen = [];
  const up = createUpdater({ engine: () => au, notify: (s) => seen.push(s.status), beforeInstall: () => au.calls.push('before') });
  up.start();
  return { au, up, seen };
}

test('so baixa e instala quando o usuario pede', () => {
  const { au, up, seen } = fake();
  assert.strictEqual(au.autoDownload, false);
  up.install(); up.download(); // nada disponivel ainda
  au.emit('update-available', { version: '9.0.0' });
  assert.deepStrictEqual(au.calls, ['check']);
  up.download();
  au.emit('download-progress', { percent: 41.6 });
  assert.deepStrictEqual(up.state(), { status: 'downloading', version: '9.0.0', percent: 42 });
  au.emit('update-downloaded', { version: '9.0.0' });
  up.install();
  assert.deepStrictEqual(au.calls, ['check', 'download', 'before', 'install']);
  assert.deepStrictEqual(seen, ['available', 'downloading', 'downloading', 'ready']);
});

test('erro na consulta fica em silencio; erro no download aparece e permite repetir', () => {
  const { au, up } = fake();
  au.emit('error', new Error('sem rede'));
  assert.strictEqual(up.state().status, 'idle');
  au.emit('update-available', { version: '9.0.0' });
  up.download();
  au.emit('error', new Error('caiu'));
  assert.strictEqual(up.state().status, 'error');
  up.download();
  assert.strictEqual(up.state().status, 'downloading');
});

test('sessao nova nao herda NO_COLOR nem as variaveis de uma sessao do Claude', () => {
  const env = sessionEnv({ NO_COLOR: '1', CLAUDECODE: '1', CLAUDE_CODE_CHILD_SESSION: '1', CLAUDE_CONFIG_DIR: 'x', CLAUDE_CODE_USE_BEDROCK: '1', PATH: 'p' }, { SLINKY_TAB: 't' });
  assert.deepStrictEqual(env, { CLAUDE_CONFIG_DIR: 'x', CLAUDE_CODE_USE_BEDROCK: '1', PATH: 'p', COLORTERM: 'truecolor', SLINKY_TAB: 't' });
});

test('o nome do modelo mostra a versao', () => {
  const { versionedName } = require('../src/lib/metrics');
  assert.strictEqual(versionedName('claude-sonnet-5-5'), 'Sonnet 5.5');
  assert.strictEqual(versionedName('claude-haiku-4-5-20251001'), 'Haiku 4.5');
  assert.strictEqual(versionedName('claude-opus-5-5[1m]'), 'Opus 5.5 (1M)');
  assert.strictEqual(versionedName('m1'), null);
});
