const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar } = require('./util.js');
const { rng } = cargar('rng');

test('misma semilla, misma secuencia', () => {
  const a = rng.crear(48213), b = rng.crear(48213);
  for (let i = 0; i < 100; i++) assert.equal(a.siguiente(), b.siguiente());
});

test('siguiente en [0,1) y entero con extremos incluidos', () => {
  const r = rng.crear(1);
  const vistos = new Set();
  for (let i = 0; i < 2000; i++) {
    const x = r.siguiente();
    assert.ok(x >= 0 && x < 1);
    vistos.add(r.entero(2, 4));
  }
  assert.deepEqual([...vistos].sort(), [2, 3, 4]);
});

test('normalizarSemilla', () => {
  assert.equal(rng.normalizarSemilla('48213'), 48213);
  assert.equal(rng.normalizarSemilla(48213.7), 48213);
  assert.equal(rng.normalizarSemilla(-5), 5);
  assert.equal(rng.normalizarSemilla(2 ** 40 + 3), 3);
  assert.equal(rng.normalizarSemilla('calavera'), rng.normalizarSemilla('calavera'));
  assert.ok(Number.isInteger(rng.normalizarSemilla('calavera')));
  assert.equal(rng.normalizarSemilla(''), null);
  assert.equal(rng.normalizarSemilla('   '), null);
});

test('derivar da semillas distintas y estables', () => {
  assert.notEqual(rng.derivar(7, 1), rng.derivar(7, 2));
  assert.equal(rng.derivar(7, 1), rng.derivar(7, 1));
});

test('elegirPeso respeta los pesos', () => {
  const r = rng.crear(3);
  let a = 0;
  for (let i = 0; i < 1000; i++) if (r.elegirPeso(['a', 'b'], x => (x === 'a' ? 3 : 1)) === 'a') a++;
  assert.ok(a > 680 && a < 820, String(a));
});

test('una semilla numérica enorme también es estable (foco 4)', () => {
  const { rng } = globalThis.PB;
  for (const txt of ['9'.repeat(400), '-' + '7'.repeat(320), '1e400']) {
    const a = rng.normalizarSemilla(txt), b = rng.normalizarSemilla(txt);
    assert.ok(Number.isInteger(a) && a >= 0 && a < 4294967296, `${txt.slice(0, 12)}… → ${a}`);
    assert.equal(a, b);
  }
  assert.notEqual(rng.normalizarSemilla('9'.repeat(400)), rng.normalizarSemilla('9'.repeat(401)));
});
