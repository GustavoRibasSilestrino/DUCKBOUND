# malha leve de cada peca: reduz a densa e grava v, t (ja no lugar certo do pato)
import bpy, sys, numpy as np, time, bmesh
S=sys.argv[sys.argv.index('--')+1]; sys.path.insert(0,S+'/novo'); import os; os.chdir(S+'/novo'); from encaixe import *; t0=time.time()
def malha(v,q):
    me=bpy.data.meshes.new('m'); k=q.shape[1]; me.vertices.add(len(v)); me.vertices.foreach_set('co',v.astype(np.float32).ravel()); me.loops.add(len(q)*k); me.loops.foreach_set('vertex_index',q.astype(np.int32).ravel()); me.polygons.add(len(q)); me.polygons.foreach_set('loop_start',np.arange(0,len(q)*k,k)); me.update(calc_edges=True); me.validate(); return me
def reduz(nome,v,q,n,corta=None,suave=0,denso=()):
    me=malha(v,q); ob=bpy.data.objects.new(nome,me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active=ob; ob.select_set(True)
    if suave: m=ob.modifiers.new('s','SMOOTH'); m.iterations=suave; m.factor=.5; bpy.ops.object.modifier_apply(modifier='s')
    if corta is not None:
        bm=bmesh.new(); bm.from_mesh(me); fora=[f for f in bm.faces if corta(f.calc_center_median())]; bmesh.ops.delete(bm,geom=fora,context='FACES'); bm.to_mesh(me); bm.free()
    tri=sum(len(p.vertices)-2 for p in me.polygons); m=ob.modifiers.new('d','DECIMATE'); m.ratio=min(1,n/tri); m.use_collapse_triangulate=True
    if denso:  # estrela, fivela e botao ficam com malha mais fina
        co=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); d=np.zeros(len(co),bool)
        for c_,r_ in denso: d|=np.linalg.norm((co-np.array(c_))*np.array([1,.6,1]),axis=1)<r_
        g1=ob.vertex_groups.new(name='d'); g1.add(np.where(~d)[0].tolist(),1.,'REPLACE'); g1.add(np.where(d)[0].tolist(),.5,'REPLACE'); m.vertex_group='d'; m.vertex_group_factor=FATOR
    bpy.ops.object.modifier_apply(modifier='d'); me=ob.data
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.dissolve_degenerate(bm,dist=2e-5,edges=bm.edges); bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3]); bmesh.ops.delete(bm,geom=[v_ for v_ in bm.verts if not v_.link_faces],context='VERTS')
    # ilhotas soltas de poucos triangulos (sujeira da escultura) saem
    vis=set(); lixo=[]
    for f0 in bm.faces:
        if f0 in vis: continue
        pilha,ilha=[f0],[]; vis.add(f0)
        while pilha:
            f=pilha.pop(); ilha.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g not in vis: vis.add(g); pilha.append(g)
        if len(ilha)<24: lixo+=ilha
    bmesh.ops.delete(bm,geom=lixo,context='FACES'); bm.to_mesh(me); bm.free(); me.calc_loop_triangles(); V=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',V); T=np.empty(len(me.polygons)*3,np.int32); me.polygons.foreach_get('vertices',T); V=V.reshape(-1,3); T=T.reshape(-1,3); np.savez('l_%s.npz'%nome,v=V,t=T); C=V[T].mean(1); print('   densos',[int((np.linalg.norm((C-np.array(c_))*np.array([1,.6,1]),axis=1)<r_).sum()) for c_,r_ in denso]); print('BAIXA',nome,tri,'->',len(me.polygons),'lixo',len(lixo),round(time.time()-t0,1),flush=True); bpy.data.objects.remove(ob)
FATOR=float(os.environ.get('FATOR','1e-5')); ALVO=dict(roupa=48000,chapeu=13000,pele=22000,bico=11000,mao=10000,perna=4200,esticada=4200)
for nome in sys.argv[sys.argv.index('--')+2:]:
    d=np.load('pele.npz' if nome=='pele' else 's_roupa_lisa.npz' if nome=='roupa' else 's_%s.npz'%nome); d={k:d[k] for k in ('v','q')}
    if nome=='perna': z=d['v'][:,2]; k=1-.42*np.clip((z-.232)/.055,0,1)**1.5; d['v'][:,0]=.078+(d['v'][:,0]-.078)*k; d['v'][:,1]=.043+(d['v'][:,1]-.043)*k  # o alto da perna afina e some dentro da barriga
    reduz(nome,d['v'],d['q'],ALVO[nome],(lambda c:.44<c.z<.535 or c.z>.90) if nome=='pele' else None,suave=2 if nome in('mao','perna','esticada','bico') else 0,denso=(((-.003,-.125,.338),.046),((-.004,-.118,.437),.017)) if nome=='roupa' else (((0,-.075,.80),.06),) if nome=='pele' else ())
