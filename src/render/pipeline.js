// Pipeline de imagem: cena HDR -> velocidade -> luz volumetrica -> nevoa -> motion blur -> bloom -> color grading -> nitidez.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const passe = (uniforms, frag, defines = {}) => new THREE.ShaderMaterial({ uniforms, defines, vertexShader: VERT, fragmentShader: `varying vec2 vUv;\n${frag}`, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
const alvo = (type = THREE.HalfFloatType, o = {}) => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
const DEPTH = /* glsl */ `
uniform highp sampler2D tDepth; uniform mat4 uInvVP; uniform vec3 uCam;
vec3 mundo(vec2 uv,float d){ vec4 p=uInvVP*vec4(vec3(uv,d)*2.-1.,1.); return p.xyz/p.w; }`;

export const CAMADA = { SEM_REFLEXO: 1, PARTICULAS: 2, SOMBRA: 3, FIXA: 4, MOVEL: 5, SO_REFLEXO: 6 };

export class Pipeline {
  constructor(renderer, cfg, U, luzes) { // luzes = { LU, GLSL_LUZ } dos pendentes
    this.r = renderer; this.cfg = cfg; this.q = new FullScreenQuad(); this.escala = 1; this.tam = new THREE.Vector2(); this.moveis = []; this.lampioes = [];
    const V = (v) => ({ value: v }), M4 = () => V(new THREE.Matrix4());
    this.u = { tDepth: V(null), uInvVP: M4(), uVPant: M4(), uCam: V(new THREE.Vector3()), uTempo: U.uTempo, tGeral: U.tGeral, uSolDir: U.uSolDir, uSolCor: U.uSolCor };
    const u = this.u;
    this.vol = alvo(); this.vol2 = alvo(); this.comp = alvo(); this.blur = alvo(); this.ldr = alvo(THREE.UnsignedByteType);
    this.vel = alvo(THREE.HalfFloatType, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.mips = [];

    // --- velocidade dos objetos que se movem (pato, cata-vento, jangadas) ---
    this.velMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, blending: THREE.NoBlending,
      uniforms: { uVPant: u.uVPant, uMAnt: M4(), tOssosAnt: V(null), tDepth: u.tDepth, uPx: V(new THREE.Vector2()) },
      vertexShader: /* glsl */ `
        #include <common>
        #include <skinning_pars_vertex>
        uniform mat4 uVPant,uMAnt; varying vec4 vA,vB;
        #ifdef USE_SKINNING
          uniform highp sampler2D tOssosAnt;
          mat4 ossoAnt(float i){ int s=textureSize(tOssosAnt,0).x,j=int(i)*4; int x=j%s,y=j/s; return mat4(texelFetch(tOssosAnt,ivec2(x,y),0),texelFetch(tOssosAnt,ivec2(x+1,y),0),texelFetch(tOssosAnt,ivec2(x+2,y),0),texelFetch(tOssosAnt,ivec2(x+3,y),0)); }
        #endif
        void main(){ vec3 transformed=position; vec4 ant=vec4(position,1.);
          #ifdef USE_SKINNING
            vec4 b=bindMatrix*ant; ant=bindMatrixInverse*(ossoAnt(skinIndex.x)*b*skinWeight.x+ossoAnt(skinIndex.y)*b*skinWeight.y+ossoAnt(skinIndex.z)*b*skinWeight.z+ossoAnt(skinIndex.w)*b*skinWeight.w);
          #endif
          #include <skinbase_vertex>
          #include <skinning_vertex>
          vA=projectionMatrix*modelViewMatrix*vec4(transformed,1.); vB=uVPant*uMAnt*ant; gl_Position=vA; }`,
      fragmentShader: /* glsl */ `varying vec4 vA,vB; uniform highp sampler2D tDepth; uniform vec2 uPx;
        void main(){ if(texture2D(tDepth,gl_FragCoord.xy*uPx).r<gl_FragCoord.z-.0006) discard; gl_FragColor=vec4((vA.xy/vA.w-vB.xy/vB.w)*.5,1.,1.); }` });

    // --- luz volumetrica: marcha no raio lendo o mapa de sombra do sol ---
    this.volMat = passe({ ...u, tSombra: V(null), uSombraM: M4(), uDens: V(0.5), uForca: V(1), uG: V(0.7), uPoeira: V(0.6), uLamp: V(Array.from({ length: 4 }, () => new THREE.Vector4())), uLampCor: V(new THREE.Color(1, 0.55, 0.2)), uFrente: V(new THREE.Vector3()) }, /* glsl */ `
      ${DEPTH} uniform highp sampler2DShadow tSombra; uniform mat4 uSombraM; uniform sampler2D tGeral; uniform vec3 uSolDir,uSolCor,uLampCor,uFrente; uniform float uDens,uForca,uG,uPoeira,uTempo; uniform vec4 uLamp[4];
      float bayer(vec2 p){ ivec2 i=ivec2(mod(p,4.)); int k=i.x+i.y*4; int b[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(b[k])+.5)/16.; }
      void main(){ float d=texture2D(tDepth,vUv).r; vec3 P=mundo(vUv,d),D=P-uCam; float L=length(D); D/=L; float lin=L*dot(D,uFrente); float M=min(L,64.); float j=bayer(gl_FragCoord.xy);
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
      ${DEPTH} uniform sampler2D tGeral; uniform vec3 uFrente; uniform float uDens,uForca,uPoeira,uTempo; ${luzes.GLSL_LUZ}
      float bayer(vec2 p){ ivec2 i=ivec2(mod(p,4.)); int k=i.x+i.y*4; int b[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(b[k])+.5)/16.; }
      void main(){ float d=texture2D(tDepth,vUv).r; vec3 P=mundo(vUv,d),D=P-uCam; float L=length(D); D/=L; float lin=L*dot(D,uFrente),j=bayer(gl_FragCoord.xy); vec3 S=vec3(0.);
        for(int i=0;i<NL;i++){ vec3 q=uLP[i].xyz-uCam; float b=dot(q,D),h2=max(dot(q,q)-b*b,0.); if(h2>81.) continue; float R=sqrt(81.-h2),t0=max(0.,b-R),t1=min(L,b+R); if(t1<=t0) continue; float h=sqrt(h2+.10),A=atan((t0-b)/h),B=atan((t1-b)/h),s=0.;
          for(int k=0;k<PASSOS;k++){ float t=clamp(b+h*tan(mix(A,B,(float(k)+j)/float(PASSOS))),t0,t1); vec3 p=uCam+D*t,l=uLP[i].xyz-p; float r=length(l); float v=abertura(uLR[i].w,l.y/r)*smoothstep(9.,3.,r); if(v>.02&&p.y>-.1) v*=sombraP(i,p,0.); else v=0.;
            if(v>0.){ float n=textureLod(tGeral,p.xz*.055+vec2(p.y*.09,-p.y*.07)+uTempo*vec2(.004,.002),0.).r*textureLod(tGeral,p.zy*.08+uTempo*vec2(-.003,.0015),0.).g*4.; v*=mix(1.,clamp(n*n*.9,0.,2.4),uPoeira); } s+=v; }
          S+=uLCor*uLP[i].w*s/float(PASSOS)*(B-A)/h; }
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
      ${DEPTH} uniform sampler2D tCor,tVel; uniform mat4 uVPant; uniform float uForca,uMax,uAsp;
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      void main(){ vec4 v=texture2D(tVel,vUv); vec2 vel=v.xy; bool movel=v.z>.5; if(!movel){ vec4 a=uVPant*vec4(mundo(vUv,texture2D(tDepth,vUv).r),1.); vel=vUv-(a.xy/a.w*.5+.5); }
        vel*=uForca; float l=length(vel*vec2(uAsp,1.)); vel*=min(1.,uMax/max(l,1e-6)); vec3 c=texture2D(tCor,vUv).rgb; if(l<.0007){ gl_FragColor=vec4(c,1.); return; }
        vec3 s=c; float w=1.; float j=ign(gl_FragCoord.xy); for(int i=0;i<N;i++){ vec2 uv=vUv+vel*((float(i)+j)/float(N)-.5); bool m2=texture2D(tVel,uv).z>.5; float k=(m2==movel)?1.:(movel?.6:0.); s+=min(texture2D(tCor,uv).rgb,vec3(12.))*k; w+=k; }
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

    // --- saida: antisserrilhado (FXAA), nitidez, vinheta e grao, ja na resolucao da tela ---
    this.saida = passe({ tCor: V(null), uPx: V(new THREE.Vector2()), uNit: V(0.3), uVin: V(0.2), uGrao: V(0), uTempo: u.uTempo, uFxaa: V(1) }, /* glsl */ `uniform sampler2D tCor; uniform vec2 uPx; uniform float uNit,uVin,uGrao,uTempo,uFxaa;
      float h(vec2 p){ vec3 a=fract(vec3(p.xyx)*.1031); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
      void main(){ vec4 m=texture2D(tCor,vUv); vec4 n=texture2D(tCor,vUv+vec2(0,1)*uPx),s=texture2D(tCor,vUv-vec2(0,1)*uPx),e=texture2D(tCor,vUv+vec2(1,0)*uPx),o=texture2D(tCor,vUv-vec2(1,0)*uPx); vec3 c=m.rgb; float mx=max(m.a,max(max(n.a,s.a),max(e.a,o.a))),mn=min(m.a,min(min(n.a,s.a),min(e.a,o.a))); float ct=mx-mn;
        if(uFxaa>.5&&ct>max(.045,mx*.13)){ float nw=texture2D(tCor,vUv+vec2(-1,1)*uPx).a,ne=texture2D(tCor,vUv+uPx).a,sw=texture2D(tCor,vUv-uPx).a,se=texture2D(tCor,vUv+vec2(1,-1)*uPx).a; vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se)); float rd=max((nw+ne+sw+se)*.03125,.0078); d=clamp(d/(min(abs(d.x),abs(d.y))+rd),-8.,8.)*uPx;
          vec3 A=.5*(texture2D(tCor,vUv+d*(1./3.-.5)).rgb+texture2D(tCor,vUv+d*(2./3.-.5)).rgb),B=A*.5+.25*(texture2D(tCor,vUv-d*.5).rgb+texture2D(tCor,vUv+d*.5).rgb); float lb=dot(B,vec3(.299,.587,.114)); c=(lb<mn||lb>mx)?A:B; }
        else { float w=sqrt(clamp(min(mn,1.-mx)/max(mx,1e-3),0.,1.))*-uNit*.19; c=clamp((c+(n.rgb+s.rgb+e.rgb+o.rgb)*w)/(1.+4.*w),0.,1.); }
        vec2 q=vUv-.5; c*=1.-uVin*smoothstep(.12,.62,dot(q,q)*1.9); c+=(h(gl_FragCoord.xy+fract(uTempo)*517.)-.5)*(uGrao+.0039); gl_FragColor=vec4(c,1.); }`);
    this.corte = new THREE.Vector2();
  }

  nivel(n) {
    this.n = n; this.volMat.defines.PASSOS = n.passos; this.volMat.needsUpdate = true; this.volCav.defines.PASSOS = n.cone; this.volCav.needsUpdate = true; this.mbMat.defines.N = n.blur; this.mbMat.needsUpdate = true; this.saida.uniforms.uFxaa.value = n.msaa ? 0 : 1;
    this.cena?.dispose(); this.cena?.depthTexture?.dispose(); this.cena = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: n.msaa, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.mips.forEach((m) => m.dispose()); this.mips = Array.from({ length: n.bloom }, () => alvo()); this.tamanho(this.L || 4, this.A || 4);
  }
  tamanho(L, A) { // L, A = pixels do canvas
    this.L = L; this.A = A; if (!this.cena) return; const w = Math.max(2, Math.round(L * this.escala)), h = Math.max(2, Math.round(A * this.escala)); this.tam.set(w, h);
    for (const t of [this.cena, this.comp, this.blur, this.ldr]) t.setSize(w, h); this.vel.setSize(w >> 1, h >> 1); const v = this.n.vol; this.vol.setSize(Math.ceil(w / v), Math.ceil(h / v)); this.vol2.setSize(this.vol.width, this.vol.height);
    this.mips.forEach((m, i) => m.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))));
  }
  // registra um objeto que se move, para o motion blur certo
  movel(obj) { obj.traverse((o) => { if (!o.isMesh || o.name.startsWith('PatoLeve')) return; o.layers.enable(CAMADA.MOVEL); const m = { o, ant: new THREE.Matrix4().copy(o.matrixWorld), ossos: null }; this.moveis.push(m);
    o.onBeforeRender = (r, s, c, g, mat) => { if (mat !== this.velMat) return; mat.uniforms.uMAnt.value.copy(m.ant); mat.uniforms.tOssosAnt.value = m.ossos; mat.uniformsNeedUpdate = true; }; }); }
  _p(mat, rt) { this.r.setRenderTarget(rt); this.q.material = mat; this.q.render(this.r); }

  // corta o rastro quando a camera pula (troca de lugar)
  esquece() { this.ok = false; for (const m of this.moveis) { m.o.updateWorldMatrix(true, false); m.ant.copy(m.o.matrixWorld); } }
  render(cena, cam, sol, dt) { // sol = null na caverna
    const { r, u, cfg, n } = this, c = cfg; r.setRenderTarget(this.cena); r.clear(); r.render(cena, cam);
    u.tDepth.value = this.cena.depthTexture; const vp = (this._vp ??= new THREE.Matrix4()).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); u.uInvVP.value.copy(vp).invert(); u.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    const fr = cam.getWorldDirection(this._f ??= new THREE.Vector3()); if (!this.ok) { u.uVPant.value.copy(vp); this.ok = true; }
    const mb = c.motionBlur.ligado && c.motionBlur.forca > 0;
    if (mb) {
      for (const m of this.moveis) if (m.o.isSkinnedMesh && m.o.skeleton.boneTexture && !m.ossos) { const b = m.o.skeleton.boneTexture; m.ossos = new THREE.DataTexture(new Float32Array(b.image.data), b.image.width, b.image.height, b.format, b.type); m.ossos.needsUpdate = true; }
      this.velMat.uniforms.uPx.value.set(1 / this.vel.width, 1 / this.vel.height); const cm = cam.layers.mask, bg = cena.background, env = cena.environment; cam.layers.set(CAMADA.MOVEL); cena.overrideMaterial = this.velMat; cena.background = null; cena.environment = null;
      r.setRenderTarget(this.vel); r.setClearColor(0, 0); r.clear(); r.render(cena, cam); cena.overrideMaterial = null; cena.background = bg; cena.environment = env; cam.layers.mask = cm;
    }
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
    q = this.saida.uniforms; q.tCor.value = this.ldr.texture; q.uPx.value.set(1 / this.tam.x, 1 / this.tam.y); q.uNit.value = k.nitidez; q.uVin.value = k.ligado ? k.vinheta : 0; q.uGrao.value = k.ligado ? k.grao : 0; this._p(this.saida, null);
    // guarda o quadro para a velocidade do proximo
    u.uVPant.value.copy(vp); for (const m of this.moveis) { m.ant.copy(m.o.matrixWorld); if (m.ossos) { m.ossos.image.data.set(m.o.skeleton.boneTexture.image.data); m.ossos.needsUpdate = true; } }
  }
}
