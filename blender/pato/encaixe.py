# onde cada peca entra no pato (frente = -Y, cima = Z, altura 1): as mesmas contas servem para a previa e para a malha final
import numpy as np
U=lambda a:np.array(a,float)/np.linalg.norm(a)
ROUPA=dict(s=.68,t=(0,-.036,.240)); CHAPEU=dict(s=.70,t=(0,.004,.312)); BICO=dict(s=1.10,t=(0,-.004,.624)); GH=np.array([-.036,.094])
OMBRO=np.array([.112,.003,.480]); DIRB=U((.86,.0,-.51)); SB,X0,T0=.70,.075,.036; CBR=(.168,.252)
SP,XP,GP=.295,.080,15.; SPA=.40
def roupa(v): return v*ROUPA['s']+np.array(ROUPA['t'])
def chapeu(v): return v*CHAPEU['s']+np.array(CHAPEU['t'])
def bico(v): return v*BICO['s']+np.array(BICO['t'])
DOB=np.array([0,GH[0]*BICO['s']+BICO['t'][1],GH[1]*BICO['s']+BICO['t'][2]])  # dobradica da mandibula
def eixos():
    f=DIRB; t=U(np.array([0,-1.,0])-f*np.dot([0,-1.,0],f)); return f,t,np.cross(-t,f)  # dedos, polegar (frente), palma (para o corpo)
def braco(v,lado=1):
    f,t,n=eixos(); p=OMBRO+((v[:,0]-X0)*SB+T0)[:,None]*f+((v[:,2]-CBR[1])*SB)[:,None]*t+(-(v[:,1]-CBR[0])*SB)[:,None]*n; p[:,0]*=lado; return p
def perna(v,lado=1,s=SP,centro=(0,.135)):
    a=np.radians(GP); q=(v-np.array([centro[0],centro[1],0]))*s; p=np.stack([q[:,0]*np.cos(a)-q[:,1]*np.sin(a)+XP,q[:,0]*np.sin(a)+q[:,1]*np.cos(a)+.026,q[:,2]],1); p[:,0]*=lado; return p
