# Tira as tres texturas do GLB gigante e grava versoes menores (png para ver, raw para o numpy). uso: python itens_0_texturas.py MODELO.glb PASTA_TEMP/NOME RES
import sys, json, struct, io
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
f, out, T = sys.argv[1], sys.argv[2], int(sys.argv[3])
with open(f, 'rb') as h:
    h.seek(12); n = struct.unpack('<I', h.read(8)[:4])[0]; j = json.loads(h.read(n)); base = 20 + n + 8
    for im, tag in zip(j['images'], ['cor', 'rm', 'nrm']):
        bv = j['bufferViews'][im['bufferView']]; h.seek(base + bv.get('byteOffset', 0)); i = Image.open(io.BytesIO(h.read(bv['byteLength']))); print(tag, i.size, i.mode); i = i.convert('RGB').resize((T, T), Image.LANCZOS if tag != 'nrm' else Image.BOX); i.save(f'{out}_{tag}.png', compress_level=1); open(f'{out}_{tag}.raw', 'wb').write(i.tobytes())
