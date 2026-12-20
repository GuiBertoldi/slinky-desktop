'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { fromEvent, fromInput } = require('../src/lib/activity');

test('estado segue os hooks e o que voce digita', () => {
  assert.strictEqual(fromEvent('UserPromptSubmit', 'idle'), 'working');
  assert.strictEqual(fromEvent('PermissionRequest', 'working'), 'waiting');
  assert.strictEqual(fromInput('1', 'waiting'), 'working');
  assert.strictEqual(fromInput('\x1b', 'working'), 'idle');
  assert.strictEqual(fromInput('\x1b[A', 'working'), 'working'); // seta nao interrompe
  assert.strictEqual(fromEvent('Stop', 'working'), 'idle');
});

const bridges = [['node', process.execPath, [path.join(__dirname, '../src/statusbridge.js')]]];
if (process.platform === 'win32') bridges.push(['PowerShell', 'powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, '../src/statusbridge.ps1')]]);
for (const [name, file, args] of bridges) {
  test('ponte ' + name + ': hook grava o estado e nao escreve nada na saida', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slinky-'));
    const out = execFileSync(file, args, { input: JSON.stringify({ hook_event_name: 'Stop' }), env: { ...process.env, SLINKY_TAB: 't', SLINKY_STATUS_DIR: dir } });
    assert.strictEqual(String(out), '');
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dir, 't.state'), 'utf8')).event, 'Stop');
    assert.deepStrictEqual(fs.readdirSync(dir), ['t.state']);
    fs.rmSync(dir, { recursive: true, force: true });
  });
}
