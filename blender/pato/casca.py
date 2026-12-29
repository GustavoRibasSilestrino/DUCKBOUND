# superficie de fora de uma peca: malha -> campo de distancia -> malha limpa, so o maior pedaco
import openvdb as vdb, numpy as np, sys, time
from encaixe import *
def casca(v,q,p):
    q=np.asarray(q); g=vdb.FloatGrid.createLevelSetFromPolygons(np.asarray(v,np.float32),triangles=q[:,:3].astype(np.uint32),transform=vdb.createLinearTransform(voxelSize=p),halfWidth=3.); V,Q=g.convertToQuads(0.); par=np.arange(len(V)); E=np.concatenate([Q[:,[0,1]],Q[:,[1,2]],Q[:,[2,3]]])
    while True:
        m=np.minimum(par[E[:,0]],par[E[:,1]]); r=par.copy(); np.minimum.at(r,par[E[:,0]],m); np.minimum.at(r,par[E[:,1]],m); r=r[r]; r=r[r]
        if (r==par).all(): break
        par=r
    u,inv,n=np.unique(par,return_inverse=True,return_counts=True); print('   pedacos',np.sort(n)[::-1][:8]); k=inv==n.argmax(); ix=np.cumsum(k)-1; return V[k],ix[Q[k[Q[:,0]]]][:,::-1]
def ordem(v,q):  # face para fora
    a=v[q[:,0]]; vol=np.einsum('ij,ij->i',np.cross(v[q[:,1]]-a,v[q[:,2]]-a),a).sum()+np.einsum('ij,ij->i',np.cross(v[q[:,2]]-a,v[q[:,3]]-a),a).sum(); return q if vol>0 else q[:,::-1]
if __name__=='__main__':
    t0=time.time()
    for nome in sys.argv[1:]:
        if nome in('roupa','chapeu'): d=np.load('roupa/leve.npz'); v,q=d['v'],d['q']; k=(v[q[:,0],2]<.62)==(nome=='roupa'); v,q,p=(roupa(v) if nome=='roupa' else chapeu(v)),q[k],.0013
        if nome=='bico': d=np.load('pb/bico_leve.npz'); v,q,p=bico(d['v']),d['q'],.0013
        if nome=='mao': d=np.load('pb/mao_leve.npz'); v,q,p=braco(d['v']),d['q'],.0011
        if nome=='perna': d=np.load('normal/leve.npz'); v,q,p=perna(d['v']),d['q'],.0015
        if nome=='esticada': d=np.load('perna/leve.npz'); v,q,p=perna(d['v'],s=SPA,centro=(0,.06)),d['q'],.0015
        v,q=casca(v,q,p); q=ordem(v,q); np.savez(f's_{nome}.npz',v=v,q=q); print(nome,len(v),v.min(0).round(3),v.max(0).round(3),round(time.time()-t0,1),flush=True)
