// Todos os ajustes de luz do jogo moram aqui. O painel (tecla L) edita este objeto ao vivo.
export const PADRAO = {
  qualidade: { nivel: 'auto', escala: 1, adaptativa: true },
  sol: { intensidade: 4.6, cor: '#ffdcae', sombra: true },
  ceu: { ligado: true, brilho: 1, luzAmbiente: 0.85, disco: 26 },
  ruido: { ligado: true, semente: 7, oitavas: 5, frequencia: 1, distorcao: 0.55, contraste: 1 },
  superficie: { normalLigado: true, normal: 1.0, roughLigado: true, roughMin: 0.38, roughMax: 0.96, molhado: 0.75, oclusao: 1 },
  reflexo: { ligado: true, forca: 1, ondas: 0.5, particulas: true },
  particulas: { ligado: true, poeira: 1, vagalumes: 1, brilho: 1 },
  volumetrica: { ligado: true, forca: 1, densidade: 0.4, foco: 0.66, poeira: 0.85 },
  nevoa: { ligado: true, densidade: 0.45, cor: '#e9c19a' },
  bloom: { ligado: true, forca: 0.5, limiar: 1.15, raio: 0.72 },
  motionBlur: { ligado: true, forca: 0.55, maximo: 0.028 },
  cor: {
    ligado: true, curva: 'ACES', exposicao: 0.82, temperatura: 0.06, tinta: 0, contraste: 1.06, saturacao: 1.08, vibracao: 0.18,
    sombras: '#7d86a0', meios: '#808080', luzes: '#8a8078', vinheta: 0.26, grao: 0.018, aberracao: 0.0012, nitidez: 0.35,
  },
};

export const PRESETS_COR = {
  'Oásis (padrão)': {},
  Neutro: { temperatura: 0, contraste: 1, saturacao: 1, vibracao: 0, sombras: '#808080', luzes: '#808080', vinheta: 0, grao: 0, aberracao: 0 },
  'Faroeste antigo': { temperatura: 0.3, contraste: 1.12, saturacao: 0.72, vibracao: 0, sombras: '#8a7a70', luzes: '#94846c', vinheta: 0.45, grao: 0.05 },
  'Noite americana': { exposicao: 0.3, temperatura: -0.55, contraste: 1.12, saturacao: 0.72, vibracao: 0, sombras: '#6c7ca8', luzes: '#7c88a0', vinheta: 0.5 },
};

export const NIVEIS = {
  leve: { dpr: 0.75, msaa: 0, sombra: 1024, reflexo: 0.3, vol: 4, passos: 12, blur: 5, bloom: 5, grama: 0.35, aniso: 2 },
  medio: { dpr: 0.9, msaa: 0, sombra: 2048, reflexo: 0.42, vol: 3, passos: 16, blur: 7, bloom: 6, grama: 0.7, aniso: 4 },
  alto: { dpr: 1, msaa: 2, sombra: 2048, reflexo: 0.5, vol: 2, passos: 20, blur: 9, bloom: 6, grama: 1, aniso: 8 },
  ultra: { dpr: 1.5, msaa: 4, sombra: 4096, reflexo: 0.8, vol: 2, passos: 36, blur: 14, bloom: 7, grama: 1, aniso: 16 },
};

const CHAVE = 'duckbound.luz.v1';
const copia = (o) => JSON.parse(JSON.stringify(o));
function mescla(base, extra) {
  for (const k in extra) {
    if (!(k in base)) continue;
    if (base[k] && typeof base[k] === 'object') mescla(base[k], extra[k] ?? {});
    else if (typeof extra[k] === typeof base[k]) base[k] = extra[k];
  }
  return base;
}

export const cfg = copia(PADRAO);
try { mescla(cfg, JSON.parse(localStorage.getItem(CHAVE) || '{}')); } catch { /* ajuste salvo invalido: fica o padrao */ }

let espera = 0;
export function salvar() {
  clearTimeout(espera);
  espera = setTimeout(() => { try { localStorage.setItem(CHAVE, JSON.stringify(cfg)); } catch { /* sem armazenamento */ } }, 250);
}
export function restaurar() { mescla(cfg, copia(PADRAO)); salvar(); }
