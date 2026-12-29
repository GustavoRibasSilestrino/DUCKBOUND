# pele do pato: cabeca sem o bico antigo, pescoco, barriga e rabo. O que ja aparecia na escultura original fica igual; o que estava coberto e completado por superficies suaves
import numpy as np, time
from campo import *
t0=time.time(); LO,HI=(-.15,-.155,.19),(.15,.245,.955)
v=np.load('hi_v.npy'); c=np.load('hi_c.npy')/255.; lab=np.load('hi_braco.npy'); r,g,b=c.T; x,y,z=v.T; mx=c.max(1); sat=(mx-c.min(1))/np.maximum(mx,1e-3)
verde=(g>r*1.25)&(g>b*1.15); amar=(r>.45)&(g>.28)&(b<.45)&(sat>.45)&(r>g*1.02); azul=(b>r*1.3)&(b>g*1.05)&(sat>.45)&(mx>.28); verm=(r>.4)&(g<.35)&(b<.35)&(r>g*1.6)
rosto=(y<-.02)&(abs(x)<.09)&(z>.745)&(z<.86)&~amar&~azul&~verm
cab=(z>.585)&(z<.87)&(verde|rosto); bar=(z>.19)&(z<.40)&(sat<.25)&(mx>.6)&(lab==0); manter=cab|bar; print('mantidos',cab.sum(),bar.sum(),round(time.time()-t0,1)); np.save('manter.npy',manter)
def rbf(P0,val,liso=1e-4):  # placa fina: r em 3D
    A=np.linalg.norm(P0[:,None]-P0[None],axis=2); n=len(P0); M=np.zeros((n+4,n+4)); M[:n,:n]=-A+liso*n*np.eye(n)*0-liso*np.eye(n)*-1; M[:n,n]=1; M[:n,n+1:]=P0; M[n]=np.concatenate([np.ones(n),np.zeros(4)]); M[n+1:,:n]=P0.T; s=np.linalg.solve(M,np.concatenate([val,np.zeros(4)]))
    def f(Q):
        sh=Q.shape[:-1]; Q=Q.reshape(-1,3).astype(np.float32); o=np.empty(len(Q),np.float32); p=P0.astype(np.float32); w=s[:n].astype(np.float32)
        for i in range(0,len(Q),20000): q=Q[i:i+20000]; o[i:i+20000]=-np.sqrt(np.maximum(((q**2).sum(1)[:,None]+(p**2).sum(1)[None]-2*q@p.T),0))@w+s[n]+q@s[n+1:].astype(np.float32)
        return o.reshape(sh)
    return f
def celulas(P0,val,p):  # media por celula, para poucos pontos bem espalhados
    k=np.round(P0/p).astype(int); _,i,n=np.unique(k,axis=0,return_inverse=True,return_counts=True); i=i.ravel(); m=n>12; q=np.stack([np.bincount(i,P0[:,j])/n for j in range(3)],1); w=np.bincount(i,val)/n; return q[m],w[m]
# cabeca e pescoco: raio em volta de um eixo
EX=0.; eixo=lambda z:np.interp(z,[.55,.62,.70,.78,.95],[-.002,-.003,.006,.014,.010]); KZ=11.; x=x-.002; v=v.copy(); v[:,0]=x; ax_=np.abs(x); frente=(z>.786)&(z<.858)&(y<.03)&verde; perto_olho=(np.hypot((ax_-.043)/1.25,z-.812)<.0215)&(y<-.03); sobr=(z>.806)&(z<.826)&(y<-.05); m=(cab&verde&(z<.85)&((y>.012)|(z<.688)))|(frente&~perto_olho&~sobr); dx,dy=x[m]-EX,y[m]-eixo(z[m]); R=np.hypot(dx,dy); bom=(R>.05)&(R<.115); q,w=celulas(np.stack([dx/R,dy/R,(z[m]-.7)*KZ],1)[bom],R[bom],.30); print('cabeca pontos',len(q),w.min().round(4),w.max().round(4))
th=np.linspace(0,2*np.pi,16,endpoint=False); extra=[(np.cos(a),np.sin(a),(zz-.7)*KZ,rr) for a in th for zz,rr in ((.905,.080),(.935,.066),(.56,.064),(.53,.066))]; extra=np.array(extra); fA=rbf(np.concatenate([q,extra[:,:3]]),np.concatenate([w,extra[:,3]]),1e-3)
TH=np.linspace(-np.pi,np.pi,181); ZZ=np.arange(.50,.96,.004); T_,Z_=np.meshgrid(TH,ZZ,indexing='ij'); tabA=fA(np.stack([np.cos(T_),np.sin(T_),(Z_-.7)*KZ],-1)); tabA=np.clip((tabA+tabA[(90-np.arange(181))%180])/2,.03,.1)  # simetrica em x
def bil(t,u,w): i=np.clip(np.floor(u).astype(int),0,t.shape[0]-2); j=np.clip(np.floor(w).astype(int),0,t.shape[1]-2); a,b_=np.clip(u-i,0,1),np.clip(w-j,0,1); return (t[i,j]*(1-a)+t[i+1,j]*a)*(1-b_)+(t[i,j+1]*(1-a)+t[i+1,j+1]*a)*b_
def FA(p):
    dx,dy=p[...,0]-EX,p[...,1]-eixo(p[...,2]); R=np.hypot(dx,dy); r_=bil(tabA,(np.arctan2(dy,dx)+np.pi)/(2*np.pi)*180,(p[...,2]-.50)/.004); topo=np.sqrt(np.clip(1-np.clip((p[...,2]-.86)/.082,0,1)**2,0,1)); d=(R-r_*np.where(p[...,2]>.86,topo,1))*.95; return np.maximum(np.maximum(d,p[...,2]-.944),.46-p[...,2])
# barriga: um ovo liso, largo embaixo e justo no cinto; o rabo vem da escultura original
elip2=lambda p,c_,r_:(lambda q,g:q*(q-1)/np.maximum(g,1e-6))(np.linalg.norm((p-np.array(c_))/np.array(r_),axis=-1),np.linalg.norm((p-np.array(c_))/np.array(r_)**2,axis=-1))
def FB(p):
    y0=p[...,1]; q=np.stack([p[...,0],np.where(y0<0,y0*1.0,y0),p[...,2]],-1); return smin(elip2(q,(0,.002,.312),(.126,.115,.116)),elip2(q,(0,.045,.305),(.110,.117,.108)),.03)
elip=lambda p,c_,r_:(np.linalg.norm((p-np.array(c_))/np.array(r_),axis=-1)-1)*min(r_)
def F(p): return smin(smin(FB(p),elip2(p,(0,-.014,.47),(.098,.072,.12)),.02),FA(p),.012)
# quanto da escultura original vale em cada lugar
pc=.004; lo=np.array(LO)-.02; n=np.ceil((np.array(HI)+.02-lo)/pc).astype(int)+1; m=((v>lo)&(v<np.array(HI)+.02)).all(1); i=np.round((v[m]-lo)/pc).astype(int); k=i[:,0]*n[1]*n[2]+i[:,1]*n[2]+i[:,2]; N=int(n.prod()); tot=np.bincount(k,minlength=N).reshape(n); K=np.bincount(k,manter[m].astype(float),N).reshape(n); W=(tot>0).astype(np.float32); K=(K/np.maximum(tot,1)>.985).astype(np.float32)
for a in range(3):  # tira uma folga na borda (as dobras com roupa e bico)
    K0=np.where(W>0,K,1); K=np.where(W>0,np.minimum(K0,np.minimum(np.roll(K0,1,a),np.roll(K0,-1,a))),K)
for _ in range(9):
    a_,w_=K*W,W.copy()
    for a in range(3):
        for s in (1,-1): a_=a_+np.roll(K*W,s,a); w_=w_+np.roll(W,s,a)
    novo=(W==0)&(w_>0); K[novo]=(a_/np.maximum(w_,1e-6))[novo]; W[novo]=1
for _ in range(3): K=sum(np.roll(K,s,a) for a in range(3) for s in (1,-1))/6*.6+K*.4
def pesoO(p): return sm(.30,.85,amostra(K.astype(np.float32),lo,pc,p))
O=Fonte(LO,HI)
# rosto: olho = esfera encaixada numa abertura da pele; sobrancelha grossa e franzida por cima
OC,OR=np.array([.0330,-.0450,.8118]),.0408; AB=np.array([.0452,.8092]); AR=np.array([.0222,.0178])
def abertura(p): q=np.stack([(np.abs(p[...,0])-AB[0])/AR[0],(p[...,2]-AB[1])/AR[1]],-1); r=np.linalg.norm(q,axis=-1); g=np.linalg.norm(q/AR,axis=-1); return r*(r-1)/np.maximum(g,1e-6)
def globo(p): return np.linalg.norm(np.stack([np.abs(p[...,0]),p[...,1],p[...,2]],-1)-OC,axis=-1)-OR
def cone(p,a,b_,ra,rb): d=b_-a; t=np.clip(((p-a)@d)/(d@d),0,1); return np.linalg.norm(p-a-t[...,None]*d,axis=-1)-(ra+(rb-ra)*t)
def sobrancelha(p):
    q=np.stack([np.abs(p[...,0]),p[...,1],p[...,2]],-1).astype(np.float32); A0,A1,A2=np.array([.0125,-.0835,.8190]),np.array([.0440,-.0800,.8300]),np.array([.0655,-.0560,.8345]); return smin(cone(q,A0,A1,.0095,.0108),cone(q,A1,A2,.0108,.0035),.004)
def rosto(p,f):
    ab=np.maximum(abertura(p),p[...,1]+.035); f=smax(f,-ab,.0045); f=smin(f,sobrancelha(p),.013); g=smax(globo(p),abertura(p)-.0012,.001); f=smin(f,g,.0006); return smax(f,-np.maximum((p[...,1]+.034+.75*np.maximum(.735-p[...,2],0))/1.12,p[...,2]-.768),.012)  # e a cabeca nao invade a boca
def pele(p):
    f=F(p); perto=(p[...,2]>.60)&(p[...,2]<.87)&(p[...,1]<.0)
    if perto.any(): f=np.where(perto,rosto(p,f),f)
    baixo=p[...,2]<.45
    if not baixo.any(): return f
    o=O(p); rabo=smax(smax(o,.105-p[...,1],.024),p[...,2]-.338-.60*(p[...,1]-.10),.014); return np.where(baixo,smin(f,rabo,.034),f)
if __name__=='__main__':
    print('pronto',round(time.time()-t0,1)); f,i0=esparso(pele,LO,HI,passo=5,folga=.012); print('campo',round(time.time()-t0,1)); vq,q=malha(f,i0); br=np.array([.93,.878,.882]); vd=np.array([.02,.663,.102]); co=np.where((vq[:,2]>.50)[:,None],vd,br); ol=(abertura(vq)<0)&(globo(vq)<.0008)&(vq[:,1]<-.03)&(vq[:,2]>.77); co[ol]=.95; pu=ol&(np.hypot(np.abs(vq[:,0])-.0405,vq[:,2]-.8105)<.0128); co[pu]=.02; np.savez('pele.npz',v=vq,q=q[:,::-1],c=co); print('ok',len(vq),vq.min(0).round(3),vq.max(0).round(3),round(time.time()-t0,1))
