const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('aestmo', {
  defaultFolder: () => ipcRenderer.invoke('defaultFolder'),
  pickFolder: () => ipcRenderer.invoke('pickFolder'),
  write: (root, parts, name, buf) => ipcRenderer.invoke('write', root, parts, name, buf),
  read: (root, parts) => ipcRenderer.invoke('read', root, parts),
  list: (root, parts) => ipcRenderer.invoke('list', root, parts),
  openPanel: (platform, account, url) => ipcRenderer.invoke('openPanel', platform, account, url),
  removeFile: (root, parts, name) => ipcRenderer.invoke('removeFile', root, parts, name),
  copyAll: (from, to) => ipcRenderer.invoke('copyAll', from, to),
  exists: root => ipcRenderer.invoke('exists', root),
  openFolder: (root, parts) => ipcRenderer.invoke('openFolder', root, parts),
  version: () => ipcRenderer.invoke('version'),
  checkUpdate: () => ipcRenderer.invoke('checkUpdate'),
  installUpdate: () => ipcRenderer.invoke('installUpdate'),
  onUpdate: cb => ipcRenderer.on('update', (e, d) => cb(d))
});
