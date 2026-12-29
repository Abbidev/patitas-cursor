const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('panel', {
  alConfigurar: (f) => { ipcRenderer.on('panel', (_e, c, opciones) => f(c, opciones)); },
  cambiar: (clave, valor) => ipcRenderer.send('cambiar', clave, valor),
  pausar: () => ipcRenderer.send('pausar'), cerrar: () => ipcRenderer.send('cerrar-panel'), salir: () => ipcRenderer.send('salir'),
});
