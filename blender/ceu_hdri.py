# Renderiza o ceu HDRI (EXR linear, 2:1) no Cycles. Uso: blender -b -P ceu_hdri.py -- LARGURA AMOSTRAS SAIDA.exr
import bpy,sys,os,time,math
W,SPP,OUT=(sys.argv[sys.argv.index('--')+1:]+['1024','2','ceu.exr'])[:3]; W=int(W); SPP=int(SPP); t=time.time()
AQUI=os.path.dirname(os.path.abspath(__file__)); SOL=(.66,.55,-.5)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
bpy.ops.mesh.primitive_plane_add(size=1); pl=bpy.context.object; pl.scale=(2,1,1); pl.name='Panorama'
m=bpy.data.materials.new('CeuHDRI'); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); N=nt.nodes.new; Lk=nt.links.new
sc.render.engine='CYCLES'; sc.cycles.shading_system=True; sc.cycles.device='CPU'
uv=N('ShaderNodeTexCoord'); sep=N('ShaderNodeSeparateXYZ'); Lk(uv.outputs['UV'],sep.inputs[0])
def M(op,a,b=None):
    n=N('ShaderNodeMath'); n.operation=op
    for i,x in enumerate((a,b)):
        if x is None: continue
        if isinstance(x,(int,float)): n.inputs[i].default_value=x
        else: Lk(x,n.inputs[i])
    return n.outputs[0]
ph=M('MULTIPLY',M('SUBTRACT',sep.outputs[0],.5),2*math.pi); th=M('MULTIPLY',M('SUBTRACT',sep.outputs[1],.5),math.pi)
th=M('MAXIMUM',th,0.004); ct=M('COSINE',th); dx=M('MULTIPLY',ct,M('COSINE',ph)); dz=M('MULTIPLY',ct,M('SINE',ph)); dy=M('SINE',th)
cb=N('ShaderNodeCombineXYZ'); Lk(dx,cb.inputs[0]); Lk(M('MULTIPLY',dz,-1.0),cb.inputs[1]); Lk(dy,cb.inputs[2])
sky=N('ShaderNodeTexSky'); tipos=[e.identifier for e in sky.bl_rna.properties['sky_type'].enum_items]; print('TIPOS',tipos)
sky.sky_type='MULTIPLE_SCATTERING' if 'MULTIPLE_SCATTERING' in tipos else tipos[0]
sky.sun_disc=False; el=math.asin(SOL[1]/math.sqrt(sum(c*c for c in SOL))); sky.sun_elevation=el
# no Blender o sol de rotacao 0 fica em +Y e gira no sentido horario
sky.sun_rotation=math.atan2(SOL[0],-SOL[2]); 
for k,v in (('air_density',1.15),('ozone_density',2.2),('aerosol_density',.7),('dust_density',.7)):
    if hasattr(sky,k): setattr(sky,k,v)
Lk(cb.outputs[0],sky.inputs[0])
osl=N('ShaderNodeScript'); osl.mode='EXTERNAL'; osl.filepath=os.path.join(AQUI,'ceu_hdri.osl'); osl.update()
print('OSL',[i.name for i in osl.inputs])
g=N('ShaderNodeVectorMath'); g.operation='SCALE'; g.inputs['Scale'].default_value=float(os.environ.get('CEU_FORCA','.16')); Lk(sky.outputs[0],g.inputs[0])
Lk(uv.outputs['UV'],osl.inputs['UV']); Lk(g.outputs[0],osl.inputs['Ceu']); osl.inputs['Sol'].default_value=SOL
em=N('ShaderNodeEmission'); Lk(osl.outputs[0],em.inputs[0]); out=N('ShaderNodeOutputMaterial'); Lk(em.outputs[0],out.inputs[0]); pl.data.materials.append(m)
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera=cam; cam.data.type='ORTHO'; cam.data.ortho_scale=2; cam.location=(0,0,2)
r=sc.render; r.resolution_x=W; r.resolution_y=W//2; sc.cycles.samples=SPP; sc.cycles.use_denoising=False; sc.cycles.use_adaptive_sampling=False; sc.cycles.pixel_filter_type='BLACKMAN_HARRIS'
sc.cycles.max_bounces=0; r.threads_mode='FIXED'; r.threads=10
sc.view_settings.view_transform='Standard'
fm=r.image_settings; fm.file_format='OPEN_EXR'; fm.color_mode='RGB'; fm.color_depth='16'; fm.exr_codec='DWAA'; r.filepath=os.path.abspath(OUT)
bpy.ops.render.render(write_still=True)
im=bpy.data.images.load(os.path.abspath(OUT)); im.colorspace_settings.name='Linear Rec.709' if 'Linear Rec.709' in [i.identifier for i in im.colorspace_settings.bl_rna.properties['name'].enum_items] else im.colorspace_settings.name
fm.file_format='PNG'; fm.color_depth='8'; sc.view_settings.view_transform='AgX'; im.save_render(os.path.abspath(OUT)[:-4]+'.png')
import numpy as np
a=np.empty(W*(W//2)*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(W//2,W,4)[...,:3]; h=W//2
for n,f in (('zenite',.95),('alto',.75),('meio',.62),('horizonte',.52),('chao',.3)): print('MEDIA',n,a[int(h*f)].mean(0).round(3),'max',a[int(h*f)].max().round(2))
if '--salvar' in sys.argv: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(AQUI,'ceu_hdri.blend'))
print('DONE',round(time.time()-t,1),os.path.getsize(os.path.abspath(OUT)))
