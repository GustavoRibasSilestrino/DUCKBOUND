// Modelos enviados em GLB (pedras, cactos, portal): carrega uma vez, espalha copias em pedacos e devolve tambem a colisao.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const guarda = new Map(), loader = new GLTFLoader();
export function modelo(nome) { // -> { pecas: [{ geo, tam }], mat }
  if (!guarda.has(nome)) guarda.set(nome, loader.loadAsync(`${import.meta.env.BASE_URL}modelos/${nome}.glb`).then((g) => { const pecas = []; let mat; g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { if (!o.isMesh) return; const a = o.geometry; a.computeBoundingBox(); pecas.push({ geo: a, tam: a.boundingBox.getSize(new THREE.Vector3()), nome: o.name }); mat = o.material; }); for (const t of [mat.map, mat.normalMap, mat.roughnessMap]) if (t) t.anisotropy = 4; return { pecas, mat }; }));
  return guarda.get(nome);
}
export const cru = (nome) => loader.loadAsync(`${import.meta.env.BASE_URL}modelos/${nome}.glb`);
const O = new THREE.Object3D(), v = new THREE.Vector3(), nm = new THREE.Matrix3(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
// lista: [{ k (peca), x, y, z, a (giro), s (escala), n (normal do chao, opcional) }] -> malhas por setor + geometria de colisao
export function espalha(cena, pecas, mat, lista, { cel = 16, sombra = true, camadas = [], nome = 'itens' } = {}) {
  const setor = new Map(); for (const l of lista) { const c = `${Math.floor(l.x / cel)},${Math.floor(l.z / cel)}`; if (!setor.has(c)) setor.set(c, []); setor.get(c).push(l); } const malhas = [];
  for (const [, ls] of setor) {
    let nv = 0, ni = 0; for (const l of ls) { nv += pecas[l.k].geo.attributes.position.count; ni += pecas[l.k].geo.index.count; } const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni); let b = 0, j = 0;
    for (const l of ls) { const g = pecas[l.k].geo, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; O.position.set(l.x, l.y, l.z); O.quaternion.setFromAxisAngle(Y, l.a ?? 0); if (l.n) O.quaternion.premultiply(q.setFromUnitVectors(Y, l.n)); typeof l.s === 'number' ? O.scale.setScalar(l.s) : O.scale.set(...(l.s ?? [1, 1, 1])); O.updateMatrix(); nm.getNormalMatrix(O.matrix);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(O.matrix).toArray(P, (b + i) * 3); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(N, (b + i) * 3); U[(b + i) * 2] = u.getX(i); U[(b + i) * 2 + 1] = u.getY(i); } for (let i = 0; i < g.index.count; i++) I[j++] = g.index.getX(i) + b; b += p.count; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = sombra; m.name = nome; camadas.forEach((c) => m.layers.enable(c)); cena.add(m); malhas.push(m);
  }
  return malhas;
}
export const so = (g) => { const p = g.attributes.position, n = g.index ? g.index.count : p.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = g.index ? g.index.getX(i) : i; a[i * 3] = p.getX(k); a[i * 3 + 1] = p.getY(k); a[i * 3 + 2] = p.getZ(k); } return a; }; // so posicoes, sem indice
export function colisao(geos) { const l = geos.map(so), a = new Float32Array(l.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of l) { a.set(x, o); o += x.length; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); return g; }

// ---------- cordas: um cilindro fino entre dois pontos, todas numa malha so ----------
// tres pernas torcidas, como a corda dos modelos: o passo da torcida segue a grossura e o comprimento de cada pedaco
export function cordaTrancada(cor = 0xa9824e) {
  const m = new THREE.MeshStandardMaterial({ color: cor, roughness: 0.95 }); m.defines = { ...m.defines, USE_UV: '' }; m.customProgramCacheKey = () => 'trancada';
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFio;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvFio=vec3(uv.x,(1.-uv.y)*length(instanceMatrix[1].xyz),max(length(instanceMatrix[0].xyz),1e-4));\n#else\nvFio=vec3(uv.x,0.,.03);\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFio; float gPerna,gLonge;').replace('#include <map_fragment>', `#include <map_fragment>
      { float f=vFio.x*3.+vFio.y/(vFio.z*3.3); vec2 d=vec2(dFdx(vFio.y),dFdy(vFio.y)); gLonge=1.-smoothstep(.35,.9,length(d)/(vFio.z*3.3)); float q=fract(f)*2.-1.; gPerna=sqrt(max(0.,1.-q*q)); float fibra=.5+.5*sin(q*17.+vFio.y/vFio.z*2.1); diffuseColor.rgb*=mix(.74,(.30+.80*gPerna)*(.86+.20*fibra),gLonge); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float h=gPerna*vFio.z*.55*gLonge; vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition),r1=cross(b,normal),r2=cross(normal,a); float k=dot(a,r1); vec2 g=clamp(vec2(dFdx(h),dFdy(h)),-.01,.01); normal=normalize(abs(k)*normal-sign(k)*(g.x*r1+g.y*r2)); }`); };
  return m;
}
export class Cordas {
  constructor(cena, n, mat) { const g = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); g.translate(0, -0.5, 0); this.o = new THREE.InstancedMesh(g, mat, n); this.o.frustumCulled = false; this.o.name = 'cordas'; this.o.count = 0; cena.add(this.o); this.m = new THREE.Matrix4(); this.d = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(); }
  novo() { this.o.setMatrixAt(this.o.count, this.m.makeScale(0, 0, 0)); return this.o.count++; }
  liga(i, a, b, r = 0.026) { const l = this.d.subVectors(b, a).length(); this.o.setMatrixAt(i, this.m.compose(a, this.q.setFromUnitVectors(BAIXO, this.d.divideScalar(l || 1)), this.s.set(r, l, r))); this.o.instanceMatrix.needsUpdate = true; }
  some(i) { this.o.setMatrixAt(i, this.m.makeScale(0, 0, 0)); this.o.instanceMatrix.needsUpdate = true; }
}
const BAIXO = new THREE.Vector3(0, -1, 0);
// ---------- bicos de ouro: o que o pato recolhe ----------
export function criaBicos(cena, lista, ouro, { veste = (m) => m, luz = 0.1, camadas = [] } = {}) {
  const o = new THREE.InstancedMesh(ouro.pecas[0].geo, veste(Object.assign(ouro.mat.clone(), { emissive: new THREE.Color(0xffa51e), emissiveIntensity: luz })), lista.length), T = 0.66; o.frustumCulled = false; o.castShadow = true; o.name = 'bicos'; camadas.forEach((c) => o.layers.enable(c)); cena.add(o);
  return { malha: o, passo(t, dt) { lista.forEach((e, i) => { if (!e.viva) e.s = Math.max(0, e.s - dt * 5); O.position.copy(e.p); O.position.y += 0.1 * Math.sin(t * 2 + i) - 0.17; O.rotation.set(0.12 * Math.sin(t * 1.3 + i), t * 1.7 + i * 0.7, 0); O.scale.setScalar(Math.max(1e-4, e.s * T)); O.updateMatrix(); o.setMatrixAt(i, O.matrix); }); o.instanceMatrix.needsUpdate = true; } };
}

// ---------- portal ----------
export async function criaPortal(cena, U, { x, y, z, giro, destino, veste = (m) => m, camadas = [], tinta = '#ffffff' }) {
  const { pecas, mat } = await modelo('portal'), m = mat.clone(); m.metalness = 0; m.roughness = 1.55; m.color.set(tinta).multiplyScalar(1.3); m.userData.portal = true; const uE = { value: 0 };
  m.onBeforeCompile = (sh) => { sh.uniforms.uTempo = U.uTempo; sh.uniforms.tGeral = U.tGeral; sh.uniforms.uEnergia = uE; // a folha clara da porta vira energia; os olhos verdes acendem junto
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc=position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc; uniform float uTempo,uEnergia; uniform sampler2D tGeral;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float porta=smoothstep(.55,.75,min(diffuseColor.r,diffuseColor.g))*step(1.9,vLoc.y)*step(vLoc.y,4.75)*step(-.9,vLoc.x)*step(abs(vLoc.z+.35),1.3); vec2 q=vec2(vLoc.z+.25,(vLoc.y-3.2)*.62); float r=length(q),a=atan(q.y,q.x); vec2 g=vec2(a*.318+r*.55-uTempo*.05,r*.42-uTempo*.09); float n=texture2D(tGeral,g).r*texture2D(tGeral,g*2.3+uTempo*.03).g*4.; float nuc=exp(-r*r*2.4);
        float olho=smoothstep(.12,.30,diffuseColor.g-max(diffuseColor.r*1.25,diffuseColor.b*.9))*(1.-porta); diffuseColor.rgb*=mix(vec3(1.),vec3(.035,.05,.05),porta); totalEmissiveRadiance+=uEnergia*(porta*(vec3(.012,.46,.27)*(.30+1.5*n*n)+vec3(.22,1.05,.70)*nuc*(.25+.75*n))*1.35+olho*vec3(.1,1.6,.9)*2.); totalEmissiveRadiance+=olho*vec3(.02,.22,.13); }`); };
  m.customProgramCacheKey = () => 'portal'; veste(m); const o = new THREE.Mesh(pecas[0].geo, m); o.position.set(x, y, z); o.rotation.y = giro; o.castShadow = o.receiveShadow = true; o.name = 'portal'; camadas.forEach((c) => o.layers.enable(c)); cena.add(o); o.updateMatrixWorld();
  const luz = new THREE.PointLight(0x3dffb0, 0, 12, 1.7); luz.position.set(-1.6, 3.1, -0.3).applyMatrix4(o.matrixWorld); cena.add(luz);
  const col = pecas[0].geo.clone(); const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.BufferAttribute(new Float32Array(so(col)), 3)); f.applyMatrix4(o.matrixWorld); // rampa invisivel sobre os degraus
  const R = new THREE.BufferGeometry(), a = [-3.45, 0.78, -1.05], b = [-1.2, 1.69, -1.05], c = [-1.2, 1.69, 0.85], d = [-3.45, 0.78, 0.85]; R.setAttribute('position', new THREE.BufferAttribute(new Float32Array([a, c, b, a, d, c].flat()), 3)); R.applyMatrix4(o.matrixWorld);
  const porta = new THREE.Vector3(-0.75, 1.62, -0.3).applyMatrix4(o.matrixWorld), frente = new THREE.Vector3(-5.2, 0.9, -0.2).applyMatrix4(o.matrixWorld); let e = 0;
  return { malha: o, geos: [f, R], porta, frente, destino, giroSaida: giro - Math.PI / 2, passo(t, dt, pos, sempre = 0) { const dist = pos.distanceTo(porta), alvo = Math.max(sempre, 1 - THREE.MathUtils.smoothstep(dist, 8, 14)); e += (alvo - e) * (1 - Math.exp(-2.2 * dt)); uE.value = e * (0.92 + 0.08 * Math.sin(t * 3.1)); luz.intensity = 26 * uE.value; this.energia = e; } };
}
