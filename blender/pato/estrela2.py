# estrela do xerife como peca propria (contorno medido na escultura) e camisa continua por baixo
import numpy as np, os
from encaixe import roupa
CE=np.array([.07804267,-.10023409,.45789036]); EA=np.array([.93953753,.34244596,0.]); EB=np.array([-.05251731,.14408691,.98817048]); EN=np.array([.33839499,-.92842325,.1533594]); RB=.0068
loc=lambda p:np.stack([(p-CE)@EA,(p-CE)@EB,(p-CE)@EN],-1)
mundo=lambda q:CE+q[...,:1]*EA+q[...,1:2]*EB+q[...,2:3]*EN
_m=np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)),'estrela_med.npz')); POL=np.empty((10,2)); POL[::2]=_m['pt']; POL[1::2]=_m['de']
def contorno(a,b):
    p=np.stack([a,b],-1); d2=np.full(a.shape,9.); s=np.zeros(a.shape,bool); j=9
    for i in range(10):
        A,B=POL[i],POL[j]; e=B-A; w=p-A; t=np.clip((w@e)/(e@e),0,1); d2=np.minimum(d2,((w-t[...,None]*e)**2).sum(-1)); c1=p[...,1]>=A[1]; c2=p[...,1]<B[1]; c3=e[0]*w[...,1]>e[1]*w[...,0]; s^=(c1&c2&c3)|(~c1&~c2&~c3); j=i
    r=np.sqrt(d2)*np.where(s,-1,1)
    for i in range(0,10,2): r=np.minimum(r,np.hypot(a-POL[i,0],b-POL[i,1])-RB)
    return r
def da_estrela(q,c):  # pontos da escultura que sao da estrela antiga (q em eixos locais)
    r=contorno(q[...,0],q[...,1]); prata=(c.min(-1)>.30)&(c[...,2]<c[...,0]*1.75); return ((r<.0022)&(q[...,2]>-.0088)&(prata|(q[...,2]>-.004)))|((r<.0060)&prata&(q[...,2]>-.024))
G,PX=150,.0008; X=lambda a,b:np.stack([np.ones_like(a),a,b,a*a,a*b,b*b],-1)
def altura():  # altura da camisa atras da estrela; os buracos sao cobertos por uma pele esticada
    d=np.load('estrela_o.npz'); v,t,c=roupa(d['v']),d['q'],d['c']; q=loc(v); fora=da_estrela(q,c); a=v[t[:,0]]; n=np.cross(v[t[:,1]]-a,v[t[:,2]]-a)@EN; tt=t[(~fora[t].any(1))&(n>0)]; m=np.unique(tt); m=m[(np.abs(q[m,0])<.06)&(np.abs(q[m,1])<.06)]; azul=(c[m,2]>c[m,0]*1.3)|((c[m,0]>c[m,2]*1.5)&(q[m,1]<.02)); m=m[azul]; w=np.ones(len(m),bool); k=np.abs(q[m,1])<.034
    for _ in range(6): co=np.linalg.lstsq(X(q[m[w&k],0],q[m[w&k],1]),q[m[w&k],2],rcond=None)[0]; re=q[m,2]-X(q[m,0],q[m,1])@co; w=np.abs(re)<max(2.2*np.median(np.abs(re[w])),.0015)
    H=np.full((G,G),-9.); m2=m[np.abs(re)<.0045]; i=np.clip((q[m2,0]/PX+G/2).astype(int),0,G-1); j=np.clip((q[m2,1]/PX+G/2).astype(int),0,G-1); np.maximum.at(H,(i,j),q[m2,2]); tem=H>-8; ga=(np.arange(G)+.5-G/2)*PX; A,B=np.meshgrid(ga,ga,indexing='ij'); Q=X(A,B)@co; D=np.where(tem,H-Q,0.); livre=~tem
    for _ in range(1500): L=(np.roll(D,1,0)+np.roll(D,-1,0)+np.roll(D,1,1)+np.roll(D,-1,1))/4; D=np.where(livre,L,D)
    print('camisa',co.round(3).tolist(),'preenchido',round(float(livre.mean()),3)); return co,D
def amostra(D,a,b): u=np.clip(a/PX+G/2-.5,0,G-1.001); w=np.clip(b/PX+G/2-.5,0,G-1.001); i,j=u.astype(int),w.astype(int); f,g=u-i,w-j; return (D[i,j]*(1-f)+D[i+1,j]*f)*(1-g)+(D[i,j+1]*(1-f)+D[i+1,j+1]*f)*g
def dentro_poligono(d):  # contorno recuado
    P=POL; n=len(P); s=np.sign(np.sum(P[:,0]*np.roll(P[:,1],-1)-np.roll(P[:,0],-1)*P[:,1])); r=[]
    for i in range(n):
        e1=P[i]-P[i-1]; e2=P[(i+1)%n]-P[i]; e1/=np.linalg.norm(e1); e2/=np.linalg.norm(e2); n1=np.array([-e1[1],e1[0]])*s; n2=np.array([-e2[1],e2[0]])*s; b=n1+n2; b/=b@b/2; r.append(P[i]+b*d)
    return np.array(r)
def malha(co,D,K=7):
    rec=[(0,-.0050),(0,.0050),(.00035,.0062),(.0010,.0068),(.0022,.0068),(.0028,.0060),(.0034,.0058),(.0046,.0063)]; V=[]; T=[]; S=[]; N=10*K
    def anel(P,w): e=np.concatenate([P[i]+(P[(i+1)%10]-P[i])*(np.arange(K)[:,None]/K) for i in range(10)]); return np.concatenate([e,np.full((N,1),w)],1)
    an=[anel(dentro_poligono(d),w) for d,w in rec]; c0=dentro_poligono(rec[-1][0]).mean(0)
    for k,s in enumerate((.78,.55,.32)): p=an[7].copy(); p[:,:2]=c0+(p[:,:2]-c0)*s; p[:,2]=.0063+.0012*(1-s**2); an.append(p)
    V=np.concatenate(an+[np.array([[c0[0],c0[1],.0076]])]); s=np.sign(np.sum(POL[:,0]*np.roll(POL[:,1],-1)-np.roll(POL[:,0],-1)*POL[:,1]))
    for r in range(len(an)-1):
        for i in range(N): a,b,c,d=r*N+i,r*N+(i+1)%N,(r+1)*N+(i+1)%N,(r+1)*N+i; T+=[(a,b,c),(a,c,d)]
    r=len(an)-1; T+=[(r*N+i,r*N+(i+1)%N,len(V)-1) for i in range(N)]; T=np.array(T); T=T if s>0 else T[:,::-1]; S=[0]*len(T); V=[V]; T=[T]; n=len(V[0]); m,h=20,12
    for i in range(0,10,2):
        an=[(0,0,1.)]+[(np.sin(np.pi*j/h)*np.cos(2*np.pi*k/m),np.sin(np.pi*j/h)*np.sin(2*np.pi*k/m),np.cos(np.pi*j/h)) for j in range(1,h) for k in range(m)]+[(0,0,-1.)]; p=np.array(an)*RB+np.array([POL[i,0],POL[i,1],.0026]); f=[]; ix=lambda j,k:1+(j-1)*m+k%m
        for k in range(m): f+=[(0,ix(1,k),ix(1,k+1)),(len(p)-1,ix(h-1,k+1),ix(h-1,k))]
        for j in range(1,h-1):
            for k in range(m): f+=[(ix(j,k),ix(j+1,k),ix(j+1,k+1)),(ix(j,k),ix(j+1,k+1),ix(j,k+1))]
        f=np.array(f); z=p[f].mean(1)[:,2]; S+=[1 if q>.0026 else 2 for q in z]; V.append(p); T.append(f+n); n+=len(p)
    V=np.concatenate(V); T=np.concatenate(T); V[:,2]+=X(V[:,0],V[:,1])@co; return mundo(V),T,np.array(S)
def so_camisa(v,c): return ~da_estrela(loc(v),c)
if __name__=='__main__':
    co,D=altura(); ga=(np.arange(G)+.5-G/2)*PX; A,B=np.meshgrid(ga,ga,indexing='ij'); k=contorno(A,B)<.003; print('camisa sobre a base da estrela',D[k].min().round(4),D[k].max().round(4)); v,t,s=malha(co,D); a=v[t[:,0]]; nn=np.cross(v[t[:,1]]-a,v[t[:,2]]-a)@EN; print('estrela',len(v),len(t),'frente',(nn[s==0]>0).mean().round(3)); np.savez('l_estrela.npz',v=v.astype(np.float32),t=t,s=s); np.savez('ver_e.npz',v=v,q=t,c=np.tile([.72,.77,.84],(len(v),1)))
    d=np.load('s_roupa.npz'); v,q=d['v'].astype(np.float64),d['q']; l=loc(v); r=contorno(l[:,0],l[:,1]); h=X(l[:,0],l[:,1])@co+amostra(D,l[:,0],l[:,1]); # cada ponto pergunta a escultura original se ali era estrela ou roupa
    o=np.load('estrela_o.npz'); ql=loc(roupa(o['v'])); fe=da_estrela(ql,o['c']); N_=150; pas=.0010; cel=lambda q:tuple(np.clip((q/pas+N_/2).astype(int),0,N_-1).T); d_=(np.abs(ql)<.074).all(1); ce_,cr_=np.zeros((N_,)*3,np.float32),np.zeros((N_,)*3,np.float32); np.add.at(ce_,cel(ql[d_&fe]),1); np.add.at(cr_,cel(ql[d_&~fe]),1)
    for ax in (0,1,2): ce_=ce_+.6*(np.roll(ce_,1,ax)+np.roll(ce_,-1,ax)); cr_=cr_+.6*(np.roll(cr_,1,ax)+np.roll(cr_,-1,ax))
    perto=(np.abs(l)<.070).all(1); era=np.zeros(len(l),bool); i_=cel(l[perto]); era[perto]=ce_[i_]>cr_[i_]*.8; col=(l[:,0]>.004)&(l[:,1]>.034); m=(era&(ce_[cel(np.clip(l,-.07,.07))]>0)&(r<.010))|((r<.0045)&(l[:,2]>h-.004)&(np.abs(l[:,2])<.04)&~col&(np.hypot(l[:,0],l[:,1])<.065)); w=np.ones(len(l)); l[m,2]+=(h[m]-l[m,2])*w[m]; v[m]=mundo(l[m]); print('pontos assentados',int(m.sum()))
    import casca as K; v,q=K.casca(v,q,.0013); q=K.ordem(v,q); np.savez('s_roupa_lisa.npz',v=v,q=q); print('camisa lisa',len(v))
