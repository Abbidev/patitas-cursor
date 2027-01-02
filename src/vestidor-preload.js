const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('vestidor', {
  alConfigurar: (f) => { ipcRenderer.on('vestidor', (_e, c, catalogo) => f(c, catalogo)); },
  alAbrir: (f) => { ipcRenderer.on('abrir', () => f()); },
  pintado: () => ipcRenderer.send('pintado'),
  guardar: (cosmeticos) => ipcRenderer.send('vestir', cosmeticos),
  atrapar: () => ipcRenderer.send('atrapar'), soltar: (x, y) => ipcRenderer.send('soltar', x, y), cerrar: () => ipcRenderer.send('cerrar-vestidor'),
});
