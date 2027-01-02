// Ventana de opciones. main.js manda la configuracion y decide si un cambio vale; aca solo se muestra y se pide.
import { crearEscena } from './escena.js';
import { crearPasos } from './pasos.js';
import { DURACION_GOLPE } from './tiempos.js';
import { COLORES_TECLADO } from './teclado.js';
import { crearSonidos } from './sonidos.js';

const COLORES = { naranja: '#f0ac70', gris: '#a6abb5', negro: '#5d5962', atigrado: '#c8ab88', blanco: '#fdf6ec' };
const TECLADOS = { ...Object.fromEntries(Object.entries(COLORES_TECLADO).map(([k, [base]]) => [k, '#' + base.toString(16).padStart(6, '0')])), rgb: 'conic-gradient(#ff4d4d, #ffd83d, #4dff88, #3dc8ff, #a05cff, #ff4db8, #ff4d4d)' };
const LLAVES = [
  ['escribir', 'Escribir con vos', 'Sólo reconoce el espacio. No guarda nada'],
  ['textos', 'Rayitas al hacer click'],
  ['borde', 'Borde blanco'],
  ['esconder', 'Esconder en juegos'],
];
const SONIDOS = [ // llave, nombre, detalle y el que se escucha de muestra al prenderlo
  ['sonidoClick', 'Clicks', 'Al hacer click', 'golpe'], ['sonidoScroll', 'Scroll', 'Al girar la rueda', 'rodar'],
  ['sonidoTeclas', 'Teclado', 'Cuando tu mascota escribe con vos', 'tecla'], ['sonidoOtros', 'Otros', 'Mareo, siesta y vestidor', 'despertar'],
];
const $ = (s) => document.querySelector(s), inputs = {}, sonidos = crearSonidos();
let cfg = null, golpe = null, muestra = 0, teclear = 0, proxima = 0; // muestra: segundos que la mascota sigue escribiendo para mostrar el teclado

for (const [clave, titulo, detalle] of LLAVES) {
  const l = document.createElement('label'); l.className = 'fila llave';
  l.innerHTML = `<span>${titulo}${detalle ? `<small>${detalle}</small>` : ''}</span><input type="checkbox" role="switch">`;
  inputs[clave] = l.lastChild; inputs[clave].onchange = (e) => panel.cambiar(clave, e.target.checked);
  $('#llaves').append(l);
  if (clave === 'escribir') { const f = document.createElement('div'); f.className = 'fila'; f.id = 'fila-teclado'; f.innerHTML = '<span>Teclado</span><div class="opciones muestras muchas" data-clave="teclado"></div>'; $('#llaves').append(f); }
}

for (const [clave, titulo, detalle, muestra] of SONIDOS) {
  const b = document.createElement('button'); b.textContent = titulo; b.title = detalle; b.dataset.sonido = clave;
  b.onclick = () => { const si = !cfg[clave]; panel.cambiar(clave, si); if (si) { sonidos.configurar({ ...cfg, [clave]: true }); sonidos.sonar(muestra); } };
  $('#sonidos').append(b);
}
$('[data-rango=volumen]').onchange = (e) => { sonidos.configurar({ volumen: Number(e.target.value) }); sonidos.sonar('golpe'); }; // al soltar la barra se escucha como queda
for (const i of document.querySelectorAll('[data-rango]')) i.oninput = () => { panel.cambiar(i.dataset.rango, Number(i.value)); medidor(i); };
function medidor(i) { // en los tamanos, 100% es el normal
  i.style.setProperty('--k', `${(i.value - i.min) / (i.max - i.min) * 100}%`); i.nextElementSibling.value = `${Math.round(i.value / (i.dataset.rango === 'volumen' ? 1 : i.normal) * 100)}%`;
}

function armar(opciones, rangos) {
  for (const i of document.querySelectorAll('[data-rango]')) { const [min, max, normal, step] = rangos[i.dataset.rango]; Object.assign(i, { min, max, step, normal }); } // { clave: [[valor, nombre], ...] }
  for (const caja of document.querySelectorAll('[data-clave]')) {
    const { clave } = caja.dataset; caja.setAttribute('role', 'radiogroup');
    caja.setAttribute('aria-label', caja.previousElementSibling.textContent);
    for (const [valor, nombre, hex] of opciones[clave]) {
      const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.valor = valor;
      if (caja.classList.contains('muestras')) { b.style.background = hex ?? (clave === 'color' ? COLORES : TECLADOS)[valor]; b.title = nombre; b.setAttribute('aria-label', nombre); }
      else b.textContent = nombre;
      b.onclick = () => { panel.cambiar(clave, valor); if (['color', 'colorPerro', 'diseno'].includes(clave)) golpe = { tipo: 'izq', t: 0 }; if (clave === 'teclado') muestra = 2.6; };
      caja.append(b);
    }
    caja.onkeydown = (e) => { // con las flechas se pasa de una opcion a otra
      const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!paso) return;
      const b = [...caja.children], i = (b.indexOf(document.activeElement) + paso + b.length) % b.length; e.preventDefault(); b[i].focus(); b[i].click();
    };
  }
}

const escena = crearEscena($('canvas')), pasos = crearPasos(); escena.medir(300);
panel.alConfigurar((c, opciones, rangos) => {
  if (!cfg) armar(opciones, rangos);
  const animar = !cfg; cfg = c;
  for (const caja of document.querySelectorAll('[data-clave]')) for (const b of caja.children) {
    const si = c[caja.dataset.clave] === b.valor; b.setAttribute('aria-checked', si); b.tabIndex = si ? 0 : -1;
  }
  for (const k in inputs) inputs[k].checked = c[k];
  for (const i of document.querySelectorAll('[data-rango]')) { i.value = c[i.dataset.rango]; medidor(i); }
  for (const b of $('#sonidos').children) { b.setAttribute('aria-pressed', c[b.dataset.sonido]); b.disabled = !c.volumen || (b.dataset.sonido === 'sonidoTeclas' && !c.escribir); }
  for (const [fila, si] of [['#fila-teclado', c.escribir], ['#fila-puntero', c.puntero !== 'no']]) { $(fila).classList.toggle('apagada', !si); for (const b of $(fila).querySelectorAll('button')) b.disabled = !si; }
  $('#fila-gato').hidden = c.diseno === 'S'; $('#fila-perro').hidden = c.diseno !== 'S';
  $('#pausar').textContent = c.pausado ? 'Reanudar' : 'Pausar'; $('.vista').classList.toggle('pausada', c.pausado);
  $('#nombre').textContent = opciones.diseno.find(([v]) => v === c.diseno)[1]; $('#estado').textContent = c.pausado ? 'En pausa' : 'Siguiendo tu mouse';
  escena.elegir(c.diseno); escena.gato.pintar(c.diseno === 'S' ? c.colorPerro : c.color); escena.vestir(c.cosmeticos); escena.teclado.pintar(c.teclado); escena.borde(c.borde ? 5 : 0);
  if (animar) requestAnimationFrame(cuadro);
});
$('#vestidor').onclick = () => panel.vestidor();
$('#pausar').onclick = () => panel.pausar();
$('#cerrar').onclick = () => panel.cerrar();
$('#salir').onclick = () => panel.salir();
addEventListener('keydown', (e) => { if (e.key === 'Escape') panel.cerrar(); });

let antes = 0;
function cuadro(ms) { // la ventana escondida no pide cuadros, asi que no gasta
  requestAnimationFrame(cuadro);
  const t = ms / 1000, dt = Math.min(0.05, Math.max(0.001, t - antes)); antes = t;
  if (golpe && (golpe.t += dt) > DURACION_GOLPE) golpe = null;
  const { gato } = escena, r = 0.45, marcha = pasos.paso({ x: 0, z: 0 }, r, gato.reposo, 1, dt);
  gato.raiz.rotation.y = r; muestra -= dt; proxima -= dt; teclear += ((muestra > 0 ? 1 : 0) - teclear) * (1 - Math.exp(-14 * dt)); if (teclear < 0.005) teclear = 0;
  if (muestra > 0.3 && proxima < 0) { escena.teclado.apretar(Math.random() < 0.2); proxima = 0.13 + Math.random() * 0.08; }
  const teclas = escena.teclado.paso(dt, teclear); $('canvas').style.marginTop = `${-16 * teclear}px`;
  escena.accesorios(dt, {});
  gato.posar({ t, faseCola: t * 1.8, sentar: golpe ? 0.3 : 1, golpe, teclear, teclas, alcance: escena.teclado.alcance, feliz: golpe ? 1 : 0, marcha, parpadeo: t % 3.7 < 0.13, girar: Math.sin(t * 0.6) * 0.3, objetivo: { x: Math.sin(r) * 0.66, z: Math.cos(r) * 0.66 } });
  escena.dibujar();
}
