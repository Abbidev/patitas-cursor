// Arma src/icono.ico desde los SVG de empaquetado. Uso: npx electron tools/icono.js
// Hasta 32 px va la version simplificada: la completa se empasta.
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path');
const MEDIDAS = [16, 20, 24, 32, 40, 48, 64, 128, 256], raiz = path.join(__dirname, '..');
app.whenReady().then(async () => {
  const v = new BrowserWindow({ show: false });
  await v.loadURL('about:blank');
  const fotos = [];
  for (const n of MEDIDAS) {
    const svg = fs.readFileSync(path.join(raiz, 'empaquetado', n <= 32 ? 'icono-chico.svg' : 'icono.svg'), 'base64');
    const url = await v.webContents.executeJavaScript(`new Promise((listo) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = c.height = ${n}; c.getContext('2d').drawImage(i, 0, 0, ${n}, ${n}); listo(c.toDataURL()); }; i.src = 'data:image/svg+xml;base64,${svg}'; })`);
    fotos.push(Buffer.from(url.split(',')[1], 'base64'));
  }
  const indice = Buffer.alloc(6 + 16 * fotos.length); let donde = indice.length;
  indice.writeUInt16LE(1, 2); indice.writeUInt16LE(fotos.length, 4);
  fotos.forEach((f, i) => {
    const e = 6 + 16 * i; indice[e] = indice[e + 1] = MEDIDAS[i] % 256;
    indice.writeUInt16LE(1, e + 4); indice.writeUInt16LE(32, e + 6); indice.writeUInt32LE(f.length, e + 8); indice.writeUInt32LE(donde, e + 12); donde += f.length;
  });
  fs.writeFileSync(path.join(raiz, 'src', 'icono.ico'), Buffer.concat([indice, ...fotos]));
  app.quit();
});
