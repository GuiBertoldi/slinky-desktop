'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path').win32; // os casos de Windows usam caminhos de Windows em qualquer sistema
const posix = require('path').posix;
const { findClaude, spawnSpec, bridgeCommand, whichNode } = require('../src/lib/claude-path');

const fakeFs = (files) => (p) => files.includes(p);
const W = { platform: 'win32', home: 'C:\\Users\\Ana', env: {} };

test('prefere o caminho escolhido pelo usuario', () => {
  const r = findClaude({ ...W, configured: 'D:\\tools\\claude.exe', exists: fakeFs(['D:\\tools\\claude.exe', path.join('C:\\Users\\Ana', '.local', 'bin', 'claude.exe')]) });
  assert.deepStrictEqual(r, { path: 'D:\\tools\\claude.exe', kind: 'bin' });
});

test('ignora caminho escolhido que nao existe mais e cai para os outros', () => {
  const known = path.join('C:\\Users\\Ana', '.local', 'bin', 'claude.exe');
  assert.strictEqual(findClaude({ ...W, configured: 'D:\\sumiu\\claude.exe', exists: fakeFs([known]) }).path, known);
});

test('acha no PATH, inclusive instalacao via npm (.cmd)', () => {
  const env = { PATH: 'C:\\Windows;C:\\Users\\Ana\\AppData\\Roaming\\npm' };
  const cmd = path.join('C:\\Users\\Ana\\AppData\\Roaming\\npm', 'claude.cmd');
  assert.deepStrictEqual(findClaude({ platform: 'win32', home: 'C:\\Users\\Ana', env, exists: fakeFs([cmd]) }), { path: cmd, kind: 'cmd' });
});

test('acha nos locais conhecidos quando o PATH nao tem', () => {
  const env = { APPDATA: 'C:\\Users\\Ana\\AppData\\Roaming' };
  const cmd = path.join(env.APPDATA, 'npm', 'claude.cmd');
  assert.strictEqual(findClaude({ platform: 'win32', home: 'C:\\Users\\Ana', env, exists: fakeFs([cmd]) }).path, cmd);
});

test('nao instalado: retorna null', () => {
  assert.strictEqual(findClaude({ ...W, exists: () => false }), null);
});

test('linux procura "claude" sem extensao no PATH e nos locais conhecidos', () => {
  const r = findClaude({ platform: 'linux', home: '/home/ana', env: { PATH: '/usr/bin:/home/ana/bin' }, exists: fakeFs([posix.join('/home/ana/bin', 'claude')]) });
  assert.deepStrictEqual(r, { path: '/home/ana/bin/claude', kind: 'bin' });
  const known = findClaude({ platform: 'linux', home: '/home/ana', env: { PATH: '/usr/bin' }, exists: fakeFs(['/home/ana/.local/bin/claude']) });
  assert.strictEqual(known.path, '/home/ana/.local/bin/claude');
  assert.strictEqual(findClaude({ platform: 'linux', home: '/home/ana', env: { PATH: '' }, exists: () => false }), null);
});

test('spawnSpec: .exe vai direto; .cmd passa pelo cmd.exe com a linha pronta', () => {
  const exe = spawnSpec({ path: 'C:\\a\\claude.exe', kind: 'bin' }, ['--x', 'y z'], { platform: 'win32', env: {} });
  assert.deepStrictEqual(exe, { file: 'C:\\a\\claude.exe', args: ['--x', 'y z'] });
  const cmd = spawnSpec({ path: 'C:\\Users\\A B\\npm\\claude.cmd', kind: 'cmd' }, ['--settings', 'C:\\x y\\s.json'], { platform: 'win32', env: { ComSpec: 'C:\\Windows\\System32\\cmd.exe' } });
  assert.strictEqual(cmd.file, 'C:\\Windows\\System32\\cmd.exe');
  assert.strictEqual(cmd.args, '/d /s /c ""C:\\Users\\A B\\npm\\claude.cmd" "--settings" "C:\\x y\\s.json""');
});

test('barra de status: node se existir, PowerShell se nao, nada fora do Windows sem node', () => {
  const opts = { nodeBridge: 'C:\\u\\b.js', psBridge: 'C:\\u\\b.ps1' };
  const withNode = bridgeCommand({ ...opts, platform: 'win32', env: { PATH: 'C:\\node' }, exists: fakeFs([path.join('C:\\node', 'node.exe')]) });
  assert.strictEqual(withNode.kind, 'node');
  const noNode = bridgeCommand({ ...opts, platform: 'win32', env: { PATH: 'C:\\x' }, exists: () => false });
  assert.strictEqual(noNode.kind, 'powershell');
  assert.match(noNode.command, /-File "C:\\u\\b\.ps1"/);
  assert.strictEqual(bridgeCommand({ ...opts, platform: 'linux', env: { PATH: '/x' }, exists: () => false }).kind, 'none');
  const el = bridgeCommand({ ...opts, execPath: '/opt/Slinky Desktop/slinky', platform: 'linux', env: { PATH: '/x' }, exists: () => false });
  assert.strictEqual(el.kind, 'electron');
  assert.strictEqual(el.command, 'ELECTRON_RUN_AS_NODE=1 "/opt/Slinky Desktop/slinky" "C:\\u\\b.js"');
  assert.strictEqual(bridgeCommand({ ...opts, force: 'powershell', platform: 'win32', env: {}, exists: () => true }).kind, 'powershell');
  assert.strictEqual(whichNode({ platform: 'win32', env: { PATH: '' }, exists: () => true }), null);
});
