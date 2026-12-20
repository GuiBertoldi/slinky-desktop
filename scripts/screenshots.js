'use strict';
// Gera os prints do README com DADOS FICTICIOS: projetos de demonstracao, metricas e skills inventadas.
// Uso: node_modules/.bin/electron scripts/screenshots.js     (saida: docs/screenshots)
// No Linux, defina SLINKY_TEST_EXE=/bin/bash.
process.env.SLINKY_TEST_EXE = process.env.SLINKY_TEST_EXE || 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');

const root = path.join(os.tmpdir(), 'slinky-prints'); fs.rmSync(root, { recursive: true, force: true });
const demo = path.join(path.parse(os.tmpdir()).root, 'slinky-demo');   // pasta neutra, sem usuario no caminho
const claudeDir = path.join(root, 'claude-config'), ud = path.join(root, 'app');
process.env.CLAUDE_CONFIG_DIR = claudeDir;
app.setPath('userData', ud);

const projects = ['loja-online', 'api-pedidos', 'blog-pessoal', 'app-financas'].map((n) => ({ name: n, path: path.join(demo, n) }));
for (const p of projects) fs.mkdirSync(p.path, { recursive: true });
const skills = { 'revisar-codigo': 'Revisa mudancas em busca de bugs e problemas de seguranca.', 'gerar-testes': 'Cria testes automatizados para o codigo selecionado.', 'escrever-docs': 'Escreve README e documentacao tecnica.', 'otimizar-sql': 'Analisa e melhora consultas SQL lentas.' };
for (const [n, d] of Object.entries(skills)) {
  const dir = path.join(projects[0].path, '.claude', 'skills', n); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'SKILL.md'), `---\nname: ${n}\ndescription: ${d}\n---\n\n${d}\n`);
}
fs.mkdirSync(claudeDir, { recursive: true });
fs.writeFileSync(path.join(claudeDir, 'settings.json'), JSON.stringify({ advisorModel: 'opus' }));
fs.mkdirSync(ud, { recursive: true });
fs.writeFileSync(path.join(ud, 'config.json'), JSON.stringify({
  favorites: projects.slice(0, 3), theme: 'light',
  recents: [projects[3], { name: 'scripts-utilitarios', path: path.join(demo, 'scripts-utilitarios') }],
}));
fs.mkdirSync(path.join(demo, 'scripts-utilitarios'), { recursive: true });

// conversa de demonstracao (tokens e uma skill em uso)
const SID = '00000000-demo-0000-0000-000000000001';
const tdir = path.join(claudeDir, 'projects', 'demo'); fs.mkdirSync(tdir, { recursive: true });
const asst = (id, u, content) => JSON.stringify({ type: 'assistant', uuid: 'u' + id, message: { id, model: 'claude-sonnet-5-5', usage: u, content } }) + '\n';
fs.writeFileSync(path.join(tdir, SID + '.jsonl'),
  asst('a', { input_tokens: 2400, cache_creation_input_tokens: 18200, cache_read_input_tokens: 41000, output_tokens: 1900 }, [{ type: 'tool_use', name: 'Skill', input: { skill: 'revisar-codigo' } }]) +
  asst('b', { input_tokens: 900, cache_creation_input_tokens: 5100, cache_read_input_tokens: 96000, output_tokens: 2600 }, []));

require('../src/main.js');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = process.env.SHOT_DIR || path.join(__dirname, '..', 'docs', 'screenshots'); fs.mkdirSync(OUT, { recursive: true });

const payload = (five, seven) => ({
  session_id: SID, model: { id: 'claude-sonnet-5-5', display_name: 'Sonnet 5.5' },
  context_window: { used_percentage: 34, context_window_size: 200000 },
  rate_limits: { five_hour: { used_percentage: five, resets_at: Math.floor(Date.now() / 1000) + 7200 }, seven_day: { used_percentage: seven, resets_at: Math.floor(Date.now() / 1000) + 3 * 86400 } },
  cost: { total_cost_usd: 1.84 },
});
const SCREEN = '\x1b[2J\x1b[H' +
  '\x1b[38;5;110m>\x1b[0m adicione um filtro por data na lista de pedidos\r\n\r\n' +
  '\x1b[32m●\x1b[0m Vou começar lendo o componente da lista e a rota que busca os pedidos.\r\n\r\n' +
  '\x1b[32m●\x1b[0m Read(src/pedidos/ListaPedidos.jsx)\r\n  \x1b[2m⎿  142 linhas lidas\x1b[0m\r\n' +
  '\x1b[32m●\x1b[0m Read(src/api/pedidos.js)\r\n  \x1b[2m⎿  58 linhas lidas\x1b[0m\r\n\r\n' +
  '\x1b[32m●\x1b[0m Update(src/pedidos/ListaPedidos.jsx)\r\n  \x1b[2m⎿  \x1b[32m+ 24\x1b[0m\x1b[2m linhas, \x1b[31m- 3\x1b[0m\x1b[2m linhas\x1b[0m\r\n\r\n' +
  '\x1b[32m●\x1b[0m Pronto. Adicionei dois campos de data (de / até) acima da tabela e passei os\r\n  valores para a API como parâmetros. Sem datas, a lista continua igual.\r\n\r\n' +
  '\x1b[2m  (conteúdo ilustrativo, usado só nas imagens de demonstração)\x1b[0m\r\n\r\n\x1b[38;5;110m>\x1b[0m ';

app.whenReady().then(async () => {
  const out = { shots: [] };
  try {
    await wait(2500);
    const w = BrowserWindow.getAllWindows()[0]; w.setBounds({ x: 0, y: 0, width: 1440, height: 900 });
    const run = (js) => w.webContents.executeJavaScript(js);
    const shot = async (n) => { fs.writeFileSync(path.join(OUT, n), (await w.webContents.capturePage()).toPNG()); out.shots.push(n); };
    const theme = async (t) => { await run(`config.theme = ${JSON.stringify(t)}; applyTheme();`); await wait(400); };   // usa o proprio seletor de tema do app

    await theme('light'); await wait(500); await shot('01-inicio-claro.png');
    await theme('dark'); await wait(300); await shot('01-inicio-escuro.png');

    await run(`openFolder(${JSON.stringify(projects[0].path)}, 'new', 'loja-online')`); await wait(3500);
    const id = await run('active');
    const sf = path.join(ud, 'status', id + '.json'); fs.mkdirSync(path.dirname(sf), { recursive: true });
    fs.writeFileSync(sf, JSON.stringify(payload(22, 41))); await wait(3500);
    fs.writeFileSync(sf, JSON.stringify(payload(25, 42))); await wait(3500);
    const draw = () => run(`(() => { const t = tabs.get(active); t.term.reset(); t.term.write(${JSON.stringify(SCREEN)}); })()`);
    await run(`document.querySelector('[aria-label="Minimizar Sessão"]').click()`);   // mostra a lista de skills sem rolar
    await theme('dark'); await draw(); await wait(800);
    await shot('02-sessao-escuro.png');
    await theme('light'); await draw(); await wait(600);
    await shot('03-sessao-claro.png');

    await theme('dark'); await draw();
    await w.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'K', modifiers: ['control'] }); await wait(900);
    await shot('04-skills-escuro.png');
    await w.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); await wait(400);
  } catch (e) { out.error = String(e && e.stack || e); }
  console.log('SHOTS=' + JSON.stringify(out));
  app.exit(0);
});
