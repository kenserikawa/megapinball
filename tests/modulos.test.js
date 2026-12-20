const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar, biblioteca } = require('./util.js');
const { norma, fisica, geom } = cargar('geom', 'norma', 'fisica');
const R = fisica.R_BOLA, PASO = fisica.PASO;
const LIM = { xmin: -1, xmax: 1, ymin: -1, ymax: 2 };

let B;
const bib = () => (B || (B = biblioteca()));

function mundoCon(...colocados) {
  const m = fisica.crearMundo({ limites: LIM, agujeros: colocados.flatMap(c => c.agujeros) });
  for (const c of colocados) for (const k of c.colisionadores) m.anadir(k);
  return m;
}
function valida(id) {
  const b = bib()[id];
  assert.ok(b, 'falta el módulo ' + id);
  assert.equal(b.info.estanco, true);
  assert.deepEqual(norma.validarFicha(b.ficha, b.info), []);
}

test('biblioteca compilada: bumper', () => valida('bumper'));

test('el bumper golpea', () => {
  const b = bib().bumper;
  const c = norma.colocar(b.ficha, b.info, { pos: [0, 0.6], giro: 0, espejo: false }, 'bum1');
  const m = mundoCon(c);
  m.ponerBola([0, 0.5, R], [0, 0.5, 0]);
  let vmax = 0; const ev = [];
  for (let i = 0; i < 400; i++) { ev.push(...m.avanzar(PASO)); if (m.bola.v[1] < 0) vmax = Math.max(vmax, -m.bola.v[1]); }
  // la patada saca la bola lenta a la velocidad de su impulso (1 m/s), y la mesa la acelera luego hacia −Y
  assert.ok(vmax >= 1.0, String(vmax));
  const g = ev.find(e => e.tipo === 'golpe');
  assert.ok(g && g.instancia === 'bum1' && g.nodo === 'anim_cap');
});



test('zona_baja válida', () => valida('zona_baja'));

test('diana válida', () => valida('diana'));
test('la diana del centro avisa', () => {
  const b = bib().diana;
  const c = norma.colocar(b.ficha, b.info, { pos: [0, 0.5], giro: 0, espejo: false }, 'dia1');
  const m = mundoCon(c);
  m.ponerBola([0, 0.40, R], [0, 1, 0]);
  const ev = [];
  for (let i = 0; i < 600; i++) ev.push(...m.avanzar(PASO));
  const g = ev.find(e => e.tipo === 'golpe');
  assert.ok(g && g.instancia === 'dia1' && g.nodo === 'anim_diana_1', JSON.stringify(ev));
  assert.ok(m.bola.v[1] < 0, String(m.bola.v[1]));
});

const { ensamblar, tramos } = cargar('marco', 'tramos', 'ensamblar');
const correrHasta = (m, s, fin) => { const ev = []; for (let t = 0; t < s && !fin(ev); t += 0.01) ev.push(...m.avanzar(0.01)); return ev; };

test('rampa_entrada válida', () => valida('rampa_entrada'));
test('entra en la rampa', () => {
  const b = bib().rampa_entrada;
  const ins = { id: 'ent', modulo: 'rampa_entrada', pos: [0, 0.3], giro: 0, espejo: false };
  const sal = norma.colocar(b.ficha, b.info, ins, 'ent').puertos.find(p => p.id === 'salida');
  const puntos = tramos.trazar({ desde: { pos: sal.pos, dir: sal.dir }, hasta: { pos: [0, 0.6, 0.08], dir: [0, 1, 0.24] } });
  const t = { id: 'r1', tipo: 'rampa', desde: { instancia: 'ent', puerto: 'salida' }, hasta: { caida: [0, 0.6] }, puntos };
  const e = ensamblar.mundo({ fx: 1, fy: 1, orbitas: { izq: false, der: false }, instancias: [ins], tramos: [t] }, bib());
  e.mundo.ponerBola([0, 0.20, R], [0, 2.5, 0]);
  const ev = correrHasta(e.mundo, 3, ev => ev.some(x => x.nodo === 'fin'));
  assert.ok(ev.some(x => x.tipo === 'paso' && x.instancia === 'ent'), JSON.stringify(ev));
  assert.ok(ev.some(x => x.tipo === 'paso' && x.instancia === 'r1' && x.nodo === 'fin'), JSON.stringify(e.mundo.bola));
});

test('orbita_entrada válida', () => valida('orbita_entrada'));
test('entra en la órbita', () => {
  const b = bib().orbita_entrada;
  const ins = { id: 'orb', modulo: 'orbita_entrada', pos: [-0.216, 0.45], giro: 0, espejo: false };
  const sal = norma.colocar(b.ficha, b.info, ins, 'orb').puertos.find(p => p.id === 'salida');
  const puntos = tramos.trazar({ desde: { pos: sal.pos, dir: sal.dir }, hasta: { pos: [-0.216, 0.705, 0], dir: [0, 1, 0] } });
  const t = { id: 'g1', tipo: 'guia_suelo', lado: 'der', desde: { instancia: 'orb', puerto: 'salida' }, hasta: { arco: 'izq' }, puntos };
  // con órbita en ese lado (sin ella el marco pone un deflector al final del arco)
  const e = ensamblar.mundo({ fx: 1, fy: 1, orbitas: { izq: true, der: false }, instancias: [ins], tramos: [t] }, bib());
  e.mundo.ponerBola([-0.216, 0.36, R], [0, 2.5, 0]);
  const ev = correrHasta(e.mundo, 3, ev => ev.some(x => x.nodo === 'fin'));
  assert.ok(ev.some(x => x.tipo === 'paso' && x.instancia === 'orb'), JSON.stringify(ev));
  assert.ok(ev.some(x => x.tipo === 'paso' && x.instancia === 'g1' && x.nodo === 'fin'), JSON.stringify(e.mundo.bola));
});

test('scoop_calavera válido', () => valida('scoop_calavera'));
test('el scoop captura y expulsa', () => {
  const b = bib().scoop_calavera;
  const c = norma.colocar(b.ficha, b.info, { pos: [0, 0.5], giro: 30, espejo: false }, 'sc1');
  const m = mundoCon(c);
  m.ponerBola([0, 0.40, R], [0, 1, 0]);
  const ev = [];
  let vSal = null;
  for (let i = 0; i < 4 * 1200 && !vSal; i++) {
    const nuevos = m.avanzar(PASO);
    ev.push(...nuevos);
    if (nuevos.some(e => e.tipo === 'expulsion')) vSal = m.bola.v.slice();
  }
  const cap = ev.find(e => e.tipo === 'captura'), exp = ev.find(e => e.tipo === 'expulsion');
  assert.ok(cap && exp && cap.instancia === 'sc1' && exp.instancia === 'sc1', JSON.stringify(ev));
  assert.ok(Math.abs(exp.t - cap.t - 1.0) <= 0.02, String(exp.t - cap.t));
  const esperada = geom.rot2([0, -1], 30).map(v => v * 1.6);
  assert.ok(Math.abs(vSal[0] - esperada[0]) < 0.05 && Math.abs(vSal[1] - esperada[1]) < 0.05, JSON.stringify(vSal));
});

test('el scoop captura una bola rápida y ladeada', () => {
  // un tiro real llega a 2–3 m/s y hasta 20° fuera del eje: no le da tiempo a caer en el agujero
  const b = bib().scoop_calavera;
  for (const [ang, v] of [[0, 2.6], [15, 2.6], [-15, 3.2]]) {
    const c = norma.colocar(b.ficha, b.info, { pos: [0, 0.5], giro: 0, espejo: false }, 'sc1');
    const m = mundoCon(c);
    const d = geom.rot2([0, 1], ang);
    m.ponerBola([-d[0] * 0.08, 0.47 - d[1] * 0.08, R], [d[0] * v, d[1] * v, 0]);
    let cap = null;
    for (let i = 0; i < 0.5 * 1200 && !cap; i++) cap = m.avanzar(PASO).find(e => e.tipo === 'captura');
    assert.ok(cap && cap.instancia === 'sc1', `${ang}° a ${v} m/s: sin captura`);
  }
});

test('el scoop no deja caer la bola por el borde del agujero', () => {
  // bola lenta que entra por la esquina de la boca: cae en el agujero antes del fondo de la U
  const b = bib().scoop_calavera;
  for (const x of [-0.012, 0, 0.012]) {
    const c = norma.colocar(b.ficha, b.info, { pos: [0, 0.5], giro: 0, espejo: false }, 'sc1');
    const m = mundoCon(c);
    m.ponerBola([x, 0.5 - 0.035, R], [0, 0.25, 0]);
    let fin = null;
    for (let i = 0; i < 1.5 * 1200 && !fin; i++) fin = m.avanzar(PASO).find(e => e.tipo === 'captura' || e.tipo === 'perdida');
    assert.ok(fin && fin.tipo === 'captura', `x=${x}: ${fin ? fin.tipo : 'nada'} en ${m.bola.p.map(v => v.toFixed(3))}`);
  }
});

test('la entrada de la rampa no hace saltar la bola', () => {
  // la cuña recta de 15° hacía botar la bola ~0.1 s: con la boca curva, la bola sigue el suelo
  const { tramos } = cargar('marco', 'tramos');
  const b = bib().rampa_entrada;
  for (const v of [1.8, 2.6, 3.6]) for (const ang of [0, 8]) {
    const c = norma.colocar(b.ficha, b.info, { pos: [0, 0.5], giro: 0, espejo: false }, 'ra');
    const m = mundoCon(c);
    const S = c.puertos.find(p => p.id === 'salida');
    const sl = S.dir[2] / Math.hypot(S.dir[0], S.dir[1]);
    const t = { id: 'tr', tipo: 'rampa', puntos: Array.from({ length: 21 }, (_, i) => [S.pos[0], S.pos[1] + 0.01 * i, S.pos[2] + sl * 0.01 * i]), cambio: 20 };
    for (const k of tramos.colisionadores(t)) m.anadir(k);
    const d = geom.rot2([0, 1], ang);
    m.ponerBola([-d[0] * 0.1, 0.46 - d[1] * 0.1, R], [d[0] * v, d[1] * v, 0]);
    let aire = 0;
    for (let i = 0; i < 0.4 * 1200 && m.bola.p[1] < 0.75; i++) {
      m.avanzar(PASO);
      if (m.bola.p[1] > 0.48 && !m._interno.contacto) aire++;
    }
    assert.ok(aire * PASO < 0.02, `${v} m/s a ${ang}°: ${(aire * PASO * 1000).toFixed(0)} ms en el aire`);
  }
});

test('los macizos de las fichas: una bola soltada encima no se queda dentro y rueda fuera en 2 s', () => {
  // para todo módulo con macizos: 12 bolas por macizo, soltadas desde encima de puntos al azar del polígono
  const r = require('../src/rng.js').crear(5);
  let n = 0, modulos = 0;
  for (const [id, b] of Object.entries(bib())) {
    if (!(b.ficha.macizos || []).length) continue;
    modulos++;
    const c = norma.colocar(b.ficha, b.info, { pos: [0, 0.5], giro: 0, espejo: false }, id);
    const detector = cargar('macizos').macizos.detector([c]);
    for (const mz of c.macizos) {
      const xs = mz.poligono.map(q => q[0]), ys = mz.poligono.map(q => q[1]);
      for (let k = 0; k < 12; k++) {
        const p = [r.entre(Math.min(...xs), Math.max(...xs)), r.entre(Math.min(...ys), Math.max(...ys))];
        if (!geom.puntoEnPoligono(p, mz.poligono)) continue;
        n++;
        const m = mundoCon(c);
        m.ponerBola([p[0], p[1], mz.z0 + mz.alto + 0.03], [r.entre(-0.3, 0.3), r.entre(-0.8, 0), r.entre(-0.6, 0)]);
        for (let t = 0; t < 2 && m.bola.activa; t += 0.01) {
          m.avanzar(0.01);
          assert.equal(detector(m.bola.p), null, `${id}: bola soltada sobre (${p.map(v => v.toFixed(3))}) dentro de un macizo en ${m.bola.p.map(v => v.toFixed(3))}`);
        }
        // al terminar, o ha salido por el borde del macizo o por el hueco de la mesa: no está encima parada
        if (m.bola.activa) assert.ok(!geom.puntoEnPoligono([m.bola.p[0], m.bola.p[1]], mz.poligono), `${id}: la bola sigue encima del macizo en ${m.bola.p.map(v => v.toFixed(3))}`);
      }
    }
  }
  assert.ok(modulos >= 4, 'solo ' + modulos + ' módulos con macizos');
  assert.ok(n >= 40, 'solo ' + n + ' bolas');
});

test('ojo_foso válido', () => valida('ojo_foso'));
test('el ojo avisa desde cualquier lado', () => {
  const b = bib().ojo_foso;
  for (let k = 0; k < 8; k++) {
    const d = geom.rot2([0, 1], k * 45);
    const c = norma.colocar(b.ficha, b.info, { pos: [0, 0.5], giro: 0, espejo: false }, 'oj1');
    const detector = cargar('macizos').macizos.detector([c]);
    const m = mundoCon(c);
    m.ponerBola([-d[0] * 0.15, 0.5 - d[1] * 0.15, R], [d[0], d[1], 0]);
    let g = null;
    for (let i = 0; i < 1.5 * 1200 && !g; i++) {
      const ev = m.avanzar(PASO);
      assert.equal(detector(m.bola.p), null, `${k * 45}°: bola dentro de un macizo en ${m.bola.p.map(v => v.toFixed(3))}`);
      g = ev.find(e => e.tipo === 'golpe');
    }
    assert.ok(g && g.instancia === 'oj1', `${k * 45}°: sin golpe del ojo`);
  }
});

test('portal válido', () => valida('portal'));
test('el portal captura y expulsa', () => {
  const b = bib().portal;
  const c = norma.colocar(b.ficha, b.info, { pos: [0, 0.5], giro: 30, espejo: false }, 'po1');
  const m = mundoCon(c);
  m.ponerBola([0, 0.40, R], [0, 1, 0]);
  const ev = [];
  let vSal = null;
  for (let i = 0; i < 4 * 1200 && !vSal; i++) {
    const nuevos = m.avanzar(PASO);
    ev.push(...nuevos);
    if (nuevos.some(e => e.tipo === 'expulsion')) vSal = m.bola.v.slice();
  }
  const cap = ev.find(e => e.tipo === 'captura'), exp = ev.find(e => e.tipo === 'expulsion');
  assert.ok(cap && exp && cap.instancia === 'po1' && exp.instancia === 'po1', JSON.stringify(ev));
  assert.ok(Math.abs(exp.t - cap.t - 1.0) <= 0.02, String(exp.t - cap.t));
  const esperada = geom.rot2([0, -1], 30).map(v => v * 1.6);
  assert.ok(Math.abs(vSal[0] - esperada[0]) < 0.05 && Math.abs(vSal[1] - esperada[1]) < 0.05, JSON.stringify(vSal));
});

test('spinner válido', () => valida('spinner'));
test('el spinner deja pasar la bola y gira', () => {
  const b = bib().spinner;
  const c = norma.colocar(b.ficha, b.info, { pos: [0, 0.5], giro: 0, espejo: false }, 'sp1');
  const ent = c.puertos.find(p => p.id === 'entrada'), sal = c.puertos.find(p => p.id === 'salida');
  const m = mundoCon(c);
  m.ponerBola([ent.pos[0], ent.pos[1] - 0.03, R], [ent.dir[0] * 1.5, ent.dir[1] * 1.5, 0]);
  const ev = [];
  for (let i = 0; i < 1.5 * 1200 && m.bola.p[1] < sal.pos[1] + 0.03; i++) ev.push(...m.avanzar(PASO));
  const g = ev.find(e => e.tipo === 'giro');
  assert.ok(g && g.instancia === 'sp1' && g.nodo === 'anim_spinner' && g.vueltas >= 1, JSON.stringify(ev));
  assert.ok(m.bola.p[1] >= sal.pos[1] + 0.03, 'no salió: ' + m.bola.p.map(v => v.toFixed(3)));
});

test('calles_superiores válido', () => valida('calles_superiores'));
test('cada calle avisa', () => {
  const b = bib().calles_superiores;
  for (let k = 0; k < 3; k++) {
    const c = norma.colocar(b.ficha, b.info, { pos: [0, 0.5], giro: 0, espejo: false }, 'cs1');
    const ent = c.puertos.find(p => p.id === 'entrada'), sal = c.puertos.find(p => p.id === 'salida');
    const x = (k - 1) * 0.044;
    const m = mundoCon(c);
    m.ponerBola([ent.pos[0] + x, ent.pos[1] + 0.02, R], [0, -0.5, 0]);
    const ev = [];
    for (let i = 0; i < 3 * 1200 && m.bola.p[1] > sal.pos[1] - 0.03; i++) ev.push(...m.avanzar(PASO));
    const pasos = ev.filter(e => e.tipo === 'paso').map(e => e.nodo);
    assert.deepEqual(pasos, ['rodillo_' + k], `calle ${k}: ${JSON.stringify(ev)}`);
    assert.ok(m.bola.p[1] <= sal.pos[1] - 0.03, `calle ${k}: no sale por abajo (${m.bola.p.map(v => v.toFixed(3))})`);
  }
});

test('flipper_superior válido', () => valida('flipper_superior'));

function superior(espejo = false) {
  const b = bib().flipper_superior;
  const c = norma.colocar(b.ficha, b.info, { pos: [0, 0.5], giro: 0, espejo }, 'fs1');
  const m = mundoCon(c);
  const f = m.anadirFlipper(c.flippers[0]);
  return { c, m, f };
}
function llegadaEnPala(ficha, id, vel = 0.3, giro = 0, espejo = false) {
  const b = bib().flipper_superior;
  const c = norma.colocar(ficha, b.info, { pos: [0, 0.5], giro, espejo }, 'fs1');
  const m = mundoCon(c);
  const f = c.flippers.length ? m.anadirFlipper(c.flippers[0]) : null;
  if (f) f.pulsar(false);
  const pu = c.puertos.find(p => p.id === id);
  assert.ok(pu && pu.final, id);
  const dl = Math.hypot(pu.dir[0], pu.dir[1]);
  const d = [pu.dir[0] / dl, pu.dir[1] / dl];
  m.ponerBola([pu.pos[0] - d[0] * 0.02, pu.pos[1] - d[1] * 0.02, Math.max(pu.pos[2], 0) + R], [d[0] * vel, d[1] * vel, pu.dir[2] * vel / dl]);
  let visto = null, fuera = null, dentro = false;
  const caja = c.huella.map(q => [q[0], q[1]]);
  for (let i = 0; i < 2 * 1200; i++) {
    const ev = m.avanzar(PASO).find(e => e.tipo === 'paso' && e.nodo === 'zona_sup'); if (ev && !visto) visto = ev;
    // fuera: ya dentro de la caja, la bola sale de la huella por más de un radio (rebota por la boca)
    const q = [m.bola.p[0], m.bola.p[1]], enCaja = geom.puntoEnPoligono(q, caja);
    if (enCaja) dentro = true;
    else if (dentro && !fuera && geom.distSegmentoPoligono(q, q, caja) > R) fuera = m.bola.p.map(v => +v.toFixed(3));
  }
  // distancia de la bola al segmento de la pala
  let dist = Infinity;
  if (f) {
    const a = f.angulo * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a);
    const rx = m.bola.p[0] - f.pivote[0], ry = m.bola.p[1] - f.pivote[1];
    const t = Math.min(Math.max(rx * ux + ry * uy, 0), f.L);
    dist = Math.hypot(rx - ux * t, ry - uy * t);
  }
  return { visto, fuera, v: Math.hypot(...m.bola.v), dist, p: m.bola.p };
}
test('la llegada deja la bola en la pala', () => {
  const ficha = bib().flipper_superior.ficha;
  for (const id of ['llegada', 'llegada_alta']) {
    const r = llegadaEnPala(ficha, id);
    assert.ok(r.visto && r.visto.instancia === 'fs1', `${id}: sin paso de zona_sup`);
    assert.ok(r.v < 0.2, `${id}: la bola sigue en movimiento (${r.v.toFixed(3)})`);
    assert.ok(r.dist < R + ficha.activos[0].r0 + 0.004, `${id}: la bola no está sobre la pala (${r.dist.toFixed(4)}, ${r.p.map(v => v.toFixed(3))})`);
  }
});
// Todo el rango realista de llegada (una rampa o un alambre entregan la bola a 0.3–1.5 m/s): pasa por
// zona_sup, no rebota fuera de la caja y acaba sobre la pala; con el módulo recto, en los extremos de su
// giro y en espejo.
test('la llegada a 0.3, 0.6, 1.0 y 1.5 m/s no rebota fuera y deja la bola en la pala', () => {
  const ficha = bib().flipper_superior.ficha;
  for (const id of ['llegada', 'llegada_alta']) for (const vel of [0.3, 0.6, 1.0, 1.5])
  for (const giro of [ficha.giro[0], 0, ficha.giro[1]]) for (const espejo of [false, true]) {
    const r = llegadaEnPala(ficha, id, vel, giro, espejo);
    const que = `${id} a ${vel} m/s (giro ${giro}${espejo ? ', espejo' : ''})`;
    assert.ok(r.visto && r.visto.instancia === 'fs1', `${que}: sin paso de zona_sup`);
    assert.equal(r.fuera, null, `${que}: la bola rebota fuera (${r.fuera})`);
    assert.ok(r.v < 0.2 && r.dist < R + ficha.activos[0].r0 + 0.004, `${que}: no queda en la pala (v ${r.v.toFixed(2)}, dist ${r.dist.toFixed(4)})`);
  }
});
// Sin bolsillos (revisión final, C1): una bola soltada a 0.3 m/s en cualquier punto de la boca del cajón, con
// cada giro de la ficha (±15, de 5 en 5) y en espejo, acaba al alcance de la pala en reposo (fisica.alAlcance).
// Antes, con el tope redondo, la que caía sobre él cerca del muro de enfrente se quedaba quieta en la V entre los
// dos (a 0.040 del pivote), fuera del barrido.
test('el cajón del flipper superior no tiene bolsillos: toda bola soltada en la boca acaba al alcance de la pala', () => {
  const b = bib().flipper_superior, N = 24, malas = [];
  for (const espejo of [false, true]) for (const giro of [-15, -10, -5, 0, 5, 10, 15]) for (let i = 0; i < N; i++) {
    const col = { pos: [0, 0.5], giro, espejo }, c = norma.colocar(b.ficha, b.info, col, 'fs1');
    const m = mundoCon(c), f = m.anadirFlipper(c.flippers[0]);
    // de muro a muro: entre los muros (caras en x = −0.022 y 0.055) el centro de la bola va de −0.0085 a 0.0415
    const x = -0.0085 + 0.05 * i / (N - 1), p0 = geom.transformar2([x, 0.06], col), d = geom.transformarDir2([0, -1], col);
    m.ponerBola([p0[0], p0[1], R], [0.3 * d[0], 0.3 * d[1], 0]);
    let quieta = 0;
    for (let k = 0; k < 4 * 1200 && quieta < 1; k++) { m.avanzar(PASO); quieta = Math.hypot(...m.bola.v) < 0.02 ? quieta + PASO : 0; }
    if (!fisica.alAlcance(f, m.bola.p)) malas.push(`giro ${giro}${espejo ? ' espejo' : ''} x ${x.toFixed(4)}: en (${(m.bola.p[0] - f.pivote[0]).toFixed(3)}, ${(m.bola.p[1] - f.pivote[1]).toFixed(3)}) del pivote`);
  }
  assert.deepEqual(malas, []);
});
test('la prueba de la llegada falla sin pala', () => {
  const ficha = JSON.parse(JSON.stringify(bib().flipper_superior.ficha));
  ficha.activos = [];
  for (const id of ['llegada', 'llegada_alta']) {
    const r = llegadaEnPala(ficha, id);
    assert.ok(r.visto, 'la bola sí cruza el sensor sin pala (por eso no basta)');
    assert.ok(!(r.v < 0.2 && r.dist < R + 0.0105 + 0.004), `${id}: sin pala debería no quedar apoyada`);
  }
});
test('el flipper superior golpea con su mando', () => {
  const { c, m, f } = superior();
  assert.equal(c.flippers[0].mando, 'der');
  f.pulsar(false);
  for (let i = 0; i < 600; i++) m.avanzar(PASO);
  const pu = c.puertos.find(p => p.id === 'llegada');
  m.ponerBola([pu.pos[0], pu.pos[1] - 0.04, R], [0, -0.3, 0]);
  for (let i = 0; i < 2 * 1200; i++) m.avanzar(PASO);
  assert.ok(Math.hypot(...m.bola.v) < 0.2, 'la bola no ha quedado apoyada: ' + m.bola.v.map(v => v.toFixed(3)));
  f.pulsar(true);
  let vmax = 0;
  for (let i = 0; i < 600; i++) { m.avanzar(PASO); vmax = Math.max(vmax, Math.hypot(...m.bola.v)); }
  assert.ok(vmax > 1.5, String(vmax));
});

// ---- flipper_lateral (flippers laterales §7.1) ----
// Las pruebas con bola van en el marco de verdad (PB.marco de 1×1, sin órbitas, sin zona baja), con el módulo pegado
// a su pared como lo pondrá el generador: a la izquierda en x = paredIzq; en espejo, en x = caraLanzador (la cara del
// muro del lanzador). La pared es la del juego (muro de madera de 1 cm, alto 0.06; el del lanzador, 0.05), no una de
// prueba.
test('flipper_lateral válido', () => valida('flipper_lateral'));

const Y_LAT = 0.4; // pivote dentro de la franja de tiros de la 1×1 ([0.25, 0.58])
const MED_LAT = cargar('marco').marco.construir(1, 1).medidas;
const pasaLat = ev => ev.some(e => e.tipo === 'paso' && e.instancia === 'lat1' && e.nodo === 'zona_lat');
// Mesa 1×1 con un solo lateral; sin activos (control), f es una pala ficticia con las medidas del activo original
// (solo para medir el alcance). s: el sentido de la pared hacia la mesa (+1 a la izquierda, −1 en espejo).
function lateral(espejo = false, conPala = true) {
  const b = bib().flipper_lateral, ficha = conPala ? b.ficha : Object.assign({}, b.ficha, { activos: [] });
  const ins = { id: 'lat1', modulo: 'flipper_lateral', pos: [espejo ? MED_LAT.caraLanzador : MED_LAT.paredIzq, Y_LAT], giro: 0, espejo };
  const e = ensamblar.mundo({ fx: 1, fy: 1, orbitas: { izq: false, der: false }, instancias: [ins], tramos: [] }, { flipper_lateral: { ficha, info: b.info } });
  const f = e.flippers['lat1:lat'] || norma.colocar(b.ficha, b.info, ins, 'lat1').flippers[0];
  return { ins, c: e.colocados.lat1, m: e.mundo, f, s: espejo ? -1 : 1 };
}
// Suelta la bola y avanza hasta t segundos; cada(eventos, t) se llama en cada paso y para si devuelve false.
function correLat(L, p, v, t, cada) {
  L.m.ponerBola(p, v);
  for (let i = 1; i <= t * 1200; i++) if (cada(L.m.avanzar(PASO), i * PASO) === false) break;
}
// Bola que baja por la guía: a dx de la pared y 0.12 por encima del pivote.
const bajandoPorLaPared = (L, dx) => [L.ins.pos[0] + L.s * dx, L.f.pivote[1] + 0.12, R];

test('el flipper lateral golpea con su mando', () => {
  const b = bib().flipper_lateral;
  const c = norma.colocar(b.ficha, b.info, { pos: [-0.2, 0.4], giro: 0 }, 'lat1');
  assert.equal(c.flippers[0].mando, 'izq');
  const ce = norma.colocar(b.ficha, b.info, { pos: [-0.2, 0.4], giro: 0, espejo: true }, 'lat1');
  assert.equal(ce.flippers[0].mando, 'der');
  assert.ok(ce.flippers[0].pivote[0] < -0.2, String(ce.flippers[0].pivote));
  // y golpea: la bola apoyada en la pala en reposo a 0.04 del pivote (como bolaEnPala del generador) sale despedida
  for (const col of [c, ce]) {
    const m = mundoCon(col), f = m.anadirFlipper(col.flippers[0]);
    const a = f.reposo * Math.PI / 180, u = [Math.cos(a), Math.sin(a)], n = u[0] >= 0 ? [-u[1], u[0]] : [u[1], -u[0]];
    const d = 0.04, h = f.r0 + (f.r1 - f.r0) * d / f.L + R + 0.0005;
    m.ponerBola([f.pivote[0] + u[0] * d + n[0] * h, f.pivote[1] + u[1] * d + n[1] * h, R], [0, 0, 0]);
    f.pulsar(true);
    let vmax = 0;
    for (let i = 0; i < 0.3 * 1200; i++) { m.avanzar(PASO); vmax = Math.max(vmax, Math.hypot(...m.bola.v)); }
    assert.ok(vmax > 1.5, `${f.mando}: ${vmax.toFixed(2)} m/s`);
  }
});

test('la huella cubre el barrido de la pala', () => {
  const b = bib().flipper_lateral;
  for (const espejo of [false, true]) {
    const c = norma.colocar(b.ficha, b.info, { pos: [-0.2, 0.4], giro: 0, espejo }, 'lat1');
    const f = c.flippers[0], paso = Math.sign(f.arriba - f.reposo) * 5, angulos = [];
    for (let a = f.reposo; (f.arriba - a) * paso > 0; a += paso) angulos.push(a);
    angulos.push(f.arriba);
    for (const a of angulos) {
      const u = [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)];
      const q = [f.pivote[0] + (f.L + f.r1) * u[0], f.pivote[1] + (f.L + f.r1) * u[1]];
      assert.ok(geom.puntoEnPoligono(q, c.huella), `${espejo ? 'espejo, ' : ''}${a}°: la punta (${q.map(v => v.toFixed(4))}) se sale de la huella`);
    }
  }
});

// Además, la guía la deja en la pala: una vez al alcance, la bola no vuelve a subir por encima de la huella (sin la chapa
// del fondo de la guía, la que baja pegada a la pared rebota de frente en el pivote y sale guía arriba).
test('una bola que baja pegada a la pared llega a la pala', () => {
  const malas = [];
  for (const espejo of [false, true]) for (const dx of [R + 0.001, R + 0.008, R + 0.016]) for (const vel of [0.2, 0.6, 1.2]) {
    const L = lateral(espejo), yMax = Math.max(...L.c.huella.map(q => q[1]));
    let paso = false, alcance = false, sube = null;
    correLat(L, bajandoPorLaPared(L, dx), [0, -vel, 0], 2, ev => {
      if (pasaLat(ev)) paso = true;
      if (fisica.alAlcance(L.f, L.m.bola.p)) alcance = true;
      if (alcance && !sube && L.m.bola.p[1] > yMax) sube = L.m.bola.p.map(v => v.toFixed(3));
    });
    const que = `${espejo ? 'espejo, ' : ''}a ${dx.toFixed(4)} de la pared y ${vel} m/s`;
    if (!paso || !alcance) malas.push(`${que}: paso ${paso}, al alcance ${alcance}`);
    else if (sube) malas.push(`${que}: vuelve a subir por la guía (${sube})`);
  }
  assert.deepEqual(malas, []);
});

// Desde llegada_alta (como llegadaEnPala del superior): si pasa por zona_lat, el tiempo al alcance de la pala (el
// total y el tramo seguido más largo) y dónde se pasó la bola al otro lado de la pared (x < pos.x − R; en espejo,
// x > pos.x + R), si llegó a pasarse.
function llegadaLat(espejo, vel, conPala = true) {
  const L = lateral(espejo, conPala);
  const pu = L.c.puertos.find(p => p.id === 'llegada_alta');
  assert.ok(pu && pu.final, 'llegada_alta');
  const dl = Math.hypot(pu.dir[0], pu.dir[1]), d = [pu.dir[0] / dl, pu.dir[1] / dl];
  const r = { paso: false, alcance: 0, seguido: 0, maxSeguido: 0, pared: null };
  correLat(L, [pu.pos[0] - d[0] * 0.02, pu.pos[1] - d[1] * 0.02, pu.pos[2] + R], [d[0] * vel, d[1] * vel, pu.dir[2] * vel / dl], 2, ev => {
    const p = L.m.bola.p, a = fisica.alAlcance(L.f, p);
    if (pasaLat(ev)) r.paso = true;
    if (a) r.alcance += PASO;
    r.seguido = a ? r.seguido + PASO : 0;
    r.maxSeguido = Math.max(r.maxSeguido, r.seguido);
    if (!r.pared && L.s * (p[0] - L.ins.pos[0]) < -R) r.pared = p.map(v => +v.toFixed(3));
  });
  return r;
}
test('la llegada alta a 0.3–1.5 m/s llega a la pala', () => {
  for (const espejo of [false, true]) for (const vel of [0.3, 0.6, 1.0, 1.5]) {
    const r = llegadaLat(espejo, vel), que = `${vel} m/s${espejo ? ' (espejo)' : ''}`;
    assert.ok(r.paso, `${que}: sin paso de zona_lat`);
    assert.ok(r.alcance > 0, `${que}: la bola no llega al alcance de la pala`);
    assert.equal(r.pared, null, `${que}: la bola se sale por la pared (${r.pared})`);
  }
});
test('sin pala la bola no queda al alcance', () => {
  for (const espejo of [false, true]) for (const vel of [0.3, 0.6, 1.0, 1.5]) {
    const r = llegadaLat(espejo, vel, false), que = `${vel} m/s${espejo ? ' (espejo)' : ''}`;
    assert.ok(r.paso, `${que}: la bola sí cruza el sensor sin pala (por eso no basta)`);
    assert.ok(r.maxSeguido < 0.3, `${que}: sin pala sigue al alcance ${r.maxSeguido.toFixed(2)} s seguidos`);
  }
});

// La pala se pulsa y se mantiene 1 s mientras la bola baja por la guía, y se suelta: con la pala ya en reposo, la bola
// acaba por debajo de la huella o rueda al alcance de la pala; no se queda pellizcada en la guía.
test('con la pala arriba la bola no se queda en la guía', () => {
  const malas = [];
  for (const espejo of [false, true]) for (const dx of [R + 0.001, R + 0.008, R + 0.016]) for (const vel of [0.2, 1.2]) {
    const L = lateral(espejo), yMin = Math.min(...L.c.huella.map(q => q[1]));
    let paso = false, ok = false;
    L.f.pulsar(true);
    correLat(L, bajandoPorLaPared(L, dx), [0, -vel, 0], 3, (ev, t) => {
      if (L.f.on) { if (pasaLat(ev)) paso = true; if (t >= 1) L.f.pulsar(false); return true; }
      if (L.f.angulo !== L.f.reposo) return true;
      const p = L.m.bola.p;
      ok = p[1] < yMin - R || (fisica.alAlcance(L.f, p) && Math.hypot(...L.m.bola.v) > 0.02);
      return !ok;
    });
    const que = `${espejo ? 'espejo, ' : ''}a ${dx.toFixed(4)} de la pared y ${vel} m/s`;
    if (!paso) malas.push(`${que}: no baja por la guía con la pala arriba`);
    else if (!ok) malas.push(`${que}: se queda en (${L.m.bola.p.map(v => v.toFixed(3))})`);
  }
  assert.deepEqual(malas, []);
});

// Una bola que sube pegada a la pared (un rebote, el tiro de un flipper de abajo) choca con el lateral por debajo: no
// se queda quieta (|v| < 0.02 durante 1 s) dentro de la huella salvo al alcance de la pala.
test('una bola que sube por la pared no se encaja bajo el lateral', () => {
  const malas = [];
  for (const espejo of [false, true]) for (const dx of [R + 0.001, R + 0.01]) for (const vel of [0.8, 1.6, 2.4]) {
    const L = lateral(espejo);
    let llega = false, quieta = 0, donde = null;
    correLat(L, [L.ins.pos[0] + L.s * dx, L.f.pivote[1] - 0.15, R], [0, vel, 0], 4, () => {
      const p = L.m.bola.p, dentro = geom.puntoEnPoligono([p[0], p[1]], L.c.huella);
      if (dentro) llega = true;
      quieta = dentro && Math.hypot(...L.m.bola.v) < 0.02 && !fisica.alAlcance(L.f, p) ? quieta + PASO : 0;
      if (quieta >= 1) { donde = p.map(v => v.toFixed(3)); return false; }
      return true;
    });
    const que = `${espejo ? 'espejo, ' : ''}a ${dx.toFixed(4)} de la pared y ${vel} m/s`;
    if (!llega) malas.push(`${que}: no llega al lateral`);
    else if (donde) malas.push(`${que}: se queda quieta en (${donde})`);
  }
  assert.deepEqual(malas, []);
});

// ---- desvio_rampa (módulo en el aire) y boca_monstruo ----
const colocarMod = (id, ins, idInst) => { const b = bib()[id]; return norma.colocar(b.ficha, b.info, Object.assign({ giro: 0, espejo: false }, ins), idInst); };
const conDesvios = (c) => { const m = mundoCon(c); for (const d of c.desvios) m.anadirDesvio(d); return m; };

test('desvio_rampa válido', () => {
  valida('desvio_rampa');
  const f = bib().desvio_rampa.ficha;
  assert.equal(f.nivel, 'aire');
  assert.equal(f.z_base, 0.08);
  assert.ok(f.apoyos.length >= 2);
  assert.deepEqual(f.puertos.map(p => [p.id, p.tipo, p.sentido, p.pos[2]]), [['entrada', 'rampa', 'entrada', 0.08], ['salida_a', 'rampa', 'salida', 0.08], ['salida_b', 'rampa', 'salida', 0.08]]);
});

// Dos bolas seguidas desde la entrada: cada una debe pasar por el sensor de una salida distinta, la primera por salida_a.
function dosBolasPorElDesvio(v, ins) {
  const c = colocarMod('desvio_rampa', ins, 'dv1');
  const m = conDesvios(c);
  const ent = c.puertos.find(p => p.id === 'entrada');
  const dl = Math.hypot(ent.dir[0], ent.dir[1]), d = [ent.dir[0] / dl, ent.dir[1] / dl];
  const pasos = [], cambios = [];
  for (let k = 0; k < 2; k++) {
    m.ponerBola([ent.pos[0] + d[0] * 0.005, ent.pos[1] + d[1] * 0.005, ent.pos[2] + R], [d[0] * v, d[1] * v, 0]);
    let visto = null;
    for (let i = 0; i < 2 * 1200 && !visto; i++) {
      for (const e of m.avanzar(PASO)) {
        if (e.tipo === 'paso') visto = { nodo: e.nodo, p: m.bola.p.slice() };
        if (e.tipo === 'cambio') cambios.push(e.posicion);
      }
    }
    pasos.push(visto);
  }
  return { c, pasos, cambios };
}
function compruebaAlterna(v, ins) {
  const r = dosBolasPorElDesvio(v, ins);
  const nombre = `${v} m/s ${JSON.stringify(ins)}`;
  assert.ok(r.pasos[0] && r.pasos[1], `${nombre}: una bola no llegó a ninguna salida (${JSON.stringify(r.pasos)})`);
  assert.deepEqual(r.pasos.map(p => p.nodo), ['salida_a', 'salida_b'], nombre);
  assert.deepEqual(r.cambios, ['b', 'a'], nombre);
  // y de verdad por la rama de su salida (la que dice el puerto colocado, reflejada o no)
  r.pasos.forEach((p, k) => {
    const sal = r.c.puertos.find(q => q.id === (k === 0 ? 'salida_a' : 'salida_b'));
    assert.ok(Math.hypot(p.p[0] - sal.pos[0], p.p[1] - sal.pos[1]) < 0.05, `${nombre}: la bola ${k} pasó lejos de su salida (${p.p.map(x => x.toFixed(3))})`);
  });
}
test('el desvío alterna las salidas', () => {
  compruebaAlterna(1, { pos: [0, 0.5] });
  compruebaAlterna(1, { pos: [0.1, 0.4], giro: 30 });
});
test('el desvío alterna con una bola rápida (3 m/s) y nunca la atraviesa', () => {
  compruebaAlterna(3, { pos: [0, 0.5] });
  compruebaAlterna(2, { pos: [0, 0.5] });
});
test('el desvío reflejado alterna igual (apoyos, salidas y paleta se reflejan)', () => {
  compruebaAlterna(1, { pos: [0, 0.5], espejo: true });
  compruebaAlterna(3, { pos: [0, 0.5], espejo: true });
  compruebaAlterna(1.5, { pos: [-0.1, 0.4], giro: -25, espejo: true });
  const n = colocarMod('desvio_rampa', { pos: [0, 0.5] }, 'a'), e = colocarMod('desvio_rampa', { pos: [0, 0.5], espejo: true }, 'b');
  const xa = n.puertos.find(p => p.id === 'salida_a').pos[0], xe = e.puertos.find(p => p.id === 'salida_a').pos[0];
  assert.ok(xa < 0 && xe > 0, `salida_a no se refleja: ${xa} ${xe}`);
  assert.equal(e.apoyos.length, n.apoyos.length);
  n.apoyos.forEach((a, i) => assert.ok(Math.abs(e.apoyos[i].c[0] + a.c[0]) < 1e-9 && Math.abs(e.apoyos[i].c[1] - a.c[1]) < 1e-9));
});

test('los sensores que cambian el desvío quedan a ≥ R_BOLA + 5 mm de la paleta en cualquier posición', () => {
  for (const espejo of [false, true]) for (const giro of [0, 33, -50]) {
    const c = colocarMod('desvio_rampa', { pos: [0.02, 0.4], giro, espejo }, 'dv1');
    const sensores = c.colisionadores.filter(k => k.forma === 'sensor' && k.desvio && k.desvio.cambia);
    const paletas = c.colisionadores.filter(k => k.forma === 'muro' && k.desvio && k.desvio.lado);
    assert.equal(sensores.length, 2);
    assert.ok(paletas.some(k => k.desvio.lado === 'a') && paletas.some(k => k.desvio.lado === 'b'));
    for (const s of sensores) for (const w of paletas) {
      const cg = Math.cos(s.giro * Math.PI / 180), sg = Math.sin(s.giro * Math.PI / 180);
      let dmin = Infinity;
      for (let i = 0; i <= 400; i++) {
        const t = i / 400, x = w.a[0] + (w.b[0] - w.a[0]) * t - s.c[0], y = w.a[1] + (w.b[1] - w.a[1]) * t - s.c[1];
        const lx = x * cg + y * sg, ly = -x * sg + y * cg;
        dmin = Math.min(dmin, Math.hypot(Math.max(Math.abs(lx) - s.medias[0], 0), Math.max(Math.abs(ly) - s.medias[1], 0)));
      }
      dmin -= w.grosor / 2;
      assert.ok(dmin >= R + 0.005, `espejo=${espejo} giro=${giro}: el sensor «${s.nodo}» está a ${(dmin * 1000).toFixed(1)} mm de la paleta «${w.desvio.lado}» (mínimo ${((R + 0.005) * 1000).toFixed(1)})`);
    }
  }
});

test('una bola parada sobre el desvío rueda fuera (por una salida o por la entrada), con la paleta en cualquier posición', () => {
  const c0 = colocarMod('desvio_rampa', { pos: [0, 0.5], giro: 20 }, 'dv1');
  const aire = c0.zBase;
  const puntos = puntosDeReposo();
  let n = 0;
  for (const espejo of [false, true]) for (const pos of ['a', 'b']) {
    const c = colocarMod('desvio_rampa', { pos: [0, 0.5], giro: 20, espejo }, 'dv1');
    const huella = c.huella;
    for (const q of puntos) {
      const p = geom.transformar2(q, { pos: [0, 0.5], giro: 20, espejo });
      const m = conDesvios(c);
      m.desvios['dv1:paleta'].posicion = pos;
      m.ponerBola([p[0], p[1], aire + R + 0.0005], [0, 0, 0]);
      n++;
      for (let i = 0; i < 3 * 1200; i++) m.avanzar(PASO);
      const b = m.bola;
      const fuera = !b.activa || b.p[2] < aire - 0.01 || !geom.puntoEnPoligono([b.p[0], b.p[1]], huella);
      assert.ok(fuera, `paleta ${pos}, espejo ${espejo}: la bola parada en (${q.map(v => v.toFixed(3))}) se queda en (${b.p.map(v => v.toFixed(3))})`);
    }
  }
  assert.ok(n >= 100, 'solo ' + n + ' bolas');
});
// puntos de reposo: rejilla de 8 mm sobre los triángulos de col_suelo (espacio local)
function puntosDeReposo() {
  const e = bib().desvio_rampa.info.colTris.col_suelo;
  const xs = [], ys = [];
  for (let k = 0; k < e.length; k += 3) { xs.push(e[k]); ys.push(e[k + 1]); }
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const tri = [];
  for (let k = 0; k + 8 < e.length; k += 9) tri.push([[e[k], e[k + 1]], [e[k + 3], e[k + 4]], [e[k + 6], e[k + 7]]]);
  const dentro = p => tri.some(t => geom.puntoEnPoligono(p, t));
  const out = [];
  for (let x = x0 + 0.004; x < x1; x += 0.008) for (let y = y0 + 0.004; y < y1; y += 0.008) if (dentro([x, y])) out.push([x, y]);
  return out;
}

test('boca_monstruo válida', () => {
  valida('boca_monstruo');
  const f = bib().boca_monstruo.ficha;
  assert.ok(f.macizos.length >= 1);
  const ea = f.puertos.find(p => p.id === 'entrada_alta'), ex = f.puertos.find(p => p.id === 'expulsion');
  assert.deepEqual([ea.tipo, ea.sentido, ea.pos[2]], ['alambre', 'entrada', 0.046]);
  assert.deepEqual([ex.tipo, ex.sentido], ['suelo', 'salida']);
});
test('la boca recibe por su entrada alta y escupe', () => {
  for (const [giro, espejo] of [[0, false], [40, false], [-25, true]]) {
    const c = colocarMod('boca_monstruo', { pos: [0, 0.5], giro, espejo }, 'bm1');
    const m = mundoCon(c);
    const ent = c.puertos.find(p => p.id === 'entrada_alta'), sal = c.puertos.find(p => p.id === 'expulsion');
    const dl = Math.hypot(ent.dir[0], ent.dir[1]), v = 0.5;
    m.ponerBola([ent.pos[0], ent.pos[1], ent.pos[2] + R], [ent.dir[0] / dl * v, ent.dir[1] / dl * v, ent.dir[2] / dl * v]);
    const ev = [];
    let pExp = null;
    for (let i = 0; i < 4 * 1200 && !pExp; i++) {
      const nuevos = m.avanzar(PASO);
      ev.push(...nuevos);
      if (nuevos.some(e => e.tipo === 'expulsion')) pExp = m.bola.p.slice();
    }
    const nombre = `giro ${giro} espejo ${espejo}`;
    const cap = ev.find(e => e.tipo === 'captura'), exp = ev.find(e => e.tipo === 'expulsion');
    assert.ok(cap && exp && cap.instancia === 'bm1' && exp.instancia === 'bm1', `${nombre}: ${JSON.stringify(ev)}`);
    assert.ok(Math.abs(exp.t - cap.t - 1.0) <= 0.02, String(exp.t - cap.t));
    // sale por su puerto y rueda por el suelo en el sentido de la expulsión
    assert.ok(Math.hypot(pExp[0] - sal.pos[0], pExp[1] - sal.pos[1]) < 1e-6);
    const d = [sal.dir[0] / Math.hypot(sal.dir[0], sal.dir[1]), sal.dir[1] / Math.hypot(sal.dir[0], sal.dir[1])];
    for (let i = 0; i < 0.4 * 1200; i++) m.avanzar(PASO);
    const rec = (m.bola.p[0] - sal.pos[0]) * d[0] + (m.bola.p[1] - sal.pos[1]) * d[1];
    assert.ok(rec > 0.25, `${nombre}: la bola no rueda hacia fuera (recorrido ${rec.toFixed(3)})`);
    assert.ok(Math.abs(m.bola.p[2] - R) < 0.003, `${nombre}: la bola no rueda por el suelo (z ${m.bola.p[2].toFixed(4)})`);
  }
});

test('la boca captura desde la entrada alta a cualquier velocidad', () => {
  for (const espejo of [false, true]) for (const v of [0.1, 0.2, 0.3, 0.5, 1.0, 1.5]) {
    const c = colocarMod('boca_monstruo', { pos: [0, 0.5], giro: 0, espejo }, 'bm1');
    const m = mundoCon(c);
    const ent = c.puertos.find(p => p.id === 'entrada_alta');
    const dl = Math.hypot(ent.dir[0], ent.dir[1]);
    m.ponerBola([ent.pos[0], ent.pos[1], ent.pos[2] + R], [ent.dir[0] / dl * v, ent.dir[1] / dl * v, ent.dir[2] / dl * v]);
    const ev = [];
    for (let i = 0; i < 3 * 1200 && !ev.some(e => e.tipo === 'expulsion'); i++) ev.push(...m.avanzar(PASO));
    const tipos = ev.map(e => e.tipo);
    assert.ok(tipos.includes('captura') && tipos.includes('expulsion') && tipos.indexOf('captura') < tipos.indexOf('expulsion'), `${v} m/s espejo ${espejo}: ${JSON.stringify(tipos)} en ${m.bola.p.map(x => x.toFixed(3))}`);
  }
});
test('la boca no captura una bola que pasa por el suelo por delante sin venir de la entrada alta', () => {
  const c = colocarMod('boca_monstruo', { pos: [0, 0.5] }, 'bm1');
  const m = mundoCon(c);
  m.ponerBola([0.055, 0.5 - 0.03, R], [0, -0.3, 0]);
  const ev = [];
  for (let i = 0; i < 1200; i++) ev.push(...m.avanzar(PASO));
  assert.ok(!ev.some(e => e.tipo === 'captura'), JSON.stringify(ev));
});
