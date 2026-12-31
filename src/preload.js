const { contextBridge, ipcRenderer } = require('electron');
const koffi = require('koffi');

const user32 = koffi.load('user32.dll');
koffi.struct('POINT', { x: 'int32_t', y: 'int32_t' });
const GetCursorPos = user32.func('bool __stdcall GetCursorPos(_Out_ POINT* p)');
const GetAsyncKeyState = user32.func('int16_t __stdcall GetAsyncKeyState(int tecla)');
const GetSystemMetrics = user32.func('int __stdcall GetSystemMetrics(int i)');

// bit alto: apretado ahora; bit bajo: apretado desde la ultima consulta (clicks muy cortos)
const tecla = (k) => (GetAsyncKeyState(k) & 0x8001) !== 0;

contextBridge.exposeInMainWorld('nativo', {
  posicion() { const p = {}; return GetCursorPos(p) ? { x: p.x, y: p.y } : null; },
  botones() {
    const a = tecla(1), b = tecla(2), medio = tecla(4);
    return GetSystemMetrics(23) ? { izq: b, der: a, medio } : { izq: a, der: b, medio };
  },
  listo: () => ipcRenderer.send('listo'),
  alGirarRueda: (f) => ipcRenderer.on('rueda', (_e, n) => f(n)),
  alEscribir: (f) => ipcRenderer.on('tecla', (_e, espacio) => f(espacio)),
  alAparecer: (f) => ipcRenderer.on('aparecer', (_e, x, y) => f(x, y)),
  alConfigurar: (f) => ipcRenderer.on('config', (_e, c) => f(c)),
});
