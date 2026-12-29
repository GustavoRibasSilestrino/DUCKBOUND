#!/bin/sh
# Refaz o pato inteiro: malha -> texturas -> rig + animacoes do Mixamo (blender/mixamo, fora do git: a licenca nao deixa redistribuir os FBX). Uso: sh blender/gerar_pato.sh PASTA_TEMP
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"; T="$1"; R="$(pwd -W 2>/dev/null || pwd)"
"$B" -b --factory-startup -P blender/pato_1_malha.py -- "$T" &&
"$B" -b --factory-startup -P blender/pato_2_texturas.py -- "$T" "$T/tex" &&
"$B" -b --factory-startup -P blender/pato_3_rig.py -- "$T" "$T/tex" "$R/blender/pato_duckbound.blend" "$R/public/modelos/pato.glb" "$R/blender/mixamo" "$T/anim"
