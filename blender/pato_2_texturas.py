# DUCKBOUND, etapa 2: monta cor, normal e ORM (oclusao/roughness/metal) do pato a partir do bake.
# Uso: blender -b -P pato_2_texturas.py -- PASTA_TEMP SAIDA
import bpy,sys,os,time
import numpy as np
T,OUT=sys.argv[sys.argv.index('--')+1:][:2]; t0=time.time(); os.makedirs(OUT,exist_ok=True)
L=lambda n:np.load(os.path.join(T,'bake_%s.npy'%n)); cor,nor,ao,P=L('cor'),L('normal'),L('ao')[...,0],L('pos'); R=cor.shape[0]
print('faixa cor',cor.min(),cor.max(),'media',cor.mean((0,1)))
tm=np.clip(L('tmask')[...,:1],0,1); k=tm.copy()
for _ in range(3): k=np.maximum(k,np.maximum(np.maximum(np.roll(k,1,0),np.roll(k,-1,0)),np.maximum(np.roll(k,1,1),np.roll(k,-1,1)))*.999)
ta=L('tampa'); cor=np.where(tm>.5,ta/np.maximum(tm,1e-3),cor); nor=np.where(tm>.5,np.array([.5,.5,1.]),nor); ao=np.where(tm[...,0]>.5,.8,np.maximum(ao,.12))
c=np.clip(cor,0,1);  # o bake em 8 bits ja vem em sRGB
r,g,b=c[...,0],c[...,1],c[...,2]; x,y,z=P[...,0],P[...,1],P[...,2]
mx,mn=c.max(-1),c.min(-1); sat=(mx-mn)/np.maximum(mx,1e-3)
sm=lambda a,b_,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b_-a),0,1))
def ruido(p,f,s=0):
    q=p*f+s; i=np.floor(q).astype(np.int64); u=q-i; u=u*u*(3-2*u); out=np.zeros(p.shape[:2],np.float32)
    for dx in (0,1):
        for dy in (0,1):
            for dz in (0,1):
                h=((i[...,0]+dx)*73856093^(i[...,1]+dy)*19349663^(i[...,2]+dz)*83492791)&0xffff
                h=((h*48271)%65521)/65521
                out+=(h*(u[...,0] if dx else 1-u[...,0])*(u[...,1] if dy else 1-u[...,1])*(u[...,2] if dz else 1-u[...,2])).astype(np.float32)
    return out*2-1
M={}
M['branco']=(sat<.25)&(mx>.6); M['estrela']=(b>r+.06)&(mx>.6)&(sat<.45)&(y<-.05)&(z>.36)&(z<.52)&(x>.02)
M['amarelo']=(r>.6)&(g>.42)&(b<.45)&(sat>.45); M['verde']=(g>r*1.3)&(g>b*1.2); M['azul']=(b>r*1.4)&(b>g*1.1)&(sat>.5)
M['vermelho']=(r>.5)&(g<.35)&(b<.35); M['couro']=(r>.2)&(r<.72)&(g<.42)&(b<.3)&(r>g*1.35)&(z>.18)&(z<.44)
M['fivela']=M['amarelo']&(y<-.08)&(z>.33)&(z<.52)&(abs(x)<.09); M['olho']=((sat<.3))&(z>.755)&(z<.83)&(y<-.03)&(abs(x)<.09)
rug=np.full((R,R),.72,np.float32); met=np.zeros((R,R),np.float32); alt=np.zeros((R,R),np.float32)
n1,n2,n3=ruido(P,90),ruido(P,240,3.1),ruido(P,34,7.7)
def usa(m,ru,me=0,h=None):
    rug[m]=(ru if np.isscalar(ru) else ru[m]); met[m]=me
    if h is not None: alt[m]=h[m]
tw=np.sin((x+z)*900)*np.sin((x-z)*420+y*300)
usa(M['branco'],.62+.10*n3,0,.35*ruido(P*np.array([1,1,.35]),150)); usa(M['verde'],.36+.08*n3,0,.22*ruido(P*np.array([1,1,.3]),170))
usa(M['azul'],.80+.08*n1,0,np.where(z>.7,.55*n2+.3*n1,.55*tw+.3*n2)); usa(M['vermelho'],.70+.08*n1,0,.45*n2); usa(M['couro'],.44+.16*n1+.10*n3,0,.6*n1+.5*n2)
usa(M['amarelo'],.40+.07*n3,0,.22*n1+.12*n2); usa(M['fivela'],.27+.08*n1,1,.12*n1); usa(M['estrela'],.22+.08*n1,1,.10*n1); usa(M['olho'],.07)
def borra(a,k=2):
    for _ in range(k): a=(a+np.roll(a,1,0)+np.roll(a,-1,0)+np.roll(a,1,1)+np.roll(a,-1,1))/5
    return a
rug,met=borra(rug),borra(met,1); alt=borra(alt,1)
# detalhe fino somado ao normal map
dx=(np.roll(alt,-1,1)-np.roll(alt,1,1))*.5; dy=(np.roll(alt,-1,0)-np.roll(alt,1,0))*.5; n=nor*2-1; n[...,0]-=dx*.55; n[...,1]-=dy*.55; n/=np.linalg.norm(n,axis=-1,keepdims=True)+1e-6
# cor: um pouco mais viva, com sujeirinha de poeira perto do chao e variacao nas penas
base=cor.copy(); lum=base.mean(-1,keepdims=True); base=np.clip(lum+(base-lum)*1.05,0,1)
base*=(1+.05*n3+.03*n1)[...,None]; po=(sm(.10,.0,z)*.22*(.6+.4*n3))[...,None]; base=base*(1-po)+np.array([.74,.56,.40])*po
iri=(M['verde']&(z>.5))[...,None]*.35*sm(-.2,.9,ruido(P,14))[...,None]; base=base*(1-iri)+base*np.array([.55,1.0,1.75])*iri
aof=np.clip(ao,0,1)**.9
def salva(nome,a,cs):
    im=bpy.data.images.new(nome,R,R,is_data=(cs!='sRGB')); o=np.ones((R,R,4),np.float32); o[...,:3]=np.clip(a,0,1); im.pixels.foreach_set(o.ravel()); im.file_format='PNG'; im.filepath_raw=os.path.join(OUT,nome+'.png'); im.save(); print(nome,os.path.getsize(im.filepath_raw))
salva('pato_cor',np.clip(base,0,1),'sRGB'); salva('pato_normal',n*.5+.5,'dado'); salva('pato_orm',np.stack([aof,np.clip(rug,.05,1),met],-1),'dado')
for k,v in M.items(): print(k,round(float(v.mean()),4))
print('DONE',round(time.time()-t0,1))
