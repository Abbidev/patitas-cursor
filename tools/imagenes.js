// electron tools/imagenes.js: graba la app real (src/index.html) con un mouse simulado y deja las imagenes del README en docs/
// Necesita Python con Pillow para armar los GIF. No toca el cursor ni lee el mouse de verdad.
const { app, BrowserWindow } = require('electron');
const { execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const docs = path.join(__dirname, '..', 'docs'), PASO = 20, CUADRO = 40; // ms
const V = 2 * Math.PI, tramo = (t, a, b) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
const quieto = (x, y) => () => ({ x, y });

// mouse(t) -> { x, y, izq, der, medio, rueda }, t en segundos. desde: lo anterior no se graba
const VIDEOS = {
  seguir: { tamano: 58, ancho: 720, alto: 340, desde: 6, hasta: 12, mouse: (t) => { const a = V * t / 6; return { x: 360 + 250 * Math.sin(a), y: 180 + 85 * Math.sin(2 * a) }; } },
  click: { ancho: 350, alto: 260, desde: 1, hasta: 4, mouse: (t) => ({ x: 195, y: 185, izq: t > 1.3 && t < 1.4, der: t > 2.2 && t < 2.3, medio: t > 3.1 && t < 3.2 }), entrada: [150, 60] },
  rueda: { ancho: 350, alto: 260, desde: 1, hasta: 3.4, mouse: (t) => ({ x: 195, y: 185, rueda: Math.abs(t - 1.3) < 0.005 || Math.abs(t - 1.5) < 0.005 ? 1 : 0 }), entrada: [150, 60] },
  teclado: { ancho: 350, alto: 260, desde: 1, hasta: 4.6, mouse: (t) => ({ x: 195, y: 185, tecla: t > 1.2 && t < 3 && Math.round(t * 50) % 6 === 0 }), entrada: [150, 60] },
};
const FOTOS = {
  sentado: { hasta: 2.6, mouse: quieto(140, 150) },
  dormido: { hasta: 11.6, mouse: quieto(140, 150) },
  mareado: { hasta: 3.9, mouse: (t) => (t < 3.2 ? { x: 130 + 70 * Math.cos(t * 20), y: 100 + 54 * Math.sin(t * 20) } : { x: 118 + 22 * tramo(t, 3.2, 3.5), y: 70 + 80 * tramo(t, 3.2, 3.5) }) },
  arrastrando: { hasta: 1.5, mouse: (t) => ({ x: 60 + 95 * tramo(t, 0.5, 1.6), y: 90 + 65 * tramo(t, 0.5, 1.6), izq: t > 0.45 }) },
};

async function abrir(ancho, alto, cfg = {}) {
  const w = new BrowserWindow({ show: false, width: ancho, height: alto, useContentSize: true, frame: false, webPreferences: { offscreen: true, contextIsolation: false, sandbox: false, preload: path.join(__dirname, 'imagenes-preload.js') } });
  w.webContents.on('console-message', (e) => { if (e.level === 'error') console.error(e.message.slice(0, 800)); });
  await w.loadFile(path.join(__dirname, '..', 'src', 'index.html'));
  await w.webContents.executeJavaScript(`preparar(${JSON.stringify({ version: 2, diseno: 'H', color: 'naranja', tamano: 76, puntero: 'redondo', tamanoPuntero: 0.75, borde: true, escribir: true, sonido: 'no', textos: true, pausado: false, pantalla: { x: 0, y: 0, escala: 1, ancho, alto }, ...cfg })})`);
  return w;
}
const avanzar = (w, ms, m) => w.webContents.executeJavaScript(`avanzar(${ms}, ${JSON.stringify(m)})`);
const foto = async (w) => { await w.webContents.executeJavaScript('pintado()'); return (await w.webContents.capturePage()).toPNG(); };

app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  fs.mkdirSync(docs, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gatito-img-'));
  for (const [nombre, v] of Object.entries(VIDEOS)) {
    const w = await abrir(v.ancho, v.alto, { tamano: v.tamano ?? 76 }), dir = path.join(tmp, nombre); fs.mkdirSync(dir);
    let n = 0;
    for (let ms = 0; ms < v.hasta * 1000; ms += PASO) {
      let m = v.mouse(ms / 1000);
      if (v.entrada && ms < 500) { const u = tramo(ms, 0, 500); m = { x: v.entrada[0] + (m.x - v.entrada[0]) * u, y: v.entrada[1] + (m.y - v.entrada[1]) * u }; }
      await avanzar(w, ms + PASO, m);
      if (ms >= v.desde * 1000 && ms % CUADRO === 0) fs.writeFileSync(path.join(dir, `${String(n++).padStart(4, '0')}.png`), await foto(w));
    }
    w.destroy();
  }
  for (const [nombre, f] of Object.entries(FOTOS)) {
    const w = await abrir(260, 220);
    for (let ms = 0; ms < f.hasta * 1000; ms += PASO) {
      let m = f.mouse(ms / 1000);
      if (nombre !== 'mareado' && nombre !== 'arrastrando' && ms < 500) m = { x: m.x - 35 * (1 - ms / 500), y: m.y - 100 * (1 - ms / 500) };
      await avanzar(w, ms + PASO, m);
    }
    fs.writeFileSync(path.join(docs, `${nombre}.png`), await foto(w)); w.destroy();
  }
  // Cada gato de la lamina es la app con otra configuracion
  for (const [archivo, diseno] of [['gatito', 'H'], ['low-poly', 'D']]) for (const [i, color] of ['naranja', 'gris', 'negro', 'atigrado', 'blanco'].entries()) {
    const w = await abrir(180, 200, { diseno, color, puntero: 'no', tamano: 62 });
    for (let ms = 0; ms < 900; ms += PASO) await avanzar(w, ms + PASO, { x: 75 + 30 * tramo(ms, 0, 500), y: 60 + 88 * tramo(ms, 0, 500) });
    fs.writeFileSync(path.join(tmp, `${archivo}-${i}.png`), await foto(w)); w.destroy();
  }
  execFileSync('python', [path.join(__dirname, 'imagenes.py'), tmp, docs, String(CUADRO)], { stdio: 'inherit' });
  fs.rmSync(tmp, { recursive: true });
  app.quit();
}).catch((e) => { console.error(e); app.exit(1); });
