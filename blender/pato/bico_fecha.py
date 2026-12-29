import numpy as np, sys, json
from campo import sm
H=np.array([-.036,.094])
def peso_bico(v):
    y,z=-(v[:,1]-H[0]),v[:,2]-H[1]; a=np.degrees(np.arctan2(z,y)); a=np.where(a>120,a-360,a); r=np.hypot(y,z)
    w=sm(-4,-26,a)*sm(-215,-120,a); return w*sm(.0,.02,r)
def gira_bico(v,w,th):
    y,z=v[:,1]-H[0],v[:,2]-H[1]; c,s=np.cos(th),np.sin(th); g=np.stack([v[:,0],y*c+z*s+H[0],-y*s+z*c+H[1]],1); return v*(1-w)[:,None]+g*w[:,None]
if __name__=='__main__':
    d=np.load('pb/bico0.npz'); v=d['v'].copy(); v[:,:2]*=-1; v[:,1]-=v[:,1].max(); c=d['c']; q=d['q']; v[:,0]-=(v[:,0].min()+v[:,0].max())/2; np.savez('pb/bico.npz',v=v,q=q,c=c); w=peso_bico(v)
    # reduz so para a previa
    for t in (0,20,28,36):
        u=gira_bico(v,w,np.radians(t)); cc=c.copy()
        if t==0: cc=c*(1-w[:,None]*.6)+np.array([.1,.3,1])*w[:,None]*.6
        np.savez(f'pb/f{t}.npz',v=u,q=q[::1],c=cc)
