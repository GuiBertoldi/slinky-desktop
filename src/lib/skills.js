'use strict';
// Descobre as skills instaladas neste computador (somente leitura).
const fs = require('fs');
const path = require('path');
const os = require('os');

// Skills internas do Claude Code (nao ficam em disco).
const BUILTIN = [
  ['init', 'Cria o CLAUDE.md do projeto'],
  ['code-review', 'Revisa as mudanças atuais'],
  ['security-review', 'Revisão de segurança da branch'],
  ['simplify', 'Simplifica e limpa o código alterado'],
  ['loop', 'Repete um comando em intervalo'],
  ['schedule', 'Agenda tarefas na nuvem'],
];

function readDirs(dir) {
  try { return fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return []; }
}

// Le name/description do cabecalho (frontmatter) do SKILL.md.
function parseSkillFile(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return null; }
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return null;
  const out = {};
  const lines = m[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const kv = /^([A-Za-z_-]+):\s*(.*)$/.exec(lines[i]);
    if (!kv) continue;
    let v = kv[2].trim();
    if (v === '>' || v === '|' || v === '>-' || v === '|-') {
      const parts = [];
      while (i + 1 < lines.length && /^\s+/.test(lines[i + 1])) parts.push(lines[++i].trim());
      v = parts.join(' ');
    }
    out[kv[1]] = v.replace(/^["']|["']$/g, '');
  }
  return out.name ? out : null;
}

function skillsIn(skillsDir, prefix, group, source, seen, list) {
  for (const d of readDirs(skillsDir)) {
    const meta = parseSkillFile(path.join(skillsDir, d, 'SKILL.md'));
    if (!meta) continue;
    const name = prefix ? `${prefix}:${meta.name}` : meta.name;
    if (seen.has(name)) continue;
    seen.add(name);
    list.push({ name, short: meta.name, group, source, description: (meta.description || '').slice(0, 220) });
  }
}

function pluginName(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, '.claude-plugin', 'plugin.json'), 'utf8')).name || null; } catch { return null; }
}

function discover(cwd, home = os.homedir(), claudeDir) {
  const claude = claudeDir || process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude');
  const seen = new Set();
  const list = [];

  // 1) skills do projeto e do usuario
  if (cwd) skillsIn(path.join(cwd, '.claude', 'skills'), '', 'Projeto', 'projeto', seen, list);
  skillsIn(path.join(claude, 'skills'), '', 'Minhas skills', 'usuario', seen, list); // 'synced' e '.trash' nao tem SKILL.md direto

  // 2) plugins instalados (cache)
  let installed = {};
  try { installed = JSON.parse(fs.readFileSync(path.join(claude, 'plugins', 'installed_plugins.json'), 'utf8')).plugins || {}; } catch { /* ok */ }
  for (const [key, entries] of Object.entries(installed)) {
    const plugin = key.split('@')[0];
    const e = Array.isArray(entries) ? entries[0] : null;
    if (e && e.installPath) skillsIn(path.join(e.installPath, 'skills'), plugin, plugin, 'plugin', seen, list);
  }

  // 3) plugins sincronizados da conta (a pasta ~gN e a geracao nova do mesmo plugin)
  const syncedRoot = path.join(claude, 'plugins', 'synced');
  for (const bucket of readDirs(syncedRoot)) {
    if (bucket.startsWith('.')) continue;
    for (const id of readDirs(path.join(syncedRoot, bucket)).sort().reverse()) {
      const dir = path.join(syncedRoot, bucket, id);
      const plugin = pluginName(dir);
      if (plugin) skillsIn(path.join(dir, 'skills'), plugin, plugin, 'plugin', seen, list);
    }
  }

  // 4) skills sincronizadas (documentos, pdf, navegador...)
  const synced = path.join(claude, 'skills', 'synced');
  for (const bucket of readDirs(synced)) {
    if (bucket.startsWith('.')) continue;
    skillsIn(path.join(synced, bucket), 'anthropic-skills', 'Sincronizadas', 'sincronizada', seen, list);
  }

  // 5) internas
  for (const [name, description] of BUILTIN) {
    if (!seen.has(name)) { seen.add(name); list.push({ name, short: name, group: 'Internas', source: 'interna', description }); }
  }
  return list.sort((a, b) => a.group.localeCompare(b.group, 'pt-BR') || a.name.localeCompare(b.name, 'pt-BR'));
}

module.exports = { discover, parseSkillFile };
