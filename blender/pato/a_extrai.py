import bpy, sys, numpy as np, time
S=sys.argv[sys.argv.index('--')+1]; t0=time.time(); bpy.ops.wm.open_mainfile(filepath=S+'/high.blend'); hi=bpy.data.objects['Pato_High']; me=hi.data
v=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',v); v=v.reshape(-1,3); t=np.empty(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',t); uv=np.empty(len(me.loops)*2,np.float32); me.uv_layers[0].data.foreach_get('uv',uv); uv=uv.reshape(-1,2)
im=next(n.image for n in hi.data.materials[0].node_tree.nodes if n.type=='TEX_IMAGE' and 'basecolor' in n.image.name); W=im.size[0]; px=np.empty(W*W*4,np.float32); im.pixels.foreach_get(px); px=px.reshape(W,W,4)[...,:3]
c=np.zeros((len(v),3),np.float32); u=uv%1; c[t]=px[(u[:,1]*(W-1)).astype(int),(u[:,0]*(W-1)).astype(int)]
np.save(S+'/novo/hi_v.npy',v); np.save(S+'/novo/hi_t.npy',t.reshape(-1,3)); np.save(S+'/novo/hi_c.npy',(c*255).astype(np.uint8)); print('OK',v.shape,len(t)//3,round(time.time()-t0,1))
