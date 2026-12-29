// A fase da caverna: o chao e so o rio. Correnteza, lajes penduradas, vitorias-regias que dobram e afundam (flora.js), estacas que viram cama elastica
// com a rede do cacador e pontos salvos. As pedras fixas vem prontas de blender/caverna_1_malha.py.
import * as THREE from 'three';
import * as G from './geo.js';
import { acende } from '../render/pendentes.js';
import { acendeVidro } from './lanternas.js';
import { pedraDesenhada, contorna } from '../render/contorno.js';
import { CAMADA } from '../render/pipeline.js';
import { Pano, CANTOS } from '../jogo/pano.js';
import { reduz } from '../render/leve.js';
import { aplaina, larguraDe, TOM_PEDRA } from './rochedos.js';
import { so } from './itens.js';

const V = (...a) => new THREE.Vector3(...a), { smoothstep, clamp, lerp } = THREE.MathUtils;
export const VIDRO = V(0.154, 0.661, 0.003), ESTACAS = V(9.4, 2.0, -42.0), FOZ = V(4, 0, -21);
export const ROTA = [[0.6, 0.4, 5.2], [0.5, 1.0, -0.6], [-6.4, 1.8, -3.6], [0.2, 2.1, -7.2], [4.9, 2.5, -12.6], [-0.9, 3.0, -17.8], [4.4, 2.9, -22.8], [-1.6, 2.3, -27.2], [-9.6, 2.4, -36.4], [-2.6, 3.2, -44], [5, 3, -41.8], [9.4, 2, -42], [15.9, 6.8, -37], [21.6, 3.6, -41.6], [31.2, 0.45, -48.4], [40, 0.4, -56]];

// ---------- correnteza: do lago para o tunel, do tunel para o comeco. Cair no rio leva o pato de volta ----------
const LEITO = [[4, -21], [2.9, -16.5], [1.2, -13], [0.3, -9.5], [0, -6], [0.2, -1]];
export function corrente(x, z, o) {
  o.set(0, 0, 0); if (x > 27 || z > 2.5) return o; if (z < -21) { const dx = FOZ.x - x, dz = FOZ.z - z, l = Math.hypot(dx, dz) || 1; return o.set(dx / l, 0, dz / l).multiplyScalar((0.55 + 3.2 * Math.exp(-l / 6.5)) * (1 - smoothstep(l, 19, 27))); }
  let m = 99, ux = 0, uz = 1; for (let i = 0; i < LEITO.length - 1; i++) { const [a, b] = LEITO[i], [c, e] = LEITO[i + 1], vx = c - a, vz = e - b, l = Math.hypot(vx, vz), k = clamp(((x - a) * vx + (z - b) * vz) / (l * l), 0, 1), q = Math.hypot(x - a - vx * k, z - b - vz * k); if (q < m) { m = q; ux = vx / l; uz = vz / l; } } const f = (4.1 * (1 - smoothstep(m, 1.6, 4.4)) + 0.25) * (1 - smoothstep(z, -7.5, 1.5)); return o.set(ux * f, 0, uz * f);
}

export const VITORIAS = [[-9.2, 2.6], [7.6, 2.2], [17.4, -34.2], [14.6, -28.2]]; // as folhas grandes que servem de atalho: x, z
export function criaFase(cena, { U, mats, tiro, lago, part, cordas, rede, poste, rochedo, camadas }) {
  const teto = (x, z, y) => tiro(V(x, y, z), V(0, 1, 0), 20)?.point.y ?? y + 6, jangadas = [], movel = [], geos = [], mapaJ = (m, meio, passo, o = {}) => { const j = { m, meio, vel: V(), passo, peso: 0, ...o }; jangadas.push(j); movel.push(m); return j; }, at = V(), novo = V();
  const matL = pedraDesenhada(rochedo.mat, TOM_PEDRA, { relva: 'solta' }), pedra = (r, x, y, z, giro) => { const g = aplaina(rochedo), s = larguraDe(r); g.rotateY(giro); g.scale(s, s * 0.52, s); const m = new THREE.Mesh(g, matL); m.position.set(x, y, z); m.layers.enable(CAMADA.SOMBRA); m.name = 'laje'; cena.add(m); contorna(m); return m; }; // a mesma pedra do caminho, mais rasa e pendurada por cordas: topo na altura do pe
  const amarra = (j, r, base) => { j.fios = [0, 1, 2, 3].map((k) => { const a = k * 1.571 + 0.5, x = Math.cos(a) * r, z = Math.sin(a) * r; return { i: cordas.novo(), de: V(base.x + x * 0.55, teto(base.x + x * 0.55, base.z + z * 0.55, base.y + 2.2) + 0.1, base.z + z * 0.55), p: V(x, -0.06, z) }; }); };
  // laje que se solta: aguenta um segundo e meio, treme, cai no rio e volta a ser icada
  { const B = V(4.4, 2.9, -22.8), m = pedra(1.42, B.x, B.y, B.z, 0), j = mapaJ(m, V(1.2, 0, 1.15), null, { quebra: true, tq: 0, est: 'firme' }); amarra(j, 1.05, B);
    j.passo = (t, dt, jogo) => { j.tq += dt; const y0 = B.y + 0.03 * Math.sin(t * 1.1); if (j.est === 'firme') { novo.set(B.x + 0.05 * Math.sin(t * 0.7), y0 - j.peso * 0.08, B.z); if (j.peso > 0.3) { j.est = 'treme'; j.tq = 0; } } else if (j.est === 'treme') { const k = j.tq / 1.5; novo.set(B.x + 0.05 * k * Math.sin(t * 57), y0 - 0.08 - 0.1 * k, B.z + 0.05 * k * Math.sin(t * 49)); if (Math.random() < dt * 14) part.solta('po', at.set(m.position.x, m.position.y - 0.5, m.position.z), 1, { espalha: 4, sobe: -0.5 }); if (k >= 1) { j.est = 'cai'; j.tq = 0; j.solto = true; jogo?.treme(0.4); } } else if (j.est === 'cai') { novo.copy(m.position); novo.y = B.y - 0.18 - 9 * j.tq * j.tq; if (novo.y < 0.1 && !j.caiu) { j.caiu = true; jogo?.desenho.coroa(B.x, B.z, 1.3); lago.anel(B.x, B.z, t, 2.4); lago.anel(B.x, B.z, t + 0.3, 1.6); } if (j.tq > 3.4) { j.est = 'sobe'; j.tq = 0; j.caiu = false; } } else { const k = Math.min(1, j.tq / 1.1), e = k * k * (3 - 2 * k); novo.set(B.x, lerp(B.y + 4.5, y0, e), B.z); j.solto = false; if (k >= 1) j.est = 'firme'; } }; }
  // laje pendulo: balanca de um lado para o outro
  { const B = V(4.6, 3.0, -41.8), m = pedra(1.38, B.x, B.y, B.z, Math.PI / 2), L = teto(B.x, B.z, B.y + 2) - B.y, j = mapaJ(m, V(1.15, 0, 1.1)); amarra(j, 1.0, B); j.passo = (t) => { const x = 1.6 * Math.sin(t * 0.95); novo.set(B.x + x, B.y + (x * x) / (2 * L) - j.peso * 0.07, B.z); }; }
  // ---------- estacas: a rede do cacador que cair aqui fica esticada e vira cama elastica ----------
  { const W = []; for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = ESTACAS.x + i * 1.32, z = ESTACAS.z + k * 1.32; W.push(G.toco(0.17, 0.14, 5.6, { p: [x, ESTACAS.y - 2.35, z], r: [k * 0.05, i * 2, -i * 0.05], tom: 0.9 }), G.toco(0.2, 0.2, 0.09, { p: [x - i * 0.02, ESTACAS.y + 0.12, z - k * 0.02], tom: 0.55 }), G.toco(0.2, 0.2, 0.09, { p: [x - i * 0.02, ESTACAS.y + 0.24, z - k * 0.02], tom: 0.62 })); } const g = G.junta(W), m = new THREE.Mesh(g, mats.velha()); m.name = 'estacas'; camadas.forEach((c) => m.layers.enable(c)); cena.add(m); geos.push(g); }
  // cama elastica: a mesma rede simulada, amarrada pelos cantos nas quatro estacas
  const pano = new Pano(cena, rede, { nome: 'cama' }), presos = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k], q) => [CANTOS[q], ESTACAS.x + i * 1.32, ESTACAS.y + 0.18, ESTACAS.z + k * 1.32]), lugarR = V(ESTACAS.x, ESTACAS.y + 0.18, ESTACAS.z); pano.tamanho(2.52, 2.52, 3.3); pano.inicia(lugarR, 0, 1);
  const cama = { t: 0, usada: false, arma(outra) { this.t = 16; if (outra) { pano.pos.set(outra.pos); pano.ant.set(outra.ant); } else pano.inicia(lugarR, 0, 1); pano.sobra = 0; pano.u.uSome.value = 0; pano.visivel = true; }, passo(t, dt, jogo) {
    if (this.t <= 0) return; this.t -= dt; pano.passo(dt, { g: 7, ar: 1.1, presos }); pano.visivel = this.t > 2.4 || Math.sin(t * 26) > -0.2; if (this.t <= 0) { pano.visivel = false; jogo?.desenho.estoura(lugarR, 0.8); return; }
    const p = jogo?.pato; if (!p) return; const dx = p.pos.x - ESTACAS.x, dz = p.pos.z - ESTACAS.z; if (Math.abs(dx) < 1.55 && Math.abs(dz) < 1.6 && p.vel.y <= 0.5 && p.pos.y < ESTACAS.y + 0.28 && p.pos.y > ESTACAS.y - 0.7) { p.salta(15.4); p.pos.y = ESTACAS.y + 0.25; this.usada = true; this.t = Math.max(this.t, 5); pano.empurra((k, x, y, z, o) => { const d = Math.hypot(x - p.pos.x, z - p.pos.z); o[1] = -11 * Math.max(0, 1 - d / 1.15); }); jogo.desenho.risca('risco', p.pos, 8, { v: V(0, 7, 0), espalha: 1.6, vida: 0.35, tam: 0.5 }); jogo.vibra(0.6, 120); } } };
  // ---------- pontos salvos: lanterna num poste, apagada ate o pato chegar ----------
  const pontos = [[-1.55, 3.0, -18.5, -0.9, -17.8], [-9.95, 2.4, -37.95, -9.9, -36.4], [17.6, 6.8, -40.4, 18.3, -39.2], [32.6, 0.45, -47.4, 31.5, -48.6]].map(([x, y, z, px, pz]) => { const E = 2.15, c = tiro(V(x, y + 1.6, z), V(0, -1, 0), 5)?.point.y ?? y, mt = acende(acendeVidro(poste.mat, VIDRO)), m = new THREE.Mesh(poste.pecas[0].geo, mt); m.scale.setScalar(E); m.position.set(x, c - 0.05, z); m.rotation.y = Math.atan2(-(pz - z), px - x); m.name = 'ponto salvo'; camadas.forEach((q) => m.layers.enable(q)); cena.add(m); m.updateMatrix(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(so(reduz(poste.pecas[0].geo, 700, { erro: 0.3 })), 3)); geos.push(g.applyMatrix4(m.matrix)); const vai = ROTA[Math.min(ROTA.length - 1, 1 + ROTA.reduce((m, q, i) => (Math.hypot(q[0] - px, q[2] - pz) < Math.hypot(ROTA[m][0] - px, ROTA[m][2] - pz) ? i : m), 0))]; return { p: V(px, y, pz), giro: Math.atan2(vai[0] - px, vai[2] - pz), aceso: false, brasa: mt.userData.brasa, luz: VIDRO.clone().applyMatrix4(m.matrix), k: 0 }; });
  return {
    jangadas, movel, geos, pontos, cama, lajes: jangadas.filter((j) => j.fios).map((j) => j.m),
    seguro: (p) => pontos.some((c) => Math.hypot(c.p.x - p.x, c.p.z - p.z) < 2.9 && Math.abs(c.p.y - p.y) < 1.6),
    acende(i) { pontos.forEach((c, k) => { c.aceso = !!pontos[i] && (k === i || c.p.z > pontos[i].p.z); }); return pontos[i] ? { pos: pontos[i].p.clone(), giro: pontos[i].giro } : null; }, // volta ao estado do jogo salvo
    passo(t, dt, jogo) {
      for (const j of jangadas) { if (j.folha) { j.passo(t, dt, jogo); continue; } novo.copy(j.m.position); j.passo(t, dt, jogo); if (dt > 0) j.vel.subVectors(novo, j.m.position); if (j.est === 'sobe' || j.solto) j.vel.y = Math.min(0, j.vel.y); j.m.position.copy(novo); if (j.fios) for (const f of j.fios) { at.copy(j.m.position).add(f.p); if (j.est === 'cai') cordas.liga(f.i, f.de, at.set(f.de.x, Math.max(f.de.y - 1.6, 0), f.de.z)); else cordas.liga(f.i, f.de, at); } }
      cama.passo(t, dt, jogo);
      for (const c of pontos) { c.k += ((c.aceso ? 1 : 0) - c.k) * (1 - Math.exp(-5 * dt)); const f = 1 + 0.08 * Math.sin(t * 11 + c.p.x); c.brasa.setRGB(0.05 + 2.6 * c.k, 0.32 + 1.5 * c.k, 0.16 + 0.55 * c.k).multiplyScalar(f); const p = jogo?.pato; if (p && jogo.jogando && !c.aceso && p.chao && Math.hypot(p.pos.x - c.p.x, p.pos.z - c.p.z) < 2.6 && Math.abs(p.pos.y - c.p.y) < 1.2) { c.aceso = true; for (const q of pontos) if (q !== c && q.p.z > c.p.z) q.aceso = true; p.inicio = { pos: c.p.clone(), giro: c.giro }; jogo.aoSalvar?.(pontos.indexOf(c)); part.solta('brilho', c.luz, 14, { espalha: 1.6, sobe: 2 }); jogo.desenho.risca('estrela', c.luz, 6, { espalha: 2.6, sobe: 2.5, g: 6, vida: 0.9, tam: 0.2 }); jogo.diz('Ponto salvo! Se a rede te pegar, você volta para cá.', 4); } }
    },
  };
}
