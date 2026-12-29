# ferramentas de campo de distancia (numpy + OpenVDB)
import openvdb as vdb, numpy as np
P=.0015
sm=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
smin=lambda a,b,k:np.minimum(a,b)-np.maximum(k-np.abs(a-b),0)**2/(4*k)
smax=lambda a,b,k:-smin(-a,-b,k)
def bloco(g,lo,hi,p):
    i0=np.floor(np.array(lo)/p).astype(int); n=np.ceil(np.array(hi)/p).astype(int)-i0+1; a=np.zeros(tuple(n),np.float32); g.copyToArray(a,ijk=tuple(int(k) for k in i0)); return a,i0*p
def amostra(a,o,p,q):
    """trilinear; q = (...,3)"""
    u=(q-o)/p; i=np.floor(u).astype(np.int32); n=np.array(a.shape); i=np.clip(i,0,n-2); f=np.clip(u-i,0,1).astype(np.float32); r=0
    for x in (0,1):
        for y in (0,1):
            for z in (0,1): r=r+a[i[...,0]+x,i[...,1]+y,i[...,2]+z]*(f[...,0] if x else 1-f[...,0])*(f[...,1] if y else 1-f[...,1])*(f[...,2] if z else 1-f[...,2])
    return r
class Fonte:
    """distancia ate o pato original: fina perto da superficie, grossa longe dela"""
    def __init__(s,lo,hi,arq='base.vdb'):
        g,_=vdb.readAll(arq); m=.01; s.f,s.of=bloco(g[0],np.array(lo)-m,np.array(hi)+m,P); s.g,s.og=bloco(g[1],np.array(lo)-m,np.array(hi)+m,.003)
    def __call__(s,q):
        a=amostra(s.f,s.of,P,q); b=amostra(s.g,s.og,.003,q); w=np.clip((np.abs(a)-.003)/.0022,0,1); return a*(1-w)+b*w
def grade(lo,hi):
    i0=np.floor(np.array(lo)/P).astype(int); i1=np.ceil(np.array(hi)/P).astype(int); ax=[np.arange(i0[k],i1[k]+1)*P for k in range(3)]; return np.stack(np.meshgrid(*ax,indexing='ij'),-1).astype(np.float32),i0
class Cores:
    """cor do vertice original mais perto, por celulas"""
    def __init__(s,lo,hi,p=.003,enche=6):
        v=np.load('hi_v.npy',mmap_mode='r'); c=np.load('hi_c.npy',mmap_mode='r'); lo=np.array(lo)-.02; hi=np.array(hi)+.02; m=((v>lo)&(v<hi)).all(1); v,c=v[m],c[m]/255.; s.lo,s.p=lo,p; n=np.ceil((hi-lo)/p).astype(int)+1; i=np.round((v-lo)/p).astype(int); k=i[:,0]*n[1]*n[2]+i[:,1]*n[2]+i[:,2]; N=int(n.prod()); w=np.bincount(k,minlength=N).astype(np.float32); s.a=np.stack([np.bincount(k,c[:,j],N) for j in range(3)],-1).astype(np.float32).reshape(*n,3); s.w=w.reshape(*n)
        for _ in range(enche):
            a=np.zeros_like(s.a); w=np.zeros_like(s.w)
            for ax in range(3):
                for d in (1,-1): a+=np.roll(s.a,d,ax); w+=np.roll(s.w,d,ax)
            v_=s.w==0; s.a[v_]=a[v_]; s.w[v_]=w[v_]
        s.a/=np.maximum(s.w,1e-6)[...,None]
    def __call__(s,q): i=np.clip(np.round((q-s.lo)/s.p).astype(int),0,np.array(s.w.shape)-1); return s.a[i[...,0],i[...,1],i[...,2]]
def malha(campo,i0,iso=0.):
    g=vdb.FloatGrid(); g.background=float(.006); g.transform=vdb.createLinearTransform(voxelSize=P); a=np.clip(campo,-.006,.006).astype(np.float32); g.copyFromArray(a,ijk=tuple(int(k) for k in i0),tolerance=0.); g.gridClass=vdb.GridClass.LEVEL_SET; return g.convertToQuads(iso)
def esparso(fn,lo,hi,passo=5,folga=.011):
    """avalia o campo fino so perto da superficie (achada numa grade grossa)"""
    i0=np.floor(np.array(lo)/P).astype(int); n=(np.ceil(np.array(hi)/P).astype(int)-i0)//passo*passo+1; ax=[(i0[k]+np.arange(0,n[k],passo))*P for k in range(3)]; G=np.stack(np.meshgrid(*ax,indexing='ij'),-1).astype(np.float32); g=fn(G).astype(np.float32); out=np.empty(tuple(n),np.float32)
    ax=[(i0[k]+np.arange(n[k]))*P for k in range(3)]
    def fatia(a):
        q=np.stack(np.meshgrid(ax[0][a:a+16],ax[1],ax[2],indexing='ij'),-1).astype(np.float32); r=amostra(g,i0*P,passo*P,q); m=np.abs(r)<folga
        if m.any(): r[m]=fn(q[m])
        out[a:a+16]=r
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(6) as ex: list(ex.map(fatia,range(0,n[0],16)))
    return out,i0
