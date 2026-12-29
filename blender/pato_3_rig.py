# DUCKBOUND, etapa 3: material, esqueleto, pesos e animacoes do pato; salva o .blend e exporta o .glb do jogo.
# Uso: blender -b -P pato_3_rig.py -- PASTA_TEMP PASTA_TEXTURAS SAIDA.blend SAIDA.glb PASTA_MIXAMO [previa]
# As animacoes vem do Mixamo (FBX, 'com pele') e sao adaptadas as proporcoes do pato; so o voo com as asas e feito aqui.
import bpy, sys, os, math, time
import numpy as np
from mathutils import Vector, Matrix, Quaternion, Euler
A = sys.argv[sys.argv.index('--') + 1:]; T, TEX, BLEND, GLB = A[:4]; MIX = A[4]; PREVIA = A[5] if len(A) > 5 else None; SO = A[6].split(',') if len(A) > 6 else None; t0 = time.time()
sys.path.insert(0, T); from encaixe import *; from bico_fecha import peso_bico; import estrela2 as E2  # as mesmas medidas que montaram as pecas
bpy.ops.wm.open_mainfile(filepath=os.path.join(T, 'pecas.blend'))
sc = bpy.context.scene; base = bpy.data.objects['Pato']; sc.render.fps = 30

# ---------- material ----------
mat = bpy.data.materials.new('PatoXerife'); mat.use_nodes = True; nt = mat.node_tree; mat.use_backface_culling = True
bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
def tex(nome, cs):
    n = nt.nodes.new('ShaderNodeTexImage'); im = bpy.data.images.load(os.path.join(TEX, nome + '.png')); im.colorspace_settings.name = cs; im.pack(); n.image = im; return n
tc, tn, to = tex('pato_cor', 'sRGB'), tex('pato_normal', 'Non-Color'), tex('pato_orm', 'Non-Color')
nt.links.new(tc.outputs[0], bs.inputs['Base Color']); nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], bs.inputs['Normal'])
sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(to.outputs[0], sp.inputs[0]); nt.links.new(sp.outputs[1], bs.inputs['Roughness']); nt.links.new(sp.outputs[2], bs.inputs['Metallic'])
g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat'); gn = nt.nodes.new('ShaderNodeGroup'); gn.node_tree = g
nt.links.new(sp.outputs[0], gn.inputs[0])

# ---------- pecas: corpo, pernas do dia a dia e pernas esticadas do ataque (braco e perna direitos sao espelho dos esquerdos) ----------
NOMES = ['roupa', 'chapeu', 'pele', 'bico', 'mao', 'perna', 'esticada', 'estrela']; m0 = base.data; nv = len(m0.vertices); V0 = np.empty(nv * 3, np.float32); m0.vertices.foreach_get('co', V0); V0 = V0.reshape(-1, 3); T0_ = np.empty(len(m0.loops), np.int32); m0.loops.foreach_get('vertex_index', T0_); T0_ = T0_.reshape(-1, 3); U0 = np.empty(len(m0.loops) * 2, np.float32); m0.uv_layers[0].data.foreach_get('uv', U0); U0 = U0.reshape(-1, 3, 2); P0 = np.empty(len(T0_), np.int32); m0.attributes['peca'].data.foreach_get('value', P0)
XQ = np.array([.018, -.078, -.088])  # leva o quadril da perna esticada para o quadril do pato
def objeto(nome, pecas):
    v, t, u, r = [], [], [], []; k = 0
    for i, n in enumerate(NOMES):
        if n not in pecas: continue
        f = P0 == i; ids, inv = np.unique(T0_[f], return_inverse=True); inv = inv.reshape(-1, 3); q = V0[ids] + (XQ if n == 'esticada' else 0)
        for l in ((1, -1) if n in ('mao', 'perna', 'esticada') else (1,)): v.append(q * np.array([l, 1, 1])); t.append(inv[:, ::l] + k); u.append(U0[f][:, ::l]); r.append(np.stack([np.full(len(q), i), np.full(len(q), l)], 1)); k += len(q)
    v, t, u, r = np.concatenate(v), np.concatenate(t), np.concatenate(u), np.concatenate(r); me = bpy.data.meshes.new(nome); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype(np.float32).ravel()); me.loops.add(t.size); me.loops.foreach_set('vertex_index', t.astype(np.int32).ravel()); me.polygons.add(len(t)); me.polygons.foreach_set('loop_start', np.arange(0, t.size, 3)); me.update(calc_edges=True); me.uv_layers.new(name='UVMap').data.foreach_set('uv', u.astype(np.float32).ravel()); me.shade_smooth(); me.materials.append(mat); o = bpy.data.objects.new(nome, me); sc.collection.objects.link(o); return o, v, t, u, r
CORPO, PERNAS, ATAQUE = objeto('Pato', ('roupa', 'chapeu', 'pele', 'bico', 'mao', 'estrela')), objeto('Pernas', ('perna',)), objeto('PernasAtaque', ('esticada',)); ob = CORPO[0]; OBS = [ob, PERNAS[0], ATAQUE[0]]; bpy.data.objects.remove(base); print('PECAS', [(o[0].name, len(o[1]), len(o[2])) for o in (CORPO, PERNAS, ATAQUE)])

# ---------- esqueleto (Blender: frente = -Y, cima = Z, altura 1,0) ----------
tup = lambda v, s: (float(v[0]) * s, float(v[1]), float(v[2])); FD, TD, ND = eixos(); noBraco = lambda d, a=0, b=0: OMBRO + FD * d + TD * a + ND * b
BON = {
    'raiz': ((0, .02, 0), (0, .02, .10), None),
    'quadril': ((0, .02, .285), (0, .02, .37), 'raiz'),
    'peito': ((0, .02, .37), (0, .0, .54), 'quadril'),
    'pescoco1': ((0, .0, .54), (0, -.002, .62), 'peito'),
    'pescoco2': ((0, -.002, .62), (0, .004, .70), 'pescoco1'),
    'cabeca': ((0, .004, .70), (0, .004, .95), 'pescoco2'),
    'bico': (tuple(DOB), (0, float(DOB[1]) - .13, float(DOB[2]) - .09), 'cabeca'),
    'rabo': ((0, .11, .30), (0, .225, .385), 'quadril'),
    'lenco': ((0, .055, .58), (0, .10, .61), 'peito'),
}
for s, n in ((1, 'E'), (-1, 'D')):  # +X = lado esquerdo do pato
    BON['coxa' + n] = ((s * .078, .043, .262), (s * .080, .040, .165), 'quadril')
    BON['canela' + n] = ((s * .080, .040, .165), (s * .077, .045, .062), 'coxa' + n)
    BON['pe' + n] = ((s * .077, .045, .062), (s * .120, -.110, .015), 'canela' + n)
    BON['xcoxa' + n] = ((s * .078, .043, .262), (s * .090, -.003, .132), 'quadril')  # pernas esticadas: so aparecem no ataque
    BON['xcanela' + n] = ((s * .090, -.003, .132), (s * .098, -.056, -.023), 'xcoxa' + n)
    BON['xpe' + n] = ((s * .098, -.056, -.023), (s * .153, -.228, -.073), 'xcanela' + n)
    BON['braco' + n] = (tup(OMBRO, s), tup(noBraco(.1165), s), 'peito')
    BON['antebraco' + n] = (tup(noBraco(.1165), s), tup(noBraco(.211), s), 'braco' + n)
    BON['mao' + n] = (tup(noBraco(.211), s), tup(noBraco(.268), s), 'antebraco' + n)
    BON['dedos1' + n] = (tup(noBraco(.268, 0, .006), s), tup(noBraco(.302, 0, .010), s), 'mao' + n)
    BON['dedos2' + n] = (tup(noBraco(.302, 0, .010), s), tup(noBraco(.336, 0, .020), s), 'dedos1' + n)
    BON['polegar' + n] = (tup(noBraco(.222, .022, .018), s), tup(noBraco(.258, .072, .036), s), 'mao' + n)
arm = bpy.data.armatures.new('EsqueletoPato'); ao = bpy.data.objects.new('EsqueletoPato', arm); sc.collection.objects.link(ao)
bpy.ops.object.select_all(action='DESELECT'); ao.select_set(True); bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
for n, (h, t, p) in BON.items():
    b = arm.edit_bones.new(n); b.head = h; b.tail = t; b.roll = 0
    if p: b.parent = arm.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT'); arm.display_type = 'STICK'; ao.show_in_front = True

# ---------- pesos: cada peca sabe a que osso pertence; so as juntas se misturam ----------
sm = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
im = tc.image; R = im.size[0]; px = np.empty(R * R * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(R, R, 4)[..., :3]
def pesos(o, v, t, u, r):
    nv = len(v); x, y, z = v.T; pec, lado = r.T; cv = np.zeros((nv, 3), np.float32); cv[t.ravel()] = px[np.clip((u.reshape(-1, 2)[:, 1] * R).astype(int), 0, R - 1), np.clip((u.reshape(-1, 2)[:, 0] * R).astype(int), 0, R - 1)]; W = {n: np.zeros(nv) for n in BON}; cr, cg, cb_ = cv.T
    def poe(m, d):  # d = {osso: peso}
        for n, w in d.items(): W[n][m] = (np.broadcast_to(w, (nv,)))[m]
    m = pec == 2; q, p1, p2, cb = 1 - sm(.36, .44, z), sm(.540, .610, z), sm(.600, .690, z), sm(.655, .755, z + .30 * np.clip(-y - .03, 0, .05)); rb = sm(.105, .19, y + (z - .30) * .25) * (z < .45)
    poe(m, {'quadril': q * (1 - rb), 'rabo': q * rb, 'peito': (1 - q) * (1 - p1), 'pescoco1': p1 * (1 - p2), 'pescoco2': p1 * p2 * (1 - cb), 'cabeca': p1 * p2 * cb})
    m = pec == 0; q = 1 - sm(.395, .47, z); couro = (cr > .12) & (cr > cg * 1.3) & (cg > cb_ * 1.05) & (z < .43) & ~((cr > .35) & (cg < cr * .38)) & ((np.abs(x) < .135) | (z < .37)); botao = np.linalg.norm((v - np.array([-.004, -.118, .437])) * np.array([1, .6, 1]), axis=1) < .019; ouro = (cr > .5) & (cg > .36) & (cb_ < cg * .62); ql = E2.loc(v); estrela = (E2.contorno(ql[:, 0], ql[:, 1]) < .005) & (np.abs(ql[:, 2]) < .035); verm = (cr > .35) & (cg < cr * .38) & (cb_ < cr * .38)
    q = np.where((couro | ouro) & (z < .43) & ~botao | (z < .385), 1., q); s_ = (np.stack([np.abs(x), y, z], 1) - OMBRO) @ FD; mg = sm(-.018, .050, s_) * sm(.070, .100, np.abs(x)) * (z > .40); mg = np.where(estrela | couro, 0, mg); q = np.where(estrela | botao, 0, q); no = sm(.045, .070, y) * (z > .575) * verm * (np.abs(x) < .09)
    d = {'quadril': q * (1 - mg), 'peito': (1 - q) * (1 - mg) * (1 - no), 'lenco': (1 - q) * (1 - mg) * no}
    for s, n in ((1, 'E'), (-1, 'D')): d['braco' + n] = mg * (x * s > 0)
    poe(m, d); poe(pec == 7, {'peito': 1.}); poe(pec == 1, {'cabeca': 1.}); m = pec == 3; wb = peso_bico((v - np.array(BICO['t'])) / BICO['s']); poe(m, {'bico': wb, 'cabeca': 1 - wb})
    for s, n in ((1, 'E'), (-1, 'D')):
        q = np.stack([x * s, y, z], 1) - OMBRO; d_, a_ = q @ FD, q @ TD; e, mm = sm(.093, .140, d_), sm(.194, .228, d_); pol = sm(.026, .042, a_ - np.maximum(d_ - .255, 0) * 1.2) * sm(.206, .226, d_) * (d_ < .285); f1, f2 = sm(.256, .280, d_) * (1 - pol), sm(.292, .312, d_)
        poe((pec == 4) & (lado == s), {'braco' + n: 1 - e, 'antebraco' + n: e * (1 - mm), 'mao' + n: e * mm * (1 - f1) * (1 - pol), 'polegar' + n: e * mm * pol, 'dedos1' + n: e * mm * f1 * (1 - f2), 'dedos2' + n: e * mm * f1 * f2})
        j, k = 1 - sm(.140, .190, z), 1 - sm(.056, .086, z); poe((pec == 5) & (lado == s), {'coxa' + n: 1 - j, 'canela' + n: j * (1 - k), 'pe' + n: j * k})
        j, k = 1 - sm(.105, .160, z), 1 - sm(-.036, -.002, z); poe((pec == 6) & (lado == s), {'xcoxa' + n: 1 - j, 'xcanela' + n: j * (1 - k), 'xpe' + n: j * k})
    NM = list(W); M = np.stack([W[n] for n in NM], 1); ed = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); deg = np.bincount(ed.ravel(), minlength=nv).astype(float); livre = ~(((pec == 0) & ((couro | ouro) & (z < .43) | estrela | botao)) | (pec == 1) | (pec == 7))
    for _ in range(3): S_ = np.zeros_like(M); np.add.at(S_, ed[:, 0], M[ed[:, 1]]); np.add.at(S_, ed[:, 1], M[ed[:, 0]]); M[livre] = (M * .5 + .5 * S_ / np.maximum(deg, 1)[:, None])[livre]
    i = np.argsort(-M, 1)[:, 4:]; np.put_along_axis(M, i, 0, 1); M[M < .01] = 0; assert (M.sum(1) > .2).all(), 'vertice sem osso'; M /= M.sum(1, keepdims=True)
    for i, n in enumerate(NM):
        w = M[:, i]; idx = np.where(w > 0)[0]
        if not len(idx): continue
        vg = o.vertex_groups.new(name=n); qz = np.round(w[idx] * 200).astype(int)
        for k in np.unique(qz):
            if k: vg.add(idx[qz == k].tolist(), k / 200, 'REPLACE')
    o.parent = ao; md = o.modifiers.new('Esqueleto', 'ARMATURE'); md.object = ao
for q in (CORPO, PERNAS, ATAQUE): pesos(*q)
print('PESOS', round(time.time() - t0, 1), flush=True)

# ---------- animacoes: rotacoes em graus nos eixos do MUNDO em repouso (X = arfagem, Y = rolagem, Z = giro) ----------
RT = {b.name: b.matrix_local.to_3x3() for b in arm.bones}
for pb in ao.pose.bones: pb.rotation_mode = 'QUATERNION'
def pose(quadro, rot=None, loc=None, esc=None):
    rot, loc, esc = rot or {}, loc or {}, esc or {}
    for pb in ao.pose.bones:
        R_ = RT[pb.name]; r = rot.get(pb.name, (0, 0, 0)); Q = Euler([math.radians(a) for a in r], 'XYZ').to_matrix()
        nq = (R_.inverted() @ Q @ R_).to_quaternion();
        if nq.dot(pb.rotation_quaternion) < 0: nq.negate()
        pb.rotation_quaternion = nq; pb.keyframe_insert('rotation_quaternion', frame=quadro)
        if pb.name in ('raiz', 'quadril'):
            pb.location = R_.inverted() @ Vector(loc.get(pb.name, (0, 0, 0))); pb.keyframe_insert('location', frame=quadro)
        if pb.name in ('peito', 'cabeca'):
            pb.scale = esc.get(pb.name, (1, 1, 1)); pb.keyframe_insert('scale', frame=quadro)
def esp(d):  # espelha a pose (E <-> D)
    o = {}
    for k, (a, b, c) in d.items():
        n = k[:-1] + ('D' if k[-1] == 'E' else 'E') if k[-1] in 'ED' and k[:-1] in ('coxa', 'canela', 'pe', 'braco', 'antebraco', 'mao', 'dedos1', 'dedos2', 'polegar') else k
        o[n] = (a, -b, -c)
    return o
def acao(nome, quadros):
    ac = bpy.data.actions.new(nome); ao.animation_data_create(); ao.animation_data.action = ac
    for pb in ao.pose.bones: pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0); pb.scale = (1, 1, 1)
    for q_ in quadros: pose(*q_)
    ac.use_fake_user = True; tr = ao.animation_data.nla_tracks.new(); tr.name = nome; tr.strips.new(nome, 1, ac); tr.mute = True; ao.animation_data.action = None; return ac
S1 = lambda f, n, fase=0: math.sin(2 * math.pi * (f / n + fase))
def ciclo(nome, n, fn, passo=2): acao(nome, [(f + 1, *fn(f, n)) for f in range(0, n + 1, passo)])

# ---------- Mixamo -> pato ----------
MAPA = {'quadril': 'Hips', 'peito': 'Spine2', 'pescoco1': 'Neck', 'pescoco2': 'Neck', 'cabeca': 'Head'}
for L, N in (('E', 'Left'), ('D', 'Right')): MAPA.update({'coxa' + L: N + 'UpLeg', 'canela' + L: N + 'Leg', 'pe' + L: N + 'Foot', 'braco' + L: N + 'Arm', 'antebraco' + L: N + 'ForeArm', 'mao' + L: N + 'Hand'})
DEDO = {'dedos1': 0, 'dedos2': 1, 'polegar': 2}; direcao = lambda k: (arm.bones[k].tail_local - arm.bones[k].head_local).normalized()
def dobra(k, g):  # fecha os dedos para dentro da palma
    s_ = 1 if k[-1] == 'E' else -1; eixo = Vector((0, 1, 0)) if k[:-1] != 'polegar' else Vector(tuple(np.cross(noBraco(.258, .072, .036) - noBraco(.222, .022, .018), ND - TD * .4 + FD * .5))).normalized(); return Matrix.Rotation(math.radians(g[DEDO[k[:-1]]]) * s_, 3, Vector((eixo.x, eixo.y * 1, eixo.z)) if s_ == 1 else Vector((-eixo.x, eixo.y, eixo.z)))
ORDEM = [b.name for b in arm.bones]; PAI = {b.name: (b.parent.name if b.parent else None) for b in arm.bones}; K = .195  # perna do pato / perna do Mixamo
def rotY(g): return Matrix.Rotation(math.radians(g), 3, 'Y')
def mixamo(nome, arq, chao='colado', ini=0., fim=1., laco=True, abre=20, dedos=(20, 26, 12), quadril=1., rabo=8, alinha_fim=False, inclina=0, cabeca_reta=0., passo=1, bico=None, ritmo=None, dura=None, alvos=(), estica={}):
    """chao: 'colado' (sempre um pe no chao), 'livre' (so impede de atravessar o chao) ou 'ar' (nao mexe na altura)
    bico(u) = graus de abertura; dedos = quanto dobram (primeira junta, segunda, polegar); ritmo(u) = ponto da animacao original em cada instante; alvos = [(peso(u), {osso: graus no mundo, ou um Vector com a direcao do osso})] puxam a pose para onde o jogo precisa; estica = {membro: quanto alonga(u)}"""
    antes = set(bpy.data.objects); aa = set(bpy.data.actions); fps0 = sc.render.fps; bpy.ops.import_scene.fbx(filepath=os.path.join(MIX, arq)); novos = [o for o in bpy.data.objects if o not in antes]
    src = next(o for o in novos if o.type == 'ARMATURE'); act = next(a for a in bpy.data.actions if a not in aa); fps = sc.render.fps; f0, f1 = act.frame_range; f0, f1 = f0 + (f1 - f0) * ini, f0 + (f1 - f0) * fim; n = dura or max(2, round((f1 - f0) / fps * 30)); pre = next(b.name for b in src.data.bones if b.name.endswith('Hips'))[:-4]
    W3 = src.matrix_world.to_3x3().normalized(); rs = {k: (W3 @ src.data.bones[pre + v].matrix_local.to_3x3()).normalized() for k, v in MAPA.items()}; hr = src.matrix_world @ src.data.bones[pre + 'Hips'].head_local
    AL = {}
    for k in MAPA:  # os bracos do pato nascem na cintura: gira ate a pose em T do Mixamo
        AL[k] = ((arm.bones[k].tail_local - arm.bones[k].head_local).normalized().rotation_difference(((rs[k] @ Vector((0, 1, 0)))).normalized()).to_matrix() if 'braco' in k or 'mao' in k else Matrix.Identity(3))
    quadros = []
    for i in range(n + 1):
        t = f0 + (f1 - f0) * (ritmo(i / n) if ritmo else i / n); sc.frame_set(int(t), subframe=t - int(t)); D = {k: (W3 @ src.pose.bones[pre + v].matrix.to_3x3()).normalized() @ rs[k].inverted() for k, v in MAPA.items()}
        quadros.append((D, (src.matrix_world @ src.pose.bones[pre + 'Hips'].head) - hr))
    for o in novos: bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.actions.remove(act); sc.render.fps = fps0
    p0, p1 = quadros[0][1], quadros[-1][1]; med = sum((q[1] for q in quadros), Vector()) / len(quadros)
    ac = bpy.data.actions.new(nome); ao.animation_data_create(); ao.animation_data.action = ac; lista = []; I3 = Matrix.Identity(3); INC = Matrix.Rotation(math.radians(inclina), 3, 'X')
    for i, (D, h) in enumerate(quadros):
        u = i / n; R = {'raiz': RT['raiz']}; hq = INC @ D['quadril']
        if quadril < 1: hq = I3.to_quaternion().slerp(hq.to_quaternion(), quadril).to_matrix()
        for k in ORDEM:
            if k == 'raiz': continue
            if k == 'quadril': R[k] = hq @ RT[k]
            elif k == 'bico': R[k] = R['cabeca'] @ RT['cabeca'].inverted() @ Matrix.Rotation(math.radians((bico(u) if bico else 0) - 35), 3, 'X') @ RT[k]
            elif k[0] == 'x': n_ = k[1:]; R[k] = R[n_] @ RT[n_].inverted() @ direcao(k).rotation_difference(direcao(n_)).to_matrix() @ RT[k]; continue
            elif k[:-1] in DEDO: R[k] = R[PAI[k]] @ RT[PAI[k]].inverted() @ dobra(k, dedos(u) if callable(dedos) else dedos) @ RT[k]
            elif k in ('rabo', 'lenco'):
                g, at = math.sin(2 * math.pi * (u * (2 if laco else 1) - .12)), math.cos(2 * math.pi * u); r_ = Euler((math.radians(rabo * .6 * g), 0, math.radians(rabo * at)), 'XYZ').to_matrix(); R[k] = R[PAI[k]] @ RT[PAI[k]].inverted() @ r_ @ RT[k]
            else:
                E_ = INC @ D[k]
                if k == 'pescoco1': E_ = (INC @ D['peito']).to_quaternion().slerp(E_.to_quaternion(), .5).to_matrix()
                if k in ('pescoco2', 'cabeca') and cabeca_reta: E_ = E_.to_quaternion().slerp(Quaternion(), cabeca_reta * (1 if k == 'cabeca' else .6)).to_matrix()
                if 'braco' in k or 'mao' in k:
                    s_ = 1 if k[-1] == 'E' else -1; bd = R['peito'] @ RT['peito'].inverted(); up = (INC @ D['braco' + k[-1]]) @ Vector((s_, 0, 0)); cai = max(0, -(bd.inverted() @ up).z); E_ = bd @ rotY(-s_ * abre * cai) @ bd.inverted() @ E_
                R[k] = E_ @ AL[k] @ RT[k]
            for peso, graus in alvos:
                if k in graus and peso(u) > 0: 
                    g_ = graus[k](u) if callable(graus[k]) else graus[k]; giro = (arm.bones[k].tail_local - arm.bones[k].head_local).normalized().rotation_difference(g_.normalized()).to_matrix() if isinstance(g_, Vector) else Euler([math.radians(a) for a in g_], 'XYZ').to_matrix()
                    R[k] = R[k].to_quaternion().slerp((giro @ RT[k]).to_quaternion(), peso(u)).to_matrix()
        dl = h - (p1 if alinha_fim else (p0 + (p1 - p0) * u)); 
        if laco: dl -= med - (p0 + p1) / 2
        dl.z = h.z if chao != 'ar' else (h.z - med.z) * .5; dl = dl * K; lista.append([R, dl])
    def aplica(R, dl, u):
        for n_, fn_ in estica.items():  # afasta a junta seguinte: o membro alonga sem engrossar
            for l_ in 'ED': ao.pose.bones[n_ + l_].location = (0, fn_(u), 0)
        for k in ORDEM:
            pb = ao.pose.bones[k]; q_ = PAI[k]
            if not q_: pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0); continue
            pb.rotation_quaternion = ((RT[q_].inverted() @ RT[k]).inverted() @ R[q_].inverted() @ R[k]).to_quaternion()
            if k == 'quadril': pb.location = RT[k].inverted() @ dl
    if chao != 'ar':  # mede o ponto mais baixo da malha e assenta no chao
        mins = []
        for R, dl in lista:
            aplica(R, dl, 0); bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); baixo = []
            for o_ in OBS[:2] if chao == 'livre' or not laco else OBS[1:2]: ev = o_.evaluated_get(dg); m_ = ev.to_mesh(); c_ = np.empty(len(m_.vertices) * 3, np.float32); m_.vertices.foreach_get('co', c_); baixo.append(float(np.partition(c_[2::3], 12)[12])); ev.to_mesh_clear()
            mins.append(min(baixo))
        sub = np.array([-m for m in mins]) if chao == 'colado' else np.maximum(0, -np.array(mins) + (np.array(mins).min() if False else 0))
        if chao == 'livre': base_ = max(0, min(mins)); sub = np.maximum(-np.array(mins), -base_)
        for _ in range(2): sub = np.maximum(sub if chao == 'livre' else -9, (np.concatenate([sub[-2:-1] if laco else sub[:1], sub[:-1]]) + sub * 2 + np.concatenate([sub[1:], sub[1:2] if laco else sub[-1:]])) / 4)
        for q_, z_ in zip(lista, sub): q_[1].z += float(z_)
    ant = {}
    for i in list(range(0, n, passo)) + [n]:
        aplica(*(lista[0] if laco and i == n else lista[i]), i / n)
        for pb in ao.pose.bones:
            if pb.name in ant and ant[pb.name].dot(pb.rotation_quaternion) < 0: pb.rotation_quaternion = -pb.rotation_quaternion
            ant[pb.name] = pb.rotation_quaternion.copy(); pb.keyframe_insert('rotation_quaternion', frame=i + 1)
        ao.pose.bones['quadril'].keyframe_insert('location', frame=i + 1)
        for n_ in [a + l_ for a in estica for l_ in 'ED']: ao.pose.bones[n_].keyframe_insert('location', frame=i + 1)
    for pb in ao.pose.bones: pb.scale = (1, 1, 1); pb.location = (0, 0, 0)
    ac.use_fake_user = True; tr = ao.animation_data.nla_tracks.new(); tr.name = nome; tr.strips.new(nome, 1, ac); tr.mute = True; ao.animation_data.action = None; print('MIXAMO', nome, n, 'quadros', round(time.time() - t0, 1), flush=True)

mixamo('Parado', 'Breathing Idle.fbx', abre=30, rabo=5, passo=2)
mixamo('Olhar', 'Looking Around.fbx', abre=30, laco=False, rabo=5, passo=2)
mixamo('Andar', 'Walking.fbx', abre=26)
mixamo('Correr', 'Running.fbx', chao='livre', abre=28, rabo=12, cabeca_reta=.35)
mixamo('Disparar', 'Fast Run.fbx', chao='livre', abre=26, rabo=16, cabeca_reta=.45)
mixamo('Costas', 'Slow Jog Backwards.fbx', chao='livre', abre=28, rabo=10)
mixamo('Pular', 'Jumping Up.fbx', chao='ar', ini=.5, laco=False, abre=10, cabeca_reta=.5)
mixamo('Cair', 'Falling Idle.fbx', chao='ar', abre=8, rabo=14, inclina=-34, cabeca_reta=.6)
mixamo('Pousar', 'Landing.fbx', ini=.12, fim=.78, laco=False, abre=24)
mixamo('Nadar', 'Swimming.fbx', chao='ar', abre=6, rabo=16, inclina=-14, cabeca_reta=.85)
mixamo('Boiar', 'Treading Water.fbx', chao='ar', abre=14, rabo=12)
mixamo('Festa', 'Victory.fbx', chao='livre', laco=False, abre=22, bico=lambda u: 13 + 7 * math.sin(u * 40) if .12 < u < .9 else 0)
mixamo('Levantar', 'Zombie Stand Up.fbx', laco=False, alinha_fim=True, abre=18, passo=2)

# QUACK: o cabeceio do Mixamo (agacha, salta arqueado e dispara para a frente) com bracos e pernas jogados para tras e o bico aberto
gr = lambda a, b, u: float(sm(a / 24, b / 24, u)); par = lambda n, a, b, c: {n + 'E': (a, -b, -c), n + 'D': (a, b, c)}
PUXA = {'quadril': (-9, 0, 0), 'peito': (-17, 0, 0), 'pescoco1': (-26, 0, 0), 'pescoco2': (-20, 0, 0), 'cabeca': (6, 0, 0), }
for l_, s_ in (('E', 1), ('D', -1)): PUXA.update({'braco' + l_: Vector((s_ * .70, -.35, -.55)), 'antebraco' + l_: Vector((s_ * .10, -.80, .45)), 'mao' + l_: Vector((-s_ * .15, -.70, .60))})
# bracos retos e esticados para tras, tremendo de esforco; pernas tambem esticadas
def reto(l, x, y_, z_, fase): return lambda u: Vector((l * (x + .035 * math.sin(u * 24 * 2.9 + fase)), y_, z_ + .045 * math.sin(u * 24 * 2.6 + fase * 2)))
GRITO = {'quadril': (36, 0, 0), 'peito': (25, 0, 0), 'pescoco1': (50, 0, 0), 'pescoco2': (60, 0, 0), 'cabeca': (-7, 0, 0), **par('coxa', 80, 9, 0), **par('canela', 86, 7, 0), **par('pe', 122, 0, 0), 'rabo': (62, 0, 0)}
for l_, s_ in (('E', 1), ('D', -1)): GRITO.update({n_ + l_: reto(s_, .50, .86, .10, s_) for n_ in ('braco', 'antebraco', 'mao')})
mixamo('Atacar', 'Soccer Header.fbx', chao='ar', laco=False, dura=24, abre=12, rabo=4, ritmo=lambda u: float(np.interp(u * 24, [0, 3, 7, 14, 24], [.14, .25, .50, .62, .92])), bico=lambda u: gr(4, 6, u) * (1 - gr(14.5, 18, u)) * (36 + 5 * math.sin(u * 24 * 2.4)), alvos=[(lambda u: .75 * gr(0, 2.5, u) * (1 - gr(3.5, 5.5, u)), PUXA), (lambda u: gr(3.5, 6, u) * (1 - gr(14, 21, u)), GRITO)], dedos=lambda u: tuple(a + (b - a) * gr(2, 5, u) * (1 - gr(16, 22, u)) for a, b in ((20, 72), (26, 82), (12, 40))), estica={'antebraco': lambda u: .012 * gr(3.5, 6.5, u) * (1 - gr(13, 18, u)), 'mao': lambda u: .012 * gr(3.5, 6.5, u) * (1 - gr(13, 18, u))})

# voo do pato: asas batendo, feito a mao (o Mixamo so tem humanos)
ASA = lambda a, fr=0, dob=0: {'bracoE': (fr, -a, 0), 'bracoD': (fr, a, 0), 'antebracoE': (dob, -a * .55, 0), 'antebracoD': (dob, a * .55, 0), 'maoE': (0, -26, 0), 'maoD': (0, 26, 0)}
def planar(f, n):
    a = S1(f, n); b = S1(f, n, -.18); r = ASA(36 + 25 * a, -10); r['antebracoE'] = (0, -4 - 15 * b, 0); r['antebracoD'] = (0, 4 + 15 * b, 0); r['maoE'] = (0, -2 - 16 * b, 0); r['maoD'] = (0, 2 + 16 * b, 0); r['bico'] = (-35, 0, 0)
    r.update({'coxaE': (26 + 7 * b, 0, 0), 'coxaD': (26 - 7 * b, 0, 0), 'canelaE': (18, 0, 0), 'canelaD': (22, 0, 0), 'peE': (48, 0, 0), 'peD': (48, 0, 0), 'quadril': (22, 0, 0), 'peito': (6, 0, 0), 'pescoco1': (-9 + 3 * a, 0, 0), 'pescoco2': (-9, 0, 0), 'cabeca': (-12 - 3 * a, 0, 0), 'rabo': (-16 + 8 * a, 0, 0), 'lenco': (-24 + 12 * b, 0, 6 * a)})
    return r, {'quadril': (0, 0, -.018 * a)}, {}
ciclo('Planar', 10, planar, 1)
for pb in ao.pose.bones: pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0); pb.scale = (1, 1, 1)
print('ANIM', [a.name for a in bpy.data.actions], round(time.time() - t0, 1), flush=True)

# ---------- exporta ----------
bpy.ops.object.select_all(action='DESELECT')
for o_ in OBS: o_.select_set(True)
ao.select_set(True); bpy.context.view_layer.objects.active = ao
os.makedirs(os.path.dirname(GLB), exist_ok=True)
ops = dict(filepath=GLB, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_animations=True, export_animation_mode='NLA_TRACKS', export_image_format='WEBP', export_image_quality=86, export_tangents=True, export_skins=True, export_def_bones=False, export_optimize_animation_size=True, export_force_sampling=True, export_materials='EXPORT')
val = bpy.ops.export_scene.gltf.get_rna_type().properties.keys(); bpy.ops.export_scene.gltf(**{k: v for k, v in ops.items() if k in val}); print('GLB', os.path.getsize(GLB), round(time.time() - t0, 1), flush=True)

# ---------- arquivo de trabalho: luz de estudio e camera ----------
w = bpy.data.worlds.new('Estudio'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.62, .74, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
def luz(n, tipo, e, rot, cor, loc=(0, 0, 0), tam=1):
    l = bpy.data.lights.new(n, tipo); l.energy = e; l.color = cor; o_ = bpy.data.objects.new(n, l); o_.rotation_euler = [math.radians(a) for a in rot]; o_.location = loc; sc.collection.objects.link(o_); return o_
luz('Sol', 'SUN', 3.6, (48, 8, 38), (1, .86, .66)); luz('Contra', 'SUN', 1.6, (-62, 0, 20), (.6, .78, 1))
cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 70
def mira(az, el, d, alvo): a, e = math.radians(az), math.radians(el); v = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))); cam.location = Vector(alvo) + v * d; cam.rotation_euler = v.to_track_quat('Z', 'Y').to_euler()
mira(28, 6, 3.1, (0, 0, .5)); sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x = 420; sc.render.resolution_y = 460; sc.view_settings.view_transform = 'AgX'
sc.frame_start = 1; sc.frame_end = 73
for s_ in bpy.data.screens:
    for a in s_.areas:
        if a.type == 'VIEW_3D': a.spaces[0].shading.type = 'MATERIAL'; a.spaces[0].region_3d.view_location = (0, 0, .5); a.spaces[0].region_3d.view_distance = 2.2; a.spaces[0].region_3d.view_rotation = Euler((math.radians(82), 0, math.radians(28))).to_quaternion()
tr = ao.animation_data.nla_tracks
def ativa(nome):
    for t_ in tr: t_.mute = t_.name != nome
VISTA = [float(k) for k in A[7].split(',')] if len(A) > 7 else (62, 9)
ATAQUE[0].hide_render = True; ATAQUE[0].hide_viewport = False
if PREVIA:
    os.makedirs(PREVIA, exist_ok=True); sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'TEXTURE'; sh.show_cavity = True; sc.render.resolution_x = 200; sc.render.resolution_y = 220; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.55
    bpy.ops.mesh.primitive_plane_add(size=3); chao_ = bpy.context.object
    for tr_ in [t_ for t_ in tr if not SO or t_.name in SO]:
        ativa(tr_.name); PERNAS[0].hide_render = False; ATAQUE[0].hide_render = True; fr_ = tr_.strips[0].action.frame_range
        for q_ in range(7 if not SO else 12): sc.frame_set(round(fr_[0] + (fr_[1] - fr_[0]) * q_ / (7 if not SO else 12))); xq = tr_.name == 'Atacar' and 4 < sc.frame_current < 18; PERNAS[0].hide_render, ATAQUE[0].hide_render = xq, not xq; mira(VISTA[0], VISTA[1], 4, (0, 0, .5)); sc.render.filepath = os.path.join(PREVIA, '%s_%d.png' % (tr_.name, q_)); bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(chao_); cam.data.type = 'PERSP'; sc.render.engine = 'BLENDER_EEVEE'
ativa('Parado'); sc.frame_set(1); mira(28, 6, 3.1, (0, 0, .5)); sc.render.resolution_x = 1080; sc.render.resolution_y = 1080
bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True); print('DONE', round(time.time() - t0, 1), os.path.getsize(BLEND))
