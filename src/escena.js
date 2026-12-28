import * as THREE from 'three';
import { crearModelo } from './modelo.js';
import { crearDiseno } from './disenos.js';

export const INCLINACION = 0.87; // unos 50 grados: camara desde arriba
export const MITAD = 2.7;        // unidades desde el centro al borde del canvas

export function crearEscena(canvas) {
  const render = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  const escena = new THREE.Scene();
  const camara = new THREE.OrthographicCamera(-MITAD, MITAD, MITAD, -MITAD, 0.1, 30);
  camara.position.set(0, 10 * Math.sin(INCLINACION), 10 * Math.cos(INCLINACION));
  camara.lookAt(0, 0, 0);
  const sol = new THREE.DirectionalLight(0xffffff, 2.2);
  sol.position.set(-3, 7, 5);
  escena.add(sol, new THREE.AmbientLight(0xffffff, 1.5));
  const hechos = {};
  let gato;
  return {
    get gato() { return gato; },
    camara,
    elegir(diseno) { // 'H': el de Blender, 'D': low-poly
      if (gato) escena.remove(gato.raiz);
      gato = hechos[diseno] ??= diseno === 'D' ? crearDiseno('D') : crearModelo();
      escena.add(gato.raiz);
    },
    medir(px) { render.setPixelRatio(devicePixelRatio); render.setSize(px, px); },
    dibujar() { render.render(escena, camara); },
  };
}
