'use strict';
// Abre janelas de verdade (powershell no lugar do claude), move uma sessao entre elas e tira capturas.
process.env.SLINKY_TEST_EXE = process.env.SLINKY_TEST_EXE || 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'; // no Linux: SLINKY_TEST_EXE=/bin/bash
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const ud = path.join(os.tmpdir(), 'slinky-desktop-multi');
fs.rmSync(ud, { recursive: true, force: true });
app.setPath('userData', ud);
require('../src/main.js');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SHOT = process.env.SHOT_DIR || os.tmpdir();
app.whenReady().then(async () => {
  const out = {};
  const run = (w, js) => w.webContents.executeJavaScript(js);
  const shot = async (w, n) => fs.writeFileSync(path.join(SHOT, n), (await w.webContents.capturePage()).toPNG());
  const menuClick = async (w, label) => run(w, `(() => { const b = [...document.querySelectorAll("#ctxmenu button")].find(x => x.textContent.trim() === ${JSON.stringify(label)}); if (!b) return false; b.click(); return true; })()`);
  try {
    await wait(2500);
    const [w1] = BrowserWindow.getAllWindows();
    w1.setBounds({ x: 0, y: 0, width: 1400, height: 860 });
    const setTheme = async (w, t) => { await run(w, `(async () => { document.documentElement.dataset.theme = "${t}"; })()`); await wait(250); };
    await setTheme(w1, 'dark');
    out.w1Home = await run(w1, '({tiles: document.querySelectorAll("#tiles .tile").length, side: document.querySelectorAll("#s-projects .s-item").length, greet: document.querySelector(".greet").textContent})');
    await shot(w1, 'v3-home-dark.png');

    await run(w1, 'document.getElementById("btn-new").click()');
    await wait(4500);
    out.w1Sessions = await run(w1, 'document.querySelectorAll("#s-sessions .s-item").length');
    out.title = await run(w1, 'document.getElementById("tb-title").textContent');
    await shot(w1, 'v3-workspace-dark.png');

    // botao direito na sessao -> menu
    await run(w1, 'document.querySelector("#s-sessions .s-item").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 90, clientY: 130 }))');
    await wait(500);
    out.menuItems = await run(w1, '[...document.querySelectorAll("#ctxmenu button")].map(b => b.textContent.trim())');
    await shot(w1, 'v3-menu-dark.png');

    // escreve algo na sessao antes de mover, para conferir que o historico acompanha
    await run(w1, 'desk.write(active, "echo MARCA_HISTORICO\\r")');
    await wait(1200);
    await menuClick(w1, 'Abrir em nova janela');
    await wait(5000);
    const wins = BrowserWindow.getAllWindows();
    out.windowCount = wins.length;
    const w2 = wins.find((w) => w !== w1);
    w2.setBounds({ x: 60, y: 60, width: 1300, height: 800 });
    out.w1AfterMove = await run(w1, '({sessions: document.querySelectorAll("#s-sessions .s-item").length, homeShown: !document.getElementById("home").hidden})');
    out.w2Sessions = await run(w2, 'document.querySelectorAll("#s-sessions .s-item").length');
    out.w2HasHistory = await run(w2, 'document.querySelector(".term.active .xterm-rows").textContent.includes("MARCA_HISTORICO")');
    out.w2Label = await run(w2, 'document.getElementById("win-label").textContent');

    // a sessao continua viva na janela nova: digita e confere a resposta
    await run(w2, 'window.desk.write([...document.querySelectorAll(".term")].length ? "' + '" : "", "")');
    const tabId = await run(w2, 'new URLSearchParams(location.search).get("attach")');
    await run(w2, `window.desk.write(${JSON.stringify(tabId)}, "echo MOVIDO-OK\\r")`);
    await wait(2500);
    out.w2Live = await run(w2, 'document.querySelector(".term.active .xterm-rows").textContent.includes("MOVIDO-OK")');
    await shot(w2, 'v3-window2-dark.png');

    // mover de volta para a janela 1
    await run(w2, 'document.querySelector("#s-sessions .s-item").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 90, clientY: 130 }))');
    await wait(500);
    out.w2MenuItems = await run(w2, '[...document.querySelectorAll("#ctxmenu button")].map(b => b.textContent.trim())');
    const back = await menuClick(w2, 'Janela 1');
    await wait(2500);
    out.movedBack = { clicked: back, w1Sessions: await run(w1, 'document.querySelectorAll("#s-sessions .s-item").length'), w2Sessions: await run(w2, 'document.querySelectorAll("#s-sessions .s-item").length'), historyKept: await run(w1, 'document.querySelector(".term.active .xterm-rows").textContent.includes("MOVIDO-OK")') };

    // nova janela vazia e tema claro
    await setTheme(w1, 'light');
    await wait(300);
    await shot(w1, 'v3-workspace-light.png');
    await run(w1, 'document.getElementById("btn-new").click()'); await wait(400);
    await shot(w1, 'v3-home-light.png');
  } catch (e) { out.error = String(e && e.stack || e); }
  console.log('MULTI=' + JSON.stringify(out));
  app.exit(0);
});
