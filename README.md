# DUCKBOUND

Jogo de plataforma 3D com um pato xerife. Começa na entrada desabada de uma mina: dali em diante o chão é só o rio, e o pato atravessa a caverna de pedra em pedra, com um caçador de rede na mão no caminho. O portal no fundo leva ao oásis. Roda no navegador (Three.js + Vite).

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
| Espaço | pular; no ar, só mais um pulo; segurar plana enquanto houver fôlego |
| F ou clique | soltar o QUACK (a tecla se troca no painel, em Controles) |
| Mouse | olhar em volta; a roda aproxima e afasta |
| G (ou L) | painel de gráficos e controles |
| R | voltar ao último ponto salvo |

No controle: X (PlayStation) ou A (Xbox) pula e plana, quadrado ou X solta o QUACK, R2 corre, alavancas andam e olham. No celular, alavanca e botões na tela.

## A fase da caverna

| Perigo | Como funciona | Como sair |
| --- | --- | --- |
| Rio | a correnteza leva o pato de volta para o começo; saindo da água o pulo é um só | pedras baixas de resgate |
| Vitórias-régias | poucas e longe do caminho; todas seguram o pato, mas cedem no meio, dobram e afundam em cerca de um segundo; quem sobe nelas vindo do rio está encharcado e só dá um pulo, sem planar | pisar e pular logo |
| Pedras do teto | estalactites que se soltam quando o pato passa e pedras que caem de tempos em tempos; o alvo no chão avisa antes | sair do alvo; o QUACK quebra a pedra no ar |
| Redes enroladas no teto | tremem meio segundo e caem em cima de quem passa | sair de baixo, ou QUACK |
| Fardos de rede | pendurados por uma corda, balançam atravessados nos pulos | esperar o ritmo; o QUACK os joga longe por alguns segundos |
| Rolos de esteira | caem um atrás do outro no meio dos vãos | olhar o círculo de sombra |
| Laje rachada e laje pêndulo | uma cai depois de um segundo e meio, a outra não para | não parar nela; pular no tempo certo |
| Caçador | leva quase um segundo para virar e mais dois e meio para girar a rede, mira onde o pato vai estar e joga | desviar, pisar nele ou acertar o QUACK: fica tonto por 8 s |
| Paredão | alto demais para o pulo duplo | fazer a rede do caçador cair nas quatro estacas: ela vira cama elástica |

Preso na rede, aperte pular bem rápido; se o tempo acabar, o pato volta ao último lampião aceso. São 25 bicos de ouro. A rota, as estacas e os pontos salvos estão em `src/mundo/fase.js`, a posição e o ritmo de cada armadilha no topo de `src/jogo/armadilhas.js`, e as pedras que caem no topo de `src/jogo/pedras.js`. O salão do portal, no fim, não tem armadilha nem caçador. O pano das redes (que cai, envolve o corpo e estica nas estacas) é simulado em `src/jogo/pano.js`.

## Telas

A tela inicial usa a arte em `public/arte/abertura.webp` (sem as palavras) e o menu fica por cima da pedra, cada palavra na sua imagem: New Game começa do zero (e pede confirmação se houver jogo salvo), Load Game continua de onde parou, Options abre o painel e Quit fecha a aba ou, quando o navegador não deixa, para o jogo e se despede. Funciona com mouse, setas e Enter, controle e toque; no celular as palavras viram tábuas grandes. No painel, "Voltar para a tela inicial" traz o menu de volta.

O jogo salva sozinho no navegador (`src/jogo/progresso.js`): o lugar, o último ponto salvo e os bicos recolhidos em cada mapa.

Quem é pego vê `public/hud/capturado.webp`. O ícone do site são os arquivos `favicon.ico`, `icone-*.png` e `apple-touch-icon.png` em `public/`.

## Gráficos

O jogo já abre com os gráficos prontos, e cada lugar (caverna e oásis) tem o seu padrão em `src/config.js`: `PADRAO` é a base e `LUGARES` guarda o que muda em cada um. O painel (tecla G) ajusta tudo ao vivo, e "Voltar ao padrão do jogo" desfaz.

| Efeito | Onde está |
| --- | --- |
| Pendentes: luz, balanço, tremor da chama, sombras e luz rebatida | `src/render/pendentes.js` |
| Ruído procedural (pedra, caverna, areia, relva, madeira) | `src/render/ruido.js` |
| Normal map, roughness e oclusão | `src/render/ruido.js` e `src/render/materiais.js` |
| Céu em HDRI, que também ilumina o oásis | `src/render/ceu.js`, `public/ceu/` |
| Água turquesa e transparente, com rede de luz no fundo, brilhos miúdos e reflexo planar | `src/render/agua.js` |
| Pedras com cara de desenho: luz em degraus e um contorno bem fraquinho, igual em todas | `src/render/contorno.js` |
| Paredes: a parede de pedra enviada, costurada num ladrilho que repete e esculpida na malha | `src/render/materiais.js`; o ladrilho (`public/texturas/`) é feito por `blender/parede_1_assa.mjs` e `parede_2_webp.py` |
| Grama que deita com o pato, o pouso, o QUACK e as pedras que caem | `src/mundo/relva.js` |
| Traço de quadrinho: balão QUACK, ondas do grito, coroa e vagas do mergulho | `src/render/desenho.js` |
| Malhas leves para longe, sombra e reflexo; folhas iluminadas por vértice | `src/render/leve.js` |
| Partículas: poeira na luz, mariposas, goteiras, vaga-lumes | `src/render/particulas.js` |
| Luz volumétrica, névoa, motion blur, bloom, color grading e suavizador temporal | `src/render/pipeline.js` |

O padrão é a qualidade alta (no celular, a escolha é automática). A imagem sai sempre na resolução da tela: a cena é desenhada com menos pixels, até onde a placa aguenta 60 quadros por segundo, e o suavizador temporal junta os últimos quadros para não serrilhar. Os níveis estão em `src/config.js`.

## Os lugares

| Lugar | Código | Cenário |
| --- | --- | --- |
| Caverna | `src/mundo/caverna.js` | `blender/caverna_duckbound.blend`; `blender/gerar_caverna.sh` esculpe a rocha e calcula a luz rebatida |
| Buraco no teto, com o sol laranja e o céu azul | `src/mundo/buraco.js` (céu), `solB` em `src/render/pendentes.js` (sol e sombra) | `BURACO` e `SOL` em `blender/caverna_1_malha.py` (tamanho, lugar e direção); cor e força em `blender/caverna_2_luz.mjs` |
| Entrada da mina | `src/mundo/mina.js` | `public/modelos/mina.glb` (peças feitas em `blender/mina_1_objetos.py`) e `carrinho.glb` |
| Plantas, vitórias-régias, musgo e cristais | `src/mundo/flora.js` | `cipo.glb` e `vitoria.glb`; o resto é montado no código |
| Pedras do caminho, placas penduradas e pedras que caem | `src/mundo/rochedos.js` | `rochedo.glb`, um modelo só para todas |
| Placa, postes, barris, cogumelos, muros, formações de pedra e o esqueleto no fundo do lago | `src/mundo/enfeites.js` | `placa`, `poste`, `barril`, `cogumelo`, `muro`, `formacao` e `esqueleto` em `public/modelos/` |
| Lanternas | `src/mundo/lanternas.js` | `public/modelos/lanternas.glb`, 15 peças; `PECA` em `caverna.js` diz qual vai em cada ponto de luz |
| Oásis | `src/mundo/oasis.js` e `src/mundo/mapa.js` | montado no código, com as pedras e os cactos em `public/modelos/` |

## Colocar um modelo novo

1. Modelos de IA costumam vir com milhões de triângulos. `blender/gerar_itens.sh` separa as peças, reduz, refaz o normal map e grava um `.glb` leve em `public/modelos/`. Os originais ficam fora do repositório.
2. No código, `modelo('nome')` carrega o arquivo e `espalha(...)` posiciona as cópias (`src/mundo/itens.js`).
   Para tirar partes do original (árvores, base, fundo), use os recortes `fora`, `chao` e `fundo`; o exemplo da mina está em `gerar_itens.sh`.
3. Se for pedra, `python blender/pedra_desenho.py ENTRADA.glb SAIDA.glb PALETA` repinta com cara de desenho (paletas `quente`, `ardosia` e `original`). Rode sempre a partir da versão que ainda não foi pintada.
4. Na caverna, passe o material por `acende(...)`: ele passa a receber a luz, a sombra e o rebatimento dos pendentes.

## O pato no Blender

O arquivo de trabalho é `blender/pato_duckbound.blend` (Blender 5.3): corpo de 115 mil triângulos montado com as peças enviadas (roupa, bico, mão e pernas), texturas de 4096, esqueleto com o bico articulado e 15 animações. De longe, na sombra e no reflexo o jogo usa versões mais leves da mesma malha.

| Animação | Origem | Quando toca |
| --- | --- | --- |
| Parado, Olhar | Mixamo: Breathing Idle, Looking Around | sem se mexer |
| Andar, Correr, Disparar | Mixamo: Walking, Running, Fast Run | conforme a velocidade |
| Costas | Mixamo: Slow Jog Backwards | só S |
| Pular, Cair, Pousar | Mixamo: Jumping Up, Falling Idle, Landing | no ar e ao tocar o chão |
| Nadar, Boiar | Mixamo: Swimming, Treading Water | no lago |
| Levantar | Mixamo: Zombie Stand Up | depois de um tombo alto e ao recomeçar |
| Festa | Mixamo: Victory | todos os bicos de ouro |
| Atacar | feita à mão | QUACK: pulinho, braços e pernas esticados para trás e bico aberto |
| Planar | feita à mão | segurando o pulo no ar |

Os scripts que geram tudo estão em `blender/` (`gerar_pato.sh`). Os arquivos `.fbx` originais do Mixamo não ficam no repositório, porque a licença não permite redistribuí-los: baixe em mixamo.com com os nomes acima e coloque em `blender/mixamo/`.
