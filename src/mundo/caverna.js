// A caverna onde o jogo comeca. Rocha e luz rebatida vem prontas de blender/ (caverna.dat); aqui ela ganha agua, pedras, madeira, pendentes e portal.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import * as G from './geo.js';
import { sorteio } from './terreno.js';
import { modelo, cru, espalha, colisao, criaPortal } from './itens.js';
import { acendeVidro, chama, ganchos, BRASA } from './lanternas.js';
import { criaMina, MINA } from './mina.js';
import { CAMADA } from '../render/pipeline.js';
import { Luminarias, acende, ambienteEscuro, LU } from '../render/pendentes.js';
import { Lago } from '../render/agua.js';
import { Particulas } from '../render/particulas.js';

const V = (...a) => new THREE.Vector3(...a), FX = [CAMADA.FIXA, CAMADA.SOMBRA];
async function le() {
  const r = await fetch(`${import.meta.env.BASE_URL}cenarios/caverna.dat`); if (!r.ok) throw new Error('caverna.dat ' + r.status); const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(b).getUint32(0, true), d = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n;
  d.geos = d.partes.map((p) => { const q = new Uint16Array(b, o + p.p, p.nv * 4), pos = new Float32Array(p.nv * 3), ao = new Float32Array(p.nv); for (let i = 0; i < p.nv; i++) { for (let k = 0; k < 3; k++) pos[i * 3 + k] = d.min[k] + (q[i * 4 + k] / 65535) * (d.max[k] - d.min[k]); ao[i] = q[i * 4 + 3] / 65535; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, o + p.n, p.nv * 4), 4, true)); g.setAttribute('gi', new THREE.BufferAttribute(new Uint8Array(b, o + p.g, p.nv * 4), 4, true)); g.setAttribute('ao', new THREE.BufferAttribute(ao, 1)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o + p.i, p.ni), 1)); g.computeBoundingSphere(); return g; });
  const [x, y, z] = d.sondas.dim, np = x * y * z; d.sondas.a = new Uint16Array(b, o + d.sondas.a, np * 4); d.sondas.b = new Uint16Array(b, o + d.sondas.b, np * 2); return d;
}

export async function criaCaverna({ r, cfg, U, mats, avisa }) {
  await avisa(0.3, 'Descendo na caverna…'); const [d, pedras, pend, lant, minaM] = await Promise.all([le(), modelo('pedras'), cru('pendentes'), modelo('lanternas'), modelo('mina'), modelo('portal')]);
  const cena = new THREE.Scene(), rocha = mats.caverna, madeira = mats.madeiraCaverna, rnd = sorteio(17); for (const g of d.geos) { const m = new THREE.Mesh(g, rocha); m.name = 'rocha'; FX.forEach((c) => m.layers.enable(c)); cena.add(m); }
  const bruta = new MeshBVH(colisao(d.geos), { maxLeafSize: 8 }), raio = new THREE.Ray(), tiro = (o, dir, max = 60) => { raio.origin.copy(o); raio.direction.copy(dir); const h = bruta.raycastFirst(raio, THREE.DoubleSide); return h && h.distance < max ? h : null; }, BAIXO = V(0, -1, 0), CIMA = V(0, 1, 0), chao = (x, z, y = 2) => { const h = tiro(V(x, y, z), BAIXO); return h ? { y: h.point.y, n: h.face.normal.clone().multiplyScalar(h.face.normal.y < 0 ? -1 : 1) } : null; };
  await avisa(0.5, 'Pendurando os pendentes…');

  // ---------- agua: fundura medida na propria rocha ----------
  const NX = 256, NZ = 256, x0 = d.min[0], z0 = d.min[2], sx = (d.max[0] - x0) / NX, sz = (d.max[2] - z0) / NZ, H = new Float32Array(NX * NZ).fill(NaN); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const h = tiro(V(x0 + (i + 0.5) * sx, 0.95, z0 + (j + 0.5) * sz), BAIXO, 6); if (h && Math.abs(h.face.normal.y) > 0.2) H[j * NX + i] = h.point.y; }
  for (let k = 0; k < 4; k++) { const C = H.slice(); for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const q = j * NX + i; if (!Number.isNaN(C[q])) continue; let s = 0, w = 0; for (const e of [q - 1, q + 1, q - NX, q + NX]) if (!Number.isNaN(C[e])) { s += C[e]; w++; } if (w) H[q] = s / w; } } for (let q = 0; q < H.length; q++) if (Number.isNaN(H[q])) H[q] = 1;
  const fundo = (x, z) => { const u = (x - x0) / sx - 0.5, v = (z - z0) / sz - 0.5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= NX - 1 || j >= NZ - 1) return 1; const f = u - i, g = v - j, q = j * NX + i; return (H[q] * (1 - f) + H[q + 1] * f) * (1 - g) + (H[q + NX] * (1 - f) + H[q + NX + 1] * f) * g; };
  const tx = new THREE.DataTexture(Uint16Array.from(H, THREE.DataUtils.toHalfFloat), NX, NZ, THREE.RedFormat, THREE.HalfFloatType); tx.minFilter = tx.magFilter = THREE.LinearFilter; tx.needsUpdate = true; const gA = new THREE.PlaneGeometry(d.max[0] - x0, d.max[2] - z0); gA.rotateX(-Math.PI / 2); gA.translate((d.max[0] + x0) / 2, 0, (d.max[2] + z0) / 2);
  const lago = new Lago(r, cfg, U, { mapa: tx, escala: new THREE.Vector4(1 / (d.max[0] - x0), 1 / (d.max[2] - z0), -x0 / (d.max[0] - x0), -z0 / (d.max[2] - z0)), geo: gA, caverna: true }); cena.add(lago.malha);
  const pocas = []; { const v = new Uint8Array(NX * NZ); for (let q = 0; q < H.length; q++) { if (v[q] || H[q] >= -0.02) continue; const b = new THREE.Box3(), p = [q]; v[q] = 1; while (p.length) { const e = p.pop(); b.expandByPoint(V(x0 + ((e % NX) + 0.5) * sx, 0, z0 + (Math.floor(e / NX) + 0.5) * sz)); for (const k of [e - 1, e + 1, e - NX, e + NX]) if (k >= 0 && k < H.length && !v[k] && H[k] < -0.02) { v[k] = 1; p.push(k); } } b.expandByVector(V(0.3, 0.05, 0.3)); if (b.max.x - b.min.x > 1) pocas.push(b); } }

  // ---------- madeira escorando os tuneis ----------
  let viga = null; const W = [], T = G.tabua, K = G.toco; for (const [x, z, a] of [[0.35, -8.8, 0.2], [2.7, -16.6, 0.42], [21.4, -40.6, 0.66 + Math.PI / 2 - 0.35], [28.2, -46.1, 0.66 + Math.PI / 2 - 0.35]]) {
    const lx = Math.cos(a), lz = Math.sin(a), c = V(x, 1.5, z), dir = V(lx, 0, lz), livre = (s, y) => tiro(V(x, y, z), dir.clone().multiplyScalar(s), 6)?.distance ?? 3, e = Math.min(2.25, livre(1, 1.5) - 0.12), f = Math.min(2.25, livre(-1, 1.5) - 0.12), teto = tiro(c, CIMA)?.point.y ?? 5, alt = Math.min(3.7, teto - 0.25); // moldura: dois troncos e uma viga
    for (const [s, m] of [[1, e], [-1, f]]) { const px = x + lx * s * m, pz = z + lz * s * m, y = chao(px, pz)?.y ?? 0.3; W.push(K(0.2, 0.17, alt - y + 0.5, { p: [px, (alt + y) / 2 - 0.2, pz], r: [0, rnd() * 6, s * 0.035] })); W.push(T(0.9, 0.16, 0.16, { p: [px - lx * s * 0.34, alt - 0.38, pz - lz * s * 0.34], r: [0, -a, s * 0.8] })); }
    viga ??= V(x + lx * 1.15, alt - 0.06, z + lz * 1.15); const cx = x + (lx * (e - f)) / 2, cz = z + (lz * (e - f)) / 2; W.push(T(e + f + 1.1, 0.3, 0.28, { p: [cx, alt + 0.08, cz], r: [0, -a, (rnd() - 0.5) * 0.03] })); W.push(T(e + f + 0.7, 0.07, 0.62, { p: [cx, alt + 0.28, cz], r: [0, -a, 0], tom: 0.8 }));
  }
  const gW = G.junta(W), mW = new THREE.Mesh(gW, madeira); mW.name = 'madeira'; FX.forEach((c) => mW.layers.enable(c)); cena.add(mW);

  // ---------- pedras enviadas: quatro para pular no lago e o resto encostado nas paredes ----------
  const matP = acende(pedras.mat.clone()), P = pedras.pecas, lista = [], PULO = [[-1.8, -28.2, 16], [0.6, -34, 2], [12.4, -35.2, 16], [12.2, -28, 21]]; for (const [x, z, k] of PULO) { const s = 2.5 / Math.max(P[k].tam.x, P[k].tam.z); lista.push({ k, x, z, y: -0.3, a: rnd() * 6.28, s: [s, (1.05 / P[k].tam.y), s] }); }
  const TRILHA = [[-11, 4], [-6, 2], [0, 0], [0, -7], [1.2, -13], [4.2, -20], [12, -23], [16, -28], [15.8, -33], [18, -38], [25, -43.5], [32, -49], [39, -55]], longe = (x, z, l) => { for (let i = 0; i < TRILHA.length - 1; i++) { const [a, b] = TRILHA[i], [c, e] = TRILHA[i + 1]; if (Math.hypot(c - a, e - b) > 14) continue; const t = THREE.MathUtils.clamp(((x - a) * (c - a) + (z - b) * (e - b)) / ((c - a) ** 2 + (e - b) ** 2), 0, 1); if (Math.hypot(x - a - (c - a) * t, z - b - (e - b) * t) < l) return false; } return true; }, postas = [], SALAS = [[0, 0, 10.5, 9.5, 11], [6, -32, 17.5, 14.5, 22], [40, -56, 13.6, 13.2, 15], [-11.5, 4, 4.6, 4.2, 3]];
  const PX = 44.5, PZ = -60.5; for (const [cx, cz, rx, rz, quantas] of SALAS) for (let i = 0, n = 0; i < 700 && n < quantas; i++) { const a = rnd() * 6.283, q = 0.62 + rnd() * 0.4, x = cx + Math.cos(a) * rx * q, z = cz + Math.sin(a) * rz * q, c = chao(x, z, 1.7); if (!c || c.y < 0.1 || c.y > 0.95 || c.n.y < 0.86 || !longe(x, z, 2.7) || Math.hypot(x - PX, z - PZ) < 7.4 || Math.hypot(x - MINA.x, z - MINA.z + 2) < 6.6) continue;
    let par = 9; const o = V(x, c.y + 0.7, z); for (let k = 0; k < 10; k++) par = Math.min(par, tiro(o, V(Math.cos(k * 0.628), 0, Math.sin(k * 0.628)), 6)?.distance ?? 9); if (par > 2.1 || par < 0.25) continue; const k = Math.floor(rnd() * P.length), s = 0.7 + rnd() * 0.75, raioP = (Math.max(P[k].tam.x, P[k].tam.z) * s) / 2; if (raioP > par + 0.9 || postas.some(([e, f, g]) => Math.hypot(e - x, f - z) < (g + raioP) * 0.86)) continue; postas.push([x, z, raioP]); lista.push({ k, x, z, y: c.y - 0.07 * P[k].tam.y * s, a: rnd() * 6.28, s, n: c.n.lerp(CIMA, 0.5).normalize() }); n++; }
  for (const [k, x, y, z, w, a] of MINA.entulho) { const s = w / Math.max(P[k].tam.x, P[k].tam.z); lista.push({ k, x: MINA.x + x, y, z: MINA.z + z, a, s }); } // o desabamento que fechou a saida
  const mP = espalha(cena, P, matP, lista, { camadas: FX, nome: 'pedras' });

  const mina = criaMina(cena, minaM, FX, mats);

  // ---------- portal no fundo do salao ----------
  const portal = await criaPortal(cena, U, { x: PX, y: -0.52, z: PZ, giro: 0.712, destino: 'oasis', veste: acende, camadas: FX });

  // ---------- pendentes: as lanternas enviadas, cada uma presa por corda no teto ----------
  const lum = new Luminarias(r, d), PECA = [12, 10, 1, 2, 7, 9, -1, 11, 4, 14, 6, 8, 3, 0, 13], M = new THREE.Matrix4(), UM = V(1, 1, 1), QR = new THREE.Quaternion(), pecas = [], fios = [], RODA = 1.35; // qual peca do conjunto vai em cada ponto de luz
  const poe = (l, geo, mat, local, forca = 1) => { const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.name = 'pendente'; cena.add(m); pecas.push({ l, m, local, forca, brasa: mat.userData.brasa ?? (mat.isMeshBasicMaterial ? mat.color : null) }); };
  const fio = (l, de, ate) => { const q = ate.clone().sub(de), n = q.length(); fios.push({ l, local: new THREE.Matrix4().compose(de, QR.setFromUnitVectors(BAIXO, q.normalize()).clone(), V(1, n, 1)) }); };
  const lanterna = (l, k, onde, giro, esc = 1, de = V()) => { const q = new THREE.Quaternion().setFromAxisAngle(CIMA, giro), c = chama(k), at = (p) => p.clone().sub(c).multiplyScalar(esc).applyQuaternion(q).add(onde); poe(l, lant.pecas[k].geo, acende(acendeVidro(lant.mat, k)), new THREE.Matrix4().compose(at(V()), q, V(esc, esc, esc))); for (const g of ganchos(k)) fio(l, de, at(g)); };
  for (const l of lum.l) {
    if (l.fixo) continue; const k = PECA[l.i]; if (k >= 0) { lanterna(l, k, V(0, -l.fio, 0), k === 6 ? 0.5 : k === 8 ? -1.38 : (l.i * 2.4) % 6.28); continue; }
    const y = -(l.fio - 0.1 - RODA), base = new THREE.Matrix4().makeTranslation(0, y, 0); fio(l, V(), V(0, y, 0)); pend.scene.getObjectByName('pendente_roda').traverse((o) => { if (o.isMesh) poe(l, o.geometry, o.material.name === 'vidro' ? new THREE.MeshBasicMaterial({ toneMapped: false }) : acende(o.material.clone()), base, 4.2); }); // lustre do lago: roda de carroca com quatro lampioes na borda
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, p = V(Math.cos(a) * 0.95, y - 1.27, Math.sin(a) * 0.95); lanterna(l, i % 2 ? 1 : 2, V(p.x, p.y - (i % 2 ? 0.86 : 0.8), p.z), a, 0.72, p); }
  }
  { const g = lant.pecas[5].geo, m = new THREE.Mesh(g, acende(Object.assign(lant.mat.clone(), { metalness: 2, userData: {} }))), t = ganchos(5)[0]; m.position.set(viga.x - t.x, viga.y - t.y, viga.z - t.z); FX.forEach((c) => m.layers.enable(c)); m.name = 'latao'; cena.add(m); } // o latao fechado, apagado, na primeira viga
  const gC = new THREE.CylinderGeometry(0.02, 0.02, 1, 5, 1, true); gC.translate(0, -0.5, 0); const cordas = new THREE.InstancedMesh(gC, acende(new THREE.MeshStandardMaterial({ color: 0x6b4c2c, roughness: 0.95 })), fios.length); cordas.frustumCulled = false; cena.add(cordas);
  const balanca = () => {
    const f = Math.min(1.6, cfg.pendentes.intensidade / 24), cor = (b, l, k) => b.copy(LU.uLCor.value).multiply(BRASA).multiplyScalar(k * l.pisca * f); for (const l of lum.l) { if (l.fixo) cor(mina.brasa, l, 1.8); else (l.M ??= new THREE.Matrix4()).compose(l.pivo, l.giro, UM); }
    for (const c of pecas) { c.m.matrix.multiplyMatrices(c.l.M, c.local); c.m.matrixWorldNeedsUpdate = true; if (c.brasa) cor(c.brasa, c.l, c.forca === 1 ? 2.2 : c.forca); } fios.forEach((c, i) => cordas.setMatrixAt(i, M.multiplyMatrices(c.l.M, c.local))); cordas.instanceMatrix.needsUpdate = true;
  };

  // ---------- estrelas ----------
  const estrelas = [], es = (x, z, y = 2) => { const c = chao(x, z, y); if (c) estrelas.push({ p: V(x, c.y + 1.05, z), viva: true, s: 1 }); }; es(0, -6.4); es(1.2, -13); es(4.2, -20.4); es(-11.8, 4); PULO.forEach(([x, z]) => estrelas.push({ p: V(x, 1.75, z), viva: true, s: 1 })); for (const [x, z] of [[-9.2, -36.5], [-5.5, -43], [20.5, -29.5], [-6.8, -5.4], [29.8, -61.5], [51.3, -50.5]]) es(x, z, 5.4); es(25, -43.4); es(38.6, -56.2);
  const mEst = new THREE.InstancedMesh(G.estrela(), acende(new THREE.MeshStandardMaterial({ color: 0xffb52e, metalness: 1, roughness: 0.26, emissive: 0xff8a10, emissiveIntensity: 0.16 })), estrelas.length); mEst.frustumCulled = false; mEst.layers.enable(CAMADA.SOMBRA); cena.add(mEst); const O = new THREE.Object3D();

  // ---------- goteiras: saem do teto em cima da agua ----------
  const gotas = []; for (let i = 0; i < 900 && gotas.length < 70; i++) { const x = x0 + rnd() * (d.max[0] - x0), z = z0 + rnd() * (d.max[2] - z0); if (fundo(x, z) > -0.12) continue; const h = tiro(V(x, 0.1, z), CIMA); if (h) gotas.push({ x, z, y: h.point.y }); } const caindo = []; let tG = 1;

  await avisa(0.7, 'Medindo as sombras…'); const cW = colisao([...d.geos, gW, ...mP.map((m) => m.geometry), ...portal.geos, mina.geo]), bvh = new MeshBVH(cW, { maxLeafSize: 8 }); cena.environment = ambienteEscuro(r);
  const postos = new MeshBVH(colisao([portal.geos[0], mina.geo, ...mP.map((m) => m.geometry)]), { maxLeafSize: 8 }), bvhCam = { raycastFirst(r_, lado) { const a = bruta.raycastFirst(r_, lado), b = postos.raycastFirst(r_, lado); return !a || (b && b.distance < a.distance) ? b : a; } }; // a camera para na pedra, nas rochas e no portal, mas passa pela madeira fina
  const part = new Particulas(cena, cfg, U, { caverna: true, lum }), mapa = { bvh, bvhCam, jangadas: [], estrelas, movel: [], fundo, portal, chao: (x, z) => chao(x, z, 1.7)?.y ?? 0.4 };
  const FR = new THREE.Color();
  return {
    nome: 'caverna', cena, mapa, lago, part, lum, sol: null, pocas, inicio: { pos: V(0.6, 0, 3.4), giro: Math.PI - 0.1, yaw: 0.27 }, volta: { pos: portal.frente.clone(), giro: portal.giroSaida }, festa: 'Todas as estrelas da caverna! O portal espera no fundo do salão.', dicaVolta: 'De volta à caverna. As estrelas que faltam brilham no escuro.', dica: 'A entrada da mina desabou. Siga as lanternas até o portal, no fundo da caverna.',
    nivel(N) { lum.nSlots = N.slots; lum.tamanho(N.lampada, cena); },
    passo(t, dt, pos) {
      lum.passo(t, dt, pos, cfg.pendentes); balanca(); portal.passo(t, dt, pos); estrelas.forEach((e, i) => { if (!e.viva) e.s = Math.max(0, e.s - dt * 5); O.position.copy(e.p); O.position.y += 0.1 * Math.sin(t * 2 + i); O.rotation.set(0, t * 1.9 + i * 0.7, 0); O.scale.setScalar(Math.max(1e-4, e.s)); O.updateMatrix(); mEst.setMatrixAt(i, O.matrix); }); mEst.instanceMatrix.needsUpdate = true;
      tG -= dt; if (tG < 0 && cfg.particulas.ligado && cfg.particulas.goteiras > 0) { tG = (0.25 + Math.random() * 0.9) / cfg.particulas.goteiras; const p = gotas.filter((g) => (g.x - pos.x) ** 2 + (g.z - pos.z) ** 2 < 260), g = p[Math.floor(Math.random() * p.length)]; if (g) { const q = Math.sqrt((2 * g.y) / 9.5); part.solta('gota', { x: g.x, y: g.y - 0.1, z: g.z }, 1, { espalha: 0, sobe: 0, dura: q + 0.1, tam: 1.1 }); caindo.push([t + q, g]); } } while (caindo.length && caindo[0][0] < t) { const [, g] = caindo.shift(); lago.anel(g.x, g.z, t, 0.7); part.solta('gota', { x: g.x, y: 0.02, z: g.z }, 4, { espalha: 0.45, sobe: 1.5, tam: 0.7 }); }
    },
    luz() { U.uSolCor.value.setRGB(0, 0, 0); const e = cfg.pendentes.escuro; LU.uFundo.value.copy(FR.set('#7f9cc8')).multiplyScalar(e); cena.environmentIntensity = 0.75; },
    antes() { lum.desenha(cena); },
  };
}
