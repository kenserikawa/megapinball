// La regla de los escalones de la matriz (tests/muestreo.js), sin generar ninguna mesa.
const test = require('node:test');
const assert = require('node:assert/strict');
const { ESCALONES, escalon, porEscalones } = require('./muestreo.js');
const MIN = 0.10;

test('los escalones son 20, 40, 60, 100 y 200 semillas', () => {
  assert.deepEqual(ESCALONES, [20, 40, 60, 100, 200]);
});

test('verde en cuanto lleva el mínimo más 2 mesas; si no, sigue', () => {
  for (const [n, justo] of [[20, 4], [40, 6], [60, 8], [100, 12]]) {
    assert.equal(escalon(justo, n, MIN), 'verde', `${justo} de ${n}`);
    assert.equal(escalon(justo - 1, n, MIN), 'sigue', `${justo - 1} de ${n}`);
    assert.equal(escalon(0, n, MIN), 'sigue', `0 de ${n}`);
    assert.equal(escalon(n - 1, n, MIN), 'verde', `${n - 1} de ${n}`);
  }
});

test('con 200 semillas decide el mínimo justo', () => {
  assert.equal(escalon(20, 200, MIN), 'verde');
  assert.equal(escalon(19, 200, MIN), 'rojo');
  assert.equal(escalon(0, 200, MIN), 'rojo');
  assert.equal(escalon(199, 200, MIN), 'verde');
});

test('«en todas» pide más semillas, y solo es rojo si sale también en todas las añadidas', () => {
  for (const n of [20, 40, 60, 100]) assert.equal(escalon(n, n, MIN), 'sigue', `${n} de ${n}`);
  assert.equal(escalon(200, 200, MIN), 'rojo');
});

// Una casilla de mentira por cada lista de aciertos: sale en las mesas cuyo número (desde 1) cumple la condición.
const CASILLAS = {
  holgada: s => s % 2 === 0,             // 10 de 20
  justa: s => s % 8 === 0,               // 2 de 20, 5 de 40, 7 de 60, 12 de 100
  siempre: () => true,
  casiSiempre: s => s !== 33,            // 20 de 20, 39 de 40
  rara: s => s % 20 === 0,               // 1 de 20 … 10 de 200
  soloAlPrincipio: s => s <= 4,          // 4 de 20, y después nunca más
};
async function decide(...ids) {
  const pedidas = [];
  const r = await porEscalones(ids, MIN, async (id, n) => {
    pedidas.push(n);
    return Array.from({ length: n }, (_, i) => i + 1).filter(CASILLAS[id]).length;
  });
  return Object.assign(r, { hasta: Math.max(...pedidas) });
}

test('sin casillas justas no se añade ninguna semilla', async () => {
  const r = await decide('holgada');
  assert.deepEqual(r.casillas, { holgada: { k: 10, n: 20, que: 'verde' } });
  assert.deepEqual(r.subidas, []);
  assert.equal(r.hasta, 20);
});

test('solo se sube por las casillas justas, y las demás se quedan con las semillas con las que se decidieron', async () => {
  const r = await decide('holgada', 'justa', 'casiSiempre', 'soloAlPrincipio');
  assert.deepEqual(r.casillas, {
    holgada: { k: 10, n: 20, que: 'verde' },
    justa: { k: 12, n: 100, que: 'verde' },
    casiSiempre: { k: 39, n: 40, que: 'verde' },
    // con 100 semillas sería el 4 %, pero ya estaba decidida con 20
    soloAlPrincipio: { k: 4, n: 20, que: 'verde' },
  });
  // de qué escalón se subió y por qué casillas
  assert.deepEqual(r.subidas, [
    { n: 20, por: [{ id: 'justa', k: 2 }, { id: 'casiSiempre', k: 20 }] },
    { n: 40, por: [{ id: 'justa', k: 5 }] },
    { n: 60, por: [{ id: 'justa', k: 7 }] },
  ]);
  assert.equal(r.hasta, 100);
});

test('lo raro y lo que sale en todas acaban en rojo con 200', async () => {
  const r = await decide('rara', 'siempre');
  assert.deepEqual(r.casillas, { rara: { k: 10, n: 200, que: 'rojo' }, siempre: { k: 200, n: 200, que: 'rojo' } });
  assert.deepEqual(r.subidas.map(x => x.n), [20, 40, 60, 100]);
});
