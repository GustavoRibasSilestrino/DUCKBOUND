// Coisas solidas que se mexem: lanternas, lustre, sacos, rolos, pedras soltas, pas do cata-vento. Cada uma guarda a propria malha e a
// capsula do pato e testada no espaco dela: ele encosta, sobe em cima e vai junto. O que e parado entra direto na colisao do mapa.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { reduz } from '../render/leve.js';

const V = () => new THREE.Vector3(), prontas = new WeakMap(), CORDA = 0.27;
// o piso de cima de uma peca pontuda (lanterna, saco): a primeira altura, de cima para baixo, em que ela ja tem boa parte da largura
function piso(geo) {
  const p = geo.attributes.position, q = V(), b = new THREE.Box3().setFromBufferAttribute(p), N = 48, h = (b.max.y - b.min.y) / N, F = Array.from({ length: N }, () => new THREE.Box2()), z = new THREE.Vector2(), larg = Math.min(b.max.x - b.min.x, b.max.z - b.min.z), t = new THREE.Vector2(), junto = new THREE.Box2();
  for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); F[Math.min(N - 1, Math.floor((b.max.y - q.y) / h))].expandByPoint(z.set(q.x, q.z)); }
  for (let i = 0; i < N; i++) { if (F[i].isEmpty()) continue; junto.copy(F[i]); if (i && !F[i - 1].isEmpty()) junto.union(F[i - 1]); junto.getSize(t); if (Math.min(t.x, t.y) >= larg * 0.5) { junto.getCenter(z); return { x: z.x, y: b.max.y - (i + 0.6) * h, z: z.y, r: Math.min(t.x, t.y) / 2 }; } } return null;
}
function malha(geo, tris, topo) {
  let m = prontas.get(geo); if (m) return m; const g = geo.index ? reduz(geo, tris, { erro: 0.25 }) : geo, p = g.attributes.position, n = g.index ? g.index.count : p.count, k = (i) => (g.index ? g.index.getX(i) : i), a = [];
  for (let i = 0; i < n; i += 3) { const v = [0, 1, 2].map((e) => k(i + e)); if (topo && v.every((e) => p.getY(e) > topo.y)) continue; for (const e of v) a.push(p.getX(e), p.getY(e), p.getZ(e)); } // acima do piso fica so a corda: o bico da peca nao empurra o pato para fora
  const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.BufferAttribute(new Float32Array(a), 3)); f.computeBoundingSphere(); m = { bvh: new MeshBVH(f, { maxLeafSize: 8 }), esfera: f.boundingSphere }; prontas.set(geo, m); return m;
}
const seg = new THREE.Line3(), box = new THREE.Box3(), a = V(), b = V(), d = V(), n = V(), w = V(), raio = new THREE.Ray();

class Solido {
  constructor(o, geo, { tris = 420, pendurado = 0, piso: comPiso = pendurado > 0, folga = 0.5, vivo = null, toca = null } = {}) {
    this.o = o; this.topo = comPiso ? piso(geo) : null; this.m = malha(geo, tris, this.topo); this.corda = pendurado; this.folga = folga; this.vivo = vivo; this.toca = toca; this.M = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.esc = 1; this.c = V(); this.local = V(); this.antes = V(); this.preso = false;
  }
  atualiza() { const o = this.o; if (o.parent?.isScene) { if (o.matrixAutoUpdate) o.updateMatrix(); this.M.copy(o.matrix); } else { o.updateWorldMatrix(true, false); this.M.copy(o.matrixWorld); } this.esc = this.M.getMaxScaleOnAxis(); this.c.copy(this.m.esfera.center).applyMatrix4(this.M); return this; }
  // empurra a capsula s para fora da peca; devolve 1 se foi por baixo dos pes
  bate(s, R) {
    let ch = 0; const { esc, inv, M } = this, r = R / esc; seg.start.copy(s.start).applyMatrix4(inv); seg.end.copy(s.end).applyMatrix4(inv); box.makeEmpty(); box.expandByPoint(seg.start); box.expandByPoint(seg.end); box.expandByScalar(r); const x = seg.start.x, y = seg.start.y, z = seg.start.z;
    this.m.bvh.shapecast({ intersectsBounds: (k) => k.intersectsBox(box), intersectsTriangle: (tri) => { const di = tri.closestPointToSegment(seg, a, b); if (di >= r || di < 1e-7) return; d.copy(b).sub(a).divideScalar(di); let q = r - di; w.copy(d).transformDirection(M); if (w.y > 0.62 && Math.abs(tri.getNormal(n).transformDirection(M).y) > 0.5) { ch = 1; q /= w.y; d.set(0, 1, 0).transformDirection(inv); } seg.start.addScaledVector(d, q); seg.end.addScaledVector(d, q); } });
    d.set(seg.start.x - x, seg.start.y - y, seg.start.z - z); const l = d.length() * esc; this.bateu = l > 1e-4; if (l < 1e-6) return 0; d.transformDirection(M).multiplyScalar(l); s.start.add(d); s.end.add(d); return ch;
  }
  // distancia para baixo a partir de (x, y, z); a inclinacao do que achou fica em this.ny
  abaixo(x, y, z) { raio.origin.set(x, y, z).applyMatrix4(this.inv); raio.direction.set(0, -1, 0).transformDirection(this.inv); const h = this.m.bvh.raycastFirst(raio, THREE.DoubleSide); if (!h) return null; this.ny = Math.abs(n.copy(h.face.normal).transformDirection(this.M).y); return h.distance * this.esc; }
  marca(p) { this.local.copy(p).applyMatrix4(this.inv); this.antes.copy(p); }
  leva(p) { if (this.perto) p.add(w.copy(this.local).applyMatrix4(this.M).sub(this.antes)); } // anda (e gira) junto com a peca
}
export class Solidos {
  constructor() { this.l = []; this.perto = []; }
  novo(...e) { const s = new Solido(...e); this.l.push(s); return s; }
  prepara(p) { this.perto.length = 0; for (const s of this.l) { s.perto = false; if (s.vivo && !s.vivo()) continue; s.atualiza(); if (s.c.distanceTo(w.copy(p).setY(p.y + 0.75)) > s.m.esfera.radius * s.esc + 2.4) continue; s.inv.copy(s.M).invert(); s.perto = true; this.perto.push(s); } }
  // piso de cima das pecas penduradas; a corda ocupa o meio, entao o pato fica encostado nela
  pisa(j) {
    const p = j.pos, v = j.vel; let dono = null; for (const s of this.perto) { const k = s.topo; if (!k) continue; a.set(k.x, k.y, k.z).applyMatrix4(s.M); let x = p.x - a.x, z = p.z - a.z, l = Math.hypot(x, z); if (s.corda && l < CORDA && p.y > a.y - 0.45 && p.y < a.y + s.corda) { if (l < 1e-3) { x = Math.sin(j.giro); z = Math.cos(j.giro); l = 1; } p.x = a.x + (x / l) * CORDA; p.z = a.z + (z / l) * CORDA; l = CORDA; }
      if (l < Math.max(k.r * s.esc, s.folga) + 0.06 && p.y < a.y + 0.08 && p.y > a.y - 0.42 && v.y <= 0.5) { p.y = a.y; dono = s; } } return dono;
  }
}
