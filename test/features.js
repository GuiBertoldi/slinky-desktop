'use strict';
process.env.SLINKY_TEST_EXE = process.env.SLINKY_TEST_EXE || 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'; // no Linux: SLINKY_TEST_EXE=/bin/bash
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const ud = path.join(os.tmpdir(), 'slinky-desktop-features');
fs.rmSync(ud, { recursive: true, force: true });
app.setPath('userData', ud);
require('../src/main.js');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SHOT = process.env.SHOT_DIR || os.tmpdir();
app.whenReady().then(async () => {
  const out = {};
  try {
    await wait(2500);
    const w = BrowserWindow.getAllWindows()[0];
    w.setBounds({ x: 0, y: 0, width: 1400, height: 860 });
    const run = (js) => w.webContents.executeJavaScript(js);
    const shot = async (n) => fs.writeFileSync(path.join(SHOT, n), (await w.webContents.capturePage()).toPNG());
    const term = () => run('document.querySelector(".term.active .xterm-rows").textContent.replace(/\\s+/g, " ")');
    out.pathInputGone = await run('!document.getElementById("path-input")');
    out.pickButton = await run('document.getElementById("btn-pick").textContent');
    await shot('v4-home-light.png');

    // a barra de mensagem inicia uma sessao avulsa e envia o texto
    await run('(() => { const b = document.getElementById("prompt-input"); b.value = "echo OLA-MUNDO-123"; })()');
    await run('document.getElementById("open-form").requestSubmit()');
    await wait(5500);
    out.cwd = await run('document.getElementById("m-cwd").textContent');
    out.title = await run('document.getElementById("tb-title").textContent');
    out.promptDelivered = (await term()).includes('OLA-MUNDO-123');

    // botao Nova sessao: outra avulsa
    await run('document.getElementById("btn-new").click()'); await wait(3500);
    out.sessionsAfterNew = await run('document.querySelectorAll("#s-sessions .s-item").length');
    out.newCwd = await run('document.getElementById("m-cwd").textContent');

    // minimizar e maximizar secoes
    out.ctxInitial = await run('document.querySelector("[data-sec=ctx]").classList.contains("collapsed")');
    await run('document.querySelector("[data-sec=ctx] .fold-btn").click()'); await wait(200);
    out.ctxCollapsed = await run('({cls: document.querySelector("[data-sec=ctx]").classList.contains("collapsed"), bodyHidden: getComputedStyle(document.querySelector("[data-sec=ctx] .p-body")).display, title: document.querySelector("[data-sec=ctx] .fold-btn").title})');
    await run('document.querySelector("[data-sec=tok] .fold-btn").click()');
    await shot('v4-fold-light.png');
    await run('document.querySelector("[data-sec=ctx] .fold-btn").click()'); await wait(200);
    out.ctxRestored = await run('!document.querySelector("[data-sec=ctx]").classList.contains("collapsed")');

    // checkbox de skill: marcar executa o comando, desmarcar pede para parar
    await run('document.querySelector("#sk-list .sk input").scrollIntoView()');
    const name = await run('document.querySelector("#sk-list .sk .n").textContent');
    out.skillName = name;
    await run('document.querySelector("#sk-list .sk input").click()'); await wait(2500);
    out.checkedRunsCommand = (await term()).includes('/' + name);
    out.countAfterCheck = await run('document.getElementById("sk-count").hidden ? 0 : Number(document.getElementById("sk-count").textContent)');
    out.chipShown = await run('[...document.querySelectorAll("#sk-used .chip-skill")].map(e => e.textContent)');
    await shot('v4-skills-light.png');
    await run('document.querySelector("#sk-list .sk input").click()'); await wait(2500);
    out.uncheckedSendsStop = (await term()).includes('Deixe de usar a skill');
    out.countAfterUncheck = await run('document.getElementById("sk-count").hidden ? 0 : Number(document.getElementById("sk-count").textContent)');

    await run('document.documentElement.dataset.theme = "dark"'); await wait(300);
    await shot('v4-workspace-dark.png');
    await run('document.getElementById("btn-open").click()'); await wait(300);
    await shot('v4-home-dark.png');
  } catch (e) { out.error = String(e && e.stack || e); }
  console.log('FEATURES=' + JSON.stringify(out));
  app.exit(0);
});
