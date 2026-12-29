// Ruiditos sintetizados: no hay archivos de audio.
export const VOLUMEN = { no: 0, bajo: 0.3, medio: 0.8 };

function tono(ctx, sal, { tipo = 'sine', de, a, dur, vol, cuando = 0, vibrato = 0 }) {
  const t = ctx.currentTime + cuando, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = tipo;
  o.frequency.setValueAtTime(de, t); o.frequency.exponentialRampToValueAtTime(a, t + dur);
  if (vibrato) {
    const l = ctx.createOscillator(), lg = ctx.createGain();
    l.frequency.value = 7; lg.gain.value = vibrato;
    l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.1));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(sal); o.start(t); o.stop(t + dur);
}
function ruido(ctx, sal, { frec, dur, vol, cuando = 0, q = 1 }) {
  const t = ctx.currentTime + cuando, n = Math.ceil(ctx.sampleRate * dur), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = frec; f.Q.value = q; g.gain.value = vol;
  s.connect(f).connect(g).connect(sal); s.start(t);
}
export const EFECTOS = {
  golpe(c, s) { const v = 0.9 + Math.random() * 0.25; tono(c, s, { de: 230 * v, a: 85, dur: 0.09, vol: 0.4 }); ruido(c, s, { frec: 900 * v, dur: 0.04, vol: 0.35 }); },
  golpeDoble(c, s) { tono(c, s, { de: 170, a: 50, dur: 0.17, vol: 0.6 }); ruido(c, s, { frec: 500, dur: 0.08, vol: 0.5 }); },
  rodar(c, s) { for (let i = 0; i < 4; i++) ruido(c, s, { frec: 420 + i * 60, dur: 0.12, vol: 0.3 - i * 0.05, cuando: i * 0.09 }); },
  mareo(c, s) { tono(c, s, { tipo: 'triangle', de: 760, a: 230, dur: 1.2, vol: 0.2, vibrato: 45 }); },
  tecla(c, s) { const v = 0.85 + Math.random() * 0.3; ruido(c, s, { frec: 2300 * v, dur: 0.018, vol: 0.16, q: 1.5 }); tono(c, s, { de: 520 * v, a: 300, dur: 0.025, vol: 0.05 }); },
  puf(c, s) { ruido(c, s, { frec: 520, dur: 0.22, vol: 0.55, q: 0.6 }); tono(c, s, { de: 180, a: 520, dur: 0.13, vol: 0.28 }); tono(c, s, { tipo: 'triangle', de: 620, a: 980, dur: 0.10, vol: 0.10, cuando: 0.12 }); },
  cortina(c, s) { for (let i = 0; i < 7; i++) ruido(c, s, { frec: 1500 + i * 190, dur: 0.07, vol: 0.12, q: 1.2, cuando: i * 0.045 }); },
  brillo(c, s) { [1320, 1760, 2090, 2640].forEach((f, i) => tono(c, s, { de: f, a: f * 1.01, dur: 0.28, vol: 0.09, cuando: i * 0.07 })); },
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
