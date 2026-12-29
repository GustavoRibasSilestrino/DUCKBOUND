// Ceu HDRI (EXR feito no Blender): fundo, luz ambiente (PMREM) e disco do sol.
import * as THREE from 'three';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';

export async function criaCeu(renderer, cena, U, leve) {
  const tex = await new EXRLoader().setDataType(THREE.HalfFloatType).loadAsync(`${import.meta.env.BASE_URL}ceu/${leve ? 'ceu_2k' : 'ceu_4k'}.exr`);
  tex.mapping = THREE.EquirectangularReflectionMapping; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.wrapS = THREE.RepeatWrapping;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromEquirectangular(tex).texture; pm.dispose(); cena.environment = env;
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { tCeu: { value: tex }, uBrilho: { value: 1 }, uDisco: { value: 20 }, uLig: { value: 1 }, uSolDir: U.uSolDir, uSolCor: U.uSolCor },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*50.,1.); gl_Position=p.xyww; }',
    fragmentShader: /* glsl */ `varying vec3 vD; uniform sampler2D tCeu; uniform float uBrilho,uDisco,uLig; uniform vec3 uSolDir,uSolCor;
      void main(){ vec3 d=normalize(vD); vec3 c=textureLod(tCeu,vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5),0.).rgb; c=mix(mix(vec3(.55,.68,.85),vec3(.16,.36,.75),clamp(d.y*1.4,0.,1.)),c,uLig)*uBrilho;
        float m=dot(d,uSolDir); c+=uSolCor*(uDisco*smoothstep(.99955,.99978,m)+uDisco*.012*pow(max(m,0.),900.)); gl_FragColor=vec4(c,1.); }` });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat); m.frustumCulled = false; m.renderOrder = 5; m.name = 'ceu'; cena.add(m);
  return { malha: m, mat, tex, env };
}
