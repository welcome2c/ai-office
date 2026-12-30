const { contextBridge, ipcRenderer } = require('electron');
const names = ['state', 'accounts', 'hire', 'update', 'fire', 'send', 'answer', 'stop', 'meet', 'stopMeeting', 'settings', 'pickFolder', 'termOpen', 'termWrite', 'termResize', 'termClose', 'openFolder'];
const api = Object.fromEntries(names.map(n => [n, (...a) => ipcRenderer.invoke('office:' + n, ...a)]));
api.on = cb => { ipcRenderer.on('office', (_, e) => cb(e)); };
contextBridge.exposeInMainWorld('officeAPI', api);
