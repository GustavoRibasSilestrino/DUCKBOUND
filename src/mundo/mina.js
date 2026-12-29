// O comeco da caverna: a entrada da mina (public/modelos/mina.glb, feita em blender/mina_1_objetos.py, ja na posicao do mundo)
// e o carrinho enviado, sobre trilhos que descem ate o rio.
import * as THREE from 'three';
import { acende } from '../render/pendentes.js';
import { espalha } from './itens.js';

const X = -0.6, CARRO = 7.55, PASSO = 0.485;
export const GANCHO = new THREE.Vector3(-2.32, 3.36, 8.88); // onde pende a lanterna da placa (16a luz da caverna)
export function criaMina(cena, { glb, carro, camadas, mats, chao }) {
  const fab = { madeira: mats.velha, cabo: mats.cabo, ferro: mats.ferro, aco: mats.aco, ouro: mats.ouro, corda: mats.corda, esmalte: mats.esmalte, tinta: () => acende(new THREE.MeshStandardMaterial({ color: 0x140b06, roughness: 0.85 })) }, geos = [];
  glb.scene.updateMatrixWorld(true); glb.scene.traverse((o) => {
    if (!o.isMesh) return; const g = o.geometry, c = g.attributes.color, n = g.attributes.position.count, tom = new Float32Array(n * 3), ao = new Float32Array(n); for (let i = 0; i < n; i++) { tom.fill(c ? c.getX(i) : 0.5, i * 3, i * 3 + 3); ao[i] = c ? c.getY(i) : 1; }
    g.setAttribute('tom', new THREE.BufferAttribute(tom, 3)); g.setAttribute('ao', new THREE.BufferAttribute(ao, 1)); g.deleteAttribute('color'); const m = new THREE.Mesh(g, (fab[o.material.name] ?? fab.madeira)()); m.name = `mina ${o.material.name}`; camadas.forEach((k) => m.layers.enable(k)); cena.add(m); geos.push(g);
  });
  // carrinho no lugar do antigo, mais os trilhos dele repetidos: para dentro da mina e descendo para o rio
  const lista = [{ k: 0, x: X, y: chao(X, CARRO, 2)?.y - 0.03 || 0.35, z: CARRO, a: Math.PI / 2, s: 1 }], n = new THREE.Vector3(); const trilho = (z, cai = 0) => { const y = (q) => (chao(X, q, 2)?.y ?? 0.35), a = y(z - 0.25), b = y(z + 0.25); n.set(0, 0.5, (a - b)).normalize(); if (cai) n.set(0, Math.cos(cai), -Math.sin(cai)); lista.push({ k: 1, x: X, y: Math.max(a, b) - 0.03 - (cai ? 0.2 * cai : 0), z, a: Math.PI / 2, s: 1, n: n.clone() }); };
  for (let i = 0; i < 6; i++) trilho(CARRO + 1.39 + i * PASSO); for (let i = 0; i < 5; i++) trilho(CARRO - 1.203 - i * PASSO); 
  const malhas = espalha(cena, carro.pecas, acende(carro.mat.clone()), lista, { cel: 40, camadas, nome: 'carrinho' }); geos.push(...malhas.map((m) => m.geometry)); return { geos, malhas };
}
