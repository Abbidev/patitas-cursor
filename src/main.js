const { app, BrowserWindow, Tray, Menu, nativeImage, screen, ipcMain, globalShortcut, powerMonitor } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const cursor = require('./cursor-sistema');
const escucharRueda = require('./rueda');
const juego = require('./juego');

const ATAJO = 'Control+Alt+G';
const COLORES = { naranja: 'Naranja', gris: 'Gris', negro: 'Negro', atigrado: 'Atigrado', blanco: 'Blanco' };
const DISENOS = { H: 'Gatito', D: 'Low-poly' };
const SONIDOS = { no: 'Sin sonido', bajo: 'Bajo', medio: 'Medio' };
const TAMANOS = { 24: 'Chico', 34: 'Mediano', 48: 'Grande' };

let config = { version: 2, diseno: 'H', color: 'naranja', tamano: 34, punto: true, sonido: 'bajo', textos: true, esconder: true };
let ventanas = [], oculta, listas = new Set(), pausado = false, enJuego = false, escuchar = () => true, tray, guardian;
const quieto = () => pausado || enJuego; // no se dibuja ni se lee el mouse
const rutaConfig = () => path.join(app.getPath('userData'), 'config.json');

app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(iniciar);

function iniciar() {
  try {
    const guardada = JSON.parse(fs.readFileSync(rutaConfig(), 'utf8'));
    Object.assign(config, guardada);
    if (!guardada.version || !DISENOS[config.diseno]) config.diseno = 'H'; // de una version anterior: pasa al gato actual
    config.version = 2;
  } catch {}
  guardian = spawn(process.execPath, [path.join(__dirname, 'guardian.js')], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: ['pipe', 'ignore', 'ignore'], detached: true, windowsHide: true,
  });
  // Sin guardian no se oculta el cursor
  guardian.on('error', () => { guardian = null; actualizarCursor(); });
  guardian.on('exit', () => { guardian = null; actualizarCursor(); });

  ipcMain.on('listo', (e) => { listas.add(e.sender.id); actualizarCursor(); });
  tray = new Tray(icono());
  tray.setToolTip('Patitas Cursor');
  tray.on('click', () => tray.popUpContextMenu());
  menu();
  globalShortcut.register(ATAJO, alternarPausa);
  crearVentanas();
  oculta = new BrowserWindow({ show: false, width: 1, height: 1 }); // solo recibe los avisos de la rueda
  escuchar = escucharRueda(oculta, (n) => {
    if (!quieto()) for (const v of ventanas) if (!v.isDestroyed()) v.webContents.send('rueda', n);
  });
  if (!escuchar(true)) console.error('No se pudo escuchar la rueda del mouse');

  let espera;
  const rehacer = () => { clearTimeout(espera); espera = setTimeout(crearVentanas, 400); };
  for (const ev of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(ev, rehacer);
  powerMonitor.on('resume', actualizarCursor);
  // La barra de tareas tambien es "siempre visible" y puede quedar arriba
  setInterval(() => { if (!quieto()) for (const v of ventanas) if (!v.isDestroyed()) v.moveTop(); }, 1000);

  juego.vigilar((si) => { enJuego = si; mostrar(); }, () => config.esconder && !pausado);

  if (process.env.GATITO_PRUEBA && !app.isPackaged) require('../tools/prueba')({ ventanas, listas, guardian, juego }); // no va en el instalador
}

// Una ventana transparente por monitor: cada uno puede tener otra escala.
function crearVentanas() {
  for (const v of ventanas) if (!v.isDestroyed()) v.destroy();
  listas.clear();
  actualizarCursor();
  ventanas = screen.getAllDisplays().map((d) => {
    const v = new BrowserWindow({
      ...d.bounds, show: false, transparent: true, frame: false, resizable: false, movable: false,
      focusable: false, skipTaskbar: true, hasShadow: false, alwaysOnTop: true, enableLargerThanScreen: true,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: false, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
    });
    v.setAlwaysOnTop(true, 'screen-saver');
    v.setIgnoreMouseEvents(true);
    v.setBounds(d.bounds);
    const origen = screen.dipToScreenPoint({ x: d.bounds.x, y: d.bounds.y });
    v.pantalla = { x: origen.x, y: origen.y, escala: d.scaleFactor, ancho: d.bounds.width, alto: d.bounds.height };
    v.webContents.on('did-finish-load', () => { enviar(v); if (!quieto()) v.showInactive(); });
    v.webContents.on('render-process-gone', () => { listas.clear(); actualizarCursor(); });
    v.webContents.on('console-message', (e) => { if (e.level === 'error') console.error('[ventana]', e.message); });
    v.loadFile(path.join(__dirname, 'index.html'));
    return v;
  });
}

const enviar = (v) => v.webContents.send('config', { ...config, pausado: quieto(), pantalla: v.pantalla });

// Solo se reemplaza el cursor si el gato ya se esta dibujando.
function actualizarCursor() {
  const mostrarGato = !pausado && guardian && ventanas.length > 0 && listas.size >= ventanas.length;
  if (mostrarGato) cursor.ocultar(config.punto); else cursor.restaurar();
}

function alternarPausa() {
  pausado = !pausado;
  mostrar();
  actualizarCursor();
  menu();
}

// En un juego se esconde el gato pero no se toca el cursor de Windows, que igual no se ve
function mostrar() {
  for (const v of ventanas) if (!v.isDestroyed()) { quieto() ? v.hide() : v.showInactive(); enviar(v); }
  escuchar(!quieto());
}

function cambiar(clave, valor) {
  config[clave] = valor;
  fs.writeFileSync(rutaConfig(), JSON.stringify(config));
  ventanas.forEach(enviar);
  if (clave === 'punto') actualizarCursor();
  menu();
}

function menu() {
  const opciones = (clave, mapa, conv = (x) => x) => Object.entries(mapa).map(([k, label]) => ({
    label, type: 'radio', checked: config[clave] === conv(k), click: () => cambiar(clave, conv(k)),
  }));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: pausado ? 'Reanudar' : 'Pausar', accelerator: ATAJO, click: alternarPausa },
    { type: 'separator' },
    { label: 'Diseño', submenu: opciones('diseno', DISENOS) },
    { label: 'Color', submenu: opciones('color', COLORES) },
    { label: 'Tamaño', submenu: opciones('tamano', TAMANOS, Number) },
    { label: 'Sonidos', submenu: opciones('sonido', SONIDOS) },
    { label: 'Rayitas al hacer click', type: 'checkbox', checked: config.textos, click: (i) => cambiar('textos', i.checked) },
    { label: 'Esconder en juegos', type: 'checkbox', checked: config.esconder, click: (i) => cambiar('esconder', i.checked) },
    { label: 'Mostrar punto guía', type: 'checkbox', checked: config.punto, click: (i) => cambiar('punto', i.checked) },
    { type: 'separator' },
    { label: 'Salir', click: () => app.quit() },
  ]));
}

const icono = () => nativeImage.createFromPath(path.join(__dirname, 'icono.png')).resize({ width: 32, height: 32, quality: 'best' });

app.on('window-all-closed', () => {});
app.on('will-quit', () => { globalShortcut.unregisterAll(); cursor.restaurar(); });
