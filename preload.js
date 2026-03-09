const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  launchApp: (appType) => ipcRenderer.send('launch-app', appType),
  returnToLauncher: () => ipcRenderer.send('return-to-launcher'),
  closeApp: () => ipcRenderer.send('app-close'),
});
