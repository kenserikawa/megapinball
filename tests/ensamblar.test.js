const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar, biblioteca } = require('./util.js');
const { ensamblar, fisica } = cargar('geom', 'norma', 'fisica', 'marco', 'ensamblar');
const R = fisica.R_BOLA;

const B = biblioteca();
const MESA = { fx: 1, fy: 1, orbitas: { izq: false, der: false }, instancias: [{ id: 'zb', modulo: 'zona_baja', pos: [0, 0], giro: 0, espejo: false }], tramos: [] };
const correr = (m, s, paso = 0.05) => { const ev = []; for (let t = 0; t < s - 1e-9; t += paso) ev.push(...m.avanzar(paso)); return ev; };

test('llega al flipper', () => {
  const e = ensamblar.mundo(MESA, B);
  e.mundo.ponerBola([-0.05, 0.5, R]); // entre las slings, sobre la pala izquierda
  const ev = correr(e.mundo, 4);
  assert.ok(ev.some(x => x.tipo === 'paso' && x.nodo === 'zona_izq'), JSON.stringify(ev.map(x => x.tipo + ':' + (x.nodo || ''))));
});

test('retiene con el flipper arriba', () => {
  const e = ensamblar.mundo(MESA, B);
  e.flippers.izq.pulsar(true);
  e.mundo.ponerBola([-0.1855, 0.30, R]); // centro del inlane izquierdo, por encima del poste
  correr(e.mundo, 3);
  const v = e.mundo.bola.v;
  assert.ok(Math.hypot(...v) < 0.05 && e.mundo.bola.p[1] > 0, JSON.stringify(e.mundo.bola));
});

test('golpe desde la zona baja', () => {
  const e = ensamblar.mundo(MESA, B);
  e.flippers.izq.pulsar(true);
  e.mundo.ponerBola([-0.1855, 0.30, R]); // centro del inlane izquierdo, por encima del poste
  correr(e.mundo, 3);
  e.flippers.izq.pulsar(false);
  // la bola rueda desde la base de la pala; se golpea cuando está a 4 cm del eje (como haría un jugador)
  const d = () => Math.hypot(e.mundo.bola.p[0] + 0.09, e.mundo.bola.p[1]);
  let t = 0;
  while (d() < 0.04 && t < 1) { e.mundo.avanzar(0.01); t += 0.01; }
  assert.ok(t < 0.8, 'la bola no sale de la retención: ' + t.toFixed(2) + ' s');
  e.flippers.izq.pulsar(true);
  let vy = 0;
  for (let i = 0; i < 4; i++) { e.mundo.avanzar(0.05); vy = Math.max(vy, e.mundo.bola.v[1]); }
  assert.ok(vy > 1.5, String(vy));
});

test('sin flippers cae', () => {
  const e = ensamblar.mundo(MESA, B);
  e.mundo.ponerBola([0, 0.3, R]);
  const ev = correr(e.mundo, 5);
  assert.ok(ev.some(x => x.tipo === 'caida'));
});

test('el mando mueve todos los flippers de su lado', () => {
  const fs = require('fs'), path = require('path');
  const ficha = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/ficha-buena.json'), 'utf8'));
  ficha.norma = 2; ficha.id = 'un_flipper'; ficha.espejable = true;
  ficha.activos = [{ tipo: 'flipper', id: 'f', mando: 'der', pivote: [0, 0], L: 0.06, r0: 0.0145, r1: 0.0088, alto: 0.024, reposo: 208, arriba: 153.6, nodo: 'anim_f' }];
  const lib = Object.assign({}, B, { un_flipper: { ficha, info: { cajas: {}, colTris: {} } } });
  const mesa = {
    fx: 1, fy: 1, orbitas: { izq: false, der: false }, tramos: [],
    instancias: [
      { id: 'zb', modulo: 'zona_baja', pos: [0, 0], giro: 0, espejo: false },
      { id: 'a', modulo: 'un_flipper', pos: [0.3, 0.6], giro: 0, espejo: false },
      { id: 'b', modulo: 'un_flipper', pos: [-0.3, 0.6], giro: 0, espejo: true },
    ],
  };
  const e = ensamblar.mundo(mesa, lib);
  assert.deepEqual(Object.keys(e.flippers).sort(), ['a:f', 'b:f', 'der', 'izq']);
  assert.deepEqual(e.porMando.der.map(f => f.clave).sort(), ['a:f', 'der']);
  assert.deepEqual(e.porMando.izq.map(f => f.clave).sort(), ['b:f', 'izq']);
  const { juego } = cargar('rng', 'tramos', 'generador', 'juego');
  const j = juego.crear(mesa, lib);
  const f = j.ensamblado.flippers;
  const sube = () => { for (let i = 0; i < 20; i++) j.avanzar(0.01); };
  j.pulsar('der', true); sube();
  assert.ok(f.der.on && f['a:f'].on && !f.izq.on && !f['b:f'].on);
  assert.equal(f['a:f'].angulo, f['a:f'].arriba);
  j.pulsar('der', false); j.pulsar('izq', true); sube();
  assert.ok(!f.der.on && !f['a:f'].on && f.izq.on && f['b:f'].on);
});

test('ensamblar acepta mesas sin acoples ni cadenas y monta los desvíos de cada colocado', () => {
  const e = ensamblar.mundo(MESA, B);
  assert.deepEqual(Object.keys(e.mundo.desvios), []);
});
