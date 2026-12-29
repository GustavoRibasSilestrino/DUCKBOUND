// O pato xerife: capsula contra a BVH, corrida, pulo duplo, planar batendo asas e nado.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CAMADA } from '../render/pipeline.js';

const ESC = 1.72, RAIO = 0.36, ALT = 1.5, G = 23, V = () => new THREE.Vector3();
// [velocidade em m/s que toca a animacao em 1x, ritmo minimo, ritmo maximo]: as pernas do pato sao curtas, entao a passada acelera
const RITMO = { Andar: [1.3, 0.7, 1.8], Correr: [3.6, 0.8, 1.6], Disparar: [4.8, 1, 1.8], Costas: [2.1, 0.7, 1.7] };
const aprox = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export class Jogador {
  constructor() { this.pos = V(); this.vel = V(); this.giro = Math.PI; this.chao = true; this.coiote = 0; this.pulos = 0; this.buf = 0; this.nada = false; this.plana = false; this.grupo = new THREE.Group(); this.corpo = new THREE.Group(); this.grupo.add(this.corpo); this.estica = 0; this.vEst = 0; this.incl = 0; this.parado = 0; this.tPasso = 0; this.estrelas = 0; this._s = { seg: new THREE.Line3(), box: new THREE.Box3(), a: V(), b: V(), d: V() }; }
  // muda de lugar: outro mapa, outra agua, outras particulas
  entra(lugar, ponto) { this.mapa = lugar.mapa; this.lago = lugar.lago; this.part = lugar.part; this.inicio = lugar.inicio; lugar.cena.add(this.grupo); this.poe(ponto); this.jang = null; this.nada = this.plana = false; this.chao = true; this.estrelas = this.mapa.estrelas.filter((e) => !e.viva).length; }
  poe(ponto, dy = 0.05) { this.pos.copy(ponto.pos); this.pos.y = this.mapa.chao(ponto.pos.x, ponto.pos.z) + dy; this.vel.set(0, 0, 0); this.giro = ponto.giro ?? Math.PI; }
  async carrega() {
    const g = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}modelos/pato.glb`); const m = g.scene; m.scale.setScalar(ESC); m.rotation.y = 0; this.corpo.add(m);
    m.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.layers.enable(CAMADA.SOMBRA); this.malha = o; const k = o.material; for (const t of [k.map, k.normalMap, k.roughnessMap]) if (t) t.anisotropy = 4; } });
    this.mix = new THREE.AnimationMixer(m); this.ac = {}; for (const c of g.animations) { const a = (this.ac[c.name] = this.mix.clipAction(c)); if (['Pular', 'Pousar', 'Festa', 'Olhar', 'Levantar'].includes(c.name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } } this.troca('Parado', 0);
  }
  troca(nome, t = 0.14, vel = 1) { const a = this.ac[nome]; if (!a) return; if (this.at !== a) { a.reset().setEffectiveWeight(1).play(); if (this.at) this.at.crossFadeTo(a, t, false); else a.play(); this.at = a; this.nome = nome; } a.timeScale = vel; }
  renasce() { this.poe(this.inicio, 0.6); this.levanta(); }
  // tombo: fica no chao e se levanta (animacao Zombie Stand Up); depois de um segundo e meio, andar ou pular interrompe
  levanta(corte = 0) { const a = this.ac?.Levantar; if (!a) return; this.troca('Levantar', corte, 1.35); this.tLev = a.getClip().duration / 1.35; }
  passo(dt, e, camYaw, t) {
    const v = this.vel, p = this.pos; this.tLev = Math.max(0, (this.tLev ?? 0) - dt); const preso = this.tLev > 0.75; if (this.tLev > 0 && !preso && (e.x || e.z || e.pulou)) this.tLev = 0; let mx = preso ? 0 : e.x, mz = preso ? 0 : e.z; const ml = Math.min(1, Math.hypot(mx, mz)); let dx = 0, dz = 0;
    if (ml > 0.08) { const s = Math.sin(camYaw), c = Math.cos(camYaw); dx = (mx * c + mz * s) / Math.max(ml, 1e-3); dz = (-mx * s + mz * c) / Math.max(ml, 1e-3); this.parado = 0; } else this.parado += dt;
    const fundo = this.mapa.fundo(p.x, p.z), agua = fundo < -0.55, LINHA = -0.62; const naAgua = agua && p.y < LINHA + 0.1; if (naAgua && !this.nada && v.y < -2) { this.part.solta('gota', { x: p.x, y: 0, z: p.z }, 26, { sobe: 4.5, espalha: 1.5 }); this.lago.anel(p.x, p.z, t, 1.4); } this.nada = naAgua;
    // so para tras, sem correr: anda de costas olhando para frente. Com Shift ele vira e corre para a camera
    if (this.chao) this.costas = !this.nada && !e.corre && ml > 0.08 && mz > 0.35 * ml; else if (this.nada || ml < 0.08) this.costas = false;
    const max = (this.nada ? 3.3 : e.corre ? 8.4 : this.costas ? 3.5 : 5.6) * ml, ac = this.chao ? (ml > 0.08 ? 13 : 15) : this.nada ? 5 : 5.5; v.x = aprox(v.x, dx * max, ac, dt); v.z = aprox(v.z, dz * max, ac, dt);
    if (ml > 0.08) { let d = Math.atan2(dx, dz) + (this.costas ? Math.PI : 0) - this.giro; d = Math.atan2(Math.sin(d), Math.cos(d)); this.giro += d * (1 - Math.exp(-(this.chao ? 14 : 7) * dt)); this.incl = aprox(this.incl, THREE.MathUtils.clamp(-d * 0.55, -0.32, 0.32) * Math.min(1, ml), 9, dt); } else this.incl = aprox(this.incl, 0, 9, dt);
    // pulo, pulo duplo e planar
    this.buf = e.pulou && !preso ? 0.14 : Math.max(0, this.buf - dt); this.coiote = this.chao || this.nada ? 0.13 : Math.max(0, this.coiote - dt);
    if (this.buf > 0 && this.coiote > 0) { v.y = this.nada ? 8.2 : 9.7; if (this.nada) { p.y = LINHA + 0.15; this.part.solta('gota', { x: p.x, y: 0, z: p.z }, 18, { sobe: 4 }); this.lago.anel(p.x, p.z, t, 1); } else this.part.solta('po', p, 7, { espalha: 1.3 }); this.buf = this.coiote = 0; this.chao = this.nada = false; this.pulos = 1; this.estica = 0.2; this.troca('Pular', 0.05, 1.25); this.tPulo = 0.32; this.jang = null; }
    else if (this.buf > 0 && this.pulos < 2 && !this.chao && !this.nada) { v.y = 8.6; this.pulos = 2; this.buf = 0; this.estica = 0.16; this.part.solta('pena', { x: p.x, y: p.y + 0.9, z: p.z }, 6, { espalha: 1.7, sobe: 1.5 }); this.tPulo = 0; this.bate = 0.35; }
    this.tPulo = Math.max(0, (this.tPulo ?? 0) - dt); this.bate = Math.max(0, (this.bate ?? 0) - dt); this.plana = !this.chao && !this.nada && e.pulo && v.y < 0.6 && this.pulos >= 1 && this.tPulo <= 0;
    if (this.nada) { const alvo = LINHA + 0.03 * Math.sin(t * 2.2); v.y = aprox(v.y, (alvo - p.y) * 7, 9, dt); this.pulos = 0; }
    else { v.y -= G * (v.y > 0 && !e.pulo && this.pulos < 2 ? 1.75 : 1) * dt; if (this.plana) v.y = Math.max(v.y, -2.1); v.y = Math.max(v.y, -24); }
    if (this.jang && this.chao) { p.x += this.jang.vel.x; p.z += this.jang.vel.z; p.y += this.jang.vel.y; }
    const antes = this.chao, vyAntes = v.y, passos = Math.ceil((v.length() * dt) / 0.18) || 1; this.chao = false; const jAnt = this.jang; this.jang = null; for (let i = 0; i < passos; i++) { p.addScaledVector(v, dt / passos); this.colide(dt / passos); }
    for (const j of this.mapa.jangadas) { const q = j.m.position; const ax = Math.abs(p.x - q.x), az = Math.abs(p.z - q.z), top = q.y + j.meio.y; if (ax < j.meio.x + 0.12 && az < j.meio.z + 0.12 && p.y < top + 0.08 && p.y > top - 0.55 && v.y <= 0.5) { p.y = top; v.y = 0; this.chao = true; this.jang = j; this.nada = false; } j.peso = aprox(j.peso ?? 0, this.jang === j ? 1 : 0, 6, dt); }
    if (antes && !this.chao && !this.nada && v.y <= 0.1 && !jAnt) { const h = this.raio(p.x, p.y + 0.3, p.z, 0.75); if (h !== null) { p.y = h; v.y = 0; this.chao = true; } }
    if (this.chao && !antes) { const f = Math.min(1, -vyAntes / 15); if (vyAntes < -19) { this.estica = -0.3; this.part.solta('po', p, 22, { espalha: 2.4 }); v.x = v.z = 0; this.levanta(0.08); } else if (f > 0.25) { this.estica = -0.30 * f; this.part.solta('po', p, Math.round(5 + 9 * f), { espalha: 1.7 }); if (ml < 0.1) { this.troca('Pousar', 0.06, 1.5); this.tPouso = this.ac.Pousar.getClip().duration / 1.5; } } } if (this.chao) this.pulos = 0; if (p.y < -9) this.renasce();
    // rastro: poeira na corrida, aneis no nado
    const vh = Math.hypot(v.x, v.z); this.tPasso -= dt * vh; if (this.tPasso < 0) { if (this.chao && vh > 4 && !this.jang) { this.tPasso = 1.15; if (p.y > 0.15) this.part.solta('po', p, 2, { espalha: 0.6, tam: 0.7 }); } else if (this.nada) { this.tPasso = 0.95; this.lago.anel(p.x - Math.sin(this.giro) * 0.2, p.z - Math.cos(this.giro) * 0.2, t, 0.55); } else this.tPasso = 0.4; } if (this.chao && p.y < 0.02 && p.y > -0.56 && vh > 1 && Math.random() < dt * 9 && fundo < 0) { this.lago.anel(p.x, p.z, t, 0.4); this.part.solta('gota', { x: p.x, y: 0, z: p.z }, 3, { sobe: 2 }); } if (this.nada && vh < 0.6 && Math.random() < dt * 0.9) this.lago.anel(p.x, p.z, t, 0.4);
    for (const s of this.mapa.estrelas) if (s.viva && s.p.distanceToSquared(this._s.a.set(p.x, p.y + 0.8, p.z)) < 1.25) { s.viva = false; this.estrelas++; this.part.solta('brilho', s.p, 16, { espalha: 2, sobe: 2.2 }); this.aoPegar?.(this.estrelas); }
    this.anima(dt, vh, ml); this.grupo.position.copy(p); this.grupo.rotation.y = this.giro; this.corpo.rotation.z = this.incl * Math.min(1, vh / 5); this.vEst += (-this.estica * 260 - this.vEst * 17) * dt; this.estica += this.vEst * dt; const k = THREE.MathUtils.clamp(this.estica, -0.3, 0.3); this.corpo.scale.set(1 - k * 0.5, 1 + k, 1 - k * 0.5); this.mix.update(dt);
  }
  anima(dt, vh, ml) {
    this.tPouso = Math.max(0, (this.tPouso ?? 0) - dt); if (this.tLev > 0) return; if (this.tFesta > 0 && this.chao && ml < 0.1) { this.tFesta -= dt; return this.troca('Festa', 0.15); }
    if (this.nada) return vh > 0.7 ? this.troca('Nadar', 0.3, 0.7 + vh * 0.32) : this.troca('Boiar', 0.35, 1);
    if (!this.chao) { if (this.plana || this.bate > 0) return this.troca('Planar', 0.1, this.bate > 0 ? 1.5 : 0.95); if (this.tPulo > 0 || (this.vel.y > 1 && this.nome === 'Pular')) return; return this.troca('Cair', 0.22); }
    if (vh > 0.5) { const n = this.costas ? 'Costas' : vh > 6.6 ? 'Disparar' : vh > 2.6 ? 'Correr' : 'Andar', [ref, a, b] = RITMO[n]; return this.troca(n, 0.16, THREE.MathUtils.clamp(vh / ref, a, b)); }
    if (this.tPouso > 0 && ml < 0.1) return; if (this.nome === 'Olhar' && this.at.isRunning()) return; if (this.parado > 6) { this.parado = 0; this.ac.Olhar.stop(); return this.troca('Olhar', 0.3); } this.troca('Parado', 0.22);
  }
  colide(dt) {
    const { seg, box, a, b, d } = this._s, p = this.pos, R = RAIO; seg.start.set(p.x, p.y + R, p.z); seg.end.set(p.x, p.y + ALT - R, p.z); box.makeEmpty(); box.expandByPoint(seg.start); box.expandByPoint(seg.end); box.expandByScalar(R); let ch = 0;
    this.mapa.bvh.shapecast({ intersectsBounds: (bx) => bx.intersectsBox(box), intersectsTriangle: (tri) => { const di = tri.closestPointToSegment(seg, a, b); if (di < R) { d.copy(b).sub(a); if (di < 1e-6) return; d.divideScalar(di); const q = R - di; if (d.y > 0.62) { ch = 1; seg.start.y += q / d.y; seg.end.y += q / d.y; } else { seg.start.addScaledVector(d, q); seg.end.addScaledVector(d, q); } } } });
    d.set(seg.start.x - p.x, seg.start.y - R - p.y, seg.start.z - p.z); const l = d.length(); if (l < 1e-6) return; p.add(d); if (ch && this.vel.y <= 0.5) { this.chao = true; this.vel.y = 0; } else { d.divideScalar(l); const k = this.vel.dot(d); if (k < 0) this.vel.addScaledVector(d, -k); }
  }
  raio(x, y, z, max) { const r = (this._r ??= new THREE.Ray(V(), new THREE.Vector3(0, -1, 0))); r.origin.set(x, y, z); const h = this.mapa.bvh.raycastFirst(r, THREE.DoubleSide); return h && h.distance < max ? y - h.distance : null; }
}
