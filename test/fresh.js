'use strict';
// Modo "primeiro uso": app com dados zerados e Claude Code deslogado (pasta de configuracao vazia).
// Usa o Claude real, mas so mostra a tela de login: nao envia mensagem e nao gasta o plano.
const os = require('os'), path = require('path'), fs = require('fs');
process.env.SLINKY_FRESH = '1';
process.env.SLINKY_FRESH_DIR = path.join(os.tmpdir(), 'slinky-desktop-fresh-test');
const { app, BrowserWindow } = require('electron');
require('../src/main.js');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
app.whenReady().then(async () => {
  const out = {};
  try {
    await wait(2500);
    const w = BrowserWindow.getAllWindows()[0]; w.setBounds({ x: 0, y: 0, width: 1300, height: 800 });
    const run = (js) => w.webContents.executeJavaScript(js);
    out.tiles = await run('document.querySelectorAll("#tiles .tile").length');
    out.alertClaude = await run('!document.getElementById("alert-claude").hidden');
    out.configDir = process.env.CLAUDE_CONFIG_DIR;
    await run('document.getElementById("btn-new").click()'); await wait(9000);
    const text = await run('(() => { const b = tabs.get(active).term.buffer.active; let s = ""; for (let i = 0; i < b.length; i++) s += (b.getLine(i)?.translateToString(true) || "") + "\\n"; return s; })()');
    out.screen = text.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 12);
    out.askedLogin = /log ?in|sign ?in|Select login method|Welcome|Claude account|Anthropic/i.test(text);
    out.noCredentialsFile = !fs.existsSync(path.join(process.env.CLAUDE_CONFIG_DIR, '.credentials.json'));
    fs.writeFileSync(path.join(process.env.SHOT_DIR || os.tmpdir(), 'v7-fresh.png'), (await w.webContents.capturePage()).toPNG());
  } catch (e) { out.error = String(e); }
  console.log('FRESH=' + JSON.stringify(out));
  app.exit(0);
});
