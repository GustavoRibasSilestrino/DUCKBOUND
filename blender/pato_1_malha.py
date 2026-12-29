# DUCKBOUND, etapa 1: solta as maos do quadril, abre UV nova e faz bake da malha original na leve.
# Uso: blender -b -P pato_1_malha.py -- PASTA_TEMP   (precisa de low_seg.blend e high.blend la dentro)
import bpy,bmesh,sys,os,time,math
import numpy as np
T=sys.argv[sys.argv.index('--')+1]; t0=time.time(); RES=2048
bpy.ops.wm.open_mainfile(filepath=os.path.join(T,'low_seg.blend'))
sc=bpy.context.scene; ob=bpy.data.objects['Pato']; me=ob.data
for o in list(sc.objects):
    if o is not ob: bpy.data.objects.remove(o)
bm=bmesh.new(); bm.from_mesh(me); lay=bm.faces.layers.int['braco']
for sx in (1,-1):
    b=[e for e in bm.edges if len(e.link_faces)==2 and (e.link_faces[0][lay]==sx)!=(e.link_faces[1][lay]==sx) and (e.verts[0].co.z+e.verts[1].co.z)/2<.375 and abs(e.verts[0].co.x)<.151]
    # alisa a linha do corte antes de abrir
    viz={}
    for e in b:
        for v in e.verts: viz.setdefault(v,[]).append(e.other_vert(v))
    for _ in range(6):
        novo={v:v.co*.5+sum((w.co for w in l),v.co*0)/len(l)*.5 for v,l in viz.items() if len(l)==2}
        for v,c in novo.items(): v.co=c
    bmesh.ops.split_edges(bm,edges=b)
bord=[e for e in bm.edges if e.is_boundary]; print('BORDA',len(bord))
antes=set(bm.faces); bmesh.ops.holes_fill(bm,edges=bord,sides=0)
nov=[f for f in bm.faces if f not in antes]
for f in nov:
    f[lay]=next((g[lay] for e in f.edges for g in e.link_faces if g is not f),0)
r=bmesh.ops.triangulate(bm,faces=nov); print('TAMPAS',len(nov),len(r['faces']))
# as tampas do corte herdam a cor da pele/coldre mais proximo (o bake nao enxerga essa parte)
bm.faces.ensure_lookup_table(); bm.faces.index_update(); fc=np.load(os.path.join(T,'fcol.npy')); tam=set(f.index for f in r['faces']); cl=bm.loops.layers.float_color.new('tampa')
C=np.array([f.calc_center_median() for f in bm.faces]); Lb=np.array([f[lay] for f in bm.faces]); ok=np.array([i not in tam for i in range(len(bm.faces))]); ok[len(fc):]=False
claro=ok.copy(); claro[:len(fc)]&=fc.max(1)>.25
for f in bm.faces:
    if f.index in tam:
        cand=np.where(claro&(Lb==f[lay])&(np.abs(C-C[f.index]).max(1)<.08))[0]; k=cand[np.argsort(((C[cand]-C[f.index])**2).sum(1))[:12]]; c=np.median(fc[k],0) if f[lay]==0 else np.array([.93,.88,.88])
        for l in f.loops: l[cl]=(*c,1)
    else:
        for l in f.loops: l[cl]=(0,0,0,0)
bmesh.ops.dissolve_degenerate(bm,dist=1e-5,edges=bm.edges); bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3])
bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
print('ABERTAS',sum(1 for e in me.edges if False),len(me.polygons))
for c in list(me.color_attributes):
    if c.name!='tampa': me.color_attributes.remove(c)
while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
me.uv_layers.new(name='UVMap'); me.shade_smooth()
bpy.context.view_layer.objects.active=ob; ob.select_set(True)
# UV: junta as faces em poucas ilhas grandes (normal suavizada -> 6 direcoes), costura nas divisas e desdobra
def ilhas(me,minimo=110):
    nf=len(me.polygons); N=np.empty(nf*3); me.polygons.foreach_get('normal',N); N=N.reshape(-1,3); A=np.empty(nf); me.polygons.foreach_get('area',A)
    le=np.empty(len(me.loops),np.int64); me.loops.foreach_get('edge_index',le); fl=np.repeat(np.arange(nf),3); o=np.argsort(le,kind='stable'); e=le[o]; f=fl[o]
    par=np.where(e[1:]==e[:-1])[0]; fa,fb,ed=f[par],f[par+1],e[par]; n=N*A[:,None]
    for _ in range(14):
        m=n.copy(); np.add.at(m,fa,n[fb]); np.add.at(m,fb,n[fa]); n=m/4
    d=np.stack([n[:,0],-n[:,0],n[:,1],-n[:,1],n[:,2],-n[:,2]],1); lab=d.argmax(1)
    br=np.empty(nf,np.int32); me.attributes['braco'].data.foreach_get('value',br); lab=lab+(br+1)*6
    def comps(lab):
        c=np.arange(nf); ig=lab[fa]==lab[fb]; a,b=fa[ig],fb[ig]
        while True:
            m=np.minimum(c[a],c[b]); k=c.copy(); np.minimum.at(k,a,m); np.minimum.at(k,b,m); k=k[k]
            if (k==c).all(): return c
            c=k
    for volta in range(40):
        c=comps(lab); u,inv,cnt=np.unique(c,return_inverse=True,return_counts=True); peq=cnt<minimo
        if not peq.any(): break
        dif=inv[fa]!=inv[fb]; a=np.concatenate([inv[fa][dif],inv[fb][dif]]); b=np.concatenate([inv[fb][dif],inv[fa][dif]]); K=len(u); q,w=np.unique(a*K+b,return_counts=True); qa,qb=q//K,q%K
        lu=lab[u]; novo=lu.copy(); ordem=np.lexsort((w,qa)); melhor=np.full(K,-1); melhor[qa[ordem]]=qb[ordem]
        for i in np.argsort(cnt):
            if peq[i] and melhor[i]>=0 and (cnt[melhor[i]]>cnt[i] or (cnt[melhor[i]]==cnt[i] and melhor[i]<i) or volta>20): novo[i]=lu[melhor[i]]
        lab=novo[inv]
    c=comps(lab); s=np.zeros(len(me.edges),bool); s[ed[c[fa]!=c[fb]]]=True; print('ILHAS',np.sort(np.unique(c,return_counts=True)[1])[:12],len(np.unique(c)),flush=True); return s
costura=ilhas(me); me.edges.foreach_set('use_seam',costura); me.update()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.unwrap(method='ANGLE_BASED',margin=.002); bpy.ops.object.mode_set(mode='OBJECT')
# triangulos degenerados que o unwrap pulou ficam com a UV de fabrica: cola nos vizinhos
u_=np.empty(len(me.loops)*2,np.float32); me.uv_layers[0].data.foreach_get('uv',u_); u_=u_.reshape(-1,3,2); d1,d2=u_[:,1]-u_[:,0],u_[:,2]-u_[:,0]; au=abs(d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0])/2
a3=np.empty(len(me.polygons)); me.polygons.foreach_get('area',a3); rz=au/np.maximum(a3,1e-12); ruim=np.where((rz>40*np.median(rz))|(au>.02))[0]; vi=np.empty(len(me.loops),np.int64); me.loops.foreach_get('vertex_index',vi); vi=vi.reshape(-1,3); print('UV ruins',len(ruim),flush=True)
bons=np.ones(len(vi),bool); bons[ruim]=False
for f in ruim:
    viz=np.where(bons&(np.isin(vi,vi[f]).sum(1)>=2))[0]; base=u_[viz[0]].mean(0) if len(viz) else np.zeros(2)
    for k in range(3):
        achou=[u_[g][list(vi[g]).index(vi[f][k])] for g in viz[:1] if vi[f][k] in vi[g]]; u_[f,k]=achou[0] if achou else base
me.uv_layers[0].data.foreach_set('uv',u_.ravel()); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.0035,rotate=True,shape_method='CONCAVE')
bpy.ops.object.mode_set(mode='OBJECT'); print('UV',round(time.time()-t0,1),flush=True)
with bpy.data.libraries.load(os.path.join(T,'high.blend')) as (a,b): b.objects=['Pato_High']
hi=b.objects[0]; sc.collection.objects.link(hi)
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.render.threads_mode='FIXED'; sc.render.threads=10; sc.cycles.use_denoising=False
mat=bpy.data.materials.new('Pato'); mat.use_nodes=True; nt=mat.node_tree; me.materials.clear(); me.materials.append(mat); alvo=nt.nodes.new('ShaderNodeTexImage')
hm=hi.data.materials[0].node_tree; bsdf=[n for n in hm.nodes if n.type=='BSDF_PRINCIPLED'][0]; saida=[n for n in hm.nodes if n.type=='OUTPUT_MATERIAL'][0]
bk=sc.render.bake; bk.margin=10; bk.use_clear=True
def bake(nome,tipo,spp,flt=False,de_high=True,**k):
    im=bpy.data.images.new(nome,RES,RES,float_buffer=flt,is_data=(nome!='cor')); alvo.image=im; nt.nodes.active=alvo; sc.cycles.samples=spp
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); hi.select_set(de_high); hi.hide_render=not de_high; bpy.context.view_layer.objects.active=ob
    bpy.ops.object.bake(type=tipo,use_selected_to_active=de_high,cage_extrusion=.006,max_ray_distance=.016,margin=10,**k)
    a=np.empty(RES*RES*4,np.float32); im.pixels.foreach_get(a); np.save(os.path.join(T,'bake_%s.npy'%nome),a.reshape(RES,RES,4)[...,:3]); print('BAKE',nome,round(time.time()-t0,1),flush=True)
bake('normal','NORMAL',2,normal_space='TANGENT')
cor=bsdf.inputs['Base Color'].links[0].from_socket; em=hm.nodes.new('ShaderNodeEmission'); hm.links.new(cor,em.inputs[0]); hm.links.new(em.outputs[0],saida.inputs[0])
bake('cor','EMIT',2)
hi.hide_render=True
bake('ao','AO',20,de_high=False)
g=nt.nodes.new('ShaderNodeNewGeometry'); e2=nt.nodes.new('ShaderNodeEmission'); nt.links.new(g.outputs['Position'],e2.inputs[0]); o2=[n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'][0]; nt.links.new(e2.outputs[0],o2.inputs[0])
bake('pos','EMIT',1,flt=True,de_high=False)
at=nt.nodes.new('ShaderNodeVertexColor'); at.layer_name='tampa'; nt.links.new(at.outputs[0],e2.inputs[0]); bake('tampa','EMIT',1,flt=True,de_high=False)
nt.links.new(at.outputs[1],e2.inputs[0]); bake('tmask','EMIT',1,flt=True,de_high=False)
bpy.data.objects.remove(hi); bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(T,'low_uv.blend')); print('DONE',round(time.time()-t0,1))
