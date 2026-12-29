import '@fontsource/ultra/400.css'; import '@fontsource/barlow-semi-condensed/500.css'; import '@fontsource/barlow-semi-condensed/700.css'; import './estilo.css';
import * as THREE from 'three';
import { cfg, NIVEIS, entraNoLugar } from './config.js';
import { Forja } from './render/ruido.js';
import { criaMateriais, U } from './render/materiais.js';
import { LU, GLSL_LUZ, apagaOuAcende } from './render/pendentes.js';
import { Pipeline, CAMADA } from './render/pipeline.js';
import { Desenho } from './render/desenho.js';
import { criaCaverna } from './mundo/caverna.js';
import { Jogador } from './jogo/jogador.js';
import { Controles } from './jogo/controles.js';
import { criaPainel } from './jogo/painel.js';
import { novoJogo, leJogo, guardaJogo, apagaJogo, resumo } from './jogo/progresso.js';

const $ = (id) => document.getElementById(id), tela = $('jogo'), V = (...a) => new THREE.Vector3(...a), espera = (ms) => new Promise((r) => setTimeout(r, ms));
const progresso = (k, t) => { $('barra').firstElementChild.style.transform = `scaleX(${k})`; if (t) $('estado').textContent = t; return espera(16); };
const toque = matchMedia('(pointer: coarse)').matches, calmo = matchMedia('(prefers-reduced-motion: reduce)');
const NOME_TECLA = { ControlLeft: 'Ctrl' }, tecla = () => NOME_TECLA[cfg.controles.ataque] ?? cfg.controles.ataque.replace('Key', '');

async function inicia() {
  const r = new THREE.WebGLRenderer({ canvas: tela, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = false; r.setClearColor(0, 1);
  const gl = r.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info'), placa = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '';
  const auto = toque || /Mali|Adreno|PowerVR|SwiftShader|llvmpipe/i.test(placa) ? 'leve' : /Intel|UHD|Iris|RX ?5[0-9]0|Vega|GT ?[0-9]{3}\b|GTX ?(9|10)5|MX[0-9]/i.test(placa) ? 'medio' : 'alto';
  const nivel = () => (cfg.qualidade.nivel === 'auto' ? auto : cfg.qualidade.nivel); let N = NIVEIS[nivel()];
  const cam = new THREE.PerspectiveCamera(52, 1, 0.12, 420); cam.layers.enable(CAMADA.SEM_REFLEXO); cam.layers.enable(CAMADA.PARTICULAS);
  await progresso(0.12, 'Gerando pedra e madeira…'); const forja = new Forja(r, cfg), mats = criaMateriais(forja), pipe = new Pipeline(r, cfg, U, { LU, GLSL_LUZ }), pato = new Jogador();
  const [, primeira] = await Promise.all([pato.carrega(), criaCaverna({ r, cfg, U, mats, avisa: progresso })]); const lugares = { caverna: primeira }; let lg = null; pipe.movel(pato.grupo);
  const ctl = new Controles(tela), estado = { desempenho: '' };

  let L = 0, A = 0; const mede = () => { const dpr = Math.min(devicePixelRatio, 2) * Math.min(N.dpr, 1) * (N.dpr > 1 ? Math.max(1, N.dpr / Math.min(devicePixelRatio, 1.5)) : 1) * (N.tela ? Math.min(1, Math.sqrt(N.tela / (innerWidth * innerHeight * Math.min(devicePixelRatio, 2) ** 2))) : 1); L = Math.max(2, Math.round(innerWidth * dpr)); A = Math.max(2, Math.round(innerHeight * dpr)); r.setSize(L, A, false); cam.aspect = L / A; cam.fov = L / A < 0.8 ? 66 : 52; cam.updateProjectionMatrix(); pipe.tamanho(L, A); lg?.lago.tamanho(L, A, N.reflexo); };
  let teto = 1.09; const aplicaNivel = () => { N = NIVEIS[nivel()]; pipe.escala = 1; teto = 1.09; pipe.nivel(N); lg?.nivel(N); mede(); if (cfg.qualidade.adaptativa && N.pixels && L * A > N.pixels) { pipe.escala = Math.max(N.min, Math.sqrt(N.pixels / (L * A))); pipe.tamanho(L, A); } }; // ja comeca perto da resolucao que a placa aguenta
  addEventListener('resize', mede); const painel = criaPainel({ refazRuido: () => forja.refazer(), aplicaNivel, estado, aoMudar: () => teclas() }); const teclas = () => { $('ataque-tecla').textContent = $('t-tecla').textContent = ctl.usaControle ? '□' : tecla(); $('luta-tecla').textContent = toque ? 'pular' : ctl.usaControle ? 'X' : 'Espaço'; }; teclas();

  // ---------- camera ----------
  const c = { yaw: 0, pit: 0.24, dist: 6.4, alvoD: 6.4, foco: V(), d: 6.4, folga: 0 }, tmp = V(), dirC = V(), raio = new THREE.Ray(); let jogando = false, entrada = 0, tremor = 0; const treme = (k) => { tremor = Math.max(tremor, calmo.matches ? 0 : k); };
  const vista = (yaw) => { raio.origin.copy(c.foco); for (const d of [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.8, -1.8, 2.4, -2.4, Math.PI]) { raio.direction.set(Math.sin(yaw + d) * 0.97, 0.24, Math.cos(yaw + d) * 0.97).normalize(); const h = (lg.mapa.bvhCam ?? lg.mapa.bvh).raycastFirst(raio, THREE.DoubleSide); if (!h || h.distance > 5) return yaw + d; } return yaw; }; // renascendo de costas para a parede, a camera procura o lado aberto mais perto
  const camera = (dt, t) => {
    const s = 0.0024; if (ctl.olhaX || ctl.olhaY) c.folga = 1.6; c.yaw -= ctl.olhaX * s; c.pit = THREE.MathUtils.clamp(c.pit + ctl.olhaY * s, -0.95, 1.25); ctl.olhaX = ctl.olhaY = 0; c.alvoD = THREE.MathUtils.clamp(c.alvoD + ctl.zoom * 0.7, 3.2, 12); ctl.zoom = 0; c.folga = Math.max(0, c.folga - dt);
    if (c.foco.distanceToSquared(pato.pos) > 100) { c.foco.copy(pato.pos); c.foco.y += 1.28; c.yaw = vista(pato.giro + Math.PI); c.pit = 0.24; pipe.esquece(); } // renasceu longe: corta em vez de atravessar o mapa
    const vh = Math.hypot(pato.vel.x, pato.vel.z); if (jogando && c.folga <= 0 && vh > 2) { let d = pato.giro + Math.PI - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 2.5) c.yaw += d * (1 - Math.exp(-0.75 * dt)); }
    c.foco.x += (pato.pos.x - c.foco.x) * (1 - Math.exp(-11 * dt)); c.foco.z += (pato.pos.z - c.foco.z) * (1 - Math.exp(-11 * dt)); c.foco.y += (pato.pos.y + 1.28 - c.foco.y) * (1 - Math.exp(-(pato.chao ? 8 : 5 + Math.max(0, -pato.vel.y - 6) * 1.4) * dt)); c.dist += (c.alvoD - c.dist) * (1 - Math.exp(-7 * dt));
    dirC.set(Math.sin(c.yaw) * Math.cos(c.pit), Math.sin(c.pit), Math.cos(c.yaw) * Math.cos(c.pit)); raio.origin.copy(c.foco); raio.direction.copy(dirC); const h = (lg.mapa.bvhCam ?? lg.mapa.bvh).raycastFirst(raio, THREE.DoubleSide); const lim = h && h.distance < c.dist + 0.35 ? Math.max(0.9, h.distance - 0.35) : c.dist; c.d = lim < c.d ? lim : c.d + (lim - c.d) * (1 - Math.exp(-5 * dt)); cam.position.copy(c.foco).addScaledVector(dirC, c.d); cam.position.y = Math.max(cam.position.y, 0.32); tmp.copy(c.foco); if (c.pit < -0.25) tmp.y += (-0.25 - c.pit) * c.d * 2.1; // olhando para cima: a mira sobe, senao o chao segura a camera
    if (entrada < 1) { if (jogando) entrada = Math.min(1, entrada + dt / 1.7); const k = entrada * entrada * (3 - 2 * entrada), a = 0.62 + 0.12 * Math.sin(t * 0.11), p = pato.pos; const lado = cam.aspect > 1 ? 1.15 : 0; const q = V(p.x + Math.sin(a) * 4.3, p.y + 0.95 + 0.12 * Math.sin(t * 0.2), p.z - Math.cos(a) * 4.3), m = V(p.x + Math.cos(a) * lado, p.y + (lado ? 1.28 : 0.8), p.z + Math.sin(a) * lado); cam.position.lerpVectors(q, cam.position, k); tmp.lerpVectors(m, tmp, k); if (k > 0 && k < 1) { const g = V().subVectors(cam.position, p); const rr = Math.hypot(g.x, g.z), mn = 3.2; if (rr < mn) { const e = Math.atan2(g.x || 0.01, g.z) ; cam.position.x = p.x + Math.sin(e) * mn; cam.position.z = p.z + Math.cos(e) * mn; } } }
    if (tremor > 0.01) { tremor *= Math.exp(-7 * dt); const k = tremor * 0.11; cam.position.x += k * Math.sin(t * 71); cam.position.y += k * Math.sin(t * 83 + 1); tmp.x += k * 0.6 * Math.sin(t * 64 + 2); tmp.y += k * 0.6 * Math.sin(t * 77); }
    cam.lookAt(tmp); cam.updateMatrixWorld();
  };
  const superficie = () => { const s = cfg.superficie; U.uNormal.value = s.normalLigado ? s.normal : 0; U.uRLig.value = s.roughLigado ? 1 : 0; U.uRMin.value = s.roughMin; U.uRMax.value = Math.max(s.roughMin, s.roughMax); U.uMolhado.value = s.molhado; U.uOcl.value = s.oclusao; U.uEsc.value = cfg.ruido.frequencia; const n = s.normalLigado ? s.normal : 0; pato.malha.material.normalScale.set(n, pato.malha.geometry.attributes.tangent ? n : -n); }; // glTF sem tangentes: o eixo Y do normal map e invertido

  // ---------- lugares ----------
  // desenha uma vez tudo o que existe no lugar, ate o que esta escondido: a placa prepara materiais e texturas no carregamento, nao no meio do pulo
  const aquece = () => { const l = []; lg.cena.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) { l.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } }); lg.cena.updateMatrixWorld(); lg.antes(cam, pipe.tam.y); pipe.render(lg.cena, cam, lg.sol, 1 / 60); for (const [o, v, f] of l) { o.visible = v; o.frustumCulled = f; } }; let tEntrou = 0;
  const entra = (nome, ponto) => { entraNoLugar(nome, !lg); lg = lugares[nome]; lg.desenho ??= new Desenho(lg.cena, U); pato.entra(lg, ponto); if (lg.salvo) pato.inicio = lg.salvo; lg.liga?.(jogo); apagaOuAcende(pato.malha.material, !!lg.lum); pipe.lampioes = lg.mapa.lampioes ?? []; if (!lg.registrado) { lg.registrado = true; lg.mapa.movel.forEach((o) => pipe.movel(o)); } aplicaNivel(); painel.lugar(nome); c.foco.copy(pato.pos).add(V(0, 1.28, 0)); c.yaw = ponto.yaw ?? vista(pato.giro + Math.PI); c.pit = 0.24; c.d = c.dist; pipe.esquece(); $('n-total').textContent = `/ ${lg.mapa.bicos.length}`; $('n-bicos').textContent = pato.bicos; document.body.dataset.lugar = nome; };
  let viajando = false; const vai = async (nome, aviso) => {
    if (viajando) return; viajando = true; const veu = $('veu'), diga = (_, t) => { $('veu-texto').textContent = t ?? ''; return espera(16); }; ctl.ativo = false; diga(0, aviso ? aviso : nome === 'oasis' ? 'Atravessando o portal…' : 'Voltando para a caverna…'); veu.classList.add('on'); await espera(650); r.setAnimationLoop(null);
    try { if (!lugares[nome]) lugares[nome] = await (await import('./mundo/oasis.js')).criaOasis({ r, cfg, U, mats, avisa: diga, leve: nivel() === 'leve' }); const nova = !lugares[nome].quente; if (nova) arruma(nome); entra(nome, lugares[nome].volta); anotaJogo(); quadro(performance.now(), 1 / 60); if (nova) { lugares[nome].quente = true; aquece(); } tEntrou = t; quadro(performance.now(), 1 / 60); media = 16.7; gpu = 0; diz(lg.dicaVolta ?? lg.dica, 7); } catch (e) { console.error(e); diz('Não consegui abrir o portal. Confira a internet e tente de novo.', 7); pato.poe({ pos: lg.mapa.portal.frente, giro: lg.mapa.portal.giroSaida }); }
    tAnt = performance.now(); r.setAnimationLoop((n) => quadro(n)); ctl.ativo = jogando; veu.classList.remove('on'); viajando = false;
  };

  // ---------- jogo salvo: bicos recolhidos, ultimo ponto e lugar ----------
  let prog = novoJogo(); const arruma = (nome) => { const l = lugares[nome]; if (!l) return; l.mapa.bicos.forEach((b, i) => { b.viva = !prog.bicos[nome].includes(i); b.s = b.viva ? 1 : 0; }); if (l.fase) { l.salvo = l.fase.acende(prog.ponto); } };
  const anotaJogo = () => { for (const n in lugares) prog.bicos[n] = lugares[n].mapa.bicos.flatMap((b, i) => (b.viva ? [] : [i])); prog.lugar = lg.nome; prog.total = lg.mapa.bicos.length; guardaJogo(prog); };
  const comeca = async (j) => { prog = j; Object.keys(lugares).forEach(arruma); if (pato.preso) lg.solto?.(true); entrada = 0; if (j.lugar === 'caverna') { entra('caverna', primeira.salvo ?? primeira.inicio); joga(); } else { await vai(j.lugar, 'Abrindo o jogo salvo…'); joga(); } };

  // ---------- placar e menus ----------
  const placar = document.querySelector('.placar'), dica = $('dica'); let td = 0; const diz = (t, s = 5) => { dica.textContent = t; dica.classList.add('on'); clearTimeout(td); td = setTimeout(() => dica.classList.remove('on'), s * 1000); };
  pato.aoPegar = (n) => { anotaJogo(); $('n-bicos').textContent = n; placar.classList.remove('pega'); void placar.offsetWidth; placar.classList.add('pega'); if (n === lg.mapa.bicos.length) { pato.tFesta = 4.4; diz(lg.festa, 8); } };
  // ---------- ataque, agua e redes ----------
  const jogo = { pato, treme, diz: (...a) => diz(...a), vibra: (...a) => ctl.treme(...a), get desenho() { return lg.desenho; }, get jogando() { return jogando && !viajando; }, aoSalvar: (i) => { prog.ponto = i; lg.salvo = pato.inicio; anotaJogo(); } }, alvoG = V();
  pato.aoGritar = (p, frente) => { // o QUACK procura de leve o alvo que estiver na frente: cacador, rede no ar ou saco
    const d = frente.clone(); let nota = 0.72; for (const a of lg.alvos?.() ?? []) { alvoG.copy(a).sub(p); const l = alvoG.length(); if (l > 17 || l < 0.4) continue; const k = alvoG.dot(frente) / l; if (k > nota) { nota = k; d.copy(alvoG).divideScalar(l); } }
    const q = lg.desenho.quack(p, d); lg.grito?.(q); treme(1); ctl.treme(0.7, 170); if (lg.mapa.fundo(p.x, p.z) < -0.2 && p.y < 2.2) { lg.lago.anel(p.x + d.x * 1.5, p.z + d.z * 1.5, t + 0.1, 0.9); lg.lago.anel(p.x + d.x * 4, p.z + d.z * 4, t + 0.35, 1.1); }
  };
  pato.aoAgarrar = () => { if (!jogo.sabe) { jogo.sabe = true; diz('Para frente sobe, para trás desce. Pular solta.', 5); } };
  pato.aoEncharcar = () => { if (!jogo.sabeE) { jogo.sabeE = true; diz('Penas encharcadas: da folha sai um pulo só, e ela afunda depressa.', 5); } }; // quem sobe do rio para a vitoria-regia nao tem pulo duplo nem planada ate pisar em terra
  pato.aoMergulhar = (x, z, k) => { lg.desenho.coroa(x, z, k); for (const [a, f] of k > 0.44 ? [[0, 2.1], [0.2, 1.5], [0.46, 1.1], [0.8, 0.7]] : [[0, 1.1], [0.22, 0.6]]) lg.lago.anel(x, z, t + a, f * (0.55 + 0.5 * k)); lg.part.solta('gota', { x, y: 0.05, z }, Math.round(14 + 16 * k), { sobe: 3 + 3 * k, espalha: 1.6 }); if (k > 0.8) { treme(0.5); ctl.treme(0.4, 120); } };
  pato.aoLutar = (pr) => { treme(0.35); ctl.treme(0.5, 60); lg.desenho.risca('fumaca', alvoG.copy(pato.pos).setY(pato.pos.y + 0.9), 2, { espalha: 1.6, sobe: 0.6, vida: 0.35, tam: 0.2 }); lg.sacode?.(pr); };
  pato.aoSoltar = () => { lg.desenho.estoura(alvoG.copy(pato.pos).setY(pato.pos.y + 1), 1); lg.solto?.(); };
  let preso_ = false; pato.aoCapturar = async () => { if (preso_) return; preso_ = true; const veu = $('veu'); lg.capturou?.(); ctl.ativo = false; ctl.treme(1, 300); await espera(750); $('veu-texto').textContent = ''; veu.classList.add('rede', 'on'); setTimeout(() => ctl.treme(1, 160), 320); await espera(2300); pato.renasce(); lg.solto?.(true); veu.classList.remove('on'); await espera(260); veu.classList.remove('rede'); ctl.ativo = jogando; preso_ = false; };
  const hAt = $('ataque'), hFo = $('folego'), hLu = $('luta'), foB = hFo.querySelector('b'), luB = hLu.querySelector('b'); let hA = -1, hC = null;
  const hud = () => { const carga = 1 - pato.recarga / 1.05, a = Math.round(carga * 40) / 40; if (a !== hA) { hA = a; hAt.style.setProperty('--carga', a); hAt.classList.toggle('vazio', a < 1); } const no = !pato.chao && !pato.nada && pato.folego < 1.49; hFo.classList.toggle('on', no); if (no) { foB.style.transform = `scaleX(${Math.max(0, pato.folego / 1.5).toFixed(3)})`; hFo.classList.toggle('fim', pato.folego < 0.5); } hLu.hidden = !pato.preso; if (pato.preso) luB.style.transform = `scaleX(${(1 - pato.preso.falta / pato.preso.golpes).toFixed(2)})`; if (hC !== ctl.usaControle) { hC = ctl.usaControle; teclas(); $('nota-controle').hidden = !hC || toque; } };
  const abre = (v = painel._hidden) => { v ? painel.show() : painel.hide(); for (const b of ['b-luz', 'b-opcoes']) $(b).setAttribute('aria-expanded', String(v)); $('luz-nome').textContent = v ? 'Fechar' : 'Ajustes'; document.body.classList.toggle('opcoes', v); $('b-luz').hidden = !v && !jogando; ctl.livre = v; if (v && document.pointerLockElement) document.exitPointerLock(); }; $('b-luz').onclick = () => abre();
  const joga = () => { jogando = ctl.ativo = true; ctl.fila = false; abre(false); kMenu.show(); $('abertura').classList.add('fora'); $('hud').hidden = $('b-luz').hidden = false; $('toque').hidden = !toque; tela.focus({ preventScroll: true }); diz(toque ? 'Alavanca para andar, arraste a tela para olhar' : 'Clique na tela para prender o mouse. ' + lg.dica, 8); };

  // ---------- tela inicial: New Game, Load Game, Options e Quit ----------
  const itens = [...$('menu').querySelectorAll('button')], caixa = $('confirma'); let salvo = null, pronto = false; const noMenu = () => pronto && !jogando && !viajando;
  const DICA = { 'b-novo': () => 'Começar do início', 'b-carregar': () => (salvo ? `Continuar: ${resumo(salvo)}` : 'Ainda não há jogo salvo'), 'b-opcoes': () => 'Gráficos e controles', 'b-sair': () => 'Sair do jogo' };
  const abreMenu = () => { salvo = leJogo(); pronto = true; itens.forEach((b) => (b.disabled = false)); $('b-carregar').setAttribute('aria-disabled', String(!salvo)); $('carga').hidden = true; $('b-ajuda').hidden = toque; const foca = () => noMenu() && $(salvo ? 'b-carregar' : 'b-novo').focus({ preventScroll: true }); foca(); setTimeout(foca, 60); };
  for (const b of itens) { b.onfocus = () => ($('m-dica').textContent = DICA[b.id]()); b.onpointerenter = (e) => e.pointerType === 'mouse' && !caixa.open && b.focus({ preventScroll: true }); }
  $('b-novo').onclick = () => { if (!noMenu()) return; if (!salvo) return void comeca(novoJogo()); $('c-texto').textContent = `Começar do zero apaga o jogo salvo (${resumo(salvo)}).`; caixa.showModal(); $('c-nao').focus(); };
  $('c-sim').onclick = () => { caixa.close(); apagaJogo(); comeca(novoJogo()); }; $('c-nao').onclick = () => { caixa.close(); $('b-novo').focus(); };
  $('b-carregar').onclick = () => { if (noMenu() && salvo) comeca(salvo); }; $('b-opcoes').onclick = () => { if (noMenu()) abre(); };
  $('b-sair').onclick = () => { if (!noMenu()) return; abre(false); window.close(); setTimeout(() => { r.setAnimationLoop(null); $('tchau').hidden = false; $('b-volta').focus(); }, 160); }; // o navegador so deixa fechar a aba que o proprio jogo abriu: nas outras, o jogo para e se despede
  $('b-volta').onclick = () => { $('tchau').hidden = true; tAnt = performance.now(); r.setAnimationLoop((n) => quadro(n)); abreMenu(); };
  const voltaAoMenu = () => { if (viajando || preso_) return; jogando = ctl.ativo = false; ctl.t.clear(); abre(false); kMenu.hide(); if (document.pointerLockElement) document.exitPointerLock(); $('hud').hidden = $('toque').hidden = true; $('abertura').classList.remove('fora'); abreMenu(); };
  const kMenu = painel.add({ volta: voltaAoMenu }, 'volta').name('Voltar para a tela inicial').hide(); painel.$children.prepend(kMenu.domElement);
  const lista = () => (caixa.open ? [...caixa.querySelectorAll('button')] : !$('tchau').hidden ? [$('b-volta')] : itens), escolhe = (d) => { const l = lista(), i = l.indexOf(document.activeElement); l[i < 0 ? (d > 0 ? 0 : l.length - 1) : (i + d + l.length) % l.length].focus(); };
  ctl.aoMenu = (d) => { if (noMenu()) escolhe(d); }; ctl.aoComecar = () => { if (!noMenu()) return; const l = lista(); (l.includes(document.activeElement) ? document.activeElement : l[0]).click(); };
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('.lil-gui input')) return; if ((e.code === 'KeyG' || e.code === 'KeyL') && (jogando || noMenu()) && !caixa.open && $('tchau').hidden) abre(); if (e.code === 'KeyR' && jogando && !viajando) pato.renasce();
    if (!noMenu() || e.target.closest?.('.lil-gui')) return; const d = { ArrowDown: 1, KeyS: 1, ArrowRight: caixa.open ? 1 : 0, ArrowUp: -1, KeyW: -1, ArrowLeft: caixa.open ? -1 : 0 }[e.code]; if (d) { e.preventDefault(); escolhe(d); } if (e.code === 'Escape' && !painel._hidden) { abre(false); $('b-opcoes').focus(); }
  });

  // ---------- laco ----------
  let tAnt = performance.now(), t = 0, media = 16.7, conta = 0, folga = 0, subiu = -99; const fr = new THREE.Frustum(), mm = new THREE.Matrix4();
  // Resolucao adaptativa: mira 60 fps pelo tempo real da placa. Se o navegador limita os quadros (bateria, aba embutida), nao mexe na nitidez.
  const tq = gl.getExtension('EXT_disjoint_timer_query_webgl2'); let consulta = null, gpu = 0, prova = null, trava = 0;
  const cronometra = () => { if (!tq) return false; if (consulta) { if (!gl.getQueryParameter(consulta, gl.QUERY_RESULT_AVAILABLE)) return false; if (!gl.getParameter(tq.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(consulta, gl.QUERY_RESULT) / 1e6; gpu = gpu ? gpu + (ms - gpu) * 0.25 : ms; } gl.deleteQuery(consulta); consulta = null; } if (conta % 5) return false; consulta = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, consulta); return true; };
  const escala = (e) => { pipe.escala = THREE.MathUtils.clamp(e, N.min, 1); pipe.tamanho(L, A); gpu = 0; folga = 0; };
  const adapta = () => {
    const e = pipe.escala, lento = media > 18.6;
    if (tq) { if (!gpu) return; if (lento && e > N.min && (gpu > 15.5 || (gpu > 11.5 && media < 27))) { if (t - subiu < 8) teto = e * 0.97; escala(e * THREE.MathUtils.clamp(Math.sqrt(12.3 / gpu), 0.78, 0.96)); } else if (e < 1 && gpu * 1.16 < 12.3 && Math.min(1, e * 1.08) < teto && ++folga > 6) { escala(e * 1.08); subiu = t; } return; }
    if (t < trava) return; if (prova) { if (media > prova.media * 0.9) { escala(prova.e); trava = t + 40; } prova = null; return; } // baixar nao ajudou: o limite nao e a placa
    if (lento && e > N.min) { prova = { e, media }; escala(e * 0.76); } else if (media < 17.4 && e < 1 && Math.min(1, e * 1.08) < teto && ++folga > 14) { escala(e * 1.08); subiu = t; }
  };
  const quadro = (agora, dtFixo) => {
    const bruto = dtFixo ?? (agora - tAnt) / 1000; tAnt = agora; const dt = Math.min(Math.max(bruto, 0), 1 / 20); t += dt; U.uTempo.value = t; ctl.le(); const mediu = dtFixo === undefined && cronometra(); lg.part.t = t; (lg.passo ?? lg.mapa.passo)(t, dt, pato.pos); pato.passo(dt, ctl, c.yaw, t); U.uPato.value.copy(pato.pos); camera(dt, t); lg.desenho.passo(t, dt, cam, lg.claro ?? 1); hud(); superficie(); lg.luz(cam, pato.pos); lg.part.passo(t, (pipe.tam.y / 2) / Math.tan((cam.fov * Math.PI) / 360), lg.sol, pato.pos);
    r.info.reset(); pato.malha.geometry = pato.geos[N.taa && cam.position.distanceTo(pato.pos) > (N.leve ? 2.6 : 3.4) ? 1 : 0]; r.shadowMap.needsUpdate = !!lg.sol; lg.cena.updateMatrixWorld(); lg.antes(cam, pipe.tam.y); fr.setFromProjectionMatrix(mm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); lg.lago.malha.visible = lg.pocas.some((b) => fr.intersectsBox(b)); if (lg.lago.malha.visible) lg.lago.reflete(lg.cena, cam, lg.sol, lg.part, !!N.poupa && !!lg.lum); pipe.render(lg.cena, cam, lg.sol, dt); if (mediu) gl.endQuery(tq.TIME_ELAPSED_EXT);
    if (dtFixo === undefined && bruto > 0 && bruto < 0.25) { media += (bruto * 1000 - media) * 0.06; if (++conta % 30 === 0) { estado.desempenho = `${Math.round(1000 / media)} fps · ${pipe.tam.x}×${pipe.tam.y} · ${NOMES[nivel()]}`; if (cfg.qualidade.adaptativa && t > tEntrou + 5) adapta(); } }
    const po = lg.mapa.portal; if (jogando && !viajando && po && pato.pos.distanceToSquared(po.porta) < 1.6) vai(po.destino);
  };
  const NOMES = { leve: 'leve', medio: 'média', alto: 'alta', ultra: 'ultra' }; await progresso(0.88, 'Acendendo os pendentes…'); entra('caverna', primeira.inicio); quadro(performance.now(), 1 / 60); aquece(); quadro(performance.now(), 1 / 60); primeira.quente = true; tEntrou = t; r.setAnimationLoop((n) => quadro(n)); await progresso(1, 'Um rio debaixo da terra, um caçador de rede na mão e um pato que não leva desaforo.');
  abreMenu(); $('b-ajuda').onclick = () => { const v = $('ajuda').hidden; $('ajuda').hidden = !v; $('b-ajuda').setAttribute('aria-expanded', String(v)); };
  if (import.meta.env.DEV) { // so no desenvolvimento: posiciona a camera e anda sozinho ate um ponto, para testar o cenario
    const ve = (x, z, yaw, pit = 0.2, dist = 6.4, y) => { pato.poe({ pos: V(x, 0, z), giro: yaw + Math.PI }); if (y !== undefined) pato.pos.y = y; Object.assign(c, { yaw, pit, alvoD: dist, dist, d: dist, folga: 99 }); c.foco.copy(pato.pos); c.foco.y += 1.28; pipe.esquece(); return pato.pos.toArray().map((q) => +q.toFixed(2)); };
    const anda = (x, z, { s = 8, corre = false, pula = 0 } = {}) => { let q = 0, k = 0; const ini = pato.pos.clone(); ctl.t.clear(); ctl.t.add('KeyW'); if (corre) ctl.t.add('ShiftLeft'); while (q < s && Math.hypot(pato.pos.x - x, pato.pos.z - z) > 0.45) { const yaw = Math.atan2(pato.pos.x - x, pato.pos.z - z); if (pula && Math.floor(q / pula) > k) { k++; ctl.fila = true; ctl.t.add('Space'); } ctl.le(); (lg.passo ?? lg.mapa.passo)(t, 1 / 60, pato.pos); pato.passo(1 / 60, ctl, yaw, t); t += 1 / 60; q += 1 / 60; } ctl.t.clear(); return { ok: Math.hypot(pato.pos.x - x, pato.pos.z - z) <= 0.45, s: +q.toFixed(1), de: ini.toArray().map((v) => +v.toFixed(1)).join(), ate: pato.pos.toArray().map((v) => +v.toFixed(2)).join() }; };
    window.duck = { ve, anda, jogo, get prog() { return prog; }, comeca, voltaAoMenu, get t() { return t; }, THREE, r, cam, pato, pipe, cfg, c, ctl, U, LU, forja, joga, abre, placa, quadro, vai, entra, lugares, painel, get lg() { return lg; }, para: () => r.setAnimationLoop(null), segue: () => { tAnt = performance.now(); r.setAnimationLoop((n) => quadro(n)); }, get media() { return media; }, get gpu() { return gpu; }, get estado() { return estado.desempenho; }, pula: () => (entrada = 1), aqui: () => pato.pos.toArray().map((x) => +x.toFixed(2)) }; }
}
inicia().catch((e) => { console.error(e); $('estado').textContent = 'Não consegui iniciar o jogo neste navegador. Ele precisa de WebGL 2: tente atualizar o navegador ou o driver de vídeo.'; $('barra').hidden = true; $('carga').classList.add('erro'); });
