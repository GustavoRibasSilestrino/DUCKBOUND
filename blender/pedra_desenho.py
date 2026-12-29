# Troca as texturas de um GLB de pedra pela versao desenhada (pedra_desenho.mjs faz a conta).
# uso: python blender/pedra_desenho.py ENTRADA.glb SAIDA.glb PALETA [RES]      paletas: quente, ardosia, original
import sys, os, json, struct, io, subprocess, tempfile
from PIL import Image
ENT, SAI, PAL = sys.argv[1:4]; R = int(sys.argv[4]) if len(sys.argv) > 4 else 2048; b = open(ENT, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); base = 28 + n
vista = lambda i: b[base + j['bufferViews'][i].get('byteOffset', 0):][:j['bufferViews'][i]['byteLength']]
with tempfile.TemporaryDirectory() as T:
    im = {i['name'].rsplit('_', 1)[1]: i for i in j['images']}
    for k in ('cor', 'nrm'): open(f'{T}/{k}.raw', 'wb').write(Image.open(io.BytesIO(vista(im[k]['bufferView']))).convert('RGB').resize((R, R), Image.LANCZOS).tobytes())
    subprocess.run(['node', '--max-old-space-size=6000', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pedra_desenho.mjs'), ENT, T, str(R), PAL], check=True); novo = {}
    for k, q in (('cor', 88), ('nrm', 86)): o = io.BytesIO(); Image.frombytes('RGB', (R, R), open(f'{T}/{k}2.raw', 'rb').read()).save(o, 'WEBP', quality=q, method=6); novo[im[k]['bufferView']] = o.getvalue()
    o = io.BytesIO(); Image.new('RGB', (8, 8), (255, 222, 0)).save(o, 'WEBP', lossless=True); novo[im['rm']['bufferView']] = o.getvalue()
corpo = b''
for i, v in enumerate(j['bufferViews']): d = novo.get(i, vista(i)); v['byteOffset'] = len(corpo); v['byteLength'] = len(d); corpo += d + b'\0' * (-len(d) % 4)
j['buffers'][0]['byteLength'] = len(corpo); J = json.dumps(j, separators=(',', ':')).encode(); J += b' ' * (-len(J) % 4)
open(SAI, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(J) + len(corpo)) + struct.pack('<I4s', len(J), b'JSON') + J + struct.pack('<I4s', len(corpo), b'BIN\0') + corpo); print(SAI, round(os.path.getsize(SAI) / 1e6, 2), 'MB')
