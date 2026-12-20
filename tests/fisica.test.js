const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar, cerca } = require('./util.js');
const { fisica } = cargar('geom', 'fisica');
const R = fisica.R_BOLA;
const LIM = { xmin: -1, xmax: 1, ymin: -1, ymax: 2 };
const cuadrado = (cx, cy, l) => [[cx - l / 2, cy - l / 2], [cx + l / 2, cy - l / 2], [cx + l / 2, cy + l / 2], [cx - l / 2, cy + l / 2]];
const muro = (y = 0.3, material = 'plastico') => ({ forma: 'muro', a: [-0.1, y], b: [0.1, y], grosor: 0.004, z0: 0, alto: 0.04, material, instancia: null });
const correr = (m, s, paso = 0.05) => { const ev = []; for (let t = 0; t < s - 1e-9; t += paso) ev.push(...m.avanzar(paso)); return ev; };

test('rueda pendiente abajo', () => {
  const m = fisica.crearMundo({ limites: LIM });
  m.ponerBola([0, 0.5, R]);
  correr(m, 1.0);
  assert.ok(cerca(m.bola.v[1], -0.7932, 0.016), String(m.bola.v[1]));
  assert.ok(cerca(m.bola.p[2], R, 0.0005), String(m.bola.p[2]));
});

test('rebota en plástico', () => {
  const m = fisica.crearMundo({ limites: LIM });
  m.anadir(muro());
  m.ponerBola([0, 0.25, R], [0, 1, 0]);
  correr(m, 0.1, fisica.PASO);
  assert.ok(m.bola.v[1] >= -0.62 && m.bola.v[1] <= -0.48, String(m.bola.v[1]));
});

test('no atraviesa a 6 m/s', () => {
  const m = fisica.crearMundo({ limites: LIM });
  m.anadir(muro());
  m.ponerBola([0, 0.2, R], [0, 6, 0]);
  for (let i = 0; i < 240; i++) { m.avanzar(fisica.PASO); assert.ok(m.bola.p[1] < 0.3, `paso ${i}: ${m.bola.p[1]}`); }
});

test('dt enorme (foco 1)', () => {
  const m = fisica.crearMundo({ limites: LIM });
  m.anadir(muro());
  m.ponerBola([0, 0.2, R], [0, 6, 0]);
  m.avanzar(0.5);
  assert.ok(m.t <= 0.05 + 1e-9, String(m.t));
  assert.ok(m.bola.p[1] < 0.3);
});

test('cilindro de goma', () => {
  const m = fisica.crearMundo({ limites: LIM });
  m.anadir({ forma: 'cilindro', c: [0, 0.3], r: 0.02, z0: 0, alto: 0.03, material: 'goma', instancia: null });
  m.ponerBola([0, 0.2, R], [0, 1, 0]);
  let vmin = 0;
  for (let i = 0; i < 180; i++) { m.avanzar(fisica.PASO); vmin = Math.min(vmin, m.bola.v[1]); }
  const g = fisica.MATERIALES.goma, e1 = g.e / (1 + 1 / g.caida);
  assert.ok(cerca(-vmin, e1, 0.06), String(vmin));
});

test('la goma devuelve menos cuanto más fuerte llega la bola', () => {
  const vuelta = v0 => {
    const m = fisica.crearMundo({ limites: LIM });
    m.anadir({ forma: 'cilindro', c: [0, 0.3], r: 0.02, z0: 0, alto: 0.03, material: 'goma', instancia: null });
    m.ponerBola([0, 0.2, R], [0, v0, 0]);
    // justo antes y justo después del choque (la gravedad acelera luego la bola hacia −Y)
    for (let i = 0; i < 400; i++) {
      const antes = m.bola.v[1];
      m.avanzar(fisica.PASO);
      if (antes > 0 && m.bola.v[1] < 0) return -m.bola.v[1] / antes;
    }
    return 0;
  };
  const lenta = vuelta(0.5), rapida = vuelta(3);
  assert.ok(lenta > 0.65, 'a 0,5 m/s devuelve ' + lenta.toFixed(2));
  assert.ok(rapida < 0.6, 'a 3 m/s devuelve ' + rapida.toFixed(2));
});

test('plataforma de triángulos', () => {
  const m = fisica.crearMundo({ limites: LIM });
  const z = 0.05, a = [-0.1, 0.4, z], b = [0.1, 0.4, z], c = [0.1, 0.6, z], d = [-0.1, 0.6, z];
  m.anadir({ forma: 'triangulos', tris: [...a, ...b, ...c, ...a, ...c, ...d], material: 'plastico', instancia: null });
  m.ponerBola([0, 0.5, z + R]);
  for (let i = 0; i < 4; i++) { m.avanzar(0.05); assert.ok(cerca(m.bola.p[2], z + R, 0.001), String(m.bola.p[2])); }
  correr(m, 1.5);
  assert.ok(m.bola.p[2] < 0.03, String(m.bola.p[2]));
});

test('raíles de cápsula', () => {
  const m = fisica.crearMundo({ limites: LIM });
  for (const x of [0.009, -0.009]) m.anadir({ forma: 'capsula', a: [x, 0.8, 0.05], b: [x, 0.2, 0.02], r: 0.0016, material: 'metal', instancia: null });
  m.ponerBola([0, 0.7, 0.045 + 0.0121]);
  correr(m, 0.3);
  assert.ok(Math.abs(m.bola.p[0]) < 0.003, String(m.bola.p[0]));
  assert.ok(m.bola.p[2] > 0.02 + 0.010, String(m.bola.p[2]));
  assert.ok(m.bola.p[1] < 0.69);
});

test('agujero', () => {
  const m = fisica.crearMundo({ limites: LIM, agujeros: [cuadrado(0, 0.3, 0.05)] });
  m.ponerBola([0, 0.36, R], [0, -0.3, 0]);
  correr(m, 0.5);
  assert.ok(m.bola.p[2] < 0, String(m.bola.p[2]));
});

test('perdida', () => {
  const m = fisica.crearMundo({ limites: LIM });
  m.ponerBola([0, 0.5, R], [0, 0, 3]);
  const ev = correr(m, 0.5);
  assert.ok(ev.some(e => e.tipo === 'perdida'));
  assert.equal(m.bola.activa, false);
});

test('determinista', () => {
  const hacer = () => {
    const m = fisica.crearMundo({ limites: LIM });
    m.anadir(muro(0.0));
    m.anadir({ forma: 'cilindro', c: [0.03, 0.3], r: 0.02, z0: 0, alto: 0.03, material: 'goma', instancia: null });
    m.ponerBola([0.01, 0.6, R], [0.2, -0.5, 0]);
    correr(m, 2.0, 1 / 60);
    return m.bola.p;
  };
  assert.deepEqual(hacer(), hacer());
});

test('un choque rasante no hace botar la bola', () => {
  // la bola rueda por el suelo hacia una cara que sube 6°: debe seguirla, no saltar
  const m = fisica.crearMundo({ limites: LIM });
  const a = 6 * Math.PI / 180, L = 0.2;
  const q = (x, y) => [x, y, Math.max(0, (y - 0.5) * Math.tan(a))];
  m.anadir({ forma: 'triangulos', tris: [...q(-0.1, 0.5), ...q(0.1, 0.5), ...q(0.1, 0.5 + L), ...q(-0.1, 0.5), ...q(0.1, 0.5 + L), ...q(-0.1, 0.5 + L)], material: 'plastico' });
  m.ponerBola([0, 0.4, R], [0, 3, 0]);
  let vzMax = 0;
  for (let i = 0; i < 0.08 * 1200; i++) { m.avanzar(fisica.PASO); vzMax = Math.max(vzMax, m.bola.v[2] - Math.tan(a) * m.bola.v[1]); }
  assert.ok(vzMax < 0.03, `bota a ${vzMax.toFixed(3)} m/s sobre la pendiente`);
});
