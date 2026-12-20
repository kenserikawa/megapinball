const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar, biblioteca, mesaConLaterales } = require('./util.js');
const PB = cargar('rng', 'geom', 'norma', 'fisica', 'macizos', 'marco', 'tramos', 'ensamblar', 'gen_trazados', 'gen_cadenas', 'gen_prueba', 'generador', 'juego', 'retos');
const B = biblioteca();

const muestra = [];
const porCodigo = {};
// muestra amplia de la revisión final: las 30 primeras de fx × fy × semillas 21..24, más dos mesas citadas
const amplia = [];
test.before(async () => {
  const pares = [];
  for (const fx of [1, 1.25, 1.5]) for (const fy of [1, 1.25, 1.5]) for (const semilla of [1, 2]) pares.push([fx, fy, semilla]);
  // 1.50×1.50-3: la añadió la v3 como la mesa con dos rampas; la prueba del nombre del blanco ya la busca (mesas())
  pares.push([1.5, 1.5, 5], [1.5, 1.0, 2], [1.5, 1.5, 3]);
  for (const [fx, fy, semilla] of pares) {
    const m = await PB.generador.generar({ fx, fy, semilla, biblioteca: B });
    if (!porCodigo[m.codigo]) { porCodigo[m.codigo] = m; muestra.push(m); }
  }
  const otros = [];
  for (const fx of [1, 1.25, 1.5]) for (const fy of [1, 1.25, 1.5]) for (const semilla of [21, 22, 23, 24]) otros.push([fx, fy, semilla]);
  otros.splice(30);
  otros.push([1.5, 1.5, 7], [1.5, 1.25, 5]);
  for (const [fx, fy, semilla] of otros) {
    const m = await PB.generador.generar({ fx, fy, semilla, biblioteca: B });
    if (!porCodigo[m.codigo]) { porCodigo[m.codigo] = m; amplia.push(m); }
  }
});
// Las pruebas que necesitan una mesa con una propiedad la buscan en vez de citar su código, que cambia con los
// parámetros del generador (ruling de flippers laterales, tarea 3): primero en la muestra y la muestra amplia y, si no
// está, en estas mesas de más, que se generan solo si hacen falta y siempre en este orden. Medido en la tarea 3: entre
// las 48 primeras hay 6 con dos rampas (la primera, la 5.ª).
const MAS = Array.from({ length: 12 }, (_, i) => 25 + i).flatMap(s => [[1.5, 1.5, s], [1.5, 1.25, s], [1.25, 1.5, s], [1.5, 1, s]]);
const mas = [];
async function* mesas() {
  yield* muestra;
  yield* amplia;
  for (let i = 0; i < MAS.length; i++) {
    if (i === mas.length) { const [fx, fy, semilla] = MAS[i]; mas.push(await PB.generador.generar({ fx, fy, semilla, biblioteca: B })); }
    yield mas[i];
  }
}

test('plan determinista', () => {
  for (const m of muestra) assert.deepEqual(PB.retos.preparar(m, B), PB.retos.preparar(m, B));
});

test('un dato por tiro, dificultad 1..5', () => {
  let hay = 0;
  for (const m of muestra) {
    const p = PB.retos.preparar(m, B), col = PB.ensamblar.mundo(m, B).colocados;
    assert.equal(p.tiros.length, m.tiros.length);
    p.tiros.forEach((t, k) => {
      hay++;
      const q = m.tiros[k], pu = col[q.instancia].puertos.find(x => x.id === q.puerto);
      assert.equal(t.k, k);
      assert.equal(t.instancia, q.instancia);
      assert.equal(t.modulo, col[q.instancia].modulo);
      assert.equal(t.flipper, q.flipper);
      assert.ok(Number.isInteger(t.dificultad) && t.dificultad >= 1 && t.dificultad <= 5, `${m.codigo} tiro ${k}: ${t.dificultad}`);
      assert.ok(Math.abs(Math.hypot(t.dir[0], t.dir[1]) - 1) < 1e-6);
      assert.deepEqual(t.pos, [pu.pos[0], pu.pos[1]]);
      assert.equal(typeof t.nombre, 'string');
      assert.ok(t.nombre.length > 0);
    });
  }
  assert.ok(hay > 10);
});

test('tiro desde el flipper de un módulo (un lateral)', () => {
  const m = mesaConLaterales(PB, B, x => x.tiros.some(t => /^flipper_lateral_\d+:lat$/.test(t.flipper))), p = PB.retos.preparar(m, B);
  const k = m.tiros.findIndex(t => /^flipper_lateral_\d+:lat$/.test(t.flipper));
  assert.equal(p.tiros[k].flipper, m.tiros[k].flipper);
  assert.ok(p.tiros[k].dificultad >= 2, 'el flipper de módulo suma 1 a una base de al menos 1');
});

test('spinner acoplado: la entrada es el spinner', async () => {
  let m = null;
  for await (const x of mesas()) if (x.tiros.some(t => x.instancias.find(i => i.id === t.instancia).modulo === 'spinner')) { m = x; break; }
  assert.ok(m, 'ninguna mesa con un tiro de entrada en un spinner');
  const p = PB.retos.preparar(m, B), t = p.tiros.find(u => u.modulo === 'spinner');
  assert.equal(m.instancias.find(i => i.id === t.instancia).modulo, 'spinner');
  assert.ok(t.dificultad >= 2);
  assert.equal(p.frenesi.spinner, m.instancias.find(i => i.modulo === 'spinner').id);
});

test('altar: captura del tiro más fácil o, sin capturas, el tiro más fácil', () => {
  let conCaptura = 0;
  for (const m of muestra) {
    const p = PB.retos.preparar(m, B);
    if (!m.tiros.length) { assert.equal(p.altar, null); continue; }
    const exp = k => { const c = m.cadenas.find(c => c.tiro === k && c.destino.expulsion); return c ? c.destino.expulsion : null; };
    const blancos = deBlancos(p.tiros);   // el altar, en el tiro de menor k de su blanco
    const capt = blancos.filter(t => exp(t.k));
    const pool = capt.length ? capt : blancos;
    const t = pool.reduce((a, b) => (b.dificultad < a.dificultad ? b : a));
    if (capt.length) { conCaptura++; assert.deepEqual(p.altar, { tiro: t.k, instancia: exp(t.k), captura: true }); }
    else assert.deepEqual(p.altar, { tiro: t.k, instancia: t.instancia, captura: false });
  }
  assert.ok(conCaptura > 0);
});

test('multiplicador y ojo', () => {
  let calles = 0, diana = 0;
  for (const m of muestra) {
    const p = PB.retos.preparar(m, B);
    const tiene = mod => m.instancias.some(i => i.modulo === mod);
    if (tiene('calles_superiores')) { calles++; assert.equal(p.multiplicador.fuente, 'calles'); assert.equal(p.multiplicador.instancia, m.instancias.find(i => i.modulo === 'calles_superiores').id); }
    else if (p.multiplicador) { diana++; assert.equal(p.multiplicador.fuente, 'diana'); assert.equal(m.instancias.find(i => i.id === p.multiplicador.instancia).modulo, 'diana'); }
    if (p.ojo) {
      assert.ok(m.instancias.some(i => i.id === p.ojo.instancia && i.modulo === p.ojo.modulo));
      assert.ok(!p.multiplicador || p.multiplicador.instancia !== p.ojo.instancia, 'el ojo no es la diana del multiplicador');
    }
    assert.deepEqual(p.frenesi.bumpers, m.instancias.filter(i => i.modulo === 'bumper' || i.modulo === 'bumper_caldero').map(i => i.id));
    assert.ok(Array.isArray(p.retos));
  }
  assert.ok(calles + diana > 0);
});

test('nombre del blanco', async () => {
  // el lado de un tiro, según la x de su boca: a más de 0.05 del centro de la mesa, izquierda o derecha; si no, central
  const lado = (t, xc) => (t.pos[0] < xc - 0.05 ? 'izquierda' : t.pos[0] > xc + 0.05 ? 'derecha' : 'central');
  const ladosDistintos = (ts, m) => { const xc = PB.ensamblar.mundo(m, B).marco.medidas.xc; return new Set(ts.map(t => lado(t, xc))).size === ts.length; };
  // la primera mesa con un spinner, la primera con varias calaveras cada una sola en su lado y la primera con dos rampas
  // en lados distintos
  let spinner = null, calaveras = null, rampas = null;
  for await (const m of mesas()) {
    const p = PB.retos.preparar(m, B), de = id => p.tiros.filter(t => t.modulo === id);
    if (!spinner && de('spinner').length) spinner = { m, ts: de('spinner') };
    if (!calaveras && de('scoop_calavera').length >= 2 && ladosDistintos(de('scoop_calavera'), m)) calaveras = { m, ts: de('scoop_calavera') };
    if (!rampas && de('rampa_entrada').length === 2 && ladosDistintos(de('rampa_entrada'), m)) rampas = { m, ts: de('rampa_entrada') };
    if (spinner && calaveras && rampas) break;
  }
  assert.ok(spinner && calaveras && rampas, `ninguna mesa con ${[[spinner, 'spinner'], [calaveras, 'calaveras en lados distintos'], [rampas, 'dos rampas']].filter(([x]) => !x).map(([, n]) => n).join(', ')}`);
  for (const t of spinner.ts) assert.equal(t.nombre, 'el spinner', spinner.m.codigo);
  for (const t of calaveras.ts) assert.ok(/^la calavera( izquierda| central| derecha)?$/.test(t.nombre), `${calaveras.m.codigo}: ${t.nombre}`);
  assert.equal(rampas.ts.length, 2);
  for (const t of rampas.ts) assert.ok(/^la rampa (izquierda|central|derecha)$/.test(t.nombre), `${rampas.m.codigo}: ${t.nombre}`);
});

test('mesa mínima: sin tiros ni altar', () => {
  const p = PB.retos.preparar(PB.generador.minima(1, 1, B), B);
  assert.deepEqual(p.tiros, []); assert.equal(p.altar, null); assert.deepEqual(p.retos, []);
  assert.ok(Array.isArray(p.frenesi.bumpers));
});

test('preparar tarda menos de 300 ms con el abanico ya memorizado', () => {
  for (const m of muestra) PB.retos.preparar(m, B);
  for (const m of muestra) {
    const t0 = performance.now();
    PB.retos.preparar(m, B);
    const ms = performance.now() - t0;
    assert.ok(ms < 300, `${m.codigo}: ${ms.toFixed(0)} ms`);
  }
});

// Un tiro por blanco (dos tiros con la misma instancia son un solo blanco): el de menor k.
const deBlancos = tiros => tiros.filter((t, i) => tiros.findIndex(u => u.instancia === t.instancia) === i);

// ---- La fórmula de la dificultad, recontada aparte (sin usar el código de retos.js).
const dSeg = (p, a, b) => {
  const ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - ex * t, p[1] - a[1] - ey * t);
};
const rayosDe = (m, flipper) => {
  // la previa (0.01–0.07 s) y la traza (desde 0.08 s) forman un solo recorrido
  if (flipper === 'izq' || flipper === 'der') return PB.generador.abanico(B, flipper).map(k => ({ traza: k.previa.concat(k.traza) }));
  const [id, act] = flipper.split(':'), ins = m.instancias.find(i => i.id === id);
  return PB.generador.abanicoLocal(B, ins.modulo, ins.giro, ins.espejo).filter(k => k.flipper === act)
    .map(k => ({ traza: k.previa.concat(k.traza).map(q => [q[0] + ins.pos[0], q[1] + ins.pos[1], q[2], q[3]]) }));
};
const contar = (rayos, pu, conCono) => rayos.filter(r => {
  for (let i = 0; i + 1 < r.traza.length; i++) {
    const a = r.traza[i], b = r.traza[i + 1];
    if (dSeg(pu.pos, a, b) >= pu.ancho / 2) continue;
    const q = Math.hypot(pu.pos[0] - a[0], pu.pos[1] - a[1]) <= Math.hypot(pu.pos[0] - b[0], pu.pos[1] - b[1]) ? a : b;
    if (conCono && pu.cono) {
      const ang = (Math.atan2(q[3], q[2]) * 180 / Math.PI - pu.cono[0] + 720) % 360;
      if (ang > (pu.cono[1] - pu.cono[0] + 720) % 360 + 1e-9) continue;
    }
    return true;
  }
  return false;
}).length;

test('dificultad: tolerancia recontada, cono y los +1, contra el valor esperado a mano', () => {
  let conCono = 0, conExtra = 0, sinExtra = 0, spinners = 0, deModulo = 0;
  for (const m of muestra) {
    const p = PB.retos.preparar(m, B), col = PB.ensamblar.mundo(m, B).colocados;
    for (const t of p.tiros) {
      const q = m.tiros[t.k], pu = col[q.instancia].puertos.find(x => x.id === q.puerto);
      if (pu.cono) conCono++;
      const tol = Math.max(1, contar(rayosDe(m, q.flipper), pu, true));
      let esperada = 5 - Math.min(4, tol);
      const extra = m.cadenas.filter(c => c.tiro === t.k).some(c => PB.genPrueba.intermedios(c) > 0 ||
        (c.destino.instancia && c.destino.instancia !== 'zb' && col[c.destino.instancia].flippers.length > 0));
      if (extra) { esperada++; conExtra++; } else sinExtra++;
      if (t.modulo === 'spinner') { esperada++; spinners++; }
      if (q.flipper.includes(':')) { esperada++; deModulo++; }
      assert.equal(t.dificultad, Math.max(1, Math.min(5, esperada)), `${m.codigo} tiro ${t.k}`);
    }
  }
  assert.ok(conCono > 0 && conExtra > 0 && sinExtra > 0 && spinners > 0 && deModulo > 0, 'la muestra cubre cada término');
});

test('cono: filtra los rayos cuya velocidad queda fuera', () => {
  const rayos = PB.generador.abanico(B, 'izq');
  // Un puerto sintético sobre un punto de la traza del rayo central, con el cono alrededor de su velocidad.
  const r = rayos[5], q = r.traza[Math.floor(r.traza.length / 2)];
  const ang = Math.atan2(q[3], q[2]) * 180 / Math.PI;
  const pu = { pos: [q[0], q[1], 0], ancho: 0.02 };
  assert.ok(PB.retos.rayoPasa(r, pu), 'sin cono, pasa');
  assert.ok(PB.retos.rayoPasa(r, Object.assign({ cono: [ang - 10, ang + 10] }, pu)), 'cono que la contiene');
  assert.ok(!PB.retos.rayoPasa(r, Object.assign({ cono: [ang + 90, ang + 170] }, pu)), 'cono que la excluye');
  assert.ok(!PB.retos.rayoPasa(r, Object.assign({ cono: [ang - 170, ang - 90] }, pu)), 'cono por el otro lado');
  assert.ok(PB.retos.rayoPasa(r, Object.assign({ cono: [ang + 350, ang + 370] }, pu)), 'cono que cruza 0/360');
});

test('alcanzable: la huella de otra instancia que tapa la traza lo anula', () => {
  const m = muestra.find(mm => mm.instancias.some(i => i.modulo === 'diana' && PB.retos.alcanzable(i, PB.ensamblar.mundo(mm, B).colocados, B)));
  assert.ok(m, 'hay una diana alcanzable en la muestra');
  const col = PB.ensamblar.mundo(m, B).colocados;
  const ins = m.instancias.find(i => i.modulo === 'diana' && PB.retos.alcanzable(i, col, B));
  assert.equal(PB.retos.alcanzable(ins, col, B), true);
  // Una instancia ajena cuya huella cubre toda la mesa: la traza se recorta en su primer punto.
  const tapa = Object.assign({}, col[ins.id], { id: 'tapa', modulo: 'tapa', colisionadores: [], huella: [[-5, -5], [5, -5], [5, 5], [-5, 5]] });
  assert.equal(PB.retos.alcanzable(ins, Object.assign({}, col, { tapa }), B), false);
  // La zona baja (zb) no recorta aunque cubra todo.
  const zbGrande = Object.assign({}, col.zb, { huella: tapa.huella });
  assert.equal(PB.retos.alcanzable(ins, Object.assign({}, col, { zb: zbGrande }), B), true);
  // La propia huella de la instancia tampoco recorta.
  const propia = Object.assign({}, col[ins.id], { huella: tapa.huella });
  assert.equal(PB.retos.alcanzable(ins, Object.assign({}, col, { [ins.id]: propia }), B), true);
});

// ---- Lista de retos (tarea 3)
const retosDe = m => PB.retos.preparar(m, B).retos;
const tirosDe = r => r.pasos.filter(p => p.tiro !== undefined).map(p => p.tiro);
// Los flippers que tiran al blanco del tiro k.
const flippersDe = (m, k) => m.tiros.filter(t => t.instancia === m.tiros[k].instancia).map(t => t.flipper);
// Flippers distintos (por la definición): hay un flipper de a y otro de b que no son el mismo.
const distintos = (m, a, b) => flippersDe(m, a).some(fa => flippersDe(m, b).some(fb => fa !== fb));
// ¿La cadena de a deja la bola donde algún flipper de b la recoge? (recontado aparte)
const verificado = (m, a, b) => {
  const fbs = flippersDe(m, b);
  return m.cadenas.filter(c => c.tiro === a).some(c => {
    const d = c.destino;
    if (!d.instancia) return false;
    if (d.instancia === 'zb') return fbs.some(fb => (/^retorno_izq_/.test(d.puerto) && fb === 'izq') || (/^retorno_der_/.test(d.puerto) && fb === 'der'));
    return fbs.some(fb => fb.startsWith(d.instancia + ':'));
  });
};
// Una mesa con solo los n primeros tiros (preparar solo lee tiros y cadenas por índice).
const recortada = (m, n) => Object.assign({}, m, { tiros: m.tiros.slice(0, n), cadenas: m.cadenas.filter(c => c.tiro < n) });

test('retos deterministas y con id estables', () => {
  for (const m of muestra) {
    const a = retosDe(m), b = retosDe(m);
    assert.deepEqual(a, b);
    assert.equal(new Set(a.map(r => r.id)).size, a.length, `${m.codigo}: ids repetidos`);
  }
  assert.deepEqual(PB.retos.FACTOR, { combo: 1, ritual: 1.3, cadena: 1.2, maldito: 1.5, espiral: 1, ojo: 1 });
  assert.equal(PB.retos.NOMBRES.maldito, 'Tiro maldito');
});

test('de 3 a 6 retos; siempre combo, ritual y maldito', () => {
  for (const m of muestra) {
    assert.ok(m.tiros.filter(t => t.flipper === 'izq' || t.flipper === 'der').length >= 2, `${m.codigo}: la muestra tiene al menos 2 tiros de los flippers de abajo`);
    const rs = retosDe(m), tipos = rs.map(r => r.tipo);
    assert.equal(rs.length, Math.min(6, blancosDe(m) + 1), m.codigo);
    assert.ok(rs.length >= 3 && rs.length <= 6, m.codigo);
    for (const t of ['combo', 'ritual', 'maldito']) assert.ok(tipos.includes(t), `${m.codigo}: falta ${t}`);
    for (const t of ['cadena', 'espiral', 'ojo']) assert.ok(tipos.filter(x => x === t).length <= 1);
  }
});

test('los retos solo nombran tiros e instancias de la mesa', () => {
  const tipos = new Set();
  for (const m of muestra) {
    const ids = new Set(m.instancias.map(i => i.id));
    for (const r of retosDe(m)) {
      tipos.add(r.tipo);
      assert.ok(r.pasos.length > 0);
      for (const p of r.pasos) {
        assert.ok(['tiro', 'cadena', 'vueltas', 'golpe'].includes(p.clase));
        if (p.tiro !== undefined) assert.ok(Number.isInteger(p.tiro) && p.tiro >= 0 && p.tiro < m.tiros.length);
        if (p.instancia !== undefined) assert.ok(ids.has(p.instancia), `${m.codigo}: ${p.instancia}`);
        if (p.clase === 'cadena') { assert.equal(typeof p.otraRama, 'boolean'); assert.ok(m.cadenas.some(c => c.tiro === p.tiro)); }
        if (p.clase === 'vueltas') { assert.equal(p.cuantas, 20); assert.equal(m.instancias.find(i => i.id === p.instancia).modulo, 'spinner'); }
        if (p.clase === 'golpe') assert.ok(p.nodo === null || /^anim_diana_[012]$/.test(p.nodo));
      }
      assert.equal(typeof r.nombre, 'string');
      assert.ok(r.id.startsWith(r.tipo));
    }
  }
  assert.ok(tipos.has('cadena') && tipos.has('espiral') && tipos.has('ojo'), 'la muestra cubre los tipos opcionales: ' + [...tipos]);
});

test('formas de cada tipo', () => {
  for (const m of muestra) {
    const p = PB.retos.preparar(m, B);
    for (const r of p.retos) {
      if (r.tipo === 'combo') {
        assert.equal(r.pasos.length, 2);
        const [a, b] = tirosDe(r);
        assert.notEqual(a, b);
        assert.equal(r.id, `combo-${a}-${b}`);
        assert.ok(r.pasos.every(s => s.clase === 'tiro'));
      } else r.ventana === null || assert.fail(r.id + ': ventana solo en combo');
      if (r.tipo === 'ritual') {
        const t = tirosDe(r);
        assert.equal(t.length, 3);
        assert.equal(r.id, `ritual-${t.join('-')}`);
        if (blancosDe(m) >= 3) assert.equal(new Set(t).size, 3);
      }
      if (r.tipo === 'cadena') {
        const k = r.pasos[0].tiro;
        assert.equal(r.id, `cadena-${k}`);
        assert.ok(r.pasos.every(s => s.tiro === k));
        assert.equal(r.pasos[0].otraRama, false);
        if (r.pasos.length === 2) { assert.equal(r.pasos[1].otraRama, true); assert.ok(m.cadenas.some(c => c.tiro === k && c.rama)); }
        else assert.ok(m.cadenas.some(c => c.tiro === k && (PB.genPrueba.intermedios(c) > 0 || (c.destino.instancia && c.destino.instancia !== 'zb') || c.destino.expulsion)));
      }
      if (r.tipo === 'espiral') {
        assert.equal(r.id, 'espiral');
        assert.deepEqual(r.pasos, [{ clase: 'vueltas', instancia: p.frenesi.spinner, cuantas: 20 }]);
      }
      if (r.tipo === 'ojo') {
        assert.equal(r.id, 'ojo');
        assert.ok(p.ojo);
        const esperado = p.ojo.modulo === 'ojo_foso'
          ? [null, null, null].map(nodo => ({ clase: 'golpe', instancia: p.ojo.instancia, nodo }))
          : [0, 1, 2].map(i => ({ clase: 'golpe', instancia: p.ojo.instancia, nodo: 'anim_diana_' + i }));
        assert.deepEqual(r.pasos, esperado);
      }
    }
  }
});

test('maldito: el tiro más difícil de los flippers de abajo', () => {
  for (const m of muestra) {
    const p = PB.retos.preparar(m, B), r = p.retos.find(x => x.tipo === 'maldito');
    const abajo = p.tiros.filter(t => t.flipper === 'izq' || t.flipper === 'der');
    const mejor = abajo.reduce((a, b) => (b.dificultad > a.dificultad ? b : a));
    assert.deepEqual(r.pasos, [0, 1, 2].map(() => ({ clase: 'tiro', tiro: mejor.k })));
    assert.equal(r.id, `maldito-${mejor.k}`);
  }
  // un tiro de flipper de módulo (el lateral) nunca es del maldito
  const m = mesaConLaterales(PB, B, x => x.tiros.some(t => /:lat$/.test(t.flipper)) && x.tiros.some(t => t.flipper === 'izq' || t.flipper === 'der'));
  const delModulo = m.tiros.map((t, k) => (/:lat$/.test(t.flipper) ? k : -1)).filter(k => k >= 0);
  assert.ok(retosDe(m).find(x => x.tipo === 'maldito').pasos.every(s => !delModulo.includes(s.tiro)));
});

test('los tiros de un lateral suman dificultad y dan combos verificados', () => {
  const esLat = t => /^flipper_lateral_\d+:lat$/.test(t.flipper);
  // una mesa con un lateral cuya llegada elevada recibe una cadena de otro tiro (para el combo verificado)
  const m = mesaConLaterales(PB, B, x => x.cadenas.some(c => c.destino.instancia && x.tiros.some(t => esLat(t) && t.flipper === c.destino.instancia + ':lat' && t.flipper !== x.tiros[c.tiro].flipper)));
  assert.ok(m, 'ninguna mesa con una cadena que acabe en un lateral');
  const p = PB.retos.preparar(m, B);
  // la dificultad de un tiro de lateral lleva el +1 de los flippers de módulo: se recuenta aparte con los rayos
  // del propio lateral (su tolerancia no es la del flipper izquierdo, así que no se compara con la de «izq»)
  const col = PB.ensamblar.mundo(m, B).colocados;
  let n = 0;
  m.tiros.forEach((t, k) => {
    if (!esLat(t)) return;
    n++;
    const pu = col[t.instancia].puertos.find(x => x.id === t.puerto);
    const tol = Math.max(1, contar(rayosDe(m, t.flipper), pu, true));
    const extra = m.cadenas.filter(c => c.tiro === k).some(c => PB.genPrueba.intermedios(c) > 0 ||
      (c.destino.instancia && c.destino.instancia !== 'zb' && col[c.destino.instancia].flippers.length > 0)) ? 1 : 0;
    const sinElMas1 = 5 - Math.min(4, tol) + extra + (p.tiros[k].modulo === 'spinner' ? 1 : 0);
    assert.equal(p.tiros[k].dificultad, Math.max(1, Math.min(5, sinElMas1 + 1)), `${m.codigo} tiro ${k}`);
  });
  assert.ok(n >= 1, 'la mesa no tiene tiros de lateral');
  // combo verificado: una cadena acaba en un lateral que tiene su propio tiro
  assert.ok(m.tiros.some((_, a) => m.tiros.some((u, b) => a !== b && esLat(u) && verificado(m, a, b))), `${m.codigo}: sin par verificado hacia un lateral`);
  const combos = p.retos.filter(r => r.tipo === 'combo');
  assert.ok(combos.some(r => r.ventana === 6), `${m.codigo}: ningún combo con ventana 6 (${combos.map(r => r.ventana)})`);
  // el maldito es del flipper de abajo, nunca de un lateral
  const maldito = p.retos.find(r => r.tipo === 'maldito');
  if (maldito) for (const s of maldito.pasos) assert.ok(!esLat(m.tiros[s.tiro]), `${m.codigo}: maldito con el tiro ${s.tiro} de un lateral`);
});

test('combo verificado: ventana 6; si no, 12', async () => {
  // toda la muestra y la amplia y, si en ellas no salen los dos casos, las mesas de más hasta que salgan
  let ver = 0, noVer = 0, n = 0;
  for await (const m of mesas()) {
    const combos = retosDe(m).filter(r => r.tipo === 'combo');
    const hayVerificado = m.tiros.some((_, a) => m.tiros.some((_, b) => a !== b && distintos(m, a, b) && verificado(m, a, b)));
    combos.forEach((r, i) => {
      const [a, b] = tirosDe(r);
      assert.ok(distintos(m, a, b), `${m.codigo} ${r.id}: flippers distintos`);
      if (verificado(m, a, b)) { ver++; assert.equal(r.ventana, 6, r.id); } else { noVer++; assert.equal(r.ventana, 12, r.id); }
    });
    if (hayVerificado) assert.ok(combos.some(r => r.ventana === 6), `${m.codigo}: se prefieren los verificados`);
    if (++n >= muestra.length + amplia.length && ver > 0 && noVer > 0) break;
  }
  assert.ok(ver > 0 && noVer > 0, `la muestra cubre ambos (${ver}/${noVer})`);
});

test('combos adicionales: otros pares, sin repetir', () => {
  for (const m of muestra) {
    const ids = retosDe(m).filter(r => r.tipo === 'combo').map(r => r.id);
    assert.equal(new Set(ids).size, ids.length);
  }
});

test('nombres repetidos con II, III', () => {
  let hay = false;
  for (const m of muestra) {
    const rs = retosDe(m);
    for (const tipo of Object.keys(PB.retos.NOMBRES)) {
      const mismos = rs.filter(r => r.tipo === tipo);
      const base = mismos.filter(r => r.nombre === PB.retos.NOMBRES[tipo]);
      assert.equal(base.length, mismos.length ? 1 : 0);
      if (mismos.length > 1) { hay = true; assert.ok(mismos.some(r => r.nombre === PB.retos.NOMBRES[tipo] + ' II')); }
      if (mismos.length > 2) assert.ok(mismos.some(r => r.nombre === PB.retos.NOMBRES[tipo] + ' III'));
    }
  }
  assert.ok(hay, 'la muestra repite algún tipo');
});

test('orden por dificultad ascendente; dificultad 1..5; plazo 35..60', () => {
  for (const m of muestra) {
    const p = PB.retos.preparar(m, B), rs = p.retos;
    rs.forEach((r, i) => {
      assert.ok(Number.isInteger(r.dificultad) && r.dificultad >= 1 && r.dificultad <= 5);
      assert.equal(r.plazo, Math.min(60, 25 + 10 * r.pasos.length));
      assert.ok(r.plazo >= 35 && r.plazo <= 60);
      const ts = tirosDe(r), media = ts.length ? ts.reduce((s, k) => s + p.tiros[k].dificultad, 0) / ts.length : 2;
      assert.equal(r.dificultad, Math.max(1, Math.min(5, Math.round(media * PB.retos.FACTOR[r.tipo]))), r.id);
      if (i) assert.ok(rs[i - 1].dificultad < r.dificultad || (rs[i - 1].dificultad === r.dificultad && rs[i - 1].id < r.id), `${m.codigo}: orden`);
    });
  }
});

// una mesa de la muestra con dos tiros de los flippers de abajo en los dos primeros (para recortarla)
const conDosDeAbajo = () => muestra.concat(amplia).find(m => m.tiros.length >= 2 && m.tiros.slice(0, 2).every(t => t.flipper === 'izq' || t.flipper === 'der'));

test('con 2 tiros, el ritual es a-b-a', () => {
  const base = conDosDeAbajo();
  assert.ok(base, 'ninguna mesa de la muestra con dos tiros de abajo al principio');
  const m = recortada(base, 2), rs = PB.retos.preparar(m, B).retos;
  const r = rs.find(x => x.tipo === 'ritual'), [a, b, c] = tirosDe(r);
  assert.equal(a, c); assert.notEqual(a, b);
  assert.deepEqual(rs.map(x => x.tipo).filter(t => ['combo', 'ritual', 'maldito'].includes(t)).sort(), ['combo', 'maldito', 'ritual']);
  assert.ok(rs.length >= 3 && rs.length <= 3);
});

test('con 1 tiro no hay combo ni ritual; sin tiros de abajo, no hay maldito', () => {
  const base = conDosDeAbajo();
  assert.ok(base, 'ninguna mesa de la muestra con dos tiros de abajo al principio');
  const uno = PB.retos.preparar(recortada(base, 1), B).retos;
  assert.ok(!uno.some(r => r.tipo === 'combo' || r.tipo === 'ritual'));
  assert.ok(uno.length <= 2);
  const arriba = Object.assign({}, base, { tiros: base.tiros.map(t => Object.assign({}, t, { flipper: 'flipper_superior_1:sup' })) });
  const rs = PB.retos.preparar(arriba, B).retos;
  assert.ok(!rs.some(r => r.tipo === 'maldito'));
  assert.ok(rs.some(r => r.tipo === 'ritual'));
});

test('mesa mínima: sin retos', () => {
  assert.deepEqual(PB.retos.preparar(PB.generador.minima(1, 1, B), B).retos, []);
});

// ---- Revisión final: nombres de tiro únicos y sufijos II, III en el orden de la lista
const BASE = { rampa_entrada: 'la rampa', orbita_entrada: 'la órbita', scoop_calavera: 'la calavera', portal: 'el portal', spinner: 'el spinner', cripta: 'la cripta' };

test('nombres de tiro únicos en cada mesa: el lado se decide entre los tiros del módulo y, si chocan, la altura', async () => {
  let conLado = 0, conAltura = 0;
  for (const m of muestra.concat(amplia)) {
    const p = PB.retos.preparar(m, B), xc = PB.ensamblar.mundo(m, B).marco.medidas.xc;
    const blancos = deBlancos(p.tiros), nombres = blancos.map(t => t.nombre);
    assert.equal(new Set(nombres).size, nombres.length, `${m.codigo}: ${nombres.join(' | ')}`);
    // recontado aparte: base del módulo; con varios tiros del módulo, el lado; si dos caen del mismo lado, la altura
    for (const t of blancos) {
      const base = BASE[t.modulo] || 'el ' + t.modulo.replace(/_/g, ' '), fem = base.startsWith('la ');
      const lado = x => (x < xc - 0.05 ? (fem ? 'izquierda' : 'izquierdo') : x > xc + 0.05 ? (fem ? 'derecha' : 'derecho') : 'central');
      const mismos = blancos.filter(u => u.modulo === t.modulo);
      if (mismos.length === 1) { assert.equal(t.nombre, base, m.codigo); continue; }
      conLado++;
      const ladoT = lado(t.pos[0]), deSuLado = mismos.filter(u => lado(u.pos[0]) === ladoT);
      if (deSuLado.length === 1) { assert.equal(t.nombre, base + ' ' + ladoT, m.codigo); continue; }
      conAltura++;
      const orden = deSuLado.slice().sort((a, b) => b.pos[1] - a.pos[1] || a.k - b.k), i = orden.indexOf(t);
      const alturas = { 2: fem ? ['alta', 'baja'] : ['alto', 'bajo'], 3: fem ? ['alta', 'media', 'baja'] : ['alto', 'medio', 'bajo'] }[orden.length];
      assert.equal(t.nombre, base + ' ' + ladoT + ' ' + (alturas ? alturas[i] : String(i + 1)), `${m.codigo} tiro ${t.k}`);
    }
  }
  assert.ok(conLado > 0 && conAltura > 0, `la muestra cubre lado (${conLado}) y altura (${conAltura})`);
  // una mesa con dos calaveras a un lado y una al otro: el lado decide el nombre y, del mismo lado, la altura
  let m = null;
  for await (const conAdornos of mesas()) {
    const x = PB.genAdornos.quitar(conAdornos);   // sin las calaveras que pasan a cripta
    const xc = PB.ensamblar.mundo(x, B).marco.medidas.xc, cal = deBlancos(PB.retos.preparar(x, B).tiros).filter(t => t.modulo === 'scoop_calavera');
    const der = cal.filter(t => t.pos[0] > xc + 0.05).length, izq = cal.filter(t => t.pos[0] < xc - 0.05).length;
    if (cal.length === 3 && (der === 2 && izq === 1 || der === 1 && izq === 2)) { m = x; break; }
  }
  assert.ok(m, 'ninguna mesa con dos calaveras a un lado y una al otro');
  const xc = PB.ensamblar.mundo(m, B).marco.medidas.xc, cal = deBlancos(PB.retos.preparar(m, B).tiros).filter(t => t.modulo === 'scoop_calavera');
  const lado = t => (t.pos[0] > xc ? 'derecha' : 'izquierda'), solo = cal.find(t => cal.filter(u => lado(u) === lado(t)).length === 1);
  assert.equal(solo.nombre, 'la calavera ' + lado(solo));
  const pareja = cal.filter(t => t !== solo).sort((a, b) => b.pos[1] - a.pos[1]);
  assert.deepEqual(pareja.map(t => t.nombre), [`la calavera ${lado(pareja[0])} alta`, `la calavera ${lado(pareja[0])} baja`]);
});

test('sufijos II, III en el orden de la lista ya ordenada; los id no cambian', () => {
  let repetidos = 0;
  for (const m of muestra.concat(amplia)) {
    const rs = retosDe(m);
    for (const tipo of Object.keys(PB.retos.NOMBRES)) {
      const mismos = rs.filter(r => r.tipo === tipo);
      if (mismos.length > 1) repetidos++;
      mismos.forEach((r, i) => assert.equal(r.nombre, PB.retos.NOMBRES[tipo] + ['', ' II', ' III', ' IV', ' V', ' VI'][i], `${m.codigo}: ${rs.map(x => x.nombre).join(', ')}`));
    }
  }
  assert.ok(repetidos > 0, 'la muestra repite algún tipo');
});

test('ojo con diana: cada blanco se nombra por su posición según x', () => {
  let n = 0;
  for (const m of muestra.concat(amplia)) {
    const p = PB.retos.preparar(m, B);
    if (!p.ojo || p.ojo.modulo !== 'diana') continue;
    n++;
    const cs = PB.ensamblar.mundo(m, B).colocados[p.ojo.instancia].colisionadores.filter(c => /^anim_diana_[012]$/.test(c.nodo));
    const x = i => cs.find(c => c.nodo === 'anim_diana_' + i).c[0];
    const porX = [0, 1, 2].sort((a, b) => x(a) - x(b));
    assert.deepEqual(porX.map(i => p.ojo.blancos[i]), ['izquierdo', 'central', 'derecho'], m.codigo);
  }
  assert.ok(n > 0, 'la muestra tiene un ojo con diana');
});

// ---------------------------------------------------------------- blancos compartidos (flippers laterales)
// Dos tiros con la misma instancia son un solo blanco. Las mesas se buscan por esa propiedad, no por su código.
const compartida = mesa => mesa.tiros.some((t, k) => mesa.tiros.findIndex(u => u.instancia === t.instancia) < k);
const blancosDe = mesa => new Set(mesa.tiros.map(t => t.instancia)).size;

test('equivalencia: sin tiros compartidos, preparar da lo mismo que antes (mesas de prueba_v3.json)', () => {
  const fs = require('fs'), path = require('path');
  const entradas = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/prueba_v3.json'), 'utf8'));
  const antes = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/retos_preparar_v3.json'), 'utf8'));   // preparar() antes de los blancos compartidos
  assert.equal(entradas.length, antes.length);
  entradas.forEach((e, i) => {
    assert.ok(!compartida(e.mesa), `la mesa ${i} no debería tener tiros compartidos`);
    assert.deepEqual(JSON.parse(JSON.stringify(PB.retos.preparar(e.mesa, B))), antes[i], `mesa ${i}`);
  });
});

test('rayosDeFlipper traslada la previa de un lateral como la traza', async () => {
  const m = mesaConLaterales(PB, B, x => x.instancias.some(i => i.modulo === 'flipper_lateral'));
  assert.ok(m);
  const ins = m.instancias.find(i => i.modulo === 'flipper_lateral'), flipper = m.tiros.find(t => t.flipper.startsWith(ins.id + ':')).flipper;
  const local = PB.generador.abanicoLocal(B, ins.modulo, ins.giro, ins.espejo).filter(k => k.flipper === flipper.split(':')[1]);
  const rayos = PB.retos.rayosDeFlipper(B, flipper, m.instancias);
  assert.equal(rayos.length, local.length);
  rayos.forEach((r, i) => {
    assert.equal(r.previa.length, 7);
    r.previa.forEach((q, j) => {
      assert.ok(Math.abs(q[0] - (local[i].previa[j][0] + ins.pos[0])) < 1e-9 && Math.abs(q[1] - (local[i].previa[j][1] + ins.pos[1])) < 1e-9);
      assert.deepEqual(q.slice(2), local[i].previa[j].slice(2));
    });
    // la bola de un lateral ya está lejos de la pala a 0.07 s, y la traza continúa desde ahí
    assert.ok(Math.hypot(r.previa[6][0] - r.origen[0], r.previa[6][1] - r.origen[1]) < 0.4);
  });
});

test('rayoPasa mira también la previa: un rayo que cruza la boca antes de los 0.08 s cuenta', () => {
  const pu = { pos: [0, 1], ancho: 0.1, cono: null };
  const rayo = { previa: [[0, 0.9, 0, 3], [0, 0.95, 0, 3], [0, 1.0, 0, 3], [0, 1.05, 0, 3]], traza: [[0, 1.2, 0, 3], [0, 1.3, 0, 3]] };
  assert.equal(PB.retos.rayoPasa(rayo, pu), true);
  assert.equal(PB.retos.rayoPasa(Object.assign({}, rayo, { previa: [] }), pu), false, 'sin previa, la traza empieza más allá');
  assert.equal(PB.retos.rayoPasa({ traza: [[0, 1.2, 0, 3], [0, 1.3, 0, 3]] }, pu), false, 'un rayo sin previa sigue valiendo');
  // con cono, cuenta la velocidad en el punto más cercano de la previa
  assert.equal(PB.retos.rayoPasa(rayo, { pos: [0, 1], ancho: 0.1, cono: [80, 100] }), true);
  assert.equal(PB.retos.rayoPasa(rayo, { pos: [0, 1], ancho: 0.1, cono: [-10, 10] }), false);
});

test('blancos compartidos: mismo nombre, retos con un solo tiro por blanco, n = min(6, blancos + 1)', async () => {
  let vistas = 0;
  for await (const m of mesas()) {
    if (!compartida(m)) continue;
    if (++vistas > 4) break;
    const p = PB.retos.preparar(m, B);
    const principal = ins => m.tiros.findIndex(t => t.instancia === ins);
    p.tiros.forEach(t => assert.equal(t.nombre, p.tiros[principal(t.instancia)].nombre, `${m.codigo}: tiro ${t.k}`));
    // el recuento de lado y altura es de blancos: los nombres de los blancos son únicos
    const nombres = [...new Set(m.tiros.map(t => t.instancia))].map(ins => p.tiros[principal(ins)].nombre);
    assert.equal(new Set(nombres).size, nombres.length, `${m.codigo}: ${nombres}`);
    assert.equal(p.retos.length, Math.min(6, blancosDe(m) + 1), m.codigo);
    assert.equal(p.altar.tiro, principal(m.tiros[p.altar.tiro].instancia), `${m.codigo}: el altar, en el tiro de menor k`);
    for (const r of p.retos) {
      const ks = r.pasos.filter(x => x.tiro !== undefined).map(x => x.tiro);
      ks.forEach(k => assert.equal(k, principal(m.tiros[k].instancia), `${m.codigo} ${r.id}: el paso usa el tiro de menor k de su blanco`));
    }
  }
  assert.ok(vistas > 0, 'alguna mesa con dos tiros al mismo blanco');
});

test('blancos compartidos: la dificultad es la de cada tiro', async () => {
  for await (const m of mesas()) {
    if (!compartida(m)) continue;
    const p = PB.retos.preparar(m, B);
    p.tiros.forEach(t => assert.ok(Number.isInteger(t.dificultad) && t.dificultad >= 1 && t.dificultad <= 5));
    return;
  }
  assert.fail('alguna mesa con dos tiros al mismo blanco');
});

test('combo verificado: la cadena del primero deja la bola en cualquiera de los flippers que tiran al segundo blanco', async () => {
  // Una mesa con un blanco compartido b (de abajo y de un lateral) y otro blanco a de otro flipper; solo la cadena de a,
  // a parar en el lateral de b, así que el único combo verificado es a → b (con antes, mirando el flipper de abajo de b, no).
  for await (const m of mesas()) {
    if (!compartida(m)) continue;
    const kl = m.tiros.findIndex((t, k) => m.tiros.findIndex(u => u.instancia === t.instancia) < k), lat = m.tiros[kl].flipper;
    const b = m.tiros.findIndex(t => t.instancia === m.tiros[kl].instancia);
    const a = m.tiros.findIndex((t, k) => k !== b && k !== kl && t.instancia !== m.tiros[b].instancia && t.flipper !== m.tiros[b].flipper && t.flipper !== lat);
    if (a < 0) continue;
    const mesa = Object.assign({}, m, { cadenas: [{ tiro: a, pasos: [], destino: { instancia: lat.split(':')[0], puerto: 'x' } }] });
    const combo = PB.retos.preparar(mesa, B).retos.find(r => r.tipo === 'combo' && r.pasos[0].tiro === a && r.pasos[1].tiro === b);
    assert.ok(combo, `${m.codigo}: combo ${a} → ${b}`);
    assert.equal(combo.ventana, 6, 'verificado: ventana corta');
    return;
  }
  assert.fail('una mesa con un blanco compartido y otro tiro de un tercer flipper');
});

test('combo verificado con a desde izq y b tirado desde izq y desde el lateral: la cadena de a acaba en ese lateral', async () => {
  // Construido a mano sobre una mesa con un blanco compartido b = {algún flipper de abajo, lateral}: a es un tiro de ese
  // mismo flipper de abajo (no compartido), así que a = {izq}, b = {izq, lateral} y la cadena de a acaba en el lateral.
  for await (const m of mesas()) {
    if (!compartida(m)) continue;
    const kl = m.tiros.findIndex((t, k) => m.tiros.findIndex(u => u.instancia === t.instancia) < k), lat = m.tiros[kl].flipper;
    const b = m.tiros.findIndex(t => t.instancia === m.tiros[kl].instancia), fa = m.tiros[b].flipper;
    const a = m.tiros.findIndex(t => t.flipper === fa && !m.tiros.some(u => u !== t && u.instancia === t.instancia));
    if (a < 0) continue;
    assert.deepEqual([...new Set(flippersDe(m, a))], [fa]);
    assert.deepEqual([...new Set(flippersDe(m, b))].sort(), [fa, lat].sort());
    const mesa = Object.assign({}, m, { cadenas: [{ tiro: a, pasos: [], destino: { instancia: lat.split(':')[0], puerto: 'x' } }] });
    const combo = PB.retos.preparar(mesa, B).retos.find(r => r.tipo === 'combo' && r.pasos[0].tiro === a && r.pasos[1].tiro === b);
    assert.ok(combo, `${m.codigo}: combo ${a} → ${b}`);
    assert.equal(combo.ventana, 6, 'verificado: ventana corta');
    return;
  }
  assert.fail('una mesa con un blanco compartido y otro tiro del mismo flipper de abajo');
});
