// A caverna onde o jogo comeca. Rocha e luz rebatida vem prontas de blender/ (caverna.dat); aqui ela ganha rio, plantas, pendentes, mina, portal e a fase.
import * as THREE from 'three';
import { Solidos } from '../jogo/solidos.js';
import { MeshBVH } from 'three-mesh-bvh';
import { sorteio } from './terreno.js';
import { modelo, cru, espalha, colisao, criaPortal, criaBicos, Cordas, cordaTrancada } from './itens.js';
import { acendeVidro, chama, ganchos, BRASA } from './lanternas.js';
import { criaMina } from './mina.js';
import { criaFase, corrente, ROTA, ESTACAS, VITORIAS } from './fase.js';
import { criaEnfeites, distRota } from './enfeites.js';
import { criaRochedos } from './rochedos.js';
import { criaRelva } from './relva.js';
import { prontaParede } from '../render/materiais.js';
import { beiraDo, criaCeuDoBuraco } from './buraco.js';
import { criaPendentes, criaVitorias, criaBrilhos, criaVagalumes } from './flora.js';
import { Armadilhas } from '../jogo/armadilhas.js';
import { prontoLeve } from '../render/leve.js';
import { CAMADA } from '../render/pipeline.js';
import { Luminarias, acende, ambienteEscuro, LU } from '../render/pendentes.js';
import { Lago } from '../render/agua.js';
import { Particulas } from '../render/particulas.js';

const V = (...a) => new THREE.Vector3(...a), FX = [CAMADA.FIXA, CAMADA.SOMBRA];
const BICOS = [[0.5, 2.6, 1.9], [0.5, 2.05, -0.6], [-6.4, 2.85, -3.6], [-3.0, 4.6, -5.6], [0.2, 3.15, -7.2], [2.7, 5.0, -9.9], [4.9, 3.55, -12.6], [-0.9, 4.05, -17.0], [4.4, 3.95, -22.8], [-1.6, 3.35, -27.2], [-5.2, 5.0, -31.4], [-10.6, 3.45, -35.6], [-8.2, 3.45, -37.8], [-2.6, 4.25, -44], [4.6, 4.4, -41.8], [10.8, 8.6, -41.0], [13.2, 9.6, -39.2], [17.2, 7.85, -38.0], [-9.2, 1.3, 3.2], [-10.9, 0.5, -29.5], [19.8, 3.25, -29.5], [21.4, 3.25, -29.0], [29.8, 2.75, -61.5], [51.5, 3.15, -51.6], [38.6, 1.5, -56.2]];
async function le() {
  const r = await fetch(`${import.meta.env.BASE_URL}cenarios/caverna.dat`); if (!r.ok) throw new Error('caverna.dat ' + r.status); const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(b).getUint32(0, true), d = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n;
  d.geos = d.partes.map((p) => { const q = new Uint16Array(b, o + p.p, p.nv * 4), pos = new Float32Array(p.nv * 3), ao = new Float32Array(p.nv); for (let i = 0; i < p.nv; i++) { for (let k = 0; k < 3; k++) pos[i * 3 + k] = d.min[k] + (q[i * 4 + k] / 65535) * (d.max[k] - d.min[k]); ao[i] = q[i * 4 + 3] / 65535; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, o + p.n, p.nv * 4), 4, true)); g.setAttribute('gi', new THREE.BufferAttribute(new Uint8Array(b, o + p.g, p.nv * 4), 4, true)); g.setAttribute('ao', new THREE.BufferAttribute(ao, 1)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o + p.i, p.ni), 1)); g.computeBoundingSphere(); return g; });
  const [x, y, z] = d.sondas.dim, np = x * y * z; d.sondas.a = new Uint16Array(b, o + d.sondas.a, np * 4); d.sondas.b = new Uint16Array(b, o + d.sondas.b, np * 2); return d;
}

export async function criaCaverna({ r, cfg, U, mats, avisa }) {
  await avisa(0.3, 'Descendo na caverna…'); await Promise.all([prontoLeve, prontaParede]); const [d, rochedo, pend, lant, minaG, carro, cipo, vitoria, rede, corda, fardo, formacao, placa, barril, poste, muro, cogumelo, esqueleto, ouro, cacador] = await Promise.all([le(), modelo('rochedo'), cru('pendentes'), modelo('lanternas'), cru('mina'), modelo('carrinho'), modelo('cipo'), modelo('vitoria'), modelo('rede'), modelo('corda'), modelo('fardo'), modelo('formacao'), modelo('placa'), modelo('barril'), modelo('poste'), modelo('muro'), modelo('cogumelo'), modelo('esqueleto'), modelo('ouro'), cru('cacador'), modelo('portal')]);
  const cena = new THREE.Scene(), rocha = mats.caverna, rnd = sorteio(17); for (const g of d.geos) { const m = new THREE.Mesh(g, rocha); m.name = 'rocha'; FX.forEach((c) => m.layers.enable(c)); cena.add(m); }
  let bruta = new MeshBVH(colisao(d.geos), { maxLeafSize: 8 }); const raio = new THREE.Ray(), tiro = (o, dir, max = 60) => { raio.origin.copy(o); raio.direction.copy(dir); const h = bruta.raycastFirst(raio, THREE.DoubleSide); return h && h.distance < max ? h : null; }, LADOS = Array.from({ length: 8 }, (_, k) => V(Math.cos(k * 0.785), 0, Math.sin(k * 0.785))), BAIXO = V(0, -1, 0), CIMA = V(0, 1, 0), chao = (x, z, y = 2) => { const h = tiro(V(x, y, z), BAIXO); return h ? { y: h.point.y, n: h.face.normal.clone().multiplyScalar(h.face.normal.y < 0 ? -1 : 1) } : null; };
  // as pedras do caminho entram na rocha: agua, plantas e raios ja contam com elas
  const pedras = criaRochedos(cena, rochedo, { d, tiro, camadas: FX }); bruta = new MeshBVH(colisao([...d.geos, ...pedras.geos]), { maxLeafSize: 8 });
  await avisa(0.5, 'Pendurando os pendentes…');

  // ---------- agua: fundura medida na propria rocha ----------
  const NX = 256, NZ = 256, x0 = d.min[0], z0 = d.min[2], sx = (d.max[0] - x0) / NX, sz = (d.max[2] - z0) / NZ, H = new Float32Array(NX * NZ).fill(NaN); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const h = tiro(V(x0 + (i + 0.5) * sx, 0.95, z0 + (j + 0.5) * sz), BAIXO, 6); if (h && Math.abs(h.face.normal.y) > 0.2) H[j * NX + i] = h.point.y; }
  for (let k = 0; k < 4; k++) { const C = H.slice(); for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const q = j * NX + i; if (!Number.isNaN(C[q])) continue; let s = 0, w = 0; for (const e of [q - 1, q + 1, q - NX, q + NX]) if (!Number.isNaN(C[e])) { s += C[e]; w++; } if (w) H[q] = s / w; } } for (let q = 0; q < H.length; q++) if (Number.isNaN(H[q])) H[q] = 1;
  const fundo = (x, z) => { const u = (x - x0) / sx - 0.5, v = (z - z0) / sz - 0.5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= NX - 1 || j >= NZ - 1) return 1; const f = u - i, g = v - j, q = j * NX + i; return (H[q] * (1 - f) + H[q + 1] * f) * (1 - g) + (H[q + NX] * (1 - f) + H[q + NX + 1] * f) * g; };
  const A4 = new Uint16Array(NX * NZ * 4), D = new Float32Array(NX * NZ), half = THREE.DataUtils.toHalfFloat, cr = V(), dg = Math.hypot(sx, sz); for (let q = 0; q < D.length; q++) D[q] = H[q] < -0.12 ? 9 : 0; for (const [i0, i1, p] of [[1, NX * NZ, 1], [NX * NZ - 2, -1, -1]]) for (let q = i0; q !== i1; q += p) { const i = q % NX, a = q - p * NX; let m = D[q]; if (p > 0 ? i > 0 : i < NX - 1) m = Math.min(m, D[q - p] + sx); if (a >= 0 && a < D.length) { m = Math.min(m, D[a] + sz); if (i > 0) m = Math.min(m, D[a - 1] + dg); if (i < NX - 1) m = Math.min(m, D[a + 1] + dg); } D[q] = m; }
  { const C = D.slice(); for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const q = j * NX + i; let m = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) m += C[q + b * NX + a]; D[q] = m / 9; } } // amacia o degrau da grade: a linha de espuma sai redonda
  for (let q = 0; q < H.length; q++) { corrente(x0 + ((q % NX) + 0.5) * sx, z0 + (Math.floor(q / NX) + 0.5) * sz, cr); A4[q * 4] = half(H[q]); A4[q * 4 + 1] = half(cr.x); A4[q * 4 + 2] = half(cr.z); A4[q * 4 + 3] = half(Math.min(D[q], 4)); }
  const tx = new THREE.DataTexture(A4, NX, NZ, THREE.RGBAFormat, THREE.HalfFloatType); tx.minFilter = tx.magFilter = THREE.LinearFilter; tx.needsUpdate = true; const gA = new THREE.PlaneGeometry(d.max[0] - x0, d.max[2] - z0); gA.rotateX(-Math.PI / 2); gA.translate((d.max[0] + x0) / 2, 0, (d.max[2] + z0) / 2);
  const lago = new Lago(r, cfg, U, { mapa: tx, escala: new THREE.Vector4(1 / (d.max[0] - x0), 1 / (d.max[2] - z0), -x0 / (d.max[0] - x0), -z0 / (d.max[2] - z0)), geo: gA, caverna: true }); cena.add(lago.malha);
  const pocas = []; { const v = new Uint8Array(NX * NZ); for (let q = 0; q < H.length; q++) { if (v[q] || H[q] >= -0.02) continue; const b = new THREE.Box3(), p = [q]; v[q] = 1; while (p.length) { const e = p.pop(); b.expandByPoint(V(x0 + ((e % NX) + 0.5) * sx, 0, z0 + (Math.floor(e / NX) + 0.5) * sz)); for (const k of [e - 1, e + 1, e - NX, e + NX]) if (k >= 0 && k < H.length && !v[k] && H[k] < -0.02) { v[k] = 1; p.push(k); } } b.expandByVector(V(0.3, 0.05, 0.3)); if (b.max.x - b.min.x > 1) pocas.push(b); } }

  const mina = criaMina(cena, { glb: minaG, carro, camadas: FX, mats, chao });

  // ---------- portal no fundo do salao ----------
  const portal = await criaPortal(cena, U, { x: 44.5, y: -0.52, z: -60.5, giro: 0.712, destino: 'oasis', veste: acende, camadas: FX });

  // ---------- pendentes: as lanternas enviadas, cada uma presa por corda no teto ----------
  const lum = new Luminarias(r, d), PECA = [12, 10, 1, 2, 7, 9, -1, 11, 4, 14, 6, 8, 3, 0, 13], M = new THREE.Matrix4(), UM = V(1, 1, 1), QR = new THREE.Quaternion(), pecas = [], fios = [], RODA = 1.35, solidos = new Solidos(); // qual peca do conjunto vai em cada ponto de luz
  const poe = (l, geo, mat, local, forca = 1) => { const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.name = 'pendente'; cena.add(m); pecas.push({ l, m, local, forca, brasa: mat.userData.brasa ?? (mat.isMeshBasicMaterial ? mat.color : null) }); return m; }, sobe = (l, m, o) => solidos.novo(m, m.geometry, { toca: (v, k) => lum.cutuca(l, v.x, v.z, k), ...o });
  const fio = (l, de, ate) => { const q = ate.clone().sub(de), n = q.length(); fios.push({ l, local: new THREE.Matrix4().compose(de, QR.setFromUnitVectors(BAIXO, q.normalize()).clone(), V(0.022, n, 0.022)) }); };
  const lanterna = (l, k, onde, giro, esc = 1, de = V()) => { const q = new THREE.Quaternion().setFromAxisAngle(CIMA, giro), c = chama(k), at = (p) => p.clone().sub(c).multiplyScalar(esc).applyQuaternion(q).add(onde); sobe(l, poe(l, lant.pecas[k].geo, acende(acendeVidro(lant.mat, k)), new THREE.Matrix4().compose(at(V()), q, V(esc, esc, esc))), { pendurado: esc < 1 ? 0.6 : 3 }); if (de) for (const g of ganchos(k)) fio(l, de, at(g)); };
  for (const l of lum.l) {
    if (l.fixo) continue; // a 16a luz e o poste da mina (enfeites.js)
    const k = PECA[l.i]; if (k >= 0) { lanterna(l, k, V(0, -l.fio, 0), k === 6 ? 0.5 : k === 8 ? -1.38 : (l.i * 2.4) % 6.28); continue; }
    const y = -(l.fio - 0.1 - RODA), base = new THREE.Matrix4().makeTranslation(0, y, 0); fio(l, V(), V(0, y, 0)); pend.scene.getObjectByName('pendente_roda').traverse((o) => { if (o.isMesh) { const m = poe(l, o.geometry, o.material.name === 'vidro' ? new THREE.MeshBasicMaterial({ toneMapped: false }) : acende(o.material.clone()), base, 4.2); if (o.material.name !== 'vidro') sobe(l, m, { tris: 900, pendurado: 3 }); } }); // lustre do lago: roda de carroca com quatro lampioes na borda
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, p = V(Math.cos(a) * 0.95, y - 1.27, Math.sin(a) * 0.95); lanterna(l, i % 2 ? 1 : 2, V(p.x, p.y - (i % 2 ? 0.86 : 0.8), p.z), a, 0.72, p); }
  }
  const gC = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); gC.translate(0, -0.5, 0); const matFio = acende(cordaTrancada()), cordas = new THREE.InstancedMesh(gC, matFio, fios.length); cordas.frustumCulled = false; cena.add(cordas);
  const balanca = () => {
    const f = Math.min(1.6, cfg.pendentes.intensidade / 24), cor = (b, l, k) => b.copy(LU.uLCor.value).multiply(BRASA).multiplyScalar(k * l.pisca * f); for (const l of lum.l) { (l.M ??= new THREE.Matrix4()).compose(l.pivo, l.giro, UM); }
    for (const c of pecas) { if (c.m) { c.m.matrix.multiplyMatrices(c.l.M, c.local); c.m.matrixWorldNeedsUpdate = true; } if (c.brasa) cor(c.brasa, c.l, c.forca === 1 ? 2.2 : c.forca); } fios.forEach((c, i) => cordas.setMatrixAt(i, M.multiplyMatrices(c.l.M, c.local))); cordas.instanceMatrix.needsUpdate = true;
  };

  // ---------- a fase: lajes, estacas, pontos salvos, plantas e armadilhas ----------
  const part = new Particulas(cena, cfg, U, { caverna: true, lum }), fios2 = new Cordas(cena, 96, matFio);
  const fase = criaFase(cena, { U, mats, tiro, lago, part, cordas: fios2, rede, poste, rochedo, camadas: FX }), forca = (x, z) => corrente(x, z, cr).length();
  const enf = criaEnfeites(cena, U, { tiro, chao, fundo, d, camadas: FX, bicos: BICOS, part, modelos: { placa, barril, poste, muro, cogumelo, formacao, esqueleto } }), luzPoste = lum.l.find((l) => l.fixo); pecas.push({ l: luzPoste, brasa: enf.brasa, forca: 1 });
  const cabe = (x, z) => !tiro(V(x, 0.05, z), CIMA, 2.3) && LADOS.every((l) => !tiro(V(x, 0.45, z), l, 0.75) && !tiro(V(x, 1.1, z), l, 0.75)); // o pato em pe na folha nao encosta na rocha
  const plantas = criaPendentes(cena, U, cipo, { tiro, lampadas: d.lampadas, rota: ROTA, d, borda: d.sol ? beiraDo(d.sol) : [] }), folhas = criaVitorias(cena, vitoria, { n: 15, fixas: VITORIAS, fundo, forca, d, lago, part, cabe, longe: (x, z, r) => cabe(x, z) && fase.jangadas.every((j) => Math.hypot(j.m.position.x - x, j.m.position.z - z) > r + 1.5) && Math.hypot(ESTACAS.x - x, ESTACAS.z - z) > r + 2 && distRota(x, z) > r + 2.8 && enf.livre(x, z, r) }), brilhos = criaBrilhos(cena, U, d.brilhos); criaVagalumes(cena, U, d.brilhos, part); fase.jangadas.push(...folhas.jangadas);
  const bicos = BICOS.map(([x, y, z]) => ({ p: V(x, y, z), viva: true, s: 1 })), ouros = criaBicos(cena, bicos, ouro, { veste: acende, luz: 0.13, camadas: [CAMADA.SOMBRA] });

  // ---------- goteiras: saem do teto em cima da agua ----------
  if (d.sol) criaCeuDoBuraco(cena, U, d.sol);
  const gotas = []; for (let i = 0; i < 900 && gotas.length < 70; i++) { const x = x0 + rnd() * (d.max[0] - x0), z = z0 + rnd() * (d.max[2] - z0); if (fundo(x, z) > -0.12) continue; const h = tiro(V(x, 0.1, z), CIMA); if (h) gotas.push({ x, z, y: h.point.y }); } const caindo = []; let tG = 1;

  await avisa(0.7, 'Medindo as sombras…'); const cW = colisao([...d.geos, ...pedras.geos, ...portal.geos, ...mina.geos, ...fase.geos, ...enf.geos, ...brilhos[0].userData.geos]), bvh = new MeshBVH(cW, { maxLeafSize: 8 }); cena.environment = ambienteEscuro(r);
  const postos = new MeshBVH(colisao([portal.geos[0], ...mina.geos, ...enf.paraCam]), { maxLeafSize: 8 }), bvhCam = { raycastFirst(r_, lado) { const a = bruta.raycastFirst(r_, lado), b = postos.raycastFirst(r_, lado); return !a || (b && b.distance < a.distance) ? b : a; } }; // a camera para na pedra e no portal, mas passa pela madeira fina
  const mapa = { bvh, bvhCam, solidos, jangadas: fase.jangadas, bicos, movel: [...fase.movel], fundo, corrente, portal, chao: (x, z, y = 1.7) => chao(x, z, y)?.y ?? 0.4 }, arma = new Armadilhas(cena, { U, tiro, fase, mapa, lago, part, cordas: fios2, rede, corda, fardo, rochedo, formacao, cacador, linga: mats.corda({ color: 0xa9824e }) }); mapa.movel.push(...arma.movel); let jogo = null, gritos = [];
  for (const j of fase.jangadas) if (!j.folha) solidos.novo(j.m, j.m.geometry, { tris: 500, vivo: () => !j.solto && !!jogo && jogo.pato.pos.y < j.m.position.y - 0.6 }); // por baixo e pelos lados a laje e pedra; em cima quem manda e a jangada
  const relva = criaRelva(cena, U, { r, bvh, fontes: [...d.geos.map((geo) => ({ geo })), ...pedras.geos.map((geo) => ({ geo })), ...fase.lajes.map((m) => ({ geo: m.geometry, dono: m }))] }); mapa.sopro = relva.sopro; mapa.grama = relva.tem;
  const FR = new THREE.Color();
  // o reflexo do rio so guarda pedra, lanterna, brilho, laje e pato: o resto nao se nota na agua e pesa
  cena.traverse((m) => { if ((m.isMesh || m.isPoints) && /^(mina|portal|pedras|ponto salvo|poste|cama|bicos|armadilha|rochas|contorno|cordas|placa|barril|cogumelo|muro|rede|marca|esqueleto)/.test(m.name) && m.layers.isEnabled(0)) { m.layers.disable(0); m.layers.enable(CAMADA.SEM_REFLEXO); } });
  cena.traverse((m) => { if (m.isMesh && /^(rocha|rochedo|laje|carrinho)$/.test(m.name) && !m.isInstancedMesh && !m.material.transparent && !m.material.alphaTest && m.material.side === THREE.FrontSide) m.layers.enable(CAMADA.ANTES); });
  return {
    nome: 'caverna', cena, mapa, lago, part, lum, sol: null, pocas, claro: 0.62, inicio: { pos: V(1.5, 0.4, 6.1), giro: Math.PI, yaw: 0.12 }, volta: { pos: portal.frente.clone(), giro: portal.giroSaida }, festa: 'Todos os bicos de ouro da caverna! O portal espera no fundo do salão.', dicaVolta: 'De volta à caverna. Os bicos de ouro que faltam brilham no escuro.', dica: 'O chão é só o rio: pule de pedra em pedra. A correnteza traz você de volta.',
    liga(j) { jogo = j; arma.liga(j); }, grito: (q) => { arma.grito(q); gritos.push(q); }, alvos: () => arma.alvos(), sacode: (p) => arma.sacode(p), solto: (c) => arma.solto(c), capturou: () => arma.capturou(), arma, fase, relva, pedras, enf,
    nivel(N) { LU.uSuave.value = N.leve ? 0 : 1; lum.nSlots = N.slots; lum.tamanho(N.lampada, cena); },
    passo(t, dt, pos) {
      lum.passo(t, dt, pos, cfg.pendentes); balanca(); portal.passo(t, dt, pos); ouros.passo(t, dt); fase.passo(t, dt, jogo); arma.passo(t, dt); gritos = gritos.filter((q) => q.vivo); enf.passo(t, dt, jogo); relva.passo(t, dt, jogo, gritos);
      tG -= dt; if (tG < 0 && cfg.particulas.ligado && cfg.particulas.goteiras > 0) { tG = (0.25 + Math.random() * 0.9) / cfg.particulas.goteiras; const p = gotas.filter((g) => (g.x - pos.x) ** 2 + (g.z - pos.z) ** 2 < 260), g = p[Math.floor(Math.random() * p.length)]; if (g) { const q = Math.sqrt((2 * g.y) / 9.5); part.solta('gota', { x: g.x, y: g.y - 0.1, z: g.z }, 1, { espalha: 0, sobe: 0, dura: q + 0.1, tam: 1.1 }); caindo.push([t + q, g]); } } while (caindo.length && caindo[0][0] < t) { const [, g] = caindo.shift(); lago.anel(g.x, g.z, t, 0.7); part.solta('gota', { x: g.x, y: 0.02, z: g.z }, 4, { espalha: 0.45, sobe: 1.5, tam: 0.7 }); }
    },
    luz(cam) { U.uSolCor.value.setRGB(0, 0, 0); const e = cfg.pendentes.escuro; LU.uFundo.value.copy(FR.set('#5fbf98')).multiplyScalar(e); cena.environmentIntensity = 0.7;
      const cp = cam.position; for (const m of plantas) { const k = m.userData.lugar.distanceToSquared(cp); m.visible = k < 1500; const n = m.userData.niveis; m.geometry = k < 70 ? n[0] : k < 330 ? n[1] : n[2]; } },
    antes(cam, altura) { lum.desenha(cena); relva.antes(cam, altura); },
  };
}
