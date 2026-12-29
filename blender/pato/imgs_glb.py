import sys, json, struct, io
from PIL import Image; Image.MAX_IMAGE_PIXELS=200_000_000
arq,out=sys.argv[1:3]; f=open(arq,'rb'); f.read(12); n,_=struct.unpack('<II',f.read(8)); j=json.loads(f.read(n)); f.read(8); base=f.tell()
for i,im in enumerate(j['images']):
    b=j['bufferViews'][im['bufferView']]; f.seek(base+b.get('byteOffset',0)); d=f.read(b['byteLength']); I=Image.open(io.BytesIO(d)).convert('RGB'); print('imagem',i,im.get('name'),I.size,len(d)); open(f'{out}/img{i}.rgb','wb').write(I.tobytes()); open(f'{out}/img{i}.txt','w').write('%d %d'%I.size)
