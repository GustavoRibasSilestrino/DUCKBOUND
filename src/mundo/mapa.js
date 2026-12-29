// Mapa provisorio do oasis. Cada elemento e montado aqui; quando chegar o modelo definitivo, troca-se so a geometria.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import * as G from './geo.js';
import { altura, normalT, criaTerreno, sorteio, ruido2, fbm2, SOL, PLATOS } from './terreno.js';
import { espalha, colisao, criaBicos } from './itens.js';
import { Solidos } from '../jogo/solidos.js';
import { reduz } from '../render/leve.js';
import { criaFolha, sombraFolha } from '../render/materiais.js';
import { CAMADA } from '../render/pipeline.js';

export const INICIO = new THREE.Vector3(0.6, 0, 33);
const O = new THREE.Object3D(), V = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

export function criaMapa(cena, mats, cfg, { pedras, cactos, portal, ouro }) {
  const rnd = sorteio(4), solidos = [], mapa = { lampioes: [], jangadas: [], bicos: [], movel: [], capim: [], solidos: new Solidos(), escaladas: [] };
  const add = (g, m, { solido = true, sombra = true, recebe = true, nome = '' } = {}) => { const o = new THREE.Mesh(g, m); o.castShadow = sombra; o.receiveShadow = recebe; o.name = nome; cena.add(o); if (solido) solidos.push(g); return o; };
  const inst = (g, m, lista, { solido = null, sombra = true, camada, prof } = {}) => { if (!lista.length) return null; const o = new THREE.InstancedMesh(g, m, lista.length); lista.forEach((l, i) => { O.position.set(l.x, l.y, l.z); O.rotation.set(l.rx ?? 0, l.a ?? 0, l.rz ?? 0); if (l.n) { O.quaternion.setFromUnitVectors(Y, l.n); O.rotateY(l.a ?? 0); } typeof l.s === 'number' ? O.scale.setScalar(l.s) : O.scale.set(...l.s); O.updateMatrix(); o.setMatrixAt(i, O.matrix); if (solido) { const c = solido.clone(); c.applyMatrix4(O.matrix); solidos.push(c); } }); o.castShadow = sombra; o.receiveShadow = true; if (prof) o.customDepthMaterial = prof; if (camada !== undefined) o.layers.set(camada); o.computeBoundingSphere(); cena.add(o); return o; };
  const livre = []; const reserva = (x, z, r) => livre.push([x, z, r]); const cabe = (x, z, r = 0) => livre.every(([a, b, c]) => Math.hypot(x - a, z - b) > c + r);
  reserva(INICIO.x, INICIO.z, 3.5); reserva(0, 20, 3); reserva(16, 24, 2.6); reserva(-11, 32, 4.5); reserva(portal.malha.position.x, portal.malha.position.z, 7); solidos.push(...portal.geos);

  const terreno = criaTerreno(mats.terreno); cena.add(terreno); solidos.push(terreno.geometry);

  // ---------- arco de pedra na direcao do sol ----------
  const dir = new THREE.Vector3(SOL.x, 0, SOL.z).normalize(), perp = new THREE.Vector3(-dir.z, 0, dir.x), C0 = dir.clone().multiplyScalar(30), TOPO = 12.4;
  const garco = G.arco(C0, perp, 11.5, TOPO); add(garco, mats.rocha, { nome: 'arco' }); const pA = C0.clone().addScaledVector(perp, -11.5), pB = C0.clone().addScaledVector(perp, 11.5); reserva(pA.x, pA.z, 6); reserva(pB.x, pB.z, 6);

  // ---------- pedras ----------
  const PP = pedras.pecas, matP = pedras.mat.clone(); matP.color.set('#ffc490').multiplyScalar(1.25); const lp = [[], [], []], ALTAS = [1, 7, 10, 10, 15, 15, 20, 21, 22], TODAS = PP.map((_, i) => i);
  const rocha = (k, x, z, s, af = 0.35, a = rnd() * 6.3) => { const e = Array.isArray(s) ? s : [s, s * (0.8 + rnd() * 0.4), s]; let piso = altura(x, z); for (let i = 0; i < 8; i++) piso = Math.min(piso, altura(x + Math.cos(i * 0.785) * e[0] * 0.75, z + Math.sin(i * 0.785) * e[2] * 0.75) + e[1] * 0.12); const l = e[1] / e[0] > 1.15 ? ALTAS : TODAS, q = l[Math.floor(rnd() * l.length)], t = PP[q].tam, f = (2.1 * e[0]) / Math.max(t.x, t.z); lp[k].push({ k: q, x, y: piso - 0.12 * t.y * f, z, a, s: [f, f * Math.min(1.5, Math.max(0.85, e[1] / e[0])), f] }); };
  for (let i = 0; i < 46; i++) { const a = rnd() * 6.283, r = 60 + rnd() * 9; const x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(Math.atan2(Math.sin(a - Math.atan2(SOL.z, SOL.x)), Math.cos(a - Math.atan2(SOL.z, SOL.x)))) < 0.3) continue; const s = 2.2 + rnd() * 4.2; rocha(i % 3, x, z, [s, s * (0.9 + rnd() * 1.3), s], 0.2); }
  for (let i = 0; i < 260 && lp[0].length + lp[1].length + lp[2].length < 92; i++) { const a = rnd() * 6.283, r = 20 + rnd() * 36, x = Math.cos(a) * r, z = Math.sin(a) * r, s = 0.35 + rnd() ** 3 * 2.1; if (!cabe(x, z, s + 0.6) || altura(x, z) < -0.9) continue; rocha(i % 3, x, z, s); reserva(x, z, s * 0.9); }
  for (const p of [pA, pB]) for (let i = 0; i < 5; i++) { const a = rnd() * 6.283; rocha(i % 3, p.x + Math.cos(a) * 5.2, p.z + Math.sin(a) * 5.2, 0.9 + rnd() * 1.3); }
  for (const m of espalha(cena, PP, matP, lp.flat(), { cel: 34, nome: 'pedras' })) solidos.push(m.geometry);

  // ---------- cais, pergola e cata-vento (madeira) ----------
  const W = [], T = G.tabua, K = G.toco; const cais = 0.62;
  for (let z = 26.6; z > 10.6; z -= 0.47) { if (z < 13 && rnd() < 0.25) continue; W.push(T(2.5 + rnd() * 0.25, 0.10, 0.42, { p: [(rnd() - 0.5) * 0.12, cais, z], r: [(rnd() - 0.5) * 0.02, (rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.02] })); }
  for (const x of [-1.05, 1.05]) W.push(T(0.16, 0.18, 16, { p: [x, cais - 0.14, 18.7], tom: 0.7 }));
  for (let z = 25.5; z > 10; z -= 3.7) for (const x of [-1.2, 1.2]) W.push(K(0.15, 0.13, 4.6, { p: [x, -1.15, z], tom: 0.75 }));
  for (let i = 0; i < 4; i++) { const z = 27 + i * 0.5; W.push(T(2.4, 0.1, 0.44, { p: [0, Math.max(cais, altura(0, z) + 0.05), z] })); }
  const px = -11, pz = 32, py = altura(px, pz), pa = 0.35, rot = (x, z) => [px + Math.cos(pa) * x + Math.sin(pa) * z, pz - Math.sin(pa) * x + Math.cos(pa) * z]; const pp = (x, y, z) => { const q = rot(x, z); return [q[0], py + y, q[1]]; };
  for (const x of [-2.6, 2.6]) for (const z of [-2, 2]) W.push(K(0.17, 0.14, 4.6, { p: pp(x, 1.5, z) })); for (const z of [-2, 2]) W.push(T(6.4, 0.2, 0.18, { p: pp(0, 3.62, z), r: [0, pa, 0], tom: 0.85 }));
  for (let x = -3; x <= 3.01; x += 0.5) W.push(T(0.22, 0.08, 5, { p: pp(x, 3.78, 0), r: [0, pa, (rnd() - 0.5) * 0.08] })); for (let i = 0; i < 9; i++) W.push(T(5.6, 0.1, 0.46, { p: pp(0, 0.16, -2 + i * 0.5), r: [0, pa, 0] }));
  for (const [x, z, y] of [[-1.7, 1.2, 0], [-0.75, 1.35, 0], [-1.3, 1.25, 0.92]]) { const s = 0.9; W.push(T(s, s, s, { p: pp(x, 0.22 + y + s / 2, z), r: [0, pa + rnd() * 0.5, 0], tom: 1.1 })); for (const e of [-1, 1]) W.push(T(s * 1.06, 0.12, s * 1.06, { p: pp(x, 0.22 + y + s / 2 + e * s * 0.42, z), r: [0, pa + 0.1, 0], tom: 0.7 })); }
  for (const [x, z] of [[1.9, 1.3], [2.0, 0.45]]) { W.push(K(0.36, 0.36, 1.0, { p: pp(x, 0.72, z), lados: 14 })); W.push(K(0.42, 0.42, 0.12, { p: pp(x, 0.72, z), lados: 14, tom: 0.55 })); }
  const mx = 16, mz = 24, my = altura(mx, mz), H = 9.6, perna = (x, z) => { const a = V.set(mx + x * 1.75, my - 0.5, mz + z * 1.75).clone(), b = new THREE.Vector3(mx + x * 0.35, my + H, mz + z * 0.35), d = b.clone().sub(a), g = K(0.13, 0.09, d.length()); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.clone().normalize()))); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); W.push(g); };
  for (const x of [-1, 1]) for (const z of [-1, 1]) perna(x, z); for (const [y, l] of [[2.4, 1.42], [4.8, 1.08], [7.2, 0.72]]) for (const s of [-1, 1]) { W.push(T(l * 2, 0.10, 0.10, { p: [mx, my + y, mz + s * l] }), T(0.10, 0.10, l * 2, { p: [mx + s * l, my + y, mz] })); }
  W.push(T(1.7, 0.1, 1.7, { p: [mx, my + H - 0.5, mz] }), T(0.35, 0.35, 0.9, { p: [mx, my + H + 0.2, mz + 0.1], tom: 0.6 }));
  // andaimes em volta do pe do arco: a escalada ate o topo
  const degraus = []; const eixo = Math.atan2(perp.z, perp.x); for (let i = 0; i < 5; i++) { const a = eixo + 2.5 - i * 0.62, r = 6.6 - i * 0.35, x = pB.x + Math.cos(a) * r, z = pB.z + Math.sin(a) * r, y = 1.9 + i * 2.35; degraus.push([x, y, z]); for (let j = -2; j <= 2; j++) W.push(T(2.5, 0.12, 0.46, { p: [x - Math.sin(-a) * 0 + Math.cos(a) * j * 0.5, y, z + Math.sin(a) * j * 0.5], r: [0, -a + Math.PI / 2, 0] })); W.push(K(0.16, 0.14, y + 3 - Math.min(0, altura(x, z)), { p: [x, (y - 3 + Math.min(0, altura(x, z))) / 2, z], tom: 0.8 })); }
  add(G.junta(W), mats.madeira, { nome: 'madeira' });

  // ---------- rotor do cata-vento: sombra girando, raios de sol girando e motion blur ----------
  const R = []; for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, g = T(0.40, 1.65, 0.03, { r: [0, 0.5, 0], cor: i % 6 ? '#7e8a8c' : '#a8342a' }); g.translate(0, 1.45, 0); g.rotateZ(a); R.push(g); } for (const r of [0.75, 1.75]) { const g = new THREE.TorusGeometry(r, 0.03, 5, 36); const n = g.attributes.position.count; g.setAttribute('tom', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.6), 3)); g.setAttribute('ao', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1)); R.push(g); } R.push(K(0.2, 0.2, 0.3, { r: [Math.PI / 2, 0, 0], tom: 0.5 }));
  const cab = new THREE.Group(); cab.position.set(mx, my + H + 0.35, mz); cab.rotation.y = -0.75; const rotor = new THREE.Mesh(G.junta(R), mats.madeira); rotor.castShadow = rotor.receiveShadow = true; rotor.position.z = 0.75; cab.add(rotor); const cauda = new THREE.Mesh(G.junta([T(0.07, 0.07, 2, { p: [0, 0, -1] }), T(0.05, 0.9, 1.1, { p: [0, 0.1, -2.3], cor: '#a8342a' })]), mats.madeira); cauda.castShadow = true; cab.add(cauda); cena.add(cab); mapa.rotor = rotor; mapa.movel.push(rotor); mapa.solidos.novo(rotor, rotor.geometry, { tris: 900 }); mapa.solidos.novo(cauda, cauda.geometry);

  // ---------- jangadas que andam no lago ----------
  const gj = () => { const l = []; for (let i = -2; i <= 2; i++) l.push(K(0.21, 0.2, 2.5, { r: [0, 0, Math.PI / 2], p: [0, 0, i * 0.44] })); for (const x of [-0.8, 0.8]) l.push(T(0.2, 0.08, 2.3, { p: [x, 0.22, 0], tom: 1.2 })); return G.junta(l); };
  for (const [a, b, per, f] of [[[0, 7.6], [-2.6, 4.6], 9, 0], [[-1, -8.5], [9, -13], 12, 0.3], [[12, -14], [16.5, -8], 10, 0.6], [[-13, -6], [-20, -9], 11, 0.1]]) { const m = new THREE.Mesh(gj(), mats.madeira); m.castShadow = m.receiveShadow = true; cena.add(m); mapa.jangadas.push({ m, a, b, per, f, meio: new THREE.Vector3(1.25, 0.28, 1.12), vel: new THREE.Vector3() }); mapa.movel.push(m); }

  // ---------- lampioes ----------
  const L = [], vidro = [], ferro = (g, cor = '#2a2623') => { const n = g.attributes.position.count; const c = new THREE.Color(cor); const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; }, PW = [];
  const degrau = (x, y, z, r) => mapa.jangadas.push({ fixa: true, redonda: r, m: { position: new THREE.Vector3(x, y, z), userData: {} }, meio: new THREE.Vector3(r, 0, r), vel: new THREE.Vector3() }); // piso redondo que so segura quem vem de cima
  const lampiao = (x, y, z, h = 2.1, a = 0) => { if (h) { mapa.escaladas.push({ em: () => ({ x, z }), y0: y, y1: y + h, r: 0.09 }); degrau(x + Math.cos(a) * 0.12, y + h + 0.02, z - Math.sin(a) * 0.12, 0.3); } if (h) PW.push(K(0.085, 0.065, h + 0.4, { p: [x, y + h / 2 - 0.2, z] }), T(0.75, 0.07, 0.07, { p: [x + Math.cos(a) * 0.3, y + h - 0.04, z - Math.sin(a) * 0.3], r: [0, a, 0] })); const lx = x + (h ? Math.cos(a) * 0.55 : 0), lz = z - (h ? Math.sin(a) * 0.55 : 0), ly = y + h - 0.42; const c = (r0, r1, t, dy, s = 8) => { const g = new THREE.CylinderGeometry(r1, r0, t, s); g.translate(lx, ly + dy, lz); return g; }; L.push(ferro(c(0.13, 0.13, 0.05, -0.17)), ferro(c(0.17, 0.05, 0.11, 0.20)), ferro(c(0.015, 0.015, 0.16, 0.32, 4))); for (let i = 0; i < 4; i++) { const g = new THREE.CylinderGeometry(0.011, 0.011, 0.32, 4); g.translate(lx + Math.cos(i * 1.571 + 0.78) * 0.12, ly, lz + Math.sin(i * 1.571 + 0.78) * 0.12); L.push(ferro(g)); } const v = new THREE.CylinderGeometry(0.085, 0.10, 0.27, 10); v.translate(lx, ly - 0.01, lz); vidro.push(v); mapa.lampioes.push(new THREE.Vector4(lx, ly, lz, 1)); };
  lampiao(1.32, cais, 24.6, 2.1, 0); lampiao(-1.32, cais, 18.8, 2.1, Math.PI); lampiao(1.32, cais, 12.6, 2.1, 0); lampiao(-7.4, altura(-7.4, -5.2), -5.2, 2, 0.6); { const q = pp(2.6, 2.75, 2); lampiao(q[0], q[1] + 0.42, q[2] + 0.22, 0); const w = pp(-2.6, 2.75, 2); lampiao(w[0], w[1] + 0.42, w[2] + 0.22, 0); } lampiao(9, altura(9, 31), 31, 2.2, 2.6); { const [x, y, z] = degraus[2]; lampiao(x + 0.9, y, z + 0.4, 1.7, 0.4); } lampiao(-30, altura(-30, -14), -14, 2, 0);
  add(G.junta(L), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.45 })); add(G.junta(PW), mats.madeira); mapa.vidro = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.50, 0.14).multiplyScalar(9), toneMapped: false }); add(G.junta(vidro), mapa.vidro, { solido: false, sombra: false });
  mapa.luzes = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xffa04a, 0, 11, 1.8); cena.add(l); return l; });

  // ---------- vegetacao ----------
  const fPalma = criaFolha({ vento: 0.16, translucido: 0.55, chave: 'palma' }), fJunco = criaFolha({ vento: 0.13, translucido: 0.5, chave: 'junco', amassa: true }), fGrama = criaFolha({ vento: 0.16, translucido: 0.6, chave: 'grama', amassa: true }), sPalma = sombraFolha(0.16);
  const palm = [[], []]; for (const [x, z, s] of [[-5.9, -3.4, 0.92], [-8.4, -6.0, 0.72], [-17, 22, 1.05], [-19.4, 19.6, 0.86], [22.6, 12.6, 1.1], [25, 10.4, 0.85], [-26, 4, 1.0], [6, -28.5, 1.05], [3.2, -30.2, 0.8], [-14, -25.5, 0.95], [9.8, 34.5, 1.0], [30, 27, 0.9]]) { palm[palm[0].length > palm[1].length ? 1 : 0].push({ x, y: altura(x, z), z, a: rnd() * 6.3, s }); reserva(x, z, 1.1); }
  palm.forEach((l, i) => inst(G.palmeira(5 + i * 9), fPalma, l, { prof: sPalma })); palm.forEach((l, i) => { const T = G.troncoPalmeira(5 + i * 9); for (const p of l) { const c = Math.cos(p.a), n = Math.sin(p.a), em = (y) => { const o = T.em((y - p.y) / p.s); return { x: p.x + (o.x * c + o.z * n) * p.s, z: p.z + (-o.x * n + o.z * c) * p.s }; }, g = T.geo.clone(), alto = p.y + T.H * p.s, k = em(alto); O.position.set(p.x, p.y, p.z); O.rotation.set(0, p.a, 0); O.scale.setScalar(p.s); O.updateMatrix(); solidos.push(g.applyMatrix4(O.matrix)); mapa.escaladas.push({ em, y0: p.y, y1: alto + 0.2, r: 0.24 * p.s }); degrau(k.x, alto + 0.2, k.z, 1.25 * p.s); } }); // tronco inclinado de verdade, que se escala, e a copa aguenta o pato
  const PC = cactos.pecas, GRANDES = [8, 9, 11, 2, 4, 5, 8, 9, 11, 3, 6, 7, 12, 0], cac = []; for (let i = 0, n = 0; i < 700 && n < 38; i++) { const a = rnd() * 6.283, r = 33 + rnd() * 26, x = Math.cos(a) * r, z = Math.sin(a) * r, y = altura(x, z); if (y < 1.1 || normalT(x, z).y < 0.93 || !cabe(x, z, 1.6)) continue; cac.push({ k: GRANDES[n % GRANDES.length], x, y: y - 0.06, z, a: rnd() * 6.3, s: 0.85 + rnd() * 0.5 }); reserva(x, z, 1.7); n++; }
  // o braco mais alto de cada cacto e por onde se sobe, com um piso na ponta
  const ponta = PC.map((q) => { const p = q.geo.attributes.position, m = new THREE.Vector3(0, -9, 0); for (let i = 0; i < p.count; i++) if (p.getY(i) > m.y) m.fromBufferAttribute(p, i); let n = 0, x = 0, z = 0; for (let i = 0; i < p.count; i++) if (p.getY(i) > m.y - q.tam.y * 0.12 && Math.hypot(p.getX(i) - m.x, p.getZ(i) - m.z) < 0.3) { n++; x += p.getX(i); z += p.getZ(i); } return m.set(x / n, m.y, z / n); });
  for (const c of cac) { const t = ponta[c.k], cs = Math.cos(c.a), sn = Math.sin(c.a), x = c.x + (t.x * cs + t.z * sn) * c.s, z = c.z + (-t.x * sn + t.z * cs) * c.s, y = c.y + t.y * c.s; degrau(x, y - 0.02, z, 0.36); if (y - c.y > 1.7) mapa.escaladas.push({ em: () => ({ x, z }), y0: c.y, y1: y, r: 0.32 }); }
  const ag = []; for (let i = 0; i < 900 && ag.length < 34; i++) { const a = rnd() * 6.283, r = 27 + rnd() * 32, x = Math.cos(a) * r, z = Math.sin(a) * r, y = altura(x, z); if (y < 0.9 || normalT(x, z).y < 0.9 || !cabe(x, z, 0.5)) continue; ag.push({ k: 1, x, y: y - 0.05, z, a: rnd() * 6.3, s: 0.45 + rnd() * 0.45 }); } espalha(cena, PC, cactos.mat, cac, { cel: 34, nome: 'cactos' }); for (const m of espalha(cena, PC, cactos.mat, ag, { cel: 34, nome: 'agaves' })) { m.castShadow = false; m.layers.set(CAMADA.SEM_REFLEXO); }
  const leve = PC.map((q) => reduz(q.geo, 420, { erro: 0.3 })); for (const c of [...cac, ...ag]) { O.position.set(c.x, c.y, c.z); O.rotation.set(0, c.a, 0); O.scale.setScalar(c.s); O.updateMatrix(); const g = new THREE.BufferGeometry(); g.setAttribute('position', leve[c.k].attributes.position.clone()); g.setIndex(leve[c.k].index); solidos.push(g.applyMatrix4(O.matrix)); }
  const jun = []; for (let i = 0; i < 4000 && jun.length < 210; i++) { const a = rnd() * 6.283, r = 15 + rnd() * 17, x = Math.cos(a) * r, z = Math.sin(a) * r, y = altura(x, z); if (y < -0.62 || y > 0.12 || Math.abs(x) < 2.6 && z > 8 || !cabe(x, z, 0.2) || ruido2(x * 0.22 + 5, z * 0.22) < 0.05) continue; jun.push({ x, y: Math.max(y, -0.5), z, a: rnd() * 6.3, s: 0.7 + rnd() * 0.45 }); } inst(G.taboa(4), fJunco, jun);
  // capim em 14 setores, para a placa so desenhar o que aparece
  const set = Array.from({ length: 14 }, () => []); for (let i = 0, n = 0; i < 60000 && n < 11500; i++) { const a = rnd() * 6.283, r = 18 + Math.sqrt(rnd()) * 36, x = Math.cos(a) * r, z = Math.sin(a) * r, y = altura(x, z); if (y < 0.28 || y > 3.6) continue; const d = fbm2(x * 0.075 + 3, z * 0.075, 3) + 0.42 - Math.abs(y - 1.1) * 0.24 - (r > 42 ? (r - 42) * 0.05 : 0); if (d < rnd() * 0.7 || normalT(x, z).y < 0.9 || Math.abs(x) < 1.4 && z > 20 && z < 29 || Math.hypot(x - px, z - pz) < 3.1) continue; set[Math.floor((a / 6.2832) * 14) % 14].push({ x, y: y - 0.02, z, a: rnd() * 6.3, s: (0.7 + rnd() * 0.75) * (0.75 + d * 0.5) }); n++; }
  const gt = G.tufo(3, 7, 0.46); set.forEach((l) => { const m = inst(gt, fGrama, l, { sombra: false, camada: CAMADA.SEM_REFLEXO }); if (m) { m.userData.total = l.length; mapa.capim.push(m); } });
  mapa.grama = (p) => set.some((l) => l.some((g) => Math.abs(g.x - p.x) < 0.8 && Math.abs(g.z - p.z) < 0.8 && Math.abs(g.y - p.y) < 0.5)); // pisando no capim voam folhinhas

  // ---------- bicos de ouro ----------
  const es = (x, y, z) => mapa.bicos.push({ p: new THREE.Vector3(x, y, z), viva: true, s: 1 });
  for (const z of [22, 17, 12]) es(0, cais + 1.05, z); es(-4, altura(-4, -2) + 1, -2); es(-7.6, altura(-7.6, -2.4) + 1, -2.4); degraus.forEach(([x, y, z]) => es(x, y + 1.15, z)); for (const t of [0.40, 0.5, 0.60]) { const a = Math.PI * t; es(C0.x - Math.cos(a) * 11.5 * perp.x, TOPO + 2.9, C0.z - Math.cos(a) * 11.5 * perp.z); }
  for (const p of PLATOS) { es(p.x, altura(p.x, p.z) + 1, p.z); es(p.x + p.r * 0.5, altura(p.x + p.r * 0.5, p.z + 1) + 1, p.z + 1); } const pg = pp(0.6, 1.2, -0.4); es(...pg); for (const [x, z] of [[-20, 30], [25, 32], [-30, 14], [14, -34]]) es(x, altura(x, z) + 1, z);
  const bicos = criaBicos(cena, mapa.bicos, ouro, { luz: 0.4 });

  // ---------- colisao: tudo que e solido vira uma malha so com arvore BVH ----------
  const col = colisao(solidos); mapa.bvh = new MeshBVH(col, { maxLeafSize: 8 }); mapa.triangulos = col.attributes.position.count / 3;

  mapa.passo = (t, dt, pos) => {
    rotor.rotation.z -= dt * (2.6 + 1.1 * Math.sin(t * 0.21)); cab.rotation.y = -0.75 + 0.10 * Math.sin(t * 0.17);
    for (const j of mapa.jangadas) { if (!j.per) continue; const k = 0.5 - 0.5 * Math.cos((t / j.per + j.f) * Math.PI * 2), x = j.a[0] + (j.b[0] - j.a[0]) * k, z = j.a[1] + (j.b[1] - j.a[1]) * k, y = 0.10 + 0.035 * Math.sin(t * 1.3 + j.f * 9) - (j.peso ?? 0) * 0.09; j.vel.set(x - j.m.position.x, y - j.m.position.y, z - j.m.position.z); j.m.position.set(x, y, z); j.m.rotation.set(0.018 * Math.sin(t * 1.1 + j.f * 5), 0, 0.018 * Math.cos(t * 0.9)); }
    bicos.passo(t, dt);
    const pis = 1 + 0.07 * Math.sin(t * 11) + 0.05 * Math.sin(t * 17.3); mapa.pisca = pis; mapa.lampioes.sort((a, b) => (a.x - pos.x) ** 2 + (a.z - pos.z) ** 2 - (b.x - pos.x) ** 2 - (b.z - pos.z) ** 2); mapa.luzes.forEach((l, i) => { const p = mapa.lampioes[i]; l.position.set(p.x, p.y, p.z); l.intensity = 9 * pis; }); mapa.lampioes.forEach((l) => (l.w = pis));
  };
  mapa.nivelGrama = (k) => mapa.capim.forEach((m) => (m.count = Math.round(m.userData.total * k))); return mapa;
}
