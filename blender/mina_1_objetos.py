# DUCKBOUND: entrada da mina refeita com pecas de verdade (tabuas, cintas, rebites, aduelas, rodas com raios) na mesma composicao do modelo enviado.
# uso: blender -b --factory-startup -P mina_1_objetos.py -- public/modelos/mina.glb [PREVIA.png]
# Medidas no eixo do jogo (x, altura, z), ja na posicao do mundo; o Blender usa (x, -z, altura). O material de cada peca e so um nome: a textura e procedural, feita no jogo.
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix, noise
A = sys.argv[sys.argv.index('--') + 1:]; SAIDA = os.path.abspath(A[0]); PREVIA = A[1] if len(A) > 1 else None
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; R = random.Random(7); PI = math.pi
CHAO = .38; T = Matrix.Translation; Rx = lambda a: Matrix.Rotation(a, 4, 'X'); Ry = lambda a: Matrix.Rotation(a, 4, 'Y'); Rz = lambda a: Matrix.Rotation(a, 4, 'Z')
def em(x, y, z, giro=0): return T((x, -z, y)) @ Rz(giro)  # posicao do jogo -> Blender
MATS = {n: bpy.data.materials.new(n) for n in ('madeira', 'cabo', 'ferro', 'aco', 'ouro', 'tinta', 'corda', 'esmalte')}; COR = dict(madeira=(.30, .18, .09), cabo=(.55, .36, .18), ferro=(.12, .10, .09), aco=(.35, .35, .36), ouro=(1, .7, .2), tinta=(.05, .03, .02), corda=(.5, .38, .22), esmalte=(.45, .06, .04))
for n, m in MATS.items(): m.diffuse_color = (*COR[n], 1)
class Obra:
    def __init__(s): s.v, s.f, s.uv, s.mat, s.tom = [], [], [], [], []
    def poe(s, bm, mat, M=Matrix(), tom=None, uv=None):
        bm.verts.ensure_lookup_table(); bm.normal_update(); k = len(s.v); t = R.random() if tom is None else tom; ua, ub = R.random() * 7, R.random() * 7
        for v in bm.verts: s.v.append(M @ v.co)
        for f in bm.faces:
            e = max(range(3), key=lambda i: abs(f.normal[i])); ot = [i for i in range(3) if i != e]
            if ot[0] != 0 and mat in ('madeira', 'cabo'): ot = ot  # o veio corre no X local; faces de topo ficam com o corte
            s.f.append([k + v.index for v in f.verts]); s.uv.append([uv(v.co, f) if uv else (v.co[ot[0]] * .8 + ua, v.co[ot[1]] * .8 + ub) for v in f.verts]); s.mat.append(mat); s.tom.append(t)
        bm.free()
    def bloco(s, tam, mat, M=Matrix(), quina=.012, seg=1, torto=0., corte=1, tom=None, afina=1., lascado=0.):  # paralelepipedo com quina quebrada; torto = empeno, lascado = pontas irregulares
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        if corte > 1: bmesh.ops.bisect_plane; bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.x - e.verts[1].co.x) > .5], cuts=corte - 1, use_grid_fill=True)
        sem = R.random() * 90
        for v in bm.verts:
            x, y, z = v.co; k = 1 + (afina - 1) * (x + .5); v.co = Vector((x * tam[0], y * tam[1] * k, z * tam[2] * k)); q = Vector((x * tam[0] * 1.3 + sem, y * 3, z * 3))
            if torto: v.co += Vector((0, noise.noise(q) * torto, noise.noise(q + Vector((9, 4, 2))) * torto))
            if lascado and abs(abs(x) - .5) < 1e-4: v.co.x += (R.random() - .5) * lascado
        bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0) > .5], offset=quina, segments=seg, affect='EDGES', profile=.65, clamp_overlap=True); s.poe(bm, mat, M, tom)
    def torno(s, perfil, seg, mat, M=Matrix(), tom=None, oval=1., arco=2 * PI):  # perfil [(raio, altura)] girado em Z
        bm = bmesh.new(); n = len(perfil); fecha = arco > 6.28; cols = seg if fecha else seg + 1; vs = [[bm.verts.new((max(r, 1e-4) * math.cos(arco * j / seg), max(r, 1e-4) * math.sin(arco * j / seg) * oval, z)) for r, z in perfil] for j in range(cols)]
        for j in range(seg):
            for i in range(n - 1): bm.faces.new((vs[j][i], vs[(j + 1) % cols][i], vs[(j + 1) % cols][i + 1], vs[j][i + 1]))
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-4); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); rm = max(p[0] for p in perfil); ua = R.random() * 5; s.poe(bm, mat, M, tom, lambda c, f: (c.z * .8 + ua, math.atan2(c.y, c.x) / 6.2832 * max(1, round(rm * 5)) * .8))
    def fita(s, pts, larg, esp, mat, M=Matrix(), fecha=False, tom=None):  # barra chata dobrada num caminho; pts = [(ponto, normal para fora)]
        bm = bmesh.new(); n = len(pts); an = []
        for i, (p, nn) in enumerate(pts):
            p, nn = Vector(p), Vector(nn).normalized(); a, b = Vector(pts[(i + 1) % n if fecha else min(n - 1, i + 1)][0]), Vector(pts[i - 1 if fecha else max(0, i - 1)][0]); l = (a - b).normalized().cross(nn).normalized() * larg / 2; c = esp * .35; an.append([bm.verts.new(q) for q in (p - l, p - l + nn * (esp - c), p - l * (1 - 2 * c / larg) + nn * esp, p + l * (1 - 2 * c / larg) + nn * esp, p + l + nn * (esp - c), p + l)])
        for i in range(n if fecha else n - 1):
            a, b = an[i], an[(i + 1) % n]
            for j in range(6): bm.faces.new((a[j], a[(j + 1) % 6], b[(j + 1) % 6], b[j]))
        if not fecha: bm.faces.new(an[0]); bm.faces.new(an[-1][::-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); s.poe(bm, mat, M, tom)
    def cano(s, pts, raio, lados, mat, M=Matrix(), fecha=False, tom=None, oval=1.):
        bm = bmesh.new(); P = [Vector(p) for p in pts]; n = len(P); an = []; ref = Vector((.21, .13, .97))
        for i, p in enumerate(P):
            t = ((P[(i + 1) % n] - P[i - 1]) if fecha else (P[min(n - 1, i + 1)] - P[max(0, i - 1)])).normalized(); b = t.cross(ref).normalized(); u = b.cross(t); r = raio(i / max(1, n - 1)) if callable(raio) else raio; an.append([bm.verts.new(p + u * math.cos(2 * PI * j / lados) * r + b * math.sin(2 * PI * j / lados) * r * oval) for j in range(lados)])
        for i in range(n if fecha else n - 1):
            for j in range(lados): bm.faces.new((an[i][j], an[(i + 1) % n][j], an[(i + 1) % n][(j + 1) % lados], an[i][(j + 1) % lados]))
        if not fecha: bm.faces.new(an[0]); bm.faces.new(an[-1][::-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); comp = [0]
        for a, b in zip(P[:-1], P[1:]): comp.append(comp[-1] + (b - a).length)
        ua = R.random() * 5; e = max(range(3), key=lambda i: max(p[i] for p in P) - min(p[i] for p in P)); s.poe(bm, mat, M, tom, lambda c, f: (c[e] * .8 + ua, (c[(e + 1) % 3] + c[(e + 2) % 3]) * .8))
    def rebite(s, M, r=.018, mat='ferro'): s.torno([(r * 1.05, 0), (r * .95, r * .35), (r * .6, r * .68), (0, r * .8)], 7, mat, M, .5)
    def porca(s, M, r=.034): s.torno([(r * 1.7, 0), (r * 1.7, r * .22), (r, r * .24), (r, r * .85), (r * .8, r), (0, r)], 6, 'ferro', M, .4)
    def pepita(s, M, r, mat='ouro', det=1):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=det, radius=r); q = Vector((R.random() * 40, R.random() * 40, R.random() * 40)); e = Vector((1 + R.random() * .5, .8 + R.random() * .3, .62 + R.random() * .25))
        for v in bm.verts: d = v.co.normalized(); v.co = Vector((v.co.x * e.x, v.co.y * e.y, v.co.z * e.z)) * (1 + .32 * noise.noise(d * 1.6 + q) + .14 * noise.noise(d * 4.2 + q))
        s.poe(bm, mat, M)
O = Obra()
PARA = lambda d: Vector((0, 0, 1)).rotation_difference(Vector(d)).to_matrix().to_4x4()

# ---------- portico: dois esteios de tora esquadrejada, viga dupla, maos-francesas e chapas parafusadas ----------
PX, PZ = -.6, 10.15; H = 3.25
for s_ in (-1, 1):
    M = em(PX + s_ * 1.62, CHAO - .35, PZ) @ Ry(-s_ * .045); O.bloco((H + .5, .40, .36), 'madeira', M @ T((0, 0, (H + .5) / 2)) @ Ry(-PI / 2), .035, 2, .035, 9, .35 + s_ * .1, .94)
    O.bloco((1.25, .20, .17), 'madeira', em(PX + s_ * 1.13, CHAO + H - .48, PZ) @ Ry(-s_ * PI / 4), .02, 1, .012, 4)
    for y_ in (.35, 1.1): O.fita([((.205 * a, -.185 * b, 0), (a, -b, 0)) for a, b in ((1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0))], .075, .009, 'ferro', M @ T((0, 0, y_ + .35)))
    for y_ in (.35, 1.1): [O.rebite(M @ T((a, .20, y_ + .35)) @ Rx(-PI / 2), .016) for a in (-.13, .13)]
    O.bloco((.34, .012, .42), 'ferro', em(PX + s_ * 1.60, CHAO + H + .02, PZ - .198), .004, 1); [O.porca(em(PX + s_ * 1.60 + a, CHAO + H + b, PZ - .205) @ Rx(-PI / 2), .022) for a in (-.11, .11) for b in (-.12, .16)]
O.bloco((4.35, .34, .33), 'madeira', em(PX, CHAO + H + .14, PZ), .035, 2, .04, 14, .45, .97, .05); O.bloco((3.9, .30, .16), 'madeira', em(PX + .1, CHAO + H + .40, PZ + .06), .02, 1, .03, 10, .7, 1, .08)
for i in range(6): O.bloco((1.5 + R.random() * .5, .24, .05), 'madeira', em(PX - 1.5 + i * .6, CHAO + H + .52, PZ + .55) @ Rz(PI / 2) @ Ry(.10 * R.random()), .008, 1, .012, 3, None, 1, .1)  # pranchas do teto entrando na rocha
# placa: tabua gasta pendurada por ferros, com as letras queimadas
Pp = em(PX - .02, CHAO + H - .36, PZ - .30, PI) @ Ry(-.045); O.bloco((2.75, .055, .46), 'madeira', Pp, .012, 2, .012, 12, .92, 1, .09)
for a in (-1.12, 1.12): O.fita([((a, .02, .50), (0, 1, 0)), ((a, .035, .30), (0, 1, 0)), ((a, .03, .05), (0, 1, 0)), ((a, .03, -.12), (0, 1, 0))], .05, .008, 'ferro', Pp); [O.rebite(Pp @ T((a, -.028, z_)) @ Rx(PI / 2), .02) for z_ in (-.1, .12)]
cu = bpy.data.curves.new('t', 'FONT'); cu.body = 'KEEP OUT'; cu.size = .40; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = .0035; cu.resolution_u = 2; cu.space_character = 1.08; cu.offset = .008; to = bpy.data.objects.new('t', cu); sc.collection.objects.link(to); dg = bpy.context.evaluated_depsgraph_get(); tm = to.evaluated_get(dg).to_mesh(); bm = bmesh.new(); bm.from_mesh(tm)
for v in bm.verts: v.co += Vector((noise.noise(v.co * 9) * .012, noise.noise(v.co * 9 + Vector((5, 5, 5))) * .012, 0))
O.poe(bm, 'tinta', Pp @ T((0, -.0285, -.01)) @ Rx(PI / 2), .5); bpy.data.objects.remove(to)
# gancho da lanterna da placa
GX, GY, GZ = -2.32, 3.36, 8.88; O.cano([(PX - 1.62, -(PZ - .18), CHAO + H - .02), (GX, -(PZ - .7), GY + .12), (GX, -(GZ + .06), GY + .10), (GX, -(GZ - .03), GY + .05), (GX, -(GZ), GY)], .017, 7, 'ferro'); O.cano([(PX - 1.62, -(PZ - .18), CHAO + H - .55), (GX + .05, -(PZ - .75), GY + .08)], .012, 6, 'ferro')

# trilhos e vagonete: agora sao o modelo enviado (public/modelos/carrinho.glb), montados em src/mundo/mina.js
for x, z in ((.32, 6.35), (-1.62, 6.2), (1.15, 8.1), (-1.5, 8.5), (1.05, 6.9)): O.pepita(em(x, CHAO + .03, z) @ Rz(R.random() * 6), .045 + R.random() * .05, 'ouro', 2)

# ---------- barris: aduelas separadas, aros de ferro com emenda rebitada e tampa afundada ----------
def barril(x, z, giro, h=.98, r0=.30, r1=.385, tampa=True, tomba=None):
    M = em(x, CHAO, z, giro) if tomba is None else tomba; n = 15; rr = lambda t: r0 + (r1 - r0) * (1 - (2 * t - 1) ** 2)
    for k in range(n):
        bm = bmesh.new(); a0, a1 = 2 * PI * k / n + .012, 2 * PI * (k + 1) / n - .012; sobe = (R.random() - .5) * .014; F, B = [], []
        for i in range(8): t = i / 7; F.append([bm.verts.new((rr(t) * math.cos(a) * c, rr(t) * math.sin(a) * c, h * t + sobe)) for a, c in ((a0, .992), (a0 + .035, 1.004), ((a0 + a1) / 2, 1.007), (a1 - .035, 1.004), (a1, .992))]); B.append([bm.verts.new(((rr(t) - .032) * math.cos(a), (rr(t) - .032) * math.sin(a), h * t + sobe)) for a in (a0, a1)])
        for i in range(7):
            for j in range(4): bm.faces.new((F[i][j], F[i][j + 1], F[i + 1][j + 1], F[i + 1][j]))
            bm.faces.new((B[i][1], B[i][0], B[i + 1][0], B[i + 1][1])); bm.faces.new((B[i][0], F[i][0], F[i + 1][0], B[i + 1][0])); bm.faces.new((F[i][4], B[i][1], B[i + 1][1], F[i + 1][4]))
        bm.faces.new((*F[7], B[7][1], B[7][0])); bm.faces.new((B[0][0], B[0][1], *F[0][::-1])); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); u0 = R.random() * 6; O.poe(bm, 'madeira', M, None, lambda c, f, u0=u0, a0=a0: (c.z * .8 + u0, (math.atan2(c.y, c.x) - a0) * r1 * .8 + u0))
    for t, lg in ((.055, .05), (.27, .045), (.73, .045), (.945, .05)):
        O.fita([(((rr(t) + .003) * math.cos(a), (rr(t) + .003) * math.sin(a), h * t), (math.cos(a), math.sin(a), 0)) for a in [2 * PI * i / 24 for i in range(24)]], lg, .007, 'ferro', M, True); [O.rebite(M @ T(((rr(t) + .010) * math.cos(a), (rr(t) + .010) * math.sin(a), h * t)) @ PARA((math.cos(a), math.sin(a), 0)), .011) for a in (.9, 1.02)]
    if tampa:
        for i in range(5): y = (i - 2) * .115; w = 2 * math.sqrt(max(.001, (r0 - .03) ** 2 - y * y)); O.bloco((w, .111, .022), 'madeira', M @ T((0, y, h - .055)), .005, 1, 0, 1)
barril(-3.55, 9.0, .3); barril(-4.42, 8.55, 1.4, .92, .29, .37); barril(2.75, 9.25, 2.2, 1.0, .31, .40)

# ---------- ferramentas ----------
def cabo(M, comp, r=.021):  # madeira torneada, oval, com barriga na ponta
    O.torno([(0, 0), (r * 1.05, .002), (r * 1.32, .02), (r * 1.2, .08), (r * .92, .22), (r * .95, comp * .6), (r * 1.12, comp * .85), (r * 1.0, comp), (0, comp + .001)], 10, 'cabo', M, .5, .78)
def marreta(M):
    cabo(M, .92, .023); C = M @ T((0, 0, .885)); O.bloco((.155, .115, .115), 'aco', C, .024, 2, .002, 2, .5)
    for s_ in (-1, 1): O.torno([(.052, 0), (.054, .03), (.070, .052), (.072, .078), (.064, .088), (0, .092)], 8, 'aco', C @ T((s_ * .070, 0, 0)) @ Ry(s_ * PI / 2) @ Rz(PI / 8), .5)
    O.torno([(.030, .055), (.034, .062), (.028, .068), (0, .069)], 8, 'cabo', C, .3, .8); O.bloco((.045, .008, .012), 'aco', C @ T((0, 0, .072)), .002)
def picareta(M):
    cabo(M, .95, .023); C = M @ T((0, 0, .915)); bm = bmesh.new(); an = []; n = 17
    for i in range(n):
        t = i / (n - 1) * 2 - 1; x = t * .43; z = .02 - .115 * t * t; e = abs(t); w = .030 * (1 - .82 * e ** 2.2) if t < 0 else .030 * (1 - .15 * e) + .018 * max(0, e - .6) * 2.2; h = .032 * (1 - .80 * e ** 2) + (.012 if e < .15 else 0); w += .012 if e < .15 else 0; inc = -.53 * t; an.append([bm.verts.new((x + math.sin(inc) * b * -1, a, z + math.cos(inc) * b)) for a, b in ((-w, -h * .6), (-w, h * .6), (-w * .6, h), (w * .6, h), (w, h * .6), (w, -h * .6), (w * .6, -h), (-w * .6, -h))])
    for a, b in zip(an[:-1], an[1:]):
        for j in range(8): bm.faces.new((a[j], a[(j + 1) % 8], b[(j + 1) % 8], b[j]))
    bm.faces.new(an[0]); bm.faces.new(an[-1][::-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); O.poe(bm, 'aco', C, .5); O.torno([(.036, -.045), (.038, .046), (.030, .052), (0, .053)], 10, 'aco', C @ T((0, 0, .012)), .5, .8)
def pa(M):
    cabo(M @ T((0, 0, .30)), .86, .019); bm = bmesh.new(); an = []; N_, M_ = 8, 9
    for i in range(M_):
        t = i / (M_ - 1); w = .125 * (1 - .06 * t) if t > .32 else .125 * math.sqrt(max(.02, 1 - ((.32 - t) / .32) ** 2 * .96)); an.append([bm.verts.new((w * (j / N_ * 2 - 1), -.020 * (1 - (j / N_ * 2 - 1) ** 2) * (1.2 - t * .4) + .03 * (1 - t) ** 2, t * .30)) for j in range(N_ + 1)])
    for a, b in zip(an[:-1], an[1:]):
        for j in range(N_): bm.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
    g = bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.005); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); O.poe(bm, 'aco', M, .3)
    for s_ in (-1, 1): O.cano([(s_ * .035, -.004, .298), (s_ * .122, .004, .298)], .010, 6, 'aco', M)
    O.torno([(.014, .18), (.026, .27), (.027, .47), (.021, .475)], 10, 'aco', M, .3); [O.rebite(M @ T((0, -.026, z_)) @ Rx(PI / 2), .010, 'aco') for z_ in (.36, .43)]
    D = M @ T((0, 0, 1.15)); O.cano([(0, 0, -.02), (.055, 0, .035), (.066, 0, .10), (.055, 0, .12)], .012, 7, 'esmalte', D); O.cano([(0, 0, -.02), (-.055, 0, .035), (-.066, 0, .10), (-.055, 0, .12)], .012, 7, 'esmalte', D); O.cano([(-.068, 0, .115), (.068, 0, .115)], .017, 8, 'cabo', D)
marreta(em(-3.02, CHAO + .01, 8.52, .35) @ Rx(.30) @ Ry(-.10) @ T((0, 0, .06))); picareta(em(-3.75, CHAO + 1.02, 8.82, .5) @ Rx(-PI / 2 + .02) @ Rz(.0) @ T((0, 0, -.42))); pa(em(1.42, CHAO + .02, 9.62, -.2) @ Rx(-.17) @ Ry(.07))
# rolo de corda no esteio, balde e caixote
for k in range(5): O.cano([(math.cos(a) * (.17 + .012 * math.sin(k * 2.1)), .02 * math.sin(a * 2 + k) - .03 * (k % 2), math.sin(a) * (.23 + .012 * k)) for a in [2 * PI * i / 20 for i in range(20)]], .017, 6, 'corda', em(PX + 1.64, CHAO + 1.62, PZ - .26 - .018 * k) @ Ry(.06 * k), True)
O.cano([(0, .14, 0), (0, -.10, .0), (0, -.13, .06)], .014, 6, 'ferro', em(PX + 1.64, CHAO + 1.88, PZ - .16))
Mb = em(3.28, CHAO, 8.35); O.torno([(0, .012), (.135, .012), (.138, 0), (.145, .0), (.182, .30), (.188, .30), (.188, .312), (.176, .312), (.138, .03), (0, .03)], 20, 'aco', Mb, .8); O.fita([((.150 * math.cos(a), .150 * math.sin(a), .09), (math.cos(a), math.sin(a), 0)) for a in [2 * PI * i / 20 for i in range(20)]], .02, .004, 'ferro', Mb, True); O.cano([(math.cos(a) * .186, .14 * math.sin(a) * .55 - .02, .30 + math.sin(a) * .10) for a in [PI * i / 10 for i in range(11)]], .006, 5, 'ferro', Mb)
Mc = em(3.75, CHAO, 9.35, .4)
for k in range(3):
    for s_ in (-1, 1): O.bloco((.78, .025, .17), 'madeira', Mc @ T((0, s_ * .27, .10 + k * .185)), .005, 1, .005, 3); O.bloco((.53, .025, .17), 'madeira', Mc @ T((s_ * .375, 0, .10 + k * .185)) @ Rz(PI / 2), .005, 1, .005, 2)
for i in range(4): O.bloco((.80, .135, .022), 'madeira', Mc @ T((0, -.21 + i * .14, .575)) @ Rz((R.random() - .5) * .03), .005, 1, .005, 3)
for a in (-1, 1):
    for b in (-1, 1): O.bloco((.56, .05, .045), 'madeira', Mc @ T((a * .345, b * .235, .28)) @ Ry(PI / 2), .006)

# ---------- malha final ----------
me = bpy.data.meshes.new('Mina'); me.from_pydata([tuple(v) for v in O.v], [], O.f); nomes = [n for n in MATS if n in O.mat]; [me.materials.append(MATS[n]) for n in nomes]; me.polygons.foreach_set('material_index', [nomes.index(m) for m in O.mat]); uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', [c for f in O.uv for p in f for c in p]); ob = bpy.data.objects.new('Mina', me); sc.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True); at = me.attributes.new('tom', 'FLOAT', 'FACE'); at.data.foreach_set('value', O.tom); me.validate(); me.shade_smooth()
# oclusao por vertice com o chao embaixo, tom da peca no canal vermelho
ca = me.color_attributes.new('Cor', 'BYTE_COLOR', 'CORNER'); me.color_attributes.active_color = ca; me.attributes.render_color_index = 0; bpy.ops.mesh.primitive_plane_add(size=30, location=(0, -8, CHAO)); pl = bpy.context.object; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = 1.1; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 48; sc.render.bake.target = 'VERTEX_COLORS'; bpy.ops.object.bake(type='AO'); bpy.data.objects.remove(pl); k = 0
import numpy as np
c = np.empty(len(me.loops) * 4, np.float32); ca.data.foreach_get('color', c); c = c.reshape(-1, 4); lt = np.empty(len(me.polygons), int); me.polygons.foreach_get('loop_total', lt); ao = c[:, 0].copy(); c[:, 1] = np.clip(ao, 0, 1); tm_ = np.empty(len(lt), np.float32); me.attributes['tom'].data.foreach_get('value', tm_); c[:, 0] = np.repeat(tm_, lt); me.attributes.remove(me.attributes['tom']); ca = me.color_attributes['Cor']; c[:, 2] = 0; c[:, 3] = 1; ca.data.foreach_set('color', c.ravel()); print('AO', ao.min(), ao.mean())
md = ob.modifiers.new('t', 'TRIANGULATE'); md.keep_custom_normals = True; bpy.ops.object.modifier_apply(modifier='t'); me.set_sharp_from_angle(angle=math.radians(50)); md = ob.modifiers.new('n', 'WEIGHTED_NORMAL'); md.keep_sharp = True; bpy.ops.object.modifier_apply(modifier='n')
print('MINA', len(me.polygons), 'triangulos', len(me.vertices), 'vertices')
ops = dict(filepath=SAIDA, export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_materials='EXPORT', export_apply=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True); val = bpy.ops.export_scene.gltf.get_rna_type().properties.keys(); bpy.ops.export_scene.gltf(**{k: v for k, v in ops.items() if k in val}); print('GLB', os.path.getsize(SAIDA))
if PREVIA:
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 32; sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_cavity = True; sh.cavity_type = 'BOTH'; sh.show_shadows = True; sc.render.resolution_x, sc.render.resolution_y = 900, 560
    for i, (a, b) in enumerate([((1.4, 2.6, 3.2), (-.6, 1.5, 9.5)), ((1.0, 1.7, 5.2), (-.6, .9, 7.6)), ((-2.6, 1.6, 6.6), (-3.7, .9, 9)), ((3.2, 1.5, 6.4), (2.4, .8, 9.6))]): a, b = Vector((a[0], -a[2], a[1])), Vector((b[0], -b[2], b[1])); cam.location = a; cam.rotation_euler = (a - b).to_track_quat('Z', 'Y').to_euler(); sc.render.filepath = PREVIA.replace('.png', '_%d.png' % i); bpy.ops.render.render(write_still=True)
