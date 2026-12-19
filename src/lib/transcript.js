'use strict';
// Leitor somente-leitura e incremental dos transcritos (.jsonl) do Claude Code.
const fs = require('fs');

// comandos do proprio Claude Code que nao sao skills
const BUILTIN_CMDS = new Set(['model', 'clear', 'compact', 'usage', 'advisor', 'help', 'agents', 'config', 'context', 'cost', 'resume', 'status', 'exit', 'fast', 'mcp', 'plugin', 'permissions', 'memory']);

class TranscriptReader {
  constructor(file) {
    this.file = file;
    this.offset = 0;
    this.partial = '';
    this.byId = new Map(); // message.id -> usage (a ultima entrada de cada mensagem vence)
    this.latest = null; // { model, usage } da ultima mensagem do fio principal
    this.skills = new Map(); // nome da skill -> quantas vezes foi usada nesta conversa
  }

  // Le somente os bytes novos. Uma ultima linha incompleta fica guardada para a proxima leitura.
  poll() {
    let st;
    try { st = fs.statSync(this.file); } catch { return false; }
    if (st.size < this.offset) { this.reset(); }
    if (st.size === this.offset) return false;
    const fd = fs.openSync(this.file, 'r');
    try {
      const len = st.size - this.offset;
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, this.offset);
      this.offset = st.size;
      this.feed(buf.toString('utf8'));
    } finally { fs.closeSync(fd); }
    return true;
  }

  reset() { this.offset = 0; this.partial = ''; this.byId.clear(); this.latest = null; this.skills.clear(); }

  useSkill(name) {
    if (typeof name !== 'string' || !name.trim()) return;
    const n = name.trim().replace(/^\//, '');
    this.skills.set(n, (this.skills.get(n) || 0) + 1);
  }

  // Skills chamadas pelo Claude (ferramenta Skill) ou digitadas pelo usuario (/nome).
  scanSkills(o) {
    const c = o.message && o.message.content;
    if (o.type === 'assistant' && Array.isArray(c)) {
      for (const b of c) if (b && b.type === 'tool_use' && b.name === 'Skill' && b.input) this.useSkill(b.input.skill);
    } else if (o.type === 'user' && !o.isSidechain && !o.isMeta) {
      const text = typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => (b && b.text) || '').join('\n') : '';
      const m = /<command-name>\s*\/?([^<\s]+)\s*<\/command-name>/.exec(text);
      if (m && !BUILTIN_CMDS.has(m[1])) this.useSkill(m[1]);
    }
  }

  feed(text) {
    const data = this.partial + text;
    const lines = data.split('\n');
    this.partial = lines.pop(); // pode estar pela metade
    for (const line of lines) this.consume(line);
  }

  consume(line) {
    if (!line.trim()) return;
    let o;
    try { o = JSON.parse(line); } catch { return; }
    if (!o.isSidechain) this.scanSkills(o);
    if (o.type !== 'assistant' || o.isSidechain) return;
    const m = o.message;
    if (!m || !m.usage || !m.model || m.model === '<synthetic>') return;
    const key = m.id || o.uuid;
    this.byId.set(key, m.usage);
    this.latest = { model: m.model, usage: m.usage };
  }

  summary() {
    const t = { input: 0, output: 0, cacheRead: 0, cacheCreate: 0 };
    for (const u of this.byId.values()) {
      t.input += u.input_tokens || 0;
      t.output += u.output_tokens || 0;
      t.cacheRead += u.cache_read_input_tokens || 0;
      t.cacheCreate += u.cache_creation_input_tokens || 0;
    }
    let context = null;
    if (this.latest) {
      const u = this.latest.usage;
      context = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
    }
    const skills = [...this.skills].map(([name, count]) => ({ name, count }));
    return { model: this.latest ? this.latest.model : null, context, totals: t, messages: this.byId.size, skills };
  }
}

module.exports = { TranscriptReader };
