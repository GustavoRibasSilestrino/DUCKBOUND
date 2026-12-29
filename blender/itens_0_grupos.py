# diz a que peca cada vertice do GLB gigante pertence (-1 = sai fora). uso (python do Blender): python itens_0_grupos.py MODELO.glb PASTA_TEMP NOME RES
import sys, json, struct, numpy as np
ARQ, TMP, NOME, R = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]); h = open(ARQ, 'rb'); h.seek(12); n = struct.unpack('<I', h.read(8)[:4])[0]; j = json.loads(h.read(n)); base = 20 + n + 8; pr = j['meshes'][0]['primitives'][0]['attributes']
def ac(k, c): a = j['accessors'][pr[k]]; b = j['bufferViews'][a['bufferView']]; return np.memmap(ARQ, np.float32, 'r', base + b.get('byteOffset', 0) + a.get('byteOffset', 0), (a['count'], c))
P = np.array(ac('POSITION', 3)); x, y, z = P[:, 0], P[:, 1], -P[:, 2]; g = np.zeros(len(P), np.int32)   # y = altura; z trocado de sinal para bater com o Blender
if NOME == 'carrinho': g[(x > .3135) & (y < .085)] = 1                      # 1 = um passo de trilho com um dormente, para repetir
if NOME == 'cipo': g = np.searchsorted([-.3625, -.1615, -.007, .167, .331], x).astype(np.int32)  # seis pendentes lado a lado
if NOME == 'vitoria':  # fora a agua desenhada (azul) de baixo e das bordas; 1 e 2 = folhinhas soltas
    uv = ac('TEXCOORD_0', 2); I = np.fromfile(f'{TMP}/{NOME}_cor.raw', np.uint8).reshape(R, R, 3); c = I[np.clip((uv[:, 1] * R).astype(int), 0, R - 1), np.clip((uv[:, 0] * R).astype(int), 0, R - 1)].astype(np.float32)
    azul = (c[:, 2] > c[:, 0] * 1.12) & (c[:, 2] > c[:, 1] * .90) & (y < .035); g[:] = -1; flor = np.hypot(x + .357, z - .326) < .135; g[(np.hypot(x - .004, z - .004) < .462) | flor] = 0; g[(x > .175) & (x < .292) & (z > -.475) & (z < -.358) & (np.hypot(x - .004, z - .004) > .43) & (y < .03)] = 1; g[(x > .398) & (z > -.206) & (z < -.092) & (np.hypot(x - .004, z - .004) > .435) & (y < .03)] = 2; g[azul] = -1; g[(y < .009)] = -1
if NOME == 'fardo': g[y > .72] = -1  # o resto da corda vai do no ate o teto de cada lugar e e feito no jogo
g.tofile(f'{TMP}/{NOME}_grupo.bin'); print(NOME, len(P), np.unique(g, return_counts=True))
