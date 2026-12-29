// Armadilhas da caverna: redes enroladas que despencam, rolos de esteira, sacos que balancam no caminho e o cacador, que mira onde o
// pato vai estar. Tudo avisa antes (tremor, som de sombra no chao). O QUACK desvia rede, joga saco longe e deixa o cacador tonto.
import * as THREE from 'three';
import { acende } from '../render/pendentes.js';
import { CAMADA } from '../render/pipeline.js';
import { ESTACAS, corrente } from '../mundo/fase.js';

const V = (...a) => new THREE.Vector3(...a), { smoothstep, clamp, lerp } = THREE.MathUtils, Y = V(0, 1, 0);
// x, z, altura do piso onde a rede cai, raio que dispara
const REDES = [[-6.4, -3.6, 1.8, 2.0], [0.2, -7.2, 2.1, 1.5], [4.9, -12.6, 2.5, 1.7], [-1.6, -27.2, 2.3, 1.6], [-2.6, -44.0, 3.2, 2.1], [36.5, -56.0, 0.4, 2.4]];
// x, altura do saco, z, direcao do balanco (x, z), amplitude, ritmo, fase
const SACOS = [[-3.0, 2.9, -5.5, 0.6, 0.8, 1.9, 1.75, 0], [2.7, 3.6, -9.9, 0.75, 0.66, 2.0, 1.95, 1.2], [1.9, 4.0, -15.3, 0.6, -0.8, 1.9, 2.1, 2.1], [-5.0, 3.8, -31.0, 0.8, -0.6, 2.2, 1.85, 0.4], [-6.6, 4.2, -40.6, 0.75, 0.66, 1.9, 2.05, 3.0], [27.0, 2.0, -45.2, 0.6, 0.8, 1.7, 1.9, 0.9]];
// x, z, altura onde bate, periodo, fase
const ROLOS = [[-2.9, -2.1, 0, 3.3, 0], [2.4, -20.4, 0, 2.9, 1.1], [1.3, -25.2, 0, 2.7, 2.0], [-8.1, -33.6, 2.4, 3.4, 0.6], [1.2, -43.0, 0, 2.8, 1.7]];
const POSTOS = [{ p: V(6.2, 3.4, -31.6), min: -45.5, max: -20.2, xMax: 17 }, { p: V(51.5, 2.1, -50.5), min: -70, max: -46, xMin: 30, xMax: 60 }];
const R_REDE = 1.55, TONTO = 8;

export class Armadilhas {
  constructor(cena, { U, tiro, fase, mapa, lago, part, cordas, rede, corda, cacador }) {
    Object.assign(this, { cena, U, tiro, fase, mapa, lago, part, cordas, rede }); this.movel = []; this.jogo = null; this.v = V(); this.w = V(); this.c = V(); const matC = acende(corda.mat.clone()); this.matC = matC;
    const objeto = (k, s) => { const m = new THREE.Mesh(corda.pecas[k].geo, matC); m.scale.setScalar(s); m.layers.enable(CAMADA.SOMBRA); m.name = 'armadilha'; cena.add(m); this.movel.push(m); return m; }, teto = (x, z, y) => tiro(V(x, y + 1.6, z), Y, 20)?.point.y ?? y + 6;
    this.abertas = Array.from({ length: 7 }, () => this.novaRede()); this.marcas = Array.from({ length: 9 }, () => this.novaMarca());
    this.tetos = REDES.map(([x, z, y, r]) => { const yt = teto(x, z, y), m = objeto(0, 4.4), c = { x, z, y, r, yt: Math.min(yt - 1.1, y + 6.2), alto: yt + 0.1, m, est: 'pronta', t: 0, fio: cordas.novo() }; return c; });
    this.sacos = SACOS.map(([x, y, z, dx, dz, am, w, f]) => { const yt = teto(x, z, y), m = objeto(4, 4.2), l = Math.hypot(dx, dz); return { x, y, z, dx: dx / l, dz: dz / l, am, w, f, L: yt - y, piv: V(x, yt + 0.1, z), m, sopro: 0, vs: 0, fio: cordas.novo(), p: V(), ant: V(), raio: 0.62, tb: 0 }; });
    this.rolos = ROLOS.map(([x, z, y, per, f]) => { const yt = teto(x, z, Math.max(y, 1.5)), m = objeto(1, 4.6); return { x, z, y, per, t: f, yt: Math.min(yt - 0.9, y + 7.5), alto: yt + 0.1, m, est: 'desce', fio: cordas.novo(), p: V(x, yt, z), v: 0, marca: null, raio: 0.95, tb: 0 }; });
    // cacador
    const g = cacador.scene, H = (this.h = { g, est: 'olha', t: 1.5, posto: 0, giro: 0, p: POSTOS[0].p.clone() }); g.scale.setScalar(4.7); g.traverse((o) => { if (o.isMesh) { o.material = acende(o.material.clone()); o.frustumCulled = false; o.layers.enable(CAMADA.SOMBRA); if (o.material.map) o.material.map.anisotropy = 4; } }); g.name = 'cacador'; cena.add(g); this.movel.push(g); this.mao = g.getObjectByName('maoD'); H.p.y = (tiro(V(H.p.x, H.p.y + 1.5, H.p.z), V(0, -1, 0), 6)?.point.y ?? H.p.y); g.position.copy(H.p);
    this.mix = new THREE.AnimationMixer(g); this.ac = {}; for (const c of cacador.animations) { const a = (this.ac[c.name] = this.mix.clipAction(c)); if (['Festa', 'Lancar'].includes(c.name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } } this.toca('Parado', 0); this.naMao = objeto(0, 2.1); this.naMao.visible = false;
  }
  toca(n, t = 0.18, v = 1) { const a = this.ac[n]; if (!a) return; if (this.at !== a || n === 'Lancar' || n === 'Festa') { a.reset().setEffectiveWeight(1).play(); if (this.at && this.at !== a) this.at.crossFadeTo(a, t, false); this.at = a; } a.timeScale = v; }
  // rede aberta: o shader levanta o meio (cupula ao cair, por cima do pato quando pega), treme e some em pontos
  novaRede() {
    const u = { uDomo: { value: 0 }, uFecha: { value: 0 }, uTreme: { value: 0 }, uSome: { value: 0 }, uTempo: this.U.uTempo }, mt = this.rede.mat.clone(); mt.side = THREE.DoubleSide; mt.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uDomo,uFecha,uTreme,uTempo;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float r=dot(position.xz,position.xz)*4.; transformed.y+=uDomo*(exp(-r*2.4)-.12*r); transformed.xz*=1.-uFecha*.42*smoothstep(.05,.9,r); transformed+=uTreme*.035*vec3(sin(uTempo*31.+position.z*22.),sin(uTempo*37.+position.x*19.),cos(uTempo*29.+position.x*17.)); }'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSome;').replace('#include <map_fragment>', '#include <map_fragment>\nif(uSome>0.&&fract(sin(dot(floor(gl_FragCoord.xy/2.),vec2(12.98,78.23)))*43758.5)<uSome) discard;'); }; mt.customProgramCacheKey = () => 'redeaberta';
    const m = new THREE.Mesh(this.rede.pecas[0].geo, acende(mt)); m.visible = false; m.frustumCulled = false; m.layers.enable(CAMADA.SOMBRA); m.name = 'rede'; this.cena.add(m); this.movel.push(m); return { m, u, est: 'livre', t: 0, p: V(), de: V(), ate: V(), v: V(), marca: null, giro: 0, esc: 3.3 };
  }
  // alvo no chao: circulo tracejado que fecha ate a hora do impacto
  novaMarca() {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { uK: { value: 0 }, uTempo: this.U.uTempo }, vertexShader: 'varying vec2 q; void main(){ q=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; uniform float uK,uTempo; void main(){ float r=length(q),a=atan(q.y,q.x)+uTempo*1.6; float an=abs(r-.90),tr=step(.28,fract(a*1.9099)); float al=0.; vec3 c=vec3(0.); if(r<.80){ al=.34+.26*uK; c=vec3(.004,.008,.008); if(fract((q.x+q.y)*5.)<.30) al+=.16; } if(an<.10&&tr>.5){ al=1.; c=vec3(.006,.006,.008); } if(an<.055&&tr>.5) c=mix(vec3(1.,.93,.72),vec3(1.,.16,.07),step(.5,uK)); float z=mix(.80,.10,uK); if(abs(r-z)<.030){ al=1.; c=vec3(1.,.36,.10); } if(al<.01) discard; gl_FragColor=vec4(c*.9,al); }' })); m.visible = false; m.layers.set(CAMADA.PARTICULAS); m.renderOrder = 11; m.name = 'marca'; this.cena.add(m); return { m, dono: null };
  }
  marca(dono, x, y, z, r) { const q = this.marcas.find((k) => !k.dono); if (!q) return null; q.dono = dono; q.m.visible = true; q.m.position.set(x, Math.max(y, 0) + 0.06, z); q.m.scale.setScalar(r); q.m.material.uniforms.uK.value = 0; return q; }
  apaga(q) { if (q) { q.dono = null; q.m.visible = false; } }
  abre(p, esc = 3.3) { const r = this.abertas.find((k) => k.est === 'livre') ?? this.abertas.find((k) => k.est === 'chao'); if (!r) return null; this.apaga(r.marca); r.marca = null; r.p.copy(p); r.m.visible = true; r.esc = esc; r.t = 0; r.giro = Math.random() * 6; r.u.uSome.value = r.u.uTreme.value = r.u.uFecha.value = 0; r.u.uDomo.value = 0.1; return r; }
  liga(jogo) { this.jogo = jogo; }
  piso(x, z, y) { const h = this.tiro(V(x, y, z), V(0, -1, 0), 14); let t = Math.max(0, h && Math.abs(h.face.normal.y) > 0.4 ? h.point.y : 0); for (const j of this.mapa.jangadas) { const q = j.m.position; if (!j.solto && Math.abs(q.x - x) < j.meio.x + 0.4 && Math.abs(q.z - z) < j.meio.z + 0.4 && q.y < y && q.y > t) t = q.y; } return t; }
  *alvos() { const h = this.h; if (h.est !== 'tonto') yield this.v.copy(h.p).setY(h.p.y + 1.2); for (const r of this.abertas) if (r.est === 'voa' || r.est === 'cai') yield r.p; for (const s of this.sacos) yield s.p; }
  // ---------- o QUACK ----------
  grito(q) { (this.gritos ??= []).push(q); }
  confere() {
    if (!this.gritos?.length) return; const D = this.jogo.desenho; this.gritos = this.gritos.filter((q) => q.vivo); for (const q of this.gritos) {
      const h = this.h; if (!q.feitos.has(h) && h.est !== 'tonto' && q.p.distanceTo(this.w.copy(h.p).setY(h.p.y + 1.1)) < q.r + 0.95) { q.feitos.add(h); this.tonteia(q.dir); }
      for (const r of this.abertas) if ((r.est === 'voa' || r.est === 'cai') && !q.feitos.has(r) && q.p.distanceTo(r.p) < q.r + 1.2) { q.feitos.add(r); this.apaga(r.marca); r.marca = null; D.estoura(r.p, 0.8); if (this.pertoDasEstacas(r.p, 15)) this.paraEstacas(r); else { r.est = 'sopro'; r.t = 0; r.v.copy(q.dir).multiplyScalar(13).setY(5); } this.jogo.treme(0.3); }
      for (const s of this.sacos) if (!q.feitos.has(s) && q.p.distanceTo(s.p) < q.r + 0.9) { q.feitos.add(s); s.vs = Math.sign(q.dir.x * s.dx + q.dir.z * s.dz || 1) * 9; s.calmo = 4.5; D.estoura(s.p, 0.7); }
      for (const r of this.rolos) if (r.est === 'cai' && !q.feitos.has(r) && q.p.distanceTo(r.p) < q.r + 0.9) { q.feitos.add(r); r.sx = q.dir.x * 9; r.sz = q.dir.z * 9; D.estoura(r.p, 0.6); }
    }
  }
  tonteia(dir) { const h = this.h; h.est = 'tonto'; h.t = TONTO; this.naMao.visible = false; this.toca('Tonto', 0.12); this.jogo.desenho.estoura(this.w.copy(h.p).setY(h.p.y + 1.7), 1.3); this.jogo.treme(0.6); this.jogo.vibra(0.6, 140); if (!this.disse) { this.disse = true; this.jogo.diz('Caçador tonto! Aproveite para atravessar.', 4); } }
  pertoDasEstacas(p, r) { return Math.hypot(p.x - ESTACAS.x, p.z - ESTACAS.z) < r && p.z < -36; }
  paraEstacas(r) { r.est = 'estica'; r.t = 0; r.de.copy(r.p); this.apaga(r.marca); r.marca = null; }
  sacode(pr) { const r = this.abertas.find((k) => k.est === 'presa'); if (r) r.luta = 0.3; }
  solto(calado) { const r = this.abertas.find((k) => k.est === 'presa'); if (r) { r.est = 'sopro'; r.t = 0; r.v.set((Math.random() - 0.5) * 4, 7, (Math.random() - 0.5) * 4); if (calado) { r.est = 'livre'; r.m.visible = false; } } }
  capturou() { const h = this.h; if (h.est !== 'tonto') { h.est = 'festa'; h.t = 3; this.naMao.visible = false; this.toca('Festa'); } }
  pega(r, tempo, golpes) { if (!this.jogo.pato.prende(tempo, golpes)) return false; for (const o of this.abertas) if (o !== r && o.est === 'presa') { o.est = 'livre'; o.m.visible = false; } r.est = 'presa'; r.t = 0; r.luta = 0; this.apaga(r.marca); r.marca = null; this.jogo.treme(0.8); this.jogo.vibra(0.9, 220); return true; }
  // ---------- quadro ----------
  passo(t, dt) {
    const jogo = this.jogo, p = jogo?.pato; if (!p) return; const vivo = jogo.jogando && !p.preso && !(p.tLev > 0.75), D = jogo.desenho, dist = (x, z) => Math.hypot(p.pos.x - x, p.pos.z - z);
    // redes do teto
    for (const c of this.tetos) {
      c.t += dt; const m = c.m, bal = 0.06 * Math.sin(t * 1.1 + c.x); if (c.est === 'pronta') { m.visible = true; m.position.set(c.x + bal, c.yt, c.z); m.rotation.set(bal, c.x, bal * 0.6); if (vivo && dist(c.x, c.z) < c.r && p.pos.y > c.y - 0.8 && p.pos.y < c.yt - 1) { c.est = 'treme'; c.t = 0; c.marca = this.marca(c, c.x, this.piso(c.x, c.z, c.y + 1.2), c.z, 1.9); } }
      else if (c.est === 'treme') { m.position.set(c.x + 0.07 * Math.sin(t * 61), c.yt - 0.05, c.z + 0.07 * Math.sin(t * 53)); if (c.marca) c.marca.m.material.uniforms.uK.value = c.t / 0.5 * 0.35; if (c.t > 0.5) { const r = this.abre(this.v.set(c.x, c.yt, c.z)); c.est = 'vazia'; c.t = 0; m.visible = false; if (r) { r.est = 'cai'; r.v.set(0, -1, 0); r.ate.set(c.x, this.piso(c.x, c.z, c.y + 1.2), c.z); r.y0 = c.yt; r.marca = c.marca; if (c.marca) c.marca.dono = r; c.marca = null; } else { this.apaga(c.marca); c.marca = null; } } }
      else if (c.est === 'vazia' && c.t > 5) { c.est = 'pronta'; } const alto = c.est === 'vazia' ? smoothstep(c.t, 4.2, 5) : 1; if (c.est === 'vazia' && c.t > 4.2) { m.visible = true; m.position.set(c.x, lerp(c.alto, c.yt, alto), c.z); } if (m.visible) this.cordas.liga(c.fio, this.v.set(c.x, c.alto, c.z), this.w.set(m.position.x, m.position.y + 0.4, m.position.z), 0.035); else this.cordas.liga(c.fio, this.v.set(c.x, c.alto, c.z), this.w.set(c.x + bal * 3, c.yt + 1.2, c.z), 0.03);
    }
    // sacos: pendulo atravessado no caminho
    for (const s of this.sacos) {
      s.calmo = Math.max(0, (s.calmo ?? 0) - dt); s.tb = Math.max(0, s.tb - dt); s.vs += (-s.sopro * 5 - s.vs * 0.9) * dt; s.sopro += s.vs * dt; const am = s.am * (1 - 0.75 * smoothstep(s.calmo, 0, 1.2)), k = clamp(am * Math.sin(t * s.w + s.f) + s.sopro, -s.L * 0.85, s.L * 0.85), sobe = s.L - Math.sqrt(s.L * s.L - k * k), ang = Math.asin(k / s.L); s.ant.copy(s.p); s.p.set(s.x + s.dx * k, s.y + sobe, s.z + s.dz * k); s.m.position.copy(s.p); s.m.position.y -= 0.72; this.w.set(s.dz, 0, -s.dx); s.m.quaternion.setFromAxisAngle(this.w, -ang); s.m.rotateY(0.5 * Math.sin(t * 0.6 + s.f)); this.cordas.liga(s.fio, s.piv, this.v.copy(s.p).setY(s.p.y + 0.66), 0.035);
      if (vivo && s.tb <= 0 && s.calmo <= 0) { this.c.set(p.pos.x, clamp(s.p.y, p.pos.y + 0.35, p.pos.y + 1.35), p.pos.z); if (this.c.distanceTo(s.p) < s.raio + 0.36) { s.tb = 0.9; const vx = (s.p.x - s.ant.x) / Math.max(dt, 1e-3), vz = (s.p.z - s.ant.z) / Math.max(dt, 1e-3), l = Math.hypot(vx, vz) || 1; p.empurra((vx / l) * 8.5, 4.2, (vz / l) * 8.5, 0.4); D.estoura(this.c, 0.9); jogo.treme(0.7); jogo.vibra(0.8, 160); } }
    }
    // rolos: caem um atras do outro; na agua, boiam e vao embora com o rio
    for (const r of this.rolos) {
      r.t += dt; r.tb = Math.max(0, r.tb - dt); if (r.est === 'desce') { const k = smoothstep(r.t, 0, 0.8); r.p.set(r.x, lerp(r.alto + 0.6, r.yt, k), r.z); r.m.rotation.set(0, r.x, 0.05 * Math.sin(t * 2)); if (r.t > r.per - 0.7) { r.est = 'treme'; r.t = 0; r.marca = this.marca(r, r.x, r.y, r.z, 1.35); } }
      else if (r.est === 'treme') { const k = r.t / 0.6; r.p.set(r.x + 0.06 * Math.sin(t * 59), r.yt, r.z + 0.06 * Math.sin(t * 47)); if (r.marca) r.marca.m.material.uniforms.uK.value = k * 0.45; if (k >= 1) { r.est = 'cai'; r.t = 0; r.v = 0; r.sx = r.sz = 0; } }
      else if (r.est === 'cai') { r.v -= 21 * dt; r.p.y += r.v * dt; r.p.x += r.sx * dt; r.p.z += r.sz * dt; r.m.rotation.x += 3.2 * dt; if (r.marca) r.marca.m.material.uniforms.uK.value = clamp(0.45 + 0.55 * (1 - (r.p.y - r.y) / (r.yt - r.y)), 0, 1); if (vivo && r.tb <= 0) { this.c.set(p.pos.x, clamp(r.p.y, p.pos.y + 0.3, p.pos.y + 1.45), p.pos.z); if (this.c.distanceTo(r.p) < r.raio) { r.tb = 1.5; const dx = p.pos.x - r.p.x, dz = p.pos.z - r.p.z, l = Math.hypot(dx, dz) || 1; p.empurra((dx / l) * 6 + (l < 0.2 ? 4 : 0), -3, (dz / l) * 6, 0.45); D.estoura(this.c, 1); jogo.treme(0.9); jogo.vibra(1, 200); } }
        if (r.p.y < r.y + 0.25) { this.apaga(r.marca); r.marca = null; r.t = 0; if (r.y > 0.1) { r.est = 'rola'; r.p.y = r.y + 0.05; this.part.solta('po', r.p, 14, { espalha: 2.2 }); if (dist(r.x, r.z) < 9) jogo.treme(0.35); } else { r.est = 'boia'; if (dist(r.x, r.z) < 24) D.coroa(r.p.x, r.p.z, 0.8); this.lago.anel(r.p.x, r.p.z, t, 1.6); this.lago.anel(r.p.x, r.p.z, t + 0.25, 1); } } }
      else if (r.est === 'boia') { corrente(r.p.x, r.p.z, this.v); r.p.x += this.v.x * dt * 0.8; r.p.z += this.v.z * dt * 0.8; r.p.y = -0.12 - 0.5 * Math.exp(-3 * r.t) * Math.cos(r.t * 7) - 0.7 * smoothstep(r.t, 1.4, 2.4); r.m.rotation.x += (Math.round(r.m.rotation.x / Math.PI) * Math.PI - r.m.rotation.x) * Math.min(1, 5 * dt); if (r.t > 2.4) { r.est = 'desce'; r.t = 0; } }
      else { r.m.rotation.x = 0; r.m.scale.setScalar(4.6 * (1 - 0.0 * r.t)); if (r.t > 1.1) { D.risca('fumaca', r.p, 5, { espalha: 1.6, vida: 0.4, tam: 0.4 }); r.est = 'desce'; r.t = 0; } }
      r.m.position.set(r.p.x, r.p.y - 0.2, r.p.z); if (r.est === 'desce' || r.est === 'treme') this.cordas.liga(r.fio, this.v.set(r.x, r.alto, r.z), this.w.set(r.p.x, r.p.y + 0.2, r.p.z), 0.035); else this.cordas.liga(r.fio, this.v.set(r.x, r.alto, r.z), this.w.set(r.x + 0.2 * Math.sin(t * 3), r.yt + 0.9, r.z), 0.03);
    }
    this.confere(); this.redes(t, dt, p, vivo, D); this.cacador(t, dt, p, vivo, D);
  }
  redes(t, dt, p, vivo, D) {
    for (const r of this.abertas) {
      if (r.est === 'livre') continue; r.t += dt; const u = r.u; let esc = r.esc;
      if (r.est === 'voa') { const k = Math.min(1, r.t / r.T); r.p.lerpVectors(r.de, r.ate, k); r.p.y += 4 * r.arco * k * (1 - k); r.giro += dt * 5 * (1 - k); esc *= 0.25 + 0.75 * smoothstep(k, 0.05, 0.7); u.uDomo.value = 0.05 + 0.16 * smoothstep(k, 0.3, 1); if (r.marca) r.marca.m.material.uniforms.uK.value = k; if (k > 0.62 && vivo) this.tenta(r, p); if (k >= 1 && r.est === 'voa') this.caiu(r, D); }
      else if (r.est === 'cai') { r.v.y -= 15 * dt; r.p.y += r.v.y * dt; esc *= 0.35 + 0.65 * smoothstep(r.t, 0, 0.4); u.uDomo.value = 0.05 + 0.18 * smoothstep(r.t, 0.05, 0.5); if (r.marca) r.marca.m.material.uniforms.uK.value = clamp(0.35 + 0.65 * (1 - (r.p.y - r.ate.y) / (r.y0 - r.ate.y)), 0, 1); if (vivo) this.tenta(r, p); if (r.est === 'cai' && r.p.y <= r.ate.y + 0.05) { r.p.y = r.ate.y; this.caiu(r, D); } }
      else if (r.est === 'chao') { u.uDomo.value *= Math.exp(-14 * dt); if (r.agua) { corrente(r.p.x, r.p.z, this.v); r.p.addScaledVector(this.v, dt * 0.8); r.p.y = -0.02 - 0.5 * smoothstep(r.t, 0.8, 1.8); } u.uSome.value = smoothstep(r.t, 1.1, 1.7); if (r.t > 1.7) { r.est = 'livre'; r.m.visible = false; } }
      else if (r.est === 'presa') { if (!p.preso) { this.solto(); continue; } r.luta = Math.max(0, (r.luta ?? 0) - dt); r.p.copy(p.pos); r.p.y += 0.12; esc = lerp(esc, 3.0, 1); u.uDomo.value += (0.52 - u.uDomo.value) * Math.min(1, 16 * dt); u.uFecha.value += (0.75 - u.uFecha.value) * Math.min(1, 12 * dt); u.uTreme.value = r.luta > 0 ? 1.4 : 0.35; }
      else if (r.est === 'sopro') { r.v.y -= 14 * dt; r.p.addScaledVector(r.v, dt); r.giro += dt * 7; u.uFecha.value *= Math.exp(-5 * dt); u.uDomo.value += (-0.12 - u.uDomo.value) * Math.min(1, 6 * dt); u.uTreme.value = 0.6; u.uSome.value = smoothstep(r.t, 0.7, 1.15); if (r.t > 1.15 || r.p.y < -0.4) { if (r.p.y < 0.1) this.lago.anel(r.p.x, r.p.z, t, 1); r.est = 'livre'; r.m.visible = false; } }
      else if (r.est === 'estica') { const k = Math.min(1, r.t / 0.65), e = k * k * (3 - 2 * k); r.p.lerpVectors(r.de, this.v.set(ESTACAS.x, ESTACAS.y + 0.2, ESTACAS.z), e); r.p.y += 2.6 * Math.sin(k * Math.PI); r.giro *= 1 - k; u.uDomo.value = 0.12 * (1 - k); if (k >= 1) { r.est = 'livre'; r.m.visible = false; this.fase.cama.arma(); D.estoura(r.p, 1); this.jogo.treme(0.4); if (!this.dica2) { this.dica2 = true; this.jogo.diz('A rede esticou nas estacas! Pule nela para alcançar o alto do paredão.', 6); } } }
      r.m.position.copy(r.p); r.m.rotation.set(0, r.giro, 0); r.m.scale.setScalar(esc);
    }
  }
  tenta(r, p) { const d = Math.hypot(p.pos.x - r.p.x, p.pos.z - r.p.z); if (d < R_REDE && r.p.y < p.pos.y + 1.75 && r.p.y > p.pos.y - 0.5) this.pega(r, r.est === 'voa' ? 2.6 : 2.9, r.est === 'voa' ? 8 : 6); }
  caiu(r, D) { this.apaga(r.marca); r.marca = null; if (this.pertoDasEstacas(r.p, 9.5) && this.fase.cama.t < 3) return this.paraEstacas(r); r.est = 'chao'; r.t = 0; r.agua = r.p.y < 0.12; if (r.agua) { this.lago.anel(r.p.x, r.p.z, this.U.uTempo.value, 1.3); this.part.solta('gota', r.p, 12, { sobe: 2.6, espalha: 2 }); } else this.part.solta('po', r.p, 8, { espalha: 2.2 }); }
  cacador(t, dt, p, vivo, D) {
    const h = this.h, P = POSTOS[h.posto]; h.t -= dt; this.mix.update(dt); const dx = p.pos.x - h.p.x, dz = p.pos.z - h.p.z, l = Math.hypot(dx, dz), perto = this.pertoDasEstacas(p.pos, 9.5);
    if (h.posto === 0 && this.fase.pontos[2].aceso && l > 14) { D.risca('fumaca', this.v.copy(h.p).setY(h.p.y + 1), 10, { espalha: 2.4, vida: 0.6, tam: 0.5 }); h.posto = 1; h.p.copy(POSTOS[1].p); h.p.y = this.tiro(V(h.p.x, h.p.y + 1.5, h.p.z), V(0, -1, 0), 6)?.point.y ?? h.p.y; h.g.position.copy(h.p); h.est = 'olha'; h.t = 2; this.toca('Parado', 0); }
    // pisao: cair em cima do cacador vale como mola e o deixa tonto
    if (vivo && l < 1.05 && p.vel.y < -1 && p.pos.y > h.p.y + 1.3 && p.pos.y < h.p.y + 2.6) { p.salta(11); if (h.est !== 'tonto') this.tonteia(); } else if (l < 0.75 && Math.abs(p.pos.y - h.p.y) < 1.8 && l > 0.01) { p.pos.x += (dx / l) * (0.75 - l); p.pos.z += (dz / l) * (0.75 - l); }
    if (h.est === 'tonto') { if (Math.random() < dt * 5) D.risca('estrela', this.v.copy(h.p).setY(h.p.y + 2.35), 1, { espalha: 2, sobe: 0.6, vida: 0.7, tam: 0.17 }); if (h.t <= 0) { h.est = 'olha'; h.t = 0.8; this.toca('Parado'); } return; }
    if (h.est === 'festa') { if (h.t <= 0) { h.est = 'olha'; h.t = 1.2; this.toca('Parado'); } return; }
    let d = Math.atan2(dx, dz) - h.giro; d = Math.atan2(Math.sin(d), Math.cos(d)); if (l < 34) h.giro += d * (1 - Math.exp(-6 * dt)); h.g.rotation.y = h.giro;
    const mira = vivo && !p.nada && p.pos.z > P.min && p.pos.z < P.max && p.pos.x < P.xMax && p.pos.x > (P.xMin ?? -99) && l < 27 && l > 2.5 && !this.fase.seguro(p.pos);
    if (h.est === 'olha') { if (h.t <= 0 && mira) { h.est = 'gira'; h.t = perto ? 0.75 : 0.95; this.toca('Girar', 0.15, 1.15); this.naMao.visible = true; if (!this.dica1) { this.dica1 = true; this.jogo.diz('O caçador te viu! Fique em movimento ou rebata a rede com o QUACK.', 5); } else if (perto && !this.dica3) { this.dica3 = true; this.jogo.diz('Essas estacas seguram uma rede… faça o caçador errar, ou sopre a rede com o QUACK.', 7); } } }
    else if (h.est === 'gira') { if (h.t <= 0) { h.est = 'lanca'; h.t = 0.85; h.foi = false; this.toca('Lancar', 0.08, 1.05); } }
    else if (h.est === 'lanca') { if (!h.foi && h.t < 0.57) { h.foi = true; this.naMao.visible = false; if (mira || l < 30) this.lanca(p, l); } if (h.t <= 0) { h.est = 'olha'; h.t = perto ? 0.9 : 1.15 + Math.random() * 0.8; this.toca('Parado', 0.25); } }
    if (this.naMao.visible) { this.mao.getWorldPosition(this.v); this.naMao.position.copy(this.v); this.naMao.rotation.set(t * 9, h.giro, 0); }
  }
  lanca(p, l) { const de = this.mao.getWorldPosition(V()), T = clamp(l / 15, 0.8, 1.4), pv = this.w.copy(p.pos); if (!p.jang) { pv.x += clamp(p.vel.x, -6, 6) * T * 0.62; pv.z += clamp(p.vel.z, -6, 6) * T * 0.62; } const y = this.piso(pv.x, pv.z, p.pos.y + 1.2), r = this.abre(de); if (!r) return; r.est = 'voa'; r.de.copy(de); r.ate.set(pv.x, p.chao ? Math.max(y, p.pos.y - 0.1 > y + 1.2 ? y : y) : y, pv.z); r.T = T; r.arco = 1.6 + l * 0.09; r.marca = this.marca(r, r.ate.x, r.ate.y, r.ate.z, 1.75); }
}
