'use strict';
// Procura versoes novas nas Releases do GitHub. Nada e baixado nem instalado sem o usuario pedir.
const EVERY = 4 * 60 * 60 * 1000;

function createUpdater({ engine, notify, beforeInstall }) {
  let au = null, state = { status: 'idle' };
  const set = (next) => { state = next; notify(state); };
  const check = () => {
    // uma nova consulta nao pode apagar um download em andamento ou pronto
    if (state.status !== 'downloading' && state.status !== 'ready') au.checkForUpdates().catch(() => { /* sem internet: tenta depois */ });
  };
  return {
    state: () => state,
    start() {
      if (!engine) return;
      au = engine();
      au.autoDownload = false;
      au.autoInstallOnAppQuit = false;
      au.on('update-available', (i) => set({ status: 'available', version: i.version }));
      au.on('download-progress', (p) => set({ ...state, status: 'downloading', percent: Math.round(p.percent) }));
      au.on('update-downloaded', (i) => set({ status: 'ready', version: i.version }));
      // falha ao apenas consultar fica em silencio; falha depois do clique aparece na barra
      au.on('error', (e) => { if (state.status === 'downloading' || state.status === 'ready') set({ status: 'error', version: state.version, message: String((e && e.message) || e) }); });
      check();
      setInterval(check, EVERY).unref();
    },
    download() {
      if (!au || (state.status !== 'available' && state.status !== 'error')) return;
      set({ status: 'downloading', version: state.version, percent: 0 });
      au.downloadUpdate().catch(() => { /* o evento 'error' cuida */ });
    },
    install() {
      if (!au || state.status !== 'ready') return;
      beforeInstall();
      au.quitAndInstall(true, true); // silencioso no Windows e reabre o app
    },
  };
}

module.exports = { createUpdater };
