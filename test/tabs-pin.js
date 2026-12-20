'use strict';
// Abas, botao de fixar, aviso de atualizacao e cores do terminal (powershell no lugar do claude).
process.env.SLINKY_TEST_EXE = process.env.SLINKY_TEST_EXE || 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'; // no Linux: SLINKY_TEST_EXE=/bin/bash
process.env.NO_COLOR = '1'; // simula o app aberto de dentro de uma sessao do Claude
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const ud = path.join(os.tmpdir(), 'slinky-desktop-tabs'); fs.rmSync(ud, { recursive: true, force: true }); app.setPath('userData', ud);
require('../src/main.js');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SHOT = process.env.SHOT_DIR || os.tmpdir();
app.whenReady().then(async () => {
  const out = {};
  try {
    await wait(2500);
    const w = BrowserWindow.getAllWindows()[0]; w.setBounds({ x: 0, y: 0, width: 1400, height: 860 });
    const run = (js) => w.webContents.executeJavaScript(js);
    const shot = async (n) => fs.writeFileSync(path.join(SHOT, n), (await w.webContents.capturePage()).toPNG());
    await run('document.getElementById("btn-new").click()'); await wait(3000);
    await run('document.getElementById("btn-tab-new").click()'); await wait(3500);
    out.tabs = await run('[...document.querySelectorAll(".tab .n")].map(e => e.textContent)');
    await run('desk.write(active, "Write-Host \\"env[$env:NO_COLOR][$env:COLORTERM]\\"; Write-Host VERDE -ForegroundColor Green\\r")'); await wait(2000);
    out.env = await run('document.querySelector(".term.active .xterm-rows").textContent.replace(/\\s+/g, " ").slice(-300)');
    await run('document.querySelector(".tab").click()'); await wait(300);
    out.firstActive = await run('document.querySelector(".tab").classList.contains("active")');
    await run('document.querySelector("#s-sessions button.pin").click()'); await wait(1200);
    out.pinned = await run('({ projects: document.querySelectorAll("#s-projects .s-item").length, on: document.querySelectorAll("#s-sessions button.pin.on").length })');
    await run('renderUpdate({ status: "available", version: "9.9.9" })');
    out.update = await run('document.getElementById("btn-update").textContent');
    await shot('v7-tabs-dark.png');
    await run('document.querySelector("#s-sessions button.pin").click()'); await wait(1200);
    out.unpinned = await run('document.querySelectorAll("#s-projects .s-item").length');
    await run('document.querySelector(".tab .x").click()'); await wait(500);
    out.tabsAfterClose = await run('document.querySelectorAll(".tab").length');
  } catch (e) { out.error = String(e && e.stack || e); }
  console.log('TABS=' + JSON.stringify(out));
  app.exit(0);
});
