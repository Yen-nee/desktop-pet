const { contextBridge, ipcRenderer } = require('electron');
const subscribe = channel => callback => ipcRenderer.on(channel, (_event, value) => callback(value));
contextBridge.exposeInMainWorld('pet', {
  onSkin: subscribe('skin'), onMotion: subscribe('motion'), onPhrase: subscribe('phrase'), onLiveStatus: subscribe('live-status'),
  dragStart: () => ipcRenderer.send('drag-start'),
  dragEnd: moved => ipcRenderer.send('drag-end', moved), menu: () => ipcRenderer.send('pet-menu')
});
