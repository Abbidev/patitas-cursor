// El gato low-poly, armado con formas simples.
// Misma interfaz que modelo.js: { raiz, pintar(color), posar(pose), reposo }. Mira hacia +Z, apoya en y=0.
import * as THREE from 'three';
import { IMPACTO, DURACION_GOLPE } from './tiempos.js';
import { ALTO_TECLADO, AL_ESPACIO } from './teclado.js';

const TECLADO = 0.96;

const PALETAS = {
  naranja: { pelo: 0xffb070, raya: 0xb86a48, panza: 0xffeed6 },
  gris: { pelo: 0xa9b0bd, raya: 0x6b7386, panza: 0xf4f5f8 },
  negro: { pelo: 0x55505f, raya: 0x37333f, panza: 0xf3ece6 },
  atigrado: { pelo: 0xc4ab8d, raya: 0x6f5a4c, panza: 0xfff8ee },
  blanco: { pelo: 0xfff6ea, raya: 0xe2bd98, panza: 0xffffff },
};

const BASE = {
  cabeza: { r: 0.4, s: [1.12, 0.94, 0.92], y: 0.5, z: 0.8 },
  ojo: { r: 0.075, x: 0.42, y: 0.05, alto: 1.25 }, hocico: 0.13,
  oreja: { r: 0.17, h: 0.36, x: 0.62, y: 0.7, giro: 0.32 },
  cuerpo: { atras: 0.3, medio: 0.3, cuello: 0.23, sube: 0.24 },
  pata: { l: 0.5, r: 0.1, pie: 0.125 }, muslo: 0.23, cola: { r: 0.075, l: 1.15 },
  borde: 0.032, colorBorde: 0x3b241a, acabado: 'toon', saca: 0.75, rubor: 0, bigote: 0.012, bola: 0.52,
  iris: null, pupila: 0.7, rayasCara: false, mechones: false, envuelve: 0, piesOscuros: false,
  parche: true, natural: false, fundir: 0, // fundir: borra las lineas entre partes que se tocan (en unidades de profundidad)
};
export const DISENOS = {
  D: { ...BASE, nombre: 'Low-poly', acabado: 'facetas', borde: 0,
    cabeza: { r: 0.44, s: [1.12, 0.92, 0.92], y: 0.48, z: 0.78 }, ojo: { r: 0.085, x: 0.43, y: 0.03, alto: 1.2 },
    oreja: { r: 0.19, h: 0.4, x: 0.62, y: 0.68, giro: 0.34 }, pata: { l: 0.44, r: 0.105, pie: 0.13 }, bola: 0.55 },
};

const mezcla = THREE.MathUtils.lerp, tramo = THREE.MathUtils.smoothstep, limitar = THREE.MathUtils.clamp;
const f = (n) => n.toFixed(4);

const GLSL = /* glsl */`
uniform vec3 uPelo, uRaya, uPanza, uLinea;
varying vec3 vP; varying float vT;
float corte(float v) { float w = max(fwidth(v), 1e-4); return smoothstep(-w, w, v); } // 1 si v > 0
float azar(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float ruido(vec3 p) { vec3 i = floor(p), g = fract(p); g = g*g*(3.-2.*g);
  return mix(mix(mix(azar(i),azar(i+vec3(1,0,0)),g.x),mix(azar(i+vec3(0,1,0)),azar(i+vec3(1,1,0)),g.x),g.y),
             mix(mix(azar(i+vec3(0,0,1)),azar(i+vec3(1,0,1)),g.x),mix(azar(i+vec3(0,1,1)),azar(i+vec3(1,1,1)),g.x),g.y),g.z); }
`;

export function crearDiseno(clave) {
  const D = DISENOS[clave], C = D.cabeza, facetas = D.acabado === 'facetas', acuarela = D.acabado === 'acuarela';
  const R = C.s.map((s) => s * C.r);
  const colores = { uPelo: { value: new THREE.Color() }, uRaya: { value: new THREE.Color() }, uPanza: { value: new THREE.Color() }, uLinea: { value: new THREE.Color(D.colorBorde) } };
  const tonos = new THREE.DataTexture(new Uint8Array(acuarela ? [212, 242, 255] : [185, 232, 255]), 3, 1, THREE.RedFormat);
  tonos.needsUpdate = true;

  // Material cuyo color sale de una formula sobre la superficie: asi las manchas quedan nitidas
  const cache = {};
  // reposo: usa coordenadas fijas (la cola se deforma y si no la textura se resbalaria)
  function pelaje(marca, reposo = false) {
    if (cache[marca]) return cache[marca];
    const m = D.acabado === 'suave' ? new THREE.MeshStandardMaterial({ roughness: 1 })
      : facetas ? new THREE.MeshLambertMaterial({ flatShading: true }) : new THREE.MeshToonMaterial({ gradientMap: tonos });
    const textura = D.acabado === 'lapiz' ? 'c *= 0.93 + 0.13 * ruido(vec3(vP.x * 9. + vP.y * 5., vP.y * 26. - vP.x * 9., vP.z * 14.));'
      : D.acabado === 'suave' ? 'c *= 0.95 + 0.09 * ruido(vP * 60.);'
      : acuarela ? `float m1 = ruido(vP * vec3(7., 9., 7.) + 3.), m2 = ruido(vP * 17. + 5.); // pinceladas superpuestas
        c = mix(c, c * vec3(.86, .82, .84), smoothstep(.55, .61, m1) * .6);
        c = mix(c, c * 1.05 + vec3(.05, .055, .04), smoothstep(.6, .66, 1. - m1) * .6);
        c = mix(c, c * vec3(.95, .9, .9), smoothstep(.6, .66, m2) * .6);` : '';
    // Bordes de mancha irregulares, como pintados a pincel
    const pincel = acuarela ? 'vP + (vec3(ruido(vP * 15.), ruido(vP * 15. + 7.), ruido(vP * 15. + 13.)) - .5) * .075' : 'vP';
    const luz = D.acabado === 'suave' ? 'outgoingLight += diffuseColor.rgb * 0.45 * pow(1. - saturate(dot(normalize(normal), normalize(vViewPosition))), 2.5);' : '';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, colores);
      s.vertexShader = `attribute float aT; attribute vec3 aC; varying vec3 vP; varying float vT;\n` +
        s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vP = ${facetas || reposo ? 'aC' : 'position'}; vT = aT;`);
      s.fragmentShader = GLSL + s.fragmentShader
        .replace('#include <color_fragment>', `vec3 p = ${pincel}; vec3 c = uPelo; ${marca} ${textura} diffuseColor.rgb = c;`)
        .replace('#include <opaque_fragment>', `${luz}\n#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => clave + marca;
    return (cache[marca] = m);
  }
  const liso = (color) => new THREE.MeshBasicMaterial({ color });
  const mat = { linea: liso(D.colorBorde), ojo: liso(0x2a1a16), brillo: liso(0xffffff), nariz: liso(0xe8806f), boca: liso(0x9c4038), lengua: liso(0xf39a8c),
    rubor: new THREE.MeshBasicMaterial({ color: 0xff8f80, transparent: true, opacity: 0.45, depthWrite: false }), gota: liso(0x7cc8ee), estrella: liso(0xffd83d) };

  const borde = new THREE.MeshBasicMaterial({ color: D.colorBorde, side: THREE.BackSide });
  borde.onBeforeCompile = (s) => {
    // En el acabado a lapiz el trazo cambia de grosor, como dibujado a mano
    const grosor = D.acabado === 'lapiz' ? `${f(D.borde)} * (0.95 + 0.5 * sin(position.x * 11. + position.y * 7.) * sin(position.z * 9. + position.y * 5.))` : acuarela ? `${f(D.borde)} * smoothstep(.1, .28, trazo) * (.7 + .65 * trazo)` : f(D.borde);
    if (acuarela) { // pincel: se corta, se engorda y a veces vira al rojizo
      s.vertexShader = 'varying float vR;\n' + s.vertexShader.replace('#include <begin_vertex>', `float trazo = .5 + .5 * sin(position.x * 10. + position.y * 7. + 1.) * sin(position.z * 9. + position.y * 8. + 2.);
        vR = smoothstep(.55, .95, .5 + .5 * sin(position.x * 6. - position.y * 5. + position.z * 4.));
        #include <begin_vertex>`);
      s.fragmentShader = 'varying float vR;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .045, .035), vR * .8);');
    }
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * (${grosor});`);
  };
  // Lleva el contorno un poco hacia atras: queda donde hay un salto de profundidad (silueta, patas) y no en las uniones
  const antes = borde.onBeforeCompile;
  borde.onBeforeCompile = (s) => {
    antes(s);
    if (D.fundir) s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n gl_Position.z += ${f(D.fundir)} * -projectionMatrix[2][2];`);
  };
  borde.customProgramCacheKey = () => 'borde' + clave;

  const grupo = (padre, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); padre.add(g); return g; };
  function malla(padre, geo, material, x = 0, y = 0, z = 0, contorno = true, deforma = false) {
    let g = geo;
    if (facetas && typeof material === 'string') { // color por cara, segun su centro
      g = geo.index ? geo.toNonIndexed() : geo;
      const a = g.attributes.position, c = new Float32Array(a.count * 3);
      for (let i = 0; i < a.count; i += 3) for (let k = 0; k < 3; k++) {
        const m = (a.array[i * 3 + k] + a.array[i * 3 + 3 + k] + a.array[i * 3 + 6 + k]) / 3;
        c[i * 3 + k] = c[i * 3 + 3 + k] = c[i * 3 + 6 + k] = m;
      }
      g.setAttribute('aC', new THREE.BufferAttribute(c, 3));
    }
    if (deforma && !facetas) g.setAttribute('aC', g.attributes.position.clone()); // las manchas no se corren al deformarse
    const o = new THREE.Mesh(g, typeof material === 'string' ? pelaje(material, deforma) : material);
    o.position.set(x, y, z);
    if (contorno && D.borde) o.add(new THREE.Mesh(g, borde));
    padre.add(o);
    return o;
  }
  const seg = (n) => (facetas ? Math.max(6, Math.round(n * 0.34)) : n);
  const bola = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, seg(40), seg(28)).scale(sx, sy, sz);
  const arco = (r, g, a = Math.PI) => new THREE.TorusGeometry(r, g, 8, 18, a);

  const raiz = new THREE.Group();
  const sombra = new THREE.Mesh(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2).scale(0.5, 1, 0.8),
    new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.15, depthWrite: false }));
  sombra.position.y = 0.005;
  raiz.add(sombra);
  const cuerpo = grupo(raiz);

  // ---- Torso: tubo ovalado con el pivote en la cadera
  const B = { fin: 0.88, hombro: 0.6, ...D.cuerpo }, alturaPie = D.pata.pie * 0.7;
  const cadera = Math.max(D.pata.l + alturaPie + 0.08, B.atras + 0.04);
  const torso = grupo(cuerpo, 0, cadera, -0.45);
  let lomo;
  const HOMBRO = new THREE.Vector3(Math.max(0.135, B.medio * 0.46), -0.08, B.hombro);
  {
    const N = facetas ? 9 : 40, M = facetas ? 10 : 40, pos = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, k = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * u - 1), 3.2)), 0.5);
      const r = (u < 0.5 ? mezcla(B.atras, B.medio, u * 2) : mezcla(B.medio, B.cuello, tramo(u, 0.5, 1))) * Math.max(k, 0.01);
      for (let j = 0; j < M; j++) {
        const a = (j / M) * Math.PI * 2;
        pos.push(Math.sin(a) * r * 0.95, Math.cos(a) * r * 1.04 + B.sube * tramo(u, 0.45, 1), mezcla(-B.atras * 0.95, B.fin, u));
        if (i < N) { const p = i * M + j, q = i * M + (j + 1) % M; idx.push(p, p + M, q, q, p + M, q + M); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    lomo = malla(torso, g, `
      float a = atan(abs(p.x), p.y - ${f(B.sube)} * smoothstep(.45, 1., (p.z + ${f(B.atras)}) / ${f(B.fin + B.atras)}));
      for (int i = 0; i < 3; i++) { // manchitas del lomo, a los costados como en el boceto
        float z = ${facetas ? '-.12 + float(i) * .27' : '-.08 + float(i) * .22'}, lado = abs(a - .95) / .62;
        c = mix(c, uRaya, corte(${facetas ? '.075' : '.05'} * sqrt(max(0., 1. - lado * lado)) - abs(p.z - z - .05 * (a - .9))) * corte(1. - lado));
      }
      float pecho = p.z - ${f(B.fin - 0.46)} - .3 * (3.14 - a) * .55; c = mix(c, uPanza, corte(pecho) * corte(a - 1.75));`, 0, 0, 0, true, true);
  }
  // Para la voltereta el lomo se arquea: cada punto pasa a un arco alrededor de EJE (y, z en el torso), con la panza adentro
  const ARCO = 2.9, RADIO = B.medio * 0.8, EJE = { y: -RADIO + 0.04, z: (B.fin - B.atras) / 2 }, CURVA = ARCO / (B.fin + B.atras);
  const geoLomo = lomo.geometry, recto = geoLomo.attributes.position.array.slice(), rectoN = geoLomo.attributes.normal.array.slice();
  const curvo = recto.slice(), curvoN = rectoN.slice();
  for (let i = 0; i < recto.length; i += 3) {
    const a = (recto[i + 2] - EJE.z) * CURVA, r = Math.max(0.03, recto[i + 1] - EJE.y), c = Math.cos(a), n = Math.sin(a);
    curvo[i + 1] = EJE.y + r * c; curvo[i + 2] = EJE.z + r * n;
    curvoN[i + 1] = rectoN[i + 1] * c - rectoN[i + 2] * n; curvoN[i + 2] = rectoN[i + 1] * n + rectoN[i + 2] * c;
  }
  let arqueado = 0;
  function arquear(k) {
    if (k === arqueado) return;
    arqueado = k;
    const P = geoLomo.attributes.position, N = geoLomo.attributes.normal;
    for (let i = 0; i < recto.length; i++) { P.array[i] = mezcla(recto[i], curvo[i], k); N.array[i] = mezcla(rectoN[i], curvoN[i], k); }
    P.needsUpdate = N.needsUpdate = true;
  }

  // ---- Patas: hombro/cadera y pie se ubican por separado y el hueso los une
  const pie = () => malla(cuerpo, D.natural ? bola(D.pata.pie, 1, 0.8, 1.16) : bola(D.pata.pie, 1, 0.72, 1.25), `c = ${D.piesOscuros ? 'uRaya' : 'uPanza'};
    float d = abs(abs(p.x) - ${f(D.pata.pie * 0.32)});
    c = mix(c, uLinea, ${facetas || D.piesOscuros ? '0.' : `corte(.009 - d) * corte(p.z - ${f(D.pata.pie * (D.natural ? 0.86 : 0.72))}) * .8`});`);
  const hueso = (r1, r2) => malla(cuerpo, new THREE.CylinderGeometry(r1, r2, 1, seg(24), facetas ? 3 : 1, true).translate(0, -0.5, 0),
    D.piesOscuros ? 'c = mix(c, uPanza, .6); c = mix(c, uRaya, corte(.05 - abs(p.y + .55)) * .8);' : D.natural ? 'c = mix(c, uPanza, corte(-.7 - p.y + .5 * p.x + .4 * p.z));' : 'c = mix(c, uPanza, corte(-.66 - p.y + .05 * sin(p.x * 60.)));');
  const lados = [1, -1].map((s) => ({
    s, tipo: s > 0 ? 'izq' : 'der',
    pieDel: pie(), hombro: malla(cuerpo, bola(D.pata.r * 1.12, 1, 1.25, 1), ''), brazo: hueso(D.pata.r * 1.12, D.pata.r * (D.natural ? 0.8 : 0.92)),
    pieTra: pie(), pierna: hueso(D.pata.r * (D.natural ? 1.2 : 1.05), D.pata.r * (D.natural ? 0.76 : 0.85)),
    muslo: malla(cuerpo, bola(D.muslo, 0.68, 1.05, 1),
      `c = mix(c, uRaya, corte(.028 - abs(p.y - ${f(D.muslo * 0.5)} + p.z * .25)) * corte(${f(D.muslo * 0.5)} - abs(p.z)));`),
  }));
  const eje = new THREE.Vector3(), ABAJO = new THREE.Vector3(0, -1, 0);
  function unir(h, desde, hasta) {
    eje.copy(hasta).sub(desde);
    const l = Math.max(0.02, eje.length());
    h.position.copy(desde); h.quaternion.setFromUnitVectors(ABAJO, eje.divideScalar(l)); h.scale.set(1, l, 1);
  }

  // ---- Cola: un tubo que se recalcula en cada cuadro
  const NC = facetas ? 9 : 26, MC = facetas ? 6 : 14;
  const geoCola = new THREE.BufferGeometry(), idxCola = [], tCola = [];
  for (let i = 0; i <= NC; i++) for (let j = 0; j < MC; j++) {
    tCola.push(i / NC);
    if (i < NC) { const p = i * MC + j, q = i * MC + (j + 1) % MC; idxCola.push(p, q, p + MC, q, q + MC, p + MC); }
  }
  geoCola.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tCola.length * 3), 3));
  geoCola.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(tCola.length * 3), 3));
  geoCola.setAttribute('aT', new THREE.Float32BufferAttribute(tCola, 1));
  geoCola.setAttribute('aC', new THREE.Float32BufferAttribute(tCola.flatMap((u, k) => {
    const a = (k % MC) / MC * Math.PI * 2; return [Math.cos(a) * D.cola.r, Math.sin(a) * D.cola.r, u * D.cola.l];
  }), 3));
  geoCola.setIndex(idxCola);
  {
    const o = new THREE.Mesh(geoCola, pelaje('c = mix(c, uRaya, corte(.032 - abs(fract(vT * 5.2 - .1) - .5) / 5.2) * corte(vT - .15));' + (D.puntaClara ? 'c = mix(c, uPanza, corte(vT - .8));' : ''), true));
    o.frustumCulled = false;
    if (D.borde) { const b = new THREE.Mesh(geoCola, borde); b.frustumCulled = false; o.add(b); }
    cuerpo.add(o);
  }
  const punto = new THREE.Vector3(), dir = new THREE.Vector3(), lado1 = new THREE.Vector3(), lado2 = new THREE.Vector3(), nor = new THREE.Vector3();
  // Mas anillos cerca de la punta, para redondearla
  const PUNTA = 1 - D.cola.r / D.cola.l;
  const tramos = Array.from({ length: NC + 1 }, (_, i) => { const k = facetas ? 2 : 6; return i <= NC - k ? PUNTA * i / (NC - k) : PUNTA + (1 - PUNTA) * Math.sin((i - NC + k) / k * Math.PI / 2); });
  function moverCola(base, angulos, piso = true) {
    const P = geoCola.attributes.position, Q = geoCola.attributes.normal;
    punto.copy(base); lado1.set(1, 0, 0);
    for (let i = 0; i <= NC; i++) {
      const u = tramos[i], [alza, vira] = angulos(u);
      dir.set(Math.sin(vira) * Math.cos(alza), Math.sin(alza), -Math.cos(vira) * Math.cos(alza));
      lado1.addScaledVector(dir, -lado1.dot(dir)).normalize(); lado2.crossVectors(dir, lado1);
      const r = D.cola.r * (D.natural ? mezcla(1.25, 0.8, u) : mezcla(1.1, 0.9, u)) * Math.sqrt(Math.max(0.0001, 1 - Math.pow(Math.max(0, u - PUNTA) / (1 - PUNTA), 2)));
      if (i) punto.addScaledVector(dir, D.cola.l * (u - tramos[i - 1]));
      if (piso) punto.y = Math.max(D.cola.r, punto.y);
      for (let j = 0; j < MC; j++) {
        const a = (j / MC) * Math.PI * 2;
        nor.copy(lado1).multiplyScalar(Math.cos(a)).addScaledVector(lado2, Math.sin(a));
        if (u > PUNTA) nor.lerp(dir, (u - PUNTA) / (1 - PUNTA) * 0.98).normalize();
        const k = i * MC + j;
        Q.setXYZ(k, nor.x, nor.y, nor.z); P.setXYZ(k, punto.x + nor.x * r, punto.y + nor.y * r, punto.z + nor.z * r);
      }
    }
    P.needsUpdate = Q.needsUpdate = true;
    if (!geoCola.userData.t) { geoCola.userData.t = 1; const T = geoCola.attributes.aT; tCola.forEach((_, k) => T.setX(k, tramos[Math.floor(k / MC)])); T.needsUpdate = true; }
  }

  // ---- Cabeza. n = posicion normalizada (-1 a 1)
  const cara = ([x, y, z], centro = 0, detalle = false) => `vec3 n = (p - vec3(0., ${f(centro)}, 0.)) / vec3(${f(x)}, ${f(y)}, ${f(z)});
    ${detalle && D.rayasCara ? `float ax = abs(n.x), delante = corte(n.z);
      if (${D.parche}) c = mix(c, uPanza, .8 * delante * corte(1. - length((vec2(ax, n.y) - vec2(${f(D.ojo.x)}, ${f(D.ojo.y)})) / vec2(.31, .37))));
      float fr = corte(.04 - abs(ax - .25 - .1 * (n.y - .6))) * corte(n.y - .48) * corte(.9 - n.y)
               + corte(.035 - abs(ax - .43 - .15 * (n.y - .6))) * corte(n.y - .5) * corte(.8 - n.y);
      float me = corte(.045 - abs(n.y - .02 - (ax - .85) * .9)) + corte(.045 - abs(n.y + .2 - (ax - .85) * .7));
      c = mix(c, uRaya, min(1., fr * delante + me * corte(ax - .8) * corte(n.z + .35)) * .85);` : ''}
    float ancho = mix(.13, .17, smoothstep(.6, .1, n.y)) + .5 * smoothstep(.02, -.42, n.y); // mancha de la frente a los cachetes
    c = mix(c, uPanza, corte(ancho - abs(n.x)) * corte(n.z - .1) * corte(.66 - n.y));`;
  const geoCabeza = bola(1);
  {
    const a = geoCabeza.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const y = a.getY(i);
      a.setXYZ(i, a.getX(i) * R[0] * (1 + 0.07 * Math.exp(-(((y + 0.3) / 0.35) ** 2))), y * R[1] * (y > 0 ? 0.95 : 1), a.getZ(i) * R[2]);
    }
  }
  const cabeza = grupo(torso);
  malla(cabeza, geoCabeza, cara(R, 0, true));
  // Punto sobre la superficie de la cabeza
  const sup = (x, y, fuera = 0) => [x * R[0], y * R[1], R[2] * Math.sqrt(Math.max(0, 1 - x * x - y * y)) + fuera];

  const hocico = grupo(cabeza, 0, -0.32 * R[1], R[2] * 0.93);
  malla(hocico, bola(D.hocico, 1.25, 0.8, D.saca), 'c = uPanza;', 0, 0, 0, false);
  const frente = D.hocico * D.saca, g = D.bigote * 1.05, rb = D.hocico * 0.3;
  malla(hocico, bola(0.042, 1.35, 0.85, 0.7), mat.nariz, 0, D.hocico * 0.42, frente * 0.92, false);
  const bocas = { normal: grupo(hocico), feliz: grupo(hocico), triste: grupo(hocico), huh: grupo(hocico), enojo: grupo(hocico) };
  malla(bocas.huh, bola(D.hocico * 0.2, 0.75, 1.2, 0.5), mat.boca, 0, -D.hocico * 0.3, frente * 0.93, false);
  malla(bocas.enojo, bola(D.hocico * 0.5, 1.05, 0.85, 0.4), mat.boca, 0, -D.hocico * 0.4, frente * 0.82, false);
  for (const s of [-1, 1]) malla(bocas.enojo, new THREE.ConeGeometry(D.hocico * 0.12, D.hocico * 0.34, 8).rotateX(Math.PI), mat.brillo, s * D.hocico * 0.26, -D.hocico * 0.2, frente * 1.02, false);
  for (const s of [-1, 1]) {
    malla(bocas.normal, arco(rb, g).rotateZ(Math.PI), mat.linea, s * rb, -D.hocico * 0.05, frente * 0.97, false);
    malla(bocas.feliz, arco(rb, g).rotateZ(Math.PI), mat.linea, s * rb, D.hocico * 0.02, frente * 0.97, false);
  }
  malla(bocas.normal, new THREE.CapsuleGeometry(g, D.hocico * 0.2, 4, 8), mat.linea, 0, D.hocico * 0.08, frente, false);
  malla(bocas.feliz, bola(D.hocico * 0.34, 0.95, 1.1, 0.4), mat.boca, 0, -D.hocico * 0.38, frente * 0.8, false);
  malla(bocas.feliz, bola(D.hocico * 0.22, 1, 0.8, 0.4), mat.lengua, 0, -D.hocico * 0.55, frente * 0.95, false);
  malla(bocas.triste, arco(rb * 1.1, g), mat.linea, 0, -D.hocico * 0.4, frente * 0.97, false);

  function bigotes(padre, x, y, z, largo) {
    for (const s of [-1, 1]) for (const k of [-1, 0, 1]) {
      const b = malla(padre, new THREE.CylinderGeometry(D.bigote * 0.4, D.bigote, largo, 6).translate(0, largo / 2, 0), mat.linea, s * x, y + k * 0.055, z, false);
      b.rotation.set(-0.25, 0, -s * (Math.PI / 2 - k * 0.17 + 0.05));
    }
  }
  bigotes(cabeza, R[0] * 0.8, -0.3 * R[1], R[2] * 0.52, 0.3);

  function oreja(padre, s, x, y, z, giro) {
    const { r, h } = D.oreja, o = grupo(padre, s * x, y, z);
    o.rotation.z = -s * giro;
    malla(o, new THREE.ConeGeometry(r, h, facetas ? 6 : 32, facetas ? 3 : 12).scale(1, 1, 0.55),
      `float hh = .5 - p.y / ${f(h)}; c = mix(c, uPanza, corte(${f(r * 0.62)} * hh - abs(p.x)) * corte(p.z) * corte(${f(h * 0.3)} - p.y));
      ${acuarela || D.orejaRosa ? `c = mix(c, vec3(1., .46, .41), .75 * corte(${f(r * 0.36)} * hh - abs(p.x + .012)) * corte(p.z) * corte(${f(h * 0.12)} - p.y));` : ''}`, 0, h * 0.28, 0);
    return o;
  }
  const orejas = [-1, 1].map((s) => oreja(cabeza, s, D.oreja.x * R[0], D.oreja.y * R[1], 0, D.oreja.giro));

  if (D.mechones) for (const s of [-1, 1]) for (const [y, a, marca] of [[-0.18, 1.75, ''], [-0.45, 2.05, 'c = uPanza;']]) {
    const m = grupo(cabeza, s * R[0] * (y < -0.3 ? 0.88 : 0.99), y * R[1], R[2] * 0.12); // pelitos de los cachetes
    m.rotation.z = -s * a;
    malla(m, new THREE.ConeGeometry(0.085, 0.2, 14, 4).scale(1, 1, 0.6), marca, 0, 0.03, 0);
  }

  const cejas = [], O = D.ojo, ojos = [], cerrados = [], espirales = [];
  for (const s of [-1, 1]) {
    const [x, y, z] = sup(s * O.x, O.y);
    const en = (fuera) => { const q = grupo(cabeza, x, y, z + fuera); q.rotation.set(-O.y * 0.5, s * 0.42, 0); return q; };
    const ojo = en(-0.005);
    if (D.iris) { // parpado, iris, pupila y brillos, en capas
      const capa = (r, material, px, py, pz) => malla(ojo, new THREE.SphereGeometry(r * O.r, 28, 20).scale(1, O.alto, 0.25), material, px * O.r, py * O.r, pz * O.r, false);
      capa(1.08, mat.linea, 0, 0.15, 0); // la linea gruesa queda solo arriba, como pestana
      capa(1, liso(D.iris), 0, 0, 0.15);
      capa(D.pupila, liso(0x1d1c30), -s * 0.06, 0.02, 0.29);
      capa(0.32, mat.brillo, -0.12, 0.4, 0.47); capa(0.13, mat.brillo, 0.28, -0.3, 0.47);
    } else {
      malla(ojo, new THREE.SphereGeometry(O.r, 24, 18).scale(0.92, O.alto, 0.4), mat.ojo, 0, 0, 0, false);
      malla(ojo, new THREE.SphereGeometry(O.r * 0.33, 12, 10), mat.brillo, -O.r * 0.25, O.r * 0.5, O.r * 0.33, false);
    }
    const ceja = en(O.r * 0.3); // solo cuando se enoja
    malla(ceja, new THREE.CapsuleGeometry(g * 1.7, O.r * 1.7, 4, 8).rotateZ(Math.PI / 2 + s * 0.45), mat.linea, -s * O.r * 0.1, O.r * 0.85, 0, false);
    cejas.push(ceja);
    if (!D.iris && O.r > 0.1) malla(ojo, new THREE.SphereGeometry(O.r * 0.16, 12, 10), mat.brillo, O.r * 0.3, -O.r * 0.45, O.r * 0.36, false);
    ojos.push(ojo);
    const c = en(0.012);
    malla(c, arco(O.r, g * 1.5, 2.4).rotateZ(Math.PI + 0.37).scale(1, 0.55, 1), mat.linea, 0, O.r * 0.2, 0, false);
    cerrados.push(c);
    const e = en(0.012), re = Math.max(0.12, O.r * 1.1);
    malla(e, new THREE.SphereGeometry(re, 20, 14).scale(1, 1, 0.2), mat.brillo, 0, 0, -0.01, false);
    const pts = Array.from({ length: 32 }, (_, i) => new THREE.Vector3(Math.cos(i * 0.4) * i / 32 * re * 0.95, Math.sin(i * 0.4) * i / 32 * re * 0.95, 0));
    e.espiral = malla(e, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 70, re * 0.1, 6), mat.ojo, 0, 0, re * 0.18, false);
    espirales.push(e);
    if (D.rubor) {
      const q = grupo(cabeza, ...sup(s * 0.66, -0.3, 0.01)); q.rotation.y = s * 0.75;
      malla(q, new THREE.CircleGeometry(0.075, 20).scale(1.2, 0.7, 1), mat.rubor, 0, 0, 0.02, false);
    }
  }
  // Gota de sudor del boceto y estrellitas
  const gota = grupo(cabeza, ...sup(0.5, 0.52, 0.05));
  malla(gota, new THREE.SphereGeometry(0.05, 14, 10), mat.gota, 0, 0, 0, false);
  malla(gota, new THREE.ConeGeometry(0.044, 0.1, 14), mat.gota, 0, 0.055, 0, false);
  const orbita = grupo(cabeza, 0, R[1] + 0.32, 0);
  const forma = new THREE.Shape(Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 0.06 : 0.13, a = i * Math.PI / 5 + Math.PI / 2;
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  }));
  const estrellas = [0, 1, 2].map(() => {
    const e = grupo(orbita), o = malla(e, new THREE.ExtrudeGeometry(forma, { depth: 0.04, bevelEnabled: false }), mat.estrella, 0, 0, 0, false);
    const b = new THREE.Mesh(o.geometry, mat.linea);
    b.scale.set(1.45, 1.45, 1); b.position.z = -0.06; e.add(b);
    return e;
  });

  function pintar(color) {
    const p = PALETAS[color] ?? PALETAS.naranja;
    colores.uPelo.value.setHex(p.pelo); colores.uRaya.value.setHex(p.raya); colores.uPanza.value.setHex(p.panza);
  }

  // ---- Poses (mismos parametros que modelo.js)
  const caderaSentado = Math.max(B.atras * 0.95, 0.27), caderaDormido = B.atras * 0.92;
  // Cuanto levantar el torso para que las patas de adelante queden rectas al sentarse
  const inclSentado = Math.asin(limitar((D.pata.l * 1.12 + alturaPie - caderaSentado + 0.08) / (B.hombro + 0.02), 0.3, 0.8));
  const h = new THREE.Vector3(), q = new THREE.Vector3(), destino = new THREE.Vector3(), base = new THREE.Vector3(), cad = new THREE.Vector3(), centro = new THREE.Vector3(), punta = new THREE.Vector3();

  function posar({ t = 0, fase = 0, faseCola = 0, andar = 0, sentar = 0, dormir = 0, golpe = null, arrastrar = 0, bola: enBola = 0, anguloBola = 0,
    mareo = 0, giro = 0, objetivo = { x: 0, z: 1 }, parpadeo = false, girar = 0, feliz = 0, gesto = null, pesoGesto = 1, marcha = null, mirar = 0, teclear = 0, teclas = [0, 0], alcance = [0, 0], manos = null, alza: levanta = 1 }) {
    const quieto = Math.max(sentar, dormir), sentado = sentar * (1 - dormir);
    const tg = golpe ? golpe.t : 9, doble = golpe?.tipo === 'medio';
    const peso = tramo(tg, 0, 0.05) * (1 - tramo(tg, 0.24, DURACION_GOLPE)), baja = tramo(tg, 0.05, IMPACTO);
    const alza = peso * (1 - baja), pega = peso * baja, estira = Math.max(arrastrar, pega), atras = Math.max(estira, alza);
    const gir = limitar(giro, -1, 1), resp = Math.sin(t * 2) * 0.01 * (1 - andar);
    // Con marcha (pasos.js) cada pie ya viene ubicado; sin ella camina con un ciclo fijo, para las fotos
    const trota = marcha ? marcha.corre * (1 - marcha.galopa) : andar, galopa = marcha ? marcha.corre * marcha.galopa : 0;
    const ax = marcha ? marcha.apoyo.x * (1 - quieto) : 0, az = marcha ? marcha.apoyo.z * (1 - quieto) : 0;
    const bajo = marcha ? marcha.pies.reduce((m, p) => m + p.y, 0) * 0.12 * (1 - marcha.corre) : 0;

    const r = tramo(enBola, 0, 1); // voltereta
    const d = Math.hypot(objetivo.x, objetivo.z) || 1;
    const avance = Math.max(limitar(d - 0.42, 0, 1.1) * arrastrar, limitar(d - 0.75, 0, 0.8) * peso) / d;
    raiz.position.set(objetivo.x * avance, 0, objetivo.z * avance);
    raiz.rotation.z = Math.sin(t * 5) * 0.12 * mareo; raiz.rotation.x = Math.cos(t * 5) * 0.07 * mareo;
    cuerpo.position.set(0, 0, 0.22 * sentado * (1 - atras)); // sentado se corre para no alejar la cara

    const incl = inclSentado * sentado + 0.12 * arrastrar + (doble ? 0.6 : 0.22) * alza - 0.2 * pega;
    torso.position.set(ax * 0.4, mezcla(mezcla(cadera, caderaSentado, sentar), caderaDormido, dormir) + Math.abs(Math.sin(fase)) * 0.05 * trota + (0.5 + 0.5 * Math.sin(fase * 1 + 2.4)) * 0.13 * galopa - bajo + resp, -0.45 + az * 0.3);
    torso.rotation.set(-incl - Math.sin(fase + 0.6) * 0.13 * galopa, 0, Math.sin(fase) * 0.05 * trota - gir * 0.12 - ax * 0.35);

    cabeza.position.set(Math.sin(t * 5) * 0.06 * mareo, mezcla(C.y, B.sube * 0.3 + 0.02, dormir) + Math.sin(fase * 2) * 0.02 * trota + 0.05 * atras + (D.fundir ? 0 : 0.06) * sentado, C.z + 0.1 * dormir - (D.fundir ? 0.03 : 0.1) * atras + (D.fundir ? 0 : 0.12) * sentado);
    const mira = 0.05 + 0.4 * Math.cos(raiz.rotation.y) * levanta; // de frente levanta la cara; de espaldas la baja
    cabeza.rotation.set(incl - mezcla(mira, 0.3, dormir) * (1 - 0.35 * sentado) + 0.15 * pega,
      girar * (1 - dormir) + limitar(giro * 0.45 + mirar * (1 - quieto), -0.75, 0.75), 0.2 * dormir + Math.sin(t * 5 + 1) * 0.28 * mareo);

    arquear(r); sombra.scale.set(1, 1, 1 - 0.3 * r);
    // Voltereta: el gato encogido, agarrandose las patitas, gira entero alrededor del centro del arco
    centro.set(0, torso.position.y + EJE.y, torso.position.z + EJE.z);
    const polar = (a, k, x) => punta.set(x, centro.y + Math.cos(a) * k * RADIO, centro.z + Math.sin(a) * k * RADIO);
    cuerpo.rotation.x = r ? anguloBola : 0;
    if (r) {
      torso.rotation.z *= 1 - r; torso.rotation.x *= 1 - r;
      cabeza.position.lerp(punta.set(0, EJE.y + Math.cos(1.2) * 1.9 * RADIO, EJE.z + Math.sin(1.2) * 1.9 * RADIO), r);
      cabeza.rotation.x = mezcla(cabeza.rotation.x, 0.75, r);
      const co = Math.cos(anguloBola), se = Math.sin(anguloBola);
      // Altura para que siempre apoye en el piso, sea el lomo, la cabeza o las patas
      let alto = 0;
      for (const [a, k, radio] of [[-0.7, 0.3, RADIO + B.medio], [0.7, 0.3, RADIO + B.medio], [1.2, 1.9, R[1]], [2.6, 1.45, D.pata.pie], [-1.75, 0.95, D.muslo]])
        alto = Math.max(alto, radio - Math.cos(a + anguloBola) * k * RADIO);
      cuerpo.position.set(0, mezcla(0, alto - (centro.y * co - centro.z * se), r), mezcla(cuerpo.position.z, -(centro.y * se + centro.z * co), r));
    }
    raiz.updateMatrixWorld(true);
    const lx = Math.cos(raiz.rotation.y), lz = -Math.sin(raiz.rotation.y), lejos = limitar(d, 0.6, 2.1) / d;
    for (const L of lados) {
      const { s } = L, ph = fase + (s > 0 ? 0 : Math.PI);
      // Adelante
      const pg = golpe && (doble || golpe.tipo === L.tipo) ? peso : 0;
      h.copy(HOMBRO); h.x *= s; h.z += 0.09 * pg * baja; h.applyEuler(torso.rotation).add(torso.position);
      const paso = Math.sin(ph) * 0.6 * andar;
      q.set(h.x, alturaPie + Math.max(0, Math.cos(ph)) * 0.14 * andar, h.z + 0.03 + paso * D.pata.l);
      if (marcha) { // al sentarse pasa del lugar donde pisaba al de la pose
        const p = marcha.pies[s > 0 ? 0 : 1];
        q.set(mezcla(p.x, h.x, quieto), alturaPie + p.y + 0.05 * Math.sin(Math.PI * quieto), mezcla(p.z - cuerpo.position.z, h.z + 0.03, quieto));
      }
      q.lerp(base.set(s * 0.14, alturaPie, h.z + 0.24), dormir);
      if (teclear) q.lerp(manos ? base.set(...manos[s > 0 ? 0 : 1]).setZ(manos[s > 0 ? 0 : 1][2] - cuerpo.position.z) : base.set(s * (0.17 - 0.09 * alcance[s > 0 ? 0 : 1]), alturaPie + ALTO_TECLADO + 0.16 * (1 - teclas[s > 0 ? 0 : 1]), TECLADO - 0.10 + AL_ESPACIO * alcance[s > 0 ? 0 : 1] - cuerpo.position.z), teclear);
      const w = Math.max(pg, arrastrar);
      if (w > 0.001) {
        const abre = s * (doble || arrastrar > 0.1 ? 0.14 : 0.36 * (1 - baja));
        const k = pg > 0 ? mezcla(0.75, 1, baja) : 1, alto = pg > 0 ? mezcla(1.25, alturaPie, baja) : alturaPie;
        destino.set(objetivo.x * lejos * k + lx * abre, alto, objetivo.z * lejos * k + lz * abre);
        q.lerp(cuerpo.worldToLocal(destino), w);
      }
      eje.copy(q).sub(h); // nunca mas larga que un 25% de lo normal
      const max = D.pata.l * (1.25 + 0.2 * pg + (0.6 + (manos ? 1 : 0.5 * alcance[s > 0 ? 0 : 1])) * teclear) + 0.05;
      if (eje.length() > max) q.copy(h).addScaledVector(eje.normalize(), max);
      if (r) { h.lerp(polar(1.25, 0.8, s * HOMBRO.x), r); q.lerp(polar(2.45, 1.45, s * 0.13), r); }
      L.pieDel.position.copy(q); q.z -= 0.02; unir(L.brazo, h, q); L.hombro.position.copy(h);

      // Atras
      cad.set(s * mezcla(HOMBRO.x, B.atras * 0.82, quieto) + ax * 0.4, mezcla(torso.position.y - 0.04, D.muslo * 0.95, quieto), -0.43 + 0.1 * quieto + az * 0.3);
      if (r) cad.lerp(polar(-1.75, 0.95, s * B.atras * 0.75), r);
      L.muslo.position.copy(cad); L.muslo.rotation.x = mezcla(marcha ? limitar((cad.z - marcha.pies[s > 0 ? 2 : 3].z) * 0.9, -0.5, 0.5) : paso * 0.5, -0.5, quieto);
      q.set(cad.x, alturaPie + Math.max(0, -Math.cos(ph)) * 0.14 * andar, cad.z - paso * D.pata.l);
      if (marcha) {
        const p = marcha.pies[s > 0 ? 2 : 3];
        q.set(p.x, alturaPie + p.y + 0.04 * Math.sin(Math.PI * quieto), p.z);
        eje.copy(q).sub(cad); const m2 = D.pata.l * 1.25 + 0.05;
        if (eje.length() > m2) q.copy(cad).addScaledVector(eje.normalize(), m2);
      }
      q.lerp(base.set(s * (B.atras * 0.82 + 0.03), alturaPie, cad.z + D.muslo + 0.06), quieto);
      if (r) q.lerp(polar(2.85, 1.5, s * 0.2), r);
      L.pieTra.position.copy(q); q.z -= 0.02; unir(L.pierna, cad, q);
    }

    // Cola: parada hacia arriba; dormido se enrosca alrededor
    base.set(0, B.atras * 0.35, -B.atras * 0.78).applyEuler(torso.rotation).add(torso.position);
    if (r) base.lerp(polar(-1.75, 1.2, 0), r);
    const curvaCola = (u) => {
      const onda = Math.sin(faseCola - u * 3.6) * mezcla(0.42, 0.26, andar) * u;
      const arriba = mezcla(mezcla(0.45, 1.75, tramo(u, 0, 0.75)), mezcla(mezcla(-0.35, 1.7, tramo(u, 0.05, 0.6)), -0.4 * (1 - u), D.envuelve), quieto);
      if (D.natural) { // curva continua: parado hace una S suave; sentado rodea el cuerpo y levanta la punta
        const parado = 0.5 + 1.25 * Math.sin(u * 2.2), piso = -0.4 * (1 - tramo(u, 0, 0.35)) + 0.7 * tramo(u, 0.65, 1);
        return [mezcla(mezcla(parado, piso, quieto), -0.4 * (1 - u), dormir), onda * (1 - dormir * 0.85) * (1 - 0.5 * sentado) - gir * 0.5 * u + 3.4 * u * dormir + (0.5 * tramo(u, 0, 0.2) + 3.1 * u) * sentado];
      }
      return [mezcla(arriba, -0.5 * (1 - u), dormir), onda * (1 - dormir * 0.85) - gir * 0.5 * u + 3.6 * u * dormir + 2.7 * tramo(u, 0, 0.6) * sentado * D.envuelve * (1 - andar)];
    };
    moverCola(base, r ? (u) => { const [a, b] = curvaCola(u); return [mezcla(a, -1.6 - 2 * u, r), mezcla(b, 0.35 * (1 - u), r)]; } : curvaCola, !r);

    const mareado = mareo > 0.4, contento = !mareado && feliz > 0.5 && dormir < 0.4, dormido = !mareado && (dormir > 0.4 || parpadeo);
    for (const o of ojos) { o.visible = !dormido && !mareado; o.scale.setScalar(1 + 0.12 * atras); }
    for (const o of cerrados) o.visible = dormido;
    for (const e of espirales) { e.visible = mareado; e.espiral.rotation.z = -t * 7; }
    const cara = mareado ? 'triste' : dormido && !parpadeo ? 'normal' : gesto && pesoGesto > 0.5 ? (gesto === 'come' ? 'huh' : gesto) : contento ? 'feliz' : 'normal';
    for (const k in bocas) bocas[k].visible = k === cara;
    for (const o of cejas) o.visible = cara === 'enojo';
    gota.visible = orbita.visible = mareado;
    estrellas.forEach((e, i) => {
      const a = t * 4 + i * Math.PI * 2 / 3;
      e.position.set(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.36); e.rotation.y = -raiz.rotation.y;
    });
    const gacha = 0.15 * arrastrar + 0.12 * dormir + 0.35 * mareo;
    orejas.forEach((o, i) => {
      // Al bajarlas se hunden un poco, para que no se despeguen
      const caida = pesoGesto * ({ triste: 0.75, enojo: 1.05, huh: i ? 0.95 : 0 }[gesto] ?? 0) + 0.35 * mareo;
      o.children[0].position.y = D.oreja.h * (0.28 - 0.2 * caida);
      o.position.y = D.oreja.y * R[1] * (1 - 0.16 * caida);
      o.rotation.z = (i ? -1 : 1) * (D.oreja.giro + gacha + pesoGesto * ({ triste: 0.75, enojo: 1.05, huh: i ? 0.95 : 0 }[gesto] ?? 0)); });

  }

  pintar('naranja');
  return { raiz, pintar, posar, distancia: 1.1, teclado: TECLADO,
    sosten: { grupo: cabeza, centro: [0, 0, 0], radios: R, lentes: { en: [0.02, R[2] + 0.02], escala: 1 }, almohada: 0.75, hocico: [0, -0.35 * R[1], R[2]], espalda: { grupo: torso, en: [0, B.medio * 0.95, B.hombro * 0.35], escala: 0.9 } }, reposo: { x: HOMBRO.x, del: HOMBRO.z - 0.45 + 0.03, tra: -0.43 } };
}
