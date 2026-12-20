'use strict';
const { app, BrowserWindow, ipcMain, dialog, clipboard, nativeTheme, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const pty = require('@lydell/node-pty');
const { TranscriptReader } = require('./lib/transcript');
const { build, PlanTracker } = require('./lib/metrics');
const { discover } = require('./lib/skills');
const { createUpdater } = require('./lib/updater');
const { findClaude, spawnSpec, sessionEnv, bridgeCommand } = require('./lib/claude-path');
const { HOOK_EVENTS, fromEvent, fromInput } = require('./lib/activity');

const HOME = os.homedir();

// Modo "primeiro uso" (SLINKY_FRESH=1): simula quem acabou de baixar o app. Os dados do app comecam
// do zero e o Claude Code usa uma pasta de configuracao vazia (aparece deslogado). A sua conta e a sua
// pasta ~/.claude nao sao tocadas. A cada abertura neste modo tudo e apagado de novo.
const FRESH = process.env.SLINKY_FRESH === '1';
if (FRESH) {
  const root = process.env.SLINKY_FRESH_DIR || path.join(os.tmpdir(), 'slinky-desktop-primeiro-uso');
  fs.rmSync(root, { recursive: true, force: true });
  fs.mkdirSync(path.join(root, 'claude-config'), { recursive: true });
  app.setPath('userData', path.join(root, 'app'));
  process.env.CLAUDE_CONFIG_DIR = path.join(root, 'claude-config');
}
// Mantem a lista de projetos de quem usava o app com o nome antigo (a pasta de dados segue o nome do app).
if (!FRESH && !process.env.SLINKY_TEST_EXE) {
  try {
    const oldCfg = path.join(app.getPath('appData'), 'Claude Desk', 'config.json'), dir = app.getPath('userData');
    if (fs.existsSync(oldCfg) && !fs.existsSync(path.join(dir, 'config.json'))) { fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync(oldCfg, path.join(dir, 'config.json')); }
  } catch { /* sem a copia, o app apenas comeca com a lista vazia */ }
}
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude'); // onde o Claude Code guarda conversas e configuracoes
const TEST_EXE = process.env.SLINKY_TEST_EXE;
const TEST_MODE = !!TEST_EXE; // so para testes automatizados
const SKIP_CONFIRM = TEST_MODE && !process.env.SLINKY_TEST_CONFIRM;
const PROJECTS_DIR = path.join(CLAUDE_DIR, 'projects');
const BUFFER_MAX = 600000; // caracteres de saida guardados por sessao, para reexibir ao mover de janela

const wins = new Map(); // win.id -> { win, label }
const tabs = new Map(); // tabId -> sessao (o processo vive aqui; as janelas so mostram)
let windowCounter = 0;

// ---------- configuracao ----------
const configFile = () => path.join(app.getPath('userData'), 'config.json');
function loadConfig() {
  try { return JSON.parse(fs.readFileSync(configFile(), 'utf8')); }
  catch { return { favorites: [], recents: [], theme: 'auto' }; }
}
function saveConfig(cfg) {
  const clean = { favorites: cfg.favorites || [], recents: cfg.recents || [], theme: cfg.theme || 'auto' };
  const claudePath = cfg.claudePath !== undefined ? cfg.claudePath : loadConfig().claudePath; // so muda pelo seletor proprio
  if (claudePath) clean.claudePath = claudePath;
  fs.mkdirSync(path.dirname(configFile()), { recursive: true });
  fs.writeFileSync(configFile(), JSON.stringify(clean, null, 2));
  return clean;
}
// Onde esta o Claude Code (caminho escolhido, PATH ou locais conhecidos). Resolvido a cada uso.
function resolveClaude() {
  if (TEST_EXE) return { path: TEST_EXE, kind: 'bin' };
  return findClaude({ configured: loadConfig().claudePath });
}
const applyThemeSource = (t) => { nativeTheme.themeSource = t === 'light' || t === 'dark' ? t : 'system'; };

// ---------- custo do dia ----------
const ledgerFile = () => path.join(app.getPath('userData'), 'ledger.json');
const today = () => new Date().toISOString().slice(0, 10);
function readLedger() {
  try { const l = JSON.parse(fs.readFileSync(ledgerFile(), 'utf8')); if (l.day === today()) return l; } catch { /* novo dia */ }
  return { day: today(), sessions: {} };
}
function recordCost(sessionId, cost) {
  if (!sessionId || cost === null) return readLedger();
  const l = readLedger(); l.sessions[sessionId] = cost;
  try { fs.writeFileSync(ledgerFile(), JSON.stringify(l)); } catch { /* ignora */ }
  return l;
}
const dayCost = (l) => Object.values(l.sessions).reduce((a, b) => a + b, 0);

// ---------- ponte da barra de status ----------
const statusDir = () => path.join(app.getPath('userData'), 'status');
function prepareBridge() {
  const dir = app.getPath('userData');
  fs.mkdirSync(statusDir(), { recursive: true });
  // copias fora do asar: o node/PowerShell externos nao leem arquivos de dentro dele
  const nodeBridge = path.join(dir, 'statusbridge.js');
  const psBridge = path.join(dir, 'statusbridge.ps1');
  fs.copyFileSync(path.join(__dirname, 'statusbridge.js'), nodeBridge);
  fs.copyFileSync(path.join(__dirname, 'statusbridge.ps1'), psBridge);
  const settings = path.join(dir, 'claude-settings.json');
  const bridge = bridgeCommand({ nodeBridge, psBridge, execPath: process.execPath });
  // Sem nenhuma das opcoes nao ha barra de status: o painel usa so o historico da conversa.
  const run = { type: 'command', command: bridge.command };
  const cfg = bridge.command ? { statusLine: run, hooks: Object.fromEntries(HOOK_EVENTS.map((ev) => [ev, [{ hooks: [run] }]])) } : {};
  fs.writeFileSync(settings, JSON.stringify(cfg, null, 2));
  return settings;
}
function readAdvisor() {
  try { return JSON.parse(fs.readFileSync(path.join(CLAUDE_DIR, 'settings.json'), 'utf8')).advisorModel || null; } catch { return null; }
}
function findTranscript(sessionId) {
  try {
    for (const d of fs.readdirSync(PROJECTS_DIR)) {
      const f = path.join(PROJECTS_DIR, d, sessionId + '.jsonl');
      if (fs.existsSync(f)) return f;
    }
  } catch { /* ignora */ }
  return null;
}

// ---------- janelas ----------
const winOf = (e) => BrowserWindow.fromWebContents(e.sender);
function sendToWin(winId, ch, ...a) {
  const w = wins.get(winId);
  if (w && !w.win.isDestroyed()) w.win.webContents.send(ch, ...a);
}
function broadcast(ch, ...a) { for (const id of wins.keys()) sendToWin(id, ch, ...a); }

function displayLabel(d, i) {
  return `Tela ${i + 1}${d.id === screen.getPrimaryDisplay().id ? ' (principal)' : ''} — ${d.size.width}×${d.size.height}`;
}
function boundsOnDisplay(d) {
  const a = d.workArea, w = Math.round(a.width * 0.82), h = Math.round(a.height * 0.86);
  return { x: a.x + Math.round((a.width - w) / 2), y: a.y + Math.round((a.height - h) / 2), width: w, height: h };
}

function createWindow({ attachTabId, displayIndex, near } = {}) {
  let bounds = { width: 1400, height: 880 };
  if (typeof displayIndex === 'number') {
    const d = screen.getAllDisplays()[displayIndex];
    if (d) bounds = boundsOnDisplay(d);
  } else if (near && !near.isDestroyed()) {
    const b = near.getBounds();
    bounds = { x: b.x + 36, y: b.y + 36, width: b.width, height: b.height }; // em cascata
  }
  const win = new BrowserWindow({
    ...bounds, minWidth: 980, minHeight: 600, title: 'Slinky Desktop',
    backgroundColor: '#171615', autoHideMenuBar: true,
    ...(process.platform === 'win32' ? { titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#a8a499', height: 44 } } : {}),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.removeMenu();
  const label = `Janela ${++windowCounter}`;
  wins.set(win.id, { win, label });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'), { query: attachTabId ? { attach: attachTabId } : {} });

  // Fechar com sessoes ativas: a confirmacao e um modal do proprio app (nao a caixa do Windows).
  win.on('close', (e) => {
    const entry = wins.get(win.id);
    if (!entry || entry.forceClose || SKIP_CONFIRM) return;
    const mine = [...tabs.values()].filter((t) => t.ownerWinId === win.id);
    if (!mine.length || win.webContents.isLoading()) return;
    e.preventDefault();
    if (entry.asking) return;
    entry.asking = true;
    win.webContents.send('close:confirm', mine.map((t) => t.title));
  });
  win.on('closed', () => {
    for (const t of [...tabs.values()]) if (t.ownerWinId === win.id) closeTab(t.tabId);
    wins.delete(win.id);
    broadcast('windows:changed');
  });
  win.on('focus', () => broadcast('windows:changed'));
  broadcast('windows:changed');
  return win;
}

// ---------- sessoes ----------
function openTab(ownerWinId, { cwd, mode, title, prompt }) {
  const claude = resolveClaude();
  if (!claude) throw new Error('Claude Code nao encontrado. Instale-o ou indique onde ele esta.');
  if (!fs.existsSync(cwd)) throw new Error('Pasta nao existe: ' + cwd);
  const tabId = crypto.randomUUID();
  const sessionId = crypto.randomUUID();
  const settings = prepareBridge();
  const args = ['--settings', settings];
  if (mode === 'continue') args.unshift('--continue'); else args.push('--session-id', sessionId);
  if (TEST_MODE) args.length = 0;

  const spec = spawnSpec(claude, args);
  const term = pty.spawn(spec.file, spec.args, {
    name: 'xterm-256color', cols: 120, rows: 30, cwd,
    // ConPTY mais novo, que vem com o node-pty: o do Windows 10 deixa letras antigas na tela ao redesenhar
    useConptyDll: process.platform === 'win32',
    env: sessionEnv(process.env, { SLINKY_TAB: tabId, SLINKY_STATUS_DIR: statusDir() }),
  });
  const tab = {
    tabId, term, pid: term.pid, cwd, title: title || path.basename(cwd), ownerWinId,
    sessionId: mode === 'continue' ? null : sessionId,
    statusFile: path.join(statusDir(), tabId + '.json'),
    stateFile: path.join(statusDir(), tabId + '.state'), stateSeen: 0, activity: 'idle',
    reader: null, readerFile: null, lastPlan: null, lastMetrics: null, planTracker: new PlanTracker(),
    skillState: { on: [], off: [] }, lastDataAt: Date.now(),
    buffer: '', hold: false, ended: false,
  };
  tabs.set(tabId, tab);
  if (prompt && prompt.trim()) deliverWhenReady(tab, prompt.trim());
  term.onData((d) => {
    tab.lastDataAt = Date.now();
    tab.buffer += d;
    if (tab.buffer.length > BUFFER_MAX) tab.buffer = tab.buffer.slice(-Math.round(BUFFER_MAX * 0.75));
    if (!tab.hold) sendToWin(tab.ownerWinId, 'pty:data', tabId, d);
  });
  term.onExit((e) => {
    tab.ended = true;
    sendToWin(tab.ownerWinId, 'pty:exit', tabId, e.exitCode);
    tabs.delete(tabId);
    try { fs.rmSync(tab.statusFile, { force: true }); fs.rmSync(tab.stateFile, { force: true }); } catch { /* ok */ }
  });
  return { tabId };
}

// Envia a primeira mensagem quando o Claude terminou de desenhar a tela (barra de status pronta e saida quieta).
function deliverWhenReady(tab, text) {
  const started = Date.now();
  const timer = setInterval(() => {
    if (!tabs.has(tab.tabId)) { clearInterval(timer); return; }
    const ready = (TEST_MODE || fs.existsSync(tab.statusFile)) && Date.now() - tab.lastDataAt > 700 && Date.now() - started > 1200;
    if (!ready && Date.now() - started < 20000) return;
    clearInterval(timer);
    tab.term.write(text);
    setTimeout(() => { try { tab.term.write('\r'); } catch { /* sessao encerrada */ } }, 200); // Enter separado, senao vira colagem
  }, 250);
}

function closeTab(tabId) {
  const tab = tabs.get(tabId);
  if (!tab) return;
  tabs.delete(tabId);
  try { tab.term.kill(); } catch { /* ja encerrou */ }
  try { fs.rmSync(tab.statusFile, { force: true }); fs.rmSync(tab.stateFile, { force: true }); } catch { /* ok */ }
}

const tabInfo = (t) => ({ tabId: t.tabId, title: t.title, cwd: t.cwd, buffer: t.buffer, metrics: t.lastMetrics, ended: t.ended, skillState: t.skillState, activity: t.activity });

function setActivity(tab, activity) {
  if (activity === tab.activity) return;
  tab.activity = activity;
  sendToWin(tab.ownerWinId, 'activity', tab.tabId, activity);
}
function tickActivity() {
  for (const tab of tabs.values()) {
    // trabalhando, o Claude redesenha a tela o tempo todo: 3 s de silencio depois da resposta = parou
    if (tab.answeredAt && Date.now() - Math.max(tab.answeredAt, tab.lastDataAt) > 3000) { tab.answeredAt = 0; setActivity(tab, 'idle'); }
    try {
      const at = fs.statSync(tab.stateFile).mtimeMs;
      if (at === tab.stateSeen) continue;
      const { event } = JSON.parse(fs.readFileSync(tab.stateFile, 'utf8'));
      tab.stateSeen = at;
      tab.answeredAt = 0;
      setActivity(tab, fromEvent(event, tab.activity));
    } catch { /* nenhum hook ainda, ou arquivo sendo trocado */ }
  }
}

// Move a sessao (o processo continua o mesmo) para outra janela, existente ou nova.
function moveTab(tabId, target, fromWin) {
  const tab = tabs.get(tabId);
  if (!tab) return { ok: false, error: 'Sessão não encontrada.' };
  const fromId = tab.ownerWinId;
  if (target.kind === 'window') {
    const dst = wins.get(target.id);
    if (!dst || dst.win.id === fromId) return { ok: false, error: 'Janela de destino indisponível.' };
    tab.ownerWinId = dst.win.id;
    sendToWin(fromId, 'tab:release', tabId);
    dst.win.webContents.send('tab:adopt', tabInfo(tab));
    if (dst.win.isMinimized()) dst.win.restore();
    dst.win.show(); dst.win.focus();
    return { ok: true };
  }
  tab.hold = true; // nada e enviado para a nova janela ate ela pedir o historico
  const w = createWindow({ attachTabId: tabId, displayIndex: target.displayIndex, near: fromWin });
  tab.ownerWinId = w.id;
  sendToWin(fromId, 'tab:release', tabId);
  return { ok: true };
}

function tickMetrics() {
  const advisor = readAdvisor();
  for (const [tabId, tab] of tabs) {
    let payload = tab.lastPayload || null; // se o arquivo estiver sendo escrito, mantem o ultimo valido
    try { payload = JSON.parse(fs.readFileSync(tab.statusFile, 'utf8')); tab.lastPayload = payload; } catch { /* ainda sem payload */ }
    const sid = (payload && payload.session_id) || tab.sessionId;
    const tfile = (payload && payload.transcript_path) || (sid ? findTranscript(sid) : null);
    if (tfile && tfile !== tab.readerFile) { tab.reader = new TranscriptReader(tfile); tab.readerFile = tfile; }
    if (tab.reader) tab.reader.poll();

    const m = build(payload, tab.reader ? tab.reader.summary() : null, advisor);
    // o uso do plano chega depois e as vezes some de um payload: mantem o ultimo valor
    if (m.plan.fiveHour === null && m.plan.sevenDay === null && tab.lastPlan) m.plan = tab.lastPlan;
    else if (m.plan.fiveHour !== null || m.plan.sevenDay !== null) tab.lastPlan = m.plan;
    tab.planTracker.update(m.plan);
    m.sessionPlan = tab.planTracker.value();
    m.costDay = dayCost(recordCost(sid, m.cost));
    tab.lastMetrics = m;
    sendToWin(tab.ownerWinId, 'metrics', tabId, m);
  }
}

// ---------- IPC ----------
ipcMain.handle('config:get', () => {
  const claude = resolveClaude();
  return { recents: [], ...loadConfig(), claudeExists: !!claude, claudeFound: claude ? claude.path : null, home: HOME, platform: process.platform, winBuild: process.platform === 'win32' ? Number(os.release().split('.')[2]) : 0 };
});
ipcMain.handle('dialog:file', async (e) => {
  const filters = process.platform === 'win32' ? [{ name: 'Claude Code', extensions: ['exe', 'cmd', 'bat'] }, { name: 'Todos', extensions: ['*'] }] : [];
  const r = await dialog.showOpenDialog(winOf(e), { properties: ['openFile'], filters });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('claude:set-path', (_e, p) => {
  if (!p || !fs.existsSync(p)) return { ok: false, error: 'Arquivo não encontrado.' };
  saveConfig({ ...loadConfig(), claudePath: p });
  return { ok: true, path: p };
});
ipcMain.handle('config:save', (_e, cfg) => {
  applyThemeSource(cfg.theme);
  const clean = saveConfig(cfg);
  broadcast('config:changed', clean);
  return clean;
});
ipcMain.handle('dialog:folder', async (e) => {
  const r = await dialog.showOpenDialog(winOf(e), { properties: ['openDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('path:stat', (_e, p) => { try { return fs.statSync(p).isDirectory() ? 'dir' : 'file'; } catch { return null; } });
let skillCache = { key: '', at: 0, list: [] };
ipcMain.handle('skills:list', (_e, cwd) => {
  const key = String(cwd || '');
  if (skillCache.key !== key || Date.now() - skillCache.at > 30000) skillCache = { key, at: Date.now(), list: discover(cwd || null) };
  return skillCache.list;
});

ipcMain.handle('tab:open', (e, opts) => {
  try { return { ok: true, ...openTab(winOf(e).id, opts) }; } catch (err) { return { ok: false, error: String(err.message || err) }; }
});
ipcMain.on('tab:close', (_e, id) => closeTab(id));
ipcMain.handle('tab:move', (e, tabId, target) => moveTab(tabId, target, winOf(e)));
ipcMain.handle('tab:attach-info', (_e, tabId) => {
  const t = tabs.get(tabId);
  if (!t) return null;
  const info = tabInfo(t);
  t.hold = false; // a partir daqui a nova janela recebe a saida ao vivo
  return info;
});
ipcMain.on('tab:skills', (_e, id, state) => { const t = tabs.get(id); if (t) t.skillState = { on: state.on || [], off: state.off || [] }; });
ipcMain.on('pty:write', (_e, id, data) => { const t = tabs.get(id); if (t) { t.term.write(data); const next = fromInput(data, t.activity);
    // Recusar a permissao nao dispara hook: se a resposta nao for seguida de trabalho, volta a parado.
    if (next !== t.activity) t.answeredAt = t.activity === 'waiting' && next === 'working' ? Date.now() : 0;
    setActivity(t, next); } });
ipcMain.on('pty:resize', (_e, id, cols, rows) => {
  const t = tabs.get(id);
  if (t && cols > 0 && rows > 0) { try { t.term.resize(cols, rows); } catch { /* ignora */ } }
});

ipcMain.handle('win:new', (e, opts = {}) => { createWindow({ displayIndex: opts.displayIndex, near: winOf(e) }); return true; });
ipcMain.handle('win:info', (e) => {
  const self = winOf(e);
  if (!self || self.isDestroyed()) return { self: { id: 0, label: '' }, others: [], displays: [] }; // janela fechando
  const here = screen.getDisplayMatching(self.getBounds());
  return {
    self: { id: self.id, label: (wins.get(self.id) || {}).label },
    others: [...wins.values()].filter((w) => w.win.id !== self.id).map((w) => ({ id: w.win.id, label: w.label })),
    displays: screen.getAllDisplays().map((d, i) => ({ index: i, label: displayLabel(d, i), current: d.id === here.id })),
  };
});
ipcMain.on('win:overlay', (e, o) => {
  const w = winOf(e);
  if (w && !w.isDestroyed() && process.platform === 'win32') { try { w.setTitleBarOverlay({ color: o.color, symbolColor: o.symbolColor, height: 44 }); } catch { /* ignora */ } }
});
ipcMain.on('close:answer', (e, ok) => {
  const w = winOf(e); const entry = w && wins.get(w.id);
  if (!entry) return;
  entry.asking = false;
  if (ok) { entry.forceClose = true; w.close(); }
});
ipcMain.handle('clip:read', () => clipboard.readText());
ipcMain.on('clip:write', (_e, text) => clipboard.writeText(String(text)));

// ---------- atualizacoes ----------
// So o app instalado se atualiza (rodando do codigo-fonte nao ha o que substituir).
const updater = createUpdater({
  engine: app.isPackaged && !TEST_MODE && !FRESH ? () => require('electron-updater').autoUpdater : null,
  notify: (state) => broadcast('update:state', state),
  // as janelas fecham sem perguntar de novo: a confirmacao ja foi feita no botao Atualizar
  beforeInstall: () => { for (const w of wins.values()) w.forceClose = true; },
});
ipcMain.handle('update:get', () => ({ ...updater.state(), sessions: tabs.size }));
ipcMain.on('update:download', () => updater.download());
ipcMain.on('update:install', () => updater.install());

// ---------- ciclo de vida ----------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const w = BrowserWindow.getFocusedWindow() || [...wins.values()].map((x) => x.win).pop();
    if (!w || w.isDestroyed()) return;
    if (w.isMinimized()) w.restore();
    w.show(); w.focus();
  });
}

app.whenReady().then(() => {
  if (!app.hasSingleInstanceLock()) return;
  applyThemeSource(loadConfig().theme);
  createWindow();
  setInterval(tickMetrics, 1500);
  setInterval(tickActivity, 300);
  updater.start();
});

// Encerra somente os processos que este app criou (nunca por nome).
function killAll() { for (const id of [...tabs.keys()]) closeTab(id); }
app.on('before-quit', killAll);
app.on('window-all-closed', () => { killAll(); app.quit(); });
