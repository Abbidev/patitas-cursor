// Todas las mascotas menos la low-poly, modeladas en Blender (blender/gato.py). Una sola malla con esqueleto; las poses se calculan aca.
// Misma interfaz que los otros disenos: { raiz, pintar(color), posar(pose), reposo, distancia }. Mira hacia +Z, apoya en y=0.
import * as THREE from 'three';
import datosGato from './modelo-datos.js';
import datosShiba from './shiba-datos.js';
import datosEsqueleto from './esqueleto-datos.js';
import datosPibble from './pibble-datos.js';
import datosCobayo from './cobayo-datos.js';
import { IMPACTO, DURACION_GOLPE } from './tiempos.js';
import { ALTO_TECLADO, AL_ESPACIO } from './teclado.js';

const PIBBLE = { // pelo, lomo, hocico y contorno de los ojos, pecho, adentro de las orejas, panza y patitas
  gris: [0xa4a6b1, 0x7d808c, 0x565662, 0xf1ece9, 0xd9a29c, 0xe6b3ab],
  crema: [0xecdccc, 0xd8c1b0, 0x75605c, 0xfaf1e7, 0xdca79f, 0xecb5ae],
  blanco: [0xfbf1ec, 0xf4ded8, 0xc9a09b, 0xfffaf7, 0xe8a9a4, 0xf2b9b4],
  marron: [0xa8765a, 0x875a44, 0x5b3d33, 0xf7ebe0, 0xd69a8e, 0xe3aca0],
  negro: [0x56525c, 0x423f49, 0x2f2c34, 0xf1e9e4, 0xc78f8c, 0xd6a09b],
};
const COBAYO = { // blanco, mancha, mancha mas oscura, blanco crema, piel rosada, orejas
  canela: [0xfdf7f0, 0xdcb17c, 0xb9814a, 0xf6eadb, 0xdf9f97, 0x5f4843],
  rojizo: [0xfdf7f2, 0xc0703a, 0x99522a, 0xf1e5da, 0xecaea5, 0x8a4a30],
  negro: [0xfdf8f4, 0x55505a, 0x3f3b44, 0xeee6e0, 0xe0a29b, 0x38333b],
  gris: [0xfcfaf8, 0xa3a3ac, 0x83838f, 0xeeeae6, 0xe6aca5, 0x62606b],
  choco: [0xfdf6ee, 0x80573f, 0x62402f, 0xf0e3d6, 0xdfa197, 0x4a322a],
};
const LINEA = 0x2a1815;
const SHIBA = { // pelo, lomo, fuego (el borde entre el pelo y la crema), crema, adentro de las orejas, su sombra
  rojo: [0xe5924c, 0xc77233, 0xf0b878, 0xfff6ea, 0xf6dcc4, 0xd9a083],
  negro: [0x4b454b, 0x35303a, 0xcb8c55, 0xfdf3e6, 0xe9c9b0, 0xb98a74],
  sesamo: [0xb98a60, 0x6a5346, 0xe2b686, 0xfdf3e4, 0xf0d2b8, 0xc2917a],
  crema: [0xf8e6ca, 0xedcfa3, 0xfcf0dc, 0xfffaf2, 0xf8dccb, 0xe2b39c],
};
const ESQUELETO = { // hueso, hueso gastado, cuencas y grieta, hueso claro, adentro de las orejas
  hueso: [0xdccfb2, 0xa48e6a, 0x17110f, 0xf3e9d2, 0x4a3b36, 0x4a3b36],
  menta: [0xc6ecd8, 0x93ccb1, 0x1b3833, 0xecfff5, 0x3f6e62, 0x3f6e62],
  lila: [0xdccdf5, 0xb09ad6, 0x2b2044, 0xf6f0ff, 0x685290, 0x685290],
  rosa: [0xf8d2dc, 0xdf9fb1, 0x40202c, 0xfff1f4, 0x8e5266, 0x8e5266],
};
const PALETAS = { // pelo, lomo (mas oscuro), raya, crema, rosa de las orejas, su sombra
  naranja: [0xf0ac70, 0xd98f58, 0xa8643a, 0xfff4e8, 0xeda39b, 0xd97f78],
  gris: [0xa6abb5, 0x7f8693, 0x555c6b, 0xfaf8f6, 0xeda39b, 0xcf7d7c],
  negro: [0x5d5962, 0x4a4650, 0x35323b, 0xf6efe8, 0xd98f8f, 0xb56c70],
  atigrado: [0xc8ab88, 0xa88863, 0x6d5340, 0xfff6ea, 0xeda39b, 0xcf7d74],
  blanco: [0xfdf6ec, 0xf4e4d0, 0xe0bd97, 0xffffff, 0xf2aca4, 0xdf8c86],
};
// Lo que cambia de un cuerpo a otro. El gatito es la medida de todos
const CUERPO = { cuello: [0, 0.62, 0.26], teclado: 0.66, baja: [-0.115, -0.165], incl: [0.50, 0.50], mira: 0.36, arco: 3.1, tronco: [0.25, 0.25, 0.235], sombra: [0.36, 0.62],
  sentado: [0.12, 0.17, 0.25, -0.17], acostado: [0.17, 0.42, 0.24, -0.14], // adelante: x, z. atras: x, z
  nariz: [0.040, 0.024, 0.022], colorNariz: 0xe98784, parpado: LINEA, almohada: 0.40, espalda: [0.225, -0.20, 0.80], distancia: 1.0, probador: 1, paso: 0.7, ojo: [0.36, -0.1] };
const ESPECIES = {
  gato: { datos: datosGato, paletas: PALETAS },
  shiba: { datos: datosShiba, paletas: SHIBA, perro: true, nariz: [0.072, 0.046, 0.046], colorNariz: 0x17100e, distancia: 1.10 },
  esqueleto: { datos: datosEsqueleto, paletas: ESQUELETO, hueso: true },
  // Duerme panza arriba, con las patas abiertas
  pibble: { datos: datosPibble, paletas: PIBBLE, perro: true, panza: true, brillo: true, nariz: [0.088, 0.046, 0.056], colorNariz: 0x3a3036, tronco: [0.285, 0.30, 0.262], almohada: -0.62, distancia: 1.10, espalda: [0.27, -0.20, 0.84], lentes: { sale: 0.075, escala: 1.08 } },
  cobayo: { datos: datosCobayo, paletas: COBAYO, cobayo: true, talla: 1.1, colorNariz: 0xd4918c, cuello: [0, 0.535, 0.13], teclado: 0.74, baja: [-0.03, -0.045], incl: [0.10, 0.46], mira: 0.16, arco: 1.7, tronco: [0.42, 0.40, 0.38], sombra: [0.47, 0.80],
    sentado: [0.085, 0.36, 0.22, -0.30], acostado: [0.10, 0.42, 0.23, -0.28], almohada: 0.52, espalda: [0.375, -0.16, 0.95], distancia: 1.0, probador: 1.22, paso: 0.5, ojo: [0.62, 0.08], lentes: { sale: 0.095, escala: 0.83 }, cabeza: { centro: [0, 0.675, 0.316], radios: [0.33, 0.297, 0.341] } },
};
const NEGRO = 0x120d0c, V3 = THREE.Vector3, M4 = THREE.Matrix4;
const mezcla = THREE.MathUtils.lerp, tramo = THREE.MathUtils.smoothstep, limitar = THREE.MathUtils.clamp;
const leer = (s, Tipo) => new Tipo(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
const vec = (a) => new V3(...a);

export function crearModelo(especie = 'gato') {
  const E = { ...CUERPO, ...ESPECIES[especie] }, { datos, paletas, perro, hueso } = E;
  const raiz = new THREE.Group(), cuerpo = new THREE.Group();
  const sombra = new THREE.Mesh(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2).scale(E.sombra[0], 1, E.sombra[1]),
    new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.16, depthWrite: false }));
  sombra.position.set(0, 0.005, -0.02);
  raiz.add(sombra, cuerpo);

  // ---- Malla
  const N = datos.vertices, geo = new THREE.BufferGeometry(), capas = leer(datos.capas, Uint8Array);
  geo.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(leer(datos.pos, Int16Array), (v) => v * 2 / 32767), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(leer(datos.nor, Int8Array), (v) => v / 127), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(leer(datos.huesos, Uint8Array), 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(leer(datos.pesos, Uint8Array), 4, true));
  geo.setIndex(new THREE.BufferAttribute(leer(datos.caras, Uint32Array), 1));
  // Luz suave: sombra ancha y sin cortes, tirando a calida
  const rampa = new Uint8Array(64 * 4);
  for (let i = 0; i < 64; i++) { const k = tramo(i / 63, 0.12, 0.95), c = [mezcla(118, 255, k), mezcla(100, 255, k), mezcla(98, 255, k), 255]; rampa.set(c, i * 4); }
  const gradientMap = new THREE.DataTexture(rampa, 64, 1);
  gradientMap.magFilter = gradientMap.minFilter = THREE.LinearFilter; gradientMap.needsUpdate = true;
  const pelaje = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap });
  const borde = new THREE.MeshBasicMaterial({ color: NEGRO, side: THREE.BackSide });
  const atras = { value: 0 }; // en la voltereta lleva el borde hacia el fondo, para que no asome en los pliegues
  borde.onBeforeCompile = (s) => {
    s.uniforms.uAtras = atras;
    s.vertexShader = 'uniform float uAtras;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.021;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z -= uAtras * projectionMatrix[2][2];');
  };
  // Los huesos no cuelgan unos de otros: cada uno recibe ya calculada la matriz que lleva del modelo quieto a la pose
  const HUESOS = 25, [CABEZA, OREJA, PATA, PIE, COLA] = [5, 6, 8, 12, 16];
  const huesos = Array.from({ length: HUESOS }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; });
  const esqueleto = new THREE.Skeleton(huesos, huesos.map(() => new M4())), M = huesos.map((b) => b.matrixWorld);
  for (const m of [pelaje, borde]) {
    const o = new THREE.SkinnedMesh(geo, m);
    o.bindMode = THREE.DetachedBindMode; o.bind(esqueleto, new M4()); o.frustumCulled = false; cuerpo.add(o);
  }

  // ---- Cara: cuelga del hueso de la cabeza
  const cabeza = new THREE.Group(), espalda = new THREE.Group(); cabeza.matrixAutoUpdate = espalda.matrixAutoUpdate = false; cuerpo.add(cabeza, espalda);
  const liso = (color) => new THREE.MeshBasicMaterial({ color });
  const mat = { linea: liso(LINEA), ojo: liso(0x17100e), tapa: new THREE.MeshToonMaterial({ gradientMap }), nariz: liso(E.colorNariz), parpado: liso(E.parpado), bigote: liso(0xfffaf2), blanco: liso(0xffffff), boca: liso(0x9c4038), lengua: liso(0xf39a8c), gota: liso(0x7cc8ee), estrella: liso(0xffd83d) };
  const malla = (padre, g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); padre.add(o); return o; };
  const grupo = (padre, p, n) => { const g = new THREE.Group(); g.position.copy(p); if (n) g.quaternion.setFromUnitVectors(new V3(0, 0, 1), n); padre.add(g); return g; };
  const tubo = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, r, 7);
  const arco = (r, g, a = Math.PI) => new THREE.TorusGeometry(r, g, 8, 20, a);
  const A = datos.anclas, ro = A.ojo, ojos = [], cerrados = [], espirales = [], cejas = [];
  A.ojos.forEach(([p, n], i) => {
    const s = i ? -1 : 1, P = vec(p), n3 = vec(n).add(new V3(0, 0, 0.6)).normalize(), en = (fuera) => grupo(cabeza, P.clone().addScaledVector(n3, fuera), n3);
    if (hueso) { // cuencas vacias: lo unico que hace es cerrarlas
      const c = en(-0.035); malla(c, new THREE.SphereGeometry(1, 28, 18).scale(0.150, 0.158, 0.075), mat.tapa); malla(c, arco(0.120, 0.011, 2.3).rotateZ(Math.PI + 0.42).scale(1, 0.42, 1), mat.linea, 0, 0.030, 0.062); cerrados.push(c); return;
    }
    const o = en(E.ojo[1] * ro); malla(o, new THREE.SphereGeometry(ro, 32, 20).scale(0.95, 1.08, E.ojo[0]), mat.ojo); ojos.push(o);
    if (E.brillo) malla(o, new THREE.SphereGeometry(ro * 0.2, 12, 8).scale(1, 1.1, 0.5), mat.blanco, ro * 0.24, ro * 0.42, ro * E.ojo[0] * 0.86);
    const c = en(0.008); malla(c, arco(ro * 1.05, 0.013, 2.4).rotateZ(Math.PI + 0.37).scale(1, 0.6, 1), mat.parpado, 0, ro * 0.25); cerrados.push(c);
    const e = en(0.01), re = Math.min(0.115, ro * 1.5); malla(e, new THREE.SphereGeometry(re, 20, 14).scale(1, 1, 0.2), mat.blanco);
    e.espiral = malla(e, tubo(Array.from({ length: 32 }, (_, k) => new V3(Math.cos(k * 0.4) * k / 32 * re * 0.92, Math.sin(k * 0.4) * k / 32 * re * 0.92, 0)), re * 0.09), mat.ojo, 0, 0, re * 0.2); espirales.push(e);
    const j = en(0.03); malla(j, new THREE.CapsuleGeometry(0.014, ro * 1.7, 4, 8).rotateZ(Math.PI / 2 + s * 0.42), mat.linea, -s * ro * 0.1, ro * 1.35); cejas.push(j);
  });
  { const g = new THREE.SphereGeometry(1, 24, 16), a = g.attributes.position; // triangulito redondeado
    for (let i = 0; i < a.count; i++) a.setX(i, a.getX(i) * (0.72 + 0.42 * a.getY(i)));
    if (!E.cobayo && !hueso) malla(cabeza, g.scale(...E.nariz), mat.nariz, ...A.nariz);
    if (E.cobayo) { // la nariz va pintada en la malla: aca solo los dos orificios inclinados y el surco hasta la boca
      const osc = liso(0x6e3c40); A.orificios.forEach(([p, n], i) => malla(grupo(cabeza, vec(p), vec(n).add(new V3(0, 0, 0.8)).normalize()), new THREE.SphereGeometry(1, 14, 10).scale(0.023 * E.talla, 0.0085 * E.talla, 0.007).rotateZ((i ? -1 : 1) * 0.62), osc));
      malla(cabeza, tubo(A.surco.map(vec), 0.0045 * E.talla), liso(0xb9807a));
    }
    if (perro) malla(cabeza, new THREE.SphereGeometry(0.014, 12, 8).scale(1.5, 0.7, 0.5), mat.blanco, A.nariz[0] + 0.018, A.nariz[1] + 0.022, A.nariz[2] + 0.036); }
  const [ph, nh] = A.hocico.map(vec), boca = () => grupo(cabeza, ph.clone().addScaledVector(nh, 0.004), nh);
  const bocas = { normal: new THREE.Group(), feliz: boca(), triste: boca(), huh: boca(), enojo: boca(), come: boca() };
  cabeza.add(bocas.normal);
  for (const pts of A.boca) malla(bocas.normal, tubo(pts.map(vec), 0.0075), mat.linea);
  if (E.cobayo) malla(bocas.normal, new THREE.SphereGeometry(1, 16, 10).scale(0.030 * E.talla, 0.013 * E.talla, 0.014), mat.nariz, ph.x, ph.y - 0.012 * E.talla, ph.z); // el labio de abajo
  for (const s of [-1, 1]) malla(bocas.feliz, arco(0.034, 0.0075).rotateZ(Math.PI), mat.linea, s * 0.034, 0.014, 0.004);
  malla(bocas.feliz, new THREE.SphereGeometry(0.036, 16, 12).scale(0.95, 1.05, 0.35), mat.boca, 0, -0.026, -0.002);
  malla(bocas.feliz, perro ? new THREE.SphereGeometry(0.027, 14, 10).scale(1, 1.7, 0.45) : new THREE.SphereGeometry(0.022, 14, 10).scale(1, 0.8, 0.4), mat.lengua, 0, perro ? -0.066 : -0.04, perro ? 0.014 : 0.009);
  malla(bocas.come, new THREE.SphereGeometry(0.042, 16, 12).scale(1.05, 1.1, 0.35), mat.boca, 0, -0.022);
  malla(bocas.triste, arco(0.034, 0.0075), mat.linea, 0, -0.022, 0.002);
  malla(bocas.huh, new THREE.SphereGeometry(0.022, 14, 10).scale(0.8, 1.2, 0.35), mat.boca, 0, -0.012);
  malla(bocas.enojo, new THREE.SphereGeometry(0.058, 18, 14).scale(1.1, 0.8, 0.35), mat.boca, 0, -0.03, -0.004);
  for (const s of [-1, 1]) malla(bocas.enojo, new THREE.ConeGeometry(0.012, 0.034, 8).rotateX(Math.PI), mat.blanco, s * 0.03, -0.012, 0.018);
  for (const pts of A.bigotes) { // finitos hacia la punta
    const c = new THREE.CatmullRomCurve3(pts.map(vec)), g = new THREE.TubeGeometry(c, 12, E.cobayo ? 0.006 : 0.011, 6), a = g.attributes.position, q = new V3(), eje = new V3();
    for (let i = 0; i < a.count; i++) { const u = Math.floor(i / 7) / 12; c.getPointAt(u, eje); q.fromBufferAttribute(a, i).sub(eje).multiplyScalar(1 - 0.85 * u).add(eje); a.setXYZ(i, q.x, q.y, q.z); }
    malla(cabeza, g, mat.bigote);
  }
  const [cx, cy, cz] = datos.cabeza, [rx, ry, rz] = datos.radios;
  const gota = grupo(cabeza, new V3(cx + 0.55 * rx, cy + 0.5 * ry, cz + 0.72 * rz));
  malla(gota, new THREE.SphereGeometry(0.05, 14, 10), mat.gota); malla(gota, new THREE.ConeGeometry(0.044, 0.1, 14), mat.gota, 0, 0.055);
  const orbita = grupo(cabeza, new V3(cx, cy + ry + 0.34, cz));
  const forma = new THREE.Shape(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.06 : 0.13, a = i * Math.PI / 5 + Math.PI / 2; return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r); }));
  const estrellas = [0, 1, 2].map(() => {
    const e = grupo(orbita, new V3()), g = new THREE.ExtrudeGeometry(forma, { depth: 0.04, bevelEnabled: false }); malla(e, g, mat.estrella);
    const b = malla(e, g, mat.linea, 0, 0, -0.06); b.scale.set(1.35, 1.35, 1); return e;
  });

  function pintar(color) {
    const [pelo, lomo, raya, crema, rosa, rosa2] = (paletas[color] ?? Object.values(paletas)[0]).map((c) => new THREE.Color(c)), a = geo.attributes.color, c = new THREE.Color(); mat.tapa.color.copy(pelo).lerp(lomo, 0.55);
    for (let i = 0; i < N; i++) {
      const k = (j) => capas[i * 6 + j] / 255;
      c.copy(pelo).lerp(lomo, k(0)).lerp(raya, k(1)).lerp(crema, k(2)).lerp(rosa, k(3)).lerp(rosa2, k(4)).multiplyScalar(k(5) * 1.25);
      a.setXYZ(i, c.r, c.g, c.b);
    }
    a.needsUpdate = true;
  }

  // ---- Poses
  const ALTO = datos.alto, HOMBROS = datos.hombros.map(vec), PIES = datos.pies.map(vec), OREJAS = datos.orejas.map(vec);
  const CADERA = new V3(0, ALTO, -0.36), CUELLO = vec(E.cuello), CENTRO_F = -0.02, ARCO = E.arco;
  // Cola quieta: puntos, direcciones y un eje lateral por tramo
  const SEG = 9, NC = datos.cola.length - 1, reposoCola = [], curvaQuieta = new THREE.CatmullRomCurve3(datos.cola.map(vec));
  { const lado = new V3(1, 0, 0);
    for (let i = 0; i < SEG; i++) {
      const u = (i + 0.5) / SEG, p = curvaQuieta.getPoint(u), d = curvaQuieta.getTangent(u);
      lado.addScaledVector(d, -lado.dot(d)).normalize();
      reposoCola.push({ p, inv: new M4().makeBasis(lado, new V3().crossVectors(d, lado), d).setPosition(p).invert(), alza: Math.atan2(d.y, Math.hypot(d.x, d.z)) + (d.z > 0 ? 0 : 0), vira: Math.atan2(d.x, -d.z), d: d.clone() });
    } }
  const LARGO_COLA = curvaQuieta.getLength(), TRAMO = LARGO_COLA / SEG;
  const m1 = new M4(), m2 = new M4(), torso = new M4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler();
  const v1 = new V3(), v2 = new V3(), v3 = new V3(), h = new V3(), q = new V3(), destino = new V3(), eje = new V3(), centro = new V3(), lado = new V3(), punto = new V3();
  const UNO = new V3(1, 1, 1), escala = new V3();
  // Lomo arqueado: el punto f del lomo pasa a un arco con la panza adentro (k de 0 a 1)
  function arquear(f, k, out) {
    const c = ARCO / 0.85 * k, a = (f - CENTRO_F) * c;
    const y = c > 1e-3 ? ALTO - (1 - Math.cos(a)) / c : ALTO, z = c > 1e-3 ? CENTRO_F + Math.sin(a) / c : f;
    return out.makeRotationX(a).setPosition(0, y, z).multiply(m2.makeTranslation(0, -ALTO, -f));
  }
  function girar(pivote, rx, ry, rz, out, orden = 'XYZ') { // rotacion alrededor de un punto
    out.makeRotationFromEuler(e1.set(rx, ry, rz, orden)); v3.copy(pivote).applyMatrix4(out); return out.setPosition(pivote.x - v3.x, pivote.y - v3.y, pivote.z - v3.z);
  }
  const chequeos = [[CABEZA, vec(datos.cabeza), ry], [0, new V3(0, ALTO, -0.40), E.tronco[0]], [2, new V3(0, ALTO, -0.05), E.tronco[1]], [4, new V3(0, ALTO, 0.2), E.tronco[2]], [PIE, new V3(PIES[0].x, 0.06, 0.28), 0.1], [PIE + 2, new V3(PIES[2].x, 0.06, -0.33), 0.1]];

  const NUCA = new V3(0, 0.30, 0.78), BOCARRIBA = 1.85; // panza arriba: donde queda la cabeza y cuanto se dobla para mirar al techo
  function posar({ t = 0, fase = 0, faseCola = 0, andar = 0, sentar = 0, dormir = 0, golpe = null, arrastrar = 0, bola: enBola = 0, anguloBola = 0,
    mareo = 0, giro = 0, objetivo = { x: 0, z: 1 }, parpadeo = false, girar: mirarLados = 0, feliz = 0, gesto = null, pesoGesto = 1, marcha = null, mirar = 0, teclear = 0, teclas = [0, 0], alcance = [0, 0], manos = null, alza: levanta = 1 }) {
    const vuelta = E.panza ? tramo(dormir, 0, 1) : 0, duerme = dormir; if (E.panza) dormir = 0; // vuelta: cuanto esta panza arriba
    const quieto = Math.max(sentar, duerme), sentado = sentar * (1 - duerme), r = tramo(enBola, 0, 1);
    const tg = golpe ? golpe.t : 9, doble = golpe?.tipo === 'medio';
    const peso = tramo(tg, 0, 0.05) * (1 - tramo(tg, 0.24, DURACION_GOLPE)), baja = tramo(tg, 0.05, IMPACTO);
    const alza = peso * (1 - baja), pega = peso * baja, gir = limitar(giro, -1, 1), resp = Math.sin(t * 2) * 0.007 * (1 - andar);
    const trota = marcha ? marcha.corre * (1 - marcha.galopa) : andar, galopa = marcha ? marcha.corre * marcha.galopa : 0;
    const ax = marcha ? marcha.apoyo.x * (1 - quieto) : 0, az = marcha ? marcha.apoyo.z * (1 - quieto) : 0;
    const bajo = marcha ? marcha.pies.reduce((s, p) => s + p.y, 0) * 0.12 * (1 - marcha.corre) : 0;

    const d = Math.hypot(objetivo.x, objetivo.z) || 1, avance = Math.max(limitar(d - 0.42, 0, 1) * arrastrar, limitar(d - 0.66, 0, 0.8) * peso) / d; // espera un poco lejos del mouse y se estira para tocarlo
    raiz.position.set(objetivo.x * avance, 0, objetivo.z * avance);
    raiz.rotation.z = Math.sin(t * 5) * 0.12 * mareo; raiz.rotation.x = Math.cos(t * 5) * 0.07 * mareo;
    sombra.scale.set(1, 1, 1 - 0.25 * r); atras.value = 0.07 * r;

    // Lomo
    const incl = (mezcla(E.incl[0], E.incl[1], teclear) * sentado + 0.05 * arrastrar + (doble ? 0.42 : 0.12) * alza - 0.13 * pega - Math.sin(fase + 0.6) * -0.10 * galopa) * (1 - r);
    v1.set(ax * 0.4, mezcla(mezcla(0, E.baja[0], sentar * (1 - vuelta)), E.baja[1], dormir) + Math.abs(Math.sin(fase)) * 0.035 * trota + (0.5 + 0.5 * Math.sin(fase + 2.4)) * 0.09 * galopa - bajo + resp, az * 0.3);
    girar(CADERA, -incl, 0, (Math.sin(fase) * 0.05 * trota - gir * 0.10 - ax * 0.35) * (1 - r), torso);
    torso.premultiply(m1.makeTranslation(v1.x, v1.y, v1.z));
    const lomo = (f, out) => arquear(f, r, out).premultiply(torso);
    for (let i = 0; i < 5; i++) lomo(datos.espina[i], M[i]);
    if (vuelta) for (const i of [1, 2]) { const k = 1 + 0.03 * Math.sin(t * 2) * vuelta; M[i].multiply(m1.makeTranslation(0, ALTO, -0.1)).multiply(m2.makeScale(k, k, 1)).multiply(m2.makeTranslation(0, -ALTO, 0.1)); } // respira con la panza

    // Cabeza: gira en el cuello y compensa la inclinacion del lomo
    const mira = 0.02 + E.mira * Math.cos(raiz.rotation.y) * levanta; // levanta la cara hacia una camara que la ve desde arriba
    girar(CUELLO, mezcla(incl - mezcla(mira, 0.16, dormir) * (1 - 0.3 * sentado) + 0.12 * pega, -0.12, r),
      (mirarLados * (1 - dormir) + limitar(giro * 0.45 + mirar * (1 - quieto), -0.7, 0.7)) * (1 - r), (0.16 * dormir + Math.sin(t * 5 + 1) * 0.24 * mareo) * (1 - r), M[CABEZA], 'YXZ');
    if (vuelta) {
      v1.set(0, datos.cabeza[1], datos.cabeza[2]); m2.makeRotationX(BOCARRIBA).setPosition(0, 0, 0); v2.copy(v1).applyMatrix4(m2); m2.setPosition(NUCA.x - v2.x, NUCA.y - v2.y, NUCA.z - v2.z);
      M[CABEZA].decompose(v1, q1, v3); m2.decompose(v2, q2, v3); q1.slerp(q2, vuelta); v1.copy(vec(datos.cabeza)).applyMatrix4(M[CABEZA]).lerp(NUCA, vuelta);
      M[CABEZA].makeRotationFromQuaternion(q1); v2.copy(vec(datos.cabeza)).applyMatrix4(M[CABEZA]); M[CABEZA].setPosition(v1.x - v2.x, v1.y - v2.y, v1.z - v2.z);
    }
    M[CABEZA].premultiply(m1.makeTranslation(Math.sin(t * 5) * 0.05 * mareo, -0.10 * dormir + Math.sin(fase * 2) * 0.012 * trota - 0.17 * r, 0.03 * dormir - 0.13 * r)).premultiply(lomo(0.2, m1));
    cabeza.matrix.copy(M[CABEZA]); cabeza.matrixWorldNeedsUpdate = true;
    espalda.matrix.copy(M[2]); espalda.matrixWorldNeedsUpdate = true; espalda.visible = r < 0.4 && vuelta < 0.3;
    const caida = [0, 1].map((i) => (hueso ? 0 : 1) * pesoGesto * ({ triste: 0.6, enojo: 0.85, huh: i ? 0.7 : 0 }[gesto] ?? 0) + 0.12 * arrastrar + 0.1 * dormir + (hueso ? 0 : 0.35) * mareo);
    caida.forEach((k, i) => { girar(OREJAS[i], -0.35 * k - 0.5 * r, 0, (i ? 1 : -1) * k * 0.8, M[OREJA + i]).premultiply(m1.makeTranslation((i ? -1 : 1) * 0.05 * k, -0.08 * k, 0)).premultiply(M[CABEZA]); });

    // Voltereta: el gato encogido, agarrandose las patitas, gira entero
    centro.set(0, 0.40, 0.10);
    const polar = (a, k, x, out) => out.set(x, centro.y + Math.cos(a) * k, centro.z + Math.sin(a) * k);
    raiz.updateMatrixWorld(true);
    const lx = Math.cos(raiz.rotation.y), lz = -Math.sin(raiz.rotation.y), lejos = limitar(d, 0.5, 1.3) / d;
    cuerpo.position.set(0, 0, 0); cuerpo.rotation.set(0, 0, 0); cuerpo.updateMatrixWorld(true);
    for (let i = 0; i < 4; i++) {
      const s = i % 2 ? -1 : 1, del = i < 2, S = HOMBROS[i], F = PIES[i], ph = fase + (s > 0 === del ? 0 : Math.PI);
      const pg = del && golpe && (doble || golpe.tipo === (s > 0 ? 'izq' : 'der')) ? peso : 0;
      h.copy(S); if (del) h.z += 0.06 * pg * baja; h.applyMatrix4(lomo(S.z, m1));
      // q: tobillo
      if (marcha) { const p = marcha.pies[i]; q.set(p.x, F.y + p.y, p.z); }
      else q.set(F.x, F.y + Math.max(0, Math.cos(ph)) * 0.09 * andar, F.z + Math.sin(ph) * 0.2 * andar);
      if (quieto) { // sentado y acostado
        const arriba = 0.05 * Math.sin(Math.PI * quieto);
        if (del) v1.set(s * mezcla(E.sentado[0], E.acostado[0], dormir), F.y, mezcla(E.sentado[1], E.acostado[1], dormir)); else v1.set(s * mezcla(E.sentado[2], E.acostado[2], dormir), F.y, mezcla(E.sentado[3], E.acostado[3], dormir));
        q.lerp(v1, quieto); q.y += arriba;
      }
      if (vuelta) q.lerp(del ? v1.set(s * 0.47, 0.26 + 0.01 * Math.sin(t * 2), 0.24) : v1.set(s * 0.33, 0.10, -0.56), vuelta);
      if (del && teclear) q.lerp(manos ? v1.set(...manos[i]) : v1.set(s * (0.17 - 0.09 * alcance[i]), F.y + ALTO_TECLADO + 0.13 * (1 - teclas[i]), E.teclado - 0.10 + AL_ESPACIO * alcance[i]), teclear);
      const w = del ? Math.max(pg, arrastrar) : 0;
      if (w > 0.001) {
        const abre = s * (doble ? mezcla(0.30, 0.13, baja) : arrastrar > 0.1 && !pg ? 0.13 : 0.5 * (1 - baja));
        const k = pg ? mezcla(0.95, 1, baja) : 1, alto = pg ? mezcla(0.78, F.y, baja) : F.y;
        destino.set(objetivo.x * lejos * k + lx * abre, alto, objetivo.z * lejos * k + lz * abre); q.lerp(cuerpo.worldToLocal(destino), w);
      }
      if (r) q.lerp(del ? polar(2.45, 0.60, s * 0.11, v1) : polar(2.75, 0.62, s * 0.2, v1), r);
      const largo0 = S.distanceTo(F), max = largo0 * (1.45 + 0.75 * pg + 0.3 * arrastrar * (del ? 1 : 0) + 0.6 * r + (0.8 + (manos ? 1.2 : 0.7 * alcance[i])) * teclear * (del ? 1 : 0));
      eje.copy(q).sub(h); let largo = eje.length();
      if (largo > max) { eje.multiplyScalar(max / largo); q.copy(h).add(eje); largo = max; }
      // El hueso va del hombro al tobillo: gira y se estira, afinandose apenas
      v1.copy(F).sub(S).normalize(); eje.divideScalar(largo || 1); q1.setFromUnitVectors(v1, eje);
      const l = Math.max(0.35, largo / largo0), fino = limitar(1 / Math.sqrt(l), 0.84, 1.1);
      q2.setFromUnitVectors(v2.set(0, 1, 0), v1); // eje largo de la pata como eje y
      escala.set(fino, l, fino);
      M[PATA + i].compose(h, q1, UNO).multiply(m1.makeRotationFromQuaternion(q2)).multiply(m2.makeScale(escala.x, escala.y, escala.z)).multiply(m2.makeRotationFromQuaternion(q2.invert())).multiply(m2.makeTranslation(-S.x, -S.y, -S.z));
      const punta = (del ? 0.5 : 0.7) * Math.max(0, (q.y - F.y) * 3) * (1 - peso) * (1 - r) - 0.5 * alza * (pg ? 1 : 0);
      girar(F, limitar(punta, -0.6, 0.7) - (del ? 1.3 : 1.7) * r, 0, s * (del ? 0.9 : 0.35) * vuelta, M[PIE + i]).premultiply(m1.makeTranslation(q.x - F.x, q.y - F.y, q.z - F.z));
    }

    // Cola: parte de su curva quieta y se le suma el vaiven; sentado y dormido rodea el cuerpo
    punto.copy(datos.cola[0] && v1.set(...datos.cola[0])).applyMatrix4(lomo(-0.45, m1)); lado.set(1, 0, 0);
    for (let i = 0; i < SEG; i++) {
      const u = (i + 0.5) / SEG, R = reposoCola[i], onda = perro ? Math.sin(faseCola * (feliz > 0.5 ? 6 : 2.4) - u * 0.5) * mezcla(0.34, 0.20, dormir ? 1 : andar) * Math.min(1, u * 5) * (1 - dormir) : Math.sin(faseCola - u * 3.6) * mezcla(0.40, 0.26, andar) * u;
      let a = Math.atan2(R.d.y, -R.d.z) - 0.25 * trota * (1 - u) - 0.35 * galopa, v = R.d.x * 0.9 + onda * (1 - 0.85 * dormir) * (1 - 0.5 * sentado) - gir * 0.5 * u;
      const piso = -0.55 * (1 - tramo(u, 0, 0.35)) + 0.6 * tramo(u, 0.65, 1) * sentado;
      if (perro) a += (0.25 * trota * (1 - u) + 0.35 * galopa) * 0.6 - incl; // enroscada siempre: acompaña al lomo
      else { a = mezcla(a, piso, quieto); v = mezcla(v, onda * 0.3 + 0.5 * tramo(u, 0, 0.2) + 2.7 * u, quieto); }
      a = mezcla(a, -0.30, vuelta); a = mezcla(a, -1.3 - 2.1 * u, r); v = mezcla(v, 0.35 * (1 - u), r);
      v2.set(Math.sin(v) * Math.cos(a), Math.sin(a), -Math.cos(v) * Math.cos(a));
      lado.addScaledVector(v2, -lado.dot(v2)).normalize(); v3.crossVectors(v2, lado);
      const y0 = punto.y; punto.addScaledVector(v2, TRAMO / 2);
      if (r < 0.01) punto.y = Math.max(0.08, punto.y);
      M[COLA + i].makeBasis(lado, v3, v2).setPosition(punto).multiply(R.inv);
      punto.addScaledVector(v2, TRAMO / 2); if (r < 0.01) punto.y = Math.max(0.08, punto.y);
    }

    const apoyo = (angulo) => { // cuanto hay que subir para que lo mas bajo toque el piso
      const co = Math.cos(angulo), se = Math.sin(angulo); let alto = -9;
      for (const [i, p, radio] of chequeos) { v1.copy(p).applyMatrix4(M[i]).sub(centro); alto = Math.max(alto, radio - (v1.y * co - v1.z * se)); }
      cuerpo.rotation.x = angulo; return [alto - (centro.y * co - centro.z * se), -(centro.y * se + centro.z * co)];
    };
    if (vuelta) { const [y, z] = apoyo(-Math.PI * vuelta); cuerpo.position.set(0, y * Math.min(1, vuelta * 6), z + centro.z); }
    if (r) { // apoya siempre en el piso, sea el lomo, la cabeza o las patas
      const [y, z] = apoyo(anguloBola); cuerpo.position.set(0, mezcla(0, y, r), mezcla(0, z, r));
    }

    const mareado = mareo > 0.4, contento = !mareado && feliz > 0.5 && duerme < 0.4, dormido = !mareado && (duerme > 0.4 || parpadeo);
    for (const o of ojos) { o.visible = !dormido && !mareado; o.scale.setScalar(1 + 0.12 * Math.max(arrastrar, peso)); }
    for (const o of cerrados) o.visible = dormido;
    for (const e of espirales) { e.visible = mareado; e.espiral.rotation.z = -t * 7; }
    const cara = mareado ? 'triste' : dormido && !parpadeo ? 'normal' : gesto && pesoGesto > 0.5 ? gesto : contento || (perro && trota + galopa > 0.5) ? 'feliz' : 'normal';
    for (const k in bocas) bocas[k].visible = k === cara && !hueso; // el esqueleto no tiene gestos
    for (const o of cejas) o.visible = cara === 'enojo';
    orbita.visible = mareado; gota.visible = mareado && !hueso;
    estrellas.forEach((e, i) => { const a = t * 4 + i * Math.PI * 2 / 3; e.position.set(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.4); e.rotation.y = -raiz.rotation.y; });
  }

  pintar();
  const O = (hueso ? datosGato : datos).anclas.ojos[0][0]; // en el esqueleto los ojos estan hundidos, y los lentes no
  return { raiz, pintar, posar, distancia: E.distancia, teclado: E.teclado, panza: !!E.panza, probador: E.probador, // panza: duerme panza arriba. probador: cuanto se agranda en el vestidor
   
    sosten: { grupo: cabeza, centro: E.cabeza?.centro ?? datos.cabeza, radios: E.cabeza?.radios ?? datos.radios, lentes: { en: [O[1], O[2] + (E.lentes?.sale ?? 0.05)], escala: E.lentes?.escala ?? 1 }, almohada: E.almohada, hocico: A.hocico[0], espalda: { grupo: espalda, en: [0, ALTO + E.espalda[0], E.espalda[1]], escala: E.espalda[2] } }, reposo: { x: PIES[0].x, xt: PIES[2].x, del: PIES[0].z, tra: PIES[2].z, escala: E.paso } };
}
