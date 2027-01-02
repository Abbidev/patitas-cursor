// Escucha la rueda y si se aprieta una tecla, con Raw Input: solo lee, no se mete en el camino.
// Del teclado avisa que hubo una pulsacion y si fue el espacio, para que la mascota toque el suyo. Para no contar de nuevo una
// tecla mantenida recuerda cuales estan apretadas en este momento, y las olvida al soltarlas. Nada de eso se guarda ni sale de aca.
const koffi = require('koffi');
const user32 = koffi.load('user32.dll');
koffi.struct('RAWINPUTDEVICE', { pagina: 'uint16_t', uso: 'uint16_t', flags: 'uint32_t', ventana: 'intptr_t' });
const RegisterRawInputDevices = user32.func('bool __stdcall RegisterRawInputDevices(RAWINPUTDEVICE* d, uint32_t n, uint32_t tam)');
const GetRawInputData = user32.func('uint32_t __stdcall GetRawInputData(intptr_t h, uint32_t cmd, _Out_ uint8_t* datos, _Inout_ uint32_t* tam, uint32_t cab)');

module.exports = function escuchar(ventana, alGirar, alEscribir) {
  const hwnd = ventana.getNativeWindowHandle().readBigInt64LE();
  const datos = Buffer.alloc(128), apretadas = new Set();
  ventana.hookWindowMessage(0x00ff, (_w, l) => { // WM_INPUT
    const tam = [datos.length];
    const n = GetRawInputData(l.readBigInt64LE(), 0x10000003, datos, tam, 24);
    if (n < 32 || n > datos.length) return;
    if (datos.readUInt32LE(0) === 1) { // teclado: el bit 0 de las banderas es "solto"
      const apreto = !(datos.readUInt16LE(26) & 1);
      const tecla = datos.readUInt16LE(30) | (datos.readUInt16LE(26) & 2) << 15; // ese bit distingue la tecla derecha de la izquierda
      datos.fill(0);
      if (!apreto) apretadas.delete(tecla);
      else if (!apretadas.has(tecla)) { apretadas.add(tecla); alEscribir(tecla === 0x20); } // mantenida, Windows la repite: cuenta una sola vez
      return;
    }
    if (datos.readUInt32LE(0) !== 0) return;
    if (datos.readUInt16LE(28) & 0x0400) alGirar(datos.readInt16LE(30) / 120);
  });
  // Devuelve como prender y apagar cada escucha: apagada, Windows no le manda nada de eso a la app
  const pedir = (uso, si) => RegisterRawInputDevices([{ pagina: 1, uso, flags: si ? 0x100 : 1, ventana: si ? hwnd : 0 }], 1, koffi.sizeof('RAWINPUTDEVICE'));
  let conTeclas = false;
  return (rueda, teclas) => {
    const ok = pedir(2, rueda);
    if (teclas !== conTeclas) { conTeclas = teclas; apretadas.clear(); pedir(6, teclas); }
    return ok;
  };
};
