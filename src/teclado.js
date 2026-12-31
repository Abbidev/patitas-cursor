// Mini teclado que aparece cuando el usuario escribe. Cuelga de la mascota y sirve para cualquiera de ellas.
import * as THREE from 'three';

const BAJA = 0.09; // segundos que una tecla (y la pata) tarda en volver
// Un teclado real resumido, visto de frente. Cada tecla: [ancho, clase, alto]. Cada fila suma 8 de ancho
const N = 'normal', E = 'espacio', M = 'modificador', D = 'destacada';
const FILAS = [
  [[1, D], [1, N], [1, N], [1, N], [1, N], [1, N], [2, M]],             // Esc, numeros y Borrar
  [[1.4, M], [1, N], [1, N], [1, N], [1, N], [1, N], [1.6, D, 2]],      // Tab, letras y Enter, que ocupa dos filas
  [[1.9, M], [1.125, N], [1.125, N], [1.125, N], [1.125, N]],           // Mayus y letras
  [[1.2, M], [1.1, M], [3.3, E], [0.8, M], [0.8, M, 0.5], [0.8, M]],    // Ctrl, Alt, espacio y flechas
];
const ANCHO = 8, U = 0.135, V = 0.14, HUECO = 0.032, MARCO = 0.05, ALTO_TECLA = 0.05; // U y V: lo que ocupa una tecla a lo ancho y a lo largo
export const ALTO_TECLADO = 0.135, AL_ESPACIO = 0.31; // AL_ESPACIO: cuanto se estira la pata para llegar
export const COLORES_TECLADO = { // base, teclas, modificadores (Tab, Ctrl...) y tecla apretada
  rosa: [0xf78fb0, 0xfffaf5, 0xffc4d6, 0xff5c8a],
  rojo: [0xd8433f, 0xfffaf5, 0xffb3a8, 0xa81f26],
  amarillo: [0xf2bd3a, 0xfffaf0, 0xffe39a, 0xe08a00],
  verde: [0x63b57a, 0xfbfff8, 0xbfe8c6, 0x2f8a4e],
  celeste: [0x6db9e8, 0xf8fdff, 0xc2e5fa, 0x2b86c5],
  gris: [0xb4b8c0, 0xffffff, 0xdfe2e7, 0x7c828e],
  negro: [0x2b2c33, 0x53555f, 0x3f414a, 0xf2f2f5],
  rgb: [0x1d1e24, 0x33353d, 0x33353d, 0xffffff], // teclas oscuras: la luz sale de los bordes
};

function placa(ancho, largo, alto, radio, material) { // caja con las esquinas redondeadas
  const x = ancho / 2 - radio, z = largo / 2 - radio, f = new THREE.Shape();
  [[x, z, 0], [-x, z, 1], [-x, -z, 2], [x, -z, 3]].forEach(([cx, cz, i]) => f.absarc(cx, cz, radio, i * Math.PI / 2, (i + 1) * Math.PI / 2));
  const g = new THREE.ExtrudeGeometry(f, { depth: alto, bevelEnabled: false, curveSegments: 5 }); g.rotateX(-Math.PI / 2);
  return new THREE.Mesh(g, material);
}

export function crearTeclado() {
  const grupo = new THREE.Group(), cuerpo = new THREE.Group(), teclas = [], liso = (c) => new THREE.MeshBasicMaterial({ color: c });
  const ancho = ANCHO * U, largo = FILAS.length * V;
  const linea = placa(ancho + 2 * MARCO + 0.05, largo + 2 * MARCO + 0.05, 0.04, 0.07, liso(0x120d0c)), base = placa(ancho + 2 * MARCO, largo + 2 * MARCO, 0.115, 0.05, liso(0));
  base.position.y = 0.005; cuerpo.position.z = 0.03; cuerpo.add(linea, base); grupo.add(cuerpo);
  // La luz del RGB: una lamina debajo de las teclas, que asoma por los huecos y alrededor
  const luz = new THREE.Mesh(new THREE.PlaneGeometry(ancho + 0.03, largo + 0.03, 16, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ vertexColors: true }));
  const lugar = luz.geometry.attributes.position, tono = new THREE.BufferAttribute(new Float32Array(lugar.count * 3), 3);
  luz.geometry.setAttribute('color', tono); luz.position.y = 0.123; cuerpo.add(luz);

  FILAS.forEach((fila, f) => {
    let x = -ancho / 2;
    const poner = (a, clase, z, l) => teclas.push({ x: x + a * U / 2, z, ancho: a * U - HUECO, largo: l * V - HUECO, clase, t: 9 });
    for (const [a, clase, alto = 1] of fila) {
      const z = (f + 0.5) * V - largo / 2;
      if (alto < 1) { poner(a, clase, z - V / 4, 0.62); poner(a, clase, z + V / 4, 0.62); } // flechas de arriba y abajo, una sobre otra
      else poner(a, clase, z + (alto - 1) * V / 2, alto);
      x += a * U;
    }
  });
  const barra = teclas.find((t) => t.clase === E); // se aprieta solo con el espacio de verdad
  for (const t of teclas) t.lado = Math.abs(t.x) < 0.09 ? 2 : t.x < 0 ? 1 : 0; // que pata la alcanza; 2: cualquiera
  // Dos dibujos para todas las teclas: los costados y, encima, la cara de arriba
  const costados = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), liso(0xffffff), teclas.length);
  const caras = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), liso(0xffffff), teclas.length);
  for (const m of [costados, caras]) { m.frustumCulled = false; cuerpo.add(m); }

  const pinturas = { normal: new THREE.Color(), espacio: new THREE.Color(), modificador: new THREE.Color(), destacada: new THREE.Color() }, fondo = new THREE.Color(), apretada = new THREE.Color();
  const matriz = new THREE.Matrix4(), c = new THREE.Color(), arcoiris = (x) => c.setHSL((((x / ancho * 0.8 - tiempo * 0.35) % 1) + 1) % 1, 1, 0.56);
  const patas = [9, 9], dura = [BAJA, BAJA], alcance = [0, 0]; let turno = 0, rgb = false, tiempo = 0;
  return {
    grupo, alcance, // alcance: cuanto se estira cada pata hacia el espacio, de 0 a 1
    pintar(nombre) {
      const p = COLORES_TECLADO[nombre] ?? COLORES_TECLADO.rosa; rgb = luz.visible = nombre === 'rgb';
      base.material.color.set(p[0]); fondo.set(p[0]); pinturas.normal.set(p[1]); pinturas.espacio.set(p[1]); pinturas.modificador.set(p[2]); apretada.set(p[3]);
      pinturas.destacada.set(p[2]); if (!rgb) pinturas.destacada.lerp(apretada, 0.45); // Esc y Enter
    },
    apretar(espacio) { // alterna las patas; salvo el espacio, la tecla es al azar porque la app no sabe cual se apreto
      turno ^= 1; patas[turno] = 0; dura[turno] = espacio ? 0.16 : BAJA;
      if (espacio) { barra.t = 0; return; }
      const posibles = teclas.filter((t) => t !== barra && t.lado !== turno && t.t > BAJA);
      if (posibles.length) posibles[Math.floor(Math.random() * posibles.length)].t = 0;
    },
    // Devuelve cuanto baja cada pata, de 0 (arriba) a 1 (tocando)
    paso(dt, peso) {
      grupo.visible = peso > 0.02; grupo.scale.setScalar(Math.max(0.01, peso)); tiempo += dt;
      if (rgb && grupo.visible) { for (let i = 0; i < lugar.count; i++) { arcoiris(lugar.getX(i)); tono.setXYZ(i, c.r, c.g, c.b); } tono.needsUpdate = true; } // una ola de colores que cruza el teclado
      teclas.forEach((t, i) => {
        t.t += dt; if (!grupo.visible) return;
        const baja = t.t < (t === barra ? 0.14 : BAJA), y = ALTO_TECLADO - (baja ? 0.024 : 0), color = baja ? apretada : pinturas[t.clase];
        costados.setMatrixAt(i, matriz.makeScale(t.ancho, ALTO_TECLA, t.largo).setPosition(t.x, y, t.z));
        caras.setMatrixAt(i, matriz.makeScale(t.ancho, 1, t.largo).setPosition(t.x, y + ALTO_TECLA / 2 + 0.002, t.z)); caras.setColorAt(i, color);
        costados.setColorAt(i, rgb ? arcoiris(t.x) : c.copy(color).lerp(fondo, 0.45));
      });
      if (grupo.visible) for (const m of [costados, caras]) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
      return patas.map((_, i) => {
        patas[i] += dt; const va = dura[i] > BAJA && patas[i] < dura[i] ? 1 : 0;
        alcance[i] += (va - alcance[i]) * (1 - Math.exp(-(va ? 45 : 16) * dt));
        return Math.max(0, 1 - patas[i] / (dura[i] * 1.4));
      });
    },
  };
}
