# DUCKBOUND

Jogo de plataforma 3D com um pato xerife em um oásis de faroeste. Roda no navegador (Three.js + Vite).

Esta primeira fase cuida do personagem, das animações e da iluminação. O cenário é provisório e será trocado pelos modelos definitivos.

## Rodar

```
npm install
npm run dev
```

Abra http://localhost:5190. Para gerar a versão final: `npm run build` (sai em `dist/`).

## Controles

| Tecla | Ação |
| --- | --- |
| W A S D | andar; só S anda de costas, olhando para a frente |
| Shift | correr |
| Espaço | pular; de novo no ar bate as asas; segurar plana |
| Mouse | olhar em volta; a roda aproxima e afasta |
| L | painel de iluminação |
| R | voltar ao começo |

Também funciona com controle (gamepad) e com toque no celular.

## Iluminação

Tudo é ajustado ao vivo no painel (tecla L), e cada efeito pode ser ligado e desligado. O botão "Copiar ajustes" copia os valores; para virarem o padrão do jogo, cole em `PADRAO`, no arquivo `src/config.js`.

| Efeito | Onde está |
| --- | --- |
| Ruído procedural (pedra, areia, relva, madeira) | `src/render/ruido.js` |
| Normal map, roughness e oclusão | `src/render/ruido.js` e `src/render/materiais.js` |
| Céu em HDRI, que também ilumina a cena | `src/render/ceu.js`, `public/ceu/` |
| Reflexo planar no lago, com partículas refletidas | `src/render/agua.js`, `src/render/particulas.js` |
| Luz volumétrica, névoa, motion blur, bloom e color grading | `src/render/pipeline.js` |

A qualidade é escolhida pela placa de vídeo, e a resolução interna se adapta para buscar 60 quadros por segundo.

## Trocar os elementos do mapa

O cenário provisório inteiro é montado em `src/mundo/mapa.js`, um bloco por elemento (arco, cais, pérgola, cata-vento, jangadas, lampiões, palmeiras, cactos, estrelas). Para usar um modelo definitivo, coloque o `.glb` em `public/modelos/` e troque só o bloco daquele elemento. O que for passado como sólido entra na colisão sozinho.

## O pato no Blender

O arquivo de trabalho é `blender/pato_duckbound.blend` (Blender 5.3): malha de 46 mil triângulos, texturas, esqueleto e 14 animações.

| Animação | Origem | Quando toca |
| --- | --- | --- |
| Parado, Olhar | Mixamo: Breathing Idle, Looking Around | sem se mexer |
| Andar, Correr, Disparar | Mixamo: Walking, Running, Fast Run | conforme a velocidade |
| Costas | Mixamo: Slow Jog Backwards | só S |
| Pular, Cair, Pousar | Mixamo: Jumping Up, Falling Idle, Landing | no ar e ao tocar o chão |
| Nadar, Boiar | Mixamo: Swimming, Treading Water | no lago |
| Levantar | Mixamo: Zombie Stand Up | depois de um tombo alto e ao recomeçar |
| Festa | Mixamo: Victory | todas as estrelas |
| Planar | feita à mão | batendo as asas |

Os scripts que geram tudo estão em `blender/` (`gerar_pato.sh`). Os arquivos `.fbx` originais do Mixamo não ficam no repositório, porque a licença não permite redistribuí-los: baixe em mixamo.com com os nomes acima e coloque em `blender/mixamo/`.
