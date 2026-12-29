// A rede de verdade: o modelo enviado preso a um tecido de cordas simulado (verlet). Cada no da malha cai, bate no corpo do pato,
// no chapeu e no chao, e o desenho 3D acompanha sem amassar: a grossura da corda e guardada a parte e so gira junto com o tecido.
import * as THREE from 'three';
import { acende } from '../render/pendentes.js';
import { CAMADA } from '../render/pipeline.js';
import { reduz } from '../render/leve.js';

export const N = 17; const NN = N * N, PASSO = 1 / 90, LZ = 0.923; // lados da rede no modelo: 1 x 0.923
const V = (...a) => new THREE.Vector3(...a), { clamp, lerp } = THREE.MathUtils;
// vizinhos: cordas (nao esticam), diagonais e pulos de dois (so tiram o amarrotado)
const CORDA = [], DIAG = [], PULO = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; if (i < N - 1) CORDA.push(k, k + 1, 0); if (j < N - 1) CORDA.push(k, k + N, 1); if (i < N - 1 && j < N - 1) DIAG.push(k, k + N + 1, k + 1, k + N); if (i < N - 2) PULO.push(k, k + 2, 0); if (j < N - 2) PULO.push(k, k + 2 * N, 1); }
const U0 = new Float32Array(NN), W0 = new Float32Array(NN), BORDA = []; for (let k = 0; k < NN; k++) { const i = k % N, j = (k / N) | 0; U0[k] = i / (N - 1) - 0.5; W0[k] = j / (N - 1) - 0.5; if (!i || !j || i === N - 1 || j === N - 1) BORDA.push(k); }
export const CANTOS = [0, N - 1, NN - 1, NN - N];

// ---------- desenho: separa o fio (onde passa a corda) da grossura (o que sobra em volta dele) ----------
const prontas = new Map();
function descasca(geo, tris) {
  if (prontas.has(tris)) return prontas.get(tris); const g0 = reduz(geo, tris, { erro: 0.2 }), p = g0.attributes.position, n = g0.attributes.normal, u = g0.attributes.uv, re = new Map(), I = new Uint32Array(g0.index.count); for (let i = 0; i < I.length; i++) { const v = g0.index.getX(i); let r = re.get(v); if (r === undefined) re.set(v, (r = re.size)); I[i] = r; }
  const q = re.size, P = new Float32Array(q * 3), nn = new Float32Array(q * 3), uu = new Float32Array(q * 2); for (const [v, r] of re) { P.set([p.getX(v), p.getY(v), p.getZ(v)], r * 3); nn.set([n.getX(v), n.getY(v), n.getZ(v)], r * 3); uu.set([u.getX(v), u.getY(v)], r * 2); }
  // o meio da corda perto de cada ponto: media dos vizinhos, algumas vezes
  const R = 0.0145, L = Math.ceil(1.1 / R), cel = (x, z) => Math.floor((x + 0.55) / R) * L + Math.floor((z + 0.55) / R), caixa = new Map(); for (let i = 0; i < q; i++) { const c = cel(P[i * 3], P[i * 3 + 2]); let l = caixa.get(c); if (!l) caixa.set(c, (l = [])); l.push(i); }
  const E = P.slice(); for (let volta = 0; volta < 3; volta++) for (let i = 0; i < q; i++) { const x = E[i * 3], y = E[i * 3 + 1], z = E[i * 3 + 2], c = cel(x, z); let a = 0, b = 0, d = 0, w = 0; for (let e = -L; e <= L; e += L) for (let f = -1; f < 2; f++) { const l = caixa.get(c + e + f); if (l) for (const k of l) { const dx = P[k * 3] - x, dy = P[k * 3 + 1] - y, dz = P[k * 3 + 2] - z; if (dx * dx + dy * dy + dz * dz < R * R) { a += P[k * 3]; b += P[k * 3 + 1]; d += P[k * 3 + 2]; w++; } } } if (w) { E[i * 3] = a / w; E[i * 3 + 1] = b / w; E[i * 3 + 2] = d / w; } }
  const folga = new Float32Array(q * 3), grade = new Float32Array(q * 2); for (let i = 0; i < q; i++) { for (let k = 0; k < 3; k++) folga[i * 3 + k] = P[i * 3 + k] - E[i * 3 + k]; folga[i * 3 + 1] = P[i * 3 + 1] - E[i * 3 + 1] * 0.6 - 0.0084; grade[i * 2] = (E[i * 3] + 0.5) * (N - 1); grade[i * 2 + 1] = (E[i * 3 + 2] / LZ + 0.5) * (N - 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(folga, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uu, 2)); g.setAttribute('grade', new THREE.BufferAttribute(grade, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); prontas.set(tris, g); return g;
}
const CABECA = /* glsl */ `uniform highp sampler2D tPano; uniform float uGros; attribute vec2 grade;
vec3 fio(vec2 g){ vec2 i=clamp(floor(g),vec2(0.),vec2(${N - 2}.)),f=g-i; ivec2 k=ivec2(i); return mix(mix(texelFetch(tPano,k,0).xyz,texelFetch(tPano,k+ivec2(1,0),0).xyz,f.x),mix(texelFetch(tPano,k+ivec2(0,1),0).xyz,texelFetch(tPano,k+ivec2(1,1),0).xyz,f.x),f.y); }
mat3 trama(){ vec3 X=fio(grade+vec2(.5,0.))-fio(grade-vec2(.5,0.)),Z=fio(grade+vec2(0.,.5))-fio(grade-vec2(0.,.5)); X/=max(length(X),1e-4); Z/=max(length(Z),1e-4); vec3 Y=cross(Z,X); float l=length(Y); Y=l<.05?vec3(0.,1.,0.):Y/l; vec3 X2=cross(Y,Z),Z2=cross(X,Y); return mat3(normalize(X+X2),Y,normalize(Z+Z2)); }`;

export class Pano {
  constructor(cena, { pecas, mat }, { nome = 'rede', gros = 1.18 } = {}) {
    this.pos = new Float32Array(NN * 3); this.ant = new Float32Array(NN * 3); this.dado = new Float32Array(NN * 4); this.tex = new THREE.DataTexture(this.dado, N, N, THREE.RGBAFormat, THREE.FloatType); this.gros = gros; this.lado = 3.3; this.ladoZ = 3.3 * LZ; this.sobra = 0; this.meio = V(); this.chao = null;
    this.u = { tPano: { value: this.tex }, uGros: { value: 1 }, uSome: { value: 0 } }; const mt = mat.clone(); mt.side = THREE.FrontSide; mt.customProgramCacheKey = () => 'pano';
    mt.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, this.u); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${CABECA}`).replace('#include <beginnormal_vertex>', 'mat3 tr=trama(); vec3 objectNormal=tr*normal;\n#ifdef USE_TANGENT\nvec3 objectTangent=vec3(tangent.xyz);\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed=fio(grade)+tr*(position*uGros);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSome;').replace('#include <map_fragment>', '#include <map_fragment>\nif(uSome>0.&&fract(sin(dot(floor(gl_FragCoord.xy/2.),vec2(12.98,78.23)))*43758.5)<uSome) discard;'); };
    const m = (this.m = new THREE.Mesh(descasca(pecas[0].geo, 30000), acende(mt))); m.layers.set(CAMADA.SEM_REFLEXO); m.frustumCulled = false; m.visible = false; m.name = nome; cena.add(m);
    // a sombra ao vivo usa um material proprio: o de emergencia da caverna nao conhece o tecido
    const ms = new THREE.MeshDepthMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }); ms.allowOverride = false; ms.customProgramCacheKey = () => 'panosombra'; ms.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, this.u); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${CABECA}`).replace('#include <begin_vertex>', 'vec3 transformed=fio(grade)+trama()*(position*uGros);'); };
    const s = (this.s = new THREE.Mesh(descasca(pecas[0].geo, 9000), ms)); s.layers.set(CAMADA.SOMBRA); s.frustumCulled = false; s.visible = false; s.name = nome; cena.add(s);
  }
  get visivel() { return this.m.visible; } set visivel(v) { this.m.visible = v; this.s.visible = v && this.u.uSome.value < 0.6; }
  tamanho(lado, ladoZ = lado * LZ, gros = lado) { this.lado = lado; this.ladoZ = ladoZ; this.u.uGros.value = gros * this.gros; }
  // onde cada no deveria estar numa rede aberta: c = meio, giro, ab = quanto ja abriu, sino = quanto a borda pende, leva = quanto a borda atrasa em x, z
  alvo(k, c, giro, ab, sino, atrasoX, atrasoZ, o) { const u = U0[k] * this.lado * ab, w = W0[k] * this.ladoZ * ab, r2 = (U0[k] * U0[k] + W0[k] * W0[k]) * 4, co = Math.cos(giro), se = Math.sin(giro); o[0] = c.x + u * co + w * se + atrasoX * r2; o[1] = c.y - sino * r2; o[2] = c.z - u * se + w * co + atrasoZ * r2; }
  inicia(c, giro, ab, sino = 0) { const o = this._o ??= [0, 0, 0]; for (let k = 0; k < NN; k++) { this.alvo(k, c, giro, ab, sino, 0, 0, o); const a = 0.03 * (1 - ab); for (let q = 0; q < 3; q++) this.pos[k * 3 + q] = this.ant[k * 3 + q] = o[q] + (Math.random() - 0.5) * a; } this.sobra = 0; this.chao = null; this.grava(); }
  guia(c, giro, ab, sino, forca, ax = 0, az = 0) { const o = this._o, P = this.pos; for (let k = 0; k < NN; k++) { this.alvo(k, c, giro, ab, sino, ax, az, o); for (let q = 0; q < 3; q++) P[k * 3 + q] += (o[q] - P[k * 3 + q]) * forca; } }
  empurra(f) { const v = this._v ??= [0, 0, 0]; for (let k = 0; k < NN; k++) { v[0] = v[1] = v[2] = 0; f(k, this.pos[k * 3], this.pos[k * 3 + 1], this.pos[k * 3 + 2], v); for (let q = 0; q < 3; q++) this.ant[k * 3 + q] -= v[q] * PASSO; } } // soma velocidade (m/s) a cada no
  anda(dx, dy, dz) { for (let k = 0; k < NN * 3; k += 3) { this.pos[k] += dx; this.ant[k] += dx; this.pos[k + 1] += dy; this.ant[k + 1] += dy; this.pos[k + 2] += dz; this.ant[k + 2] += dz; } }
  // mede o piso em volta de um ponto (9 x 9 alturas) para a rede deitar em cima de pedra e degrau
  mede(x, z, y, altura, R = 2.7) { const M = 9, a = this.chao?.a ?? new Float32Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) a[j * M + i] = altura(x + (i / (M - 1) - 0.5) * 2 * R, z + (j / (M - 1) - 0.5) * 2 * R, y); this.chao = { a, x: x - R, z: z - R, e: (M - 1) / (2 * R), M }; }
  plano(y) { this.chao = { y }; }
  piso(x, z) { const c = this.chao; if (!c) return -99; if (c.y !== undefined) return c.y; const u = clamp((x - c.x) * c.e, 0, c.M - 1.001), w = clamp((z - c.z) * c.e, 0, c.M - 1.001), i = u | 0, j = w | 0, f = u - i, g = w - j, q = j * c.M + i, a = c.a; return (a[q] * (1 - f) + a[q + 1] * f) * (1 - g) + (a[q + c.M] * (1 - f) + a[q + c.M + 1] * f) * g; }
  // o: { g gravidade, ar arrasto, corpo [[x,y,z,r,vx,vy,vz]], guia() por passo, laco {x,z,r,forca}, presos [[k,x,y,z]] }
  passo(dt, o) {
    const P = this.pos, A = this.ant, lx = this.lado / (N - 1), lz = this.ladoZ / (N - 1), ld = Math.hypot(lx, lz), g = -(o.g ?? 16) * PASSO * PASSO, ar = 1 - (o.ar ?? 0.9) * PASSO, corpo = o.corpo ?? []; this.sobra = Math.min(this.sobra + dt, PASSO * 5);
    while (this.sobra >= PASSO) {
      this.sobra -= PASSO; for (let i = 0; i < NN * 3; i += 3) for (let q = 0; q < 3; q++) { const x = P[i + q], v = (x - A[i + q]) * ar; A[i + q] = x; P[i + q] = x + (v > 0.28 ? 0.28 : v < -0.28 ? -0.28 : v) + (q === 1 ? g : 0); }
      o.guia?.(PASSO);
      for (let volta = 0; volta < 5; volta++) {
        for (let c = 0; c < CORDA.length; c += 3) liga(P, CORDA[c] * 3, CORDA[c + 1] * 3, CORDA[c + 2] ? lz : lx, 0.5, 0.10); if (!(volta & 1)) { for (let c = 0; c < DIAG.length; c += 2) liga(P, DIAG[c] * 3, DIAG[c + 1] * 3, ld, 0.10, 0.03); for (let c = 0; c < PULO.length; c += 3) liga(P, PULO[c] * 3, PULO[c + 1] * 3, PULO[c + 2] ? 2 * lz : 2 * lx, 0, 0.035); }
        if (o.laco) { const { x, z, r, forca } = o.laco; for (const k of BORDA) { const dx = P[k * 3] - x, dz = P[k * 3 + 2] - z, d = Math.hypot(dx, dz); if (d > r) { const q = ((d - r) / d) * forca; P[k * 3] -= dx * q; P[k * 3 + 2] -= dz * q; } } }
        for (const e of corpo) { const r2 = e[3] * e[3]; for (let i = 0; i < NN * 3; i += 3) { const dx = P[i] - e[0], dy = P[i + 1] - e[1], dz = P[i + 2] - e[2], d2 = dx * dx + dy * dy + dz * dz; if (d2 < r2) { const d = Math.sqrt(d2) || 1e-4, q = e[3] / d; P[i] = e[0] + dx * q; P[i + 1] = e[1] + dy * q; P[i + 2] = e[2] + dz * q; if (volta === 4) for (let c = 0; c < 3; c++) { const v = P[i + c] - A[i + c], w = (e[4 + c] ?? 0) * PASSO; A[i + c] = P[i + c] - lerp(v, w, 0.55); } } } }
        if (o.presos) for (const [k, x, y, z] of o.presos) { P[k * 3] = x; P[k * 3 + 1] = y; P[k * 3 + 2] = z; }
      }
      if (this.chao) for (let i = 0; i < NN * 3; i += 3) { const y = this.piso(P[i], P[i + 2]) + 0.035; if (P[i + 1] < y && y - P[i + 1] < 0.6) { P[i + 1] = y; A[i + 1] = y; A[i] = P[i] - (P[i] - A[i]) * 0.25; A[i + 2] = P[i + 2] - (P[i + 2] - A[i + 2]) * 0.25; } }
    }
    this.grava();
  }
  grava() { const P = this.pos, D = this.dado; let x = 0, y = 0, z = 0; for (let k = 0; k < NN; k++) { x += D[k * 4] = P[k * 3]; y += D[k * 4 + 1] = P[k * 3 + 1]; z += D[k * 4 + 2] = P[k * 3 + 2]; } this.meio.set(x / NN, y / NN, z / NN); this.tex.needsUpdate = true; this.s.visible = this.m.visible && this.u.uSome.value < 0.6; }
}
// aproxima dois nos do comprimento l: k1 quando estica, k2 quando encolhe (corda frouxa quase nao empurra)
function liga(P, a, b, l, k1, k2) { const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5, k = d > l ? k1 : k2; if (!k) return; const q = ((d - l) / d) * k, x = dx * q, y = dy * q, z = dz * q; P[a] += x; P[a + 1] += y; P[a + 2] += z; P[b] -= x; P[b + 1] -= y; P[b + 2] -= z; }

// ---------- o corpo do pato em esferas presas aos ossos: e nelas que a rede encosta ----------
const ESFERAS = [['cabeca', 0, 0.26, 0.02, 0.43], ['cabeca', 0, 0.47, 0.02, 0.2], ['cabeca', 0, 0.02, 0.27, 0.18], ['peito', 0, 0.2, 0.02, 0.33], ['quadril', 0, 0.05, -0.04, 0.37], ['maoD', 0, -0.05, 0.03, 0.13], ['maoE', 0, -0.05, 0.03, 0.13], ['antebracoD', 0, 0, 0, 0.12], ['antebracoE', 0, 0, 0, 0.12], ['peD', 0, 0, 0.1, 0.18], ['peE', 0, 0, 0.1, 0.18]]; // osso, desvio (lado, alto, frente), raio
const at = V();
export class Corpo {
  constructor() { this.l = ESFERAS.map(() => [0, 0, 0, 0, 0, 0, 0]); }
  passo(pato, dt, incha = 0) { this.b ??= ESFERAS.map(([n]) => pato.malha.skeleton.bones.find((b) => b.name === n)); const s = Math.sin(pato.giro), c = Math.cos(pato.giro); ESFERAS.forEach(([, x, y, z, r], i) => { const b = this.b[i], e = this.l[i]; if (!b) return; at.setFromMatrixPosition(b.matrixWorld); at.x += x * c + z * s; at.z += -x * s + z * c; at.y += y; if (e[3] && dt > 0) { e[4] = clamp((at.x - e[0]) / dt, -9, 9); e[5] = clamp((at.y - e[1]) / dt, -9, 9); e[6] = clamp((at.z - e[2]) / dt, -9, 9); } e[0] = at.x; e[1] = at.y; e[2] = at.z; e[3] = r + 0.03 + incha; }); return this.l; }
}
