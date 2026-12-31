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

// Los punteros, en una grilla de 32x32. Cada uno devuelve la distancia a su borde (negativa adentro) y donde hace click.
const FLECHA = [[3, 3], [3, 22], [7.6, 17.8], [10.8, 25], [14.2, 23.5], [11, 16.4], [17, 16.2]];
function aFlecha(x, y) {
  let d = 1e9, dentro = false;
  FLECHA.forEach(([ax, ay], i) => {
    const [bx, by] = FLECHA[(i + 1) % FLECHA.length], ex = bx - ax, ey = by - ay;
    const u = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)));
    d = Math.min(d, Math.hypot(x - ax - ex * u, y - ay - ey * u));
    if (ay > y !== by > y && x < ax + ex * (y - ay) / ey) dentro = !dentro;
  });
  return dentro ? -d : d;
}
const BLANCO = [255, 255, 255], TINTE = null; // TINTE: ahi va el color elegido
const PUNTEROS = {
  redondo: { click: [16, 16], distancia: (x, y) => Math.hypot(x - 16, y - 16) - 5.2, dentro: TINTE, borde: BLANCO },
  flecha: { click: [2, 2], distancia: aFlecha, dentro: BLANCO, borde: TINTE },
  no: { click: [16, 16], distancia: () => 99, dentro: BLANCO, borde: BLANCO },
};
const BORDE = 2;

// Archivo .cur con el dibujo en 32, 48 y 64 pixeles, para que se vea nitido con cualquier escala de pantalla.
function crearCur(nombre, escala = 1, color = '#ff5c8a') {
  const tinte = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const g = Math.min(escala, 1.2); // mas grande no entra en el cuadro que usa Windows
  const p = PUNTEROS[nombre] ?? PUNTEROS.redondo, tams = [32, 48, 64], dentro = p.dentro ?? tinte, borde = p.borde ?? tinte;
  const cab = Buffer.alloc(6 + 16 * tams.length), partes = [cab];
  cab.writeUInt16LE(2, 2); cab.writeUInt16LE(tams.length, 4);
  let desde = cab.length;
  tams.forEach((N, n) => {
    const pix = N * N * 4, mask = Math.ceil(N / 32) * 4 * N, b = Buffer.alloc(40 + pix + mask), e = 6 + 16 * n, k = N / 32;
    cab[e] = cab[e + 1] = N;
    cab.writeUInt16LE(Math.round(p.click[0] * k), e + 4); cab.writeUInt16LE(Math.round(p.click[1] * k), e + 6);
    cab.writeUInt32LE(b.length, e + 8); cab.writeUInt32LE(desde, e + 12); desde += b.length;
    b.writeUInt32LE(40, 0); b.writeInt32LE(N, 4); b.writeInt32LE(N * 2, 8);
    b.writeUInt16LE(1, 12); b.writeUInt16LE(32, 14); b.writeUInt32LE(pix + mask, 20);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const [cx, cy] = p.click, d = p.distancia(((x + 0.5) / k - cx) / g + cx, ((y + 0.5) / k - cy) / g + cy) * g * k, o = 40 + ((N - 1 - y) * N + x) * 4;
      const alfa = Math.max(0, Math.min(1, BORDE * g * k - d + 0.5)), m = Math.max(0, Math.min(1, d + 0.5)); // m: 0 adentro, 1 en el borde
      if (alfa) { for (let c = 0; c < 3; c++) b[o + 2 - c] = dentro[c] + (borde[c] - dentro[c]) * m; b[o + 3] = Math.round(255 * alfa); }
    }
    b.fill(0xff, 40 + pix); partes.push(b);
  });
  return Buffer.concat(partes);
}

function ocultar(puntero, escala, color) {
  const ruta = path.join(os.tmpdir(), `patitas-${puntero}.cur`);
  fs.writeFileSync(ruta, crearCur(puntero, escala, color));
  let ok = true;
  for (const id of IDS) {
    const c = LoadCursorFromFileW(ruta); // SetSystemCursor destruye el handle: uno por id
    ok = !!c && SetSystemCursor(c, id) && ok;
  }
  return ok;
}

const restaurar = () => SystemParametersInfoW(SPI_SETCURSORS, 0, null, 0);

module.exports = { ocultar, restaurar, crearCur };
