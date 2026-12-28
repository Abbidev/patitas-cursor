// electron tools/tira.js <salida.png> [diseno]
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, webPreferences: { offscreen: true } }), [salida, d = 'G'] = process.argv.slice(-2)[0].endsWith('.png') ? process.argv.slice(-2) : process.argv.slice(-1);
  w.webContents.on('console-message', (e) => { if (e.level !== 'info') console.error(e.message.slice(0, 1500)); });
  await w.loadFile(path.join(__dirname, 'tira.html'));
  for (let i = 0; i < 50 && w.getTitle() !== 'ok'; i++) await new Promise((r) => setTimeout(r, 200));
  fs.writeFileSync(salida, Buffer.from((await w.webContents.executeJavaScript(`${process.argv.includes('--colores') ? 'colores' : process.argv.includes('--lupa') ? 'lupa' : 'tira'}('${d}')`)).split(',')[1], 'base64'));
  if (process.argv.includes('--anim')) { // electron tools/tira.js --anim <salida.png>
    const dir = path.join(__dirname, '..', 'galeria', 'click-scroll'); fs.mkdirSync(dir, { recursive: true });
    for (let i = 0; i < 100; i++) fs.writeFileSync(path.join(dir, `${String(i).padStart(3, '0')}.png`), Buffer.from((await w.webContents.executeJavaScript(`cuadro(${i / 25})`)).split(',')[1], 'base64'));
  }
  app.quit();
}).catch((e) => { console.error(e); app.exit(1); });
