# DUCKBOUND, etapa 3: material, esqueleto, pesos e animacoes do pato; salva o .blend e exporta o .glb do jogo.
# Uso: blender -b -P pato_3_rig.py -- PASTA_TEMP PASTA_TEXTURAS SAIDA.blend SAIDA.glb PASTA_MIXAMO [previa]
# As animacoes vem do Mixamo (FBX, 'com pele') e sao adaptadas as proporcoes do pato; so o voo com as asas e feito aqui.
import bpy, sys, os, math, time
import numpy as np
from mathutils import Vector, Matrix, Quaternion, Euler
A = sys.argv[sys.argv.index('--') + 1:]; T, TEX, BLEND, GLB = A[:4]; MIX = A[4]; PREVIA = A[5] if len(A) > 5 else None; t0 = time.time()
bpy.ops.wm.open_mainfile(filepath=os.path.join(T, 'low_uv.blend'))
sc = bpy.context.scene; ob = bpy.data.objects['Pato']; me = ob.data; sc.render.fps = 30

# ---------- material ----------
mat = bpy.data.materials.new('PatoXerife'); mat.use_nodes = True; nt = mat.node_tree; me.materials.clear(); me.materials.append(mat)
bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
def tex(nome, cs):
    n = nt.nodes.new('ShaderNodeTexImage'); im = bpy.data.images.load(os.path.join(TEX, nome + '.png')); im.colorspace_settings.name = cs; im.pack(); n.image = im; return n
tc, tn, to = tex('pato_cor', 'sRGB'), tex('pato_normal', 'Non-Color'), tex('pato_orm', 'Non-Color')
nt.links.new(tc.outputs[0], bs.inputs['Base Color']); nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], bs.inputs['Normal'])
sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(to.outputs[0], sp.inputs[0]); nt.links.new(sp.outputs[1], bs.inputs['Roughness']); nt.links.new(sp.outputs[2], bs.inputs['Metallic'])
g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat'); gn = nt.nodes.new('ShaderNodeGroup'); gn.node_tree = g
nt.links.new(sp.outputs[0], gn.inputs[0])

# ---------- esqueleto (Blender: frente = -Y, cima = Z, altura 1,0) ----------
BON = {
    'raiz': ((0, .02, 0), (0, .02, .10), None),
    'quadril': ((0, .02, .285), (0, .02, .37), 'raiz'),
    'peito': ((0, .02, .37), (0, .005, .53), 'quadril'),
    'pescoco1': ((0, .005, .53), (0, .0, .63), 'peito'),
    'pescoco2': ((0, .0, .63), (0, -.005, .715), 'pescoco1'),
    'cabeca': ((0, -.005, .715), (0, -.005, .95), 'pescoco2'),
    'rabo': ((0, .11, .30), (0, .225, .385), 'quadril'),
    'lenco': ((0, .095, .52), (0, .165, .50), 'peito'),
}
for s, n in ((1, 'E'), (-1, 'D')):  # +X = lado esquerdo do pato
    BON['coxa' + n] = ((s * .074, .025, .235), (s * .075, .024, .145), 'quadril')
    BON['canela' + n] = ((s * .075, .024, .145), (s * .076, .034, .062), 'coxa' + n)
    BON['pe' + n] = ((s * .076, .034, .062), (s * .135, -.125, .018), 'canela' + n)
    BON['braco' + n] = ((s * .118, .008, .468), (s * .212, .012, .385), 'peito')
    BON['antebraco' + n] = ((s * .212, .012, .385), (s * .190, -.024, .292), 'braco' + n)
    BON['mao' + n] = ((s * .190, -.024, .292), (s * .158, .040, .250), 'antebraco' + n)
arm = bpy.data.armatures.new('EsqueletoPato'); ao = bpy.data.objects.new('EsqueletoPato', arm); sc.collection.objects.link(ao)
bpy.ops.object.select_all(action='DESELECT'); ao.select_set(True); bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
for n, (h, t, p) in BON.items():
    b = arm.edit_bones.new(n); b.head = h; b.tail = t; b.roll = 0
    if p: b.parent = arm.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT'); arm.display_type = 'STICK'; ao.show_in_front = True

# ---------- pesos: distancia suave a cada osso, com regioes travadas pela anatomia ----------
nv = len(me.vertices); co = np.empty(nv * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); x, y, z = co.T; ax = abs(x)
br = np.empty(len(me.polygons), np.int32); me.attributes['braco'].data.foreach_get('value', br)
lv = np.empty(len(me.loops), np.int64); me.loops.foreach_get('vertex_index', lv); vb = np.zeros(nv, int); vb[lv] = np.repeat(br, 3)
im = tc.image; R = im.size[0]; px = np.empty(R * R * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(R, R, 4)[..., :3]
uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); cv = np.zeros((nv, 3)); cv[lv] = px[np.clip((uv[:, 1] * R).astype(int), 0, R - 1), np.clip((uv[:, 0] * R).astype(int), 0, R - 1)]
sm = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
W = {n: np.zeros(nv) for n in BON}
# tronco de baixo para cima
q, p1, p2, cb = 1 - sm(.36, .44, z), sm(.530, .585, z), sm(.62, .675, z), sm(.700, .745, z)
W['quadril'] += q; W['peito'] += (1 - q) * (1 - p1); W['pescoco1'] += p1 * (1 - p2); W['pescoco2'] += p1 * p2 * (1 - cb); W['cabeca'] += p1 * p2 * cb
pano = (cv[:, 0] > .5) & (cv[:, 1] < .45) & (cv[:, 2] < .45) & (z > .47) & (z < .62)  # lenco: acompanha o peito
for n in ('pescoco1', 'pescoco2', 'cabeca'): W[n][pano] *= .25
W['peito'][pano] = 1 - sum(W[n][pano] for n in ('pescoco1', 'pescoco2', 'cabeca', 'quadril'))
def mistura(nome, m):  # m = quanto este osso toma do resto
    for n in W: W[n] *= (1 - m)
    W[nome] += m
mistura('lenco', sm(.095, .135, y) * (z > .455) * (z < .60) * (ax < .10))
mistura('rabo', sm(.10, .19, y + (z - .30) * .25) * (z < .45) * (ax < .11))
amarelo = (cv[:, 0] > .55) & (cv[:, 1] > .4) & (cv[:, 2] < .45)
for s, n in ((1, 'E'), (-1, 'D')):
    lado = (x * s > .012)
    perna = lado * (1 - sm(.205, .245, z)) * (ax > .03) * np.where(amarelo | (z < .2), 1, .0)
    joelho, torn = 1 - sm(.115, .175, z), 1 - sm(.045, .080, z)
    mistura('coxa' + n, perna); m = perna * joelho; W['coxa' + n] -= m * W['coxa' + n]; W['canela' + n] += m
    k = torn * lado; W['canela' + n] *= (1 - k); W['coxa' + n] *= (1 - k); W['quadril'] *= (1 - k); W['pe' + n] += k
    # manga: do ombro (peito) para o braco; tudo que foi marcado como braco e so braco
    X = x * s; ombro = sm(.098, .142, X + (z - .44) * .25) * (z > .37) * (z < .545) * (1 - sm(.050, .078, abs(y - .008)) * (X < .13))
    couro = (cv[:, 0] < .72) & (cv[:, 1] < .42) & (cv[:, 2] < .32) & (z < .425)
    ombro = np.where(couro | (vb == s), 0, ombro); mistura('braco' + n, ombro)
    B = vb == s; e = sm(.0, 1., np.clip((.418 - z) / .062 + (X - .20) * 3, 0, 1)); mao = sm(0, 1, np.clip((.306 - z) / .034, 0, 1))
    for k2 in W: W[k2][B] = 0
    W['braco' + n][B] = (1 - e)[B]; W['antebraco' + n][B] = (e * (1 - mao))[B]; W['mao' + n][B] = (e * mao)[B]
# alisa os pesos pela malha (nao atravessa o corte da mao)
ed = np.empty(len(me.edges) * 2, np.int64); me.edges.foreach_get('vertices', ed); ed = ed.reshape(-1, 2); deg = np.bincount(ed.ravel(), minlength=nv).astype(float)
NM = list(W); M = np.stack([W[n] for n in NM], 1)
for _ in range(5):
    S_ = np.zeros_like(M); np.add.at(S_, ed[:, 0], M[ed[:, 1]]); np.add.at(S_, ed[:, 1], M[ed[:, 0]]); M = M * .5 + .5 * S_ / np.maximum(deg, 1)[:, None]
rig = (z > .755)  # cabeca, bico e chapeu sao rigidos
M[rig] = 0; M[rig, NM.index('cabeca')] = 1
o = np.argsort(-M, 1)[:, 4:]; np.put_along_axis(M, o, 0, 1); M[M < .01] = 0; M /= M.sum(1, keepdims=True)
for i, n in enumerate(NM):
    vg = ob.vertex_groups.new(name=n); w = M[:, i]; idx = np.where(w > 0)[0]; qz = np.round(w[idx] * 200).astype(int)
    for k in np.unique(qz):
        if k: vg.add(idx[qz == k].tolist(), k / 200, 'REPLACE')
ob.parent = ao; md = ob.modifiers.new('Esqueleto', 'ARMATURE'); md.object = ao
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
        n = k[:-1] + ('D' if k[-1] == 'E' else 'E') if k[-1] in 'ED' and k[:-1] in ('coxa', 'canela', 'pe', 'braco', 'antebraco', 'mao') else k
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
ORDEM = [b.name for b in arm.bones]; PAI = {b.name: (b.parent.name if b.parent else None) for b in arm.bones}; K = .195  # perna do pato / perna do Mixamo
def rotY(g): return Matrix.Rotation(math.radians(g), 3, 'Y')
def mixamo(nome, arq, chao='colado', ini=0., fim=1., laco=True, abre=20, maos_cintura=False, quadril=1., rabo=8, alinha_fim=False, inclina=0, cabeca_reta=0., passo=1):
    """chao: 'colado' (sempre um pe no chao), 'livre' (so impede de atravessar o chao) ou 'ar' (nao mexe na altura)"""
    antes = set(bpy.data.objects); aa = set(bpy.data.actions); fps0 = sc.render.fps; bpy.ops.import_scene.fbx(filepath=os.path.join(MIX, arq)); novos = [o for o in bpy.data.objects if o not in antes]
    src = next(o for o in novos if o.type == 'ARMATURE'); act = next(a for a in bpy.data.actions if a not in aa); fps = sc.render.fps; f0, f1 = act.frame_range; f0, f1 = f0 + (f1 - f0) * ini, f0 + (f1 - f0) * fim; n = max(2, round((f1 - f0) / fps * 30)); pre = next(b.name for b in src.data.bones if b.name.endswith('Hips'))[:-4]
    W3 = src.matrix_world.to_3x3().normalized(); rs = {k: (W3 @ src.data.bones[pre + v].matrix_local.to_3x3()).normalized() for k, v in MAPA.items()}; hr = src.matrix_world @ src.data.bones[pre + 'Hips'].head_local
    AL = {}
    for k in MAPA:  # os bracos do pato nascem na cintura: gira ate a pose em T do Mixamo
        AL[k] = ((arm.bones[k].tail_local - arm.bones[k].head_local).normalized().rotation_difference(((rs[k] @ Vector((0, 1, 0)))).normalized()).to_matrix() if 'braco' in k or 'mao' in k else Matrix.Identity(3))
    quadros = []
    for i in range(n + 1):
        t = f0 + (f1 - f0) * i / n; sc.frame_set(int(t), subframe=t - int(t)); D = {k: (W3 @ src.pose.bones[pre + v].matrix.to_3x3()).normalized() @ rs[k].inverted() for k, v in MAPA.items()}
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
            elif k in ('rabo', 'lenco'):
                g, at = math.sin(2 * math.pi * (u * (2 if laco else 1) - .12)), math.cos(2 * math.pi * u); r_ = Euler((math.radians(rabo * .6 * g), 0, math.radians(rabo * at)), 'XYZ').to_matrix(); R[k] = R[PAI[k]] @ RT[PAI[k]].inverted() @ r_ @ RT[k]
            else:
                E_ = INC @ D[k]
                if k == 'pescoco1': E_ = (INC @ D['peito']).to_quaternion().slerp(E_.to_quaternion(), .5).to_matrix()
                if k in ('pescoco2', 'cabeca') and cabeca_reta: E_ = E_.to_quaternion().slerp(Quaternion(), cabeca_reta * (1 if k == 'cabeca' else .6)).to_matrix()
                if 'braco' in k or 'mao' in k:
                    if maos_cintura: R[k] = R[PAI[k]] @ RT[PAI[k]].inverted() @ RT[k]; continue
                    s_ = 1 if k[-1] == 'E' else -1; bd = R['peito'] @ RT['peito'].inverted(); up = (INC @ D['braco' + k[-1]]) @ Vector((s_, 0, 0)); cai = max(0, -(bd.inverted() @ up).z); E_ = bd @ rotY(-s_ * abre * cai) @ bd.inverted() @ E_
                R[k] = E_ @ AL[k] @ RT[k]
        dl = h - (p1 if alinha_fim else (p0 + (p1 - p0) * u)); 
        if laco: dl -= med - (p0 + p1) / 2
        dl.z = h.z if chao != 'ar' else (h.z - med.z) * .5; dl = dl * K; lista.append([R, dl])
    def aplica(R, dl):
        for k in ORDEM:
            pb = ao.pose.bones[k]; q_ = PAI[k]
            if not q_: pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0); continue
            pb.rotation_quaternion = ((RT[q_].inverted() @ RT[k]).inverted() @ R[q_].inverted() @ R[k]).to_quaternion()
            if k == 'quadril': pb.location = RT[k].inverted() @ dl
    if chao != 'ar':  # mede o ponto mais baixo da malha e assenta no chao
        mins = []
        for R, dl in lista:
            aplica(R, dl); bpy.context.view_layer.update(); ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); m_ = ev.to_mesh(); c_ = np.empty(len(m_.vertices) * 3, np.float32); m_.vertices.foreach_get('co', c_); mins.append(float(np.partition(c_[2::3], 12)[12])); ev.to_mesh_clear()
        sub = np.array([-m for m in mins]) if chao == 'colado' else np.maximum(0, -np.array(mins) + (np.array(mins).min() if False else 0))
        if chao == 'livre': base_ = max(0, min(mins)); sub = np.maximum(-np.array(mins), -base_)
        for _ in range(2): sub = np.maximum(sub if chao == 'livre' else -9, (np.concatenate([sub[-2:-1] if laco else sub[:1], sub[:-1]]) + sub * 2 + np.concatenate([sub[1:], sub[1:2] if laco else sub[-1:]])) / 4)
        for q_, z_ in zip(lista, sub): q_[1].z += float(z_)
    ant = {}
    for i in list(range(0, n, passo)) + [n]:
        aplica(*(lista[0] if laco and i == n else lista[i]))
        for pb in ao.pose.bones:
            if pb.name in ant and ant[pb.name].dot(pb.rotation_quaternion) < 0: pb.rotation_quaternion = -pb.rotation_quaternion
            ant[pb.name] = pb.rotation_quaternion.copy(); pb.keyframe_insert('rotation_quaternion', frame=i + 1)
        ao.pose.bones['quadril'].keyframe_insert('location', frame=i + 1)
    ac.use_fake_user = True; tr = ao.animation_data.nla_tracks.new(); tr.name = nome; tr.strips.new(nome, 1, ac); tr.mute = True; ao.animation_data.action = None; print('MIXAMO', nome, n, 'quadros', round(time.time() - t0, 1), flush=True)

mixamo('Parado', 'Breathing Idle.fbx', maos_cintura=True, rabo=5, passo=2)
mixamo('Olhar', 'Looking Around.fbx', maos_cintura=True, laco=False, rabo=5, passo=2)
mixamo('Andar', 'Walking.fbx', abre=26)
mixamo('Correr', 'Running.fbx', chao='livre', abre=28, rabo=12, cabeca_reta=.35)
mixamo('Disparar', 'Fast Run.fbx', chao='livre', abre=26, rabo=16, cabeca_reta=.45)
mixamo('Costas', 'Slow Jog Backwards.fbx', chao='livre', abre=28, rabo=10)
mixamo('Pular', 'Jumping Up.fbx', chao='ar', ini=.5, laco=False, abre=10, cabeca_reta=.5)
mixamo('Cair', 'Falling Idle.fbx', chao='ar', abre=8, rabo=14, inclina=-34, cabeca_reta=.6)
mixamo('Pousar', 'Landing.fbx', ini=.12, fim=.78, laco=False, abre=24)
mixamo('Nadar', 'Swimming.fbx', chao='ar', abre=6, rabo=16, inclina=-14, cabeca_reta=.85)
mixamo('Boiar', 'Treading Water.fbx', chao='ar', abre=14, rabo=12)
mixamo('Festa', 'Victory.fbx', chao='livre', laco=False, abre=22)
mixamo('Levantar', 'Zombie Stand Up.fbx', laco=False, alinha_fim=True, abre=18, passo=2)

# voo do pato: asas batendo, feito a mao (o Mixamo so tem humanos)
ASA = lambda a, fr=0, dob=0: {'bracoE': (fr, -a, 0), 'bracoD': (fr, a, 0), 'antebracoE': (dob, -a * .55, 0), 'antebracoD': (dob, a * .55, 0), 'maoE': (0, -26, 0), 'maoD': (0, 26, 0)}
def planar(f, n):
    a = S1(f, n); b = S1(f, n, -.18); r = ASA(78 + 34 * a, -6); r['antebracoE'] = (0, -40 - 26 * b, 0); r['antebracoD'] = (0, 40 + 26 * b, 0); r['maoE'] = (0, -24 - 18 * b, 0); r['maoD'] = (0, 24 + 18 * b, 0)
    r.update({'coxaE': (26 + 7 * b, 0, 0), 'coxaD': (26 - 7 * b, 0, 0), 'canelaE': (18, 0, 0), 'canelaD': (22, 0, 0), 'peE': (48, 0, 0), 'peD': (48, 0, 0), 'quadril': (22, 0, 0), 'peito': (6, 0, 0), 'pescoco1': (-9 + 3 * a, 0, 0), 'pescoco2': (-9, 0, 0), 'cabeca': (-12 - 3 * a, 0, 0), 'rabo': (-16 + 8 * a, 0, 0), 'lenco': (-24 + 12 * b, 0, 6 * a)})
    return r, {'quadril': (0, 0, -.018 * a)}, {}
ciclo('Planar', 10, planar, 1)
for pb in ao.pose.bones: pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0); pb.scale = (1, 1, 1)
print('ANIM', [a.name for a in bpy.data.actions], round(time.time() - t0, 1), flush=True)

# ---------- exporta ----------
for a in list(me.attributes):
    if a.name in ('braco', 'tampa'): me.attributes.remove(a)
bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
os.makedirs(os.path.dirname(GLB), exist_ok=True)
ops = dict(filepath=GLB, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_animations=True, export_animation_mode='NLA_TRACKS', export_image_format='WEBP', export_image_quality=88, export_tangents=False, export_skins=True, export_def_bones=False, export_optimize_animation_size=True, export_force_sampling=True, export_materials='EXPORT')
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
if PREVIA:
    os.makedirs(PREVIA, exist_ok=True); sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'TEXTURE'; sh.show_cavity = True; sc.render.resolution_x = 200; sc.render.resolution_y = 220; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.55
    bpy.ops.mesh.primitive_plane_add(size=3); chao_ = bpy.context.object
    for tr_ in tr:
        ativa(tr_.name); fr_ = tr_.strips[0].action.frame_range
        for q_ in range(7): sc.frame_set(round(fr_[0] + (fr_[1] - fr_[0]) * q_ / 7)); mira(62, 9, 4, (0, 0, .5)); sc.render.filepath = os.path.join(PREVIA, '%s_%d.png' % (tr_.name, q_)); bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(chao_); cam.data.type = 'PERSP'; sc.render.engine = 'BLENDER_EEVEE'
ativa('Parado'); sc.frame_set(1); mira(28, 6, 3.1, (0, 0, .5)); sc.render.resolution_x = 1080; sc.render.resolution_y = 1080
bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True); print('DONE', round(time.time() - t0, 1), os.path.getsize(BLEND))
