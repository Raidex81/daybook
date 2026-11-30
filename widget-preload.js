// The desktop widget's whole API: receive the list, open Yliop on a page, hide the widget.
'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('ywidget', {
  ready: () => ipcRenderer.invoke('widgetwin:ready'),
  open: (hash, action) => ipcRenderer.invoke('widgetwin:open', { hash, action }),
  hide: () => ipcRenderer.invoke('widgetwin:hide'),
  onFeed: (cb) => ipcRenderer.on('widget:feed', (_e, f) => cb(f))
});
