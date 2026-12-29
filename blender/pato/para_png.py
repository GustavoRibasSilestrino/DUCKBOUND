from PIL import Image; Image.MAX_IMAGE_PIXELS=None
import sys
for n in ('pato_cor','pato_normal','pato_orm'): t=int(open(f'tex/{n}.txt').read()); im=Image.frombytes('RGB',(t,t),open(f'tex/{n}.rgb','rb').read()); im.save(f'tex/{n}.png',compress_level=1); im.resize((1024,1024),Image.LANCZOS).save(f'tex/{n}_p.png')
