# blender -b -P vestidor.py            modela el vestidor y los cosmeticos, y escribe ../src/vestidor-datos.js
# blender -b -P vestidor.py -- foto    ademas saca fotos/vestidor.png
# Medidas de la app: x (izquierda de la mascota), alto, frente. Los cosmeticos estan centrados en la cabeza del gatito (radios .515 .46 .46).
import bpy, sys, os, math, json, base64, numpy as np
AQUI = os.path.dirname(os.path.abspath(__file__)); FOTO = 'foto' in sys.argv
pi, sen, cos = np.pi, np.sin, np.cos
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
hexa = lambda h: np.array([h >> 16 & 255, h >> 8 & 255, h & 255], float)
mez = lambda a, b, k: a + (b - a) * np.clip(k, 0, 1)[..., None] if np.ndim(k) else a + (b - a) * min(max(k, 0), 1)
tr = lambda v, a, b: (lambda k: k * k * (3 - 2 * k))(np.clip((v - a) / (b - a), 0, 1))
PIEZAS = {}

def pieza(grupo, p, caras, color, p2=None, redondeo=0, suave=0):
    """p: puntos (n,3). color: hexa o funcion(puntos) -> rgb. p2: segunda pose con los mismos puntos."""
    n = f'{grupo}.{len(PIEZAS.get(grupo, []))}'
    m = bpy.data.meshes.new(n); m.from_pydata([(a, -c, b) for a, b, c in p], [], caras); m.update()
    o = bpy.data.objects.new(n, m); bpy.context.scene.collection.objects.link(o)
    if p2 is None:
        w = o.modifiers.new('unir', 'WELD'); w.merge_threshold = 1e-4
    if redondeo:
        b = o.modifiers.new('bisel', 'BEVEL'); b.width = redondeo; b.segments = 4; b.limit_method = 'ANGLE'
    if suave:
        s = o.modifiers.new('suave', 'SUBSURF'); s.levels = s.render_levels = suave
    PIEZAS.setdefault(grupo, []).append((o, color, p2)); return o

def grilla(f, nu, nv, cu=False, cv=False):
    """Superficie f(u, v) con u y v de 0 a 1. cu, cv: se cierra en esa direccion."""
    u, v = np.meshgrid(np.arange(nu) / (nu if cu else nu - 1), np.arange(nv) / (nv if cv else nv - 1), indexing='ij')
    p = np.stack(np.broadcast_arrays(*f(u, v)), -1).reshape(-1, 3)
    i = lambda a, b: (a % nu) * nv + b % nv
    return p, [(i(a, b), i(a, b + 1), i(a + 1, b + 1), i(a + 1, b)) for a in range(nu - (not cu)) for b in range(nv - (not cv))]
def orientar(p, caras):  # todas las caras hacia afuera
    import bmesh
    m = bpy.data.meshes.new('t'); m.from_pydata([(a, -c, b) for a, b, c in p], [], caras); b = bmesh.new(); b.from_mesh(m)
    bmesh.ops.recalc_face_normals(b, faces=b.faces); caras = [tuple(v.index for v in f.verts) for f in b.faces]; b.free(); return caras
def torno(perfil, n=48, lobulos=lambda a: 1, centro=(0, 0, 0)):
    q = np.array(perfil, float)
    p, c = grilla(lambda u, v: (lambda r, h: (centro[0] + r * lobulos(2 * pi * u) * sen(2 * pi * u), centro[1] + h, centro[2] + r * lobulos(2 * pi * u) * cos(2 * pi * u)))(
        q[np.round(v * (len(q) - 1)).astype(int), 0], q[np.round(v * (len(q) - 1)).astype(int), 1]), n, len(q), cu=True)
    return p, c
def esfera(c, r, n=24, forma=None):
    a = np.linspace(-pi / 2, pi / 2, n // 2 + 1); p, f = torno([(cos(x), sen(x)) for x in a], n)
    p = p * r; p = forma(p) if forma else p; return p + np.array(c), f
def tubo(pts, radios, n=14, m=40):
    pts = np.array(pts, float); t = np.linspace(0, 1, m); k = np.linspace(0, 1, len(pts))
    def cr(q):  # curva suave por los puntos
        q = np.array(q, float); q = q[:, None] if q.ndim == 1 else q; e = np.vstack([2 * q[0] - q[1], q, 2 * q[-1] - q[-2]]); s = t * (len(q) - 1); i = np.minimum(s.astype(int), len(q) - 2); f = (s - i)[:, None]
        a, b, c, d = e[i], e[i + 1], e[i + 2], e[i + 3]; return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)
    c = cr(pts); r = np.maximum(cr(radios)[:, 0], .001); d = np.gradient(c, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True)
    l = np.zeros_like(c); x = np.array([0, 0, 1.]) if abs(d[0][2]) < .9 else np.array([1., 0, 0])
    for i in range(m): x = x - d[i] * x.dot(d[i]); x /= np.linalg.norm(x); l[i] = x
    y = np.cross(d, l); P = []; F = []
    for i in range(m):
        for j in range(n): a = 2 * pi * j / n; P.append(c[i] + r[i] * (cos(a) * l[i] + sen(a) * y[i]))
    for i in range(m - 1):
        for j in range(n): F.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
    F += [tuple(range(n))[::-1], tuple((m - 1) * n + j for j in range(n))]; return np.array(P), F
def lamina(f, nu, nv, g):
    """Tela: la superficie f con grosor g, cerrada en los bordes."""
    p, c = grilla(f, nu, nv); q = p.reshape(nu, nv, 3); n = np.cross(np.gradient(q, axis=0), np.gradient(q, axis=1)); n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-9
    d = (n * g / 2).reshape(-1, 3); N = nu * nv; i = lambda a, b: a * nv + b
    borde = [i(a, 0) for a in range(nu)] + [i(nu - 1, b) for b in range(1, nv)] + [i(a, nv - 1) for a in range(nu - 2, -1, -1)] + [i(0, b) for b in range(nv - 2, 0, -1)]
    return np.vstack([p + d, p - d]), c + [tuple(N + k for k in x[::-1]) for x in c] + [(borde[k], borde[(k + 1) % len(borde)], N + borde[(k + 1) % len(borde)], N + borde[k]) for k in range(len(borde))]
def caja(c, t):
    x, y, z = np.array(t) / 2; p = np.array([(a, b, d) for a in (-x, x) for b in (-y, y) for d in (-z, z)]) + np.array(c)
    return p, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
def poner(grupo, pc, color, **k): p, c = pc; return pieza(grupo, p, orientar(p, c), color, **k)

ORO, CREMA, ROSA, FUCSIA, LILA = 0xffd675, 0xfffaf2, 0xffc3da, 0xf0368f, 0xd9c6f5
# ---------- Escenario. El piso de la plataforma queda en alto 0
poner('escenario', caja((0, -.11, 0), (2.95, .22, 2.45)), 0xffb3d0, redondeo=.09)
poner('escenario', caja((0, -.27, 0), (3.15, .14, 2.65)), 0xc3a6ef, redondeo=.06)
# Alfombra
poner('escenario', torno([(0, .012), (.70, .012), (.71, .012), (.86, .010), (.90, 0), (.90, -.03)], 64, lambda a: 1 + .035 * np.abs(sen(8 * a))), lambda p: np.where((np.hypot(p[:, 0], p[:, 2]) > .74)[:, None], hexa(0xfff4fa), hexa(0x9fdccb)))
# Fondo con la punta redondeada
W, H, ZF, ZC = 1.22, 2.42, -1.0, .96
poner('escenario', lamina(lambda u, v: (-cos(u * pi) * 1.24, v * 2.5 * (1 - np.abs(cos(u * pi)) ** 3.2 * .42), np.full_like(u, ZF)), 48, 24, .10),
      lambda p: mez(hexa(0xd3bdf7), hexa(0xb5d8fb), p[:, 1] / 2.5))
for x, y, r in ((-.78, 1.55, .11), (.80, 1.70, .13), (-.42, 2.02, .08), (.36, 2.08, .07), (-.95, .95, .07), (.98, 1.12, .08)):
    a = np.arange(10) * pi / 5 + pi / 2; e = np.where(np.arange(10) % 2, .5, 1) * r
    P = np.array([(x + cos(t) * k, y + sen(t) * k, z) for z in (ZF + .04, ZF + .09) for t, k in zip(a, e)])
    poner('escenario', (P, [tuple(range(10)), tuple(range(19, 9, -1))] + [(i, (i + 1) % 10, 10 + (i + 1) % 10, 10 + i) for i in range(10)]), 0xfff3b8, redondeo=.012)
# Marco
for s in (-1, 1):
    poner('escenario', tubo([(s * (W + .10), -.02, ZC), (s * (W + .10), 1.2, ZC), (s * (W + .10), H + .08, ZC)], [.062] * 3, 20, 12), CREMA)
    poner('escenario', torno([(0, -.02), (.12, -.02), (.12, .05), (.08, .10), (0, .10)], 32, centro=(s * (W + .10), 0, ZC)), ORO, redondeo=.015)
    poner('escenario', esfera((s * (W + .10), H + .17, ZC), .125, 28), ORO)
poner('escenario', tubo([(-W - .1, H, ZC), (0, H, ZC), (W + .1, H, ZC)], [.05] * 3, 18, 8), CREMA)
# Cenefa con ondas
def cenefa(u, v):
    n = 7; onda = np.abs(sen(pi * n * u)) ** .8
    return (-W - .02 + 2 * (W + .02) * u, H + .07 - v * (.20 + .15 * onda), ZC + .09 + .045 * onda * (0.4 + v) + .02 * sen(v * pi))
poner('escenario', lamina(cenefa, 141, 10, .035), lambda p: mez(hexa(0xff8fbf), hexa(0xffb3d3), (p[:, 2] - ZC - .08) / .06))

# ---------- Cortina: dos hojas, cada una con su pose cerrada y abierta
PL = 5.5
def hoja(s, abierta):
    def f(u, v):  # u: del costado al medio
        fr = sen(2 * pi * PL * u + .6)
        if not abierta:
            a = .035 + .055 * v; x = W - u * (W + .03) + .10 * (1 - u) * v ** 2; z = ZC - .02 + a * fr
            return s * x, H - .02 - v * (H - .055 + .035 * sen(2 * pi * PL * u - .9)), z
        ancho = .46 - .27 * tr(v, .10, .60) + .20 * tr(v, .62, 1); corre = .16 * tr(v, .62, 1)
        a = .06 + .015 * v; x = W + .02 + corre * .7 - u * ancho
        return s * x, H - .02 - v * (H - .055 + .02 * fr), ZC - .02 + a * fr
    return f
def color_cortina(u):  # mas oscuro en el fondo del pliegue
    k = .5 + .5 * sen(2 * pi * PL * u + .6); return mez(hexa(0xc41c73), hexa(0xff62ab), k ** .8)
NU, NV = 90, 18
for s, g in ((1, 'cortinaIzq'), (-1, 'cortinaDer')):
    pc, c = lamina(hoja(s, False), NU, NV, .03); pa, _ = lamina(hoja(s, True), NU, NV, .03)
    u = np.repeat(np.arange(NU) / (NU - 1), NV); col = color_cortina(np.concatenate([u, u]))
    pieza(g, pc, orientar(pc, c), (lambda q: (lambda p: q))(col), p2=pa)
    # Lazo que la sujeta abierta
    poner(g.replace('cortina', 'lazo'), torno([(.115 + .028 * cos(t), .028 * sen(t) * 1.5) for t in np.linspace(0, 2 * pi, 14)], 32, centro=(s * (W - .075), H * .40, ZC - .01)), ORO)

# ---------- Cosmeticos
# Gorro de chef
lob = lambda a: 1 + .065 * cos(7 * a)
poner('chef', torno([(.0, .33), (.205, .33), (.212, .36), (.212, .54), (.20, .56), (0, .56)], 48), 0xfffdf8)
poner('chef', torno([(.19, .535), (.26, .56), (.335, .63), (.36, .71), (.34, .79), (.27, .85), (.15, .88), (0, .885)], 84, lob), lambda p: mez(hexa(0xe9e2ee), hexa(0xffffff), tr(np.hypot(p[:, 0], p[:, 2]) / (1e-6 + .36), .1, .95) * .8 + .2 * tr(p[:, 1], .55, .8)))
# Gorro de dormir
GP = [(0, .34, -.02), (.0, .52, -.04), (.10, .70, -.06), (.30, .74, -.04), (.45, .60, .02), (.50, .44, .06)]
def rayas(p):
    q = np.array(GP); t = np.linspace(0, 1, 200); c = np.stack([np.interp(t, np.linspace(0, 1, 6), q[:, i]) for i in range(3)], 1)
    k = t[np.argmin(((p[:, None] - c[None]) ** 2).sum(-1), 1)]; return np.where((np.floor(k * 8) % 2 == 0)[:, None], hexa(0xb9a5ee), hexa(0xf3edff))
poner('dormir', tubo(GP, [.255, .225, .165, .115, .07, .03], 30, 90), rayas)
poner('dormir', torno([(.245 + .062 * cos(t), .355 + .066 * sen(t)) for t in np.linspace(0, 2 * pi, 16)], 60, lambda a: 1 + .012 * cos(18 * a), (0, 0, -.02)), 0xffffff)
poner('dormir', esfera((.51, .38, .065), .085, 28, lambda p: p * (1 + .05 * sen(p[:, :1] * 90) * sen(p[:, 1:2] * 90))), 0xffffff)
# Corona
pico = lambda u: 1 - np.abs((u * 5) % 1 * 2 - 1)
poner('corona', lamina(lambda u, v: ((.215 + .035 * v) * sen(2 * pi * u), .345 + v * (.12 + .13 * (1 - pico(u)) ** 1.3), (.215 + .035 * v) * cos(2 * pi * u)), 101, 10, .035), 0xffcf4d)
for i in range(5):
    a = 2 * pi * i / 5; poner('corona', esfera((.252 * sen(a), .615, .252 * cos(a)), .036, 16), 0xff7fb0)
    b = a + pi / 5; poner('corona', esfera((.232 * sen(b), .405, .232 * cos(b)), .032, 14), 0x8fd8ff if i % 2 else 0xff7fb0)
# Moño (centrado en su nudo)
def lobulo(s):
    def f(p):
        x = (p[:, 0] + 1) / 2; k = .30 + .75 * tr(x, 0, .75)
        return np.stack([s * (.015 + .235 * x), p[:, 1] * .125 * k + .02 * x, p[:, 2] * .062 * k + .012 * cos(p[:, 1] * 6) * x], 1)
    return f
for s in (-1, 1):
    p, c = esfera((0, 0, 0), 1, 36, lobulo(s)); poner('mono', (p, c), lambda p: mez(hexa(0xff6fa8), hexa(0xffa6cb), np.abs(p[:, 0]) / .13))
    poner('mono', lamina(lambda u, v, s=s: (s * (.02 + .10 * v) + (u - .5) * (.05 + .05 * v), -.03 - .17 * v - .03 * v * (1 - np.abs(u * 2 - 1)) * -1, -.025 - .01 * v + .012 * cos(u * pi)), 10, 10, .024), 0xff86b8)
poner('mono', esfera((0, .0, .02), .058, 20, lambda p: p * [.9, 1.1, .8]), 0xff5c9c)
# Anteojos: un aro centrado en cada ojo del gatito
OX = .2137
for s in (-1, 1):
    a = np.linspace(0, 2 * pi, 40, endpoint=False)
    poner('anteojos', grilla(lambda u, v: (s * OX + (.150 + .022 * cos(2 * pi * v)) * cos(2 * pi * u), (.150 + .022 * cos(2 * pi * v)) * sen(2 * pi * u), .022 * sen(2 * pi * v) - .035 * (cos(2 * pi * u) * s + 1) * .5), 44, 12, True, True), 0x8a5bd6)
    poner('anteojos', tubo([(s * .375, .02, -.04), (s * .47, .035, -.16), (s * .515, .05, -.36)], [.017, .017, .014], 10, 14), 0x8a5bd6)
poner('anteojos', tubo([(-.072, .015, .002), (0, .045, .016), (.072, .015, .002)], [.017] * 3, 10, 12), 0x8a5bd6)

# ---------- Para las siestas especiales
poner('masa', caja((0, .025, 0), (1.02, .05, .60)), 0xd9a066, redondeo=.022)
poner('bollo', torno([(0, 0), (.27, 0), (.315, .035), (.30, .085), (.22, .125), (.10, .14), (0, .142)], 40, lambda a: 1 + .06 * cos(3 * a + .4) + .03 * cos(5 * a)), lambda p: mez(hexa(0xf2d9ac), hexa(0xfff1d2), p[:, 1] / .13))
def almohada(p):
    x, z = p[:, 0], p[:, 2]; e = lambda q: np.sign(q) * np.abs(q) ** .55; r = np.maximum(np.hypot(x, z), 1e-6); c = 1 + .07 * np.abs(sen(2 * np.arctan2(z, x))) ** 3 * tr(r, .5, 1)
    return np.stack([e(x / r) * r * .60 * c, p[:, 1] * .085 + .085, e(z / r) * r * .42 * c], 1)
p, c = esfera((0, 0, 0), 1, 56, almohada); poner('almohada', (p, c), lambda p: mez(hexa(0xbfd9ff), hexa(0xe4efff), p[:, 1] / .16))

# ---------- Exportar
b64 = lambda q: base64.b64encode(q.tobytes()).decode(); ESC = 4; datos = {}; dg = bpy.context.evaluated_depsgraph_get(); total = 0
for g, lista in PIEZAS.items():
    P, N, C, T, P2, N2 = [], [], [], [], [], []; base = 0
    for o, color, p2 in lista:
        def leer(o):
            m = o.evaluated_get(dg).to_mesh(); m.calc_loop_triangles(); n = len(m.vertices); a = np.empty(n * 3, np.float32); b = np.empty(n * 3, np.float32); t = np.empty(len(m.loop_triangles) * 3, np.int32)
            m.vertices.foreach_get('co', a); m.vertex_normals.foreach_get('vector', b); m.loop_triangles.foreach_get('vertices', t)
            e = lambda q: q.reshape(-1, 3)[:, [0, 2, 1]] * [1, 1, -1]; return e(a), e(b), t
        p, n, t = leer(o); col = color(p) if callable(color) else np.tile(hexa(color), (len(p), 1))
        P.append(p); N.append(n); C.append(col); T.append(t + base); base += len(p)
        if p2 is not None:
            for v, q in zip(o.data.vertices, p2): v.co = (q[0], -q[2], q[1])
            o.data.update(); o.update_tag(); dg.update(); a, b, _ = leer(o); P2.append(a); N2.append(b)
            for v, q in zip(o.data.vertices, p): v.co = (q[0], -q[2], q[1])
            o.data.update(); o.update_tag(); dg.update()
    q16 = lambda l: b64(np.round(np.vstack(l) / ESC * 32767).astype('<i2')); q8 = lambda l: b64(np.round(np.vstack(l) * 127).astype('i1'))
    datos[g] = dict(pos=q16(P), nor=q8(N), col=b64(np.round(np.clip(np.vstack(C), 0, 255)).astype('u1')), caras=b64(np.concatenate(T).astype('<u4')))
    if P2: datos[g] |= dict(pos2=q16(P2), nor2=q8(N2))
    total += base; print(g, base)
with open(os.path.join(AQUI, '..', 'src', 'vestidor-datos.js'), 'w', encoding='utf8') as h: h.write('// Generado por blender/vestidor.py. No editar a mano.\nexport default ' + json.dumps(datos) + ';\n')
print('vertices', total)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(AQUI, 'vestidor.blend'))
