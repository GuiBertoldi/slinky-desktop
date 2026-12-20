'use strict';
// Junta o payload da barra de status com o resumo do transcrito, sem inventar numeros.

function pick(obj, ...paths) {
  for (const p of paths) {
    let v = obj;
    for (const k of p.split('.')) { v = v == null ? undefined : v[k]; }
    if (v !== undefined && v !== null) return v;
  }
  return null;
}

function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }

// "claude-sonnet-5-5" vira "Sonnet 5.5". Ids fora desse formato voltam como null.
function versionedName(id) {
  const m = /^claude-([a-z]+)-(\d{1,2})(?:-(\d{1,2}))?(?:-\d{8})?(\[1m\])?$/i.exec(id || '');
  if (!m) return null;
  return m[1][0].toUpperCase() + m[1].slice(1) + ' ' + m[2] + (m[3] ? '.' + m[3] : '') + (m[4] ? ' (1M)' : '');
}

function windowFor(modelId, payload) {
  const fromPayload = num(pick(payload, 'context_window.context_window_size'));
  if (fromPayload) return { size: fromPayload, estimated: false };
  if (modelId && /\[1m\]/i.test(modelId)) return { size: 1000000, estimated: true };
  return { size: 200000, estimated: true };
}

function build(payload, transcript, advisor) {
  payload = payload || {};
  const modelId = pick(payload, 'model.id') || (transcript && transcript.model) || null;
  const modelName = versionedName(modelId) || pick(payload, 'model.display_name') || modelId;
  const win = windowFor(modelId, payload);

  let ctxTokens = null, ctxPct = null, ctxSource = null;
  const pPct = num(pick(payload, 'context_window.used_percentage'));
  if (pPct !== null) {
    ctxPct = pPct; ctxSource = 'status';
    ctxTokens = Math.round(win.size * pPct / 100);
  } else if (transcript && transcript.context !== null) {
    ctxTokens = transcript.context;
    ctxPct = Math.min(100, ctxTokens / win.size * 100);
    ctxSource = 'transcript';
  }

  const rl = pick(payload, 'rate_limits') || {};
  const plan = {
    fiveHour: num(pick(rl, 'five_hour.used_percentage')),
    sevenDay: num(pick(rl, 'seven_day.used_percentage')),
    fiveHourReset: pick(rl, 'five_hour.resets_at'),
    sevenDayReset: pick(rl, 'seven_day.resets_at'),
  };

  return {
    modelId, modelName, advisor: advisor || null,
    ctx: { tokens: ctxTokens, pct: ctxPct, window: win.size, windowEstimated: win.estimated, source: ctxSource },
    plan,
    cost: num(pick(payload, 'cost.total_cost_usd')),
    totals: transcript ? transcript.totals : null,
    skillsUsed: transcript ? transcript.skills || [] : [],
    sessionId: pick(payload, 'session_id'),
    hasPayload: Object.keys(payload).length > 0,
  };
}

// Quanto da franquia (em pontos percentuais) a sessao consumiu desde que o app a abriu.
// A franquia e da conta toda, entao outras sessoes simultaneas entram na conta. Se a janela
// de 5 horas reinicia (o valor cai), o que veio depois conta a partir de zero.
class PlanTracker {
  constructor() { this.prev = { fiveHour: null, sevenDay: null }; this.acc = { fiveHour: 0, sevenDay: 0 }; }
  update(plan) {
    for (const k of ['fiveHour', 'sevenDay']) {
      const cur = plan ? plan[k] : null;
      if (typeof cur !== 'number') continue;
      if (this.prev[k] !== null) this.acc[k] += cur >= this.prev[k] ? cur - this.prev[k] : cur;
      this.prev[k] = cur;
    }
  }
  value() {
    return {
      fiveHour: this.prev.fiveHour === null ? null : this.acc.fiveHour,
      sevenDay: this.prev.sevenDay === null ? null : this.acc.sevenDay,
    };
  }
}

module.exports = { build, pick, versionedName, PlanTracker };
