// A entrada de mina enviada, encaixada na parede atras do ponto de partida. A lanterna da placa e a 16a luz da caverna (LAMPADAS em caverna_1_malha.py).
import * as THREE from 'three';
import { acende } from '../render/pendentes.js';
import { so } from './itens.js';

const E = 14, CENTRO = [0, 0.0905, 0.1065]; // escala do GLB e onde itens_3_glb.mjs pos a origem
export const MINA = { x: -0.6, y: -1.33, z: 11.5, entulho: [[7, -0.75, 0.05, -0.5, 1.9, 0.4], [15, 0.8, 0.0, -0.7, 1.8, 2.1], [21, 0.05, 0.0, 0.3, 2.4, 1.2], [3, 0.1, 1.15, 0.1, 1.7, 0.2], [10, -0.7, 1.2, 0.5, 1.6, 3.0], [18, 4.4, 0.2, 0.7, 2.2, 0.8]] };
export function criaMina(cena, { pecas, mat }, camadas, mats) {
  const m = mat.clone(), brasa = new THREE.Color(0, 0, 0), ponto = (x, y, z) => new THREE.Vector3(x - CENTRO[0], y - CENTRO[1], z - CENTRO[2]).multiplyScalar(E), placa = ponto(0.125, 0.287, 0.183), barril = ponto(-0.288, 0.245, 0.063); m.userData = {};
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBrasa = { value: brasa }; sh.uniforms.uPlaca = { value: placa }; sh.uniforms.uBarril = { value: barril }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMin;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMin=position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMin; uniform vec3 uBrasa,uPlaca,uBarril;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float am=smoothstep(.50,.70,diffuseColor.r)*smoothstep(.34,.48,diffuseColor.g)*smoothstep(.36,.16,diffuseColor.b),lp=1.-smoothstep(.50,.62,distance(vMin,uPlaca)),lb=1.-smoothstep(.46,.60,distance(vMin,uBarril)),lan=max(lp,lb); totalEmissiveRadiance+=am*(lp+lb*.35)*uBrasa; metalnessFactor=mix(metalnessFactor,.9,am*(1.-lan)); roughnessFactor=mix(roughnessFactor,.30,am*(1.-lan)); }`); // o vidro da placa acende, o do barril fica em brasa; o ouro do carrinho brilha como metal
    // morro e chao do modelo (tons de cinza) ganham a pedra da caverna, para a entrada nascer da parede
    mats.vestePedra(sh, 'smoothstep(.36,.46,diffuseColor.b/max(diffuseColor.r,.001))*(1.-smoothstep(.62,.70,diffuseColor.b/max(diffuseColor.r,.001)))*(1.-smoothstep(.22,.30,diffuseColor.r))*max(1.-smoothstep(.55,.80,vMin.y),smoothstep(.20,-.15,vMin.z)*(1.-smoothstep(3.7,4.0,abs(vMin.x))))');
  };
  m.customProgramCacheKey = () => 'mina'; const o = new THREE.Mesh(pecas[0].geo, acende(m)); o.name = 'mina'; o.rotation.y = Math.PI; o.position.set(MINA.x - CENTRO[0] * E, MINA.y + CENTRO[1] * E, MINA.z - CENTRO[2] * E); camadas.forEach((c) => o.layers.enable(c)); cena.add(o); o.updateMatrixWorld();
  // colisao: o proprio modelo, mais um bloco invisivel no vao entre o poste e a marreta, onde o pato ficava preso
  const vao = new THREE.BoxGeometry(1.5, 1.9, 1.7).toNonIndexed().translate(1.95, 0.75, 10.05), casca = so(pecas[0].geo), pos = new Float32Array(casca.length + vao.attributes.position.array.length), geo = new THREE.BufferGeometry();
  for (let i = 0, p = new THREE.Vector3(); i < casca.length; i += 3) p.fromArray(casca, i).applyMatrix4(o.matrixWorld).toArray(pos, i); pos.set(vao.attributes.position.array, casca.length); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); return { malha: o, geo, brasa };
}
