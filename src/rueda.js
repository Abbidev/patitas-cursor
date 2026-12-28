// Escucha la rueda con Raw Input: solo lee, no se mete en el camino del mouse.
const koffi = require('koffi');
const user32 = koffi.load('user32.dll');
koffi.struct('RAWINPUTDEVICE', { pagina: 'uint16_t', uso: 'uint16_t', flags: 'uint32_t', ventana: 'intptr_t' });
const RegisterRawInputDevices = user32.func('bool __stdcall RegisterRawInputDevices(RAWINPUTDEVICE* d, uint32_t n, uint32_t tam)');
const GetRawInputData = user32.func('uint32_t __stdcall GetRawInputData(intptr_t h, uint32_t cmd, _Out_ uint8_t* datos, _Inout_ uint32_t* tam, uint32_t cab)');

module.exports = function escucharRueda(ventana, alGirar) {
  const hwnd = ventana.getNativeWindowHandle().readBigInt64LE();
  const datos = Buffer.alloc(128);
  ventana.hookWindowMessage(0x00ff, (_w, l) => { // WM_INPUT
    const tam = [datos.length];
    const n = GetRawInputData(l.readBigInt64LE(), 0x10000003, datos, tam, 24);
    if (n < 32 || n > datos.length || datos.readUInt32LE(0) !== 0) return;
    if (datos.readUInt16LE(28) & 0x0400) alGirar(datos.readInt16LE(30) / 120);
  });
  // Devuelve como prender y apagar la escucha: apagada, Windows no le manda nada del mouse a la app
  return (prendida) => RegisterRawInputDevices([{ pagina: 1, uso: 2, flags: prendida ? 0x100 : 1, ventana: prendida ? hwnd : 0 }], 1, koffi.sizeof('RAWINPUTDEVICE'));
};
