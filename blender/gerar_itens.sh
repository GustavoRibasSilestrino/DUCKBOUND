#!/bin/sh
# Deixa leve um GLB gigante (Tripo, Meshy...) e grava em public/modelos. Rode na pasta do projeto.
# uso: sh blender/gerar_itens.sh MODELO.glb NOME TRIANGULOS_POR_PECA ESCALA [junto] [recortes]
#   pedras:  sh blender/gerar_itens.sh "rock collection.glb" pedra 1300 10      -> public/modelos/pedra.glb
#   portal:  sh blender/gerar_itens.sh "portal.glb" portal 26000 11 junto       ("junto" = nao separa em pecas)
#   lanternas: sh blender/gerar_itens.sh "lantern set.glb" lanterna 4000 4.4  (depois renomeie para lanternas.glb)
#   pecas separadas a mao (carrinho, cipo, vitoria): GRUPOS=1 le blender/itens_0_grupos.py, que diz a que peca cada vertice pertence,
#   e "alvos=a:b:c" da os triangulos de cada uma; com LUGAR=lugar a peca guarda onde estava no modelo
#   exemplo: GRUPOS=1 LUGAR=lugar sh blender/gerar_itens.sh "wooden mine cart.glb" carrinho 26000 2.9 grupos alvos=26000:1600
#   cenario da caverna: placa 9000 junto; poste 5000 junto; barril 6000 junto; muro 5000 junto; rochedo 7000 junto; cogumelo 5000; formacao 6000;
#   rede 46000 junto; o fardo usa GRUPOS=1 (a corda de cima sai, o jogo faz a corda ate o teto). O tamanho final de cada um e dado no jogo.
#   pedras e formacao passam depois por blender/pedra_desenho.py, que repinta com cara de desenho; muro e rochedo ficam com a pintura original
#   a entrada da mina e feita por blender/mina_1_objetos.py e o cacador por blender/cacador_rig.py
set -e
M="$1"; N="$2"; Q="$3"; E="$4"; shift 4
P="${BLENDER_PYTHON:-/c/Program Files/Blender Foundation/Blender 5.3/5.3/python/bin/python.exe}"; T="$(cygpath -m "${TEMP:-/tmp}")/duckbound-itens"; mkdir -p "$T"
python blender/itens_0_texturas.py "$M" "$T/$N" 2048
[ -n "$GRUPOS" ] && "$P" blender/itens_0_grupos.py "$M" "$T" "$N" 2048
node blender/itens_1_reduz.mjs "$M" "$T" "$N" "$Q" "$@"
"$P" blender/itens_2_normal.py "$T" "$N" 2048
python blender/itens_2_webp.py "$T" "$N" 2048
node blender/itens_3_glb.mjs "$T" "$N" "$E" "public/modelos/$N.glb" $LUGAR
