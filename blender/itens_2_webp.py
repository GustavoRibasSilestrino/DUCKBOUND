# grava as tres texturas em WebP. uso: python itens_2_webp.py PASTA_TEMP NOME RES_DA_FONTE [RES_FINAL]
import sys
from PIL import Image
T, N, R = sys.argv[1], sys.argv[2], int(sys.argv[3]); F = int(sys.argv[4]) if len(sys.argv) > 4 else R
for a, b, q, r in (('cor', 'cor', 88, F), ('rm', 'rm', 80, F // 2), ('nrm2', 'nrm', 90, F)): Image.frombytes('RGB', (R, R), open(f'{T}/{N}_{a}.raw', 'rb').read()).resize((r, r), Image.LANCZOS).save(f'{T}/{N}_{b}.webp', quality=q, method=5)
