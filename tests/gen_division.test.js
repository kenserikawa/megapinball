const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { RAIZ } = require('./util.js');
const { foto } = require('../tools/foto_generador.js');

test('la división del generador no cambia ninguna mesa', () => {
  const esperada = JSON.parse(fs.readFileSync(path.join(RAIZ, 'tests/fixtures/generador_v1.json'), 'utf8'));
  assert.strictEqual(Object.keys(esperada).length, 18);
  assert.deepStrictEqual(foto(), esperada);
});
