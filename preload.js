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
  saveCopy: call('file:saveCopy'),
  unlockCopy: call('file:unlockCopy'),
  lock: { status: call('lock:status'), verify: call('lock:verify'), set: call('lock:set'), off: call('lock:off'), lock: call('lock:lock'), reset: call('lock:reset') },
  saveWorkbook: call('file:saveWorkbook'),
  openBackups: call('file:openBackups'),
  print: call('print:page'),
  printPdf: call('print:pdf'),
  openExternal: call('shell:open'),
  info: call('app:info'),
  checkUpdate: call('update:check'),
  getUpdate: call('update:get'),
  installUpdate: call('update:install'),
  notify: call('notify:show'),
  autoStart: { get: call('autostart:get'), set: call('autostart:set') },
  widget: { get: call('widget:get'), set: call('widget:set'), feed: call('widget:feed'), onChanged: (cb) => { const fn = () => cb(); ipcRenderer.on('widget:changed', fn); return () => ipcRenderer.removeListener('widget:changed', fn); } },
  onAction: (cb) => { const fn = (_e, a) => cb(a); ipcRenderer.on('app:action', fn); return () => ipcRenderer.removeListener('app:action', fn); },
  auth: {
    recoveryStart: (email) => ipcRenderer.invoke('auth:recoveryStart', email),
    recoveryGet: () => ipcRenderer.invoke('auth:recoveryGet'),
    recoveryEnd: () => ipcRenderer.invoke('auth:recoveryEnd'),
    takeLink: () => ipcRenderer.invoke('auth:takeLink'),
    onLink: (cb) => { const fn = () => cb(); ipcRenderer.on('app:authlink', fn); return () => ipcRenderer.removeListener('app:authlink', fn); }
  },
  onNav: (cb) => { const fn = (_e, h) => cb(h); ipcRenderer.on('app:nav', fn); return () => ipcRenderer.removeListener('app:nav', fn); },
  profiles: { list: call('profiles:list'), register: call('profiles:register'), left: call('profiles:left'), switchTo: call('profiles:switch'), forget: call('profiles:forget') },
  gcal: {
    status: call('gcal:status'), connect: call('gcal:connect'), disconnect: call('gcal:disconnect'),
    calendars: call('gcal:calendars'), list: call('gcal:list'), insert: call('gcal:insert'),
    patch: call('gcal:patch'), remove: call('gcal:delete'), upload: call('gcal:upload')
  },
  files: { pick: call('att:pick'), open: call('att:open'), remove: call('att:remove'), has: call('att:has') },
  onUpdate: (cb) => { const fn = (_e, s) => cb(s); ipcRenderer.on('update:status', fn); return () => ipcRenderer.removeListener('update:status', fn); }
});
