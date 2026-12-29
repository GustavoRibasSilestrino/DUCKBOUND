# Grava o ladrilho da parede para o jogo. uso: python blender/parede_2_webp.py PASTA_TEMP [LADO]
# sai: public/texturas/parede_cor.webp (cor) e parede_nrm.webp (r e g = normal, b = oclusao)
import sys, os; from PIL import Image
T, L = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 2048; os.makedirs('public/texturas', exist_ok=True); le = lambda n: Image.frombytes('RGBA', (L, L), open(f'{T}/tijolo_{n}.raw', 'rb').read()).split()
c, n = le('cor'), le('nrm')
for nome, im, q in (('cor', Image.merge('RGB', c[:3]), 86), ('nrm', Image.merge('RGB', (n[0], n[1], n[3])), 90)): s = f'public/texturas/parede_{nome}.webp'; im.save(s, 'WEBP', quality=q, method=6); print(s, round(os.path.getsize(s) / 1e6, 2), 'MB')
