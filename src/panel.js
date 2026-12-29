// Ventana de opciones. main.js manda la configuracion y decide si un cambio vale; aca solo se muestra y se pide.
import { crearEscena } from './escena.js';
import { crearPasos } from './pasos.js';
import { DURACION_GOLPE } from './tiempos.js';

const COLORES = { naranja: '#f0ac70', gris: '#a6abb5', negro: '#5d5962', atigrado: '#c8ab88', blanco: '#fdf6ec' };
const DIBUJOS = {
  redondo: '<circle cx="14" cy="14" r="7" fill="#ff5c8a" stroke="#fff" stroke-width="2.5"/><circle cx="14" cy="14" r="8.7" fill="none" stroke="#2a1815" stroke-opacity=".25"/>',
  flecha: '<path d="M7 4v17l4.2-3.8 2.9 6.6 3.2-1.4-2.9-6.4 5.7-.2z" fill="#fff" stroke="#ff5c8a" stroke-width="2" stroke-linejoin="round"/>',
  no: '<circle cx="14" cy="14" r="8" fill="none" stroke="#7d655d" stroke-width="2"/><path d="M8.5 19.5l11-11" stroke="#7d655d" stroke-width="2"/>',
};
const LLAVES = [
  ['borde', 'Borde blanco', 'Para que se distinga sobre cualquier fondo'],
  ['textos', 'Rayitas al hacer click', 'Las tres líneas donde golpea la pata'],
  ['escribir', 'Escribir con vos', 'Saca su mini teclado cuando escribís. No sabe qué teclas apretás'],
  ['sonidoTeclas', 'Sonido del mini teclado', 'Un ruidito suave en cada tecla'],
  ['esconder', 'Esconder en juegos', 'Desaparece mientras jugás en pantalla completa'],
];
const $ = (s) => document.querySelector(s), inputs = {};
let cfg = null, golpe = null;

for (const [clave, titulo, detalle] of LLAVES) {
  const l = document.createElement('label'); l.className = 'fila';
  l.innerHTML = `<span>${titulo}<small>${detalle}</small></span><input type="checkbox" role="switch">`;
  inputs[clave] = l.lastChild; inputs[clave].onchange = (e) => panel.cambiar(clave, e.target.checked);
  $('#llaves').append(l);
}

function armar(opciones) { // { clave: [[valor, nombre], ...] }
  for (const caja of document.querySelectorAll('[data-clave]')) {
    const { clave } = caja.dataset; caja.setAttribute('role', 'radiogroup');
    caja.setAttribute('aria-label', clave === 'color' ? 'Color' : caja.parentElement.querySelector('h2').textContent);
    for (const [valor, nombre] of opciones[clave]) {
      const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.valor = valor;
      if (clave === 'color') { b.style.background = COLORES[valor]; b.title = nombre; b.setAttribute('aria-label', nombre); }
      else { b.textContent = nombre; if (clave === 'puntero') b.insertAdjacentHTML('afterbegin', `<svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">${DIBUJOS[valor]}</svg>`); }
      b.onclick = () => { panel.cambiar(clave, valor); if (clave === 'color' || clave === 'diseno') golpe = { tipo: 'izq', t: 0 }; };
      caja.append(b);
    }
    caja.onkeydown = (e) => { // con las flechas se pasa de una opcion a otra
      const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!paso) return;
      const b = [...caja.children], i = (b.indexOf(document.activeElement) + paso + b.length) % b.length; e.preventDefault(); b[i].focus(); b[i].click();
    };
  }
}

const escena = crearEscena($('canvas')), pasos = crearPasos(); escena.medir(370);
panel.alConfigurar((c, opciones) => {
  if (!cfg) armar(opciones);
  const animar = !cfg; cfg = c;
  for (const caja of document.querySelectorAll('[data-clave]')) for (const b of caja.children) {
    const si = c[caja.dataset.clave] === b.valor; b.setAttribute('aria-checked', si); b.tabIndex = si ? 0 : -1;
  }
  for (const k in inputs) inputs[k].checked = c[k];
  inputs.sonidoTeclas.disabled = !c.escribir || c.sonido === 'no';
  $('#pausar').textContent = c.pausado ? 'Reanudar' : 'Pausar'; $('.vista').classList.toggle('pausada', c.pausado);
  escena.elegir(c.diseno); escena.gato.pintar(c.color); escena.borde(c.borde ? 7 : 0);
  if (animar) requestAnimationFrame(cuadro);
});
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
  gato.raiz.rotation.y = r; escena.teclado.paso(dt, 0);
  gato.posar({ t, faseCola: t * 1.8, sentar: golpe ? 0.3 : 1, golpe, feliz: golpe ? 1 : 0, marcha, parpadeo: t % 3.7 < 0.13, girar: Math.sin(t * 0.6) * 0.3, objetivo: { x: Math.sin(r) * 0.66, z: Math.cos(r) * 0.66 } });
  escena.dibujar();
}
