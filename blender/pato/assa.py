# transfere cor e relevo da escultura densa de cada peca para a textura unica (4096)
import bpy, sys, os, time, json, struct, numpy as np
A=sys.argv[sys.argv.index('--')+1:]; S=A[0]; os.chdir(S+'/novo'); sys.path.insert(0,S+'/novo'); from encaixe import *; t0=time.time(); RES=4096
NOMES=['roupa','chapeu','pele','bico','mao','perna','esticada','estrela']; ARQ=dict(roupa=('roupa','roupa original.glb'),chapeu=('roupa','roupa original.glb'),bico=('pb','perna e bico.glb'),mao=('pb','perna e bico.glb'),perna=('normal','yellow hand 3d model.glb'),esticada=('perna','orange limb 3d model.glb'))
def le(arq):
    f=open(arq,'rb'); f.read(12); n,_=struct.unpack('<II',f.read(8)); j=json.loads(f.read(n)); f.read(8); base=f.tell(); p=j['meshes'][0]['primitives'][0]
    def acc(i):
        a=j['accessors'][i]; b=j['bufferViews'][a['bufferView']]; tp={5126:np.float32,5125:np.uint32,5123:np.uint16}[a['componentType']]; c={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]; f.seek(base+b.get('byteOffset',0)+a.get('byteOffset',0)); r=np.frombuffer(f.read(a['count']*c*np.dtype(tp).itemsize),tp); return r.reshape(-1,c) if c>1 else r
    v=acc(p['attributes']['POSITION']); no=acc(p['attributes']['NORMAL']); uv=acc(p['attributes']['TEXCOORD_0']); t=acc(p['indices']).reshape(-1,3); fx=lambda a:np.stack([a[:,0],-a[:,2],a[:,1]],1); return fx(v),fx(no),uv,t
def monta(nome,v,t,uv=None,no=None,cor=None):
    me=bpy.data.meshes.new(nome); k=t.shape[1]; me.vertices.add(len(v)); me.vertices.foreach_set('co',np.ascontiguousarray(v,np.float32).ravel()); me.loops.add(len(t)*k); me.loops.foreach_set('vertex_index',np.ascontiguousarray(t,np.int32).ravel()); me.polygons.add(len(t)); me.polygons.foreach_set('loop_start',np.arange(0,len(t)*k,k)); me.update(calc_edges=True); me.shade_smooth()
    if uv is not None: u=uv[t.ravel()].copy(); u[:,1]=1-u[:,1]; me.uv_layers.new(name='U'); me.uv_layers[0].data.foreach_set('uv',np.ascontiguousarray(u,np.float32).ravel())
    if no is not None: me.normals_split_custom_set_from_vertices(np.ascontiguousarray(no,np.float32))
    if cor is not None: ca=me.color_attributes.new('Cor','FLOAT_COLOR','POINT'); ca.data.foreach_set('color',np.concatenate([np.clip(cor,0,1)**2.2,np.ones((len(cor),1))],1).astype(np.float32).ravel())
    ob=bpy.data.objects.new(nome,me); bpy.context.scene.collection.objects.link(ob); return ob
bpy.ops.wm.open_mainfile(filepath=S+'/novo/pecas.blend'); sc=bpy.context.scene; base=bpy.data.objects['Pato']; import bmesh
def so(nome):  # so as faces desta peca
    me=base.data.copy(); ob=bpy.data.objects.new('low_'+nome,me); sc.collection.objects.link(ob); bm=bmesh.new(); bm.from_mesh(me); l=bm.faces.layers.int['peca']; i=NOMES.index(nome); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f[l]!=i],context='FACES'); bm.to_mesh(me); bm.free(); return ob
base.hide_render=True; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.render.threads_mode='FIXED'; sc.render.threads=10; sc.cycles.use_denoising=False; sc.cycles.max_bounces=0
def material(nome,imgs=None):
    m=bpy.data.materials.new(nome); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); out=nt.nodes.new('ShaderNodeOutputMaterial'); bs=nt.nodes.new('ShaderNodeBsdfPrincipled'); em=nt.nodes.new('ShaderNodeEmission')
    if imgs:
        c=nt.nodes.new('ShaderNodeTexImage'); c.image=bpy.data.images.load(imgs[0]); n=nt.nodes.new('ShaderNodeTexImage'); n.image=bpy.data.images.load(imgs[1]); n.image.colorspace_settings.name='Non-Color'; nm=nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(n.outputs[0],nm.inputs['Color']); nt.links.new(nm.outputs[0],bs.inputs['Normal'])
    else: c=nt.nodes.new('ShaderNodeVertexColor'); c.layer_name='Cor'
    nt.links.new(c.outputs[0],em.inputs[0]); return m,nt,out,bs,em
for nome in A[1:]:
    low=so(nome); fontes=[]
    if nome=='pele':
        d=np.load('pele.npz'); fontes.append((monta('pele',d['v'],d['q'],cor=d['c']),None))
    elif nome=='estrela':
        d=np.load('l_estrela.npz'); fontes.append((monta('estrela',d['v'],d['t'],cor=np.tile([.74,.79,.86],(len(d['v']),1))),None))
    else:
        pasta,arq=ARQ[nome]; v,no,uv,t=le(os.environ.get('MODELOS','.')+'/'+arq); cx=v[t[:,0]]
        if nome=='roupa': k=cx[:,2]<.62; f=roupa
        elif nome=='chapeu': k=cx[:,2]>.62; f=chapeu
        elif nome=='bico':
            k=(cx[:,0]<-.27); b0=np.load('pb/bico0.npz')['v']; sem=np.load('pb/p0.npz')['v']; # recupera a rotacao que pos o bico de frente
            M=np.linalg.lstsq(np.concatenate([sem,np.ones((len(sem),1))],1),b0,rcond=None)[0]; bb=np.load('pb/bico.npz')['v']; M2=np.linalg.lstsq(np.concatenate([sem,np.ones((len(sem),1))],1),bb,rcond=None)[0]; print('ajuste bico',np.abs(np.concatenate([sem,np.ones((len(sem),1))],1)@M2-bb).max()); f=lambda a:bico(np.concatenate([a,np.ones((len(a),1))],1)@M2)
        elif nome=='mao': k=(cx[:,0]>0)&(cx[:,2]>.172); f=braco
        elif nome=='perna': k=np.ones(len(t),bool); f=perna
        elif nome=='esticada': k=np.ones(len(t),bool); f=lambda a:perna(a,s=SPA,centro=(0,.06))
        if nome=='roupa':  # a estrela da escultura sai: agora ela e uma peca propria
            import estrela2 as E2, glob; tx=[int(x) for x in open('roupa/img0.txt').read().split()]; I=np.memmap('roupa/img0.rgb',np.uint8,'r',shape=(tx[1],tx[0],3)); q=E2.loc(roupa(v)); pt=(np.abs(q)<.075).all(1); ip=np.where(pt)[0]; cc=I[np.clip((uv[ip,1]%1*(tx[1]-1)).astype(int),0,tx[1]-1),np.clip((uv[ip,0]%1*(tx[0]-1)).astype(int),0,tx[0]-1)]/255.; es=np.zeros(len(v),bool); es[ip]=E2.da_estrela(q[ip],cc); print('estrela antiga fora',int(es.sum())); k=k&~es[t].any(1)
        u,inv=np.unique(t[k],return_inverse=True); v,no,uv=v[u],no[u],uv[u]; t=inv.reshape(-1,3); p=f(v); n2=f(v+no*1e-3)-p; n2/=np.linalg.norm(n2,axis=1)[:,None]; fontes.append((monta(nome,p,t,uv,n2),(f'{pasta}/tex0.jpg',f'{pasta}/tex2.png'))); print(nome,'fonte',len(t),round(time.time()-t0,1),flush=True)
    al=bpy.data.materials.new('alvo'); al.use_nodes=True; alvo=al.node_tree.nodes.new('ShaderNodeTexImage'); al.node_tree.nodes.active=alvo; low.data.materials.clear(); low.data.materials.append(al); ms=[]
    for o,im in fontes: m=material(o.name,[os.path.abspath(i) for i in im] if im else None); o.data.materials.append(m[0]); ms.append(m)
    for tipo in ('cor','normal'):
        for m,nt,out,bs,em in ms: nt.links.new((em if tipo=='cor' else bs).outputs[0],out.inputs[0])
        im=bpy.data.images.new(tipo,RES,RES,alpha=True,is_data=(tipo!='cor')); im.generated_color=(0,0,0,0); alvo.image=im; sc.cycles.samples=4 if tipo=='cor' else 3; bpy.ops.object.select_all(action='DESELECT')
        for o,_ in fontes: o.select_set(True)
        low.select_set(True); bpy.context.view_layer.objects.active=low; bpy.ops.object.bake(type='EMIT' if tipo=='cor' else 'NORMAL',use_selected_to_active=True,cage_extrusion=.0045,max_ray_distance=.014,margin=0,use_clear=True,**({} if tipo=='cor' else {'normal_space':'TANGENT'}))
        a=np.empty(RES*RES*4,np.float32); im.pixels.foreach_get(a); a=(np.clip(a,0,1)*255+.5).astype(np.uint8).reshape(RES,RES,4); np.save(f'b_{nome}_{tipo}.npy',a); print('BAKE',nome,tipo,'cobre',round(float((a[...,3]>0).mean()),4),round(time.time()-t0,1),flush=True); bpy.data.images.remove(im)
    for o,_ in fontes+[(low,0)]: m_=o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(m_)
