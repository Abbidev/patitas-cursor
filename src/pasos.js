// Donde va cada pata. Despacio: quedan clavadas al piso y dan un paso de a una, solo si quedaron lejos.
// Rapido: trote y galope, porque los pasos sueltos no alcanzan al mouse. Sin dibujo, unidades del modelo.
const limitar = (v, a, b) => Math.max(a, Math.min(b, v)), mezcla = (a, b, k) => a + (b - a) * k;
const tramo = (v, a, b) => { const k = limitar((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

export const AJUSTE = {
  paso: 0.13,      // distancia que dispara el paso de la pata a la que le toca
  avance: 0.11,    // y cuanto se tiene que haber movido el gato desde el paso anterior: un toque del mouse mueve una sola pata
  acomodar: 0.26,  // ya frenado, las que quedaron mas lejos que esto tambien se acomodan
  forzar: 0.32,    // sin importar el turno
  tope: 0.35,      // una pata nunca queda mas lejos que esto
  correr: 3.8, caminar: 2.6, galope: [7, 14], // velocidades, en unidades por segundo
};
// Patas: 0 delantera izquierda, 1 delantera derecha, 2 trasera izquierda, 3 trasera derecha
const TURNOS = [2, 0, 3, 1], TROTE = [0, 0.5, 0.5, 0], GALOPE = [0, 0.12, 0.5, 0.62];

export function crearPasos() {
  let patas = null, turno = 1, fase = 0, corriendo = false, corre = 0, galopa = 0, quieto = 0, ultimo = null;
  const vel = { x: 0, z: 0 };

  function ciclo(i) { // desplazamiento sobre la direccion de avance (de 1 a -1) y altura
    const apoyo = mezcla(0.5, 0.36, galopa), f0 = fase + mezcla(TROTE[i], GALOPE[i], galopa), f = f0 - Math.floor(f0);
    if (f < apoyo) return [1 - 2 * f / apoyo, 0];
    const u = (f - apoyo) / (1 - apoyo);
    return [-Math.cos(u * Math.PI), Math.sin(u * Math.PI)];
  }

  return {
    reiniciar() { patas = ultimo = null; corriendo = false; corre = galopa = vel.x = vel.z = 0; },
    // reposo: { x, del, tra } del diseno. suelta (0 a 1): sentado, dormido o hecho bolita, las patas vuelven solas a su lugar
    paso(pos, rumbo, reposo, suelta, dt) {
      const s = Math.sin(rumbo), c = Math.cos(rumbo), E = reposo.escala ?? 1; // patas mas cortas, pasos mas cortos
      const ancho = (i) => (i % 2 ? -1 : 1) * (i < 2 ? reposo.x : reposo.xt ?? reposo.x);
      const lugar = (i) => {
        const x = ancho(i), z = i < 2 ? reposo.del : reposo.tra;
        return { x: pos.x + x * c + z * s, z: pos.z - x * s + z * c };
      };
      if (!patas) patas = [0, 1, 2, 3].map((i) => ({ ...lugar(i), rx: 0, rz: 0, y: 0, vuelo: null, ax: pos.x, az: pos.z }));
      const k = 1 - Math.exp(-dt / 0.045), a = patas[0];
      vel.x += ((pos.x - a.ax) / dt - vel.x) * k; vel.z += ((pos.z - a.az) / dt - vel.z) * k;
      a.ax = pos.x; a.az = pos.z;
      const v = Math.hypot(vel.x, vel.z), dx = v > 0.01 ? vel.x / v : s, dz = v > 0.01 ? vel.z / v : c;
      quieto = v < 0.5 ? quieto + dt : 0;

      const antes = corriendo;
      corriendo = suelta < 0.3 && v > (corriendo ? AJUSTE.caminar : AJUSTE.correr) * E;
      galopa += (tramo(v, ...AJUSTE.galope) - galopa) * (1 - Math.exp(-dt / 0.09));
      corre += ((corriendo ? 1 : 0) - corre) * (1 - Math.exp(-dt / 0.06));
      const zancada = mezcla(0.28, 0.4, galopa) * E;

      if (corriendo) {
        if (!antes) { // arranca en el momento del ciclo mas parecido a como estan las patas
          let mejor = 1e9, elegida = 0;
          for (let n = 0; n < 16; n++) {
            fase = n / 16; let e = 0;
            patas.forEach((p, i) => { const l = lugar(i), [d] = ciclo(i); e += (p.x - l.x - dx * d * zancada) ** 2 + (p.z - l.z - dz * d * zancada) ** 2; });
            if (e < mejor) { mejor = e; elegida = fase; }
          }
          fase = elegida;
          patas.forEach((p, i) => { const l = lugar(i), [d] = ciclo(i); p.vuelo = null; p.rx = p.x - l.x - dx * d * zancada; p.rz = p.z - l.z - dz * d * zancada; });
        }
        fase += Math.min(v * mezcla(0.5, 0.36, galopa) / (2 * zancada), 5.5) * dt; // a esta cadencia el pie apoyado no patina
        const olvido = Math.exp(-dt / 0.05);
        patas.forEach((p, i) => {
          const l = lugar(i), [d, alto] = ciclo(i);
          p.rx *= olvido; p.rz *= olvido;
          p.x = l.x + dx * d * zancada + p.rx; p.z = l.z + dz * d * zancada + p.rz;
          p.y += (alto * mezcla(0.13, 0.2, galopa) * E - p.y) * (1 - Math.exp(-dt / 0.02));
        });
      } else {
        const error = patas.map((p, i) => { const l = lugar(i); return Math.hypot(p.x - l.x, p.z - l.z); });
        let enAire = patas.filter((p) => p.vuelo).length;
        const orden = [0, 1, 2, 3].sort((m, n) => error[n] - error[m]);
        ultimo ??= [0, 1, 2, 3].map(lugar);
        for (const i of orden) {
          if (suelta > 0.3 || patas[i].vuelo || patas[i ^ 1].vuelo || enAire > 1) continue;
          const toca = TURNOS[turno] === i && error[i] > AJUSTE.paso * E && Math.hypot(lugar(i).x - ultimo[i].x, lugar(i).z - ultimo[i].z) > AJUSTE.avance * E;
          if (!toca && error[i] < (quieto > 0.12 ? AJUSTE.acomodar : AJUSTE.forzar) * E) continue;
          const p = patas[i];
          p.vuelo = { u: 0, x: p.x, z: p.z, tx: p.x, tz: p.z, dura: limitar(0.17 - 0.02 * v, 0.085, 0.17), alto: limitar(0.07 + 0.25 * error[i], 0.09, 0.17) * E };
          turno = (TURNOS.indexOf(i) + 1) % 4; enAire++; ultimo = [0, 1, 2, 3].map(lugar);
        }
        patas.forEach((p, i) => {
          const l = lugar(i), w = p.vuelo;
          if (w) {
            w.u = Math.min(1, w.u + dt / w.dura);
            // Apunta a donde va a estar el cuerpo cuando el pie toque el piso; al final ya no corrige
            const falta = Math.min((1 - w.u) * w.dura + 0.13, 0.32 * E / Math.max(v, 0.01)), g = 1 - tramo(w.u, 0.5, 0.95);
            w.tx = mezcla(w.tx, l.x + vel.x * falta, g); w.tz = mezcla(w.tz, l.z + vel.z * falta, g);
            const e = tramo(w.u, 0, 1);
            p.x = mezcla(w.x, w.tx, e); p.z = mezcla(w.z, w.tz, e); p.y = w.alto * Math.sin(Math.PI * w.u);
            if (w.u >= 1) { p.vuelo = null; p.y = 0; }
          } else p.y *= Math.exp(-dt / 0.03);
          let ex = p.x - l.x, ez = p.z - l.z;
          const e = Math.hypot(ex, ez), m = Math.min(1, AJUSTE.tope * E / (e || 1)) * Math.exp(-14 * suelta * dt);
          p.x = l.x + ex * m; p.z = l.z + ez * m;
        });
      }
      // Hacia afuera: posiciones respecto del gato, en su propio eje (x a su izquierda, z adelante)
      const pies = patas.map((p) => { const x = p.x - pos.x, z = p.z - pos.z; return { x: x * c - z * s, y: p.y, z: x * s + z * c }; });
      const apoyo = pies.reduce((r, p, i) => {
        r.x += (p.x - ancho(i)) / 4; r.z += (p.z - (i < 2 ? reposo.del : reposo.tra)) / 4; return r;
      }, { x: 0, z: 0 });
      return { pies, apoyo, fase: fase * 2 * Math.PI, corre, galopa, corriendo, v, enAire: patas.map((p) => !!p.vuelo), mundo: patas };
    },
  };
}
