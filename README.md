# 🐾 Patitas Cursor

Una mascota 3D que reemplaza el cursor de Windows. Por ahora es un gatito: camina detrás del mouse, le pega con la patita a lo que clickeás y se duerme si lo dejás quieto.

![El gatito siguiendo al mouse](docs/seguir.gif)

## Qué hace

| Click | Rueda del mouse |
|:---:|:---:|
| ![El gatito golpea con la pata](docs/click.gif) | ![El gatito da una voltereta](docs/rueda.gif) |
| Golpea con una pata. Con el botón del medio usa las dos y se enoja. | Se agarra las patas y da una voltereta. |

| Mouse quieto | Un rato más | Muchas vueltas seguidas | Arrastrar algo |
|:---:|:---:|:---:|:---:|
| ![Sentado](docs/sentado.png) | ![Dormido](docs/dormido.png) | ![Mareado](docs/mareado.png) | ![Arrastrando](docs/arrastrando.png) |
| Se sienta | Se duerme | Se marea | Baja las orejas |

### Dos diseños y cinco colores

**Gatito**

![Diseño Gatito en naranja, gris, negro, atigrado y blanco](docs/gatito.png)

**Low-poly**

![Diseño Low-poly en los mismos colores](docs/low-poly.png)

## Instalar

Solo para Windows (10 u 11, de 64 bits).

1. Descargá el instalador desde [Releases](../../releases/latest).
2. Abrilo: se instala solo y arranca.

Si Windows muestra **"Windows protegió su PC"**, es porque el programa no está firmado. Tocá **Más información → Ejecutar de todas formas**.

## Cómo se usa

El menú está en el ícono del gatito, junto al reloj (a veces dentro de la flechita `^`).

| Opción | Para qué sirve |
|---|---|
| Pausar / Reanudar | Vuelve al cursor normal y al gatito. También con `Ctrl + Alt + G` |
| Diseño | Gatito o Low-poly |
| Color | Naranja, gris, negro, atigrado o blanco |
| Tamaño | Chico, mediano o grande |
| Sonidos | Sin sonido, bajo o medio |
| Rayitas al hacer click | Muestra u oculta las tres líneas del golpe |
| Esconder en juegos | Lo esconde mientras un juego en pantalla completa oculta el cursor |
| Mostrar punto guía | El punto rosa que marca dónde vas a hacer click |
| Salir | Cierra la app y devuelve el cursor de Windows |

### Juegos

- En **pantalla completa exclusiva** no se puede ver. Para verlo en los menús, poné el juego en *ventana sin bordes* o *pantalla completa en ventana*.
- La app no lee ni modifica los juegos, pero no hay garantía de cómo reacciona cada anticheat. Ante la duda, cerrala antes de jugar.

### Si el cursor queda raro

Cerrá Patitas Cursor desde su ícono. Si sigue igual, cerrá sesión en Windows y volvé a entrar: el cambio de cursor no se guarda en el sistema.

## Tecnologías

| Tecnología | Para qué se usa |
|---|---|
| [Electron](https://www.electronjs.org/) | La app de escritorio: una ventana transparente por monitor, siempre arriba, que deja pasar los clicks |
| [Three.js](https://threejs.org/) | El dibujo 3D y las animaciones, hechas por código |
| [Koffi](https://koffi.dev/) | Las llamadas a Windows (Win32): leer el mouse y la rueda, cambiar el cursor y detectar juegos |
| [Blender](https://www.blender.org/) + Python | El modelo del diseño Gatito, generado con un script |
| [electron-builder](https://www.electron.build/) | El instalador |

Está hecho en JavaScript, sin frameworks.

## Para desarrollar

Hace falta [Node.js](https://nodejs.org/) 22.12 o más nuevo.

```bash
npm install
npm start
```

| Comando | Qué hace |
|---|---|
| `npm start` | Abre la app |
| `npm run empaquetar` | Crea el instalador en `dist/` |
| `npm run restaurar` | Devuelve el cursor normal de Windows |
| `npx electron tools/imagenes.js` | Rehace las imágenes de este README (necesita Python con Pillow) |
| `blender -b -P blender/gato.py -- A exportar` | Rehace el modelo 3D y lo guarda en `src/modelo-datos.js` |

```text
src/          la app
blender/      el script que genera el modelo 3D
tools/        pruebas y generación de imágenes
empaquetado/  ícono y ajustes del instalador
docs/         imágenes del README
```

Si la app se cierra de golpe, un proceso aparte (`src/guardian.js`) devuelve el cursor normal.

## Inspiración

La idea viene de [Cat Cursor](https://www.catcursor.space/). Este es un proyecto independiente, con modelos y código propios.
