import * as THREE from 'three';
import { crearModelo } from './modelo.js';
import { crearDiseno } from './disenos.js';
import { crearContorno } from './contorno.js';
import { crearTeclado } from './teclado.js';
import { crearVestuario } from './cosmeticos.js';

export const INCLINACION = 0.87; // unos 50 grados: camara desde arriba
export const MITAD = 2.7;        // unidades desde el centro al borde del canvas

export function crearEscena(canvas, { inclinacion = INCLINACION, medio = [MITAD, MITAD], centro = [0, 0, 0] } = {}) {
  const render = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  const escena = new THREE.Scene();
  const camara = new THREE.OrthographicCamera(-medio[0], medio[0], medio[1], -medio[1], 0.1, 30);
  camara.position.set(centro[0], centro[1] + 10 * Math.sin(inclinacion), centro[2] + 10 * Math.cos(inclinacion));
  camara.lookAt(...centro);
  const sol = new THREE.DirectionalLight(0xffffff, 2.2);
  sol.position.set(-3, 7, 5);
  escena.add(sol, new THREE.AmbientLight(0xffffff, 1.5));
  const hechos = {}, contorno = crearContorno(render), teclado = crearTeclado(), vestuario = crearVestuario();
  let gato, grosor = 0, fino = 1, puestos = {}, medida = '';
  return {
    get gato() { return gato; },
    camara, teclado,
    borde(px, normal = px) { grosor = px; fino = normal; }, // 0: sin borde blanco. normal: el de siempre, para saber que es demasiado fino (los bigotes)
    elegir(diseno) { // 'H': gatito, 'S': shiba, 'E': esqueleto, 'P': pibble, 'C': cobayo, 'D': low-poly
      if (gato) escena.remove(gato.raiz);
      gato = hechos[diseno] ??= diseno === 'D' ? crearDiseno('D') : crearModelo({ S: 'shiba', E: 'esqueleto', P: 'pibble', C: 'cobayo' }[diseno] ?? 'gato');
      escena.add(gato.raiz); gato.raiz.add(teclado.grupo); teclado.grupo.position.set(0, 0, gato.teclado);
      vestuario.poner(gato, puestos);
    },
    vestir(cosmeticos = {}) { puestos = { ...cosmeticos }; vestuario.poner(gato, puestos); },
    accesorios(dt, estado) { return vestuario.paso(dt, puestos, estado); }, // estado: { amasar, dormir, comer, aplasta }
    agregar(objeto) { escena.add(objeto); },
    medir(ancho, alto = ancho) {
      const nueva = [ancho, alto, devicePixelRatio].join(); if (nueva === medida) return; // cambiar el tamano borra el dibujo
      medida = nueva; render.setPixelRatio(devicePixelRatio); render.setSize(ancho, alto);
    },
    dibujar() { render.render(escena, camara); if (grosor) contorno(grosor, fino); },
  };
}
