// Exposes a small, fixed API to the sandboxed renderer. Nothing else crosses over.
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const call = (ch) => (...args) => ipcRenderer.invoke(ch, ...args);

contextBridge.exposeInMainWorld('daybook', {
  loadData: call('store:load'),
  saveData: call('store:save'),
  getSession: call('session:get'),
  setSession: call('session:set'),
  clearSession: call('session:clear'),
  saveFile: call('file:save'),
  saveMany: call('file:saveMany'),
  openJson: call('file:openJson'),
  saveWorkbook: call('file:saveWorkbook'),
  openBackups: call('file:openBackups'),
  print: call('print:page'),
  printPdf: call('print:pdf'),
  openExternal: call('shell:open'),
  info: call('app:info'),
  checkUpdate: call('update:check'),
  getUpdate: call('update:get'),
  installUpdate: call('update:install'),
  onUpdate: (cb) => { const fn = (_e, s) => cb(s); ipcRenderer.on('update:status', fn); return () => ipcRenderer.removeListener('update:status', fn); }
});
