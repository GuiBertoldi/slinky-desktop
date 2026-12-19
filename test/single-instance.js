'use strict';
const { spawn } = require('child_process');
const path = require('path'), os = require('os'), fs = require('fs');
const electron = path.join(__dirname, '..', 'node_modules', '.bin', 'electron.cmd');
const ud = path.join(os.tmpdir(), 'slinky-desktop-single'); fs.rmSync(ud, { recursive: true, force: true });
const env = { ...process.env, DESK_TEST_UD: ud };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const out = {};
  let aLog = '';
  const a = spawn(electron, [path.join(__dirname, 'single-main.js')], { env, shell: true });
  a.stdout.on('data', (d) => (aLog += d));
  await wait(6000);
  const b = spawn(electron, [path.join(__dirname, 'single-main.js')], { env, shell: true });
  const t0 = Date.now();
  out.secondExitCode = await new Promise((r) => { b.on('exit', (c) => r(c)); setTimeout(() => r('ainda aberta'), 15000); });
  out.secondExitedInMs = Date.now() - t0;
  await wait(1000);
  out.firstSawSecond = aLog.includes('SECOND_INSTANCE_SEEN');
  // fecha a primeira pela arvore dela (so o que este teste abriu)
  spawn('taskkill', ['/PID', String(a.pid), '/T', '/F'], { stdio: 'ignore' });
  if (out.secondExitCode === 'ainda aberta') spawn('taskkill', ['/PID', String(b.pid), '/T', '/F'], { stdio: 'ignore' });
  console.log('SINGLE=' + JSON.stringify(out));
})();
