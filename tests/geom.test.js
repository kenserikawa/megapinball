const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar, cerca } = require('./util.js');
const { geom } = cargar('geom');

const cuadrado = (cx, cy, l) => [[cx - l / 2, cy - l / 2], [cx + l / 2, cy - l / 2], [cx + l / 2, cy + l / 2], [cx - l / 2, cy + l / 2]];
const casi = (a, b, tol = 1e-9) => a.length === b.length && a.every((v, i) => cerca(v, b[i], tol));

test('transformar2 gira y traslada', () => {
  assert.ok(casi(geom.transformar2([0.01, 0], { pos: [1, 2], giro: 90, espejo: false }), [1, 2.01]));
});

test('transformar2 refleja antes de girar', () => {
  assert.ok(casi(geom.transformar2([0.01, 0], { pos: [0, 0], giro: 0, espejo: true }), [-0.01, 0]));
  assert.ok(casi(geom.transformar2([0.01, 0], { pos: [0, 0], giro: 90, espejo: true }), [0, -0.01]));
});

test('transformar3 conserva z', () => {
  assert.ok(casi(geom.transformar3([0.01, 0, 0.3], { pos: [1, 2], giro: 90, espejo: false }), [1, 2.01, 0.3]));
});

test('distanciaPoligonos', () => {
  assert.ok(cerca(geom.distanciaPoligonos(cuadrado(0, 0, 1), cuadrado(1.5, 0, 1)), 0.5, 1e-9));
  assert.equal(geom.distanciaPoligonos(cuadrado(0, 0, 1), cuadrado(0.5, 0, 1)), 0);
});

test('capsulaCortaPoligono', () => {
  assert.equal(geom.capsulaCortaPoligono([-1, 0], [1, 0], 0.1, cuadrado(0, 0.15, 0.2)), true);
  assert.equal(geom.capsulaCortaPoligono([-1, 0], [1, 0], 0.01, cuadrado(0, 0.15, 0.2)), false);
});

test('antihorario invierte un polígono horario', () => {
  const h = [[0, 0], [0, 1], [1, 1], [1, 0]];
  assert.deepEqual(geom.antihorario(h), [[1, 0], [1, 1], [0, 1], [0, 0]]);
  const a = cuadrado(0, 0, 1);
  assert.deepEqual(geom.antihorario(a), a);
});

test('puntoEnPoligono', () => {
  assert.equal(geom.puntoEnPoligono([0.1, 0.1], cuadrado(0, 0, 1)), true);
  assert.equal(geom.puntoEnPoligono([0.7, 0.1], cuadrado(0, 0, 1)), false);
});

test('masCercanoTriangulo y masCercanoSegmento3', () => {
  assert.ok(casi(geom.masCercanoTriangulo([0.2, 0.2, 1], [0, 0, 0], [1, 0, 0], [0, 1, 0]), [0.2, 0.2, 0]));
  assert.ok(casi(geom.masCercanoTriangulo([2, -1, 0], [0, 0, 0], [1, 0, 0], [0, 1, 0]), [1, 0, 0]));
  assert.ok(casi(geom.masCercanoSegmento3([0.5, 1, 0], [0, 0, 0], [1, 0, 0]), [0.5, 0, 0]));
  assert.ok(cerca(geom.distPuntoSegmento2([0.5, 1], [0, 0], [1, 0]), 1, 1e-12));
});
