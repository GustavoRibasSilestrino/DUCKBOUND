// Relevo do oasis: uma unica funcao de altura serve para a malha, a colisao, a agua e a vegetacao.
import * as THREE from 'three';

function hash(x, z) { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vn(x, z) { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; }
export const ruido2 = (x, z) => vn(x, z) * 2 - 1;
export const fbm2 = (x, z, o = 4) => { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * ruido2(x, z); x = x * 2.03 + 17.1; z = z * 2.03 - 9.7; a *= 0.5; } return s; };
export const suave = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export function sorteio(s) { return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const LADO = 190, SOL = new THREE.Vector3(0.66, 0.55, -0.5).normalize();
const ang = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d); };
const AZ_SOL = Math.atan2(SOL.z, SOL.x);

// plato: x, z, raio, altura, largura da rampa (graus de abertura) e direcao da rampa
export const PLATOS = [
  { x: -33, z: -13, r: 12, h: 4.2, rampa: 0.5 }, { x: -43, z: -27, r: 11.5, h: 8.4, rampa: 0.7 },
  { x: 38, z: 20, r: 10.5, h: 3.4, rampa: 2.6 },
];
export function altura(x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x);
  const marg = 23.5 + 5.2 * ruido2(Math.cos(a) * 1.6 + 4, Math.sin(a) * 1.6 + 9) + 1.4 * ruido2(x * 0.16, z * 0.16);
  const d = r - marg; // <0 dentro do lago
  let h = d < 0 ? -3.3 * suave(0, -11, d) - 0.55 * suave(0, -2.4, d) : 0.95 * suave(0, 7, d) + 0.9 * suave(5, 22, d);
  // ilhota no meio do lago
  h = Math.max(h, 1.15 - 0.052 * ((x + 5.5) ** 2 + (z + 4) ** 2) + 0.25 * ruido2(x * 0.3, z * 0.3));
  if (d > 0) h += (0.9 * fbm2(x * 0.045, z * 0.045) + 0.28 * ruido2(x * 0.17, z * 0.17)) * suave(2, 14, d);
  for (const p of PLATOS) { // chapadas com um lado em rampa
    const dx = x - p.x, dz = z - p.z, q = Math.hypot(dx, dz) + 1.6 * ruido2(x * 0.13, z * 0.13), sobe = suave(1.15, 0.35, ang(Math.atan2(dz, dx), p.rampa));
    const t = 1 - suave(p.r - 1.1, p.r + 0.7 + sobe * 9, q); h = h + (p.h - h) * t * (h < p.h ? 1 : 0);
  }
  // paredao do canion, com um vao baixo na direcao do sol e outro para o sul
  const vao = suave(0.62, 0.22, ang(a, AZ_SOL)) * 0.86 + suave(0.5, 0.2, ang(a, 1.95)) * 0.62;
  const w = r + 7 * fbm2(x * 0.03 + 3, z * 0.03, 3) + 2.4 * ruido2(x * 0.11, z * 0.11);
  const alto = (15 + 7 * ruido2(Math.cos(a) * 2.2, Math.sin(a) * 2.2 + 5)) * (1 - Math.min(vao, 0.9));
  h += alto * (0.30 * suave(60, 62.5, w) + 0.34 * suave(66, 68.5, w) + 0.36 * suave(73, 76, w)) + 1.2 * suave(76, 95, r) * ruido2(x * 0.08, z * 0.08);
  return h;
}
export function normalT(x, z, e = 0.4) { return new THREE.Vector3(altura(x - e, z) - altura(x + e, z), 2 * e, altura(x, z - e) - altura(x, z + e)).normalize(); }

export function criaTerreno(material) {
  const N = 220, geo = new THREE.PlaneGeometry(LADO, LADO, N, N); geo.rotateX(-Math.PI / 2); const p = geo.attributes.position, n = p.count, H = new Float32Array(n);
  for (let i = 0; i < n; i++) { let x = p.getX(i), z = p.getZ(i); const k = 0.72 + 0.28 * (Math.max(Math.abs(x), Math.abs(z)) / (LADO / 2)); x *= k; z *= k; p.setX(i, x); p.setZ(i, z); H[i] = altura(x, z); p.setY(i, H[i]); }
  geo.computeVertexNormals();
  // oclusao: compara cada ponto com a altura em volta
  const ao = new Float32Array(n), L = N + 1; for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) { let s = 0; for (const [d, q] of [[2, 0.5], [5, 0.32]]) for (let a = 0; a < 8; a++) { const u = Math.min(N, Math.max(0, i + Math.round(Math.cos(a * 0.785) * d))), v = Math.min(N, Math.max(0, j + Math.round(Math.sin(a * 0.785) * d))); s += Math.max(0, H[v * L + u] - H[j * L + i] - 0.15 * d) * q / d; } ao[j * L + i] = Math.max(0.35, 1 - s * 0.16); }
  geo.setAttribute('ao', new THREE.BufferAttribute(ao, 1)); geo.deleteAttribute('uv');
  const m = new THREE.Mesh(geo, material); m.receiveShadow = m.castShadow = true; m.name = 'terreno'; return m;
}
// mapa de alturas para a agua saber a profundidade
export function mapaAltura(tam = 192, lado = 80) {
  const d = new Uint16Array(tam * tam); for (let j = 0; j < tam; j++) for (let i = 0; i < tam; i++) d[j * tam + i] = THREE.DataUtils.toHalfFloat(altura(((i + 0.5) / tam - 0.5) * lado, ((j + 0.5) / tam - 0.5) * lado));
  const t = new THREE.DataTexture(d, tam, tam, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; t.userData = { lado }; return t;
}
