// Ruido procedural: gera na GPU as texturas de superficie (cor + altura, normal + roughness + oclusao).
// Tudo e periodico, entao repete sem emenda. Mudar semente/oitavas no painel refaz tudo em milissegundos.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const GLSL_RUIDO = /* glsl */ `
uniform float uSemente, uDist, uContraste; uniform int uOit;
vec2 h22(vec2 p){ vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)+uSemente*.137); a+=dot(a,a.yzx+33.33); return fract((a.xx+a.yz)*a.zy); }
float h21(vec2 p){ vec3 a=fract(vec3(p.xyx)*.1031+uSemente*.071); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
float gG(vec2 i,vec2 f,vec2 o,vec2 per){ return dot(normalize(h22(mod(i+o,per))*2.-1.+1e-4),f-o); }
float gn(vec2 p,vec2 per){ vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);
  return 1.4*mix(mix(gG(i,f,vec2(0,0),per),gG(i,f,vec2(1,0),per),u.x),mix(gG(i,f,vec2(0,1),per),gG(i,f,vec2(1,1),per),u.x),u.y); }
float fbm(vec2 p,vec2 per){ float a=.5,s=0.; for(int i=0;i<8;i++){ if(i>=uOit) break; s+=a*gn(p,per); p=p*2.+per*.5; per*=2.; a*=.5; } return s; }
// celulas: x = distancia ate a borda, y = identidade
vec2 celula(vec2 p,vec2 per){ vec2 i=floor(p),f=p-i; float d1=9.,d2=9.,id=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y),c=mod(i+o,per); vec2 r=o+h22(c+3.7)*.86+.07-f; float d=dot(r,r); if(d<d1){d2=d1;d1=d;id=h21(c+9.1);} else if(d<d2) d2=d; }
  return vec2(sqrt(d2)-sqrt(d1),id); }
`;

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

// Cada superficie preenche: cor, h (altura 0..1) e rug (roughness de base).
const SUPERFICIES = {
  rocha: { forca: 5.5, corpo: /* glsl */ `
    float w=fbm(uv*vec2(3.),vec2(3.))*uDist;
    float camada=uv.y*9.+w*1.5+.35*gn(uv*vec2(2.,4.),vec2(2.,4.)); float fc=fract(camada),ic=mod(floor(camada),9.);
    float degrau=smoothstep(0.,.16,fc)*(1.-smoothstep(.74,1.,fc));
    vec2 cel=celula(vec2(uv.x*6.,uv.y*8.)+w*.6,vec2(6.,8.));
    float racha=smoothstep(.0,.10,cel.x); float fino=fbm(uv*vec2(18.,26.),vec2(18.,26.)); float gr=fbm(uv*70.,vec2(70.));
    h=.42*degrau+.20*mix(1.,racha,.75)+.26*fino+.09*gr+.12*h21(vec2(ic,5.));
    float faixa=h21(vec2(ic,11.));
    cor=mix(vec3(.55,.185,.075),vec3(.80,.36,.16),faixa); cor=mix(cor,vec3(.88,.56,.33),smoothstep(.78,.96,h21(vec2(ic,17.)))*.8);
    cor*=.80+.60*fino+.22*degrau; cor=mix(cor*.55,cor,mix(1.,racha,.6)); cor*=.93+.14*cel.y;
    rug=.80+.16*fino-.12*degrau;` },
  caverna: { forca: 6.5, corpo: /* glsl */ `
    // rocha de caverna: faces lascadas em dois tamanhos, grao mineral e fendas so em algumas manchas
    float w=fbm(uv*vec2(3.),vec2(3.))*uDist; vec2 a=celula(uv*vec2(5.)+w*.9,vec2(5.)),b=celula(uv*vec2(13.)+w*1.6+3.,vec2(13.)); float fino=fbm(uv*vec2(16.),vec2(16.)),gr=fbm(uv*72.,vec2(72.)),lisa=smoothstep(-.1,.35,gn(uv*3.+7.,vec2(3.)));
    float onde=smoothstep(.02,.34,gn(uv*2.+5.,vec2(2.))+.35*gn(uv*7.,vec2(7.))); float f1=mix(mix(.86,1.,smoothstep(.0,.20,a.x)),smoothstep(.0,.07,a.x),onde),f2=mix(1.,smoothstep(.0,.13,b.x),.25+.5*onde); vec2 q=fract(uv*5.+w*.9)-.5; float inc=dot(q,vec2(h21(vec2(a.y,2.)),h21(vec2(a.y,7.)))-.5);
    h=.30*a.y+.40*inc+.13*f1+.17*b.y*(1.-lisa*.6)+.06*f2+.30*fino+.09*gr+.02;
    cor=mix(vec3(.24,.225,.215),vec3(.46,.41,.355),clamp(.35+.5*a.y+.8*fino,0.,1.)); cor=mix(cor,vec3(.34,.37,.40),b.y*.35); cor=mix(cor,vec3(.55,.40,.25),smoothstep(.80,.97,b.y)*.45); cor*=mix(.55,1.,f1)*mix(.80,1.,f2); cor*=.90+.42*gr;
    rug=.74+.22*fino-.14*lisa;` },
  areia: { forca: 2.6, corpo: /* glsl */ `
    float w=fbm(uv*vec2(3.,4.),vec2(3.,4.))*uDist; float f=uv.y*22.+uv.x*3.+w*9.; float on=pow(.5+.5*sin(f*6.28318),1.5);
    float mas=smoothstep(-.15,.25,gn(uv*3.,vec2(3.))); float gr=fbm(uv*60.,vec2(60.)); vec2 ped=celula(uv*26.,vec2(26.)); float seixo=smoothstep(.18,.5,ped.x)*step(.90,ped.y);
    h=.34*on*mas+.16*gr+.42*seixo+.25*fbm(uv*5.,vec2(5.))+.2;
    cor=mix(vec3(.80,.51,.27),vec3(.93,.70,.43),clamp(.5+on*.35*mas+gr*.5,0.,1.)); cor=mix(cor,mix(vec3(.62,.33,.19),vec3(.80,.62,.46),h21(vec2(ped.y,3.))),seixo);
    rug=.90-.22*seixo+.06*gr;` },
  grama: { forca: 2.6, corpo: /* glsl */ `
    // relva: folhas soltas, cada uma com posicao, giro e tamanho sorteados, a mais alta por cima
    float s=0.,m=0.,pt=0.; vec2 on=vec2(fbm(uv*4.,vec2(4.)),fbm(uv.yx*4.+2.,vec2(4.)))*uDist;
    for(int k=0;k<6;k++){ float per=float(22+k*3); vec2 p=uv*per+float(k)*1.37+on*1.4,ic=floor(p),f=p-ic;
      for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y),c=mod(ic+o,per)+float(k)*31.; vec2 r=h22(c),q=h22(c+57.3); vec2 d=f-o-r; float a=q.x*6.28318; vec2 e=vec2(cos(a),sin(a)); float L=.75+.75*q.y,t=dot(d,e)/L,w=dot(d,vec2(-e.y,e.x))-(q.y-.5)*.5*t*t;
        if(t<0.||t>1.) continue; float l=(1.-smoothstep(.55,1.,abs(w)/(.105*(1.-t*.9)+.006))); float z=(.35+.65*t)*(.55+.45*r.y)*l; if(z>s){ s=z; m=q.x; pt=t; } } }
    float big=fbm(uv*3.,vec2(3.)); h=.62*s+.30*big+.2;
    cor=mix(vec3(.17,.27,.055),vec3(.34,.48,.10),clamp(s*1.05+big*.3,0.,1.)); cor=mix(cor,mix(vec3(.30,.46,.13),vec3(.50,.52,.15),m),.45*s); cor*=.92+.16*pt;
    rug=.88-.16*s;` },
  madeira: { forca: 3.6, corpo: /* glsl */ `
    float w=fbm(uv*vec2(2.,5.),vec2(2.,5.))*uDist; float an=gn(vec2(uv.x*2.+w*.4,uv.y*14.+w*2.5),vec2(2.,14.)); float veio=.5+.5*sin((an*3.+uv.y*10.)*6.28318);
    float fib=fbm(uv*vec2(8.,120.),vec2(8.,120.)); vec2 no=celula(uv*vec2(3.,5.)+vec2(0.,w*.4),vec2(3.,5.)); float racha=(1.-smoothstep(.0,.10,abs(gn(uv*vec2(3.,34.),vec2(3.,34.))-.02)))*smoothstep(.0,.35,gn(uv*4.,vec2(4.)));
    h=.32*veio+.36*fib+.35-.55*racha;
    cor=mix(vec3(.27,.135,.062),vec3(.60,.36,.185),clamp(.45+.35*veio+.7*fib,0.,1.)); cor*=1.-.55*racha; cor*=.86+.28*no.y;
    rug=.70+.20*fib+.10*racha-.10*veio;` },
};

const quadro = (uniforms, corpo, defines = {}) => new THREE.ShaderMaterial({ uniforms, defines, vertexShader: VERT, fragmentShader: `varying vec2 vUv;\n${corpo}`, depthTest: false, depthWrite: false, toneMapped: false });
const alvo = (tam, extra = {}) => new THREE.WebGLRenderTarget(tam, tam, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...extra });
const MIP = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 };

export class Forja {
  constructor(renderer, cfg, tam = 1024) {
    this.renderer = renderer; this.cfg = cfg; this.quad = new FullScreenQuad(); this.tex = {}; this.mats = {};
    this.u = { uSemente: { value: 1 }, uDist: { value: 0.5 }, uContraste: { value: 1 }, uOit: { value: 5 } };
    this.altura = alvo(tam, { type: THREE.HalfFloatType });
    for (const nome in SUPERFICIES) {
      this.tex[nome] = { cor: alvo(tam, MIP), nrm: alvo(tam, MIP) };
      const corpo = `${GLSL_RUIDO}
      void main(){ vec2 uv=vUv; float h=0.,rug=.8; vec3 cor=vec3(.5);
        ${SUPERFICIES[nome].corpo}
        h=clamp((h-.4)*uContraste+.4,0.,1.);
        #ifdef ROUGH
          gl_FragColor=vec4(rug,h,0.,1.);
        #else
          gl_FragColor=vec4(sqrt(clamp(cor,0.,1.)),h);
        #endif
      }`;
      this.mats[nome] = [quadro(this.u, corpo), quadro(this.u, corpo, { ROUGH: 1 })];
    }
    this.matN = quadro({ tH: { value: this.altura.texture }, uPx: { value: 1 / tam }, uF: { value: 4 } }, /* glsl */ `
      uniform sampler2D tH; uniform float uPx,uF; float H(vec2 o){ return texture2D(tH,vUv+o*uPx).g; }
      void main(){
        vec2 g=vec2(H(vec2(1,0))-H(vec2(-1,0)),H(vec2(0,1))-H(vec2(0,-1)))*.5+vec2(H(vec2(3,0))-H(vec2(-3,0)),H(vec2(0,3))-H(vec2(0,-3)))*.125;
        vec3 n=normalize(vec3(-g*uF*8.,1.)); vec4 c=texture2D(tH,vUv); float viz=0.;
        for(int i=0;i<8;i++){ float a=float(i)*.785; vec2 d=vec2(cos(a),sin(a)); viz+=max(H(d*7.)-c.g,0.)+max(H(d*18.)-c.g,0.)*.7; }
        gl_FragColor=vec4(n.xy*.5+.5,c.r,clamp(1.-viz*.42,.25,1.)); }`);
    // ruido de uso geral: rg = campos suaves (manchas, vento, poeira) · ba = inclinacao das ondas da agua
    this.geral = alvo(512, MIP);
    this.matG = quadro(this.u, `${GLSL_RUIDO}
      float onda(vec2 p){ float s=0.,a=.5; vec2 per=vec2(5.); p*=5.; for(int i=0;i<4;i++){ s+=a*(1.-abs(gn(p,per))*1.6); p=p*2.; per*=2.; a*=.46; } return s; }
      void main(){ float e=1./512.; vec2 g=vec2(onda(vUv+vec2(e,0))-onda(vUv-vec2(e,0)),onda(vUv+vec2(0,e))-onda(vUv-vec2(0,e)));
        gl_FragColor=vec4(.5+.9*fbm(vUv*4.,vec2(4.)),.5+.9*fbm(vUv*9.,vec2(9.)),clamp(.5-g*4.2,0.,1.)); }`);
    this.refazer();
  }
  _pinta(mat, rt) { this.renderer.setRenderTarget(rt); this.quad.material = mat; this.quad.render(this.renderer); }
  refazer() {
    const r = this.renderer, c = this.cfg.ruido, antes = r.getRenderTarget();
    this.u.uSemente.value = c.semente; this.u.uOit.value = c.ligado ? Math.round(c.oitavas) : 1;
    this.u.uDist.value = c.ligado ? c.distorcao : 0; this.u.uContraste.value = c.ligado ? c.contraste : 0;
    for (const nome in SUPERFICIES) {
      this._pinta(this.mats[nome][0], this.tex[nome].cor); this._pinta(this.mats[nome][1], this.altura);
      this.matN.uniforms.uF.value = SUPERFICIES[nome].forca; this._pinta(this.matN, this.tex[nome].nrm);
    }
    this._pinta(this.matG, this.geral); r.setRenderTarget(antes);
  }
}
