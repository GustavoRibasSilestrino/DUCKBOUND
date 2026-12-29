// Lago com reflexo planar: a cena (com as particulas) e desenhada de novo por uma camera espelhada em y = 0.
// O mapa traz a fundura (r) e a correnteza (g, b). Os aneis fortes (queda na agua) ganham traco de desenho: crista branca com contorno.
import * as THREE from 'three';
import { CAMADA } from './pipeline.js';
import { LU, GLSL_LUZ } from './pendentes.js';

const AN = 12;

export class Lago {
  constructor(renderer, cfg, U, { mapa, escala, geo, ceu = null, caverna = false }) { // escala = xz do mundo -> mapa de fundura
    this.r = renderer; this.cfg = cfg; this.cam = new THREE.PerspectiveCamera(); this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: false }); this.M = new THREE.Matrix4(); this.ondas = Array.from({ length: AN }, () => new THREE.Vector4(0, 0, -99, 0)); this.i = 0;
    this.u = { tRef: { value: this.rt.texture }, uM: { value: this.M }, tGeral: U.tGeral, tAlt: { value: mapa }, uMapa: { value: escala }, uTempo: U.uTempo, uSolDir: U.uSolDir, uSolCor: U.uSolCor, tCeu: { value: ceu?.tex ?? null }, uCeu: ceu ? ceu.mat.uniforms.uBrilho : { value: 0 }, ...(caverna ? LU : {}),
      uForca: { value: 1 }, uLig: { value: 1 }, uOndas: { value: 0.5 }, tSombra: { value: null }, uSombraM: { value: new THREE.Matrix4() }, uAneis: { value: this.ondas }, uAmb: { value: 1 } };
    const mat = new THREE.ShaderMaterial({ uniforms: this.u, defines: caverna ? { CAVERNA: 1 } : {}, transparent: true, premultipliedAlpha: true, toneMapped: false,
      vertexShader: 'uniform mat4 uM; varying vec3 vP; varying vec4 vR; void main(){ vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; vR=uM*p; gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: /* glsl */ `varying vec3 vP; varying vec4 vR; uniform sampler2D tRef,tGeral,tAlt,tCeu; uniform highp sampler2DShadow tSombra; uniform mat4 uSombraM; uniform vec4 uMapa; uniform float uTempo,uForca,uLig,uOndas,uCeu,uAmb; uniform vec3 uSolDir,uSolCor; uniform vec4 uAneis[${AN}];
        #ifdef CAVERNA
        ${GLSL_LUZ}
        uniform vec3 uFundo;
        #endif
        vec2 on(vec2 p){ return texture2D(tGeral,p).ba-.5; }
        // rede de luz no fundo: duas malhas de fios que se cruzam, vista atraves da agua (o fundo aparece deslocado pela inclinacao do olhar)
        float fioLuz(vec2 q){ float r=texture2D(tGeral,q).g; return 1.-smoothstep(0.,.085,abs(r-.5)); }
        float caustica(vec2 p,vec3 V,float prof){ vec2 q=p-V.xz/max(V.y,.35)*prof*.6; float a=fioLuz(q*.105+uTempo*vec2(.0065,.004)),b=fioLuz(q*.083-uTempo*vec2(.005,.0075)+.37); return (a*b*1.5+(a+b)*.16)*smoothstep(.05,.5,prof)*exp(-prof*.30); }
        // lampejos brancos miudos na crista das ondas
        float lampejo(vec2 p,vec2 s){ float g=texture2D(tGeral,p*vec2(.72,1.95)+s*.16+uTempo*vec2(.021,-.014)).g,h=texture2D(tGeral,p*.17-uTempo*.011).r; return .8*smoothstep(.705,.76,g)*smoothstep(.54,.66,h); }
        void main(){ vec2 p=vP.xz; vec3 V=cameraPosition-vP; float dist=length(V); V/=dist; vec4 mapa=texture2D(tAlt,p*uMapa.xy+uMapa.zw); float prof=max(-mapa.r,0.); vec2 mn=texture2D(tGeral,p*.013+uTempo*.002).rg;
          #ifdef CAVERNA
          // rio: o desenho das ondas desce com a correnteza, em duas fases que se revezam para nao esticar
          vec2 fl=mapa.gb; float vf=length(fl),fa=fract(uTempo*.45),fb=fract(uTempo*.45+.5),fm=abs(fa*2.-1.); vec2 pa=p-fl*(fa-.5)*2.2,pb=p-fl*(fb-.5)*2.2; vec2 s=mix(on(pa*.071+uTempo*vec2(.011,.006))+on(pa*.163-uTempo*vec2(.013,.017))*.75,on(pb*.071+uTempo*vec2(.011,.006))+on(pb*.163-uTempo*vec2(.013,.017))*.75,fm)+on(p*.41+uTempo*vec2(-.03,.022))*.42; s*=1.+.55*vf;
          #else
          vec2 s=on(p*.071+uTempo*vec2(.011,.006))*1.0+on(p*.163-uTempo*vec2(.013,.017))*.75+on(p*.41+uTempo*vec2(-.03,.022))*.42;
          #endif
          s*=uOndas*(.32+.9*mn.r)*smoothstep(0.,.7,prof+.12); float anel=0.,crista=0.,tinta=0.,rab=texture2D(tGeral,p*.37).g;
          for(int i=0;i<${AN};i++){ float t=uTempo-uAneis[i].z,w=uAneis[i].w; if(t<0.||t>3.4) continue; vec2 d=p-uAneis[i].xy; float r=length(d)+1e-3,ve=1.5+.55*min(w,2.6); if(r>ve*t+1.6) continue; float f=r-t*ve-.15,lg=1./max(1.,w*.8); float a=exp(-f*f*16.*lg*lg)*exp(-t*1.35)*w; s+=d/r*sin(f*15.*lg)*a*.62; anel+=a*smoothstep(.2,1.,cos(f*15.*lg));
            if(w>.35){ float vida=.55+.55*w,k=t/vida; if(k<1.){ float an=atan(d.y,d.x),tr=.05*sin(an*5.+w*40.)+.035*sin(an*11.-w*70.)+(rab-.5)*.22,falha=.5+.5*sin(an*3.+w*90.+k*2.); float gr=(.035+.05*min(w,2.))*(1.-k*.75); for(int q=0;q<2;q++){ float e=abs(r-(ve*t*(q==0?1.:.58)+.18)-tr); if(falha<k*1.25-.15||q==1&&w<.9) continue; crista=max(crista,1.-smoothstep(gr*.8,gr,e)); tinta=max(tinta,1.-smoothstep(gr+.035,gr+.05,e)); } } } }
          vec3 N=normalize(vec3(-s.x*.36,1.,-s.y*.36)); float nv=max(dot(N,V),.02); float F=.02+.98*pow(1.-nv,5.); F=mix(F,1.,.06);
          vec3 R=reflect(-V,N); R.y=abs(R.y);
          #ifdef CAVERNA
          vec3 ceu=uFundo*.35+vec3(.004,.007,.010);
          #else
          vec3 ceu=textureLod(tCeu,vec2(atan(R.z,R.x)*.15915494+.5,asin(clamp(R.y,-1.,1.))*.31830989+.5),0.).rgb*uCeu;
          #endif
          vec3 ref=ceu;
          if(uLig>.5){ vec2 uv=vR.xy/vR.w; vec2 o=N.xz*vec2(.42,.62)*min(1.,6./dist+.16); float b=.0035+.010*clamp(dist*.03,0.,1.)*uOndas; vec3 a=texture2D(tRef,uv+o).rgb*.4+texture2D(tRef,uv+o*1.12+vec2(0.,b)).rgb*.3+texture2D(tRef,uv+o*.88-vec2(0.,b)).rgb*.3; ref=mix(ceu,a,uForca); }
          #ifdef CAVERNA
          // so os pendentes: brilho de cada chama na agua e um pouco de luz espalhada no corpo escuro
          vec3 E=vec3(0.),bri=vec3(0.); for(int i=0;i<NL;i++){ vec3 l=uLP[i].xyz-vP; float d=length(l); if(d>ALC) continue; l/=d; float a=uLP[i].w*queda(d)*abertura(uLR[i].w,l.y); if(a<.01) continue; a*=sombraP(i,vP+vec3(0.,.04,0.),0.); vec3 H=normalize(V+l); float nh=max(dot(N,H),0.),dd=nh*nh*(.0022-1.)+1.; E+=uLCor*a*max(l.y,0.); bri+=uLCor*a*min(.0022/(3.1416*dd*dd)*.035,.9); }
          { float v=solB(vP+vec3(s.x,0.,s.y)*.25,0.); if(v>0.){ vec3 H=normalize(V+uSolL); float nh=max(dot(N,H),0.),dd=nh*nh*(.0030-1.)+1.; E+=uSolC*v*uSolL.y*.5; bri+=uSolC*v*min(.0030/(3.1416*dd*dd)*.0016,.055); } }
          F*=.62; float a=1.-exp(-prof*.27); vec3 corpo=mix(vec3(.05,.66,.80),vec3(.005,.31,.50),1.-exp(-prof*.55))*(min(E,vec3(2.2))*vec3(.13,.17,.19)+uFundo*2.1); corpo+=vec3(.05,.30,.27)*E*.05*max(s.x+s.y,0.); vec3 rede=caustica(p,V,prof)*vec3(.34,1.,.98)*(min(E,vec3(2.))*.20+uFundo*1.5)*(1.-F); vec3 c=corpo*a*(1.-F)+rede+ref*F*.97+bri*smoothstep(0.,.1,prof)+lampejo(p,s)*(min(E,vec3(2.))*.34+uFundo*1.4)*vec3(.86,1.,.96)*smoothstep(.1,.5,prof); float A=F+(1.-F)*a; float e2=clamp(anel*.20,0.,.6); c=mix(c,(E*.22+uFundo)*vec3(.9,.97,1.),e2); A=mix(A,1.,e2);
          // tracos de gibi: fios claros que descem com o rio, espuma recortada nas pedras e a crista das ondas da queda
          float ru=mix(texture2D(tGeral,pa*.105).g,texture2D(tGeral,pb*.105).g,fm),fio=(1.-smoothstep(.011,.017,abs(ru-.52)))*smoothstep(.35,1.4,vf)*smoothstep(.44,.52,rab); float bo=mapa.a*.36-.02+(rab-.5)*.17+.022*sin(uTempo*1.4+p.x*1.7+p.y),es=smoothstep(.02,.05,bo)*(1.-smoothstep(.13,.16,bo)),et=smoothstep(.13,.16,bo)*(1.-smoothstep(.19,.21,bo));
          vec3 giz=(min(E,vec3(1.6))*.30+uFundo*2.4)*vec3(.72,1.,.86)+vec3(.010,.030,.022); c=mix(c,vec3(.002,.010,.010),max(et*.6,tinta*.85)); A=mix(A,1.,max(et*.6,tinta*.85)); c=mix(c,giz*.55,fio*.55); A=mix(A,1.,fio*.55); c=mix(c,giz,max(es*.75,crista)); A=mix(A,1.,max(es*.75,crista)); float beira=smoothstep(.0,.045,prof); gl_FragColor=vec4(c*beira,A*beira); }
          #else
          vec4 sc=uSombraM*vec4(vP+vec3(s.x,0.,s.y)*.6,1.); sc.xyz/=sc.w; float luz=1.; if(max(abs(sc.x-.5),abs(sc.y-.5))<.5&&sc.z<1.) luz=texture(tSombra,vec3(sc.xy,sc.z-.002));
          F*=.72; float a=1.-exp(-prof*.62); vec3 corpo=mix(vec3(.10,.66,.60),vec3(.010,.30,.34),1.-exp(-prof*.50)); vec3 rede=caustica(p,V,prof)*vec3(.45,1.,.90)*(uAmb*.10+uSolCor*.055*luz)*(1.-F); corpo*=uAmb*.62+uSolCor*.085*luz*(1.+.8*pow(max(dot(-V,normalize(uSolDir*vec3(1.,.2,1.))),0.),3.)); corpo+=vec3(.03,.16,.13)*max(s.x+s.y,0.)*luz;
          vec3 H=normalize(V+uSolDir); float nh=max(dot(N,H),0.),al=.0034,dd=nh*nh*(al-1.)+1.; float esp=al/(3.1416*dd*dd)*.045*max(dot(N,uSolDir),0.)*luz*smoothstep(0.,.25,prof);
          float r1=texture2D(tGeral,p*.21+uTempo*.012).g,borda=prof*5.2-uTempo*.42+r1*2.4; float esp1=smoothstep(.62,.98,sin(borda*3.14159)*.5+.5)*exp(-prof*5.)*smoothstep(.40,.62,r1+.16*exp(-prof*9.))+smoothstep(.10,.0,prof)*.55*smoothstep(.35,.6,r1); float esp2=clamp(esp1+anel*.24,0.,.85);
          vec3 c=corpo*a*(1.-F)+rede+ref*F+uSolCor*min(esp,9.)+lampejo(p,s)*(uAmb*.25+uSolCor*.10*luz)*smoothstep(.1,.5,prof); float A=F+(1.-F)*a; vec3 fc=(uAmb*.75+uSolCor*.16*luz)*vec3(.93,.97,1.); c=mix(c,fc,esp2); A=mix(A,1.,esp2); c=mix(c,uAmb*vec3(.010,.055,.080),tinta*.8); A=mix(A,1.,tinta*.8); c=mix(c,fc*1.15,crista); A=mix(A,1.,crista); float beira=smoothstep(.0,.05,prof); gl_FragColor=vec4(c*beira,A*beira); }
          #endif` });
    this.malha = new THREE.Mesh(geo, mat); this.malha.layers.set(CAMADA.SEM_REFLEXO); this.malha.renderOrder = 10; this.malha.name = 'lago';
    this._e = new THREE.Vector3(); this._q = new THREE.Vector4(); this._c = new THREE.Vector4(); this._p = new THREE.Plane();
  }
  anel(x, z, t, f = 1) { this.ondas[this.i].set(x, z, t, f); this.i = (this.i + 1) % AN; }
  tamanho(L, A, k) { this.altTela = A; this.rt.setSize(Math.max(64, Math.round(L * k)), Math.max(64, Math.round(A * k))); }
  reflete(cena, cam, sol, particulas, poupa = false) { // poupa: refaz a imagem um quadro sim, outro nao (a matriz guardada mantem o reflexo no lugar)
    const c = this.cfg.reflexo; this.u.uForca.value = c.forca; this.u.uLig.value = c.ligado ? 1 : 0; this.u.uOndas.value = c.ondas * 2; if (sol) { this.u.tSombra.value = sol.shadow.map?.depthTexture ?? null; this.u.uSombraM.value = sol.shadow.matrix; } if (!c.ligado || (poupa && (this.nq = (this.nq ?? 0) + 1) % 2)) return;
    const v = this.cam, o = cam.matrixWorld, pos = this._e.setFromMatrixPosition(o); v.position.set(pos.x, -pos.y, pos.z);
    const d = new THREE.Vector3(0, 0, -1).transformDirection(o); d.y *= -1; v.up.set(0, 1, 0).transformDirection(o); v.up.y *= -1; v.lookAt(v.position.clone().add(d)); v.near = cam.near; v.far = cam.far; v.updateMatrixWorld(); v.projectionMatrix.copy(cam.projectionMatrix);
    this.M.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    // plano de corte obliquo na superficie da agua
    this._p.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -0.03, 0)).applyMatrix4(v.matrixWorldInverse); const P = v.projectionMatrix, e = P.elements, C = this._c.set(this._p.normal.x, this._p.normal.y, this._p.normal.z, this._p.constant), q = this._q;
    q.set((Math.sign(C.x) + e[8]) / e[0], (Math.sign(C.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); C.multiplyScalar(2 / C.dot(q)); e[2] = C.x; e[6] = C.y; e[10] = C.z + 1; e[14] = C.w; v.projectionMatrixInverse.copy(P).invert();
    v.layers.set(0); v.layers.enable(CAMADA.SO_REFLEXO); if (c.particulas) v.layers.enable(CAMADA.PARTICULAS); const px = particulas.uPix.value; particulas.uPix.value = px * this.rt.height / this.altTela;
    const s = LU.uSuave.value; this.r.setRenderTarget(this.rt); this.r.clear(); LU.uSuave.value = 0; this.r.render(cena, v); LU.uSuave.value = s; this.r.setRenderTarget(null); particulas.uPix.value = px;
  }
}
