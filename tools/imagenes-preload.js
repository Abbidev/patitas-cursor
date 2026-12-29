// Reemplaza a src/preload.js solo para grabar: mouse falso y reloj propio, asi cada cuadro sale exacto
let mouse = { x: 0, y: 0 }, antes = {}, configurar, girar, escribir, cuadros = [], esperas = [], ahora = 0, punto;
const raf = window.requestAnimationFrame.bind(window), nacio = new WeakMap();
window.requestAnimationFrame = (f) => cuadros.push(f);
window.setTimeout = (f, ms = 0) => esperas.push({ f, en: ahora + ms });
window.nativo = {
  posicion: () => ({ x: mouse.x, y: mouse.y }), botones: () => ({ izq: !!mouse.izq, der: !!mouse.der, medio: !!mouse.medio }),
  listo() {}, alGirarRueda: (f) => { girar = f; }, alEscribir: (f) => { escribir = f; }, alConfigurar: (f) => { configurar = f; },
};
window.preparar = (c) => {
  document.documentElement.style.background = '#e6eef0 linear-gradient(#d3dee1 1px, transparent 1px) 0 -1px / 38px 38px';
  document.body.style.background = 'linear-gradient(90deg, #d3dee1 1px, transparent 1px) -1px 0 / 50px 50px';
  punto = document.createElement('div');
  punto.style.cssText = `position:absolute;left:-5px;top:-5px;width:6px;height:6px;border:2px solid #fff;border-radius:50%;background:#ff5c8a;display:${c.punto ? 'block' : 'none'}`;
  document.body.append(punto); configurar(c);
};
window.avanzar = (ms, m) => {
  ahora = ms; mouse = m; if (m.rueda) girar(m.rueda); if (m.tecla) escribir();
  punto.style.transform = `translate(${m.x}px, ${m.y}px)`;
  const c = cuadros; cuadros = []; c.forEach((f) => f(ms));
  esperas = esperas.filter((e) => e.en > ms || e.f());
  for (const a of document.getAnimations()) { if (!nacio.has(a)) { nacio.set(a, ms); a.pause(); } a.currentTime = ms - nacio.get(a); }
};
window.pintado = () => new Promise((r) => raf(() => raf(() => r())));
