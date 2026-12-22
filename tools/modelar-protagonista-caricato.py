"""Protagonista em estilo caricato (v7).

Recria SOMENTE as malhas do protagonista, reaproveitando o esqueleto FK da
v6 (mesmos 43 ossos, mesmos nomes, mesma pose de repouso) para que o rig
procedural do jogo (src/player/protagonist*.js) continue valendo sem
mudancas: IK das pernas e bracos, dedos, nado, sentar, deitar, vara, bussola...

Uso (a partir da raiz do repositorio):
  blender -b modelos/Personagens/Protagonista/Protagonista-v6.blend ^
          --python tools/modelar-protagonista-caricato.py -- --export --render

Opcoes depois do "--":
  --export        grava Protagonista-v20-estudo.blend e protagonista-jogo.glb
  --render [dir]  gera previas PNG (frente, 3/4, perfil, costas, rosto, poses)

Convencoes (iguais as da v6):
  * Toda a geometria e escrita em coordenadas "de mundo" do personagem:
    +X = lado esquerdo dele, -Y = frente, +Z = cima, pes em Z=0, altura ~1,8 m.
  * O objeto-raiz tem escala X = -1 (como na v6); por isso, ao criar o objeto,
    espelhamos X e invertemos o sentido das faces.
  * Tudo e malha skinned (pesos calculados aqui); o jogo classifica as partes
    pelo NOME do no (ver protagonist.js): cabeca/pescoco/gola ficam ocultos na
    1a pessoa; bracos e mangas sempre aparecem.
"""
import bpy, bmesh, math, sys, os, random
from math import pi, sin, cos, sqrt, atan2, exp
from mathutils import Vector as V, Matrix, Quaternion
from mathutils.bvhtree import BVHTree

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
DO_EXPORT = '--export' in ARGS
DO_RENDER = '--render' in ARGS
RENDER_DIR = None
if DO_RENDER:
    i = ARGS.index('--render')
    if i + 1 < len(ARGS) and not ARGS[i + 1].startswith('--'):
        RENDER_DIR = ARGS[i + 1]

BLEND = bpy.data.filepath
PASTA = os.path.dirname(BLEND)
RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(PASTA)))
SAIDA_BLEND = os.path.join(PASTA, 'Protagonista-v20-estudo.blend')
SAIDA_GLB = os.path.join(PASTA, 'protagonista-v20-estudo.glb')
if RENDER_DIR is None:
    RENDER_DIR = os.path.join(PASTA, 'previas-v7')

FRONT = V((0, -1, 0))
UP = V((0, 0, 1))

# ----------------------------------------------------------------------------
# Matematica basica
# ----------------------------------------------------------------------------
def lerp(a, b, t):
    return a + (b - a) * t

def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))

def smooth(e0, e1, x):
    """smoothstep; funciona com e0 > e1 (rampa invertida)."""
    if e0 == e1:
        return 1.0 if x >= e1 else 0.0
    t = clamp((x - e0) / (e1 - e0))
    return t * t * (3 - 2 * t)

def gauss(p, c, sx, sy=None, sz=None):
    sy = sx if sy is None else sy
    sz = sx if sz is None else sz
    return exp(-0.5 * (((p.x - c[0]) / sx) ** 2 + ((p.y - c[1]) / sy) ** 2 + ((p.z - c[2]) / sz) ** 2))

def catmull(points, per=6, closed=False):
    """Catmull-Rom centripeta simples: devolve pontos densos."""
    pts = [V(p) for p in points]
    if len(pts) < 3:
        return pts
    out = []
    n = len(pts)
    rng = range(n) if closed else range(n - 1)
    for i in rng:
        p0 = pts[(i - 1) % n] if (closed or i > 0) else pts[0] * 2 - pts[1]
        p1 = pts[i]
        p2 = pts[(i + 1) % n]
        p3 = pts[(i + 2) % n] if (closed or i + 2 < n) else pts[-1] * 2 - pts[-2]
        for k in range(per):
            t = k / per
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    if not closed:
        out.append(pts[-1])
    return out

def interp_table(rows, x):
    """Interpolacao suave (smoothstep por trecho) em tabela [(x, a, b, ...)]."""
    if x <= rows[0][0]:
        return rows[0][1:]
    if x >= rows[-1][0]:
        return rows[-1][1:]
    for i in range(len(rows) - 1):
        if rows[i][0] <= x <= rows[i + 1][0]:
            t = (x - rows[i][0]) / (rows[i + 1][0] - rows[i][0])
            t = t * t * (3 - 2 * t) * 0.5 + t * 0.5   # meio-termo entre linear e smoothstep
            return tuple(lerp(rows[i][k], rows[i + 1][k], t) for k in range(1, len(rows[i])))

# ----------------------------------------------------------------------------
# Cores e materiais
# ----------------------------------------------------------------------------
def lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def hexlin(h):
    h = h.lstrip('#')
    return tuple(lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4))

# nome: (cor base sRGB, rugosidade, metalico, usa_cor_de_vertice)
# Quando usa_cor_de_vertice=True a cor base e a MAIS CLARA e a cor de vertice
# (linear, <= 1) escurece/tinge: assim nada precisa de textura.
MATERIAIS = {
    'pele':          ('#DC9F71', 0.64, 0.0, True),
    'camisa':        ('#396F9D', 0.88, 0.0, True),
    'camisa_dobra':  ('#5883A6', 0.88, 0.0, False),
    'camisa_botao':  ('#51738B', 0.50, 0.0, False),
    'camiseta':      ('#F0EAE0', 0.90, 0.0, True),
    'calca':         ('#BFA379', 0.92, 0.0, True),
    'calca_barra':   ('#CBB48D', 0.92, 0.0, False),
    'cabelo':        ('#DC9F71', 0.65, 0.0, True),
    'sobrancelha':   ('#513827', 0.68, 0.0, False),
    'esclera':       ('#D7C7B6', 0.22, 0.0, False),
    'iris':          ('#4E2F1B', 0.30, 0.0, False),
    'pupila':        ('#0D0806', 0.22, 0.0, False),
    'brilho':        ('#FFFFFF', 0.05, 0.0, False),
    'labio':         ('#CE8062', 0.56, 0.0, False),
    'boca':          ('#3B1012', 0.62, 0.0, False),
    'dente':         ('#F2EADB', 0.38, 0.0, False),
    'lingua':        ('#B34C4E', 0.58, 0.0, False),
    'palha':         ('#CE9E58', 0.95, 0.0, True),
    'corda':         ('#B88B4E', 0.94, 0.0, True),
    'couro':         ('#5A3820', 0.60, 0.0, False),
    'latao':         ('#C79A45', 0.35, 0.7, False),
}

_mat_cache = {}

TECIDOS = {'camisa', 'camisa_dobra', 'calca', 'calca_barra'}

def tecido(nome):
    # Amostra periódica de algodão com fios desencontrados e variação do tingimento.
    n = 128
    img = bpy.data.images.new('Algodão '+nome, width=n, height=n, alpha=False)
    rgb = tuple(int(MATERIAIS[nome][0][i:i+2],16)/255 for i in (1,3,5))
    pixels = []
    for y in range(n):
        for x in range(n):
            urdume = cos(2*pi*x/8 + .32*sin(2*pi*y/32))
            trama = cos(2*pi*y/8 + .24*sin(2*pi*x/32))
            por_cima = (x//8 + y//8) % 2
            fio = trama if por_cima else urdume
            tom = .97 + .044*fio + .012*(urdume+trama) + .009*sin(2*pi*(x+y)/64)
            pixels.extend([min(1,c*tom) for c in rgb]+[1])
    img.pixels.foreach_set(pixels)
    img.pack()
    return img

def material(nome):
    if nome in _mat_cache:
        return _mat_cache[nome]
    cor, rug, met, usa_vc = MATERIAIS[nome]
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Roughness'].default_value = rug
    bsdf.inputs['Metallic'].default_value = met
    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = 0.35
    rgb = hexlin(cor)
    if nome in mapas:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = mapas[nome]
        nt.links.new(tex.outputs['Color'],bsdf.inputs['Base Color'])
    elif nome in TECIDOS:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = tecido(nome)
        nt.links.new(tex.outputs['Color'],bsdf.inputs['Base Color'])
    elif usa_vc:
        bsdf.inputs['Base Color'].default_value = (1.0, 1.0, 1.0, 1.0)
        vc = nt.nodes.new('ShaderNodeVertexColor')
        vc.layer_name = 'Cor'
        nt.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
    else:
        bsdf.inputs['Base Color'].default_value = (*rgb, 1.0)
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    m.use_backface_culling = False
    _mat_cache[nome] = m
    return m

def vcol_ratio(alvo_hex, base_nome):
    """Cor de vertice (linear) que, multiplicada pela base, resulta em alvo."""
    base = hexlin(MATERIAIS[base_nome][0])
    alvo = hexlin(alvo_hex) if isinstance(alvo_hex, str) else alvo_hex
    return tuple(min(1.0, alvo[i] / max(base[i], 1e-5)) for i in range(3))

# ----------------------------------------------------------------------------
# Cena, esqueleto
# ----------------------------------------------------------------------------
cena = bpy.data.scenes['Protagonista']
bpy.context.window.scene = cena
arm = bpy.data.objects['Articulações • FK']
raiz = bpy.data.objects['Protagonista • 1,8 m']

# Remove tudo da cena (malhas antigas, curvas, camera, luzes) menos esqueleto e raiz.
for o in list(cena.objects):
    if o not in (arm, raiz):
        bpy.data.objects.remove(o, do_unlink=True)
for bloco in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.images, bpy.data.cameras, bpy.data.lights):
    for b in list(bloco):
        if b.users == 0:
            bloco.remove(b)

# Posicoes de repouso (mundo, ja com o espelho da raiz): ver tabela do modulo.
OSSO = {}
for b in arm.data.bones:
    OSSO[b.name] = (arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local)

def H(nome):
    return OSSO[nome][0].copy()

def T(nome):
    return OSSO[nome][1].copy()

# ----------------------------------------------------------------------------
# Geometria bruta: (verts, faces)
# ----------------------------------------------------------------------------
def orient_outward(vs, fs, center=None):
    """Inverte todas as faces se a maioria apontar para dentro."""
    if not fs:
        return fs
    c = center if center is not None else sum((V(v) for v in vs), V()) / len(vs)
    score = 0.0
    for f in fs:
        p = [V(vs[i]) for i in f]
        n = (p[1] - p[0]).cross(p[2] - p[0])
        m = sum(p, V()) / len(p)
        score += n.dot(m - c) / max(n.length, 1e-9) * (1.0 if len(f) == 3 else 1.0)
    return fs if score >= 0 else [tuple(reversed(f)) for f in fs]

def uvsphere(c, r, nu=24, nv=14, rot=None, cap=None, axis=None):
    """Elipsoide. r escalar ou (rx, ry, rz) (eixos locais; rz fica ao longo de `axis`).
    rot: Matrix 3x3 opcional. cap = angulo polar maximo (rad) -> so a calota em +axis."""
    rx, ry, rz = (r, r, r) if not hasattr(r, '__len__') else r
    R = rot if rot is not None else Matrix.Identity(3)
    if axis is not None:
        R = R @ V((0, 0, 1)).rotation_difference(V(axis).normalized()).to_matrix()
    vs, fs = [], []
    maxphi = pi if cap is None else cap
    def put(x, y, z):
        vs.append(tuple(V(c) + R @ V((x * rx, y * ry, z * rz))))
    put(0, 0, 1)
    rings = nv - 1 if cap is None else nv
    for j in range(1, rings + 1):
        phi = maxphi * j / nv
        for i in range(nu):
            th = 2 * pi * i / nu
            put(sin(phi) * cos(th), sin(phi) * sin(th), cos(phi))
    if cap is None:
        put(0, 0, -1)
    for i in range(nu):
        fs.append((0, 1 + i, 1 + (i + 1) % nu))
    for j in range(rings - 1):
        for i in range(nu):
            a = 1 + j * nu + i
            b = 1 + j * nu + (i + 1) % nu
            fs.append((a, a + nu, b + nu, b))
    if cap is None:
        last = len(vs) - 1
        o = 1 + (rings - 1) * nu
        for i in range(nu):
            fs.append((o + i, last, o + (i + 1) % nu))
    return vs, orient_outward(vs, fs, V(c) if cap is None else None)

def compact(geo):
    """Remove vertices nao usados e reindexa."""
    vs, fs = geo
    usado = sorted({i for f in fs for i in f})
    novo = {old: k for k, old in enumerate(usado)}
    return [vs[i] for i in usado], [tuple(novo[i] for i in f) for f in fs]

def merge(*geos):
    vs, fs = [], []
    for g in geos:
        b = len(vs)
        vs.extend(g[0])
        fs.extend(tuple(i + b for i in f) for f in g[1])
    return vs, fs
def loft(rings, cap_start=True, cap_end=True, closed=True):
    """Liga aneis (listas de V) de mesmo tamanho."""
    n = len(rings[0])
    vs, fs = [], []
    for r in rings:
        vs.extend(tuple(p) for p in r)
    for j in range(len(rings) - 1):
        for i in range(n):
            i2 = (i + 1) % n
            if not closed and i == n - 1:
                continue
            a, b = j * n + i, j * n + i2
            fs.append((a, b, b + n, a + n))
    if cap_start:
        c = sum(rings[0], V()) / n
        vs.append(tuple(c))
        ci = len(vs) - 1
        for i in range(n):
            fs.append((ci, (i + 1) % n, i))
    if cap_end:
        c = sum(rings[-1], V()) / n
        vs.append(tuple(c))
        ci = len(vs) - 1
        o = (len(rings) - 1) * n
        for i in range(n):
            fs.append((ci, o + i, o + (i + 1) % n))
    return vs, fs

def frame(t, ref=FRONT):
    t = V(t).normalized()
    f = ref - t * ref.dot(t)
    if f.length < 1e-5:
        f = V((1, 0, 0)) - t * t.x
    f.normalize()
    s = t.cross(f).normalized()
    return s, f

def ring_pts(c, t, rx, ry, n=14, ref=FRONT, sq=2.0, phase=0.0):
    s, f = frame(t, ref)
    pts = []
    for i in range(n):
        a = 2 * pi * i / n + phase
        ca, sa = cos(a), sin(a)
        if sq != 2.0:
            ca = math.copysign(abs(ca) ** (2.0 / sq), ca)
            sa = math.copysign(abs(sa) ** (2.0 / sq), sa)
        pts.append(V(c) + s * (rx * ca) + f * (ry * sa))
    return pts

def tube(path, radii, n=14, ref=FRONT, sq=2.0, round_start=False, round_end=False, caps=True):
    """Tubo ao longo de `path`; radii por ponto: escalar ou (rx, ry)."""
    path = [V(p) for p in path]
    rr = [(r, r) if not hasattr(r, '__len__') else tuple(r) for r in radii]
    tans = []
    for i in range(len(path)):
        a = path[max(i - 1, 0)]
        b = path[min(i + 1, len(path) - 1)]
        tans.append((b - a).normalized())
    rings = []
    if round_start:
        r0 = rr[0]
        for k in range(4, 0, -1):
            ang = (pi / 2) * k / 4
            rings.append(ring_pts(path[0] - tans[0] * (max(r0) * sin(ang)), tans[0], r0[0] * cos(ang), r0[1] * cos(ang), n, ref, sq))
    for i in range(len(path)):
        rings.append(ring_pts(path[i], tans[i], rr[i][0], rr[i][1], n, ref, sq))
    if round_end:
        r1 = rr[-1]
        for k in range(1, 5):
            ang = (pi / 2) * k / 4
            rings.append(ring_pts(path[-1] + tans[-1] * (max(r1) * sin(ang)), tans[-1], r1[0] * cos(ang), r1[1] * cos(ang), n, ref, sq))
    vs, fs = loft(rings, cap_start=caps, cap_end=caps)
    return vs, orient_outward(vs, fs)

# ----------------------------------------------------------------------------
# Parte = malha em construcao (materiais, cores de vertice, pesos, shape keys)
# ----------------------------------------------------------------------------
class Parte:
    def __init__(self, nome, materiais):
        self.nome = nome
        self.materiais = list(materiais)
        self.v, self.f, self.fm, self.cor, self.peso = [], [], [], [], []
        self.chaves = {}   # nome -> lista de posicoes (mesma topologia)

    def add(self, geo, mat=None, pesos=None, cor=None):
        vs, fs = geo
        base = len(self.v)
        mi = self.materiais.index(mat if mat is not None else self.materiais[0])
        mat_nome = self.materiais[mi]
        base_hex, _rug, _met, usa_vc = MATERIAIS[mat_nome]
        base_lin = hexlin(base_hex) if usa_vc and mat_nome not in TECIDOS else (1.0, 1.0, 1.0)
        self.v.extend(tuple(p) for p in vs)
        self.f.extend(tuple(i + base for i in f) for f in fs)
        self.fm.extend([mi] * len(fs))
        for p in vs:
            pv = V(p)
            self.peso.append(pesos(pv) if callable(pesos) else dict(pesos or {}))
            c = cor(pv) if callable(cor) else (cor if cor is not None else (1.0, 1.0, 1.0))
            self.cor.append((clamp(c[0] * base_lin[0]), clamp(c[1] * base_lin[1]), clamp(c[2] * base_lin[2])))
        return base

def normalizar(w):
    w = {k: v for k, v in w.items() if v > 0.01}
    tot = sum(w.values())
    if tot <= 0:
        return {}
    w = dict(sorted(w.items(), key=lambda kv: -kv[1])[:4])
    tot = sum(w.values())
    return {k: v / tot for k, v in w.items()}

def cadeia_pesos(ossos, pontos, blend):
    """Pesos ao longo de uma cadeia de ossos.
    ossos: nomes (m); pontos: m+1 posicoes das juntas; blend: m-1 pares (antes, depois)
    -- distancia (m) de mistura antes/depois de cada junta interior."""
    pts = [V(p) for p in pontos]
    segs = [(pts[i + 1] - pts[i]) for i in range(len(pts) - 1)]
    lens = [s.length for s in segs]
    cum = [0.0]
    for l in lens:
        cum.append(cum[-1] + l)
    def fn(p):
        best, bs = 1e9, 0.0
        for i, s in enumerate(segs):
            t = (p - pts[i]).dot(s) / (lens[i] ** 2)
            if i == 0:
                t = min(t, 1.0)
            elif i == len(segs) - 1:
                t = max(t, 0.0)
            else:
                t = clamp(t)
            q = pts[i] + s * t
            d = (p - q).length
            if d < best:
                best, bs = d, cum[i] + t * lens[i]
        a = [smooth(cum[k + 1] - blend[k][0], cum[k + 1] + blend[k][1], bs) for k in range(len(ossos) - 1)]
        w = {}
        for k, nome in enumerate(ossos):
            prev = a[k - 1] if k > 0 else 1.0
            nxt = (1.0 - a[k]) if k < len(a) else 1.0
            w[nome] = prev * nxt
        return normalizar(w)
    return fn

def rigido(osso):
    return lambda p: {osso: 1.0}

# ----------------------------------------------------------------------------
# Criacao dos objetos no Blender
# ----------------------------------------------------------------------------
OBJETOS = []

def criar_objeto(parte):
    # Espelha X (a raiz tem escala X = -1) e inverte o sentido das faces.
    vs = [(-x, y, z) for (x, y, z) in parte.v]
    fs = [tuple(reversed(f)) for f in parte.f]
    me = bpy.data.meshes.new(parte.nome)
    me.from_pydata(vs, [], fs)
    me.update()
    for m in parte.materiais:
        me.materials.append(material(m))
    for poly, mi in zip(me.polygons, parte.fm):
        poly.material_index = mi
        poly.use_smooth = True
    if parte.materiais[0] in mapas:
        uv = me.uv_layers.new(name='Face')
        for loop in me.loops:
            x,y,z = parte.v[loop.vertex_index]
            if parte.materiais[0]=='olho':
                uv.data[loop.index].uv=(.5+(abs(x)-.045)/.062,.5+(z-1.65)/.062)
                continue
            u = .5 + atan2(x,-(y-HC.y))/(2*pi)
            uv.data[loop.index].uv = (u,clamp((z-1.485)/.335,.035,.99))
        for poly in me.polygons:
            us = [uv.data[k].uv.x for k in poly.loop_indices]
            if max(us)-min(us)>.5:
                for k in poly.loop_indices:
                    if uv.data[k].uv.x<.5: uv.data[k].uv.x += 1
    if any(m in TECIDOS for m in parte.materiais):
        uv = me.uv_layers.new(name='Tecido')
        for poly in me.polygons:
            axis = max(range(3),key=lambda k: abs(poly.normal[k]))
            a,b = ((1,2),(0,2),(0,1))[axis]
            for loop in poly.loop_indices:
                q = me.vertices[me.loops[loop].vertex_index].co
                uv.data[loop].uv = (q[a]/.066,q[b]/.066)
    ca = me.color_attributes.new('Cor', 'FLOAT_COLOR', 'POINT')
    for i, c in enumerate(parte.cor):
        ca.data[i].color = (c[0], c[1], c[2], 1.0)
    me.color_attributes.active_color = ca
    ob = bpy.data.objects.new(parte.nome, me)
    cena.collection.objects.link(ob)
    ob.parent = arm
    grupos = {}
    for i, w in enumerate(parte.peso):
        for osso, val in normalizar(w).items():
            g = grupos.get(osso)
            if g is None:
                g = grupos[osso] = ob.vertex_groups.new(name=osso)
            g.add([i], val, 'REPLACE')
    mod = ob.modifiers.new('Esqueleto', 'ARMATURE')
    mod.object = arm
    if parte.chaves:
        ob.shape_key_add(name='Basis', from_mix=False)
        for nome, pos in parte.chaves.items():
            k = ob.shape_key_add(name=nome, from_mix=False)
            for i, p in enumerate(pos):
                k.data[i].co = (-p[0], p[1], p[2])
            k.value = 0.0
    OBJETOS.append(ob)
    return ob

# ----------------------------------------------------------------------------
# Utilidades do corpo
# ----------------------------------------------------------------------------
LADOS = (('L', +1), ('R', -1))

def poli_pos(pts, s):
    """Ponto a distancia s (arco) ao longo de uma polilinha (extrapola nas pontas)."""
    pts = [V(p) for p in pts]
    if s <= 0:
        return pts[0] + (pts[1] - pts[0]).normalized() * s
    for i in range(len(pts) - 1):
        l = (pts[i + 1] - pts[i]).length
        if s <= l:
            return pts[i].lerp(pts[i + 1], s / l)
        s -= l
    return pts[-1] + (pts[-1] - pts[-2]).normalized() * s

def poli_len(pts):
    return sum((V(pts[i + 1]) - V(pts[i])).length for i in range(len(pts) - 1))

def tabela(rows):
    return lambda x: interp_table(rows, x)

# Perfil do tronco: z, meia-largura (x), meia-profundidade (y), deslocamento de y
TRONCO = [
    (0.84, .190, .128, 0.000),
    (0.90, .190, .128, 0.000),
    (0.98, .182, .123, 0.000),
    (1.06, .157, .108, 0.000),
    (1.15, .164, .112, 0.000),
    (1.24, .194, .130, -.003),
    (1.32, .211, .132, -.004),
    (1.38, .204, .119, -.002),
    (1.42, .173, .104, 0.000),
    (1.45, .095, .075, 0.004),
    (1.47, .052, .056, 0.008),
    (1.48, .030, .040, 0.010),
]

def anel_tronco(z, k=1.0, off=0.0, n=72):
    hw, hd, cy = interp_table(TRONCO, z)
    return ring_pts(V((0, cy, z)), UP, hw * k + off, hd * k + off, n, FRONT, sq=2.6)

def y_tronco(z, x, off=0.0, frente=True):
    hw, hd, cy = interp_table(TRONCO, z)
    u = min(1.0, abs(x) / (hw + off))
    y = (hd + off) * (1 - u ** 2.6) ** (1 / 2.6)
    return cy - y if frente else cy + y

PESOS_TRONCO = cadeia_pesos(['Pelve', 'Torax'], [H('Pelve'), H('Torax'), T('Torax')], [(.09, .09)])

# Tom de pele para pescoco/cabeca: barba leve, sombra bem suave (evita escurecer na luz real)
def tinta_pele(p):
    frente = smooth(0.03, -0.06, p.y)
    queixo = smooth(1.602, 1.548, p.z) * (0.50 + 0.50 * frente)
    buco = smooth(1.572, 1.578, p.z) * smooth(1.608, 1.588, p.z) * smooth(0.054, 0.028, abs(p.x)) * frente
    costeleta = smooth(0.094, 0.106, abs(p.x)) * smooth(1.69, 1.64, p.z) * smooth(1.59, 1.625, p.z) * 0.30
    barba = clamp(max(queixo, buco * 0.85) * 0.32 + costeleta, 0, 0.42)
    rosa = gauss(p, (0.072, -0.090, 1.618), 0.036, 0.06, 0.032) + gauss(p, (-0.072, -0.090, 1.618), 0.036, 0.06, 0.032)
    sombra = smooth(1.515, 1.482, p.z) * 0.16 * smooth(0.0, -0.05, p.y)
    k = (1.0, 1.0 - 0.06 * rosa, 1.0 - 0.08 * rosa)
    alvo = (0.43, 0.48, 0.49)
    return tuple(clamp((lerp(k[i], alvo[i], barba)) * (1 - sombra), 0, 1) for i in range(3))

PARTES = []

# ----------------------------------------------------------------------------
# Camisa, camiseta, pescoco
# ----------------------------------------------------------------------------
def camisa_corpo():
    p = Parte('Camisa • corpo', ['camisa'])
    zs = [lerp(.891,1.48,i/64) for i in range(65)]
    n = 72
    rings = []
    for z in zs:
        u = z / 1.48
        r = anel_tronco(z, 1.0, 0.0, n)
        # Rebaixa suavemente a borda frontal superior para formar o decote em V limpo (sem serrilhado)
        if z > 1.30:
            t_top = smooth(1.30, 1.48, z)
            novo = []
            for pt in r:
                hw, hd, cy = interp_table(TRONCO, z)
                fr = smooth(cy - 0.01, cy - hd * 0.85, pt.y)
                larg = 1.0 - smooth(0.0, 0.095, abs(pt.x))
                drop = 0.125 * t_top * fr * larg ** 1.15
                novo.append(V((pt.x, pt.y, pt.z - drop)))
            r = novo
        # Pregas longitudinais soltam a barra e somem junto ao peito.
        for pt in r:
            t = atan2(pt.y, pt.x)
            folga = smooth(1.35, 0.84, z)
            onda = sin(9*t + 4*z) + 0.45*sin(15*t - 5*z)
            livre = smooth(0.012, 0.075, abs(pt.x))
            # Tensão diagonal entre cintura e quadril sob a alça.
            lateral = abs(cos(t))**1.6
            nivel = z - 1.015 - .22*pt.x - .055*sin(t)
            dobra = lateral*(.009*exp(-(nivel/.019)**2)-.005*exp(-((nivel+.023)/.024)**2))
            pt.x += cos(t)*dobra
            pt.y += sin(t)*dobra
            pt.x += cos(t)*0.009*onda*folga*livre
            pt.y += sin(t)*0.009*onda*folga*livre
            pt.z += folga**4 * (0.026*cos(2*t) + 0.006*sin(5*t))
        rings.append(r)
    vs, fs = loft(rings, cap_start=False, cap_end=False)
    p.add((vs, orient_outward(vs, fs)), 'camisa', PESOS_TRONCO, cor=lambda q: (1, 1, 1))
    return p

def camisa_detalhes():
    # carcela, botoes
    p = Parte('Camisa • carcela', ['camisa_dobra'])
    path = [V((0, y_tronco(z, 0, 0.003), z)) for z in [1.354 - 0.0 + k * 0.0 for k in range(1)]]
    zs = [1.327 - 0.0125 * i for i in range(0, 40)]
    zs = [z for z in zs if z > 0.888]
    path = [V((0, y_tronco(z, 0, 0.0035), z)) for z in zs]
    p.add(tube(path, [(0.0145, 0.0035)] * len(path), 12, FRONT), 'camisa_dobra', PESOS_TRONCO)
    return p

def botoes():
    p = Parte('Camisa • botão', ['camisa_botao'])
    for z in (1.318, 1.232, 1.146, 1.060, 0.974):
        c = V((0, y_tronco(z, 0, 0.0062), z))
        p.add(uvsphere(c, (0.0078, 0.0036, 0.0078), 14, 8, axis=None), 'camisa_botao', PESOS_TRONCO)
    return p

def gola():
    p = Parte('Camisa • gola', ['camisa'])
    # Trilhos da borda interna e da ponta dobrada em torno da clavícula.
    interno=[(.009,-.137,1.327),(.041,-.118,1.393),(.066,-.072,1.443),
             (.071,.012,1.477),(.048,.063,1.478),(0,.082,1.475)]
    externo=[(.035,-.139,1.332),(.081,-.139,1.401),(.119,-.117,1.393),
             (.106,.010,1.428),(.073,.077,1.409),(0,.094,1.409)]
    for lado in (-1,1):
        vs,fs=[],[]
        for i,a in enumerate(catmull(interno,8)):
            seg=min(i//8,4)
            b=V(externo[seg]).lerp(V(externo[seg+1]),(i-8*seg)/8)
            for j in range(13):
                t=j/12
                q=a.lerp(b,t)
                q.z+=.008*sin(pi*t)
                q.y-=.016*sin(pi*t)*smooth(.02,-.06,q.y)
                vs.append((lado*q.x,q.y,q.z))
                if i and j:
                    k=len(vs)-1
                    fs.append((k-14,k-1,k,k-13)[::lado])
        p.add((vs,fs),'camisa',rigido('Torax'))
    return p

def peito_camiseta():
    """Casca interna: camiseta branca + peito de pele visiveis no decote em V."""
    p = Parte('Camiseta • peito', ['camiseta'])
    zs = [1.28 + 0.005 * i for i in range(26)]
    rings = [anel_tronco(z, 1.0, -0.011) for z in zs]
    vs, fs = loft(rings, cap_start=False, cap_end=True)
    base = hexlin(MATERIAIS['camiseta'][0])
    pele = hexlin(MATERIAIS['pele'][0])
    razao = tuple(min(1.0, pele[i] / base[i]) for i in range(3))
    def cor(q):
        hw, hd, cy = interp_table(TRONCO, q.z)
        fr = clamp((cy - q.y) / hd)                  # 1 = frente
        corte = 1.435 - 0.037 * fr ** 1.6 * (1 - smooth(0.045, 0.115, abs(q.x)))
        t = smooth(corte - 0.004, corte + 0.004, q.z)
        return tuple(lerp(1.0, razao[i], t) for i in range(3))
    p.add((vs, orient_outward(vs, fs)), 'camiseta', rigido('Torax'), cor=cor)
    return p

def pescoco():
    p = Parte('Pescoço • trapézio', ['pele'])
    # A última volta tem exatamente as posições e os pesos da borda do crânio.
    rings = []
    for j in range(33):
        t = j/32
        ring = []
        for i in range(72):
            th = 2*pi*i/72-pi/2
            borda = borda_mandibula(th)
            base = V((.102*cos(th), .004+.099*sin(th), 1.388))
            meio = V((.053*cos(th), .012+.052*sin(th), 1.482))
            # Bézier com tangente vertical no centro da nuca.
            q = (1-t)**3*base + 3*(1-t)**2*t*meio + 3*(1-t)*t*t*(meio+V((0,0,.035))) + t**3*borda
            ring.append(q)
        rings.append(ring)
    vs, fs = loft(rings, False, False)
    def pesos(q):
        w = smooth(1.421,1.492,q.z)
        return {'Torax':1-w,'Cabeca':w}
    p.add((vs, orient_outward(vs,fs)), 'pele', pesos)
    return p

# ----------------------------------------------------------------------------
# Bracos: manga, dobra, pele e mao
# ----------------------------------------------------------------------------
def dados_braco(lado):
    S = H('Braco.' + lado)
    E = H('Antebraco.' + lado)
    W = H('Mao.' + lado)
    return S, E, W

def mangas(lado, sg):
    S, E, W = dados_braco(lado)
    u = (E - S).normalized()
    L1 = (E - S).length
    pesos = cadeia_pesos(['Torax', 'Braco.' + lado, 'Antebraco.' + lado], [S + V((0, 0, .12)), S, E, W], [(.095, .095), (.05, .05)])
    # manga continua e arredondada: nasce inclinada para baixo dentro do ombro (sem ponta nem bola)
    sleeve_start = -0.038
    sleeve_end = 0.86 * L1
    n_seg = 18
    ssl = [lerp(sleeve_start, sleeve_end, i / (n_seg - 1)) for i in range(n_seg)]
    path = [S + V((-0.052 * sg * smooth(0.085, sleeve_start, s), 0.0, -0.003 * smooth(0.08, -0.005, s))) + u * s for s in ssl]
    rad = [lerp(0.028, 0.066, smooth(sleeve_start, 0.045, s)) * lerp(1.0, 0.89, smooth(0.045, sleeve_end, s)) for s in ssl]
    pm = Parte('Camisa • manga.' + lado, ['camisa'])
    pm.add(tube(path, [(r * 0.95, r * 1.05) for r in rad], 24, FRONT, round_start=True, caps=False), 'camisa', pesos)
    # dobra (barra dobrada justa acima do cotovelo)
    pd = Parte('Camisa • dobra.' + lado, ['camisa_dobra'])
    sd = [sleeve_end - 0.006, sleeve_end - 0.002, sleeve_end + 0.006, sleeve_end + 0.022, sleeve_end + 0.035, sleeve_end + 0.040]
    rd_extra = [-0.001, 0.005, 0.0075, 0.0075, 0.0055, 0.000]
    base_r = rad[-1]
    pathd = [S + u * s for s in sd]
    pd.add(tube(pathd, [((base_r + e) * 0.96, (base_r + e) * 1.04) for e in rd_extra], 24, FRONT, caps=False), 'camisa_dobra', {'Braco.' + lado: 1.0})
    return pm, pd

def pele_braco(lado, sg):
    S, E, W = dados_braco(lado)
    pts = [S, E, W]
    L = poli_len(pts)
    pesos_braco = cadeia_pesos(['Torax', 'Braco.' + lado, 'Antebraco.' + lado, 'Mao.' + lado],
                               [S + V((0, 0, .12)), S, E, W, T('Mao.' + lado)],
                               [(.085, .085), (.045, .04), (.030, .028)])
    perfil = [(0.055, .044, .044), (0.10, .046, .048), (0.264, .048, .050), (0.31, .055, .057),
              (0.38, .053, .055), (0.45, .043, .046), (0.505, .031, .036), (0.545, .022, .034)]
    ss = [0.055 + i * (0.545 - 0.055) / 24 for i in range(25)]
    path = [poli_pos(pts, s) for s in ss]
    rad = [interp_table(perfil, s) for s in ss]
    p = Parte('Pele • braço e mão.' + lado, ['pele'])
    p.add(tube(path, rad, 22, FRONT, round_end=False, caps=False), 'pele', pesos_braco)

    # palma: comeca suavemente dentro do punho com transicao continua
    kn = (H('Medio1.' + lado) + H('Anelar1.' + lado)) * 0.5
    kn.x = (H('Indicador1.' + lado).x + H('Minimo1.' + lado).x) * 0.5
    palm_path = [W + (kn - W) * t for t in (-0.22, 0.02, 0.25, 0.50, 0.78, 1.02)]
    palm_r = [(0.0255, 0.0325), (0.0240, 0.0350), (0.0220, 0.0385), (0.0200, 0.0410), (0.0185, 0.0400), (0.0160, 0.0365)]
    p.add(tube(palm_path, palm_r, 18, FRONT, sq=2.0, round_start=True, round_end=True), 'pele', pesos_braco)

    # dedos: nascem mais fundo na palma (sem fresta)
    raios = {'Indicador': (0.0096, 0.0080), 'Medio': (0.0096, 0.0080), 'Anelar': (0.0090, 0.0074), 'Minimo': (0.0080, 0.0066)}
    for dedo, (r0, r1) in raios.items():
        a = H(dedo + '1.' + lado); b = H(dedo + '2.' + lado); c = H(dedo + '3.' + lado); d = T(dedo + '3.' + lado)
        ini = a + (a - b).normalized() * 0.018
        pf = cadeia_pesos(['Mao.' + lado, dedo + '1.' + lado, dedo + '2.' + lado, dedo + '3.' + lado],
                          [ini, a, b, c, d], [(.010, .006), (.010, .010), (.008, .008)])
        path = [ini, a, (a + b) * 0.5, b, (b + c) * 0.5, c, d]
        rr = [r0 * 1.12, r0 * 1.02, r0 * 0.99, r0 * 0.96, r0 * 0.92, r1, r1 * 0.88]
        # Anéis intermediários distribuem a dobra sobre os dois lados da junta.
        path = [path[i].lerp(path[i+1],t/3) for i in range(len(path)-1) for t in range(3)] + [path[-1]]
        rr = [lerp(rr[i],rr[i+1],t/3) for i in range(len(rr)-1) for t in range(3)] + [rr[-1]]
        p.add(tube(path, [(r * 1.06, r) for r in rr], 16, FRONT, round_start=True, round_end=True), 'pele', pf)
    # polegar
    a = H('Polegar1.' + lado); b = H('Polegar2.' + lado); d = T('Polegar2.' + lado)
    ini = a + (a - b).normalized() * 0.026
    pf = cadeia_pesos(['Mao.' + lado, 'Polegar1.' + lado, 'Polegar2.' + lado], [ini, a, b, d], [(.012, .008), (.006, .006)])
    path = [ini, a, (a + b) * 0.5, b, (b + d) * 0.5, d]
    rr = [0.0135, 0.0128, 0.0118, 0.0110, 0.0102, 0.0094]
    p.add(tube(path, [(r * 1.06, r) for r in rr], 10, FRONT, round_start=True, round_end=True), 'pele', pf)
    # base do polegar (eminencia tenar)
    c = (ini + a) * 0.5 + V((-0.004 * sg, 0.0, 0.004))
    p.add(uvsphere(c, (0.0175, 0.0160, 0.0250), 14, 9), 'pele', pf)
    return p

# ----------------------------------------------------------------------------
# Calca, pernas, pes
# ----------------------------------------------------------------------------
def pos_perna(lado, z):
    Hh, K, A = H('Coxa.' + lado), H('Canela.' + lado), H('Pe.' + lado)
    if z >= K.z:
        t = (Hh.z - z) / (Hh.z - K.z)
        return Hh.lerp(K, t)
    t = (K.z - z) / (K.z - A.z)
    return K.lerp(A, t)

def calca_perna(lado, sg):
    Hh, K, A = H('Coxa.' + lado), H('Canela.' + lado), H('Pe.' + lado)
    zs = [0.995, 0.955, 0.91, 0.84, 0.76, 0.68, 0.60, 0.545, 0.493, 0.445, 0.395, 0.345, 0.30, 0.262]
    perfil = [(0.262, .0595, .0610), (0.34, .0615, .0640), (0.40, .0720, .0740), (0.493, .0675, .0695), (0.56, .0800, .0840),
              (0.68, .0920, .0950), (0.80, .0960, .1010), (0.91, .0900, .0940), (0.995, .0880, .0920)]
    path = [pos_perna(lado, z) for z in zs]
    rad = [interp_table(perfil, z) for z in zs]
    pesos = cadeia_pesos(['Pelve', 'Coxa.' + lado, 'Canela.' + lado], [Hh + V((0, 0, .15)), Hh, K, A], [(.11, .07), (.075, .075)])
    p = Parte('Calça • perna.' + lado, ['calca'])
    p.add(tube(path, rad, 26, FRONT, sq=2.15), 'calca', pesos)
    # barra dobrada (rigida na canela, aberta para nao mostrar tampa)
    pb = Parte('Barra dobrada.' + lado, ['calca_barra'])
    zb = [0.286, 0.278, 0.266, 0.244, 0.222, 0.212, 0.207]
    ex = [0.0, 0.0060, 0.0082, 0.0088, 0.0082, 0.0060, 0.0]
    pathb = [pos_perna(lado, z) for z in zb]
    pb.add(tube(pathb, [(0.0605 + e, 0.0625 + e) for e in ex], 26, FRONT, sq=2.15, caps=False), 'calca_barra', {'Canela.' + lado: 1.0})
    return p, pb

def calca_quadril():
    p = Parte('Calça • quadril', ['calca'])
    zs = [0.80 + 0.02 * i for i in range(11)]
    rows = [(0.80, .165, .108), (0.88, .172, .112), (0.96, .166, .110), (1.0, .160, .106)]
    rings = []
    for z in zs:
        hw, hd = interp_table(rows, z)
        rings.append(ring_pts(V((0, 0, z)), UP, hw, hd, 40, FRONT, sq=2.6))
    vs, fs = loft(rings, True, True)
    p.add((vs, orient_outward(vs, fs)), 'calca', rigido('Pelve'))
    return p

FOOT_SECS = [  # dy relativo ao tornozelo (y), meia-largura, z base, z topo
    (0.078, .018, .018, .046), (0.068, .034, .007, .072), (0.050, .040, .000, .096),
    (0.030, .042, .000, .114), (0.005, .044, .000, .102), (-0.030, .047, .000, .082),
    (-0.070, .050, .000, .063), (-0.110, .054, .000, .051), (-0.150, .054, .000, .043),
    (-0.185, .050, .000, .037), (-0.205, .041, .004, .031), (-0.216, .024, .008, .025),
]

def perna_pele_pe(lado, sg):
    K, A = H('Canela.' + lado), H('Pe.' + lado)
    p = Parte('Pele • perna e pé.' + lado, ['pele'])
    # canela exposta ate DENTRO do pe (sem fresta no tornozelo)
    zs = [0.292, 0.262, 0.232, 0.205, 0.178, 0.152, 0.130, 0.110, 0.088, 0.066, 0.048]
    perfil = [(0.048, .039, .048), (0.066, .040, .047), (0.088, .039, .044), (0.13, .039, .044), (0.17, .038, .043), (0.22, .040, .044), (0.292, .044, .047)]
    path = [pos_perna(lado, z) if z >= A.z else A + V((0, 0.008, z - A.z)) for z in zs]
    rad = [interp_table(perfil, z) for z in zs]
    pesos = cadeia_pesos(['Canela.' + lado, 'Pe.' + lado], [K, A, T('Pe.' + lado)], [(.04, .035)])
    p.add(tube(path, rad, 22, FRONT, sq=2.1, caps=False), 'pele', pesos)
    # pe (sola reta no chao): aneis no plano XZ ao longo de -Y
    rings = []
    for dy, hx, z0, z1 in FOOT_SECS:
        c = V((A.x, A.y + dy, (z0 + z1) / 2))
        rings.append(ring_pts(c, V((0, -1, 0)), hx, (z1 - z0) / 2, 20, UP, sq=2.5))
    vs, fs = loft(rings, True, True)
    p.add((vs, orient_outward(vs, fs)), 'pele', {'Pe.' + lado: 1.0})
    # dedos do pe
    for dx, dy, dz, r in [(-0.030, -0.205, 0.020, (0.0175, 0.0230, 0.0165)), (-0.011, -0.213, 0.0165, (0.0125, 0.0185, 0.0140)),
                           (0.006, -0.209, 0.0150, (0.0118, 0.0170, 0.0132)), (0.021, -0.199, 0.0138, (0.0108, 0.0155, 0.0124)),
                           (0.034, -0.187, 0.0125, (0.0098, 0.0140, 0.0115))]:
        c = V((A.x + sg * dx, A.y + dy, dz))   # dx < 0 = lado interno (dedao)
        p.add(uvsphere(c, r, 14, 9), 'pele', {'Pe.' + lado: 1.0})
    return p

# ----------------------------------------------------------------------------
# Cabeca: crânio caricato, rosto, orelhas, olhos, sobrancelhas, boca, cabelo
# ----------------------------------------------------------------------------
HC = V((0.0, 0.012, 1.650))
HRAD = (0.108, 0.128, 0.150)

def ponto_cabeca(d):
    """Ponto da superficie da cabeca para a direcao unitaria d (a partir de HC)."""
    e = 2.35
    n = (abs(d.x) ** e + abs(d.y) ** e + abs(d.z) ** e) ** (1 / e)
    s = d / n
    j = smooth(-0.05, -0.95, s.z)
    p = V((s.x * (1 - 0.12 * j) * HRAD[0], s.y * (1 - 0.18 * j) * HRAD[1], s.z * HRAD[2])) + HC
    # O ramo da mandíbula sobe em direção à orelha; o mento avança sob o lábio.
    baixo = smooth(-0.20, -0.94, s.z)
    p.y -= 0.057 * baixo**1.6
    p.z += 0.018 * baixo * smooth(-0.65, 0.45, s.y)
    # Desce o ângulo junto à orelha, mantendo o centro do queixo arredondado.
    ramo = exp(-((s.z+.59)/.33)**2) * abs(s.x)**2
    p.z -= .016 * ramo
    p.x *= 1.085 + .048*ramo
    # Encurta a base do occipital e aproxima a nuca da coluna.
    posterior = smooth(-.10,.75,s.y)
    p.y -= posterior*(.021+.012*baixo)
    p.z += posterior*.018*baixo
    p.y -= .009 * smooth(-.57,-.94,s.z)
    b = 0.0
    for sx in (1, -1):
        b += 0.0006 * gauss(p, (0.072 * sx, -0.085, 1.605), 0.036, 0.05, 0.036)        # bochechas
        b -= 0.0040 * gauss(p, (0.046 * sx, -0.112, 1.655), 0.022, 0.03, 0.018)        # orbitas
        b += 0.002 * gauss(p, (0.098 * sx, 0.028, 1.580), 0.024, 0.05, 0.034)          # angulo da mandibula
    b += 0.0075 * gauss(p, (0.0, -0.108, 1.700), 0.075, 0.03, 0.012)                    # arcada
    b += 0.0110 * gauss(p, (0.0, -0.118, 1.630), 0.017, 0.03, 0.030)                    # dorso do nariz
    b += 0.0055 * gauss(p, (0.0, -0.105, 1.508), 0.034, 0.03, 0.018)                    # queixo
    b += 0.0040 * gauss(p, (0.0, -0.112, 1.560), 0.036, 0.03, 0.016)                    # regiao da boca
    b += 0.0030 * gauss(p, (0.0, -0.100, 1.742), 0.060, 0.05, 0.030)                    # testa
    b += 0.015 * gauss(p, (0, -0.12, 1.612), 0.016, 0.045, 0.012)
    for lado in (-1, 1):
        b -= 0.007 * gauss(p, (lado*.015,-.110,1.596),.004,.045,.0035)
        b -= 0.002 * gauss(p, (lado*.077,-.080,1.579),.025,.045,.018)
        b += 0.014 * gauss(p, (lado*0.018,-0.12,1.608),0.007,0.045,0.006)
    r = (p - HC).normalized()
    return p + r * b

_hv, _hf = [], []

def limite_mandibula(th):
    # A borda passa sob o queixo na frente e sobe ao occipital atrás.
    return 2.56 - .32*sin(th)

def borda_mandibula(th):
    phi = limite_mandibula(th)
    return ponto_cabeca(V((sin(phi)*cos(th),sin(phi)*sin(th),cos(phi))))

def malha_cabeca(nu, nv):
    vs,fs = [ponto_cabeca(UP)],[]
    for j in range(1,nv+1):
        for i in range(nu):
            th = 2*pi*i/nu-pi/2
            phi = limite_mandibula(th)*j/nv
            vs.append(ponto_cabeca(V((sin(phi)*cos(th),sin(phi)*sin(th),cos(phi)))))
            a = 1+(j-1)*nu+i
            b = 1+(j-1)*nu+(i+1)%nu
            fs.append((0,a,b) if j==1 else (a-nu,a,b,b-nu))
    return vs, orient_outward(vs,fs,HC)

def raio_superficie(bvh, x, z, y0=-0.5):
    hit = bvh.ray_cast(V((x, y0, z)), V((0, 1, 0)))
    return hit  # (location, normal, index, distance)

def circulo_fechado(c, rx, rz, plano_y=0.0, n=28, rot=0.0):
    return [V((c.x + rx * cos(2 * pi * i / n), c.y + plano_y, c.z + rz * sin(2 * pi * i / n))) for i in range(n)]

# Mapas compactos em sRGB; a pele, o corte e o globo têm materiais próprios.
def mapas_cabeca():
    import numpy as np
    rng = np.random.default_rng(20)
    def mapa(nome, rgb, rug):
        h,w = rgb.shape[:2]
        img=bpy.data.images.new(nome,width=w,height=h,alpha=False)
        rgba=np.ones((h,w,4),dtype=np.float32)
        rgba[:,:,:3]=np.clip(rgb,0,1)
        img.pixels.foreach_set(rgba.ravel())
        img.pack()
        MATERIAIS[nome]=('#FFFFFF',rug,0,False)
        return img
    def faixa(a,b,x):
        t=np.clip((x-a)/(b-a),0,1)
        return t*t*(3-2*t)
    ang,z=np.meshgrid(np.linspace(-pi,pi,512),np.linspace(1.485,1.82,384))
    x=abs(ang)
    pele=np.full((*z.shape,3),[.86,.615,.435])
    rubor=np.exp(-((x-.65)/.38)**2-((z-1.618)/.028)**2)+np.exp(-(x/.21)**2-((z-1.61)/.016)**2)
    pele+=rubor[:,:,None]*[.035,-.035,-.018]
    sombra=np.exp(-((x-.37)/.31)**2-((z-1.663)/.022)**2)
    pele-=sombra[:,:,None]*[.105,.105,.078]
    barba=faixa(1.602,1.532,z)*faixa(1.50,1.518,z)*faixa(1.75,1.04,x)
    barba+=.5*np.exp(-((z-1.582)/.007)**2)*faixa(.45,.20,x)
    pele-=barba[:,:,None]*(.08+.085*rng.random(z.shape))[:,:,None]*[1,.72,.43]
    pele-=np.exp(-((z-1.515)/.016)**2)[:,:,None]*.05
    ruido=rng.random(z.shape)
    limite=1.746-.057*faixa(.69,1.24,x)-.056*faixa(1.55,2.9,x)
    fade=faixa(limite-.005-.065*faixa(.72,1.22,x),limite+.006,z+.005*ruido)
    fios=.09+.12*ruido+.04*np.roll(ruido,1,axis=0)
    cabelo=pele+(fios[:,:,None]*[1,.72,.52]-pele)*fade[:,:,None]
    u,v=np.meshgrid(np.linspace(-1,1,128),np.linspace(-1,1,128))
    r=np.hypot(u,v)
    fibra=.35+.09*np.sin(61*np.arctan2(v,u)+r*4)+.08*rng.random(r.shape)
    iris=fibra[:,:,None]*[1,.54,.26]
    iris*=faixa(.17,.21,r)[:,:,None]*faixa(.43,.35,r)[:,:,None]
    olho=iris+faixa(.407,.432,r)[:,:,None]*([.92,.86,.79]-iris)
    olho+=np.exp(-((u-.11)**2+(v-.15)**2)/.0025)[:,:,None]
    return {'rosto':mapa('rosto',pele,.65),'corte':mapa('corte',cabelo,.84),'olho':mapa('olho',olho,.26)}

mapas=mapas_cabeca()

def detalhes_cabeca(bvh,pesos):
    cabelo=Parte('Cabelo • corte',['corte'])
    # A camada do corte segue os mesmos vértices do crânio até o fim do degradê.
    vs,fs=malha_cabeca(72,60)
    def limite(q):
        ang=abs(atan2(q.x,HC.y-q.y))
        return 1.731-.115*smooth(.68,1.20,ang)-.055*smooth(1.55,2.9,ang)
    fs=[f for f in fs if all(vs[k].z>limite(vs[k]) for k in f)]
    for i,q in enumerate(vs):
        vs[i]=q+(q-HC).normalized()*(.0007+.002*smooth(1.73,1.80,q.z))
    cabelo.add(compact((vs,fs)),'corte',pesos)
    sobr=Parte('Rosto • sobrancelhas',['sobrancelha'])
    olhos=Parte('Rosto • olhos',['olho'])
    lids=Parte('Rosto • pálpebras',['rosto'])
    fechados=[]
    for lado in (-1,1):
        centro=V((lado*.045,-.086,1.650))
        globo,faces=uvsphere(centro,.031,28,18)
        def superficie(x,z):
            return raio_superficie(bvh,x,z)[0].y
        for i,(x,y,z) in enumerate(globo):
            u=(x-centro.x)/.025
            v=(z-centro.z)/(.013 if z>centro.z else .010)
            abertura=1-u*u-v*v
            if y<centro.y:
                y=superficie(x,z)+.005-.011*clamp(abertura+.45)
            globo[i]=(x,y,z)
        olhos.add((globo,faces),'olho',pesos)
        caminho,raios=[],[]
        for i in range(16):
            t=i/15
            x=lado*(.015+.064*t)
            z=1.674+.006*sin(pi*t)-.002*t
            q=raio_superficie(bvh,x,z)[0]
            caminho.append(q+FRONT*.001)
            raios.append((.001+.0048*sin(pi*(.08+.92*t))**.6,.0019))
        sobr.add(tube(caminho,raios,8,FRONT),'sobrancelha',pesos)
        for cima in (1,):
            vs,fs=[],[]
            for i in range(27):
                u=i/13-1
                arco=max(0,1-u*u)**.78
                for j in range(7):
                    t=j/6
                    x=lado*(.045+u*lerp(.025,.042,t))
                    for fechado in (False,True):
                        margem=-.003 if fechado else (.012 if cima==1 else -.009)
                        z=1.65+.002*u+lerp(margem*arco,cima*.017*arco,t)
                        q=raio_superficie(bvh,x,z)[0]
                        esfera=centro.y-sqrt(max(0,.031**2-(x-centro.x)**2-(z-centro.z)**2))
                        q.y+=lerp(-.0025,.001,t)*arco
                        (fechados if fechado else vs).append(tuple(q))
                    if i and j:
                        k=len(vs)-1
                        fs.append((k-8,k-1,k,k-7)[::lado*cima])
            lids.add((vs,fs),'rosto',pesos)
    lids.chaves['Piscar']=fechados
    for nome,sinal in [('OlharEsquerda',1),('OlharDireita',-1)]:
        olhos.chaves[nome]=[(x+sinal*.005,y,z) for x,y,z in olhos.v]
    olhos.chaves['Piscar']=list(olhos.v)
    return [cabelo,sobr,olhos,lids]

def cabeca():
    pesos=rigido('Cabeca')
    pele=Parte('Rosto • planos faciais',['rosto'])
    geo_base=malha_cabeca(72,60)
    pele.add(geo_base,'rosto',pesos)
    bvh=BVHTree.FromPolygons([V(v) for v in geo_base[0]],geo_base[1])
    detalhes=detalhes_cabeca(bvh,pesos)
    # A última volta do pescoço reutiliza os índices do crânio para compartilhar as normais.
    neck = pescoco()
    inicio = len(pele.v)
    n = 72
    def indice(i):
        return inicio+i if i < len(neck.v)-n else inicio-n+i% n
    pele.v.extend(neck.v[:-n])
    pele.peso.extend(neck.peso[:-n])
    pele.cor.extend([(1,1,1)]*(len(neck.v)-n))
    pele.f.extend(tuple(indice(i) for i in f) for f in neck.f)
    pele.fm.extend([0]*len(neck.f))
    # Suaviza também as tangentes de ambos os lados da junção.
    import numpy as np
    voltas = np.array(pele.v[1:]).reshape(-1,n,3)
    perfil = np.concatenate((voltas[60:],voltas[:60][::-1]))
    angulos = np.arange(n)*2*pi/n-pi/2
    mascara = np.clip((np.sin(angulos)+.45)/.85,0,1)
    peso = .46*mascara[None,:,None]*np.exp(-((np.arange(len(perfil))[:,None,None]-32)/13)**2)
    for _ in range(110):
        perfil[1:-1] += peso[1:-1]*(perfil[2:]+perfil[:-2]-2*perfil[1:-1])
    voltas[:60] = perfil[32:][::-1]
    voltas[60:] = perfil[:32]
    novos = voltas.reshape(-1,3)
    delta = novos[:inicio-1]-np.array(pele.v[1:inicio])
    pele.v[1:] = list(map(tuple,novos))
    for pos in pele.chaves.values():
        pos[1:] = list(map(tuple,np.array(pos[1:])+delta))
        pos.extend(pele.v[inicio:])

    # --- orelhas
    orelhas = []
    for sx, nome in ((1, 'Orelha'), (-1, 'Orelha.001')):
        o = Parte(nome, ['pele'])
        hx = bvh.ray_cast(V((0.5 * sx, 0.014, 1.640)), V((-sx, 0, 0)))[0]
        c = hx + V((-0.0010 * sx, 0, 0))
        # Anéis da concha, anti-hélice e hélice; o lóbulo afina na base.
        vs, fs = [], []
        for j in range(18):
            r = .001 + .999*j/17
            for i in range(48):
                ang = 2*pi*i/48
                altura = r*sin(ang)
                largura = r*cos(ang)*(.89+.17*altura)
                relevo = .005 + .013*exp(-((r-.82)/.13)**2)
                relevo += .005*exp(-((r-.49)/.11)**2)*smooth(-.5,.45,sin(ang))
                relevo -= .028*smooth(.79,1,r)
                vs.append((c.x+sx*(relevo+.008*largura),c.y+.016*largura+.006*altura-.72*relevo,c.z+.034*altura))
                if j:
                    k=j*48+i
                    prox=j*48+(i+1)%48
                    fs.append((k-48,k,prox,prox-48)[::sx])
        fs.append(tuple(range(48))[::sx])
        def cor_orelha(q):
            centro = gauss(q,c,.030,.008,.014)
            return (1-.10*centro,.99-.19*centro,.98-.21*centro)
        o.add((vs,fs),'pele',pesos,cor=cor_orelha)
        orelhas.append(o)

    # --- boca (com a chave de forma "Fala" que o jogo anima)
    boca = Parte('Rosto • boca', ['labio', 'boca', 'dente', 'lingua'])
    def geo_boca(abre):
        """Constroi a boca; devolve lista de (geo, material) com topologia fixa."""
        N = 40
        us, ls = [], []
        for i in range(N):
            t = i / (N - 1)
            x = (-0.0385 + 0.077 * t)
            c = 2 * t - 1
            zu = 1.5640 + 0.0030 * c * c + 0.0034 * c
            gap = (0.0004 + abre * 0.0245) * (max(0.0, 1 - c * c)) ** (0.55 if abre else 0.8)
            us.append((x, zu, c))
            ls.append((x, zu - gap, c))
        def sup(x, z, desloc=0.0):
            h = raio_superficie(bvh, x, z)
            return h[0] + h[1] * desloc if h[0] else V((x, -0.11, z))
        saidas = []
        # labio superior e inferior (tubos mais discretos e sorriso suave)
        for superior, curva in ((True,us),(False,ls)):
            vs,fs = [],[]
            for i,(x,z,c) in enumerate(curva):
                volume = max(.005,1-c*c)**.75
                largura = (.006+.0027*exp(-((abs(c)-.28)/.18)**2)) if superior else .0115
                for j in range(9):
                    t = j/8
                    altura = z + (1 if superior else -1)*largura*volume*t
                    vs.append(tuple(sup(x,altura,volume*(.0038+.0045*sin(pi*t))*(1-t*t)**1.7)))
                    if i and j:
                        k=len(vs)-1
                        fs.append((k-10,k-1,k,k-9)[::1 if superior else -1])
            saidas.append(((vs,fs),'labio'))
        # interior escuro entre os labios (faixa) + dentes + lingua
        top = [sup(x, z + 0.0012, -0.0012) for x, z, c in us]
        bot = [sup(x, z - 0.0012, -0.0012) for x, z, c in ls]
        vs = [tuple(p) for p in top] + [tuple(p) for p in bot]
        fs = [(i, i + 1, N + i + 1, N + i) for i in range(N - 1)]
        saidas.append(((vs, fs), 'boca'))
        dentes_top = [sup(x, z + 0.0006, -0.0006) for x, z, c in us]
        dentes_bot = [sup(x, z - 0.0070 * (0.2 + 0.8 * max(0, 1 - c * c) ** 0.6) * (1 if abre else 0.001), -0.0006) for x, z, c in us]
        vs = [tuple(p) for p in dentes_top] + [tuple(p) for p in dentes_bot]
        saidas.append(((vs, [(i, i + 1, N + i + 1, N + i) for i in range(N - 1)]), 'dente'))
        lt = [sup(x * 0.62, z - 0.0000 - (z - (ls[i][1])) * 0.0, -0.0022) for i, (x, z, c) in enumerate(ls)]
        lt_top = [sup(x * 0.62, zl + (0.0105 if abre else 0.0003) * max(0, 1 - c * c) ** 0.7, -0.0020) for (x, zl, c) in ls]
        vs = [tuple(p) for p in lt_top] + [tuple(p) for p in lt]
        saidas.append(((vs, [(i, i + 1, N + i + 1, N + i) for i in range(N - 1)]), 'lingua'))
        return saidas
    rep = geo_boca(0.0)
    aberta = geo_boca(1.0)
    for (geo, mat) in rep:
        base = boca.add(geo,mat,pesos)
        if mat == 'labio':
            for i in range(len(geo[0])):
                t=(i%9)/8
                brilho=.84+.16*sin(pi*t)
                boca.cor[base+i]=(brilho,brilho,brilho)
    abre_pos = []
    for (geo, mat) in aberta:
        abre_pos.extend(tuple(p) for p in geo[0])
    boca.chaves['Fala'] = abre_pos

    return [pele, boca] + orelhas + detalhes

# ----------------------------------------------------------------------------
# Bolsa de palha a tiracolo
# ----------------------------------------------------------------------------
def super_caixa(c, h, e=0.30, nu=44, nv=30, tecer=0.0, freq=(26, 18), rot=None):
    """Superelipsoide (caixa de cantos arredondados) com relevo de trama opcional."""
    R = rot if rot is not None else Matrix.Identity(3)
    def sc(a, ex):
        return math.copysign(abs(a) ** ex, a)
    vs, uvs = [], []
    for j in range(nv + 1):
        v = -pi / 2 + pi * j / nv
        for i in range(nu):
            u = -pi + 2 * pi * i / nu
            x = h[0] * sc(cos(v), e) * sc(cos(u), e)
            y = h[1] * sc(cos(v), e) * sc(sin(u), e)
            z = h[2] * sc(sin(v), e)
            p = V((x, y, z))
            if tecer:
                n = p.normalized()
                w = 0.5 + 0.5 * sin(freq[0] * u) * sin(freq[1] * v)
                p = p + V((n.x * h[0] / max(h), n.y * h[1] / max(h), n.z * h[2] / max(h))).normalized() * tecer * w
            vs.append(tuple(V(c) + R @ p))
            uvs.append((u, v))
    fs = []
    for j in range(nv):
        for i in range(nu):
            a = j * nu + i
            b = j * nu + (i + 1) % nu
            fs.append((a, a + nu, b + nu, b))
    return vs, orient_outward(vs, fs, V(c)), uvs

def bolsa():
    peso = rigido('Torax')
    corpo = Parte('Bolsa • corpo de lona', ['palha'])
    base = hexlin(MATERIAIS['palha'][0])
    def trama(q):
        a = 0.5 + 0.5 * sin(q.y * 330) * sin(q.z * 380)
        k = lerp(0.61, 1.0, a)
        return (k, k * 0.98, k * 0.95)
    c = V((0.132, -0.129, 1.016))
    rot = Matrix.Rotation(0.06, 3, 'Y') @ Matrix.Rotation(-0.75, 3, 'Z')
    vs, fs, _ = super_caixa(c, (0.031, 0.093, 0.076), 0.34, 128, 96, 0.0032, (24, 16), rot)
    corpo.add((vs, fs), 'palha', peso, cor=trama)
    aba = Parte('Bolsa • aba', ['palha'])
    vs, fs, _ = super_caixa(c + rot @ V((0.0285, 0.0, 0.037)), (0.0075, 0.098, 0.052), 0.29, 128, 80, 0.0026, (24, 14), rot)
    aba.add((vs, fs), 'palha', peso, cor=trama)
    couro = Parte('Bolsa • tira', ['couro'])
    vs, fs, _ = super_caixa(c + rot @ V((0.0365, 0.0, -0.002)), (0.0040, 0.0125, 0.046), 0.25, 20, 14, 0, (1, 1), rot)
    couro.add((vs, fs), 'couro', peso)
    latao = Parte('Bolsa • fivela', ['latao'])
    vs, fs, _ = super_caixa(c + rot @ V((0.0395, 0.0, -0.040)), (0.0050, 0.0185, 0.0095), 0.25, 20, 14, 0, (1, 1), rot)
    latao.add((vs, fs), 'latao', peso)
    # alca de corda: conectada FIRME nas duas pontas dentro da bolsa, rente ao corpo
    def ft(x, z, off=0.0055):
        return V((x, y_tronco(z, x, off, True), z))
    def bk(x, z, off=0.0055):
        return V((x, y_tronco(z, x, off, False), z))
    frente = [V((0.087, -0.163, 1.067)), V((0.065, -0.151, 1.105)), ft(0.044, 1.142), ft(0.016, 1.191), ft(-0.014, 1.262), ft(-0.078, 1.345), ft(-0.098, 1.407)]
    topo = [V((-0.110, -0.004, 1.452))]
    costas = [bk(-0.106, 1.404), bk(-0.048, 1.300), bk(0.042, 1.190), bk(0.132, 1.085), V((0.177, 0.006, 1.109)), V((0.178, -0.071, 1.067))]
    caminho = catmull(frente + topo + costas, 7)
    alca = Parte('Bolsa • alça transversal', ['corda'])
    L = len(caminho)
    def cor_corda(q):
        k = lerp(0.80, 1.0, 0.5 + 0.5 * sin((q.x * 1.0 + q.y * 2.3 + q.z * 1.7) * 330))
        return (k, k * 0.98, k * 0.94)
    alca.add(tube(caminho, [(0.0105, 0.0070)] * L, 10, FRONT, round_start=True, round_end=True), 'corda', peso, cor=cor_corda)
    for parte in (corpo, aba, couro, latao, alca):
        pos=[]
        for x,y,z in parte.v:
            t=smooth(1.40,1.02,z) if parte is alca else 1
            pos.append((x+.007*t,y-.003*t,z+.002*t))
        parte.chaves['Balanco']=pos
    return [corpo, aba, couro, latao, alca]

# ----------------------------------------------------------------------------
# Montagem
# ----------------------------------------------------------------------------
def montar():
    partes = [camisa_corpo(), camisa_detalhes(), botoes(), gola(), peito_camiseta(), calca_quadril()]
    for lado, sg in LADOS:
        pm, pd = mangas(lado, sg)
        partes += [pm, pd, pele_braco(lado, sg)]
        pc, pb = calca_perna(lado, sg)
        partes += [pc, pb, perna_pele_pe(lado, sg)]
    partes += cabeca()
    partes += bolsa()
    for p in partes:
        criar_objeto(p)
    # Nomes de malha (dados) iguais aos dos objetos, para o glTF ficar legivel
    for o in OBJETOS:
        o.data.name = o.name
    return partes

def nomes_e_contagem():
    tv = tf = 0
    for o in OBJETOS:
        tv += len(o.data.vertices)
        tf += len(o.data.polygons)
        print("  %-34s verts=%6d faces=%6d mats=%d vgroups=%d" % (o.name, len(o.data.vertices), len(o.data.polygons), len(o.data.materials), len(o.vertex_groups)))
    print("TOTAL verts=%d faces=%d objetos=%d" % (tv, tf, len(OBJETOS)))

# ----------------------------------------------------------------------------
# Exportacao
# ----------------------------------------------------------------------------
def exportar():
    bpy.ops.wm.save_as_mainfile(filepath=SAIDA_BLEND)
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in [raiz, arm] + OBJETOS:
        o.hide_set(False)
        o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    kw = dict(filepath=SAIDA_GLB, export_format='GLB', use_selection=True, export_apply=False,
              export_cameras=False, export_lights=False, export_animations=False, export_yup=True,
              export_skins=True, export_morph=True, export_materials='EXPORT', export_image_format='AUTO',
              export_normals=True, export_texcoords=True, export_vertex_color='ACTIVE', export_extras=False)
    kw = {k: v for k, v in kw.items() if k in props}
    r = bpy.ops.export_scene.gltf(**kw)
    print("EXPORT", r, SAIDA_GLB, os.path.getsize(SAIDA_GLB))

# ----------------------------------------------------------------------------
# Previas (renderizacao)
# ----------------------------------------------------------------------------
def preparar_render():
    sc = cena
    for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT', 'CYCLES'):
        try:
            sc.render.engine = eng
            break
        except TypeError:
            continue
    print("RENDER engine:", sc.render.engine)
    if sc.render.engine == 'CYCLES':
        sc.cycles.samples = 24
        sc.cycles.use_denoising = False
    sc.render.resolution_x, sc.render.resolution_y = 900, 1100
    sc.render.image_settings.file_format = 'PNG'
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('Fundo')
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (*hexlin('#F7EBD6'), 1)
    bg.inputs['Strength'].default_value = 1.0
    sc.world = w
    luzes = []
    for nome, loc, energia, cor in (('Principal', (-3.0, -4.0, 5.0), 3.2, (1, 0.95, 0.88)), ('Preench', (4.0, -3.0, 2.5), 1.3, (0.9, 0.95, 1)), ('Contorno', (1.0, 4.0, 4.0), 1.6, (1, 1, 1))):
        ld = bpy.data.lights.new(nome, 'SUN')
        ld.energy = energia
        ld.color = cor
        ld.angle = 0.25
        lo = bpy.data.objects.new(nome, ld)
        lo.location = loc
        d = V((0, 0, 1.0)) - V(loc)
        lo.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(lo)
        luzes.append(lo)
    cd = bpy.data.cameras.new('Cam')
    co = bpy.data.objects.new('Cam', cd)
    sc.collection.objects.link(co)
    sc.camera = co
    return co

def olhar(co, loc, alvo, escala=None, lente=None):
    co.location = loc
    co.rotation_euler = (V(alvo) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
    if escala:
        co.data.type = 'ORTHO'
        co.data.ortho_scale = escala
    else:
        co.data.type = 'PERSP'
        co.data.lens = lente or 60

def render_vista(co, nome, loc, alvo, escala=None, lente=None, res=None):
    if res:
        cena.render.resolution_x, cena.render.resolution_y = res
    olhar(co, loc, alvo, escala, lente)
    cena.render.filepath = os.path.join(RENDER_DIR, nome + '.png')
    bpy.ops.render.render(write_still=True)
    print("RENDER", cena.render.filepath)

def rotacionar(osso, eixo, ang, pivo=None):
    pb = arm.pose.bones[osso]
    pivo = pivo if pivo is not None else (arm.matrix_world.inverted() @ H(osso))
    M = Matrix.Translation(pivo) @ Matrix.Rotation(ang, 4, eixo) @ Matrix.Translation(-pivo)
    pb.matrix = M @ pb.matrix
    bpy.context.view_layer.update()

def poses(co):
    # pose: bracos a frente com cotovelo dobrado, perna de passo, tronco inclinado
    for lado in ('L', 'R'):
        pass
    rotacionar('Torax', 'X', -0.25)
    rotacionar('Braco.L', 'X', -1.25)
    rotacionar('Antebraco.L', 'X', -0.9)
    rotacionar('Braco.R', 'X', -0.8)
    rotacionar('Antebraco.R', 'X', -1.4)
    rotacionar('Coxa.L', 'X', -0.7)
    rotacionar('Canela.L', 'X', 0.9)
    rotacionar('Coxa.R', 'X', 0.45)
    rotacionar('Cabeca', 'Z', 0.35)
    render_vista(co, 'pose-a-3q', (3.1, -3.4, 1.2), (0, 0, 0.9), 2.4, res=(1000, 1100))
    render_vista(co, 'pose-a-lado', (4.5, 0, 1.0), (0, 0, 0.9), 2.4, res=(1000, 1100))
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    # pose B: bracos erguidos (nado/vara), pernas sentadas
    rotacionar('Braco.L', 'Y', 1.4)
    rotacionar('Braco.R', 'X', -2.4)
    rotacionar('Coxa.L', 'X', -1.5)
    rotacionar('Canela.L', 'X', 1.6)
    rotacionar('Coxa.R', 'X', -1.5)
    rotacionar('Canela.R', 'X', 1.6)
    render_vista(co, 'pose-b-3q', (3.1, -3.4, 1.2), (0, 0, 0.9), 2.4, res=(1000, 1100))
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()

def renderizar():
    os.makedirs(RENDER_DIR, exist_ok=True)
    co = preparar_render()
    cena.render.resolution_x, cena.render.resolution_y = 900, 1100
    render_vista(co, 'frente', (0, -6, 0.92), (0, 0, 0.92), 2.15, res=(800, 1100))
    render_vista(co, 'tres-quartos', (3.3, -4.3, 1.2), (0, 0, 0.93), 2.15, res=(800, 1100))
    render_vista(co, 'perfil', (6, 0, 0.92), (0, 0, 0.92), 2.15, res=(800, 1100))
    render_vista(co, 'costas', (0, 6, 0.92), (0, 0, 0.92), 2.15, res=(800, 1100))
    render_vista(co, 'rosto-frente', (0, -3.2, 1.64), (0, 0, 1.64), 0.62, res=(900, 900))
    render_vista(co, 'rosto-3q', (1.9, -2.6, 1.70), (0, 0, 1.63), 0.62, res=(900, 900))
    render_vista(co, 'maos', (1.4, -1.6, 0.9), (0.25, -0.03, 0.88), 0.55, res=(900, 900))
    render_vista(co, 'pes', (1.2, -2.2, 0.15), (0.0, -0.05, 0.14), 0.62, res=(900, 700))
    poses(co)

# ----------------------------------------------------------------------------
if __name__ == '__main__' or True:
    montar()
    nomes_e_contagem()
    if DO_RENDER:
        renderizar()
    if DO_EXPORT:
        exportar()
