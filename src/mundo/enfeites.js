// O que veste a caverna: a placa e o poste da mina, barris, cogumelos que brilham, as paredes de pedra e as
// formacoes do teto e da agua. Tudo entra na colisao; as formacoes sao sorteadas longe do caminho dos pulos.
import * as THREE from 'three';
import { sorteio } from './terreno.js';
import { espalha } from './itens.js';
import { acendeVidro } from './lanternas.js';
import { ROTA, VITORIAS, ESTACAS, VIDRO } from './fase.js';
import { reduz } from '../render/leve.js';
import { acende } from '../render/pendentes.js';
import { pedraDesenhada, contorna } from '../render/contorno.js';

const V = (...a) => new THREE.Vector3(...a), CIMA = V(0, 1, 0), BAIXO = V(0, -1, 0);
const POSTE = { x: -2.844, z: 8.87, s: 3.4 }; // o vidro cai em cima da 16a luz da caverna
const BARRIS = [[-3.55, 9.0, 1.02, 0.4], [-4.42, 8.55, 1.02, 2.1], [2.75, 9.25, 1.02, 1.2], [3.65, 8.6, 0.88, 4], [28.6, -57.4, 1.05, 0.7], [28.1, -56.3, 0.95, 2.6], [48.2, -51.6, 1.05, 1.9]]; // x, z, tamanho, giro
// paredes encostadas na rocha: peca, de onde se olha (x, z), para que lado (graus), tamanho, quanto entra na rocha
const PAREDES = [[3, -9.4, -29.6, 270, 16, 0.5], [0, 37, -62, 200, 15, 0.7], [1, 47, -55, 60, 17, 0.7], [3, 48, -61, 95, 12, 0.5], [1, -5, 8, 292, 13, 0.6], [0, 5, 7.4, 70, 12, 0.5]];

export function distRota(x, z) { let m = 99; for (let i = 0; i < ROTA.length - 1; i++) { const [a, , b] = ROTA[i], [c, , d] = ROTA[i + 1], u = c - a, v = d - b, k = THREE.MathUtils.clamp(((x - a) * u + (z - b) * v) / (u * u + v * v), 0, 1); m = Math.min(m, Math.hypot(x - a - u * k, z - b - v * k)); } return m; }

export function criaEnfeites(cena, U, { tiro, chao, fundo, d, camadas, bicos, modelos: { placa, barril, poste, muro, cogumelo, formacao } }) {
  const geos = [], paraCam = [], postas = [], rnd = sorteio(41), leves = (m, n, erro = 0.2) => m.pecas.map((p) => ({ ...p, geo: reduz(p.geo, n, { erro }) })), poe = (pecas, mat, lista, nome, { traco = false, bate = true, cam = false } = {}) => { const l = espalha(cena, pecas, mat, lista, { camadas, nome }); for (const m of l) { if (traco) contorna(m); if (bate) geos.push(m.geometry); if (cam) paraCam.push(m.geometry); } return l; };
  // ---------- mina ----------
  const y0 = (x, z, y = 2.4) => chao(x, z, y)?.y ?? 0.4; poe(placa.pecas, acende(placa.mat.clone()), [{ k: 0, x: -0.6, y: y0(-0.6, 10.15) - 0.03, z: 10.15, a: Math.PI, s: 4.6 }], 'placa');
  const matPoste = acende(acendeVidro(poste.mat, VIDRO)); poe(poste.pecas, matPoste, [{ k: 0, x: POSTE.x, y: 2.62 - VIDRO.y * POSTE.s, z: POSTE.z, a: 0, s: POSTE.s }], 'poste');
  poe(barril.pecas, acende(barril.mat.clone()), BARRIS.map(([x, z, s, a]) => { postas.push([x, z, 0.6]); return { k: 0, x, y: y0(x, z) - 0.02, z, a, s }; }), 'barril');
  // ---------- cogumelos: um grande em cada foco de luz verde, com filhotes em volta ----------
  const uB = { value: 1 }, matC = cogumelo.mat.clone(); matC.defines = { ...matC.defines, SOLF: '.12' }; matC.onBeforeCompile = (sh) => { sh.uniforms.uTempo = U.uTempo; sh.uniforms.uB = uB; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOnde;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOnde=position;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOnde; uniform float uTempo,uB;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float s=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)),p=.84+.16*sin(uTempo*1.15+vOnde.x*.9+vOnde.z*.7); totalEmissiveRadiance+=uB*p*(diffuseColor.rgb*(.05+.42*smoothstep(.10,.42,s))+vec3(.002,.016,.011)); }`); }; matC.customProgramCacheKey = () => 'cogumelo'; acende(matC);
  const grande = leves(cogumelo, 2600), miudo = leves(cogumelo, 900), lG = [], lM = [], n = V(); d.brilhos.filter((b) => b.tipo === 0).forEach((b, i) => { const k = [0, 5, 3, 1, 4, 0, 7, 2, 5, 6, 0, 3][i % 12], s = (1.02 * b.forca * (0.9 + rnd() * 0.25)) / cogumelo.pecas[k].tam.y, [x, y, z] = b.p; n.fromArray(b.n).lerp(CIMA, 0.72).normalize(); lG.push({ k, x, y: y - 0.05, z, a: rnd() * 6.28, s, n: n.clone() }); postas.push([x, z, 0.7]);
    for (let j = 0, f = 0; j < 14 && f < 3; j++) { const a = rnd() * 6.28, q = 0.62 + rnd() * 0.6, u = x + Math.cos(a) * q, w = z + Math.sin(a) * q, c = chao(u, w, y + 0.9); if (!c || c.y < 0.03 || Math.abs(c.y - y) > 0.75 || c.n.y < 0.55) continue; f++; const g = rnd() < 0.7 ? k : (k + 3) % 8; lM.push({ k: g, x: u, y: c.y - 0.03, z: w, a: rnd() * 6.28, s: (0.28 + rnd() * 0.32) / cogumelo.pecas[g].tam.y, n: c.n.clone().lerp(CIMA, 0.6).normalize() }); } }); poe(grande, matC, lG, 'cogumelo', { bate: false }); poe(miudo, matC, lM, 'cogumelo', { bate: false });
  // ---------- pedra trabalhada: paredes encostadas e o caminho ate o portal ----------
  const lMuro = []; for (const [k, x, z, g, s, dentro] of PAREDES) { const a = (g * Math.PI) / 180, dir = V(Math.sin(a), 0, Math.cos(a)), h = tiro(V(x, 1.4, z), dir, 14); if (!h) continue; const f = muro.pecas[k].tam.z * s * 0.5 - dentro, p = h.point.clone().addScaledVector(dir, -f), base = Math.min(chao(p.x, p.z, 1.3)?.y ?? 0.4, chao(p.x - dir.x * f, p.z - dir.z * f, 1.3)?.y ?? 0.4); lMuro.push({ k, x: p.x, y: Math.max(base, -1.1) - 0.15, z: p.z, a: a + Math.PI, s }); postas.push([p.x, p.z, 0.13 * s]); }
  poe(leves(muro, 3400), pedraDesenhada(muro.mat, 0xadb79c), lMuro, 'muro', { traco: true, cam: true });
  // ---------- formacoes: dentes no teto, agulhas na beira da agua e colunas perto das paredes ----------
  const F = formacao.pecas, lF = [], livre = (x, z, r) => postas.every((p) => Math.hypot(p[0] - x, p[1] - z) > p[2] + r) && bicos.every((b) => Math.hypot(b[0] - x, b[2] - z) > r + 0.8), sorteia = (n, tenta) => { for (let i = 0, q = 0; i < 5000 && q < n; i++) { const x = d.min[0] + rnd() * (d.max[0] - d.min[0]), z = d.min[2] + rnd() * (d.max[2] - d.min[2]), o = tenta(x, z); if (!o) continue; lF.push(o); postas.push([x, z, o.r]); q++; } }, par = (x, y, z) => { let m = 9; for (let k = 0; k < 10; k++) m = Math.min(m, tiro(V(x, y, z), V(Math.cos(k * 0.628), 0, Math.sin(k * 0.628)), 9)?.distance ?? 9); return m; };
  const SALAO = 30.5, longeLuz = (x, z, r) => d.lampadas.every((l) => Math.hypot(l.x - x, l.z - z) > r), alto = (x, z) => { let y = 0; for (const [a, b, c] of ROTA) if (Math.hypot(a - x, c - z) < 6) y = Math.max(y, b); return y; };
  sorteia(5, (x, z) => { const f = fundo(x, z), t = tiro(V(x, 1.2, z), CIMA, 14), c = f < -0.1 ? { y: f } : chao(x, z, 1.4); if (x > SALAO || !t || !c || c.y < -1.6 || distRota(x, z) < 3.4 || !livre(x, z, 1.4) || VITORIAS.some((v) => Math.hypot(v[0] - x, v[1] - z) < 2.6) || Math.hypot(x - 44.5, z + 60.5) < 7 || Math.hypot(x, z - 7) < 7.5) return null; const H = t.point.y - c.y; if (H < 4 || H > 8.5 || par(x, 1.2, z) > 3.2 || par(x, 1.2, z) < 0.7) return null; const s = (H + 0.5) / F[2].tam.y, g = Math.min(s, 13.5); return { k: 2, x, y: c.y - 0.25, z, a: rnd() * 6.28, s: [g, s, g], r: 1.5 }; });
  sorteia(26, (x, z) => { const t = tiro(V(x, 2.2, z), CIMA, 16); if (!t || t.face.normal.y * (t.face.normal.y > 0 ? 1 : -1) < 0.62 || !longeLuz(x, z, 1.7) || distRota(x, z) < 1.7 || !livre(x, z, 0.6)) return null; const k = rnd() < 0.55 ? 4 : 5, h = 1.2 + rnd() * 1.5; if (t.point.y - h < alto(x, z) + 3.3) return null; return { k, x, y: t.point.y - h + 0.14, z, a: rnd() * 6.28, s: h / F[k].tam.y, r: 0.9 }; });
  sorteia(17, (x, z) => { const f = fundo(x, z), k = [0, 1, 3, 3, 1][Math.floor(rnd() * 5)]; if (x > SALAO || f > 0.7 || f < -1.15 || (f > -0.08 && f < 0.02) || distRota(x, z) < 2.3 || !livre(x, z, 0.8) || !longeLuz(x, z, 0.8) || VITORIAS.some((v) => Math.hypot(v[0] - x, v[1] - z) < 2.5) || Math.hypot(ESTACAS.x - x, ESTACAS.z - z) < 3.4 || Math.hypot(x - 44.5, z + 60.5) < 6.5 || Math.hypot(x - 1.5, z - 5) < 5.5 || (Math.abs(x + 0.6) < 2.2 && z > 3) || par(x, Math.max(f, 0) + 0.6, z) > 2.4) return null; const c = f < -0.05 ? f : chao(x, z, 1.4)?.y; if (c === undefined || Math.abs(c - f) > 0.4) return null; const h = Math.max(0, -f) + 0.7 + rnd() * 1.0; return { k, x, y: c - 0.1, z, a: rnd() * 6.28, s: h / F[k].tam.y, r: 0.9 }; });
  poe(leves(formacao, 1700), pedraDesenhada(formacao.mat, 0x7f8a78), lF, 'formacao', { traco: true, cam: true });
  return { geos, paraCam, postas, brasa: matPoste.userData.brasa, livre };
}
