// Ruiditos sintetizados: no hay archivos de audio.
export const VOLUMEN = { no: 0, bajo: 0.3, medio: 0.8 };

function tono(ctx, sal, { tipo = 'sine', de, a, dur, vol, cuando = 0, vibrato = 0, ataque = Math.min(0.02, dur * 0.1) }) {
  const t = ctx.currentTime + cuando, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = tipo;
  o.frequency.setValueAtTime(de, t); o.frequency.exponentialRampToValueAtTime(a, t + dur);
  if (vibrato) {
    const l = ctx.createOscillator(), lg = ctx.createGain();
    l.frequency.value = 7; lg.gain.value = vibrato;
    l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + ataque);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(sal); o.start(t); o.stop(t + dur);
}
function ruido(ctx, sal, { frec, dur, vol, cuando = 0, q = 1, filtro = 'bandpass', forma = (x) => (1 - x) ** 2 }) {
  const t = ctx.currentTime + cuando, n = Math.ceil(ctx.sampleRate * dur), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * forma(i / n);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = filtro; f.frequency.value = frec; f.Q.value = q; g.gain.value = vol;
  s.connect(f).connect(g).connect(sal); s.start(t);
}
const ola = (x) => Math.sin(Math.PI * x) ** 2; // entra y sale de a poco
export const EFECTOS = {
  // Almohadita: una pata blanda
  golpe(c, s) { const v = 0.93 + Math.random() * 0.15; tono(c, s, { de: 190 * v, a: 110 * v, dur: 0.075, vol: 0.6, ataque: 0.006 }); ruido(c, s, { frec: 500, dur: 0.03, vol: 0.35, filtro: 'lowpass', q: 0.4 }); },
  golpeDoble(c, s) { tono(c, s, { de: 150, a: 70, dur: 0.14, vol: 0.75, ataque: 0.008 }); ruido(c, s, { frec: 380, dur: 0.06, vol: 0.5, filtro: 'lowpass', q: 0.4 }); },
  // Ovillo de lana que rueda sobre una alfombra
  rodar(c, s) { const v = 0.92 + Math.random() * 0.16; for (let i = 0; i < 3; i++) ruido(c, s, { frec: 260 * v, dur: 0.15, vol: 0.95 - i * 0.25, cuando: i * 0.1, filtro: 'lowpass', q: 0.4, forma: ola }); },
  mareo(c, s) { tono(c, s, { tipo: 'triangle', de: 760, a: 230, dur: 1.2, vol: 0.2, vibrato: 45 }); },
  tecla(c, s) { const v = 0.85 + Math.random() * 0.3; ruido(c, s, { frec: 2300 * v, dur: 0.018, vol: 0.16, q: 1.5 }); tono(c, s, { de: 520 * v, a: 300, dur: 0.025, vol: 0.05 }); },
  puf(c, s) { ruido(c, s, { frec: 520, dur: 0.22, vol: 0.55, q: 0.6 }); tono(c, s, { de: 180, a: 520, dur: 0.13, vol: 0.28 }); tono(c, s, { tipo: 'triangle', de: 620, a: 980, dur: 0.10, vol: 0.10, cuando: 0.12 }); },
  cortina(c, s) { for (let i = 0; i < 7; i++) ruido(c, s, { frec: 1500 + i * 190, dur: 0.07, vol: 0.12, q: 1.2, cuando: i * 0.045 }); },
  dormir(c, s) { for (let i = 0; i < 30; i++) ruido(c, s, { frec: 130, dur: 0.045, vol: 0.5 * Math.sin((i + 1) / 31 * Math.PI), cuando: i * 0.045 }); },
  despertar(c, s) { tono(c, s, { tipo: 'triangle', de: 420, a: 760, dur: 0.16, vol: 0.16 }); },
};

export function crearSonidos() {
  let ctx, salida, apagar, volumen = 0;
  return {
    volumen(nivel) { volumen = VOLUMEN[nivel] ?? 0; },
    sonar(nombre) {
      if (!volumen) return;
      if (!ctx) { ctx = new AudioContext({ latencyHint: 'interactive' }); salida = ctx.createGain(); salida.connect(ctx.destination); }
      salida.gain.value = volumen;
      if (ctx.state !== 'running') ctx.resume();
      EFECTOS[nombre](ctx, salida);
      // Apagado cuando no se usa, para no gastar ni impedir que la compu se suspenda
      clearTimeout(apagar); apagar = setTimeout(() => ctx.suspend(), 5000);
    },
  };
}
