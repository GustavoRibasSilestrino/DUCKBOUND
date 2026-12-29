// Pipeline de imagem: cena HDR -> velocidade -> luz volumetrica -> nevoa -> motion blur -> bloom -> color grading -> suavizador temporal -> nitidez.
// A cena e desenhada na resolucao que a placa aguenta (tam); o suavizador junta os ultimos quadros na resolucao da tela (L x A), por isso a imagem fica limpa.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const passe = (uniforms, frag, defines = {}) => new THREE.ShaderMaterial({ uniforms, defines, vertexShader: VERT, fragmentShader: `varying vec2 vUv;\n${frag}`, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
const alvo = (type = THREE.HalfFloatType, o = {}) => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
const DEPTH = /* glsl */ `
uniform highp sampler2D tDepth; uniform mat4 uInvVP; uniform vec3 uCam;
vec3 mundo(vec2 uv,float d){ vec4 p=uInvVP*vec4(vec3(uv,d)*2.-1.,1.); return p.xyz/p.w; }`;

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

export const CAMADA = { SEM_REFLEXO: 1, PARTICULAS: 2, SOMBRA: 3, FIXA: 4, MOVEL: 5, SO_REFLEXO: 6, ANTES: 7 }; // ANTES: solido e grande, desenha a profundidade primeiro para nao pintar o que fica escondido

export class Pipeline {
  constructor(renderer, cfg, U, luzes) { // luzes = { LU, GLSL_LUZ } dos pendentes
    this.r = renderer; this.cfg = cfg; this.q = new FullScreenQuad(); this.escala = 1; this.tam = new THREE.Vector2(); this.moveis = []; this.lampioes = [];
    const V = (v) => ({ value: v }), M4 = () => V(new THREE.Matrix4());
    this.u = { tDepth: V(null), uInvVP: M4(), uVPant: M4(), uCam: V(new THREE.Vector3()), uTempo: U.uTempo, tGeral: U.tGeral, uSolDir: U.uSolDir, uSolCor: U.uSolCor, uJit: V(new THREE.Vector2()), uQuadro: V(0) };
    const u = this.u;
    this.vol = alvo(); this.vol2 = alvo(); this.comp = alvo(); this.blur = alvo(); this.ldr = alvo(THREE.UnsignedByteType); this.hist = [alvo(), alvo()]; this.quadro = 0;
    this.vel = alvo(THREE.HalfFloatType, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.mips = [];

    // --- velocidade dos objetos que se movem (pato, cata-vento, jangadas) ---
    this.velMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, blending: THREE.NoBlending,
      uniforms: { uVPant: u.uVPant, uMAnt: M4(), tOssosAnt: V(null), tDepth: u.tDepth, uJit: u.uJit, uPx: V(new THREE.Vector2()) },
      vertexShader: /* glsl */ `
        #include <common>
        #include <skinning_pars_vertex>
        uniform mat4 uVPant,uMAnt; varying vec4 vA,vB;
        #ifdef USE_SKINNING
          uniform highp sampler2D tOssosAnt;
          mat4 ossoAnt(float i){ int s=textureSize(tOssosAnt,0).x,j=int(i)*4; int x=j%s,y=j/s; return mat4(texelFetch(tOssosAnt,ivec2(x,y),0),texelFetch(tOssosAnt,ivec2(x+1,y),0),texelFetch(tOssosAnt,ivec2(x+2,y),0),texelFetch(tOssosAnt,ivec2(x+3,y),0)); }
        #endif
        void main(){ vec3 transformed=position; vec4 ant=uMAnt*vec4(position,1.);
          #ifdef USE_SKINNING
            vec4 b=bindMatrix*vec4(position,1.); ant=(ossoAnt(skinIndex.x)*b*skinWeight.x+ossoAnt(skinIndex.y)*b*skinWeight.y+ossoAnt(skinIndex.z)*b*skinWeight.z+ossoAnt(skinIndex.w)*b*skinWeight.w); // os ossos ja estao no mundo: a matriz do pato nao entra de novo
          #endif
          #include <skinbase_vertex>
          #include <skinning_vertex>
          vA=projectionMatrix*modelViewMatrix*vec4(transformed,1.); vB=uVPant*ant; gl_Position=vA; }`,
      fragmentShader: /* glsl */ `varying vec4 vA,vB; uniform highp sampler2D tDepth; uniform vec2 uPx,uJit;
        void main(){ if(texture2D(tDepth,gl_FragCoord.xy*uPx).r<gl_FragCoord.z-.0006) discard; gl_FragColor=vec4((vA.xy/vA.w-vB.xy/vB.w)*.5-uJit,1.,1.); }` });

    // --- luz volumetrica: marcha no raio lendo o mapa de sombra do sol ---
    this.volMat = passe({ ...u, tSombra: V(null), uSombraM: M4(), uDens: V(0.5), uForca: V(1), uG: V(0.7), uPoeira: V(0.6), uLamp: V(Array.from({ length: 4 }, () => new THREE.Vector4())), uLampCor: V(new THREE.Color(1, 0.55, 0.2)), uFrente: V(new THREE.Vector3()) }, /* glsl */ `
      ${DEPTH} uniform highp sampler2DShadow tSombra; uniform mat4 uSombraM; uniform sampler2D tGeral; uniform vec3 uSolDir,uSolCor,uLampCor,uFrente; uniform float uDens,uForca,uG,uPoeira,uTempo,uQuadro; uniform vec4 uLamp[4];
      float bayer(vec2 p){ ivec2 i=ivec2(mod(p,4.)); int k=i.x+i.y*4; int b[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(b[k])+.5)/16.; }
      void main(){ float d=texture2D(tDepth,vUv).r; vec3 P=mundo(vUv,d),D=P-uCam; float L=length(D); D/=L; float lin=L*dot(D,uFrente); float M=min(L,64.); float j=fract(bayer(gl_FragCoord.xy)+uQuadro*.618034);
        float acc=0.,cheio=1e-4,T=1.,dt=M/float(PASSOS);
        for(int i=0;i<PASSOS;i++){ float t=(float(i)+j)*dt; vec3 p=uCam+D*t; vec4 s=uSombraM*vec4(p,1.); vec3 c=s.xyz/s.w; float v=1.;
          vec2 b=abs(c.xy-.5); if(max(b.x,b.y)<.5&&c.z<1.) v=mix(texture(tSombra,vec3(c.xy,c.z-.0012)),1.,smoothstep(.44,.5,max(b.x,b.y)));
          float n=texture2D(tGeral,p.xz*.028+vec2(p.y*.061,-p.y*.043)+uTempo*vec2(.006,.003)).r*texture2D(tGeral,p.zy*.043+uTempo*vec2(-.004,.002)).g*4.;
          float de=uDens*.030*exp(-max(p.y,0.)*.075)*mix(1.,clamp(n,0.,2.6),uPoeira); acc+=v*T*de*dt; cheio+=T*de*dt; T*=exp(-de*dt); }
        float mu=dot(D,uSolDir),g=uG; float hg=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.0796; float iso=.055; float lz=acc/cheio; vec3 L1=uSolCor*acc*(min(hg,1.1)+iso)*1.5*(.25+.95*lz*lz)*uForca; // quanto mais sombra no caminho, mais escuro: destaca os feixes
        L1/=1.+dot(L1,vec3(.2126,.7152,.0722))*.55;
        for(int i=0;i<4;i++){ vec3 q=uCam-uLamp[i].xyz; float b=dot(q,D),h=sqrt(max(dot(q,q)-b*b,.02)); L1+=uLampCor*uLamp[i].w*(atan((M+b)/h)-atan(b/h))/h*.045*uForca*(.4+uDens); }
        gl_FragColor=vec4(L1,min(lin,900.)); }`, { PASSOS: 20 });
    // --- luz volumetrica da caverna: cada pendente e integrado pelo angulo (amostras onde o brilho esta), lendo as sombras dele ---
    this.volCav = passe({ ...u, ...luzes.LU, uDens: V(0.5), uForca: V(1), uPoeira: V(0.6), uFrente: V(new THREE.Vector3()) }, /* glsl */ `
      ${DEPTH} uniform sampler2D tGeral; uniform vec3 uFrente; uniform float uDens,uForca,uPoeira,uTempo,uQuadro; ${luzes.GLSL_LUZ}
      uniform vec4 uRaioP[11],uRaioD[11];
      float bayer(vec2 p){ ivec2 i=ivec2(mod(p,4.)); int k=i.x+i.y*4; int b[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(b[k])+.5)/16.; }
      void main(){ float d=texture2D(tDepth,vUv).r; vec3 P=mundo(vUv,d),D=P-uCam; float L=length(D); D/=L; float lin=L*dot(D,uFrente),j=fract(bayer(gl_FragCoord.xy)+uQuadro*.618034); vec3 S=vec3(0.);
        for(int i=0;i<NL;i++){ vec3 q=uLP[i].xyz-uCam; float b=dot(q,D),h2=max(dot(q,q)-b*b,0.); if(h2>81.) continue; float R=sqrt(81.-h2),t0=max(0.,b-R),t1=min(L,b+R); if(t1<=t0) continue; float h=sqrt(h2+.10),A=atan((t0-b)/h),B=atan((t1-b)/h),s=0.;
          for(int k=0;k<PASSOS;k++){ float t=clamp(b+h*tan(mix(A,B,(float(k)+j)/float(PASSOS))),t0,t1); vec3 p=uCam+D*t,l=uLP[i].xyz-p; float r=length(l); float v=abertura(uLR[i].w,l.y/r)*smoothstep(9.,3.,r); if(v>.02&&p.y>-.1) v*=sombraP(i,p,0.); else v=0.;
            if(v>0.){ float n=textureLod(tGeral,p.xz*.055+vec2(p.y*.09,-p.y*.07)+uTempo*vec2(.004,.002),0.).r*textureLod(tGeral,p.zy*.08+uTempo*vec2(-.003,.0015),0.).g*4.; v*=mix(1.,clamp(n*n*.9,0.,2.4),uPoeira); } s+=v; }
          S+=uLCor*uLP[i].w*s/float(PASSOS)*(B-A)/h; }
        // o sol que entra pelo buraco do teto, em duas partes: um ar claro bem ralo dentro do poco de luz...
        if(uSolA.w>0.){ vec3 q=uCam-uSolA.xyz; float dl=dot(D,uSolL),ql=dot(q,uSolL),aolongo=smoothstep(.55,.97,abs(dl)); vec3 dp=D-uSolL*dl,qp=q-uSolL*ql; float a=max(dot(dp,dp),1e-5),b=dot(qp,dp),R=uSolA.w-.1,h=b*b-a*(dot(qp,qp)-R*R); if(h>0.){ h=sqrt(h); float t0=max(0.,(-b-h)/a),t1=min(L,(-b+h)/a); if(D.y<0.) t1=min(t1,(uCam.y+.1)/-D.y); else if(D.y>0.) t1=min(t1,max(uSolA.y+3.-uCam.y,0.)/D.y);
          if(t1>t0){ float s=0.,dt=(t1-t0)/float(PASSOS*2); for(int k=0;k<PASSOS*2;k++){ float t=t0+(float(k)+j)*dt; vec3 p=uCam+D*t; float ra=length(qp+dp*t)/uSolA.w,v=1.-smoothstep(.10,.92,ra); if(v>.01) v*=solB(p,0.); if(v>0.){ float n=textureLod(tGeral,p.xz*.05+vec2(p.y*.05,-p.y*.04)+uTempo*vec2(.004,.002),0.).r*textureLod(tGeral,p.zy*.07+uTempo*vec2(-.003,.0015),0.).g*4.; v*=mix(1.,clamp(n*n*.9,0.,2.4),uPoeira*.8)*(.22+.78*smoothstep(-1.,14.,p.y)); } s+=v; } S+=uSolC*s*dt*mix(.50,.08,aolongo); } }
          // ...e os feixes: cada um e um cilindro macio que alarga e enfraquece ate o chao. A soma ao longo do olhar tem conta exata, entao nao faz grao
          for(int i=0;i<11;i++){ vec3 l=uRaioD[i].xyz,w=uCam-uRaioP[i].xyz; float bb=dot(D,l),den=max(1.-bb*bb,.02),dd=dot(D,w),e=dot(l,w),t=(bb*e-dd)/den,s=(e-bb*dd)/den; if(s<-5.||s>24.) continue; float g=uRaioP[i].w+.050*max(s,0.); vec3 k=w+D*t-l*s; float x=dot(k,k)/(g*g); if(x>5.) continue; vec3 p=uRaioP[i].xyz+l*s; float la=g/sqrt(den),ve=clamp(.5+.55*t/la,0.,1.)*clamp(.5+.55*(L-t)/la,0.,1.)*smoothstep(-.2,1.6,p.y)*smoothstep(-5.,-1.5,s); if(ve<=0.) continue; ve*=solB(p,0.); if(ve<=0.) continue;
            float vida=.72+.28*sin(uTempo*(.21+.05*float(i))+float(i)*2.1); S+=uSolC*mix(vec3(1.,1.45,2.1),vec3(1.),smoothstep(0.,11.,s))*uRaioD[i].w*vida*exp(-x)*exp(-max(s,0.)*.050)*ve*la*uRaioP[i].w/g*mix(8.5,.5,aolongo); } }
        S*=uDens*uForca*.0062; S/=1.+dot(S,vec3(.2126,.7152,.0722))*.8; gl_FragColor=vec4(S,min(lin,900.)); }`, { PASSOS: 5 });
    this.volBlur = passe({ tA: V(null), uPx: V(new THREE.Vector2()) }, /* glsl */ `uniform sampler2D tA; uniform vec2 uPx;
      void main(){ vec4 c=texture2D(tA,vUv); vec3 s=vec3(0.); float w=0.; for(int y=0;y<4;y++) for(int x=0;x<4;x++){ vec4 k=texture2D(tA,vUv+(vec2(x,y)-1.5+.5)*uPx); float q=exp(-abs(k.a-c.a)/(c.a*.06+.15)); s+=k.rgb*q; w+=q; } gl_FragColor=vec4(s/max(w,1e-3),c.a); }`);

    // --- composicao: nevoa de altura + luz volumetrica com ampliacao guiada pela profundidade ---
    this.compMat = passe({ ...u, tCena: V(null), tVol: V(null), uVolPx: V(new THREE.Vector2()), uFrente: V(new THREE.Vector3()), uNev: V(0.4), uNevCor: V(new THREE.Color()), uVolLig: V(1), uLonge: V(0), uPx: V(new THREE.Vector2()) }, /* glsl */ `
      ${DEPTH} uniform sampler2D tCena,tVol; uniform vec2 uVolPx,uPx; uniform float uLonge; uniform vec3 uFrente,uNevCor,uSolDir,uSolCor; uniform float uNev,uVolLig;
      void main(){ vec3 c=texture2D(tCena,vUv).rgb; float d=texture2D(tDepth,vUv).r; vec3 P=mundo(vUv,d),D=P-uCam; float L=length(D); D/=L; float lin=min(L*dot(D,uFrente),900.); float mu=max(dot(D,uSolDir),0.);
        // longe fica macio, como fundo pintado: so os pontos distantes sao borrados, e so com vizinhos tambem distantes
        float lg=uLonge*smoothstep(17.,46.,lin); if(lg>.02){ vec3 s=c; float w=1.; for(int i=0;i<8;i++){ float a=float(i)*2.4+1.; vec2 q=vUv+vec2(cos(a),sin(a))*uPx*sqrt(float(i)+.7)*2.3*lg; float e=texture2D(tDepth,q).r,k=step(d-(1.-d)*.45,e); s+=min(texture2D(tCena,q).rgb,vec3(9.))*k; w+=k; } c=s/w; }
        if(d<.99999&&uNev>0.){ float k=.055; float h=abs(D.y)<1e-3?1.:(1.-exp(-k*D.y*L))/(k*D.y*L); float f=1.-exp(-uNev*.0062*max(L-9.,0.)*exp(-k*max(uCam.y,0.))*clamp(h,0.,3.)); vec3 nc=uNevCor*(.78+.10*D.y)+uSolCor*(.05*pow(mu,6.)+.06*pow(mu,40.)); c=mix(c,nc,clamp(f,0.,.94)); }
        if(uVolLig>.5){ vec2 q=vUv/uVolPx-.5,i=floor(q),f=q-i; vec3 s=vec3(0.); float w=0.; for(int y=0;y<2;y++) for(int x=0;x<2;x++){ vec2 o=vec2(x,y); vec4 k=texture2D(tVol,(i+o+.5)*uVolPx); vec2 b=mix(1.-f,f,o); float e=(b.x*b.y+.002)/(.02+abs(k.a-lin)/(lin*.08+.1)); s+=k.rgb*e; w+=e; } c+=s/w; }
        gl_FragColor=vec4(min(c,vec3(60.)),1.); }`);

    // --- motion blur: reconstroi a velocidade da camera pela profundidade; objetos moveis usam a velocidade propria ---
    this.mbMat = passe({ ...u, tCor: V(null), tVel: V(null), uForca: V(0.5), uMax: V(0.03), uAsp: V(1.7) }, /* glsl */ `
      ${DEPTH} uniform sampler2D tCor,tVel; uniform mat4 uVPant; uniform vec2 uJit; uniform float uForca,uMax,uAsp,uQuadro;
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      void main(){ vec4 v=texture2D(tVel,vUv); vec2 vel=v.xy; bool movel=v.z>.5; if(movel) vel*=.6; else { vec4 a=uVPant*vec4(mundo(vUv,texture2D(tDepth,vUv).r),1.); vel=vUv-uJit-(a.xy/a.w*.5+.5); }
        vel*=uForca; float l=length(vel*vec2(uAsp,1.)); vel*=min(1.,uMax/max(l,1e-6)); vec3 c=texture2D(tCor,vUv).rgb; if(l<.0007){ gl_FragColor=vec4(c,1.); return; }
        vec3 s=c; float w=1.; float j=ign(gl_FragCoord.xy+5.588238*uQuadro); for(int i=0;i<N;i++){ vec2 uv=vUv+vel*((float(i)+j)/float(N)-.5); bool m2=texture2D(tVel,uv).z>.5; float k=(m2==movel)?1.:(movel?.6:0.); s+=min(texture2D(tCor,uv).rgb,vec3(12.))*k; w+=k; }
        gl_FragColor=vec4(s/w,1.); }`, { N: 9 });

    // --- bloom: reducao de 13 amostras e volta em tenda ---
    this.desce = passe({ tA: V(null), uPx: V(new THREE.Vector2()), uLim: V(1), uPrim: V(0) }, /* glsl */ `uniform sampler2D tA; uniform vec2 uPx; uniform float uLim,uPrim; 
      vec3 S(float x,float y){ return texture2D(tA,vUv+vec2(x,y)*uPx).rgb; } float lu(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
      vec3 corta(vec3 c){ float b=max(c.r,max(c.g,c.b)); float s=clamp(b-uLim+.5,0.,1.); s=s*s*.5; return c*max(s,b-uLim)/max(b,1e-4); }
      void main(){ vec3 a=S(-2.,2.),b=S(0.,2.),c=S(2.,2.),d=S(-2.,0.),e=S(0.,0.),f=S(2.,0.),g=S(-2.,-2.),h=S(0.,-2.),i=S(2.,-2.),j=S(-1.,1.),k=S(1.,1.),l=S(-1.,-1.),m=S(1.,-1.);
        if(uPrim>.5){ vec3 g0=corta((j+k+l+m)*.25),g1=corta((a+b+d+e)*.25),g2=corta((b+c+e+f)*.25),g3=corta((d+e+g+h)*.25),g4=corta((e+f+h+i)*.25); float w0=.5/(1.+lu(g0)),w1=.125/(1.+lu(g1)),w2=.125/(1.+lu(g2)),w3=.125/(1.+lu(g3)),w4=.125/(1.+lu(g4)); gl_FragColor=vec4((g0*w0+g1*w1+g2*w2+g3*w3+g4*w4)/(w0+w1+w2+w3+w4),1.); }
        else gl_FragColor=vec4(e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125,1.); }`);
    this.sobe = passe({ tA: V(null), uPx: V(new THREE.Vector2()), uPeso: V(1) }, /* glsl */ `uniform sampler2D tA; uniform vec2 uPx; uniform float uPeso; vec3 S(float x,float y){ return texture2D(tA,vUv+vec2(x,y)*uPx).rgb; }
      void main(){ gl_FragColor=vec4((S(0.,0.)*4.+(S(-1.,0.)+S(1.,0.)+S(0.,1.)+S(0.,-1.))*2.+S(-1.,-1.)+S(1.,-1.)+S(-1.,1.)+S(1.,1.))/16.*uPeso,1.); }`);
    this.sobe.blending = THREE.CustomBlending; this.sobe.blendSrc = THREE.OneFactor; this.sobe.blendDst = THREE.OneFactor; this.sobe.transparent = true;

    // --- color grading + curva de filme ---
    this.corMat = passe({ tCor: V(null), tBloom: V(null), uBloom: V(0), uExp: V(1), uTemp: V(0), uTinta: V(0), uContr: V(1), uSat: V(1), uVib: V(0), uSomb: V(new THREE.Color()), uMeio: V(new THREE.Color()), uLuz: V(new THREE.Color()), uCurva: V(0), uAb: V(0), uLig: V(1) }, /* glsl */ `
      uniform sampler2D tCor,tBloom; uniform float uBloom,uExp,uTemp,uTinta,uContr,uSat,uVib,uAb,uLig; uniform vec3 uSomb,uMeio,uLuz; uniform int uCurva;
      vec3 aces(vec3 v){ const mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); v=A*v; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return clamp(B*v,0.,1.); }
      vec3 agx(vec3 c){ const mat3 I=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104),O=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
        c=I*c; c=clamp((log2(max(c,1e-10))+12.47393)/16.5,0.,1.); vec3 x2=c*c,x4=x2*x2; c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232; c=O*c; return pow(max(c,0.),vec3(2.2)); }
      vec3 neutro(vec3 c){ float x=min(c.r,min(c.g,c.b)); float o=x<.08?x-6.25*x*x:.04; c-=o; float p=max(c.r,max(c.g,c.b)); if(p<.76) return c; float n=1.-.0576/(p+.24-.76); c*=n/p; float g=1.-1./(.15*(p-n)+1.); return mix(c,vec3(n),g); }
      void main(){ vec3 c; if(uAb>0.){ vec2 d=(vUv-.5); d*=dot(d,d)*uAb*8.; c=vec3(texture2D(tCor,vUv+d).r,texture2D(tCor,vUv).g,texture2D(tCor,vUv-d).b); } else c=texture2D(tCor,vUv).rgb;
        c+=texture2D(tBloom,vUv).rgb*uBloom; c*=uExp;
        if(uLig>.5){ c*=vec3(1.+uTemp*.32,1.+uTinta*-.2+uTemp*.02,1.-uTemp*.38); float l=dot(c,vec3(.2126,.7152,.0722)); c=max(vec3(0.),mix(vec3(l),c,uSat)); c=pow(c/.18,vec3(uContr))*.18; }
        c=uCurva==0?aces(c*1.25):(uCurva==1?agx(c*1.3):neutro(c)); c=clamp(c,0.,1.);
        if(uLig>.5){ float l=dot(c,vec3(.2126,.7152,.0722)),mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b)); c=mix(vec3(l),c,1.+uVib*(1.-(mx-mn)/max(mx,1e-3))); c=clamp(c,0.,1.); 
          vec3 g=pow(c,vec3(1./2.2)); float gl=dot(g,vec3(.3333)); float s=1.-smoothstep(0.,.55,gl),h=smoothstep(.45,1.,gl); g+=(uSomb-.5)*.42*s*(1.-g)+(uMeio-.5)*.40*(1.-s)*(1.-h)*g+(uLuz-.5)*.36*h*g; c=pow(clamp(g,0.,1.),vec3(2.2)); }
        c=mix(c*12.92,1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055,step(.0031308,c)); gl_FragColor=vec4(c,dot(c,vec3(.299,.587,.114))); }`);

    // --- suavizador temporal com ampliacao: a camera treme menos de um pixel por quadro e cada pixel da tela junta as amostras dos ultimos quadros. ---
    // O passado e buscado onde o ponto estava (velocidade) e so vale se combinar com a vizinhanca de agora, senao deixaria rastro. alfa = quantas amostras ja juntou, mais 32 se era um objeto movel:
    // onde o pato acabou de passar (ou de chegar) o passado e de outra coisa e e jogado fora, e a borda e alisada na direcao dela (gr) ate juntar amostras.
    this.taa = passe({ ...u, tCor: V(null), tVel: V(null), tHist: V(null), uIn: V(new THREE.Vector2()), uOut: V(new THREE.Vector2()), uTem: V(0) }, /* glsl */ `
      ${DEPTH} uniform sampler2D tCor,tVel,tHist; uniform mat4 uVPant; uniform vec2 uJit,uIn,uOut; uniform float uTem;
      vec3 ycc(vec3 c){ return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25))); } vec3 rgb(vec3 y){ float t=y.x-y.z; return vec3(t+y.y,y.x+y.z,t-y.y); }
      vec3 passado(vec2 uv){ vec2 p=uv*uOut,c=floor(p-.5)+.5,f=p-c; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2; vec2 a=(c-1.)/uOut,b=(c+w2/w)/uOut,d=(c+2.)/uOut;
        vec4 s=vec4(texture2D(tHist,vec2(b.x,a.y)).rgb,1.)*w.x*w0.y+vec4(texture2D(tHist,vec2(a.x,b.y)).rgb,1.)*w0.x*w.y+vec4(texture2D(tHist,b).rgb,1.)*w.x*w.y+vec4(texture2D(tHist,vec2(d.x,b.y)).rgb,1.)*w3.x*w.y+vec4(texture2D(tHist,vec2(b.x,d.y)).rgb,1.)*w.x*w3.y; return max(s.rgb/s.a,vec3(0.)); }
      void main(){ vec2 ps=(vUv+uJit)*uIn,c0=floor(ps),f=ps-c0-.5,esc=uOut/uIn; ivec2 ic=ivec2(c0),lim=ivec2(uIn)-1,di=ic; vec3 s=vec3(0.),g=vec3(0.),m1=vec3(0.),m2=vec3(0.); vec2 gr=vec2(0.); float w=1e-5,wg=0.,perto=0.,dm=2.;
        for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ ivec2 q=clamp(ic+ivec2(x,y),ivec2(0),lim); vec3 c=ycc(texelFetch(tCor,q,0).rgb); vec2 o=vec2(x,y)-f; float k=exp(-2.29*dot(o*esc,o*esc)),kg=exp(-.95*dot(o,o)); s+=c*k; w+=k; perto=max(perto,k); g+=c*kg; wg+=kg; m1+=c; m2+=c*c; gr+=c.x*vec2(x,y)*vec2(2-abs(y),2-abs(x)); if(((x+y)&1)==0){ float d=texelFetch(tDepth,q,0).r; if(d<dm){ dm=d; di=q; } } }
        s/=w; g/=wg; m1/=9.; vec3 dp=sqrt(max(m2/9.-m1*m1,vec3(0.)));
        vec2 uvd=(vec2(di)+.5)/uIn,vel; vec4 v=texture2D(tVel,uvd); bool mv=v.z>.5; if(mv) vel=v.xy; else { vec4 a=uVPant*vec4(mundo(uvd,dm),1.); vel=uvd-uJit-(a.xy/a.w*.5+.5); }
        vec2 uh=vUv-vel; float anda=length(vel*uOut),N=0.; vec3 h=g; if(uTem>.5&&uh.x>0.&&uh.y>0.&&uh.x<1.&&uh.y<1.){ N=texelFetch(tHist,ivec2(uh*uOut),0).a; bool ma=N>=32.; if(ma) N-=32.; h=ycc(passado(uh)); vec3 cx=dp*mix(1.7,1.,clamp(anda*.12,0.,1.))+.004,e=h-m1,r=abs(e)/cx; float mr=max(r.x,max(r.y,r.z)); if(mr>1.){ h=m1+e/mr; N/=1.+min(mr-1.,3.)*.35; } if(ma!=mv) N=0.; }
        perto=max(perto,.06); float mg=length(gr); if(N<4.&&mg>.05){ vec2 b=vUv+uJit,t=vec2(-gr.y,gr.x)/mg/uIn; vec3 l=.25*(texture2D(tCor,b+t*.7).rgb+texture2D(tCor,b-t*.7).rgb+texture2D(tCor,b+t*2.).rgb+texture2D(tCor,b-t*2.).rgb); g=mix(g,ycc(l),smoothstep(.05,.25,mg)); }
        vec3 c=mix(g,s,clamp((N-.6)*.3,0.,1.)); if(N<.01){ h=c; perto=.35; } N=min(N,mix(15.,8.,clamp(anda*.06,0.,1.))); gl_FragColor=vec4(clamp(rgb(mix(h,c,perto/(N+perto))),0.,1.),N+perto+(mv?32.:0.)); }`);

    // --- saida: nitidez, vinheta e grao, na resolucao da tela ---
    this.saida = passe({ tCor: V(null), uPx: V(new THREE.Vector2()), uNit: V(0.3), uVin: V(0.2), uGrao: V(0), uTempo: u.uTempo }, /* glsl */ `uniform sampler2D tCor; uniform vec2 uPx; uniform float uNit,uVin,uGrao,uTempo;
      float h(vec2 p){ vec3 a=fract(vec3(p.xyx)*.1031); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); } float lu(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
      void main(){ vec3 c=texture2D(tCor,vUv).rgb,n=texture2D(tCor,vUv+vec2(0,1)*uPx).rgb,s=texture2D(tCor,vUv-vec2(0,1)*uPx).rgb,e=texture2D(tCor,vUv+vec2(1,0)*uPx).rgb,o=texture2D(tCor,vUv-vec2(1,0)*uPx).rgb; float lm=lu(c),ln=lu(n),ls=lu(s),le=lu(e),lo=lu(o),mx=max(lm,max(max(ln,ls),max(le,lo))),mn=min(lm,min(min(ln,ls),min(le,lo)));
        float w=sqrt(clamp(min(mn,1.-mx)/max(mx,1e-3),0.,1.))*-uNit*.19; c=clamp((c+(n+s+e+o)*w)/(1.+4.*w),0.,1.);
        vec2 q=vUv-.5; c*=1.-uVin*smoothstep(.12,.62,dot(q,q)*1.9); c+=(h(gl_FragCoord.xy+fract(uTempo)*517.)-.5)*(uGrao+.0039); gl_FragColor=vec4(c,1.); }`);
    this.soFundo = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  }

  nivel(n) {
    this.n = n; this.volMat.defines.PASSOS = n.passos; this.volMat.needsUpdate = true; this.volCav.defines.PASSOS = n.cone; this.volCav.needsUpdate = true; this.mbMat.defines.N = n.blur; this.mbMat.needsUpdate = true;
    this.cena?.dispose(); this.cena?.depthTexture?.dispose(); this.cena = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: n.msaa, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.mips.forEach((m) => m.dispose()); this.mips = Array.from({ length: n.bloom }, () => alvo()); this.tamanho(this.L || 4, this.A || 4);
  }
  tamanho(L, A) { // L, A = pixels do canvas
    if (L !== this.L || A !== this.A) this.tem = false; this.L = L; this.A = A; if (!this.cena) return; const lh = this.n.taa ? L : 4, ah = this.n.taa ? A : 4; for (const h of this.hist) if (h.width !== lh || h.height !== ah) { h.setSize(lh, ah); this.tem = false; } const w = Math.max(2, Math.round(L * this.escala)), h = Math.max(2, Math.round(A * this.escala)); this.tam.set(w, h);
    for (const t of [this.cena, this.comp, this.blur, this.ldr]) t.setSize(w, h); this.vel.setSize(w, h); const v = this.n.vol; this.vol.setSize(Math.ceil(w / v), Math.ceil(h / v)); this.vol2.setSize(this.vol.width, this.vol.height);
    this.mips.forEach((m, i) => m.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))));
  }
  // registra um objeto que se move, para o motion blur certo
  movel(obj) { obj.traverse((o) => { if (!o.isMesh || o.name.startsWith('PatoLeve')) return; o.layers.enable(CAMADA.MOVEL); const m = { o, ant: new THREE.Matrix4().copy(o.matrixWorld), ossos: null }; this.moveis.push(m);
    o.onBeforeRender = (r, s, c, g, mat) => { if (mat !== this.velMat) return; mat.uniforms.uMAnt.value.copy(m.ant); mat.uniforms.tOssosAnt.value = m.ossos; mat.uniformsNeedUpdate = true; }; }); }
  _p(mat, rt) { this.r.setRenderTarget(rt); this.q.material = mat; this.q.render(this.r); }

  // corta o rastro quando a camera pula (troca de lugar)
  esquece() { this.ok = this.tem = false; for (const m of this.moveis) { m.o.updateWorldMatrix(true, false); m.ant.copy(m.o.matrixWorld); } }
  render(cena, cam, sol, dt) { // sol = null na caverna
    const { r, u, cfg, n } = this, c = cfg, pj = cam.projectionMatrix.elements, p8 = pj[8], p9 = pj[9]; cam.updateMatrixWorld(); const vp = (this._vp ??= new THREE.Matrix4()).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (n.taa) { const i = (this.quadro = (this.quadro + 1) % 240) % (this.escala < 0.8 ? 24 : 12) + 1, x = (halton(i, 2) - 0.5) / this.tam.x, y = (halton(i, 3) - 0.5) / this.tam.y; u.uJit.value.set(x, y); u.uQuadro.value = this.quadro % 8; pj[8] -= x * 2; pj[9] -= y * 2; } else { u.uJit.value.set(0, 0); u.uQuadro.value = 0; }
    r.setRenderTarget(this.cena); r.clear(); const mk = cam.layers.mask;
    if (this.antes !== false) { const bg = cena.background; cena.background = null; cena.overrideMaterial = this.soFundo; cam.layers.set(CAMADA.ANTES); r.render(cena, cam); cam.layers.mask = mk; cena.overrideMaterial = null; cena.background = bg; r.autoClearDepth = false; }
    r.render(cena, cam); r.autoClearDepth = true;
    u.tDepth.value = this.cena.depthTexture; u.uInvVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); u.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    const fr = cam.getWorldDirection(this._f ??= new THREE.Vector3()); if (!this.ok) { u.uVPant.value.copy(vp); this.ok = true; }
    const mb = c.motionBlur.ligado && c.motionBlur.forca > 0;
    if (mb || n.taa) {
      for (const m of this.moveis) if (m.o.isSkinnedMesh && m.o.skeleton.boneTexture && !m.ossos) { const b = m.o.skeleton.boneTexture; m.ossos = new THREE.DataTexture(new Float32Array(b.image.data), b.image.width, b.image.height, b.format, b.type); m.ossos.needsUpdate = true; }
      this.velMat.uniforms.uPx.value.set(1 / this.vel.width, 1 / this.vel.height); const cm = cam.layers.mask, bg = cena.background, env = cena.environment; cam.layers.set(CAMADA.MOVEL); cena.overrideMaterial = this.velMat; cena.background = null; cena.environment = null;
      r.setRenderTarget(this.vel); r.setClearColor(0, 0); r.clear(); r.render(cena, cam); cena.overrideMaterial = null; cena.background = bg; cena.environment = env; cam.layers.mask = cm;
    }
    pj[8] = p8; pj[9] = p9;
    const vo = c.volumetrica, usaV = vo.ligado && vo.forca > 0 && (!sol || sol.shadow.map?.depthTexture);
    if (usaV) { const vm = sol ? this.volMat : this.volCav, q = vm.uniforms; if (sol) { q.tSombra.value = sol.shadow.map.depthTexture; q.uSombraM.value.copy(sol.shadow.matrix); q.uG.value = vo.foco; this.lampioes.forEach((l, i) => i < 4 && q.uLamp.value[i].copy(l)); } q.uDens.value = vo.densidade; q.uForca.value = vo.forca; q.uPoeira.value = vo.poeira; q.uFrente.value.copy(fr);
      this._p(vm, this.vol); this.volBlur.uniforms.tA.value = this.vol.texture; this.volBlur.uniforms.uPx.value.set(1 / this.vol.width, 1 / this.vol.height); this._p(this.volBlur, this.vol2); }
    let q = this.compMat.uniforms; q.tCena.value = this.cena.texture; q.tVol.value = this.vol2.texture; q.uVolPx.value.set(1 / this.vol.width, 1 / this.vol.height); q.uFrente.value.copy(fr); q.uNev.value = c.nevoa.ligado ? c.nevoa.densidade : 0; q.uNevCor.value.set(c.nevoa.cor); q.uVolLig.value = usaV ? 1 : 0; q.uLonge.value = c.nevoa.ligado ? c.nevoa.longe : 0; q.uPx.value.set(1 / this.tam.x, 1 / this.tam.y); this._p(this.compMat, this.comp);
    let img = this.comp;
    if (mb) { q = this.mbMat.uniforms; q.tCor.value = img.texture; q.tVel.value = this.vel.texture; q.uForca.value = c.motionBlur.forca * Math.min(1.5, (1 / 60) / Math.max(dt, 1e-3)); q.uMax.value = c.motionBlur.maximo; q.uAsp.value = this.L / this.A; this._p(this.mbMat, this.blur); img = this.blur; }
    const b = c.bloom, usaB = b.ligado && b.forca > 0;
    if (usaB) { q = this.desce.uniforms; let src = img; q.uLim.value = b.limiar; this.mips.forEach((m, i) => { q.tA.value = src.texture; q.uPx.value.set(1 / src.width, 1 / src.height); q.uPrim.value = i ? 0 : 1; this._p(this.desce, m); src = m; });
      const ac = r.autoClear; r.autoClear = false; q = this.sobe.uniforms; for (let i = this.mips.length - 1; i > 0; i--) { const a = this.mips[i]; q.tA.value = a.texture; q.uPx.value.set(1 / a.width, 1 / a.height); q.uPeso.value = b.raio * 1.15; this._p(this.sobe, this.mips[i - 1]); } r.autoClear = ac; }
    const k = c.cor; q = this.corMat.uniforms; q.tCor.value = img.texture; q.tBloom.value = this.mips[0].texture; q.uBloom.value = usaB ? b.forca * 0.42 : 0; q.uExp.value = k.exposicao; q.uTemp.value = k.temperatura; q.uTinta.value = k.tinta; q.uContr.value = k.contraste; q.uSat.value = k.saturacao; q.uVib.value = k.vibracao;
    const crua = (alvo_, hex) => { const v = parseInt(hex.slice(1), 16); alvo_.setRGB(((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, THREE.LinearSRGBColorSpace); }; crua(q.uSomb.value, k.sombras); crua(q.uMeio.value, k.meios); crua(q.uLuz.value, k.luzes);
    q.uCurva.value = { ACES: 0, AgX: 1, Neutra: 2 }[k.curva] ?? 0; q.uAb.value = k.ligado ? k.aberracao : 0; q.uLig.value = k.ligado ? 1 : 0; this._p(this.corMat, this.ldr);
    let fim = this.ldr; if (n.taa) { const [ant, novo] = this.hist; q = this.taa.uniforms; q.tCor.value = this.ldr.texture; q.tVel.value = this.vel.texture; q.tHist.value = ant.texture; q.uIn.value.copy(this.tam); q.uOut.value.set(this.L, this.A); q.uTem.value = this.tem ? 1 : 0; this._p(this.taa, novo); this.hist.reverse(); this.tem = true; fim = novo; }
    q = this.saida.uniforms; q.tCor.value = fim.texture; q.uPx.value.set(1 / fim.width, 1 / fim.height); q.uNit.value = k.nitidez; q.uVin.value = k.ligado ? k.vinheta : 0; q.uGrao.value = k.ligado ? k.grao : 0; this._p(this.saida, null);
    // guarda o quadro para a velocidade do proximo
    u.uVPant.value.copy(vp); for (const m of this.moveis) { m.ant.copy(m.o.matrixWorld); if (m.ossos) { m.ossos.image.data.set(m.o.skeleton.boneTexture.image.data); m.ossos.needsUpdate = true; } }
  }
}
