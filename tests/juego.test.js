const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { cargar, biblioteca, mesaConLaterales } = require('./util.js');
const PB = cargar('rng', 'geom', 'norma', 'fisica', 'macizos', 'marco', 'tramos', 'ensamblar', 'gen_trazados', 'gen_cadenas', 'gen_prueba', 'generador', 'juego');
const { marco, generador, fisica } = PB;
const B = biblioteca();
const R = fisica.R_BOLA;

function nuevo() {
  const j = PB.juego.crear(generador.minima(1, 1, B), B);
  const eventos = [];
  j.alEvento(ev => eventos.push(ev));
  return { j, eventos, reposo: j.ensamblado.marco.medidas.reposoBola };
}
const enReposo = (j, reposo) => Math.hypot(j.mundo.bola.p[0] - reposo[0], j.mundo.bola.p[1] - reposo[1]) < 0.005;
function avanzar(j, s, h = 0.05) { for (let t = 0; t < s - 1e-9; t += h) j.avanzar(h); }

test('velocidad del lanzador', () => {
  assert.equal(marco.velocidadLanzador(0), 1.5);
  assert.equal(marco.velocidadLanzador(1), 3.5);
});

test('empieza en el lanzador con la bola en reposo', () => {
  const { j, reposo } = nuevo();
  assert.equal(j.estado, 'lanzador');
  assert.ok(j.mundo.bola.activa && enReposo(j, reposo));
  assert.equal(j.tension, 0);
});

test('lanzar', () => {
  const { j } = nuevo();
  j.pulsar('lanzar', true);
  avanzar(j, 1.0);
  assert.equal(j.tension, 1);
  j.pulsar('lanzar', false);
  j.avanzar(0.05);
  assert.ok(j.mundo.bola.v[1] > 2.5, 'vy ' + j.mundo.bola.v[1]);
  assert.equal(j.estado, 'juego');
  assert.equal(j.tension, 0);
});

test('la tensión sube a 1,4 por segundo', () => {
  const { j } = nuevo();
  j.pulsar('lanzar', true);
  avanzar(j, 0.5);
  assert.ok(Math.abs(j.tension - 0.7) < 0.011, 'tensión ' + j.tension);
});

test('soltar el lanzador lejos del reposo no lanza', () => {
  const { j, reposo } = nuevo();
  j.mundo.ponerBola([0, 0.6, R], [0, 0, 0]);
  j.pulsar('lanzar', true); avanzar(j, 0.5); j.pulsar('lanzar', false); j.avanzar(0.01);
  assert.ok(Math.abs(j.mundo.bola.v[1]) < 0.5);
  assert.ok(!enReposo(j, reposo));
});

test('flippers', () => {
  const { j } = nuevo();
  const f = j.ensamblado.flippers.izq;
  const a0 = f.angulo;
  j.pulsar('izq', true); avanzar(j, 0.1, 0.01);
  assert.notEqual(f.angulo, a0);
});

test('caída y reposición', () => {
  const { j, eventos, reposo } = nuevo();
  j.mundo.ponerBola([0, -0.15, R], [0, -0.5, 0]);
  let tCaida = null;
  for (let k = 0; k < 300 && tCaida === null; k++) for (const ev of j.avanzar(0.01)) if (ev.tipo === 'caida' || ev.tipo === 'perdida') tCaida = tCaida ?? j.mundo.t;
  assert.ok(tCaida !== null, 'sin caída');
  while (j.mundo.t < tCaida + 0.78) j.avanzar(0.01);
  assert.ok(!enReposo(j, reposo), 'repuesta antes de 0.8 s');
  while (j.mundo.t < tCaida + 0.83) j.avanzar(0.01);
  assert.ok(enReposo(j, reposo), 'no repuesta a 0.8 s');
  assert.equal(j.estado, 'lanzador');
  assert.ok(eventos.some(e => e.tipo === 'reposicion'));
});

test('atasco (foco 5)', () => {
  const { j, eventos, reposo } = nuevo();
  const g = 0.004, y0 = 0.6, s = R + g / 2;
  const caja = [[[-s, -s], [s, -s]], [[s, -s], [s, s]], [[s, s], [-s, s]], [[-s, s], [-s, -s]]];
  for (const [a, b] of caja) j.mundo.anadir({ forma: 'muro', a: [a[0], y0 + a[1]], b: [b[0], y0 + b[1]], grosor: g, z0: 0, alto: 0.04, material: 'madera' });
  j.mundo.ponerBola([0, y0, R], [0, 0, 0]);
  const t0 = j.mundo.t;
  let tAtasco = null;
  for (let k = 0; k < 600 && tAtasco === null; k++) for (const ev of j.avanzar(0.01)) if (ev.tipo === 'atasco') tAtasco = j.mundo.t - t0;
  assert.ok(tAtasco !== null && tAtasco >= 5 && tAtasco <= 5.1, 'atasco a ' + tAtasco);
  assert.ok(enReposo(j, reposo));
  assert.equal(j.estado, 'lanzador');
  assert.ok(eventos.some(e => e.tipo === 'atasco'));
});

test('sin atasco en la zona de los flippers ni capturada', () => {
  const { j, eventos } = nuevo();
  j.mundo.ponerBola([0.1, 0.03, R], [0, 0, 0]);
  const g = 0.004, s = R + g / 2;
  for (const [a, b] of [[[-s, -s], [s, -s]], [[s, -s], [s, s]], [[s, s], [-s, s]], [[-s, s], [-s, -s]]])
    j.mundo.anadir({ forma: 'muro', a: [0.1 + a[0], 0.03 + a[1]], b: [0.1 + b[0], 0.03 + b[1]], grosor: g, z0: 0, alto: 0.04, material: 'madera' });
  avanzar(j, 6, 0.01);
  assert.ok(!eventos.some(e => e.tipo === 'atasco'));
});

test('escape (foco 2)', () => {
  const { j, reposo } = nuevo();
  j.mundo.ponerBola([0, 0.6, R], [0, 0, 3]);
  let tP = null;
  for (let k = 0; k < 100 && tP === null; k++) for (const ev of j.avanzar(0.01)) if (ev.tipo === 'perdida') tP = j.mundo.t;
  assert.ok(tP !== null, 'sin pérdida');
  while (j.mundo.t < tP + 0.83) j.avanzar(0.01);
  assert.ok(j.mundo.bola.activa && enReposo(j, reposo));
  assert.equal(j.estado, 'lanzador');
});

test('avanzar con un paso grande da el mismo resultado', () => {
  const a = nuevo().j, b = nuevo().j;
  for (const j of [a, b]) { j.pulsar('lanzar', true); }
  avanzar(a, 0.6, 0.01); avanzar(b, 0.6, 0.1);
  assert.ok(Math.abs(a.tension - b.tension) < 1e-9);
});

function tiroV1(mesa, dispara) {
  // mismo criterio que gen_prueba.pasos: entra en la instancia, llega al fin de su tramo (o la expulsa si
  // no hay tramo) y, si el tramo vuelve a la zona baja, pasa después por zona_izq/der
  const t = mesa.tiros[0];
  const tramo = mesa.tramos.find(x => x.desde.instancia === t.instancia && x.desde.puerto !== t.puerto);
  const entrega = !!(tramo && tramo.hasta && tramo.hasta.instancia === 'zb');
  const j = PB.juego.crear(mesa, B), w = j.mundo, f = j.ensamblado.flippers[t.flipper];
  w.quitarBola();
  for (const fl of Object.values(j.ensamblado.flippers)) fl.pulsar(false);
  for (let i = 0; i < 20; i++) j.avanzar(0.01);
  w.ponerBola(PB.generador.bolaEnPala(f, t.d), [0, 0, 0]);
  if (dispara) f.pulsar(true);
  let entro = false, fin = false;
  for (let i = 0; i < 600; i++) {
    if (i === 30) f.pulsar(false);
    for (const ev of j.avanzar(0.01)) {
      if (ev.instancia === t.instancia && (ev.tipo === 'paso' || ev.tipo === 'captura')) entro = true;
      else if (entro && !fin && tramo && ev.tipo === 'paso' && ev.instancia === tramo.id && ev.nodo === 'fin') { if (!entrega) return true; fin = true; }
      else if (fin && ev.tipo === 'paso' && ev.instancia === 'zb' && /^zona_(izq|der)$/.test(ev.nodo)) return true;
      else if (entro && !tramo && ev.tipo === 'expulsion' && ev.instancia === t.instancia) return true;
    }
  }
  return false;
}

test('una mesa v1 guardada se monta y se juega', () => {
  const mesa = JSON.parse(require('fs').readFileSync(path.join(__dirname, 'fixtures/mesa_v1.json'), 'utf8'));
  assert.ok(!('acoples' in mesa) && !('cadenas' in mesa));
  const j = PB.juego.crear(mesa, B);
  assert.deepEqual(Object.keys(j.ensamblado.porMando).sort(), ['der', 'izq']);
  assert.ok(tiroV1(mesa, true), 'el tiro no entra, no llega al fin del tramo o no vuelve a los flippers');
  assert.ok(!tiroV1(mesa, false), 'sin disparar el flipper el tiro no debería valer');
  j.pulsar('izq', true); j.avanzar(0.1);
  assert.ok(j.ensamblado.flippers.izq.on);
});

test('una bola retenida en el flipper superior no es un atasco', () => {
  const b = B.flipper_superior;
  const mesa = generador.minima(1, 1, B);
  mesa.instancias.push({ id: 'fs', modulo: 'flipper_superior', pos: [0.0, 0.6], giro: 0, espejo: false });
  const j = PB.juego.crear(mesa, B);
  const eventos = [];
  j.alEvento(ev => eventos.push(ev));
  const f = j.ensamblado.flippers['fs:sup'];
  assert.ok(f, 'el flipper del módulo no está montado');
  j.mundo.quitarBola();
  j.pulsar('der', true);
  avanzar(j, 0.5, 0.01);
  assert.ok(f.on);
  // bola apoyada en la pala, en la esquina del pivote, con el flipper arriba
  const pv = f.pivote, a = f.arriba * Math.PI / 180, u = [Math.cos(a), Math.sin(a)];
  const n = [u[1], -u[0]];   // normal de la cara de arriba (la que mira a +Y)
  j.mundo.ponerBola([pv[0] + 0.03 * u[0] + 0.02 * n[0], pv[1] + 0.03 * u[1] + 0.02 * n[1], R], [0, 0, 0]);
  avanzar(j, 8, 0.01);
  assert.ok(!eventos.some(e => e.tipo === 'atasco'), JSON.stringify(eventos.filter(e => e.tipo === 'atasco')));
  assert.ok(j.mundo.bola.activa, 'la bola se perdió: ' + j.mundo.bola.p);
  assert.ok(fisica.alAlcance(f, j.mundo.bola.p), 'la bola no está al alcance de la pala: ' + j.mundo.bola.p);
});

test('una bola parada junto a un flipper de abajo, fuera del rectángulo, sigue siendo atasco', () => {
  const { j, eventos } = nuevo();
  const pv = j.ensamblado.flippers.der.pivote;
  const p = [0.18, 0.04, R];
  assert.ok(Math.abs(p[0]) >= 0.17 && Math.hypot(p[0] - pv[0], p[1] - pv[1]) < 0.075 + 0.03, 'el punto no sirve para la prueba');
  j.mundo.quitarBola();
  for (let i = 0; i < 700 && !eventos.some(e => e.tipo === 'atasco'); i++) { j.mundo.ponerBola(p, [0, 0, 0]); j.avanzar(0.01); }
  assert.ok(eventos.some(e => e.tipo === 'atasco'), 'sin atasco');
});

// ---------------------------------------------------------------- flippers laterales (tarea 4)
// Una mesa con los dos laterales que pasa la prueba de tiros: se busca en las candidatas con laterales intentados
// (tests/util.js), nunca se cita un código.
const lateralesDe = mesa => mesa.instancias.filter(i => i.modulo === 'flipper_lateral');
const conPareja = () => mesaConLaterales(PB, B, m => lateralesDe(m).some(i => i.espejo) && lateralesDe(m).some(i => !i.espejo));

test('el mando izquierdo mueve el flipper de abajo y el lateral', () => {
  const mesa = conPareja();
  assert.ok(mesa, 'ninguna candidata con los dos laterales que pase la prueba');
  const lat = { izq: lateralesDe(mesa).find(i => !i.espejo).id + ':lat', der: lateralesDe(mesa).find(i => i.espejo).id + ':lat' };
  const otro = { izq: 'der', der: 'izq' };
  for (const lado of ['izq', 'der']) {
    const j = PB.juego.crear(mesa, B), fl = j.ensamblado.flippers;
    assert.ok(fl[lado] && fl[lat[lado]] && fl[otro[lado]] && fl[lat[otro[lado]]], `${mesa.codigo}: faltan flippers (${Object.keys(fl)})`);
    j.pulsar(lado, true);
    avanzar(j, 0.2, 0.01);
    assert.ok(fl[lado].on && fl[lat[lado]].on, `${mesa.codigo}: el mando ${lado} no sube ${lado} y ${lat[lado]}`);
    assert.ok(Math.abs(fl[lat[lado]].angulo - fl[lat[lado]].reposo) > 1, `${mesa.codigo}: ${lat[lado]} no se mueve`);
    assert.ok(!fl[otro[lado]].on && !fl[lat[otro[lado]]].on, `${mesa.codigo}: el mando ${lado} sube también los del otro lado`);
    assert.equal(fl[lat[otro[lado]]].angulo, fl[lat[otro[lado]]].reposo);
    j.pulsar(lado, false);
    assert.ok(!fl[lado].on && !fl[lat[lado]].on, `${mesa.codigo}: al soltar ${lado} se quedan subidos`);
  }
});

test('una bola quieta al alcance de un lateral no es un atasco', () => {
  const mesa = mesaConLaterales(PB, B, () => true);
  assert.ok(mesa, 'ninguna candidata con lateral que pase la prueba');
  const lat = lateralesDe(mesa)[0];
  const j = PB.juego.crear(mesa, B), eventos = [];
  j.alEvento(ev => eventos.push(ev));
  const f = j.ensamblado.flippers[lat.id + ':lat'];
  j.mundo.quitarBola();
  j.pulsar(f.mando, true);
  avanzar(j, 0.5, 0.01);
  assert.ok(f.on);
  // bola apoyada en la pala subida, cerca del pivote, por la cara que mira a +Y (la bola se apoya en ella)
  const pv = f.pivote, a = f.arriba * Math.PI / 180, u = [Math.cos(a), Math.sin(a)];
  const n = u[0] <= 0 ? [u[1], -u[0]] : [-u[1], u[0]];
  j.mundo.ponerBola([pv[0] + 0.03 * u[0] + 0.02 * n[0], pv[1] + 0.03 * u[1] + 0.02 * n[1], R], [0, 0, 0]);
  avanzar(j, 8, 0.01);
  assert.ok(!eventos.some(e => e.tipo === 'atasco'), JSON.stringify(eventos.filter(e => e.tipo === 'atasco')));
  assert.ok(j.mundo.bola.activa, 'la bola se perdió: ' + j.mundo.bola.p);
  assert.ok(fisica.alAlcance(f, j.mundo.bola.p), `la bola no está al alcance de la pala: ${j.mundo.bola.p}`);
});

// ---------------------------------------------------------------- revisión final, C1: el alcance del flipper superior
// Mesa sin relleno con un flipper superior (instancia fs) en (0, 0.6) con ese giro y espejo.
function conSuperior(giro, espejo) {
  const mesa = generador.minima(1, 1, B);
  mesa.instancias = mesa.instancias.filter(i => i.modulo === 'zona_baja');
  const col = { id: 'fs', modulo: 'flipper_superior', pos: [0, 0.6], giro, espejo };
  mesa.instancias.push(col);
  const j = PB.juego.crear(mesa, B);
  const eventos = [];
  j.alEvento(ev => eventos.push(ev));
  return { j, col, eventos, f: j.ensamblado.flippers['fs:sup'] };
}

// La regla (fisica.alAlcance): la bola está al alcance si la pala, en algún ángulo entre reposo y arriba, la
// toca o casi. El bolsillo medido en INF-1.50x1.50-7 (flipper_superior_1 en espejo con giro 10: la bola quieta
// sobre el tope y contra el muro, a 0.040 del pivote) no lo está; la bola acunada en la pala levantada
// (≈ 0.032 del pivote) y la que descansa en la punta con la pala en reposo (≈ 0.045), sí, y en 6 s quieta ahí no
// salta el atasco (foco 1).
test('regla de alcance del flipper superior: el bolsillo no; acunada en la pala o en la punta, sí', () => {
  const { j, col, eventos, f } = conSuperior(10, true);
  const pv = f.pivote;
  assert.equal(fisica.alAlcance(f, [pv[0] - 0.012, pv[1] + 0.038, R]), false, 'el bolsillo está al alcance');
  for (const [arriba, d] of [[true, 0.032], [false, 0.045]]) {
    j.mundo.quitarBola();
    j.pulsar(f.mando, arriba);
    avanzar(j, 0.5, 0.01);
    const p0 = PB.geom.transformar2([0.03, 0.06], col);
    j.mundo.ponerBola([p0[0], p0[1], R], [0, 0, 0]);
    avanzar(j, 6, 0.01);
    const p = j.mundo.bola.p, que = `${arriba ? 'acunada' : 'en la punta'} (${p.map(v => v.toFixed(3))})`;
    assert.ok(Math.abs(Math.hypot(p[0] - pv[0], p[1] - pv[1]) - d) < 0.003, `${que}: a ${Math.hypot(p[0] - pv[0], p[1] - pv[1]).toFixed(4)} del pivote`);
    assert.ok(fisica.alAlcance(f, p), `${que}: no está al alcance`);
    assert.ok(!eventos.some(e => e.tipo === 'atasco'), `${que}: atasco`);
  }
});

// Bolas soltadas a 0.3 m/s a lo ancho de la boca del cajón, con cada giro de la ficha (±15, de 5 en 5) y en
// espejo: la bola se asienta (hasta llevar 2.5 s quieta; 6 s como mucho) y después, en 3 s pulsando la pala cada
// segundo, o la pala la saca del cajón o salta el atasco (2.5 + 3 > T_ATASCO: a una bola quieta fuera del barrido
// le da tiempo). Ninguna se queda quieta para siempre fuera del barrido de la pala.
test('bolas soltadas en la boca del flipper superior: la pala las saca del cajón o salta el atasco', () => {
  const N = 24, malas = [];
  for (const espejo of [false, true]) for (const giro of [-15, -10, -5, 0, 5, 10, 15]) for (let i = 0; i < N; i++) {
    const { j, col, eventos, f } = conSuperior(giro, espejo);
    const huella = j.ensamblado.colocados.fs.huella, b = j.mundo.bola;
    // de muro a muro: entre los muros (caras en x = −0.022 y 0.055) el centro de la bola va de −0.0085 a 0.0415
    const x = -0.0085 + 0.05 * i / (N - 1), p0 = PB.geom.transformar2([x, 0.06], col), d = PB.geom.transformarDir2([0, -1], col);
    j.mundo.ponerBola([p0[0], p0[1], R], [0.3 * d[0], 0.3 * d[1], 0]);
    const atasco = () => eventos.some(e => e.tipo === 'atasco');
    const fuera = () => !b.activa || (!PB.geom.puntoEnPoligono(b.p, huella) && PB.geom.distSegmentoPoligono(b.p, b.p, huella) > R);
    let quieta = 0;
    for (let t = 0; t < 6 && quieta < 2.5 && !atasco() && !fuera(); t += 0.01) {
      j.avanzar(0.01);
      quieta = Math.hypot(...b.v) < 0.02 ? quieta + 0.01 : 0;
    }
    const pq = b.p.slice();
    for (let k = 0; k < 300 && !atasco() && !fuera(); k++) {
      if (k % 100 === 0) j.pulsar(f.mando, true);
      if (k % 100 === 30) j.pulsar(f.mando, false);
      j.avanzar(0.01);
    }
    if (!atasco() && !fuera()) malas.push(`giro ${giro}${espejo ? ' espejo' : ''} x ${x.toFixed(4)}: quieta en (${(pq[0] - f.pivote[0]).toFixed(3)}, ${(pq[1] - f.pivote[1]).toFixed(3)}) del pivote`);
  }
  assert.deepEqual(malas, []);
});

// ---- modo partida ----
const FISICOS = ['paso', 'captura', 'giro', 'golpe'];
function guionLanzar(opciones) {
  const j = PB.juego.crear(generador.minima(1, 1, B), B, opciones);
  const evs = []; j.alEvento(e => evs.push(e));
  j.pulsar('lanzar', true); avanzar(j, 0.5); j.pulsar('lanzar', false); avanzar(j, 3);
  return { j, evs };
}
function forzarCaida(j) { j.mundo.ponerBola([0, -0.12, R], [0, 0, 0]); }

test('partida: lanzamiento una vez por bola y v en los eventos', () => {
  const { evs } = guionLanzar({ partida: true });
  assert.equal(evs.filter(e => e.tipo === 'lanzamiento').length, 1);
  const fis = evs.filter(e => FISICOS.includes(e.tipo));
  assert.ok(fis.length > 0);
  assert.ok(fis.every(e => Array.isArray(e.v) && e.v.length === 3 && e.v.every(Number.isFinite)));
});

test('partida: un lanzamiento por bola (tras reposicionar, otro)', () => {
  const j = PB.juego.crear(generador.minima(1, 1, B), B, { partida: true });
  const evs = []; j.alEvento(e => evs.push(e));
  j.pulsar('lanzar', true); avanzar(j, 0.5); j.pulsar('lanzar', false); avanzar(j, 0.5);
  forzarCaida(j); avanzar(j, 2);
  assert.ok(evs.some(e => e.tipo === 'reposicion'));
  j.pulsar('lanzar', true); avanzar(j, 0.5); j.pulsar('lanzar', false); avanzar(j, 0.5);
  assert.equal(evs.filter(e => e.tipo === 'lanzamiento').length, 2);
});

test('sin partida no hay lanzamiento ni v', () => {
  const { evs } = guionLanzar(undefined);
  assert.equal(evs.filter(e => e.tipo === 'lanzamiento').length, 0);
  assert.ok(evs.filter(e => FISICOS.includes(e.tipo)).length > 0);
  assert.ok(evs.every(e => !('v' in e)));
});

test('terminar: sin reposición, sin lanzar, sin atasco', () => {
  const j = PB.juego.crear(generador.minima(1, 1, B), B, { partida: true });
  const evs = []; j.alEvento(e => evs.push(e));
  let terminado = false;
  j.alEvento(e => { if (e.tipo === 'caida' && !terminado) { terminado = true; j.terminar(); } });
  j.pulsar('lanzar', true); avanzar(j, 0.5); j.pulsar('lanzar', false); avanzar(j, 0.5);
  forzarCaida(j); avanzar(j, 3);
  assert.ok(terminado, 'hubo caída');
  const comprobar = () => {
    assert.equal(evs.filter(e => e.tipo === 'reposicion' || e.tipo === 'atasco').length, 0);
    assert.equal(j.estado, 'fin');
    assert.equal(j.mundo.bola.activa, false);
  };
  comprobar();
  j.pulsar('lanzar', true); avanzar(j, 0.5); j.pulsar('lanzar', false); avanzar(j, 8);
  comprobar();
  assert.equal(evs.filter(e => e.tipo === 'lanzamiento').length, 1);
});

test('terminar: ignora una caída posterior y no hay atasco con la bola puesta a mano', () => {
  const j = PB.juego.crear(generador.minima(1, 1, B), B, { partida: true });
  const evs = []; j.alEvento(e => evs.push(e));
  j.terminar();
  j.mundo.ponerBola([0, -0.12, R], [0, 0, 0]); avanzar(j, 8);
  assert.equal(j.estado, 'fin');
  assert.equal(evs.filter(e => e.tipo === 'reposicion' || e.tipo === 'atasco').length, 0);
});

test('reiniciar vuelve al lanzador', () => {
  const j = PB.juego.crear(generador.minima(1, 1, B), B, { partida: true });
  const reposo = j.ensamblado.marco.medidas.reposoBola;
  j.terminar();
  assert.equal(j.estado, 'fin');
  j.reiniciar();
  assert.equal(j.estado, 'lanzador');
  assert.ok(j.mundo.bola.activa && enReposo(j, reposo));
  j.pulsar('lanzar', true); avanzar(j, 0.5); j.pulsar('lanzar', false); avanzar(j, 0.5);
  assert.equal(j.estado, 'juego');
});
