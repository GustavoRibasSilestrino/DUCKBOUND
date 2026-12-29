// Pedra de desenho: luz em degraus, como tinta, e um contorno escuro em volta. O contorno e a mesma pedra um pouco mais gorda e virada do avesso:
// so aparece a beirada que sobra. A pintura (planos, quinas claras e fendas) ja vem na textura, feita por blender/pedra_desenho.py.
import * as THREE from 'three';
import { acende } from './pendentes.js';

const DEGRAUS = 'vec3 tintaEm(vec3 luz,vec3 cor){ float k=dot(luz,vec3(.3,.59,.11))/(dot(cor,vec3(.3,.59,.11))+.015); if(k<1e-4) return luz; float e=log2(k)*1.1,f=floor(e),q=exp2((f+smoothstep(.32,.68,e-f))/1.1); return luz*mix(1.,q/k,.75); }';
export function pedraDesenhada(mat, cor = 0xffffff) {
  const m = mat.clone(); m.color.set(cor); m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${DEGRAUS}`).replace('#include <aomap_fragment>', 'reflectedLight.directDiffuse=tintaEm(reflectedLight.directDiffuse,diffuseColor.rgb); reflectedLight.indirectDiffuse=tintaEm(reflectedLight.indirectDiffuse,diffuseColor.rgb);'); }; m.customProgramCacheKey = () => 'pedra-desenho'; return acende(m);
}
const TINTA = new THREE.MeshBasicMaterial({ color: 0x0d0a0c, side: THREE.BackSide }); TINTA.customProgramCacheKey = () => 'contorno';
TINTA.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 gordo;').replace('#include <project_vertex>', `mat4 mv=modelViewMatrix; float esc=length(modelMatrix[0].xyz);
  #ifdef USE_INSTANCING
    mv=mv*instanceMatrix; esc*=length(instanceMatrix[0].xyz);
  #endif
  float lg=-(mv*vec4(transformed,1.)).z,tr=clamp(lg*.0030,.009,.045); transformed+=gordo*tr/max(esc,1e-3);
  #include <project_vertex>
  gl_Position=projectionMatrix*(mvPosition-vec4(0.,0.,tr*3.,0.));`); }; // empurrado um pouco para tras: nao fura a pedra por dentro; // a mesma grossura de traco na tela, de perto e de longe
export function engorda(geo) { // normal unica por ponto: sem isso o contorno abre nas emendas da textura
  const p = geo.attributes.position, n = geo.attributes.normal, G = new Map(), g = new Float32Array(p.count * 3), c = new Array(p.count); for (let i = 0; i < p.count; i++) { const k = (c[i] = `${Math.round(p.getX(i) * 2e3)},${Math.round(p.getY(i) * 2e3)},${Math.round(p.getZ(i) * 2e3)}`), s = G.get(k) ?? [0, 0, 0]; s[0] += n.getX(i); s[1] += n.getY(i); s[2] += n.getZ(i); G.set(k, s); }
  for (let i = 0; i < p.count; i++) { const s = G.get(c[i]), l = Math.hypot(...s) || 1; g.set([s[0] / l, s[1] / l, s[2] / l], i * 3); } const o = new THREE.BufferGeometry(); o.setAttribute('position', p); o.setAttribute('gordo', new THREE.BufferAttribute(g, 3)); o.setIndex(geo.index); geo.computeBoundingSphere(); o.boundingSphere = geo.boundingSphere; return o;
}
const guarda = new WeakMap();
export function contorna(malha) { // -> malha do contorno, presa na pedra (tambem serve para as repetidas)
  const geo = malha.geometry; if (!guarda.has(geo)) guarda.set(geo, engorda(geo)); let m; if (malha.isInstancedMesh) { m = new THREE.InstancedMesh(guarda.get(geo), TINTA, malha.instanceMatrix.count); m.instanceMatrix = malha.instanceMatrix; m.frustumCulled = malha.frustumCulled; } else m = new THREE.Mesh(guarda.get(geo), TINTA); m.name = 'contorno'; malha.add(m); return m;
}
