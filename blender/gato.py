# blender -b -P gato.py -- <A|B|S|E|P|C> [borrador | exportar]   (exportar: ademas escribe los datos para la app. A: el gatito. S: el shiba, src/shiba-datos.js. E: el esqueleto, src/esqueleto-datos.js. P: el pibble. C: el cobayo)
# El cuerpo es una sola superficie: volumenes que se funden entre si (campo de distancia) y despues se pinta por vertice.
# Ejes: x a la izquierda del gato, f adelante (f = -y de Blender), z arriba.
import bpy, sys, os, math, numpy as np, openvdb
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
AQUI = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[sys.argv.index('--') + 1:]
VAR, BORRADOR = args[0], 'borrador' in args
P = {
  # A: cabezon, como la referencia
  'A': dict(cab=(0, .40, .90), rc=(.515, .46, .46), cuerpo=[(-.36, .43, .255), (-.05, .42, .25), (.20, .43, .235)], xp=.145, pata=.105, fdel=.24, ftra=-.38, hombro=.36, muslo=(.19, .23, .23), cola=.072, lcola=1.0, ojo=.096, oreja=1.0),
  # B: punto medio, cabeza mas chica y cuerpo mas largo
  'B': dict(cab=(0, .54, .93), rc=(.435, .395, .395), cuerpo=[(-.46, .50, .285), (-.05, .485, .275), (.30, .51, .25)], xp=.155, pata=.105, fdel=.33, ftra=-.48, hombro=.43, muslo=(.20, .26, .26), cola=.072, lcola=1.1, ojo=.049, oreja=.9),
  # S: el shiba. Mismas proporciones que el gatito; cambian hocico, cachetes, orejas, cola y pintura
  'S': dict(cab=(0, .40, .90), rc=(.515, .46, .46), cuerpo=[(-.36, .44, .262), (-.05, .435, .258), (.20, .45, .25)], xp=.148, pata=.108, fdel=.24, ftra=-.38, hombro=.37, muslo=(.20, .24, .24), cola=.108, lcola=1.0, ojo=.082, oreja=1.0),
  # E: el esqueleto del gatito. Mismas proporciones y mismas articulaciones, en huesos
  'E': dict(cab=(0, .40, .90), rc=(.515, .46, .46), cuerpo=[(-.36, .43, .255), (-.05, .42, .25), (.20, .43, .235)], xp=.145, pata=.105, fdel=.24, ftra=-.38, hombro=.36, muslo=(.19, .23, .23), cola=.072, lcola=1.0, ojo=.118, oreja=1.0),
  # P: el pibble, un cachorro de pitbull. Cabeza redonda, hocico ancho, orejitas caidas, panza gordita y patas cortas
  'P': dict(cab=(0, .40, .87), rc=(.505, .455, .445), cuerpo=[(-.36, .42, .285), (-.08, .405, .300), (.20, .43, .262)], xp=.165, pata=.112, fdel=.24, ftra=-.38, hombro=.35, muslo=(.20, .22, .21), cola=.058, lcola=.31, ojo=.084, oreja=1.0),
  # C: el cobayo. Cuerpo de barril, gordito, sin cuello ni cola; cabeza en cuña, con la frente y la nariz en una sola linea, y cachetes que se funden con los hombros
  # k: tamaño de la cabeza. cadera: centro y radios
  'C': dict(cab=(0, .481, .625), rc=(.363, .44, .33), k=1.10, cadera=((0, -.34, .425), (.450, .42, .415)), cuerpo=[(-.36, .435, .400), (-.08, .445, .400), (.14, .45, .380)], xp=.175, pata=.070, fdel=.30, ftra=-.36, hombro=.36, muslo=(.20, .19, .16), cola=.05, lcola=.3, ojo=.060, oreja=1.0),
}[VAR]
PERRO, HUESOS, PIBBLE, COBAYO = (VAR == v for v in 'SEPC')
C, RC = np.array(P['cab']), np.array(P['rc'])

# ---------- Forma
def largo(v): return np.sqrt((v * v).sum(-1))
def elipse(p, c, r, giro=None):
    q = p - np.array(c)
    if giro is not None: q = q @ np.array(giro)
    r = np.array(r); a, b = largo(q / r), largo(q / (r * r))
    return a * (a - 1) / np.maximum(b, 1e-6)
def hueso(p, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float); d = b - a
    t = np.clip(((p - a) @ d) / (d @ d), 0, 1)
    return largo(p - a - t[..., None] * d) - (ra + (rb - ra) * t)
def unir(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * h * k / 6
def restar(a, b, k): return -unir(-a, b, k)

def ejes_oreja(s):
    m = Matrix.Rotation(math.radians(s * 24), 3, 'Y') @ Matrix.Rotation(math.radians(8), 3, 'X') @ Matrix.Rotation(math.radians(s * -16), 3, 'Z')
    return np.array(m)
def oreja(s):
    o = P['oreja']; g = ejes_oreja(s); esc = RC[0] / .52
    base = C + RC * np.array([s * .56, -.04, .70])
    return g, base, o * esc
def hoja(s):  # orejas caidas del pibble: centro, radios y giro
    m = Matrix.Rotation(math.radians(s * -17), 3, 'Y') @ Matrix.Rotation(math.radians(-16), 3, 'X') @ Matrix.Rotation(math.radians(s * 24), 3, 'Z'); return C + RC * [s * 1.00, .10, .30], (.052, .105, .165), np.array(m)
CUELLO_C = np.array([0, .25, .35])
def loc(p): return p if not COBAYO or P['k'] == 1 else (p - CUELLO_C) / P['k'] + CUELLO_C + np.array([0, .0, -.0])   # la cabeza del cobayo, en su tamaño original
def petalo(p, s):  # oreja del cobayo: una hoja ancha que sale de costado, se ahueca hacia adelante y se dobla hacia abajo en la punta
    u = np.array([s * .90, -.34, -.22]); u /= np.linalg.norm(u); w = np.array([s * .38, .80, .46]); w -= u * (w @ u); w /= np.linalg.norm(w); v = np.cross(u, w) * -s; v = v if v[2] > 0 else -v
    q = loc(p) - np.array([s * .200, .285, .785]); a, b, c = q @ u, q @ v, q @ w; b = b + 3.4 * np.maximum(a - .02, 0) ** 2; c = c - np.where(b > 0, 5.5, 1.6) * b * b - .9 * np.maximum(a - .05, 0) ** 2
    return a, b, c
def f_petalo(p, s):
    a, b, c = petalo(p, s); b = b * (1 + .10 * np.sin(a * 44 + 1)); return elipse(np.stack([a, b, c], -1), (.072, 0, 0), (.128, .086, .032)) * P['k']   # borde ondulado
def f_oreja(p, s):
    if COBAYO: return f_petalo(p, s)
    if PIBBLE:
        c, r, g = hoja(s); d = elipse(p, c, r, g); return unir(d, elipse(p, C + RC * [s * .87, .02, .56], (.085, .085, .062)), .06)              # el doblez, arriba
    g, base, e = oreja(s)
    q = (p - base) @ g / e
    # Hoja: dos arcos que se cruzan en una punta redondeada, con un poco de espesor
    w, alto = (.158, .285) if PERRO else (.162, .35); k = (alto * alto - w * w) / (2 * w)
    plano = largo(np.stack([np.abs(q[..., 0]) + k, np.maximum(q[..., 2], (q[..., 2] + .0) * .35)], -1)) - (k + w) - .042
    d = -unir(-plano, -(np.abs(q[..., 1] + .10 * q[..., 2] ** 2) - .052), .11)
    d = -unir(-d, q[..., 2] + .16, .05)
    hueco = elipse(q, (0, .105, .10), (.120, .100, .185)) if PERRO else elipse(q, (0, .105, .13), (.135, .105, .225))
    return restar(d, hueco, .03) * e

def f_cabeza(p):
    if COBAYO:
        p = loc(p); d = elipse(p, (0, .36, .655), (.245, .31, .235))                                          # craneo
        for s in (1, -1): d = unir(d, elipse(p, (s * .170, .37, .440), (.222, .30, .235)), .16)                # cachetes: llegan hasta los hombros
        d = unir(d, elipse(p, (0, .58, .580), (.178, .25, .205)), .16)                                         # puente recto de la frente a la nariz
        d = unir(d, elipse(p, (0, .715, .500), (.140, .138, .155)), .10)                                       # hocico alto y romo
        for s in (1, -1): d = unir(d, elipse(p, (s * .062, .765, .455), (.086, .085, .078)), .05)              # almohadillas de los bigotes
        d = unir(d, elipse(p, (0, .838, .560), (.052, .026, .032)), .035)                                      # almohadilla de la nariz
        d = unir(d, elipse(p, (0, .715, .372), (.075, .095, .055)), .09)                                       # menton
        return unir(d, elipse(p, (0, .50, .310), (.215, .250, .165)), .14) * P['k']                            # papada: el menton se pierde en el pecho
    d = elipse(p, C, RC)
    if PIBBLE:
        for s in (1, -1): d = unir(d, elipse(p, C + RC * [s * .44, .20, -.34], RC * [.56, .64, .54]), .16)   # cachetes
        d = unir(d, elipse(p, C + RC * [0, .86, -.26], RC * [.47, .36, .29]), .10)                             # hocico ancho y chato
        for s in (1, -1): d = unir(d, elipse(p, C + RC * [s * .25, .88, -.44], RC * [.32, .36, .25]), .07)   # belfos
        return unir(d, elipse(p, C + RC * [0, .74, -.68], RC * [.34, .32, .20]), .08)
    if PERRO:
        for s in (1, -1): d = unir(d, elipse(p, C + RC * [s * .50, .10, -.34], RC * [.58, .66, .54]), .16)  # cachetes anchos
        d = unir(d, elipse(p, C + RC * [0, .88, -.34], RC * [.36, .46, .27]), .13)                             # hocico corto
        return unir(d, elipse(p, C + RC * [0, .50, -.60], RC * [.46, .38, .30]), .16)
    for s in (1, -1): d = unir(d, elipse(p, C + RC * [s * .40, .14, -.30], RC * [.56, .68, .56]), .16)  # cachetes
    d = unir(d, elipse(p, C + RC * [0, .76, -.33], RC * [.30, .24, .20]), .12)      # hociquito, apenas
    return unir(d, elipse(p, C + RC * [0, .52, -.60], RC * [.42, .36, .28]), .16)
def puntos_cola():
    if PIBBLE or COBAYO:  # corta y en punta. El cobayo no tiene, pero la app igual espera sus huesos
        f0, z0, r0 = P['cuerpo'][0]; a = np.array([0., f0 - r0 * .80, z0 + r0 * .45]); return [a + P['lcola'] * u * np.array([0, -.80, .34 + .50 * u]) for u in np.linspace(0, 1, 23)]
    if PERRO:  # enroscada sobre el lomo, apenas volcada a un lado
        q = np.array([(0, -.53, .55), (0, -.655, .66), (.01, -.715, .81), (.03, -.66, .96), (.06, -.52, 1.03), (.09, -.385, .97), (.115, -.345, .85), (.13, -.42, .775)])
        e = np.vstack([2 * q[0] - q[1], q, 2 * q[-1] - q[-2]]); out = []
        for v in np.linspace(0, len(q) - 1, 23):
            i = min(int(v), len(q) - 2); t = v - i; a, b, c, d = e[i:i + 4]
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        return out
    f0, z0, r0 = P['cuerpo'][0]; pts = [np.array([0., f0 - r0 * .72, z0 + r0 * .42])]; n = 22
    for i in range(n):
        u = i / (n - 1); a = math.radians(28 + 96 * math.sin(min(1, u * 1.15) * math.pi / 2) - 62 * max(0, u - .62) / .38)
        lado = .30 * math.sin(u * 2.6)
        pts.append(pts[-1] + P['lcola'] * .80 / n * np.array([lado, -math.cos(a), math.sin(a)]))
    return pts
COLA = puntos_cola()
def f_cola(p):
    d = np.full(p.shape[:-1], 9.); n = len(COLA) - 1
    if COBAYO: return d
    for i in range(n):
        r = (lambda k: P['cola'] * (1.35 - .85 * k / n)) if PIBBLE else (lambda k: P['cola'] * (.80 + .42 * math.sin(math.pi * min(1, .12 + k / n)))) if PERRO else lambda k: P['cola'] * (1.12 - .10 * k / n + .16 * math.sin(math.pi * k / n))
        d = np.minimum(d, hueso(p, COLA[i], COLA[i + 1], r(i), r(i + 1)))
    return d
def f_cuerpo(p):
    b = P['cuerpo']; d = hueso(p, (0, *b[0][:2]), (0, *b[1][:2]), b[0][2], b[1][2])
    d = unir(d, hueso(p, (0, *b[1][:2]), (0, *b[2][:2]), b[1][2], b[2][2]), .1)
    d = unir(d, hueso(p, (0, *b[2][:2]), tuple(C + RC * [0, -.25, -.45]), b[2][2] * .92, RC[0] * .42), .12)  # cuello
    if PIBBLE: d = unir(d, elipse(p, (0, -.10, .345), (.315, .36, .235)), .10)                                  # la panza
    if COBAYO:
        d = unir(d, elipse(p, *P['cadera']), .12)                                                                # cadera ancha y redonda: de arriba es una gota
        d = unir(d, elipse(p, (0, .24, .35), (.335, .32, .290)), .14)                                            # pecho
        for s in (1, -1):
            for f0, x, n, l, e in ((P['fdel'], P['xp'] * 1.10, 4, .095, .028), (P['ftra'], P['xp'] * 1.18, 3, .120, .036)):   # cuatro dedos adelante y tres atras
                x = x * s; d = unir(d, hueso(p, (x, f0 - .03, .22), (x, f0 - .005, .075), .098, .052), .07)
                pie = elipse(p, (x, f0 + .02, .038), (.050, .064, .034))
                for k in range(n):
                    c = k - (n - 1) / 2; pie = unir(pie, hueso(p, (x + c * e * .8, f0 + .05, .034), (x + c * e * 1.55, f0 + .065 + l - .012 * c * c, .020), .0195, .0145), .008)
                d = unir(d, pie, .03)
        return d
    for s in (1, -1):
        x = s * P['xp']; r = P['pata']; m = P['muslo']
        d = unir(d, elipse(p, (s * (P['xp'] + .035), P['ftra'] - .01, m[2] + .06), (m[0] * .72, m[1], m[2])), .10)
        d = unir(d, hueso(p, (x * 1.12, P['ftra'] - .03, .26), (x * 1.18, P['ftra'] + .01, .10), r * 1.12, r * .96), .07)
        d = unir(d, elipse(p, (x * 1.18, P['ftra'] + .055, .062), (r * 1.0, r * 1.28, .078)), .06)
        d = unir(d, hueso(p, (x * 1.02, P['fdel'] - .05, P['hombro']), (x * 1.10, P['fdel'], .10), r * 1.25, r * .96), .08)
        d = unir(d, elipse(p, (x * 1.10, P['fdel'] + .045, .062), (r * 1.0, r * 1.28, .078)), .06)
    return d
# El esqueleto: cada parte por separado, para que al exportar cada una siga a su hueso
LOMO_E = [(-.44, .495), (-.34, .545), (-.24, .580), (-.14, .598), (-.04, .602), (.06, .592), (.15, .570), (.23, .55)]   # vertebras: adelante, alto
# La cabeza redonda del gatito, en calavera: cuencas vacias, hueco de la nariz y una hilera de dientes
def cabeza_e(p):
    d = elipse(p, C + RC * [0, -.02, .05], RC * [.99, .98, .96]); d = unir(d, elipse(p, C + RC * [0, .36, -.50], RC * [.66, .58, .40]), .12)                      # mandibula
    for s in (1, -1): d = unir(d, elipse(p, C + RC * [s * .62, .40, -.25], RC * [.34, .40, .17]), .10)                                                              # pomulos
    return d
_z = np.linspace(.2, 1.3, 441)
def frente(hx, hz): q = C + RC * np.stack([np.full(441, hx), _z, np.full(441, hz)], -1); return q[np.argmax(cabeza_e(q) > 0)]                                      # el punto de la cara en ese lugar
DIENTES = [(s * x, l, r) for s in (1, -1) for x, l, r in ((.052, .050, .0215), (.155, .050, .0215), (.262, .085, .0240), (.365, .042, .0200))]; Z_BOCA = -.47
def cuenca(p, s): return elipse(p, frente(s * .41, .02) - np.array([0, .03, 0]), (.140, .150, .152), Matrix.Rotation(math.radians(s * 16), 3, 'Y'))
def hueco_nariz(p): a = frente(0, -.235); return unir(elipse(p, a - np.array([0, 0, .012]), (.022, .07, .032)), np.minimum(*[elipse(p, a + np.array([s * .020, 0, .010]), (.022, .07, .022)) for s in (1, -1)]), .012)
def tajo(p):  # la boca: un surco derecho donde van los dientes
    q = [frente(x, Z_BOCA) for x in (-.46, -.30, -.10, .10, .30, .46)]; return np.minimum.reduce([hueso(p, a, b, .046 if 0 < i < 4 else .034, .046 if 0 < i < 4 else .034) for i, (a, b) in enumerate(zip(q, q[1:]))])
def f_dientes(p):
    d = np.full(p.shape[:-1], 9.); v = lambda z: np.array([0, 0, z])
    for x, l, r in DIENTES:
        a = frente(x, Z_BOCA) - np.array([0, .016, 0]); colmillo = l > .08
        d = np.minimum(d, hueso(p, a + v(.050), a + v(.050 - l) + np.array([0, .012 if colmillo else 0, 0]), r, .007 if colmillo else r * .86)); d = np.minimum(d, hueso(p, a - v(.052), a - v(.030 if colmillo else .024), r * .9, r * .8))
    return d
def f_craneo(p):
    d = cabeza_e(p)
    for s in (1, -1):
        d = restar(d, cuenca(p, s), .025); d = restar(d, elipse(p, C + RC * [s * 1.06, .30, -.56], [.11, .18, .090]), .07)                                         # cuencas, y hueco entre pomulo y mandibula
    d = restar(d, hueco_nariz(p), .012); return np.minimum(restar(d, tajo(p), .012), f_dientes(p))
def nudo(p, a, b, r, g):  # hueso de dibujito: cana fina con dos bolitas en cada punta
    a, b = np.array(a, float), np.array(b, float); d = hueso(p, a, b, r, r); l = np.array([1., 0, 0]) * g
    for q in (a, b):
        for s in (1, -1): d = unir(d, largo(p - q - s * l) - r * 1.28, .03)
    return d
def f_torso_e(p):
    d = np.full(p.shape[:-1], 9.)
    for f, z in LOMO_E:
        d = np.minimum(d, unir(elipse(p, (0, f, z), (.050, .036, .042)), hueso(p, (0, f, z), (0, f - .040, z + .100), .022, .008), .02))      # vertebra con su espina
    for a, b in zip(LOMO_E, LOMO_E[1:]): d = unir(d, hueso(p, (0, *a), (0, *b), .020, .020), .02)
    d = unir(d, hueso(p, (0, *LOMO_E[-1]), (0, .27, .66), .040, .045), .04)                                                            # cuello
    for f, zc, a, b in ((.170, .420, .160, .150), (.085, .420, .185, .165), (.0, .425, .195, .168), (-.085, .435, .185, .155), (-.165, .455, .155, .128)):                                     # costillas
        q = p - np.array([0, f, zc]); g = q[..., 1] + .16 * q[..., 2]; r = largo(np.stack([q[..., 0] / a, q[..., 2] / b], -1)); aro = (r - 1) * np.minimum(a, b) * 1.02
        d = unir(d, np.sqrt(aro ** 2 + (g * .95) ** 2) - .0185, .012)
    d = unir(d, hueso(p, (0, .175, .275), (0, -.06, .270), .028, .020), .02)                                                          # esternon
    for s in (1, -1):
        d = unir(d, hueso(p, (0, -.42, .485), (s * .135, -.375, .40), .036, .052), .04)                                                # cadera
        d = unir(d, hueso(p, (0, .19, .52), (s * .135, .19, .40), .028, .036), .03)                                                    # hombros
    return d
def f_pata_e(p, s, fz):
    x = s * P['xp']
    if fz > 0: return nudo(p, (x * 1.03, P['fdel'] - .045, .345), (x * 1.10, P['fdel'], .135), .026, .024)
    return nudo(p, (x * 1.12, P['ftra'] - .015, .345), (x * 1.18, P['ftra'] + .008, .135), .029, .025)
def f_pie_e(p, s, fz):
    x = s * P['xp'] * (1.10 if fz > 0 else 1.18); f0 = P['fdel' if fz > 0 else 'ftra']; d = elipse(p, (x, f0 + .010, .070), (.046, .052, .044))
    for k in (-1.5, -.5, .5, 1.5):                                                                                                            # dedos finos con garras
        a, b = (x + k * .034, f0 + .085 - .008 * k * k, .056), (x + k * .043, f0 + .135 - .010 * k * k, .030)
        d = unir(d, hueso(p, (x + k * .018, f0 + .03, .062), a, .019, .021), .012); d = unir(d, hueso(p, a, b, .021, .017), .008); d = unir(d, hueso(p, b, (b[0], b[1] + .050, .010), .015, .004), .006)
    return d
def f_cola_e(p):  # una vertebra por tramo del esqueleto de la app
    d = np.full(p.shape[:-1], 9.); n = len(COLA) - 1
    for i in range(9):
        k = (i + .5) / 9 * n; j = min(int(k), n - 1); q = np.array(COLA[j]) + (np.array(COLA[j + 1]) - np.array(COLA[j])) * (k - j); u = np.array(COLA[j + 1]) - np.array(COLA[j]); u = u / np.linalg.norm(u); e = .034 - .0012 * i
        d = np.minimum(d, hueso(p, q - u * e * .75, q + u * e * .75, .044 - .0024 * i, .036 - .0024 * i))
    return d
def partes_e(p):
    ex = [restar(np.minimum(f_oreja(p, s), f_oreja(p, s) + .004), elipse((p - oreja(s)[1]) @ oreja(s)[0] / oreja(s)[2], (0, .05, .11), (.100, .085, .19)), .03) for s in (1, -1)]
    return dict(torso=f_torso_e(p), craneo=f_craneo(p), orejas=ex, patas=[f_pata_e(p, s, fz) for fz in (1, -1) for s in (1, -1)], pies=[f_pie_e(p, s, fz) for fz in (1, -1) for s in (1, -1)], cola=f_cola_e(p))
MECHONES = None
def mechones():  # mechones anchos, peinados contra el cuerpo: apenas asoman la punta en el contorno
    out = []; base = lambda q: unir(f_cabeza(q), f_cuerpo(q), .10); k = P['k']; cab = CUELLO_C + (np.array([0, .36, .46]) - CUELLO_C) * k; anca = np.array([0, *P['cadera'][0][1:]])
    def pone(c, u, peina, l, r, alza=.30):
        u = np.array(u, float); u /= np.linalg.norm(u); q = np.array(c, float) + np.linspace(0, .9, 181)[:, None] * u; a = q[np.argmax(base(q) > 0)]
        v = np.array(peina, float); v -= u * (v @ u); v = v / np.linalg.norm(v) + u * alza; v /= np.linalg.norm(v); out.append((a - u * r * .80, a - u * r * .35 + v * l, r))
    for s in (1, -1):
        for a, b in ((-.62, -.30), (-.25, -.42), (.12, -.50)): pone(cab, (s, b, a), (0, -.8, -.75), .135, .062)                          # cachetes
        for a, b in ((-.55, -.35), (-.15, -.55), (.25, -.45)): pone(anca, (s, b, a), (0, -.6, -.9), .140, .070)                         # anca
        pone((0, .0, .42), (s, 0, -.15), (0, -.7, -.9), .130, .062); pone((0, -.05, .42), (s * .75, 0, .6), (s * .2, -1, -.1), .130, .062)
        pone(anca, (s * .38, -1, -.1), (0, -.1, -1), .130, .066)
    return out
def f_mechones(p):
    global MECHONES
    if MECHONES is None: MECHONES = mechones()
    d = np.full(p.shape[:-1], 9.)
    for a, b, r in MECHONES: d = np.minimum(d, hueso(p, a, b, r, .012))
    return d
def campo(p):
    if HUESOS:
        q = partes_e(p); d = q['craneo']
        for o in q['orejas']: d = unir(d, o, .05)
        d = np.minimum.reduce([d, q['torso'], q['cola'], *q['patas'], *q['pies']]); return -unir(-d, p[..., 2], .03)
    d = unir(f_cabeza(p), f_cuerpo(p), .10)
    for s in (1, -1): d = unir(d, f_oreja(p, s), .055)
    d = unir(d, f_cola(p), .07)
    if COBAYO: d = unir(d, f_mechones(p), .045)
    return -unir(-d, p[..., 2] - 0, .05)   # planta de los pies casi plana

def malla():
    v = .016 if BORRADOR else .0120 if COBAYO and 'exportar' in args else .0135 if 'exportar' in args else .0095
    lo, hi = np.array([-.85, -1.25, -.06]), np.array([.85, 1.15, 1.85])
    n = np.ceil((hi - lo) / v).astype(int); xs = [lo[i] + v * np.arange(n[i]) for i in range(3)]
    out = np.empty(n, np.float32)
    for i in range(n[0]):
        g = np.stack(np.meshgrid(np.array([xs[0][i]]), xs[1], xs[2], indexing='ij'), -1); out[i] = campo(g)[0]
    vg = openvdb.FloatGrid(1.); vg.copyFromArray(out)
    pts, tri, quad = vg.convertToPolygons(isovalue=0., adaptivity=0.)
    pts = lo + pts * v
    m = bpy.data.meshes.new('gato'); caras = [tuple(int(i) for i in q) for q in quad] + [tuple(int(i) for i in t) for t in tri]
    m.from_pydata([(p[0], -p[1], p[2]) for p in pts], [], caras); m.update()
    o = bpy.data.objects.new('gato', m); bpy.context.collection.objects.link(o)
    mod = o.modifiers.new('s', 'SMOOTH'); mod.factor = .5; mod.iterations = 3 if HUESOS else 4 if COBAYO else 6
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.modifier_apply(modifier='s'); bpy.ops.object.shade_smooth()
    import bmesh; b = bmesh.new(); b.from_mesh(m); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(m); b.free()
    return o

# ---------- Pintura
def hexa(h): c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
PELO, LOMO, RAYA, CREMA, ROSA, SOMBRA = map(hexa, (0xEBAA70, 0xD08A55, 0xA8643A, 0xFFF4E8, 0xEDA39B, 0xE9C3A2))
def tr(v, a, b): k = np.clip((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k)
def mez(c, d, k): return c + (d - c) * np.clip(k, 0, 1)[..., None]
_t = np.random.default_rng(7).random((64, 64, 64))
def ruido(p, e):
    q = p * e + 31.7; i = np.floor(q).astype(int); g = q - i; g = g * g * (3 - 2 * g); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (g[:, 0] if a else 1 - g[:, 0]) * (g[:, 1] if b else 1 - g[:, 1]) * (g[:, 2] if c else 1 - g[:, 2])
                r = r + w * _t[(i[:, 0] + a) % 64, (i[:, 1] + b) % 64, (i[:, 2] + c) % 64]
    return r - .5
def pintar_shiba(p, nor, h, dh, db, dc, do, cab, t, cola, r1, r2, sombra):
    # Capas: 0 lomo, 1 fuego (el borde anaranjado entre el pelo y la crema), 2 crema, 3 y 4 adentro de las orejas, 5 sombra
    n = len(p); x, f, z = p.T; hx, hf, hz = h.T; ax = np.abs(hx); capas = np.zeros((n, 6)); zl = P['cuerpo'][1][1]
    capas[:, 0] = np.maximum(tr(z, zl + .0, zl + .24) * (1 - cab) * (1 - cola), np.maximum(tr(hz - .25 * hf, .15, .95), tr(-hf, .1, .8) * .7) * cab) * (.9 + .5 * r1)
    capas[:, 0] = np.maximum(capas[:, 0], .55 * cola * (1 - tr(t, .1, .5)))
    # Cara: los cachetes y el hocico claros; el color baja por el medio hasta la nariz
    limite = np.interp(ax, [0, .10, .22, .42, .62, .80, .95, 1.2], [-.27, -.24, -.06, -.13, -.11, -.16, -.38, -.7]) + .05 * r1 + .03 * r2
    def zona(ancho, corrido): # ancho: que tan difuso. corrido: cuanto se agranda
        cara = tr(limite + corrido - hz, -ancho, ancho) * tr(hf, .02 - corrido, .30 - corrido) * cab
        cara = np.maximum(cara, tr(-hz, .56 - corrido, .80) * tr(hf, -.35, .0) * cab)
        ceja = np.maximum(*[1 - tr(np.sqrt(((hx - s * .33) / .150) ** 2 + ((hz - .285 + .10 * (hx * s - .33)) / .085) ** 2), 1 - 4 * ancho + 3 * corrido, 1 + 3 * ancho + 3 * corrido) for s in (1, -1)]) * tr(hf, .2, .5) * cab
        pecho = tr(nor[:, 1] - nor[:, 2] * .30 + .35 * r1, .15 - corrido, .55) * tr(f, .10 - corrido, .22) * tr(z, .10, .2) * (1 - tr(np.abs(x), .15 + corrido, .24 + corrido))
        panza = tr(-nor[:, 2] + .25 * r1, .10 - corrido, .55) * tr(z, .12, .2)
        nalga = tr(-nor[:, 1] - .6 * nor[:, 2] + .3 * r1, .45 - corrido, .95) * (1 - tr(z, .40, .52)) * (f < -.3)
        adentro = tr(-nor[:, 0] * np.sign(x), .15 - corrido, .7) * (1 - tr(z, .25, .36))
        alto = np.where(f > 0, .165, .150) + corrido * .6
        medias = 1 - tr(z + .05 * r1, alto - .03, alto + .05)
        cuerpo = np.maximum.reduce([pecho, panza, nalga, adentro, medias]) * (1 - cab) * (1 - cola)
        rabo = np.maximum(tr(t + .06 * r1, .74 - corrido, .92), .0) * cola
        return np.maximum.reduce([cara, ceja, cuerpo, rabo])
    capas[:, 1] = zona(.10, .14) * .9; capas[:, 2] = zona(.045, 0) * (1 - .08 * (.5 + r2))
    for s in (1, -1):
        g, base, e = oreja(s); a = (p - base) @ g / e
        w = np.clip((a[:, 2] + .05) / .29, 0, 1); borde = np.abs(a[:, 0]) / (.142 * np.sqrt(np.clip(1 - w ** 1.7, 0, 1)) + .001)
        d = (1 - tr(borde, .60, 1.05)) * tr(nor @ g[:, 1], .05, .4) * tr(a[:, 1], -.06, -.02) * tr(dh, .004, .03) * (np.abs(a[:, 0]) < .2) * (a[:, 2] < .33) * (a[:, 2] > -.1) * (a[:, 1] < .12)
        capas[:, 3] = np.maximum(capas[:, 3], d); capas[:, 4] = np.maximum(capas[:, 4], d * (1 - tr(a[:, 2], .0, .16)) * .7)
    oc = tr(.09 - np.abs(dh - db), .0, .09) * tr(-nor[:, 2] + .35, .0, .8)
    k = (1 - .20 * oc) * (1 + .07 * r2 + .08 * r1); capas[:, 5] = k / 1.25; c = np.tile(hexa(0xE08D48), (n, 1))
    for i, col in enumerate((0xC77436, 0xF0B878, 0xFFF6EA, 0xF6DCC4, 0xD9A083)): c = mez(c, hexa(col), capas[:, i])
    return c * k[:, None], capas
def pintar_esqueleto(p, nor, h, r1, r2):
    # Capas: 0 hueso gastado, 1 oscuro (cuencas, grieta y adentro de las orejas), 2 hueso claro, 5 sombra
    n = len(p); hx, hf, hz = h.T; q = partes_e(p); capas = np.zeros((n, 6)); cab = tr(np.minimum(q['torso'], np.minimum.reduce(q['patas'])) - np.minimum(q['craneo'], np.minimum(*q['orejas'])), -.02, .02)
    diente = tr(.006 - f_dientes(p), -.004, .004) * cab; adentro = np.minimum(np.minimum(cuenca(p, 1), cuenca(p, -1)), hueco_nariz(p))
    capas[:, 2] = np.maximum(tr(nor[:, 2] + .35 * r1, .1, 1.) * .55, diente); capas[:, 0] = np.clip(tr(-nor[:, 2] + .6 * r1 + .4 * r2, -.3, .8) * .8 + 1.3 * np.maximum(r1 + .5 * r2 - .12, 0), 0, 1) * (1 - diente)
    hondo = (1 - tr(adentro, .002, .030)) * tr(hf, .0, .12) * cab * (1 - diente)   # las cuencas y la nariz, negras
    boca = (1 - tr(tajo(p), -.004, .010)) * tr(hf, .2, .4) * (1 - diente) * cab
    sutura = (1 - tr(np.abs(hx - .030 * np.sin(hf * 17) - .018 * np.sin(hf * 41)), .008, .026)) * tr(hz, .30, .45) * tr(hf, -.75, -.6) * .75 * cab                                # la union de los huesos, arriba
    for pts in ([(.18, .62), (.30, .46), (.27, .34), (.42, .18)], [(-.34, .20), (-.44, .02), (-.38, -.10)]):                                                                     # rajaduras
        for a, b in zip(pts, pts[1:]):
            a, b = np.array(a), np.array(b); w = np.stack([hx, hf], -1) - a; t = np.clip(w @ (b - a) / ((b - a) @ (b - a)), 0, 1); sutura = np.maximum(sutura, (1 - tr(largo(w - t[:, None] * (b - a)), .008, .028)) * tr(hz, .3, .5) * .8 * cab)
    capas[:, 1] = np.maximum(np.maximum(hondo, boca), sutura)
    capas[:, [0, 2]] *= 1 - capas[:, 1:2]
    for s in (1, -1):
        g, base, e = oreja(s); a = (p - base) @ g / e; w = np.clip((a[:, 2] + .05) / .33, 0, 1); borde = np.abs(a[:, 0]) / (.135 * np.sqrt(np.clip(1 - w ** 1.7, 0, 1)) + .001)
        capas[:, 3] = np.maximum(capas[:, 3], (1 - tr(borde, .62, .95)) * tr(nor @ g[:, 1], .0, .4) * tr(a[:, 1], -.07, -.03) * tr(f_craneo(p), .002, .03) * (np.abs(a[:, 0]) < .22) * (a[:, 2] < .36) * (a[:, 1] < .12))
    k = 1 + .05 * r1 + .05 * r2; capas[:, 5] = k / 1.25; c = np.tile(hexa(0xDCCFB2), (n, 1))
    for i, col in enumerate((0xA48E6A, 0x17110F, 0xF3E9D2, 0x4A3B36)): c = mez(c, hexa(col), capas[:, i])
    return c, capas
def pintar_pibble(p, nor, h, dh, db, dc, cab, t, cola, r1, r2, k):
    # Capas: 0 lomo, 1 hocico oscuro y ombligo, 2 pecho claro, 3 adentro de las orejas, 4 panza y patitas rosadas, 5 sombra
    n = len(p); x, f, z = p.T; hx, hf, hz = h.T; capas = np.zeros((n, 6)); zl = P['cuerpo'][1][1]
    capas[:, 0] = np.maximum(tr(z, zl + .02, zl + .26) * (1 - cab) * (1 - cola), np.maximum(tr(hz - .2 * hf, .25, 1.) * .8, tr(-hf, .1, .8) * .6) * cab) * (.9 + .5 * r1)
    hoc = largo(np.stack([hx / .60, (hz + .36) / .40], -1)) + .10 * r1; capas[:, 1] = (1 - tr(hoc, .45, 1.15)) * tr(hf, .45, .85) * cab
    for s in (1, -1): capas[:, 1] = np.maximum(capas[:, 1], .55 * (1 - tr(largo(np.stack([(hx - s * .46) / .25, (hz - .03) / .24], -1)), .45, 1.1)) * tr(hf, .3, .5) * cab)   # contorno de los ojos
    abajo = tr(-nor[:, 2] + .15 * r1, .05, .75) * (1 - cab) * (1 - cola) * tr(z, .05, .08)
    capas[:, 2] = np.maximum(tr(nor[:, 1] - .2 * nor[:, 2] + .3 * r1, .35, .85) * tr(f, .22, .34) * (1 - tr(np.abs(x), .08, .17)) * tr(z, .2, .3) * (1 - cab), abajo * .8)
    capas[:, 4] = np.maximum(abajo * (1 - tr(largo(np.stack([x / .26, (f + .12) / .30], -1)), .35, 1.05)) * .95, (1 - tr(z + .03 * r1, .030, .085)) * (1 - cab) * .55)
    capas[:, 1] = np.maximum(capas[:, 1], (1 - tr(largo(np.stack([x / .030, (f + .16) / .022], -1)), .6, 1.2)) * (nor[:, 2] < -.3) * (z < .25) * (1 - cab) * .8)
    capas[:, 0] = np.maximum(capas[:, 0], tr(dh - np.minimum(f_oreja(p, 1), f_oreja(p, -1)), .0, .03))   # orejas mas oscuras
    for s in (1, -1):
        c, r, g = hoja(s); a = (p - c) @ g; capas[:, 3] = np.maximum(capas[:, 3], tr(-s * (nor @ g[:, 0]), .1, .6) * (1 - tr(largo(a / np.array(r) * [0, 1, 1]), .5, .9)) * (largo(a / np.array(r)) < 1.3) * tr(dh, .0, .02))
    capas[:, 5] = k / 1.25; c = np.tile(hexa(0xE9D9CB), (n, 1))
    for i, col in enumerate((0xD5BFB0, 0x75605C, 0xF8EEE4, 0xDCA79F, 0xEBB3AC)): c = mez(c, hexa(col), capas[:, i])
    return c * k[:, None], capas
def pintar_cobayo(p, nor, h, dh, db, dc, do, cab, r1, r2, k):
    # Blanco de base. Capas: 0 mancha, 1 mancha mas oscura, 2 blanco crema abajo, 3 piel rosada, 4 piel oscura de las orejas, 5 sombra
    n = len(p); X, F, Z = p.T; x, f, z = loc(p).T; ax = np.abs(x); capas = np.zeros((n, 6)); rr = .022 * r1
    # Cara: una mancha a cada lado con el ojo y la oreja adentro; en el medio el blanco baja angosto por la frente y se abre en el hocico
    franja = np.interp(z, [.30, .38, .46, .54, .62, .71, .80, .87], [.150, .138, .128, .122, .108, .086, .060, .030]) + .13 * tr(f, .66, .80)
    arriba = np.maximum(franja - .75 * np.clip(.47 - f, 0, 1), .070 - .38 * np.clip(f - .05, 0, 1)); franja = franja + (arriba - franja) * tr(z, .68, .78) * (f < .55)   # en la coronilla el marron cruza, y atras vuelve a aparecer el blanco
    piso = np.where(x < 0, .335, .05) + .10 * tr(f, .45, .70)                                                  # de un lado termina en el cachete; del otro sigue por el hombro hasta la pata
    fin = np.where(x < 0, .07, .01) - .06 * tr(z, .6, .8) + .10 * tr(-z, -.35, -.1)
    cara = tr(ax + rr - franja, -.008, .016) * tr(z + rr - piso, -.010, .018) * tr(f + rr - fin, -.010, .018)
    anca = tr(-F / abs(P['cadera'][0][1]) * .43 + .28 * (Z - .4) + rr + .05 * np.sin(X * 7 + .6), .405, .430) * tr(Z + .25 * np.maximum(-F - .5, 0) + rr, .245, .265)   # la mancha de atras
    capas[:, 0] = np.maximum(cara, anca); capas[:, 1] = capas[:, 0] * (.55 * tr(Z, .55, .85) + .25 * r1).clip(0, 1)
    capas[:, 2] = tr(-nor[:, 2] + .4 * r1, .0, .9) * .7 * (1 - capas[:, 0])
    pies = np.maximum(*[(1 - tr(largo(np.stack([(np.abs(X) - P['xp'] * c) / .12, (F - P[q] - .06) / .19], -1)), .88, 1.)) for c, q in ((1.10, 'fdel'), (1.18, 'ftra'))]); unas = np.maximum(*[tr(F - P[q], a, a + .018) * (1 - tr(F - P[q], .25, .27)) for q, a in (('fdel', .148), ('ftra', .172))])
    piel = (1 - tr(Z + .03 * r1, .058, .080)) * pies * (1 - .80 * unas)                                        # patitas rosadas con las uñas claras
    nar = np.interp(z, [.40, .43, .47, .52, .548, .575, .60], [.020, .020, .021, .032, .056, .054, .030]); trompa = (1 - tr(ax + .25 * rr - nar, -.008, .014)) * tr(z, .400, .418) * (1 - tr(z + .2 * rr, .580, .606)) * tr(f, .76, .80)
    halo = (1 - tr(largo(np.stack([x / .10, (z - .56) / .075], -1)), .45, 1.1)) * tr(f, .76, .80) * .35; piel = np.maximum(piel, np.maximum(trompa * .92, halo))   # nariz en V y el surco hasta la boca
    for s in (1, -1):
        a, b, c = petalo(p, s); e = (do < .008) * tr(dh, .006, .028) * (x * s > 0); frente = tr(c, -.004, .010); borde = largo(np.stack([(a - .072) / .128, b / .086], -1))
        capas[:, 4] = np.maximum(capas[:, 4], e); piel = np.where(e > 0, np.maximum(piel, e * frente * (1 - tr(borde, .45, .88)) * (1 - tr(b, -.005, .05) * .85) * .85), piel)
    capas[:, 3] = piel; capas[:, 4] = np.clip(capas[:, 4] - capas[:, 3], 0, 1); capas[:, :3] *= 1 - np.clip(capas[:, 3:4], 0, 1); capas[:, 5] = k / 1.25; c = np.tile(hexa(0xFCF6EF), (n, 1))
    for i, col in enumerate((0xD3A870, 0xB0763F, 0xF3E6D6, 0xDB9C95, 0x5A4441)): c = mez(c, hexa(col), capas[:, i])
    return c * k[:, None], capas
def pintar(o):
    m = o.data; n = len(m.vertices); v = np.empty(n * 3); m.vertices.foreach_get('co', v); v = v.reshape(-1, 3); p = v * [1, -1, 1]
    nor = np.empty(n * 3); m.vertices.foreach_get('normal', nor); nor = nor.reshape(-1, 3) * [1, -1, 1]
    r1, r2 = ruido(p, 5), ruido(p + 9, 13); q = p + np.stack([ruido(p + 3, 6), ruido(p + 5, 6), ruido(p + 7, 6)], -1) * .075
    dh, db, dc = f_cabeza(p), f_cuerpo(p), f_cola(p); do = np.minimum(f_oreja(p, 1), f_oreja(p, -1))
    cab = tr(np.minimum(db, dc) - np.minimum(dh, do), -.05, .05)
    x, f, z = q.T; h = (q - C) / RC; hx, hf, hz = h.T
    c = np.tile(PELO, (n, 1)); capas = np.zeros((n, 6))
    # Lomo y coronilla mas oscuros, como con aerografo
    zl = P['cuerpo'][1][1]
    k = 1 - (1 - tr(z, zl + .02, zl + .25) * (1 - cab) * .9 - tr(hz - .35 * hf, .1, .95) * cab * .9) * (1 - tr(-hf, .1, .8) * cab * .5)
    c = mez(c, LOMO, k); capas[:, 0] = k
    # Rayas del cuerpo: cortas, borrosas, ninguna igual a la otra
    ry = np.zeros(n)
    for fc, inc, an, zb, fu, s in [(-.52, .20, .030, .36, .8, 0), (-.34, .10, .038, .30, .95, 0), (-.13, -.04, .030, .40, .8, 1), (-.10, .10, .036, .33, .9, -1), (.09, .02, .028, .42, .7, 0)]:
        fc = fc * (abs(P['cuerpo'][0][0]) / .40)
        k = (1 - tr(np.abs(f - fc - inc * (z - zl) - .05 * r1), an * .35, an * 1.5)) * tr(z, zb + zl - .43, zb + zl - .28)
        if s: k = k * tr(x * s, -.05, .06)
        ry = np.maximum(ry, k * fu)
    ry *= (1 - cab) * tr(dc - db, -.02, .04)
    # Patas: un par de pulseras
    for s, fz, zc, fu in [(1, 1, .235, .75), (-1, 1, .275, .6), (-1, 1, .195, .5), (1, -1, .25, .7), (-1, -1, .21, .65)]:
        cerca = (1 - tr(np.abs(f - (P['fdel'] if fz > 0 else P['ftra'])), .14, .24)) * tr(x * s, .0, .05)
        ry = np.maximum(ry, (1 - tr(np.abs(z - zc - .12 * (np.abs(x) - P['xp'])), .008, .036)) * cerca * fu * tr(np.abs(nor[:, 0]) + np.maximum(nor[:, 1] * fz, 0) * .5, .15, .6) * (1 - cab))
    # Cola: anillos
    t = np.argmin(np.stack([largo(p - k) for k in COLA], -1), -1) / (len(COLA) - 1); cola = tr(db - dc, .0, .05)
    ti = np.stack([largo(p - k) for k in COLA], -1); w = np.exp(-(ti / .035) ** 2) + 1e-12; t = (w * np.arange(len(COLA))).sum(-1) / w.sum(-1) / (len(COLA) - 1)
    for a, fu in [(.24, .7), (.42, .85), (.60, .8)]: ry = np.maximum(ry, (1 - tr(np.abs(t - a - .05 * r1), .018, .062)) * cola * fu)
    # Cabeza: tres rayitas desparejas en la frente y dos en cada cachete
    for xc, zc, l, an, inc, fu in [(-.20, .66, .26, .034, -.12, .85), (.045, .74, .22, .030, .03, .7), (.29, .63, .28, .036, .16, .9)]:
        k = (1 - tr(np.abs(hx - xc - inc * (hz - zc)), an * .5, an * 2.4)) * (1 - tr(np.abs(hz - zc), l * .45, l)) * tr(hf, -.15, .15)
        ry = np.maximum(ry, k * fu * cab)
    for s, zc, fu in [(1, -.02, .75), (1, -.27, .6), (-1, -.06, .75), (-1, -.30, .5)]:
        k = (1 - tr(np.abs(hz - zc - .22 * (hx * s - .8)), .02, .075)) * tr(hx * s, .70, .88) * tr(hf, -.45, -.1) * (1 - tr(hf, .35, .6))
        ry = np.maximum(ry, k * fu * cab)
    # Nuca: la linea del lomo sube y se abre en dos
    for xc, inc, an, fu in [(.0, .0, .05, .55), (-.30, -.25, .045, .7), (.33, .30, .05, .6)]:
        k = (1 - tr(np.abs(hx - xc - inc * hz - .06 * r1), an * .5, an * 2.2)) * tr(-hf, .1, .4) * tr(hz, -.35, -.05) * (1 - tr(hz, .5, .8))
        ry = np.maximum(ry, k * fu * cab)
    # Lomo: una franja despareja a lo largo de la columna
    ry = np.maximum(ry, (1 - tr(np.abs(x + .03 * r1), .015, .085 + .05 * r2)) * tr(nor[:, 2], .5, .9) * (1 - cab) * tr(dc - db, -.02, .04) * .6)
    k = ry * (1 - .6 * tr(do * -1 + dh, .0, .03)); c = mez(c, RAYA, k); capas[:, 1] = k
    # Crema: mancha de la cara corrida hacia un lado, cachetes, pecho, panza, medias desparejas y punta de la cola
    eje = .045 + .10 * hz
    ancho = .07 + .055 * tr(hz, .55, .1) + .50 * tr(hz, .06, -.38) + .10 * r1
    cara = (1 - tr(np.abs(hx - eje) - ancho, -.05, .10)) * tr(hf, .0, .35) * (1 - tr(hz, .42, .66)) * cab
    cara = np.maximum(cara, tr(-hz, .52, .80) * tr(hf, -.35, .1) * cab)
    pecho = tr(nor[:, 1] * .9 - nor[:, 2] * .35 + .4 * r1, .28, .72) * tr(f, P['cuerpo'][2][0] - .02, P['cuerpo'][2][0] + .14) * tr(z, .13, .22) * (1 - tr(np.abs(x), .10, .20))
    panza = tr(-nor[:, 2], .35, .85) * tr(z, .15, .22) * tr(f, P['ftra'] + .08, P['ftra'] + .18)
    alto = np.where(p[:, 1] > 0, np.where(x > 0, .150, .098), np.where(x > 0, .0, .125))
    medias = 1 - tr(z + .05 * r1, alto - .02, alto + .03)
    k = np.maximum(cara, np.maximum(np.maximum(pecho, panza), medias) * (1 - cab)); k = np.maximum(k, tr(t + .06 * r1, .80, .88) * cola)
    k = k * (1 - .10 * (.5 + r2)); c = mez(c, CREMA, k); capas[:, 2] = k
    # Interior de las orejas
    for s in (1, -1):
        g, base, e = oreja(s); a = (p - base) @ g / e
        w = np.clip((a[:, 2] + .06) / .36, 0, 1); borde = np.abs(a[:, 0]) / (.150 * np.sqrt(np.clip(1 - w ** 1.7, 0, 1)) + .001)
        d = (1 - tr(borde, .62, 1.05)) * tr(nor @ g[:, 1], .05, .4) * tr(a[:, 1], -.06, -.02) * tr(dh, .004, .03) * (np.abs(a[:, 0]) < .22) * (a[:, 2] < .4) * (a[:, 2] > -.1) * (a[:, 1] < .12)
        e2 = d * (1 - tr(a[:, 2], .02, .20)) * .55; c = mez(c, ROSA, d); c = mez(c, hexa(0xD97F78), e2)
        capas[:, 3] = np.maximum(capas[:, 3], d); capas[:, 4] = np.maximum(capas[:, 4], e2)
    # Sombra pintada bajo la cabeza y en la union de las patas; variacion suave del pelo
    oc = tr(.09 - np.abs(dh - db), .0, .09) * tr(-nor[:, 2] + .35, .0, .8)
    k = (1 - .20 * oc) * (1 + .07 * r2 + .08 * r1); c = c * k[:, None]; capas[:, 5] = k / 1.25
    if PERRO: c, capas = pintar_shiba(p, nor, h, dh, db, dc, do, cab, t, cola, r1, r2, k)
    if PIBBLE: c, capas = pintar_pibble(p, nor, (p - C) / RC, dh, db, dc, cab, t, cola, r1, r2, k)
    if COBAYO: c, capas = pintar_cobayo(p, nor, (p - C) / RC, dh, db, dc, do, cab, r1, r2, k)
    if HUESOS: c, capas = pintar_esqueleto(p, nor, (p - C) / RC, r1, r2)
    a = m.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([np.clip(c, 0, 1), np.ones((n, 1))], 1).ravel())
    return p, nor, capas

# ---------- Materiales y detalles
def material(nombre, color=None, luz=.0):
    m = bpy.data.materials.new(nombre); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = .85; b.inputs['Specular IOR Level'].default_value = .15
    if color is None:
        n = t.nodes.new('ShaderNodeVertexColor'); n.layer_name = 'Color'; t.links.new(n.outputs['Color'], b.inputs['Base Color'])
        t.links.new(n.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = luz
    else: b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Emission Color'].default_value = (*color, 1); b.inputs['Emission Strength'].default_value = luz
    return m
def objeto(nombre, mat):
    o = bpy.context.object; o.name = nombre; o.data.materials.append(mat); bpy.ops.object.shade_smooth(); return o
FACCIONES = {  # ojos: x, alto. nariz: alto, medidas. boca: por lado, puntos x, alto
    'S': dict(ojos=(.415, -.015), nariz=(-.20, (.066, .040, .046)), hocico=-.44, boca=[[(s * a * k, zz) for k, zz in ((0, -.33), (.06, -.43), (.5, -.475), (1, -.415))] for s, a in ((1, .17), (-1, .155))]),
    'P': dict(ojos=(.475, .035), nariz=(-.135, (.088, .046, .056)), hocico=-.47, boca=[[(0, -.28), (0, -.40)], [(0, -.40), (.10, -.425), (.22, -.49), (.315, -.60)], [(0, -.40), (-.10, -.425), (-.22, -.49), (-.305, -.585)]]),
    'C': dict(ojos=(.47, .35), bulto=.62, fuera=.18, nariz=(-.13, (.001, .001, .001)), color=0xCB8C88, hocico=-.60, boca=[[(-.17, -.565), (-.09, -.60), (0, -.585), (.09, -.60), (.18, -.57)]]),
}
def detalles_shiba(en_cara):
    FA = FACCIONES[VAR]; r = P['ojo']; t3 = lambda q: [round(float(q[0]), 4), round(float(q[2]), 4), round(float(-q[1]), 4)]; anclas = dict(ojos=[], ojo=r, bigotes=[], boca=[]); negro = material('ojo', hexa(0x17100E))
    def bola(l, d, m=negro):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=1); objeto('bola', m).matrix_world = Matrix.Translation(l) @ d
    for s in (1, -1):
        l, n = en_cara(s * FA['ojos'][0], FA['ojos'][1]); n = (n + Vector((0, -1, 0)) * .6).normalized(); anclas['ojos'].append([t3(l), t3(n)])
        bola(l - n * r * (.1 - FA.get('fuera', 0)), n.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Diagonal((r * .95, r * 1.08, r * FA.get('bulto', .34), 1)))
    l, n = en_cara(0, FA['nariz'][0]); anclas['nariz'] = t3(l); anclas['hocico'] = [t3(v) for v in en_cara(0, FA['hocico'])]; bola(l, Matrix.Diagonal((*FA['nariz'][1], 1)), material('nariz', hexa(FA['color'])) if 'color' in FA else negro)
    if COBAYO:  # orificios de la nariz y labio de abajo
        k = P['k']; anclas['orificios'] = []
        for s in (1, -1):
            o, n = en_cara(s * .088, -.128); anclas['orificios'].append([t3(o), t3(n)]); bola(o, Matrix.Rotation(-s * .62, 4, 'Y') @ Matrix.Diagonal((.023 * k, .007, .0085 * k, 1)), material('orificio', hexa(0x6E3C40)))
        bola(en_cara(0, -.635)[0], Matrix.Diagonal((.030 * k, .013 * k, .014 * k, 1)), material('labio', hexa(0xCB8C88)))
        anclas['surco'] = [t3(en_cara(0, zz)[0]) for zz in (-.19, -.30, -.42, -.56)]
    for lado in FA['boca']:
        pts = [en_cara(*q)[0] + Vector((0, -.002, 0)) for q in lado]; anclas['boca'].append([t3(q) for q in pts])
        c = bpy.data.curves.new('boca', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = .0055; sp = c.splines.new('POLY'); sp.points.add(len(pts) - 1); c.materials.append(negro)
        for i, q in enumerate(pts): sp.points[i].co = (*q, 1)
        bpy.context.collection.objects.link(bpy.data.objects.new('boca', c))
    return anclas
def bigotes(arbol, B, e, lista):
    out = []
    for s in (1, -1):
        for hf, hz, az, lar in lista:
            a = B(C + RC * [s * 2.2, hf, hz]); l, n, *_ = arbol.ray_cast(a, Vector((-s, 0, 0))); d = Vector((s * math.cos(az), -.16, math.sin(az))).normalized()
            out.append([[round(float(q[0]), 4), round(float(q[2]), 4), round(float(-q[1]), 4)] for q in (l - d * .02, l + d * lar * .5 + Vector((0, 0, .010)), l + d * lar - Vector((0, 0, .010)))])
    return out
def detalles(gato):
    arbol = BVHTree.FromObject(gato, bpy.context.evaluated_depsgraph_get()); B = lambda q: Vector((q[0], -q[1], q[2]))
    def en_cara(hx, hz):
        a = B(C + RC * [hx, 2.2, hz]); lugar, nor, *_ = arbol.ray_cast(a, Vector((0, 1, 0))); return lugar, nor
    if VAR in FACCIONES:
        a = detalles_shiba(en_cara)
        if COBAYO: a['bigotes'] = bigotes(arbol, B, 1, ((.72, -.20, .42, .17), (.70, -.29, .20, .23), (.69, -.38, .0, .26), (.68, -.47, -.22, .24), (.66, -.57, -.45, .18)))
        return a
    if HUESOS:  # sin ojos, nariz ni boca: la cara es el hueso
        t3 = lambda q: [round(float(q[0]), 4), round(float(q[2]), 4), round(float(q[1]), 4)]
        return dict(ojos=[[t3(frente(s * .41, .02)), [s * .36, .02, .93]] for s in (1, -1)], ojo=P['ojo'], nariz=t3(frente(0, -.235)), hocico=[t3(frente(0, Z_BOCA)), [0, 0, 1]], boca=[], bigotes=[])
    negro, nariz, boca, blanco = material('ojo', hexa(0x17100E)), material('nariz', hexa(0xE77F7C), .12), material('boca', hexa(0x6E3A30)), material('bigote', hexa(0xFFFAF2), .35)
    r = P['ojo']; anclas = dict(ojos=[], ojo=r, bigotes=[], boca=[])
    t3 = lambda q: [round(float(q[0]), 4), round(float(q[2]), 4), round(float(-q[1]), 4)]
    for s in (1, -1):
        l, n = en_cara(s * .415, -.045); bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=20, radius=1)
        o = objeto('ojo', negro); n = (n + Vector((0, -1, 0)) * .6).normalized(); anclas['ojos'].append([t3(l), t3(n)])
        o.matrix_world = Matrix.Translation(l - n * r * .10) @ n.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Diagonal((r * .95, r * 1.08, r * .34, 1))
    e = RC[0] / .52; l, n = en_cara(.0, -.255); anclas['nariz'] = t3(l); anclas['hocico'] = [t3(v) for v in en_cara(0, -.40)]
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=1); o = objeto('nariz', nariz)
    for v in o.data.vertices: v.co.x *= .72 + .42 * v.co.z   # triangulito redondeado
    o.matrix_world = Matrix.Translation(l) @ Matrix.Diagonal((.036 * e, .022 * e, .021 * e, 1))
    def trazo(pts, g, mat, nombre, punta=False):
        c = bpy.data.curves.new(nombre, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = g; c.bevel_resolution = 4; c.use_fill_caps = True
        sp = c.splines.new('NURBS'); sp.points.add(len(pts) - 1); sp.use_endpoint_u = True; sp.order_u = 3
        for i, q in enumerate(pts): sp.points[i].co = (*q, 1); sp.points[i].radius = 1 - .9 * i / (len(pts) - 1) if punta else (.55 if i in (0, len(pts) - 1) else 1)
        o = bpy.data.objects.new(nombre, c); bpy.context.collection.objects.link(o); c.materials.append(mat)
    # Boca: dos comas chicas y un poco torcidas
    for s, a in ((1, .125), (-1, .105)):
        pts = [en_cara(s * a * k, zz)[0] + Vector((0, -.002, 0)) for k, zz in ((0, -.345), (.25, -.405), (.7, -.415), (1, -.375 if s > 0 else -.385))]
        trazo(pts, .0055 * e, boca, 'boca'); anclas['boca'].append([t3(q) for q in pts])
    if HUESOS:  # sonrisa de calavera: una linea ancha con dientes marcados, y sin bigotes
        anclas['boca'] = []; linea = lambda u: (-.50 + .085 * abs(u) ** 2.2)
        for us in ([-1, -.66, -.33, 0], [0, .33, .66, 1]): anclas['boca'].append([t3(en_cara(.30 * u, linea(u))[0] + Vector((0, -.003, 0))) for u in us])
        for u in (-.72, -.36, 0, .36, .72): anclas['boca'].append([t3(en_cara(.30 * u, linea(u) + v)[0] + Vector((0, -.003, 0))) for v in (.060, .0, -.060)])
        return anclas
    for s in (1, -1):
        for hz, az, lar in ((-.20, .16, .25), (-.31, -.02, .28), (-.42, -.22, .24)):
            a = B(C + RC * [s * 2.2, .42, hz]); l, n, *_ = arbol.ray_cast(a, Vector((-s, 0, 0)))
            d = Vector((s * math.cos(az), -.10, math.sin(az))).normalized(); lar *= e * (1.06 if s > 0 else .97)
            pts = [l - d * .02, l + d * lar * .5 + Vector((0, 0, .012)), l + d * lar - Vector((0, 0, .012))]; anclas['bigotes'].append([t3(q) for q in pts])
            trazo(pts, .0085 * e, blanco, 'bigote', True)
    return anclas

# ---------- Esqueleto y exportacion
ESPINA = [-.50, -.30, -.10, .10, .30]
SEG = 9
def exportar(o, p, nor, capas, anclas):
    import json, base64
    n = len(p); b = P['cuerpo']; z = p[:, 2]; f = p[:, 1]
    cuello = hueso(p, (0, *b[2][:2]), tuple(C + RC * [0, -.25, -.45]), b[2][2] * .92, RC[0] * .42)
    torso = np.minimum(np.minimum(hueso(p, (0, *b[0][:2]), (0, *b[1][:2]), b[0][2], b[1][2]), hueso(p, (0, *b[1][:2]), (0, *b[2][:2]), b[1][2], b[2][2])), cuello)
    dh = f_cabeza(p); do = [f_oreja(p, 1), f_oreja(p, -1)]; dt = f_cola(p)
    hombros, pies = [], []; dp = []
    for fz in (1, -1):
        for s in (1, -1):
            x = s * P['xp']; r = P['pata']
            if fz > 0:
                S, F = (x * 1.02, P['fdel'] - .05, P['hombro']), (x * 1.10, P['fdel'], .10)
                d = np.minimum(hueso(p, S, F, r * 1.25, r * .96), elipse(p, (x * 1.10, P['fdel'] + .045, .062), (r, r * 1.28, .078)))
            else:
                m = P['muslo']; S, F = (x * 1.12, P['ftra'] - .02, .33), (x * 1.18, P['ftra'] + .01, .10)
                d = np.minimum(np.minimum(hueso(p, S, F, r * 1.12, r * .96), elipse(p, (x * 1.18, P['ftra'] + .055, .062), (r, r * 1.28, .078))), elipse(p, (s * (P['xp'] + .035), P['ftra'] - .01, m[2] + .06), (m[0] * .72, m[1], m[2])))
            hombros.append(S); pies.append(F); dp.append((d, S[2]))
    # Orden de huesos: 5 de lomo, cabeza, 2 orejas, 4 patas, 4 pies, SEG de cola
    W = np.zeros((n, 5 + 1 + 2 + 4 + 4 + SEG)); g = lambda d, s: np.exp(-np.clip(d, -.05, 1) / s)
    wt, wh, wc = g(torso, .030), g(np.minimum(dh, np.minimum(*do)), .022), g(dt, .022)
    wp = [g(d, .030) * (1 - tr(z, top - .06, top + .12)) * tr(p[:, 0] * (1 if i % 2 == 0 else -1), -.03, .05) for i, (d, top) in enumerate(dp)]
    wh = wh * (tr(f + .5 * z, .36, .58) if COBAYO else tr(z, .36, .50)); suma = wt + wh + wc + sum(wp)
    e = np.interp(f, ESPINA, range(5)); i0 = np.minimum(e.astype(int), 3); fr = e - i0
    W[np.arange(n), i0] += wt / suma * (1 - fr); W[np.arange(n), i0 + 1] += wt / suma * fr
    ore = [tr(dh - d, .0, .07) for d in do]
    if HUESOS:  # cada parte sigue entera a su hueso: no se dobla
        q = partes_e(p); W[:] = 0; lis = [q['torso'], np.minimum(q['craneo'], np.minimum(*q['orejas'])), q['cola'], *q['patas'], *q['pies']]; k = np.argmin(np.stack(lis, -1), -1)
        W[np.arange(n), i0] += (k == 0) * (1 - fr); W[np.arange(n), i0 + 1] += (k == 0) * fr; wh, suma, wc = (k == 1) * 1., 1., (k == 2) * 1.
        wp = [((k == 3 + i) * tr(z, .0, .01) + (k == 7 + i) * 1.) for i in range(4)]; ore = [tr(q['craneo'] - d, .0, .07) for d in q['orejas']]
    W[:, 5] = wh / suma * (1 - ore[0]) * (1 - ore[1]); W[:, 6] = wh / suma * ore[0]; W[:, 7] = wh / suma * ore[1]
    for i in range(4):
        k = np.argmin(np.stack([q['pies'][i], q['patas'][i]], -1), -1) if HUESOS else tr(z, .075, .16); W[:, 8 + i] = wp[i] / suma * k; W[:, 12 + i] = wp[i] / suma * (1 - k)
    ti = np.stack([largo(p - k) for k in COLA], -1); w = np.exp(-(ti / .04) ** 2) + 1e-12; t = (w * np.arange(len(COLA))).sum(-1) / w.sum(-1) / (len(COLA) - 1) * SEG - .5
    if HUESOS: t = np.round(t)
    t = np.clip(t, 0, SEG - 1); i0 = np.minimum(t.astype(int), SEG - 2); fr = t - i0
    W[np.arange(n), 16 + i0] += wc / suma * (1 - fr); W[np.arange(n), 17 + i0] += wc / suma * fr
    idx = np.argsort(-W, 1)[:, :4]; pw = np.take_along_axis(W, idx, 1); pw = np.round(pw / pw.sum(1, keepdims=True) * 255); pw[:, 0] += 255 - pw.sum(1)
    m = o.data; m.calc_loop_triangles(); tri = np.empty(len(m.loop_triangles) * 3, np.int32); m.loop_triangles.foreach_get('vertices', tri)
    a = lambda q: q[:, [0, 2, 1]]                          # a los ejes de la app: x, alto, adelante
    tri = tri.reshape(-1, 3)
    b64 = lambda q: base64.b64encode(q.tobytes()).decode()
    paso = lambda q: [round(float(q[0]), 4), round(float(q[2]), 4), round(float(q[1]), 4)]
    datos = dict(vertices=n, espina=ESPINA, alto=float(b[1][1]), cabeza=paso(C), radios=paso(RC), hombros=[paso(q) for q in hombros], pies=[paso(q) for q in pies],
        orejas=[paso(C + RC * ([s * .84, .02, .55] if PIBBLE else [s * .62, -.51, .65]) if PIBBLE or COBAYO else oreja(s)[1]) for s in (1, -1)], cola=[paso(q) for q in COLA], anclas=anclas,
        pos=b64(np.round(a(p) / 2 * 32767).astype('<i2')), nor=b64(np.round(a(nor) * 127).astype('i1')), capas=b64(np.round(np.clip(capas, 0, 1) * 255).astype('u1')),
        huesos=b64(idx.astype('u1')), pesos=b64(pw.astype('u1')), caras=b64(tri.astype('<u4')))
    with open(os.path.join(AQUI, '..', 'src', 'shiba-datos.js' if PERRO else 'esqueleto-datos.js' if HUESOS else 'pibble-datos.js' if PIBBLE else 'cobayo-datos.js' if COBAYO else 'modelo-datos.js'), 'w', encoding='utf8') as h:
        h.write('// Generado por blender/gato.py. No editar a mano.\nexport default ' + json.dumps(datos) + ';\n')

def contorno(gato, g=.016):
    m = bpy.data.materials.new('borde'); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*hexa(0x120D0C), 1); s = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(e.outputs[0], s.inputs[0])
    m.use_backface_culling = True; m.use_backface_culling_shadow = True
    gato.data.materials.append(m); k = gato.modifiers.new('borde', 'SOLIDIFY'); k.thickness = -g; k.offset = -1; k.use_flip_normals = True; k.use_rim = False; k.material_offset = 1
    return k

# ---------- Escena y fotos
def escena():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    s = bpy.context.scene; s.render.engine = 'BLENDER_EEVEE'; s.eevee.taa_render_samples = 24 if BORRADOR else 64
    s.view_settings.view_transform = 'Standard'; s.render.film_transparent = True
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.86, .92, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
    for n, e, a, col, ang in (('sol', 2.5, (42, -14, -32), (1, .955, .89), 28), ('relleno', .55, (60, 0, 130), (.8, .88, 1), 60)):
        l = bpy.data.lights.new(n, 'SUN'); l.energy = e; l.color = col; l.angle = math.radians(ang); o = bpy.data.objects.new(n, l); o.rotation_euler = [math.radians(v) for v in a]; s.collection.objects.link(o)
    c = bpy.data.cameras.new('cam'); o = bpy.data.objects.new('cam', c); s.collection.objects.link(o); s.camera = o
    return s, o
def foto(s, cam, nombre, giro, alto, ancho=2.05, px=700, centro=(0, 0, .74), persp=False):
    # giro: 0 de frente, 90 su perfil izquierdo, 180 de espaldas
    g, a = math.radians(giro), math.radians(alto); d = Vector((math.sin(g) * math.cos(a), -math.cos(g) * math.cos(a), math.sin(a)))
    cam.location = Vector(centro) + d * (5 if persp else 10); cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    cam.data.type = 'PERSP' if persp else 'ORTHO'; cam.data.ortho_scale = ancho; cam.data.angle = 2 * math.atan(ancho / 2 / 5)
    s.render.resolution_x = s.render.resolution_y = px; s.render.filepath = os.path.join(AQUI, 'fotos', f'{VAR}-{nombre}.png'); bpy.ops.render.render(write_still=True)

s, cam = escena(); gato = malla(); datos = pintar(gato); gato.data.materials.append(material('pelaje', luz=.10)); anclas = detalles(gato)
if 'exportar' in args: exportar(gato, *datos, anclas)
borde = contorno(gato)
print('vertices', len(gato.data.vertices))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(AQUI, f'gato-{VAR}.blend'))
px = 420 if BORRADOR else 760
foto(s, cam, 'heroe', -24, 14, px=px, persp=True)
for n, g in (('frente', 0), ('perfil', 90), ('espalda', 180)): foto(s, cam, n, g, 6, px=px)
foto(s, cam, 'app', 35, 50, px=px); foto(s, cam, 'app2', -90, 50, px=px); foto(s, cam, 'app3', 150, 50, px=px)
