// El vestidor: probador redondo con cortina y cosmeticos. La mascota entra al acercar el mouse y se queda quieta hasta tocar Listo.
import * as THREE from 'three';
import { crearEscena } from './escena.js';
import { crearPasos } from './pasos.js';
import { crearSonidos } from './sonidos.js';
import { TINTES, crearPieza, crearLisa, crearCortina } from './piezas.js';
import { ESPECIALES, especial } from './cosmeticos.js';

const NOMBRES = { chef: 'Gorro de chef', dormir: 'Gorro de dormir', tiburon: 'Gorro de tiburón', mono: 'Moño rosa', 'mono-rojo': 'Moño rojo', 'mono-amarillo': 'Moño amarillo', 'mono-celeste': 'Moño celeste', 'mono-lila': 'Moño lila', 'mono-negro': 'Moño negro', anteojos: 'Anteojos', lentes3d: 'Lentes 3D', mochila: 'Mochila', alitas: 'Alitas' };
const SECCIONES = { // nombre y dibujo de cada categoria. Especiales: los que cambian lo que hace la mascota cuando queda quieta
  todo: ['Todo', '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>'],
  cabeza: ['Cabeza', '<path d="M7 19v-6a4.300 4.300 0 0 1-.5-8.500 6.300 6.300 0 0 1 11 0A4.300 4.300 0 0 1 17 13v6zM7 16h10"/>'],
  cara: ['Lentes', '<circle cx="6.800" cy="14" r="3.800"/><circle cx="17.200" cy="14" r="3.800"/><path d="M10.600 13.200q1.400-1 2.800 0M3.200 12.500L5 7M20.800 12.500L19 7"/>'],
  espalda: ['Espalda', '<path d="M6 20v-9a6 6 0 0 1 12 0v9zM9.500 5.500V4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.500M9 20v-5h6v5M9.500 11h5"/>'],
  especiales: ['Especiales', '<circle cx="12" cy="12" r="8.500"/><path d="M10.200 8.600v6.800l5.300-3.400z"/>'],
};
const LUGARES = { cabeza: ['cabeza', 'mono'] }; // el moño va en otro lugar que los gorros, asi se pueden usar juntos, pero se elige en la misma categoria
const ANCHO = 282, ALTO = 309, ARRIBA = 58, CX = ANCHO / 2, INCLINA = 0.36, MEDIO = 2.0, U = ANCHO / 2 / MEDIO; // MEDIO: unidades del centro al costado. U: pixeles por unidad
const ESCALA = 0.92; // de la mascota: a la medida del probador, sin importar el tamaño que tenga afuera
const $ = (s) => document.querySelector(s), limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const tramo = (v, a, b) => { const k = limitar((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const rebote = (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; // de 0 a 1, pasandose de largo como un resorte

const escena = crearEscena($('#escenario'), { inclinacion: INCLINA, medio: [MEDIO, MEDIO * ALTO / ANCHO], centro: [0, 1.0, 0] });
escena.medir(ANCHO, ALTO);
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
let cfg = null, seccion = 'todo', puesto = {}, adentro = false, saliendo = false, brinco = -9, entra = 0, encima = 0, puntero = null, contento = -9, muestra = 0, hace = 0, abierto = null;
let actua = null, vuelta = 0, espaldas = 0, // vuelta: segundos que queda de espaldas
   giro = 0, metaGiro = 0, arrastre = null, // cuanto la giro quien la viste
   cierre = 0, metaCierre = 0, alLlegar = null, altura = 1; // cortina: 0 abierta, 1 cerrada
let fotos = {}, colorMono = 'mono'; // el ultimo moño que se uso
let t = 0, antes = 0, fila = null, cambiando = false; // fila: lo ultimo que se eligio y todavia no se puso
const esperar = (s) => new Promise((r) => setTimeout(r, s * 1000));

vestidor.alConfigurar((c, catalogo) => {
  const primera = !cfg; cfg = c; if (primera) armar(catalogo);
  $('#dejalo span').textContent = `Dejá el ${{ S: 'perro', P: 'perro', C: 'cobayo' }[c.diseno] ?? 'gato'} acá`;
  escena.borde(c.borde * U * ESCALA * 0.06, U * ESCALA * 0.06);
  sonidos.configurar(c); escena.elegir(c.diseno); escena.gato.pintar(c.color);
  if (!cambiando) { puesto = { ...c.cosmeticos }; escena.vestir(puesto); }
  marcar(); if (primera) { escena.dibujar(); requestAnimationFrame(cuadro); }
});
vestidor.alAbrir(() => {
  muestra = hace = vuelta = espaldas = giro = metaGiro = 0; arrastre = null; adentro = saliendo = cambiando = false; fila = puntero = alLlegar = null; entra = encima = cierre = metaCierre = 0; altura = 1; abierto = null;
  estado(); $('#colores').hidePopover(); $('#cartel').style.opacity = 0;
  Promise.all([...document.images].map((i) => i.decode().catch(() => {}))).then(() => requestAnimationFrame(() => requestAnimationFrame(() => { // recien ahora se ve la ventana: probador y menu aparecen juntos
    vestidor.pintado(); abierto = t; $('#cartel').style.opacity = '';
    $('#cartel').animate([{ opacity: 0, transform: 'scale(.7) translateX(-30px)' }, { opacity: 1, transform: 'scale(1.03)', offset: 0.65 }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'ease-out' });
    nube(0.9, 1.3, 1.25, 20); sonidos.sonar('puf');
  })));
});
function estado() {
  $('#todo').classList.toggle('esperando', !adentro); $('#dejalo').hidden = $('#aviso').hidden = adentro || saliendo; $('#ok').hidden = $('#sacar').hidden = $('#girar').hidden = !adentro;
  for (const b of document.querySelectorAll('.cosa')) b.disabled = !adentro;
  marcar();
}

function armar(catalogo) {
  fotos = retratos(Object.values(catalogo).flat());
  for (const id in SECCIONES) { const b = document.createElement('button'); const [nombre, dibujo] = SECCIONES[id]; b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${dibujo}</svg>${nombre}`; b.dataset.seccion = id; b.onclick = () => { if (seccion === id) return; seccion = id; marcar(); $('#cosas').scrollTop = 0; let i = 0; for (const c of document.querySelectorAll('#cosas > :not([hidden])')) c.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 200, delay: 28 * i++, fill: 'backwards', easing: 'ease-out' }); }; $('nav').append(b); }
  $('#sacar').onclick = () => vestir({});
  for (const lugar in catalogo) for (const id of lugar === 'mono' ? ['mono'] : catalogo[lugar]) {
    const b = document.createElement('button'); b.className = 'cosa'; Object.assign(b.dataset, { lugar, id });
    const detalle = ESPECIALES[id]; b.innerHTML = `<img alt="" src="${fotos[id]}">${detalle ? `<small>${detalle}</small>` : ''}`; b.title = NOMBRES[id] + (detalle ? `. Cuando queda quieta: ${detalle.toLowerCase()}` : ''); b.setAttribute('aria-label', b.title);
    b.onclick = () => { // lo que se pone va al final: si hay dos especiales, la animacion la da el ultimo
      const id = b.dataset.id, c = { ...(fila ?? puesto) }, sale = c[lugar] === id; delete c[lugar]; if (!sale) c[lugar] = id; rebotar(b, !sale); vestir(c, sale ? null : lugar === 'espalda' ? 'espalda' : ESPECIALES[id] ? 'especial' : null); };
    if (lugar === 'mono') { // al ponerlo aparece un circulito que abre los colores
      const r = document.createElement('div'), k = document.createElement('button'); r.className = 'ranura'; k.id = 'color'; k.setAttribute('popovertarget', 'colores'); k.setAttribute('aria-label', 'Elegir el color del moño'); k.title = 'Elegir el color'; r.append(b, k); $('#cosas').append(r); continue;
    }
    $('#cosas').append(b);
  }
  for (const id of catalogo.mono) {
    const b = document.createElement('button'); b.dataset.color = id; b.style.background = '#' + TINTES[id].toString(16); b.title = NOMBRES[id].replace('Moño ', '').replace(/^./, (l) => l.toUpperCase()); b.setAttribute('aria-label', NOMBRES[id]);
    b.onclick = () => { if ((fila ?? puesto).mono !== id) vestir({ ...(fila ?? puesto), mono: id }); }; $('#colores div').append(b);
  }
  $('#colores').addEventListener('beforetoggle', (e) => { // al costado de la tarjeta, para no tapar el moño
    if (e.newState !== 'open') return; const c = $('#color').parentElement.getBoundingClientRect(), m = e.target; m.style.left = `${c.right + 166 < innerWidth - 10 ? c.right + 8 : c.left - 158}px`; m.style.top = `${limitar(c.bottom - 110, 110, innerHeight - 134)}px`;
  });
}
function rebotar(b, pone) { // un saltito de la tarjeta al tocarla
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  b.animate(pone ? [{ transform: 'scale(.9)' }, { transform: 'scale(1.07)', offset: 0.45 }, { transform: 'none' }] : [{ transform: 'scale(.94)' }, { transform: 'none' }], { duration: pone ? 320 : 160, easing: 'ease-out' });
  if (pone) b.querySelector('img').animate([{ transform: 'none' }, { transform: 'translateY(-7px) rotate(-9deg)', offset: 0.3 }, { transform: 'translateY(0) rotate(7deg)', offset: 0.6 }, { transform: 'none' }], { duration: 460, easing: 'ease-in-out' });
}
function marcar() {
  $('#cosas').classList.toggle('detalles', seccion === 'especiales');
  const actual = fila ?? puesto, mono = document.querySelector('.cosa[data-lugar=mono]');
  colorMono = actual.mono ?? colorMono;
  if (mono && mono.dataset.id !== colorMono) { mono.dataset.id = colorMono; mono.querySelector('img').src = fotos[colorMono]; mono.title = NOMBRES[colorMono]; mono.setAttribute('aria-label', mono.title); }
  if (mono) { $('#color').hidden = !adentro || !actual.mono; $('#color').style.background = '#' + TINTES[colorMono].toString(16); if ($('#color').hidden) $('#colores').hidePopover(); }
  for (const b of document.querySelectorAll('[data-color]')) b.setAttribute('aria-pressed', b.dataset.color === actual.mono);
  for (const b of document.querySelectorAll('[data-seccion]')) b.setAttribute('aria-pressed', b.dataset.seccion === seccion);
  $('#sacar').disabled = !adentro || !Object.keys(actual).length;
  for (const b of document.querySelectorAll('.cosa')) { b.hidden = seccion === 'especiales' ? !ESPECIALES[b.dataset.id] : seccion !== 'todo' && !(LUGARES[seccion] ?? [seccion]).includes(b.dataset.lugar); if (b === mono) b.parentElement.hidden = b.hidden; b.setAttribute('aria-pressed', actual[b.dataset.lugar] === b.dataset.id); }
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
  fila = nueva; muestra = 0; vuelta = 0; actua = mostrar; metaGiro = Math.round(metaGiro / VUELTA) * VUELTA; // de frente, para ver lo que se puso
  marcar(); if (cambiando) return;
  cambiando = true;
  while (fila && adentro) {
    await cortina(1); await esperar(0.12);
    if (fila) { puesto = fila; fila = null; escena.vestir(puesto); vestidor.guardar(puesto); marcar(); }
    await cortina(0); if (!fila) { contento = t; if (actua === 'especial') muestra = 4.5; if (actua === 'espalda') vuelta = 2.6; }
  }
  cambiando = false;
}

// ---- Entrar y salir
addEventListener('pointermove', (e) => { puntero = { x: e.clientX, y: e.clientY }; });
document.documentElement.addEventListener('pointerleave', () => { puntero = null; });
const sobreTarima = () => puntero && Math.abs(puntero.x - CX) < 1.35 * U && puntero.y > ARRIBA + 0.95 * U && puntero.y < ARRIBA + 4.32 * U;
function entrar() { adentro = true; entra = 0; contento = brinco = t; vestidor.atrapar(); estado(); nube(0.64 * ESCALA, 1.2, Math.max(0.45, 0.7 * ESCALA), 9); sonidos.sonar('puf'); }
async function salir() {
  if (saliendo) return;
  if (fila) { puesto = fila; fila = null; escena.vestir(puesto); vestidor.guardar(puesto); } // no se pierde lo que se estaba poniendo
  const estaba = adentro; saliendo = true; adentro = false; estado(); nube(0.9, 1.3, 1.25, 20); sonidos.sonar('puf');
  if (estaba) vestidor.soltar(CX, ARRIBA + ALTO * 0.68); // desde ahi sale caminando
  const a = $('#cartel').animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.7) translateX(-30px)' }], { duration: 220, fill: 'forwards', easing: 'ease-in' });
  await esperar(0.62); vestidor.cerrar(); a.cancel();
}
// Girarla: arrastrando sobre el probador, o con las flechas
const VUELTA = 2 * Math.PI, lienzo = $('#escenario');
lienzo.onpointerdown = (e) => { if (!adentro || e.button) return; arrastre = { x: e.clientX, desde: metaGiro }; lienzo.setPointerCapture(e.pointerId); };
lienzo.onpointermove = (e) => { if (arrastre) { metaGiro = arrastre.desde + (e.clientX - arrastre.x) * 0.022; vuelta = 0; } };
lienzo.onpointerup = lienzo.onpointercancel = () => { arrastre = null; };
for (const b of document.querySelectorAll('#girar button')) b.onclick = () => { metaGiro += Number(b.dataset.lado) * Math.PI / 4; vuelta = 0; };
$('#ok').onclick = salir; $('#cerrar').onclick = salir;
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#colores').matches(':popover-open')) salir(); });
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
  giro += (metaGiro - giro) * (1 - Math.exp(-(arrastre ? 22 : 9) * dt));
  vuelta -= dt; espaldas += ((vuelta > 0 && vuelta < 2.3 ? 1 : 0) - espaldas) * (1 - Math.exp(-8 * dt)); if (espaldas < 0.002) espaldas = 0;
  const especialidad = especial(puesto), compas = Math.sin(t * 5.2), aplasta = [Math.max(0, compas), Math.max(0, -compas)];
  const come = escena.accesorios(dt, { amasar: especialidad === 'chef' ? hace : 0, dormir: especialidad === 'dormir' ? hace : 0, comer: especialidad === 'lentes3d' ? hace : 0, aplasta });
  const { gato } = escena; entra = adentro ? Math.min(1, entra + dt / 0.45) : 0;
  gato.raiz.visible = adentro && entra > 0.12 && cierre < 1; // cerrada no se ve, ni por arriba
  if (gato.raiz.visible) {
    const lado = puntero ? limitar((puntero.x - CX) / 310, -1, 1) : 0, frente = 0.10 + (arrastre ? 0 : lado * 0.20 * (1 - hace)) + giro + (gato.panza && especialidad === 'dormir' ? 1.05 * hace : 0), r = frente + espaldas * (2.6 - frente + VUELTA * Math.round((frente - 2.6) / VUELTA)), u = t - contento, b = t - brinco, salto = b > 0 && b < 0.5 ? Math.sin(b / 0.5 * Math.PI) : 0; // salta solo al entrar
    gato.raiz.rotation.y = r;
    gato.posar({ t, faseCola: t * 2.4, marcha: pasos.paso({ x: 0, z: 0 }, r, gato.reposo, 0, dt), mirar: lado * 0.3 * (1 - hace), alza: 0.4, giro: limitar((metaGiro - giro) * 0.8, -1, 1), feliz: u < 1.3 && !come ? 1 : 0, parpadeo: especialidad === 'chef' ? hace > 0.5 : u > 1.3 && t % 3.7 < 0.13,
      sentar: hace, dormir: especialidad === 'dormir' ? hace : 0, teclear: especialidad === 'dormir' ? 0 : hace, teclas: aplasta, manos: come?.manos, gesto: come?.gesto, pesoGesto: come ? 1 : 0, objetivo: { x: Math.sin(r) * 0.66, z: Math.cos(r) * 0.66 } });
    gato.raiz.position.set(0, 0.02 + (0.25 * salto + 0.9 * (1 - tramo(entra, 0.1, 0.8))) * ESCALA, -0.05);
    const e = rebote(limitar((entra - 0.1) / 0.9, 0, 1)); gato.raiz.scale.set(2 - e, e, 2 - e).multiplyScalar(ESCALA * (gato.probador ?? 1)); // entra con gorro y todo
  }
  escena.teclado.paso(dt, 0);
  for (const n of nubes) {
    n.t += dt; const u = n.t / (n.dura || 1), f = 1 - (1 - u) ** 3; n.g.visible = u > 0 && u < 1; if (!n.g.visible) continue;
    n.g.position.set(n.vx * f, n.y + n.vy * f + 0.25 * u, n.z); n.g.scale.setScalar(n.r * (u < 0.25 ? 0.5 + 2 * u : 1.333 * (1 - u)) + 0.001);
  }
  escena.dibujar();
}
