'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const on = (ch, cb) => {
  const h = (_e, ...a) => cb(...a);
  ipcRenderer.on(ch, h);
  return () => ipcRenderer.removeListener(ch, h);
};

contextBridge.exposeInMainWorld('desk', {
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (c) => ipcRenderer.invoke('config:save', c),
  pickFolder: () => ipcRenderer.invoke('dialog:folder'),
  pickFile: () => ipcRenderer.invoke('dialog:file'),
  setClaudePath: (p) => ipcRenderer.invoke('claude:set-path', p),
  pathStat: (p) => ipcRenderer.invoke('path:stat', p),
  pathForFile: (f) => webUtils.getPathForFile(f),
  listSkills: (cwd) => ipcRenderer.invoke('skills:list', cwd),
  openTab: (opts) => ipcRenderer.invoke('tab:open', opts),
  closeTab: (id) => ipcRenderer.send('tab:close', id),
  moveTab: (id, target) => ipcRenderer.invoke('tab:move', id, target),
  setSkillState: (id, st) => ipcRenderer.send('tab:skills', id, st),
  attachInfo: (id) => ipcRenderer.invoke('tab:attach-info', id),
  newWindow: (opts) => ipcRenderer.invoke('win:new', opts),
  windowInfo: () => ipcRenderer.invoke('win:info'),
  setOverlay: (o) => ipcRenderer.send('win:overlay', o),
  write: (id, data) => ipcRenderer.send('pty:write', id, data),
  resize: (id, c, r) => ipcRenderer.send('pty:resize', id, c, r),
  readClipboard: () => ipcRenderer.invoke('clip:read'),
  writeClipboard: (t) => ipcRenderer.send('clip:write', t),
  onData: (cb) => on('pty:data', cb),
  onActivity: (cb) => on('activity', cb),
  onExit: (cb) => on('pty:exit', cb),
  onMetrics: (cb) => on('metrics', cb),
  onRelease: (cb) => on('tab:release', cb),
  onAdopt: (cb) => on('tab:adopt', cb),
  onConfig: (cb) => on('config:changed', cb),
  onCloseConfirm: (cb) => on('close:confirm', cb),
  getUpdate: () => ipcRenderer.invoke('update:get'),
  downloadUpdate: () => ipcRenderer.send('update:download'),
  installUpdate: () => ipcRenderer.send('update:install'),
  onUpdate: (cb) => on('update:state', cb),
  answerClose: (ok) => ipcRenderer.send('close:answer', ok),
  onWindows: (cb) => on('windows:changed', cb),
});
