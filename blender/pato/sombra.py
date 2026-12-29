# sombra de contato (AO) do pato inteiro montado, em 2048; e mapa de posicao, para o ruido das penas
import bpy, sys, os, time, numpy as np, bmesh
S=sys.argv[sys.argv.index('--')+1]; os.chdir(S+'/novo'); t0=time.time(); RES=2048; bpy.ops.wm.open_mainfile(filepath=S+'/novo/pecas.blend'); sc=bpy.context.scene; ob=bpy.data.objects['Pato']; NOMES=['roupa','chapeu','pele','bico','mao','perna','esticada','estrela']
def so(quais,nome,esp=False):
    me=ob.data.copy(); o=bpy.data.objects.new(nome,me); sc.collection.objects.link(o); bm=bmesh.new(); bm.from_mesh(me); l=bm.faces.layers.int['peca']; bmesh.ops.delete(bm,geom=[f for f in bm.faces if NOMES[f[l]] not in quais],context='FACES')
    if esp:
        for v in bm.verts: v.co.x*=-1
        bmesh.ops.reverse_faces(bm,faces=bm.faces)
    bm.to_mesh(me); bm.free(); return o
corpo=so([n for n in NOMES if n!='esticada'],'corpo'); esp=so(['mao','perna'],'esp',True); est=so(['esticada'],'est'); est.location.x=3; ob.hide_render=True; bpy.context.view_layer.update()
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.render.threads_mode='FIXED'; sc.render.threads=10; w=bpy.data.worlds.new('w'); sc.world=w; w.light_settings.distance=.22
m=bpy.data.materials.new('a'); m.use_nodes=True; nt=m.node_tree; al=nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active=al
for o in (corpo,est): o.data.materials.clear(); o.data.materials.append(m)
im=bpy.data.images.new('ao',RES,RES,alpha=True,float_buffer=True,is_data=True); al.image=im
def bake(tipo,spp,nome):
    im.pixels.foreach_set(np.zeros(RES*RES*4,np.float32)); sc.cycles.samples=spp; bpy.ops.object.select_all(action='DESELECT'); corpo.select_set(True); est.select_set(True); bpy.context.view_layer.objects.active=corpo; bpy.ops.object.bake(type=tipo,margin=0,use_clear=True); a=np.empty(RES*RES*4,np.float32); im.pixels.foreach_get(a); np.save(nome,a.reshape(RES,RES,4)); print('BAKE',nome,round(time.time()-t0,1),flush=True)
bake('AO',24,'b_ao.npy'); g=nt.nodes.new('ShaderNodeNewGeometry'); e=nt.nodes.new('ShaderNodeEmission'); nt.links.new(g.outputs['Position'],e.inputs[0]); o_=[n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'][0]; nt.links.new(e.outputs[0],o_.inputs[0]); bake('EMIT',1,'b_pos.npy')

# posicao exata do rosto em 4096, para pintar os olhos por conta
cara=so(['pele'],'cara'); cara.data.materials.clear(); cara.data.materials.append(m); im4=bpy.data.images.new('p4',4096,4096,alpha=True,float_buffer=True,is_data=True); al.image=im4; bpy.ops.object.select_all(action='DESELECT'); cara.select_set(True); bpy.context.view_layer.objects.active=cara; bpy.ops.object.bake(type='EMIT',margin=6,use_clear=True); a=np.empty(4096*4096*4,np.float32); im4.pixels.foreach_get(a); a=a.reshape(4096,4096,4); k=(a[...,3]>.5)&(a[...,2]>.76)&(a[...,2]<.86)&(a[...,1]<-.02); i,j=np.where(k); i0,i1,j0,j1=i.min(),i.max()+1,j.min(),j.max()+1; np.savez('b_rosto.npz',p=a[i0:i1,j0:j1,:3],m=k[i0:i1,j0:j1],o=(i0,j0)); print('ROSTO',i0,i1,j0,j1,round(time.time()-t0,1))
