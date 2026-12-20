const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar, biblioteca } = require('./util.js');
const PB = cargar('rng', 'geom', 'norma', 'fisica', 'macizos', 'marco', 'tramos', 'ensamblar', 'gen_trazados', 'gen_cadenas', 'gen_prueba', 'generador', 'juego', 'retos', 'reglas');
const B = biblioteca();
const V = PB.reglas.VALORES;

const mem = (ini) => { const d = Object.assign({}, ini); return { d, leer: k => (k in d ? d[k] : null), escribir: (k, v) => { d[k] = v; } }; };
const ENT = 'rampa_entrada_1';
const planA = (extra) => Object.assign({
  tiros: [{ k: 0, instancia: ENT, modulo: 'rampa_entrada', dir: [0, 1], pos: [0, 0], flipper: 'izq', dificultad: 3, nombre: 'la rampa' }],
  altar: null, multiplicador: { fuente: 'calles', instancia: 'calles_1' },
  frenesi: { bumpers: ['bumper_1', 'bumper_2'], spinner: 'spinner_1' }, ojo: null,
  retos: [{ id: 'combo-0-1' }, { id: 'ritual-0-1-2' }],
}, extra || {});
const nueva = (plan, almacen) => {
  const r = PB.reglas.crear({ mesa: { codigo: 'INF-X', generador: 2 }, plan: plan || planA(), almacen: almacen || mem() });
  r.empezar();
  return r;
};
const bola = (r, t0) => { r.eventos([{ tipo: 'lanzamiento', t: t0 }]); };
const pierde = (r, t) => r.eventos([{ tipo: 'caida', instancia: null, t }]);
const lista = r => { const l = []; r.alEvento(e => l.push(e)); return l; };

test('acierto: 1000 × dificultad × multiplicador; un solo acierto por entrada en 1 s', () => {
  const r = nueva();
  r.eventos([{ tipo: 'paso', instancia: ENT, t: 1, v: [0, 1, 0] }, { tipo: 'giro', instancia: ENT, t: 1.02, vueltas: 3, v: [0, 1, 0] }]);
  assert.equal(r.estado.puntos, 1000 * 3 + 3 * 50);
  r.eventos([{ tipo: 'paso', instancia: ENT, t: 2.5, v: [0, 1, 0] }]);
  assert.equal(r.estado.puntos, 1000 * 3 + 3 * 50 + 3000, 'pasado 1 s vuelve a contar');
});

test('captura siempre cuenta; sin v cuenta; con el multiplicador multiplica', () => {
  const r = nueva();
  r.eventos([{ tipo: 'captura', instancia: ENT, t: 1, v: [0, 0, 0] }]);
  assert.equal(r.estado.puntos, 3000);
  r.eventos([{ tipo: 'paso', instancia: ENT, t: 5 }]);
  assert.equal(r.estado.puntos, 6000);
});

test('bola que sale de la boca no es acierto', () => {
  const r = nueva();
  r.eventos([{ tipo: 'paso', instancia: ENT, t: 1, v: [0, -1, 0] }]);
  assert.equal(r.estado.puntos, 0);
  r.eventos([{ tipo: 'paso', instancia: ENT, t: 1.1, v: [0, 1, 0] }]);
  assert.equal(r.estado.puntos, 3000, 'el rechazado no bloquea el siguiente acierto');
});

test('golpes: sling, bumper, diana, ojo, rodillo', () => {
  const r = nueva();
  r.eventos([{ tipo: 'golpe', instancia: 'zb', t: 1 }]);
  assert.equal(r.estado.puntos, V.sling);
  r.eventos([{ tipo: 'golpe', instancia: 'bumper_1', nodo: 'anim_cap', t: 1 }]);
  assert.equal(r.estado.puntos, V.sling + V.bumper);
  r.eventos([{ tipo: 'golpe', instancia: 'diana_1', nodo: 'anim_diana_0', t: 1 }, { tipo: 'golpe', instancia: 'ojo_foso_1', nodo: 'anim_ojo', t: 1 }]);
  assert.equal(r.estado.puntos, V.sling + V.bumper + 2 * V.diana);
  r.eventos([{ tipo: 'paso', instancia: 'calles_1', nodo: 'rodillo_1', t: 1 }]);
  assert.equal(r.estado.puntos, V.sling + V.bumper + 2 * V.diana + V.rodillo);
  r.eventos([{ tipo: 'golpe', instancia: 'marco', nodo: 'compuerta', t: 1 }, { tipo: 'paso', instancia: 'zb', nodo: 'zona_izq', t: 1 }]);
  assert.equal(r.estado.puntos, V.sling + V.bumper + 2 * V.diana + V.rodillo, 'otros eventos no puntúan');
});

test('calles: cambio de calle y multiplicador hasta ×5', () => {
  const r = nueva();
  const ev = lista(r);
  const rod = (i, t) => ({ tipo: 'paso', instancia: 'calles_1', nodo: 'rodillo_' + i, t });
  r.eventos([rod(0, 1)]);
  assert.deepEqual(r.estado.carriles, [true, false, false]);
  r.mando('izq');
  assert.deepEqual(r.estado.carriles, [false, false, true]);
  r.mando('der'); r.mando('der');
  assert.deepEqual(r.estado.carriles, [false, true, false]);
  r.eventos([rod(0, 2), rod(2, 3)]);
  assert.equal(r.estado.multiplicador, 2);
  assert.deepEqual(r.estado.carriles, [false, false, false]);
  assert.equal(ev.filter(e => e.tipo === 'multiplicador').length, 1);
  for (let k = 0; k < 6; k++) r.eventos([rod(0, 10 + k), rod(1, 10 + k), rod(2, 10 + k)]);
  assert.equal(r.estado.multiplicador, V.multMax);
  const p0 = r.estado.puntos;
  r.eventos([{ tipo: 'golpe', instancia: 'zb', t: 30 }]);
  assert.equal(r.estado.puntos, p0 + V.sling * 5);
});

test('las calles solo cuentan en su instancia; sin fuente no hay multiplicador', () => {
  const r = nueva(planA({ multiplicador: null }));
  r.eventos([{ tipo: 'paso', instancia: 'calles_1', nodo: 'rodillo_0', t: 1 }]);
  assert.deepEqual(r.estado.carriles, [false, false, false]);
  assert.equal(r.estado.puntos, V.rodillo, 'el rodillo sí puntúa');
  r.mando('izq');
  assert.deepEqual(r.estado.carriles, [false, false, false]);
  const o = nueva();
  o.eventos([{ tipo: 'paso', instancia: 'calles_2', nodo: 'rodillo_0', t: 1 }]);
  assert.deepEqual(o.estado.carriles, [false, false, false]);
});

test('diana como respaldo del multiplicador', () => {
  const r = nueva(planA({ multiplicador: { fuente: 'diana', instancia: 'diana_1' } }));
  r.eventos([{ tipo: 'golpe', instancia: 'diana_1', nodo: 'anim_diana_1', t: 1 }]);
  assert.deepEqual(r.estado.carriles, [false, true, false]);
  r.mando('izq');
  assert.deepEqual(r.estado.carriles, [false, true, false], 'mando no rota con diana');
  r.eventos([{ tipo: 'golpe', instancia: 'diana_1', nodo: 'anim_diana_0', t: 2 }, { tipo: 'golpe', instancia: 'diana_1', nodo: 'anim_diana_2', t: 3 }]);
  assert.equal(r.estado.multiplicador, 2);
  assert.deepEqual(r.estado.carriles, [false, false, false]);
  r.eventos([{ tipo: 'golpe', instancia: 'diana_2', nodo: 'anim_diana_0', t: 4 }]);
  assert.deepEqual(r.estado.carriles, [false, false, false], 'otra diana no cuenta');
});

test('diana y ojo: golpes repetidos en 0.3 s cuentan uno; a 0.5 s, dos', () => {
  const r = nueva(planA({ multiplicador: { fuente: 'diana', instancia: 'diana_1' } }));
  for (let k = 0; k < 30; k++) r.eventos([{ tipo: 'golpe', instancia: 'diana_1', nodo: 'anim_diana_0', t: 1 + k * 0.01 }]);
  assert.equal(r.estado.puntos, V.diana);
  r.eventos([{ tipo: 'golpe', instancia: 'diana_1', nodo: 'anim_diana_0', t: 1.8 }]);
  assert.equal(r.estado.puntos, 2 * V.diana);
  r.eventos([{ tipo: 'golpe', instancia: 'diana_1', nodo: 'anim_diana_1', t: 1.81 }, { tipo: 'golpe', instancia: 'ojo_foso_1', nodo: 'anim_ojo', t: 1.81 }]);
  assert.equal(r.estado.puntos, 4 * V.diana, 'otro nodo u otra instancia no se solapan');
  for (let k = 0; k < 5; k++) r.eventos([{ tipo: 'golpe', instancia: 'zb', t: 3 + k * 0.01 }, { tipo: 'golpe', instancia: 'bumper_1', t: 3 + k * 0.01 }]);
  assert.equal(r.estado.puntos, 4 * V.diana + 5 * (V.sling + V.bumper), 'sling y bumper sin antirrebote');
});

test('dos partidas no comparten el antirrebote ni globales', () => {
  const a = nueva(), b = nueva();
  a.eventos([{ tipo: 'golpe', instancia: 'diana_1', nodo: 'anim_diana_0', t: 1 }]);
  b.eventos([{ tipo: 'golpe', instancia: 'diana_1', nodo: 'anim_diana_0', t: 1.1 }]);
  assert.equal(a.estado.puntos, V.diana);
  assert.equal(b.estado.puntos, V.diana);
  assert.equal(globalThis.ultimoGolpe, undefined);
});

test('frenesí: 12 golpes en 10 s → 15 s con bumpers ×5', () => {
  const r = nueva();
  const ev = lista(r);
  const bump = t => ({ tipo: 'golpe', instancia: 'bumper_1', nodo: 'anim_cap', t });
  for (let k = 0; k < 6; k++) r.eventos([bump(k)]);
  assert.equal(r.estado.frenesi.medidor, 0.5);
  assert.equal(r.estado.frenesi.activo, false);
  r.eventos([{ tipo: 'giro', instancia: 'spinner_1', vueltas: 6, t: 6 }]);
  assert.equal(r.estado.frenesi.activo, true);
  assert.ok(ev.some(e => e.tipo === 'frenesi'));
  assert.equal(Math.round(r.estado.frenesi.queda), 15);
  const p0 = r.estado.puntos;
  r.eventos([bump(7)]);
  assert.equal(r.estado.puntos, p0 + V.bumper * V.frenesiPor);
  r.avanzar(20);
  assert.equal(r.estado.frenesi.activo, true);
  r.avanzar(21.5);
  assert.equal(r.estado.frenesi.activo, false);
  assert.equal(r.estado.frenesi.medidor, 0);
  const p1 = r.estado.puntos;
  r.eventos([bump(22)]);
  assert.equal(r.estado.puntos, p1 + V.bumper);
});

test('frenesí: golpes fuera de la ventana de 10 s no suman', () => {
  const r = nueva();
  for (let k = 0; k < 11; k++) r.eventos([{ tipo: 'golpe', instancia: 'bumper_2', nodo: 'anim_cap', t: k * 2 }]);
  assert.equal(r.estado.frenesi.activo, false);
  assert.ok(r.estado.frenesi.medidor < 1);
});

test('bola salvada solo en los 10 s del primer lanzamiento', () => {
  const r = nueva();
  const ev = lista(r);
  bola(r, 1);
  assert.equal(r.estado.salvabola.activa, true);
  assert.equal(Math.round(r.estado.salvabola.queda), 10);
  pierde(r, 5);
  assert.equal(r.estado.bola, 1);
  assert.equal(ev.filter(e => e.tipo === 'bola_salvada').length, 1);
  assert.equal(ev.filter(e => e.tipo === 'bola_perdida').length, 0);
  assert.equal(r.estado.salvabola.activa, false, 'se gasta al salvar');
  assert.equal(r.estado.salvabola.queda, 0);
  bola(r, 6);   // relanzamiento tras salvar: no hay otros 10 s
  assert.equal(r.estado.salvabola.activa, false);
  pierde(r, 8);   // aún dentro de los 10 s originales: bola perdida normal
  assert.equal(r.estado.bola, 2);
  assert.equal(ev.filter(e => e.tipo === 'bola_salvada').length, 1);
  assert.equal(ev.filter(e => e.tipo === 'bola_perdida').length, 1);
  bola(r, 20);
  assert.equal(r.estado.salvabola.activa, true, 'la bola 2 tiene su propia salvabola');
});

test('bola salvada: un evento tardío del mismo fotograma respeta el plazo', () => {
  const r = nueva();
  bola(r, 1);
  r.eventos([{ tipo: 'perdida', instancia: null, t: 11.5 }]);
  assert.equal(r.estado.bola, 2);
});

test('3 bolas, récord y fin de partida; sin eventos tras el fin', () => {
  const al = mem();
  const r = nueva(null, al);
  const ev = lista(r);
  r.eventos([{ tipo: 'golpe', instancia: 'zb', t: 1 }]);
  for (let b = 1; b <= 3; b++) { bola(r, 20 * b); pierde(r, 20 * b + 15); assert.equal(r.estado.fase, b < 3 ? 'juego' : 'fin'); }
  assert.equal(r.estado.bola, 3);
  assert.equal(r.estado.puntos, 50);
  assert.equal(r.estado.record, 50);
  const tipos = ev.map(e => e.tipo).filter(t => t === 'record' || t === 'fin_partida');
  assert.deepEqual(tipos, ['record', 'fin_partida']);
  assert.equal(JSON.parse(al.d[PB.reglas.clave({ codigo: 'INF-X', generador: 2 })]).record, 50);
  const n = ev.length;
  r.eventos([{ tipo: 'golpe', instancia: 'bumper_1', t: 99 }, { tipo: 'caida', t: 99 }]);
  assert.equal(r.estado.puntos, 50);
  assert.equal(ev.length, n);
});

test('sin superar el récord no se escribe ni se emite record; abandonar no guarda', () => {
  const k = PB.reglas.clave({ codigo: 'INF-X', generador: 2 });
  const al = mem({ [k]: JSON.stringify({ record: 900, estrellas: ['combo-0-1', 'viejo'], final: true }) });
  const r = nueva(null, al);
  const ev = lista(r);
  assert.equal(r.estado.record, 900);
  assert.deepEqual(r.estado.estrellas, ['combo-0-1']);
  assert.equal(r.estado.estrellaFinal, true);
  r.eventos([{ tipo: 'golpe', instancia: 'zb', t: 1 }, { tipo: 'golpe', instancia: 'zb', t: 1 }]);
  assert.equal(JSON.parse(al.d[k]).record, 900, 'abandonada a medias: sin guardar');
  for (let b = 1; b <= 3; b++) { bola(r, 20 * b); pierde(r, 20 * b + 15); }
  assert.equal(ev.filter(e => e.tipo === 'record').length, 0);
  assert.equal(JSON.parse(al.d[k]).record, 900);
  assert.deepEqual(JSON.parse(al.d[k]).estrellas, ['combo-0-1', 'viejo'], 'no toca lo que no es suyo');
});

test('pérdida de bola: frenesí y multiplicador vuelven a cero', () => {
  const r = nueva();
  const rod = (i, t) => ({ tipo: 'paso', instancia: 'calles_1', nodo: 'rodillo_' + i, t });
  r.eventos([rod(0, 1), rod(1, 1), rod(2, 1)]);
  for (let k = 0; k < 12; k++) r.eventos([{ tipo: 'golpe', instancia: 'bumper_1', t: 2 }]);
  assert.equal(r.estado.multiplicador, 2);
  assert.equal(r.estado.frenesi.activo, true);
  pierde(r, 10);
  assert.equal(r.estado.multiplicador, 1);
  assert.equal(r.estado.frenesi.activo, false);
  assert.equal(r.estado.frenesi.medidor, 0);
});

test('bola extra: la bola perdida no cuenta', () => {
  const r = nueva();
  const ev = lista(r);
  r.encenderBolaExtra();
  assert.equal(r.estado.bolaExtra, 'encendida');
  pierde(r, 30);
  assert.equal(r.estado.bola, 1);
  assert.equal(r.estado.bolaExtra, 'usada');
  assert.ok(ev.some(e => e.tipo === 'bola_extra'));
  pierde(r, 60);
  assert.equal(r.estado.bola, 2);
});

test('una caída y una pérdida seguidas cuestan una sola bola', () => {
  const r = nueva();
  pierde(r, 30);
  r.eventos([{ tipo: 'perdida', t: 30.01 }]);
  assert.equal(r.estado.bola, 2);
});

test('atasco no cuesta bola; reposición tampoco', () => {
  const r = nueva();
  r.eventos([{ tipo: 'atasco', t: 5, pos: [0, 0, 0] }, { tipo: 'reposicion', t: 5 }]);
  assert.equal(r.estado.bola, 1);
  assert.equal(r.estado.fase, 'juego');
});

test('fase espera: nada suma hasta empezar()', () => {
  const r = PB.reglas.crear({ mesa: { codigo: 'INF-X', generador: 2 }, plan: planA(), almacen: mem() });
  assert.equal(r.estado.fase, 'espera');
  r.eventos([{ tipo: 'golpe', instancia: 'zb', t: 1 }]);
  assert.equal(r.estado.puntos, 0);
  r.empezar();
  assert.equal(r.estado.fase, 'juego');
  assert.equal(r.estado.bola, 1);
  assert.equal(r.estado.multiplicador, 1);
});

test('estado nuevo en cada cambio y oyentes una vez, en orden', () => {
  const r = nueva();
  const e0 = r.estado;
  const vistos = [];
  const quitar = r.alEvento(e => vistos.push(e.tipo));
  r.eventos([{ tipo: 'golpe', instancia: 'zb', t: 1 }]);
  assert.notEqual(r.estado, e0);
  assert.equal(e0.puntos, 0, 'el anterior no cambia');
  assert.deepEqual(vistos, ['puntos']);
  quitar();
  r.eventos([{ tipo: 'golpe', instancia: 'zb', t: 2 }]);
  assert.deepEqual(vistos, ['puntos']);
});

test('almacén roto o corrupto: se juega igual', () => {
  const roto = { leer() { throw new Error('x'); }, escribir() { throw new Error('x'); } };
  const corrupto = { leer: () => '{no json', escribir() {} };
  const raro = { leer: () => JSON.stringify({ record: 'mucho', estrellas: 7, final: 'sí' }), escribir() {} };
  for (const almacen of [roto, corrupto, raro, undefined]) {
    const r = PB.reglas.crear({ mesa: { codigo: 'INF-X', generador: 2 }, plan: planA(), almacen });
    r.empezar();
    assert.equal(r.estado.record, 0);
    assert.deepEqual(r.estado.estrellas, []);
    assert.equal(r.estado.estrellaFinal, false);
    r.eventos([{ tipo: 'golpe', instancia: 'zb', t: 1 }]);
    for (let b = 1; b <= 3; b++) { bola(r, 20 * b); pierde(r, 20 * b + 15); }
    assert.equal(r.estado.fase, 'fin');
    assert.equal(r.estado.record, 50);
  }
});

test('clave incluye código, versión del generador y de las reglas', () => {
  assert.equal(PB.reglas.VERSION, 2);
  assert.equal(PB.reglas.clave({ codigo: 'INF-1.50x1.50-5', generador: 2 }), 'infernum:INF-1.50x1.50-5:g2:r2');
});

test('almacenNavegador sin localStorage no guarda nada y no falla', () => {
  const a = PB.reglas.almacenNavegador();
  assert.equal(a.leer('x'), null);
  a.escribir('x', 'y');
  assert.equal(a.leer('x'), null);
});

test('mesa real y mínima: física → reglas, sin excepciones', async () => {
  const mesas = [PB.generador.minima(1, 1, B), await PB.generador.generar({ fx: 1.5, fy: 1.5, semilla: 5, biblioteca: B })];
  for (const mesa of mesas) {
    assert.ok(mesa.codigo && mesa.generador);
    const plan = PB.retos.preparar(mesa, B);
    const r = PB.reglas.crear({ mesa, plan, almacen: mem() });
    const j = PB.juego.crear(mesa, B, { partida: true });
    j.alEvento(e => r.eventos([e]));
    r.empezar();
    for (let k = 0; k < 400 && r.estado.fase === 'juego'; k++) {
      if (j.estado === 'lanzador' && k % 20 === 0) { j.pulsar('lanzar', true); j.avanzar(0.1); j.avanzar(0.1); j.pulsar('lanzar', false); }
      j.pulsar('izq', k % 7 < 3); j.pulsar('der', k % 5 < 2);
      j.avanzar(0.1);
      r.avanzar(j.mundo.t);
    }
    assert.ok(r.estado.puntos >= 0);
    assert.ok(['juego', 'fin'].includes(r.estado.fase));
    assert.ok(r.estado.bola >= 1 && r.estado.bola <= 3);
  }
});

// ---------------------------------------------------------------- retos, altar y modo final (tarea 5)
const RAMPA = 'rampa_entrada_1', CALAVERA = 'scoop_calavera_1', ORBITA = 'orbita_entrada_1';
const tiroP = (k, instancia, nombre, dificultad) => ({ k, instancia, modulo: instancia.replace(/_\d+$/, ''), dir: [0, 1], pos: [0, 0], flipper: k === 1 ? 'der' : 'izq', dificultad, nombre });
const TIROS = [tiroP(0, RAMPA, 'la rampa', 2), tiroP(1, CALAVERA, 'la calavera', 1), tiroP(2, ORBITA, 'la órbita', 3)];
const pt = k => ({ clase: 'tiro', tiro: k });
const retoP = (id, pasos, extra) => Object.assign({ id, tipo: id.split('-')[0], nombre: 'Reto ' + id, pasos, plazo: 35, ventana: null, dificultad: 2 }, extra || {});
const uno = (id, k) => retoP(id, [pt(k)]);
const MALDITO = retoP('maldito-0', [pt(0), pt(0), pt(0)], { nombre: 'Tiro maldito', plazo: 55, dificultad: 3 });
const COMBO = retoP('combo-0-2', [pt(0), pt(2)], { nombre: 'Combo infernal', plazo: 45, ventana: 6 });
const SIN_CAPTURA = { tiro: 1, instancia: CALAVERA, captura: false };
const planR = extra => Object.assign({
  tiros: TIROS, altar: { tiro: 1, instancia: CALAVERA, captura: true },
  multiplicador: { fuente: 'calles', instancia: 'calles_1' }, frenesi: { bumpers: [], spinner: 'spinner_1' }, ojo: null,
  retos: [MALDITO, COMBO],
}, extra || {});
const acierta = (ins, t, v) => ({ tipo: 'paso', instancia: ins, t, v: v || [0, 1, 0] });
const captura = (ins, t) => ({ tipo: 'captura', instancia: ins, t, v: [0, 0, 0] });
const expulsa = (ins, t) => ({ tipo: 'expulsion', instancia: ins, t });
const finTramo = (id, t) => ({ tipo: 'paso', instancia: id, nodo: 'fin', t });
const golpe = (ins, nodo, t) => ({ tipo: 'golpe', instancia: ins, nodo, t });
const de = (ev, tipo) => ev.filter(e => e.tipo === tipo);
const cerca = (a, b) => Math.abs(a - b) < 1e-9;
// el altar con captura: captura en t y expulsión en t + 1
const altarCaptura = (r, t) => r.eventos([captura(CALAVERA, t), expulsa(CALAVERA, t + 1)]);
// altar sin captura: acierto de la calavera en t; después, un acierto por cada paso (de tiro) del reto en curso
function completarReto(r, plan, t) {
  r.eventos([acierta(CALAVERA, t)]);
  const def = plan.retos.find(x => x.id === r.estado.reto.id);
  for (const p of def.pasos) { t += 1.5; r.eventos([acierta(plan.tiros[p.tiro].instancia, t)]); }
  return t + 1.5;
}

test('altar con captura: presenta en la captura, el plazo empieza en la expulsión', () => {
  const r = nueva(planR({ retos: [retoP('maldito-1', [pt(1), pt(1), pt(1)], { nombre: 'Tiro maldito', plazo: 55 })] }));
  const ev = lista(r);
  bola(r, 0);
  assert.deepEqual(r.estado.altar, { encendido: true, para: 'reto' });
  assert.deepEqual(r.estado.tiros, ['disponible', 'altar', 'disponible']);
  assert.equal(r.estado.reto, null);
  r.eventos([captura(CALAVERA, 2)]);
  assert.deepEqual(de(ev, 'reto_inicio').map(e => e.id), ['maldito-1']);
  assert.equal(r.estado.puntos, 1000 * 1, 'la captura que arranca puntúa como tiro');
  const e = r.estado.reto;
  assert.equal(e.id, 'maldito-1');
  assert.equal(e.nombre, 'Tiro maldito');
  assert.equal(e.presentando, true);
  assert.equal(e.paso, 0, 'el evento que arranca no es un paso');
  assert.equal(e.pasos, 3);
  assert.equal(e.progreso, 0);
  assert.equal(e.queda, 55);
  assert.equal(e.instruccion, 'Acierta la calavera');
  assert.deepEqual(r.estado.altar, { encendido: false, para: 'reto' });
  r.avanzar(2.9);
  assert.equal(r.estado.reto.queda, 55, 'en la presentación el plazo no corre');
  r.eventos([expulsa('boca_monstruo_1', 2.95)]);
  assert.equal(r.estado.reto.presentando, true, 'la expulsión de otra pieza no cuenta');
  r.eventos([expulsa(CALAVERA, 3)]);
  assert.equal(r.estado.reto.presentando, false);
  assert.equal(r.estado.reto.queda, 55);
  r.avanzar(13);
  assert.ok(cerca(r.estado.reto.queda, 45));
  r.eventos([captura(CALAVERA, 14)]);
  assert.equal(r.estado.reto.paso, 1, 'después sí cuenta la calavera');
  assert.equal(de(ev, 'reto_inicio').length, 1);
});

test('altar sin captura: el acierto arranca reto y plazo', () => {
  const r = nueva(planR({ altar: SIN_CAPTURA, retos: [retoP('maldito-1', [pt(1), pt(1), pt(1)], { plazo: 55 })] }));
  const ev = lista(r);
  bola(r, 0);
  r.eventos([captura('boca_monstruo_1', 1), acierta(CALAVERA, 1.5, [0, -1, 0])]);
  assert.equal(r.estado.reto, null, 'ni otra captura ni la bola que sale de la boca arrancan');
  r.eventos([acierta(CALAVERA, 2)]);
  assert.deepEqual(de(ev, 'reto_inicio').map(e => e.id), ['maldito-1']);
  assert.equal(r.estado.reto.presentando, false);
  assert.equal(r.estado.reto.paso, 0, 'el acierto que arranca no es un paso');
  assert.equal(r.estado.reto.queda, 55);
  assert.equal(r.estado.puntos, 1000, 'el acierto que arranca puntúa');
  r.avanzar(4);
  assert.ok(cerca(r.estado.reto.queda, 53));
  r.eventos([acierta(CALAVERA, 4.5)]);
  assert.equal(r.estado.reto.paso, 1);
});

test('maldito ×3 completa, da puntos, estrella y altar del siguiente', () => {
  const r = nueva(planR());
  const ev = lista(r);
  bola(r, 0);
  const rod = (i, t) => ({ tipo: 'paso', instancia: 'calles_1', nodo: 'rodillo_' + i, t });
  r.eventos([rod(0, 1), rod(1, 1), rod(2, 1)]);
  assert.equal(r.estado.multiplicador, 2);
  altarCaptura(r, 2);
  assert.deepEqual(r.estado.tiros, ['toca', 'apagada', 'apagada']);
  const p0 = r.estado.puntos;
  r.eventos([acierta(RAMPA, 5)]);
  assert.equal(r.estado.reto.paso, 1);
  assert.ok(cerca(r.estado.reto.progreso, 1 / 3));
  assert.deepEqual(de(ev, 'reto_paso').map(e => [e.id, e.paso]), [['maldito-0', 1]]);
  r.eventos([acierta(RAMPA, 5.5)]);
  assert.equal(r.estado.reto.paso, 1, 'la misma entrada en menos de 1 s no es otro paso');
  r.eventos([acierta(RAMPA, 7)]);
  assert.equal(r.estado.reto.paso, 2);
  r.eventos([acierta(RAMPA, 9)]);
  assert.deepEqual(de(ev, 'reto_paso').map(e => e.paso), [1, 2], 'el último paso da reto_hecho, no reto_paso');
  assert.deepEqual(de(ev, 'reto_hecho').map(e => [e.id, e.puntos]), [['maldito-0', 25000 * 3 * 2]]);
  assert.equal(r.estado.puntos, p0 + 3 * 1000 * 2 * 2 + 25000 * 3 * 2);
  assert.equal(r.estado.reto, null);
  assert.deepEqual(r.estado.estrellas, ['maldito-0']);
  assert.deepEqual(r.estado.nuevasEstrellas, ['maldito-0']);
  assert.deepEqual(r.estado.altar, { encendido: true, para: 'reto' });
  assert.deepEqual(r.estado.tiros, ['disponible', 'altar', 'disponible']);
  altarCaptura(r, 12);
  assert.equal(r.estado.reto.id, 'combo-0-2');
});

test('combo: fuera de ventana vuelve al paso 0', () => {
  const r = nueva(planR({ retos: [COMBO] }));
  const ev = lista(r);
  bola(r, 0);
  altarCaptura(r, 2);
  assert.deepEqual(r.estado.tiros, ['toca', 'apagada', 'disponible']);
  r.eventos([acierta(RAMPA, 5)]);
  assert.equal(r.estado.reto.paso, 1);
  assert.deepEqual(r.estado.tiros, ['apagada', 'apagada', 'toca']);
  assert.equal(r.estado.reto.instruccion, 'Acierta la órbita');
  r.avanzar(11.5);
  assert.equal(r.estado.reto.paso, 0, 'pasados 6 s vuelve al paso 0');
  assert.equal(r.estado.reto.id, 'combo-0-2');
  assert.equal(de(ev, 'reto_fallo').length, 0, 'sin acabarse');
  r.eventos([acierta(RAMPA, 12)]);
  assert.equal(r.estado.reto.paso, 1);
  r.eventos([acierta(ORBITA, 18.5)]);
  assert.equal(r.estado.reto.paso, 0, 'fuera de ventana, la órbita no es el paso 0');
  r.eventos([acierta(RAMPA, 20)]);
  r.eventos([acierta(RAMPA, 26.5)]);
  assert.equal(r.estado.reto.paso, 1, 'fuera de ventana, el mismo acierto vale como paso 0');
  r.eventos([acierta(ORBITA, 30)]);
  assert.deepEqual(de(ev, 'reto_hecho').map(e => e.id), ['combo-0-2']);
});

const MESA_C = {
  codigo: 'INF-C', generador: 2, tramos: [{ id: 'tr_a' }, { id: 'tr_b' }, { id: 'tr_o' }], acoples: [{ id: 'acople_1' }],
  cadenas: [
    { tiro: 0, fuente: 'izq', pasos: [RAMPA, 'tr_a', 'acople_1', 'flipper_superior_1'], destino: { instancia: 'flipper_superior_1', puerto: 'llegada_alta' }, rama: 'a' },
    { tiro: 0, fuente: 'izq', pasos: [RAMPA, 'tr_b', 'boca_monstruo_1'], destino: { expulsion: 'boca_monstruo_1' }, rama: 'b' },
    { tiro: 1, fuente: 'der', pasos: [CALAVERA], destino: { expulsion: CALAVERA } },
    { tiro: 2, fuente: 'izq', pasos: [ORBITA, 'tr_o'], destino: { caida: [0.2, 0.9] } },
  ],
};
const pasoCadena = (k, otraRama) => ({ clase: 'cadena', tiro: k, otraRama });

test('cadena con desvío: la segunda vez exige la otra rama', () => {
  const plan = planR({ retos: [retoP('cadena-0', [pasoCadena(0, false), pasoCadena(0, true)], { nombre: 'Cadena' })] });
  const r = PB.reglas.crear({ mesa: MESA_C, plan, almacen: mem() });
  r.empezar();
  const ev = lista(r);
  bola(r, 0);
  altarCaptura(r, 2);
  assert.equal(r.estado.reto.instruccion, 'Recorre la cadena de la rampa');
  assert.deepEqual(r.estado.tiros, ['toca', 'apagada', 'apagada']);
  // rama a: tramo, acople (sin sensor), flipper de módulo; su paso por zona_sup cierra el último paso y el destino
  r.eventos([acierta(RAMPA, 5)]);
  assert.ok(cerca(r.estado.reto.progreso, (0 + 1 / 4) / 2));
  r.eventos([{ tipo: 'paso', instancia: 'tr_a', nodo: 'inicio', t: 5.5 }]);
  assert.ok(cerca(r.estado.reto.progreso, (0 + 1 / 4) / 2), 'de un tramo solo cuenta su fin');
  r.eventos([finTramo('tr_a', 6)]);
  assert.ok(cerca(r.estado.reto.progreso, (0 + 2 / 4) / 2));
  r.eventos([{ tipo: 'paso', instancia: 'flipper_superior_1', nodo: 'zona_sup', t: 7 }]);
  assert.equal(r.estado.reto.paso, 1);
  assert.equal(r.estado.reto.instruccion, 'Recorre la cadena de la rampa: otra rama');
  // otra vez la rama a: no vale
  r.eventos([acierta(RAMPA, 10), finTramo('tr_a', 11), { tipo: 'paso', instancia: 'flipper_superior_1', nodo: 'zona_sup', t: 12 }]);
  assert.equal(r.estado.reto.paso, 1, 'la misma rama no vale');
  // rama b con 6.5 s entre dos eventos: la cadena empieza de nuevo
  r.eventos([acierta(RAMPA, 14), finTramo('tr_b', 20.5), captura('boca_monstruo_1', 21), expulsa('boca_monstruo_1', 22)]);
  assert.equal(r.estado.reto.paso, 1, 'más de 6 s entre eventos: empieza de nuevo');
  // rama b bien
  r.eventos([acierta(RAMPA, 24), finTramo('tr_b', 25)]);
  assert.ok(cerca(r.estado.reto.progreso, (1 + 2 / 4) / 2));
  r.eventos([captura('boca_monstruo_1', 26)]);
  assert.equal(r.estado.reto.paso, 1, 'falta la expulsión del destino');
  r.eventos([expulsa('boca_monstruo_1', 27)]);
  assert.deepEqual(de(ev, 'reto_hecho').map(e => e.id), ['cadena-0']);
});

test('cadena: destino libre basta el último tramo; destino en la zona baja', () => {
  const mesa = Object.assign({}, MESA_C, { cadenas: MESA_C.cadenas.concat([{ tiro: 1, fuente: 'der', pasos: [CALAVERA], destino: { instancia: 'zb', puerto: 'retorno_izq_1' } }]) });
  const plan = planR({ altar: { tiro: 0, instancia: RAMPA, captura: false }, retos: [retoP('cadena-2', [pasoCadena(2, false)]), retoP('cadena-1', [pasoCadena(1, false)])] });
  const r = PB.reglas.crear({ mesa, plan, almacen: mem() });
  r.empezar();
  const ev = lista(r);
  bola(r, 0);
  r.eventos([acierta(RAMPA, 2), acierta(ORBITA, 3)]);
  assert.equal(r.estado.reto.paso, 0);
  r.eventos([finTramo('tr_o', 4)]);
  assert.deepEqual(de(ev, 'reto_hecho').map(e => e.id), ['cadena-2']);
  r.eventos([acierta(RAMPA, 6), captura(CALAVERA, 7), { tipo: 'paso', instancia: 'zb', nodo: 'rodillo', t: 7.5 }]);
  assert.equal(r.estado.reto.paso, 0);
  r.eventos([{ tipo: 'paso', instancia: 'zb', nodo: 'zona_der', t: 9 }]);
  assert.deepEqual(de(ev, 'reto_hecho').map(e => e.id), ['cadena-2', 'cadena-1'], 'la llegada a zb vale; la expulsión era de otra cadena');
});

test('una cadena que acaba en un lateral se cierra con su zona_lat', () => {
  // tiro 2: la órbita, su tramo y la llegada elevada del lateral (flippers laterales §7.4, §7.5)
  const LAT = 'flipper_lateral_1';
  const mesa = Object.assign({}, MESA_C, {
    tramos: MESA_C.tramos.concat([{ id: 'tr_l' }]),
    cadenas: MESA_C.cadenas.filter(c => c.tiro !== 2).concat([{ tiro: 2, fuente: 'izq', pasos: [ORBITA, 'tr_l', LAT], destino: { instancia: LAT, puerto: 'llegada_alta' } }]),
  });
  const plan = planR({ altar: { tiro: 0, instancia: RAMPA, captura: false }, retos: [retoP('cadena-2', [pasoCadena(2, false)])] });
  const recorre = nodo => {
    const r = PB.reglas.crear({ mesa, plan, almacen: mem() });
    r.empezar();
    const ev = lista(r);
    bola(r, 0);
    r.eventos([acierta(RAMPA, 2), acierta(ORBITA, 3), finTramo('tr_l', 4)]);
    assert.equal(r.estado.reto.paso, 0);
    r.eventos([{ tipo: 'paso', instancia: LAT, nodo, t: 4.5 }]);
    return de(ev, 'reto_hecho').map(e => e.id);
  };
  assert.deepEqual(recorre('otra'), [], 'otro sensor del lateral no es la llegada');
  assert.deepEqual(recorre('zona_lat'), ['cadena-2']);
});

test('espiral y ojo: vueltas sumadas y golpes con antirrebote', () => {
  const plan = planR({ altar: SIN_CAPTURA, retos: [
    retoP('espiral', [{ clase: 'vueltas', instancia: 'spinner_1', cuantas: 20 }]),
    retoP('ojo', [0, 1, 2].map(() => ({ clase: 'golpe', instancia: 'ojo_foso_1', nodo: null }))),
    retoP('ojo-d', [0, 1, 2].map(i => ({ clase: 'golpe', instancia: 'diana_1', nodo: 'anim_diana_' + i }))),
  ] });
  const r = nueva(plan);
  const ev = lista(r);
  bola(r, 0);
  r.eventos([acierta(CALAVERA, 2)]);
  assert.equal(r.estado.reto.instruccion, 'Gira el spinner: 0/20');
  assert.deepEqual(r.estado.tiros, ['apagada', 'apagada', 'apagada']);
  r.eventos([{ tipo: 'giro', instancia: 'spinner_1', vueltas: 8, t: 3 }, { tipo: 'giro', instancia: 'spinner_2', vueltas: 10, t: 3.5 }, { tipo: 'giro', instancia: 'spinner_1', vueltas: 4, t: 4 }]);
  assert.equal(r.estado.reto.instruccion, 'Gira el spinner: 12/20');
  assert.ok(cerca(r.estado.reto.progreso, 12 / 20));
  r.eventos([{ tipo: 'giro', instancia: 'spinner_1', vueltas: 9, t: 5 }]);
  assert.deepEqual(de(ev, 'reto_hecho').map(e => e.id), ['espiral']);
  r.eventos([acierta(CALAVERA, 7)]);
  assert.equal(r.estado.reto.instruccion, 'Golpea el ojo (0/3)');
  for (let k = 0; k < 30; k++) r.eventos([golpe('ojo_foso_1', 'anim_ojo', 8 + k * 0.01)]);
  assert.equal(r.estado.reto.paso, 1, 'golpes en 0.3 s cuentan uno');
  r.eventos([golpe('ojo_foso_1', 'anim_ojo', 9)]);
  assert.equal(r.estado.reto.instruccion, 'Golpea el ojo (2/3)');
  r.eventos([golpe('ojo_foso_2', 'anim_ojo', 9.5), golpe('ojo_foso_1', 'anim_ojo', 10)]);
  assert.deepEqual(de(ev, 'reto_hecho').map(e => e.id), ['espiral', 'ojo']);
  r.eventos([acierta(CALAVERA, 12)]);
  r.eventos([golpe('diana_1', 'anim_diana_1', 13)]);
  assert.equal(r.estado.reto.paso, 0, 'los blancos de la diana, en orden');
  r.eventos([golpe('diana_1', 'anim_diana_0', 13.5)]);
  assert.equal(r.estado.reto.instruccion, 'Golpea el blanco 2 de la diana (1/3)');
  r.eventos([golpe('diana_1', 'anim_diana_1', 14), golpe('diana_1', 'anim_diana_2', 14.5)]);
  assert.deepEqual(de(ev, 'reto_hecho').map(e => e.id), ['espiral', 'ojo', 'ojo-d']);
});

test('plazo agotado y bola perdida fallan; el siguiente intento es el mismo reto', () => {
  const r = nueva(planR({ altar: SIN_CAPTURA }));
  const ev = lista(r);
  bola(r, 0);
  r.eventos([acierta(CALAVERA, 2), acierta(RAMPA, 4)]);
  assert.equal(r.estado.reto.paso, 1);
  r.avanzar(56.9);
  assert.ok(r.estado.reto, 'aún dentro del plazo');
  r.avanzar(57.1);
  assert.deepEqual(de(ev, 'reto_fallo').map(e => [e.id, e.motivo]), [['maldito-0', 'plazo']]);
  assert.equal(r.estado.reto, null);
  assert.deepEqual(r.estado.altar, { encendido: true, para: 'reto' });
  assert.equal(de(ev, 'reto_hecho').length, 0);
  r.eventos([acierta(CALAVERA, 60)]);
  assert.equal(r.estado.reto.id, 'maldito-0', 'se repite el fallido');
  assert.equal(r.estado.reto.paso, 0);
  pierde(r, 62);
  assert.deepEqual(de(ev, 'reto_fallo').map(e => e.motivo), ['plazo', 'bola']);
  assert.equal(r.estado.bola, 2);
  assert.equal(r.estado.reto, null);
  r.eventos([{ tipo: 'reposicion', t: 62.8 }]);
  bola(r, 70);
  r.eventos([acierta(CALAVERA, 72)]);
  assert.equal(r.estado.reto.id, 'maldito-0');
  pierde(r, 75);
  assert.equal(de(ev, 'bola_salvada').length, 1);
  assert.equal(r.estado.reto.id, 'maldito-0', 'la bola salvada no falla el reto');
  r.encenderBolaExtra();
  pierde(r, 90);
  assert.equal(r.estado.bola, 2);
  assert.equal(r.estado.reto, null, 'perder la bola falla el reto aunque la cubra la bola extra');
  assert.equal(de(ev, 'reto_fallo').length, 3);
  pierde(r, 100);
  r.eventos([acierta(CALAVERA, 110)]);
  pierde(r, 120);
  const orden = ev.map(e => e.tipo).filter(t => t === 'reto_fallo' || t === 'fin_partida');
  assert.deepEqual(orden.slice(-2), ['reto_fallo', 'fin_partida']);
  r.eventos([acierta(CALAVERA, 130)]);
  assert.equal(r.estado.reto, null, 'tras el fin no arranca nada');
  assert.equal(r.estado.altar.encendido, false);
});

test('el plazo no corre sin avanzar el tiempo ni con la bola en el lanzador', () => {
  const r = nueva(planR({ altar: SIN_CAPTURA }));
  bola(r, 0);
  r.eventos([acierta(CALAVERA, 2)]);
  for (let k = 0; k < 1000; k++) r.avanzar(5);
  assert.ok(cerca(r.estado.reto.queda, 52));
  r.eventos([{ tipo: 'caida', instancia: null, t: 6 }]);
  assert.equal(r.estado.reto.id, 'maldito-0', 'salvada');
  r.eventos([{ tipo: 'reposicion', t: 6.8 }]);
  const q = r.estado.reto.queda;
  assert.ok(cerca(q, 55 - 4.8));
  r.avanzar(30);
  assert.equal(r.estado.reto.queda, q, 'con la bola en el lanzador no corre');
  r.eventos([{ tipo: 'lanzamiento', t: 30 }]);
  r.avanzar(32);
  assert.ok(cerca(r.estado.reto.queda, q - 2));
  r.eventos([{ tipo: 'atasco', t: 33, pos: [0, 0, 0] }]);
  r.avanzar(40);
  assert.ok(cerca(r.estado.reto.queda, q - 3), 'tras un atasco la bola vuelve al lanzador');
  r.eventos([{ tipo: 'lanzamiento', t: 40 }]);
  r.avanzar(41);
  assert.ok(cerca(r.estado.reto.queda, q - 4));
});

test('bola extra al 3.er reto, una vez', () => {
  const plan = planR({ altar: SIN_CAPTURA, retos: [uno('a', 0), uno('b', 2), uno('c', 0), uno('d', 2)] });
  const r = nueva(plan);
  const ev = lista(r);
  const encendidas = () => ev.filter(e => e.tipo === 'bola_extra' && e.estado === 'encendida').length;
  bola(r, 0);
  let t = completarReto(r, plan, 2);
  t = completarReto(r, plan, t);
  assert.equal(r.estado.bolaExtra, 'no');
  t = completarReto(r, plan, t);
  assert.equal(r.estado.bolaExtra, 'encendida');
  assert.equal(encendidas(), 1);
  t = completarReto(r, plan, t);
  assert.deepEqual(r.estado.altar, { encendido: true, para: 'final' });
  r.eventos([acierta(CALAVERA, t)]);
  r.avanzar(t + 46);
  assert.deepEqual(r.estado.altar, { encendido: true, para: 'reto' });
  t += 47;
  for (let k = 0; k < 3; k++) t = completarReto(r, plan, t);
  assert.equal(de(ev, 'reto_hecho').length, 7);
  assert.equal(encendidas(), 1, 'una vez por partida');
  // con 3 retos, al 2.º
  const plan3 = planR({ altar: SIN_CAPTURA, retos: [uno('a', 0), uno('b', 2), uno('c', 0)] });
  const o = nueva(plan3);
  bola(o, 0);
  t = completarReto(o, plan3, 2);
  assert.equal(o.estado.bolaExtra, 'no');
  completarReto(o, plan3, t);
  assert.equal(o.estado.bolaExtra, 'encendida');
});

test('modo final: jackpots que suben, súper jackpot y estrella final', () => {
  const al = mem();
  const r = nueva(planR({ retos: [uno('a', 0), uno('b', 2)] }), al);
  const ev = lista(r);
  bola(r, 0);
  altarCaptura(r, 2); r.eventos([acierta(RAMPA, 4)]);
  assert.deepEqual(r.estado.altar, { encendido: true, para: 'reto' });
  altarCaptura(r, 6); r.eventos([acierta(ORBITA, 8)]);
  assert.deepEqual(r.estado.altar, { encendido: true, para: 'final' });
  assert.deepEqual(r.estado.tiros, ['disponible', 'altar', 'disponible']);
  assert.equal(r.estado.final, null);
  r.eventos([captura(CALAVERA, 10)]);
  assert.equal(de(ev, 'final_inicio').length, 1);
  assert.deepEqual(r.estado.final, { activo: false, queda: 45, acertados: [] });
  assert.deepEqual(r.estado.tiros, ['toca', 'toca', 'toca']);
  assert.equal(r.estado.reto, null);
  assert.equal(r.estado.altar.encendido, false);
  assert.equal(de(ev, 'jackpot').length, 0, 'la captura que arranca no es jackpot');
  r.avanzar(10.9);
  assert.equal(r.estado.final.queda, 45, 'en la presentación no corre');
  r.eventos([expulsa(CALAVERA, 11)]);
  assert.equal(r.estado.final.activo, true);
  r.avanzar(13);
  assert.ok(cerca(r.estado.final.queda, 43));
  const p0 = r.estado.puntos;
  r.eventos([acierta(RAMPA, 13)]);
  r.eventos([acierta(RAMPA, 14.5)]);
  r.eventos([acierta(ORBITA, 15)]);
  assert.deepEqual(de(ev, 'jackpot').map(e => e.puntos), [50000, 75000, 100000]);
  assert.deepEqual(r.estado.tiros, ['hecha', 'toca', 'hecha']);
  assert.deepEqual(r.estado.final.acertados, [0, 2]);
  r.eventos([captura(CALAVERA, 16)]);
  assert.deepEqual(de(ev, 'jackpot').map(e => e.puntos), [50000, 75000, 100000, 125000]);
  assert.deepEqual(de(ev, 'super_jackpot').map(e => e.puntos), [500000]);
  assert.deepEqual(de(ev, 'final_fin').map(e => e.completo), [true]);
  assert.equal(r.estado.puntos, p0 + 2 * 2000 + 3000 + 1000 + 50000 + 75000 + 100000 + 125000 + 500000);
  assert.equal(r.estado.estrellaFinal, true);
  assert.equal(JSON.parse(al.d[PB.reglas.clave({ codigo: 'INF-X', generador: 2 })]).final, true);
  assert.equal(r.estado.final, null);
  assert.deepEqual(r.estado.altar, { encendido: true, para: 'reto' }, 'los retos vuelven a empezar');
  assert.deepEqual(r.estado.estrellas, ['a', 'b'], 'las estrellas se quedan');
  r.eventos([expulsa(CALAVERA, 17)]);
  assert.equal(r.estado.reto, null, 'el mismo acierto no arranca un reto');
  altarCaptura(r, 18);
  assert.equal(r.estado.reto.id, 'a');
});

test('modo final: se acaba al agotar el plazo o al perder la bola', () => {
  const plan = planR({ altar: SIN_CAPTURA, retos: [uno('a', 0)] });
  const r = nueva(plan);
  const ev = lista(r);
  bola(r, 0);
  let t = completarReto(r, plan, 2);
  r.eventos([acierta(CALAVERA, t)]);
  assert.deepEqual(r.estado.final, { activo: true, queda: 45, acertados: [] }, 'sin captura el plazo empieza con el acierto');
  r.eventos([{ tipo: 'reposicion', t: t + 1 }]);
  r.avanzar(t + 20);
  assert.ok(cerca(r.estado.final.queda, 44), 'con la bola en el lanzador no corre');
  r.eventos([{ tipo: 'lanzamiento', t: t + 20 }]);
  r.avanzar(t + 63.5);
  assert.ok(cerca(r.estado.final.queda, 0.5), '1 s antes de la reposición y 44 s desde el lanzamiento');
  r.avanzar(t + 64.5);
  assert.deepEqual(de(ev, 'final_fin').map(e => e.completo), [false]);
  assert.equal(de(ev, 'super_jackpot').length, 0);
  assert.equal(r.estado.estrellaFinal, false);
  assert.deepEqual(r.estado.altar, { encendido: true, para: 'reto' });
  t = completarReto(r, plan, t + 66);
  r.eventos([acierta(CALAVERA, t)]);
  pierde(r, t + 2);
  assert.deepEqual(de(ev, 'final_fin').map(e => e.completo), [false, false]);
  assert.equal(r.estado.final, null);
  assert.deepEqual(r.estado.altar, { encendido: true, para: 'reto' });
});

test('estrellas guardadas al completar, aunque no se acabe la partida', () => {
  const k = PB.reglas.clave({ codigo: 'INF-X', generador: 2 });
  const al = mem({ [k]: JSON.stringify({ record: 900, estrellas: ['viejo', 'b'], final: false }) });
  const plan = planR({ altar: SIN_CAPTURA, retos: [uno('a', 0), uno('b', 2)] });
  const r = nueva(plan, al);
  bola(r, 0);
  assert.deepEqual(r.estado.estrellas, ['b']);
  const t = completarReto(r, plan, 2);
  const g = JSON.parse(al.d[k]);
  assert.deepEqual(g.estrellas, ['viejo', 'b', 'a']);
  assert.equal(g.record, 900, 'el récord no se toca a media partida');
  assert.deepEqual(r.estado.estrellas, ['b', 'a']);
  assert.deepEqual(r.estado.nuevasEstrellas, ['a']);
  completarReto(r, plan, t);
  assert.deepEqual(r.estado.nuevasEstrellas, ['a'], 'la ya guardada no es nueva');
  assert.deepEqual(JSON.parse(al.d[k]).estrellas, ['viejo', 'b', 'a']);
  r.empezar();
  assert.deepEqual(r.estado.nuevasEstrellas, []);
  assert.deepEqual(r.estado.estrellas, ['b', 'a']);
  const roto = { leer() { throw new Error('x'); }, escribir() { throw new Error('x'); } };
  const o = nueva(plan, roto);
  bola(o, 0);
  completarReto(o, plan, 2);
  assert.deepEqual(o.estado.estrellas, ['a'], 'con el almacén roto se juega igual');
});

test('plan sin altar (mesa mínima): capturas y aciertos no arrancan nada', () => {
  const mesa = PB.generador.minima(1, 1, B);
  const plan = PB.retos.preparar(mesa, B);
  assert.equal(plan.altar, null);
  assert.deepEqual(plan.retos, []);
  for (const [r, n] of [[PB.reglas.crear({ mesa, plan, almacen: mem() }), 0], [PB.reglas.crear({ mesa: { codigo: 'INF-X', generador: 2 }, plan: planA(), almacen: mem() }), 1]]) {
    r.empezar();
    const ev = lista(r);
    bola(r, 0);
    r.eventos([captura(ENT, 1), expulsa(ENT, 2), acierta(ENT, 3), captura(CALAVERA, 5), acierta(RAMPA, 7)]);
    assert.equal(r.estado.altar, null);
    assert.equal(r.estado.reto, null);
    assert.equal(r.estado.final, null);
    assert.deepEqual(r.estado.tiros, Array(n).fill('disponible'));
    assert.equal(ev.filter(e => /^(reto|final)_/.test(e.tipo)).length, 0);
  }
});

// ---------------------------------------------------------------- revisión final: lámparas del ojo y altar del modo final
test('estado.ojo con diana: el golpe que toca, los siguientes disponibles y los hechos; fuera del reto, apagadas', () => {
  const OJO_D = retoP('ojo', [0, 1, 2].map(i => ({ clase: 'golpe', instancia: 'diana_2', nodo: 'anim_diana_' + i })), { nombre: 'El ojo' });
  // diana reflejada: el blanco 0 queda a la derecha
  const plan = planR({ altar: SIN_CAPTURA, ojo: { instancia: 'diana_2', modulo: 'diana', blancos: ['derecho', 'central', 'izquierdo'] }, retos: [OJO_D, uno('a', 0)] });
  const r = nueva(plan);
  const apagadas = ['apagada', 'apagada', 'apagada'];
  assert.deepEqual(r.estado.ojo, apagadas);
  bola(r, 0);
  assert.deepEqual(r.estado.ojo, apagadas, 'sin reto, apagadas');
  r.eventos([acierta(CALAVERA, 2)]);
  assert.deepEqual(r.estado.ojo, ['toca', 'disponible', 'disponible']);
  assert.equal(r.estado.reto.instruccion, 'Golpea el blanco derecho de la diana (0/3)');
  r.eventos([golpe('diana_2', 'anim_diana_1', 3)]);
  assert.deepEqual(r.estado.ojo, ['toca', 'disponible', 'disponible'], 'fuera de orden no cuenta');
  r.eventos([golpe('diana_2', 'anim_diana_0', 4)]);
  assert.deepEqual(r.estado.ojo, ['hecha', 'toca', 'disponible']);
  assert.equal(r.estado.reto.instruccion, 'Golpea el blanco central de la diana (1/3)');
  r.eventos([golpe('diana_2', 'anim_diana_1', 5)]);
  assert.deepEqual(r.estado.ojo, ['hecha', 'hecha', 'toca']);
  assert.equal(r.estado.reto.instruccion, 'Golpea el blanco izquierdo de la diana (2/3)');
  r.eventos([golpe('diana_2', 'anim_diana_2', 6)]);
  assert.equal(r.estado.reto, null);
  assert.deepEqual(r.estado.ojo, apagadas, 'completado, se apagan');
  r.eventos([acierta(CALAVERA, 8)]);
  assert.equal(r.estado.reto.id, 'a');
  assert.deepEqual(r.estado.ojo, apagadas, 'con otro reto, apagadas');
});

test('estado.ojo con el ojo del foso: una lámpara que toca en los tres golpes; plazo agotado o sin ojo', () => {
  const OJO_F = retoP('ojo', [0, 1, 2].map(() => ({ clase: 'golpe', instancia: 'ojo_foso_1', nodo: null })), { nombre: 'El ojo' });
  const plan = planR({ altar: SIN_CAPTURA, ojo: { instancia: 'ojo_foso_1', modulo: 'ojo_foso' }, retos: [OJO_F] });
  const r = nueva(plan);
  assert.deepEqual(r.estado.ojo, ['apagada']);
  bola(r, 0);
  r.eventos([acierta(CALAVERA, 2)]);
  assert.deepEqual(r.estado.ojo, ['toca']);
  r.eventos([golpe('ojo_foso_1', 'anim_ojo', 3)]);
  assert.equal(r.estado.reto.paso, 1);
  assert.deepEqual(r.estado.ojo, ['toca']);
  r.avanzar(2 + 35 + 0.1);
  assert.equal(r.estado.reto, null, 'plazo agotado');
  assert.deepEqual(r.estado.ojo, ['apagada']);
  // un plan sin ojo no tiene lámparas del ojo
  assert.deepEqual(nueva(planR()).estado.ojo, []);
});

test('altar del modo final: al completar el último reto pasa a «final» y se avisa una vez por vuelta', () => {
  const plan = planR({ altar: SIN_CAPTURA, retos: [uno('a', 0), uno('b', 2)] });
  const r = nueva(plan);
  const ev = lista(r);
  bola(r, 0);
  let t = completarReto(r, plan, 2);
  assert.deepEqual(r.estado.altar, { encendido: true, para: 'reto' });
  assert.equal(de(ev, 'altar_final').length, 0);
  t = completarReto(r, plan, t);
  assert.deepEqual(r.estado.altar, { encendido: true, para: 'final' });
  assert.deepEqual(r.estado.tiros, ['disponible', 'altar', 'disponible']);
  assert.equal(de(ev, 'altar_final').length, 1);
  const tipos = ev.map(e => e.tipo);
  assert.ok(tipos.lastIndexOf('reto_hecho') < tipos.indexOf('altar_final'), 'después del reto que lo abre');
  r.eventos([acierta(CALAVERA, t)]);
  assert.ok(r.estado.final, 'el altar arranca el modo final');
  assert.equal(r.estado.altar.encendido, false);
  r.avanzar(t + 46);
  assert.deepEqual(r.estado.altar, { encendido: true, para: 'reto' }, 'acabado el modo final, los retos vuelven a empezar');
  t = completarReto(r, plan, t + 47);
  assert.equal(de(ev, 'altar_final').length, 1);
  completarReto(r, plan, t);
  assert.equal(de(ev, 'altar_final').length, 2, 'la segunda vuelta vuelve a avisar');
});

// ---- blancos compartidos: dos tiros con la misma instancia (uno de abajo y uno de un lateral) son un solo blanco
const LATERAL = tiroP(3, RAMPA, 'la rampa', 4);   // la rampa, con un tiro más desde un flipper lateral
LATERAL.flipper = 'flipper_lateral_1:lat';
const TIROS_C = TIROS.concat([LATERAL]);
const planC = extra => planR(Object.assign({ tiros: TIROS_C }, extra || {}));

test('compartido: las flechas de los dos tiros de un blanco llevan siempre el mismo estado', () => {
  // altar sin captura en el blanco compartido
  let r = nueva(planC({ altar: { tiro: 0, instancia: RAMPA, captura: false } }));
  bola(r, 0);
  assert.deepEqual(r.estado.tiros, ['altar', 'disponible', 'disponible', 'altar']);
  // reto de un paso a ese blanco con el tiro de menor k: toca los dos; el resto, apagados
  r = nueva(planC({ altar: SIN_CAPTURA, retos: [uno('a', 0), uno('b', 2)] }));
  bola(r, 0);
  r.eventos([acierta(CALAVERA, 2)]);
  assert.deepEqual(r.estado.tiros, ['toca', 'apagada', 'apagada', 'toca']);
  // un paso posterior de un blanco compartido: disponible en los dos
  r = nueva(planC({ altar: SIN_CAPTURA, retos: [retoP('combo-1-0', [pt(1), pt(0)])] }));
  bola(r, 0);
  r.eventos([acierta(CALAVERA, 2)]);
  assert.deepEqual(r.estado.tiros, ['disponible', 'toca', 'apagada', 'disponible']);
});

test('compartido: acertar el blanco desde cualquiera de los dos cuenta una vez, con la dificultad del tiro de menor k', () => {
  const r = nueva(planC({ altar: SIN_CAPTURA, retos: [retoP('combo-0-2', [pt(0), pt(2)], { ventana: 6 })] }));
  const ev = lista(r);
  bola(r, 0);
  r.eventos([acierta(CALAVERA, 2)]);
  r.eventos([acierta(RAMPA, 4)]);   // el paso 0: el blanco compartido, entrando por el puerto de los dos
  assert.equal(r.estado.reto.paso, 1);
  assert.equal(de(ev, 'puntos').filter(e => e.motivo === 'tiro' && e.k === 0).length, 1);
  assert.equal(de(ev, 'puntos').filter(e => e.motivo === 'tiro' && e.k === 3).length, 0, 'el tiro de mayor k no puntúa aparte');
  assert.equal(de(ev, 'puntos').find(e => e.motivo === 'tiro' && e.k === 0).cantidad, 1000 * 2);
});

test('compartido: en el modo final el blanco cuenta una vez y los dos tiros pasan a «hecha» a la vez', () => {
  const plan = planC({ altar: SIN_CAPTURA, retos: [uno('a', 0)] });
  const r = nueva(plan);
  bola(r, 0);
  r.eventos([acierta(CALAVERA, 2)]);
  r.eventos([acierta(RAMPA, 4)]);                  // completa el reto
  r.eventos([acierta(CALAVERA, 6)]);               // abre el modo final
  assert.deepEqual(r.estado.tiros, ['toca', 'toca', 'toca', 'toca']);
  r.eventos([acierta(RAMPA, 8)]);
  assert.deepEqual(r.estado.tiros, ['hecha', 'toca', 'toca', 'hecha']);
  assert.deepEqual(r.estado.final.acertados, [0], 'un blanco, con su tiro de menor k');
  r.eventos([acierta(CALAVERA, 10), acierta(ORBITA, 10)]);
  assert.equal(r.estado.final, null, 'con los tres blancos hechos acaba (súper jackpot)');
  assert.equal(r.estado.estrellaFinal, true);
});
