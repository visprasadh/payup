// Only the local start screen gets these; table pages served by a LAN host do not.
const { contextBridge, ipcRenderer } = require('electron');
if (location.protocol === 'file:') {
  contextBridge.exposeInMainWorld('payup', {
    profile: () => ipcRenderer.invoke('profile'),
    saveName: name => ipcRenderer.invoke('save-name', name),
    host: () => ipcRenderer.invoke('host'),
    join: address => ipcRenderer.invoke('join', address),
    onHosts: cb => ipcRenderer.on('hosts', (_e, list) => cb(list)),
  });
}
