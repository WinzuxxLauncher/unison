const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('unison', { open: (url) => ipcRenderer.invoke('open', url) });
