const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar, biblioteca } = require('./util.js');
const { macizos, generador, fisica } = cargar('rng', 'geom', 'norma', 'fisica', 'macizos', 'marco', 'tramos', 'ensamblar', 'gen_trazados', 'gen_cadenas', 'gen_prueba', 'generador');
const R = fisica.R_BOLA;

test('detector: dentro, encima y al lado', () => {
  const cuadrado = [[-0.05, -0.05], [0.05, -0.05], [0.05, 0.05], [-0.05, 0.05]];
  const det = macizos.detector([{ id: 'c1', macizos: [{ poligono: cuadrado, alto: 0.04, z0: 0 }] }]);
  assert.equal(det([0, 0, 0.02]), 'c1', 'dentro');
  assert.equal(det([0, 0, 0.04 + R]), null, 'encima');
  assert.equal(det([0.05 + R, 0, 0.02]), null, 'al lado');
  assert.equal(det([0, 0, -0.01]), null, 'debajo');
});

test('detector: respeta z0 de un módulo en el aire y no confunde instancias', () => {
  const tri = [[0, 0], [0.1, 0], [0, 0.1]];
  const det = macizos.detector([
    { id: 'a', macizos: [{ poligono: tri, alto: 0.02, z0: 0.05 }] },
    { id: 'b', macizos: [] },
    { id: 'c' },
  ]);
  assert.equal(det([0.02, 0.02, 0.06]), 'a');
  assert.equal(det([0.02, 0.02, 0.03]), null);
  assert.equal(det([0.09, 0.09, 0.06]), null, 'fuera del triángulo pero dentro de su caja');
});

test('la prueba sin dibujar falla si la bola entra en un macizo', () => {
  const B = biblioteca();
  const mala = JSON.parse(JSON.stringify(B));
  mala.bumper.ficha.macizos = [{ poligono: [[-0.1, -0.1], [0.1, -0.1], [0.1, 0.1], [-0.1, 0.1]], alto: 0.032 }];
  const r = generador.probar(generador.minima(1, 1, mala), mala);
  assert.equal(r.ok, false);
  assert.match(r.motivo, /^bola dentro de bumper_/);
  assert.equal(generador.probar(generador.minima(1, 1, B), B).ok, true);
});
