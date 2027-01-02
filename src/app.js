import { crearEscena, INCLINACION, MITAD } from './escena.js';
import { crearMovimiento, crearMareo, crearBolita } from './movimiento.js';
import { crearPasos } from './pasos.js';
import { crearSonidos } from './sonidos.js';
import { PUNTEROS } from './punteros.js';
import { especial } from './cosmeticos.js';
import { IMPACTO, DURACION_GOLPE } from './tiempos.js';

const puntero = document.getElementById('puntero');
const caja = document.getElementById('gato'), zzz = document.getElementById('zzz');
const escena = crearEscena(caja.querySelector('canvas')), { medir, dibujar } = escena;
const SEN = Math.sin(INCLINACION);
const mover = crearMovimiento(), sonidos = crearSonidos();
const bolita = crearBolita(), pasos = crearPasos();
let detectarMareo = crearMareo();

const SENTARSE = 0.7, DORMIRSE = 8; // segundos sin mover el mouse
const DE_ESPALDAS = 1.95;           // radianes: unos 110 grados desde el frente
const DE_COSTADO = 1.0;             // el pibble duerme panza arriba, y de costado la panza no se ve
const UMBRAL_ARRASTRE = 6;          // px con el boton apretado
const MAREO = 3;                    // segundos
let cfg = null, unidad = 34, lado = 0, listo = false, estado = {};
let previo = null, abajo = null, antes = {}, ultimaVez = 0, ultimaAccion = 0;
let golpe = null, fase = 0, mirar = 0, faseCola = 0, ultimoRodar = -9, finMareo = -9;
let gesto = null, pesoGesto = 0, falsa = null; // falsa: mouse simulado, solo para la prueba
let ultimaTecla = -9, ultimoToque = -9, ultimoEspacio = -9, escribiendo = false, teclear = 0, movido = 0, amasar = 0, comer = 0, proximoPan = 0, deFrente = null, sale = null;
let rumbo = 0, andar = 0, sentar = 0, dormir = 0, arrastrar = 0, bola = 0, mareo = 0, dormido = false;

nativo.alConfigurar((c) => {
  cfg = c; unidad = c.tamano;
  lado = Math.round(unidad * MITAD * 2);
  medir(lado); escena.elegir(c.diseno); escena.gato.pintar(c.color); escena.vestir(c.cosmeticos); escena.teclado.pintar(c.teclado); sonidos.configurar(c);
  escena.borde(c.borde * unidad * 0.1, unidad * 0.1);
  puntero.innerHTML = c.punteroReal ? '' : `<g transform="scale(${c.tamanoPuntero})">${PUNTEROS[c.puntero](c.tinte)}</g>`; // si Windows muestra el suyo, no se dibuja otro
});
nativo.alAparecer((x, y) => { sale = { x, y }; }); // vuelve del vestidor y camina desde ahi hasta el mouse
nativo.alGirarRueda((n) => {
  if (!previo || golpe) return;
  bolita.girar(n);
  if (ultimaVez - ultimoRodar > 0.45) { sonidos.sonar('rodar'); ultimoRodar = ultimaVez; }
});

// Avisa que se apreto una tecla y si fue el espacio; de las demas, nunca cual. Hacen falta dos seguidas, para que un atajo suelto no lo active
nativo.alEscribir((espacio) => {
  if (!previo || !cfg.escribir) return;
  const seguida = ultimaVez - ultimaTecla < 1.2; ultimaTecla = ultimaVez;
  if (seguida) escribiendo = true;
  if (!escribiendo || ultimaVez - (espacio ? ultimoEspacio : ultimoToque) < 0.055) return; // con una tecla mantenida no se acelera de mas
  ultimoToque = ultimaVez; if (espacio) ultimoEspacio = ultimaVez;
  escena.teclado.apretar(espacio);
  sonidos.sonar('tecla');
});

const suave = (a, b, vel, dt) => a + (b - a) * (1 - Math.exp(-vel * dt));

// Tres rayitas negras pintadas en el piso: salen del golpe, del lado opuesto al gato, y el gato las tapa si esta delante
const RAYITAS = 'M20 11V3M12.5 13.5L7 7.5M27.5 13.5L33 7.5';
function rayitas(fuerte, x, y) {
  if (!cfg.textos) return;
  const e = document.createElement('div');
  e.className = 'rayitas';
  // Borde blanco finito, para que tambien se vean sobre fondos oscuros
  e.innerHTML = `<svg viewBox="0 0 40 40"><path d="${RAYITAS}" stroke="#fff" stroke-width="4.6" opacity=".75"/><path d="${RAYITAS}" stroke="#111" stroke-width="2.8"/></svg>`;
  const angulo = Math.atan2(Math.sin(rumbo), -Math.cos(rumbo));
  e.style.transform = `translate(${x}px, ${y}px) scale(1, ${SEN}) rotate(${angulo}rad) scale(${(unidad / 34) * (fuerte ? 1.25 : 0.95) * (cfg.borde ? 1.25 : 1)})`;
  caja.before(e); // debajo del gato
  setTimeout(() => e.remove(), 280);
}

// Un pancito recien horneado que sube al lado de la mascota, mientras amasa
const PAN = `<svg viewBox="0 0 64 44"><defs><linearGradient id="miga" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="#ffd58c"/><stop offset=".5" stop-color="#f3a851"/><stop offset="1" stop-color="#cf7434"/></linearGradient></defs>
  <path d="M7 31C2 21 9 12 19 11C25 4 39 3 45 9C56 9 63 19 58 30C56 37 49 39 32 39C15 39 9 37 7 31Z" fill="url(#miga)" stroke="#fff" stroke-width="8" stroke-linejoin="round"/>
  <path d="M7 31C2 21 9 12 19 11C25 4 39 3 45 9C56 9 63 19 58 30C56 37 49 39 32 39C15 39 9 37 7 31Z" fill="url(#miga)" stroke="#5a2f1c" stroke-width="2.6" stroke-linejoin="round"/>
  <path d="M10 31C15 36 48 37 55 30C53 35 47 36.600 32 36.600C17 36.600 12 35 10 31Z" fill="#b65f2b" opacity=".55"/>
  <g fill="#fff0cc" stroke="#a9592a" stroke-width="1.500"><path d="M17 15C23 16 26 21 25 27C20 25 16 21 17 15Z"/><path d="M29 11C36 13 39 19 37 26C31 23 28 17 29 11Z"/><path d="M42 12C49 14 51 20 49 26C44 23 41 18 42 12Z"/></g>
  <path d="M10 21C11 17 14 15 17 14.500" fill="none" stroke="#fff3d6" stroke-width="2.600" stroke-linecap="round"/><circle cx="54" cy="21" r="1.500" fill="#fff3d6"/></svg>`;
function pan() {
  const e = document.createElement('div'); e.className = 'pan'; e.innerHTML = `<span>+1</span>${PAN}`;
  if (previo.x + unidad * 3.2 > cfg.pantalla.ancho) e.classList.add('izq'); // contra el borde de la pantalla sale del otro lado
  e.style.fontSize = `${unidad * 0.56}px`; e.onanimationend = (a) => { if (a.target === e) e.remove(); }; caja.append(e);
}

function golpear(tipo) { bolita.cortar(); golpe = { tipo, t: 0, sono: false }; ultimaAccion = ultimaVez; }

function cuadro(ms) {
  requestAnimationFrame(cuadro);
  if (!cfg) return;
  const t = ms / 1000, dt = Math.max(0.001, Math.min(0.05, t - ultimaVez));
  ultimaVez = t;

  const p = cfg.pausado ? null : falsa ?? nativo.posicion(), s = cfg.pantalla;
  const x = p && (p.x - s.x) / s.escala, y = p && (p.y - s.y) / s.escala;
  const dentro = p && x >= 0 && y >= 0 && x < s.ancho && y < s.alto;
  puntero.style.visibility = dentro ? 'visible' : 'hidden';
  if (dentro) puntero.style.transform = `translate(${x}px, ${y}px)`;
  const suelto = dentro && !cfg.capturado; // en el vestidor queda solo el puntero
  caja.style.visibility = suelto ? 'visible' : 'hidden';
  if (!listo) { dibujar(); listo = true; nativo.listo(); }
  if (!suelto) { previo = abajo = golpe = null; bolita.cortar(); ultimaAccion = t; return; }

  if (!previo) { mover.reiniciar(); pasos.reiniciar(); if (sale) mover.situar((sale.x - s.x) / s.escala / unidad, (sale.y - s.y) / s.escala / (unidad * SEN)); sale = null; detectarMareo = crearMareo(); nativo.botones(); previo = { x, y }; }
  movido = movido * Math.exp(-dt / 0.15) + Math.hypot(x - previo.x, y - previo.y);
  if (x !== previo.x || y !== previo.y) ultimaAccion = t;
  previo = { x, y };

  // Botones
  const b = nativo.botones();
  if (b.izq && !antes.izq) { abajo = { x, y, arrastra: false }; golpear('izq'); }
  if (!b.izq) abajo = null;
  if (b.der && !antes.der) golpear('der');
  if (b.medio && !antes.medio) golpear('medio');
  antes = b;
  if (abajo) {
    ultimaAccion = t;
    if (Math.hypot(x - abajo.x, y - abajo.y) > UMBRAL_ARRASTRE) abajo.arrastra = true;
  }
  if (golpe) {
    golpe.t += dt;
    if (!golpe.sono && golpe.t >= IMPACTO) { // texto y ruido justo cuando la pata toca el piso
      golpe.sono = true;
      sonidos.sonar(golpe.tipo === 'medio' ? 'golpeDoble' : 'golpe');
      rayitas(golpe.tipo === 'medio', x, y);
    }
    if (golpe.t > DURACION_GOLPE) golpe = null;
  }

  if (detectarMareo(x, y, dt) && t > finMareo) {
    finMareo = t + MAREO;
    sonidos.sonar('mareo');
  }
  if (t < finMareo) ultimaAccion = t;

  const gx = x / unidad, gz = y / (unidad * SEN);
  const m = mover.paso(gx, gz, dt, escena.gato.distancia);
  rumbo = m.rumbo;

  // Mezcla de poses
  if (t - ultimaTecla > 1.5 || movido > 12 || golpe || abajo) escribiendo = false; // el mouse manda
  if (escribiendo) ultimaAccion = t;
  teclear = suave(teclear, escribiendo ? 1 : 0, escribiendo ? 14 : 18, dt);
  if (teclear < 0.005) teclear = 0;
  const quieto = t - ultimaAccion;
  andar = suave(andar, Math.min(1, m.camino / dt / 5 + m.giro / dt / 8), 12, dt);
  sentar = suave(sentar, escribiendo || quieto > SENTARSE ? 1 : 0, escribiendo ? 14 : quieto > SENTARSE ? 6 : 18, dt);
  const siesta = quieto > DORMIRSE, hace = especial(cfg.cosmeticos), cocina = hace === 'chef', cine = hace === 'lentes3d'; // con el gorro de chef amasa y con los lentes 3D come pochoclos
  dormir = suave(dormir, siesta && !cocina && !cine ? 1 : 0, siesta ? 3 : 18, dt);
  amasar = suave(amasar, siesta && cocina ? 1 : 0, siesta ? 5 : 18, dt); if (amasar < 0.005) amasar = 0;
  comer = suave(comer, siesta && cine ? 1 : 0, siesta ? 5 : 18, dt); if (comer < 0.005) comer = 0;
  if (amasar < 0.9) proximoPan = t + 2.5; else if (t > proximoPan) { pan(); proximoPan = t + 4; }
  arrastrar = suave(arrastrar, abajo?.arrastra ? 1 : 0, 14, dt);
  const rodada = bolita.paso(dt);
  if (rodada.activa) ultimaAccion = t;
  bola = Math.max(0, Math.min(1, bola + (rodada.activa ? dt : -dt) / 0.15));
  mareo = suave(mareo, t < finMareo ? 1 : 0, 7, dt);
  if (quieto > DORMIRSE !== dormido) { dormido = !dormido; if (!cocina && !cine) sonidos.sonar(dormido ? 'dormir' : 'despertar'); }
  const { reposo } = escena.gato;
  const marcha = pasos.paso(m.pos, m.rumbo, reposo, Math.max(sentar, dormir, bola), dt);
  // Las fases se acumulan: asi cambiar la velocidad nunca produce saltos
  fase = marcha.fase;
  // La cabeza se adelanta hacia el mouse antes de que el cuerpo gire
  const ox = gx - m.pos.x, oz = gz - m.pos.z, desvio = Math.atan2(ox, oz) - m.rumbo;
  mirar = suave(mirar, Math.sin(desvio) * 0.6 * Math.min(1, Math.hypot(ox, oz)), 16, dt);
  faseCola += dt * (1.8 + 1.8 * andar);

  // Gestos: bufa con el click de la rueda, orejas bajas si lo arrastras, y un "¿eh?" un rato despues de quedarse quieto
  const quiere = golpe?.tipo === 'medio' ? 'enojo' : arrastrar > 0.4 ? 'triste' : quieto > 3 && quieto < 4.6 ? 'huh' : null;
  if (quiere) gesto = quiere;
  pesoGesto = suave(pesoGesto, quiere ? 1 : 0, 20, dt);
  const { gato } = escena;
  // Al escribir, amasar o comer se queda como estaba. Solo si esta muy de espaldas se da vuelta, porque no se veria nada
  const ocupado = Math.max(teclear, amasar, comer), panza = gato.panza ? dormir : 0, gira = Math.max(ocupado, panza), mira = Math.atan2(Math.sin(m.rumbo), Math.cos(m.rumbo)); // mira: 0 de frente, PI de espaldas
  if (gira < 0.005) deFrente = null; else deFrente ??= Math.abs(mira) > (ocupado ? DE_ESPALDAS : DE_COSTADO);
  gato.raiz.rotation.y = m.rumbo + (deFrente ? (Math.sign(mira) * 0.35 - mira) * gira : 0);
  const compas = Math.sin(t * 5.2), aplasta = [Math.max(0, compas), Math.max(0, -compas)];
  const toques = escena.teclado.paso(dt, teclear), teclas = amasar > teclear ? aplasta : toques;
  const pochoclos = escena.accesorios(dt, { amasar, dormir, comer, aplasta });
  if (pochoclos) { gesto = pochoclos.gesto; pesoGesto = 1; }
  gato.posar({ feliz: golpe ? 1 : 0, gesto, pesoGesto, t, fase, faseCola, andar, sentar, dormir, arrastrar, mareo, bola, anguloBola: rodada.angulo, golpe, marcha, mirar, teclear: ocupado, manos: comer > teclear ? pochoclos?.manos : null, teclas, alcance: escena.teclado.alcance,
    giro: m.falta, objetivo: { x: gx - m.pos.x, z: gz - m.pos.z },
    parpadeo: amasar > 0.5 || t % 3.7 < 0.13, girar: Math.sin(t * 0.6) * 0.3 * sentar });
  zzz.classList.toggle('si', dormir > 0.8);

  caja.style.transform = `translate(${m.pos.x * unidad - lado / 2}px, ${m.pos.z * unidad * SEN - lado / 2}px)`;
  dibujar();
  estado = { x, y, rumbo: m.rumbo, giro: gato.raiz.rotation.y, sentar, dormir, bola, mareo, teclear, amasar, comer, panes: document.querySelectorAll('.pan').length, enAire: marcha.enAire };
}
requestAnimationFrame(cuadro);
window.diagnostico = () => ({ ...estado, puntero: puntero.childElementCount, visible: caja.style.visibility, lado });
window.simular = golpear;
window.simularMouse = (x, y) => { const s = cfg.pantalla; falsa = { x: s.x + x * s.escala, y: s.y + y * s.escala }; };
