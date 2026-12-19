'use strict';
process.env.SLINKY_TEST_EXE = process.env.SLINKY_TEST_EXE || 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'; // no Linux: SLINKY_TEST_EXE=/bin/bash
process.env.SLINKY_TEST_CONFIRM = '1';
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const ud = path.join(os.tmpdir(), 'slinky-desktop-close'); fs.rmSync(ud, { recursive: true, force: true }); app.setPath('userData', ud);
require('../src/main.js');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SHOT = process.env.SHOT_DIR || os.tmpdir();
app.whenReady().then(async () => {
  const out = {};
  try {
    await wait(2500);
    const w = BrowserWindow.getAllWindows()[0];
    w.setBounds({ x: 0, y: 0, width: 1300, height: 800 });
    const run = (js) => w.webContents.executeJavaScript(js);
    await run('document.getElementById("btn-new").click()'); await wait(3000);
    await run('document.getElementById("btn-new").click()'); await wait(3000);
    // janela sem sessoes fecharia direto; com sessoes, abre o modal
    w.close(); await wait(800);
    out.modalOpen = await run('!document.getElementById("confirm").hidden');
    out.title = await run('document.getElementById("cf-title").textContent');
    out.listed = await run('document.querySelectorAll("#cf-list li").length');
    out.focusOnCancel = await run('document.activeElement.id');
    out.windowStillOpen = !w.isDestroyed();
    fs.writeFileSync(path.join(SHOT, 'v5-close-modal.png'), (await w.webContents.capturePage()).toPNG());
    // Esc cancela
    await run('document.getElementById("confirm").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))'); await wait(400);
    out.afterCancel = { modalHidden: await run('document.getElementById("confirm").hidden'), windowOpen: !w.isDestroyed(), sessions: await run('document.querySelectorAll("#s-sessions .s-item").length') };
    // fecha de novo e confirma
    w.close(); await wait(600);
    out.asksAgain = await run('!document.getElementById("confirm").hidden');
    console.log('CLOSE=' + JSON.stringify(out));
    await run('document.getElementById("cf-ok").click()'); await wait(1500);
    out.windowClosed = w.isDestroyed();
  } catch (e) { out.error = String(e && e.stack || e); }
  console.log('CLOSE_END=' + JSON.stringify(out));
  app.exit(0);
});
