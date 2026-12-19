'use strict';
// App EMPACOTADO + claude REAL parado (sem enviar mensagem, sem gastar o plano):
// abre uma pasta, confere o painel, move a sessao para uma nova janela e confere o terminal la.
const { spawn } = require('child_process');
const path = require('path'), fs = require('fs');
const exe = process.env.DESK_EXE || path.join(__dirname, '..', 'dist', 'win-unpacked', 'Slinky Desktop.exe');
const shotDir = process.env.SHOT_DIR || require('os').tmpdir();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect(target) {
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
  const send = (method, params) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  return {
    run: (expr) => send('Runtime.evaluate', { expression: expr, returnByValue: true }).then((d) => d.result.result.value),
    shot: async (name) => { const d = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(shotDir, name), Buffer.from(d.result.data, 'base64')); },
    close: () => ws.close(),
  };
}
const pages = async () => (await (await fetch('http://127.0.0.1:9333/json')).json()).filter((t) => t.type === 'page');

(async () => {
  const child = spawn(exe, ['--remote-debugging-port=9333', '--user-data-dir=' + require('path').join(require('os').tmpdir(), 'slinky-desktop-packaged-test')], { stdio: 'ignore', detached: process.platform !== 'win32' });
  const out = { pid: child.pid };
  try {
    let list = [];
    for (let i = 0; i < 30 && !list.length; i++) { try { list = await pages(); } catch { /* ainda subindo */ } await wait(500); }
    const p1 = await connect(list[0]);
    await wait(1500);
    out.tiles = await p1.run('document.querySelectorAll("#tiles .tile").length');
    await p1.run('document.getElementById("btn-new").click()'); // Nova sessao = sessao avulsa
    await wait(15000);
    out.model = await p1.run('document.getElementById("m-model").textContent');
    out.plan = await p1.run('document.getElementById("m-p5").textContent + " | " + document.getElementById("m-p7").textContent');
    out.chips = await p1.run('document.getElementById("chip-model").textContent + " / advisor " + document.getElementById("chip-advisor").textContent + " / ctx " + document.getElementById("chip-ctx-txt").textContent');
    out.skills = await p1.run('document.querySelectorAll("#sk-list .sk").length');
    await p1.shot('real-win1.png');
    // botao /usage (comando local, nao gasta o plano): confere que o Enter chega separado e o Claude executa
    await p1.run('document.querySelector("[data-cmd=\\"/usage\\"]").click()');
    await wait(4000);
    out.usageScreen = await p1.run('document.querySelector(".term.active .xterm-rows").textContent.replace(/\\s+/g," ").slice(0,260)');
    await p1.shot('real-usage.png');
    await p1.run('window.desk.write(document.querySelector("#s-sessions .s-item") ? 0 : 0, "")');

    // move a sessao viva para uma nova janela
    await p1.run('document.querySelector("#s-sessions .s-item").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 90, clientY: 130 }))');
    await wait(500);
    await p1.run('[...document.querySelectorAll("#ctxmenu button")].find(b => b.textContent.trim() === "Abrir em nova janela").click()');
    await wait(7000);
    const all = await pages();
    out.pageCount = all.length;
    const second = all.find((t) => t.id !== list[0].id);
    const p2 = await connect(second);
    out.w2Terminal = (await p2.run('document.querySelector(".term.active .xterm-rows").textContent.replace(/\\s+/g," ").slice(0,200)')) || '(vazio)';
    out.w2Model = await p2.run('document.getElementById("chip-model").textContent');
    out.w1Sessions = await p1.run('document.querySelectorAll("#s-sessions .s-item").length');
    await p2.shot('real-win2.png');
    p2.close(); p1.close();
  } catch (e) { out.error = String(e.stack || e); }
  // encerra so este app (e o que ele abriu), por PID
  if (process.platform === 'win32') spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else { try { process.kill(-child.pid, 'SIGKILL'); } catch { try { process.kill(child.pid, 'SIGKILL'); } catch { /* ja saiu */ } } }
  console.log('PACKAGED=' + JSON.stringify(out));
})();
