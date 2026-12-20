// Utilidades compartidas por las pruebas de Node.
const path = require('path');
const fs = require('fs');

const RAIZ = path.join(__dirname, '..');

function cargar(...nombres) {
  for (const n of nombres) require(path.join(RAIZ, 'src', n + '.js'));
  return globalThis.PB;
}

function biblioteca() {
  const j = JSON.parse(fs.readFileSync(path.join(RAIZ, 'build/modules-lib.json'), 'utf8'));
  const b = {};
  for (const [id, m] of Object.entries(j.modulos)) b[id] = { ficha: m.ficha, info: m.info };
  return b;
}

const cerca = (a, b, tol) => Math.abs(a - b) <= tol;

// Mesas con flippers laterales para las pruebas que necesitan una (la mesa con la propiedad se busca, nunca se cita
// su código: cambia con los parámetros del generador). Candidatas con los laterales siempre intentados, que pasan
// la prueba de tiros, tamaño a tamaño y con las semillas 1..60 en orden (medido en la tarea 4 de flippers
// laterales: de 90 candidatas, semillas 1..10 en los 9 tamaños, 36 llevan lateral y 31 de ellas pasan `probar`; la
// pareja completa solo sale en 3 de las semillas 11..80 de 4 tamaños, la primera con 1.50×1.25). Sin 1.50×1.00, donde no
// cabe ninguno (CABE). Cada candidata se genera una sola vez por proceso.
const TAMANOS_LATERALES = [[1.5, 1.25], [1.25, 1.5], [1.5, 1.5], [1.25, 1], [1.25, 1.25], [1, 1.5], [1, 1.25], [1, 1]];
const generadas = new Map();
function* mesasConLaterales(PB, B) {
  for (const [fx, fy] of TAMANOS_LATERALES) for (let semilla = 1; semilla <= 60; semilla++) {
    const clave = `${fx}x${fy}-${semilla}`;
    if (!generadas.has(clave)) {
      const m = PB.generador.candidata(fx, fy, semilla, B, { laterales: true });
      generadas.set(clave, !m.fallo && m.instancias.some(i => i.modulo === 'flipper_lateral') && PB.generador.probar(m, B).ok ? m : null);
    }
    if (generadas.get(clave)) yield generadas.get(clave);
  }
}
// La primera mesa con laterales que cumple pred (o null).
function mesaConLaterales(PB, B, pred) {
  for (const m of mesasConLaterales(PB, B)) if (pred(m)) return m;
  return null;
}

module.exports = { RAIZ, cargar, biblioteca, cerca, mesasConLaterales, mesaConLaterales };
