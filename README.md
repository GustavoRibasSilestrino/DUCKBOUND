# DUCKBOUND

Jogo de plataforma 3D com um pato xerife. Começa na entrada desabada de uma mina, dentro de uma caverna escura iluminada só por lanternas rústicas penduradas no teto, e um portal no fundo dela leva ao oásis. Roda no navegador (Three.js + Vite).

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
| G (ou L) | painel de gráficos |
| R | voltar ao começo |

Também funciona com controle (gamepad) e com toque no celular.

## Gráficos

O jogo já abre com os gráficos prontos, e cada lugar (caverna e oásis) tem o seu padrão em `src/config.js`: `PADRAO` é a base e `LUGARES` guarda o que muda em cada um. O painel (tecla G) ajusta tudo ao vivo, e "Voltar ao padrão do jogo" desfaz.

| Efeito | Onde está |
| --- | --- |
| Pendentes: luz, balanço, tremor da chama, sombras e luz rebatida | `src/render/pendentes.js` |
| Ruído procedural (pedra, caverna, areia, relva, madeira) | `src/render/ruido.js` |
| Normal map, roughness e oclusão | `src/render/ruido.js` e `src/render/materiais.js` |
| Céu em HDRI, que também ilumina o oásis | `src/render/ceu.js`, `public/ceu/` |
| Reflexo planar no lago e nas poças | `src/render/agua.js` |
| Partículas: poeira na luz, mariposas, goteiras, vaga-lumes | `src/render/particulas.js` |
| Luz volumétrica, névoa, motion blur, bloom e color grading | `src/render/pipeline.js` |

A qualidade é escolhida pela placa de vídeo, e a resolução interna se adapta para buscar 60 quadros por segundo.

## Os lugares

| Lugar | Código | Cenário |
| --- | --- | --- |
| Caverna | `src/mundo/caverna.js` | `blender/caverna_duckbound.blend`; `blender/gerar_caverna.sh` esculpe a rocha e calcula a luz rebatida |
| Entrada da mina | `src/mundo/mina.js` | `public/modelos/mina.glb`, encaixada num nicho da rocha (`MINA` e `PLACA` em `blender/caverna_1_malha.py`) |
| Lanternas | `src/mundo/lanternas.js` | `public/modelos/lanternas.glb`, 15 peças; `PECA` em `caverna.js` diz qual vai em cada ponto de luz |
| Oásis | `src/mundo/oasis.js` e `src/mundo/mapa.js` | montado no código, com as pedras e os cactos em `public/modelos/` |

## Colocar um modelo novo

1. Modelos de IA costumam vir com milhões de triângulos. `blender/gerar_itens.sh` separa as peças, reduz, refaz o normal map e grava um `.glb` leve em `public/modelos/`. Os originais ficam fora do repositório.
2. No código, `modelo('nome')` carrega o arquivo e `espalha(...)` posiciona as cópias (`src/mundo/itens.js`).
   Para tirar partes do original (árvores, base, fundo), use os recortes `fora`, `chao` e `fundo`; o exemplo da mina está em `gerar_itens.sh`.
3. Na caverna, passe o material por `acende(...)`: ele passa a receber a luz, a sombra e o rebatimento dos pendentes.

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
