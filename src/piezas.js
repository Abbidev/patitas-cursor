// Piezas modeladas en Blender (blender/vestidor.py): el probador, los cosmeticos y los objetos de las siestas.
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
// Pieza del probador: misma luz calida y misma linea oscura que el gatito. El color se le pone despues, segun el tema
const rampaCalida = new Uint8Array(64 * 4);
for (let i = 0; i < 64; i++) { const k = THREE.MathUtils.smoothstep(i / 63, 0.42, 0.92); rampaCalida.set([92 + 163 * k, 66 + 189 * k, 74 + 181 * k, 255], i * 4); }
const luzCalida = new THREE.DataTexture(rampaCalida, 64, 1);
luzCalida.magFilter = luzCalida.minFilter = THREE.LinearFilter; luzCalida.needsUpdate = true;
export function crearLisa(nombre, linea = 0.026) {
  const g = geometria(nombre), m = new THREE.Mesh(g, new THREE.MeshToonMaterial({ gradientMap: luzCalida, side: THREE.DoubleSide })), b = new THREE.Mesh(g, borde(linea));
  b.frustumCulled = false; m.add(b);
  return { objeto: m, pintar(color) { m.material.color.set(color).multiplyScalar(0.86); } }; // las luces suman mas de 1
}
// Cortina redonda: abierta rodea la parte de atras; para cerrarla se estira el angulo hasta que las puntas se juntan adelante
const ABIERTA = 0.57 * Math.PI; // hasta donde llega cada punta, medido desde atras (MEDIA en blender/vestidor.py)
export function crearCortina(nombre) {
  const lisa = crearLisa(nombre, 0.014), { position: p, normal: n } = lisa.objeto.geometry.attributes, a = p.array.slice(), b = n.array.slice();
  lisa.objeto.frustumCulled = false;
  return { ...lisa, cerrar(k) { // 0 abierta, 1 cerrada
    const s = 1 + k * (Math.PI / ABIERTA - 1);
    for (let i = 0; i < a.length; i += 3) {
      const g = Math.atan2(a[i], -a[i + 2]), r = Math.hypot(a[i], a[i + 2]), sen = Math.sin(g), cos = Math.cos(g), sen2 = Math.sin(g * s), cos2 = Math.cos(g * s);
      p.array[i] = r * sen2; p.array[i + 2] = -r * cos2;
      const hacia = b[i] * sen - b[i + 2] * cos, lado = (b[i] * cos + b[i + 2] * sen) / s, l = Math.hypot(hacia, lado, b[i + 1]) || 1; // al estirarse, los pliegues se aplanan
      n.array[i] = (hacia * sen2 + lado * cos2) / l; n.array[i + 1] = b[i + 1] / l; n.array[i + 2] = (lado * sen2 - hacia * cos2) / l;
    }
    p.needsUpdate = n.needsUpdate = true;
  } };
}
