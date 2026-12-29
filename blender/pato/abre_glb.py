# le o GLB direto (sem importar no Blender): solda, separa pecas soltas e guarda cor por vertice
import sys, json, struct, io, numpy as np, time
arq,out=sys.argv[1:3]; t0=time.time(); f=open(arq,'rb'); f.read(12); n,_=struct.unpack('<II',f.read(8)); j=json.loads(f.read(n)); n2,_=struct.unpack('<II',f.read(8)); base=f.tell()
print({k:len(v) for k,v in j.items() if isinstance(v,list)}); print('nos',[(q.get('name'),q.get('mesh'),{k:q[k] for k in ('rotation','scale','translation','matrix') if k in q}) for q in j['nodes']])
def acc(i):
    a=j['accessors'][i]; b=j['bufferViews'][a['bufferView']]; tp={5126:np.float32,5125:np.uint32,5123:np.uint16,5121:np.uint8}[a['componentType']]; c={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]; f.seek(base+b.get('byteOffset',0)+a.get('byteOffset',0)); r=np.frombuffer(f.read(a['count']*c*np.dtype(tp).itemsize),tp); return r.reshape(-1,c) if c>1 else r
for m in j['meshes']:
    for p in m['primitives']: print(m.get('name'),p['attributes'],{k:j['accessors'][v]['count'] for k,v in p['attributes'].items()},j['accessors'][p['indices']]['count']//3)
p=j['meshes'][0]['primitives'][0]; v=acc(p['attributes']['POSITION']); uv=acc(p['attributes']['TEXCOORD_0']); t=acc(p['indices']).reshape(-1,3).astype(np.int64)
print(json.dumps(j['materials'])[:500])
ci=j['textures'][j['materials'][p.get('material',0)]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']; w_,h_=map(int,open(f'{out}/img{ci}.txt').read().split()); I=np.fromfile(f'{out}/img{ci}.rgb',np.uint8).reshape(h_,w_,3); h,w=I.shape[:2]; c=I[np.clip((uv[:,1]%1*(h-1)).astype(int),0,h-1),np.clip((uv[:,0]%1*(w-1)).astype(int),0,w-1)]
V=np.stack([v[:,0],-v[:,2],v[:,1]],1)  # eixos do Blender: frente -Y, cima Z
k=np.round(V*2e5).astype(np.int64)+2**20; k=(k[:,0]<<42)|(k[:,1]<<21)|k[:,2]; _,ini,inv=np.unique(k,return_index=True,return_inverse=True); V,c=V[ini],c[ini]; t=inv[t]; t=t[(t[:,0]!=t[:,1])&(t[:,1]!=t[:,2])&(t[:,0]!=t[:,2])]; print('soldado',len(V),len(t),V.min(0),V.max(0),round(time.time()-t0,1))
q=np.arange(len(V))
while True:
    m=np.minimum(np.minimum(q[t[:,0]],q[t[:,1]]),q[t[:,2]]); r=q.copy()
    for i in range(3): np.minimum.at(r,t[:,i],m)
    r=r[r]; r=r[r]
    if (r==q).all(): break
    q=r
u,lab,ct=np.unique(q,return_inverse=True,return_counts=True)
for i in np.argsort(-ct)[:20]: m=lab==i; print('peca',i,ct[i],V[m].min(0).round(3),V[m].max(0).round(3),'cor',np.median(c[m],0))
np.savez(f'{out}/bruto.npz',v=V.astype(np.float32),t=t.astype(np.int32),c=c,lab=lab.astype(np.int32)); print('ok',round(time.time()-t0,1))
