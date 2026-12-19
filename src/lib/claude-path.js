'use strict';
// Descobre onde o Claude Code esta instalado e monta o comando para abri-lo num terminal.
const fs = require('fs');
const os = require('os');
const path = require('path');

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
  const found = (p) => (p ? { path: p, kind: kindOf(p) } : null);
  if (configured && exists(configured)) return found(configured);
  if (env.SLINKY_CLAUDE && exists(env.SLINKY_CLAUDE)) return found(env.SLINKY_CLAUDE);

  const names = platform === 'win32' ? WIN_NAMES : ['claude'];
  for (const dir of pathDirs(env, platform)) {
    for (const n of names) {
      const p = path.join(dir, n);
      if (exists(p)) return found(p);
    }
  }

  const known = platform === 'win32'
    ? [
      path.join(home, '.local', 'bin', 'claude.exe'),
      path.join(home, '.claude', 'local', 'claude.exe'),
      env.APPDATA && path.join(env.APPDATA, 'npm', 'claude.cmd'),
      env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs', 'claude', 'claude.exe'),
    ]
    : [
      path.join(home, '.local', 'bin', 'claude'),
      path.join(home, '.claude', 'local', 'claude'),
      path.join(home, '.npm-global', 'bin', 'claude'),
      '/usr/local/bin/claude',
      '/opt/homebrew/bin/claude',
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

// Comando da barra de status. Prefere o node (mais rapido); sem node, no Windows usa o PowerShell, que ja vem no sistema.
function whichNode({ env = process.env, platform = process.platform, exists = fs.existsSync } = {}) {
  const names = platform === 'win32' ? ['node.exe'] : ['node'];
  for (const dir of pathDirs(env, platform)) for (const n of names) if (exists(path.join(dir, n))) return path.join(dir, n);
  return null;
}

function bridgeCommand({ nodeBridge, psBridge, force, env = process.env, platform = process.platform, exists = fs.existsSync } = {}) {
  const mode = force || env.SLINKY_BRIDGE;
  const hasNode = !!whichNode({ env, platform, exists });
  if (mode === 'node' || (!mode && hasNode)) return { kind: 'node', command: `node "${nodeBridge}"` };
  if (platform === 'win32') return { kind: 'powershell', command: `powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "${psBridge}"` };
  return { kind: 'none', command: null };
}

module.exports = { findClaude, spawnSpec, bridgeCommand, whichNode };
