// O pato xerife: capsula contra a BVH, corrida, um pulo e mais um no ar, planar segurando o botao (enquanto houver folego), nado e o QUACK.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CAMADA } from '../render/pipeline.js';
import { reduz, prontoLeve } from '../render/leve.js';

const ESC = 1.72, RAIO = 0.36, ALT = 1.5, G = 23, FOLEGO = 1.5, GRITO = 0.8, RECARGA = 1.05, V = () => new THREE.Vector3();
// [velocidade em m/s que toca a animacao em 1x, ritmo minimo, ritmo maximo]: as pernas do pato sao curtas, entao a passada acelera
const RITMO = { Andar: [1.3, 0.7, 1.8], Correr: [3.6, 0.8, 1.6], Disparar: [4.8, 1, 1.8], Costas: [2.1, 0.7, 1.7] };
const aprox = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export class Jogador {
  constructor() { this.pos = V(); this.vel = V(); this.giro = Math.PI; this.chao = true; this.coiote = 0; this.pulos = 0; this.buf = 0; this.nada = false; this.plana = false; this.grupo = new THREE.Group(); this.corpo = new THREE.Group(); this.grupo.add(this.corpo); this.estica = 0; this.vEst = 0; this.incl = 0; this.parado = 0; this.tPasso = 0; this.bicos = 0; this.recarga = this.tAtq = 0; this.folego = FOLEGO; this.molhado = false; this.preso = null; this.zonzo = 0; this.corr = V(); this._s = { n: V(), c: V(), seg: new THREE.Line3(), box: new THREE.Box3(), a: V(), b: V(), d: V() }; }
  // muda de lugar: outro mapa, outra agua, outras particulas
  entra(lugar, ponto) { this.mapa = lugar.mapa; this.lago = lugar.lago; this.part = lugar.part; this.inicio = lugar.inicio; lugar.cena.add(this.grupo); this.poe(ponto); this.jang = null; this.nada = this.plana = this.molhado = false; this.preso = null; this.zonzo = this.tAtq = 0; this.folego = FOLEGO; this.chao = true; this.bicos = this.mapa.bicos.filter((e) => !e.viva).length; }
  poe(ponto, dy = 0.05) { this.pos.copy(ponto.pos); this.pos.y = this.mapa.chao(ponto.pos.x, ponto.pos.z, ponto.pos.y ? ponto.pos.y + 1.2 : undefined) + dy; this.vel.set(0, 0, 0); this.sobe = this.pousa = null; this.giro = ponto.giro ?? Math.PI; }
  async carrega() {
    const g = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}modelos/pato.glb`); const m = g.scene; m.scale.setScalar(ESC); m.rotation.y = 0; this.corpo.add(m);
    m.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; if (o.name.startsWith('PernasAtaque')) this.pernasAtaque = o; else if (o.name.startsWith('Pernas')) this.pernas = o; else this.malha = o; const k = o.material; for (const t of [k.map, k.normalMap, k.roughnessMap]) if (t) t.anisotropy = 4; } });
    this.pernas.material = this.pernasAtaque.material = this.malha.material; this.pernasAtaque.visible = false; this.bico = m.getObjectByName('bico') ?? m.getObjectByName('cabeca'); // a perna esticada so aparece no meio do QUACK
    for (const o of [this.pernas, this.pernasAtaque]) o.layers.enable(CAMADA.SOMBRA); await prontoLeve; const f = this.malha, L = new THREE.SkinnedMesh(reduz(f.geometry, 12000, { erro: 0.2 }), f.material); L.bind(f.skeleton, f.bindMatrix); L.frustumCulled = false; L.layers.set(CAMADA.SOMBRA); L.layers.enable(CAMADA.SO_REFLEXO); L.name = 'PatoLeve'; f.parent.add(L); f.layers.set(CAMADA.SEM_REFLEXO); this.leve = L; this.geos = [f.geometry, reduz(f.geometry, 42000)]; // a sombra e o reflexo usam a malha leve; de perto a tela usa a inteira
    this.mix = new THREE.AnimationMixer(m); this.ac = {}; for (const c of g.animations) { const a = (this.ac[c.name] = this.mix.clipAction(c)); if (['Pular', 'Pousar', 'Festa', 'Olhar', 'Levantar', 'Atacar'].includes(c.name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } } this.troca('Parado', 0);
  }
  troca(nome, t = 0.14, vel = 1) { const a = this.ac[nome]; if (!a) return; if (this.at !== a) { a.reset().setEffectiveWeight(1).play(); if (this.at) this.at.crossFadeTo(a, t, false); else a.play(); this.at = a; this.nome = nome; } a.timeScale = vel; }
  renasce() { this.preso = null; this.zonzo = this.tAtq = this.recarga = 0; this.molhado = false; this.folego = FOLEGO; this.poe(this.inicio, 0.6); this.pulos = 0; this.levanta(); }
  // rede em cima do pato: ele so se solta apertando pular varias vezes; se o tempo acabar, foi capturado
  prende(tempo = 2.7, golpes = 7) { if (this.preso || this.tLev > 0.75) return false; this.preso = { t: tempo, total: tempo, golpes, falta: golpes }; this.plana = false; this.pulos = 2; this.vel.x *= 0.2; this.vel.z *= 0.2; this.vel.y = Math.min(this.vel.y, 0); this.estica = -0.26; return true; }
  poeira(n, o = {}) { const g = this.mapa.grama?.(this.pos); this.part.solta(g ? 'folha' : 'po', this.pos, g ? Math.ceil(n * 0.8) : n, g ? { espalha: (o.espalha ?? 1) * 0.9, sobe: 1.5 } : o); } // na relva voam folhinhas; no resto, poeira
  salta(vy) { this.vel.y = vy; this.pulos = 1; this.chao = false; this.mola = true; this.folego = FOLEGO; this.tPulo = 0.3; this.jang = null; this.molhado = false; this.estica = 0.26; this.troca('Pular', 0.05, 1.1); } // cama elastica e pisao: sobe inteiro mesmo sem segurar o botao, e ainda sobra o segundo pulo
  empurra(x, y, z, tempo = 0.42) { this.vel.set(x, y, z); this.zonzo = tempo; this.chao = false; this.pulos = Math.max(this.pulos, 1); this.tPulo = 0.2; this.jang = null; }
  // tombo: fica no chao e se levanta (animacao Zombie Stand Up); depois de um segundo e meio, andar ou pular interrompe
  levanta(corte = 0) { const a = this.ac?.Levantar; if (!a) return; this.troca('Levantar', corte, 1.35); this.tLev = a.getClip().duration / 1.35; }
  passo(dt, e, camYaw, t) {
    const v = this.vel, p = this.pos; this.mapa.solidos?.prepara(p); this.tLev = Math.max(0, (this.tLev ?? 0) - dt); this.zonzo = Math.max(0, this.zonzo - dt); const pr = this.preso; if (pr) { pr.t -= dt; if (e.pulou || e.atacou) { pr.falta--; this.estica = 0.16; this.aoLutar?.(pr); } if (pr.falta <= 0) { this.preso = null; this.salta(7); this.aoSoltar?.(); } else if (pr.t <= 0) { this.preso = null; this.aoCapturar?.(); } } const preso = this.tLev > 0.75 || !!this.preso || this.zonzo > 0; if (this.tLev > 0 && this.tLev <= 0.75 && (e.x || e.z || e.pulou)) this.tLev = 0; let mx = preso ? 0 : e.x, mz = preso ? 0 : e.z; const ml = Math.min(1, Math.hypot(mx, mz)); let dx = 0, dz = 0;
    if (ml > 0.08) { const s = Math.sin(camYaw), c = Math.cos(camYaw); dx = (mx * c + mz * s) / Math.max(ml, 1e-3); dz = (-mx * s + mz * c) / Math.max(ml, 1e-3); this.parado = 0; } else this.parado += dt;
    if (this.escala(dt, e, dx, dz, ml, preso, camYaw)) { this.recarga = Math.max(0, this.recarga - dt); this.tPulo = 0; return this.fecha(dt, 0, ml, v); }
    const fundo = this.mapa.fundo(p.x, p.z), agua = fundo < -0.55, LINHA = -0.62; const naAgua = agua && p.y < LINHA + 0.1; if (naAgua && !this.nada && v.y < -2) this.aoMergulhar?.(p.x, p.z, THREE.MathUtils.clamp(-v.y / 11, 0.45, 1.5)); this.nada = naAgua;
    // so para tras, sem correr: anda de costas olhando para frente. Com Shift ele vira e corre para a camera
    if (this.chao) this.costas = !this.nada && !e.corre && ml > 0.08 && mz > 0.35 * ml; else if (this.nada || ml < 0.08) this.costas = false;
    if (this.nada && this.mapa.corrente) { this.mapa.corrente(p.x, p.z, this.corr); p.x += this.corr.x * dt; p.z += this.corr.z * dt; } // o rio leva
    const max = (this.nada ? 3.3 : this.plana ? 5.6 : e.corre ? 8.4 : this.costas ? 3.5 : 5.6) * ml, ac = this.zonzo > 0 ? 0.6 : this.chao ? (ml > 0.08 ? 13 : 15) : this.nada ? 5 : this.plana ? 2.6 : 5.5; v.x = aprox(v.x, dx * max, ac, dt); v.z = aprox(v.z, dz * max, ac, dt);
    if (ml > 0.08) { let d = Math.atan2(dx, dz) + (this.costas ? Math.PI : 0) - this.giro; d = Math.atan2(Math.sin(d), Math.cos(d)); this.giro += d * (1 - Math.exp(-(this.chao ? 14 : 7) * dt)); this.incl = aprox(this.incl, THREE.MathUtils.clamp(-d * 0.55, -0.32, 0.32) * Math.min(1, ml), 9, dt); } else this.incl = aprox(this.incl, 0, 9, dt);
    if (this.pousa && this.centro) { v.x = this.centro[0]; v.z = this.centro[1]; }
    // pulo, pulo duplo e planar
    this.buf = e.pulou && !preso ? 0.14 : Math.max(0, this.buf - dt); this.coiote = this.chao || this.nada ? 0.13 : Math.max(0, this.coiote - dt);
    if (this.buf > 0 && this.coiote > 0) { v.y = this.nada ? 7.5 : 9.7; if (this.nada) { this.molhado = true; p.y = LINHA + 0.15; this.aoMergulhar?.(p.x, p.z, 0.42); } else this.poeira(7, { espalha: 1.3 }); this.buf = this.coiote = 0; this.chao = this.nada = false; this.pulos = 1; this.estica = 0.2; this.troca('Pular', 0.05, 1.25); this.tPulo = 0.32; this.jang = null; }
    else if (this.buf > 0 && this.pulos < 2 && !this.chao && !this.nada && !this.molhado) { v.y = 8.6; this.pulos = 2; this.buf = 0; this.estica = 0.16; this.part.solta('pena', { x: p.x, y: p.y + 0.9, z: p.z }, 6, { espalha: 1.7, sobe: 1.5 }); this.tPulo = 0; this.bate = 0.35; }
    // QUACK: pulinho, bracos e pernas esticados para tras, bico aberto e o grito sai na hora em que o corpo estica
    this.recarga = Math.max(0, this.recarga - dt); if (e.atacou && !preso && this.recarga <= 0) { this.tAtq = GRITO; this.recarga = RECARGA; this.soltou = false; this.ac.Atacar?.stop(); this.at = this.at === this.ac.Atacar ? null : this.at; this.troca('Atacar', 0.06, 1); this.parado = 0; if (this.chao) { v.y = 5.4; this.chao = false; this.pulos = 1; this.coiote = 0; this.jang = null; this.poeira(6, { espalha: 1.2 }); } else if (!this.nada && !this.boiou) { v.y = Math.max(v.y, 3.4); this.boiou = true; } } if (this.chao || this.nada) this.boiou = false;
    if (this.tAtq > 0) { this.tAtq = Math.max(0, this.tAtq - dt); const k = GRITO - this.tAtq; if (!this.soltou && k > 0.26) { this.soltou = true; const d = this._s.d.set(Math.sin(this.giro), 0, Math.cos(this.giro)), b = this.bico.getWorldPosition(this._s.c).addScaledVector(d, 0.35); this.aoGritar?.(b, d); v.x -= d.x * 2.2; v.z -= d.z * 2.2; } } const esticada = this.tAtq > 0 && GRITO - this.tAtq > 0.15 && this.tAtq > 0.2; this.pernas.visible = !esticada; this.pernasAtaque.visible = esticada;
    this.tPulo = Math.max(0, (this.tPulo ?? 0) - dt); this.bate = Math.max(0, (this.bate ?? 0) - dt); this.plana = !this.chao && !this.nada && !preso && !this.molhado && e.pulo && v.y < 0.6 && this.pulos >= 1 && this.tPulo <= 0 && this.folego > 0 && this.tAtq <= 0.25;
    if (this.plana) { this.folego -= dt; if (this.folego < 0.45 && Math.random() < dt * 14) this.part.solta('pena', { x: p.x, y: p.y + 0.9, z: p.z }, 1, { espalha: 1.6, sobe: 1 }); } else if (this.chao) { this.folego = Math.min(FOLEGO, this.folego + dt * 6); this.molhado = false; }
    if (this.nada) { const alvo = LINHA + 0.03 * Math.sin(t * 2.2); v.y = aprox(v.y, (alvo - p.y) * 7, 9, dt); this.pulos = 0; this.folego = FOLEGO; }
    else { if (this.chao || v.y < 0) this.mola = false; v.y -= G * (v.y > 0 && !e.pulo && this.pulos < 2 && !this.mola ? 1.75 : 1) * dt; if (this.plana) v.y = Math.max(v.y, -1.9); v.y = Math.max(v.y, -24); }
    if (this.jang && this.chao) { if (this.jang.leva) this.jang.leva(p); else { p.x += this.jang.vel.x; p.z += this.jang.vel.z; p.y += this.jang.vel.y; } }
    const antes = this.chao, vyAntes = v.y, passos = Math.ceil((v.length() * dt) / 0.18) || 1; this.chao = false; const jAnt = this.jang; this.jang = null; for (let i = 0; i < passos; i++) { p.addScaledVector(v, dt / passos); this.colide(dt / passos); }
    for (const j of this.mapa.jangadas) { const q = j.m.position; if (j.solto) { j.peso = 0; continue; } const ax = Math.abs(p.x - q.x), az = Math.abs(p.z - q.z), top = q.y + j.meio.y; if ((j.redonda ? Math.hypot(ax, az) < j.redonda : ax < j.meio.x + 0.12 && az < j.meio.z + 0.12) && p.y < top + 0.08 && p.y > top - 0.55 && v.y <= 0.5) { p.y = top; v.y = 0; this.chao = true; this.jang = j; this.nada = this.molhado = false; } j.peso = aprox(j.peso ?? 0, this.jang === j ? 1 : 0, 6, dt); }
    { const s = this.mapa.solidos?.pisa(this); if (s) { v.y = 0; this.chao = true; this.nada = this.molhado = false; this.jang = s; s.marca(p); } if (this.jang?.toca && this.jang !== jAnt) this.jang.toca(v, Math.min(1, -vyAntes / 10)); }
    if (antes && !this.chao && !this.nada && v.y <= 0.1 && !jAnt) { const h = this.raio(p.x, p.y + 0.3, p.z, 0.75); if (h !== null) { p.y = h; v.y = 0; this.chao = true; } }
    // encaixado entre duas coisas, sem cair e sem chao: vale como chao, para nunca ficar preso no ar
    this.tPar = !this.chao && !this.nada && v.y <= 0.1 && Math.abs(p.y - (this.yAnt ?? 1e9)) < 0.004 ? (this.tPar ?? 0) + dt : 0; this.yAnt = p.y; if (this.tPar > 0.2) { this.chao = true; v.y = 0; }
    if (this.chao && !antes) { const f = Math.min(1, -vyAntes / 15); if (vyAntes < -19) { this.estica = -0.3; this.poeira(22, { espalha: 2.4 }); v.x = v.z = 0; this.levanta(0.08); } else if (f > 0.25) { this.estica = -0.30 * f; this.poeira(Math.round(5 + 9 * f), { espalha: 1.7 }); if (ml < 0.1) { this.troca('Pousar', 0.06, 1.5); this.tPouso = this.ac.Pousar.getClip().duration / 1.5; } } } if (this.chao) this.pulos = 0; if (p.y < -9) this.renasce();
    // rastro: poeira na corrida, aneis no nado
    const vh = Math.hypot(v.x, v.z); this.tPasso -= dt * vh; if (this.tPasso < 0) { if (this.chao && vh > 4 && !this.jang) { this.tPasso = 1.15; if (p.y > 0.15) this.poeira(2, { espalha: 0.6, tam: 0.7 }); } else if (this.nada) { this.tPasso = 0.95; this.lago.anel(p.x - Math.sin(this.giro) * 0.2, p.z - Math.cos(this.giro) * 0.2, t, 0.55); } else this.tPasso = 0.4; } if (this.chao && p.y < 0.02 && p.y > -0.56 && vh > 1 && Math.random() < dt * 9 && fundo < 0) { this.lago.anel(p.x, p.z, t, 0.4); this.part.solta('gota', { x: p.x, y: 0, z: p.z }, 3, { sobe: 2 }); } if (this.nada && vh < 0.6 && Math.random() < dt * 0.9) this.lago.anel(p.x, p.z, t, 0.4);
    this.fecha(dt, vh, ml, v);
  }
  // o que todo quadro termina fazendo: recolher bicos, animar e por o corpo no lugar
  fecha(dt, vh, ml, v) {
    const p = this.pos;
    for (const s of this.mapa.bicos) if (s.viva && s.p.distanceToSquared(this._s.a.set(p.x, p.y + 0.8, p.z)) < 1.5) { s.viva = false; this.bicos++; this.part.solta('brilho', s.p, 16, { espalha: 2, sobe: 2.2 }); this.aoPegar?.(this.bicos); }
    this.anima(dt, vh, ml); this.grupo.position.copy(p); this.grupo.rotation.y = this.giro; this.corpo.rotation.z = this.incl * Math.min(1, vh / 5); this.vEst += (-this.estica * 260 - this.vEst * 17) * dt; this.estica += this.vEst * dt; const k = THREE.MathUtils.clamp(this.estica, -0.3, 0.3); this.corpo.scale.set(1 - k * 0.5, 1 + k, 1 - k * 0.5); this.mix.update(dt);
  }
  // subir no que e alto e fino (coqueiro, poste, cacto): pulou contra ele, agarrou. Para frente sobe, para tras desce, pular solta
  escala(dt, e, dx, dz, ml, preso, camYaw) {
    const p = this.pos, v = this.vel, L = this.mapa.escaladas; this.tSolta = Math.max(0, (this.tSolta ?? 0) - dt); if (!L) return false; let k = this.sobe; if (this.pousa) { const q = this.pousa; q.t -= dt; if (q.t <= 0 || this.chao || preso) { this.pousa = null; if (this.chao) v.x = v.z = 0; } else { const c = q.k.em(q.k.y1); this.centro = [(c.x - p.x) * 7, (c.z - p.z) * 7]; } }
    if (!k) { if (this.chao || this.nada || preso || this.tAtq > 0 || this.tSolta > 0 || ml < 0.3) return false; for (const q of L) { if (p.y < q.y0 - 0.3 || p.y > q.y1 - 0.5) continue; const c = q.em(p.y + 0.6), x = c.x - p.x, z = c.z - p.z, l = Math.hypot(x, z); if (l > q.r + RAIO + 0.2 || (x * dx + z * dz) / (l || 1) < 0.4 * ml) continue; k = this.sobe = q; this.aoAgarrar?.(); break; } if (!k) return false; }
    if (preso) { this.sobe = null; return false; } const c = k.em(p.y + 0.6); let x = p.x - c.x, z = p.z - c.z, l = Math.hypot(x, z) || 1; x /= l; z /= l; const lado = -e.x * Math.sign(z * Math.cos(camYaw) + x * Math.sin(camYaw) || 1), vy = -e.z * 3.3; // frente sobe, tras desce, lados dao a volta
    if (e.pulou) { e.pulou = false; this.sobe = null; this.tSolta = 0.4; v.set(x * 6, 9, z * 6); this.giro = Math.atan2(x, z); this.pulos = 1; this.folego = FOLEGO; this.tPulo = 0.3; this.molhado = false; this.troca('Pular', 0.05, 1.2); this.estica = 0.2; return false; }
    if (p.y + vy * dt > k.y1 - 0.95 && vy > 0) { this.sobe = null; this.tSolta = 0.8; this.pousa = { k, t: 0.75 }; v.set(0, 7.9, 0); this.pulos = 1; this.folego = FOLEGO; this.tPulo = 0.3; this.mola = true; this.troca('Pular', 0.08, 1.2); return false; } // chegou no alto: um impulso poe o pato em cima
    const a = Math.atan2(z, x) + (lado * 2.1 * dt) / (k.r + 0.4), y = p.y + vy * dt, n = k.em(y + 0.6), R = k.r + 0.31; p.set(n.x + Math.cos(a) * R, y, n.z + Math.sin(a) * R); v.set(0, vy, 0); this.giro = Math.atan2(-Math.cos(a), -Math.sin(a)); this.incl = 0; this.chao = this.nada = this.plana = false; this.pulos = 0; this.folego = FOLEGO; this.jang = null; this.costas = false;
    const h = this.raio(p.x, p.y + 0.5, p.z, 0.52); if (h !== null && vy < 0) { this.sobe = null; this.chao = true; p.y = h; } return true;
  }
  anima(dt, vh, ml) {
    if (this.sobe) return this.troca('Boiar', 0.16, Math.min(2.2, Math.abs(this.vel.y) * 0.65));
    this.tPouso = Math.max(0, (this.tPouso ?? 0) - dt); if (this.tLev > 0) return; if (this.tAtq > 0.06) return this.troca('Atacar', 0.06, 1); if (this.tFesta > 0 && this.chao && ml < 0.1) { this.tFesta -= dt; return this.troca('Festa', 0.15); }
    if (this.preso) return this.troca(this.nada ? 'Boiar' : 'Cair', 0.12, 1.7);
    if (this.nada) return vh > 0.7 ? this.troca('Nadar', 0.3, 0.7 + vh * 0.32) : this.troca('Boiar', 0.35, 1);
    if (!this.chao) { if (this.plana || this.bate > 0) return this.troca('Planar', 0.1, this.bate > 0 ? 1.5 : 0.95); if (this.tPulo > 0 || (this.vel.y > 1 && this.nome === 'Pular')) return; return this.troca('Cair', 0.22); }
    if (vh > 0.5) { const n = this.costas ? 'Costas' : vh > 6.6 ? 'Disparar' : vh > 2.6 ? 'Correr' : 'Andar', [ref, a, b] = RITMO[n]; return this.troca(n, 0.16, THREE.MathUtils.clamp(vh / ref, a, b)); }
    if (this.tPouso > 0 && ml < 0.1) return; if (this.nome === 'Olhar' && this.at.isRunning()) return; if (this.parado > 6) { this.parado = 0; this.ac.Olhar.stop(); return this.troca('Olhar', 0.3); } this.troca('Parado', 0.22);
  }
  colide(dt) {
    const { seg, box, a, b, d } = this._s, p = this.pos, R = RAIO; seg.start.set(p.x, p.y + R, p.z); seg.end.set(p.x, p.y + ALT - R, p.z); box.makeEmpty(); box.expandByPoint(seg.start); box.expandByPoint(seg.end); box.expandByScalar(R); let ch = 0;
    this.mapa.bvh.shapecast({ intersectsBounds: (bx) => bx.intersectsBox(box), intersectsTriangle: (tri) => { const di = tri.closestPointToSegment(seg, a, b); if (di < R) { d.copy(b).sub(a); if (di < 1e-6) return; d.divideScalar(di); const q = R - di; if (d.y > 0.62 && Math.abs(tri.getNormal(this._s.n).y) > 0.5) { ch = 1; seg.start.y += q / d.y; seg.end.y += q / d.y; } else { seg.start.addScaledVector(d, q); seg.end.addScaledVector(d, q); } } } });
    let peca = null; for (const s of this.mapa.solidos?.perto ?? []) if (s.bate(seg, R)) { ch = 1; peca = s; } else if (s.toca && s.bateu) s.toca(this.vel, 0.4);
    d.set(seg.start.x - p.x, seg.start.y - R - p.y, seg.start.z - p.z); const l = d.length(); if (l < 1e-6) return; p.add(d); if (ch && this.vel.y <= 0.5 && this.apoio()) { this.chao = true; this.vel.y = 0; if (peca) { this.jang = peca; peca.marca(p); } } else { d.divideScalar(l); const k = this.vel.dot(d); if (k < 0) this.vel.addScaledVector(d, -k); }
  }
  // raspar numa saliencia da parede nao vale como chao (era isso que devolvia o pulo no meio do ar): tem de haver pedra debaixo do pato
  apoio() { const p = this.pos; for (const [x, z] of [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]]) { const h = this.raio(p.x + x, p.y + 0.35, p.z + z, 0.8); if (h !== null && this._ny > 0.5) return true; } return false; }
  raio(x, y, z, max) { const r = (this._r ??= new THREE.Ray(V(), new THREE.Vector3(0, -1, 0))); r.origin.set(x, y, z); const h = this.mapa.bvh.raycastFirst(r, THREE.DoubleSide); this._ny = h ? Math.abs(h.face.normal.y) : 0; let q = h ? h.distance : Infinity; for (const s of this.mapa.solidos?.perto ?? []) { const e = s.abaixo(x, y, z); if (e !== null && e < q) { q = e; this._ny = s.ny; } } return q < max ? y - q : null; }
}
