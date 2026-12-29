// Peso leve: versoes com menos triangulos das mesmas malhas (os vertices sao os mesmos, so muda o indice) e um material de folha
// iluminado por vertice. E o que segura o FPS com a caverna cheia de plantas.
import * as THREE from 'three';
import { MeshoptSimplifier as MS } from 'three/addons/libs/meshopt_simplifier.module.js';
import { LU, GLSL_LUZ, GLSL_GI } from './pendentes.js';

export const prontoLeve = MS.ready;
// devolve uma geometria que divide os atributos com a original; solta = aceita rasgar as ligacoes (so para ver de longe)
export function reduz(geo, tris, { solta = false, erro = 0.05 } = {}) {
  const p = geo.attributes.position, idx = geo.index ? Uint32Array.from(geo.index.array) : Uint32Array.from({ length: p.count }, (_, i) => i), alvo = Math.min(idx.length, Math.round(tris) * 3); if (idx.length <= alvo) return geo; const xyz = p.isInterleavedBufferAttribute || !(p.array instanceof Float32Array) ? Float32Array.from({ length: p.count * 3 }, (_, i) => p.getComponent(Math.floor(i / 3), i % 3)) : p.array;
  let r; if (solta) [r] = MS.simplifySloppy(idx, xyz, 3, null, alvo, 1); else { const n = geo.attributes.normal, u = geo.attributes.uv, a = new Float32Array(p.count * 5); for (let i = 0; i < p.count; i++) a.set([n.getX(i), n.getY(i), n.getZ(i), u?.getX(i) ?? 0, u?.getY(i) ?? 0], i * 5); [r] = MS.simplifyWithAttributes(idx, xyz, 3, a, 5, [0.15, 0.15, 0.15, 0.6, 0.6], null, alvo, erro, ['Prune']); }
  const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(new THREE.BufferAttribute(p.count < 65536 ? Uint16Array.from(r) : r.slice(), 1)); geo.computeBoundingBox(); geo.computeBoundingSphere(); g.boundingBox = geo.boundingBox; g.boundingSphere = geo.boundingSphere; return g;
}
// folha: a luz dos pendentes, a sombra parada e a luz rebatida sao calculadas em cada vertice; o pixel so pinta
export function folha(mat, { chave, uniformes = {}, vCabeca = '', vCorpo = '', normal = '', brilho = 'vec3(0.)' }) {
  const m = new THREE.MeshBasicMaterial({ map: mat.map, side: THREE.DoubleSide, color: mat.color }); if (m.map) m.map.anisotropy = 2;
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, LU, uniformes);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${GLSL_LUZ}\n${GLSL_GI}\nvarying vec3 vLuz; ${vCabeca}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vCorpo}`).replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w=vec4(transformed,1.); vec3 n=normal; ${normal ? `vec3 nrm=normal; ${normal} n=nrm;` : ''}
      #ifdef USE_INSTANCING
        w=instanceMatrix*w; n=mat3(instanceMatrix)*n;
      #endif
        w=modelMatrix*w; n=normalize(mat3(modelMatrix)*n); vec3 L=rebatida(w.xyz,n)*uGI+uFundo; for(int i=0;i<NL;i++){ vec3 l=uLP[i].xyz-w.xyz; float d=length(l); if(d>ALC) continue; l/=d; float a=uLP[i].w*queda(d)*abertura(uLR[i].w,l.y); if(a<.08) continue; float c=dot(l,n); a*=(c>0.?.12+.88*c:-.55*c+.12)*sombraFixa(i,w.xyz+l*.12,0.); L+=uLCor*a; } { float c=dot(uSolL,n); L+=uSolC*solB(w.xyz,0.)*(c>0.?.15+.85*c:-.6*c+.15); } vLuz=L*.31831; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLuz;').replace('#include <opaque_fragment>', `outgoingLight=diffuseColor.rgb*vLuz+${brilho};\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'folha' + chave; return m;
}
