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
// Un mismo moño en varios colores: se modela en grises y el color se multiplica
export const TINTES = { mono: 0xff6fa8, 'mono-rojo': 0xe8414a, 'mono-amarillo': 0xffc53d, 'mono-celeste': 0x5cb8f0, 'mono-lila': 0xa98bec, 'mono-negro': 0x4a4450 };
const tenidas = {};
export function crearPieza(nombre, linea = 0.018) {
  const tinte = TINTES[nombre], grupo = new THREE.Group(), g = geometria(tinte ? 'mono' : nombre);
  if (tinte && !tenidas[nombre]) { tenidas[nombre] = pintura.clone(); tenidas[nombre].color.set(tinte); }
  grupo.add(new THREE.Mesh(g, tenidas[nombre] ?? pintura), new THREE.Mesh(g, borde(linea)));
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
// Patitas blancas a media transparencia. La tela se estira al cerrarse: los lugares se separan, pero cada patita conserva su forma
function estampar(material, estira) {
  material.onBeforeCompile = (s) => {
    s.uniforms.uEstira = estira;
    s.vertexShader = 'attribute vec2 tela; varying vec2 vTela;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTela = tela;');
    s.fragmentShader = `varying vec2 vTela; uniform float uEstira;
      float ovalo(vec2 p, vec2 c, vec2 r) { return (length((p - c) / r) - 1.0) * min(r.x, r.y); }
      float patita(vec2 p) {
        float d = ovalo(p, vec2(0.0, -0.045), vec2(0.088, 0.066)); p.x = abs(p.x);
        return min(d, min(ovalo(p, vec2(0.042, 0.092), vec2(0.032, 0.042)), ovalo(p, vec2(0.110, 0.035), vec2(0.030, 0.039))));
      }\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { const vec2 paso = vec2(0.50, 0.40); vec2 q = vTela / paso; float fila = floor(q.y); q.x += 0.5 * mod(fila, 2.0);
        vec2 p = (fract(q) - 0.5) * paso * vec2(uEstira, 1.0); float g = mod(fila + floor(q.x), 2.0) < 0.5 ? 0.28 : -0.28;
        float d = patita(mat2(cos(g), sin(g), -sin(g), cos(g)) * p), fino = 0.75 * fwidth(vTela.y) + 0.004;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), 0.5 * (1.0 - smoothstep(-fino, fino, d))); }`);
  };
}
// Cortina redonda: abierta rodea la parte de atras; para cerrarla se estira el angulo hasta que las puntas se juntan adelante
const ABIERTA = 0.57 * Math.PI; // hasta donde llega cada punta, medido desde atras (MEDIA en blender/vestidor.py)
export function crearCortina(nombre, patitas = false) {
  const lisa = crearLisa(nombre, 0.014), { position: p, normal: n } = lisa.objeto.geometry.attributes, a = p.array.slice(), b = n.array.slice();
  lisa.objeto.frustumCulled = false;
  const estira = { value: 1 }, tela = new Float32Array(a.length / 3 * 2);
  if (patitas) {
    for (let i = 0, j = 0; i < a.length; i += 3) { tela[j++] = Math.atan2(a[i], -a[i + 2]) * 1.32; tela[j++] = a[i + 1]; } // 1.32: radio de la cortina
    lisa.objeto.geometry.setAttribute('tela', new THREE.BufferAttribute(tela, 2)); estampar(lisa.objeto.material, estira);
  }
  return { ...lisa, cerrar(k) { // 0 abierta, 1 cerrada
    const s = estira.value = 1 + k * (Math.PI / ABIERTA - 1);
    for (let i = 0; i < a.length; i += 3) {
      const g = Math.atan2(a[i], -a[i + 2]), r = Math.hypot(a[i], a[i + 2]), sen = Math.sin(g), cos = Math.cos(g), sen2 = Math.sin(g * s), cos2 = Math.cos(g * s);
      p.array[i] = r * sen2; p.array[i + 2] = -r * cos2;
      const hacia = b[i] * sen - b[i + 2] * cos, lado = (b[i] * cos + b[i + 2] * sen) / s, l = Math.hypot(hacia, lado, b[i + 1]) || 1; // al estirarse, los pliegues se aplanan
      n.array[i] = (hacia * sen2 + lado * cos2) / l; n.array[i + 1] = b[i + 1] / l; n.array[i + 2] = (lado * sen2 - hacia * cos2) / l;
    }
    p.needsUpdate = n.needsUpdate = true;
  } };
}
