# grava as tres texturas em WebP. uso: python itens_2_webp.py PASTA_TEMP NOME RES
import sys
from PIL import Image
T, N, R = sys.argv[1], sys.argv[2], int(sys.argv[3])
for a, b, q, r in (('cor', 'cor', 88, R), ('rm', 'rm', 80, R // 2), ('nrm2', 'nrm', 90, R)): Image.frombytes('RGB', (R, R), open(f'{T}/{N}_{a}.raw', 'rb').read()).resize((r, r), Image.LANCZOS).save(f'{T}/{N}_{b}.webp', quality=q, method=5)
