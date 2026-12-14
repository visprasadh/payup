// Only the local start screen gets these; table pages served by a LAN host do not.
const { contextBridge, ipcRenderer } = require('electron');
if (location.protocol === 'file:' && location.pathname.endsWith('/launcher.html')) {
  contextBridge.exposeInMainWorld('payup', {
    profile: () => ipcRenderer.invoke('profile'),
    saveName: name => ipcRenderer.invoke('save-name', name),
    host: () => ipcRenderer.invoke('host'),
    join: address => ipcRenderer.invoke('join', address),
    joinOnline: code => ipcRenderer.invoke('join-online', code),
    onHosts: cb => ipcRenderer.on('hosts', (_e, list) => cb(list)),
  });
}
