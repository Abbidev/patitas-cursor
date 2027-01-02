// Ventana de opciones, en secciones. main.js manda la configuracion y decide si un cambio vale; aca solo se muestra y se pide.
import { crearEscena } from './escena.js';
import { crearPasos } from './pasos.js';
import { DURACION_GOLPE } from './tiempos.js';
import { COLORES_TECLADO } from './teclado.js';
import { PUNTEROS } from './punteros.js';
import { crearSonidos } from './sonidos.js';

const COLORES = { naranja: '#f0ac70', gris: '#a6abb5', negro: '#5d5962', atigrado: '#c8ab88', blanco: '#fdf6ec' };
const TECLADOS = { ...Object.fromEntries(Object.entries(COLORES_TECLADO).map(([k, [base]]) => [k, '#' + base.toString(16).padStart(6, '0')])), rgb: 'conic-gradient(#ff4d4d, #ffd83d, #4dff88, #3dc8ff, #a05cff, #ff4db8, #ff4d4d)' };
const SECCIONES = { // el id es el de su <section>
  mascotas: ['Mascotas', '<ellipse cx="12" cy="16" rx="4.600" ry="3.700"/><ellipse cx="5.300" cy="11.300" rx="1.700" ry="2.200"/><ellipse cx="9.500" cy="6.800" rx="1.700" ry="2.300"/><ellipse cx="14.500" cy="6.800" rx="1.700" ry="2.300"/><ellipse cx="18.700" cy="11.300" rx="1.700" ry="2.200"/>'],
  aspecto: ['Aspecto', '<path d="M14.500 5.500l4 4L8 20H4v-4zM12 8l4 4"/>'],
  mouse: ['Puntero', '<path d="M6 3.500v15l4-3.600 2.600 5.600 2.700-1.200-2.600-5.500h5.300z"/>'],
  teclado: ['Teclado', '<rect x="2.500" y="6" width="19" height="12.500" rx="2.500"/><path d="M6.500 10h.01M10.200 10h.01M13.800 10h.01M17.500 10h.01M8 14.500h8"/>'],
  sonidos: ['Sonidos', '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9.200a4 4 0 0 1 0 5.600M18 6.500a7.800 7.800 0 0 1 0 11"/>'],
  general: ['General', '<path d="M4 7h7M17 7h3M4 17h3M13 17h7"/><circle cx="14" cy="7" r="2.500"/><circle cx="10" cy="17" r="2.500"/>'],
};
const $ = (s) => document.querySelector(s), todos = (s) => document.querySelectorAll(s), sonidos = crearSonidos();
let cfg = null, colorDe = {}, golpe = null, muestra = 0, teclear = 0, proxima = 0; // muestra: segundos que la mascota sigue escribiendo para mostrar el teclado
const fotos = {}; // que se ve en la tarjeta de cada mascota: se vuelve a dibujar si cambia su color

// ---- Secciones
function abrir(id, foco) {
  for (const b of $('nav').children) { const si = b.dataset.seccion === id; b.setAttribute('aria-selected', si); b.tabIndex = si ? 0 : -1; if (si && foco) b.focus(); }
  for (const s of todos('.cuerpo > section')) s.hidden = s.id !== id;
  $('.cuerpo').scrollTop = 0; muestra = id === 'teclado' && cfg?.escribir ? 2.6 : 0;
}
for (const id in SECCIONES) {
  const b = document.createElement('button'), [nombre, dibujo] = SECCIONES[id]; b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${dibujo}</svg>${nombre}`;
  b.dataset.seccion = id; b.id = `ver-${id}`; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', id); b.onclick = () => abrir(id);
  const s = $(`#${id}`); s.setAttribute('role', 'tabpanel'); s.setAttribute('aria-labelledby', b.id); $('nav').append(b);
}
const flechas = (caja, elegir) => { // con las flechas se pasa de una opcion a otra
  caja.onkeydown = (e) => {
    const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!paso) return;
    const b = [...caja.children], i = b.indexOf(document.activeElement); e.preventDefault(); elegir(b[(i + paso + b.length) % b.length]);
  };
};
flechas($('nav'), (b) => abrir(b.dataset.seccion, true)); abrir('mascotas');

// ---- Controles
for (const i of todos('[data-llave]')) i.onchange = () => {
  const { llave, muestra: cual } = i.dataset; panel.cambiar(llave, i.checked);
  if (cual && i.checked) { sonidos.configurar({ ...cfg, [llave]: true }); sonidos.sonar(cual); } // al prenderlo se escucha
  if (llave === 'escribir') muestra = i.checked ? 2.6 : 0;
};
for (const i of todos('[data-rango]')) i.oninput = () => { panel.cambiar(i.dataset.rango, Number(i.value)); medidor(i); };
$('[data-rango=volumen]').onchange = (e) => { sonidos.configurar({ volumen: Number(e.target.value) }); sonidos.sonar('golpe'); }; // al soltar la barra se escucha como queda
function medidor(i) { // en los tamanos, 100% es el normal
  i.style.setProperty('--k', `${(i.value - i.min) / (i.max - i.min) * 100}%`); i.nextElementSibling.value = `${Math.round(i.value / (i.dataset.rango === 'volumen' ? 1 : i.normal) * 100)}%`;
}

function armar(opciones, rangos) { // opciones: { clave: [[valor, nombre, color], ...] }
  for (const i of todos('[data-rango]')) { const [min, max, normal, step] = rangos[i.dataset.rango]; Object.assign(i, { min, max, step, normal }); }
  for (const caja of todos('[data-clave]')) {
    const { clave } = caja.dataset; caja.setAttribute('role', 'radiogroup');
    for (const [valor, nombre, hex] of opciones[clave]) {
      const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.valor = valor;
      if (caja.classList.contains('muestras')) { b.style.background = hex ?? COLORES[valor]; b.title = nombre; b.setAttribute('aria-label', nombre); }
      else b.textContent = nombre;
      if (clave === 'diseno') { const k = document.createElement('canvas'); k.width = 224; k.height = 180; b.prepend(k); }
      if (clave === 'teclado') { const k = document.createElement('i'); k.style.background = TECLADOS[valor]; b.prepend(k); }
      b.onclick = () => { panel.cambiar(clave, valor); if (clave === 'diseno' || Object.values(colorDe).includes(clave)) golpe = { tipo: 'izq', t: 0 }; if (clave === 'teclado' && cfg.escribir) muestra = 2.6; };
      caja.append(b);
    }
    flechas(caja, (b) => { b.focus(); b.click(); });
  }
}
function dibujarPunteros(color) {
  for (const b of $('.punteros').children) {
    b.querySelector('svg')?.remove();
    b.insertAdjacentHTML('afterbegin', { redondo: `<svg viewBox="-12 -12 24 24">${PUNTEROS.redondo(color)}</svg>`, flecha: `<svg viewBox="-9 -3 34 30">${PUNTEROS.flecha(color)}</svg>`,
      no: '<svg viewBox="-12 -12 24 24" fill="none" stroke="var(--borde)" stroke-width="1.6" stroke-linecap="round"><circle r="6.500" stroke-dasharray="2.500 2.900"/></svg>' }[b.valor]);
  }
}

const escena = crearEscena($('header canvas')), pasos = crearPasos(); escena.medir(300);
panel.alConfigurar((c, opciones, rangos, colores) => { // colores: en que clave guarda su color cada mascota
  const primera = !cfg; cfg = c; colorDe = colores; if (primera) armar(opciones, rangos);
  for (const caja of todos('[data-clave]')) for (const b of caja.children) {
    const si = c[caja.dataset.clave] === b.valor; b.setAttribute('aria-checked', si); b.tabIndex = si ? 0 : -1;
  }
  for (const i of todos('[data-llave]')) { i.checked = c[i.dataset.llave]; if (i.dataset.muestra) i.disabled = !c.volumen || (i.dataset.llave === 'sonidoTeclas' && !c.escribir); }
  for (const i of todos('[data-rango]')) { i.value = c[i.dataset.rango]; medidor(i); }
  // Lo que no hace nada con lo elegido, no se muestra
  for (const [fila, clave] of [['#fila-gato', 'color'], ['#fila-perro', 'colorPerro'], ['#fila-hueso', 'colorHueso'], ['#fila-pibble', 'colorPibble'], ['#fila-cobayo', 'colorCobayo']]) $(fila).hidden = colorDe[c.diseno] !== clave;
  $('#fila-puntero').hidden = $('#fila-tamano-puntero').hidden = c.puntero === 'no';
  $('.teclados').hidden = !c.escribir; $('#sin-teclado').hidden = c.escribir;
  dibujarPunteros(opciones.colorPuntero.find(([v]) => v === c.colorPuntero)[2]);
  $('#pausar').textContent = c.pausado ? 'Reanudar' : 'Pausar'; $('#vestidor').disabled = c.pausado; $('.vista').classList.toggle('pausada', c.pausado);
  $('#nombre').textContent = opciones.diseno.find(([v]) => v === c.diseno)[1]; $('#estado').textContent = c.pausado ? 'En pausa' : 'Siguiendo tu mouse';
  mostrar(); if (primera) { retratar(); escena.dibujar(); requestAnimationFrame(cuadro); } // escondida tambien dibuja, asi al abrir ya esta todo
});
function mostrar() { escena.elegir(cfg.diseno); escena.gato.pintar(cfg[colorDe[cfg.diseno]]); escena.vestir(cfg.cosmeticos); escena.teclado.pintar(cfg.teclado); escena.borde(cfg.borde * 5, 5); }
panel.alMostrar(() => requestAnimationFrame(() => requestAnimationFrame(() => panel.pintado())));
$('#vestidor').onclick = () => panel.vestidor();
$('#pausar').onclick = () => panel.pausar();
$('#cerrar').onclick = () => panel.cerrar();
$('#salir').onclick = () => panel.salir();
addEventListener('keydown', (e) => { if (e.key === 'Escape') panel.cerrar(); });

const R = 0.45, frente = { x: Math.sin(R) * 0.66, z: Math.cos(R) * 0.66 };
function retratar() { // las tarjetas usan la misma escena: se dibuja cada mascota, se copia y se sigue con la elegida
  const faltan = [...$('#mascotas .cartas').children].filter((b) => fotos[b.valor] !== cfg[colorDe[b.valor]]); if (!faltan.length) return;
  for (const b of faltan) {
    const d = b.valor, k = b.querySelector('canvas'), g = k.getContext('2d'), lienzo = $('header canvas'), e = lienzo.width / 300, ancho = 128, alto = ancho * k.height / k.width;
    escena.elegir(d); escena.gato.pintar(cfg[colorDe[d]]); escena.vestir({}); escena.borde(5); escena.teclado.paso(0.016, 0); escena.accesorios(0.016, {});
    escena.gato.raiz.rotation.y = R; escena.gato.posar({ t: 1, sentar: 1, marcha: crearPasos().paso({ x: 0, z: 0 }, R, escena.gato.reposo, 1, 0.016), objetivo: frente });
    escena.dibujar(); g.clearRect(0, 0, k.width, k.height); g.drawImage(lienzo, (150 - ancho / 2) * e, ((escena.gato.probador > 1 ? 133 : 124) - alto / 2) * e, ancho * e, alto * e, 0, 0, k.width, k.height);
    fotos[d] = cfg[colorDe[d]];
  }
  mostrar();
}
let antes = 0;
function cuadro(ms) { // la ventana escondida no pide cuadros, asi que no gasta
  requestAnimationFrame(cuadro); retratar();
  const t = ms / 1000, dt = Math.min(0.05, Math.max(0.001, t - antes)); antes = t;
  if (golpe && (golpe.t += dt) > DURACION_GOLPE) golpe = null;
  const { gato } = escena, marcha = pasos.paso({ x: 0, z: 0 }, R, gato.reposo, 1, dt);
  gato.raiz.rotation.y = R; muestra -= dt; proxima -= dt; teclear += ((muestra > 0 ? 1 : 0) - teclear) * (1 - Math.exp(-14 * dt)); if (teclear < 0.005) teclear = 0;
  if (muestra > 0.3 && proxima < 0) { escena.teclado.apretar(Math.random() < 0.2); proxima = 0.13 + Math.random() * 0.08; }
  const teclas = escena.teclado.paso(dt, teclear); $('header canvas').style.marginTop = `${-16 * teclear}px`;
  escena.accesorios(dt, {});
  gato.posar({ t, faseCola: t * 1.8, sentar: golpe ? 0.3 : 1, golpe, teclear, teclas, alcance: escena.teclado.alcance, feliz: golpe ? 1 : 0, marcha, parpadeo: t % 3.7 < 0.13, girar: Math.sin(t * 0.6) * 0.3, objetivo: frente });
  escena.dibujar();
}
