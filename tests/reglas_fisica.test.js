// Integración reglas ↔ física: disparos reales de la prueba del generador (PB.genPrueba.tiro) alimentan a las
// reglas; el reto maldito se completa y cada disparo cuenta un solo acierto.
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar, biblioteca, mesaConLaterales } = require('./util.js');
const PB = cargar('rng', 'geom', 'norma', 'fisica', 'macizos', 'marco', 'tramos', 'ensamblar', 'gen_trazados', 'gen_cadenas', 'gen_prueba', 'generador', 'juego', 'retos', 'reglas');
const B = biblioteca();

// Una mesa de cada ancho (1, 1.25, 1.5) con tiro del maldito y del altar distintos, y a blancos distintos: la de la primera
// semilla que lo cumple. Se busca así, y no por su código, para que un cambio del generador no rompa la prueba.
const TAMANOS = [[1, 1.25], [1.25, 1.25], [1.5, 1]];
async function mesaCon(fx, fy) {
  for (let semilla = 1; semilla <= 10; semilla++) {
    const mesa = await PB.generador.generar({ fx, fy, semilla, biblioteca: B }), plan = PB.retos.preparar(mesa, B);
    const maldito = plan.retos.find(r => r.tipo === 'maldito');
    if (mesa.minima || !maldito || !plan.altar) continue;
    const kMal = Number(maldito.id.split('-')[1]);
    if (kMal !== plan.altar.tiro && mesa.tiros[kMal].instancia !== plan.altar.instancia) return { mesa, plan, maldito, kMal };
  }
  return null;
}
const DT = PB.genPrueba.DT;
const casos = [];

test.before(async () => {
  for (const [fx, fy] of TAMANOS) {
    const elegida = await mesaCon(fx, fy);
    assert.ok(elegida, `${fx}×${fy}: ninguna mesa con el altar y el maldito en tiros distintos`);
    const { mesa, plan, maldito, kMal } = elegida;

    const e = PB.ensamblar.mundo(mesa, B), w = e.mundo;
    const r = PB.reglas.crear({ mesa, plan: Object.assign({}, plan, { retos: [maldito] }), almacen: { leer: () => null, escribir() {} } });
    const log = [];
    r.alEvento(ev => log.push(ev));
    const ventanas = [];   // aciertos del tiro disparado en cada ventana entre preparar() consecutivos
    let kActual = null;
    const alimentar = evs => { r.eventos(evs); return evs; };
    const preparar = () => {
      w.quitarBola();
      for (const f of Object.values(e.flippers)) f.pulsar(false);
      for (let n = 0; n < 20; n++) alimentar(w.avanzar(DT));
      r.avanzar(w.t);
      ventanas.push({ k: kActual, desde: log.length, hasta: null });
      if (ventanas.length > 1) ventanas[ventanas.length - 2].hasta = log.length;
      return {
        e,
        avanzar: dt => alimentar(w.avanzar(dt).map(ev => Object.assign({}, ev, ['paso', 'captura', 'giro', 'golpe'].includes(ev.tipo) ? { v: w.bola.v.slice() } : {}))),
      };
    };
    r.empezar();
    r.eventos([{ tipo: 'lanzamiento', t: w.t }]);
    const disparos = [];
    const disparar = (k) => {
      kActual = k;
      ventanas.length = 0;
      const antes = log.length;
      const res = PB.genPrueba.tiro(mesa, k, preparar, true);
      ventanas[ventanas.length - 1].hasta = log.length;
      r.avanzar(w.t);
      disparos.push({ k, res, ventanas: ventanas.map(v => Object.assign({}, v)), antes });
    };
    disparar(plan.altar.tiro);
    for (let n = 0; n < 3; n++) disparar(kMal);
    casos.push({ mesa, plan, maldito, kMal, log, disparos, r });
  }
});

const aciertos = (log, v, k) => log.slice(v.desde, v.hasta).filter(ev => ev.tipo === 'puntos' && ev.motivo === 'tiro' && ev.k === k).length;

test('el maldito se completa con disparos reales', () => {
  for (const c of casos) {
    const hechos = c.log.filter(ev => ev.tipo === 'reto_hecho');
    assert.ok(hechos.some(ev => ev.id === c.maldito.id), `${c.mesa.codigo}: reto_hecho ${c.maldito.id}; eventos: ${[...new Set(c.log.map(e => e.tipo))]}`);
  }
});

test('cada disparo real cuenta un solo acierto', () => {
  for (const c of casos) {
    for (const d of c.disparos) {
      const llegadas = d.res.cadenas.map(x => x.ok);
      assert.ok(d.ventanas.length >= 1);
      d.ventanas.forEach((v, i) => {
        const n = aciertos(c.log, v, d.k);
        assert.ok(n <= 1, `${c.mesa.codigo} tiro ${d.k} ventana ${i}: ${n} aciertos`);
      });
      // La ventana del último intento de la última cadena (la última de todas: no hay preparar() después) es
      // la del disparo que llegó: tiene exactamente 1. Y en total hay al menos un acierto por cadena que llegó.
      const llegan = llegadas.filter(Boolean).length;
      if (llegadas[llegadas.length - 1]) assert.equal(aciertos(c.log, d.ventanas[d.ventanas.length - 1], d.k), 1, `${c.mesa.codigo} tiro ${d.k}: el disparo que llegó cuenta 1`);
      const unos = d.ventanas.filter(v => aciertos(c.log, v, d.k) === 1).length;
      assert.ok(unos >= llegan, `${c.mesa.codigo} tiro ${d.k}: ${unos} ventanas con acierto, ${llegan} cadenas llegaron`);
    }
  }
});

// Blanco compartido: una mesa con un tiro de abajo y otro de un lateral al mismo blanco, jugada desde los dos flippers. El
// altar y el tiro maldito caen en ese mismo blanco (la elección de arriba descarta esas mesas). Se busca por su propiedad.
test('blanco compartido: acertarlo desde cualquiera de los dos flippers cumple el paso y suma una vez', () => {
  const mesa = mesaConLaterales(PB, B, m => !m.minima && m.tiros.some((t, k) => t.flipper.includes(':') && m.tiros.findIndex(u => u.instancia === t.instancia) < k &&
    m.tiros[m.tiros.findIndex(u => u.instancia === t.instancia)].flipper.indexOf(':') < 0));
  assert.ok(mesa, 'una mesa con un blanco que tiran un flipper de abajo y un lateral');
  const kLat = mesa.tiros.findIndex((t, k) => t.flipper.includes(':') && mesa.tiros.findIndex(u => u.instancia === t.instancia) < k);
  const kAbajo = mesa.tiros.findIndex(t => t.instancia === mesa.tiros[kLat].instancia);
  const base = PB.retos.preparar(mesa, B), blanco = mesa.tiros[kAbajo].instancia;
  const maldito = { id: `maldito-${kAbajo}`, tipo: 'maldito', nombre: 'Tiro maldito', pasos: [0, 1, 2].map(() => ({ clase: 'tiro', tiro: kAbajo })), plazo: 55, ventana: null, dificultad: 3 };
  const plan = Object.assign({}, base, { altar: { tiro: kAbajo, instancia: blanco, captura: false }, retos: [maldito] });

  const e = PB.ensamblar.mundo(mesa, B), w = e.mundo;
  const r = PB.reglas.crear({ mesa, plan, almacen: { leer: () => null, escribir() {} } });
  const log = [];
  r.alEvento(ev => log.push(ev));
  const alimentar = evs => { r.eventos(evs); return evs; };
  const preparar = () => {
    w.quitarBola();
    for (const f of Object.values(e.flippers)) f.pulsar(false);
    for (let n = 0; n < 20; n++) alimentar(w.avanzar(DT));
    r.avanzar(w.t);
    return {
      e,
      avanzar: dt => alimentar(w.avanzar(dt).map(ev => Object.assign({}, ev, ['paso', 'captura', 'giro', 'golpe'].includes(ev.tipo) ? { v: w.bola.v.slice() } : {}))),
    };
  };
  r.empezar();
  r.eventos([{ tipo: 'lanzamiento', t: w.t }]);
  // el primero arranca el reto (desde el lateral); luego, desde abajo, desde el lateral y desde abajo: tres pasos
  const secuencia = [kLat, kAbajo, kLat, kAbajo], porDisparo = [];
  for (const k of secuencia) {
    const antes = log.length, res = PB.genPrueba.tiro(mesa, k, preparar, true);
    r.avanzar(w.t);
    porDisparo.push({ k, ok: res.cadenas.some(c => c.ok), puntos: log.slice(antes).filter(ev => ev.tipo === 'puntos' && ev.motivo === 'tiro') });
  }
  for (const d of porDisparo) {
    assert.ok(d.ok, `${mesa.codigo}: el tiro ${d.k} llega (lo probó el generador)`);
    assert.ok(d.puntos.every(ev => ev.k === kAbajo), `${mesa.codigo}: los aciertos del blanco cuentan con el tiro de menor k`);
  }
  assert.equal(log.filter(ev => ev.tipo === 'reto_inicio').length, 1, 'el disparo del lateral arranca el reto');
  assert.ok(log.some(ev => ev.tipo === 'reto_hecho' && ev.id === maldito.id), `${mesa.codigo}: tres aciertos del blanco, desde los dos flippers, cumplen el reto; eventos: ${[...new Set(log.map(x => x.tipo))]}`);
  assert.equal(log.filter(ev => ev.tipo === 'puntos' && ev.motivo === 'tiro').length, 4, 'cada disparo suma una sola vez');
});
