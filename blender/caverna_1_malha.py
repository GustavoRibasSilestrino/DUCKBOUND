# Caverna do comeco do jogo: rocha esculpida por campo de distancia (numpy + OpenVDB) e pendentes rusticos.
# uso: blender -b --factory-startup -P caverna_1_malha.py -- PASTA_TEMP SAIDA.blend PENDENTES.glb [PREVIA.png]     (o relevo das pedras, parede_relevo.f32, vem de parede_1_assa.mjs)
# As medidas abaixo estao no eixo do jogo (x, altura, z); o Blender usa (x, -z, altura).
import bpy, bmesh, sys, os, json, math, time
import numpy as np, openvdb
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
A = sys.argv[sys.argv.index('--') + 1:]; TMP, BLEND, PEND = A[:3]; PREVIA = A[3] if len(A) > 3 else None
t0 = time.time(); rng = np.random.default_rng(21); PASSO = .22
MIN, MAX = np.array([-19., -4.5, -72.]), np.array([56., 18.6, 18.])

# ---------- planta: salas (centro, raios), tuneis (pontos com raio), piso ----------
SALAS = [((0, 2.9, 0), (11.2, 6.9, 9.6)), ((-11.5, 1.9, 4), (4.6, 3.4, 4.2)), ((6, 3.8, -32), (18, 10.2, 15)), ((40, 3.8, -56), (13.6, 9.6, 13.2))]
MINA = (-.6, 11.5, .38)  # x, z e piso da entrada de mina, encaixada num nicho atras do ponto de partida
NICHO = ((-.3, 2.6, 7.4), (7.2, 5.0, 4.4))
PORTAL = (44.5, -60.5, .38)  # x, z e altura do piso plano que recebe o portal
TUNEIS = [[(0, 3.2, -7, 5.0), (1.2, 3.3, -13, 4.9), (4.0, 3.4, -20, 5.1)], [(-6, 1.9, 2, 2.4), (-11, 1.9, 4, 2.4)], [(17.4, 9.1, -38.2, 3.3), (22, 6.5, -41.8, 3.2), (26.8, 2.9, -45.2, 3.2), (32, 2.6, -49, 3.5)], [(-.6, 1.75, 9.5, 1.75), (-.6, 1.6, 13.2, 1.6)]]
# ---------- a fase: do cais ate o paredao, so pisando em pedra ----------
PILARES = [(.5, -.6, 1.0, 1.2), (.2, -7.2, 2.1, 1.1), (-1.6, -27.2, 2.3, 1.3), (6.2, -31.6, 3.4, 2.3)]  # x, z, altura do topo, raio (a ultima e a pedra do cacador)
LAJES = [(-6.4, -3.6, 1.8, 1.8), (4.9, -12.6, 2.5, 1.45), (-.9, -17.8, 3.0, 1.45)]  # presas na parede
RESGATE = [(-6.6, -27.4, .42, 1.3), (13.4, -31.8, .42, 1.3), (.8, -38.4, .42, 1.2), (6.2, -17.4, .42, 1.2), (-4.2, -10.6, .42, 1.1)]  # rente a agua: quem cai sobe por aqui
ROTA = [(.4, .45, 4.2), (.5, 1, -.6), (-6.2, 1.8, -3.6), (.2, 2.1, -7.2), (4.9, 2.5, -12.6), (-.9, 3, -17.8), (4.4, 2.9, -22.8), (-1.6, 2.3, -27.2), (-8.2, 2.4, -35.6), (-2.6, 3.2, -43.8), (5, 3, -41.8), (9.4, 2, -42), (14.6, 6.8, -39)]  # caminho certo: os dois sem pedra aqui (4.4 e 5.0) sao lajes penduradas por corda; o 9.4 sao as estacas
PRATELEIRAS = [(-9.6, -36.4, 3.2, 2.8, 2.4), (-2.6, -44.0, 1.9, 2.0, 3.2), (20.5, -29.5, 3.0, 3.4, 2.2), (29.8, -61.5, 2.8, 2.2, 1.7), (51.5, -50.5, 2.4, 2.6, 2.1)]  # x, z, meio x, meio z, altura
POCAS = []  # x, z, raio, fundura (o salao do portal tem o chao limpo, so relva)
SAIDA = (15.9, -37.0, .786, -.618, 6.8)  # paredao: ponto da beirada, direcao do tunel seco e altura
LEITO = -2.7  # fundo do rio
LADRILHO = 8.8  # quantos metros mede o ladrilho da parede (o mesmo numero em src/render/materiais.js)
MIOLO = .34  # as pedras do caminho sao o modelo enviado (src/mundo/rochedos.js); aqui fica so o miolo, um pouco menor, para a colisao e a luz rebatida
LAGO = (6.2, -31.6, 11.2, 8.6)
# buraco no teto, quase em cima do cacador: centro (x, altura, z), raio e a direcao do sol. O poco e inclinado para o sol, e o feixe cai na pedra dele
BURACO, SOL = ((8.9, 14.0, -36.3), 4.8), np.array([.255, 1., -.443]) / np.linalg.norm([.255, 1., -.443])
def boca(x, y, z, folga=0.):  # distancia ate a parede do poco (negativa = ar)
    (a, b, c), r = BURACO; t = (x - a) * SOL[0] + (y - b) * SOL[1] + (z - c) * SOL[2]; u, v, w = x - a - t * SOL[0], y - b - t * SOL[1], z - c - t * SOL[2]; an = np.arctan2(w, u)
    return np.sqrt(u * u + v * v + w * w) - r * (1 + .13 * np.sin(2 * an + .6) + .09 * np.sin(3 * an + 2.) + .06 * np.sin(5 * an)) - .10 * np.clip(-t, 0, 4) ** 1.5 - folga
# x, altura da luz, z, tipo, forca
LAMPADAS = [(1.9, 3.7, 5.4, 'ferro', 1.0), (-6.0, 5.2, -3.6, 'lanterna', .85), (6.6, 4.4, -1.6, 'lanterna', .5), (-11.6, 2.9, 4.2, 'lanterna', .55), (4.4, 6.0, -12.2, 'ferro', .85), (-.4, 6.5, -17.6, 'ferro', .85),
  (1.2, 7.9, -35.4, 'roda', 1.9), (-1.8, 6.2, -26.8, 'lanterna', .95), (18.6, 5.0, -28.4, 'lanterna', .8), (9.4, 7.4, -41.8, 'ferro', 1.0), (-8.6, 5.9, -36.8, 'lanterna', 1.0), (21.6, 7.6, -41.6, 'ferro', .75), (31.2, 4.0, -48.4, 'ferro', .85), (37.0, 4.4, -60.8, 'lanterna', 1.6), (43.8, 4.4, -53.0, 'lanterna', 1.6)]
# brilho verde de cogumelos e cristais: x, altura, z (grudam na pedra mais perto), tipo, forca
BRILHOS = [(7.8, .8, 5.0, 0, 1.0), (-8.4, .8, 6.6, 1, .9), (-13.4, 1.0, 5.6, 0, 1.0), (-9.6, 1.0, -1.6, 1, 1.0), (9.2, 1.2, -2.8, 0, 1.0), (5.6, .8, -7.4, 1, .9), (-4.9, 3.6, -7.0, 2, .8), (-4.2, .9, -12.4, 0, 1.1), (6.8, 1.0, -10.0, 2, .9), (8.0, 1.2, -16.6, 1, 1.1), (-2.6, 1.0, -20.2, 0, 1.0), (-3.0, 5.0, -14.4, 1, .8),
  (-8.4, 1.0, -24.8, 1, 1.2), (-12.4, 3.4, -33.0, 2, 1.0), (-7.4, 1.0, -41.6, 0, 1.2), (1.6, 1.0, -46.4, 1, 1.1), (7.4, 1.6, -46.6, 0, 1.1), (13.4, 1.4, -43.8, 2, 1.1), (23.2, 1.0, -34.0, 1, 1.2), (17.4, 1.2, -22.4, 0, 1.2), (9.6, 1.0, -19.6, 1, 1.0), (24.0, 3.6, -30.4, 2, 1.0), (4.6, 1.0, -29.6, 0, .9), (13.0, 8.0, -20.8, 1, .9), (-8.0, 7.6, -40.4, 2, .9),
  (18.6, 7.4, -41.6, 1, .9), (28.6, 1.0, -42.6, 0, .9), (28.4, 1.0, -49.6, 2, 1.0), (33.4, 1.2, -46.2, 1, 1.0), (28.2, 1.4, -57.4, 0, 1.2), (34.0, 1.0, -66.4, 1, 1.2), (43.6, 1.6, -69.0, 2, 1.3), (53.0, 1.4, -58.0, 0, 1.2), (49.6, 1.4, -45.8, 1, 1.1)]

PLACA = (MINA[0] - 1.72, 2.62, MINA[1] - 2.62, 'lanterna', .55)  # lanterna que ja vem pendurada na placa da mina

def vn(p, sem):
    T = np.random.default_rng(sem).random((32, 32, 32), np.float32); i = np.floor(p).astype(np.int32); f = (p - i).astype(np.float32); f = f * f * (3 - 2 * f); i &= 31; j = (i + 1) & 31; r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): r = r + T[(j if a else i)[:, 0], (j if b else i)[:, 1], (j if c else i)[:, 2]] * (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
    return r * 2 - 1
def fbm(p, sem, o=3):
    s = 0; a = .55
    for k in range(o): s = s + a * vn(p * 2 ** k + 7.3 * k, sem + k); a *= .5
    return s
def facetas(p, tam, sem):
    """pedra talhada: cada celula de Voronoi vira uma face plana com altura e inclinacao proprias"""
    g = np.random.default_rng(sem); C = g.random((32, 32, 32, 3), np.float32); H = g.random((32, 32, 32), np.float32) * 2 - 1; Tn = (g.random((32, 32, 32, 3), np.float32) * 2 - 1) * .9; out = np.empty(len(p), np.float32)
    for s in range(0, len(p), 400000):
        q = (p[s:s + 400000] / tam).astype(np.float32); i = np.floor(q).astype(np.int32); f = q - i; best = np.full(len(q), 9., np.float32); val = np.zeros(len(q), np.float32)
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                for c in (-1, 0, 1):
                    o = np.array([a, b, c]); k = (i + o) & 31; K = (k[:, 0], k[:, 1], k[:, 2]); r = f - o - C[K]; d = (r * r).sum(1); m = d < best; best[m] = d[m]; val[m] = H[K][m] + (r[m] * Tn[K][m]).sum(1)
        out[s:s + 400000] = val
    return out
smin = lambda a, b, k: np.minimum(a, b) - np.maximum(k - np.abs(a - b), 0) ** 2 / (4 * k)
smax = lambda a, b, k: -smin(-a, -b, k)
suave = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
def piso(x, z):
    p = np.stack([x, np.zeros_like(x), z], 1); h = .34 + .30 * fbm(p * .17, 60) + .10 * vn(p * .8, 66)
    for a, b, r, f in POCAS: h = h - f * np.exp(-(((x - a) ** 2 + (z - b) ** 2) / r ** 2) ** 1.4)
    h = h + (.5 + .25 * vn(p * .5, 72) - h) * (1 - suave(-2, 0, -z)) * .5
    # rio de parede a parede: seco so no cais da mina (z > 4) e depois do paredao de saida
    u, t = (x - SAIDA[0]) * SAIDA[2] + (z - SAIDA[1]) * SAIDA[3], (x - SAIDA[0]) * -SAIDA[3] + (z - SAIDA[1]) * SAIDA[2]; cais = suave(3.3, 5.0, z + .5 * vn(p * .5, 73)); u2 = u + .75 * facetas(p, 1.7, 74) + .2 * vn(p * .7, 74)
    fora = suave(-.1, .8, u2) * np.maximum(1 - suave(4.0, 5.0, np.abs(t)), suave(5.5, 6.5, u)); h = h + (SAIDA[4] - .34) * (1 - suave(1.8, 12.4, u)) * fora; seco = np.maximum(cais, fora); h = LEITO + .5 * vn(p * .3, 71) + (h - LEITO - .5 * vn(p * .3, 71)) * seco
    w = 1 - suave(6.4, 9.6, np.hypot(x - PORTAL[0], z - PORTAL[1])); h = h + (PORTAL[2] + .04 * vn(p * .5, 67) - h) * w
    w = (1 - suave(5.4, 7.4, np.abs(x - MINA[0]))) * suave(4.2, 5.2, z); h = h + (MINA[2] + .04 * vn(p * .5, 68) - h) * w
    return h

n = np.round((MAX - MIN) / PASSO).astype(int); gx, gy, gz = [(MIN[k] + np.arange(n[k]) * PASSO).astype(np.float32) for k in range(3)]; X, Y, Z = np.meshgrid(gx, gy, gz, indexing='ij'); ar = np.full(X.shape, 50., np.float32)
for (a, b, c), (rx, ry, rz) in SALAS + [NICHO]:
    u, v, w = X - a, Y - b, Z - c; k0 = np.sqrt((u / rx) ** 2 + (v / ry) ** 2 + (w / rz) ** 2); k1 = np.sqrt((u / rx ** 2) ** 2 + (v / ry ** 2) ** 2 + (w / rz ** 2) ** 2) + 1e-6; ar = smin(ar, k0 * (k0 - 1) / k1, 2.2)
for t in TUNEIS:
    for p, q in zip(t[:-1], t[1:]):
        d = np.array(q[:3]) - np.array(p[:3]); u, v, w = X - p[0], Y - p[1], Z - p[2]; h = np.clip((u * d[0] + v * d[1] + w * d[2]) / (d @ d), 0, 1); ar = smin(ar, np.sqrt((u - h * d[0]) ** 2 + (v - h * d[1]) ** 2 + (w - h * d[2]) ** 2) - (p[3] + (q[3] - p[3]) * h), 1.8)
ar = smin(ar, np.maximum(boca(X, Y, Z), 9.5 - Y), 1.2)
print('CAMPO', X.shape, round(time.time() - t0, 1), flush=True)
m = np.abs(ar) < 3.2; P = np.stack([X[m], Y[m], Z[m]], 1); torto = P + .35 * np.stack([vn(P * .35, 30), vn(P * .35, 31), vn(P * .35, 32)], 1)
# o relevo das pedras da parede enviada, na mesma projecao em que o jogo pinta a textura: cada pedra pintada fica saltada de verdade
TIJ = np.fromfile(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'parede_relevo.f32'), np.float32).reshape(256, 256); GR = np.stack([k[m] for k in np.gradient(ar)], 1); GR /= np.linalg.norm(GR, axis=1)[:, None] + 1e-6; W3 = np.abs(GR) ** 5; W3 /= W3.sum(1)[:, None] + 1e-9
def tijolo(u, v):  # u para a direita, v para cima, em ladrilhos; mistura os quatro vizinhos
    a, b = (u % 1) * 256 - .5, ((-v) % 1) * 256 - .5; i, j = np.floor(a).astype(int), np.floor(b).astype(int); f, g = a - i, b - j; T_ = lambda q, r: TIJ[r & 255, q & 255]; return (T_(i, j) * (1 - f) + T_(i + 1, j) * f) * (1 - g) + (T_(i, j + 1) * (1 - f) + T_(i + 1, j + 1) * f) * g
Q = P / LADRILHO; relevo = (W3[:, 0] * tijolo(Q[:, 2], Q[:, 1]) + W3[:, 2] * tijolo(Q[:, 0], Q[:, 1]) + W3[:, 1] * tijolo(Q[:, 0], Q[:, 2])) * LADRILHO * .5 * 2.3; print('RELEVO', relevo.min(), relevo.max(), flush=True)
parede = suave(.1, 2.0, P[:, 1]); ar[m] += (1.0 * fbm(P * .13, 40) + .62 * facetas(torto * np.array([1, .85, 1]), 3.4, 5)) * (.25 + .75 * parede) + relevo * (.4 + .6 * parede); print('FACES', round(time.time() - t0, 1), flush=True)
for a, b, mx, mz, alt in PRATELEIRAS:  # degraus de pedra colados nas paredes
    i = [slice(max(0, int((c - MIN[k]) / PASSO)), int((d - MIN[k]) / PASSO)) for k, (c, d) in enumerate([(a - mx - 2, a + mx + 2), (-1.5, alt + 2), (b - mz - 2, b + mz + 2)])]; x, y, z = X[*i], Y[*i], Z[*i]; q = np.stack([x.ravel(), y.ravel(), z.ravel()], 1); r = (.42 * facetas(q, 1.5, 9)).reshape(x.shape)
    d = np.maximum(np.maximum(np.abs(x - a) - mx + MIOLO, np.abs(z - b) - mz + MIOLO) + r, y - alt + .10 + .04 * vn(q, 12).reshape(x.shape)); ar[*i] = smax(ar[*i], -d, .3)
H = piso(X[:, 0, :].ravel(), Z[:, 0, :].ravel()).reshape(X[:, 0, :].shape).astype(np.float32); ar = smax(ar, H[:, None, :] - Y, .55)
def caixa_de(x0, z0, y0, y1, r): return [slice(max(0, int((c - MIN[k]) / PASSO)), int((d - MIN[k]) / PASSO) + 1) for k, (c, d) in enumerate([(x0 - r, x0 + r), (y0, y1), (z0 - r, z0 + r)])]
def pilar(x0, z0, alt, r):  # pedra que nasce no leito e abre para baixo
    i = caixa_de(x0, z0, -4.4, alt + 1.5, r + 2.6); x, y, z = X[*i], Y[*i], Z[*i]; q = np.stack([x.ravel(), y.ravel(), z.ravel()], 1); ab = np.maximum(alt - y, 0)
    d = np.maximum(np.hypot(x - x0, z - z0) - r - .20 * ab + .24 * np.exp(-ab * 2.2) + .34 * facetas(q * np.array([1, .8, 1]), 1.5, 90 + int(abs(x0) * 7)).reshape(x.shape), y - alt + .05 * vn(q, 12).reshape(x.shape)); ar[*i] = smax(ar[*i], -d, .22)
def laje(x0, z0, alt, r):  # placa chata agarrada na parede mais proxima, com a barriga afinando para fora
    j = int((alt - .8 - MIN[1]) / PASSO); melhor = (99, 0)
    for a in np.linspace(0, 6.283, 48, endpoint=False):
        for s in np.arange(.5, 9, .25):
            if ar[int((x0 + math.cos(a) * s - MIN[0]) / PASSO), j, int((z0 + math.sin(a) * s - MIN[2]) / PASSO)] > 0:
                if s < melhor[0]: melhor = (s, a)
                break
    L, a = melhor; ux, uz = math.cos(a), math.sin(a); L += 1.2; i = caixa_de(x0, z0, alt - 4.4, alt + 1.5, r + L + 1.5); x, y, z = X[*i], Y[*i], Z[*i]; q = np.stack([x.ravel(), y.ravel(), z.ravel()], 1); t = np.clip((x - x0) * ux + (z - z0) * uz, 0, L)
    ro = np.hypot(x - x0 - ux * t, z - z0 - uz * t); rr = r * (1 + .25 * t / L); fc = facetas(q, 1.4, 120 + int(abs(z0) * 3)).reshape(x.shape); baixo = alt - (.55 + 1.0 * (1 - suave(0, 1.1, ro / rr)) + 2.2 * (t / L) ** 1.5) + .3 * fc
    d = np.maximum(np.maximum(ro - rr + .26 * fc, y - alt + .05 * vn(q, 12).reshape(x.shape)), baixo - y); ar[*i] = smax(ar[*i], -d, .2); print('LAJE', x0, z0, 'parede a', round(L - 1.2, 2), flush=True)
for (x0, y0, z0), (x1, y1, z1) in zip(ROTA[:-1], ROTA[1:]):  # ar livre no arco de cada pulo
    a, b = np.array([x0, y0 + 2.5, z0]), np.array([x1, y1 + 2.5, z1]); d = b - a; mn, mx = np.minimum(a, b) - 4, np.maximum(a, b) + 4; i = [slice(max(0, int((mn[k] - MIN[k]) / PASSO)), int((mx[k] - MIN[k]) / PASSO) + 1) for k in range(3)]; u, v, w = X[*i] - a[0], Y[*i] - a[1], Z[*i] - a[2]; h = np.clip((u * d[0] + v * d[1] + w * d[2]) / (d @ d), 0, 1)
    ar[*i] = smin(ar[*i], np.maximum(np.sqrt((u - h * d[0]) ** 2 + ((v - h * d[1]) * .82) ** 2 + (w - h * d[2]) ** 2) - 2.15, (a[1] + h * d[1] - 2.3) - Y[*i]), .5)
for x_, z_, a_, r_ in PILARES + RESGATE: pilar(x_, z_, a_ - .14, r_ - MIOLO)
for x_, z_, a_, r_ in LAJES: laje(x_, z_, a_ - .12, r_ - MIOLO)
NA_FASE = lambda x, z, r: any(math.hypot(x - q[0], z - q[1]) < q[3] + r for q in PILARES + RESGATE + LAJES)

# ---------- estalactites, estalagmites e colunas ----------
def cone(x0, z0, y0, L, R, desce=True):
    i = [slice(max(0, int((c - MIN[k]) / PASSO)), int((d - MIN[k]) / PASSO) + 1) for k, (c, d) in enumerate([(x0 - R * 1.8, x0 + R * 1.8), (y0 - L if desce else y0 - 1, y0 + 1 if desce else y0 + L), (z0 - R * 1.8, z0 + R * 1.8)])]; x, y, z = X[*i], Y[*i], Z[*i]
    if not x.size: return
    t = np.clip((y - (y0 - L)) / L if desce else ((y0 + L) - y) / L, 0, 1.3); a = np.arctan2(z - z0, x - x0); rr = R * (.10 + .55 * t + .45 * t ** 4) * (1 + .10 * np.sin(a * 3 + x0) + .08 * np.sin(y * 4.6 + z0)) * (t > 0); ar[*i] = smax(ar[*i], rr * .9 - np.hypot(x - x0 - .12 * np.sin(y * 1.3 + x0), z - z0), .22)
def coluna_ar(x, z):
    k = (int((x - MIN[0]) / PASSO), int((z - MIN[2]) / PASSO)); c = ar[k[0], :, k[1]]; v = np.where(c < 0)[0]
    return (gy[v[0]], gy[v[-1]]) if len(v) else None
perto = lambda x, z, r: any((x - l[0]) ** 2 + (z - l[2]) ** 2 < r * r for l in LAMPADAS); via = lambda x, z, r: any(np.hypot(x - (p[0] + (q[0] - p[0]) * s), z - (p[2] + (q[2] - p[2]) * s)) < r for t in TUNEIS for p, q in zip(t[:-1], t[1:]) for s in np.linspace(0, 1, 9))
feitos = 0
for _ in range(900):
    S, R = SALAS[[0, 2, 2, 2, 3, 0][rng.integers(6)]]; a, r = rng.random() * 6.283, rng.random() ** .5 * .93; x, z = S[0] + math.cos(a) * r * R[0], S[2] + math.sin(a) * r * R[2]; c = coluna_ar(x, z)
    if c is None or c[1] - c[0] < 3.2 or feitos > 105: continue
    alto = c[1] - c[0]; q = rng.random(); noportal = math.hypot(x - PORTAL[0], z - PORTAL[1]) < 8
    if noportal: q = 0; alto = 2.4
    if q < .72 and not perto(x, z, 1.9): L = min(alto * .5, .7 + rng.random() ** 2 * 3.8, max(.5, c[1] - 8.2) if -48 < z < 3 and x < 27 else 9); math.hypot(x - MINA[0], z - 9.6) < 4.6 or boca(x, 12.6, z, 1.9) < 0 or cone(x, z, c[1] + .35, L + .35, .22 + L * .17); feitos += 1
    elif q >= .72 and r > .62 and not perto(x, z, 1.6) and not via(x, z, 3.4) and (z > 4.5 or z < -50) and not NA_FASE(x, z, 1.5): L = .5 + rng.random() ** 2 * 2.2; math.hypot(x - MINA[0], z - 9.6) < 6.4 or cone(x, z, c[0] - .2, L + .2, .28 + L * .2, False); feitos += 1
for x, z, R in [(-7.6, 4.6, 1.0), (8.0, 2.6, .95), (-3.4, -22.4, 1.05), (-2.6, -34.4, 1.15), (14.6, -25.0, 1.1), (50.2, -47.6, 1.1)]:
    c = coluna_ar(x, z)
    if c: cone(x, z, c[1] + .5, (c[1] - c[0]) * .75, R); cone(x, z, c[0] - .5, (c[1] - c[0]) * .75, R, False)
ar[0], ar[-1], ar[:, 0], ar[:, -1], ar[:, :, 0], ar[:, :, -1] = (2.,) * 6; print('CONES', feitos, round(time.time() - t0, 1), flush=True)

# ---------- malha ----------
g = openvdb.FloatGrid(-3.0); g.copyFromArray(np.clip(-ar, -3, 3).astype(np.float32)); g.transform = openvdb.createLinearTransform(PASSO); pts, tri, quad = g.convertToPolygons(0.0, .2); pts = pts + MIN; print('VDB', len(pts), len(tri), len(quad), flush=True)
sc = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
me = bpy.data.meshes.new('Caverna'); me.from_pydata([(p[0], -p[2], p[1]) for p in pts], [], [tuple(int(v) for v in f) for f in tri] + [tuple(int(v) for v in f) for f in quad]); ob = bpy.data.objects.new('Caverna', me); sc.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces); ilhas = []; bm.faces.ensure_lookup_table(); visto = set()
for f in bm.faces:
    if f.index in visto: continue
    pilha, il = [f], []; visto.add(f.index)
    while pilha:
        c = pilha.pop(); il.append(c)
        for e in c.edges:
            for k in e.link_faces:
                if k.index not in visto: visto.add(k.index); pilha.append(k)
    ilhas.append(il)
ilhas.sort(key=len, reverse=True); print('ILHAS', [len(i) for i in ilhas[:6]], len(ilhas)); bmesh.ops.delete(bm, geom=[f for i in ilhas[1:] for f in i], context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(me); bm.free()
md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, 104000 / len(me.polygons)); bpy.ops.object.modifier_apply(modifier='d'); me.shade_smooth(); print('MALHA', len(me.vertices), len(me.polygons), round(time.time() - t0, 1), flush=True)
# abre a tampa do poco: a grade termina ali, e por cima fica o ceu
bm = bmesh.new(); bm.from_mesh(me); tampa = [f for f in bm.faces if (lambda q: q.z > MAX[1] - .75 and boca(q.x, q.z, -q.y, 1.6) < 0)(f.calc_center_median())]; bmesh.ops.delete(bm, geom=tampa, context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(me); bm.free(); print('TAMPA', len(tampa), flush=True)
arv = BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get()); LUZ = []
c0 = arv.ray_cast(Vector((0, -4, 2)), Vector((0, 0, -1)))[1]; vira = c0.z < 0
if vira: me.flip_normals()
print('NORMAL', c0, vira)
for x, y, z, tipo, f in LAMPADAS + [PLACA]:
    h = arv.ray_cast(Vector((x, -z, y)), Vector((0, 0, 1)))[0]; b = arv.ray_cast(Vector((x, -z, y)), Vector((0, 0, -1)))[0]; LUZ.append(dict(x=x, y=y, z=z, tipo=tipo, forca=f, teto=round(h.z, 3), piso=round(b.z, 3), **({'fixo': 1} if x == PLACA[0] else {}))); print('LUZ', tipo, x, z, 'piso', round(b.z, 2), 'luz', y, 'teto', round(h.z, 2))
v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); v = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1).astype(np.float32); ix = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', ix)
os.makedirs(TMP, exist_ok=True); v.tofile(os.path.join(TMP, 'caverna_v.bin')); ix.astype(np.uint32).tofile(os.path.join(TMP, 'caverna_i.bin')); BR = []
for x, y, z, tipo, f in BRILHOS:
    c, n_, _, dist = arv.find_nearest(Vector((x, -z, y))); BR.append(dict(p=[round(c.x, 3), round(c.z, 3), round(-c.y, 3)], n=[round(n_.x, 3), round(n_.z, 3), round(-n_.y, 3)], tipo=tipo, forca=f)); dist > 2.6 and print('BRILHO longe', x, y, z, round(dist, 2))
json.dump(dict(sol=dict(centro=list(BURACO[0]), raio=BURACO[1], dir=[round(float(k), 5) for k in SOL], topo=float(MAX[1])), lampadas=LUZ, lago=LAGO, brilhos=BR, fase=dict(pilares=PILARES, lajes=LAJES, resgate=RESGATE, prateleiras=PRATELEIRAS, saida=SAIDA)), open(os.path.join(TMP, 'caverna.json'), 'w'))

# ---------- pendentes ----------
def material(nome, cor, metal=0, rug=.6, emite=0):
    m = bpy.data.materials.new(nome); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*cor, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rug; b.inputs['Emission Color'].default_value = (*cor, 1); b.inputs['Emission Strength'].default_value = emite; m.diffuse_color = (*cor, 1); return m
MT = {'ferro': material('ferro', (.10, .085, .075), .85, .55), 'vidro': material('vidro', (1, .55, .18), 0, .2, 12), 'madeira': material('madeira', (.30, .16, .07), 0, .8), 'latao': material('latao', (.62, .38, .13), .95, .38), 'corda': material('corda', (.42, .30, .17), 0, .95)}
class Peca:
    def __init__(s): s.bm = bmesh.new(); s.uv = s.bm.loops.layers.uv.new('UVMap'); s.nomes = []
    def _m(s, nome):
        if nome not in s.nomes: s.nomes.append(nome)
        return s.nomes.index(nome)
    def malha(s, vs, fs, mat, M=Matrix(), liso=True, esc=1.):
        k = s._m(mat); V = [s.bm.verts.new(M @ Vector(v)) for v in vs]
        for f in fs:
            try: q = s.bm.faces.new([V[i] for i in f])
            except ValueError: continue
            q.material_index = k; q.smooth = liso
    def torno(s, perfil, seg, mat, M=Matrix(), liso=True, gira=0., raiz=False):
        vs, fs = [], []; n_ = len(perfil)
        for j in range(seg):
            a = 2 * math.pi * j / seg + gira; vs += [(r * math.cos(a), r * math.sin(a), z) for r, z in perfil]
        for j in range(seg):
            for i in range(n_ - 1): a, b = j * n_ + i, ((j + 1) % seg) * n_ + i; fs.append((a, a + 1, b + 1, b))
        s.malha(vs, fs, mat, M, liso)
    def cano(s, pts_, r, mat, lados=7, M=Matrix(), fecha=False):
        P_ = [Vector(p) for p in pts_]; vs, fs = [], []; ref = Vector((.3, .2, .93)); N_ = len(P_)
        for i, p in enumerate(P_):
            T = ((P_[(i + 1) % N_] - P_[i - 1]) if fecha else (P_[min(N_ - 1, i + 1)] - P_[max(0, i - 1)])).normalized(); B = T.cross(ref).normalized(); Nn = B.cross(T); rr = r(i / max(1, N_ - 1)) if callable(r) else r
            vs += [tuple(p + Nn * math.cos(2 * math.pi * j / lados) * rr + B * math.sin(2 * math.pi * j / lados) * rr) for j in range(lados)]
        for i in range(N_ if fecha else N_ - 1):
            for j in range(lados): a, b = i * lados + j, i * lados + (j + 1) % lados; c, d = ((i + 1) % N_) * lados + j, ((i + 1) % N_) * lados + (j + 1) % lados; fs.append((a, c, d, b))
        if not fecha: fs += [tuple(range(lados)), tuple(reversed(range((N_ - 1) * lados, N_ * lados)))]
        s.malha(vs, fs, mat, M)
    def caixa(s, tam, mat, M=Matrix(), chanfro=.12, fina=1.):
        a, b, c = [t / 2 for t in tam]; q = min(tam) * chanfro; vs, fs = [], []; t_ = bmesh.new(); bmesh.ops.create_cube(t_, size=1); [setattr(w, 'co', Vector((w.co.x * tam[0], w.co.y * tam[1] * (fina if w.co.x > 0 else 1), w.co.z * tam[2]))) for w in t_.verts]; bmesh.ops.bevel(t_, geom=list(t_.edges), offset=q, segments=2, affect='EDGES', profile=.6); t_.verts.ensure_lookup_table(); vs = [tuple(w.co) for w in t_.verts]; fs = [tuple(w.index for w in f.verts) for f in t_.faces]; t_.free(); s.malha(vs, fs, mat, M, False)
    def fim(s, nome):
        bmesh.ops.recalc_face_normals(s.bm, faces=s.bm.faces)
        for f in s.bm.faces:  # uv de caixa em metros, com o veio no lado comprido
            N_ = f.normal; e = max(range(3), key=lambda i: abs(N_[i])); ot = [i for i in range(3) if i != e]
            for l in f.loops: c = l.vert.co; l[s.uv].uv = (c[ot[0]] * .8, c[ot[1]] * .8)
        m_ = bpy.data.meshes.new(nome); s.bm.to_mesh(m_); s.bm.free(); [m_.materials.append(MT[k]) for k in s.nomes]; o = bpy.data.objects.new(nome, m_); return o
anel = lambda r, z, n=14, eixo='y': [(r * math.cos(a), 0, z + r * math.sin(a)) if eixo == 'y' else (r * math.cos(a), r * math.sin(a), z) for a in [2 * math.pi * i / n for i in range(n)]]
# 1) cupula de ferro batido com lamparina a oleo
p = Peca(); p.cano(anel(.05, -.05), .012, 'ferro', 6, fecha=True); p.torno([(.0, -.095), (.03, -.10), (.034, -.13), (.055, -.145), (.075, -.18), (.075, -.20)], 14, 'latao')
p.torno([(.06, -.185), (.12, -.205), (.22, -.262), (.31, -.345), (.352, -.40), (.366, -.408), (.366, -.424), (.350, -.424), (.335, -.408), (.30, -.362), (.21, -.284), (.11, -.226), (.05, -.21)], 28, 'ferro'); [p.torno([(r_, z_ + .004), (r_ + .008, z_ - .004), (r_ + .002, z_ - .012)], 28, 'ferro') for r_, z_ in [(.225, -.262), (.315, -.346)]]
for k in range(8): a = k * math.pi / 4; p.torno([(0, .012), (.010, .008), (.013, 0)], 7, 'latao', Matrix.Translation((math.cos(a) * .285, math.sin(a) * .285, -.318)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(.72, 4, 'Y'))
p.torno([(.0, -.60), (.06, -.598), (.085, -.575), (.088, -.54), (.06, -.515), (.045, -.505), (.045, -.49)], 16, 'latao'); p.torno([(.040, -.495), (.062, -.46), (.066, -.42), (.050, -.36), (.036, -.30), (.032, -.27)], 14, 'vidro')
for k in range(3): a = k * 2.094 + .3; p.cano([(math.cos(a) * r_, math.sin(a) * r_, z_) for r_, z_ in [(.10, -.235), (.125, -.33), (.13, -.44), (.115, -.53), (.085, -.555)]], .007, 'ferro', 5)
FERRO = p.fim('pendente_ferro')
# 2) lanterna de mineiro, seis faces
p = Peca(); p.cano(anel(.055, -.055), .012, 'ferro', 6, fecha=True); p.cano([(math.cos(a) * .10, 0, -.20 + math.sin(a) * .095) for a in [math.pi * i / 10 for i in range(11)]], .009, 'ferro', 6)
p.torno([(.0, -.165), (.035, -.17), (.05, -.20), (.045, -.225), (.10, -.25), (.10, -.262), (.215, -.335), (.225, -.352), (.20, -.352), (.10, -.285), (.0, -.28)], 6, 'ferro', liso=False); p.torno([(.0, -.345), (.17, -.345), (.17, -.365), (.0, -.365)], 6, 'ferro', liso=False)
p.torno([(.0, -.655), (.165, -.655), (.165, -.675), (.195, -.685), (.195, -.715), (.15, -.735), (.0, -.735)], 6, 'ferro', liso=False)
for k in range(6):
    a = k * math.pi / 3; p.cano([(math.cos(a) * .165, math.sin(a) * .165, -.355), (math.cos(a) * .155, math.sin(a) * .155, -.66)], .013, 'ferro', 5); a2 = a + math.pi / 3; p.cano([(math.cos(a) * .162, math.sin(a) * .162, -.47), (math.cos(a2) * .162, math.sin(a2) * .162, -.47)], .006, 'ferro', 4)
p.torno([(.145, -.364), (.137, -.657)], 6, 'vidro', liso=False); LANT = p.fim('pendente_lanterna')
# 3) roda de carroca com oito copos de luz
p = Peca(); Zr = -1.25; p.cano(anel(.075, -.075), .018, 'ferro', 6, fecha=True)
for k in range(4): a = k * math.pi / 2 + .39; p.cano([(math.cos(a) * r_, math.sin(a) * r_, z_) for r_, z_ in [(.03, -.14), (.90, Zr + .07)]], .013, 'corda', 6); p.cano([(math.cos(a) * (.93 + .05 * math.cos(q)), math.sin(a) * (.93 + .05 * math.cos(q)), Zr + .06 * math.sin(q) + .02) for q in [2 * math.pi * i / 10 for i in range(10)]], .011, 'ferro', 5, fecha=True)
for k in range(8): a = k * math.pi / 4; p.caixa((.80, .30, .10), 'madeira', Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation((.955, 0, Zr)) @ Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Diagonal((1, .5, 1, 1)), .1)
for k in range(8): a = k * math.pi / 4 + .3927; p.caixa((.72, .085, .06), 'madeira', Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation((.52, 0, Zr)), .2, .7)
p.torno([(.0, Zr + .13), (.09, Zr + .13), (.12, Zr + .10), (.17, Zr + .08), (.18, Zr), (.17, Zr - .08), (.12, Zr - .10), (.09, Zr - .15), (.0, Zr - .16)], 16, 'madeira'); p.torno([(.178, Zr + .05), (.19, Zr + .045), (.19, Zr - .045), (.178, Zr - .05)], 16, 'ferro')
p.torno([(1.045, Zr + .045), (1.062, Zr + .04), (1.062, Zr - .04), (1.045, Zr - .045)], 32, 'ferro')
for k in range(8):
    a = k * math.pi / 4 + .3927; M = Matrix.Translation((math.cos(a) * .96, math.sin(a) * .96, Zr + .05)); p.torno([(.0, .0), (.085, .0), (.095, .02), (.075, .035), (.0, .04)], 10, 'ferro', M); p.torno([(.062, .035), (.070, .09), (.060, .19), (.052, .20)], 10, 'vidro', M); p.torno([(.058, .195), (.066, .20), (.064, .212), (.052, .21)], 10, 'ferro', M)
RODA = p.fim('pendente_roda')
bpy.ops.object.select_all(action='DESELECT'); col = bpy.data.collections.new('Modelos dos pendentes'); sc.collection.children.link(col)
for i, o in enumerate((FERRO, LANT, RODA)): col.objects.link(o); o.select_set(o is RODA);  # o jogo so usa a roda (lustre do lago); as outras duas marcam o lugar das lanternas no arquivo de trabalho
for o in (FERRO, LANT, RODA): print('PENDENTE', o.name, len(o.data.polygons), [m_.name for m_ in o.data.materials])
bpy.context.view_layer.objects.active = RODA; os.makedirs(os.path.dirname(PEND), exist_ok=True); bpy.ops.export_scene.gltf(filepath=PEND, export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_materials='EXPORT', export_apply=True); print('GLB', os.path.getsize(PEND))

# ---------- arquivo de trabalho: pendentes no lugar, com luz, para encaixar os proximos modelos ----------
rocha = material('rocha', (.23, .20, .175), 0, .85); me.materials.append(rocha); QUEDA = {'ferro': .45, 'lanterna': .51, 'roda': 1.35}; MOD = {'ferro': FERRO, 'lanterna': LANT, 'roda': RODA}; cl = bpy.data.collections.new('Pendentes'); sc.collection.children.link(cl)
for i, l in enumerate(LUZ[:-1]):
    o = bpy.data.objects.new('Pendente %02d %s' % (i + 1, l['tipo']), MOD[l['tipo']].data); o.location = (l['x'], -l['z'], l['y'] + QUEDA[l['tipo']]); cl.objects.link(o); cu = bpy.data.curves.new('Corda %02d' % (i + 1), 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .015; s_ = cu.splines.new('POLY'); s_.points.add(1); s_.points[0].co = (*o.location, 1); s_.points[1].co = (l['x'], -l['z'], l['teto'] + .1, 1); cl.objects.link(bpy.data.objects.new(cu.name, cu))
    L_ = bpy.data.lights.new('Luz %02d' % (i + 1), 'POINT'); L_.energy = 260 * l['forca']; L_.color = (1, .60, .28); L_.shadow_soft_size = .12; k = bpy.data.objects.new(L_.name, L_); k.location = (l['x'], -l['z'], l['y'] - .22); cl.objects.link(k)
for o in (FERRO, LANT, RODA): o.location = (0, 0, -30); o.hide_render = True
ag = bpy.data.meshes.new('Agua'); ag.from_pydata([(-18, -13, 0), (55, -13, 0), (55, 71, 0), (-18, 71, 0)], [], [(0, 1, 2, 3)]); am = material('agua', (.01, .05, .06), 0, .04); ag.materials.append(am); sc.collection.objects.link(bpy.data.objects.new('Agua', ag))
w = bpy.data.worlds.new('Escuro'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.02, .03, .05, 1); cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 24; sc.view_settings.view_transform = 'AgX'
def olha(de, para): a, b = Vector((de[0], -de[2], de[1])), Vector((para[0], -para[2], para[1])); cam.location = a; cam.rotation_euler = (a - b).to_track_quat('Z', 'Y').to_euler()
sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x, sc.render.resolution_y = 960, 540
if PREVIA:
    for i, (a, b) in enumerate([((1, 4.4, 5.6), (0, 1.2, -10)), ((3.4, 5.0, -13.5), (-1, 2.0, -27)), ((4, 6.6, -21), (-2, 1.6, -40)), ((-6, 6.4, -35), (16, 4.6, -40)), ((2, 3, 1.5), (-.6, 1.6, 10))]): olha(a, b); sc.render.filepath = PREVIA.replace('.png', '_%d.png' % i); bpy.ops.render.render(write_still=True)
olha((3, 1.7, -4.5), (-1, 2, 5)); bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True); print('DONE', os.path.getsize(BLEND), round(time.time() - t0, 1))
