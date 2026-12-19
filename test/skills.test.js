'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { discover, parseSkillFile } = require('../src/lib/skills');
const { TranscriptReader } = require('../src/lib/transcript');

function mk(file, content) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, content); }
const skillMd = (name, desc) => `---\nname: ${name}\ndescription: ${desc}\n---\n# corpo\n`;

test('le name e description do frontmatter, inclusive em varias linhas', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-'));
  mk(path.join(d, 'a.md'), skillMd('a', '"Texto entre aspas"'));
  mk(path.join(d, 'b.md'), '---\nname: b\ndescription: >\n  primeira linha\n  segunda linha\n---\n');
  mk(path.join(d, 'c.md'), 'sem frontmatter');
  assert.strictEqual(parseSkillFile(path.join(d, 'a.md')).description, 'Texto entre aspas');
  assert.strictEqual(parseSkillFile(path.join(d, 'b.md')).description, 'primeira linha segunda linha');
  assert.strictEqual(parseSkillFile(path.join(d, 'c.md')), null);
});

test('descobre skills de projeto, plugins, sincronizadas e internas, sem duplicar', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'home-'));
  const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'proj-'));
  const c = path.join(home, '.claude');
  mk(path.join(proj, '.claude', 'skills', 'deploy', 'SKILL.md'), skillMd('deploy', 'Publica'));
  // plugin instalado
  const inst = path.join(c, 'plugins', 'cache', 'm', 'meuplugin', '1.0');
  mk(path.join(inst, 'skills', 'fmt', 'SKILL.md'), skillMd('fmt', 'Formata'));
  mk(path.join(c, 'plugins', 'installed_plugins.json'), JSON.stringify({ plugins: { 'meuplugin@m': [{ installPath: inst }] } }));
  // plugin sincronizado (duas geracoes do mesmo plugin)
  for (const id of ['id1', 'id1~g3']) {
    const dir = path.join(c, 'plugins', 'synced', 'bucket', id);
    mk(path.join(dir, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'engineering' }));
    mk(path.join(dir, 'skills', 'debug', 'SKILL.md'), skillMd('debug', 'Depura'));
  }
  // skill sincronizada e lixeira
  mk(path.join(c, 'skills', 'synced', 'bkt', 'docx', 'SKILL.md'), skillMd('docx', 'Word'));
  mk(path.join(c, 'plugins', '.trash', 'x', 'skills', 'velha', 'SKILL.md'), skillMd('velha', 'nao deve aparecer'));

  const list = discover(proj, home);
  const names = list.map((s) => s.name);
  for (const n of ['deploy', 'meuplugin:fmt', 'engineering:debug', 'anthropic-skills:docx', 'init']) assert.ok(names.includes(n), n);
  assert.strictEqual(names.filter((n) => n === 'engineering:debug').length, 1);
  assert.ok(!names.some((n) => /velha/.test(n)));
  assert.strictEqual(list.find((s) => s.name === 'deploy').group, 'Projeto');
});

test('computador sem nenhuma skill nao quebra (so as internas)', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'vazio-'));
  const list = discover(null, home);
  assert.ok(list.length > 0 && list.every((s) => s.source === 'interna'));
});

test('transcrito: detecta skill chamada pelo Claude e comando digitado, ignora comandos internos e subagentes', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tr-')), 's.jsonl');
  const L = (o) => JSON.stringify(o) + '\n';
  fs.writeFileSync(f,
    L({ type: 'assistant', message: { id: 'a', model: 'm', usage: {}, content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'frontend-design:frontend-design' } }] } }) +
    L({ type: 'assistant', message: { id: 'b', model: 'm', usage: {}, content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'frontend-design:frontend-design' } }] } }) +
    L({ type: 'user', message: { content: '<command-name>/code-review</command-name>\n<command-args></command-args>' } }) +
    L({ type: 'user', message: { content: '<command-name>/model</command-name>' } }) +
    L({ type: 'assistant', isSidechain: true, message: { id: 'c', model: 'm', usage: {}, content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'de-subagente' } }] } }) +
    L({ type: 'assistant', message: { id: 'd', model: 'm', usage: {}, content: [{ type: 'tool_use', name: 'Read', input: { file_path: 'x' } }] } }));
  const r = new TranscriptReader(f); r.poll();
  const got = Object.fromEntries(r.summary().skills.map((s) => [s.name, s.count]));
  assert.deepStrictEqual(got, { 'frontend-design:frontend-design': 2, 'code-review': 1 });
});

test('esta maquina: descoberta real encontra as skills instaladas', () => {
  const list = discover(null);
  assert.ok(list.length >= 6);
  assert.ok(list.every((s) => s.name && s.group));
});
