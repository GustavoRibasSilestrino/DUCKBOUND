// As pedras do caminho, todas feitas do mesmo modelo enviado (rochedo.glb): o topo e aplainado na altura do pulo e as mais altas sao duas empilhadas.
// Os lugares vem de blender/caverna_1_malha.py, que esculpe dentro de cada uma um miolo um pouco menor.
import * as THREE from 'three';
import { espalha } from './itens.js';
import { pedraDesenhada, contorna } from '../render/contorno.js';
import { reduz } from '../render/leve.js';

export const TOM_PEDRA = 0xa3ad9b; // o mesmo tom esverdeado da parede
const V = (...a) => new THREE.Vector3(...a), CORTE = 0.46, MEIO = [0.02, -0.09], ABA = 0.33; // altura do corte, centro do topo e raio que ele tem, nas medidas do modelo
export function aplaina(rochedo, tris = 2400) { // -> a pedra com o topo chato, o centro do topo na origem
  const o = reduz(rochedo.pecas[0].geo, tris, { erro: 0.2 }), P = o.attributes.position.clone(), N = o.attributes.normal.clone(), n = V(), g = new THREE.BufferGeometry();
  for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y > CORTE) { P.setY(i, CORTE + (y - CORTE) * 0.05); n.fromBufferAttribute(N, i); n.set(n.x, Math.abs(n.y) * 20 + 0.4, n.z).normalize(); N.setXYZ(i, n.x, n.y, n.z); } } g.setAttribute('position', P); g.setAttribute('normal', N); g.setAttribute('uv', o.attributes.uv.clone()); g.setIndex(o.index.clone()); g.translate(-MEIO[0], -CORTE, -MEIO[1]); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
export const larguraDe = (raio) => raio / ABA; // escala que da um topo com esse raio
export function criaRochedos(cena, rochedo, { d, tiro, camadas }) {
  const geo = aplaina(rochedo), lista = [], { pilares, lajes, resgate, prateleiras } = d.fase; let n = 0;
  const poe = (x, z, topo, r, { fundo = -0.95, max = 1.35, giro, dupla = true } = {}) => { const s = larguraDe(r), a = giro ?? n * 2.4 + x, alto = (topo - fundo) / CORTE, sy = Math.min(alto, s * max); n++; lista.push({ k: 0, x, z, y: topo, a, s: [s, sy, s] }); if (dupla && alto > sy * 1.12) { const t = topo - CORTE * sy * 0.56, s2 = s * 1.16; lista.push({ k: 0, x: x + Math.cos(a) * 0.12, z: z + Math.sin(a) * 0.12, y: t, a: a + 2.1, s: [s2, (t - fundo) / CORTE, s2] }); } };
  for (const [x, z, y, r] of [...pilares, ...resgate]) poe(x, z, y, r); for (const [x, z, y, r] of lajes) poe(x, z, y, r, { max: 0.95, dupla: false });
  // prateleiras: pedras lado a lado na beirada que da para o vao; o meio e a rocha esculpida, coberta de relva
  const lado = (q) => Math.sign(tiro(q, V(0, 1, 0), 40)?.face.normal.y ?? 0), ar = lado(V(0.4, 1.6, 1.5));
  for (const [x, z, hx, hz, y] of prateleiras) { const r = Math.min(1.3, Math.min(hx, hz) * 0.62), e = r * 0.74, ax = hx - e, az = hz - e, per = 4 * (ax + az), postas = []; for (let u = 0; u < per; u += 0.2) { let q = u, px, pz, ox = 0, oz = 0; if (q < 2 * ax) { px = -ax + q; pz = -az; oz = -1; } else if ((q -= 2 * ax) < 2 * az) { px = ax; pz = -az + q; ox = 1; } else if ((q -= 2 * az) < 2 * ax) { px = ax - q; pz = az; oz = 1; } else { q -= 2 * ax; px = -ax; pz = az - q; ox = -1; }
    if (postas.some(([a, b]) => Math.hypot(a - px, b - pz) < r * 1.42) || lado(V(x + px + ox * (e + 0.7), y - 0.45, z + pz + oz * (e + 0.7))) !== ar) continue; postas.push([px, pz]); poe(x + px, z + pz, y, r, { max: 1.5, giro: u * 1.9 }); } }
  const mat = pedraDesenhada(rochedo.mat, TOM_PEDRA, { relva: true }), malhas = espalha(cena, [{ geo }], mat, lista, { camadas, nome: 'rochedo' }); malhas.forEach((m) => contorna(m)); return { geos: malhas.map((m) => m.geometry), lista, geo };
}
