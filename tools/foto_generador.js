// Foto del generador: para fx, fy en {1, 1.25, 1.5} y semillas {1, 2}, la salida de candidata() y
// {ok, motivo} de probar(). Sirve de red de la división de generador.js (tests/gen_division.test.js).
// Uso: node tools/foto_generador.js   (escribe tests/fixtures/generador_v1.json)
const fs = require('fs');
const path = require('path');
const { cargar, biblioteca, RAIZ } = require('../tests/util.js');

const PB = cargar('rng', 'geom', 'norma', 'fisica', 'macizos', 'marco', 'tramos', 'ensamblar', 'gen_trazados', 'gen_prueba', 'generador');

function foto() {
  const B = biblioteca();
  const out = {};
  for (const fx of [1, 1.25, 1.5]) for (const fy of [1, 1.25, 1.5]) for (const s of [1, 2]) {
    const m = PB.generador.candidata(fx, fy, s, B);
    const clave = fx + 'x' + fy + '-' + s;
    if (m.fallo) { out[clave] = { mesa: m, prueba: null }; continue; }
    const { ok, motivo } = PB.generador.probar(m, B);
    out[clave] = { mesa: m, prueba: { ok, motivo } };
  }
  return JSON.parse(JSON.stringify(out));
}

module.exports = { foto };
if (require.main === module) {
  const f = foto();
  fs.writeFileSync(path.join(RAIZ, 'tests/fixtures/generador_v1.json'), JSON.stringify(f, null, 1) + '\n');
  console.log(Object.keys(f).length + ' mesas');
}
