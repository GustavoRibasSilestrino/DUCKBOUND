// Jogo salvo no navegador: o lugar, o ultimo ponto salvo e os bicos de ouro ja recolhidos em cada mapa.
const CHAVE = 'duckbound.jogo.v1';
export const NOME_LUGAR = { caverna: 'Caverna', oasis: 'Oásis' };
export const novoJogo = () => ({ lugar: 'caverna', ponto: -1, bicos: { caverna: [], oasis: [] }, total: 25 });

export function leJogo() {
  try {
    const j = JSON.parse(localStorage.getItem(CHAVE)); if (!j || !(j.lugar in NOME_LUGAR)) return null; const n = novoJogo(), lista = (l) => [...new Set((Array.isArray(l) ? l : []).filter((i) => Number.isInteger(i) && i >= 0))];
    return { lugar: j.lugar, ponto: Number.isInteger(j.ponto) ? j.ponto : -1, bicos: { caverna: lista(j.bicos?.caverna), oasis: lista(j.bicos?.oasis) }, total: Number.isInteger(j.total) ? j.total : n.total };
  } catch { return null; } // sem armazenamento ou jogo salvo estragado: so da para comecar do zero
}
export function guardaJogo(j) { try { localStorage.setItem(CHAVE, JSON.stringify(j)); } catch { /* sem armazenamento: o jogo segue sem salvar */ } }
export function apagaJogo() { try { localStorage.removeItem(CHAVE); } catch { /* idem */ } }
export const resumo = (j) => `${NOME_LUGAR[j.lugar]}, ${j.bicos[j.lugar].length} de ${j.total} bicos`;
