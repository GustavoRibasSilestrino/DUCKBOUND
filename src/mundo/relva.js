// Grama de verdade: tufos de folhas soltas, plantados onde o chao de relva aparece (topo das pedras e margens). Cada tufo recebe a luz e a sombra num
// ponto so, calculadas na placa numa textura pequena; as folhas longe tem menos triangulos. Em volta do pato ha uma grade de molas: as folhas deitam para
// onde ele empurra, balancam e voltam, e o QUACK, o pouso e as pedras que caem sopram a grama.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { sorteio } from './terreno.js';
import { CAMADA } from '../render/pipeline.js';
import { LU, GLSL_LUZ, GLSL_GI } from '../render/pendentes.js';

const V = (...a) => new THREE.Vector3(...a), { smoothstep, clamp } = THREE.MathUtils;
const W = 128, CEL = 2, G = 96, C = 0.125, LADO = G * C, DONOS = 4; // largura das texturas de tufos, lado da celula de visao, grade de molas e tamanho dela
const NIVEIS = [{ folhas: 8, seg: 3, ate: 8 }, { folhas: 5, seg: 2, ate: 17 }, { folhas: 3, seg: 1, ate: 48 }];

function tufo({ folhas, seg }) { // folhas soltas de um tufo: position = (lado, altura 0 a 1, numero da folha); fo = raiz xz, giro, tamanho
  const rnd = sorteio(9), P = [], F = [], I = []; for (let k = 0; k < NIVEIS[0].folhas; k++) { const a = k * 2.4 + rnd() * 0.8, r = 0.03 + 0.085 * Math.sqrt(k / NIVEIS[0].folhas) + rnd() * 0.02, f = [Math.cos(a) * r, Math.sin(a) * r, a + (rnd() - 0.5) * 1.6, 0.62 + 0.5 * rnd()]; if (k >= folhas) continue; const b = P.length / 3; for (let s = 0; s < seg; s++) for (const l of [-1, 1]) { P.push(l, s / seg, k); F.push(...f); } P.push(0, 1, k); F.push(...f); for (let s = 0; s < seg - 1; s++) I.push(b + s * 2, b + s * 2 + 1, b + s * 2 + 2, b + s * 2 + 2, b + s * 2 + 1, b + s * 2 + 3); I.push(b + seg * 2 - 2, b + seg * 2 - 1, b + seg * 2); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('fo', new THREE.Float32BufferAttribute(F, 4)); g.setIndex(I); return g;
}
// fontes: [{ geo, dono (malha que se mexe, opcional) }]; bvh: tudo o que e solido, para a grama nao nascer debaixo de nada
export function criaRelva(cena, U, { r, fontes, bvh, densidade = 44 }) {
  const rnd = sorteio(73), T = [], a = V(), b = V(), c = V(), n = V(), p = V(), e1 = V(), e2 = V(), raio = new THREE.Ray(), BAIXO = V(0, -1, 0), CIMA = V(0, 1, 0), casas = [], donos = [], mancha = (x, z) => 0.5 + 0.28 * Math.sin(x * 0.83 + Math.sin(z * 0.61) * 1.7) + 0.22 * Math.sin(z * 1.27 - x * 0.41);
  const bate = (dir, dy) => { raio.origin.copy(p); raio.origin.y += dy; raio.direction.copy(dir); return bvh.raycastFirst(raio, THREE.DoubleSide); };
  for (const { geo, dono } of fontes) {
    const q = geo.attributes.position, N = geo.attributes.normal, I = geo.index; let id = -1; if (dono) { id = donos.length; donos.push(dono); casas.push(dono.position.clone()); }
    for (let i = 0; i < I.count; i += 3) {
      const i0 = I.getX(i), i1 = I.getX(i + 1), i2 = I.getX(i + 2); a.fromBufferAttribute(q, i0); b.fromBufferAttribute(q, i1); c.fromBufferAttribute(q, i2); if (!dono && Math.max(a.y, b.y, c.y) < 0.1) continue; n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)); const ar = n.length() / 2; if (ar < 1e-6) continue; n.divideScalar(ar * 2); if (N.getY(i0) + N.getY(i1) + N.getY(i2) < 0.6 || Math.abs(n.y) < 0.72) continue; if (n.y < 0) n.negate();
      let k = ar * densidade * smoothstep(n.y, 0.7, 0.88); k = Math.floor(k) + (rnd() < k % 1 ? 1 : 0); while (k-- > 0) {
        let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } p.copy(a).addScaledVector(e1, u).addScaledVector(e2, v); const m = mancha(p.x + (dono ? casas[id].x : 0), p.z + (dono ? casas[id].z : 0)); let alto = (0.15 + 0.15 * m + 0.07 * rnd()) * (rnd() < 0.05 ? 1.5 : 1);
        if (!dono) { if (p.y < 0.1 || rnd() > 0.62 + 0.5 * m) continue; alto *= 0.5 + 0.5 * smoothstep(p.y, 0.1, 0.4); const h = bate(BAIXO, 0.6); if (h && h.point.y > p.y + 0.045) continue; if (bate(CIMA, 0.02)?.distance < 0.55) continue; }
        T.push([p.x, p.y, p.z, rnd(), n.x, n.z, alto, id]);
      } } }
  const onde = new Map(); for (const t of T) if (t[7] < 0) { const k = `${Math.round(t[0] * 2)},${Math.round(t[2] * 2)}`; onde.has(k) || onde.set(k, []); onde.get(k).push(t[1]); }
  const chave = (t) => (t[7] >= 0 ? `d${t[7]}` : `${Math.floor(t[0] / CEL)},${Math.floor(t[2] / CEL)},${Math.floor(t[1] / 2.5)}`); for (const t of T) t.k = chave(t); T.sort((x, y) => (x.k < y.k ? -1 : x.k > y.k ? 1 : 0)); const n0 = T.length, H = Math.max(1, Math.ceil(n0 / W)), dP = new Float32Array(W * H * 4), dN = new Float32Array(W * H * 4), celulas = []; T.forEach((t, i) => { dP.set(t.slice(0, 4), i * 4); dN.set(t.slice(4), i * 4); let l = celulas.at(-1); if (!l || l.k !== t.k) celulas.push((l = { k: t.k, i0: i, n: 0, caixa: new THREE.Box3(), dono: t[7], bola: new THREE.Sphere(), at: V() })); l.n++; l.caixa.expandByPoint(p.set(t[0], t[1], t[2])); });
  for (const l of celulas) { l.caixa.expandByScalar(0.3); l.caixa.getBoundingSphere(l.bola); l.at.copy(l.bola.center); }
  const tx = (d) => { const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }, tP = tx(dP), tN = tx(dN), uDono = { value: Array.from({ length: DONOS }, () => V()) };
  // ---------- luz de cada tufo ----------
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }), LER = `uniform highp sampler2D tP,tN; uniform vec3 uDono[${DONOS}];\nvec3 donoDe(float k){ return k<0.?vec3(0.):uDono[int(k)]; }`;
  const luz = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { ...LU, tP: { value: tP }, tN: { value: tN }, uDono }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `${GLSL_LUZ}\n${GLSL_GI}\n${LER}
    void main(){ ivec2 q=ivec2(gl_FragCoord.xy); vec4 a=texelFetch(tP,q,0),b=texelFetch(tN,q,0); vec3 w=a.xyz+donoDe(b.w),n=normalize(vec3(b.x,1.3,b.y)); w.y+=b.z*.55; vec3 L=rebatida(w+n*.15,n)*uGI+uFundo;
      for(int i=0;i<NL;i++){ vec3 l=uLP[i].xyz-w; float d=length(l); if(d>ALC) continue; l/=d; float a1=uLP[i].w*queda(d)*abertura(uLR[i].w,l.y)-.05; if(a1<=0.) continue; float c=dot(l,n); a1*=(.30+.70*max(c,0.))*sombraP(i,w+l*.10,0.); L+=uLCor*a1; } L+=uSolC*solB(w,0.)*(.30+.70*max(dot(uSolL,n),0.)); gl_FragColor=vec4(L*.31831,1.); }` }));
  // ---------- grade de molas em volta do pato ----------
  const K = G * G, bx = new Float32Array(K), bz = new Float32Array(K), vx = new Float32Array(K), vz = new Float32Array(K), mx = new Float32Array(K), mz = new Float32Array(K), dG = new Uint8Array(K * 4).fill(128), tG = new THREE.DataTexture(dG, G, G, THREE.RGBAFormat, THREE.UnsignedByteType); tG.wrapS = tG.wrapT = THREE.RepeatWrapping; tG.minFilter = tG.magFilter = THREE.LinearFilter; tG.needsUpdate = true;
  const uSolo = { value: 0 }, mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, uniforms: { ...U, tP: { value: tP }, tN: { value: tN }, tLuz: { value: rt.texture }, tG: { value: tG }, uDono, uSolo, uPx: { value: 0.001 } },
    vertexShader: `${LER}\nuniform sampler2D tLuz,tG,tGeral; uniform float uTempo,uPx,uSolo; uniform vec3 uPato; attribute vec4 fo; attribute float aId; varying vec3 vCor; varying float vL;
      float h1(float x){ return fract(sin(x*91.7)*4375.5); }
      void main(){ ivec2 q=ivec2(int(aId)%${W},int(aId)/${W}); vec4 a=texelFetch(tP,q,0),b=texelFetch(tN,q,0); vec3 w=a.xyz+donoDe(b.w),L=texelFetch(tLuz,q,0).rgb; float t=position.y,k=position.z,s1=h1(a.w*7.+k*.37),s2=h1(a.w*3.+k*.71+.2),ds=distance(cameraPosition,w);
        float g=a.w*6.283,cg=cos(g),sg=sin(g); vec2 of=mat2(cg,sg,-sg,cg)*fo.xy; vec3 cima=normalize(vec3(b.x*.5,1.,b.y*.5)); w.xz+=of; w.y-=(b.x*of.x+b.y*of.y)/max(sqrt(max(1.-dot(b.xy,b.xy),.1)),.5);
        // as folhas a mais encolhem antes de o tufo trocar de nivel
        float some=k<3.?1.:(k<5.?1.-smoothstep(13.,16.5,ds):1.-smoothstep(5.5,7.8,ds)); some*=1.-smoothstep(38.,46.,ds); float h=b.z*fo.w*(.75+.5*s1)*some;
        float ang=fo.z+g; vec2 d=vec2(cos(ang),sin(ang))*(.30+.55*s2); float ar=textureLod(tGeral,w.xz*.11+uTempo*vec2(.045,.03),0.).r-.5,on=sin(uTempo*(1.5+s1)+w.x*2.1+w.z*1.7+k); d+=vec2(.8,.5)*(ar*.55+on*.055);
        vec2 lj=abs(w.xz-uPato.xz); float dentro=(1.-smoothstep(${(LADO * 0.42).toFixed(2)},${(LADO * 0.49).toFixed(2)},max(lj.x,lj.y)))*(1.-smoothstep(.7,1.3,abs(a.y+donoDe(b.w).y-uSolo))); vec2 pi=(textureLod(tG,w.xz/${LADO.toFixed(1)},0.).xy*255.-128.)/127.; d+=pi*dentro*3.0*(.8+.4*s2);
        float th=length(d); vec2 e=d/max(th,1e-3); th=min(th,1.52); float ph=th*t*.95; vec3 fr=normalize(vec3(e.x,0.,e.y)-cima*(cima.x*e.x+cima.z*e.y)); w+=(cima*cos(ph)+fr*sin(ph))*h*t;
        float lg=max(.0085*(.8+.5*s1)*(1.+.9*smoothstep(6.,20.,ds)),ds*uPx*.62)*(1.-pow(t,2.2)); vec2 pe=vec2(-sin(ang),cos(ang)); vec3 vis=normalize(cameraPosition-w); vec3 lat=normalize(vec3(pe.x,0.,pe.y)+cross(vec3(0.,1.,0.),vis)*.55*sign(dot(cross(vec3(0.,1.,0.),vis).xz,pe)+1e-4)); w+=lat*lg*position.x*step(.02,h);
        vec3 raiz=vec3(.014,.030,.007),meio=mix(vec3(.052,.128,.020),vec3(.100,.150,.026),s1*.6+.4*fract(a.w*5.3)),ponta=mix(vec3(.125,.255,.045),vec3(.235,.270,.070),s2); float seca=step(.945,h1(a.w*13.+k)); meio=mix(meio,vec3(.150,.118,.046),seca*.8); ponta=mix(ponta,vec3(.300,.232,.100),seca*.85);
        vec3 co=mix(raiz,meio,smoothstep(0.,.5,t)); co=mix(co,ponta,smoothstep(.45,1.,t)); vCor=co*L*(.86+.38*s2)*(1.-.42*min(length(pi)*dentro,1.)*(1.-.35*t)); vL=position.x; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: 'varying vec3 vCor; varying float vL; void main(){ gl_FragColor=vec4(vCor*(.80+.34*abs(vL)),1.); }' });
  const niveis = NIVEIS.map((o) => { const g = tufo(o), ids = new THREE.InstancedBufferAttribute(new Uint16Array(n0), 1); ids.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aId', ids); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.name = 'relva'; m.layers.set(CAMADA.SEM_REFLEXO); m.renderOrder = 2; cena.add(m); return { ...o, m, g, ids, n: 0, sinal: '' }; });
  let ox = 0, oz = 0, vivo = false, noChao = true, solo = 0, vyA = 0; const zera = (q) => { bx[q] = bz[q] = vx[q] = vz[q] = mx[q] = mz[q] = 0; }, sopros = [], mod = (i) => ((i % G) + G) % G, fr = new THREE.Frustum(), mm = new THREE.Matrix4();
  return {
    total: n0, celulas, niveis, tem: (q) => !!onde.get(`${Math.round(q.x * 2)},${Math.round(q.z * 2)}`)?.some((y) => Math.abs(y - q.y) < 0.4) || donos.some((m) => Math.abs(m.position.y - q.y) < 0.3 && Math.hypot(m.position.x - q.x, m.position.z - q.z) < 1.4),
    sopro(x, y, z, R, f) { if (Math.abs(y - solo) < 1.6) sopros.push([x, z, R, f]); },
    passo(t, dt, jogo, gritos = []) {
      donos.forEach((m, k) => { uDono.value[k].copy(m.position); }); const pt = jogo?.pato; if (!pt || dt <= 0) return; const P = pt.pos, nx = Math.floor(P.x / C) - G / 2, nz = Math.floor(P.z / C) - G / 2; if (nx !== ox || nz !== oz) { const longe = Math.abs(nx - ox) >= G || Math.abs(nz - oz) >= G; if (longe) for (let q = 0; q < K; q++) zera(q); else { for (let i = Math.min(ox, nx); i < Math.max(ox, nx); i++) { const c0 = mod(i); for (let j = 0; j < G; j++) zera(j * G + c0); } for (let i = Math.min(oz, nz); i < Math.max(oz, nz); i++) { const l0 = mod(i) * G; for (let j = 0; j < G; j++) zera(l0 + j); } } ox = nx; oz = nz; vivo = true; }
      if (pt.chao && !noChao && vyA < -3) sopros.push([P.x, P.z, 1.0 + Math.min(1.3, -vyA * 0.09), Math.min(15, -vyA * 1.1)]); noChao = pt.chao; if (pt.chao) solo = P.y; vyA = pt.vel.y; uSolo.value = solo;
      const pisa = pt.nada ? 0 : 1 - smoothstep(P.y - solo, 0.12, 0.45), vh = Math.hypot(pt.vel.x, pt.vel.z), ux = vh > 0.3 ? pt.vel.x / vh : 0, uz = vh > 0.3 ? pt.vel.z / vh : 0, vk = Math.min(1, vh / 7), cola = Math.min(1, dt * 24), R = 0.66, passos = Math.max(1, Math.ceil(dt / 0.017)), h = dt / passos, some = Math.exp(-0.42 * dt); const vento = gritos.filter((q) => q.vivo && Math.abs(q.p.y - solo) < 2.4); let mexe = vivo || sopros.length > 0 || vento.length > 0; vivo = false; if (!mexe && !pisa) return;
      for (let j = 0; j < G; j++) { const z = (oz + j + 0.5) * C, lz = mod(oz + j) * G; for (let i = 0; i < G; i++) { const q = lz + mod(ox + i), x = (ox + i + 0.5) * C; let X = bx[q], Z = bz[q], VX = vx[q], VZ = vz[q]; const dx = x - P.x, dz = z - P.z, d2 = dx * dx + dz * dz;
        for (const [sx, sz, sr, sf] of sopros) { const ex = x - sx, ez = z - sz, d = Math.hypot(ex, ez); if (d < sr) { const f = (sf * (1 - d / sr)) / (d + 0.05); VX += ex * f; VZ += ez * f; } }
        for (const g of vento) { const ex = x - g.p.x, ez = z - g.p.z, d = Math.hypot(ex, ez), rr = (g.r ?? 1) + 0.7; if (d < rr) { const f = 95 * dt * (1 - d / rr); VX += (g.dir.x + (ex / (d + 0.1)) * 0.35) * f; VZ += (g.dir.z + (ez / (d + 0.1)) * 0.35) * f; } }
        if (X || Z || VX || VZ || mx[q] || mz[q]) { for (let s = 0; s < passos; s++) { VX += (-72 * (X - mx[q]) - 6.2 * VX) * h; VZ += (-72 * (Z - mz[q]) - 6.2 * VZ) * h; X += VX * h; Z += VZ * h; } mx[q] *= some; mz[q] *= some; if (X * X + Z * Z + (VX * VX + VZ * VZ) * 0.02 + mx[q] * mx[q] + mz[q] * mz[q] < 2e-5) X = Z = VX = VZ = mx[q] = mz[q] = 0; else vivo = true; }
        if (pisa > 0 && d2 < 1.3) { const d = Math.sqrt(d2) + 1e-3; if (d < R) { const f = Math.pow(1 - d / R, 0.55) * pisa, qx = ((dx / d) * 0.85 + ux * vk * 0.75) * f, qz = ((dz / d) * 0.85 + uz * vk * 0.75) * f; X += (qx - X) * cola; Z += (qz - Z) * cola; VX *= 1 - cola; VZ *= 1 - cola; mx[q] = X * 0.72; mz[q] = Z * 0.72; vivo = true; } else if (vh > 1) { const f = (1.14 - d) * vk * 9 * dt; if (f > 0) { VX += (ux + dx / d) * f; VZ += (uz + dz / d) * f; vivo = true; } } }
        const l = Math.hypot(X, Z); if (l > 1) { X /= l; Z /= l; VX *= 0.6; VZ *= 0.6; } bx[q] = X; bz[q] = Z; vx[q] = VX; vz[q] = VZ; dG[q * 4] = 128 + X * 127; dG[q * 4 + 1] = 128 + Z * 127; } }
      sopros.length = 0; tG.needsUpdate = true;
    },
    antes(cam, altura) { // escolhe o nivel de cada celula e calcula a luz dos tufos
      fr.setFromProjectionMatrix(mm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); mat.uniforms.uPx.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / altura; const cont = niveis.map(() => []); for (const l of celulas) { if (l.dono >= 0) l.bola.center.copy(l.at).add(donos[l.dono].position); if (!fr.intersectsSphere(l.bola)) continue; const d = l.bola.center.distanceTo(cam.position) - l.bola.radius, k = niveis.findIndex((o) => d < o.ate); if (k >= 0) cont[k].push(l); }
      niveis.forEach((o, k) => { const s = cont[k].map((l) => l.i0).join(); if (s !== o.sinal) { o.sinal = s; let q = 0; for (const l of cont[k]) for (let i = 0; i < l.n; i++) o.ids.array[q++] = l.i0 + i; o.ids.clearUpdateRanges(); o.ids.addUpdateRange(0, q); o.ids.needsUpdate = true; o.g.instanceCount = q; } o.m.visible = o.g.instanceCount > 0; });
      r.setRenderTarget(rt); luz.render(r); r.setRenderTarget(null);
    },
  };
}
