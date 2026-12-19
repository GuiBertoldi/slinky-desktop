'use strict';
// Mostra as 16 cores ANSI e estilos no terminal e tira capturas nos dois temas.
process.env.SLINKY_TEST_EXE = process.env.SLINKY_TEST_EXE || 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'; // no Linux: SLINKY_TEST_EXE=/bin/bash
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const ud = path.join(os.tmpdir(), 'slinky-desktop-look'); fs.rmSync(ud, { recursive: true, force: true }); app.setPath('userData', ud);
require('../src/main.js');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SHOT = process.env.SHOT_DIR || os.tmpdir();
app.whenReady().then(async () => {
  const out = {};
  try {
    await wait(2500);
    const w = BrowserWindow.getAllWindows()[0]; w.setBounds({ x: 0, y: 0, width: 1300, height: 800 });
    const run = (js) => w.webContents.executeJavaScript(js);
    const shot = async (n) => fs.writeFileSync(path.join(SHOT, n), (await w.webContents.capturePage()).toPNG());
    await run('document.getElementById("btn-new").click()'); await wait(3500);
    const demo = "''; 0..7 | % { Write-Host ('  {0}  ' -f $_) -NoNewline -BackgroundColor ([ConsoleColor]$_) }; Write-Host ''; 8..15 | % { Write-Host ('  {0}  ' -f $_) -NoNewline -BackgroundColor ([ConsoleColor]$_) }; Write-Host ''; Write-Host 'ok: tudo certo' -ForegroundColor Green; Write-Host 'aviso: confira isto' -ForegroundColor Yellow; Write-Host 'erro: algo falhou' -ForegroundColor Red; Write-Host 'info: dica de uso' -ForegroundColor Cyan; Write-Host 'secundario' -ForegroundColor DarkGray; 'texto normal, agil e legivel'";
    await run(`desk.write(active, ${JSON.stringify(demo)}); setTimeout(() => desk.write(active, '\\r'), 200)`);
    await wait(2500);
    await run('document.documentElement.dataset.theme = "dark"; (() => { const t = tabs.get(active); t.term.options.theme = DARK; })()'); await wait(400);
    await shot('v6-term-dark.png');
    await run('document.documentElement.dataset.theme = "light"; (() => { const t = tabs.get(active); t.term.options.theme = LIGHT; })()'); await wait(400);
    await shot('v6-term-light.png');
  } catch (e) { out.error = String(e); }
  console.log('LOOK=' + JSON.stringify(out));
  app.exit(0);
});
