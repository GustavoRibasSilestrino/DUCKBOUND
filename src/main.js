import '@fontsource/ultra/400.css'; import '@fontsource/barlow-semi-condensed/500.css'; import '@fontsource/barlow-semi-condensed/700.css'; import './estilo.css';
import * as THREE from 'three';
import { cfg, NIVEIS } from './config.js';
import { Forja } from './render/ruido.js';
import { criaMateriais, U } from './render/materiais.js';
import { criaCeu } from './render/ceu.js';
import { Pipeline, CAMADA } from './render/pipeline.js';
import { Lago } from './render/agua.js';
import { Particulas } from './render/particulas.js';
import { criaMapa, INICIO } from './mundo/mapa.js';
import { mapaAltura, altura, SOL } from './mundo/terreno.js';
import { Jogador } from './jogo/jogador.js';
import { Controles } from './jogo/controles.js';
import { criaPainel } from './jogo/painel.js';

const $ = (id) => document.getElementById(id), tela = $('jogo'), V = (...a) => new THREE.Vector3(...a);
const progresso = (k, t) => { $('barra').firstElementChild.style.transform = `scaleX(${k})`; if (t) $('estado').textContent = t; return new Promise((r) => setTimeout(r, 16)); };
const toque = matchMedia('(pointer: coarse)').matches;

async function inicia() {
  const r = new THREE.WebGLRenderer({ canvas: tela, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = false; r.setClearColor(0, 1);
  const gl = r.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info'), placa = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '';
  const auto = toque || /Mali|Adreno|PowerVR|SwiftShader|llvmpipe/i.test(placa) ? 'leve' : /Intel|UHD|Iris|RX ?5[0-9]0|Vega|GT ?[0-9]{3}\b|GTX ?(9|10)5|MX[0-9]/i.test(placa) ? 'medio' : 'alto';
  const nivel = () => (cfg.qualidade.nivel === 'auto' ? auto : cfg.qualidade.nivel); let N = NIVEIS[nivel()];
  const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(52, 1, 0.12, 420); cam.layers.enable(CAMADA.SEM_REFLEXO); cam.layers.enable(CAMADA.PARTICULAS);
  await progresso(0.12, 'Gerando pedra, areia e madeira…'); const forja = new Forja(r, cfg), mats = criaMateriais(forja);
  U.uSolDir.value.copy(SOL); const sol = new THREE.DirectionalLight(0xffffff, 4); sol.castShadow = true; const sc = sol.shadow.camera; Object.assign(sc, { left: -44, right: 44, top: 44, bottom: -44, near: 1, far: 190 }); sc.layers.enable(CAMADA.SEM_REFLEXO); sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.05; sol.shadow.radius = 1.6; cena.add(sol, sol.target);
  await progresso(0.28, 'Acendendo o céu…'); const ceu = await criaCeu(r, cena, U, nivel() === 'leve');
  await progresso(0.5, 'Abrindo o cânion…'); const mapa = criaMapa(cena, mats, cfg); const lago = new Lago(r, cfg, U, mapaAltura(), ceu); cena.add(lago.malha); const part = new Particulas(cena, cfg, U, altura);
  await progresso(0.76, 'Chamando o xerife…'); const pato = new Jogador(mapa, lago, part, INICIO); await pato.carrega(cena);
  const pipe = new Pipeline(r, cfg, U); mapa.movel.forEach((o) => pipe.movel(o)); pipe.movel(pato.grupo); pipe.lampioes = mapa.lampioes;
  const ctl = new Controles(tela), estado = { desempenho: '' };

  let L = 0, A = 0; const mede = () => { const dpr = Math.min(devicePixelRatio, 2) * Math.min(N.dpr, 1) * (N.dpr > 1 ? Math.max(1, N.dpr / Math.min(devicePixelRatio, 1.5)) : 1); L = Math.max(2, Math.round(innerWidth * dpr)); A = Math.max(2, Math.round(innerHeight * dpr)); r.setSize(L, A, false); cam.aspect = L / A; cam.fov = L / A < 0.8 ? 66 : 52; cam.updateProjectionMatrix(); pipe.tamanho(L, A); lago.tamanho(L, A, N.reflexo); };
  let teto = 1.09; const aplicaNivel = () => { N = NIVEIS[nivel()]; pipe.escala = 1; teto = 1.09; pipe.nivel(N); if (sol.shadow.mapSize.x !== N.sombra) { sol.shadow.mapSize.set(N.sombra, N.sombra); sol.shadow.map?.depthTexture?.dispose(); sol.shadow.map?.dispose(); sol.shadow.map = null; } mapa.nivelGrama(N.grama); mede(); };
  aplicaNivel(); addEventListener('resize', mede); const painel = criaPainel({ refazRuido: () => forja.refazer(), aplicaNivel, estado });

  // ---------- camera ----------
  const c = { yaw: 0, pit: 0.24, dist: 6.4, alvoD: 6.4, foco: V().copy(pato.pos).add(V(0, 1.2, 0)), d: 6.4, folga: 0 }, tmp = V(), dirC = V(), raio = new THREE.Ray(); let jogando = false, entrada = 0;
  const camera = (dt, t) => {
    const s = 0.0024; if (ctl.olhaX || ctl.olhaY) c.folga = 1.6; c.yaw -= ctl.olhaX * s; c.pit = THREE.MathUtils.clamp(c.pit + ctl.olhaY * s, -0.42, 1.25); ctl.olhaX = ctl.olhaY = 0; c.alvoD = THREE.MathUtils.clamp(c.alvoD + ctl.zoom * 0.7, 3.2, 12); ctl.zoom = 0; c.folga = Math.max(0, c.folga - dt);
    const vh = Math.hypot(pato.vel.x, pato.vel.z); if (jogando && c.folga <= 0 && vh > 2) { let d = pato.giro + Math.PI - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 2.5) c.yaw += d * (1 - Math.exp(-0.75 * dt)); }
    c.foco.x += (pato.pos.x - c.foco.x) * (1 - Math.exp(-11 * dt)); c.foco.z += (pato.pos.z - c.foco.z) * (1 - Math.exp(-11 * dt)); c.foco.y += (pato.pos.y + 1.28 - c.foco.y) * (1 - Math.exp(-(pato.chao ? 8 : 5 + Math.max(0, -pato.vel.y - 6) * 1.4) * dt)); c.dist += (c.alvoD - c.dist) * (1 - Math.exp(-7 * dt));
    dirC.set(Math.sin(c.yaw) * Math.cos(c.pit), Math.sin(c.pit), Math.cos(c.yaw) * Math.cos(c.pit)); raio.origin.copy(c.foco); raio.direction.copy(dirC); const h = mapa.bvh.raycastFirst(raio, THREE.DoubleSide); const lim = h && h.distance < c.dist + 0.35 ? Math.max(0.9, h.distance - 0.35) : c.dist; c.d = lim < c.d ? lim : c.d + (lim - c.d) * (1 - Math.exp(-5 * dt)); cam.position.copy(c.foco).addScaledVector(dirC, c.d); cam.position.y = Math.max(cam.position.y, 0.32); tmp.copy(c.foco);
    if (entrada < 1) { if (jogando) entrada = Math.min(1, entrada + dt / 1.7); const k = entrada * entrada * (3 - 2 * entrada), a = 0.62 + 0.12 * Math.sin(t * 0.11), p = pato.pos; const lado = cam.aspect > 1 ? 1.15 : 0; const q = V(p.x + Math.sin(a) * 4.3, p.y + 0.95 + 0.12 * Math.sin(t * 0.2), p.z - Math.cos(a) * 4.3), m = V(p.x + Math.cos(a) * lado, p.y + (lado ? 1.28 : 0.8), p.z + Math.sin(a) * lado); cam.position.lerpVectors(q, cam.position, k); tmp.lerpVectors(m, tmp, k); if (k > 0 && k < 1) { const g = V().subVectors(cam.position, p); const rr = Math.hypot(g.x, g.z), mn = 3.2; if (rr < mn) { const e = Math.atan2(g.x || 0.01, g.z) ; cam.position.x = p.x + Math.sin(e) * mn; cam.position.z = p.z + Math.cos(e) * mn; } } }
    cam.lookAt(tmp); cam.updateMatrixWorld();
  };
  const eixoX = V(), eixoY = V(), base = new THREE.Matrix4().lookAt(SOL, V(), V(0, 1, 0)); base.extractBasis(eixoX, eixoY, tmp);
  const luzes = () => { cam.getWorldDirection(dirC); const f = tmp.copy(pato.pos).addScaledVector(dirC.setY(0).normalize(), 17), tx = 88 / N.sombra, a = Math.round(f.dot(eixoX) / tx) * tx, b = Math.round(f.dot(eixoY) / tx) * tx, p = f.dot(SOL); f.copy(eixoX).multiplyScalar(a).addScaledVector(eixoY, b).addScaledVector(SOL, p); sol.target.position.copy(f); sol.position.copy(f).addScaledVector(SOL, 95); sol.color.set(cfg.sol.cor); sol.intensity = cfg.sol.intensidade; sol.shadow.intensity = cfg.sol.sombra ? 1 : 0; U.uSolCor.value.copy(sol.color).multiplyScalar(cfg.sol.intensidade);
    cena.environmentIntensity = cfg.ceu.luzAmbiente; ceu.mat.uniforms.uBrilho.value = cfg.ceu.brilho; ceu.mat.uniforms.uDisco.value = cfg.ceu.disco; ceu.mat.uniforms.uLig.value = cfg.ceu.ligado ? 1 : 0; lago.u.uAmb.value = cfg.ceu.luzAmbiente; const s = cfg.superficie; U.uNormal.value = s.normalLigado ? s.normal : 0; U.uRLig.value = s.roughLigado ? 1 : 0; U.uRMin.value = s.roughMin; U.uRMax.value = Math.max(s.roughMin, s.roughMax); U.uMolhado.value = s.molhado; U.uOcl.value = s.oclusao; U.uEsc.value = cfg.ruido.frequencia; pato.malha.material.normalScale.setScalar(s.normalLigado ? s.normal : 0); };

  // ---------- placar e menus ----------
  $('n-total').textContent = `/ ${mapa.estrelas.length}`; const placar = document.querySelector('.placar'), dica = $('dica'); let td = 0; const diz = (t, s = 5) => { dica.textContent = t; dica.classList.add('on'); clearTimeout(td); td = setTimeout(() => dica.classList.remove('on'), s * 1000); };
  pato.aoPegar = (n) => { $('n-estrelas').textContent = n; placar.classList.remove('pega'); void placar.offsetWidth; placar.classList.add('pega'); if (n === mapa.estrelas.length) { pato.tFesta = 4.4; diz('Todas as estrelas! O oásis está em boas asas.', 8); } };
  const abre = (v = painel._hidden) => { v ? painel.show() : painel.hide(); $('b-luz').setAttribute('aria-expanded', String(v)); ctl.livre = v; if (v && document.pointerLockElement) document.exitPointerLock(); }; $('b-luz').onclick = () => abre(); addEventListener('keydown', (e) => { if (e.target.closest?.('.lil-gui input')) return; if (e.code === 'KeyL' && jogando) abre(); if (e.code === 'KeyR' && jogando) pato.renasce(); });
  const joga = () => { jogando = ctl.ativo = true; $('abertura').classList.add('fora'); $('hud').hidden = $('b-luz').hidden = false; $('toque').hidden = !toque; tela.focus({ preventScroll: true }); diz(toque ? 'Alavanca para andar, arraste a tela para olhar' : 'Clique na tela para prender o mouse. Espaço duas vezes e segure para planar.', 7); }; $('b-jogar').onclick = joga;

  // ---------- laco ----------
  let tAnt = performance.now(), t = 0, media = 16.7, conta = 0, folga = 0, subiu = -99, visivel = true; const caixa = new THREE.Box3(V(-32, -0.1, -32), V(32, 0.1, 32)), fr = new THREE.Frustum(), mm = new THREE.Matrix4();
  // Resolucao adaptativa: mira 60 fps pelo tempo real da placa. Se o navegador limita os quadros (bateria, aba embutida), nao mexe na nitidez.
  const tq = gl.getExtension('EXT_disjoint_timer_query_webgl2'); let consulta = null, gpu = 0, prova = null, trava = 0;
  const cronometra = () => { if (!tq) return false; if (consulta) { if (!gl.getQueryParameter(consulta, gl.QUERY_RESULT_AVAILABLE)) return false; if (!gl.getParameter(tq.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(consulta, gl.QUERY_RESULT) / 1e6; gpu = gpu ? gpu + (ms - gpu) * 0.25 : ms; } gl.deleteQuery(consulta); consulta = null; } if (conta % 5) return false; consulta = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, consulta); return true; };
  const escala = (e) => { pipe.escala = THREE.MathUtils.clamp(e, 0.6, 1); pipe.tamanho(L, A); gpu = 0; folga = 0; };
  const adapta = () => {
    const e = pipe.escala, lento = media > 18.6;
    if (tq) { if (!gpu) return; if (lento && gpu > 15 && e > 0.6) { if (t - subiu < 8) teto = e * 0.97; escala(e * THREE.MathUtils.clamp(Math.sqrt(13.5 / gpu), 0.78, 0.96)); } else if (e < 1 && gpu * 1.16 < 13.5 && Math.min(1, e * 1.08) < teto && ++folga > 6) { escala(e * 1.08); subiu = t; } return; }
    if (t < trava) return; if (prova) { if (media > prova.media * 0.9) { escala(prova.e); trava = t + 40; } prova = null; return; } // baixar nao ajudou: o limite nao e a placa
    if (lento && e > 0.6) { prova = { e, media }; escala(e * 0.76); } else if (media < 17.4 && e < 1 && Math.min(1, e * 1.08) < teto && ++folga > 14) { escala(e * 1.08); subiu = t; }
  };
  const quadro = (agora, dtFixo) => {
    const bruto = dtFixo ?? (agora - tAnt) / 1000; tAnt = agora; const dt = Math.min(Math.max(bruto, 0), 1 / 20); t += dt; U.uTempo.value = t; ctl.le(); const mediu = dtFixo === undefined && cronometra(); mapa.passo(t, dt, pato.pos); part.t = t; pato.passo(dt, ctl, c.yaw, t); U.uPato.value.copy(pato.pos); camera(dt, t); luzes(); part.passo(t, (pipe.tam.y / 2) / Math.tan((cam.fov * Math.PI) / 360), sol);
    r.info.reset(); r.shadowMap.needsUpdate = true; fr.setFromProjectionMatrix(mm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); if (fr.intersectsBox(caixa)) lago.reflete(cena, cam, sol, part); pipe.render(cena, cam, sol, dt); if (mediu) gl.endQuery(tq.TIME_ELAPSED_EXT);
    if (dtFixo === undefined && bruto > 0 && bruto < 0.25) { media += (bruto * 1000 - media) * 0.06; if (++conta % 30 === 0) { estado.desempenho = `${Math.round(1000 / media)} fps · ${pipe.tam.x}×${pipe.tam.y} · ${NOMES[nivel()]}`; if (cfg.qualidade.adaptativa && t > 2.5) adapta(); } }
  };
  const NOMES = { leve: 'leve', medio: 'média', alto: 'alta', ultra: 'ultra' }; await progresso(0.92, 'Esquentando a luz…'); quadro(performance.now(), 1 / 60); quadro(performance.now(), 1 / 60); r.setAnimationLoop((n) => quadro(n)); await progresso(1, 'Um pato xerife, um oásis e um céu inteiro para planar.');
  $('barra').hidden = true; $('b-jogar').hidden = false; $('teclas').hidden = toque; $('b-jogar').focus({ preventScroll: true });
  if (import.meta.env.DEV) window.duck = { r, cena, cam, pato, mapa, pipe, cfg, c, ctl, U, lago, part, sol, forja, joga, abre, placa, quadro, para: () => r.setAnimationLoop(null), get media() { return media; }, get gpu() { return gpu; }, get estado() { return estado.desempenho; }, pula: () => (entrada = 1) };
}
inicia().catch((e) => { console.error(e); $('estado').textContent = 'Não consegui iniciar o jogo neste navegador. Ele precisa de WebGL 2: tente atualizar o navegador ou o driver de vídeo.'; $('barra').hidden = true; });
