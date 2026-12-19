'use strict';
// Confere que um claude.cmd (instalacao via npm), numa pasta com espaco, abre pelo terminal embutido com os argumentos certos.
const { app } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const pty = require('@lydell/node-pty');
const { spawnSpec } = require('../src/lib/claude-path');
app.whenReady().then(() => {
  const dir = path.join(os.tmpdir(), 'pasta com espaco'); fs.mkdirSync(dir, { recursive: true });
  const cmd = path.join(dir, 'claude.cmd');
  fs.writeFileSync(cmd, '@echo off\r\necho ARG1=%1\r\necho ARG2=%2\r\necho ARG3=%3\r\n');
  const settings = path.join(dir, 'minhas config.json');
  const spec = spawnSpec({ path: cmd, kind: 'cmd' }, ['--settings', settings, '--session-id', 'abc'], {});
  const p = pty.spawn(spec.file, spec.args, { name: 'xterm-256color', cols: 120, rows: 30, cwd: os.homedir(), env: process.env });
  let out = '';
  p.onData((d) => (out += d));
  p.onExit(() => {
    const clean = out.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\x1b\][^\x07]*\x07/g, '');
    console.log('CMDSPAWN=' + JSON.stringify({ arg1: /ARG1="?--settings/.test(clean), arg2: clean.includes('ARG2="' + settings + '"'), arg3: /ARG3="?--session-id/.test(clean) }));
    app.exit(0);
  });
  setTimeout(() => { console.log('CMDSPAWN=timeout ' + JSON.stringify(out.slice(0, 200))); app.exit(1); }, 15000);
});
