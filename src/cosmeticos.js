// Que se puede poner la mascota y como se engancha. Un cosmetico por lugar.
import * as THREE from 'three';
import { crearPieza, TINTES } from './piezas.js';

// en: posicion respecto del centro de la cabeza, en las medidas de la cabeza del gatito (BASE)
const COSMETICOS = {
  chef: { en: [0, 0.06, 0.06], giro: [0.06, 0, -0.08] },
  dormir: { en: [0, 0.06, 0.05], giro: [0.08, 0, 0] },
  tiburon: { en: [0, 0, 0], giro: [0, 0, 0] },
  mono: { en: [0.25, 0.43, 0.19], giro: [-0.35, 0.25, -0.42], escala: 1.25 },
  anteojos: { ojos: true, sube: 0.055, sale: 0.045 },
  lentes3d: { ojos: true, sube: 0.035, escala: 0.94 },
  mochila: { espalda: true },
  alitas: { espalda: true, escala: 1.7 },
};
for (const id in TINTES) COSMETICOS[id] = COSMETICOS.mono;
const BASE = [0.515, 0.46, 0.46];
// Los que cambian lo que hace la mascota cuando queda quieta
export const ESPECIALES = { chef: 'Amasa pan', lentes3d: 'Come pochoclos', dormir: 'Duerme en almohada' };
export const especial = (cosmeticos = {}) => Object.values(cosmeticos).findLast((id) => ESPECIALES[id]); // si hay varios, manda el ultimo que se puso

const BOCADO = 1.7, GRANOS = 16; // segundos que tarda en comer uno, y cuantos puede haber en el aire y en el piso
const tramo = (v, a, b) => THREE.MathUtils.smoothstep(v, a, b), mezcla = THREE.MathUtils.lerp;

// Tambien lo que rodea a la mascota cuando queda quieta: la mesa de amasar, la almohada y el balde de pochoclos
export function crearVestuario() {
  const puestos = {}, piso = new THREE.Group(), masa = new THREE.Group(), bollo = crearPieza('bollo', 0.014), almohada = crearPieza('almohada', 0.016);
  const cine = new THREE.Group(), balde = crearPieza('balde', 0.014), enMano = crearPieza('pochoclo', 0.012);
  const granos = Array.from({ length: GRANOS }, () => { const o = crearPieza('pochoclo', 0.012); o.visible = false; return { o, t: 9, v: new THREE.Vector3(), giro: 0 }; });
  bollo.position.y = 0.05; masa.add(crearPieza('masa', 0.014), bollo); cine.add(balde, enMano); piso.add(masa, almohada, cine, ...granos.map((g) => g.o));
  let dueno = null, firma = '', reloj = 0, tiro = false;
  const boca = new THREE.Vector3(), manos = [[0, 0, 0], [0, 0, 0]];
  function soltar(x, y, z, sube) {
    const g = granos.find((k) => k.t > 2.6); if (!g) return;
    g.t = 0; g.giro = Math.random() * 6 - 3; g.o.position.set(x, y, z); g.v.set((Math.random() - 0.5) * 0.9, sube + Math.random() * 0.5, 0.35 + Math.random() * 0.5);
  }
  return {
    poner(mascota, cosmeticos = {}) {
      const nueva = JSON.stringify(cosmeticos);
      if (mascota === dueno && nueva === firma) return;
      dueno = mascota; firma = nueva;
      for (const k in puestos) { puestos[k].removeFromParent(); delete puestos[k]; }
      const s = mascota.sosten;
      for (const lugar in cosmeticos) {
        const id = cosmeticos[lugar], c = COSMETICOS[id]; if (!c) continue;
        const o = crearPieza(id, 0.016);
        if (c.espalda) { o.position.set(...s.espalda.en); o.scale.setScalar(s.espalda.escala * (c.escala ?? 1)); s.espalda.grupo.add(o); }
        else {
          if (c.ojos) { o.position.set(0, s.lentes.en[0] + (c.sube ?? 0), s.lentes.en[1] + (c.sale ?? 0)); o.scale.setScalar(s.lentes.escala * (c.escala ?? 1)); }
          else { o.position.set(...c.en.map((v, i) => s.centro[i] + v * s.radios[i] / BASE[i])); o.rotation.set(...c.giro); o.scale.setScalar(s.radios[0] / BASE[0] * (c.escala ?? 1)); }
          s.grupo.add(o);
        }
        puestos[lugar] = o;
      }
      mascota.raiz.add(piso); masa.position.z = mascota.teclado - 0.02; almohada.position.z = s.almohada; balde.position.z = Math.min(mascota.teclado - 0.07, 0.72);
    },
    // amasar, dormir y comer de 0 a 1; aplasta: cuanto baja cada pata sobre la masa.
    // Mientras come devuelve donde van las patas y que cara pone
    paso(dt, cosmeticos, { amasar = 0, dormir = 0, comer = 0, aplasta = [0, 0] }) {
      masa.visible = amasar > 0.02; masa.scale.setScalar(Math.max(0.01, amasar));
      const k = Math.max(...aplasta);
      bollo.scale.set(1 + 0.16 * k, 1.25 - 0.45 * k, 1 + 0.10 * k); bollo.rotation.z = -0.12 * (aplasta[0] - aplasta[1]);
      const a = cosmeticos.cabeza === 'dormir' ? dormir : 0;
      almohada.visible = a > 0.02; almohada.scale.setScalar(Math.max(0.01, a));

      for (const g of granos) { // caen, pican en el piso y se achican hasta desaparecer
        g.t += dt; g.o.visible = g.t < 2.5; if (!g.o.visible) continue;
        g.v.y -= 5.5 * dt; g.o.position.addScaledVector(g.v, dt);
        if (g.o.position.y < 0.05) { g.o.position.y = 0.05; g.v.y = Math.abs(g.v.y) * 0.38; g.v.x *= 0.55; g.v.z *= 0.55; g.giro *= 0.5; }
        g.o.rotation.x += g.giro * dt; g.o.rotation.z += g.giro * 0.7 * dt; g.o.scale.setScalar(0.9 * Math.min(1, (2.5 - g.t) / 0.4) + 0.001);
      }
      cine.visible = comer > 0.02; if (!cine.visible) { reloj = 0; return null; }
      balde.scale.setScalar(Math.max(0.01, comer * 0.92));
      reloj += dt; const u = (reloj % BOCADO) / BOCADO, s = dueno.sosten, z = balde.position.z;
      boca.set(...s.hocico); s.grupo.localToWorld(boca); dueno.raiz.worldToLocal(boca);
      // Abraza el balde con las dos patitas y le da un golpecito: un pochoclo salta y lo atrapa con la boca
      const toca = tramo(u, 0.02, 0.10) * (1 - tramo(u, 0.10, 0.18)), vuela = (u - 0.10) / 0.30;
      manos[0] = [0.17, 0.17 + 0.05 * toca, z - 0.10]; manos[1] = [-0.17, 0.17 + 0.05 * toca, z - 0.10];
      balde.rotation.x = -0.07 * toca; enMano.visible = comer > 0.6 && vuela > 0 && vuela < 1;
      if (enMano.visible) { enMano.position.set(mezcla(0.03, boca.x, vuela), mezcla(0.40, boca.y - 0.02, vuela) + 0.42 * 4 * vuela * (1 - vuela) * 0.55, mezcla(z, boca.z + 0.05, vuela) + 0.10 * Math.sin(vuela * Math.PI)); enMano.rotation.set(vuela * 5, 0, vuela * 4); }
      if (u > 0.42 && !tiro && comer > 0.8) { tiro = true; for (let i = 0; i < 2; i++) soltar(boca.x + 0.04, boca.y - 0.05, boca.z + 0.10, 0.5); } // algo siempre se le cae
      if (u < 0.3 && tiro && u > 0.08 && comer > 0.8) { tiro = false; soltar(0.05, 0.42, z, 1.0); }
      const mastica = u > 0.48;
      return { manos, gesto: (u > 0.20 && u < 0.42) || (mastica && Math.sin(reloj * 22) > 0.2) ? 'come' : 'normal' };
    },
  };
}
