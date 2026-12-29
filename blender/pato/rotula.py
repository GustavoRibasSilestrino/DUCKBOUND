# passa o rotulo de braco/mao da malha leve para os vertices da original (o mais perto) e marca o bico antigo
import bpy, sys, numpy as np, time
from mathutils.kdtree import KDTree
S=sys.argv[sys.argv.index('--')+1]; t0=time.time(); bpy.ops.wm.open_mainfile(filepath=S+'/low_seg.blend'); me=bpy.data.objects['Pato'].data; nf=len(me.polygons); C=np.empty(nf*3,np.float32); me.polygons.foreach_get('center',C); C=C.reshape(-1,3); L=np.empty(nf,np.int32); me.attributes['braco'].data.foreach_get('value',L); print('faces',nf,np.unique(L,return_counts=True))
np.savez(S+'/novo/low_c.npz',c=C,l=L); print(round(time.time()-t0,1))
for o in bpy.data.objects:
    if o.type=='MESH': o.select_set(True)
