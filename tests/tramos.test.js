const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar } = require('./util.js');
const { tramos, marco, fisica, geom } = cargar('geom', 'norma', 'fisica', 'marco', 'tramos');
const R = fisica.R_BOLA;
const MARCO = marco.construir(1, 1, { orbitas: { izq: false, der: false } });
const CTX = { colocados: [], tramos: [], marco: MARCO };

// tramo recto de a a b, con puntos cada 0.01
function linea(a, b) {
  const n = Math.max(1, Math.round(geom.len3(geom.sub3(b, a)) / 0.01));
  return Array.from({ length: n + 1 }, (_, i) => a.map((v, k) => v + (b[k] - v) * i / n));
}
const DESDE = { pos: [0, 0.28, 0.03], dir: [0, 1, 0.3] };
const HASTA = { pos: [-0.186, 0.19, 0.008], dir: [0, -1, -0.2] };
// La «via» del plan giraba con radio 0.045 arriba y bajaba a 2.8 cm del suelo a 0.10 del final; esta
// abre la curva (radio ~0.1) y baja más tarde (el plan permite ajustar la via antes que las reglas).
const VIA = [[-0.01, 0.60, 0.09], [-0.04, 0.69, 0.10], [-0.11, 0.72, 0.10], [-0.18, 0.69, 0.10], [-0.21, 0.60, 0.09], [-0.208, 0.40, 0.065], [-0.205, 0.33, 0.055]];
function rampaValida() {
  const puntos = tramos.trazar({ desde: DESDE, hasta: HASTA, via: VIA });
  let cambio = 0;
  puntos.forEach((p, i) => { if (p[2] > puntos[cambio][2]) cambio = i; });
  return { id: 'r1', tipo: 'rampa', desde: { instancia: 'ent', puerto: 'salida' }, hasta: { instancia: 'zb', puerto: 'retorno_izq_alto' }, puntos, cambio };
}

test('trazar respeta extremos', () => {
  const p = tramos.trazar({ desde: DESDE, hasta: HASTA, via: VIA });
  assert.deepEqual(p[0], DESDE.pos);
  assert.deepEqual(p[p.length - 1], HASTA.pos);
  for (let i = 1; i < p.length; i++) {
    const d = geom.len3(geom.sub3(p[i], p[i - 1]));
    assert.ok(Math.abs(d - 0.01) <= 0.002, `separación ${d} en ${i}`);
  }
});

test('comprobar detecta', () => {
  const sube = { id: 'a', tipo: 'rampa', desde: {}, hasta: { caida: [0, 0] }, puntos: linea([0, 0.3, 0.04], [0, 0.5, 0.14]) };
  assert.ok(tramos.comprobar(sube, CTX).some(m => /pendiente/.test(m)));
  const alto = { id: 'b', tipo: 'alambre', desde: {}, hasta: { caida: [0, 0] }, puntos: [...linea([0, 0.3, 0.10], [0, 0.6, 0.15]), ...linea([0, 0.6, 0.15], [0, 0.9, 0.15]).slice(1)] };
  assert.ok(tramos.comprobar(alto, CTX).some(m => /0\.135/.test(m)));
  const curva = { id: 'c', tipo: 'alambre', desde: {}, hasta: { caida: [0, 0] }, puntos: Array.from({ length: 48 }, (_, i) => [0.03 * Math.cos(i / 3), 0.6 + 0.03 * Math.sin(i / 3), 0.08]) };
  assert.ok(tramos.comprobar(curva, CTX).some(m => /radio/.test(m)));
  const bajo = { id: 'd', tipo: 'alambre', desde: {}, hasta: { caida: [0, 0] }, puntos: linea([0, 0.3, 0.02], [0, 0.7, 0.02]) };
  assert.ok(tramos.comprobar(bajo, CTX).some(m => /0\.035/.test(m)));
  const otro = { id: 'e', tipo: 'alambre', desde: {}, hasta: { caida: [0, 0] }, puntos: linea([-0.2, 0.5, 0.06], [0.2, 0.5, 0.06]) };
  const cruza = { id: 'f', tipo: 'alambre', desde: {}, hasta: { caida: [0, 0] }, puntos: linea([0, 0.3, 0.07], [0, 0.7, 0.07]) };
  assert.ok(tramos.comprobar(cruza, { ...CTX, tramos: [otro] }).some(m => /separación/.test(m)));
});

test('tipos de puerto compatibles', () => {
  const col = (tipo) => ({ id: 'm' + tipo, puertos: [{ id: 'p', tipo, sentido: 'entrada', pos: [0, 0.4, 0], dir: [0, 1, 0] }], huella: [], alturaMax: 0 });
  const t = { id: 'g', tipo: 'alambre', desde: { instancia: 'malambre', puerto: 'p' }, hasta: { instancia: 'mrampa', puerto: 'p' }, puntos: linea([0, 0.4, 0.05], [0, 0.6, 0.05]) };
  const ctx = { ...CTX, colocados: [col('alambre'), col('rampa')] };
  assert.ok(tramos.comprobar(t, ctx).some(m => /incompatibles/.test(m)));
});

test('una rampa válida pasa', () => {
  assert.deepEqual(tramos.comprobar(rampaValida(), CTX), []);
});

test('la bola recorre la rampa', () => {
  const t = rampaValida();
  const m = fisica.crearMundo({ limites: { xmin: -1, xmax: 1, ymin: -1, ymax: 2 }, agujeros: [] });
  for (const k of tramos.colisionadores(t)) m.anadir(k);
  const d = geom.norm3(DESDE.dir);
  m.ponerBola([DESDE.pos[0], DESDE.pos[1], DESDE.pos[2] + R], geom.esc3(DESDE.dir, 1.8));
  const ev = [];
  for (let i = 0; i < 400 && !ev.some(e => e.tipo === 'paso' && e.nodo === 'fin'); i++) ev.push(...m.avanzar(0.01));
  assert.ok(ev.some(e => e.tipo === 'paso' && e.nodo === 'fin' && e.instancia === 'r1'), JSON.stringify(m.bola) + ' ' + d);
});

test('guía de suelo: muros a los lados', () => {
  const t = { id: 'g1', tipo: 'guia_suelo', lado: 'ambos', desde: {}, hasta: { caida: [0, 0] }, puntos: linea([0, 0.3, 0], [0, 0.6, 0]) };
  const muros = tramos.colisionadores(t).filter(c => c.forma === 'muro');
  const xs = [...new Set(muros.map(c => c.a[0].toFixed(3)))].sort();
  assert.deepEqual(xs, ['-0.020', '0.020']);
  const solo = tramos.colisionadores({ ...t, lado: 'izq' }).filter(c => c.forma === 'muro');
  assert.ok(solo.length && solo.every(c => c.a[0] < 0));
});

test('sobre una guía de suelo hace falta más separación (sus muros miden 0.04)', () => {
  const guia = { id: 'g', tipo: 'guia_suelo', lado: 'ambos', desde: {}, hasta: { caida: [0, 0] }, puntos: linea([-0.2, 0.5, 0], [0.2, 0.5, 0]) };
  const alto = z => ({ id: 'a', tipo: 'alambre', desde: {}, hasta: { caida: [0, 0] }, puntos: linea([0, 0.3, z], [0, 0.7, z]) });
  assert.ok(tramos.comprobar(alto(0.045), { ...CTX, tramos: [guia] }).some(m => /separación/.test(m)));
  assert.deepEqual(tramos.comprobar(alto(0.055), { ...CTX, tramos: [guia] }), []);
});

test('el fin de una guía de suelo cubre todo el canal', () => {
  // en una órbita la bola va pegada a la pared exterior: hasta 0.048 de la línea de la guía (×1, lado
  // del lanzador, donde el arco pasa por encima del carril); por el lado del muro, como mucho a 0.0045
  const ca = [0.024, 0.925], rho = 0.262, puntos = [];
  for (let k = 0; k <= 20; k++) { const a = (40 * k / 20) * Math.PI / 180; puntos.push([ca[0] + rho * Math.cos(a), ca[1] + rho * Math.sin(a), 0]); }
  const t = { id: 'g', tipo: 'guia_suelo', lado: 'izq', puntos };
  const s = tramos.colisionadores(t).find(c => c.forma === 'sensor' && c.nodo === 'fin');
  const u = puntos[20], a = 40 * Math.PI / 180;
  for (const off of [-0.0045, 0, 0.0265, 0.048]) {
    const p = [u[0] + off * Math.cos(a), u[1] + off * Math.sin(a)];
    const l = geom.rot2([p[0] - s.c[0], p[1] - s.c[1]], -(s.giro || 0)); // a ejes del sensor
    assert.ok(Math.abs(l[0]) <= s.medias[0] && Math.abs(l[1]) <= s.medias[1], `desvío ${off}`);
  }
});
