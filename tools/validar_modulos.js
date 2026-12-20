// Pasa la norma (src/norma.js) a toda la biblioteca y escribe build/modules-report.json.
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
require(path.join(RAIZ, 'src/geom.js'));
const norma = require(path.join(RAIZ, 'src/norma.js'));

const lib = JSON.parse(fs.readFileSync(path.join(RAIZ, 'build/modules-lib.json'), 'utf8'));
const informe = {};
let malos = 0;
for (const [id, m] of Object.entries(lib.modulos)) {
  const errores = norma.validarFicha(m.ficha, m.info);
  if (m.ficha.id !== id) errores.push(`id: la ficha dice «${m.ficha.id}» y la carpeta «${id}»`);
  informe[id] = { errores, partes: Object.keys(m.info.cajas).length };
  if (errores.length) malos++;
  console.log(`${id}: ${errores.length} errores` + (errores.length ? '\n  - ' + errores.join('\n  - ') : ''));
}
fs.writeFileSync(path.join(RAIZ, 'build/modules-report.json'), JSON.stringify(informe, null, 2));
process.exit(malos ? 1 : 0);
