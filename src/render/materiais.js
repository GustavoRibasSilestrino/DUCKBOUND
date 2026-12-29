// Materiais do mundo: MeshStandardMaterial do three com a superficie trocada pelo ruido procedural da Forja.
// modos: 'terreno' (areia + grama + rocha), 'rocha' e 'caverna' (triplanar no mundo), 'uv' (madeira, usa a UV do modelo), 'metal' (ferro, aco, ouro e esmalte, triplanar)
import * as THREE from 'three';
import { acende } from './pendentes.js';

export const U = { // uniforms compartilhados por todos os materiais
  uTempo: { value: 0 }, uNormal: { value: 1 }, uRMin: { value: 0.4 }, uRMax: { value: 1 }, uRLig: { value: 1 }, uMolhado: { value: 0.7 }, uOcl: { value: 1 }, uEsc: { value: 1 },
  tGeral: { value: null }, uVento: { value: new THREE.Vector2(1, 0.35) }, uSolDir: { value: new THREE.Vector3(0, 1, 0) }, uSolCor: { value: new THREE.Color(1, 1, 1) }, uPato: { value: new THREE.Vector3() },
};

const PARS_F = /* glsl */ `
varying vec3 vMundo; varying vec3 vMundoN; varying float vAO; varying vec3 vTom;
uniform float uTempo,uNormal,uRMin,uRMax,uRLig,uMolhado,uOcl,uEsc; uniform sampler2D tGeral;
struct Sup { vec3 cor; vec3 n; float r; float ao; };
vec3 lin(vec3 c){ return c*c; }
vec3 nrm(vec4 t){ vec2 g=(t.xy*2.-1.)*uNormal; return vec3(g,sqrt(max(1.-dot(g,g),.04))); }
// amostra plana no chao, com duas escalas misturadas para esconder a repeticao
Sup plana(sampler2D tc,sampler2D tn,vec2 p,float mix2,vec2 dx,vec2 dy,vec3 N){
  vec4 c=textureGrad(tc,p,dx,dy),n=textureGrad(tn,p,dx,dy); vec2 q=mat2(.8,.6,-.6,.8)*p*.43; vec4 c2=textureGrad(tc,q,dx*.43,dy*.43),n2=textureGrad(tn,q,dx*.43,dy*.43);
  float k=clamp(mix2+(c2.a-c.a)*1.2,0.,1.); c=mix(c,c2,k); n=mix(n,n2,k); vec3 t=nrm(n);
  return Sup(lin(c.rgb),normalize(vec3(N.x+t.x,N.y,N.z-t.y)),n.b,n.a);
}
Sup triplanar(sampler2D tc,sampler2D tn,vec3 p,vec3 N,float esc){
  vec3 w=pow(abs(N),vec3(5.)); w/=w.x+w.y+w.z; vec3 q=p*esc; vec4 c=vec4(0.),n; vec3 nn=vec3(0.); float r=0.,ao=0.; vec3 dx=dFdx(q),dy=dFdy(q);
  if(w.x>.02){ vec4 k=textureGrad(tc,q.zy,dx.zy,dy.zy); n=textureGrad(tn,q.zy,dx.zy,dy.zy); c+=k*w.x; vec3 t=nrm(n); nn+=w.x*vec3(N.x,N.y+t.y,N.z+t.x); r+=n.b*w.x; ao+=n.a*w.x; }
  if(w.z>.02){ vec4 k=textureGrad(tc,q.xy,dx.xy,dy.xy); n=textureGrad(tn,q.xy,dx.xy,dy.xy); c+=k*w.z; vec3 t=nrm(n); nn+=w.z*vec3(N.x+t.x,N.y+t.y,N.z); r+=n.b*w.z; ao+=n.a*w.z; }
  if(w.y>.02){ vec4 k=textureGrad(tc,q.xz,dx.xz,dy.xz); n=textureGrad(tn,q.xz,dx.xz,dy.xz); c+=k*w.y; vec3 t=nrm(n); nn+=w.y*vec3(N.x+t.x,N.y,N.z+t.y); r+=n.b*w.y; ao+=n.a*w.y; }
  return Sup(lin(c.rgb),normalize(nn),r,ao);
}
float gMolhado; float gR; float gAO; float gMetal; vec3 gN;
float curva(vec3 N){ return length(fwidth(N))/max(length(fwidth(vMundo)),1e-4); } // quanto a superficie dobra: acha as quinas para o desgaste
// luz em degraus suaves, como tinta: mexe no quanto ilumina, nao na cor
vec3 degraus(vec3 luz,vec3 cor){ float k=dot(luz,vec3(.3,.59,.11))/(dot(cor,vec3(.3,.59,.11))+.015); if(k<1e-4) return luz; float e=log2(k)*1.15,f=floor(e),q=exp2((f+smoothstep(.30,.70,e-f))/1.15); return luz*mix(1.,q/k,.72); }
`;
const PARS_V = /* glsl */ `
varying vec3 vMundo; varying vec3 vMundoN; varying float vAO; varying vec3 vTom; attribute float ao;
#ifdef COM_TOM
attribute vec3 tom;
#endif
#ifdef SOLTA
uniform vec3 uDesl,uCasa;
#endif
`;
const MUNDO_V = /* glsl */ `
{ vec4 wp=vec4(transformed,1.); vec3 wn=objectNormal;
#ifdef USE_INSTANCING
  wp=instanceMatrix*wp; mat3 im=mat3(instanceMatrix); wn/=vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2])); wn=im*wn;
#endif
  wp=modelMatrix*wp; vMundo=wp.xyz;
#ifdef SOLTA
  vMundo-=uDesl-uCasa;
#endif
  vMundoN=normalize(mat3(modelMatrix)*wn); vAO=ao; vTom=vec3(1.);
#ifdef COM_TOM
  vTom=tom;
#endif
}`;

const CORPO = {
  terreno: /* glsl */ `
    vec3 N=normalize(vMundoN); vec2 mp=vMundo.xz; vec4 mac=texture2D(tGeral,mp*.011); vec4 mac2=texture2D(tGeral,mp*.047);
    float incl=N.y; float perto=vMundo.y;
    float pRocha=1.-smoothstep(.70,.84,incl+(mac2.r-.5)*.14);
    float pGrama=smoothstep(.22,.75,perto+(mac.r-.5)*1.6+(mac2.g-.5)*1.1)*(1.-smoothstep(2.4,4.4,perto+(mac.g-.5)*3.2)); pGrama*=smoothstep(.80,.92,incl);
    pGrama=smoothstep(.30,.62,pGrama*(.62+.76*mac.g));
    vec2 ps=mp*.17*uEsc,pg=mp*.30*uEsc; vec2 dxs=dFdx(ps),dys=dFdy(ps),dxg=dFdx(pg),dyg=dFdy(pg); Sup s=Sup(vec3(0.),vec3(0.),0.,0.); float tot=0.;
    float a=(1.-pRocha)*(1.-pGrama); if(a>.01){ Sup k=plana(tAreiaC,tAreiaN,ps,mac2.r*.8,dxs,dys,N); k.cor*=mix(vec3(.86,.74,.66),vec3(1.10,1.04,.98),mac.r); s.cor+=k.cor*a; s.n+=k.n*a; s.r+=k.r*a; s.ao+=k.ao*a; }
    a=(1.-pRocha)*pGrama; if(a>.01){ Sup k=plana(tGramaC,tGramaN,pg,mac2.g*.8,dxg,dyg,N); k.cor*=mix(vec3(.72,.92,.62),vec3(1.35,1.16,.80),mac.r); s.cor+=k.cor*a; s.n+=k.n*a; s.r+=k.r*a; s.ao+=k.ao*a; }
    if(pRocha>.01){ Sup k=triplanar(tRochaC,tRochaN,vMundo+vec3(0.,(mac.r-.5)*2.4,0.),N,.105*uEsc); k.cor*=mix(.86,1.14,mac2.r); s.cor+=k.cor*pRocha; s.n+=k.n*pRocha; s.r+=k.r*pRocha; s.ao+=k.ao*pRocha; }
    // faixa molhada na margem e causticas no fundo raso
    gMolhado=(1.-smoothstep(.04,.42,vMundo.y+(mac2.g-.5)*.25))*uMolhado; float fundo=smoothstep(.0,-.5,vMundo.y);
    s.cor*=mix(1.,.52,gMolhado); s.r=mix(s.r,.16,gMolhado*(1.-fundo)*.9); s.n=normalize(mix(s.n,N,gMolhado*.55));
    if(fundo>.01){ vec4 c1=texture2D(tGeral,mp*.10+uTempo*vec2(.012,.008)),c2=texture2D(tGeral,mp*.13-uTempo*vec2(.010,.013)); float ca=1.-abs(c1.g+c2.g-1.)*5.5; s.cor*=mix(vec3(1.),vec3(.62,.86,.80),fundo)*(1.+1.5*fundo*pow(clamp(ca,0.,1.),3.)*smoothstep(-3.6,-.4,vMundo.y)); }`,
  rocha: /* glsl */ `
    vec3 N=normalize(vMundoN); vec4 mac=texture2D(tGeral,vMundo.xz*.021+vMundo.y*.013); Sup s=triplanar(tRochaC,tRochaN,vMundo+vec3(0.,(mac.r-.5)*1.6,0.),N,.125*uEsc); s.cor*=mix(.84,1.18,mac.g);
    float topo=smoothstep(.72,.93,N.y+(mac.r-.5)*.3); s.cor=mix(s.cor,vec3(.80,.50,.27)*(.75+.5*mac.g),topo*.55); s.r=mix(s.r,.92,topo*.5);
    gMolhado=(1.-smoothstep(.05,.55,vMundo.y+(mac.g-.5)*.4))*uMolhado; s.cor*=mix(1.,.55,gMolhado); s.r=mix(s.r,.18,gMolhado*.85);`,
  caverna: /* glsl */ `
    vec3 N=normalize(vMundoN); vec4 mac=texture2D(tGeral,vMundo.xz*.019+vMundo.y*vec2(.015,.011)),mac2=texture2D(tGeral,vMundo.zx*.061+vMundo.y*vec2(.043,.037)); Sup s=triplanar(tCavC,tCavN,vMundo+vec3(0.,(mac.r-.5)*1.2,0.),N,.17*uEsc);
    s.cor*=mix(vec3(.62,.86,.86),vec3(1.16,1.10,.80),smoothstep(.3,.7,mac.g)); s.cor*=mix(.74,1.10,smoothstep(-1.,4.5,vMundo.y+mac2.r*2.)); // mais escuro embaixo, como sombra pintada
    // musgo: cobre o que olha para cima, com a borda recortada e uma linha escura embaixo dela
    float mu=N.y+(mac2.r-.5)*.55+(mac2.g-.5)*.35,musgo=smoothstep(.70,.76,mu)*smoothstep(-.02,.12,vMundo.y),orla=smoothstep(.58,.69,mu)*(1.-musgo)*smoothstep(-.02,.12,vMundo.y); vec4 tu=texture2D(tGeral,vMundo.xz*.33+vMundo.y*.2); float tufo=smoothstep(.40,.62,tu.g)*.5+smoothstep(.52,.60,texture2D(tGeral,vMundo.zx*.71).r)*.5;
    float trilha=smoothstep(.44,.60,mac2.g+(mac.r-.5)*.8)*smoothstep(1.6,.9,vMundo.y); vec3 verde=mix(vec3(.050,.135,.050),vec3(.190,.330,.075),tufo); verde=mix(verde,vec3(.115,.115,.080)*(.8+.5*tufo),trilha*.75); s.cor*=1.-.45*orla; s.cor=mix(s.cor,verde,musgo*.94); s.r=mix(s.r,.95,musgo); s.n=normalize(mix(s.n,N+vec3(tu.r-.5,0.,tu.g-.5)*.55,musgo*.85)); s.ao=mix(s.ao,1.,musgo*.5);
    float fio=smoothstep(.62,.72,texture2D(tGeral,vec2(dot(vMundo.xz,vec2(.17,.13)),vMundo.y*.010)).g+(mac.r-.5)*.25)*(1.-musgo)*step(N.y,.6); s.cor=mix(s.cor,vec3(.045,.120,.085),fio*.55); // limo escorrido na parede
    gMolhado=max(1.-smoothstep(.02,.30,vMundo.y+(mac2.g-.5)*.24),fio*.7)*uMolhado; float fundo=smoothstep(.0,-.4,vMundo.y); s.cor*=mix(1.,.42,gMolhado); s.r=mix(s.r,.16,gMolhado*(1.-fundo)*.9); s.n=normalize(mix(s.n,N,gMolhado*.4*(1.-fio*.6))); s.cor*=mix(vec3(1.),vec3(.40,.86,.70),fundo);`,
  metal: /* glsl */ `
    vec3 N=normalize(vMundoN); Sup s=triplanar(tFerC,tFerN,vMundo+vec3(.31,.17,.05),N,.95); float gasto=smoothstep(9.,42.,curva(N)); float fe=smoothstep(.58,.84,s.r);
    #if METAL==0
      fe=clamp(fe*(1.25-.35*vAO)+(1.-vAO)*.25,0.,1.)*(1.-gasto*.75); s.cor=mix(mix(s.cor,vec3(.115,.108,.104),.35),s.cor,fe)*mix(.75,1.,s.ao); s.cor=mix(s.cor,vec3(.50,.47,.44),gasto*.65); s.r=mix(mix(.50,s.r,fe),.30,gasto*.6); gMetal=1.-fe*.92;
    #elif METAL==1
      fe*=.42*(1.-gasto); s.cor=mix(vec3(.44,.435,.43)*mix(.62,1.12,s.ao),s.cor,fe); s.cor=mix(s.cor,vec3(.74,.72,.70),gasto*.7); s.r=mix(mix(.34+.20*s.r,.85,fe),.20,gasto*.6); gMetal=1.-fe*.8;
    #elif METAL==2
      s.cor=mix(vec3(1.,.60,.16),vec3(1.,.76,.33),s.ao)*mix(.70,1.,1.-fe*.6); s.r=mix(.24,.52,s.r); s.n=normalize(mix(N,s.n,.55)); gMetal=1.;
    #else
      fe=smoothstep(.30,.75,fe+gasto*.8); s.cor=mix(vec3(.34,.030,.022),vec3(.20,.16,.14),fe); s.r=mix(.32,.60,fe); gMetal=fe*.8;
    #endif
    s.cor*=mix(vec3(.80),vec3(1.12),vTom.r); gMolhado=0.;`,
  uv: /* glsl */ `
    vec3 N=normalize(vMundoN); vec4 c=texture2D(tMadC,vUv),t=texture2D(tMadN,vUv); vec3 k=nrm(t); vec3 q0=dFdx(vMundo),q1=dFdy(vMundo); vec2 s0=dFdx(vUv),s1=dFdy(vUv);
    vec3 a1=cross(q1,N),a0=cross(N,q0); vec3 T=a1*s0.x+a0*s1.x,B=a1*s0.y+a0*s1.y; float d=max(dot(T,T),dot(B,B)); float e=d==0.?0.:inversesqrt(d);
    Sup s=Sup(lin(c.rgb),normalize(T*e*k.x+B*e*k.y+N*k.z),t.b,t.a);
    #ifdef GASTA
      float gasto=smoothstep(8.,38.,curva(N)); s.cor*=mix(.55,1.45,vTom.r)*mix(vec3(1.08,1.,.90),vec3(.92,1.,1.10),fract(vTom.r*7.3)); s.cor=mix(s.cor,s.cor*1.9+vec3(.055,.042,.028),gasto*.70); float suj=1.-smoothstep(.15,.75,vAO); s.cor*=mix(vec3(1.),vec3(.42,.36,.32),suj*.85); s.r=mix(s.r,.94,suj);
    #endif
    #ifdef LISA
      s.cor=mix(vec3(.40,.235,.105),vec3(.62,.41,.21),clamp(s.cor.r*2.6,0.,1.))*mix(.85,1.1,t.a); s.r=.46+.25*t.b; s.n=normalize(mix(N,s.n,.45));
    #endif
    gMolhado=(1.-smoothstep(.02,.35,vMundo.y))*uMolhado; s.cor*=mix(1.,.5,gMolhado); s.r=mix(s.r,.22,gMolhado*.8);`,
};

const DEGRAUS = ' reflectedLight.directDiffuse=degraus(reflectedLight.directDiffuse,diffuseColor.rgb); reflectedLight.indirectDiffuse=degraus(reflectedLight.indirectDiffuse,diffuseColor.rgb);';
function injeta(mat, modo, forja, extraV = '') {
  const t = forja.tex, tx = {
    terreno: { tAreiaC: t.areia.cor, tAreiaN: t.areia.nrm, tGramaC: t.grama.cor, tGramaN: t.grama.nrm, tRochaC: t.rocha.cor, tRochaN: t.rocha.nrm },
    rocha: { tRochaC: t.rocha.cor, tRochaN: t.rocha.nrm }, caverna: { tCavC: t.caverna.cor, tCavN: t.caverna.nrm }, uv: { tMadC: t.madeira.cor, tMadN: t.madeira.nrm }, metal: { tFerC: t.ferro.cor, tFerN: t.ferro.nrm },
  }[modo];
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U); for (const k in tx) sh.uniforms[k] = { value: tx[k].texture };
    const decl = Object.keys(tx).map((k) => `uniform sampler2D ${k};`).join('');
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${PARS_V}\nuniform float uTempo;`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${extraV}`).replace('#include <project_vertex>', `#include <project_vertex>\n${MUNDO_V}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n#if defined(GASTA)||defined(METAL)||defined(LISA)\n#define COR_TOM vec3(1.)\n#else\n#define COR_TOM vTom\n#endif\n${decl}\n${PARS_F}`)
      .replace('#include <map_fragment>', `${CORPO[modo]}\n diffuseColor.rgb*=s.cor*(COR_TOM); gN=s.n; gR=mix(.8,mix(uRMin,uRMax,s.r),uRLig); gR=mix(gR,min(gR,s.r),gMolhado); gAO=mix(1.,s.ao*vAO,uOcl);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gR,.05,1.);')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=gAO; reflectedLight.indirectSpecular*=gAO*gAO; reflectedLight.directDiffuse*=mix(1.,gAO,.35);${modo === 'caverna' ? DEGRAUS : ''}`);
    if (modo === 'metal') sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gMetal;');
  };
  mat.customProgramCacheKey = () => `duck-${modo}-${extraV.length}-${mat.defines?.COM_TOM ? 1 : 0}${mat.defines?.GASTA !== undefined ? 'g' : ''}${mat.defines?.LISA !== undefined ? 'l' : ''}${mat.defines?.METAL ?? ''}`;
  return mat;
}

// Cobre com a pedra da caverna so a parte de um modelo pronto que a mascara (GLSL, 0 a 1) escolher; o resto fica com a textura dele.
function vestePedra(sh, forja, mascara) {
  Object.assign(sh.uniforms, U, { tCavC: { value: forja.tex.caverna.cor.texture }, tCavN: { value: forja.tex.caverna.nrm.texture } });
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${PARS_V}`).replace('#include <project_vertex>', `#include <project_vertex>\n${MUNDO_V}`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tCavC; uniform sampler2D tCavN;\n${PARS_F}`)
    .replace('#include <map_fragment>', `#include <map_fragment>\nfloat mPedra=${mascara}; { ${CORPO.caverna}\n diffuseColor.rgb=mix(diffuseColor.rgb,s.cor,mPedra); gN=s.n; gR=mix(.8,mix(uRMin,uRMax,s.r),uRLig); gR=mix(gR,min(gR,s.r),gMolhado); }`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,clamp(gR,.05,1.),mPedra);')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,(viewMatrix*vec4(gN,0.)).xyz,mPedra));').replace('#include <aomap_fragment>', DEGRAUS);
}

export function criaMateriais(forja) {
  U.tGeral.value = forja.geral.texture;
  const base = (o = {}) => new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0, ...o });
  const uv = (o) => { const m = base(o); m.defines = { ...m.defines, USE_UV: '', COM_TOM: '' }; return m; };
  const velha = (d, na = true) => { const m = uv(); Object.assign(m.defines, d); return na ? acende(injeta(m, 'uv', forja)) : injeta(m, 'uv', forja); }, metal = (k) => { const m = base({ metalness: 1 }); m.defines = { ...m.defines, COM_TOM: '', METAL: k }; return acende(injeta(m, 'metal', forja)); };
  return {
    // objetos de verdade: madeira gasta nas quinas e suja nos cantos, cabo de ferramenta liso, ferro com ferrugem, aco, ouro e esmalte
    velha: () => velha({ GASTA: '' }), cabo: () => velha({ LISA: '' }), ferro: () => metal(0), aco: () => metal(1), ouro: () => metal(2), esmalte: () => metal(3),
    corda: (o = {}) => { const m = new THREE.MeshStandardMaterial({ color: 0x8a6a40, roughness: 0.95, ...o }); m.defines = { ...m.defines, USE_UV: '' }; m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{ float f=vUv.x*95.+vUv.y*19.; diffuseColor.rgb*=.48+.62*pow(abs(sin(f)),.7)+.10*sin(f*7.3+vUv.y*90.); }'); }; m.customProgramCacheKey = () => 'corda'; return acende(m); },
    terreno: injeta(base(), 'terreno', forja),
    rocha: injeta(base(), 'rocha', forja),
    madeira: injeta(uv(), 'uv', forja),
    get caverna() { return acende(injeta(Object.assign(base(), { defines: { STANDARD: '', COM_GI: '' } }), 'caverna', forja)); },
    // pedra que se mexe: a textura fica presa nela (desl = onde ela esta agora; casa = onde nasceu)
    pedraSolta: (desl) => { const m = injeta(Object.assign(base(), { defines: { STANDARD: '', SOLTA: '' } }), 'caverna', forja), antes = m.onBeforeCompile, casa = { value: null }; m.onBeforeCompile = (sh) => { antes(sh); casa.value ??= desl.value.clone(); sh.uniforms.uDesl = desl; sh.uniforms.uCasa = casa; }; const k = m.customProgramCacheKey; m.customProgramCacheKey = () => k() + 'solta'; return acende(m); },
    vestePedra: (sh, mascara) => vestePedra(sh, forja, mascara),
    get madeiraCaverna() { return acende(injeta(uv(), 'uv', forja)); },
  };
}

// Vegetacao: cor por vertice, vento no vertex shader, luz passando pela folha (contraluz) e sem textura.
export function criaFolha({ vento = 0.12, translucido = 0.6, rug = 0.7, lados = THREE.DoubleSide, chave = 'folha', amassa = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rug, metalness: 0, side: lados });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uAmp: { value: vento }, uTrans: { value: translucido } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      uniform float uTempo,uAmp; uniform sampler2D tGeral; uniform vec2 uVento; uniform vec3 uPato; attribute float flex; varying vec3 vMundo; varying float vFlex;`)
      .replace('#include <project_vertex>', `
        vec4 mp=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          mp=instanceMatrix*mp;
        #endif
        mp=modelMatrix*mp; vec4 vt=textureLod(tGeral,mp.xz*.018-uVento*uTempo*.035,0.); vec4 v2=textureLod(tGeral,mp.xz*.09-uVento*uTempo*.11,0.);
        float f=flex*uAmp; mp.xz+=uVento*f*((vt.r-.35)*3.2+(v2.g-.5)*1.5); mp.y-=f*abs(vt.r-.35)*.7;
        ${amassa ? 'vec3 dp=mp.xyz-uPato; float dd=length(dp.xz); float am=(1.-smoothstep(.25,1.15,dd))*step(abs(dp.y),1.6)*min(flex,1.); mp.xz+=normalize(dp.xz+1e-4)*am*.42; mp.y-=am*.28*flex;' : ''}
        vMundo=mp.xyz; vFlex=flex; vec4 mvPosition=viewMatrix*mp; gl_Position=projectionMatrix*mvPosition;`)
      .replace('#include <worldpos_vertex>', '#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0\n vec4 worldPosition=mp;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo; varying float vFlex; uniform vec3 uSolDir,uSolCor; uniform float uTrans;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal=normalize(mix(normal,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz),.45));')
      .replace('#include <aomap_fragment>', `{ vec3 V=normalize(cameraPosition-vMundo); float co=pow(clamp(dot(-V,uSolDir),0.,1.),3.); float sb=1.;
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          sb=getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,1.,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]);
        #endif
        reflectedLight.directDiffuse+=diffuseColor.rgb*uSolCor*uTrans*sb*(.10+.75*co); reflectedLight.indirectDiffuse*=mix(.45,1.,clamp(vFlex,0.,1.)); reflectedLight.indirectSpecular*=.35; }`);
  };
  m.customProgramCacheKey = () => `duck-folha-${chave}`;
  return m;
}
// a sombra precisa do mesmo balanco do vento
export function sombraFolha(vento) {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTempo: U.uTempo, uVento: U.uVento, tGeral: U.tGeral, uAmp: { value: vento } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTempo,uAmp; uniform sampler2D tGeral; uniform vec2 uVento; attribute float flex;')
      .replace('#include <project_vertex>', `vec4 mp=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          mp=instanceMatrix*mp;
        #endif
        mp=modelMatrix*mp; vec4 vt=textureLod(tGeral,mp.xz*.018-uVento*uTempo*.035,0.); float f=flex*uAmp; mp.xz+=uVento*f*((vt.r-.35)*3.2); mp.y-=f*abs(vt.r-.35)*.7; vec4 mvPosition=viewMatrix*mp; gl_Position=projectionMatrix*mvPosition;`);
  };
  m.customProgramCacheKey = () => `duck-sfolha-${vento}`;
  return m;
}
