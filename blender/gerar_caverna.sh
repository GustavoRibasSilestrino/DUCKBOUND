#!/bin/sh
# Refaz a caverna: 1) esculpe a rocha e os pendentes no Blender, 2) calcula a luz rebatida. Rode na pasta do projeto.
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"; T="${1:-$(cygpath -m "${TEMP:-/tmp}")/duckbound-caverna}"; mkdir -p "$T"
"$B" -b --factory-startup -P blender/caverna_1_malha.py -- "$T" "$PWD/blender/caverna_duckbound.blend" "$PWD/public/modelos/pendentes.glb" $2 && node blender/caverna_2_luz.mjs "$T" public/cenarios/caverna.dat
