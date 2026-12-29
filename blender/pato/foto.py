import bpy, sys, math, json
from mathutils import Vector
A=sys.argv[sys.argv.index('--')+1:]; S=A[0]; fotos=json.loads(A[1]); T=int(A[2]) if len(A)>2 else 640; sc=bpy.context.scene; ao=bpy.data.objects['EsqueletoPato']; tr=ao.animation_data.nla_tracks; cam=sc.camera; sc.render.resolution_x=sc.render.resolution_y=T; sc.render.engine='BLENDER_EEVEE'; sc.eevee.taa_render_samples=12; cam.data.type='ORTHO'
for i,(clip,q,az,el,alvo,t) in enumerate(fotos):
    for x in tr: x.mute=x.name!=clip
    sc.frame_set(q); xq=clip=='Atacar' and 4<q<18; bpy.data.objects['Pernas'].hide_render=xq; bpy.data.objects['PernasAtaque'].hide_render=not xq; a,e=math.radians(az),math.radians(el); w=Vector((math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e))); cam.data.ortho_scale=t; cam.location=Vector(alvo)+w*4; cam.rotation_euler=w.to_track_quat('Z','Y').to_euler(); sc.render.filepath=f'{S}/novo/f_{i}.png'; bpy.ops.render.render(write_still=True)
