// electron tools/caminata.js: cuadros de la caminata simulada en galeria/caminata/
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
app.whenReady().then(async () => {
  const dir = path.join(__dirname, '..', 'galeria', 'caminata');
  fs.mkdirSync(dir, { recursive: true });
  const w = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  w.webContents.on('console-message', (e) => { if (e.level !== 'info') console.error(e.message.slice(0, 1500)); });
  await w.loadFile(path.join(__dirname, 'caminata.html'));
  for (let i = 0; i < 50 && w.getTitle() !== 'ok'; i++) await new Promise((r) => setTimeout(r, 200));
  for (let i = 0; i < 152; i++) fs.writeFileSync(path.join(dir, `${String(i).padStart(3, '0')}.png`), Buffer.from((await w.webContents.executeJavaScript('avanzar(3)')).split(',')[1], 'base64'));
  console.log('listo'); app.quit();
}).catch((e) => { console.error(e); app.exit(1); });
