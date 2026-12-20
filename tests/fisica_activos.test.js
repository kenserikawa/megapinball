const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar, cerca } = require('./util.js');
const { fisica } = cargar('geom', 'fisica');
const R = fisica.R_BOLA, PASO = fisica.PASO, RAD = Math.PI / 180;
const LIM = { xmin: -1, xmax: 1, ymin: -1, ymax: 2 };
const FLIP_IZQ = { id: 'izq', pivote: [-0.09, 0], L: 0.075, r0: 0.0145, r1: 0.0088, alto: 0.024, reposo: -28, arriba: 26.4 };

function sobrePala(f, d) {
  const a = f.reposo * RAD, ux = Math.cos(a), uy = Math.sin(a);
  const r = f.r0 + (f.r1 - f.r0) * d / f.L;
  return [f.pivote[0] + ux * d - uy * (r + R), f.pivote[1] + uy * d + ux * (r + R), R];
}
const rapidez = v => Math.hypot(v[0], v[1], v[2]);

function golpe(d) {
  const m = fisica.crearMundo({ limites: LIM });
  const f = m.anadirFlipper(FLIP_IZQ);
  m.ponerBola(sobrePala(FLIP_IZQ, d));
  f.pulsar(true);
  let minDist = Infinity;
  for (let i = 0; i < 120; i++) {
    m.avanzar(PASO);
    const a = f.angulo * RAD, ux = Math.cos(a), uy = Math.sin(a);
    const rx = m.bola.p[0] - FLIP_IZQ.pivote[0], ry = m.bola.p[1] - FLIP_IZQ.pivote[1];
    const t = Math.max(0, Math.min(FLIP_IZQ.L, rx * ux + ry * uy));
    const r = FLIP_IZQ.r0 + (FLIP_IZQ.r1 - FLIP_IZQ.r0) * t / FLIP_IZQ.L;
    minDist = Math.min(minDist, Math.hypot(rx - ux * t, ry - uy * t) - r);
  }
  return { v: rapidez(m.bola.v), minDist };
}

test('golpe pleno de flipper: 3–4 m/s', () => {
  const g = golpe(0.065);
  assert.ok(g.v >= 3 && g.v <= 4, String(g.v));
});

test('golpe flojo cerca del eje', () => {
  assert.ok(golpe(0.03).v >= 1.5);
});

test('la pala no atraviesa la bola', () => {
  for (const d of [0.03, 0.05, 0.065]) {
    const g = golpe(d);
    assert.ok(g.minDist >= R - 0.001, `d=${d}: ${g.minDist}`);
  }
});

test('el flipper sube y baja entre sus ángulos', () => {
  const m = fisica.crearMundo({ limites: LIM });
  const f = m.anadirFlipper(FLIP_IZQ);
  assert.equal(f.angulo, -28);
  f.pulsar(true); m.avanzar(0.05); m.avanzar(0.05);
  assert.ok(cerca(f.angulo, 26.4, 1e-9));
  f.pulsar(false); m.avanzar(0.05); m.avanzar(0.05);
  assert.ok(cerca(f.angulo, -28, 1e-9));
});

function rebote(colisionador, v0) {
  const m = fisica.crearMundo({ limites: LIM });
  m.anadir(colisionador);
  m.ponerBola([0, 0.2, R], [0, v0, 0]);
  let ev = [], vsal = null, vin = null;
  for (let i = 0; i < 300; i++) {
    const antes = m.bola.v[1];
    ev.push(...m.avanzar(PASO));
    if (vin === null && antes > 0 && m.bola.v[1] < 0) { vin = antes; vsal = -m.bola.v[1]; } // justo antes y justo después del choque
  }
  return { vsal, vin, ev };
}

// Rebote de la goma a la velocidad normal v: e baja cuanto más fuerte llega la bola.
const eGoma = v => fisica.MATERIALES.goma.e / (1 + v / fisica.MATERIALES.goma.caida);
const BUMPER = { forma: 'cilindro', c: [0, 0.3], r: 0.0235, z0: 0.006, alto: 0.026, material: 'goma', instancia: 'b1', nodo: 'anim_cap', activo: { tipo: 'bumper', impulso: 1.0 } };
const SLING = { forma: 'muro', a: [-0.1, 0.3], b: [0.1, 0.3], grosor: 0.006, z0: 0, alto: 0.03, material: 'goma', instancia: 's1', activo: { tipo: 'sling', impulso: 0.8 } };

// La patada lleva la bola a la velocidad del impulso; no se suma al rebote de la goma.
test('bumper: la bola lenta sale a la velocidad de la patada, con evento golpe', () => {
  const r = rebote(BUMPER, 0.5);
  assert.ok(cerca(r.vsal, 1.0, 0.03), `${r.vin} -> ${r.vsal}`);
  const g = r.ev.filter(e => e.tipo === 'golpe');
  assert.equal(g.length, 1);
  assert.equal(g[0].instancia, 'b1');
  assert.equal(g[0].nodo, 'anim_cap');
});

test('bumper: la bola rápida rebota como en la goma, sin patada encima', () => {
  const r = rebote(BUMPER, 3);
  assert.ok(cerca(r.vsal, eGoma(r.vin) * r.vin, 0.05), `${r.vin} -> ${r.vsal}`);
  assert.ok(r.vsal < 0.7 * r.vin, `${r.vin} -> ${r.vsal}`);
  assert.equal(r.ev.filter(e => e.tipo === 'golpe').length, 1);
});

test('sling: la bola lenta sale a 0,8 m/s; la rápida, con el rebote de la goma', () => {
  const lenta = rebote(SLING, 0.5);
  assert.ok(cerca(lenta.vsal, 0.8, 0.03), `${lenta.vin} -> ${lenta.vsal}`);
  const rapida = rebote(SLING, 2.5);
  assert.ok(cerca(rapida.vsal, eGoma(rapida.vin) * rapida.vin, 0.05), `${rapida.vin} -> ${rapida.vsal}`);
  assert.ok(rapida.vsal < rapida.vin, `${rapida.vin} -> ${rapida.vsal}`);
});

test('una bola apoyada en el sling no lo dispara', () => {
  // la gravedad la aprieta contra la goma (la mesa baja hacia −Y), pero sin choque no hay patada
  const m = fisica.crearMundo({ limites: LIM });
  m.anadir(SLING);
  m.ponerBola([0, 0.3 + 0.003 + R, R], [0, 0, 0]);
  const ev = [];
  for (let i = 0; i < 0.5 * 1200; i++) ev.push(...m.avanzar(PASO));
  assert.equal(ev.filter(e => e.tipo === 'golpe').length, 0);
  assert.ok(rapidez(m.bola.v) < 0.05, String(rapidez(m.bola.v)));
});

test('compuerta de un solo sentido', () => {
  const compuerta = { forma: 'muro', a: [-0.1, 0.3], b: [0.1, 0.3], grosor: 0.003, z0: 0, alto: 0.04, material: 'metal', paso: [0, 1], instancia: null };
  let m = fisica.crearMundo({ limites: LIM });
  m.anadir(compuerta);
  m.ponerBola([0, 0.25, R], [0, 2, 0]);
  m.avanzar(0.05); m.avanzar(0.05);
  assert.ok(m.bola.p[1] > 0.33, 'pasa hacia +Y: ' + m.bola.p[1]);
  m = fisica.crearMundo({ limites: LIM });
  m.anadir(compuerta);
  m.ponerBola([0, 0.36, R], [0, -1, 0]);
  m.avanzar(0.05); m.avanzar(0.05);
  assert.ok(m.bola.p[1] > 0.3 && m.bola.v[1] > 0, 'rebota hacia −Y: ' + m.bola.p[1]);
});

test('sensor: un evento por entrada', () => {
  const m = fisica.crearMundo({ limites: LIM });
  m.anadir({ forma: 'sensor', c: [0, 0.35, 0.0135], medias: [0.05, 0.01, 0.02], giro: 0, evento: 'paso', instancia: 's' });
  m.ponerBola([0, 0.2, R], [0, 0.8, 0]);
  const ev = [];
  for (let i = 0; i < 40; i++) ev.push(...m.avanzar(0.05));
  assert.equal(ev.filter(e => e.tipo === 'paso').length, 2);
  const m2 = fisica.crearMundo({ limites: LIM });
  m2.anadir({ forma: 'sensor', c: [0, 0.5, 0.0135], medias: [0.5, 0.5, 0.05], giro: 0, evento: 'paso', instancia: 's' });
  m2.ponerBola([0, 0.5, R], [0, 0.2, 0]);
  const ev2 = [];
  for (let i = 0; i < 20; i++) ev2.push(...m2.avanzar(0.05));
  assert.equal(ev2.filter(e => e.tipo === 'paso').length, 1);
});

test('captura: retiene y expulsa', () => {
  const m = fisica.crearMundo({ limites: LIM });
  const pos = [0, 0.25, R];
  m.anadir({ forma: 'sensor', c: [0, 0.35, 0.0135], medias: [0.01, 0.01, 0.02], giro: 0, evento: 'captura', instancia: 'sc',
    captura: { retener: 1.0, pos, dir: [0, -1, 0], velocidad: 1.6 } });
  m.ponerBola([0, 0.30, R], [0, 0.6, 0]);
  let tCap = null, tExp = null;
  for (let i = 0; i < 2400 && tExp === null; i++) {
    for (const e of m.avanzar(PASO)) {
      if (e.tipo === 'captura') tCap = e.t;
      if (e.tipo === 'expulsion') tExp = e.t;
    }
  }
  assert.ok(tCap !== null && tExp !== null);
  assert.ok(cerca(tExp - tCap, 1.0, 0.01), String(tExp - tCap));
  assert.deepEqual(m.bola.v, [0, -1.6, 0]);
  assert.deepEqual(m.bola.p, pos);
});

test('la patada del bumper es horizontal aunque la bola le caiga encima', () => {
  // bola que cae sobre el borde de arriba del cilindro (desde una rampa, por ejemplo)
  const m = fisica.crearMundo({ limites: LIM });
  m.anadir({ forma: 'cilindro', c: [0, 0.5], r: 0.0235, z0: 0.006, alto: 0.026, material: 'goma', activo: { tipo: 'bumper', impulso: 1.0 }, instancia: 'b1' });
  m.ponerBola([0.022, 0.5, 0.032 + R + 0.002], [0, 0, -1.0]);
  let vzMax = -Infinity, golpe = false;
  for (let i = 0; i < 0.3 * 1200; i++) {
    if (m.avanzar(PASO).some(e => e.tipo === 'golpe')) golpe = true;
    vzMax = Math.max(vzMax, m.bola.v[2]);
  }
  assert.ok(golpe, 'el bumper no se enteró');
  // solo el rebote propio de la goma (e = 0.8 sobre 1 m/s); la patada no añade nada hacia arriba
  assert.ok(vzMax < 0.9, `sale hacia arriba a ${vzMax.toFixed(2)} m/s`);
});

// Pasillo en Y: la paleta del desvío («a» cierra la rama derecha, «b» la izquierda) y un sensor por rama.
function montarDesvio() {
  const m = fisica.crearMundo({ limites: LIM });
  const muro = (a, b, lado) => ({ forma: 'muro', a, b, grosor: 0.004, z0: 0, alto: 0.03, material: 'metal', instancia: 'd', desvio: { id: 'd:p', lado } });
  m.anadir(muro([0.02, 0.30], [-0.04, 0.42], 'a')); // desvía a la izquierda
  m.anadir(muro([-0.02, 0.30], [0.04, 0.42], 'b')); // desvía a la derecha
  m.anadir({ forma: 'sensor', c: [-0.33, 0.40, 0.0135], medias: [0.28, 0.03, 0.02], giro: 0, evento: 'izq', instancia: 'd', desvio: { id: 'd:p', cambia: true } });
  m.anadir({ forma: 'sensor', c: [0.33, 0.40, 0.0135], medias: [0.28, 0.03, 0.02], giro: 0, evento: 'der', instancia: 'd', desvio: { id: 'd:p', cambia: true } });
  m.anadirDesvio({ id: 'd:p', inicial: 'a' });
  return m;
}

function pasadas(v0) {
  const m = montarDesvio();
  const ramas = [], cambios = [];
  for (let k = 0; k < 3; k++) {
    m.ponerBola([0, 0.2, R], [0, v0, 0]);
    for (let i = 0; i < 0.6 * 1200 && ramas.length === k; i++) {
      for (const e of m.avanzar(PASO)) {
        if (e.tipo === 'izq' || e.tipo === 'der') ramas.push(e.tipo);
        if (e.tipo === 'cambio') cambios.push(e.posicion);
      }
    }
  }
  return { ramas, cambios };
}

test('desvío: alterna y la bola sigue la rama abierta', () => {
  const r = pasadas(1);
  assert.deepEqual(r.ramas, ['izq', 'der', 'izq']);
  assert.deepEqual(r.cambios, ['b', 'a', 'b']);
});

test('desvío: una bola a 3 m/s no atraviesa la paleta', () => {
  const r = pasadas(3);
  assert.deepEqual(r.ramas, ['izq', 'der', 'izq']);
  assert.deepEqual(r.cambios, ['b', 'a', 'b']);
});

test('spinner: la bola pasa, pierde poco y gira más cuanto más rápida', () => {
  function cruce(v0) {
    const m = fisica.crearMundo({ limites: LIM });
    m.anadir({ forma: 'sensor', c: [0, 0.35, 0.0135], medias: [0.05, 0.005, 0.02], giro: 0, evento: 'spinner', instancia: 's', activo: { tipo: 'spinner' } });
    m.ponerBola([0, 0.3, R], [0, v0, 0]);
    let giro = null, antes = 0, despues = 0;
    for (let i = 0; i < 0.3 * 1200; i++) {
      const va = Math.hypot(...m.bola.v);
      const ev = m.avanzar(PASO).find(e => e.tipo === 'giro');
      if (ev && !giro) { giro = ev; antes = va; despues = Math.hypot(...m.bola.v); }
    }
    assert.ok(giro, 'sin evento giro');
    assert.ok(m.bola.p[1] > 0.36, 'no cruzó: ' + m.bola.p[1]);
    assert.ok(despues >= 0.9 * antes, `${antes} -> ${despues}`);
    return giro.vueltas;
  }
  const rapida = cruce(2), lenta = cruce(0.5);
  assert.ok(rapida > lenta, `${rapida} vs ${lenta}`);
  assert.ok(lenta >= 1);
});
