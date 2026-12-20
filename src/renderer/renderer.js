'use strict';
/* global Terminal, FitAddon, desk */
const $ = (id) => document.getElementById(id);
const tabs = new Map(); // tabId -> { title, cwd, term, fit, el, ended, metrics, skills }
let active = null;
let config = { favorites: [], recents: [], theme: 'auto', home: '' };
let lastPlan = null; // ultimo uso do plano visto em qualquer sessao desta janela
let winInfo = { self: { label: '' }, others: [], displays: [] };

// Paletas do terminal, no mesmo tom do papel e do carvao do app (16 cores ANSI + cursor e selecao).
const LIGHT = {
  background: '#fffefb', foreground: '#1c1b18', cursor: '#b5532b', cursorAccent: '#fffefb', selectionBackground: '#f0cdb9',
  black: '#1c1b18', red: '#b3261e', green: '#17703f', yellow: '#8f5400', blue: '#1f55d6', magenta: '#a8326b', cyan: '#0b6b7a', white: '#7a766a',
  brightBlack: '#58544a', brightRed: '#d0382f', brightGreen: '#1f8a50', brightYellow: '#a86a00', brightBlue: '#3a6ee8', brightMagenta: '#c24585', brightCyan: '#1388a0', brightWhite: '#3d3a33',
};
const DARK = {
  background: '#100f0e', foreground: '#eceae3', cursor: '#e08a5f', cursorAccent: '#100f0e', selectionBackground: '#6b3f29',
  black: '#2a2927', red: '#ff9088', green: '#7fd49a', yellow: '#f2c06b', blue: '#79a6ff', magenta: '#e59bd0', cyan: '#6fd0df', white: '#d6d3ca',
  brightBlack: '#6b675c', brightRed: '#ffb0a8', brightGreen: '#a0e6b6', brightYellow: '#ffd98f', brightBlue: '#a4c2ff', brightMagenta: '#f2b8e0', brightCyan: '#98e3ee', brightWhite: '#ffffff',
};
const isDark = () => config.theme === 'dark' || (config.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
const lastName = (p) => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || p;
const parentOf = (p) => p.replace(/[\\/][^\\/]*$/, '');
const samePath = (a, b) => a.toLowerCase() === b.toLowerCase();
const colorOf = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 'c' + (h % 6); };
function avatar(name) { return el('span', 'av ' + colorOf(name), (name[0] || '?').toUpperCase()); }
// Digita o texto e aperta Enter em seguida (separado, para o Claude nao tratar como colagem).
function sendLine(tabId, text) {
  desk.write(tabId, text);
  setTimeout(() => desk.write(tabId, '\r'), 180);
}
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, 3500);
}

// ---------- tema ----------
const THEMES = [['auto', 'automático'], ['light', 'claro'], ['dark', 'escuro']];
function applyTheme() {
  if (config.theme === 'light' || config.theme === 'dark') document.documentElement.dataset.theme = config.theme;
  else delete document.documentElement.dataset.theme;
  for (const t of tabs.values()) t.term.options.theme = isDark() ? DARK : LIGHT;
  $('btn-theme').textContent = 'Tema: ' + THEMES.find((x) => x[0] === (config.theme || 'auto'))[1];
  const cs = getComputedStyle(document.documentElement);
  desk.setOverlay({ color: cs.getPropertyValue('--bg').trim(), symbolColor: cs.getPropertyValue('--muted').trim() });
}
async function saveConfig() {
  const keep = { home: config.home, claudeExists: config.claudeExists, winBuild: config.winBuild };
  config = { ...(await desk.saveConfig({ favorites: config.favorites, recents: config.recents, theme: config.theme })), ...keep };
}

// ---------- indicador de atividade ----------
const ACTIVITY = { working: 'Claude trabalhando', waiting: 'Claude esperando a sua resposta', idle: 'Claude parado', ended: 'Sessão encerrada' };
function paintDot(d, t) {
  const state = t.ended ? 'ended' : t.activity || 'idle';
  d.className = 'dot ' + state; d.title = ACTIVITY[state];
  d.setAttribute('role', 'img'); d.setAttribute('aria-label', ACTIVITY[state]);
  d.style.animationDelay = -(Date.now() % 800) + 'ms'; // a lista e redesenhada: o giro continua de onde estava
}
function activityDot(id, t) { const d = el('span'); d.dataset.tab = id; paintDot(d, t); return d; }

// ---------- barra lateral ----------
function ago(ts) {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'agora';
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  return h < 24 ? `há ${h} h` : `há ${Math.round(h / 24)} d`;
}

function renderSidebar() {
  const box = $('s-sessions'); box.textContent = '';
  if (!tabs.size) box.append(el('div', 'none', 'Nenhuma sessão aberta.'));
  for (const [id, t] of tabs) {
    const b = el('div', 's-item' + (id === active ? ' active' : '') + (t.ended ? ' ended' : ''));
    b.tabIndex = 0; b.setAttribute('role', 'button');
    const m = t.metrics;
    const sub = t.ended ? 'encerrada' : m ? `${m.modelName || '—'}${m.ctx.pct !== null ? ' · ' + Math.round(m.ctx.pct) + '%' : ''}` : 'iniciando…';
    const main = el('span', 's-main'); main.append(el('span', 's-title', t.title), el('span', 's-sub', sub));
    const tools = el('span', 's-tools');
    const more = el('span', 't', '⋯'); more.title = 'Mais opções';
    more.onclick = (e) => { e.stopPropagation(); const r = more.getBoundingClientRect(); showTabMenu(id, r.left, r.bottom + 4); };
    const x = el('span', 't', '×'); x.title = 'Fechar sessão';
    x.onclick = (e) => { e.stopPropagation(); closeTab(id); };
    tools.append(more, x);
    b.append(activityDot(id, t), main, pinButton(t), tools);
    b.onclick = () => activate(id);
    b.onkeydown = (e) => { if (e.key === 'Enter') activate(id); };
    b.oncontextmenu = (e) => { e.preventDefault(); showTabMenu(id, e.clientX, e.clientY); };
    box.append(b);
  }

  const pb = $('s-projects'); pb.textContent = '';
  if (!config.favorites.length) pb.append(el('div', 'none', 'Fixe uma pasta na tela inicial.'));
  for (const f of config.favorites) {
    const b = el('div', 's-item'); b.tabIndex = 0; b.setAttribute('role', 'button');
    const main = el('span', 's-main'); main.append(el('span', 's-title', f.name));
    const tools = el('span', 's-tools');
    const act = el('button', 't', '⋯'); act.type = 'button'; act.title = 'Ações do projeto'; act.setAttribute('aria-label', 'Ações de ' + f.name);
    act.onclick = (e) => { e.stopPropagation(); projectMenu(f, act); };
    act.onkeydown = (e) => e.stopPropagation(); // Enter no botao nao abre o projeto
    tools.append(act);
    b.append(avatar(f.name), main, tools);
    b.title = f.path;
    b.onclick = () => openFolder(f.path, 'new', f.name);
    b.oncontextmenu = (e) => { e.preventDefault(); projectMenu(f, b); };
    b.onkeydown = (e) => { if (e.key === 'Enter') openFolder(f.path, 'new', f.name); };
    pb.append(b);
  }
  renderTabs();
  renderPlanMini();
}

// ---------- abas ----------
function renderTabs() {
  const strip = $('tabstrip'); strip.textContent = '';
  $('tabbar').hidden = !tabs.size;
  for (const [id, t] of tabs) {
    const on = id === active;
    const tab = el('div', 'tab' + (on ? ' active' : '') + (t.ended ? ' ended' : ''));
    tab.tabIndex = 0; tab.setAttribute('role', 'tab'); tab.setAttribute('aria-selected', String(on)); tab.title = `${t.title} — ${t.cwd}`;
    const x = el('button', 'x', '×'); x.type = 'button'; x.title = 'Fechar sessão (Ctrl+W)'; x.setAttribute('aria-label', 'Fechar ' + t.title);
    x.onclick = (e) => { e.stopPropagation(); closeTab(id); };
    tab.append(activityDot(id, t), el('span', 'n', t.title), x);
    tab.onclick = () => activate(id);
    tab.onkeydown = (e) => { if (e.key === 'Enter' && e.target === tab) activate(id); };
    tab.onmousedown = (e) => { if (e.button === 1) e.preventDefault(); }; // sem a rolagem automatica do botao do meio
    tab.onauxclick = (e) => { if (e.button === 1) closeTab(id); };
    tab.oncontextmenu = (e) => { e.preventDefault(); showTabMenu(id, e.clientX, e.clientY); };
    strip.append(tab);
    if (on) requestAnimationFrame(() => tab.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }
}

// ---------- fixar a sessao como projeto ----------
const isPinned = (path) => config.favorites.some((f) => samePath(f.path, path));
function projectName(t) { // sessoes sem projeto levam o nome da pasta, nao "Nova sessão 2"
  const n = t.title.replace(/ \(retomada\)$/, '');
  return /^Nova sessão( \d+)?$/.test(n) ? lastName(t.cwd) : n;
}
async function togglePin(t) {
  const was = isPinned(t.cwd);
  await (was ? unpin(t.cwd) : pin({ name: projectName(t), path: t.cwd }));
  toast(was ? 'Projeto desafixado.' : 'Fixado em Projetos.');
}
function pinButton(t) {
  const on = isPinned(t.cwd);
  const b = el('button', 'pin' + (on ? ' on' : '')); b.type = 'button';
  b.title = on ? 'Desafixar dos projetos' : 'Fixar como projeto';
  b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', String(on));
  b.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M5.500 2h5M6.500 2v4.500L4.500 9.500h7l-2-3V2M8 9.500V14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  b.onclick = (e) => { e.stopPropagation(); togglePin(t); };
  return b;
}

function renderPlanMini() {
  const p = lastPlan;
  const set = (id, bar, v, reset, day) => { $(id).textContent = v === null || v === undefined ? '—' : v.toFixed(0) + '%' + resetText(reset, day); setBar(bar, v === undefined ? null : v); };
  set('pm-5', 'pm-5-bar', p ? p.fiveHour : null, p && p.fiveHourReset, false);
  set('pm-7', 'pm-7-bar', p ? p.sevenDay : null, p && p.sevenDayReset, true);
}

// ---------- acoes do projeto ----------
function projectMenu(f, anchor) {
  const m = $('ctxmenu'); m.textContent = '';
  const add = (label, fn) => { const b = el('button', '', label); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.onclick = (e) => { e.stopPropagation(); hideMenu(); fn(); }; m.append(b); };
  m.append(el('div', 'cap', f.name));
  add('Retomar a última conversa', () => openFolder(f.path, 'continue', f.name));
  add('Renomear', () => askRename(f.path));
  const r = anchor.getBoundingClientRect();
  placeMenu(r.left, r.bottom + 4);
}
let renaming = null; // pasta do projeto sendo renomeado
function askRename(path) {
  const f = config.favorites.find((x) => samePath(x.path, path)); if (!f) return;
  renaming = path; $('rn-input').value = f.name; $('rename').hidden = false; $('rn-input').select(); $('rn-input').focus();
}
function closeRename() { $('rename').hidden = true; renaming = null; }
$('rn-form').onsubmit = async (e) => {
  e.preventDefault();
  const name = $('rn-input').value.trim(), path = renaming;
  if (!name || !path) return;
  closeRename();
  for (const it of [...config.favorites, ...(config.recents || [])]) if (samePath(it.path, path)) it.name = name; // so o nome no app; a pasta nao muda
  await saveConfig(); refreshLists();
};
$('rn-cancel').onclick = closeRename;
$('rename').onclick = (e) => { if (e.target === $('rename')) closeRename(); };
$('rename').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closeRename(); } });

// ---------- tela inicial ----------
async function homeRows() {
  const pinned = config.favorites.map((f) => f.path);
  const recents = (config.recents || []).filter((r) => !pinned.some((p) => samePath(p, r.path)));
  const kinds = new Map();
  for (const it of [...config.favorites, ...recents]) kinds.set(it.path, await desk.pathStat(it.path));
  return { recents, kinds };
}

async function renderHome() {
  const { recents, kinds } = await homeRows();
  const tiles = $('tiles'); tiles.textContent = '';
  if (!config.favorites.length) tiles.append(el('div', 'empty', 'Nenhum projeto fixado. Abra um projeto e use Fixar na lista de recentes.'));
  for (const f of config.favorites) {
    const ok = kinds.get(f.path) === 'dir';
    const t = el('div', 'tile' + (ok ? '' : ' missing')); t.tabIndex = 0; t.setAttribute('role', 'button');
    const tx = el('span', 'tx'); tx.append(el('span', 'name', f.name), el('span', 'path', ok ? f.path : 'pasta não encontrada'));
    const tools = el('span', 'tools');
    const act = el('button', 't', 'Ações ▾'); act.type = 'button';
    act.onclick = (e) => { e.stopPropagation(); projectMenu(f, act); };
    act.onkeydown = (e) => e.stopPropagation();
    const un = el('button', 't', 'Desafixar'); un.type = 'button';
    un.onclick = (e) => { e.stopPropagation(); unpin(f.path); };
    tools.append(act, un);
    t.append(avatar(f.name), tx, tools);
    if (ok) { t.onclick = () => openFolder(f.path, 'new', f.name); t.onkeydown = (e) => { if (e.key === 'Enter') openFolder(f.path, 'new', f.name); }; }
    tiles.append(t);
  }

  const list = $('recents'); list.textContent = '';
  if (!recents.length) list.append(el('div', 'empty', 'As pastas que você abrir aparecem aqui.'));
  for (const r of recents) {
    const ok = kinds.get(r.path) === 'dir';
    const row = el('div', 'row-item' + (ok ? '' : ' missing'));
    const tx = el('span', 'tx'); tx.append(el('span', 'name', r.name), el('span', 'path', ok ? r.path : r.path + '  (pasta não encontrada)'));
    const acts = el('span', 'acts');
    const mk = (txt, fn, dis) => { const b = el('button', 't', txt); b.type = 'button'; b.disabled = !!dis; b.onclick = fn; return b; };
    acts.append(mk('Nova', () => openFolder(r.path, 'new', r.name), !ok), mk('Retomar', () => openFolder(r.path, 'continue', r.name), !ok), mk('Fixar', () => pin(r)), mk('Esquecer', () => forget(r.path)));
    row.append(avatar(r.name), tx, el('span', 'when', r.at ? ago(r.at) : ''), acts);
    list.append(row);
  }
}

async function pin(it) {
  if (!config.favorites.some((f) => samePath(f.path, it.path))) config.favorites.push({ name: it.name, path: it.path });
  await saveConfig(); refreshLists();
}
async function unpin(path) {
  const fav = config.favorites.find((f) => samePath(f.path, path));
  config.favorites = config.favorites.filter((f) => !samePath(f.path, path));
  if (fav) config.recents = [{ name: fav.name, path: fav.path, at: Date.now() }, ...(config.recents || [])];
  await saveConfig(); refreshLists();
}
async function forget(path) {
  config.recents = (config.recents || []).filter((r) => !samePath(r.path, path));
  await saveConfig(); refreshLists();
}
function refreshLists() { renderSidebar(); if (!active) renderHome(); }

function showError(msg) { const e = $('open-error'); e.hidden = !msg; e.textContent = msg || ''; }

// Abre qualquer pasta, esteja ou nao na lista.
async function openFolder(path, mode, title, opts = {}) {
  showError('');
  path = (path || '').trim().replace(/^"(.*)"$/, '$1');
  if (!path) { showError('Informe o caminho de uma pasta.'); return; }
  let kind = await desk.pathStat(path);
  if (kind === 'file') { path = parentOf(path); kind = await desk.pathStat(path); }
  if (kind !== 'dir') { showError(`Pasta não encontrada: ${path}`); return; }
  const name = title || lastName(path);
  const r = await desk.openTab({ cwd: path, mode, title: name, prompt: opts.prompt });
  if (!r.ok) { showError('Não foi possível abrir: ' + r.error); toast('Não foi possível abrir: ' + r.error); return; }
  config.recents = [{ name: name.replace(/^(Nova sessão) \d+$/, '$1'), path, at: Date.now() }, ...(config.recents || []).filter((x) => !samePath(x.path, path))].slice(0, 12);
  await saveConfig();
  addTab(r.tabId, name + (mode === 'continue' ? ' (retomada)' : ''), path);
}

// Nova sessao = sessao avulsa (sem projeto), na sua pasta pessoal.
function newAdhoc(prompt) {
  const n = [...tabs.values()].filter((t) => /^Nova sessão( \d+)?$/.test(t.title)).length;
  return openFolder(config.home, 'new', n ? `Nova sessão ${n + 1}` : 'Nova sessão', { prompt });
}

function showHome() {
  active = null;
  $('home').hidden = false; $('workspace').hidden = true; $('tb-chips').hidden = true;
  $('tb-title').textContent = 'Nova sessão'; $('tb-path').textContent = '';
  for (const t of tabs.values()) t.el.classList.remove('active');
  renderSidebar(); renderHome();
  $('prompt-input').focus();
}

// ---------- sessoes (terminais) ----------
function addTab(tabId, title, cwd, extra = {}) {
  if (tabs.has(tabId)) return;
  const box = el('div', 'term'); $('terms').append(box);
  const term = new Terminal({
    fontFamily: 'Cascadia Code, Cascadia Mono, Consolas, monospace', fontSize: 14, lineHeight: 1.3, letterSpacing: 0,
    // no Windows o ConPTY redesenha a tela sozinho: sem isto o xterm tambem reorganiza as linhas e sobram letras antigas
    ...(config.winBuild ? { windowsPty: { backend: 'conpty', buildNumber: config.winBuild } } : {}),
    fontWeight: '400', fontWeightBold: '600', cursorStyle: 'bar', cursorWidth: 2, cursorBlink: true,
    minimumContrastRatio: 4.5, smoothScrollDuration: 90, scrollback: 10000, theme: isDark() ? DARK : LIGHT, allowProposedApi: true,
  });
  const fit = new FitAddon.FitAddon();
  term.loadAddon(fit);
  term.open(box);

  // Ctrl+C copia se houver selecao, senao interrompe. Ctrl+V cola. Os demais atalhos sao do app.
  term.attachCustomKeyEventHandler((e) => {
    if (e.type !== 'keydown' || !e.ctrlKey || e.altKey) return true;
    const k = e.key.toLowerCase();
    if (k === 'c' && term.hasSelection()) { desk.writeClipboard(term.getSelection()); term.clearSelection(); return false; }
    // preventDefault impede o evento 'paste' nativo do xterm, que colaria o texto de novo
    if (k === 'v') { e.preventDefault(); desk.readClipboard().then((t) => t && desk.write(tabId, t)); return false; }
    if (['k', 't', 'w', 'b', 'j', 'o'].includes(k) || e.key === 'Tab' || (k === 'n' && e.shiftKey)) return false;
    return true;
  });
  term.onData((d) => desk.write(tabId, d));
  term.onResize(({ cols, rows }) => desk.resize(tabId, cols, rows));

  const ss = extra.skillState || { on: [], off: [] };
  const t = { title, cwd, term, fit, el: box, ended: !!extra.ended, metrics: extra.metrics || null, activity: extra.activity || 'idle', skills: [], skillOn: new Set(ss.on), skillOff: new Set(ss.off) };
  tabs.set(tabId, t);
  
  if (extra.buffer) term.write(extra.buffer); // sessao vinda de outra janela: reexibe o historico
  desk.listSkills(cwd).then((list) => { t.skills = list; if (active === tabId) renderSkills(); });
  activate(tabId);
  if (extra.buffer) setTimeout(() => nudge(tabId), 250); // forca o Claude a redesenhar a tela
}

function nudge(tabId) {
  const t = tabs.get(tabId); if (!t) return;
  try { desk.resize(tabId, Math.max(20, t.term.cols - 1), t.term.rows); setTimeout(() => desk.resize(tabId, t.term.cols, t.term.rows), 80); } catch { /* ignora */ }
}

function activate(tabId) {
  const t = tabs.get(tabId); if (!t) return;
  active = tabId;
  $('home').hidden = true; $('workspace').hidden = false; $('tb-chips').hidden = false;
  for (const [id, o] of tabs) o.el.classList.toggle('active', id === tabId);
  $('tb-title').textContent = t.title; $('tb-path').textContent = t.cwd; $('tb-path').title = t.cwd;
  $('m-cwd').textContent = t.cwd; $('m-cwd').title = t.cwd;
  requestAnimationFrame(() => { fitActive(); t.term.focus(); });
  renderMetrics(t.metrics); renderSkills(); renderSidebar();
}

function fitActive() {
  const t = tabs.get(active); if (!t) return;
  try { t.fit.fit(); desk.resize(active, t.term.cols, t.term.rows); } catch { /* sem tamanho ainda */ }
}

function removeView(tabId) {
  const t = tabs.get(tabId); if (!t) return;
  t.term.dispose(); t.el.remove(); tabs.delete(tabId);
  if (active === tabId) { const next = [...tabs.keys()].pop(); next ? activate(next) : showHome(); } else renderSidebar();
}
function closeTab(tabId) { desk.closeTab(tabId); removeView(tabId); }

// ---------- menu de contexto: mover para outra janela / tela ----------
function hideMenu() { $('ctxmenu').hidden = true; }
async function showTabMenu(tabId, x, y) {
  const t = tabs.get(tabId); if (!t) return;
  winInfo = await desk.windowInfo();
  const m = $('ctxmenu'); m.textContent = '';
  const add = (label, fn, cls) => { const b = el('button', cls || '', label); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.onclick = () => { hideMenu(); fn(); }; m.append(b); };
  add('Abrir em nova janela', () => moveTab(tabId, { kind: 'new' }));
  for (const d of winInfo.displays.filter((d) => !d.current)) add('Abrir na ' + d.label, () => moveTab(tabId, { kind: 'new', displayIndex: d.index }));
  if (winInfo.others.length) {
    m.append(el('div', 'sep'), el('div', 'cap', 'Mover para'));
    for (const w of winInfo.others) add(w.label, () => moveTab(tabId, { kind: 'window', id: w.id }));
  }
  m.append(el('div', 'sep'));
  add('Nova sessão nesta pasta', () => openFolder(t.cwd, 'new', t.title.replace(/ \(retomada\)$/, '')));
  add(isPinned(t.cwd) ? 'Desafixar dos projetos' : 'Fixar como projeto', () => togglePin(t));
  add('Fechar sessão', () => closeTab(tabId), 'danger');
  placeMenu(x, y);
}
function placeMenu(x, y) {
  const m = $('ctxmenu'); m.hidden = false;
  const r = m.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
  (m.querySelector('[aria-checked="true"]') || m.querySelector('button')).focus();
}
// Lista de opcoes aberta junto a um botao; a opcao atual vem marcada.
function showChoices(anchor, title, items) {
  const m = $('ctxmenu'); m.textContent = ''; m.append(el('div', 'cap', title));
  for (const it of items) {
    const b = el('button', 'choice', it.label); b.type = 'button';
    b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', String(!!it.checked));
    b.onclick = () => { hideMenu(); it.run(); };
    m.append(b);
  }
  const r = anchor.getBoundingClientRect();
  placeMenu(r.left, r.bottom + 4); // sem espaco embaixo, placeMenu sobe a lista
}

// ---------- modelo ----------
// Ids completos, para o nome mostrar exatamente a versao escolhida. Atualizar quando sair modelo novo;
// os que nao estiverem aqui continuam disponiveis em "Ver todos no Claude".
const MODELS = [['claude-fable-5-2', 'Fable 5.2'], ['claude-opus-5-5', 'Opus 5.5'], ['claude-sonnet-5-5', 'Sonnet 5.5'], ['claude-haiku-5-5', 'Haiku 5.5']];
function chooseModel(e) {
  e.stopPropagation(); // senao o clique fecha a lista que acabou de abrir
  const id = active; const t = tabs.get(id);
  if (!t || t.ended) return;
  const current = (t.metrics && t.metrics.modelId) || '';
  const send = (cmd) => { sendLine(id, cmd); t.term.focus(); };
  showChoices(e.currentTarget, 'Modelo desta sessão', [
    { label: 'Padrão da conta', run: () => send('/model default') },
    ...MODELS.map(([model, label]) => ({ label, checked: current.startsWith(model), run: () => send('/model ' + model) })),
    { label: 'Ver todos no Claude (/model)', run: () => send('/model') },
  ]);
}
async function moveTab(tabId, target) {
  const r = await desk.moveTab(tabId, target);
  if (!r.ok) toast(r.error || 'Não foi possível mover a sessão.');
}

// ---------- painel e chips ----------
const fmt = (n) => (n === null || n === undefined ? '—' : n.toLocaleString('pt-BR'));
const usd = (n) => (n === null || n === undefined ? '—' : 'US$ ' + n.toFixed(2));
function level(pct) { return pct >= 90 ? 'bad' : pct >= 70 ? 'warn' : ''; }
function setBar(id, pct, plain) { const b = $(id); const none = pct === null || pct === undefined; b.style.width = (none ? 0 : Math.max(pct > 0 ? 2 : 0, Math.min(100, pct))) + '%'; b.className = none || plain ? '' : level(pct); }
function resetText(epoch, withDay) {
  if (typeof epoch !== 'number') return '';
  const d = new Date(epoch * 1000);
  const hm = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return '  ·  reinicia ' + (withDay ? d.toLocaleDateString('pt-BR', { weekday: 'short' }) + ' ' : '') + hm;
}

// Legenda da porcentagem da barra superior.
function contextHint(m) {
  const what = 'Contexto usado: quanto da memória desta conversa já está ocupada. Não é o uso do seu plano.';
  if (!m || m.ctx.pct === null) return what + '\nAinda sem dados nesta sessão.';
  return `${what}\n${m.ctx.pct.toFixed(0)}% · ${fmt(m.ctx.tokens)} de ${fmt(m.ctx.window)} tokens${m.ctx.windowEstimated ? ' (janela estimada)' : ''}\nPerto de 100%, use /compact para resumir ou /clear para começar do zero.`;
}

function renderMetrics(m) {
  $('chip-ctx').title = contextHint(m);
  if (!m) {
    for (const id of ['m-model', 'm-advisor', 'm-p5', 'm-p7', 't-in', 't-out', 't-cr', 't-cc', 'c-sess', 'c-day', 'chip-model', 'chip-advisor', 'm-ctx-pct']) $(id).textContent = '—';
    $('m-ctx-text').textContent = 'aguardando a primeira resposta…'; $('m-ctx-note').textContent = ''; $('chip-ctx-txt').textContent = '—';
    for (const b of ['m-ctx-bar', 'm-p5-bar', 'm-p7-bar', 'chip-ctx-bar']) setBar(b, null);
    return;
  }
  const name = m.modelName || '—';
  $('m-model').textContent = name; $('chip-model').textContent = name;
  const adv = m.advisor || 'indisponível';
  $('m-advisor').textContent = adv; $('chip-advisor').textContent = m.advisor || '—';

  const pct = m.ctx.pct;
  $('m-ctx-pct').textContent = pct === null ? '—' : pct.toFixed(0) + '%';
  $('chip-ctx-txt').textContent = pct === null ? '—' : pct.toFixed(0) + '%';
  if (pct === null) {
    $('m-ctx-text').textContent = m.hasPayload ? 'sem mensagens ainda' : 'indisponível';
    $('m-ctx-note').textContent = m.hasPayload ? `janela de ${fmt(m.ctx.window)} tokens` : '';
  } else {
    $('m-ctx-text').textContent = `${fmt(m.ctx.tokens)} de ${fmt(m.ctx.window)} tokens`;
    $('m-ctx-note').textContent = m.ctx.windowEstimated ? 'Tamanho da janela estimado.' : '';
  }
  setBar('m-ctx-bar', pct); setBar('chip-ctx-bar', pct);

  const sp = m.sessionPlan || { fiveHour: null, sevenDay: null };
  const sessText = (v) => (v === null || v === undefined ? 'indisponível' : v < 0.5 ? 'menos de 1%' : '+' + v.toFixed(0) + '%');
  $('m-p5').textContent = sessText(sp.fiveHour); $('m-p7').textContent = sessText(sp.sevenDay);
  setBar('m-p5-bar', sp.fiveHour, true); setBar('m-p7-bar', sp.sevenDay, true);
  const t = m.totals;
  $('t-in').textContent = t ? fmt(t.input) : '—'; $('t-out').textContent = t ? fmt(t.output) : '—';
  $('t-cr').textContent = t ? fmt(t.cacheRead) : '—'; $('t-cc').textContent = t ? fmt(t.cacheCreate) : '—';
  $('c-sess').textContent = usd(m.cost); $('c-day').textContent = m.costDay ? usd(m.costDay) : '—';
}

// ---------- skills ----------
function usedSet() {
  const t = tabs.get(active); const set = new Set();
  if (t && t.metrics) for (const s of t.metrics.skillsUsed || []) set.add(s.name);
  return set;
}
const isUsed = (s, used) => used.has(s.name) || used.has(s.short);
// Marcada = o Claude usou nesta conversa (e voce nao desmarcou) ou voce marcou agora.
const isOn = (t, s, used) => t.skillOn.has(s.name) || (isUsed(s, used) && !t.skillOff.has(s.name));

function insertSkill(name) { // paleta: so digita, para voce acrescentar o pedido
  const t = tabs.get(active);
  if (!t || t.ended) return;
  desk.write(active, '/' + name + ' ');
  t.term.focus();
}

function toggleSkill(s, on) {
  const t = tabs.get(active); if (!t || t.ended) { renderSkills(); return; }
  if (on) { t.skillOn.add(s.name); t.skillOff.delete(s.name); sendLine(active, '/' + s.name); }
  else { t.skillOn.delete(s.name); t.skillOff.add(s.name); sendLine(active, `Deixe de usar a skill ${s.name} daqui para frente.`); }
  desk.setSkillState(active, { on: [...t.skillOn], off: [...t.skillOff] });
  renderSkills();
}

function renderSkills() {
  const t = tabs.get(active); if (!t) return;
  const used = usedSet();
  const onNames = t.skills.filter((s) => isOn(t, s, used)).map((s) => s.name);
  const usedBox = $('sk-used'); usedBox.textContent = '';
  if (!onNames.length) usedBox.append(el('span', 'muted small', 'Nenhuma skill em uso.'));
  for (const n of onNames) usedBox.append(el('span', 'chip-skill', n));
  $('sk-count').hidden = !onNames.length; $('sk-count').textContent = onNames.length;

  const q = $('sk-search').value.trim().toLowerCase();
  const list = $('sk-list'); list.textContent = '';
  const items = t.skills.filter((s) => !q || s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q));
  if (!items.length) { const n = el('div', 'muted small', t.skills.length ? 'Nenhuma skill com esse nome.' : 'Carregando skills…'); n.style.padding = '8px 10px'; list.append(n); return; }
  let group = null;
  for (const s of items) {
    if (s.group !== group) { group = s.group; list.append(el('div', 'sk-group', group)); }
    const on = isOn(t, s, used);
    const row = el('label', 'sk' + (on ? ' on' : '')); row.title = s.description;
    const box = document.createElement('input'); box.type = 'checkbox'; box.checked = on; box.disabled = t.ended;
    box.setAttribute('aria-label', 'Usar a skill ' + s.name);
    box.onchange = () => toggleSkill(s, box.checked);
    const txt = el('span', 't'); txt.append(el('span', 'n', s.name), el('span', 'd', s.description));
    row.append(box, txt);
    list.append(row);
  }
}

// ---------- paleta Ctrl+K ----------
let palItems = [], palIndex = 0;
function openPalette() { $('palette').hidden = false; $('pal-input').value = ''; renderPalette(); $('pal-input').focus(); }
function closePalette() { $('palette').hidden = true; const t = tabs.get(active); if (t) t.term.focus(); }
function renderPalette() {
  const list = $('pal-list'); list.textContent = '';
  const t = tabs.get(active);
  if (!t) { list.append(el('div', 'pal-group', 'Abra uma sessão para usar skills.')); palItems = []; return; }
  const used = usedSet();
  const q = $('pal-input').value.trim().toLowerCase().replace(/^\//, '');
  const all = t.skills.filter((s) => !q || s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q));
  palItems = [...all.filter((s) => isOn(t, s, used)), ...all.filter((s) => !isOn(t, s, used))];
  palIndex = 0;
  if (!palItems.length) { list.append(el('div', 'pal-group', 'Nenhuma skill encontrada.')); return; }
  palItems.forEach((s, i) => {
    const row = el('div', 'pal-item' + (isOn(t, s, used) ? ' used' : '')); row.setAttribute('role', 'option'); row.dataset.i = i;
    row.setAttribute('aria-selected', String(i === 0));
    row.append(el('span', 'n', '/' + s.name), el('span', 'd', s.description || s.group));
    row.onclick = () => choosePalette(i);
    list.append(row);
  });
}
function movePalette(d) {
  if (!palItems.length) return;
  palIndex = (palIndex + d + palItems.length) % palItems.length;
  [...$('pal-list').children].forEach((r) => r.setAttribute('aria-selected', String(Number(r.dataset.i) === palIndex)));
  const cur = $('pal-list').querySelector('[aria-selected="true"]'); if (cur) cur.scrollIntoView({ block: 'nearest' });
}
function choosePalette(i) { const s = palItems[i]; if (!s) return; closePalette(); insertSkill(s.name); }

// ---------- barra lateral e painel recolhiveis ----------
function setUi(key, on) { document.getElementById('app').classList.toggle(key, on); try { localStorage.setItem(key, on ? '1' : '0'); } catch { /* ignora */ } setTimeout(fitActive, 220); }
const toggleUi = (key) => setUi(key, !$('app').classList.contains(key));

// ---------- secoes do painel (minimizar e maximizar) ----------
document.querySelectorAll('.p-sec').forEach((sec) => {
  const key = 'fold:' + sec.dataset.sec; const btn = sec.querySelector('.fold-btn'); const name = sec.querySelector('h3').firstChild.textContent.trim();
  const apply = (collapsed) => {
    sec.classList.toggle('collapsed', collapsed);
    btn.setAttribute('aria-expanded', String(!collapsed));
    btn.title = (collapsed ? 'Maximizar ' : 'Minimizar ') + name; btn.setAttribute('aria-label', btn.title);
  };
  let saved = false; try { saved = localStorage.getItem(key) === '1'; } catch { /* ignora */ }
  apply(saved);
  btn.onclick = () => { const c = !sec.classList.contains('collapsed'); apply(c); try { localStorage.setItem(key, c ? '1' : '0'); } catch { /* ignora */ } };
});

// ---------- atualizacao do app ----------
let update = { status: 'idle' };
function renderUpdate(s) {
  update = s;
  const b = $('btn-update');
  const text = {
    available: `Atualização disponível (v${s.version}) · Atualizar`,
    downloading: `Baixando atualização… ${s.percent || 0}%`,
    ready: 'Reiniciar para atualizar',
    error: 'Falha na atualização · Tentar de novo',
  }[s.status];
  b.hidden = !text; b.textContent = text || ''; b.disabled = s.status === 'downloading';
  b.title = s.status === 'error' ? s.message || '' : text || '';
}
async function askInstall() {
  const n = (await desk.getUpdate()).sessions;
  $('up-text').textContent = n ? `O app vai fechar e ${n === 1 ? '1 sessão aberta será encerrada' : n + ' sessões abertas serão encerradas'}.` : 'O app vai fechar e abrir já atualizado.';
  $('upconfirm').hidden = false; $('up-cancel').focus();
}
$('btn-update').onclick = () => (update.status === 'ready' ? askInstall() : desk.downloadUpdate());
$('up-cancel').onclick = () => { $('upconfirm').hidden = true; };
$('up-ok').onclick = () => { $('upconfirm').hidden = true; desk.installUpdate(); };
$('upconfirm').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); $('upconfirm').hidden = true; }
  if (e.key === 'Tab') { e.preventDefault(); ($('up-cancel') === document.activeElement ? $('up-ok') : $('up-cancel')).focus(); }
});
desk.onUpdate(renderUpdate);
desk.getUpdate().then(renderUpdate);

// ---------- Claude Code nao encontrado ----------
function showClaudeAlert() {
  const box = $('alert-claude'); box.hidden = !!config.claudeExists;
  if (config.claudeExists) return;
  box.textContent = '';
  box.append(el('div', '', 'O Claude Code não foi encontrado neste computador.'));
  box.append(el('div', 'small', 'Instale-o (veja code.claude.com/docs), entre com a sua conta abrindo "claude" uma vez num terminal e volte aqui. Se ele já está instalado, indique onde fica o arquivo.'));
  const b = el('button', '', 'Localizar o Claude…'); b.type = 'button';
  b.onclick = async () => {
    const p = await desk.pickFile(); if (!p) return;
    const r = await desk.setClaudePath(p);
    if (!r.ok) { toast(r.error); return; }
    config = await desk.getConfig(); if (!config.recents) config.recents = [];
    showClaudeAlert(); toast('Claude Code encontrado.');
  };
  box.append(b);
}

// ---------- eventos ----------
desk.onData((id, data) => { const t = tabs.get(id); if (t) t.term.write(data); });
desk.onActivity((id, activity) => {
  const t = tabs.get(id); if (!t) return;
  t.activity = activity;
  document.querySelectorAll(`.dot[data-tab="${id}"]`).forEach((d) => paintDot(d, t));
});
desk.onExit((id) => {
  const t = tabs.get(id); if (!t) return;
  t.ended = true; t.term.write('\r\n\x1b[2m[sessão encerrada — feche a sessão]\x1b[0m\r\n'); renderSidebar();
});
desk.onMetrics((id, m) => {
  const t = tabs.get(id); if (!t) return;
  const before = JSON.stringify(t.metrics && t.metrics.skillsUsed);
  const sideBefore = t.metrics ? `${t.metrics.modelName}|${Math.round(t.metrics.ctx.pct || 0)}` : '';
  t.metrics = m;
  if (m.plan.fiveHour !== null || m.plan.sevenDay !== null) { lastPlan = m.plan; renderPlanMini(); }
  if (id === active) { renderMetrics(m); if (before !== JSON.stringify(m.skillsUsed)) renderSkills(); }
  if (sideBefore !== `${m.modelName}|${Math.round(m.ctx.pct || 0)}`) renderSidebar();
});
// confirmacao de fechar a janela (modal do proprio app)
function askClose(names) {
  $('cf-title').textContent = names.length === 1 ? 'Fechar esta janela e encerrar 1 sessão?' : `Fechar esta janela e encerrar ${names.length} sessões?`;
  $('cf-text').textContent = 'Fechar a janela encerra as sessões que estão rodando nela:';
  const ul = $('cf-list'); ul.textContent = '';
  for (const n of names) ul.append(el('li', '', n));
  $('confirm').hidden = false; $('cf-cancel').focus();
}
function answerClose(ok) { $('confirm').hidden = true; desk.answerClose(ok); const t = tabs.get(active); if (!ok && t) t.term.focus(); }
desk.onCloseConfirm(askClose);
$('cf-cancel').onclick = () => answerClose(false);
$('cf-ok').onclick = () => answerClose(true);
$('confirm').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); answerClose(false); }
  if (e.key === 'Tab') { e.preventDefault(); ($('cf-cancel') === document.activeElement ? $('cf-ok') : $('cf-cancel')).focus(); }
});
$('confirm').onclick = (e) => { if (e.target === $('confirm')) answerClose(false); };
desk.onRelease((id) => removeView(id)); // a sessao foi para outra janela
desk.onAdopt((info) => addTab(info.tabId, info.title, info.cwd, { buffer: info.buffer, metrics: info.metrics, ended: info.ended, skillState: info.skillState, activity: info.activity }));
desk.onConfig((cfg) => {
  config = { ...config, favorites: cfg.favorites, recents: cfg.recents, theme: cfg.theme };
  applyTheme(); refreshLists();
});
desk.onWindows(async () => {
  winInfo = await desk.windowInfo();
  const multi = winInfo.others.length > 0;
  $('win-label').hidden = !multi; $('win-label').textContent = multi ? '· ' + winInfo.self.label : '';
});

document.querySelectorAll('[data-cmd]').forEach((b) => {
  b.onclick = () => { const t = tabs.get(active); if (t && !t.ended) { sendLine(active, b.dataset.cmd); t.term.focus(); } };
});
$('open-form').onsubmit = (e) => {
  e.preventDefault();
  const box = $('prompt-input'); const text = box.value.trim();
  box.value = ''; box.style.height = ''; // limpa antes: o app muda de tela
  newAdhoc(text);
};
$('prompt-input').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('open-form').requestSubmit(); } });
$('prompt-input').addEventListener('input', (e) => { const b = e.target; b.style.height = 'auto'; b.style.height = Math.min(b.scrollHeight, 220) + 'px'; });
$('btn-pick').onclick = async () => { const p = await desk.pickFolder(); if (p) openFolder(p, 'new'); };
$('btn-new').onclick = () => newAdhoc();
$('btn-tab-new').onclick = () => newAdhoc();
$('btn-open').onclick = showHome;
$('btn-newwin').onclick = () => desk.newWindow({});
$('btn-home-win').onclick = () => desk.newWindow({});
$('btn-palette').onclick = openPalette;
$('btn-side').onclick = () => toggleUi('side-collapsed');
$('btn-panel').onclick = () => toggleUi('panel-collapsed');
$('btn-theme').onclick = (e) => {
  e.stopPropagation();
  showChoices(e.currentTarget, 'Tema', THEMES.map(([value, name]) => ({
    label: name[0].toUpperCase() + name.slice(1), checked: value === (config.theme || 'auto'),
    run: async () => { config.theme = value; await saveConfig(); applyTheme(); },
  })));
};
$('btn-model').onclick = chooseModel;
$('btn-model-panel').onclick = chooseModel;
$('sk-search').oninput = renderSkills;
$('pal-input').oninput = renderPalette;
$('pal-input').onkeydown = (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); movePalette(1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); movePalette(-1); }
  else if (e.key === 'Enter') { e.preventDefault(); choosePalette(palIndex); }
  else if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
};
$('palette').onclick = (e) => { if (e.target === $('palette')) closePalette(); };
document.addEventListener('click', (e) => { if (!$('ctxmenu').contains(e.target)) hideMenu(); });
window.addEventListener('blur', hideMenu);

// arrastar uma pasta para a tela inicial
const home = $('home');
home.addEventListener('dragover', (e) => { e.preventDefault(); home.classList.add('dragging'); });
home.addEventListener('dragleave', (e) => { if (e.target === home) home.classList.remove('dragging'); });
home.addEventListener('drop', (e) => {
  e.preventDefault(); home.classList.remove('dragging');
  const f = e.dataTransfer.files[0];
  if (f) openFolder(desk.pathForFile(f), 'new');
});

window.addEventListener('resize', fitActive);
new ResizeObserver(fitActive).observe($('terms'));
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { hideMenu(); return; }
  if (!e.ctrlKey) return;
  const k = e.key.toLowerCase();
  if (k === 'n' && e.shiftKey) { e.preventDefault(); desk.newWindow({}); }
  else if (k === 't') { e.preventDefault(); newAdhoc(); }
  else if (k === 'o') { e.preventDefault(); showHome(); }
  else if (k === 'k') { e.preventDefault(); $('palette').hidden ? openPalette() : closePalette(); }
  else if (k === 'b') { e.preventDefault(); toggleUi('side-collapsed'); }
  else if (k === 'j') { e.preventDefault(); toggleUi('panel-collapsed'); }
  else if (k === 'w' && active) { e.preventDefault(); closeTab(active); }
  else if (e.key === 'Tab' && tabs.size > 1) {
    e.preventDefault();
    const ids = [...tabs.keys()]; const i = ids.indexOf(active);
    activate(ids[(i + (e.shiftKey ? ids.length - 1 : 1)) % ids.length]);
  }
});

(async function init() {
  config = await desk.getConfig();
  if (!config.recents) config.recents = [];
  for (const key of ['side-collapsed', 'panel-collapsed']) { try { if (localStorage.getItem(key) === '1') $('app').classList.add(key); } catch { /* ignora */ } }
  document.body.dataset.platform = config.platform || '';
  showClaudeAlert();
  winInfo = await desk.windowInfo();
  const multi = winInfo.others.length > 0;
  $('win-label').hidden = !multi; $('win-label').textContent = multi ? '· ' + winInfo.self.label : '';
  applyTheme(); showHome();

  // janela criada a partir de uma sessao: assume a sessao que ja estava rodando
  const attach = new URLSearchParams(location.search).get('attach');
  if (attach) {
    const info = await desk.attachInfo(attach);
    if (info) addTab(info.tabId, info.title, info.cwd, { buffer: info.buffer, metrics: info.metrics, ended: info.ended, skillState: info.skillState, activity: info.activity });
    else toast('A sessão não existe mais.');
  }
})();
