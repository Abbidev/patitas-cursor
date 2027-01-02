const { app, BrowserWindow, screen, nativeTheme } = require('electron');
const fs = require('fs'), path = require('path');
// GATITO_PRUEBA=<carpeta>: arranca, guarda solo lo que dibuja la app (no la pantalla) y sale.
module.exports = function prueba({ ventanas, listas, guardian, juego, abrirPanel, elPanel, abrirVestidor, elVestidor }) {
  setTimeout(async () => {
    console.log('ventanas', ventanas.length, 'listas', listas.size, 'guardian', !!guardian, 'mouse', screen.getCursorScreenPoint());
    for (const [i, v] of ventanas.entries()) {
      const espera = (ms) => new Promise((r) => setTimeout(r, ms));
      const foto = async (n) => fs.writeFileSync(path.join(process.env.GATITO_PRUEBA, `${n}${i}.png`), (await v.webContents.capturePage()).toPNG());
      const js = (c) => v.webContents.executeJavaScript(c);
      for (const [n, dx, dy] of [['espalda', 0, -1], ['frente', 0, 1], ['costado', 1, 0]]) { // click mirando a cada lado
        for (let k = 0; k <= 30; k++) { await js(`window.simularMouse(${500 + dx * k * 5}, ${450 + dy * k * 5})`); await espera(16); }
        await espera(350); js("window.simular('izq')"); await espera(170);
        const r = await v.webContents.capturePage({ x: 400, y: 200, width: 350, height: 500 });
        fs.writeFileSync(path.join(process.env.GATITO_PRUEBA, `click-${n}${i}.png`), r.toPNG()); await espera(450);
      }
      v.webContents.executeJavaScript("window.simular('izq')");
      await espera(170); await foto('golpe'); await espera(600);
      // Rueda: 1/120 de paso, imperceptible para otras apps
      require('koffi').load('user32.dll').func('void __stdcall mouse_event(uint32_t f, uint32_t x, uint32_t y, int32_t d, uintptr_t e)')(0x800, 0, 0, -1, 0);
      await espera(200);
      const r = await v.webContents.executeJavaScript('window.diagnostico()');
      await foto('bola'); await espera(900);
      await foto('despues');
      console.log('despues', JSON.stringify(await v.webContents.executeJavaScript('window.diagnostico()')));
      console.log(JSON.stringify(v.pantalla), JSON.stringify(v.getBounds()), JSON.stringify(r));
    }
    // Panel de opciones: se abre, se dibuja y los cambios llegan al gato y al archivo
    { const espera = (ms) => new Promise((r) => setTimeout(r, ms)), p = () => elPanel(), js = (c) => p().webContents.executeJavaScript(c);
      const leer = () => JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'config.json'), 'utf8'));
      await abrirPanel(); await espera(900);
      fs.writeFileSync(path.join(process.env.GATITO_PRUEBA, 'panel.png'), (await p().webContents.capturePage()).toPNG());
      const tocar = (clave, i) => js(`document.querySelector('[data-clave=${clave}]').children[${i}].click()`);
      await tocar('color', 1); await tocar('puntero', 1); await tocar('diseno', 1); await js("document.querySelector('[data-llave=escribir]').click()"); await espera(500);
      await js("const i = document.querySelector('[data-rango=tamanoPuntero]'); i.value = 0.5; i.oninput()"); await espera(200);
      console.log('panel: guardo', JSON.stringify(leer()));
      await js("document.querySelector('.cuerpo').scrollTop = 9999"); await espera(300);
      fs.writeFileSync(path.join(process.env.GATITO_PRUEBA, 'panel2.png'), (await p().webContents.capturePage()).toPNG());
      await js("panel.cambiar('color', 'inventado'); panel.cambiar('version', 9)"); await espera(200); console.log('panel: invalido ignorado', leer().color, leer().version);
      for (const [i, n] of [[1, 'claro'], [2, 'oscuro'], [0, 'sistema']]) { // el tema llega a la ventana y queda guardado
        await tocar('tema', i); await espera(300);
        console.log('tema:', n, leer().tema, nativeTheme.themeSource, 'fondo', await js("getComputedStyle(document.documentElement).getPropertyValue('--fondo')"));
        fs.writeFileSync(path.join(process.env.GATITO_PRUEBA, `panel-${n}.png`), (await p().webContents.capturePage()).toPNG());
      }
      await js("document.querySelector('#cerrar').click()"); await espera(200); console.log('panel: cerrado', !p().isVisible()); }
    // Vestidor: la mascota entra, se cambia y vuelve; y si se cierra de golpe tambien vuelve
    { const espera = (ms) => new Promise((r) => setTimeout(r, ms)), js = (c) => elVestidor().webContents.executeJavaScript(c);
      const leer = () => JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'config.json'), 'utf8'));
      const gatos = async () => (await Promise.all(ventanas.map((v) => v.webContents.executeJavaScript('window.diagnostico().visible')))).join(' ');
      const entrar = "dispatchEvent(new PointerEvent('pointermove', { clientX: 126, clientY: 275 }))";
      const tarda = Date.now(); await abrirVestidor(); console.log('vestidor: abre en', Date.now() - tarda, 'ms'); await espera(1200);
      fs.writeFileSync(path.join(process.env.GATITO_PRUEBA, 'vestidor.png'), (await elVestidor().webContents.capturePage()).toPNG());
      await js(entrar); await espera(900); console.log('vestidor: adentro', JSON.stringify(await js('diagnostico()')), '| en pantalla', await gatos());
      await js("document.querySelector('[data-id=chef]').click()"); await espera(2200);
      fs.writeFileSync(path.join(process.env.GATITO_PRUEBA, 'vestidor2.png'), (await elVestidor().webContents.capturePage()).toPNG());
      await js("document.querySelector('#ok').click()"); await espera(150);
      console.log('vestidor: sale', await gatos(), JSON.stringify(await ventanas[0].webContents.executeJavaScript('window.diagnostico()'))); await espera(900);
      console.log('vestidor: cerrado', !elVestidor().isVisible(), 'guardo', JSON.stringify(leer().cosmeticos));
      await abrirVestidor(); await espera(900); await js(entrar); await espera(500); const a = await gatos(); elVestidor().hide(); await espera(300); console.log('vestidor: cierre de golpe', a, '->', await gatos()); }
    // Teclado: dos pulsaciones de F24 (no hace nada en Windows) y el gato escribe
    { const k = require('koffi').load('user32.dll').func('void __stdcall keybd_event(uint8_t vk, uint8_t scan, uint32_t f, uintptr_t e)'), espera = (ms) => new Promise((r) => setTimeout(r, ms));
      const ver = async (n) => console.log(n, (await Promise.all(ventanas.map((v) => v.webContents.executeJavaScript('window.diagnostico().teclear')))).join(' '));
      await ver('teclear antes'); for (let i = 0; i < 6; i++) { k(135, 0, 0, 0); k(135, 0, 2, 0); await espera(120); }
      await ver('teclear escribiendo'); await espera(2200); await ver('teclear despues'); }
    // Juego de mentira: ventana casi invisible en pantalla completa que oculta el cursor
    const ver = (n) => console.log(n, 'visibles', ventanas.filter((v) => v.isVisible()).length, 'cursorOculto', juego.cursorOculto(), 'completa', juego.pantallaCompleta(), 'puntero de Windows', juego.fueraDeAlcance());
    const espera = (ms) => new Promise((r) => setTimeout(r, ms)), d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    ver('antes');
    const g = new BrowserWindow({ ...d.bounds, frame: false, fullscreen: true, opacity: 0.02, skipTaskbar: true });
    await g.loadURL('data:text/html,<body style="cursor:none;height:100vh;margin:0">'); g.focus(); await espera(1500); ver('juego');
    await g.webContents.insertCSS('body{cursor:default!important}'); await espera(1200); ver('menu del juego');
    await g.webContents.insertCSS('html body{cursor:none!important}'); await espera(1200); ver('otra vez');
    g.destroy(); await espera(1200); ver('cerrado');
    require('koffi').load('user32.dll').func('void __stdcall mouse_event(uint32_t f, uint32_t x, uint32_t y, int32_t d, uintptr_t e)')(0x800, 0, 0, -1, 0);
    await espera(200);
    console.log('scroll despues del juego: bola', (await Promise.all(ventanas.map((v) => v.webContents.executeJavaScript('window.diagnostico().bola')))).join(' '));
    if (process.env.GATITO_CRASH) process.kill(process.pid, 'SIGKILL');
    app.quit();
  }, 5000);
};
