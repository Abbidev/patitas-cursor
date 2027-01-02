const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('panel', {
  alConfigurar: (f) => { ipcRenderer.on('panel', (_e, ...todo) => f(...todo)); },
  alMostrar: (f) => { ipcRenderer.on('mostrar', () => f()); }, pintado: () => ipcRenderer.send('pintado'),
  cambiar: (clave, valor) => ipcRenderer.send('cambiar', clave, valor),
  vestidor: () => ipcRenderer.send('abrir-vestidor'),
  pausar: () => ipcRenderer.send('pausar'), cerrar: () => ipcRenderer.send('cerrar-panel'), salir: () => ipcRenderer.send('salir'),
});
