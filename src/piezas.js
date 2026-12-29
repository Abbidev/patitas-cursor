// Piezas modeladas en Blender (blender/vestidor.py): el vestidor, los cosmeticos y los objetos de las siestas.
import * as THREE from 'three';
import datos from './vestidor-datos.js';

const leer = (s, Tipo) => new Tipo(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
const puntos = (s) => Float32Array.from(leer(s, Int16Array), (v) => v * 4 / 32767), normales = (s) => Float32Array.from(leer(s, Int8Array), (v) => v / 127);
const rampa = new Uint8Array(64 * 4);
for (let i = 0; i < 64; i++) { const k = THREE.MathUtils.smoothstep(i / 63, 0.1, 0.9); rampa.set([196 + 59 * k, 182 + 73 * k, 200 + 55 * k, 255], i * 4); }
const gradientMap = new THREE.DataTexture(rampa, 64, 1);
gradientMap.magFilter = gradientMap.minFilter = THREE.LinearFilter; gradientMap.needsUpdate = true;
const pintura = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap, side: THREE.DoubleSide });
const bordes = {};
function borde(g) { // linea oscura: la misma malla, un poco inflada y al reves
  if (bordes[g]) return bordes[g];
  const m = bordes[g] = new THREE.MeshBasicMaterial({ color: 0x2a1220, side: THREE.BackSide });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${g.toFixed(4)};`); };
  m.customProgramCacheKey = () => 'borde' + g;
  return m;
}
const geometrias = {};
function geometria(nombre) {
  if (geometrias[nombre]) return geometrias[nombre];
  const d = datos[nombre], g = new THREE.BufferGeometry(), c = new THREE.Color(), col = Float32Array.from(leer(d.col, Uint8Array));
  for (let i = 0; i < col.length; i += 3) { c.setRGB(col[i] / 255, col[i + 1] / 255, col[i + 2] / 255, THREE.SRGBColorSpace); col.set([c.r, c.g, c.b], i); }
  g.setAttribute('position', new THREE.BufferAttribute(puntos(d.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(normales(d.nor), 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(leer(d.caras, Uint32Array), 1));
  return geometrias[nombre] = g;
}
export function crearPieza(nombre, linea = 0.018) {
  const grupo = new THREE.Group(), g = geometria(nombre);
  grupo.add(new THREE.Mesh(g, pintura), new THREE.Mesh(g, borde(linea)));
  for (const m of grupo.children) m.frustumCulled = false;
  return grupo;
}
// Pieza con dos poses: devuelve tambien como pasar de una (0) a la otra (1)
export function crearMovil(nombre, linea) {
  const objeto = crearPieza(nombre, linea), g = geometria(nombre), p = g.attributes.position, n = g.attributes.normal;
  const a = p.array.slice(), b = puntos(datos[nombre].pos2), na = n.array.slice(), nb = normales(datos[nombre].nor2);
  return { objeto, poner(k) {
    for (let i = 0; i < a.length; i++) { p.array[i] = a[i] + (b[i] - a[i]) * k; n.array[i] = na[i] + (nb[i] - na[i]) * k; }
    p.needsUpdate = n.needsUpdate = true;
  } };
}
