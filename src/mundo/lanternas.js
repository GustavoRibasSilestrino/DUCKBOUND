// As lanternas enviadas (public/modelos/lanternas.glb, 15 pecas): onde fica a chama, onde prende a corda e o vidro que acende.
import * as THREE from 'three';

const E = 4.4, v = (x, y, z) => new THREE.Vector3(x, y, z).multiplyScalar(E); // medidas do catalogo -> metros do GLB
const CHAMA = [[0, .103, 0], [0, .085, 0], [0, .057, 0], [-.001, .057, -.001], [-.004, .078, -.001], [0, .1, 0], [.009, .058, -.001], [-.002, .037, -.008], [.027, .041, -.003], [0, .024, -.001], [.001, .112, .003], [.001, .110, .002], [0, .051, .005], [0, .097, .008], [.003, .067, -.004]];
const GANCHO = [[[0, .32, 0]], [[0, .28, 0]], [[.004, .225, 0]], [[.001, .236, 0]], [[-.005, .301, 0]], [[0, .272, 0]], [[-.155, .200, .001], [.155, .210, .002]], [[.001, .183, -.008]], [[0, .191, -.032]], [[0, .197, -.002]], [[0, .418, 0]], [[.001, .416, 0]], [[-.002, .412, .003]], [[.001, .331, .006]], [[.001, .285, .001]]]; // a 6 e um varal: prende pelas duas pontas
export const chama = (k) => v(...CHAMA[k]), ganchos = (k) => GANCHO[k].map((g) => v(...g));
export const BRASA = new THREE.Color(1, 0.70, 0.38);

// O vidro ja vem pintado de claro na textura: essa parte vira luz, mais forte perto da chama. O resto e ferro e latao.
export function acendeVidro(mat, k) {
  const m = mat.clone(), brasa = new THREE.Color(0, 0, 0), onde = { value: k.isVector3 ? k : chama(k) }; m.userData = { brasa }; m.metalness = 2;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBrasa = { value: brasa }; sh.uniforms.uChama = onde; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLan;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLan=position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLan; uniform vec3 uBrasa,uChama;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float vd=smoothstep(.34,.60,diffuseColor.r)*smoothstep(.17,.34,diffuseColor.g); vec3 d=vLan-uChama; totalEmissiveRadiance+=vd*uBrasa*(.30+1.5*exp(-dot(d,d)*42.)+.9*smoothstep(.62,.92,diffuseColor.g)); diffuseColor.rgb*=1.-.6*vd; metalnessFactor*=1.-vd; roughnessFactor=mix(roughnessFactor,.15,vd); }`);
  };
  m.customProgramCacheKey = () => 'lanterna'; return m;
}
