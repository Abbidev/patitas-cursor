// Mini teclado que aparece cuando el usuario escribe. Cuelga de la mascota y sirve para cualquiera de ellas.
import * as THREE from 'three';

const COLUMNAS = 5, FILAS = 3, BAJA = 0.09; // segundos que una tecla (y la pata) tarda en volver
export const ALTO_TECLADO = 0.135;

export function crearTeclado() {
  const grupo = new THREE.Group(), teclas = [];
  const color = (c) => new THREE.MeshBasicMaterial({ color: c });
  const caja = (x, y, z, m) => new THREE.Mesh(new THREE.BoxGeometry(x, y, z), m);
  const linea = caja(0.97, 0.04, 0.55, color(0x120d0c)), base = caja(0.92, 0.12, 0.50, color(0xf78fb0));
  linea.position.y = 0.02; base.position.y = 0.06; grupo.add(linea, base);
  const claras = color(0xfffaf5), rosas = color(0xffc4d6), apretada = color(0xff5c8a);
  for (let f = 0; f < FILAS; f++) for (let c = 0; c < COLUMNAS; c++) {
    const espacio = f === FILAS - 1 && c > 0 && c < 4;
    if (espacio && c !== 2) continue;
    const m = espacio || (c + f * 2) % 4 ? claras : rosas, t = caja(espacio ? 0.49 : 0.135, 0.05, 0.115, m);
    t.position.set((c - 2) * 0.176, ALTO_TECLADO, (f - 1) * 0.155);
    t.lado = c < 2 ? 1 : c > 2 ? 0 : 2; t.normal = m; t.t = 9; grupo.add(t); teclas.push(t);
  }
  const patas = [9, 9]; let turno = 0;
  return {
    grupo,
    apretar() { // alterna las patas; la tecla es al azar porque la app no sabe cual se apreto
      turno ^= 1; patas[turno] = 0;
      const posibles = teclas.filter((t) => t.lado !== turno && t.t > BAJA);
      if (posibles.length) posibles[Math.floor(Math.random() * posibles.length)].t = 0;
    },
    // Devuelve cuanto baja cada pata, de 0 (arriba) a 1 (tocando)
    paso(dt, peso) {
      grupo.visible = peso > 0.02; grupo.scale.setScalar(Math.max(0.01, peso));
      for (const t of teclas) { t.t += dt; const k = t.t < BAJA; t.material = k ? apretada : t.normal; t.position.y = ALTO_TECLADO - (k ? 0.03 : 0); }
      return patas.map((_, i) => { patas[i] += dt; return Math.max(0, 1 - patas[i] / (BAJA * 1.4)); });
    },
  };
}
