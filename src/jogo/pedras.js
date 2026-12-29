// Pedras que caem do teto. Estalactites soltas: esfarelam de vez em quando, tremem quando o pato passa por baixo e despencam de ponta.
// Blocos: descolam do teto em ritmo certo, um depois do outro. Tudo mostra no chao onde vai bater; o QUACK quebra a pedra no ar.
import * as THREE from 'three';
import { pedraDesenhada, contorna } from '../render/contorno.js';
import { CAMADA } from '../render/pipeline.js';
import { reduz } from '../render/leve.js';
import { TOM_PEDRA } from '../mundo/rochedos.js';

const V = (...a) => new THREE.Vector3(...a), { smoothstep, clamp, lerp } = THREE.MathUtils, Y = V(0, 1, 0), O = new THREE.Object3D();
// x, z, piso, raio que dispara, peca (4 ou 5), escala
const ESTALACTITES = [[0.5, -0.6, 1.0, 1.35, 4, 6.4], [21.6, -41.6, 3.6, 1.7, 5, 6.2], [20.3, -29.4, 2.2, 1.9, 4, 7]];
// x, z, piso, periodo, fase, escala
const BLOCOS = [[0.5, 2.15, 0, 4.2, 0.4, 1.45], [24.9, -44.2, 2.2, 3.9, 2.1, 1.5]];
const CACOS = 56, VOLTA = 6.5;

export class Rochas {
  constructor(arma, { rochedo, formacao }) {
    this.arma = arma; const { cena, tiro } = arma, objeto = (geo, mat, s) => { const m = new THREE.Mesh(geo, mat); m.scale.setScalar(s); m.layers.enable(CAMADA.SOMBRA); m.name = 'rochas'; cena.add(m); contorna(m); arma.movel.push(m); return m; }, teto = (x, z, y) => tiro(V(x, y + 1.6, z), Y, 20)?.point.y ?? y + 6;
    const mP = pedraDesenhada(rochedo.mat, TOM_PEDRA), inteira = { geo: reduz(rochedo.pecas[0].geo, 2000, { erro: 0.2 }), tam: rochedo.pecas[0].tam }, mF = pedraDesenhada(formacao.mat, 0x8f9a86); this.v = V(); this.c = V();
    this.l = [...ESTALACTITES.map(([x, z, y, r, k, s]) => { const h = formacao.pecas[k].tam.y * s, yt = teto(x, z, y); return { ponta: true, x, z, y, r, h, m: objeto(formacao.pecas[k].geo, mF, s), s, casa: yt - h + 0.22, est: 'presa', t: Math.random() * 2, farelo: 1 + Math.random() * 2, raio: 0.62 }; }),
      ...BLOCOS.map(([x, z, y, per, f, s]) => { const h = inteira.tam.y * s, yt = teto(x, z, y); return { ponta: false, x, z, y, per, h, m: objeto(inteira.geo, mP, s), s, casa: yt - h * 0.62, est: 'presa', t: f, farelo: 9, raio: 0.6 * s * 0.72 }; })];
    for (const r of this.l) { r.p = V(r.x, r.casa, r.z); r.v = 0; r.gx = r.gz = 0; r.marca = null; r.m.rotation.y = r.x * 2.3; r.g0 = r.m.rotation.y; }
    const g = reduz(rochedo.pecas[0].geo, 130, { erro: 0.4 }); this.cacos = new THREE.InstancedMesh(g, mP, CACOS); this.cacos.frustumCulled = false; this.cacos.name = 'rochas'; this.cacos.layers.enable(CAMADA.SOMBRA); cena.add(this.cacos); contorna(this.cacos); this.q = Array.from({ length: CACOS }, () => ({ t: 9, p: V(), v: V(), g: V(), w: V(), s: 0, y: 0 })); this.iq = 0; O.scale.setScalar(0); O.updateMatrix(); for (let i = 0; i < CACOS; i++) this.cacos.setMatrixAt(i, O.matrix); this.vivos = 0;
  }
  *noAr() { for (const r of this.l) if (r.est === 'cai') { this.c.copy(r.p); this.c.y += r.h * 0.45; yield [r, this.c]; } }
  estilhaca(r, y, vx = 0, vz = 0) { for (let i = 0; i < 11; i++) { const q = this.q[this.iq++ % CACOS], a = Math.random() * 6.283, f = 1.4 + Math.random() * 2.8; q.t = 0; q.p.set(r.p.x + Math.cos(a) * 0.3, r.p.y + Math.random() * r.h * 0.6 + 0.1, r.p.z + Math.sin(a) * 0.3); q.v.set(Math.cos(a) * f + vx, 1.5 + Math.random() * 3.4, Math.sin(a) * f + vz); q.g.set(a, a * 2, a * 3); q.w.set(Math.random() * 12 - 6, Math.random() * 12 - 6, Math.random() * 12 - 6); q.s = 0.22 + Math.random() * 0.36; q.y = y; } this.vivos = 1.7; }
  quebra(r, y, jogo, vx, vz) { const A = this.arma; A.apaga(r.marca); r.marca = null; this.estilhaca(r, y, vx, vz); A.part.solta('po', this.v.set(r.p.x, Math.max(y, r.p.y) + 0.15, r.p.z), 16, { espalha: 2.6, sobe: 1.4 }); r.m.visible = false; r.est = 'foi'; r.t = 0; A.mapa.sopro?.(r.x, y, r.z, 2.4, 9); const d = Math.hypot(jogo.pato.pos.x - r.x, jogo.pato.pos.z - r.z); if (d < 13) { jogo.treme(0.75 * (1 - d / 16)); if (d < 6) jogo.vibra(0.5, 120); } }
  passo(t, dt, p, vivo, D, jogo) {
    const A = this.arma, part = A.part;
    for (const r of this.l) {
      r.t += dt; const m = r.m, dist = Math.hypot(p.pos.x - r.x, p.pos.z - r.z);
      if (r.est === 'presa') {
        r.p.set(r.x, r.casa, r.z); if ((r.farelo -= dt) < 0) { r.farelo = 1.6 + Math.random() * 2.4; if (dist < 16) part.solta('po', this.v.set(r.x, r.casa + (r.ponta ? r.h * 0.4 : 0), r.z), 2, { espalha: 0.7, sobe: -0.5, dura: 1.1 }); }
        if (r.ponta ? vivo && dist < r.r && p.pos.y > r.y - 0.9 && p.pos.y < r.casa - 0.5 : r.t > r.per) { r.est = 'treme'; r.t = 0; r.v = 0; r.gx = r.gz = 0; r.yb = A.piso(r.x, r.z, r.y + 1.2); r.marca = A.marca(r, r.x, r.yb, r.z, r.ponta ? 1.15 : 1.25); }
      } else if (r.est === 'treme') {
        const k = r.t / (r.ponta ? 0.8 : 1.0), a = 0.03 + 0.05 * k; r.p.set(r.x + a * Math.sin(t * 63), r.casa - 0.12 * k, r.z + a * Math.sin(t * 51 + 1)); if (Math.random() < dt * 22) part.solta('po', this.v.set(r.x, r.casa + r.h * 0.7, r.z), 1, { espalha: 2.4, sobe: -0.8, dura: 0.9 }); if (r.marca) r.marca.m.material.uniforms.uK.value = k * 0.45; if (k >= 1) { r.est = 'cai'; r.t = 0; }
      } else if (r.est === 'cai') {
        r.v -= 19 * dt; r.p.y += r.v * dt; if (!r.ponta) { m.rotation.x += 1.7 * dt; m.rotation.z += 1.1 * dt; } if (r.marca) r.marca.m.material.uniforms.uK.value = clamp(0.45 + 0.55 * (1 - (r.p.y - r.yb) / (r.casa - r.yb)), 0, 1);
        if (vivo) { const alto = r.ponta ? r.h * 0.8 : r.h; if (dist < r.raio + 0.34 && r.p.y < p.pos.y + 1.55 && r.p.y + alto > p.pos.y + 0.2) { const dx = p.pos.x - r.x, dz = p.pos.z - r.z, l = Math.hypot(dx, dz) || 1; p.empurra((dx / l) * 6.5 + (l < 0.15 ? 4 : 0), 2.5, (dz / l) * 6.5, 0.45); p.estica = -0.28; D.estoura(this.c.copy(p.pos).setY(p.pos.y + 1.4), 1.1); jogo.treme(0.9); jogo.vibra(1, 220); this.quebra(r, r.yb, jogo); m.rotation.set(0, r.g0, 0); continue; } }
        if (r.p.y <= r.yb + (r.ponta ? 0 : -0.1)) { r.p.y = r.yb; if (r.yb > 0.08) this.quebra(r, r.yb, jogo); else { A.apaga(r.marca); r.marca = null; r.est = 'afunda'; r.t = 0; if (dist < 26) D.coroa(r.x, r.z, 1.25); for (const [e, f] of [[0, 2.3], [0.22, 1.6], [0.5, 1]]) A.lago.anel(r.x, r.z, t + e, f); part.solta('gota', this.v.set(r.x, 0.05, r.z), 22, { sobe: 4.6, espalha: 1.8 }); if (dist < 10) jogo.treme(0.4); } }
      } else if (r.est === 'afunda') { r.p.y -= 2.1 * dt; if (r.t > 1.3) { r.est = 'foi'; r.t = VOLTA - 1.4; m.visible = false; } }
      else if (r.est === 'foi') { if (r.t > (r.ponta ? VOLTA : 1.2)) { r.est = 'volta'; r.t = 0; m.visible = true; m.rotation.set(0, r.g0, 0); } }
      else { const k = Math.min(1, r.t / 1.1), e = k * k * (3 - 2 * k); r.p.set(r.x, lerp(r.casa + r.h * 0.95, r.casa, e), r.z); if (Math.random() < dt * 7) part.solta('po', this.v.set(r.x, r.casa + r.h * 0.6, r.z), 1, { espalha: 1.6, sobe: -0.4 }); if (k >= 1) { r.est = 'presa'; r.t = 0; } }
      m.position.copy(r.p);
    }
    if (this.vivos > 0) { this.vivos -= dt; for (let i = 0; i < CACOS; i++) { const q = this.q[i]; if (q.t > 1.7) continue; q.t += dt; q.v.y -= 15 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < q.y + 0.06 && q.v.y < 0) { q.p.y = q.y + 0.06; q.v.y *= -0.34; q.v.x *= 0.55; q.v.z *= 0.55; q.w.multiplyScalar(0.5); } q.g.addScaledVector(q.w, dt); O.position.copy(q.p); O.rotation.set(q.g.x, q.g.y, q.g.z); O.scale.setScalar(q.t >= 1.65 ? 0 : q.s * (1 - smoothstep(q.t, 1.15, 1.65))); O.updateMatrix(); this.cacos.setMatrixAt(i, O.matrix); } this.cacos.instanceMatrix.needsUpdate = true; }
  }
}
