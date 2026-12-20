#!/usr/bin/env bash
# Regenera el modelo de la mesa a partir de pinball.sculta.
#   build/pinball.glb          escena completa (glTF binario, Y arriba, metros)
#   build/pinball-data.js      el mismo GLB en base64, para abrir index.html con file://
#   build/preview_*.png        vistas de estudio de Sculta
#   build/eval.log             informe de estanqueidad por pieza
set -euo pipefail
cd "$(dirname "$0")"

SCULTA=vendor/sculta/target/release/sculta
if [ ! -x "$SCULTA" ]; then
  cargo build --release --manifest-path vendor/sculta/Cargo.toml
fi

mkdir -p build
# Las rampas de alambre se generan como literales (Sculta limita las llamadas a macros).
python3 tools/gen_wires.py
"$SCULTA" eval --strict --critique --scene --out build/pinball.glb pinball.sculta > build/eval.log
"$SCULTA" render --scene --size 1000 --view top --out build/preview_top.png pinball.sculta > /dev/null
"$SCULTA" render --scene --size 900 --view iso --out build/preview_iso.png pinball.sculta > /dev/null
{ printf 'window.PINBALL_GLB_B64="'; base64 -w0 build/pinball.glb; printf '";\n'; } > build/pinball-data.js

head -n 1 build/eval.log
echo "Piezas estancas: $(grep -c 'WT=ok NM=0' build/eval.log)"
ls -lh build
