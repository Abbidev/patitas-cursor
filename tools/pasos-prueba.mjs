// node tools/pasos-prueba.mjs: comprueba los pasos sin dibujar nada
import { crearMovimiento } from '../src/movimiento.js';
import { crearPasos } from '../src/pasos.js';
const nuevo = process.argv[2] !== 'viejo', reposo = nuevo ? { x: 0.16, xt: 0.171, del: 0.24, tra: -0.37, escala: 0.7 } : { x: 0.166, del: 0.22, tra: -0.43 }, dt = 1 / 60, SEN = Math.sin(0.87), U = 34;
function correr(nombre, camino, seg) {
  const mov = crearMovimiento(), pas = crearPasos(); let pasos = [0, 0, 0, 0], antes = [0, 0, 0, 0], patina = 0, max = 0, juntas = 0, corre = 0, salto = 0, prev = null, n = 0;
  for (let t = 0; t < seg; t += dt) {
    const [x, y] = camino(t), m = mov.paso(x / U, y / (U * SEN), dt, nuevo ? 0.66 : 0.75), r = pas.paso(m.pos, m.rumbo, reposo, 0, dt);
    r.enAire.forEach((a, i) => { if (a && !antes[i]) pasos[i]++; });
    if ((r.enAire[0] && r.enAire[1]) || (r.enAire[2] && r.enAire[3])) juntas++;
    if (prev) r.mundo.forEach((p, i) => { const d = Math.hypot(p.x - prev[i].x, p.z - prev[i].z); if (!r.enAire[i] && !antes[i] && !r.corriendo) patina = Math.max(patina, d); });
    if (prev) r.pies.forEach((p, i) => { salto = Math.max(salto, Math.hypot(p.x - prev[i].l.x, p.y - prev[i].l.y, p.z - prev[i].l.z)); });
    r.pies.forEach((p, i) => { max = Math.max(max, Math.hypot(p.x - (i % 2 ? -1 : 1) * reposo.x, p.z - (i < 2 ? reposo.del : reposo.tra))); });
    antes = r.enAire; prev = r.mundo.map((p, i) => ({ x: p.x, z: p.z, l: r.pies[i] })); corre += r.corriendo; n++;
  }
  console.log(nombre.padEnd(26), 'pasos', pasos.join(' '), '| patina', patina.toFixed(3), '| lejos', max.toFixed(2), '| hermanas juntas', juntas, '| corriendo', Math.round(100 * corre / n) + '%', '| salto/cuadro', salto.toFixed(2));
}
const f = [Math.sin(-0.6), Math.cos(-0.6) * SEN], recta = (px, s) => (t) => { const k = Math.min(1, Math.max(0, (t - 0.3) / s)); return [500 + f[0] * px * k, 500 + f[1] * px * k]; };
for (const px of [3, 5, 6, 8, 12, 25]) correr(`${px} px`, recta(px, 0.15), 1);
correr('lento 40 px/s', recta(160, 4), 5); correr('90 px/s', recta(360, 4), 5); correr('250 px/s', recta(750, 3), 4); correr('1500 px/s', recta(1500, 1), 2);
correr('media vuelta', (t) => (t < 0.3 ? [500, 500] : [500 - f[0] * Math.min(60, (t - 0.3) * 300), 500 - f[1] * Math.min(60, (t - 0.3) * 300)]), 1.5);
correr('circulo', (t) => [500 + 60 * Math.cos(t * 2), 500 + 60 * Math.sin(t * 2)], 5);
