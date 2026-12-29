// Efeitos em traco de quadrinho: o balao QUACK, as ondas do grito, fumaca, gotas, estrelas, riscos e a coroa de agua.
// Tudo e recortado (sem transparencia): escreve profundidade, entao a nevoa e o motion blur tratam os desenhos como objetos da cena.
import * as THREE from 'three';
import { CAMADA } from './pipeline.js';

const N = 220, TIPO = { fumaca: 0, gota: 1, estrela: 2, risco: 3, onda: 4 }, V = (...a) => new THREE.Vector3(...a), R = () => Math.random() * 2 - 1;
const TINTA = /* glsl */ `
const vec3 INK=vec3(.016,.012,.014);
float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
float pontos(vec2 p,float k){ p*=k; p=mat2(.7071,-.7071,.7071,.7071)*p; return length(fract(p)-.5); } // reticula de gibi
`;
export class Desenho {
  constructor(cena, U) {
    this.cena = cena; this.uT = U.uTempo; this.uClaro = { value: 1 }; this.k = 0; this.fila = []; this.t = 0;
    const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(2, 2); g.index = p.index; g.setAttribute('position', p.attributes.position); this.a = { a0: new Float32Array(N * 4), a1: new Float32Array(N * 4), a2: new Float32Array(N * 4) }; this.a.a0.fill(-99); for (const k in this.a) g.setAttribute(k, new THREE.InstancedBufferAttribute(this.a[k], 4).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = N; this.g = g;
    this.poe(new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, uniforms: { uT: this.uT, uClaro: this.uClaro },
      vertexShader: /* glsl */ `attribute vec4 a0,a1,a2; uniform float uT; varying vec2 q; varying float vK,vTp,vS; // a0 = lugar e nascimento; a1 = velocidade e gravidade; a2 = vida, tamanho, tipo, semente
        void main(){ float t=uT-a0.w,k=t/a2.x; vK=k; vTp=a2.z; vS=a2.w; q=position.xy; if(k<0.||k>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
          float ar=a2.z<.5?3.2:(a2.z>2.5?1.6:.25),e=(1.-exp(-ar*t))/ar; vec3 p=a0.xyz+a1.xyz*e; p.y-=.5*a1.w*t*t; vec3 v=a1.xyz*exp(-ar*t); v.y-=a1.w*t; float s=a2.y;
          if(a2.z>3.5){ // onda do grito: anel de pe, virado para onde o som vai
            vec3 f=normalize(a1.xyz),l=normalize(cross(vec3(0.,1.,.001),f)),c=cross(f,l); s*=.30+1.25*sqrt(k); gl_Position=projectionMatrix*viewMatrix*vec4(p+(l*position.x+c*position.y)*s,1.); return; }
          vec4 mv=viewMatrix*vec4(p,1.); vec2 d=vec2(1.,0.); if(a2.z>.5&&a2.z<1.5||a2.z>2.5){ vec3 w=(viewMatrix*vec4(v,0.)).xyz; vec2 z=w.xy+w.z*(-mv.xy/mv.z)*0.; d=normalize(z+vec2(1e-4)); } else { float g=a2.z>1.5?(a2.w*6.28+t*(3.+3.*a2.w)*(a2.w>.5?1.:-1.)):a2.w*6.28; d=vec2(cos(g),sin(g)); }
          float cresce=a2.z<.5?(.35+.85*(1.-exp(-7.*k))):(a2.z<1.5?1.-.35*k:(a2.z<2.5?smoothstep(0.,.12,k)*(1.-smoothstep(.72,1.,k)):1.)); vec2 o=position.xy*s*cresce; if(a2.z>2.5) o*=vec2(1.,.10)*(1.-k*.4); if(a2.z>.5&&a2.z<1.5) o*=vec2(1.45,1.); mv.xy+=vec2(o.x*d.x-o.y*d.y,o.x*d.y+o.y*d.x); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: /* glsl */ `varying vec2 q; varying float vK,vTp,vS; uniform float uClaro; ${TINTA}
        void main(){ vec3 c; float d;
          if(vTp<.5){ d=length(q)-.42; for(int i=0;i<6;i++){ float a=float(i)*1.047+vS*4.; float r=.24+.13*h1(vS*9.+float(i)); d=min(d,length(q-vec2(cos(a),sin(a))*.50)-r); } float come=smoothstep(.45,1.,vK); d+=come*.62; if(d>0.) discard; vec2 l=q+vec2(.12,-.14); float s=length(l)-.40; c=vec3(1.,.97,.88); if(s>.13&&pontos(q,9.)<.40) c=vec3(.66,.66,.64); if(d>-.085) c=INK; } // fumaca
          else if(vTp<1.5){ vec2 p=q*vec2(1.,1.35); p.x+=.12; float cauda=clamp((-p.x+.15)*1.05,0.,1.); d=length(vec2(max(p.x,0.)*1.05,p.y))-.52*(p.x>0.?1.:sqrt(max(0.,1.-pow(-p.x/.98,1.25)))); if(p.x<-.95) discard; if(d>0.) discard; c=mix(vec3(.10,.52,.60),vec3(.42,.92,.90),step(-.05,p.y+p.x*.3)); if(length((p-vec2(.16,.16))*vec2(1.,1.7))<.13) c=vec3(1.); if(d>-.105) c=vec3(.010,.050,.085); } // gota
          else if(vTp<2.5){ float a=atan(q.x,q.y),m=6.2832/5.,b=abs(mod(a+m*.5,m)-m*.5); vec2 p=length(q)*vec2(cos(b),sin(b)); vec2 A=vec2(.92,0.),B=.42*vec2(cos(m*.5),sin(m*.5)),e=B-A; d=-(e.x*(p.y-A.y)-e.y*(p.x-A.x))/length(e); d=-d; if(d<0.) discard; c=vec3(1.,.80,.06); if(d<.125) c=INK; } // estrela
          else if(vTp<3.5){ float w=1.-pow(abs(q.x),2.2); if(abs(q.y)>w) discard; c=abs(q.y)>w-.42?INK:vec3(1.,.97,.88); } // risco
          else { float a=atan(q.y,q.x),r=length(q)+.022*sin(a*9.+vS*30.)+.016*sin(a*17.-vS*50.); float e=mix(.15,.035,vK),m=abs(r-.90); if(m>e+.022) discard; float f=.5+.5*sin(a*3.+vS*20.); if(vK>.45&&f<(vK-.45)*1.9) discard; c=m>e-.018?INK:mix(vec3(1.,.97,.88),vec3(1.,.74,.12),step(.5,fract(vS*3.7))); } // onda do grito
          gl_FragColor=vec4(c*uClaro,1.); }` })));
    // balao: a arte enviada, sempre de frente para a camera
    const tx = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}hud/quack.webp`); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; this.baloes = [0, 1, 2].map(() => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1), new THREE.ShaderMaterial({ toneMapped: false, side: THREE.DoubleSide, uniforms: { tQ: { value: tx }, uClaro: this.uClaro, uSome: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: /* glsl */ `varying vec2 u; uniform sampler2D tQ; uniform float uClaro,uSome; ${TINTA} void main(){ vec4 c=texture2D(tQ,u,-.6); if(c.a<.55) discard; if(uSome>0.&&pontos(u*vec2(1.25,1.),17.)<uSome*.86) discard; gl_FragColor=vec4(c.rgb*uClaro*1.08,1.); }` })); m.visible = false; return this.poe(m); });
    // coroa de agua: um tubo que abre e fecha como petalas desenhadas
    const gc = new THREE.CylinderGeometry(1, 1, 1, 72, 7, true); gc.translate(0, 0.5, 0); this.coroas = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(gc, new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, uniforms: { uK: { value: 0 }, uR: { value: 1 }, uH: { value: 1 }, uS: { value: 0 }, uClaro: this.uClaro },
      vertexShader: /* glsl */ `uniform float uK,uR,uH,uS; varying vec2 u; varying float vF; void main(){ float a=atan(position.z,position.x),v=position.y; float pet=.62+.38*sin(a*7.+uS)*sin(a*3.+uS*2.); float sobe=sin(3.1416*pow(uK,.62)); float r=uR*(.42+.95*sqrt(uK))+v*v*uH*(.30+.55*uK); float y=v*uH*sobe*(.70+.45*pet)-.06-.10*uK; vec3 p=vec3(cos(a)*r,y,sin(a)*r); u=vec2(a,v); vF=dot(normalize(vec3(cos(a),0.,sin(a))),normalize(cameraPosition-(modelMatrix*vec4(p,1.)).xyz)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: /* glsl */ `uniform float uK,uS,uClaro; varying vec2 u; varying float vF; ${TINTA} void main(){ float a=u.x,v=u.y; float n=.5+.5*sin(a*14.+uS*3.),n2=.5+.5*sin(a*5.-uS*2.); float topo=.42+.40*pow(n,.7)*(.55+.45*n2)+.16*n2; float d=topo-v; if(d<0.) discard; float furo=sin(a*11.+uS*5.+v*3.)*sin(v*9.-uS+a*4.); if(uK>.42&&furo>1.05-(uK-.42)*2.1) discard;
          vec3 c=mix(vec3(.05,.33,.40),vec3(.16,.66,.70),step(.5,fract(a*2.228+uS+.18*sin(v*7.)))); c=mix(c,vec3(.45,.93,.90),step(d,.26)); if(d<.17) c=vec3(1.); if(d<.050) c=vec3(.010,.050,.085); if(v<.07) c=vec3(1.); gl_FragColor=vec4(c*uClaro*(vF<0.?.72:1.),1.); }` })); m.visible = false; m.frustumCulled = false; return this.poe(m); });
    const gv = new THREE.CylinderGeometry(1, 1, 1, 80, 8, true); gv.translate(0, 0.5, 0); this.vagas = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(gv, new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, uniforms: { uK: { value: 0 }, uR: { value: 1 }, uH: { value: 1 }, uS: { value: 0 }, uClaro: this.uClaro },
      vertexShader: /* glsl */ `uniform float uK,uR,uH,uS; varying vec2 u; void main(){ float a=atan(position.z,position.x),v=position.y,o=.82+.18*sin(a*5.+uS)*sin(a*3.-uS*2.); float c=1.-pow(1.-uK,1.7),r=uR*(.18+.95*c)*(1.+.05*sin(a*4.+uS*3.))+(v-.5)*uR*.34; float y=uH*o*pow(sin(3.1416*pow(v,.72)),1.4)*(1.-uK)*smoothstep(0.,.10,uK)-.03; u=vec2(a,v); gl_Position=projectionMatrix*modelViewMatrix*vec4(cos(a)*r,y,sin(a)*r,1.); }`,
      fragmentShader: /* glsl */ `uniform float uK,uS,uClaro; varying vec2 u; ${TINTA} void main(){ float a=u.x,v=u.y,n=.5+.5*sin(a*9.+uS*3.)*sin(a*4.-uS); if(uK>.5&&.5+.5*sin(a*6.+uS*5.+v*4.)<(uK-.5)*2.) discard; if(v<.06||v>.95) discard; float cr=abs(v-.60-.05*sin(a*7.+uS)); vec3 c=mix(vec3(.04,.30,.33),vec3(.11,.52,.50),step(.5,fract(a*1.9+v*1.2+uS))); if(v>.60) c*=.8; if(cr<.16+.05*n) c=vec3(.010,.050,.070); if(cr<.11+.05*n) c=vec3(.93,1.,.95); if(v<.10||v>.90) c=vec3(.010,.050,.070); gl_FragColor=vec4(c*uClaro,1.); }` })); m.visible = false; return this.poe(m); });
  }
  poe(m) { m.layers.set(CAMADA.PARTICULAS); m.frustumCulled = false; m.renderOrder = 12; m.name = 'desenho'; this.cena.add(m); return m; }
  risca(tipo, p, n, { v = V(), espalha = 1, sobe = 0, g = 0, vida = 0.6, tam = 0.3, atraso = 0, varia = 0.5 } = {}) {
    const { a0, a1, a2 } = this.a; for (let q = 0; q < n; q++) { const i = (this.k++ % N) * 4; a0.set([p.x + R() * 0.12 * espalha, p.y + R() * 0.08 * espalha, p.z + R() * 0.12 * espalha, this.uT.value + atraso], i); a1.set([v.x + R() * espalha, v.y + sobe * (0.55 + 0.6 * Math.random()) + R() * espalha * 0.3, v.z + R() * espalha, g], i); a2.set([vida * (1 - varia * 0.5 + varia * Math.random()), tam * (1 - varia * 0.5 + varia * Math.random()), TIPO[tipo], Math.random()], i); } this.sujo = true;
  }
  // o grito: devolve o projetil que o jogo confere contra redes, sacos e o cacador
  quack(p, dir) {
    const m = this.baloes.reduce((a, b) => ((a.userData.vida ?? 0) < (b.userData.vida ?? 0) ? a : b)), q = { p: p.clone(), o: p.clone(), dir: dir.clone().normalize(), t: 0, r: 0.5, vivo: true, feitos: new Set() }; m.userData = { vida: 1, q }; this.fila.push([m, q]);
    for (let i = 0; i < 4; i++) this.risca('onda', p, 1, { v: q.dir.clone().multiplyScalar(6.2 + i * 2.4), espalha: 0, vida: 0.44 + i * 0.05, tam: 0.62 + i * 0.20, atraso: i * 0.055, varia: 0 }); this.risca('fumaca', p, 7, { v: q.dir.clone().multiplyScalar(6.5), espalha: 1.7, sobe: 0.4, vida: 0.55, tam: 0.34 }); this.risca('risco', p.clone().addScaledVector(q.dir, 0.5), 9, { v: q.dir.clone().multiplyScalar(9), espalha: 3.4, vida: 0.32, tam: 0.62 }); return q;
  }
  estoura(p, k = 1) { this.risca('fumaca', p, Math.round(6 * k), { espalha: 2.6, sobe: 0.8, vida: 0.5, tam: 0.42 * k }); this.risca('estrela', p, Math.round(5 * k), { espalha: 4.2, sobe: 3, g: 7, vida: 0.8, tam: 0.26 }); }
  // queda na agua: duas coroas, gotas gordas e o pingo que sobe no meio
  coroa(x, z, k = 1) {
    const livre = () => this.coroas.find((c) => !c.visible && !c.userData.t0) ?? this.coroas[0], T = this.uT.value; for (const [at, r, h, vida] of [[0, 0.95, 1.25, 0.72], [0.07, 0.5, 1.75, 0.62]]) { const c = livre(); c.position.set(x, 0, z); c.userData = { t0: T + at, vida: vida * (0.8 + 0.25 * k) }; const u = c.material.uniforms; u.uR.value = r * (0.55 + 0.55 * k); u.uH.value = h * k; u.uS.value = Math.random() * 20; }
    // duas ondas em relevo que se abrem, com crista branca e contorno
    for (const [at, r, h, vida] of [[0.05, 3.4, 0.62, 1.15], [0.26, 2.3, 0.42, 1.0]]) { const c = this.vagas.find((q) => q.userData.t0 === undefined) ?? this.vagas[0]; c.position.set(x, 0, z); c.userData = { t0: T + at, vida: vida * (0.75 + 0.35 * k) }; const u = c.material.uniforms; u.uR.value = r * (0.45 + 0.65 * k); u.uH.value = h * (0.35 + 0.65 * k); u.uS.value = Math.random() * 20; }
    const p = V(x, 0.15, z), n = Math.round(9 + 13 * k); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + Math.random() * 0.4, f = (1.2 + Math.random() * 2.2) * (0.6 + 0.6 * k); this.risca('gota', V(x + Math.cos(a) * 0.5 * k, 0.1, z + Math.sin(a) * 0.5 * k), 1, { v: V(Math.cos(a) * f, (3 + Math.random() * 3) * (0.55 + 0.5 * k), Math.sin(a) * f), espalha: 0.3, g: 12, vida: 0.95, tam: 0.15 + 0.07 * k }); } this.risca('gota', p, Math.round(3 + 3 * k), { v: V(0, 5.6 * (0.6 + 0.45 * k), 0), espalha: 0.5, g: 12, vida: 1.05, tam: 0.24, atraso: 0.2 });
  }
  passo(t, dt, cam, claro) {
    this.uClaro.value = claro; if (this.sujo) { for (const k in this.a) this.g.attributes[k].needsUpdate = true; this.sujo = false; }
    for (const c of [...this.coroas, ...this.vagas]) { const d = c.userData; if (d.t0 === undefined) continue; const k = (t - d.t0) / d.vida; if (k >= 1) { c.visible = false; c.userData = {}; continue; } c.visible = k > 0; c.material.uniforms.uK.value = Math.max(0, k); }
    this.fila = this.fila.filter(([m, q]) => {
      q.t += dt; const VIDA = 0.95, k = q.t / VIDA; if (k >= 1) { m.visible = false; m.userData.vida = 0; q.vivo = false; return false; }
      const s = q.t, anda = 10.5 * (1 - Math.exp(-2.6 * s)) / 2.6 * 2.35; q.p.copy(q.o).addScaledVector(q.dir, anda); q.p.y += 0.25 * k; q.r = 0.7 + 1.5 * Math.min(1, k * 1.8); q.vivo = k < 0.86; const mola = 1 - Math.exp(-13 * k) * Math.cos(k * 26), sai = k > 0.78 ? (k - 0.78) / 0.22 : 0;
      m.visible = true; m.position.copy(q.p); m.quaternion.copy(cam.quaternion); m.rotateZ(0.07 * Math.sin(t * 27) * (1 - k) - 0.03); const e = (0.35 + 1.95 * Math.min(1, k * 2.4)) * mola * (1 + 0.25 * sai); m.scale.setScalar(Math.max(0.02, e)); m.material.uniforms.uSome.value = sai; m.userData.vida = 1 - k; return true;
    });
  }
}
