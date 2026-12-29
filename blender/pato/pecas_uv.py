# junta as pecas leves, tira o que nunca aparece, abre a UV (uma textura so) e salva pecas.blend; braco e perna direitos sao espelho dos esquerdos e dividem a mesma textura
import bpy, bmesh, sys, os, time, numpy as np, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
S=sys.argv[sys.argv.index('--')+1]; os.chdir(S+'/novo'); sys.path.insert(0,S+'/novo'); t0=time.time(); sc=bpy.context.scene
for o in list(sc.objects): bpy.data.objects.remove(o)
NOMES=['roupa','chapeu','pele','bico','mao','perna','esticada','estrela']; D={n:np.load(f'l_{n}.npz') for n in NOMES}; D={n:(d['v'],d['t']) for n,d in D.items()}
tv,tt=[],[]; k=0
for n in [n for n in NOMES if n!='esticada']:
    for l in ((1,-1) if n in('mao','perna') else (1,)): v=D[n][0]*np.array([l,1,1]); tv.append(v); tt.append(D[n][1][:,::l]+k); k+=len(v)
bv=BVHTree.FromPolygons(np.concatenate(tv).tolist(),np.concatenate(tt).tolist()); g=(1+5**.5)/2; DI=[Vector((math.cos(2*math.pi*i/g)*math.sqrt(1-(1-2*(i+.5)/34)**2),math.sin(2*math.pi*i/g)*math.sqrt(1-(1-2*(i+.5)/34)**2),1-2*(i+.5)/34)) for i in range(34)]
for n in ('roupa','chapeu','pele'):
    v,t=D[n]; a=v[t[:,0]]; N=np.cross(v[t[:,1]]-a,v[t[:,2]]-a); N/=np.linalg.norm(N,axis=1)[:,None]+1e-12; C=v[t].mean(1); ve=np.zeros(len(t),bool)
    for i in range(len(t)):
        nn=Vector(N[i]); p=Vector(C[i])+nn*.0006
        for d in DI:
            if d.dot(nn)>.08 and bv.ray_cast(p,d,3.)[0] is None: ve[i]=True; break
    vv=np.zeros(len(v),bool); vv[t[ve]]=True
    for _ in range(5): q=vv[t].any(1); vv[t[q]]=True   # folga: vizinhos do que aparece ficam
    q=vv[t].any(1); 
    if n=='pele': q|=((C[:,2]>.53)&(C[:,2]<.64))|((C[:,2]>.60)&(C[:,2]<.775)&(C[:,1]<.02))
    t=t[q]; u,inv=np.unique(t,return_inverse=True); D[n]=(v[u],inv.reshape(-1,3)); print('VISIVEL',n,len(ve),'->',len(t),round(time.time()-t0,1),flush=True)
V=np.concatenate([D[n][0] for n in NOMES]); off=np.cumsum([0]+[len(D[n][0]) for n in NOMES]); T=np.concatenate([D[n][1]+off[i] for i,n in enumerate(NOMES)]); P=np.concatenate([np.full(len(D[n][1]),i) for i,n in enumerate(NOMES)])
me=bpy.data.meshes.new('Pato'); me.vertices.add(len(V)); me.vertices.foreach_set('co',V.astype(np.float32).ravel()); me.loops.add(len(T)*3); me.loops.foreach_set('vertex_index',T.astype(np.int32).ravel()); me.polygons.add(len(T)); me.polygons.foreach_set('loop_start',np.arange(0,len(T)*3,3)); me.update(calc_edges=True); me.shade_smooth(); at=me.attributes.new('peca','INT','FACE'); at.data.foreach_set('value',P.astype(np.int32)); ob=bpy.data.objects.new('Pato',me); sc.collection.objects.link(ob); me.uv_layers.new(name='UVMap'); bpy.context.view_layer.objects.active=ob; ob.select_set(True); print('TOTAL',len(V),len(T))
C=V[T].mean(1); rosto=(P==2)&(C[:,2]>.752)&(C[:,2]<.86)&(C[:,1]<-.03)
def ilhas(minimo):
    nf=len(T); N=np.empty(nf*3); me.polygons.foreach_get('normal',N); N=N.reshape(-1,3); A=np.empty(nf); me.polygons.foreach_get('area',A); le=np.empty(len(me.loops),np.int64); me.loops.foreach_get('edge_index',le); fl=np.repeat(np.arange(nf),3); o=np.argsort(le,kind='stable'); e=le[o]; f=fl[o]; par=np.where(e[1:]==e[:-1])[0]; fa,fb,ed=f[par],f[par+1],e[par]; n=N*A[:,None]
    for _ in range(18): m=n.copy(); np.add.at(m,fa,n[fb]); np.add.at(m,fb,n[fa]); n=m/4
    d=np.stack([n[:,0],-n[:,0],n[:,1],-n[:,1],n[:,2],-n[:,2]],1); lab=d.argmax(1)+P*7; lab[rosto]=2*7+6; lab[P==7]=49+np.load('l_estrela.npz')['s']
    def comps(lab):
        c=np.arange(nf); ig=lab[fa]==lab[fb]; a,b=fa[ig],fb[ig]
        while True:
            m=np.minimum(c[a],c[b]); k=c.copy(); np.minimum.at(k,a,m); np.minimum.at(k,b,m); k=k[k]
            if (k==c).all(): return c
            c=k
    for volta in range(40):
        c=comps(lab); u,inv,cnt=np.unique(c,return_inverse=True,return_counts=True); peq=cnt<minimo
        if not peq.any(): break
        dif=inv[fa]!=inv[fb]; a=np.concatenate([inv[fa][dif],inv[fb][dif]]); b=np.concatenate([inv[fb][dif],inv[fa][dif]]); K=len(u); q,w=np.unique(a*K+b,return_counts=True); qa,qb=q//K,q%K; lu=lab[u]; novo=lu.copy(); od=np.lexsort((w,qa)); melhor=np.full(K,-1); melhor[qa[od]]=qb[od]
        for i in np.argsort(cnt):
            if peq[i] and melhor[i]>=0 and (cnt[melhor[i]]>cnt[i] or (cnt[melhor[i]]==cnt[i] and melhor[i]<i) or volta>20): novo[i]=lu[melhor[i]]
        lab=novo[inv]
    c=comps(lab); s=np.zeros(len(me.edges),bool); s[ed[c[fa]!=c[fb]]]=True; print('ILHAS',len(np.unique(c)),np.sort(np.unique(c,return_counts=True)[1])[:8]); return s,c
s,comp=ilhas(130); me.edges.foreach_set('use_seam',s); me.update(); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED',margin=.001); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
u=np.empty(len(me.loops)*2,np.float32); me.uv_layers[0].data.foreach_get('uv',u); u=u.reshape(-1,3,2); d1,d2=u[:,1]-u[:,0],u[:,2]-u[:,0]; au=abs(d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0])/2; a3=np.empty(len(T)); me.polygons.foreach_get('area',a3); rz=au/np.maximum(a3,1e-12); print('uv ruim',int((rz>40*np.median(rz)).sum()),'zerada',int((au<1e-12).sum()))
esc={2:1.,3:1.15,4:1.25,5:.9,6:.55,7:1.3}  # mais textura nas maos e no bico, muito mais nos olhos, menos no que quase nao aparece
for c in np.unique(comp): m=comp==c; k=2.1 if rosto[m].mean()>.5 else esc.get(int(P[m][0]),1.); u[m]*=k
me.uv_layers[0].data.foreach_set('uv',u.ravel()); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=.0022,rotate=True,scale=True,shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
me.uv_layers[0].data.foreach_get('uv',(w:=np.empty(len(me.loops)*2,np.float32))); w=w.reshape(-1,3,2); d1,d2=w[:,1]-w[:,0],w[:,2]-w[:,0]; print('ocupacao',float((abs(d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0])/2).sum()),w.min(),w.max()); bpy.ops.wm.save_as_mainfile(filepath=S+'/novo/pecas.blend'); print('DONE',round(time.time()-t0,1))
