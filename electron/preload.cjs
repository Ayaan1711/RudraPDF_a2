const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('openPdfDesktop', {
  openFile: () => ipcRenderer.invoke('open-local-pdf'),
  saveFile: (bytes, defaultName) => ipcRenderer.invoke('save-local-pdf', { bytes, defaultName }),
  onOpen: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('open-pdf', listener);
    return () => ipcRenderer.removeListener('open-pdf', listener);
  },
  onSave: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('save-pdf', listener);
    return () => ipcRenderer.removeListener('save-pdf', listener);
  },
});
