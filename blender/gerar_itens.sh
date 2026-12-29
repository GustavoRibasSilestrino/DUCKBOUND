#!/bin/sh
# Deixa leve um GLB gigante (Tripo, Meshy...) e grava em public/modelos. Rode na pasta do projeto.
# uso: sh blender/gerar_itens.sh MODELO.glb NOME TRIANGULOS_POR_PECA ESCALA [junto]
#   pedras:  sh blender/gerar_itens.sh "rock collection.glb" pedra 1300 10      -> public/modelos/pedra.glb
#   portal:  sh blender/gerar_itens.sh "portal.glb" portal 26000 11 junto       ("junto" = nao separa em pecas)
set -e
P="${BLENDER_PYTHON:-/c/Program Files/Blender Foundation/Blender 5.3/5.3/python/bin/python.exe}"; T="$(cygpath -m "${TEMP:-/tmp}")/duckbound-itens"; mkdir -p "$T"
python blender/itens_0_texturas.py "$1" "$T/$2" 2048
node blender/itens_1_reduz.mjs "$1" "$T" "$2" "$3" $5
"$P" blender/itens_2_normal.py "$T" "$2" 2048
python blender/itens_2_webp.py "$T" "$2" 2048
node blender/itens_3_glb.mjs "$T" "$2" "$4" "public/modelos/$2.glb"
