'use strict';
const { contextBridge, ipcRenderer } = require('electron');
// Minimale, explizite Brücke (kein Node im Renderer): Schlüssel-Dialog + Info.
contextBridge.exposeInMainWorld('nbDesktop', {
  isDesktop: true,
  keyStatus: () => ipcRenderer.invoke('key:status'),
  setKey: (k) => ipcRenderer.invoke('key:set', k),
  clearKey: () => ipcRenderer.invoke('key:clear'),
});
