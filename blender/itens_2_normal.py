# Refaz o normal map da peca leve a partir da original: a UV e a mesma, entao tudo acontece no plano da textura.
# uso (python do Blender, tem numpy): python itens_2_normal.py PASTA_TEMP NOME RES     (le NOME_low.* e NOME_nrm.raw, grava NOME_nrm2.raw)
import sys, json, struct, time, numpy as np
TMP, NOME, R = sys.argv[1], sys.argv[2], int(sys.argv[3]); t0 = time.time(); L = json.load(open(f'{TMP}/{NOME}_low.json', encoding='utf8')); f = L['arq']; h = open(f, 'rb'); h.seek(12); n = struct.unpack('<I', h.read(8)[:4])[0]; j = json.loads(h.read(n)); base = 20 + n + 8; A = j['accessors']; pr = j['meshes'][0]['primitives'][0]
def ac(i, c, t=np.float32): a = A[i]; b = j['bufferViews'][a['bufferView']]; return np.memmap(f, t, 'r', base + b.get('byteOffset', 0) + a.get('byteOffset', 0), (a['count'], c))
at = pr['attributes']; N, Pp, UV = [np.array(ac(at[k], c)) for k, c in (('NORMAL', 3), ('POSITION', 3), ('TEXCOORD_0', 2))]; I = ac(pr['indices'], 3 if False else 1, np.uint32).reshape(-1, 3); norm = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
soma = np.zeros((R * R, 7), np.float32)
def espalha(uv, d):  # soma as amostras no texel onde caem
    k = np.clip((uv[:, 1] * R).astype(np.int64), 0, R - 1) * R + np.clip((uv[:, 0] * R).astype(np.int64), 0, R - 1)
    for c in range(7): soma[:, c] += np.bincount(k, d[:, c], R * R).astype(np.float32)
N = np.nan_to_num(N); espalha(UV, np.concatenate([N, np.zeros((len(N), 4), np.float32)], 1))
# as tangentes do arquivo vem com NaN: recalcula pela UV, triangulo a triangulo
for s in range(0, len(I), 1000000):
    q = np.array(I[s:s + 1000000]); u = UV[q]; ok = (np.abs(u - u[:, :1]).max((1, 2)) < .02); q, u = q[ok], u[ok]; e1, e2 = Pp[q[:, 1]] - Pp[q[:, 0]], Pp[q[:, 2]] - Pp[q[:, 0]]; d1, d2 = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]; dt = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]; sg = np.sign(dt)[:, None]
    # o +V da textura aponta para baixo no glTF, entao o sinal da bitangente inverte
    espalha(u.mean(1), np.concatenate([N[q].mean(1), norm((e1 * d2[:, 1:] - e2 * d1[:, 1:]) * sg), -sg], 1).astype(np.float32))
del N, Pp, UV; G = soma.reshape(R, R, 7); tem = np.abs(G[..., :3]).sum(-1) > 1e-6; print('alta', round(tem.mean(), 3), round(time.time() - t0, 1), flush=True)
def cresce(G, tem, k):
    for _ in range(k):
        S = np.zeros_like(G); w = np.zeros(tem.shape, np.float32)
        for d, e in ((1, 0), (-1, 0), (1, 1), (-1, 1)): t = np.roll(tem, d, e); S += np.roll(G, d, e) * t[..., None]; w += t
        m = ~tem & (w > 0); G[m] = S[m] / w[m][:, None]; tem = tem | m
    return G, tem
G, tem = cresce(G, tem, 4); Nh = norm(G[..., :3]); Th = norm(G[..., 3:6]); Bh = np.cross(Nh, Th) * np.sign(G[..., 6:]); nm = np.fromfile(f'{TMP}/{NOME}_nrm.raw', np.uint8).reshape(R, R, 3).astype(np.float32) / 127.5 - 1; alvo = np.nan_to_num(norm(Th * nm[..., :1] + Bh * nm[..., 1:2] + Nh * nm[..., 2:])); del G, Th, Bh, nm
# malha leve: base tangente igual a que o three.js calcula na placa (gradientes de u e v)
b = open(f'{TMP}/{NOME}_low.bin', 'rb').read(); nv, ni = L['nv'], L['ni']; p, nn, uv = np.frombuffer(b, np.float32, nv * 3).reshape(-1, 3), np.frombuffer(b, np.float32, nv * 3, nv * 12).reshape(-1, 3), np.frombuffer(b, np.float32, nv * 2, nv * 24).reshape(-1, 2); ix = np.frombuffer(b, np.uint32, ni, nv * 32).reshape(-1, 3)
sai = np.zeros((R, R, 3), np.float32); feito = np.zeros((R, R), bool); U = uv * R - .5
for t in ix:
    a, b_, c = U[t]; x0, y0 = np.floor(np.minimum(np.minimum(a, b_), c)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b_), c)).astype(int); x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, R - 1), min(y1, R - 1)
    den = (b_[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b_[1] - a[1])
    if abs(den) < 1e-6 or x1 < x0 or y1 < y0 or x1 - x0 > 900 or y1 - y0 > 900: continue
    X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); w1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / den; w2 = ((b_[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b_[1] - a[1])) / den; m = (w1 >= -.02) & (w2 >= -.02) & (w1 + w2 <= 1.02)
    if not m.any(): continue
    X, Y, w1, w2 = X[m], Y[m], w1[m][:, None], w2[m][:, None]; M = norm(nn[t[0]] * (1 - w1 - w2) + nn[t[1]] * w1 + nn[t[2]] * w2); e1, e2 = p[t[1]] - p[t[0]], p[t[2]] - p[t[0]]; d1, d2 = uv[t[1]] - uv[t[0]], uv[t[2]] - uv[t[0]]; s = np.sign(np.cross(e1, e2) @ M.mean(0)) or 1
    q1, q0 = np.cross(e2, M) * s, np.cross(M, e1) * s; Tt, Bb = q1 * d1[0] + q0 * d2[0], q1 * d1[1] + q0 * d2[1]; k = 1 / np.sqrt(np.maximum(np.maximum((Tt ** 2).sum(1), (Bb ** 2).sum(1)), 1e-20))[:, None]; Tt, Bb = Tt * k, Bb * k; o = alvo[Y, X]
    # resolve o = T x + B y + N z
    cx, cy, cz = np.cross(Bb, M), np.cross(M, Tt), np.cross(Tt, Bb); dt = (Tt * cx).sum(1); ok = np.abs(dt) > .02
    if not ok.any(): continue
    r = np.stack([(o * cx).sum(1), (o * cy).sum(1), (o * cz).sum(1)], 1)[ok] / dt[ok][:, None]; r[~np.isfinite(r).all(1)] = (0, 0, 1); r[:, 2] = np.maximum(r[:, 2], .12); sai[Y[ok], X[ok]] = norm(r); feito[Y[ok], X[ok]] = True
sai[~feito & tem] = 0; sai, feito2 = cresce(sai, feito, 8); sai = norm(sai); sai[~feito2] = (0, 0, 1); sai[..., 1] *= -1; (np.clip(sai * .5 + .5, 0, 1) * 255 + .5).astype(np.uint8).tofile(f'{TMP}/{NOME}_nrm2.raw'); print('NORMAL', NOME, 'cobertura', round(feito.mean(), 3), 'z medio', round(float(sai[feito][:, 2].mean()), 3), round(time.time() - t0, 1), 's')
