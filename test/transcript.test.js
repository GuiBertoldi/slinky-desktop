'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { TranscriptReader } = require('../src/lib/transcript');
const { build, PlanTracker } = require('../src/lib/metrics');

const line = (o) => JSON.stringify(o) + '\n';
const asst = (id, model, u, extra = {}) => line({ type: 'assistant', uuid: 'u' + id, message: { id, model, usage: u }, ...extra });

function tmp(content = '') {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cd-')), 's.jsonl');
  fs.writeFileSync(f, content);
  return f;
}

test('contexto = ultima mensagem do fio principal (soma input + cache), nao acumulado', () => {
  const f = tmp(
    asst('a', 'm1', { input_tokens: 10, cache_read_input_tokens: 1000, cache_creation_input_tokens: 100, output_tokens: 5 }) +
    asst('b', 'm1', { input_tokens: 20, cache_read_input_tokens: 2000, cache_creation_input_tokens: 200, output_tokens: 7 }));
  const r = new TranscriptReader(f); r.poll();
  const s = r.summary();
  assert.strictEqual(s.context, 2220);
  assert.strictEqual(s.totals.output, 12);
  assert.strictEqual(s.totals.input, 30);
});

test('ignora sidechain e modelo sintetico', () => {
  const f = tmp(
    asst('a', 'm1', { input_tokens: 5, output_tokens: 1 }) +
    asst('b', 'sub', { input_tokens: 999, output_tokens: 999 }, { isSidechain: true }) +
    asst('c', '<synthetic>', { input_tokens: 777, output_tokens: 777 }));
  const r = new TranscriptReader(f); r.poll();
  const s = r.summary();
  assert.strictEqual(s.model, 'm1');
  assert.strictEqual(s.totals.input, 5);
});

test('mesma mensagem repetida nao e contada duas vezes', () => {
  const f = tmp(
    asst('a', 'm1', { input_tokens: 1, output_tokens: 2 }) +
    asst('a', 'm1', { input_tokens: 1, output_tokens: 50 }));
  const r = new TranscriptReader(f); r.poll();
  assert.strictEqual(r.summary().totals.output, 50);
  assert.strictEqual(r.summary().messages, 1);
});

test('leitura incremental com ultima linha pela metade', () => {
  const full = asst('b', 'm1', { input_tokens: 4, output_tokens: 4 });
  const f = tmp(asst('a', 'm1', { input_tokens: 1, output_tokens: 1 }) + full.slice(0, 30));
  const r = new TranscriptReader(f); r.poll();
  assert.strictEqual(r.summary().messages, 1);
  fs.appendFileSync(f, full.slice(30));
  r.poll();
  assert.strictEqual(r.summary().messages, 2);
  assert.strictEqual(r.summary().totals.input, 5);
});

test('arquivo que encolhe reinicia a leitura; arquivo ausente nao quebra', () => {
  const f = tmp(asst('a', 'm1', { input_tokens: 1, output_tokens: 1 }) + asst('b', 'm1', { input_tokens: 1, output_tokens: 1 }));
  const r = new TranscriptReader(f); r.poll();
  fs.writeFileSync(f, asst('z', 'm2', { input_tokens: 2, output_tokens: 2 })); // menor que antes
  r.poll();
  assert.strictEqual(r.summary().model, 'm2');
  assert.strictEqual(new TranscriptReader(path.join(os.tmpdir(), 'nao-existe.jsonl')).poll(), false);
});

test('transcrito real (copia): le sem erro e produz numeros coerentes', (t) => {
  const sample = process.env.SAMPLE_JSONL;
  if (!sample || !fs.existsSync(sample)) return t.skip('defina SAMPLE_JSONL com uma copia de um transcrito para rodar'); // opcional
  const r = new TranscriptReader(sample); r.poll();
  const s = r.summary();
  assert.ok(s.messages > 0);
  assert.ok(s.context > 0);
  assert.ok(/^claude-/.test(s.model), s.model);
});

test('metricas: payload manda; sem payload usa transcrito e marca janela como estimada', () => {
  const t = { model: 'claude-sonnet-5-5', context: 50000, totals: { input: 1, output: 1, cacheRead: 0, cacheCreate: 0 } };
  const a = build(null, t, 'opus');
  assert.strictEqual(a.ctx.pct, 25);
  assert.strictEqual(a.ctx.windowEstimated, true);
  assert.strictEqual(a.plan.fiveHour, null);
  assert.strictEqual(a.advisor, 'opus');
  const b = build({ model: { id: 'x', display_name: 'X' }, context_window: { used_percentage: 40, context_window_size: 1000000 }, rate_limits: { five_hour: { used_percentage: 12 } }, cost: { total_cost_usd: 1.5 } }, t, null);
  assert.strictEqual(b.ctx.pct, 40);
  assert.strictEqual(b.ctx.window, 1000000);
  assert.strictEqual(b.ctx.windowEstimated, false);
  assert.strictEqual(b.plan.fiveHour, 12);
  assert.strictEqual(b.cost, 1.5);
});

test('uso do plano por sessao: soma o que subiu desde o inicio e trata reinicio da janela', () => {
  const t = new PlanTracker();
  assert.deepStrictEqual(t.value(), { fiveHour: null, sevenDay: null });
  t.update({ fiveHour: 10, sevenDay: 30 });              // primeira leitura: ainda nao gastou nada
  assert.deepStrictEqual(t.value(), { fiveHour: 0, sevenDay: 0 });
  t.update({ fiveHour: 14, sevenDay: 31 });
  assert.deepStrictEqual(t.value(), { fiveHour: 4, sevenDay: 1 });
  t.update({ fiveHour: 14, sevenDay: 31 });              // repetida: nada muda
  t.update({ fiveHour: null, sevenDay: null });          // leitura ausente: ignora
  assert.deepStrictEqual(t.value(), { fiveHour: 4, sevenDay: 1 });
  t.update({ fiveHour: 3, sevenDay: 32 });               // a janela de 5h reiniciou: conta a partir de zero
  assert.deepStrictEqual(t.value(), { fiveHour: 7, sevenDay: 2 });
});
