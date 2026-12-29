// Avisa cuando un juego toma el mouse: hay algo en pantalla completa y ocultó el cursor.
// Solo consulta a Windows por el cursor y el tamaño de la ventana de adelante: no abre ni lee ningun programa.
// En Valorant: jugando el cursor esta oculto (aunque su posicion siga cambiando) y en los menus se ve.
// Pedir las dos cosas evita que el gato desaparezca al escribir, que en muchas apps tambien oculta el cursor.
const koffi = require('koffi');
const user32 = koffi.load('user32.dll');
koffi.struct('PT_J', { x: 'int32_t', y: 'int32_t' });
koffi.struct('CURSORINFO', { tam: 'uint32_t', flags: 'uint32_t', cursor: 'intptr_t', pos: 'PT_J' });
koffi.struct('RECT_J', { izq: 'int32_t', arr: 'int32_t', der: 'int32_t', aba: 'int32_t' });
koffi.struct('MONITORINFO_J', { tam: 'uint32_t', monitor: 'RECT_J', util: 'RECT_J', flags: 'uint32_t' });
const GetCursorInfo = user32.func('bool __stdcall GetCursorInfo(_Inout_ CURSORINFO* c)');
const GetForegroundWindow = user32.func('intptr_t __stdcall GetForegroundWindow()');
const GetWindowRect = user32.func('bool __stdcall GetWindowRect(intptr_t h, _Out_ RECT_J* r)');
const MonitorFromWindow = user32.func('intptr_t __stdcall MonitorFromWindow(intptr_t h, uint32_t f)');
const GetMonitorInfoW = user32.func('bool __stdcall GetMonitorInfoW(intptr_t m, _Inout_ MONITORINFO_J* i)');

function cursorOculto() {
  const c = { tam: koffi.sizeof('CURSORINFO'), flags: 0, cursor: 0, pos: { x: 0, y: 0 } };
  return GetCursorInfo(c) && c.flags === 0; // 1: visible, 2: Windows lo esconde por usar pantalla tactil
}
function pantallaCompleta() {
  const h = GetForegroundWindow(), r = {}, cero = { izq: 0, arr: 0, der: 0, aba: 0 };
  if (!h || !GetWindowRect(h, r)) return false;
  const m = { tam: koffi.sizeof('MONITORINFO_J'), monitor: { ...cero }, util: { ...cero }, flags: 0 };
  if (!GetMonitorInfoW(MonitorFromWindow(h, 2), m)) return false;
  const p = m.monitor;
  return r.izq <= p.izq && r.arr <= p.arr && r.der >= p.der && r.aba >= p.aba;
}

// La app no puede dibujar encima de esto: el menu Inicio y similares (estan en una capa superior de Windows) y la pantalla completa
const WindowFromPoint = user32.func('intptr_t __stdcall WindowFromPoint(PT_J p)');
const GetAncestor = user32.func('intptr_t __stdcall GetAncestor(intptr_t h, uint32_t f)');
const GetCursorPos = user32.func('GetCursorPos', 'bool', [koffi.out(koffi.pointer('PT_J'))]);
const GetClassNameW = user32.func('int __stdcall GetClassNameW(intptr_t h, _Out_ uint16_t* s, int n)');
let GetWindowBand = null; // no figura en la documentacion de Windows: si algun dia falta, se sigue sin ella
try { GetWindowBand = user32.func('bool __stdcall GetWindowBand(intptr_t h, _Out_ uint32_t* capa)'); } catch {}
const ESCRITORIO = ['Progman', 'WorkerW'];
function clase(h) { const b = new Uint16Array(64), n = GetClassNameW(h, b, 64); return String.fromCharCode(...b.subarray(0, n)); }
function fueraDeAlcance() {
  const p = {}, capa = [0];
  if (GetWindowBand && GetCursorPos(p)) {
    const h = GetAncestor(WindowFromPoint(p), 2);
    if (h && GetWindowBand(h, capa) && capa[0] > 1) return true;
  }
  return pantallaCompleta() && !ESCRITORIO.includes(clase(GetForegroundWindow()));
}

const enJuego = () => cursorOculto() && pantallaCompleta();
// Cambia recien cuando la situacion se mantiene un momento, para que no titile. Se esconde rapido y vuelve rapido.
function vigilar(alCambiar, activo, consultar = enJuego, cada = 120) {
  let estado = false, veces = 0;
  return setInterval(() => {
    const ahora = activo() && consultar();
    veces = ahora === estado ? 0 : veces + 1;
    if (veces >= 2) { estado = ahora; veces = 0; alCambiar(estado); }
  }, cada);
}
module.exports = { vigilar, fueraDeAlcance, enJuego, cursorOculto, pantallaCompleta };
