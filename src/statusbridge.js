'use strict';
// Executado pelo Claude Code como "statusLine". Salva o JSON recebido para o app ler
// e devolve uma linha curta para o rodape do proprio Claude.
const fs = require('fs');
const path = require('path');

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  let p = {};
  try { p = JSON.parse(raw); } catch { /* ignora */ }
  const dir = process.env.SLINKY_STATUS_DIR;
  const tab = process.env.SLINKY_TAB;
  // Chamado tambem pelos hooks (o Claude comecou, parou ou pede permissao). Aqui nada pode ir para a
  // saida: o Claude Code juntaria o texto a conversa.
  if (p.hook_event_name) {
    if (dir && tab) {
      try {
        fs.mkdirSync(dir, { recursive: true });
        const tmp = path.join(dir, tab + '.' + process.pid + '.tmp');
        fs.writeFileSync(tmp, JSON.stringify({ event: p.hook_event_name }));
        fs.renameSync(tmp, path.join(dir, tab + '.state'));
      } catch { /* sem indicador */ }
    }
    return;
  }
  if (dir && tab) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const tmp = path.join(dir, tab + '.tmp');
      fs.writeFileSync(tmp, JSON.stringify(p));
      fs.renameSync(tmp, path.join(dir, tab + '.json'));
    } catch { /* o app mostra "indisponivel" */ }
  }
  const name = (p.model && (p.model.display_name || p.model.id)) || 'Claude';
  const pct = p.context_window && typeof p.context_window.used_percentage === 'number'
    ? ' | ctx ' + Math.round(p.context_window.used_percentage) + '%' : '';
  process.stdout.write(name + pct);
});
