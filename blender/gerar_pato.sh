#!/bin/sh
# Refaz o pato a partir das pecas enviadas (escultura do corpo, roupa, bico, mao, perna normal e perna esticada).
# O arquivo de trabalho e blender/pato_duckbound.blend: para mexer no pato, abra ele. Isto aqui e o caminho completo, da escultura ate o jogo.
# uso: MODELOS=PASTA_DOS_GLB sh blender/gerar_pato.sh PASTA_TEMP
#   PASTA_TEMP/novo precisa ter as pecas ja lidas: pato/abre_glb.py (le o GLB gigante sem o Blender), pato/a_extrai.py + pato/rotula.py (corpo), pato/bico_fecha.py (bico), pato/casca.py e pato/estrela2.py
# blender/mixamo fica fora do git: a licenca nao deixa redistribuir os FBX.
set -e
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"; P="${BLENDER_PYTHON:-/c/Program Files/Blender Foundation/Blender 5.3/5.3/python/bin/python.exe}"; T="$1"; R="$(pwd -W 2>/dev/null || pwd)"
cp blender/pato/*.py "$T/novo/"; cd "$T/novo"
"$P" pele.py; "$B" -b --factory-startup -P baixa.py -- "$T" pele; "$B" -b --factory-startup -P pecas_uv.py -- "$T"
"$B" -b --factory-startup -P assa.py -- "$T" roupa bico mao estrela pele chapeu perna esticada
"$B" -b --factory-startup -P sombra.py -- "$T"; "$P" texturas.py; python para_png.py
cd "$R"; "$B" -b --factory-startup -P blender/pato_3_rig.py -- "$T/novo" "$T/novo/tex" "$R/blender/pato_duckbound.blend" "$R/public/modelos/pato.glb" "$R/blender/mixamo"
