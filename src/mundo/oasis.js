// O oasis, do outro lado do portal: sol, ceu HDRI e lago. So e montado quando o jogador chega la.
import * as THREE from 'three';
import { criaCeu } from '../render/ceu.js';
import { CAMADA } from '../render/pipeline.js';
import { Lago } from '../render/agua.js';
import { Particulas } from '../render/particulas.js';
import { criaMapa, INICIO } from './mapa.js';
import { criaVitorias, vitoriaAoSol } from './flora.js';
import { mapaAltura, altura, SOL } from './terreno.js';
import { modelo, criaPortal } from './itens.js';
import { prontoLeve } from '../render/leve.js';

const V = (...a) => new THREE.Vector3(...a);
export async function criaOasis({ r, cfg, U, mats, avisa, leve }) {
  const cena = new THREE.Scene(); await avisa(0.2, 'Atravessando o portal…'); const [ceu, pedras, cactos, ouro, vitoria] = await Promise.all([criaCeu(r, cena, U, leve), modelo('pedras'), modelo('cactos'), modelo('ouro'), modelo('vitoria'), prontoLeve]); await avisa(0.6, 'Abrindo o cânion…');
  const sol = new THREE.DirectionalLight(0xffffff, 4); sol.castShadow = true; const sc = sol.shadow.camera; Object.assign(sc, { left: -44, right: 44, top: 44, bottom: -44, near: 1, far: 190 }); sc.layers.enable(CAMADA.SEM_REFLEXO); sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.05; sol.shadow.radius = 1.6; cena.add(sol, sol.target);
  const px = 0.6, pz = 42.5, portal = await criaPortal(cena, U, { x: px, y: altura(px, 37.6) - 0.78, z: pz, giro: -Math.PI / 2, destino: 'caverna', tinta: '#ffe2c4' }), mapa = criaMapa(cena, mats, cfg, { pedras, cactos, portal, ouro }), alt = mapaAltura(), lado = alt.userData.lado; mapa.portal = portal; mapa.fundo = (x, z) => (Math.hypot(x, z) < 37 ? altura(x, z) : 1); mapa.chao = altura;
  const g = new THREE.CircleGeometry(37, 72); g.rotateX(-Math.PI / 2); const lago = new Lago(r, cfg, U, { mapa: alt, escala: new THREE.Vector4(1 / lado, 1 / lado, 0.5, 0.5), geo: g, ceu }); cena.add(lago.malha); const part = new Particulas(cena, cfg, U, { altura }); let N = null, jogo = null;
  // vitorias-regias iguais as da caverna: todas aguentam o pato, dobram e afundam
  const rafts = mapa.jangadas.filter((j) => j.per), folhas = criaVitorias(cena, vitoria, { fixas: [], n: 16, fundo: altura, forca: () => 0, cabe: () => true, d: { min: [-24, 0, -24], max: [24, 0, 24] }, lago, part, material: vitoriaAoSol(vitoria.mat), longe: (x, z, r) => Math.hypot(x, z) < 24 && !(Math.abs(x) < 3 + r && z > -1) && rafts.every(({ a, b }) => { const u = b[0] - a[0], w = b[1] - a[1], k = THREE.MathUtils.clamp(((x - a[0]) * u + (z - a[1]) * w) / (u * u + w * w), 0, 1); return Math.hypot(x - a[0] - u * k, z - a[1] - w * k) > r + 2.1; }) }); mapa.jangadas.push(...folhas.jangadas);
  const eixoX = V(), eixoY = V(), f = V(), d = V(), base = new THREE.Matrix4().lookAt(SOL, V(), V(0, 1, 0)); base.extractBasis(eixoX, eixoY, f);
  return {
    nome: 'oasis', claro: 1.5, cena, mapa, lago, part, sol, ceu, pocas: [new THREE.Box3(V(-32, -0.1, -32), V(32, 0.1, 32))], inicio: { pos: INICIO.clone(), giro: Math.PI, yaw: 0 }, volta: { pos: INICIO.clone(), giro: Math.PI, yaw: 0 }, festa: 'Todos os bicos de ouro! O oásis está em boas asas.', dica: 'O oásis! Espaço duas vezes e segure para planar.',
    nivel(n) { N = n; if (sol.shadow.mapSize.x !== N.sombra) { sol.shadow.mapSize.set(N.sombra, N.sombra); sol.shadow.map?.depthTexture?.dispose(); sol.shadow.map?.dispose(); sol.shadow.map = null; } mapa.nivelGrama(N.grama); },
    liga(j) { jogo = j; },
    passo(t, dt, pos) { mapa.passo(t, dt, pos); for (const j of folhas.jangadas) j.passo(t, dt, jogo); portal.passo(t, dt, pos, 0.55); },
    luz(cam, pos) {
      cam.getWorldDirection(d); f.copy(pos).addScaledVector(d.setY(0).normalize(), 17); const tx = 88 / N.sombra, a = Math.round(f.dot(eixoX) / tx) * tx, b = Math.round(f.dot(eixoY) / tx) * tx, p = f.dot(SOL); f.copy(eixoX).multiplyScalar(a).addScaledVector(eixoY, b).addScaledVector(SOL, p); sol.target.position.copy(f); sol.position.copy(f).addScaledVector(SOL, 95); sol.color.set(cfg.sol.cor); sol.intensity = cfg.sol.intensidade; sol.shadow.intensity = cfg.sol.sombra ? 1 : 0; U.uSolDir.value.copy(SOL); U.uSolCor.value.copy(sol.color).multiplyScalar(cfg.sol.intensidade);
      cena.environmentIntensity = cfg.ceu.luzAmbiente; const q = ceu.mat.uniforms; q.uBrilho.value = cfg.ceu.brilho; q.uDisco.value = cfg.ceu.disco; q.uLig.value = cfg.ceu.ligado ? 1 : 0; lago.u.uAmb.value = cfg.ceu.luzAmbiente;
    },
    antes() {},
  };
}
