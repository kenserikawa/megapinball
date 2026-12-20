const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar, cerca } = require('./util.js');
const { marco, fisica, geom } = cargar('geom', 'fisica', 'marco');
const R = fisica.R_BOLA;

function mundoDe(m) {
  const w = fisica.crearMundo({ limites: m.limites });
  for (const c of m.colisionadores) w.anadir(c);
  return w;
}

test('medidas base', () => {
  const m = marco.construir(1, 1);
  const d = m.medidas;
  assert.ok(cerca(d.r, 0.26, 1e-9));
  assert.ok(cerca(d.centroArco[0], 0.024, 1e-9) && cerca(d.centroArco[1], 0.705, 1e-9));
  assert.ok(cerca(d.ymax, 0.985, 1e-9));
  assert.ok(cerca(m.franjas.tiros[0], 0.25, 1e-9) && cerca(m.franjas.tiros[1], 0.58075, 1e-9));
  assert.ok(cerca(m.franjas.alta[1], 0.985, 1e-9));
  assert.ok(cerca(d.reposoBola[0], 0.265, 1e-9) && cerca(d.reposoBola[1], -0.11, 1e-9) && cerca(d.reposoBola[2], 0.0135, 1e-9));
  assert.ok(cerca(d.paredIzq, -0.236, 1e-9) && cerca(d.caraLanzador, 0.236, 1e-9));
});

test('medidas ×1,5', () => {
  const d = marco.construir(1.5, 1.5).medidas;
  assert.ok(cerca(d.r, 0.40, 1e-9));
  assert.ok(cerca(d.ymax, 1.565, 1e-9));
  assert.ok(cerca(d.paredIzq, -0.376, 1e-9) && cerca(d.caraLanzador, 0.376, 1e-9));
});

test('recorta y redondea', () => {
  let m = marco.construir(1.53, 0.9);
  assert.equal(m.fx, 1.5); assert.equal(m.fy, 1);
  m = marco.construir(1.123, 1);
  assert.equal(m.fx, 1.1);
});

test('velocidad del lanzador', () => {
  assert.equal(marco.velocidadLanzador(0), 1.5);
  assert.equal(marco.velocidadLanzador(1), 3.5);
});

test('outlane de 0.028', () => {
  for (const fx of [1, 1.25, 1.5]) {
    const m = marco.construir(fx, 1);
    let cara = -Infinity;
    for (const c of m.colisionadores) {
      if (c.forma !== 'muro') continue;
      const y0 = Math.min(c.a[1], c.b[1]), y1 = Math.max(c.a[1], c.b[1]);
      if (y0 > 0.1 || y1 < 0.1 || y1 === y0) continue;
      const x = c.a[0] + (c.b[0] - c.a[0]) * (0.1 - c.a[1]) / (c.b[1] - c.a[1]);
      if (x < -0.208) cara = Math.max(cara, x + c.grosor / 2);
    }
    assert.ok(cerca(-0.208 - cara, 0.028, 0.001), `fx=${fx}: ${-0.208 - cara}`);
  }
});

test('zona libre convexa y dentro del arco', () => {
  for (const fx of [1, 1.5]) {
    const m = marco.construir(fx, 1.25);
    assert.ok(geom.areaConSigno(m.zonaLibre) > 0);
    assert.ok(geom.puntoEnPoligono([0.024, (m.franjas.tiros[0] + m.franjas.alta[1]) / 2], m.zonaLibre));
    assert.ok(!geom.puntoEnPoligono([m.medidas.carril.xBola, 0.3], m.zonaLibre));
  }
});

test('lanzamiento al arco', () => {
  const m = marco.construir(1, 1);
  const d = m.medidas;
  const w = mundoDe(m);
  w.ponerBola(d.reposoBola, [0, 3.5, 0]);
  let pasoCompuerta = false, enJuego = false, caida = false, perdida = false;
  for (let i = 0; i < 160 && !caida; i++) {
    for (const e of w.avanzar(0.05)) { if (e.tipo === 'caida') caida = true; if (e.tipo === 'perdida') perdida = true; }
    const p = w.bola.p;
    if (p[1] > d.ytopLanzador) pasoCompuerta = true;
    if (pasoCompuerta && p[0] < d.caraLanzador) { if (!enJuego) assert.ok(w.t <= 3, 't=' + w.t); enJuego = true; }
    if (enJuego) assert.ok(!(p[0] > d.caraLanzador + R && p[1] < d.ytopLanzador), 'volvió al carril en t=' + w.t);
  }
  assert.ok(pasoCompuerta && enJuego && caida && !perdida, JSON.stringify({ pasoCompuerta, enJuego, caida, perdida, p: w.bola.p }));
});

test('embudo lleva al outlane', () => {
  const m = marco.construir(1.5, 1);
  const w = mundoDe(m);
  // Por debajo del deflector y por encima del embudo: baja pegada a la pared, el embudo la lleva al outlane.
  w.ponerBola([m.medidas.paredIzq + 0.02, 0.45, R]);
  let xEnOutlane = null, caida = false, perdida = false;
  for (let i = 0; i < 80 && !caida; i++) {
    for (const e of w.avanzar(0.05)) { if (e.tipo === 'caida') caida = true; if (e.tipo === 'perdida') perdida = true; }
    if (w.bola.p[1] < 0.2 && xEnOutlane === null) xEnOutlane = w.bola.p[0];
  }
  assert.ok(caida && !perdida, JSON.stringify(w.bola.p));
  // Sin la zona baja no hay guía de inlane: basta con que el embudo la entregue por dentro de la guía del outlane.
  assert.ok(xEnOutlane > -0.236 && xEnOutlane < 0, 'x al bajar de y=0.2: ' + xEnOutlane);
});
