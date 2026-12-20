// Las piezas que llenan la mesa (src/gen_adornos.js): no tocan los tiros, dejan pasar la bola y se pueden quitar.
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar, biblioteca } = require('./util.js');
const PB = cargar('rng', 'geom', 'norma', 'fisica', 'macizos', 'marco', 'tramos', 'ensamblar', 'gen_trazados', 'gen_cadenas', 'gen_prueba', 'gen_adornos', 'generador', 'retos', 'reglas');
const { generador, genAdornos, geom: G } = PB;
const B = biblioteca();
const TAMANOS = [[1, 1], [1.25, 1.25], [1.5, 1.5], [1, 1.5], [1.5, 1]];
const MESAS = TAMANOS.flatMap(([fx, fy]) => Array.from({ length: 8 }, (_, i) => generador.candidata(fx, fy, i + 1, B))).filter(m => !m.fallo);
const moduloDe = (m, id) => m.instancias.find(i => i.id === id).modulo;

test('las mesas llevan piezas nuevas, y todas salen alguna vez', () => {
  // v5: en las mesas anchas fallan más candidatas (un tiro más de base); 2026-12-20: 28 de 40
  assert.ok(MESAS.length >= 25, `solo ${MESAS.length} mesas`);
  const vistos = new Set(MESAS.flatMap(m => m.adornos.map(a => moduloDe(m, a.id))));
  for (const id of ['cripta', 'bumper_caldero', 'sling_lateral', 'diana_suelta', 'poste_goma', 'pentagrama_suelo', ...Object.keys(genAdornos.DECORADO)]) assert.ok(vistos.has(id), id + ' no sale');
  for (const m of MESAS) assert.ok(m.adornos.length >= 3, `${m.codigo}: ${m.adornos.length} adornos`);
});

test('quitar los adornos devuelve la mesa sin este paso: tiros, rampas y cadenas no cambian', () => {
  for (const m of MESAS) {
    const copia = JSON.stringify(m);
    assert.deepEqual(genAdornos.quitar(m), generador.candidata(m.fx, m.fy, m.semilla, B, { adornos: false }), m.codigo);
    assert.equal(JSON.stringify(m), copia, 'quitar no cambia la mesa dada');
  }
});

test('un cambio de pieza conserva la boca, la huella y la altura', () => {
  for (const [nuevo, { de }] of Object.entries(genAdornos.CAMBIOS)) {
    const a = B[nuevo].ficha, b = B[de].ficha;
    for (const k of ['huella', 'puertos', 'agujeros', 'altura_max', 'giro', 'franjas']) assert.deepEqual(a[k], b[k], `${nuevo}: ${k}`);
  }
});

test('entre una pieza nueva y las paredes, las guías y las demás piezas cabe la bola', () => {
  const D = 2 * PB.fisica.R_BOLA;
  for (const m of MESAS) {
    const e = PB.ensamblar.mundo(m, B);
    const paredes = e.marco.colisionadores.concat(...m.tramos.map(t => PB.tramos.colisionadores(t))).filter(w => w.forma === 'muro' && (w.z0 || 0) < D);
    for (const a of m.adornos) {
      const c = e.colocados[a.id];
      if (a.antes || !c.colisionadores.length) continue;
      for (const w of paredes) assert.ok(G.distSegmentoPoligono(w.a, w.b, c.huella) - w.grosor / 2 > D, `${m.codigo}: ${a.id} junto a una pared`);
      for (const o of Object.values(e.colocados)) if (o.id !== a.id && o.clase !== 'marco' && o.nivel !== 'aire') assert.ok(G.distanciaPoligonos(c.huella, o.huella) > D, `${m.codigo}: ${a.id} junto a ${o.id}`);
    }
  }
});

test('generar() intenta varias combinaciones antes de quitarlo todo', () => {
  const m = MESAS.find(x => x.adornos.length >= 6), l = genAdornos.intentos(m);
  assert.equal(l[0], m);
  assert.equal(l.length, 5);
  for (const q of l.slice(1, 4)) assert.ok(q.adornos.length > 0 && q.adornos.length < m.adornos.length);
  assert.equal(l[4].adornos.length, 0);
  assert.deepEqual(genAdornos.intentos(l[4]), [l[4]]);
});

test('puntos: el tirachinas, la diana suelta y el caldero', () => {
  const mesa = { codigo: 'X', generador: 4, cadenas: [], instancias: [{ id: 'sling_lateral_1', modulo: 'sling_lateral' }, { id: 'diana_suelta_1', modulo: 'diana_suelta' }, { id: 'bumper_1', modulo: 'bumper_caldero' }, { id: 'bumper_2', modulo: 'bumper' }] };
  const plan = { tiros: [], retos: [], altar: null, multiplicador: null, ojo: null, frenesi: { bumpers: ['bumper_1', 'bumper_2'], spinner: null } };
  const { VALORES } = PB.reglas;
  for (const [instancia, nodo, puntos] of [['sling_lateral_1', undefined, VALORES.sling], ['diana_suelta_1', 'anim_diana_sola', VALORES.diana], ['bumper_1', 'anim_cap', VALORES.caldero], ['bumper_2', 'anim_cap', VALORES.bumper]]) {
    const r = PB.reglas.crear({ mesa, plan, almacen: null });
    r.empezar();
    r.eventos([{ tipo: 'lanzamiento', t: 0 }, { tipo: 'golpe', t: 1, instancia, nodo, v: [0, 1, 0] }]);
    assert.equal(r.estado.puntos, puntos, instancia);
  }
});

// La semilla tiene que usar el filtro: se busca de nuevo si cambian la física o el generador (2026-12-21, goma que
// devuelve menos cuanto más fuerte llega: la 126 dejó de usarlo; la 100 lo usa en 3 mesas).
test('el filtro de un lanzamiento suelto no aprueba una mesa: generar() solo da mesas que pasan la prueba entera', async () => {
  const { genPrueba, generador } = globalThis.PB, pasos = genPrueba.pasos, vistas = [];
  genPrueba.pasos = function* (mesa, b, solo = null) { const r = yield* pasos(mesa, b, solo); vistas.push({ mesa, solo, ok: r.ok, n: r.lanzamientos.ok, tiros: r.tiros.length }); return r; };
  let mesa;
  try { mesa = await generador.generar({ fx: 1.5, fy: 1.25, semilla: 100, biblioteca: B }); } finally { Object.assign(genPrueba, { pasos }); }
  const sueltos = vistas.filter(v => v.solo !== null);
  assert.ok(sueltos.length > 0, 'la semilla 100 ya no usa el filtro: hace falta otra');
  for (const v of sueltos) assert.ok(v.n <= 1 && v.tiros === 0);
  // la mesa elegida no tiene por qué ser la última que se prueba: la de sin adornos se mira antes y se guarda
  const ids = m => m.instancias.map(i => i.id).join(), entera = vistas.find(v => v.solo === null && v.ok && ids(v.mesa) === ids(mesa));
  assert.ok(entera, 'la mesa elegida no ha pasado la prueba entera');
  assert.equal(entera.n, genPrueba.LANZAMIENTOS);
  assert.ok(generador.probar(mesa, B).ok);
});
