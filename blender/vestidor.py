# blender -b -P vestidor.py            modela el vestidor y los cosmeticos, y escribe ../src/vestidor-datos.js
# Medidas de la app: x (izquierda de la mascota), alto, frente. Los cosmeticos estan centrados en la cabeza del gatito (radios .515 .46 .46).
import bpy, sys, os, math, json, base64, numpy as np
AQUI = os.path.dirname(os.path.abspath(__file__))
pi, sen, cos = np.pi, np.sin, np.cos
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
hexa = lambda h: np.array([h >> 16 & 255, h >> 8 & 255, h & 255], float)
mez = lambda a, b, k: a + (b - a) * np.clip(k, 0, 1)[..., None] if np.ndim(k) else a + (b - a) * min(max(k, 0), 1)
tr = lambda v, a, b: (lambda k: k * k * (3 - 2 * k))(np.clip((v - a) / (b - a), 0, 1))
PIEZAS = {}

def pieza(grupo, p, caras, color, redondeo=0, suave=0):
    """p: puntos (n,3). color: hexa o funcion(puntos) -> rgb."""
    n = f'{grupo}.{len(PIEZAS.get(grupo, []))}'
    m = bpy.data.meshes.new(n); m.from_pydata([(a, -c, b) for a, b, c in p], [], caras); m.update()
    o = bpy.data.objects.new(n, m); bpy.context.scene.collection.objects.link(o)
    w = o.modifiers.new('unir', 'WELD'); w.merge_threshold = 1e-4
    if redondeo:
        b = o.modifiers.new('bisel', 'BEVEL'); b.width = redondeo; b.segments = 4; b.limit_method = 'ANGLE'
    if suave:
        s = o.modifiers.new('suave', 'SUBSURF'); s.levels = s.render_levels = suave
    PIEZAS.setdefault(grupo, []).append((o, color)); return o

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
# Volumenes que se funden entre si, como en gato.py: f(puntos) da la distancia a la superficie
largo = lambda v: np.sqrt((v * v).sum(-1))
def elipse(p, c, r):
    q = p - np.array(c); r = np.array(r); a, b = largo(q / r), largo(q / (r * r)); return a * (a - 1) / np.maximum(b, 1e-6)
def unir(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * h * k / 6
def sacar(a, b, k): return -unir(-a, b, k)
def volumen(f, lo, hi, v=.014):
    import openvdb
    lo, hi = np.array(lo, float), np.array(hi, float); n = np.ceil((hi - lo) / v).astype(int)
    g = np.stack(np.meshgrid(*[lo[i] + v * np.arange(n[i]) for i in range(3)], indexing='ij'), -1); vg = openvdb.FloatGrid(1.); vg.copyFromArray(f(g).astype(np.float32))
    p, tri, quad = vg.convertToPolygons(isovalue=0., adaptivity=0.); return lo + p * v, [tuple(int(i) for i in q) for q in quad] + [tuple(int(i) for i in t) for t in tri]
def poner(grupo, pc, color, **k): p, c = pc; return pieza(grupo, p, orientar(p, c), color, **k)

# ---------- Probador redondo. El piso queda en alto 0. Se modela sin color: lo pone la app segun el tema (src/estilo.css)
poner('tarima', torno([(0, -.19), (1.50, -.19), (1.50, -.01), (0, -.01)], 128), 0xffffff, redondeo=.035)
poner('alfombra', torno([(0, 0), (1.25, 0), (1.27, -.02)], 128), 0xffffff)
poner('aro', torno([(1.32 + .038 * cos(t), 2.52 + .038 * sen(t)) for t in np.linspace(0, 2 * pi, 17)], 128), 0xffffff)
# Cortina abierta: rodea la parte de atras. Para cerrarla la app estira el angulo hasta que las puntas se juntan adelante (src/piezas.js)
PLIEGUES, MEDIA = 17, .57 * pi
def tela(desde, hasta):
    def f(u, v):  # u: de una punta a la otra. v: de arriba a abajo
        h = desde + (hasta - desde) * v; a = MEDIA * (2 * u - 1); r = 1.32 + (.034 + .014 * h) * sen(2 * pi * PLIEGUES * u)
        return r * sen(a), 2.50 - 2.47 * h, -r * cos(a)
    return f
poner('telon', lamina(tela(0, .95), PLIEGUES * 20 + 1, 6, .016), 0xffffff)
poner('ruedo', lamina(tela(.925, 1), PLIEGUES * 20 + 1, 3, .034), 0xffffff)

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
# Anteojos negros y grandes: un marco grueso, casi redondo, alrededor de cada ojo del gatito
NEGRO = lambda p: mez(hexa(0x17151b), hexa(0x4a4654), tr(p[:, 1], .06, .22) * .8)
curva = lambda x: -.30 * x ** 2   # acompaña la redondez de la cara
def marco(s):
    def f(u, v):
        a, b = 2 * pi * u, 2 * pi * v; k = (np.abs(cos(a)) ** 2.6 + np.abs(sen(a)) ** 2.6) ** (-1 / 2.6); g = .020 + .006 * sen(a)
        x, y = s * .222 + (.180 * k + g * cos(b)) * cos(a), .002 + (.166 * k + g * cos(b)) * sen(a); return x, y, .020 * sen(b) + curva(x) + .045 - .05 * (y - .0)
    return f
for s in (-1, 1):
    poner('anteojos', grilla(marco(s), 64, 14, True, True), NEGRO)
    poner('anteojos', tubo([(s * .400, .06, -.012), (s * .495, .065, -.15), (s * .525, .06, -.36)], [.023, .022, .016], 12, 16), NEGRO)
poner('anteojos', tubo([(-.060, .050, .040), (0, .072, .050), (.060, .050, .040)], [.021] * 3, 12, 12), NEGRO)

# Anteojos 3D de carton: rojo y celeste
def placa3d(p):
    q = np.abs(p - np.array([0, 0, 0])); m = np.stack([q[..., 0] - .345, q[..., 1] - .100], -1)
    d = largo(np.maximum(m, 0)) + np.minimum(m.max(-1), 0) - .055
    nariz = largo((p - np.array([0, -.155, 0]))[..., :2] / [.100, .150]) - 1
    d = np.maximum(d, -nariz * .085)
    for s in (-1, 1):
        v = np.stack([np.abs(p[..., 0] - s * .2137) - .088, np.abs(p[..., 1] - .004) - .058], -1); d = np.maximum(d, -(largo(np.maximum(v, 0)) + np.minimum(v.max(-1), 0) - .028))
    z = p[..., 2] + .32 * p[..., 0] ** 2
    return -unir(-d, np.abs(z) - .016, .012)
poner('lentes3d', volumen(placa3d, (-.46, -.22, -.14), (.46, .22, .06), .0125), 0xfffdf6)
for s, col in ((1, 0xff4257), (-1, 0x27b9f2)):   # el rojo queda a la izquierda de quien lo mira
    poner('lentes3d', grilla(lambda u, v, s=s: (s * .2137 + (u - .5) * .235, .004 + (v - .5) * .175, -.32 * (s * .2137 + (u - .5) * .235) ** 2 + .004 + .012 * sen(pi * u) * sen(pi * v)), 12, 8), lambda p, col=col: mez(hexa(col), np.array([255., 255, 255]), (1 - tr(np.abs(p[:, 0] * .8 - p[:, 1] - (.10 if p[0, 0] > 0 else -.24)), .012, .022)) * .65))
    poner('lentes3d', tubo([(s * .385, .03, -.055), (s * .475, .035, -.16), (s * .515, .05, -.36)], [.022, .020, .014], 10, 14), 0xfffdf6)
# Gorro de tiburon: una capucha de peluche como la de la foto del Shiba. El hocico crema queda sobre la frente y una tira pasa por debajo del menton
RC = np.array([.515, .46, .46])
def cabezon(p, g=0):
    d = elipse(p, (0, 0, 0), RC + g)
    for s in (1, -1): d = unir(d, elipse(p, RC * [s * .45, .12 - .44, .12], RC * [.57, .55, .67] + g), .16)
    return d
def capsula(p, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float); t = np.clip(((p - a) * (b - a)).sum(-1) / ((b - a) ** 2).sum(), 0, 1); return largo(p - a - t[..., None] * (b - a)) - (ra + (rb - ra) * t)
def boca_tib(p):  # por donde asoma la cara: ancha y de borde casi recto arriba
    q = p / RC; return ((np.abs(q[..., 0] / .85) ** 2.8 + np.abs((q[..., 1] + .19) / .79) ** 2.8) ** (1 / 2.8) - 1) * .42
def f_tib(p):
    d = unir(cabezon(p, .050), elipse(p, (0, .335, .27), (.37, .10, .165)), .09)                                # el hocico, relleno
    for s in (-1, 1): d = unir(d, elipse(p, (s * .435, .085, .17), (.10, .085, .12)), .07)                   # las comisuras, que sobresalen
    d = sacar(d, np.maximum(boca_tib(p), -p[..., 2] - .02), .03); d = np.maximum(d, -cabezon(p, .004))
    return sacar(d, np.maximum(p[..., 1] + .06, p[..., 2] - .07), .03)                                        # abajo solo queda la tira
def col_tib(p):
    b = boca_tib(p); c = mez(hexa(0xf6f0e6), hexa(0x9c9da6), tr(np.maximum(b - .150, .06 - p[:, 2] - .5 * np.maximum(-p[:, 1] - .05, 0)), -.007, .007))
    return mez(c, hexa(0xe0283c), (1 - tr(b - .012 - .040 * np.maximum(0, 1 - (p[:, 0] / .30) ** 2) * (p[:, 1] > 0) + .03 * tr(-p[:, 1], .14, .30), -.005, .005)) * tr(p[:, 2], .0, .06))
poner('tiburon', volumen(f_tib, (-.68, -.62, -.60), (.68, .66, .66), .0185), col_tib)
poner('tiburon', volumen(lambda p: capsula(p * [1.25, 1, .85], (0, .44, -.02), (0, .62, -.12), .150, .062), (-.16, .30, -.34), (.16, .74, .22), .016), 0x9c9da6)   # aleta de arriba, blandita
for s in (-1, 1):
    poner('tiburon', volumen(lambda p: capsula(p * [1, 1, 1.7], (s * .53, .00, .02 * 1.7), (s * .70, -.12, -.03 * 1.7), .050, .082), (min(s * .44, s * .82), -.24, -.12), (max(s * .44, s * .82), .10, .12), .0145), 0x9c9da6)
    r = np.linspace(.9, .3, 1200)[:, None] * (lambda v: v / largo(v))(np.array([s * .300, .375, .300])); c = r[np.argmax(f_tib(r) < 0)]; n = np.array([f_tib(c + e) - f_tib(c - e) for e in np.eye(3) * .03]); n /= largo(n); l = np.cross([0, 1, 0], n); l /= largo(l); a = np.cross(n, l)   # ojos de boton
    q, f = esfera((0, 0, 0), .084, 32); q = c + np.outer(q[:, 0], l) + np.outer(q[:, 1], a) + np.outer(q[:, 2] * .55, n)
    poner('tiburon', (q, f), lambda p, c=c, n=n: mez(hexa(0x17151b), np.array([255., 255, 255]), 1 - tr(largo(np.cross(p - c, n)), .026, .032)))
for x, r in ((-.245, .044), (-.130, .058), (0, .066), (.130, .058), (.245, .044)):   # cinco dientes de tela
    y = (.79 * (1 - abs(x / RC[0] / .85) ** 2.8) ** (1 / 2.8) - .19) * RC[1]; z = np.linspace(.9, 0, 1800); z = z[np.argmax(f_tib(np.stack([np.full(1800, x), np.full(1800, y + .016), z], -1)) < 0)] - .020
    q, f = torno([(0, -1.45 * r), (r * .12, -1.36 * r), (r, 0), (r * .96, .014), (0, .016)], 20); q = q * [1, 1, .32]; g = np.arctan(x * 1.1)
    poner('tiburon', (np.stack([q[:, 0] * cos(g) + q[:, 2] * sen(g), q[:, 1], q[:, 2] * cos(g) - q[:, 0] * sen(g)], 1) + [x, y + .004, z], f), 0xffffff)

# ---------- Espalda: el cero es el lomo, a la altura de los hombros
def f_moch(p):
    d = elipse(p, (0, .15, 0), (.205, .165, .215)); q = np.abs(p - np.array([0, .13, 0])) - np.array([.165, .13, .185])
    c = largo(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - .05; return unir(c, d, .08)
poner('mochila', volumen(f_moch, (-.30, -.10, -.32), (.30, .40, .32), .021), lambda p: mez(hexa(0xff7d6b), hexa(0xe85a55), 1 - tr(p[:, 1], .0, .12)))
poner('mochila', volumen(lambda p: (lambda q: largo(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - .035)(np.abs(p - np.array([0, .115, -.235])) - np.array([.10, .055, .03])), (-.20, -.02, -.34), (.20, .25, -.13), .018), 0xffc861)
poner('mochila', tubo([(-.135, .17, -.262), (0, .182, -.302), (.135, .17, -.262)], [.010] * 3, 8, 12), 0x8a4a3a)
poner('mochila', tubo([(-.06, .315, 0), (-.05, .385, 0), (.05, .385, 0), (.06, .315, 0)], [.017] * 4, 10, 20), 0x8a4a3a)
for s in (-1, 1): poner('mochila', tubo([(s * .15, .22, .20), (s * .235, .07, .27), (s * .275, -.13, .17), (s * .245, -.17, .0)], [.024] * 4, 10, 24), 0xffc861)
for s in (-1, 1):   # alitas: tres plumas gorditas por lado
    for a, l, an, y in ((.95, .40, .088, .10), (.45, .34, .080, .055), (-.02, .26, .070, .02)):
        def pluma(p, s=s, a=a, l=l, an=an, y=y):
            t = (p[:, 0] + 1) / 2; x = t * l; h = p[:, 1] * an * (.55 + .6 * t) + .05 * sen(t * pi); X = x * cos(a) - h * sen(a); Y = x * sen(a) + h * cos(a); return np.stack([s * (.07 + X), .03 + y + Y, p[:, 2] * .050 * (1 - .3 * t) - .16 * t], 1)
        p, c = esfera((0, 0, 0), 1, 28, pluma); poner('alitas', (p, c), lambda p: mez(hexa(0xffffff), hexa(0xd6e6fb), 1 - tr(np.abs(p[:, 0]), .08, .30)))

# ---------- Para las siestas especiales
# Balde de pochoclos
def pochoclo(c, r, k):
    g = np.random.default_rng(k); q = [(g.normal(size=3)) for _ in range(5)]; q = [v / np.linalg.norm(v) for v in q]; c = np.array(c)
    return lambda p: np.minimum.reduce([largo(p - c - v * r * .62) - r * .60 for v in q] + [largo(p - c) - r * .62])
def col_poch(c, r): return lambda p: mez(hexa(0xffd873), hexa(0xfffbea), tr(largo(p - np.array(c)), r * .62, r * 1.02))
poner('balde', torno([(0, 0), (.150, 0), (.156, .012), (.212, .30), (.214, .312), (.20, .316), (.19, .28), (0, .27)], 96, lambda a: 1 + .012 * cos(16 * a)), lambda p: np.where(((np.floor(np.arctan2(p[:, 0], p[:, 2]) / pi * 8) % 2 == 0) & (p[:, 1] < .305))[:, None], hexa(0xf0404f), hexa(0xfffaf2)))
MONTON = [(.135 * sen(a), .315 + .01 * (i % 3), .135 * cos(a)) for i, a in enumerate(np.linspace(0, 2 * pi, 9)[:-1])] + [(.065 * sen(a), .365, .065 * cos(a)) for a in (.3, 2.4, 4.5)] + [(0, .345, 0)]
for i, c in enumerate(MONTON): poner('balde', volumen(pochoclo(c, .060, i), np.array(c) - .085, np.array(c) + .085, .0125), col_poch(c, .060))
poner('pochoclo', volumen(pochoclo((0, 0, 0), .058, 40), (-.085,) * 3, (.085,) * 3, .0125), col_poch((0, 0, 0), .058))
poner('masa', caja((0, .025, 0), (1.02, .05, .60)), 0xd9a066, redondeo=.022)
poner('bollo', torno([(0, 0), (.27, 0), (.315, .035), (.30, .085), (.22, .125), (.10, .14), (0, .142)], 40, lambda a: 1 + .06 * cos(3 * a + .4) + .03 * cos(5 * a)), lambda p: mez(hexa(0xf2d9ac), hexa(0xfff1d2), p[:, 1] / .13))
def almohada(p):
    x, z = p[:, 0], p[:, 2]; e = lambda q: np.sign(q) * np.abs(q) ** .55; r = np.maximum(np.hypot(x, z), 1e-6); c = 1 + .07 * np.abs(sen(2 * np.arctan2(z, x))) ** 3 * tr(r, .5, 1)
    return np.stack([e(x / r) * r * .60 * c, p[:, 1] * .085 + .085, e(z / r) * r * .42 * c], 1)
p, c = esfera((0, 0, 0), 1, 56, almohada); poner('almohada', (p, c), lambda p: mez(hexa(0xbfd9ff), hexa(0xe4efff), p[:, 1] / .16))

# ---------- Exportar
b64 = lambda q: base64.b64encode(q.tobytes()).decode(); ESC = 4; datos = {}; dg = bpy.context.evaluated_depsgraph_get(); total = 0
for g, lista in PIEZAS.items():
    P, N, C, T = [], [], [], []; base = 0
    for o, color in lista:
        def leer(o):
            m = o.evaluated_get(dg).to_mesh(); m.calc_loop_triangles(); n = len(m.vertices); a = np.empty(n * 3, np.float32); b = np.empty(n * 3, np.float32); t = np.empty(len(m.loop_triangles) * 3, np.int32)
            m.vertices.foreach_get('co', a); m.vertex_normals.foreach_get('vector', b); m.loop_triangles.foreach_get('vertices', t)
            e = lambda q: q.reshape(-1, 3)[:, [0, 2, 1]] * [1, 1, -1]; return e(a), e(b), t
        p, n, t = leer(o); col = color(p) if callable(color) else np.tile(hexa(color), (len(p), 1))
        P.append(p); N.append(n); C.append(col); T.append(t + base); base += len(p)
    q16 = lambda l: b64(np.round(np.vstack(l) / ESC * 32767).astype('<i2')); q8 = lambda l: b64(np.round(np.vstack(l) * 127).astype('i1'))
    datos[g] = dict(pos=q16(P), nor=q8(N), col=b64(np.round(np.clip(np.vstack(C), 0, 255)).astype('u1')), caras=b64(np.concatenate(T).astype('<u4')))
    total += base; print(g, base)
with open(os.path.join(AQUI, '..', 'src', 'vestidor-datos.js'), 'w', encoding='utf8') as h: h.write('// Generado por blender/vestidor.py. No editar a mano.\nexport default ' + json.dumps(datos) + ';\n')
print('vertices', total)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(AQUI, 'vestidor.blend'))
