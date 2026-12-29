// El vestidor: probador redondo con cortina y cosmeticos. La mascota entra al acercar el mouse y se queda quieta hasta el OK.
import * as THREE from 'three';
import { crearEscena } from './escena.js';
import { crearPasos } from './pasos.js';
import { crearSonidos } from './sonidos.js';
import { crearPieza, crearLisa, crearCortina } from './piezas.js';

const NOMBRES = { chef: 'Gorro de chef', dormir: 'Gorro de dormir', corona: 'Corona', mono: 'Moño', anteojos: 'Anteojos' };
const SECCIONES = { todo: 'Todo', cabeza: 'Gorros', mono: 'Moños', cara: 'Anteojos' };
const ANCHO = 430, ALTO = 470, CX = ANCHO / 2, INCLINA = 0.36, MEDIO = 2.0; // MEDIO: unidades del centro al costado
const $ = (s) => document.querySelector(s), limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const tramo = (v, a, b) => { const k = limitar((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const rebote = (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; // de 0 a 1, pasandose de largo como un resorte

const escena = crearEscena($('#escenario'), { inclinacion: INCLINA, medio: [MEDIO, MEDIO * ALTO / ANCHO], centro: [0, 1.0, 0] });
escena.medir(ANCHO, ALTO);
const sonidos = crearSonidos(), pasos = crearPasos();
const tarima = new THREE.Group(); escena.agregar(tarima);
const partes = { tarima: crearLisa('tarima'), alfombra: crearLisa('alfombra'), aro: crearLisa('aro'), telon: crearCortina('telon'), ruedo: crearCortina('ruedo') };
tarima.add(...Object.values(partes).map((p) => p.objeto));

// ---- Nubes y brillos
const liso = (c) => new THREE.MeshBasicMaterial({ color: c }), nubes = [], brillos = [];
const bola = new THREE.IcosahedronGeometry(1, 3), blanco = liso(0xffffff), tinta = new THREE.MeshBasicMaterial({ color: 0x2a1815, side: THREE.BackSide });
for (let i = 0; i < 22; i++) {
  const g = new THREE.Group(), b = new THREE.Mesh(bola, tinta); b.scale.setScalar(1.09);
  g.add(new THREE.Mesh(bola, blanco), b); g.visible = false; escena.agregar(g); nubes.push({ g, t: 9 });
}
const punta = new THREE.Shape();
for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 0.3 : 1; punta[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
const chispa = new THREE.ShapeGeometry(punta), destellos = ['--dorado', null, '--tela', null].map((v) => ({ v, m: liso(0xffffff) }));
for (let i = 0; i < 16; i++) {
  const g = new THREE.Group(), b = new THREE.Mesh(chispa, liso(0x2a1815)); b.scale.setScalar(1.35); b.position.z = -0.01;
  g.add(new THREE.Mesh(chispa, destellos[i % 4].m), b); g.visible = false; g.rotation.x = -INCLINA; escena.agregar(g); brillos.push({ g, t: 9 });
}
// Los colores salen de estilo.css, que ya sabe que tema hay
function pintar() {
  const css = getComputedStyle(document.documentElement), color = (v) => css.getPropertyValue(v).trim();
  for (const [parte, v] of Object.entries({ tarima: '--tarima', alfombra: '--alfombra', aro: '--dorado', telon: '--tela', ruedo: '--dorado' })) partes[parte].pintar(color(v));
  for (const { v, m } of destellos) if (v) m.color.set(color(v));
}
pintar(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', pintar);
function nube(y, z, fuerza, cuantas) {
  let i = 0;
  for (const n of nubes) if (n.t > 0.7 && i < cuantas) {
    const a = i++ / cuantas * 2 * Math.PI + Math.random() * 0.4;
    Object.assign(n, { t: -Math.random() * 0.06, dura: 0.42 + Math.random() * 0.22, r: fuerza * (0.26 + Math.random() * 0.16), y, z, vx: Math.cos(a) * fuerza * 1.25, vy: Math.sin(a) * fuerza * 0.95 });
  }
}
function brillar() {
  brillos.forEach((b, i) => {
    const a = i / brillos.length * 2 * Math.PI, r = 0.75 + Math.random() * 0.45;
    Object.assign(b, { t: -i * 0.028, x: Math.cos(a) * r, y: 0.95 + Math.sin(a) * r * 0.95, r: 0.09 + Math.random() * 0.10 });
  });
  sonidos.sonar('brillo');
}

// ---- Estado
let cfg = null, seccion = 'todo', puesto = {}, adentro = false, saliendo = false, entra = 0, encima = 0, puntero = null, contento = -9, abierto = null;
let cierre = 0, metaCierre = 0, alLlegar = null, altura = 1; // cortina: 0 abierta, 1 cerrada
let t = 0, antes = 0, fila = null, cambiando = false; // fila: lo ultimo que se eligio y todavia no se puso
const esperar = (s) => new Promise((r) => setTimeout(r, s * 1000));

vestidor.alConfigurar((c, catalogo) => {
  const primera = !cfg; cfg = c; if (primera) armar(catalogo);
  sonidos.volumen(c.sonido); escena.elegir(c.diseno); escena.gato.pintar(c.color);
  if (!cambiando) { puesto = { ...c.cosmeticos }; escena.vestir(puesto); }
  marcar(); if (primera) requestAnimationFrame(cuadro);
});
vestidor.alAbrir(() => {
  adentro = saliendo = cambiando = false; fila = puntero = alLlegar = null; entra = encima = cierre = metaCierre = 0; altura = 1; abierto = t;
  estado();
  const chico = { opacity: 0, transform: 'scale(.6) translateX(-60px)' };
  $('#cartel').animate([chico, { ...chico, offset: 0.35 }, { opacity: 1, transform: 'scale(1.04)', offset: 0.8 }, { opacity: 1, transform: 'none' }], { duration: 620, easing: 'ease-out' });
  $('#puf').animate([{ opacity: 0, transform: 'scale(.2) rotate(-14deg)' }, { opacity: 1, transform: 'scale(1.15) rotate(4deg)', offset: 0.3 }, { opacity: 1, transform: 'scale(1)', offset: 0.75 }, { opacity: 0, transform: 'scale(1.1)' }], { duration: 760, easing: 'ease-out' });
  nube(0.9, 1.3, 1.25, 20); sonidos.sonar('puf');
});
function estado() {
  $('#todo').classList.toggle('esperando', !adentro); $('#aviso').hidden = adentro || saliendo; $('#ok').hidden = !adentro;
  for (const b of document.querySelectorAll('.cosa')) b.disabled = !adentro;
  marcar();
}

function armar(catalogo) {
  const fotos = retratos(Object.values(catalogo).flat());
  for (const id in SECCIONES) { const b = document.createElement('button'); b.textContent = SECCIONES[id]; b.dataset.seccion = id; b.onclick = () => { seccion = id; marcar(); }; $('nav').append(b); }
  $('#sacar').onclick = () => vestir({});
  for (const lugar in catalogo) for (const id of catalogo[lugar]) {
    const b = document.createElement('button'); b.className = 'cosa'; Object.assign(b.dataset, { lugar, id });
    b.innerHTML = `<img alt="" src="${fotos[id]}">${NOMBRES[id]}`;
    b.onclick = () => { const c = { ...(fila ?? puesto) }; if (c[lugar] === id) delete c[lugar]; else c[lugar] = id; vestir(c); };
    $('#cosas').append(b);
  }
}
function marcar() {
  const actual = fila ?? puesto;
  for (const b of document.querySelectorAll('[data-seccion]')) b.setAttribute('aria-pressed', b.dataset.seccion === seccion);
  $('#sacar').disabled = !adentro || !Object.keys(actual).length;
  for (const b of document.querySelectorAll('.cosa')) { b.hidden = seccion !== 'todo' && b.dataset.lugar !== seccion; b.setAttribute('aria-pressed', actual[b.dataset.lugar] === b.dataset.id); }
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

// ---- Cambio de ropa: se cierra la cortina, se cambia, se abre y brilla. Si toca varias cosas seguidas vale la ultima
const cortina = (meta) => new Promise((r) => { metaCierre = meta; alLlegar = r; sonidos.sonar('cortina'); });
async function vestir(nueva) {
  if (!adentro) return;
  fila = nueva; marcar(); if (cambiando) return;
  cambiando = true;
  while (fila && adentro) {
    await cortina(1); await esperar(0.12);
    if (fila) { puesto = fila; fila = null; escena.vestir(puesto); vestidor.guardar(puesto); marcar(); }
    await cortina(0); if (!fila) { contento = t; brillar(); }
  }
  cambiando = false;
}

// ---- Entrar y salir
addEventListener('pointermove', (e) => { puntero = { x: e.clientX, y: e.clientY }; });
document.documentElement.addEventListener('pointerleave', () => { puntero = null; });
const sobreTarima = () => puntero && Math.abs(puntero.x - CX) < 145 && puntero.y > 170 && puntero.y < 530;
function entrar() { adentro = true; entra = 0; contento = t; vestidor.atrapar(); estado(); nube(0.55, 1.2, 0.6, 9); sonidos.sonar('puf'); }
async function salir() {
  if (saliendo) return;
  if (fila) { puesto = fila; fila = null; escena.vestir(puesto); vestidor.guardar(puesto); } // no se pierde lo que se estaba poniendo
  const estaba = adentro; saliendo = true; adentro = false; estado(); nube(0.9, 1.3, 1.25, 20); sonidos.sonar('puf');
  if (estaba) vestidor.soltar(CX, 66 + ALTO * 0.68); // desde ahi sale caminando
  const a = $('#cartel').animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.7) translateX(-60px)' }], { duration: 220, fill: 'forwards', easing: 'ease-in' });
  await esperar(0.62); vestidor.cerrar(); a.cancel();
}
$('#ok').onclick = salir; $('#cerrar').onclick = salir;
addEventListener('keydown', (e) => { if (e.key === 'Escape') salir(); });
window.diagnostico = () => ({ adentro, puesto, cierre, cambiando, saliendo });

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

  const { gato } = escena; entra = adentro ? Math.min(1, entra + dt / 0.45) : 0;
  gato.raiz.visible = adentro && entra > 0.12 && cierre < 1; // cerrada no se ve, ni por arriba
  if (gato.raiz.visible) {
    const lado = puntero ? limitar((puntero.x - CX) / 420, -1, 1) : 0, r = 0.10 + lado * 0.20, u = t - contento, salto = u > 0 && u < 0.5 ? Math.sin(u / 0.5 * Math.PI) : 0;
    gato.raiz.rotation.y = r;
    gato.posar({ t, faseCola: t * 2.4, marcha: pasos.paso({ x: 0, z: 0 }, r, gato.reposo, 0, dt), mirar: lado * 0.3, alza: 0.4, feliz: u < 1.3 ? 1 : 0, parpadeo: u > 1.3 && t % 3.7 < 0.13, objetivo: { x: Math.sin(r) * 0.66, z: Math.cos(r) * 0.66 } });
    gato.raiz.position.set(0, 0.02 + 0.22 * salto + 0.8 * (1 - tramo(entra, 0.1, 0.8)), -0.05);
    const e = rebote(limitar((entra - 0.1) / 0.9, 0, 1)); gato.raiz.scale.set(2 - e, e, 2 - e).multiplyScalar(0.86); // entra con gorro y todo
  }
  escena.accesorios(0, 0, [0, 0]); escena.teclado.paso(dt, 0);
  for (const n of nubes) {
    n.t += dt; const u = n.t / (n.dura || 1), f = 1 - (1 - u) ** 3; n.g.visible = u > 0 && u < 1; if (!n.g.visible) continue;
    n.g.position.set(n.vx * f, n.y + n.vy * f + 0.25 * u, n.z); n.g.scale.setScalar(n.r * (u < 0.25 ? 0.5 + 2 * u : 1.333 * (1 - u)) + 0.001);
  }
  for (const b of brillos) {
    b.t += dt; const u = b.t / 0.6; b.g.visible = u > 0 && u < 1; if (!b.g.visible) continue;
    b.g.position.set(b.x * (0.85 + 0.25 * u), b.y + 0.15 * u, 1.5); b.g.rotation.z = u * 1.4; b.g.scale.setScalar(b.r * Math.sin(u * Math.PI) * 1.5 + 0.001);
  }
  escena.dibujar();
}
