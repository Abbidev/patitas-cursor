# Lo llama imagenes.js: arma los GIF y las laminas de colores
import sys, glob, os
from PIL import Image
tmp, docs, ms = sys.argv[1], sys.argv[2], int(sys.argv[3])
abrir = lambda f: Image.open(f).convert('RGB')
for n in ('seguir', 'click', 'rueda', 'teclado'):
    fs = [abrir(f) for f in sorted(glob.glob(os.path.join(tmp, n, '*.png')))]
    m = fs[::max(1, len(fs) // 8)]; w, h = fs[0].size
    hoja = Image.new('RGB', (w, h * len(m) + 40), '#ff5c8a')  # franja rosa: asegura el color del punto en la paleta
    for i, f in enumerate(m): hoja.paste(f, (0, i * h))
    pal = hoja.quantize(128)  # una sola paleta para todos: sin parpadeo
    fs = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f in fs]
    s = os.path.join(docs, n + '.gif')
    fs[0].save(s, save_all=True, append_images=fs[1:], duration=ms, loop=0, optimize=False)
    print(s, len(fs), os.path.getsize(s))
for n in ('gatito', 'low-poly'):
    fs = [abrir(f) for f in sorted(glob.glob(os.path.join(tmp, n + '-*.png')))]
    hoja = Image.new('RGB', (sum(f.width for f in fs), fs[0].height))
    for i, f in enumerate(fs): hoja.paste(f, (i * f.width, 0))
    hoja.save(os.path.join(docs, n + '.png'))
