# junta as transferencias numa textura unica: cor e relevo 4096, oclusao/aspereza/metal 2048
import numpy as np, time, sys, os
t0=time.time(); R=4096; NOMES=['roupa','chapeu','pele','bico','mao','perna','esticada','estrela']; sm=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
def preenche(a,m):
    """puxa-empurra: enche o vazio entre as ilhas com a cor da borda, para nenhuma emenda aparecer de longe"""
    niv=[(a*m[...,None],m)]
    while niv[-1][1].shape[0]>4: A,M=niv[-1]; niv.append(((A[::2,::2]+A[1::2,::2]+A[::2,1::2]+A[1::2,1::2]),(M[::2,::2]+M[1::2,::2]+M[::2,1::2]+M[1::2,1::2])));  A,M=niv[-1]; k=np.maximum(M,1e-6); w=np.minimum(M,1); niv[-1]=(A/k[...,None]*w[...,None],w)
    x=None
    for A,M in niv[::-1]:
        if x is None: x=A/np.maximum(M,1e-6)[...,None]; continue
        x=np.repeat(np.repeat(x,2,0),2,1); x=A+x*(1-M)[...,None]
    return x
peca=np.full((R,R),255,np.uint8); cor=np.zeros((R,R,3),np.float32); nor=np.full((R,R,3),.5,np.float32); nor[...,2]=1
for i,n in enumerate(NOMES):
    c=np.load(f'b_{n}_cor.npy',mmap_mode='r'); m=np.asarray(c[...,3])>127; peca[m]=i; cor[m]=np.asarray(c[...,:3])[m]/255.; k=np.load(f'b_{n}_normal.npy',mmap_mode='r'); nor[m]=np.asarray(k[...,:3])[m]/255.
print('juntou',round(time.time()-t0,1)); m=peca<255; print('cobertura',m.mean())
# restos claros da estrela antiga em volta da nova: viram vazio e a cor do jeans entra no lugar
import estrela2 as E2
pp=np.load('b_pos.npy')[...,:3].repeat(2,0).repeat(2,1); iy,ix=np.where((peca==0)&(np.linalg.norm(pp-E2.CE,axis=-1)<.075)); ql=E2.loc(pp[iy,ix].astype(np.float64)); cc=cor[iy,ix]; rr=E2.contorno(ql[:,0],ql[:,1]); claro=(cc[:,0]>.20)&(cc[:,1]>.30)&(cc[:,2]>.42)&(rr<.013)&(ql[:,2]>-.035); s_=np.zeros((R,R),bool); s_[iy[claro],ix[claro]]=True
for _ in range(5): s_=s_|np.roll(s_,1,0)|np.roll(s_,-1,0)|np.roll(s_,1,1)|np.roll(s_,-1,1)
s_&=peca==0; m&=~s_; print('restos',int(claro.sum())); del pp
r,g,b=cor[...,0],cor[...,1],cor[...,2]; mx=cor.max(-1); mn=cor.min(-1); sat=(mx-mn)/np.maximum(mx,1e-3)
np.save('t_peca.npy',peca); mao=peca==4; cor[mao]=np.clip(cor[mao]*np.array([1.075,1.025,1.04],np.float32),0,1)
rug=np.full((R,R),.7,np.float32); met=np.zeros((R,R),np.float32); ro=(peca==0)|(peca==1); azul=ro&(b>r*1.35)&(b>g*1.1); ama=ro&(r>.5)&(g>.36)&(b<g*.62)&(sat>.4)&(r<g*1.9); est=peca==7; ver=ro&(r>.35)&(g<r*.38)&(b<r*.38); couro=(peca==0)&(r>.12)&(r>g*1.3)&(g>b*1.05)&~ama&~ver
rug[azul]=.80; rug[ver]=.70; rug[couro]=.46; rug[ama]=.27; met[ama]=1; rug[est]=.24; met[est]=1; pe=peca==2; vd=pe&(g>r*1.2)&(g>b*1.1); rug[pe]=.62; rug[vd]=.40; rug[(peca==3)]=.34; dentro=(peca==3)&(g<r*.45); rug[dentro]=.62; rug[mao]=.60; rug[(peca==5)|(peca==6)]=.42
p2=np.load('b_pos.npy')[...,:3].repeat(2,0).repeat(2,1)
# olhos pintados por conta: cada ponto e levado para a esfera do olho; a borda sai lisa em qualquer resolucao
import pele as PL
d=np.load('b_rosto.npz'); P=d['p'].astype(np.float64); i0,j0=d['o']; sl=(slice(i0,i0+P.shape[0]),slice(j0,j0+P.shape[1])); q=np.abs(P[...,0]); perto=(np.hypot((q-.0452)/1.3,P[...,2]-.810)<.030)&d['m']; Q=P[perto]; e=np.stack([np.abs(Q[:,0]),Q[:,1],Q[:,2]],1)-PL.OC; e=PL.OC+e*(PL.OR/np.linalg.norm(e,axis=1)[:,None]); ab=np.maximum(PL.abertura(e),e[:,1]+.035); f1=PL.smin(PL.smax(PL.F(e),-ab,.0045),PL.sobrancelha(e),.013); PX_=.00022; dentro=sm(-PX_,PX_,f1); pup=1-sm(-PX_,PX_,np.hypot(e[:,0]-.0405,e[:,2]-.8105)-.0128); sombra=sm(.0050,.0,f1)*dentro
olho=np.array([.955,.955,.95])*(1-pup[:,None])+np.array([.018,.018,.022])*pup[:,None]; olho=olho*(1-.20*sombra[:,None]*(1-pup[:,None])); C=cor[sl]; vz=np.array([.02,.663,.102]); base=C[perto]; branco=(base[:,1]<base[:,0]*1.2); base=np.where(branco[:,None],vz,base); risco=np.exp(-(np.minimum(f1,0)/.0011)**2)*(1-dentro); base=base*(1-.42*risco[:,None]); C[perto]=(base*(1-dentro[:,None])+olho*dentro[:,None]).astype(np.float32); cor[sl]=C; R_=rug[sl]; R_[perto]=R_[perto]*0+(.40*(1-dentro)+.07*dentro); rug[sl]=R_; r,g,b=cor[...,0],cor[...,1],cor[...,2]; vd=pe&(g>r*1.2)&(g>b*1.1); print('olhos',int(perto.sum()),round(time.time()-t0,1))
def borra(a,k):
    for _ in range(k): a=(a*2+np.roll(a,1,0)+np.roll(a,-1,0)+np.roll(a,1,1)+np.roll(a,-1,1))/6
    return a
rug=borra(rug,2); met=borra(met,1)
# verde do pescoco com brilho azulado, e uma variacao bem leve de tom nas penas
z=p2[...,2]; on=.5+.5*np.sin(p2[...,0]*37+p2[...,2]*29+np.sin(p2[...,1]*31)*1.7); iri=(vd*sm(.52,.60,z)*.30*on)[...,None].astype(np.float32); cor=cor*(1-iri)+cor*np.array([.6,1.0,1.7],np.float32)*iri
cor=np.clip(cor,0,1); cor=preenche(cor,m.astype(np.float32)); nor=preenche(nor,m.astype(np.float32)); n=nor*2-1; n/=np.linalg.norm(n,axis=-1,keepdims=True)+1e-6; print('encheu',round(time.time()-t0,1))
ao=np.load('b_ao.npy'); ma=(ao[...,3]>.5).astype(np.float32) if ao[...,3].min()<.5 else (peca[::2,::2]<255).astype(np.float32); a=np.clip(ao[...,:1],.0,1); a=preenche(a,ma*(peca[::2,::2]<255)); half=lambda q:(q[::2,::2]+q[1::2,::2]+q[::2,1::2]+q[1::2,1::2])/4
orm=np.stack([np.clip(a[...,0],.10,1)**.85,np.clip(half(rug),.05,1),half(met)],-1)
os.makedirs('tex',exist_ok=True)
for nome,q in (('pato_cor',cor),('pato_normal',n*.5+.5),('pato_orm',orm)): q=(np.clip(q[::-1],0,1)*255+.5).astype(np.uint8); open(f'tex/{nome}.rgb','wb').write(q.tobytes()); open(f'tex/{nome}.txt','w').write('%d'%q.shape[0])
print('ok',round(time.time()-t0,1))
