'use strict';
// Descobre onde o Claude Code esta instalado e monta o comando para abri-lo num terminal.
const fs = require('fs');
const os = require('os');
const path = require('path');

// Caminhos no estilo da plataforma pedida (permite testar o Windows em qualquer sistema e vice-versa).
const pathFor = (platform) => (platform === 'win32' ? path.win32 : path.posix);

const WIN_NAMES = ['claude.exe', 'claude.cmd', 'claude.bat'];

function kindOf(file) {
  const ext = path.extname(file).toLowerCase();
  return ext === '.cmd' || ext === '.bat' ? 'cmd' : 'bin';
}

function pathDirs(env, platform) {
  const raw = env.PATH || env.Path || '';
  return raw.split(platform === 'win32' ? ';' : ':').map((d) => d.replace(/^"|"$/g, '')).filter(Boolean);
}

// Procura o executavel do Claude Code. Ordem: caminho escolhido pelo usuario, variavel de ambiente,
// PATH e, por fim, os locais de instalacao conhecidos. Retorna { path, kind } ou null.
function findClaude({ configured, env = process.env, platform = process.platform, home = os.homedir(), exists = fs.existsSync } = {}) {
  const P = pathFor(platform);
  const found = (p) => (p ? { path: p, kind: kindOf(p) } : null);
  if (configured && exists(configured)) return found(configured);
  if (env.SLINKY_CLAUDE && exists(env.SLINKY_CLAUDE)) return found(env.SLINKY_CLAUDE);

  const names = platform === 'win32' ? WIN_NAMES : ['claude'];
  for (const dir of pathDirs(env, platform)) {
    for (const n of names) {
      const p = P.join(dir, n);
      if (exists(p)) return found(p);
    }
  }

  const known = platform === 'win32'
    ? [
      P.join(home, '.local', 'bin', 'claude.exe'),
      P.join(home, '.claude', 'local', 'claude.exe'),
      env.APPDATA && P.join(env.APPDATA, 'npm', 'claude.cmd'),
      env.LOCALAPPDATA && P.join(env.LOCALAPPDATA, 'Programs', 'claude', 'claude.exe'),
    ]
    : [
      P.join(home, '.local', 'bin', 'claude'),
      P.join(home, '.claude', 'local', 'claude'),
      P.join(home, '.npm-global', 'bin', 'claude'),
      '/usr/local/bin/claude',
      '/usr/bin/claude',
    ];
  for (const p of known) if (p && exists(p)) return found(p);
  return null;
}

const quote = (s) => `"${String(s).replace(/"/g, '\\"')}"`;

// Monta { file, args } para o node-pty. Scripts .cmd/.bat (instalacao via npm) precisam do cmd.exe;
// no Windows o node-pty aceita a linha de comando pronta (texto), que passa sem alteracao.
function spawnSpec(found, args, { env = process.env, platform = process.platform } = {}) {
  if (platform === 'win32' && found.kind === 'cmd') {
    const line = `""${found.path}" ${args.map(quote).join(' ')}"`;
    return { file: env.ComSpec || 'cmd.exe', args: `/d /s /c ${line}` };
  }
  return { file: found.path, args };
}

// Variaveis que o Claude Code coloca nos processos que ele mesmo cria. Se o app for aberto de dentro de uma sessao
// (ou por um instalador iniciado nela), elas vazariam para as sessoes novas: NO_COLOR, por exemplo, apaga as cores.
const INHERITED = /^(NO_COLOR|CLAUDECODE|CLAUDE_PID|CLAUDE_EFFORT|CLAUDE_CODE_(SESSION_ID|SESSION_ATTENDED|ENTRYPOINT|EXECPATH|CHILD_.*|MESSAGING_.*))$/i;

// Ambiente do terminal de uma sessao: o do app, sem as variaveis herdadas, com cores completas.
function sessionEnv(env, extra = {}) {
  const clean = Object.fromEntries(Object.entries(env).filter(([k]) => !INHERITED.test(k)));
  if (clean.FORCE_COLOR === '0') delete clean.FORCE_COLOR;
  return { ...clean, COLORTERM: 'truecolor', ...extra };
}

// Comando da barra de status. Prefere o node; sem node usa o que ja vem junto: o PowerShell no Windows ou o proprio
// Electron (ELECTRON_RUN_AS_NODE) no Linux.
function whichNode({ env = process.env, platform = process.platform, exists = fs.existsSync } = {}) {
  const names = platform === 'win32' ? ['node.exe'] : ['node'];
  const P = pathFor(platform);
  for (const dir of pathDirs(env, platform)) for (const n of names) if (exists(P.join(dir, n))) return P.join(dir, n);
  return null;
}

function bridgeCommand({ nodeBridge, psBridge, execPath, force, env = process.env, platform = process.platform, exists = fs.existsSync } = {}) {
  const mode = force || env.SLINKY_BRIDGE;
  const hasNode = !!whichNode({ env, platform, exists });
  if (mode === 'node' || (!mode && hasNode)) return { kind: 'node', command: `node "${nodeBridge}"` };
  if (platform === 'win32') return { kind: 'powershell', command: `powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "${psBridge}"` };
  if (execPath) return { kind: 'electron', command: `ELECTRON_RUN_AS_NODE=1 "${execPath}" "${nodeBridge}"` };
  return { kind: 'none', command: null };
}

module.exports = { findClaude, spawnSpec, sessionEnv, bridgeCommand, whichNode };
