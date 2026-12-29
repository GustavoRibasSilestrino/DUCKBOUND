// Luz da caverna: so os pendentes iluminam. Cada um tem sombra propria (mapa fixo da pedra em octaedro) e os quatro mais perto
// do pato ganham sombra ao vivo. O sol entra pelo buraco do teto (solB) e so vale dentro do feixe, com sombra vista de cima. A luz rebatida vem assada: por vertice na pedra e numa grade 3D para o pato e os objetos.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CAMADA } from './pipeline.js';

export const MAX_LUZ = 16, SLOTS = 4;
const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, -99, 0, 0));
export const LU = { // uniforms compartilhados por tudo que vive na caverna
  uLP: { value: v4(MAX_LUZ) }, uLR: { value: v4(MAX_LUZ) }, uLS: { value: v4(MAX_LUZ) }, uDM: { value: Array.from({ length: SLOTS }, () => new THREE.Matrix4()) }, tAtlas: { value: null }, uTexel: { value: new THREE.Vector2(1, 1) }, uBorda: { value: 0.005 }, uLCor: { value: new THREE.Color(1, 0.6, 0.29) },
  tS1: { value: null }, tS2: { value: null }, uGMin: { value: new THREE.Vector3() }, uGTam: { value: new THREE.Vector3(1, 1, 1) }, uGI: { value: 1 }, uGIEsc: { value: 1 }, uFundo: { value: new THREE.Color(0, 0, 0) }, uSuave: { value: 1 },
  uSolL: { value: new THREE.Vector3(0, 1, 0) }, uSolC: { value: new THREE.Color(0, 0, 0) }, uSolA: { value: new THREE.Vector4(0, -99, 0, 0) }, uSolB: { value: new THREE.Matrix4() },
  uRaioP: { value: Array.from({ length: 11 }, () => new THREE.Vector4()) }, uRaioD: { value: Array.from({ length: 11 }, () => new THREE.Vector4()) }, // feixes do sol: ponto na boca do buraco e largura; direcao e forca
};
export const GLSL_LUZ = /* glsl */ `
#define NL ${MAX_LUZ}
#define ALC 15.
uniform vec4 uLP[NL],uLR[NL],uLS[NL]; uniform mat4 uDM[${SLOTS}]; uniform highp sampler2DShadow tAtlas; uniform vec2 uTexel; uniform float uBorda; uniform vec3 uLCor;
float abertura(float tp,float c){ return tp<.5?smoothstep(.10,.62,c):(tp>1.5?.55+.45*smoothstep(-.2,.5,c):.30+.70*smoothstep(-.75,.15,c)); }
float queda(float d){ float w=max(0.,1.-pow(d/ALC,4.)); return w*w/pow(max(d,.7),1.6); }
vec2 octa(vec3 d){ d/=abs(d.x)+abs(d.y)+abs(d.z); vec2 p=d.xz; if(d.y>0.) p=(1.-abs(p.yx))*vec2(p.x>=0.?1.:-1.,p.y>=0.?1.:-1.); return p*.5+.5; }
float sombraFixa(int i,vec3 P,float m){ vec3 d=P-uLR[i].xyz; float r=length(d); vec2 b=(vec2(float(i%4),float(i/4))+clamp(octa(d/r),uBorda,1.-uBorda))/vec2(10.,4.); float z=(r-.05)/ALC,s=0.; vec2 e=uTexel*1.15; if(m<.5) s=texture(tAtlas,vec3(b,z)); else
  s=(texture(tAtlas,vec3(b+e*vec2(-.9,-.35),z))+texture(tAtlas,vec3(b+e*vec2(.35,-.9),z))+texture(tAtlas,vec3(b+e*vec2(.9,.35),z))+texture(tAtlas,vec3(b+e*vec2(-.35,.9),z)))*.25; return s; }
vec2 sombraMovel(int k,vec3 P,float m){ vec4 q=uDM[k]*vec4(P,1.); if(q.w<=.05) return vec2(1.,0.); vec3 c=q.xyz/q.w; float d=1.-smoothstep(.42,.485,max(abs(c.x-.5),abs(c.y-.5))); if(d<=0.) return vec2(1.,0.); vec2 b=(vec2(4.,0.)+2.*(vec2(float(k%2),float(k/2))+c.xy))/vec2(10.,4.); float z=c.z-.0005; if(m<.5) return vec2(texture(tAtlas,vec3(b,z)),d);
  vec2 e=uTexel*1.3; return vec2((texture(tAtlas,vec3(b,z))*2.+texture(tAtlas,vec3(b+e*vec2(-.9,-.35),z))+texture(tAtlas,vec3(b+e*vec2(.35,-.9),z))+texture(tAtlas,vec3(b+e*vec2(.9,.35),z))+texture(tAtlas,vec3(b+e*vec2(-.35,.9),z)))/6.,d); }
#ifndef SOLF
#define SOLF 1. // quanto do sol o material recebe; menos nos cogumelos, que ja brilham sozinhos
#endif
uniform vec3 uSolL,uSolC; uniform vec4 uSolA; uniform mat4 uSolB; // direcao, cor, centro do buraco (w = raio do feixe) e camera da sombra
float solB(vec3 P,float m){ vec3 q=P-uSolA.xyz; q-=uSolL*dot(q,uSolL); if(dot(q,q)>uSolA.w*uSolA.w) return 0.; vec3 c=(uSolB*vec4(P,1.)).xyz; vec2 b=(vec2(8.,0.)+2.*c.xy)/vec2(10.,4.); float z=c.z-.002; if(m<.5) return texture(tAtlas,vec3(b,z));
  vec2 e=uTexel*1.5; return (texture(tAtlas,vec3(b,z))*2.+texture(tAtlas,vec3(b+e*vec2(-.9,-.35),z))+texture(tAtlas,vec3(b+e*vec2(.35,-.9),z))+texture(tAtlas,vec3(b+e*vec2(.9,.35),z))+texture(tAtlas,vec3(b+e*vec2(-.35,.9),z)))/6.; }
float sombraP(int i,vec3 P,float m){ float s=1.; float w=uLS[i].y; vec2 v=vec2(1.,0.); if(w>0.) v=sombraMovel(int(uLS[i].x),P,m); w*=v.y; if(w<1.) s=sombraFixa(i,P,m); return mix(s,v.x,w); }
`;
export const GLSL_GI = /* glsl */ `
uniform highp sampler3D tS1,tS2; uniform vec3 uGMin,uGTam,uFundo; uniform float uGI,uGIEsc,uSuave;
#ifdef COM_GI
varying vec3 vGI;
#endif
vec3 rebatida(vec3 P,vec3 N){
#ifdef COM_GI
  return vGI*vGI*uGIEsc;
#else
  vec3 u=(P-uGMin)*uGTam; vec4 a=texture(tS1,u); vec2 b=texture(tS2,u).rg; return a.rgb*max(0.,1.+dot(vec3(b.x,a.w,b.y),N));
#endif
}`;
const DIRETA = /* glsl */ `
#include <lights_fragment_begin>
#ifdef CAVERNA
  vec3 gP=((vec4(geometryPosition,1.)-viewMatrix[3])*viewMatrix).xyz, gNg=normalize((vec4(nonPerturbedNormal,0.)*viewMatrix).xyz);
  for(int i=0;i<NL;i++){ vec3 l=uLP[i].xyz-gP; float d=length(l); if(d>ALC) continue; l/=d; float a=uLP[i].w*queda(d)*abertura(uLR[i].w,l.y); a-=.05; if(a<=0.) continue; vec3 lv=(viewMatrix*vec4(l,0.)).xyz; if(dot(lv,geometryNormal)<=0.) continue;
    float inc=1.-max(dot(l,gNg),0.); a*=sombraP(i,gP+gNg*(.025+.012*d*(.35+inc))+l*.02,uSuave); directLight.direction=lv; directLight.color=uLCor*a; directLight.visible=true;
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
  { vec3 lv=(viewMatrix*vec4(uSolL,0.)).xyz; if(dot(lv,geometryNormal)>0.){ float v=solB(gP+gNg*.05,uSuave); if(v>0.){ directLight.direction=lv; directLight.color=uSolC*v*SOLF; directLight.visible=true;
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); } } }
#endif
`;
const INDIRETA = /* glsl */ `
#if defined(COM_GI)&&defined(CAVERNA)
#else
#include <lights_fragment_maps>
#endif
#ifdef CAVERNA
  { vec3 gi=rebatida(gP
#ifdef GI_FORA
    +gNg*GI_FORA
#endif
    ,normalize((vec4(geometryNormal,0.)*viewMatrix).xyz))*uGI+uFundo;
    float sub=smoothstep(.02,-.5,gP.y); if(sub>0.){ vec3 nw=normalize((vec4(geometryNormal,0.)*viewMatrix).xyz); gi+=sub*(rebatida(vec3(gP.x,.6,gP.z),vec3(0.,1.,0.))*uGI*1.5+uFundo*5.)*vec3(.62,1.,.93)*(.62+.38*nw.y); } // debaixo da agua clara a luz da superficie se espalha ate o fundo
    irradiance=gi;
#ifdef COM_GI
    radiance=gi*.30; // a pedra nao consulta o mapa de ambiente: usa a luz rebatida
#else
    radiance*=min(dot(gi,vec3(.3,.59,.11))*1.6,3.);
#endif
  }
#endif
`;
// Prepara qualquer material padrao (inclusive o de um GLB baixado) para ser iluminado pelos pendentes.
export function acende(mat) {
  if (!mat.isMeshStandardMaterial || mat.userData.aceso) return mat; mat.userData.aceso = true; const antes = mat.onBeforeCompile, chave = mat.customProgramCacheKey.bind(mat); mat.defines = { ...mat.defines, CAVERNA: '' };
  mat.onBeforeCompile = (sh, r) => {
    antes.call(mat, sh, r); Object.assign(sh.uniforms, LU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n#ifdef COM_GI\nattribute vec4 gi; varying vec3 vGI;\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef COM_GI\nvGI=gi.rgb;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n#ifdef CAVERNA\n${GLSL_LUZ}\n${GLSL_GI}\n#endif`).replace('#include <lights_fragment_begin>', DIRETA).replace('#include <lights_fragment_maps>', INDIRETA);
  };
  mat.customProgramCacheKey = () => `${antes === THREE.Material.prototype.onBeforeCompile ? '' : chave()}|cav${mat.defines.CAVERNA === undefined ? 0 : 1}`; return mat;
}
export function apagaOuAcende(mat, na) { acende(mat); if (na) mat.defines.CAVERNA = ''; else delete mat.defines.CAVERNA; mat.needsUpdate = true; }

const TIPO = { ferro: 0, lanterna: 1, roda: 2 }, V = () => new THREE.Vector3();
export class Luminarias {
  constructor(r, dados) {
    this.r = r; this.quad = new FullScreenQuad(); this.l = dados.lampadas.map((d, i) => ({ ...d, i, pivo: new THREE.Vector3(d.x, d.teto + 0.05, d.z), luz: new THREE.Vector3(d.x, d.y - 0.1, d.z), fio: d.teto + 0.05 - (d.y - 0.1), f1: i * 2.17, f2: i * 1.31 + 0.6, giro: new THREE.Quaternion(), pisca: 1 }));
    this.l.forEach((l, i) => LU.uLR.value[i].set(l.x, l.y - 0.1, l.z, TIPO[l.tipo])); this.slots = Array.from({ length: SLOTS }, () => ({ l: null, w: 0 })); this.cam = new THREE.PerspectiveCamera(150, 1, 0.22, 15); this.cam.up.set(0, 0, -1); this.cam.layers.set(CAMADA.SOMBRA); this.vies = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.matS = new THREE.MeshDepthMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }); this.n = 0; this._e = new THREE.Euler();
    if (dados.sol) { const s = dados.sol, l = LU.uSolL.value.fromArray(s.dir), k = s.raio + 2.2; this.sol = s; LU.uSolA.value.set(...s.centro, s.raio + 1.7);
      { const e1 = V(1, 0, 0).cross(l).normalize(), e2 = V().crossVectors(l, e1); LU.uRaioP.value.forEach((p, i) => { const a = i * 2.39996 + 0.5, q = Math.sqrt((i + 0.35) / 11) * s.raio * 0.8, u = V().addScaledVector(e1, Math.cos(a) * q).addScaledVector(e2, Math.sin(a) * q), d = V().copy(l).negate().addScaledVector(u, 0.013).normalize(); p.set(s.centro[0] + u.x, s.centro[1] + u.y, s.centro[2] + u.z, 0.3 + 0.5 * (0.5 + 0.5 * Math.sin(i * 5.3 + 1))); LU.uRaioD.value[i].set(d.x, d.y, d.z, 0.55 + 0.45 * Math.sin(i * 3.7 + 0.6)); }); } // cada um se abre um pouco para fora, como a luz entre folhas
      this.camS = new THREE.OrthographicCamera(-k, k, k, -k, 0.5, 30); this.camS.up.set(0, 0, -1); this.camS.position.fromArray(s.centro).addScaledVector(l, 7); this.camS.lookAt(V().fromArray(s.centro)); this.camS.layers.set(CAMADA.SOMBRA); this.camS.updateMatrixWorld(); LU.uSolB.value.copy(this.vies).multiply(this.camS.projectionMatrix).multiply(this.camS.matrixWorldInverse); }
    this.matSol = new THREE.MeshDepthMaterial({ colorWrite: false, side: THREE.DoubleSide }); // dos dois lados: visto de cima, o teto em volta do buraco e so o avesso da pedra
    const s = dados.sondas, t3 = (d, f) => { const t = new THREE.Data3DTexture(d, ...s.dim); t.format = f; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }; LU.tS1.value = t3(s.a, THREE.RGBAFormat); LU.tS2.value = t3(s.b, THREE.RGFormat); LU.uGMin.value.fromArray(dados.min).addScalar(-s.passo / 2); LU.uGTam.value.set(...s.dim.map((d) => 1 / (d * s.passo))); LU.uGIEsc.value = dados.escala;
    this.matDist = new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, uniforms: { uO: { value: V() }, uPerto: { value: 0 } }, vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }', fragmentShader: 'varying vec3 w; uniform vec3 uO; uniform float uPerto; void main(){ if(distance(w,uO)<uPerto) discard; gl_FragColor=vec4(distance(w,uO),0.,0.,1.); }' });
    this.matOct = new THREE.ShaderMaterial({ depthFunc: THREE.AlwaysDepth, colorWrite: false, toneMapped: false, uniforms: { tC: { value: null } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 u; uniform samplerCube tC; void main(){ vec2 p=u*2.-1.; vec3 d=vec3(p.x,-(1.-abs(p.x)-abs(p.y)),p.y); if(d.y>0.) d.xz=(1.-abs(d.zx))*vec2(d.x>=0.?1.:-1.,d.z>=0.?1.:-1.); float r=textureCube(tC,normalize(d)).r; gl_FragDepth=r<.01?1.:min(r/15.,1.); gl_FragColor=vec4(1.); }' });
  }
  // O = lado do quadrinho fixo; os ao vivo tem o dobro
  tamanho(O, cena) {
    if (this.O === O) return; this.O = O; this.rt?.depthTexture.dispose(); this.rt?.dispose(); const d = new THREE.DepthTexture(O * 10, O * 4, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; this.rt = new THREE.WebGLRenderTarget(O * 10, O * 4, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: d }); this.rt.scissorTest = true; LU.uTexel.value.set(1 / (O * 10), 1 / (O * 4)); LU.uBorda.value = 2 / O; this.fixas(cena);
  }
  cutuca(l, vx, vz, k) { l.bx ??= 0; l.bz ??= 0; const c = (v) => THREE.MathUtils.clamp(v, -0.55, 0.55); l.vz = c((l.vz ?? 0) + (vx * k * 0.10) / Math.max(1, l.fio * 0.5)); l.vx = c((l.vx ?? 0) - (vz * k * 0.10) / Math.max(1, l.fio * 0.5)); } // empurrao do pato: a peca balanca pela corda
  quadro(x, y, t) { this.rt.viewport.set(x, y, t, t); this.rt.scissor.set(x, y, t, t); this.r.setRenderTarget(this.rt); }
  // sombra da pedra e dos objetos parados: refaz so quando o cenario muda
  fixas(cena) {
    const { r, O } = this, cubo = new THREE.WebGLCubeRenderTarget(O, { format: THREE.RedFormat, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }), cc = new THREE.CubeCamera(0.05, 15, cubo); cc.layers.set(CAMADA.FIXA); const om = cena.overrideMaterial, bg = cena.background, cor = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(); cena.background = null; r.setClearColor(0, 0); this.matOct.uniforms.tC.value = cubo.texture; cena.updateMatrixWorld();
    for (const l of this.l) { this.matDist.uniforms.uO.value.set(l.x, l.y - 0.1, l.z); this.matDist.uniforms.uPerto.value = l.fixo ? 0.55 : 0; cc.position.copy(this.matDist.uniforms.uO.value); cena.overrideMaterial = this.matDist; cc.update(r, cena); cena.overrideMaterial = null; this.quadro((l.i % 4) * O, Math.floor(l.i / 4) * O, O); r.clear(); this.quad.material = this.matOct; this.quad.render(r); }
    cena.overrideMaterial = om; cena.background = bg; r.setClearColor(cor, al); r.setRenderTarget(null); cubo.dispose(); LU.tAtlas.value = this.rt.depthTexture; this.n = 0;
  }
  passo(t, dt, pos, c) {
    if (this.sol) LU.uSolC.value.setRGB(...this.sol.cor).multiplyScalar(this.sol.forca * c.intensidade); LU.uLCor.value.set(c.cor); LU.uGI.value = c.intensidade * c.rebatida;
    for (const l of this.l) { const w = Math.sqrt(9.8 / l.fio), a = 0.034 * c.balanco; this._e.set(a * Math.sin(t * w + l.f1) * (0.7 + 0.3 * Math.sin(t * 0.13 + l.f2)), 0, a * 0.8 * Math.sin(t * w * 1.04 + l.f2)); if (l.bx || l.bz || l.vx || l.vz) { const k = Math.min(dt, 0.033); l.vx += (-l.bx * w * w - l.vx * 1.1) * k; l.vz += (-l.bz * w * w - l.vz * 1.1) * k; l.bx += l.vx * k; l.bz += l.vz * k; this._e.x += l.bx; this._e.z += l.bz; if (Math.abs(l.bx) + Math.abs(l.bz) + Math.abs(l.vx) + Math.abs(l.vz) < 1e-3) l.bx = l.bz = l.vx = l.vz = 0; } if (l.fixo) this._e.set(0, 0, 0); l.giro.setFromEuler(this._e); l.luz.set(0, -l.fio, 0).applyQuaternion(l.giro).add(l.pivo); l.pisca = 1 + c.chama * (0.05 * Math.sin(t * 9.1 + l.f1 * 5) + 0.04 * Math.sin(t * 15.7 + l.f2 * 9) + 0.05 * Math.sin(t * 2.3 + l.f1)); LU.uLP.value[l.i].set(l.luz.x, l.luz.y, l.luz.z, c.intensidade * l.forca * l.pisca); }
    // quem ganha sombra ao vivo: os pendentes que mais iluminam o pato; a troca e gradual para nao piscar
    const nota = (l) => l.forca / Math.max(1, l.luz.distanceTo(pos)) ** 1.6, bons = this.l.filter((l) => l.luz.distanceTo(pos) < 15).sort((a, b) => nota(b) - nota(a)).slice(0, c.sombra ? this.nSlots ?? SLOTS : 0); for (const s of LU.uLS.value) s.set(0, 0, 0, 0);
    for (const s of this.slots) { if (s.l && !bons.includes(s.l)) { s.w -= dt * 3; if (s.w <= 0) { s.l = null; s.w = 0; } } if (!s.l) { s.l = bons.find((l) => !this.slots.some((q) => q.l === l)) ?? null; s.novo = true; } else if (bons.includes(s.l)) s.w = Math.min(1, s.w + dt * 3); }
    if (this.sol) this.solPerto = Math.hypot(pos.x - this.sol.centro[0], pos.z - this.sol.centro[2]) < 26;
    this.slots.forEach((s, k) => s.l && LU.uLS.value[s.l.i].set(k, s.w, 0, 0));
  }
  // luz que chega num ponto (para colorir poeira e respingos)
  chega(p) { let e = 0; for (const l of this.l) { const d = l.luz.distanceTo(p); if (d < 15) e += (l.forca * l.pisca * Math.max(0, 1 - (d / 15) ** 4) ** 2) / Math.max(d, 0.7) ** 1.6; } if (this.sol) { const q = this._q ??= V(), l = LU.uSolL.value; q.fromArray(this.sol.centro).sub(p); q.addScaledVector(l, -q.dot(l)); e += this.sol.forca * 0.8 * (1 - THREE.MathUtils.smoothstep(q.length(), this.sol.raio * 0.7, this.sol.raio * 1.1)); } return e; }
  desenha(cena) {
    const { r, O } = this; this.n++; const bg = cena.background, env = cena.environment; cena.overrideMaterial = this.matS; cena.background = null; cena.environment = null;
    this.slots.forEach((s, k) => { if (!s.l || (!s.novo && k > 0 && (this.n + k) % (this.nSlots > 3 ? 3 : 2))) return; s.novo = false; const c = this.cam, perto = s.l.fixo ? 0.55 : 0.22; if (c.near !== perto) { c.near = perto; c.updateProjectionMatrix(); } c.position.copy(s.l.luz); c.lookAt(c.position.x, c.position.y - 1, c.position.z); c.updateMatrixWorld(); LU.uDM.value[k].copy(this.vies).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); this.quadro(O * 4 + (k % 2) * O * 2, Math.floor(k / 2) * O * 2, O * 2); r.clear(); r.render(cena, c); });
    if (this.sol && (this.n < 3 || (this.n % 2 && this.solPerto))) { cena.overrideMaterial = this.matSol; this.quadro(O * 8, 0, O * 2); r.clear(); r.render(cena, this.camS); }
    cena.overrideMaterial = null; cena.background = bg; cena.environment = env; r.setRenderTarget(null);
  }
}
// reflexo de ambiente para metal e pedra molhada: um estudio escuro com manchas quentes, no lugar do ceu
export function ambienteEscuro(r) {
  const c = new THREE.Scene(), m = (cor, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(cor).multiplyScalar(k), side: THREE.DoubleSide }); c.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 d; void main(){ vec3 n=normalize(d); gl_FragColor=vec4(mix(vec3(.55,.36,.22),vec3(.16,.19,.26),smoothstep(-.5,.7,n.y))*(.7+.5*sin(n.x*5.+n.z*3.)*sin(n.y*6.+n.x*2.)),1.); }' })));
  for (const [x, y, z, s, k] of [[3, 4, 5, 0.5, 60], [-5, 3.4, -3, 0.42, 48], [6, 3, -4, 0.4, 42], [-3, 5, 6, 0.3, 40], [0, 6, -6, 0.6, 30]]) { const e = new THREE.Mesh(new THREE.SphereGeometry(s, 12, 8), m('#ffb066', k)); e.position.set(x, y, z); c.add(e); }
  const p = new THREE.PMREMGenerator(r), t = p.fromScene(c, 0.02).texture; p.dispose(); return t;
}
