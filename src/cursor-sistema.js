// Cambia y restaura el cursor de Windows. No toca el registro:
// el cambio dura hasta restaurarlo o cerrar sesion.
const koffi = require('koffi');
const fs = require('fs');
const path = require('path');
const os = require('os');

const user32 = koffi.load('user32.dll');
const LoadCursorFromFileW = user32.func('void* __stdcall LoadCursorFromFileW(str16 ruta)');
const SetSystemCursor = user32.func('bool __stdcall SetSystemCursor(void* cursor, uint32_t id)');
const SystemParametersInfoW = user32.func('bool __stdcall SystemParametersInfoW(uint32_t a, uint32_t b, void* c, uint32_t d)');

const SPI_SETCURSORS = 0x57;
// flecha, texto, espera, cruz, flecha arriba, redimensionar x5, prohibido, mano, cargando, ayuda
const IDS = [32512, 32513, 32514, 32515, 32516, 32642, 32643, 32644, 32645, 32646, 32648, 32649, 32650, 32651];

// Archivo .cur de 32x32 con un punto rosa en el centro, o vacio.
function crearCur(conPunto) {
  const N = 32, pix = N * N * 4, mask = N * 4;
  const b = Buffer.alloc(22 + 40 + pix + mask);
  b.writeUInt16LE(2, 2); b.writeUInt16LE(1, 4);
  b[6] = N; b[7] = N;
  b.writeUInt16LE(16, 10); b.writeUInt16LE(16, 12);
  b.writeUInt32LE(40 + pix + mask, 14); b.writeUInt32LE(22, 18);
  b.writeUInt32LE(40, 22); b.writeInt32LE(N, 26); b.writeInt32LE(N * 2, 30);
  b.writeUInt16LE(1, 34); b.writeUInt16LE(32, 36); b.writeUInt32LE(pix + mask, 42);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.hypot(x - 16, y - 16);
    const o = 62 + ((N - 1 - y) * N + x) * 4;
    if (conPunto && d < 4.6) {
      const [r, g, bl] = d < 3 ? [255, 92, 138] : [255, 255, 255];
      b[o] = bl; b[o + 1] = g; b[o + 2] = r;
      b[o + 3] = Math.round(255 * Math.min(1, 4.6 - d));
    }
  }
  b.fill(0xff, 62 + pix);
  return b;
}

function ocultar(conPunto) {
  const ruta = path.join(os.tmpdir(), `gatito-${conPunto ? 'punto' : 'vacio'}.cur`);
  fs.writeFileSync(ruta, crearCur(conPunto));
  let ok = true;
  for (const id of IDS) {
    const c = LoadCursorFromFileW(ruta); // SetSystemCursor destruye el handle: uno por id
    ok = !!c && SetSystemCursor(c, id) && ok;
  }
  return ok;
}

const restaurar = () => SystemParametersInfoW(SPI_SETCURSORS, 0, null, 0);

module.exports = { ocultar, restaurar };
