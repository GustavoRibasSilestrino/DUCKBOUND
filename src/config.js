// Todos os ajustes graficos do jogo moram aqui. O painel (tecla G) edita este objeto ao vivo; cada lugar tem o seu padrao.
export const PADRAO = { // vale para o oasis e serve de base para os outros lugares
  qualidade: { nivel: matchMedia('(pointer: coarse)').matches ? 'auto' : 'alto', escala: 1, adaptativa: true }, controles: { ataque: 'KeyF', mouse: true },
  sol: { intensidade: 4.6, cor: '#ffdcae', sombra: true },
  ceu: { ligado: true, brilho: 1, luzAmbiente: 0.85, disco: 26 },
  pendentes: { intensidade: 27, cor: '#ffc07a', rebatida: 1.05, escuro: 0.4, sombra: true, balanco: 1, chama: 1 },
  ruido: { ligado: true, semente: 7, oitavas: 5, frequencia: 1, distorcao: 0.55, contraste: 1 },
  superficie: { normalLigado: true, normal: 1.0, roughLigado: true, roughMin: 0.38, roughMax: 0.96, molhado: 0.75, oclusao: 1 },
  reflexo: { ligado: true, forca: 1, ondas: 0.5, particulas: true },
  particulas: { ligado: true, poeira: 1, vagalumes: 1, goteiras: 1, brilho: 1 },
  volumetrica: { ligado: true, forca: 1, densidade: 0.4, foco: 0.66, poeira: 0.85 },
  nevoa: { ligado: true, densidade: 0.45, cor: '#e9c19a', longe: 0.35 },
  bloom: { ligado: true, forca: 0.5, limiar: 1.15, raio: 0.72 },
  motionBlur: { ligado: true, forca: 0.55, maximo: 0.028 },
  cor: {
    ligado: true, curva: 'ACES', exposicao: 0.82, temperatura: 0.06, tinta: 0, contraste: 1.06, saturacao: 1.08, vibracao: 0.18,
    sombras: '#7d86a0', meios: '#808080', luzes: '#8a8078', vinheta: 0.26, grao: 0.018, aberracao: 0.0012, nitidez: 0.35,
  },
};
export const LUGARES = {
  oasis: {},
  caverna: { // escura, esverdeada e em traco de desenho: chama quente contra musgo, cogumelos e cristais; neblina verde ao longe
    pendentes: { intensidade: 23, escuro: 0.22 }, superficie: { normal: 0.9, roughMin: 0.34, molhado: 1 }, reflexo: { ondas: 0.2 }, volumetrica: { forca: 0.6, densidade: 0.55, poeira: 0.75 }, nevoa: { densidade: 4.2, cor: '#0f3a30', longe: 0.75 }, bloom: { forca: 0.72, limiar: 1, raio: 0.8 },
    cor: { exposicao: 0.96, temperatura: -0.04, tinta: -0.22, contraste: 1.12, saturacao: 1.14, vibracao: 0.2, sombras: '#4c9478', luzes: '#8f8a68', vinheta: 0.42, grao: 0.012, aberracao: 0.001 },
  },
};

export const PRESETS_COR = {
  'Padrão do jogo': {},
  Neutro: { temperatura: 0, contraste: 1, saturacao: 1, vibracao: 0, sombras: '#808080', luzes: '#808080', vinheta: 0, grao: 0, aberracao: 0 },
  'Faroeste antigo': { temperatura: 0.3, contraste: 1.12, saturacao: 0.72, vibracao: 0, sombras: '#8a7a70', luzes: '#94846c', vinheta: 0.45, grao: 0.05 },
  'Noite americana': { exposicao: 0.3, temperatura: -0.55, contraste: 1.12, saturacao: 0.72, vibracao: 0, sombras: '#6c7ca8', luzes: '#7c88a0', vinheta: 0.5 },
};

// lampada = lado do quadro de sombra de cada pendente; slots = pendentes com sombra ao vivo; cone = amostras da luz volumetrica por pendente; pixels = resolucao interna de partida;
// taa = suavizador temporal: a imagem sai sempre na resolucao da tela (ate 'tela' pixels), e a resolucao interna nunca desce de 'min'; poupa = reflexo do rio um quadro sim, outro nao
export const NIVEIS = {
  leve: { leve: true, poupa: true, taa: true, tela: 1.6e6, pixels: 5.5e5, min: 0.5, dpr: 1, msaa: 0, sombra: 1024, reflexo: 0.26, vol: 4, passos: 12, blur: 5, bloom: 5, grama: 0.35, aniso: 2, lampada: 192, slots: 2, cone: 4 },
  medio: { leve: true, poupa: true, taa: true, tela: 2.4e6, pixels: 7.5e5, min: 0.55, dpr: 1, msaa: 0, sombra: 2048, reflexo: 0.3, vol: 3, passos: 14, blur: 7, bloom: 6, grama: 0.7, aniso: 4, lampada: 320, slots: 3, cone: 4 },
  alto: { poupa: true, taa: true, tela: 3.7e6, pixels: 1.2e6, min: 0.56, dpr: 1, msaa: 0, sombra: 2048, reflexo: 0.32, vol: 3, passos: 16, blur: 9, bloom: 6, grama: 1, aniso: 8, lampada: 448, slots: 4, cone: 4 },
  ultra: { min: 0.6, dpr: 1.5, msaa: 4, sombra: 4096, reflexo: 0.8, vol: 2, passos: 36, blur: 14, bloom: 7, grama: 1, aniso: 16, lampada: 704, slots: 4, cone: 10 },
};

const CHAVE = 'duckbound.graficos.v3';
const copia = (o) => JSON.parse(JSON.stringify(o));
function mescla(base, extra) {
  for (const k in extra) {
    if (!(k in base)) continue;
    if (base[k] && typeof base[k] === 'object') mescla(base[k], extra[k] ?? {});
    else if (typeof extra[k] === typeof base[k]) base[k] = extra[k];
  }
  return base;
}
// guarda so o que o jogador mudou: quando o padrao do jogo melhora, ele recebe a melhoria
function difere(a, b) { const r = {}; for (const k in a) { if (a[k] && typeof a[k] === 'object') { const d = difere(a[k], b[k]); if (Object.keys(d).length) r[k] = d; } else if (a[k] !== b[k]) r[k] = a[k]; } return r; }

let lugar = 'caverna', guardado = {};
try { guardado = JSON.parse(localStorage.getItem(CHAVE) || '{}') ?? {}; } catch { /* ajuste salvo invalido: fica o padrao */ }
export const padraoDe = (l = lugar) => mescla(copia(PADRAO), copia(LUGARES[l]));
export const cfg = padraoDe();
function anota() { const d = difere(cfg, padraoDe()); guardado.qualidade = d.qualidade; guardado.controles = d.controles; delete d.qualidade; delete d.controles; guardado[lugar] = d; }
export function entraNoLugar(l, primeira = false) { if (!primeira) anota(); lugar = l; mescla(cfg, padraoDe(l)); mescla(cfg, { ...copia(guardado[l] ?? {}), qualidade: copia(guardado.qualidade ?? {}), controles: copia(guardado.controles ?? {}) }); }
entraNoLugar(lugar, true);

let espera = 0;
export function salvar() {
  clearTimeout(espera);
  espera = setTimeout(() => { anota(); try { localStorage.setItem(CHAVE, JSON.stringify(guardado)); } catch { /* sem armazenamento */ } }, 250);
}
export function restaurar() { mescla(cfg, padraoDe()); salvar(); }
