const { app, BrowserWindow, Tray, Menu, nativeImage, screen, ipcMain, globalShortcut, powerMonitor, nativeTheme } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const cursor = require('./cursor-sistema');
const escucharRueda = require('./rueda');
const juego = require('./juego');

const ATAJO = 'Control+Alt+G';
const COLORES = { naranja: 'Naranja', gris: 'Gris', negro: 'Negro', atigrado: 'Atigrado', blanco: 'Blanco' };
const COLORES_PERRO = { rojo: ['Rojo', '#e5924c'], negro: ['Negro fuego', '#4b454b'], sesamo: ['Sésamo', '#b98a60'], crema: ['Crema', '#f8e6ca'] };
const COLORES_HUESO = { hueso: ['Hueso', '#eee2cb'], menta: ['Menta', '#b4e4cb'], lila: ['Lila', '#cdb8f0'], rosa: ['Rosa', '#f4bccb'] };
const COLORES_PIBBLE = { gris: ['Gris azulado', '#a4a6b1'], crema: ['Crema', '#ecdccc'], blanco: ['Blanco rosado', '#fbe9e4'], marron: ['Marrón', '#a8765a'], negro: ['Negro', '#56525c'] };
const COLORES_COBAYO = { canela: ['Canela', '#dcb17c'], rojizo: ['Rojizo', '#c0703a'], negro: ['Negro', '#55505a'], gris: ['Gris', '#a3a3ac'], choco: ['Chocolate', '#80573f'] };
const DISENOS = { H: 'Gatito', S: 'Shiba', E: 'Esqueleto', P: 'Pibble', C: 'Cobayo', D: 'Low-poly' };
const COLOR_DE = { H: 'color', S: 'colorPerro', E: 'colorHueso', P: 'colorPibble', C: 'colorCobayo', D: 'color' }; // cada especie recuerda su color
const PUNTEROS = { redondo: 'Redondo', flecha: 'Flecha', no: 'Ninguno' };
const COLORES_PUNTERO = { rosa: ['Rosa', '#ff5c8a'], rojo: ['Rojo', '#e5383b'], naranja: ['Naranja', '#f5852a'], amarillo: ['Amarillo', '#f2b705'], verde: ['Verde', '#3fa563'], celeste: ['Celeste', '#3fa7e0'], violeta: ['Violeta', '#8a5bd6'], negro: ['Negro', '#1d1a1c'] };
const TECLADOS = { rosa: 'Rosa', rojo: 'Rojo', amarillo: 'Amarillo', verde: 'Verde', celeste: 'Celeste', gris: 'Gris', negro: 'Negro', rgb: 'RGB' };
const TEMAS = { sistema: 'Sistema', claro: 'Claro', oscuro: 'Oscuro' };
const RANGOS = { tamano: [18, 60, 34, 1], tamanoPuntero: [0.4, 2, 1, 0.05], borde: [0, 2.5, 1, 0.1], volumen: [0, 1, 0.5, 0.05] }; // minimo, maximo, normal y paso
const CATALOGO = { cabeza: ['chef', 'dormir', 'tiburon'], cara: ['anteojos', 'lentes3d'], mono: ['mono', 'mono-rojo', 'mono-amarillo', 'mono-celeste', 'mono-lila', 'mono-negro'], espalda: ['mochila', 'alitas'] }; // uno por lugar

let config = { version: 2, diseno: 'H', color: 'naranja', colorPerro: 'rojo', colorHueso: 'hueso', colorPibble: 'gris', colorCobayo: 'canela', tamano: 34, puntero: 'redondo', colorPuntero: 'rosa', tamanoPuntero: 0.75, cosmeticos: {}, borde: 1, escribir: true, teclado: 'rosa', volumen: 0.5, sonidoClick: true, sonidoScroll: true, sonidoTeclas: true, sonidoOtros: true, textos: true, esconder: true, tema: 'sistema' };
let ventanas = [], oculta, listas = new Set(), pausado = false, enJuego = false, punteroReal = false, escuchar = () => true, tray, guardian, panel, vestidor, capturado = false, menuCorto;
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
    if (guardada.punto === false && !guardada.puntero) config.puntero = 'no'; // antes era solo mostrar u ocultar el punto
    if (guardada.sonido && guardada.volumen === undefined) config.volumen = { no: 0, medio: 0.7 }[guardada.sonido] ?? 0.5; // antes eran tres niveles
    delete config.sonido; delete config.punto; if (!PUNTEROS[config.puntero]) config.puntero = 'redondo'; if (!COLORES_PUNTERO[config.colorPuntero]) config.colorPuntero = 'rosa';
    if (typeof config.borde === 'boolean') config.borde = config.borde ? 1 : 0; // antes era solo ponerlo o sacarlo
    for (const k in RANGOS) if (!enRango(k, config[k])) config[k] = RANGOS[k][2];
    config.cosmeticos = limpiar(config.cosmeticos); if (!TEMAS[config.tema]) config.tema = 'sistema'; if (!TECLADOS[config.teclado]) config.teclado = 'rosa'; if (!COLORES_PERRO[config.colorPerro]) config.colorPerro = 'rojo'; if (!COLORES_HUESO[config.colorHueso]) config.colorHueso = 'hueso'; if (!COLORES_PIBBLE[config.colorPibble]) config.colorPibble = 'gris'; if (!COLORES_COBAYO[config.colorCobayo]) config.colorCobayo = 'canela';
    config.version = 2;
  } catch {}
  ponerTema();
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
  tray.on('click', alternarPanel);
  tray.on('right-click', () => tray.popUpContextMenu(menuCorto));
  ipcMain.on('cambiar', (_e, clave, valor) => {
    if (LLAVES.includes(clave) ? typeof valor === 'boolean' : RANGOS[clave] ? enRango(clave, valor) : OPCIONES[clave]?.some(([v]) => v === valor)) cambiar(clave, valor);
  });
  ipcMain.on('abrir-vestidor', abrirVestidor);
  ipcMain.on('vestir', (_e, c) => cambiar('cosmeticos', limpiar(c)));
  ipcMain.on('atrapar', () => { capturado = true; ventanas.forEach(enviar); });
  ipcMain.on('soltar', (_e, x, y) => {
    const b = vestidor.getBounds(), p = screen.dipToScreenPoint({ x: Math.round(b.x + Number(x)), y: Math.round(b.y + Number(y)) });
    for (const v of ventanas) if (!v.isDestroyed()) v.webContents.send('aparecer', p.x, p.y);
    liberar();
  });
  ipcMain.on('cerrar-vestidor', cerrarVestidor);
  ipcMain.on('pintado', (e) => BrowserWindow.fromWebContents(e.sender)?.alPintar?.());
  ipcMain.on('pausar', alternarPausa); ipcMain.on('cerrar-panel', () => panel?.hide()); ipcMain.on('salir', () => app.quit());
  menu(); setTimeout(prepararVentanas, 1500);
  globalShortcut.register(ATAJO, alternarPausa);
  crearVentanas();
  oculta = new BrowserWindow({ show: false, width: 1, height: 1 }); // solo recibe los avisos de la rueda
  const avisar = (...m) => { if (!quieto()) for (const v of ventanas) if (!v.isDestroyed()) v.webContents.send(...m); };
  escuchar = escucharRueda(oculta, (n) => avisar('rueda', n), (espacio) => avisar('tecla', espacio));
  if (!escuchar(true, config.escribir)) console.error('No se pudo escuchar la rueda del mouse');

  let espera;
  const rehacer = () => { clearTimeout(espera); espera = setTimeout(crearVentanas, 400); };
  for (const ev of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(ev, rehacer);
  powerMonitor.on('resume', actualizarCursor);
  // La barra de tareas tambien es "siempre visible" y puede quedar arriba
  setInterval(() => { if (!quieto()) for (const v of ventanas) if (!v.isDestroyed()) v.moveTop(); }, 1000);

  // El puntero lo dibuja la app, debajo del gato. Donde no llega, se muestra el de Windows
  juego.vigilar((si) => { punteroReal = si; actualizarCursor(); ventanas.forEach(enviar); }, () => !pausado, juego.fueraDeAlcance, 60);
  juego.vigilar((si) => { enJuego = si; mostrar(); }, () => config.esconder && !pausado);

  if (process.env.GATITO_PRUEBA && !app.isPackaged) require('../tools/prueba')({ ventanas, listas, guardian, juego, abrirPanel, elPanel: () => panel, abrirVestidor, elVestidor: () => vestidor }); // no va en el instalador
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

const tinte = () => COLORES_PUNTERO[config.colorPuntero][1];
const deMascota = () => ({ ...config, color: config[COLOR_DE[config.diseno]] });
const enviar = (v) => { if (!v.isDestroyed()) v.webContents.send('config', { ...deMascota(), tinte: tinte(), pausado: quieto(), punteroReal, capturado, pantalla: v.pantalla }); };

// Solo se reemplaza el cursor si el gato ya se esta dibujando.
function actualizarCursor() {
  const mostrarGato = !pausado && guardian && ventanas.length > 0 && listas.size >= ventanas.length;
  if (mostrarGato) cursor.ocultar(punteroReal ? config.puntero : 'no', config.tamanoPuntero, tinte()); else cursor.restaurar();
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
  escuchar(!quieto(), !quieto() && config.escribir);
  if (quieto()) cerrarVestidor();
}

function cambiar(clave, valor) {
  config[clave] = valor;
  fs.writeFileSync(rutaConfig(), JSON.stringify(config));
  ventanas.forEach(enviar);
  if (clave === 'puntero' || (['tamanoPuntero', 'colorPuntero'].includes(clave) && punteroReal)) actualizarCursor();
  if (clave === 'tema') ponerTema();
  if (clave === 'escribir') escuchar(!quieto(), !quieto() && valor);
  menu();
}

// Las ventanas siguen el tema con prefers-color-scheme (estilo.css): con 'system' cambian solas cuando cambia Windows
function ponerTema() { nativeTheme.themeSource = { sistema: 'system', claro: 'light', oscuro: 'dark' }[config.tema]; }

// Click en el icono: panel de opciones. Click derecho: lo minimo, por si el panel no se puede usar.
function menu() {
  menuCorto = Menu.buildFromTemplate([
    { label: 'Opciones', click: abrirPanel },
    { label: 'Vestidor', click: abrirVestidor, enabled: !pausado },
    { label: pausado ? 'Reanudar' : 'Pausar', accelerator: ATAJO, click: alternarPausa },
    { type: 'separator' },
    { label: 'Salir', click: () => app.quit() },
  ]);
  if (panel && !panel.isDestroyed()) enviarPanel();
  if (vestidor && !vestidor.isDestroyed()) enviarVestidor();
}

const lista = (mapa, conv = (x) => x) => Object.entries(mapa).map(([k, nombre]) => [conv(k), nombre]);
const OPCIONES = { diseno: lista(DISENOS), color: lista(COLORES), colorPerro: Object.entries(COLORES_PERRO).map(([k, v]) => [k, ...v]), colorHueso: Object.entries(COLORES_HUESO).map(([k, v]) => [k, ...v]), colorPibble: Object.entries(COLORES_PIBBLE).map(([k, v]) => [k, ...v]), colorCobayo: Object.entries(COLORES_COBAYO).map(([k, v]) => [k, ...v]), puntero: lista(PUNTEROS), colorPuntero: Object.entries(COLORES_PUNTERO).map(([k, v]) => [k, ...v]), tema: lista(TEMAS), teclado: lista(TECLADOS) };
const LLAVES = ['textos', 'escribir', 'sonidoClick', 'sonidoScroll', 'sonidoTeclas', 'sonidoOtros', 'esconder'];
const enviarPanel = () => panel.webContents.send('panel', { ...config, pausado }, OPCIONES, RANGOS, COLOR_DE);
const enRango = (k, v) => typeof v === 'number' && v >= RANGOS[k][0] && v <= RANGOS[k][1];
const limpiar = (c) => Object.fromEntries(Object.entries(c ?? {}).filter(([k, v]) => Object.hasOwn(CATALOGO, k) && CATALOGO[k].includes(v))); // respeta el orden: la animacion la da lo ultimo que se puso

const ANCHO_PANEL = 400, ALTO_PANEL = 470;
function crearPanel() {
  panel = new BrowserWindow({
    width: ANCHO_PANEL, height: ALTO_PANEL, show: false, frame: false, transparent: true, resizable: false, maximizable: false, fullscreenable: false,
    skipTaskbar: true, alwaysOnTop: true, title: 'Opciones de Patitas Cursor', icon: icono(),
    webPreferences: { preload: path.join(__dirname, 'panel-preload.js') },
  });
  panel.on('blur', () => { panel.hide(); panel.cerradoEn = Date.now(); });
  panel.webContents.on('console-message', (e) => { if (e.level === 'error') console.error('[panel]', e.message); });
  panel.webContents.on('did-finish-load', enviarPanel);
  return panel.cargada = panel.loadFile(path.join(__dirname, 'panel.html'));
}

// Las ventanas se muestran recien cuando ya dibujaron todo: aparecen invisibles, avisan con 'pintado' y ahi se ven
async function mostrarEntera(v, aviso) {
  const turno = v.turno = (v.turno ?? 0) + 1, pinto = new Promise((r) => { v.alPintar = r; setTimeout(r, 3000); }); // por si nunca avisa
  v.setOpacity(0); v.show(); v.focus(); v.webContents.send(aviso);
  await pinto; if (!v.isDestroyed() && v.turno === turno) v.setOpacity(1);
}
// La primera vez tardan en cargar: se preparan escondidas un rato despues de arrancar
async function prepararVentanas() {
  try { if (!panel || panel.isDestroyed()) await crearPanel(); if (!vestidor || vestidor.isDestroyed()) { await crearVestidor(); enviarVestidor(); } } catch {} // si se cierra mientras cargan, no importa
}

async function abrirPanel() {
  if (!panel || panel.isDestroyed()) crearPanel();
  await panel.cargada;
  const b = tray.getBounds(), a = screen.getDisplayNearestPoint(b).workArea, alto = Math.min(ALTO_PANEL, a.height - 16), ancho = ANCHO_PANEL;
  const entre = (v, min, max) => Math.round(Math.max(min, Math.min(max, v)));
  panel.setBounds({ width: ancho, height: alto, x: entre(b.x + b.width / 2 - ancho / 2, a.x + 8, a.x + a.width - ancho - 8), y: entre(b.y - alto - 8, a.y + 8, a.y + a.height - alto - 8) });
  enviarPanel(); await mostrarEntera(panel, 'mostrar');
}
// Al tocar el icono con el panel abierto, Windows primero le saca el foco y lo esconde: ese click no lo vuelve a abrir
const alternarPanel = () => { if (panel?.isVisible()) panel.hide(); else if (Date.now() - (panel?.cerradoEn ?? 0) > 300) abrirPanel(); };

// ---- Vestidor: mientras la mascota esta adentro, las otras ventanas dibujan solo el puntero
const enviarVestidor = () => vestidor.webContents.send('vestidor', deMascota(), CATALOGO);
const ANCHO_VESTIDOR = 625, ALTO_VESTIDOR = 375;
async function crearVestidor() {
  vestidor = new BrowserWindow({
    width: ANCHO_VESTIDOR, height: ALTO_VESTIDOR, show: false, frame: false, transparent: true, resizable: false, maximizable: false, fullscreenable: false, hasShadow: false,
    skipTaskbar: true, alwaysOnTop: true, title: 'Vestidor', icon: icono(),
    webPreferences: { preload: path.join(__dirname, 'vestidor-preload.js'), autoplayPolicy: 'no-user-gesture-required' },
  });
  const v = vestidor;
  // Con el nivel comun, Windows lo deja detras de otras ventanas al volver con Alt+Tab, con la mascota adentro
  v.setAlwaysOnTop(true, 'screen-saver');
  v.on('minimize', () => { v.restore(); v.hide(); }); // "mostrar escritorio": se cierra y la mascota vuelve
  v.webContents.on('console-message', (e) => { if (e.level === 'error') console.error('[vestidor]', e.message); });
  for (const ev of ['closed', 'hide']) v.on(ev, liberar);
  v.webContents.on('render-process-gone', () => v.destroy());
  return v.cargada = v.loadFile(path.join(__dirname, 'vestidor.html'));
}
function liberar() { if (capturado) { capturado = false; ventanas.forEach(enviar); } } // pase lo que pase, la mascota vuelve
async function abrirVestidor() {
  if (quieto()) return;
  if (!vestidor || vestidor.isDestroyed()) crearVestidor();
  await vestidor.cargada; if (quieto()) return;
  panel?.hide(); if (vestidor.isVisible()) return vestidor.focus();
  const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  vestidor.setBounds({ width: ANCHO_VESTIDOR, height: ALTO_VESTIDOR, x: a.x + a.width - ANCHO_VESTIDOR - 4, y: a.y + a.height - ALTO_VESTIDOR - 4 }); // en la esquina, cerca del reloj
  enviarVestidor(); await mostrarEntera(vestidor, 'abrir');
}
function cerrarVestidor() { if (vestidor && !vestidor.isDestroyed() && vestidor.isVisible()) vestidor.hide(); }

const icono = () => nativeImage.createFromPath(path.join(__dirname, 'icono.png')).resize({ width: 32, height: 32, quality: 'best' });

app.on('window-all-closed', () => {});
app.on('will-quit', () => { globalShortcut.unregisterAll(); cursor.restaurar(); });
