// Que se puede poner la mascota y como se engancha. Un cosmetico por lugar.
import * as THREE from 'three';
import { crearPieza } from './piezas.js';

// en: posicion respecto del centro de la cabeza, en las medidas de la cabeza del gatito (BASE)
const COSMETICOS = {
  chef: { en: [0, 0.06, 0.06], giro: [0.06, 0, -0.08] },
  dormir: { en: [0, 0.06, 0.05], giro: [0.08, 0, 0] },
  corona: { en: [0, 0.04, 0.08], giro: [0.14, 0, 0.05] },
  mono: { en: [0.25, 0.40, 0.17], giro: [-0.35, 0.25, -0.42] },
  anteojos: { ojos: true },
};
const BASE = [0.515, 0.46, 0.46];

// Tambien lo que rodea a la mascota segun lo que tiene puesto: amasa con el gorro de chef, duerme en almohada con el de dormir
export function crearVestuario() {
  const puestos = {}, piso = new THREE.Group(), masa = new THREE.Group(), bollo = crearPieza('bollo', 0.014), almohada = crearPieza('almohada', 0.016);
  bollo.position.y = 0.05; masa.add(crearPieza('masa', 0.014), bollo); piso.add(masa, almohada);
  let dueno = null, firma = '';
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
        if (c.ojos) { o.position.set(0, ...s.lentes.en); o.scale.setScalar(s.lentes.escala); }
        else { o.position.set(...c.en.map((v, i) => s.centro[i] + v * s.radios[i] / BASE[i])); o.rotation.set(...c.giro); o.scale.setScalar(s.radios[0] / BASE[0]); }
        s.grupo.add(o); puestos[lugar] = o;
      }
      mascota.raiz.add(piso); masa.position.z = mascota.teclado - 0.02; almohada.position.z = s.almohada;
    },
    // amasar y dormir de 0 a 1; aplasta: cuanto baja cada pata sobre la masa
    paso(cosmeticos, amasar, dormir, aplasta) {
      masa.visible = amasar > 0.02; masa.scale.setScalar(Math.max(0.01, amasar));
      const k = Math.max(...aplasta);
      bollo.scale.set(1 + 0.16 * k, 1.25 - 0.45 * k, 1 + 0.10 * k); bollo.rotation.z = -0.12 * (aplasta[0] - aplasta[1]);
      const a = cosmeticos.cabeza === 'dormir' ? dormir : 0;
      almohada.visible = a > 0.02; almohada.scale.setScalar(Math.max(0.01, a));
    },
  };
}
