# DUCKBOUND: cacador (explorador enviado em GLB, quatro copias na mesma malha). Fica com uma copia, reempacota as texturas em 1024, cria esqueleto, pesos e animacoes.
# Uso: blender -b --factory-startup -P cacador_rig.py -- ENTRADA.glb PASTA_MIXAMO SAIDA.glb [PASTA_PREVIA]
import bpy, sys, os, math, time
import numpy as np
from mathutils import Vector, Matrix, Quaternion, Euler
A = sys.argv[sys.argv.index('--') + 1:]; ENT, MIX, GLB = A[:3]; PREVIA = A[3] if len(A) > 3 else None; t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=ENT); sc = bpy.context.scene; sc.render.fps = 30
ob = bpy.data.objects['cacador_01']
for o in list(sc.objects):
    if o is not ob: bpy.data.objects.remove(o, do_unlink=True)
me = ob.data; ob.name = me.name = 'Cacador'; me.transform(Matrix.Rotation(-math.pi / 2, 4, 'Z')); H0 = max(v.co.z for v in me.vertices)

# ---------- texturas so desta copia, em 1024 (ilhas sem girar: o normal map tangente continua valendo) ----------
bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; velha = me.uv_layers[0]; velha.name = 'velha'; nova = me.uv_layers.new(name='nova', do_init=True); me.uv_layers.active = nova
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=False, margin=.004, scale=True); bpy.ops.object.mode_set(mode='OBJECT')
mat = me.materials[0]; nt = mat.node_tree; bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); ims = {n.image.name.lower(): n.image for n in nt.nodes if n.type == 'TEX_IMAGE' and n.image}
def liga(s):  # imagem que chega numa entrada do material
    p = [s]
    while p:
        k = p.pop()
        for l in k.links:
            if l.from_node.type == 'TEX_IMAGE': return l.from_node.image
            p += list(l.from_node.inputs)
fontes = {'cor': (liga(bs.inputs['Base Color']), 1024, 'sRGB'), 'nrm': (liga(bs.inputs['Normal']), 1024, 'Non-Color'), 'rm': (liga(bs.inputs['Roughness']), 512, 'Non-Color')}
m2 = bpy.data.materials.new('assa'); m2.use_nodes = True; n2 = m2.node_tree; n2.nodes.clear(); so = n2.nodes.new('ShaderNodeOutputMaterial'); em = n2.nodes.new('ShaderNodeEmission'); ti = n2.nodes.new('ShaderNodeTexImage'); uvn = n2.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'velha'; alvo = n2.nodes.new('ShaderNodeTexImage')
n2.links.new(uvn.outputs[0], ti.inputs[0]); n2.links.new(ti.outputs[0], em.inputs[0]); n2.links.new(em.outputs[0], so.inputs[0]); me.materials[0] = m2; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 4; sc.render.bake.margin = 8; novas = {}
for k, (im, tam, cs) in fontes.items():
    ti.image = im; d = bpy.data.images.new('cacador_' + k, tam, tam); d.colorspace_settings.name = cs; alvo.image = d; n2.nodes.active = alvo; bpy.ops.object.bake(type='EMIT', use_clear=True); d.pack(); novas[k] = d
me.materials[0] = mat; me.uv_layers.remove(me.uv_layers['velha']); nt.nodes.clear(); so = nt.nodes.new('ShaderNodeOutputMaterial'); bs = nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(bs.outputs[0], so.inputs[0]); T_ = {}
for k in novas: T_[k] = nt.nodes.new('ShaderNodeTexImage'); T_[k].image = novas[k]
nt.links.new(T_['cor'].outputs[0], bs.inputs['Base Color']); nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(T_['nrm'].outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], bs.inputs['Normal']); sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(T_['rm'].outputs[0], sp.inputs[0]); nt.links.new(sp.outputs[1], bs.inputs['Roughness']); nt.links.new(sp.outputs[2], bs.inputs['Metallic']); mat.name = 'Cacador'
print('TEXTURAS', round(time.time() - t0, 1), flush=True)

# ---------- esqueleto (frente = -Y, cima = Z, +X = lado esquerdo dele) ----------
BON = {'raiz': ((0, 0, 0), (0, 0, .05), None), 'quadril': ((0, 0, .170), (0, 0, .215), 'raiz'), 'peito': ((0, 0, .215), (0, .004, .335), 'quadril'), 'cabeca': ((0, .004, .345), (0, .004, .465), 'peito')}
for s, n in ((1, 'E'), (-1, 'D')):
    BON['coxa' + n] = ((s * .036, -.004, .165), (s * .038, -.008, .108), 'quadril'); BON['canela' + n] = ((s * .038, -.008, .108), (s * .040, .000, .045), 'coxa' + n); BON['pe' + n] = ((s * .040, .000, .045), (s * .052, -.058, .012), 'canela' + n)
    BON['braco' + n] = ((s * .066, .008, .308), (s * .094, .012, .246), 'peito'); BON['antebraco' + n] = ((s * .094, .012, .246), (s * .111, -.012, .193), 'braco' + n); BON['mao' + n] = ((s * .111, -.012, .193), (s * .110, -.022, .140), 'antebraco' + n)
arm = bpy.data.armatures.new('EsqueletoCacador'); ao = bpy.data.objects.new('EsqueletoCacador', arm); sc.collection.objects.link(ao); bpy.ops.object.select_all(action='DESELECT'); ao.select_set(True); bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
for n, (h, t, p) in BON.items():
    b = arm.edit_bones.new(n); b.head = h; b.tail = t; b.roll = 0
    if p: b.parent = arm.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')

# ---------- pesos por regiao, com ajuda da cor (barba, couro) ----------
nv = len(me.vertices); co = np.empty(nv * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); x, y, z = co.T; lv = np.empty(len(me.loops), np.int64); me.loops.foreach_get('vertex_index', lv); im = novas['cor']; R = im.size[0]; px = np.empty(R * R * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(R, R, 4)[..., :3]
uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); cv = np.zeros((nv, 3)); cv[lv] = px[np.clip((uv[:, 1] * R).astype(int), 0, R - 1), np.clip((uv[:, 0] * R).astype(int), 0, R - 1)]
sm = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1)); W = {n: np.zeros(nv) for n in BON}; q = sm(.200, .232, z); W['quadril'] += 1 - q; W['peito'] += q
def mistura(nome, m):
    for n in W: W[n] *= (1 - m)
    W[nome] += m
mistura('cabeca', sm(.338, .358, z) * (y < .034)); ruivo = (cv[:, 0] > cv[:, 1] * 2.0) & (cv[:, 0] > .42) & (z > .292) & (abs(x) < .062) & (y < -.012); mistura('cabeca', np.where(ruivo | (z > .372), 1., 0.))
mochila = (y > .030) & (z > .19) & (z < .372) & (abs(x) < .070); solto = np.where(mochila, 0., 1.)
for s, n in ((1, 'E'), (-1, 'D')):
    X = x * s; lim = np.interp(z, [.12, .222, .262, .30, .335], [.0885, .0885, .066, .056, .050]); folga = np.interp(z, [.12, .24, .27, .32], [.0005, .001, .012, .022]); m = sm(0, 1, (X - lim) / folga) * (z > .12) * (z < .345) * solto * (W['cabeca'] < .5); mistura('braco' + n, m)
    e = sm(.262, .232, z); h = sm(.206, .186, z); b = W['braco' + n].copy(); W['braco' + n] = b * (1 - e); W['antebraco' + n] += b * e * (1 - h); W['mao' + n] += b * e * h
    lado = sm(-.004, .010, X); perna = lado * sm(.182, .138, z) * (1 - sum(W[k + n] for k in ('braco', 'antebraco', 'mao'))); couro = (z > .155) & (X > .05); mistura('coxa' + n, np.where(couro, 0, perna)); j, t_ = sm(.122, .092, z), sm(.058, .040, z); c = W['coxa' + n].copy(); W['coxa' + n] = c * (1 - j); W['canela' + n] += c * j * (1 - t_); W['pe' + n] += c * j * t_
_, ju = np.unique(np.round(co * 20000).astype(np.int64), axis=0, return_inverse=True); ju = ju.ravel(); nj = ju.max() + 1; ed = np.empty(len(me.edges) * 2, np.int64); me.edges.foreach_get('vertices', ed); ed = ju[ed.reshape(-1, 2)]; ed = ed[ed[:, 0] != ed[:, 1]]; NM = list(W); M0 = np.stack([W[n] for n in NM], 1); M = np.zeros((nj, len(NM))); np.add.at(M, ju, M0); M /= np.bincount(ju, minlength=nj)[:, None]; deg = np.bincount(ed.ravel(), minlength=nj).astype(float); rig = np.zeros(nj, bool); rig[ju[W['cabeca'] > .97]] = True; fixo = M.copy()
for _ in range(4): S_ = np.zeros_like(M); np.add.at(S_, ed[:, 0], M[ed[:, 1]]); np.add.at(S_, ed[:, 1], M[ed[:, 0]]); M = M * .5 + .5 * S_ / np.maximum(deg, 1)[:, None]; M[rig] = fixo[rig]
o = np.argsort(-M, 1)[:, 4:]; np.put_along_axis(M, o, 0, 1); M[M < .01] = 0; M /= M.sum(1, keepdims=True); M = M[ju]
for i, n in enumerate(NM):
    vg = ob.vertex_groups.new(name=n); w = M[:, i]; idx = np.where(w > 0)[0]; qz = np.round(w[idx] * 200).astype(int)
    for k in np.unique(qz):
        if k: vg.add(idx[qz == k].tolist(), k / 200, 'REPLACE')
ob.parent = ao; md = ob.modifiers.new('Esqueleto', 'ARMATURE'); md.object = ao; print('PESOS', round(time.time() - t0, 1), flush=True)

# ---------- animacoes ----------
RT = {b.name: b.matrix_local.to_3x3() for b in arm.bones}; ORDEM = [b.name for b in arm.bones]; PAI = {b.name: (b.parent.name if b.parent else None) for b in arm.bones}; K = .17; I3 = Matrix.Identity(3)
for pb in ao.pose.bones: pb.rotation_mode = 'QUATERNION'
def guarda(nome, ac): ac.use_fake_user = True; tr = ao.animation_data.nla_tracks.new(); tr.name = nome; tr.strips.new(nome, 1, ac); tr.mute = True; ao.animation_data.action = None
def zera():
    for pb in ao.pose.bones: pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)
def acao(nome, quadros):  # rotacoes em graus nos eixos do mundo em repouso (X = arfagem, + = para tras na cabeca / para a frente nas pernas; Y = rolagem; Z = giro)
    ac = bpy.data.actions.new(nome); ao.animation_data_create(); ao.animation_data.action = ac; zera(); ant = {}
    for f, rot, loc in quadros:
        for pb in ao.pose.bones:
            r = rot.get(pb.name, (0, 0, 0)); Q = Euler([math.radians(a) for a in r], 'XYZ').to_matrix() if not isinstance(r, Matrix) else r; nq = (RT[pb.name].inverted() @ Q @ RT[pb.name]).to_quaternion()
            if pb.name in ant and nq.dot(ant[pb.name]) < 0: nq.negate()
            ant[pb.name] = nq.copy(); pb.rotation_quaternion = nq; pb.keyframe_insert('rotation_quaternion', frame=f)
            if pb.name == 'quadril': pb.location = RT['quadril'].inverted() @ Vector(loc); pb.keyframe_insert('location', frame=f)
    guarda(nome, ac)
MAPA = {'quadril': 'Hips', 'peito': 'Spine2', 'cabeca': 'Head'}
for L, N in (('E', 'Left'), ('D', 'Right')): MAPA.update({'coxa' + L: N + 'UpLeg', 'canela' + L: N + 'Leg', 'pe' + L: N + 'Foot', 'braco' + L: N + 'Arm', 'antebraco' + L: N + 'ForeArm', 'mao' + L: N + 'Hand'})
def mixamo(nome, arq, ini=0., fim=1., laco=True, abre=14, passo=2, cola=True):
    antes = set(bpy.data.objects); aa = set(bpy.data.actions); fps0 = sc.render.fps; bpy.ops.import_scene.fbx(filepath=os.path.join(MIX, arq)); novos = [o for o in bpy.data.objects if o not in antes]; src = next(o for o in novos if o.type == 'ARMATURE'); act = next(a for a in bpy.data.actions if a not in aa); fps = sc.render.fps; f0, f1 = act.frame_range; f0, f1 = f0 + (f1 - f0) * ini, f0 + (f1 - f0) * fim; n = max(2, round((f1 - f0) / fps * 30)); pre = next(b.name for b in src.data.bones if b.name.endswith('Hips'))[:-4]
    W3 = src.matrix_world.to_3x3().normalized(); rs = {k: (W3 @ src.data.bones[pre + v].matrix_local.to_3x3()).normalized() for k, v in MAPA.items()}; hr = src.matrix_world @ src.data.bones[pre + 'Hips'].head_local
    AL = {k: ((arm.bones[k].tail_local - arm.bones[k].head_local).normalized().rotation_difference(((rs[k] @ Vector((0, 1, 0)))).normalized()).to_matrix() if 'braco' in k or 'mao' in k else I3) for k in MAPA}; Q = []
    for i in range(n + 1): t = f0 + (f1 - f0) * i / n; sc.frame_set(int(t), subframe=t - int(t)); Q.append(({k: (W3 @ src.pose.bones[pre + v].matrix.to_3x3()).normalized() @ rs[k].inverted() for k, v in MAPA.items()}, (src.matrix_world @ src.pose.bones[pre + 'Hips'].head) - hr))
    for o in novos: bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.actions.remove(act); sc.render.fps = fps0; p0, p1 = Q[0][1], Q[-1][1]; med = sum((q[1] for q in Q), Vector()) / len(Q); ac = bpy.data.actions.new(nome); ao.animation_data_create(); ao.animation_data.action = ac; lista = []
    for i, (D, h) in enumerate(Q):
        u = i / n; Rr = {'raiz': RT['raiz']}
        for k in ORDEM:
            if k == 'raiz': continue
            E_ = D[k]
            if 'braco' in k or 'mao' in k: s_ = 1 if k[-1] == 'E' else -1; bd = Rr['peito'] @ RT['peito'].inverted(); up = D['braco' + k[-1]] @ Vector((s_, 0, 0)); cai = max(0, -(bd.inverted() @ up).z); E_ = bd @ Matrix.Rotation(math.radians(-s_ * abre * cai), 3, 'Y') @ bd.inverted() @ E_
            Rr[k] = E_ @ AL[k] @ RT[k]
        dl = h - (p0 + (p1 - p0) * u)
        if laco: dl -= med - (p0 + p1) / 2
        dl.z = h.z; lista.append([Rr, dl * K])
    def aplica(Rr, dl):
        for k in ORDEM:
            pb = ao.pose.bones[k]; q_ = PAI[k]
            if not q_: zera(); continue
            pb.rotation_quaternion = ((RT[q_].inverted() @ RT[k]).inverted() @ Rr[q_].inverted() @ Rr[k]).to_quaternion()
            if k == 'quadril': pb.location = RT[k].inverted() @ dl
    if cola:
        mins = []
        for Rr, dl in lista: aplica(Rr, dl); bpy.context.view_layer.update(); ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); m_ = ev.to_mesh(); c_ = np.empty(len(m_.vertices) * 3, np.float32); m_.vertices.foreach_get('co', c_); mins.append(float(np.partition(c_[2::3], 12)[12])); ev.to_mesh_clear()
        for q_, z_ in zip(lista, mins): q_[1].z -= z_
    ant = {}
    for i in list(range(0, n, passo)) + [n]:
        aplica(*(lista[0] if laco and i == n else lista[i]))
        for pb in ao.pose.bones:
            if pb.name in ant and ant[pb.name].dot(pb.rotation_quaternion) < 0: pb.rotation_quaternion = -pb.rotation_quaternion
            ant[pb.name] = pb.rotation_quaternion.copy(); pb.keyframe_insert('rotation_quaternion', frame=i + 1)
        ao.pose.bones['quadril'].keyframe_insert('location', frame=i + 1)
    guarda(nome, ac); print('MIXAMO', nome, n, round(time.time() - t0, 1), flush=True)
mixamo('Parado', 'Breathing Idle.fbx'); mixamo('Festa', 'Victory.fbx', laco=False); mixamo('Correr', 'Running.fbx', cola=False)

# braco apontado para uma direcao do mundo: giro que leva o osso em repouso ate la (relativo ao pai em repouso)
def mira(osso, d): v = arm.bones[osso]; return (v.tail_local - v.head_local).normalized().rotation_difference(Vector(d).normalized()).to_matrix()
def junto(r, k, m, pai): r[k] = pai.inverted() @ m  # guarda a rotacao relativa ao pai
S = lambda a: math.sin(a)
def corpo(**k):  # base: pernas abertas e joelhos soltos
    r = {'coxaE': (-10, -7, 0), 'coxaD': (-10, 7, 0), 'canelaE': (18, 0, 0), 'canelaD': (18, 0, 0), 'peE': (-8, 7, 0), 'peD': (-8, -7, 0)}; r.update(k); return r
def bracoD(r, d1, d2, d3=None): a = mira('bracoD', d1); b = mira('antebracoD', d2); c = mira('maoD', d3 or d2); r['bracoD'] = a; r['antebracoD'] = a.inverted() @ b; r['maoD'] = b.inverted() @ c
def bracoE(r, d1, d2, d3=None): a = mira('bracoE', d1); b = mira('antebracoE', d2); c = mira('maoE', d3 or d2); r['bracoE'] = a; r['antebracoE'] = a.inverted() @ b; r['maoE'] = b.inverted() @ c
# Girar: laca a rede por cima do chapeu
Q = []; N = 20
for f in range(N + 1):
    a = 2 * math.pi * f / N; r = corpo(quadril=(0, 0, -14 + 5 * S(a)), peito=(-3 + 3 * math.cos(a), 5 * S(a), -8), cabeca=(4, 0, 18 - 4 * S(a))); g = (-.30 + .42 * math.cos(a), -.10 + .42 * S(a), 1); bracoD(r, (-.72 + .16 * math.cos(a), .16 * S(a), .62), g, (g[0] * 1.5, g[1] * 1.5, .7)); bracoE(r, (.62, -.62, -.35), (.10, -1, .05)); Q.append((f + 1, r, (0, 0, -.004 + .003 * math.cos(2 * a))))
acao('Girar', Q)
# Lancar: recua, arremessa no quadro 9 e volta
def lanca(u):  # u: -1 recuado, 0 solta, 1 seguiu
    r = corpo(quadril=(-4 if u < 0 else 10 * u, 0, -26 if u < 0 else 14), peito=((-10 if u < 0 else 16), 0, -22 if u < 0 else 16), cabeca=(6 if u < 0 else -16, 0, 40 if u < 0 else -20), coxaE=(-34, -6, 0) if u >= 0 else (-14, -7, 0), canelaE=(26, 0, 0) if u >= 0 else (18, 0, 0), coxaD=(14, 6, 0) if u >= 0 else (-16, 7, 0), canelaD=(20, 0, 0)); return r
K0, K1, K2 = lanca(-1), lanca(0), lanca(1); bracoD(K0, (-.7, .75, .45), (-.35, .75, .85)); bracoE(K0, (.45, -.85, .15), (.1, -1, .2)); bracoD(K1, (-.45, -.75, .75), (-.15, -1, .55)); bracoE(K1, (.8, .1, -.4), (.6, .1, -.9)); bracoD(K2, (-.15, -.9, -.35), (.25, -.95, -.55)); bracoE(K2, (.75, .45, -.5), (.6, .5, -.8)); FI = Q[0][1]
acao('Lancar', [(1, FI, (0, 0, 0)), (6, K0, (0, .012, -.008)), (9, K1, (0, -.010, -.002)), (13, K2, (0, -.020, -.012)), (18, K2, (0, -.018, -.010)), (26, FI, (0, 0, 0))])
# Tonto: levou um pato na cabeca
Q = []; N = 36
for f in range(0, N + 1, 2): a = 2 * math.pi * f / N; r = corpo(quadril=(5 * math.cos(a), 6 * S(a), 0), peito=(10 + 4 * math.cos(a), 7 * S(a + .5), 0), cabeca=(12 * math.cos(a + .7), 15 * S(a + .7), 0), coxaE=(-30, -10, 0), coxaD=(-30, 10, 0), canelaE=(50, 0, 0), canelaD=(50, 0, 0), peE=(-20, 10, 0), peD=(-20, -10, 0)); bracoD(r, (-.5, -.15 + .2 * S(a), -.9), (-.35, -.4, -.8)); bracoE(r, (.5, -.15 - .2 * S(a), -.9), (.35, -.4, -.8)); Q.append((f + 1, r, (.010 * S(a), 0, -.018)))
acao('Tonto', Q); zera(); print('ANIM', round(time.time() - t0, 1), flush=True)

bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
ops = dict(filepath=GLB, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_animations=True, export_animation_mode='NLA_TRACKS', export_image_format='WEBP', export_image_quality=86, export_tangents=False, export_skins=True, export_def_bones=False, export_optimize_animation_size=True, export_force_sampling=True, export_materials='EXPORT')
val = bpy.ops.export_scene.gltf.get_rna_type().properties.keys(); bpy.ops.export_scene.gltf(**{k: v for k, v in ops.items() if k in val}); print('GLB', os.path.getsize(GLB), len(me.polygons), 'altura', round(H0, 3), round(time.time() - t0, 1), flush=True)
if PREVIA:
    os.makedirs(PREVIA, exist_ok=True); cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = .66; sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'TEXTURE'; sc.render.resolution_x = sc.render.resolution_y = 220; tr = ao.animation_data.nla_tracks
    for t_ in tr:
        for u in tr: u.mute = u.name != t_.name
        fr = t_.strips[0].action.frame_range
        for k in range(6): sc.frame_set(round(fr[0] + (fr[1] - fr[0]) * k / 6)); a, e = math.radians(35), math.radians(9); d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))); cam.location = Vector((0, 0, .27)) + d * 3; cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); sc.render.filepath = os.path.join(PREVIA, '%s_%d.png' % (t_.name, k)); bpy.ops.render.render(write_still=True)
print('FIM', round(time.time() - t0, 1))
