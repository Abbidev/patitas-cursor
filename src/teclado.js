// Mini teclado que aparece cuando el usuario escribe. Cuelga de la mascota y sirve para cualquiera de ellas.
import * as THREE from 'three';

const COLUMNAS = 5, FILAS = 3, BAJA = 0.09; // segundos que una tecla (y la pata) tarda en volver
export const ALTO_TECLADO = 0.135;
export const COLORES_TECLADO = { // base, teclas, teclas de color y tecla apretada
  rosa: [0xf78fb0, 0xfffaf5, 0xffc4d6, 0xff5c8a],
  rojo: [0xd8433f, 0xfffaf5, 0xffb3a8, 0xa81f26],
  amarillo: [0xf2bd3a, 0xfffaf0, 0xffe39a, 0xe08a00],
  verde: [0x63b57a, 0xfbfff8, 0xbfe8c6, 0x2f8a4e],
  celeste: [0x6db9e8, 0xf8fdff, 0xc2e5fa, 0x2b86c5],
  gris: [0xb4b8c0, 0xffffff, 0xdfe2e7, 0x7c828e],
  negro: [0x2b2c33, 0x53555f, 0x3f414a, 0xf2f2f5],
  rgb: [0x17181d, 0, 0, 0xffffff], // el color de cada tecla se calcula en cada cuadro
};

export function crearTeclado() {
  const grupo = new THREE.Group(), teclas = [];
  const color = (c) => new THREE.MeshBasicMaterial({ color: c });
  const caja = (x, y, z, m) => new THREE.Mesh(new THREE.BoxGeometry(x, y, z), m);
  const linea = caja(0.97, 0.04, 0.55, color(0x120d0c)), base = caja(0.92, 0.12, 0.50, color(0));
  linea.position.y = 0.02; base.position.y = 0.06; grupo.add(linea, base);
  const claras = color(0), tenidas = color(0), apretada = color(0), arcoiris = Array.from({ length: COLUMNAS }, () => color(0));
  let rgb = false, tiempo = 0;
  for (let f = 0; f < FILAS; f++) for (let c = 0; c < COLUMNAS; c++) {
    const espacio = f === FILAS - 1 && c > 0 && c < 4;
    if (espacio && c !== 2) continue;
    const m = espacio || (c + f * 2) % 4 ? claras : tenidas, t = caja(espacio ? 0.49 : 0.135, 0.05, 0.115, m);
    t.position.set((c - 2) * 0.176, ALTO_TECLADO, (f - 1) * 0.155);
    t.lado = c < 2 ? 1 : c > 2 ? 0 : 2; t.normal = m; t.columna = c; t.t = 9; grupo.add(t); teclas.push(t);
  }
  const patas = [9, 9]; let turno = 0;
  return {
    grupo,
    pintar(nombre) {
      const c = COLORES_TECLADO[nombre] ?? COLORES_TECLADO.rosa; rgb = nombre === 'rgb';
      [base.material, claras, tenidas, apretada].forEach((m, i) => m.color.set(c[i]));
    },
    apretar() { // alterna las patas; la tecla es al azar porque la app no sabe cual se apreto
      turno ^= 1; patas[turno] = 0;
      const posibles = teclas.filter((t) => t.lado !== turno && t.t > BAJA);
      if (posibles.length) posibles[Math.floor(Math.random() * posibles.length)].t = 0;
    },
    // Devuelve cuanto baja cada pata, de 0 (arriba) a 1 (tocando)
    paso(dt, peso) {
      grupo.visible = peso > 0.02; grupo.scale.setScalar(Math.max(0.01, peso));
      if (rgb && grupo.visible) { tiempo += dt; arcoiris.forEach((m, i) => m.color.setHSL((((i * 0.13 - tiempo * 0.35) % 1) + 1) % 1, 1, 0.58)); } // una ola de colores que cruza el teclado
      for (const t of teclas) { t.t += dt; const k = t.t < BAJA; t.material = k ? apretada : rgb ? arcoiris[t.columna] : t.normal; t.position.y = ALTO_TECLADO - (k ? 0.03 : 0); }
      return patas.map((_, i) => { patas[i] += dt; return Math.max(0, 1 - patas[i] / (BAJA * 1.4)); });
    },
  };
}
