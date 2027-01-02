// El vestidor: probador redondo con cortina y cosmeticos. La mascota entra al acercar el mouse y se queda quieta hasta tocar Listo.
import * as THREE from 'three';
import { crearEscena } from './escena.js';
import { crearPasos } from './pasos.js';
import { crearSonidos } from './sonidos.js';
import { crearPieza, crearLisa, crearCortina } from './piezas.js';
import { ESPECIALES, especial } from './cosmeticos.js';

const NOMBRES = { chef: 'Gorro de chef', dormir: 'Gorro de dormir', corona: 'Corona', tiburon: 'Gorro de tiburón', mono: 'Moño', anteojos: 'Anteojos', lentes3d: 'Lentes 3D', mochila: 'Mochila', alitas: 'Alitas' };
const SECCIONES = { // nombre y dibujo de cada categoria. Especiales: los que cambian lo que hace la mascota cuando queda quieta
  todo: ['Todo', '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>'],
  cabeza: ['Gorros', '<path d="M7 19v-6a4.300 4.300 0 0 1-.5-8.500 6.300 6.300 0 0 1 11 0A4.300 4.300 0 0 1 17 13v6zM7 16h10"/>'],
  cara: ['Lentes', '<circle cx="6.800" cy="14" r="3.800"/><circle cx="17.200" cy="14" r="3.800"/><path d="M10.600 13.200q1.400-1 2.800 0M3.200 12.500L5 7M20.800 12.500L19 7"/>'],
  mono: ['Moños', '<path d="M10 10.500L4 7v10l6-3.500M14 10.500L20 7v10l-6-3.500"/><rect x="10" y="9.500" width="4" height="5" rx="1.500"/>'],
  espalda: ['Espalda', '<path d="M6 20v-9a6 6 0 0 1 12 0v9zM9.500 5.500V4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.500M9 20v-5h6v5M9.500 11h5"/>'],
  especiales: ['Especiales', '<circle cx="12" cy="12" r="8.500"/><path d="M10.200 8.600v6.800l5.300-3.400z"/>'],
};
const INCLINA = 0.36, MEDIO = 2.0, FORMA = 276 / 252, ALTO_VENTANA = 375; // MEDIO: unidades del centro al costado. FORMA: alto sobre ancho
let U = 34, ANCHO = 0, ALTO = 0, ARRIBA = 0, CX = 0; // U: pixeles por unidad, los mismos que afuera: la mascota no cambia de tamaño al entrar
const $ = (s) => document.querySelector(s), limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const tramo = (v, a, b) => { const k = limitar((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const rebote = (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; // de 0 a 1, pasandose de largo como un resorte

const escena = crearEscena($('#escenario'), { inclinacion: INCLINA, medio: [MEDIO, MEDIO * FORMA], centro: [0, 1.0, 0] });
function medir(c) {
  U = c.tamano; ANCHO = Math.round(2 * MEDIO * U); ALTO = Math.round(ANCHO * FORMA);
  const columna = innerWidth - 341; CX = columna / 2; ARRIBA = ALTO_VENTANA - 8 - ALTO; // 341: lo que ocupa el cartel (vestidor.html)
  Object.assign($('#escenario').style, { left: `${CX - ANCHO / 2}px`, top: `${ARRIBA}px`, width: `${ANCHO}px`, height: `${ALTO}px` });
  $('#dejalo').style.left = `${CX - 85}px`; $('#dejalo').style.top = `${ARRIBA + ALTO * 0.58 - 61}px`;
  escena.medir(ANCHO, ALTO); escena.borde(c.borde * U * 0.1, U * 0.1); // el mismo borde blanco que lleva afuera
}
const sonidos = crearSonidos(), pasos = crearPasos();
const tarima = new THREE.Group(); escena.agregar(tarima);
const partes = { tarima: crearLisa('tarima'), alfombra: crearLisa('alfombra'), aro: crearLisa('aro'), telon: crearCortina('telon', true), ruedo: crearCortina('ruedo') };
tarima.add(...Object.values(partes).map((p) => p.objeto));

// ---- Nubes
const liso = (c) => new THREE.MeshBasicMaterial({ color: c }), nubes = [];
const bola = new THREE.IcosahedronGeometry(1, 3), blanco = liso(0xffffff), tinta = new THREE.MeshBasicMaterial({ color: 0x2a1815, side: THREE.BackSide });
for (let i = 0; i < 22; i++) {
  const g = new THREE.Group(), b = new THREE.Mesh(bola, tinta); b.scale.setScalar(1.09);
  g.add(new THREE.Mesh(bola, blanco), b); g.visible = false; escena.agregar(g); nubes.push({ g, t: 9 });
}
// Los colores salen de estilo.css, que ya sabe que tema hay
function pintar() {
  const css = getComputedStyle(document.documentElement), color = (v) => css.getPropertyValue(v).trim();
  for (const [parte, v] of Object.entries({ tarima: '--tarima', alfombra: '--alfombra', aro: '--dorado', telon: '--tela', ruedo: '--dorado' })) partes[parte].pintar(color(v));
}
pintar(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', pintar);
function nube(y, z, fuerza, cuantas) {
  let i = 0;
  for (const n of nubes) if (n.t > 0.7 && i < cuantas) {
    const a = i++ / cuantas * 2 * Math.PI + Math.random() * 0.4;
    Object.assign(n, { t: -Math.random() * 0.06, dura: 0.42 + Math.random() * 0.22, r: fuerza * (0.26 + Math.random() * 0.16), y, z, vx: Math.cos(a) * fuerza * 1.25, vy: Math.sin(a) * fuerza * 0.95 });
  }
}

// ---- Estado
let cfg = null, seccion = 'todo', puesto = {}, adentro = false, saliendo = false, entra = 0, encima = 0, puntero = null, contento = -9, muestra = 0, hace = 0, abierto = null;
let actua = null, vuelta = 0, espaldas = 0, // vuelta: segundos que queda de espaldas
   cierre = 0, metaCierre = 0, alLlegar = null, altura = 1; // cortina: 0 abierta, 1 cerrada
let t = 0, antes = 0, fila = null, cambiando = false; // fila: lo ultimo que se eligio y todavia no se puso
const esperar = (s) => new Promise((r) => setTimeout(r, s * 1000));

vestidor.alConfigurar((c, catalogo) => {
  const primera = !cfg; cfg = c; if (primera) armar(catalogo);
  $('#dejalo span').textContent = c.diseno === 'S' ? 'Dejá el perro acá' : 'Dejá el gato acá';
  medir(c); sonidos.configurar(c); escena.elegir(c.diseno); escena.gato.pintar(c.color);
  if (!cambiando) { puesto = { ...c.cosmeticos }; escena.vestir(puesto); }
  marcar(); if (primera) requestAnimationFrame(cuadro);
});
vestidor.alAbrir(() => {
  muestra = hace = vuelta = espaldas = 0; adentro = saliendo = cambiando = false; fila = puntero = alLlegar = null; entra = encima = cierre = metaCierre = 0; altura = 1; abierto = t;
  estado();
  const chico = { opacity: 0, transform: 'scale(.6) translateX(-30px)' };
  $('#cartel').animate([chico, { ...chico, offset: 0.35 }, { opacity: 1, transform: 'scale(1.04)', offset: 0.8 }, { opacity: 1, transform: 'none' }], { duration: 620, easing: 'ease-out' });
  nube(0.9, 1.3, 1.25, 20); sonidos.sonar('puf');
});
function estado() {
  $('#todo').classList.toggle('esperando', !adentro); $('#dejalo').hidden = $('#aviso').hidden = adentro || saliendo; $('#ok').hidden = $('#sacar').hidden = !adentro;
  for (const b of document.querySelectorAll('.cosa')) b.disabled = !adentro;
  marcar();
}

function armar(catalogo) {
  const fotos = retratos(Object.values(catalogo).flat());
  for (const id in SECCIONES) { const b = document.createElement('button'); const [nombre, dibujo] = SECCIONES[id]; b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${dibujo}</svg>${nombre}`; b.dataset.seccion = id; b.onclick = () => { if (seccion === id) return; seccion = id; marcar(); $('#cosas').scrollTop = 0; let i = 0; for (const c of document.querySelectorAll('.cosa:not([hidden])')) c.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 200, delay: 28 * i++, fill: 'backwards', easing: 'ease-out' }); }; $('nav').append(b); }
  $('#sacar').onclick = () => vestir({});
  for (const lugar in catalogo) for (const id of catalogo[lugar]) {
    const b = document.createElement('button'); b.className = 'cosa'; Object.assign(b.dataset, { lugar, id });
    const detalle = ESPECIALES[id]; b.innerHTML = `<img alt="" src="${fotos[id]}">${detalle ? `<small>${detalle}</small>` : ''}`; b.title = NOMBRES[id] + (detalle ? `. Cuando queda quieta: ${detalle.toLowerCase()}` : ''); b.setAttribute('aria-label', b.title);
    b.onclick = () => { // lo que se pone va al final: si hay dos especiales, la animacion la da el ultimo
      const c = { ...(fila ?? puesto) }, sale = c[lugar] === id; delete c[lugar]; if (!sale) c[lugar] = id; rebotar(b, !sale); vestir(c, sale ? null : lugar === 'espalda' ? 'espalda' : ESPECIALES[id] ? 'especial' : null); };
    $('#cosas').append(b);
  }
}
function rebotar(b, pone) { // un saltito de la tarjeta al tocarla
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  b.animate(pone ? [{ transform: 'scale(.9)' }, { transform: 'scale(1.07)', offset: 0.45 }, { transform: 'none' }] : [{ transform: 'scale(.94)' }, { transform: 'none' }], { duration: pone ? 320 : 160, easing: 'ease-out' });
  if (pone) b.querySelector('img').animate([{ transform: 'none' }, { transform: 'translateY(-7px) rotate(-9deg)', offset: 0.3 }, { transform: 'translateY(0) rotate(7deg)', offset: 0.6 }, { transform: 'none' }], { duration: 460, easing: 'ease-in-out' });
}
function marcar() {
  $('#cosas').classList.toggle('detalles', seccion === 'especiales');
  const actual = fila ?? puesto;
  for (const b of document.querySelectorAll('[data-seccion]')) b.setAttribute('aria-pressed', b.dataset.seccion === seccion);
  $('#sacar').disabled = !adentro || !Object.keys(actual).length;
  for (const b of document.querySelectorAll('.cosa')) { b.hidden = seccion === 'especiales' ? !ESPECIALES[b.dataset.id] : seccion !== 'todo' && b.dataset.lugar !== seccion; b.setAttribute('aria-pressed', actual[b.dataset.lugar] === b.dataset.id); }
}
function retratos(ids) { // una foto de cada pieza para su tarjeta
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true }), e = new THREE.Scene(), c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20), fotos = {};
  const sol = new THREE.DirectionalLight(0xffffff, 2.2); sol.position.set(-3, 6, 6); e.add(sol, new THREE.AmbientLight(0xffffff, 1.5));
  r.setSize(208, 208); c.position.set(0, 2.2, 6); c.lookAt(0, 0, 0);
  for (const id of ids) {
    const o = crearPieza(id, 0.02), caja = new THREE.Box3().setFromObject(o), k = caja.getSize(new THREE.Vector3()), h = new THREE.Group();
    o.position.copy(caja.getCenter(new THREE.Vector3())).negate(); h.add(o); h.rotation.y = -0.3; h.scale.setScalar(1.62 / Math.max(k.x, k.y));
    e.add(h); r.render(e, c); fotos[id] = r.domElement.toDataURL(); e.remove(h);
  }
  r.dispose(); r.forceContextLoss(); return fotos;
}

// ---- Cambio de ropa: se cierra la cortina, se cambia y se abre. Si toca varias cosas seguidas vale la ultima
const cortina = (meta) => new Promise((r) => { metaCierre = meta; alLlegar = r; sonidos.sonar('cortina'); });
async function vestir(nueva, mostrar) { // mostrar: al abrir hace un ratito su animacion especial, o se da vuelta si va en la espalda
  if (!adentro) return;
  fila = nueva; muestra = 0; vuelta = 0; actua = mostrar; marcar(); if (cambiando) return;
  cambiando = true;
  while (fila && adentro) {
    await cortina(1); await esperar(0.12);
    if (fila) { puesto = fila; fila = null; escena.vestir(puesto); vestidor.guardar(puesto); marcar(); }
    await cortina(0); if (!fila) { contento = t; if (actua === 'especial') muestra = 4.5; if (actua === 'espalda') vuelta = 2.6; }
  }
  cambiando = false;
}

// ---- Entrar y salir
addEventListener('resize', () => { if (cfg) medir(cfg); });
addEventListener('pointermove', (e) => { puntero = { x: e.clientX, y: e.clientY }; });
document.documentElement.addEventListener('pointerleave', () => { puntero = null; });
const sobreTarima = () => puntero && Math.abs(puntero.x - CX) < 1.35 * U && puntero.y > ARRIBA + 0.95 * U && puntero.y < ARRIBA + 4.32 * U;
function entrar() { adentro = true; entra = 0; contento = t; vestidor.atrapar(); estado(); nube(0.55, 1.2, 0.6, 9); sonidos.sonar('puf'); }
async function salir() {
  if (saliendo) return;
  if (fila) { puesto = fila; fila = null; escena.vestir(puesto); vestidor.guardar(puesto); } // no se pierde lo que se estaba poniendo
  const estaba = adentro; saliendo = true; adentro = false; estado(); nube(0.9, 1.3, 1.25, 20); sonidos.sonar('puf');
  if (estaba) vestidor.soltar(CX, ARRIBA + ALTO * 0.68); // desde ahi sale caminando
  const a = $('#cartel').animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.7) translateX(-30px)' }], { duration: 220, fill: 'forwards', easing: 'ease-in' });
  await esperar(0.62); vestidor.cerrar(); a.cancel();
}
$('#ok').onclick = salir; $('#cerrar').onclick = salir;
addEventListener('keydown', (e) => { if (e.key === 'Escape') salir(); });
window.diagnostico = () => ({ adentro, puesto, cierre, cambiando, saliendo });

const u0 = () => t - contento; // segundos desde el saltito
function cuadro(ms) {
  requestAnimationFrame(cuadro);
  const dt = Math.min(0.05, Math.max(0.001, ms / 1000 - antes)); antes = ms / 1000; t += dt;
  if (abierto === null) return;
  const desde = t - abierto;
  if (!adentro && !saliendo && desde > 0.7) { encima = sobreTarima() ? encima + dt : 0; if (encima > 0.18) entrar(); }

  // La tarima crece como un resorte, mas alta que ancha, y se va aplastada
  if (saliendo) altura = Math.max(0, altura - dt / 0.22);
  const k0 = limitar((desde - 0.10) / 0.5, 0, 1), sube = saliendo ? altura : rebote(k0);
  tarima.visible = sube > 0.01; tarima.scale.set(saliendo ? 1.25 - 0.25 * altura : k0 && 2 * tramo(k0, 0, 0.6) - sube, sube, 1);
  if (k0 === 1 && !saliendo) tarima.scale.set(1, 1, 1);
  if (tarima.scale.x < 0.01) tarima.visible = false;

  const falta = metaCierre - cierre, avance = dt / 0.42;
  cierre = Math.abs(falta) <= avance ? metaCierre : cierre + Math.sign(falta) * avance;
  if (cierre === metaCierre && alLlegar) { const f = alLlegar; alLlegar = null; f(); }
  const k = tramo(cierre, 0, 1);
  if (k !== partes.k) { partes.k = k; partes.telon.cerrar(k); partes.ruedo.cerrar(k); }

  if (u0() > 0.6) muestra -= dt; hace += ((muestra > 0 && u0() > 0.6 ? 1 : 0) - hace) * (1 - Math.exp(-7 * dt)); if (hace < 0.005) hace = 0;
  vuelta -= dt; espaldas += ((vuelta > 0 && vuelta < 2.3 ? 1 : 0) - espaldas) * (1 - Math.exp(-8 * dt)); if (espaldas < 0.002) espaldas = 0;
  const especialidad = especial(puesto), compas = Math.sin(t * 5.2), aplasta = [Math.max(0, compas), Math.max(0, -compas)];
  const come = escena.accesorios(dt, { amasar: especialidad === 'chef' ? hace : 0, dormir: especialidad === 'dormir' ? hace : 0, comer: especialidad === 'lentes3d' ? hace : 0, aplasta });
  const { gato } = escena; entra = adentro ? Math.min(1, entra + dt / 0.45) : 0;
  gato.raiz.visible = adentro && entra > 0.12 && cierre < 1; // cerrada no se ve, ni por arriba
  if (gato.raiz.visible) {
    const lado = puntero ? limitar((puntero.x - CX) / 310, -1, 1) : 0, r = 0.10 + lado * 0.20 * (1 - hace) + 2.5 * espaldas, u = t - contento, salto = u > 0 && u < 0.5 ? Math.sin(u / 0.5 * Math.PI) : 0;
    gato.raiz.rotation.y = r;
    gato.posar({ t, faseCola: t * 2.4, marcha: pasos.paso({ x: 0, z: 0 }, r, gato.reposo, 0, dt), mirar: lado * 0.3 * (1 - hace), alza: 0.4, feliz: u < 1.3 && !come ? 1 : 0, parpadeo: especialidad === 'chef' ? hace > 0.5 : u > 1.3 && t % 3.7 < 0.13,
      sentar: hace, dormir: especialidad === 'dormir' ? hace : 0, teclear: especialidad === 'dormir' ? 0 : hace, teclas: aplasta, manos: come?.manos, gesto: come?.gesto, pesoGesto: come ? 1 : 0, objetivo: { x: Math.sin(r) * 0.66, z: Math.cos(r) * 0.66 } });
    gato.raiz.position.set(0, 0.02 + 0.22 * salto + 0.8 * (1 - tramo(entra, 0.1, 0.8)), -0.05);
    const e = rebote(limitar((entra - 0.1) / 0.9, 0, 1)); gato.raiz.scale.set(2 - e, e, 2 - e); // entra con gorro y todo
  }
  escena.teclado.paso(dt, 0);
  for (const n of nubes) {
    n.t += dt; const u = n.t / (n.dura || 1), f = 1 - (1 - u) ** 3; n.g.visible = u > 0 && u < 1; if (!n.g.visible) continue;
    n.g.position.set(n.vx * f, n.y + n.vy * f + 0.25 * u, n.z); n.g.scale.setScalar(n.r * (u < 0.25 ? 0.5 + 2 * u : 1.333 * (1 - u)) + 0.001);
  }
  escena.dibujar();
}
