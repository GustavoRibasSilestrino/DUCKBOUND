// O buraco no teto da caverna, quase em cima do cacador: o ceu azul de fim de tarde que se ve por ele. O poco na pedra vem esculpido de
// blender/caverna_1_malha.py; o feixe laranja do sol e a sombra dele ficam em render/pendentes.js (solB) e a luz no ar em render/pipeline.js.
import * as THREE from 'three';

// pontos da beira, para pendurar plantas em volta: [x, z, comprimento]. Mesmo contorno da funcao boca() do esculpidor
export function beiraDo(sol, n = 11) {
  const [a, , c] = sol.centro; return Array.from({ length: n }, (_, i) => { const an = (i / n) * 6.283 + 0.25 * Math.sin(i * 7.3), r = sol.raio * (1 + 0.13 * Math.sin(2 * an + 0.6) + 0.09 * Math.sin(3 * an + 2) + 0.06 * Math.sin(5 * an)) + 0.75; return [a + Math.cos(an) * r, c + Math.sin(an) * r, 1.8 + 2.6 * (0.5 + 0.5 * Math.sin(i * 4.1 + 1))]; });
}
export function criaCeuDoBuraco(cena, U, sol) {
  const g = new THREE.SphereGeometry(16, 24, 10, 0, 6.2832, 0, Math.PI / 2), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthWrite: false, toneMapped: false, uniforms: { tGeral: U.tGeral, uTempo: U.uTempo, uSolL: { value: new THREE.Vector3().fromArray(sol.dir) } },
    // z = w: fica no infinito, entao a pedra sempre cobre e a neblina da caverna nao pega no ceu
    vertexShader: 'varying vec3 vP; void main(){ vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; gl_Position.z=gl_Position.w; }',
    fragmentShader: /* glsl */ `varying vec3 vP; uniform sampler2D tGeral; uniform float uTempo; uniform vec3 uSolL;
      void main(){ vec3 d=normalize(vP-cameraPosition); float y=max(abs(d.y),.12); vec2 p=d.xz/y; float s=max(dot(d,uSolL),0.);
        vec3 c=mix(vec3(.10,.33,.80),vec3(.018,.125,.56),smoothstep(.35,.95,y));
        // nuvens gordas de desenho: miolo claro, barriga sombreada e a beira dourada do lado do sol
        vec2 q=p*.17+uTempo*vec2(.0011,.0006); float a=texture2D(tGeral,q).r*.62+texture2D(tGeral,q*2.7+.3).r*.28+texture2D(tGeral,q*6.1+.7).g*.10,b=texture2D(tGeral,q+uSolL.xz*.030).r*.62+texture2D(tGeral,q*2.7+.3+uSolL.xz*.06).r*.28+.05; float n=smoothstep(.50,.60,a),l=smoothstep(-.10,.12,a-b);
        c=mix(c,mix(vec3(.33,.40,.60),vec3(.92,.74,.55),l),n*.92);
        c+=vec3(1.,.46,.14)*(.16*pow(s,14.)+1.6*pow(s,260.)); gl_FragColor=vec4(c,1.); }` }));
  m.position.set(sol.centro[0], sol.centro[1] + 1.5, sol.centro[2]); m.frustumCulled = true; m.renderOrder = -5; m.name = 'ceu'; cena.add(m); return m;
}
