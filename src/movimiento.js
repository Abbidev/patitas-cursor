// Logica de movimiento, sin dibujo. Unidades del modelo sobre el piso (x, z).
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const diferencia = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// Distancia del cuerpo al puntero: un poco mas de lo que llega la patita, para que se vea donde se hace click. De espaldas queda mas lejos, para que la cabeza no lo tape.
export const separacion = (rumbo, base = 0.75) => base + 1.15 * Math.max(0, -Math.cos(rumbo)) ** 2;

export function crearMovimiento() {
  let pos = null, rumbo = -0.6, meta = -0.6, sentido = 1;
  const dir = { x: 0, z: 0 };
  let previo = null;
  let base;
  return {
    reiniciar() { pos = previo = null; dir.x = dir.z = 0; },
    situar(x, z) { pos = { x, z }; }, // arranca desde un lugar y va caminando al mouse
    paso(gx, gz, dt, distancia) {
      base = distancia;
      if (!pos) {
        const s = separacion(rumbo, base);
        pos = { x: gx - Math.sin(rumbo) * s, z: gz - Math.cos(rumbo) * s };
        previo = { x: gx, z: gz }; meta = rumbo;
      }
      previo ??= { x: gx, z: gz };
      // Direccion del mouse promediada por distancia: un temblor no hace girar al gato
      const mx = gx - previo.x, mz = gz - previo.z, m = Math.hypot(mx, mz);
      previo = { x: gx, z: gz };
      const olvido = Math.exp(-m);
      dir.x = dir.x * olvido + mx; dir.z = dir.z * olvido + mz;
      if (m > 0 && Math.hypot(dir.x, dir.z) > 0.25) meta = Math.atan2(dir.x, dir.z);

      // Gira sobre su propio cuerpo, con velocidad maxima
      const falta = diferencia(meta, rumbo);
      if (Math.abs(falta) < 2.6) sentido = Math.sign(falta) || sentido; // en media vuelta no duda de lado
      const resto = Math.abs(falta) < 2.6 ? Math.abs(falta) : (Math.sign(falta) === sentido ? Math.abs(falta) : 2 * Math.PI - Math.abs(falta));
      const giro = sentido * Math.min(resto * (1 - Math.exp(-13 * dt)), 11 * dt);
      rumbo += giro;

      // Avanza rapido hacia adelante; para atras solo retrocede despacio
      const s = separacion(meta, base), fx = Math.sin(meta), fz = Math.cos(meta);
      const ex = gx - fx * s - pos.x, ez = gz - fz * s - pos.z;
      const frente = ex * fx + ez * fz, costado = ex * fz - ez * fx;
      const k = (v) => 1 - Math.exp(-v * dt);
      const atras = m / dt > 1 ? 1.5 : 5;
      const af = frente > 0 ? Math.max(frente * k(16), frente - 0.9) : frente * k(atras);
      const ac = Math.abs(costado) > 1 ? costado - Math.sign(costado) * Math.max(1, Math.abs(costado) * (1 - k(11))) : costado * k(11);
      const ax = fx * af + fz * ac, az = fz * af - fx * ac;
      pos.x += ax; pos.z += az;
      return { pos, rumbo, camino: Math.hypot(ax, az), giro: Math.abs(giro), falta: limitar(sentido * resto, -Math.PI, Math.PI) };
    },
  };
}

// Suma cuanto dobla la trayectoria: los circulos acumulan, el zigzag no.
const VUELTAS_MAREO = 5.4; // en la practica son 7 u 8, porque se va olvidando de a poco
export function crearMareo() {
  let base = null, angulo = null, suma = 0;
  return function (x, y, dt) {
    suma *= Math.exp(-dt / 6);
    if (!base) { base = { x, y }; return false; }
    const dx = x - base.x, dy = y - base.y;
    if (Math.hypot(dx, dy) < 6) return false;
    base = { x, y };
    const a = Math.atan2(dy, dx);
    if (angulo !== null) {
      const d = diferencia(a, angulo);
      suma = Math.abs(d) < 1.9 ? suma + d : suma * 0.4;
    }
    angulo = a;
    if (Math.abs(suma) < VUELTAS_MAREO * 2 * Math.PI) return false;
    suma = 0;
    return true;
  };
}

// Bolita: cada scroll la hace rodar y siempre termina en una vuelta completa.
export function crearBolita() {
  const V = 2 * Math.PI;
  let angulo = 0, meta = 0, activa = false, sentido = 1;
  return {
    girar(n) {
      const s = n < 0 ? 1 : -1; // hacia abajo rueda para adelante
      if (!activa || s !== sentido) {
        activa = true; sentido = s;
        meta = s > 0 ? (Math.floor(angulo / V + 0.3) + 1) * V : (Math.ceil(angulo / V - 0.3) - 1) * V;
      } else if (Math.abs(meta - angulo) < V / 2) meta += s * V;
    },
    cortar() { angulo = meta = 0; activa = false; },
    paso(dt) {
      if (activa) {
        const resto = Math.abs(meta - angulo);
        angulo += sentido * Math.min(resto, Math.min(14, resto * 7 + 3) * dt);
        if (Math.abs(meta - angulo) < 0.01) { angulo = meta = 0; activa = false; }
      }
      return { activa, angulo };
    },
  };
}
