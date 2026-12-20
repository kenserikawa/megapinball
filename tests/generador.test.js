const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar, biblioteca } = require('./util.js');
const { generador, norma, marco, tramos, geom } = cargar('rng', 'geom', 'norma', 'fisica', 'macizos', 'marco', 'tramos', 'ensamblar', 'gen_trazados', 'gen_cadenas', 'gen_prueba', 'generador');
const B = biblioteca();

// ¿todos los vértices de poly están dentro del polígono convexo antihorario zona (con tolerancia)?
function dentro(poly, zona, tol = 0.001) {
  return poly.every(p => zona.every((a, i) => {
    const b = zona[(i + 1) % zona.length], ex = b[0] - a[0], ey = b[1] - a[1];
    return (ex * (p[1] - a[1]) - ey * (p[0] - a[0])) / Math.hypot(ex, ey) >= -tol;
  }));
}
const colocados = mesa => mesa.instancias.map(i => norma.colocar(B[i.modulo].ficha, B[i.modulo].info, i, i.id));
const puertoDe = (mesa, ref) => {
  const i = mesa.instancias.find(x => x.id === ref.instancia);
  return norma.colocar(B[i.modulo].ficha, B[i.modulo].info, i, i.id).puertos.find(q => q.id === ref.puerto);
};
const pendiente = q => q.dir[2] / Math.hypot(q.dir[0], q.dir[1]);
// La mesa m con solo su tiro k y las cadenas de ese tiro (renumerado a 0).
const soloTiro = (m, k) => Object.assign({}, m, { tiros: [m.tiros[k]], cadenas: m.cadenas.filter(c => c.tiro === k).map(c => Object.assign({}, c, { tiro: 0 })) });
// Biblioteca «ciega»: la de siempre, con una copia de la ficha del módulo id cambiada por cambia(ficha).
function ciega(id, cambia) {
  const ficha = JSON.parse(JSON.stringify(B[id].ficha));
  cambia(ficha);
  return Object.assign({}, B, { [id]: { ficha, info: B[id].info } });
}

test('abanico', () => {
  for (const lado of ['izq', 'der']) {
    const a = generador.abanico(B, lado);
    assert.equal(a.length, 11);
    for (const r of a) {
      assert.ok(r.velocidad >= 1.0, `${lado} d=${r.d}: ${r.velocidad}`);
      assert.ok(r.dir[1] > 0, `${lado} d=${r.d}: ${r.dir}`);
      // la traza simulada: [x, y, vx, vy] cada 0.01 s, subiendo, y pasa por el origen del rayo
      assert.ok(r.traza.length >= 15, `${lado} d=${r.d}: traza de ${r.traza.length}`);
      assert.ok(r.traza.every((q, i) => i === 0 || q[1] > r.traza[i - 1][1]));
      assert.ok(r.traza.some(q => Math.hypot(q[0] - r.origen[0], q[1] - r.origen[1]) < 0.002));
      assert.ok(r.traza[r.traza.length - 1][1] > 0.6, `${lado} d=${r.d}: llega a y=${r.traza[r.traza.length - 1][1]}`);
    }
  }
});

test('determinista', () => {
  assert.equal(JSON.stringify(generador.candidata(1.25, 1.25, 7, B)), JSON.stringify(generador.candidata(1.25, 1.25, 7, B)));
});

const LOTE = {};
for (const f of [1, 1.25, 1.5]) LOTE[f] = Array.from({ length: 20 }, (_, i) => generador.candidata(f, f, 1000 + i, B));

test('número de tiros', () => {
  // v5: un tiro más de base (TIROS_BASE 3): 3 tiros en ×1, 4 en ×1,25 y 5 en ×1,5
  for (const [f, n] of [[1, 3], [1.25, 4], [1.5, 5]]) {
    const buenas = LOTE[f].filter(m => !m.fallo);
    // v5: con un tiro más, en ×1,5 la mitad de las candidatas no caben (2026-12-20: 9 de 20); generar() prueba entonces
    // variantes y, si hace falta, un tiro menos
    assert.ok(buenas.length >= 6, `fx=${f}: solo ${buenas.length} de 20 (${LOTE[f].filter(m => m.fallo).map(m => m.fallo).join(', ')})`);
    for (const m of buenas) {
      // n de los flippers de abajo, como mucho uno más del flipper superior (tarea 11) y uno de cada flipper
      // lateral (flippers laterales §7.2)
      assert.equal(m.tiros.filter(t => t.flipper === 'izq' || t.flipper === 'der').length, n, m.codigo);
      const otros = m.tiros.filter(t => t.flipper !== 'izq' && t.flipper !== 'der');
      const sup = otros.filter(t => /^flipper_superior_\d+:sup$/.test(t.flipper)), lat = otros.filter(t => /^flipper_lateral_\d+:lat$/.test(t.flipper));
      assert.ok(sup.length <= 1 && sup.length + lat.length === otros.length, `${m.codigo}: ${otros.map(t => t.flipper)}`);
      assert.deepEqual(lat.map(t => t.flipper).sort(), m.instancias.filter(i => i.modulo === 'flipper_lateral').map(i => i.id + ':lat').sort(), m.codigo);
    }
  }
});

test('sin solapes y dentro', () => {
  for (const f of [1, 1.25, 1.5]) for (const m of LOTE[f].filter(x => !x.fallo)) {
    const M = marco.construir(m.fx, m.fy, { orbitas: m.orbitas });
    const cs = colocados(m);
    const unidos = (a, b) => (m.acoples || []).some(k => [k.desde.instancia, k.hasta.instancia].sort().join() === [a, b].sort().join());
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      // un módulo en el aire puede quedar sobre uno de suelo: lo comprueba «módulos en el aire»
      if ((cs[i].nivel === 'aire') !== (cs[j].nivel === 'aire')) continue;
      // un spinner toca a propósito el blanco al que va acoplado (tarea 11)
      if (unidos(cs[i].id, cs[j].id)) continue;
      const d = geom.distanciaPoligonos(cs[i].huella, cs[j].huella);
      assert.ok(d >= Math.max(cs[i].margen, cs[j].margen) - 1e-6, `${m.codigo}: ${cs[i].id}–${cs[j].id} a ${d.toFixed(3)}`);
    }
    for (const c of cs) if (c.modulo !== 'zona_baja') assert.ok(dentro(c.huella, M.zonaLibre), `${m.codigo}: ${c.id} fuera de la zona libre`);
    for (const t of m.tramos) assert.deepEqual(tramos.comprobar(t, { colocados: cs, tramos: m.tramos, marco: M }), [], `${m.codigo}: ${t.id}`);
  }
});

test('cada tiro tiene su retorno', () => {
  let orbitas = 0;
  for (const f of [1, 1.25, 1.5]) for (let i = 0; i < 20; i++) {
    const m = generador.candidata(f, f, 1000 + i, B);
    if (m.fallo) continue;
    for (const t0 of m.tiros) {
      // un tiro a un spinner sigue por su acople hasta el blanco de detrás (tarea 11)
      const ac = (m.acoples || []).find(a => a.desde.instancia === t0.instancia);
      const t = ac ? ac.hasta : t0;
      const mod = m.instancias.find(x => x.id === t.instancia).modulo;
      const tr = m.tramos.filter(x => x.desde && x.desde.instancia === t.instancia);
      if (mod === 'scoop_calavera' || mod === 'cripta' || mod === 'portal') { assert.equal(tr.length, 0, t.instancia); continue; }
      if (mod === 'orbita_entrada') {
        // subida hasta el arco (desde la salida) y bajada al retorno lateral de su inlane (desde la boca)
        orbitas++;
        assert.equal(tr.length, 2, `${m.codigo}: ${t.instancia} con ${tr.length} tramos`);
        const sube = tr.find(x => x.desde.puerto !== t.puerto), baja = tr.find(x => x.desde.puerto === t.puerto);
        assert.ok(sube && sube.tipo === 'guia_suelo' && sube.hasta.arco, `${m.codigo}: ${t.instancia} sin subida`);
        assert.ok(baja && baja.tipo === 'guia_suelo' && /^retorno_(izq|der)_lateral$/.test(baja.hasta.puerto), `${m.codigo}: ${t.instancia} sin bajada`);
        continue;
      }
      assert.equal(tr.length, 1, `${m.codigo}: ${t.instancia} sin tramo`);
    }
  }
  assert.ok(orbitas > 0, 'ninguna órbita en 60 candidatas');
});

// Tarea 13: antes pedía que llegara a los flippers en 3 s, y solo lo cumplía por la muestra (la bola a
// 0.8 m/s de las 8 primeras órbitas). Medido con todas las órbitas de esas candidatas y 0.5–1.4 m/s: la del
// código de la tarea 12 no llegaba en 54 de 108 casos, y la de ahora en 38 de 88; la guía de una sola pared
// la saca de la curva hacia dentro, rebota en la punta del tirachinas y sigue en juego. Que llegue a los
// flippers lo pide ahora el generador en las órbitas cruzadas (prueba «las caídas y las órbitas cruzadas…»).
test('la bola que baja por una órbita no va al outlane ni sale de la mesa', () => {
  const { ensamblar } = globalThis.PB;
  let n = 0, llegan = 0;
  for (const f of [1, 1.25, 1.5]) for (let i = 0; i < 20 && n < 8; i++) {
    const m = generador.candidata(f, f, 1000 + i, B);
    if (m.fallo) continue;
    for (const o of m.instancias.filter(x => x.modulo === 'orbita_entrada')) {
      n++;
      const sube = m.tramos.find(x => x.desde.instancia === o.id && x.hasta.arco);
      const e = ensamblar.mundo(m, B), w = e.mundo;
      const p0 = sube.puntos[Math.min(10, sube.puntos.length - 1)];
      w.ponerBola([p0[0], p0[1], fisica.R_BOLA], [0, -0.8, 0]);
      let fin = null;
      for (let k = 0; k < 300 && !fin; k++) for (const ev of w.avanzar(0.01)) {
        if (ev.tipo === 'caida' || ev.tipo === 'perdida') fin = fin || ev.tipo;
        if (ev.tipo === 'paso' && ev.instancia === 'zb') fin = fin || 'flipper';
      }
      assert.ok(fin !== 'caida' && fin !== 'perdida', `${m.codigo}: la bola que baja por ${o.id} acaba en ${fin} (${w.bola.p.map(v => v.toFixed(3))})`);
      if (fin === 'flipper') llegan++;
    }
  }
  console.log(`  ${n} órbitas: la bola llega a los flippers en 3 s en ${llegan}`);
  assert.ok(n >= 4, `solo ${n} órbitas`);
});

test('un tiro que vuelve a la zona baja solo vale si la bola llega a los flippers', () => {
  // misma mesa, pero con los sensores de zona de los flippers renombrados: la bola sigue llegando,
  // pero la prueba ya no puede verlo, así que los tiros que vuelven a la zona baja no deben valer
  let mesa = null;
  for (const f of [1, 1.25]) for (let s = 1; s < 40 && !mesa; s++) {
    const m = generador.candidata(f, f, s, B);
    if (m.fallo) continue;
    const k = m.tiros.findIndex(t => m.tramos.some(x => x.desde.instancia === t.instancia && x.desde.puerto !== t.puerto && x.hasta.instancia === 'zb'));
    // el tiro con sus cadenas (la prueba v2 sigue las cadenas del tiro, no su tramo)
    if (k >= 0 && generador.probar(m, B).ok) mesa = soloTiro(m, k);
  }
  assert.ok(mesa, 'no hay mesa con un tiro de vuelta a la zona baja');
  assert.equal(generador.probar(mesa, B).ok, true);
  const ciega = JSON.parse(JSON.stringify(B));
  for (const c of ciega.zona_baja.ficha.colisionadores) if (c.nodo === 'zona_izq' || c.nodo === 'zona_der') c.nodo = 'otra_' + c.nodo;
  const r = generador.probar(mesa, ciega);
  assert.equal(r.ok, false);
  assert.equal(r.motivo, 'tiro ' + mesa.tiros[0].instancia);
});

test('perfil de las rampas: sin crestas que hagan volar la bola', () => {
  // pendiente = dz / distancia horizontal; la curvatura convexa (la pendiente baja) está acotada
  let n = 0;
  for (const f of [1, 1.25, 1.5]) for (let i = 0; i < 20; i++) {
    const m = generador.candidata(f, f, 1000 + i, B);
    if (m.fallo) continue;
    for (const t of m.tramos.filter(x => x.tipo === 'rampa')) {
      n++;
      const P = t.puntos, h = [], sl = [];
      for (let k = 0; k + 1 < P.length; k++) { h.push(Math.hypot(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1])); sl.push((P[k + 1][2] - P[k][2]) / h[k]); }
      // empalma con la pendiente de sus puertos: 0.3 a la salida de una rampa, 0 en las del desvío;
      // −0.2 en las entradas de alambre, 0 en la del desvío
      // v6: los caminos del catálogo (rampa recta, curva, en S…) salen bajando (−0.25); el tramo sigue llano, y ese
      // empalme es cóncavo (la pendiente sube): aprieta la bola contra el suelo, no la hace volar
      const s0 = pendiente(puertoDe(m, t.desde)), s1 = t.hasta.puerto ? pendiente(puertoDe(m, t.hasta)) : null;
      if (s0 < -1e-6) assert.ok(sl[0] >= s0 - 0.04 && sl[0] < 0.04, `${m.codigo} ${t.id}: empieza a ${sl[0].toFixed(3)} (puerto ${s0.toFixed(3)})`);
      else assert.ok(Math.abs(sl[0] - s0) < 0.04, `${m.codigo} ${t.id}: empieza a ${sl[0].toFixed(3)} (puerto ${s0.toFixed(3)})`);
      if (s1 !== null) assert.ok(Math.abs(sl[sl.length - 1] - s1) < 0.04, `${m.codigo} ${t.id}: acaba a ${sl[sl.length - 1].toFixed(3)} (puerto ${s1.toFixed(3)})`);
      for (let k = 0; k + 3 < sl.length; k++) {
        const kap = (sl[k + 3] - sl[k]) / (h[k + 1] + h[k + 2] + h[k + 3]);
        assert.ok(kap > -1.6, `${m.codigo} ${t.id}: curvatura ${kap.toFixed(2)} /m en el punto ${k}`);
      }
    }
  }
  assert.ok(n > 10, `solo ${n} rampas`);
});

test('código', () => {
  const m = LOTE[1.25].find(x => !x.fallo);
  assert.match(m.codigo, /^INF-\d\.\d\dx\d\.\d\d-\d+$/);
  assert.equal(generador.codigo(m), m.codigo);
});

// ---------------------------------------------------------------- v2: cadenas (travesías §6.1, §8)
// 60 candidatas: fx = fy ∈ {1, 1.25, 1.5}, semillas 1..20.
const CANDIDATAS = [];
for (const f of [1, 1.25, 1.5]) for (let s = 1; s <= 20; s++) CANDIDATAS.push(generador.candidata(f, f, s, B));
const BUENAS = CANDIDATAS.filter(m => !m.fallo);
// v7: los caminos del catálogo compiten con el desvío como intermedio, y el desvío casi no sale (2026-12-20: ninguno en
// estas 60 candidatas; en 1.50×1.50, 3 de 120 semillas). Las pruebas que necesitan un desvío lo buscan primero aquí y,
// si no, en más semillas de 1.50×1.50 (21..200, en orden), que se generan solo si hacen falta. Cuántas veces sale el
// desvío lo mide la matriz (tests/matriz.lento.js), no estas pruebas.
const conDesvio = m => m.instancias.some(i => i.modulo === 'desvio_rampa');
const DESVIO_EXTRA = new Map();
function* candidatasConDesvio() {
  for (const m of BUENAS) if (conDesvio(m)) yield m;
  for (let s = 21; s <= 200; s++) {
    if (!DESVIO_EXTRA.has(s)) {
      const m = generador.candidata(1.5, 1.5, s, B);
      DESVIO_EXTRA.set(s, !m.fallo && conDesvio(m) ? m : null);
    }
    if (DESVIO_EXTRA.get(s)) yield DESVIO_EXTRA.get(s);
  }
}
function primerasConDesvio(n) {
  const out = [];
  for (const m of candidatasConDesvio()) { out.push(m); if (out.length >= n) break; }
  return out;
}
// eslabón de una cadena: un tramo o un acople, por su id
const eslabon = (m, id) => m.tramos.find(t => t.id === id) || (m.acoples || []).find(a => a.id === id);
// destino que es una instancia (puerto final o expulsión); si no, null
const instanciaDestino = d => d.instancia || d.expulsion || null;
const h2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

test('cadenas: sin ciclos, cada puerto una vez, ≤ 3 intermedios', () => {
  assert.ok(BUENAS.length >= 40, `solo ${BUENAS.length} de 60 candidatas (${CANDIDATAS.filter(m => m.fallo).map(m => m.fallo).join(', ')})`);
  for (const m of BUENAS) {
    assert.equal(m.generador, generador.VERSION, m.codigo);
    assert.equal(m.norma, 2, m.codigo);
    assert.ok(Array.isArray(m.cadenas) && Array.isArray(m.acoples), `${m.codigo}: sin cadenas o sin acoples`);
    // cada puerto, en un solo tramo o acople
    const usados = new Set();
    for (const e of [...m.tramos, ...m.acoples]) for (const ref of [e.desde, e.hasta]) {
      if (!ref || !ref.instancia) continue;
      const k = ref.instancia + ':' + ref.puerto;
      assert.ok(!usados.has(k), `${m.codigo}: el puerto ${k} se usa dos veces`);
      usados.add(k);
    }
    // el grafo de módulos (de la instancia de salida a la de entrada) no tiene ciclos
    const sig = {};
    for (const e of [...m.tramos, ...m.acoples]) if (e.hasta && e.hasta.instancia) (sig[e.desde.instancia] = sig[e.desde.instancia] || []).push(e.hasta.instancia);
    const estado = {};
    const visita = n => {
      assert.notEqual(estado[n], 1, `${m.codigo}: ciclo por ${n}`);
      if (estado[n] === 2) return;
      estado[n] = 1;
      for (const s of sig[n] || []) visita(s);
      estado[n] = 2;
    };
    for (const n of Object.keys(sig)) visita(n);
    for (const c of m.cadenas) {
      const ins = c.pasos.filter((_, i) => i % 2 === 0);
      assert.equal(new Set(ins).size, ins.length, `${m.codigo}: un módulo dos veces en ${c.pasos.join(' > ')}`);
      const fin = instanciaDestino(c.destino);
      const intermedios = ins.length - 1 - (fin && ins[ins.length - 1] === fin && ins.length > 1 ? 1 : 0);
      assert.ok(intermedios <= 3, `${m.codigo}: ${intermedios} intermedios en ${c.pasos.join(' > ')}`);
    }
  }
});

test('cada cadena termina en un destino final y sus pasos están unidos', () => {
  for (const m of BUENAS) {
    const cs = Object.fromEntries(colocados(m).map(c => [c.id, c]));
    m.tiros.forEach((t, k) => assert.ok(m.cadenas.some(c => c.tiro === k), `${m.codigo}: el tiro ${k} (${t.instancia}) sin cadena`));
    for (const c of m.cadenas) {
      const t = m.tiros[c.tiro], txt = `${m.codigo}: ${c.pasos.join(' > ')}`;
      assert.ok(t, txt);
      assert.equal(c.fuente, t.flipper, txt);
      assert.equal(c.pasos[0], t.instancia, txt);
      let ultimo = null;
      c.pasos.forEach((id, i) => {
        if (i % 2 === 0) { assert.ok(cs[id], `${txt}: ${id} no es una instancia`); return; }
        const e = eslabon(m, id);
        assert.ok(e, `${txt}: ${id} no es un tramo ni un acople`);
        assert.equal(e.desde.instancia, c.pasos[i - 1], `${txt}: ${id} no sale de ${c.pasos[i - 1]}`);
        if (i + 1 < c.pasos.length && e.hasta.arco) {
          // la guía de una órbita llega al arco; la bola lo cruza hasta la otra órbita o hasta unas calles
          // superiores bajo el otro extremo (tarea 11)
          const sig = m.instancias.find(x => x.id === c.pasos[i + 1]);
          assert.ok(sig && ['orbita_entrada', 'calles_superiores'].includes(sig.modulo), `${txt}: tras el arco, ${c.pasos[i + 1]}`);
        } else if (i + 1 < c.pasos.length) assert.equal(e.hasta.instancia, c.pasos[i + 1], `${txt}: ${id} no llega a ${c.pasos[i + 1]}`);
        ultimo = e;
      });
      const d = c.destino;
      if (c.pasos.length % 2 === 0) {
        // acaba en un tramo: una caída o el arco (la bola queda libre)
        if (ultimo.hasta.caida) assert.deepEqual(d, { caida: ultimo.hasta.caida }, txt);
        else assert.ok(ultimo.hasta.arco && d.libre === 'arco', `${txt}: destino ${JSON.stringify(d)}`);
        continue;
      }
      const fin = c.pasos[c.pasos.length - 1];
      if (d.libre) {
        // juego libre en unas calles superiores a las que llega la bola por el arco
        assert.equal(d.libre, fin, txt);
        assert.ok(cs[fin].modulo === 'calles_superiores' && ultimo.hasta.arco, `${txt}: destino ${JSON.stringify(d)}`);
      } else if (d.expulsion) {
        assert.equal(d.expulsion, fin, txt);
        assert.ok(cs[fin].colisionadores.some(k => k.forma === 'sensor' && k.captura), `${txt}: ${fin} no captura`);
      } else {
        assert.equal(d.instancia, fin, `${txt}: destino ${JSON.stringify(d)}`);
        const q = cs[fin].puertos.find(p => p.id === d.puerto);
        assert.ok(q && q.sentido === 'entrada' && q.final, `${txt}: ${d.puerto} no es un puerto final`);
        assert.equal(ultimo.hasta.puerto, d.puerto, txt);
      }
    }
  }
});

test('un desvío da dos cadenas del mismo tiro, rama a y rama b', () => {
  let n = 0;
  for (const m of primerasConDesvio(2)) for (const d of m.instancias.filter(x => x.modulo === 'desvio_rampa')) {
    n++;
    const cs = m.cadenas.filter(c => c.pasos.includes(d.id)), txt = `${m.codigo}: ${d.id}`;
    assert.equal(cs.length, 2, `${txt} en ${cs.length} cadenas`);
    assert.equal(cs[0].tiro, cs[1].tiro, txt);
    assert.deepEqual(cs.map(c => c.rama).sort(), ['a', 'b'], txt);
    const i = cs[0].pasos.indexOf(d.id);
    assert.deepEqual(cs[0].pasos.slice(0, i + 1), cs[1].pasos.slice(0, i + 1), txt);
    for (const c of cs) assert.equal(eslabon(m, c.pasos[i + 1]).desde.puerto, 'salida_' + c.rama, `${txt}: rama ${c.rama}`);
  }
  for (const m of BUENAS) for (const c of m.cadenas) if (!c.pasos.some(id => m.instancias.some(x => x.id === id && x.modulo === 'desvio_rampa'))) assert.equal(c.rama, undefined);
  assert.ok(n >= 1, 'ningún desvío en las candidatas');
});

test('módulos en el aire: apoyos fuera de huellas, altura libre debajo', () => {
  const { REGLAS } = tramos;
  let n = 0;
  for (const m of BUENAS) {
    const cs = colocados(m);
    for (const a of cs.filter(c => c.nivel === 'aire')) {
      n++;
      const txt = `${m.codigo}: ${a.id}`;
      assert.ok(a.apoyos.length > 0, txt);
      for (const o of cs) {
        if (o === a) continue;
        if (o.nivel === 'aire') { assert.ok(geom.distanciaPoligonos(a.huella, o.huella) >= Math.max(a.margen, o.margen) - 1e-6, `${txt} solapa ${o.id}`); continue; }
        // los apoyos son su huella en el suelo: fuera de las demás, con paso para la bola
        for (const ap of a.apoyos) assert.ok(geom.distSegmentoPoligono(ap.c, ap.c, o.huella) >= ap.r + o.margen - 1e-6, `${txt}: apoyo en ${ap.c.map(v => v.toFixed(3))} junto a ${o.id}`);
        // un módulo de suelo debajo: su altura cabe por debajo del suelo del módulo en el aire
        if (geom.distanciaPoligonos(a.huella, o.huella) < 0.005) assert.ok(a.zBase - 0.003 >= o.alturaMax + 0.005 - 1e-9, `${txt} sobre ${o.id} (alto ${o.alturaMax})`);
      }
      for (const t of m.tramos) {
        const P = t.puntos, sep = t.tipo === 'guia_suelo' ? REGLAS.sepGuia : REGLAS.sepCruce;
        // el extremo por el que el tramo se une al módulo en el aire no cuenta
        const unidos = [];
        if (t.desde.instancia === a.id) unidos.push(P[0]);
        if (t.hasta.instancia === a.id) unidos.push(P[P.length - 1]);
        for (const p of P) {
          if (unidos.some(q => h2(p, q) < REGLAS.cerca)) continue;
          if (geom.distSegmentoPoligono(p, p, a.huella) < 0.022) {
            const encima = p[2] - 0.003 >= a.alturaMax + 0.005 - 1e-9, debajo = a.zBase - p[2] >= sep - 1e-9;
            assert.ok(encima || debajo, `${txt}: ${t.id} pasa a z ${p[2].toFixed(3)} bajo su huella`);
          }
        }
        // ningún tramo a la altura de un apoyo (salvo por encima de él)
        for (const ap of a.apoyos) for (const p of P) {
          const ancho = t.tipo === 'guia_suelo' ? 0.06 : 0.021;
          if (h2(p, ap.c) < ancho + ap.r + 0.003) assert.ok(p[2] - 0.003 >= a.zBase - 0.003 - 1e-9, `${txt}: ${t.id} choca con un apoyo`);
        }
      }
    }
  }
  assert.ok(n >= 1, 'ningún módulo en el aire en 60 candidatas');
});

test('hay entregas en otra pieza, desvíos y alambres que cruzan', () => {
  let entregas = 0, desvios = 0, cruzan = 0;
  for (const m of BUENAS) {
    const xc = marco.construir(m.fx, m.fy).medidas.xc;
    if (m.tramos.some(t => t.hasta.instancia && t.hasta.instancia !== 'zb')) entregas++;
    if (m.instancias.some(i => i.modulo === 'desvio_rampa')) desvios++;
    // de un lado de la mesa al retorno alto del otro, con parte de alambre
    if (m.tramos.some(t => /^retorno_(izq|der)_alto$/.test(t.hasta.puerto || '') && t.cambio < t.puntos.length - 1
      && Math.sign(t.puntos[0][0] - xc) !== Math.sign(t.puntos[t.puntos.length - 1][0] - xc))) cruzan++;
  }
  console.log(`  60 candidatas: ${BUENAS.length} válidas, entregas en otra pieza ${entregas}, desvíos ${desvios}, alambres que cruzan ${cruzan}`);
  assert.ok(entregas >= 1, 'ninguna entrega en otra pieza');
  // v7: el desvío puede no salir en estas 60; basta con que salga en alguna candidata (ver candidatasConDesvio)
  assert.ok(desvios >= 1 || primerasConDesvio(1).length >= 1, 'ningún desvío');
  assert.ok(cruzan >= 1, 'ningún alambre que cruce');
});

// ---------------------------------------------------------------- tarea 11: fuentes, blancos, órbitas
test('el flipper superior es fuente de tiros', () => {
  // candidatas ×1,5 (fx = 1.5; fy = 1.5 de las 60 y fy = 1.25, semillas 1..20): si sale, tiene un tiro propio
  const lote = BUENAS.filter(m => m.fx === 1.5).concat(Array.from({ length: 20 }, (_, i) => generador.candidata(1.5, 1.25, 1 + i, B)).filter(m => !m.fallo));
  let n = 0;
  for (const m of lote) for (const fs of m.instancias.filter(x => x.modulo === 'flipper_superior')) {
    n++;
    const clave = fs.id + ':sup', txt = `${m.codigo}: ${fs.id}`;
    const k = m.tiros.findIndex(t => t.flipper === clave);
    assert.ok(k >= 0, `${txt} sin tiros propios (${m.tiros.map(t => t.flipper).join(', ')})`);
    const t = m.tiros[k];
    assert.ok(t.d > 0 && t.d < B.flipper_superior.ficha.activos[0].L, `${txt}: d = ${t.d}`);
    assert.ok(m.cadenas.some(c => c.tiro === k && c.fuente === clave), `${txt}: su tiro sin cadena`);
    // la pala tira hacia arriba: el blanco está por encima del flipper
    const blanco = m.instancias.find(x => x.id === t.instancia);
    assert.ok(blanco.pos[1] > fs.pos[1] + 0.05, `${txt}: el blanco ${t.instancia} no está por encima`);
  }
  assert.ok(n >= 1, 'ningún flipper superior en las candidatas ×1,5');
});

test('el spinner va acoplado delante de un blanco que no es una órbita', () => {
  let n = 0;
  for (const m of BUENAS) for (const s of m.instancias.filter(x => x.modulo === 'spinner')) {
    n++;
    const txt = `${m.codigo}: ${s.id}`;
    const ac = m.acoples.filter(a => a.desde.instancia === s.id);
    assert.equal(ac.length, 1, `${txt} con ${ac.length} acoples`);
    const a = ac[0];
    assert.ok(a.id, `${txt}: acople sin id`);
    assert.equal(a.desde.puerto, 'salida', txt);
    const b = m.instancias.find(x => x.id === a.hasta.instancia);
    assert.ok(b && ['rampa_entrada', 'scoop_calavera', 'cripta', 'portal'].includes(b.modulo), `${txt} delante de ${b && b.modulo}`);
    // la salida del spinner da a la boca del blanco (una entrada con cono de tiro; la de la órbita es «ambos»)
    const pb = puertoDe(m, a.hasta), ps = puertoDe(m, a.desde);
    assert.ok(pb.sentido === 'entrada' && pb.cono, `${txt}: ${a.hasta.puerto} no es la boca de un blanco`);
    assert.ok(h2(pb.pos, ps.pos) < 0.002 && pb.dir[0] * ps.dir[0] + pb.dir[1] * ps.dir[1] > 0.999, `${txt}: la salida no da a la boca`);
    // la entrada del spinner es el blanco del tiro, y su cadena pasa por el acople
    const k = m.tiros.findIndex(t => t.instancia === s.id);
    assert.ok(k >= 0 && m.tiros[k].puerto === 'entrada', `${txt} no es el blanco de un tiro`);
    const cs = m.cadenas.filter(c => c.tiro === k);
    assert.ok(cs.length >= 1, `${txt}: su tiro sin cadena`);
    for (const c of cs) assert.deepEqual(c.pasos.slice(0, 3), [s.id, a.id, b.id], txt);
  }
  assert.ok(n >= 1, 'ningún spinner en 60 candidatas');
});

test('la cadena de una órbita no termina en el arco', () => {
  let n = 0, siguen = 0;
  for (const m of BUENAS) m.tiros.forEach((t, k) => {
    const o = m.instancias.find(x => x.id === t.instancia);
    if (o.modulo !== 'orbita_entrada') return;
    n++;
    const otro = o.espejo ? 'izq' : 'der';   // el extremo del arco al que llega la bola
    for (const c of m.cadenas.filter(c => c.tiro === k)) {
      const txt = `${m.codigo}: ${c.pasos.join(' > ')} → ${JSON.stringify(c.destino)}`;
      assert.ok(eslabon(m, c.pasos[1]).hasta.arco, txt);
      if (m.orbitas[otro]) {
        // por el arco baja por la otra órbita y por su bajada hasta el inlane
        const o2 = m.instancias.find(x => x.modulo === 'orbita_entrada' && x.espejo === (otro === 'der'));
        const baja = m.tramos.find(x => x.desde.instancia === o2.id && x.hasta.instancia === 'zb');
        assert.deepEqual(c.pasos.slice(2), [o2.id, baja.id, 'zb'], txt);
        assert.deepEqual(c.destino, { instancia: 'zb', puerto: baja.hasta.puerto }, txt);
      } else if (c.destino.libre === 'arco') {
        assert.equal(c.pasos.length, 2, txt);   // choca con el deflector de ese extremo y queda libre
      } else {
        // entra en unas calles superiores, bajo ese extremo del arco, y queda libre en ellas
        assert.equal(c.pasos.length, 3, txt);
        const fin = m.instancias.find(x => x.id === c.pasos[2]);
        assert.deepEqual([fin.modulo, c.destino], ['calles_superiores', { libre: fin.id }], txt);
      }
      if (c.pasos.length > 2) siguen++;
    }
  });
  assert.ok(n >= 1, 'ninguna órbita en 60 candidatas');
  assert.ok(siguen >= 1, `${n} órbitas y ninguna cadena sigue por el arco`);
});

// Las calles del relleno se colocan donde entra alguna traza del lanzador (CALLES en generador.js): eso
// solo vale si cada traza es un lanzamiento de la prueba. Revisión de la tarea 11: la fórmula estaba copiada
// a mano, con 30 lanzamientos como literal.
test('las trazas del lanzador de caidas() son lanzamientos de la prueba', () => {
  const { genPrueba, ensamblar: ens } = globalThis.PB;
  const sinOrbitas = { izq: false, der: false };
  for (const f of [1, 1.5]) {
    const med = marco.construir(f, f, { orbitas: sinOrbitas }).medidas;
    // el primer punto de cada lanzamiento de la prueba: 0.01 s en la mesa vacía, como en caidas()
    const primeros = Array.from({ length: genPrueba.LANZAMIENTOS }, (_, i) => {
      const w = ens.mundo({ fx: f, fy: f, orbitas: sinOrbitas, instancias: [], tramos: [] }, B).mundo;
      w.ponerBola(med.reposoBola, [0, marco.velocidadLanzador(genPrueba.tensionLanzamiento(i)), 0]);
      w.avanzar(0.01);
      return [w.bola.p[0], w.bola.p[1], w.bola.v[0], w.bola.v[1]];
    });
    const trazas = generador.caidas(B, f, f, sinOrbitas, 'lanzador');
    assert.ok(trazas.length >= 5, `×${f}: ${trazas.length} trazas`);
    const cuales = trazas.map(t => primeros.findIndex(p => p.every((v, k) => Math.abs(v - t[0][k]) < 1e-4)));
    assert.ok(cuales.every(i => i >= 0), `×${f}: trazas que no son lanzamientos de la prueba (${cuales.join(', ')})`);
    assert.equal(new Set(cuales).size, cuales.length, `×${f}: lanzamientos repetidos (${cuales.join(', ')})`);
  }
});

// ---------------------------------------------------------------- tarea 12: la prueba sigue las cadenas
// Cada prueba usa una biblioteca «ciega», como la de la entrega a los flippers: la bola hace lo mismo, pero
// la prueba deja de ver un paso o un destino de la cadena, así que el tiro ya no vale.

// La primera candidata (candidatasConDesvio) con un tiro que pasa por un desvío y que, con solo ese tiro, pasa la prueba.
let desvioHallado;
function mesaConDesvio() {
  if (desvioHallado !== undefined) return desvioHallado;
  desvioHallado = null;
  // sin adornos: aquí se mira el desvío, y generar() los quita si estorban
  for (const x of candidatasConDesvio()) {
    const m = globalThis.PB.genAdornos.quitar(x);
    for (const d of m.instancias.filter(i => i.modulo === 'desvio_rampa')) {
      const mesa = soloTiro(m, m.cadenas.find(c => c.pasos.includes(d.id)).tiro);
      if (!desvioHallado && generador.probar(mesa, B).ok) desvioHallado = { mesa, desvio: d.id };
    }
    if (desvioHallado) break;
  }
  return desvioHallado;
}

test('un tiro con cadena solo vale si recorre todos sus pasos', () => {
  const hallada = mesaConDesvio();
  assert.ok(hallada, 'ninguna candidata tiene un desvío que pase la prueba');
  const { mesa, desvio } = hallada;
  // el desvío es un intermedio de sus cadenas: ni el blanco ni el último paso
  for (const c of mesa.cadenas) {
    const i = c.pasos.indexOf(desvio);
    assert.ok(i > 0 && i < c.pasos.length - 1, `${mesa.codigo}: ${c.pasos.join(' > ')}`);
  }
  // se renombra el evento de los sensores del desvío: siguen ahí y siguen moviendo la paleta, la bola recorre
  // lo mismo, pero la prueba ya no ve que pase por el desvío
  const sinPaso = ciega('desvio_rampa', f => { for (const c of f.colisionadores) if (c.forma === 'sensor') c.evento = 'otro_' + c.evento; });
  const r = generador.probar(mesa, sinPaso);
  assert.equal(r.ok, false, `${mesa.codigo}: vale sin ver el desvío`);
  assert.equal(r.motivo, 'tiro ' + mesa.tiros[0].instancia);
});

test('un desvío solo vale si cada rama recibe la bola', () => {
  const { mesa } = mesaConDesvio();
  // dos disparos seguidos: el primero por la rama de la posición inicial (a) y el segundo por la otra
  const bien = generador.probar(mesa, B);
  assert.deepEqual(bien.tiros[0].cadenas, [{ rama: 'a', ok: true }, { rama: 'b', ok: true }], mesa.codigo);
  // sin sensores `cambia` la paleta no cambia de posición: el segundo disparo vuelve a ir por la rama a
  const fija = ciega('desvio_rampa', f => { for (const a of f.activos) if (a.tipo === 'desvio') a.cambia = []; });
  const r = generador.probar(mesa, fija);
  assert.equal(r.ok, false, `${mesa.codigo}: vale con la paleta fija`);
  assert.equal(r.motivo, 'tiro ' + mesa.tiros[0].instancia);
  assert.deepEqual(r.tiros[0].cadenas, [{ rama: 'a', ok: true }, { rama: 'b', ok: false }]);
});

test('los tiros del flipper superior se prueban desde su pala', () => {
  // la primera mesa con flipper superior que pasa la prueba: de las candidatas ×1,5 y, si no, de las 1.5×1.25
  function* lote() {
    // sin adornos: aquí se mira el flipper, y generar() los quita si estorban
    for (const m of BUENAS) if (m.fx === 1.5) yield globalThis.PB.genAdornos.quitar(m);
    for (let s = 1; s <= 20; s++) { const m = generador.candidata(1.5, 1.25, s, B, { adornos: false }); if (!m.fallo) yield m; }
  }
  let mesa = null, p = null;
  for (const m of lote()) {
    if (!m.instancias.some(x => x.modulo === 'flipper_superior')) continue;
    p = generador.probar(m, B);
    if (p.ok) { mesa = m; break; }
  }
  assert.ok(mesa, 'ninguna candidata con flipper superior pasa la prueba');
  const fs = mesa.instancias.find(x => x.modulo === 'flipper_superior');
  // su tiro propio sale de su pala y recorre su cadena
  const k = mesa.tiros.findIndex(t => t.flipper === fs.id + ':sup');
  assert.ok(k >= 0 && p.tiros[k].ok, `${mesa.codigo}: ${fs.id} sin tiro propio que valga`);
  // otro tiro lleva la bola a su pala
  const llegan = mesa.cadenas.filter(c => c.destino.instancia === fs.id);
  assert.ok(llegan.length >= 1, `${mesa.codigo}: ninguna cadena acaba en ${fs.id}`);
  // sin zona_sup la prueba no ve la bola llegar a la pala: el tiro que la lleva allí ya no vale
  const sinZona = ciega('flipper_superior', f => { for (const c of f.colisionadores) if (c.nodo === 'zona_sup') c.nodo = 'otra_zona_sup'; });
  const r = generador.probar(mesa, sinZona);
  assert.equal(r.ok, false, `${mesa.codigo}: vale sin ver la llegada a ${fs.id}`);
  assert.equal(r.motivo, 'tiro ' + mesa.tiros[llegan[0].tiro].instancia);
});

test('las calles superiores tienen que recibir alguna bola', () => {
  // la primera de las 60 candidatas con calles superiores cuyos lanzamientos pasan la prueba (sin tiros)
  let mesa = null;
  for (const m of BUENAS) {
    if (!m.instancias.some(x => x.modulo === 'calles_superiores')) continue;
    const solo = Object.assign({}, m, { tiros: [], cadenas: [] });
    if (generador.probar(solo, B).ok) { mesa = solo; break; }
  }
  assert.ok(mesa, 'ninguna de las 60 candidatas con calles superiores pasa la prueba');
  // con los rodillos renombrados la prueba no ve entrar ninguna bola en las calles
  const sinRodillos = ciega('calles_superiores', f => { for (const c of f.colisionadores) if (/^rodillo_\d+$/.test(c.nodo || '')) c.nodo = 'otro_' + c.nodo; });
  const r = generador.probar(mesa, sinRodillos);
  assert.equal(r.ok, false, `${mesa.codigo}: vale sin ver los rodillos`);
  assert.equal(r.motivo, 'calles sin bola');
});

// ---------------------------------------------------------------- tarea 13: probar, generar, mínima

const { rng, fisica, ensamblar } = globalThis.PB;

// Plazo de un tiro (travesías §8.5): T_TIRO s y T_INTERMEDIO s más por cada módulo intermedio. La guía de una
// órbita y el arco son pasos de la cadena (§6.1): si la cadena cruza el arco (sigue hasta la otra órbita o
// unas calles superiores), el arco cuenta como un intermedio más (ruling de la tarea 13).
test('el plazo de un tiro cuenta el arco que cruza como un intermedio', () => {
  const { genPrueba } = globalThis.PB, { T_TIRO, T_INTERMEDIO } = genPrueba;
  const vistos = {};
  for (const m of BUENAS) for (const c of m.cadenas) {
    const mod = id => (m.instancias.find(x => x.id === id) || {}).modulo;
    if (mod(c.pasos[0]) !== 'orbita_entrada' && c.pasos.length !== 3) continue;
    // la órbita cruzada pasa por la otra órbita y el arco; el arco solo y un retorno directo a la zona baja
    // (blanco, tramo, zb), sin intermedios
    const tipo = mod(c.pasos[0]) !== 'orbita_entrada' ? (c.destino.instancia === 'zb' ? 'retorno' : null)
      : c.destino.libre === 'arco' ? 'arco' : c.destino.instancia === 'zb' ? 'cruzada' : null;
    if (!tipo) continue;
    vistos[tipo] = (vistos[tipo] || 0) + 1;
    const esperado = T_TIRO + (tipo === 'cruzada' ? 2 * T_INTERMEDIO : 0);
    assert.equal(genPrueba.plazo(c, m), esperado, `${m.codigo}: ${c.pasos.join(' > ')}`);
    // la misma guía seguida de unas calles superiores bajo el arco: el arco y las calles
    if (tipo === 'cruzada') assert.equal(genPrueba.plazo({ pasos: [...c.pasos.slice(0, 2), 'calles_superiores_1'], destino: { libre: 'calles_superiores_1' } }, m), T_TIRO + 2 * T_INTERMEDIO);
  }
  for (const tipo of ['cruzada', 'arco', 'retorno']) assert.ok(vistos[tipo] >= 1, `ninguna cadena «${tipo}» (${JSON.stringify(vistos)})`);
});

// El generador solo propone las caídas, los retornos de rampa y las órbitas cruzadas que la física cumple
// (tarea 13): medido en la tarea 12, 20 de 53 caídas sacaban la bola de la mesa y 27 de 58 órbitas cruzadas
// no llegaban a los flippers. Los comprueba en la mesa tal como va, sin el relleno (bumpers, diana, ojo y
// las calles del relleno), así que aquí se prueban igual.
test('las caídas, los retornos y las órbitas cruzadas de las candidatas los cumple la física', () => {
  const { genPrueba, norma } = globalThis.PB, relleno = /^(bumper|diana|ojo_foso)_/;
  const vistas = { caida: 0, retorno: 0, cruzada: 0 }, malas = [];
  // sin adornos, como sin relleno: pueden estorbar a un tiro, y entonces generar() los quita
  for (const m of BUENAS.map(x => globalThis.PB.genAdornos.quitar(x))) {
    const enCadena = id => m.cadenas.some(c => c.pasos.includes(id));
    const sinRelleno = Object.assign({}, m, { instancias: m.instancias.filter(i => !relleno.test(i.id) && (i.modulo !== 'calles_superiores' || enCadena(i.id))) });
    for (const c of m.cadenas) {
      const mod = id => (m.instancias.find(x => x.id === id) || {}).modulo;
      const orbitas = c.pasos.filter(id => mod(id) === 'orbita_entrada').length;
      const tipo = c.destino.caida ? 'caida' : c.destino.instancia !== 'zb' ? null : orbitas === 2 ? 'cruzada' : orbitas === 0 ? 'retorno' : null;
      if (!tipo) continue;
      vistas[tipo]++;
      const d = c.rama && m.instancias.find(i => c.pasos.includes(i.id) && i.modulo === 'desvio_rampa');
      const paleta = d && norma.colocar(B[d.modulo].ficha, B[d.modulo].info, d, d.id).desvios[0].id;
      const r = genPrueba.probarTiro(Object.assign({}, sinRelleno, { cadenas: [c] }), c.tiro, B, d ? { [paleta]: c.rama } : null);
      if (!r.ok) malas.push(`${m.codigo}: ${c.pasos.join(' > ')}`);
    }
  }
  console.log(`  60 candidatas: ${JSON.stringify(vistas)}, no las cumple ${malas.length}`);
  assert.ok(vistas.caida >= 3 && vistas.retorno >= 3 && vistas.cruzada >= 1, JSON.stringify(vistas));
  assert.deepEqual(malas, []);
});

// La bola de una órbita cruzada llega del arco y baja por la otra órbita pegada a la pared del marco, a unos
// 1.4 m/s (medido en la tarea 13). Tiene que seguir la bajada hasta su final, sin chocar con la punta de su muro.
test('la bola que baja pegada a la pared por una órbita sigue su bajada', () => {
  let n = 0;
  const malas = [];
  for (const m of BUENAS) for (const o of m.instancias.filter(x => x.modulo === 'orbita_entrada')) {
    n++;
    const baja = m.tramos.find(x => x.desde.instancia === o.id && x.hasta.instancia === 'zb');
    const e = ensamblar.mundo(m, B), w = e.mundo, med = e.marco.medidas, R = fisica.R_BOLA;
    for (const v of [0.8, 1.4, 2]) {
      w.quitarBola();
      w.ponerBola([o.espejo ? med.caraLanzador - R : med.paredIzq + R, o.pos[1] + 0.03, R], [0, -v, 0]);
      let fin = false;
      for (let k = 0; k < 150 && !fin; k++) for (const ev of w.avanzar(0.01)) fin = fin || (ev.tipo === 'paso' && ev.instancia === baja.id && ev.nodo === 'fin');
      if (!fin) malas.push(`${m.codigo} ${o.id} a ${v} m/s (${w.bola.p.map(x => x.toFixed(3))})`);
    }
  }
  assert.ok(n >= 4, `solo ${n} órbitas`);
  assert.deepEqual(malas, []);
});

// Un lanzamiento que acaba con la bola quieta sobre la pala de un flipper superior está al alcance del
// jugador: vale como uno que vuelve a la zona baja (la misma regla que el atasco del juego, juego.js).
test('un lanzamiento que deja la bola en el flipper superior no cuenta como fallo', () => {
  const m = generador.minima(1, 1, B);
  m.instancias = m.instancias.filter(i => i.modulo === 'zona_baja');
  // en (0.06, 0.45) los 20 lanzamientos valen y 3 acaban en su pala (en 0.55, la posición para 30, el 4.º da vueltas)
  m.instancias.push({ id: 'flipper_superior_1', modulo: 'flipper_superior', pos: [0.06, 0.45], giro: 0, espejo: false });
  const p = generador.probar(m, B);
  assert.ok(p.ok, `${p.motivo} (${p.lanzamientos.ok}/${p.lanzamientos.total})`);
  assert.ok(p.lanzamientos.enFlipper >= 1, 'ningún lanzamiento acaba en el flipper superior: la prueba no cubre el caso');
});

test('la mesa mínima pasa', () => {
  for (const f of [1, 1.5]) {
    const m = generador.minima(f, f, B);
    assert.equal(m.minima, true);
    assert.equal(m.tiros.length, 0);
    assert.equal(m.instancias.filter(i => i.modulo === 'bumper').length, 3);
    const p = generador.probar(m, B);
    assert.ok(p.ok, `×${f}: ${p.motivo} (${p.lanzamientos.ok}/${p.lanzamientos.total})`);
  }
});

test('sin módulos de tiro cae en la mínima', async () => {
  // los blancos de tiro son los módulos con un puerto con cono_tiro (ruling de la tarea 12)
  const sin = Object.fromEntries(Object.entries(B).filter(([, m]) => !m.ficha.puertos.some(q => q.cono_tiro)));
  const m = await generador.generar({ fx: 1, fy: 1, semilla: 3, biblioteca: sin });
  assert.equal(m.minima, true);
  assert.equal(m.codigo, 'INF-1.00x1.00-3');
});

test('generar normaliza', async () => {
  const m = await generador.generar({ fx: 1.53, fy: 1, semilla: 5, biblioteca: B });
  assert.equal(m.fx, 1.5);
  assert.equal(m.fy, 1);
  assert.equal(m.semilla, 5);
  assert.equal(m.codigo, 'INF-1.50x1.00-5');
  assert.ok(generador.probar(m, B).ok);
});

test('generar avisa del progreso', async () => {
  const pasos = [];
  await generador.generar({ fx: 1, fy: 1, semilla: 11, biblioteca: B, alProgreso: (f, txt) => pasos.push([f, txt]) });
  assert.ok(pasos.length >= 2);
  assert.ok(pasos.every(([f, t]) => f >= 0 && f <= 1 && typeof t === 'string'));
  assert.equal(pasos[pasos.length - 1][0], 1);
});

// Puntos aleatorios de la zona libre fuera de las huellas y lejos de los tramos a ras de suelo.
function puntosLibres(mesa, n, r) {
  const M = marco.construir(mesa.fx, mesa.fy, { orbitas: mesa.orbitas });
  const zona = M.zonaLibre, R = fisica.R_BOLA;
  const xs = zona.map(p => p[0]), ys = zona.map(p => p[1]);
  const huellas = colocados(mesa).filter(c => c.id !== 'zb').map(c => c.huella);
  const bajos = mesa.tramos.flatMap(t => t.puntos.filter(p => p[2] < 0.05));
  const out = [];
  while (out.length < n) {
    const p = [r.entre(Math.min(...xs), Math.max(...xs)), r.entre(Math.min(...ys), Math.max(...ys))];
    if (!dentro([p], zona, -R)) continue;
    if (huellas.some(h => geom.distSegmentoPoligono(p, p, h) < R + 0.002)) continue;
    if (bajos.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.035)) continue;
    out.push(p);
  }
  return out;
}

test('sin escapes (foco 2)', async () => {
  for (const [fx, fy, s] of [[1, 1, 3], [1.25, 1.5, 4], [1.5, 1.25, 5]]) {
    const mesa = await generador.generar({ fx, fy, semilla: s, biblioteca: B });
    const e = ensamblar.mundo(mesa, B), w = e.mundo;
    const r = rng.crear(99);
    const malas = [];
    for (const p of puntosLibres(mesa, 200, r)) {
      w.ponerBola([p[0], p[1], fisica.R_BOLA], [0, 0, 0]);
      let fin = false;
      for (let k = 0; k < 800 && !fin; k++) {
        for (const ev of w.avanzar(0.01)) {
          if (ev.tipo === 'perdida') { malas.push(p.map(v => v.toFixed(3)).join(',')); fin = true; }
          if (ev.tipo === 'caida' || ev.tipo === 'captura') fin = true;
        }
      }
    }
    assert.deepEqual(malas, [], `${mesa.codigo}: ${malas.length} escapes`);
  }
});

// ---------------------------------------------------------------- flippers laterales (§7.2, §7.3)
// Lote con los laterales siempre intentados (sin el sorteo de P_LATERALES): semillas 1..10 en los 9 tamaños de la
// matriz, solo las candidatas sin fallo.
const TAMANOS = [1, 1.25, 1.5].flatMap(fx => [1, 1.25, 1.5].map(fy => [fx, fy]));
const LOTE_LAT = TAMANOS.flatMap(([fx, fy]) => Array.from({ length: 10 }, (_, i) => generador.candidata(fx, fy, 1 + i, B, { laterales: true }))).filter(m => !m.fallo);
const lateralesDe = m => m.instancias.filter(i => i.modulo === 'flipper_lateral');
const L_LAT = B.flipper_lateral.ficha.activos.find(a => a.tipo === 'flipper').L;

test('los laterales van pegados a su pared y solo donde no hay órbita', () => {
  let dos = 0, n = 0;
  for (const m of LOTE_LAT) {
    const med = marco.construir(m.fx, m.fy).medidas, lats = lateralesDe(m);
    const izq = lats.filter(i => !i.espejo), der = lats.filter(i => i.espejo);
    assert.ok(izq.length <= 1 && der.length <= 1, `${m.codigo}: ${lats.map(i => i.id)}`);
    for (const i of lats) {
      assert.match(i.id, /^flipper_lateral_\d+$/, m.codigo);
      assert.equal(i.giro, 0, `${m.codigo}: ${i.id}`);
      const lado = i.espejo ? 'der' : 'izq', x = i.espejo ? med.caraLanzador : med.paredIzq;
      assert.ok(Math.abs(i.pos[0] - x) <= 1e-5, `${m.codigo}: ${i.id} en x = ${i.pos[0]} y no en su pared (${x})`);
      assert.ok(!m.orbitas[lado], `${m.codigo}: ${i.id} en la pared ${lado}, que tiene órbita`);
    }
    n += lats.length;
    if (izq.length && der.length) dos++;
  }
  console.log(`  ${LOTE_LAT.length} candidatas con laterales intentados: ${n} laterales, ${dos} con los dos`);
  assert.ok(dos >= 1, 'ninguna mesa del lote con los dos laterales');
});

test('cada lateral es fuente de un tiro con cadena', () => {
  let n = 0;
  for (const m of LOTE_LAT) for (const lat of lateralesDe(m)) {
    n++;
    const clave = lat.id + ':lat', txt = `${m.codigo}: ${lat.id}`;
    const k = m.tiros.findIndex(t => t.flipper === clave);
    assert.ok(k >= 0, `${txt} sin tiro propio (${m.tiros.map(t => t.flipper).join(', ')})`);
    const t = m.tiros[k];
    assert.ok(t.d > 0 && t.d < L_LAT, `${txt}: d = ${t.d}`);
    assert.ok(m.cadenas.some(c => c.tiro === k && c.fuente === clave), `${txt}: su tiro sin cadena`);
    // el blanco, por encima de la huella del lateral (con su guía), y nunca una órbita
    const techo = Math.max(...colocados(m).find(c => c.id === lat.id).huella.map(p => p[1]));
    assert.ok(puertoDe(m, t).pos[1] > techo, `${txt}: la boca de ${t.instancia} no está por encima de y = ${techo.toFixed(3)}`);
    const blanco = m.instancias.find(x => x.id === t.instancia);
    assert.ok(!B[blanco.modulo].ficha.puertos.some(q => q.cono_tiro && q.sentido === 'ambos'), `${txt}: apunta a la órbita ${blanco.id}`);
  }
  assert.ok(n >= 1, 'ningún lateral en el lote');
});

test('el tiro de un lateral sale de su pala', () => {
  let mesa = null, p = null;
  for (const m of LOTE_LAT) {
    if (!lateralesDe(m).length) continue;
    p = generador.probar(m, B);
    if (p.ok) { mesa = m; break; }
  }
  assert.ok(mesa, 'ninguna candidata del lote con lateral pasa la prueba');
  const lat = lateralesDe(mesa)[0], k = mesa.tiros.findIndex(t => t.flipper === lat.id + ':lat');
  assert.ok(k >= 0 && p.tiros[k].ok, `${mesa.codigo}: ${lat.id} sin tiro propio que valga`);
  // con la pala quieta (arriba = reposo) la bola no sale: el tiro es de la pala
  const quieta = ciega('flipper_lateral', f => { for (const a of f.activos) a.arriba = a.reposo; });
  assert.equal(globalThis.PB.genPrueba.probarTiro(mesa, k, quieta).ok, false, `${mesa.codigo}: el tiro de ${lat.id} vale sin pala`);
});

test('disparo pulsa todos los flippers de su mando', () => {
  const mesa = LOTE_LAT.find(m => lateralesDe(m).some(i => !i.espejo) && m.tiros.some(t => t.flipper === 'izq'));
  assert.ok(mesa, 'ninguna candidata del lote con lateral izquierdo y un tiro del flipper izquierdo');
  const k = mesa.tiros.findIndex(t => t.flipper === 'izq');
  // se espía pulsar() de los flippers del ensamblado que monta probarTiro
  const original = ensamblar.mundo, llamadas = {};
  let e = null;
  ensamblar.mundo = (...args) => {
    e = original(...args);
    for (const f of Object.values(e.flippers)) {
      const pulsar = f.pulsar;
      llamadas[f.clave] = [];
      f.pulsar = on => { llamadas[f.clave].push(on); pulsar(on); };
    }
    return e;
  };
  try { globalThis.PB.genPrueba.probarTiro(mesa, k, B); } finally { ensamblar.mundo = original; }
  const izq = e.porMando.izq.map(f => f.clave);
  assert.ok(izq.includes('izq') && izq.some(c => /^flipper_lateral_\d+:lat$/.test(c)), `${mesa.codigo}: mando izquierdo ${izq}`);
  for (const c of izq) {
    const ll = llamadas[c], i = ll.indexOf(true);
    assert.ok(i >= 0, `${mesa.codigo}: ${c} no se pulsa (${ll})`);
    assert.ok(ll.slice(i).includes(false), `${mesa.codigo}: ${c} no se suelta (${ll})`);
  }
  for (const f of e.porMando.der) assert.ok(!llamadas[f.clave].includes(true), `${mesa.codigo}: ${f.clave} se pulsa con el mando izquierdo`);
});

test('ningún pasillo de tiro cruza un lateral', () => {
  // el pasillo de cada tiro, rehecho como en el generador: la traza del rayo d de su flipper (la de un flipper de
  // módulo, desde la bola apoyada en su pala), desde la franja baja hasta la boca del blanco, en cápsulas del radio
  // de la bola (aquí, con todos los puntos de la traza)
  const R = fisica.R_BOLA;
  let n = 0;
  for (const m of LOTE_LAT) {
    const cs = colocados(m), lats = cs.filter(c => c.modulo === 'flipper_lateral');
    if (!lats.length) continue;
    const yBaja = marco.construir(m.fx, m.fy).franjas.baja[1];
    for (const t of m.tiros) {
      let traza, inicio = [];
      if (t.flipper === 'izq' || t.flipper === 'der') traza = generador.abanico(B, t.flipper).find(k => k.d === t.d).traza;
      else {
        const [id, act] = t.flipper.split(':'), ins = m.instancias.find(x => x.id === id);
        const k = generador.abanicoLocal(B, ins.modulo, ins.giro, ins.espejo).find(q => q.flipper === act && q.d === t.d);
        traza = k.traza.map(q => [q[0] + ins.pos[0], q[1] + ins.pos[1], q[2], q[3]]);
        inicio = [generador.bolaEnPala(cs.find(c => c.id === id).flippers.find(f => f.id === act), t.d).slice(0, 2)];
      }
      const pb = puertoDe(m, t).pos;
      const pts = inicio.concat(traza.filter(q => q[1] >= yBaja && q[1] < pb[1]).map(q => [q[0], q[1]]), [[pb[0], pb[1]]]);
      for (const c of lats) {
        if (t.flipper.startsWith(c.id + ':')) continue;
        n++;
        for (let i = 0; i + 1 < pts.length; i++) assert.ok(!geom.capsulaCortaPoligono(pts[i], pts[i + 1], R, c.huella), `${m.codigo}: el tiro de ${t.flipper} a ${t.instancia} cruza ${c.id}`);
      }
    }
  }
  assert.ok(n >= 1, 'ningún tiro junto a un lateral en el lote');
});

// La traza del abanico empieza a los 0.08 s del golpe (simularTiro): desde un lateral, la pala está abierta a la mesa y
// en ese tiempo la bola ya recorre 16–24 cm. El pasillo de su tiro tiene que empezar en la pala: nada (salvo el propio
// lateral) en el tramo de la bola apoyada en la pala al primer punto de la traza (medido en la tarea 2: sin él, 12 de
// 43 tiros de flippers de módulo del lote lo tenían tapado por un blanco, el ojo o la diana). La boca de un blanco
// compartido (tarea 6b) puede estar antes: el tramo acaba en ella, y su blanco no cuenta.
test('el pasillo del tiro de un lateral empieza en su pala', () => {
  const R = fisica.R_BOLA;
  let n = 0;
  for (const m of LOTE_LAT) {
    const cs = colocados(m);
    for (const t of m.tiros.filter(x => /^flipper_lateral_\d+:lat$/.test(x.flipper))) {
      n++;
      const [id, act] = t.flipper.split(':'), ins = m.instancias.find(x => x.id === id);
      const p0 = generador.bolaEnPala(cs.find(c => c.id === id).flippers.find(f => f.id === act), t.d);
      const q = generador.abanicoLocal(B, ins.modulo, ins.giro, ins.espejo).find(k => k.flipper === act && k.d === t.d).traza[0];
      const q0 = [q[0] + ins.pos[0], q[1] + ins.pos[1]], boca = puertoDe(m, t).pos, antes = h2(p0, boca) < h2(p0, q0);
      const tapan = cs.filter(c => c.id !== 'zb' && c.id !== id && c.id !== t.instancia && geom.capsulaCortaPoligono([p0[0], p0[1]], antes ? [boca[0], boca[1]] : q0, R, c.huella)).map(c => c.id);
      assert.deepEqual(tapan, [], `${m.codigo}: el tiro de ${t.flipper} a ${t.instancia} sale tapado`);
    }
  }
  assert.ok(n >= 1, 'ningún tiro de lateral en el lote');
});

// Rampas que acaban en un lateral (flippers laterales §7.4): la llegada elevada de un lateral ya colocado es un destino
// final más de una salida de rampa. Nunca el lateral del que sale el tiro, y a cada lateral llega como mucho una cadena.
const aLateral = m => m.cadenas.filter(c => lateralesDe(m).some(i => i.id === c.destino.instancia));
test('hay rampas que acaban en un lateral', () => {
  assert.equal(globalThis.PB.genCadenas.PESO.lateral, 3);
  let n = 0;
  for (const m of LOTE_LAT) {
    const llegan = aLateral(m);
    for (const c of llegan) {
      n++;
      const lat = c.destino.instancia, txt = `${m.codigo}: la cadena del tiro ${c.tiro} a ${lat}`;
      assert.equal(c.destino.puerto, 'llegada_alta', txt);
      assert.notEqual(c.fuente, lat + ':lat', `${txt} sale de su pala`);
      // acaba en el tramo que llega a esa llegada y en el lateral
      assert.equal(c.pasos[c.pasos.length - 1], lat, txt);
      const tr = m.tramos.find(t => t.id === c.pasos[c.pasos.length - 2]);
      assert.ok(tr, `${txt}: sin tramo`);
      assert.deepEqual(tr.hasta, { instancia: lat, puerto: 'llegada_alta' }, txt);
    }
    for (const lat of lateralesDe(m)) {
      const a = llegan.filter(c => c.destino.instancia === lat.id);
      assert.ok(a.length <= 1, `${m.codigo}: ${a.length} cadenas acaban en ${lat.id}`);
    }
  }
  console.log(`  ${n} cadenas del lote acaban en un lateral`);
  assert.ok(n >= 1, 'ninguna cadena del lote acaba en un lateral');
});

test('la prueba ve la bola llegar al lateral', () => {
  // la bola que entra por la guía pasa por la pala y sigue: llega si pasa por zona_lat y queda al alcance de la pala
  // en algún momento ('pasa'); en el flipper superior se tiene que quedar ('quieta')
  assert.deepEqual(globalThis.PB.genPrueba.NODOS_LLEGADA, { zona_sup: 'quieta', zona_lat: 'pasa' });
  // la primera mesa con una cadena a un lateral que pasa la prueba: del lote y, si no hay, de las semillas 11..30 (con la
  // goma de 2026-12-21, ninguna del lote pasa y la primera es 1.25×1.25-22)
  function* conLateral() {
    yield* LOTE_LAT;
    for (let s = 11; s <= 30; s++) for (const [fx, fy] of TAMANOS) yield generador.candidata(fx, fy, s, B, { laterales: true });
  }
  let mesa = null;
  for (const m of conLateral()) {
    if (m.fallo || !aLateral(m).length) continue;
    if (generador.probar(m, B).ok) { mesa = m; break; }
  }
  assert.ok(mesa, 'ninguna candidata con una cadena a un lateral pasa la prueba');
  // sin zona_lat la prueba no ve la bola llegar al lateral: el primer tiro que la lleva allí ya no vale
  const sinZona = ciega('flipper_lateral', f => { for (const c of f.colisionadores) if (c.nodo === 'zona_lat') c.nodo = 'otra_zona_lat'; });
  const r = generador.probar(mesa, sinZona);
  assert.equal(r.ok, false, `${mesa.codigo}: vale sin ver la llegada al lateral`);
  const k = Math.min(...aLateral(mesa).map(c => c.tiro));
  assert.equal(r.motivo, 'tiro ' + mesa.tiros[k].instancia, mesa.codigo);
});

// Juego libre (§7.5): en los lanzamientos de la prueba se cuenta, para cada lateral, cuántos pasan al alcance de su
// pala (cada lanzamiento, como mucho una vez por pala). Es una medida para la matriz, no un filtro: que `ok` no cambia
// lo vigila «optimizar la prueba no cambia su resultado».
test('los lanzamientos cuentan los que pasan al alcance de cada lateral', () => {
  const N = globalThis.PB.genPrueba.LANZAMIENTOS;
  let probadas = 0, alguno = 0;
  for (const m of LOTE_LAT) {
    if (!lateralesDe(m).length) continue;
    const p = generador.probar(m, B), al = p.lanzamientos.alAlcance;
    assert.deepEqual(Object.keys(al).sort(), lateralesDe(m).map(i => i.id + ':lat').sort(), m.codigo);
    for (const [c, n] of Object.entries(al)) assert.ok(Number.isInteger(n) && n >= 0 && n <= N, `${m.codigo}: ${c} ${n}`);
    if (!p.ok) continue;
    // los lanzamientos solo cuentan cuando se llega a ellos: con todos hechos, ninguna pala cuenta más que los hechos
    assert.equal(p.lanzamientos.ok, N, m.codigo);
    probadas++;
    if (Object.values(al).some(n => n >= 1)) alguno++;
    if (probadas >= 6) break;
  }
  assert.ok(probadas >= 1, 'ninguna candidata del lote con lateral pasa la prueba');
  assert.ok(alguno >= 1, `en ${probadas} mesas con lateral ningún lanzamiento pasa al alcance de una pala`);
  // sin laterales, la medida está vacía
  const sin = LOTE_LAT.find(m => !lateralesDe(m).length);
  assert.deepEqual(generador.probar(sin, B).lanzamientos.alAlcance, {}, sin.codigo);
});

// Palanca (b) de la tarea 6: la ficha del lateral lleva las franjas de tiros y alta. Se prueba primero la de tiros y,
// solo si allí ninguna altura da tiro, el resto (en las mesas largas el lateral sube a la franja alta). El generador lee
// las franjas de la ficha: con solo la de tiros, ningún lateral pasa de ella. Con un blanco compartido la altura sale del
// cruce, en cualquiera de las dos franjas (tarea 6b): el orden solo se pide a los de blanco nuevo.
test('si en la franja de tiros no cabe, el lateral prueba la franja alta', () => {
  assert.deepEqual(B.flipper_lateral.ficha.franjas, ['tiros', 'alta']);
  let altos = 0;
  for (const m of LOTE_LAT) {
    const M = marco.construir(m.fx, m.fy), cs = colocados(m);
    const techo = Math.max(...B.flipper_lateral.ficha.franjas.map(k => M.franjas[k][1]));
    let registro = null;
    for (const lat of lateralesDe(m)) {
      const ys = cs.find(c => c.id === lat.id).huella.map(p => p[1]), txt = `${m.codigo}: ${lat.id}`;
      assert.ok(Math.min(...ys) >= M.franjas.tiros[0] - 1e-6 && Math.max(...ys) <= techo + 1e-6, `${txt} fuera de sus franjas`);
      if (lat.espejo) assert.ok(Math.max(...ys) <= M.medidas.ytopLanzador + 1e-6, `${txt} por encima del muro del lanzador`);
      const { instancia } = m.tiros.find(t => t.flipper === lat.id + ':lat');
      if (Math.max(...ys) <= M.franjas.tiros[1] + 1e-6 || m.tiros.filter(t => t.instancia === instancia).length > 1) continue;
      // por encima de la franja de tiros: solo después de que en ella no hubiera ninguna altura con tiro en esa pared
      altos++;
      if (!registro) { registro = []; generador.candidata(m.fx, m.fy, m.semilla, B, { laterales: true, registro }); }
      assert.ok(registro.includes(`flipper lateral ${lat.espejo ? 'der' : 'izq'}: sin tiro en la franja de tiros, prueba la alta`), txt);
    }
  }
  console.log(`  ${altos} laterales con blanco nuevo del lote en la franja alta`);
  assert.ok(altos >= 1, 'ningún lateral del lote en la franja alta');
  // con la ficha solo en la franja de tiros, ningún lateral pasa de ella
  const soloTiros = ciega('flipper_lateral', f => { f.franjas = ['tiros']; });
  for (const [fx, fy] of TAMANOS.filter(([, fy]) => fy > 1)) for (let s = 1; s <= 5; s++) {
    const m = generador.candidata(fx, fy, s, soloTiros, { laterales: true });
    if (m.fallo) continue;
    const yt = marco.construir(fx, fy).franjas.tiros[1];
    for (const lat of lateralesDe(m)) {
      const c = norma.colocar(soloTiros.flipper_lateral.ficha, soloTiros.flipper_lateral.info, lat, lat.id);
      assert.ok(Math.max(...c.huella.map(p => p[1])) <= yt + 1e-6, `${m.codigo}: ${lat.id} en la franja alta con la ficha solo en la de tiros`);
    }
  }
});

test('sin laterales la ronda sigue como antes', async () => {
  for (const [fx, fy] of TAMANOS) for (let s = 1; s <= 3; s++) {
    const m = generador.candidata(fx, fy, s, B, { laterales: false });
    if (!m.fallo) assert.equal(lateralesDe(m).length, 0, m.codigo);
  }
  // 1.25×1.50: casi siempre con órbitas, a menudo en las dos paredes
  for (const s of [1, 2]) {
    const m = await generador.generar({ fx: 1.25, fy: 1.5, semilla: s, biblioteca: B });
    assert.equal(m.minima, false, `${m.codigo}: mínima`);
    for (const i of lateralesDe(m)) assert.ok(!m.orbitas[i.espejo ? 'der' : 'izq'], `${m.codigo}: ${i.id} junto a una órbita`);
  }
  assert.equal(lateralesDe(generador.minima(1, 1, B)).length, 0);
});

test('la generación con laterales es determinista', async () => {
  const a = await generador.generar({ fx: 1.25, fy: 1.25, semilla: 7, biblioteca: B });
  const b = await generador.generar({ fx: 1.25, fy: 1.25, semilla: 7, biblioteca: B });
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  // esa mesa tiene órbita en las dos paredes: además, una candidata del lote con los dos laterales
  const m = LOTE_LAT.find(x => lateralesDe(x).length === 2);
  assert.ok(m, 'ninguna candidata del lote con los dos laterales');
  assert.equal(JSON.stringify(generador.candidata(m.fx, m.fy, m.semilla, B, { laterales: true })), JSON.stringify(m));
});

test('la nota de la franja alta solo sale si en la de tiros había alturas que probar', () => {
  // un margen tan grande que en la franja de tiros de 1.00×1.50 no queda ninguna altura, y en la alta sí
  const [t0, t1] = marco.construir(1, 1.5).franjas.tiros, ys = B.flipper_lateral.ficha.huella.poligono.map(p => p[1]);
  const ancha = ciega('flipper_lateral', f => { f.huella.margen = t1 - t0 - (Math.max(...ys) - Math.min(...ys)) + 0.01; });
  let n = 0;
  for (let s = 1; s <= 6; s++) {
    const registro = [];
    generador.candidata(1, 1.5, s, ancha, { laterales: true, registro });
    n += registro.filter(x => /^huella flipper_lateral/.test(x)).length;
    assert.deepEqual(registro.filter(x => /sin tiro en la franja de tiros/.test(x)), [], `semilla ${s}`);
  }
  assert.ok(n >= 1, 'ningún lateral probado en la franja alta');
});

// ---------------------------------------------------------------- blancos compartidos (tarea 6b)
// El tiro de un lateral puede ir al blanco de un tiro de abajo: antes de buscar un blanco nuevo, el generador mueve un
// agujero o un portal ya sorteado al cruce de un rayo de abajo con uno del lateral. Que se comparte se deduce de que
// dos tiros tienen la misma `instancia`.
// Los tiros compartidos de m: k, el del lateral; j, el primero a ese blanco.
const compartidosDe = m => m.tiros.map((t, k) => ({ k, j: m.tiros.findIndex(q => q.instancia === t.instancia) })).filter(x => x.j < x.k);
const CON_COMPARTIDO = LOTE_LAT.filter(m => compartidosDe(m).length);
const esCaptura = id => B[id].ficha.puertos.some(q => q.cono_tiro && q.tipo === 'captura');
// El rayo del tiro t en la mesa, entero: desde los 0.01 s del golpe (previa y traza).
function rayoDe(m, t) {
  if (t.flipper === 'izq' || t.flipper === 'der') { const k = generador.abanico(B, t.flipper).find(q => q.d === t.d); return k.previa.concat(k.traza); }
  const [id, act] = t.flipper.split(':'), ins = m.instancias.find(x => x.id === id);
  const k = generador.abanicoLocal(B, ins.modulo, ins.giro, ins.espejo).find(q => q.flipper === act && q.d === t.d);
  return k.previa.concat(k.traza).map(q => [q[0] + ins.pos[0], q[1] + ins.pos[1], q[2], q[3]]);
}
// Por dónde pasa el rayo más cerca de p: { dist, ang (grados), vel }.
function masCerca(rayo, p) {
  let mejor = null;
  for (let i = 0; i + 1 < rayo.length; i++) {
    const a = rayo[i], b = rayo[i + 1], l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
    const u = Math.min(1, Math.max(0, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l2));
    const q = a.map((v, j) => v + (b[j] - v) * u), dist = h2(q, p);
    if (!mejor || dist < mejor.dist) mejor = { dist, ang: Math.atan2(q[3], q[2]) * 180 / Math.PI, vel: Math.hypot(q[2], q[3]) };
  }
  return mejor;
}
// candidata(...) con laterales (o sin ellos) y el estado de su primera ronda al empezar las cadenas: copias de las
// listas de `est`. fisica: si se da, lo que dice hasta ese momento la prueba de cualquier tiro; `pruebas`, cuántas hubo.
function alEmpezarCadenas(m, laterales, fisica = null) {
  const { genCadenas, genPrueba } = globalThis.PB, { construir } = genCadenas, { probarTiro } = genPrueba;
  let est = null, pruebas = 0;
  genCadenas.construir = (e, tiros) => {
    if (!est) est = JSON.parse(JSON.stringify({ instancias: e.instancias, colocados: e.colocados.map(c => c.id), huellas: e.colocados.map(c => c.huella), tiros, velTiros: e.velTiros, pasillos: e.pasillos, acoples: e.acoples, cuenta: e.cuenta }));
    genPrueba.probarTiro = probarTiro;
    return construir(e, tiros);
  };
  genPrueba.probarTiro = (...a) => { pruebas++; return fisica === null ? probarTiro(...a) : { ok: fisica }; };
  try { generador.candidata(m.fx, m.fy, m.semilla, B, { laterales }); } finally { Object.assign(genCadenas, { construir }); Object.assign(genPrueba, { probarTiro }); }
  return est && Object.assign(est, { pruebas });
}

test('el abanico guarda el tramo inicial del rayo', () => {
  // previa: [x, y, vx, vy] a los 0.01–0.07 s del golpe; la traza sigue empezando a los 0.08 s
  const flipper = (ins, clave) => ensamblar.mundo({ fx: 1.5, fy: 1.5, orbitas: {}, instancias: [ins], tramos: [] }, B).flippers[clave];
  const zb = { id: 'zb', modulo: 'zona_baja', pos: [0, 0], giro: 0, espejo: false }, lat = espejo => ({ id: 'm', modulo: 'flipper_lateral', pos: [0.3, 0.45], giro: 0, espejo });
  const casos = [['izq', generador.abanico(B, 'izq'), flipper(zb, 'izq'), [0, 0]], ['der', generador.abanico(B, 'der'), flipper(zb, 'der'), [0, 0]],
    ...[false, true].map(e => ['lateral ' + e, generador.abanicoLocal(B, 'flipper_lateral', 0, e), flipper(lat(e), 'm:lat'), [0.3, 0.45]])];
  for (const [nombre, rayos, f, pos] of casos) for (const k of rayos) {
    const txt = `${nombre} d=${k.d}`;
    assert.ok(Array.isArray(k.previa), `${txt}: sin previa`);
    assert.equal(k.previa.length, 7, txt);
    for (const q of k.previa) assert.ok(q.length === 4 && q.every(Number.isFinite), `${txt}: ${q}`);
    // sale de la bola apoyada en la pala: a los 0.01 s no puede estar más lejos de lo que da su velocidad
    const p0 = generador.bolaEnPala(f, k.d), v0 = k.previa[0], lejos = h2(v0, [p0[0] - pos[0], p0[1] - pos[1]]);
    assert.ok(lejos <= 0.01 * Math.hypot(v0[2], v0[3]) + 0.003, `${txt}: empieza a ${lejos} de la bola en la pala`);
    // y sigue hasta la traza: el primer punto de la traza está a 0.01 s del último (algún rayo corto de un lateral choca con su
    // módulo antes, así que los de en medio no son siempre vuelo libre)
    if (!k.traza.length) continue;
    const q = k.previa[6];
    assert.ok(Math.abs(h2(q, k.traza[0]) - 0.01 * Math.hypot(q[2], q[3])) < 0.001, `${txt}: salto entre la previa y la traza`);
  }
});

test('un tiro de un lateral puede compartir el blanco de un tiro de abajo', () => {
  let n = 0;
  // además del lote, mesas con un solo tiro de abajo: el segundo lateral solo tendría para mover el blanco que ya comparte el
  // primero, y no puede
  const unTiro = TAMANOS.flatMap(([fx, fy]) => [1, 2, 3, 4].map(s => generador.candidata(fx, fy, s, B, { laterales: true, tiros: 1 }))).filter(m => !m.fallo);
  assert.ok(unTiro.some(m => compartidosDe(m).length && lateralesDe(m).length === 2), 'ninguna mesa de un tiro con los dos laterales y el blanco compartido');
  for (const m of LOTE_LAT.concat(unTiro)) {
    const parejas = m.tiros.map(t => t.flipper + ' ' + t.instancia);
    assert.equal(new Set(parejas).size, parejas.length, `${m.codigo}: un flipper con dos tiros al mismo blanco (${parejas})`);
    for (const { k, j } of compartidosDe(m)) {
      n++;
      const t = m.tiros[k], t0 = m.tiros[j], txt = `${m.codigo}: ${t.flipper} y ${t0.flipper} a ${t.instancia}`;
      assert.deepEqual(Object.keys(t), ['instancia', 'puerto', 'flipper', 'd'], txt);
      assert.equal(t.puerto, t0.puerto, txt);
      assert.match(t.flipper, /^flipper_lateral_\d+:lat$/, txt);
      // el otro tiro es el de un flipper de abajo, el del lado contrario, y no hay más
      const lat = m.instancias.find(i => i.id + ':lat' === t.flipper);
      assert.equal(t0.flipper, lat.espejo ? 'izq' : 'der', txt);
      assert.equal(m.tiros.filter(q => q.instancia === t.instancia).length, 2, txt);
      // un agujero o un portal, sin spinner delante: nunca una órbita ni una rampa
      assert.ok(esCaptura(m.instancias.find(i => i.id === t.instancia).modulo), txt);
      assert.ok(!m.acoples.some(a => [a.desde.instancia, a.hasta.instancia].includes(t.instancia)), `${txt}, con un spinner`);
    }
  }
  console.log(`  ${LOTE_LAT.length} candidatas: ${n} tiros compartidos en ${CON_COMPARTIDO.length}`);
  assert.ok(n >= 1, 'ningún tiro compartido en el lote');
});

test('el blanco compartido está bien puesto y los dos rayos le entran', () => {
  let n = 0;
  // el generador cuenta con que la boca de una captura mira de frente y con un cono simétrico: el espejo no la cambia
  for (const id of Object.keys(B).filter(esCaptura)) { const q = B[id].ficha.puertos.find(p => p.cono_tiro); assert.ok(q.dir[0] === 0 && q.cono_tiro[0] === -q.cono_tiro[1], id); }
  for (const m of CON_COMPARTIDO) {
    const M = marco.construir(m.fx, m.fy, { orbitas: m.orbitas }), cs = colocados(m), [y0, y1] = M.franjas.tiros;
    for (const { k, j } of compartidosDe(m)) {
      n++;
      const t = m.tiros[k], ins = m.instancias.find(i => i.id === t.instancia), c = cs.find(q => q.id === ins.id), txt = `${m.codigo}: ${ins.id}`;
      const { giro } = B[ins.modulo].ficha;
      assert.ok(Number.isInteger(ins.giro) && ins.giro >= giro[0] && ins.giro <= giro[1], `${txt}: giro ${ins.giro}`);
      assert.ok(dentro(c.huella, M.zonaLibre), `${txt} fuera de la zona libre`);
      for (const o of cs) if (o !== c && o.nivel === c.nivel) assert.ok(geom.distanciaPoligonos(c.huella, o.huella) >= Math.max(c.margen, o.margen) - 1e-6, `${txt} pisa ${o.id}`);
      const pu = puertoDe(m, t);
      assert.ok(pu.pos[1] >= y0 && pu.pos[1] <= y1, `${txt}: la boca, en y = ${pu.pos[1]}, fuera de la franja de tiros`);
      for (const q of [m.tiros[j], t]) {
        const h = masCerca(rayoDe(m, q), pu.pos);
        assert.ok(h.dist <= pu.ancho / 2, `${txt}: el rayo de ${q.flipper} pasa a ${h.dist.toFixed(3)}`);
        assert.ok(h.ang >= pu.cono[0] && h.ang <= pu.cono[1], `${txt}: el rayo de ${q.flipper} llega a ${h.ang.toFixed(1)}° (cono ${pu.cono})`);
        assert.ok(h.vel >= (pu.vel_tiro || 0), `${txt}: ${q.flipper} lento`);
      }
    }
  }
  assert.ok(n >= 1, 'ningún tiro compartido en el lote');
});

test('los dos rayos de un blanco compartido llegan con la velocidad que pide su boca', () => {
  // hoy ninguna captura pide velocidad: aquí, 2 m/s en todas
  const V = 2, B2 = Object.fromEntries(Object.entries(B).map(([id, b]) => [id, esCaptura(id) ? ciega(id, f => { f.puertos.find(q => q.cono_tiro).vel_tiro = V; })[id] : b]));
  let n = 0;
  for (const [fx, fy] of TAMANOS) for (let s = 1; s <= 4; s++) {
    const m = generador.candidata(fx, fy, s, B2, { laterales: true });
    if (m.fallo) continue;
    for (const { k, j } of compartidosDe(m)) for (const t of [m.tiros[j], m.tiros[k]]) {
      n++;
      const { vel } = masCerca(rayoDe(m, t), puertoDe(m, t).pos);
      assert.ok(vel >= V - 0.01, `${m.codigo}: ${t.flipper} a ${t.instancia} a ${vel.toFixed(2)} m/s`);
    }
  }
  assert.ok(n >= 1, 'ningún tiro compartido');
});

test('la cadena de un tiro compartido es la del primer tiro a su blanco', () => {
  const camino = c => ({ pasos: c.pasos, destino: c.destino, rama: c.rama });
  let n = 0;
  for (const m of CON_COMPARTIDO) for (const { k, j } of compartidosDe(m)) {
    n++;
    const suyas = m.cadenas.filter(c => c.tiro === k), txt = `${m.codigo}: tiro ${k}`;
    assert.ok(suyas.length >= 1, `${txt} sin cadena`);
    assert.deepEqual(suyas.map(camino), m.cadenas.filter(c => c.tiro === j).map(camino), txt);
    for (const c of suyas) assert.equal(c.fuente, m.tiros[k].flipper, txt);
  }
  assert.ok(n >= 1, 'ningún tiro compartido en el lote');
  // ninguna cadena de un blanco acaba en un lateral que le tira (§7.4, ampliada)
  for (const m of LOTE_LAT) for (const c of m.cadenas) {
    const tiran = m.tiros.filter(t => t.instancia === c.pasos[0]).map(t => t.flipper.split(':')[0]);
    assert.ok(!tiran.includes(c.destino.instancia), `${m.codigo}: la cadena de ${c.pasos[0]} acaba en ${c.destino.instancia}, que le tira`);
  }
});

// Hoy solo se comparten capturas, cuya cadena sale igual sin copiarla: el constructor se prueba con una rampa y con las dos
// ramas de un desvío, añadiendo un segundo tiro al mismo blanco justo antes de hacer las cadenas.
test('el constructor copia las cadenas de un tiro repetido y no hace otras', () => {
  const { genCadenas } = globalThis.PB, { construir } = genCadenas, otro = 'flipper_lateral_9:lat';
  const deRampa = (m, rama) => m.cadenas.find(c => !!c.rama === rama && /^rampa_entrada_/.test(c.pasos[0]) && /^(izq|der)$/.test(c.fuente));
  // una mesa que sale en la primera ronda: la primera vez que se hacen las cadenas, los tiros ya son los suyos
  const primera = m => { const { tiros } = alEmpezarCadenas(m, undefined); return JSON.stringify(m.tiros.slice(0, tiros.length)) === JSON.stringify(tiros); };
  const hallar = pred => { for (const x of candidatasConDesvio()) if (pred(x)) return x; return undefined; };
  for (const [rama, n] of [[false, 1], [true, 2]]) {
    // con desvío, también en las semillas de más (v7: el desvío casi no sale en las 60)
    const pred = x => deRampa(x, rama) && primera(x);
    const m = BUENAS.find(pred) || (rama ? hallar(pred) : undefined), txt = `${m && m.codigo}: ${rama ? 'desvío' : 'rampa'}`;
    assert.ok(m, `ninguna candidata con una rampa ${rama ? 'con' : 'sin'} desvío`);
    const j = deRampa(m, rama).tiro, { instancia } = m.tiros[j];
    let hechas = null, k = -1, salen = -1;
    genCadenas.construir = (e, tiros) => {
      if (hechas) return construir(e, tiros);
      k = tiros.push(Object.assign({}, tiros[j], { flipper: otro })) - 1;
      e.velTiros.push(e.velTiros[j]);
      hechas = construir(e, tiros);
      salen = e.tramos.filter(t => t.desde.instancia === instancia).length;
      return hechas;
    };
    try { generador.candidata(m.fx, m.fy, m.semilla, B); } finally { Object.assign(genCadenas, { construir }); }
    assert.equal(hechas.fallo, undefined, txt);
    const suyas = hechas.cadenas.filter(c => c.tiro === k);
    assert.equal(suyas.length, n, txt);
    assert.deepEqual(suyas, hechas.cadenas.filter(c => c.tiro === j).map(c => Object.assign({}, c, { tiro: k, fuente: otro })), txt);
    assert.equal(salen, 1, `${txt}: ${salen} tramos salen de ${instancia}`);
  }
});

test('la física cumple los tiros compartidos, desde la pala del lateral', () => {
  const { genPrueba } = globalThis.PB, quieta = ciega('flipper_lateral', f => { for (const a of f.activos) a.arriba = a.reposo; });
  let n = 0, sinPala = 0;
  for (const m of CON_COMPARTIDO) for (const { k, j } of compartidosDe(m)) {
    n++;
    for (const q of [j, k]) assert.ok(genPrueba.probarTiro(m, q, B).ok, `${m.codigo}: el tiro de ${m.tiros[q].flipper} a ${m.tiros[q].instancia}`);
    if (genPrueba.probarTiro(m, k, quieta).ok) sinPala++;
  }
  assert.ok(n >= 1, 'ningún tiro compartido en el lote');
  // con la pala quieta, alguna bola rueda hasta un tirachinas y de rebote llega al blanco: medido en 170 candidatas, 1 de 127
  assert.ok(sinPala <= 0.1 * n, `${sinPala} de ${n} tiros compartidos valen sin pala`);
  // y hay mesas enteras con tiros compartidos que pasan la prueba; si alguna no pasa, no es por ellos
  const pruebas = CON_COMPARTIDO.slice(0, 8).map(m => [m, generador.probar(m, B)]);
  for (const [m, p] of pruebas) for (const { k } of compartidosDe(m)) assert.ok(p.ok ? p.tiros[k].ok : p.motivo !== 'tiro ' + m.tiros[k].instancia, `${m.codigo}: ${p.motivo}`);
  assert.ok(pruebas.filter(([, p]) => p.ok).length >= 1, 'ninguna de las 8 primeras pasa la prueba');
});

test('poner un lateral no deja restos de los sitios descartados', () => {
  let compartidos = 0;
  for (const m of LOTE_LAT.filter(x => lateralesDe(x).length)) {
    const e = alEmpezarCadenas(m, true), ids = e.instancias.map(i => i.id), txt = m.codigo;
    assert.deepEqual(e.colocados, ids, txt);
    assert.equal(new Set(ids).size, ids.length, txt);
    // las cuentas son las de las piezas puestas
    for (const mod of Object.keys(B)) if (mod !== 'zona_baja') assert.equal(e.cuenta[mod] || 0, e.instancias.filter(i => i.modulo === mod).length, `${txt}: cuenta de ${mod}`);
    // cada lateral, con un tiro; cada acople, entre piezas puestas
    const lats = e.instancias.filter(i => i.modulo === 'flipper_lateral').map(i => i.id + ':lat');
    assert.deepEqual(e.tiros.filter(t => t.flipper.includes(':')).map(t => t.flipper), lats, txt);
    for (const a of e.acoples) assert.ok(ids.includes(a.desde.instancia) && ids.includes(a.hasta.instancia), `${txt}: ${a.id}`);
    // la velocidad de cada tiro es la de su rayo en la boca
    assert.equal(e.velTiros.length, e.tiros.length, txt);
    e.tiros.forEach((t, k) => {
      if (!esCaptura(e.instancias.find(i => i.id === t.instancia).modulo)) return;
      const v = masCerca(rayoDe(e, t), puertoDe(e, t).pos).vel;
      assert.ok(Math.abs(v - e.velTiros[k]) < 0.01, `${txt}: ${t.flipper} a ${t.instancia}, ${e.velTiros[k]} y no ${v}`);
    });
    // los pasillos son los de los tiros y ninguno más: una tira de cápsulas por tiro, que acaba en la boca de su blanco
    const tiras = [];
    for (const p of e.pasillos) { const u = tiras[tiras.length - 1]; if (u && u.instancia === p.instancia && h2(u.fin, p.a) < 1e-9) u.fin = p.b; else tiras.push({ instancia: p.instancia, fin: p.b }); }
    assert.deepEqual(tiras.map(q => q.instancia).sort(), e.tiros.map(t => t.instancia).sort(), `${txt}: pasillos`);
    for (const q of tiras) assert.ok(h2(q.fin, puertoDe(e, e.tiros.find(t => t.instancia === q.instancia)).pos) < 1e-6, `${txt}: un pasillo viejo de ${q.instancia}`);
    compartidos += compartidosDe(e).length;
  }
  assert.ok(compartidos >= 1, 'ningún tiro compartido en el lote');
});

test('solo se mueve un agujero o un portal sin spinner, y el resto de la mesa no cambia', () => {
  // con la física diciendo siempre que sí, para ver lo que el generador elige por sí solo
  let movidos = 0;
  for (const m of LOTE_LAT.filter(x => lateralesDe(x).length)) {
    const sin = alEmpezarCadenas(m, false), con = alEmpezarCadenas(m, true, true), suyos = new Set(compartidosDe(con).map(x => con.tiros[x.k].instancia));
    // las piezas y los tiros de abajo van primero, en el mismo orden
    sin.instancias.forEach((i, n) => {
      const ahora = con.instancias[n], txt = `${m.codigo}: ${i.id}`;
      if (!suyos.has(i.id)) { assert.deepEqual(ahora, i, `${txt} cambia`); return; }
      movidos++;
      assert.deepEqual([ahora.id, ahora.modulo], [i.id, i.modulo], txt);
      assert.ok(h2(ahora.pos, i.pos) > 0, `${txt} no se mueve`);
      assert.ok(esCaptura(i.modulo), txt);
      assert.ok(!sin.acoples.some(a => a.hasta.instancia === i.id), `${txt} tenía un spinner delante`);
      assert.equal(sin.tiros.filter(t => t.instancia === i.id).length, 1, txt);
    });
    sin.tiros.forEach((t, n) => {
      if (!suyos.has(t.instancia)) { assert.deepEqual([con.tiros[n], con.velTiros[n]], [t, sin.velTiros[n]], `${m.codigo}: tiro ${n}`); return; }
      assert.deepEqual([con.tiros[n].instancia, con.tiros[n].puerto], [t.instancia, t.puerto], `${m.codigo}: tiro ${n}`);
      assert.match(con.tiros[n].flipper, /^(izq|der)$/, `${m.codigo}: tiro ${n}`);
    });
    const ajenos = e => e.pasillos.filter(p => !suyos.has(p.instancia) && sin.instancias.some(i => i.id === p.instancia));
    assert.deepEqual(ajenos(con), ajenos(sin), `${m.codigo}: pasillos`);
    assert.deepEqual(con.acoples.slice(0, sin.acoples.length), sin.acoples, m.codigo);
  }
  assert.ok(movidos >= 1, 'ningún blanco movido en el lote');
});

test('si el blanco no se puede compartir, todo queda como estaba', () => {
  // con la física diciendo siempre que no, cada intento llega al último paso y se deshace: los laterales llevan blanco nuevo
  let intentos = 0, nuevos = 0;
  for (const m of CON_COMPARTIDO) {
    const sin = alEmpezarCadenas(m, false), con = alEmpezarCadenas(m, true, false), n = sin.instancias.length, t = sin.tiros.length;
    intentos += con.pruebas;
    nuevos += con.tiros.length - t;
    assert.equal(compartidosDe(con).length, 0, m.codigo);
    for (const [k, hasta] of [['instancias', n], ['colocados', n], ['huellas', n], ['tiros', t], ['velTiros', t], ['pasillos', sin.pasillos.length], ['acoples', sin.acoples.length]]) assert.deepEqual(con[k].slice(0, hasta), sin[k], `${m.codigo}: ${k}`);
    for (const mod of Object.keys(B)) if (mod !== 'zona_baja') assert.equal(con.cuenta[mod] || 0, con.instancias.filter(i => i.modulo === mod).length, `${m.codigo}: cuenta de ${mod}`);
  }
  assert.ok(intentos >= 1, 'ningún intento de compartir llega a la prueba');
  assert.ok(nuevos >= 1, 'ningún lateral con blanco nuevo');
});

test('la generación con tiros compartidos es determinista', () => {
  assert.ok(CON_COMPARTIDO.length >= 1, 'ningún tiro compartido en el lote');
  for (const m of CON_COMPARTIDO.slice(0, 5)) assert.equal(JSON.stringify(generador.candidata(m.fx, m.fy, m.semilla, B, { laterales: true })), JSON.stringify(m), m.codigo);
});

test('VERSION es 8', () => {
  assert.equal(generador.VERSION, 8);
  assert.equal(generador.TOPES.flipper_lateral, 2);
});

// ---------------------------------------------------------------- cuántos laterales y qué ceden (tarea 6d)
// Los tamaños que se pueden pedir en jugar.html: de 1 a 1.5 de 0.05 en 0.05.
const PASOS = Array.from({ length: 11 }, (_, i) => Math.round(100 + 5 * i) / 100);

test('la probabilidad de intentar los laterales depende del tamaño, sin huecos', () => {
  const p = generador.P_LATERALES;
  // los nueve tamaños de la matriz
  const tabla = TAMANOS.map(([fx, fy]) => [fx, fy, p(fx, fy)]);
  assert.deepEqual(tabla, [
    [1, 1, 0.95], [1, 1.25, 0.95], [1, 1.5, 0.95],
    [1.25, 1, 0.7], [1.25, 1.25, 0.95], [1.25, 1.5, 0.95],
    [1.5, 1, 0.95], [1.5, 1.25, 1], [1.5, 1.5, 0.95],
  ]);
  // los bordes: 0.7 con fx de 1.2 a 1.4 (sin él) y fy < 1.2; 1 con fx ≥ 1.45 y fy de 1.2 a 1.3 (sin él)
  for (const [fx, fy, v] of [[1.15, 1, 0.95], [1.2, 1, 0.7], [1.2, 1.15, 0.7], [1.2, 1.2, 0.95], [1.35, 1, 0.7], [1.35, 1.15, 0.7], [1.35, 1.2, 0.95], [1.4, 1, 0.95], [1.4, 1.15, 0.95],
    [1.4, 1.2, 0.95], [1.45, 1.2, 1], [1.45, 1.15, 0.95], [1.45, 1.25, 1], [1.45, 1.3, 0.95], [1.5, 1.2, 1], [1.5, 1.3, 0.95]]) assert.equal(p(fx, fy), v, `${fx}×${fy}`);
  // y en cualquier tamaño que se pueda pedir, uno de los tres valores; también si llega con el error de una suma
  for (const fx of PASOS) for (const fy of PASOS) {
    assert.ok([0.7, 0.95, 1].includes(p(fx, fy)), `${fx}×${fy}: ${p(fx, fy)}`);
    for (const e of [-1e-12, 1e-12]) assert.equal(p(fx + e, fy + e), p(fx, fy), `${fx}×${fy} con un error de ${e}`);
  }
});

// Cuántas veces prueba el generador a poner un lateral (colocado en alguna altura, valga o no) en una candidata.
function pruebasDeLateral(fx, fy, semilla, opciones) {
  const { colocar } = norma;
  let n = 0;
  norma.colocar = (ficha, ...resto) => { if (ficha === B.flipper_lateral.ficha) n++; return colocar(ficha, ...resto); };
  try { const m = generador.candidata(fx, fy, semilla, B, opciones); return { m, n }; } finally { norma.colocar = colocar; }
}
const SEMILLAS = Array.from({ length: 20 }, (_, i) => 1 + i);

test('laterales: true y false mandan sobre el sorteo', () => {
  // dos tamaños sin órbitas, así que siempre hay una pared donde probar: P 0.7 y P 1
  // v5: en estos tamaños anchos, con un tiro más, casi todas las candidatas fallan (2026-12-20, semillas 1..40: de 4 a 11
  // válidas según el tamaño y la opción); por eso 40 semillas y no 20, y un mínimo de 4. Con la goma de 2026-12-21, en
  // 1.50×1.25 con laterales: true solo 3 de 40 (5 de 60): 60 semillas
  const semillas = Array.from({ length: 60 }, (_, i) => 1 + i);
  for (const [fx, fy] of [[1.25, 1], [1.5, 1.25]]) {
    const prueban = opciones => semillas.map(s => pruebasDeLateral(fx, fy, s, opciones)).filter(x => !x.m.fallo);
    const txt = `${fx}×${fy}`, si = prueban({ laterales: true }), no = prueban({ laterales: false }), sorteo = prueban({});
    assert.ok(si.length >= 4 && no.length >= 4 && sorteo.length >= 4, `${txt}: casi todas las candidatas fallan`);
    assert.ok(si.every(x => x.n > 0), `${txt}: con laterales: true hay mesas que no los prueban`);
    assert.ok(no.every(x => x.n === 0 && !lateralesDe(x.m).length), `${txt}: con laterales: false hay mesas que los prueban`);
    const n = sorteo.filter(x => x.n > 0).length;
    if (generador.P_LATERALES(fx, fy) === 1) assert.equal(n, sorteo.length, `${txt}: con P 1 se prueban siempre`);
    else assert.ok(n > 0 && n < sorteo.length, `${txt}: el sorteo no decide (${n} de ${sorteo.length})`);
  }
});

test('en las mesas anchas y cortas no cabe ningún lateral, ni pidiéndolo', () => {
  const cabe = generador.CABE.flipper_lateral;
  for (const fx of PASOS) for (const fy of PASOS) assert.equal(cabe(fx, fy), !(fx >= 1.45 && fy === 1), `${fx}×${fy}`);
  for (const [fx, fy] of [[1.45, 1], [1.5, 1]]) for (const opciones of [{ laterales: true }, {}]) for (const s of SEMILLAS) {
    const { m, n } = pruebasDeLateral(fx, fy, s, opciones);
    assert.equal(n, 0, `${fx}×${fy}-${s}: se prueba un lateral`);
    if (!m.fallo) assert.equal(lateralesDe(m).length, 0, `${fx}×${fy}-${s}`);
  }
});

test('un alambre que cruza pesa más donde no cabe la boca, y lo mismo toda la mesa', () => {
  const { genCadenas } = globalThis.PB, { construir } = genCadenas;
  // los pesos con los que se sortean los retornos y los intermedios de las salidas de rampa, por tamaño
  let vistos = null, conBocaPuesta = 0;
  genCadenas.construir = (e, tiros) => {
    const { elegirPeso } = e.r;
    e.r.elegirPeso = (lista, peso) => {
      for (const o of lista) {
        if (o.tipo === 'retorno') { vistos.retorno.add(peso(o)); if (peso(o) > 1 && e.cuenta.boca_monstruo) conBocaPuesta++; }
        if (o.papel === 'intermedio') vistos.intermedio.add(peso(o));
      }
      return elegirPeso(lista, peso);
    };
    try { return construir(e, tiros); } finally { e.r.elegirPeso = elegirPeso; }
  };
  const orden = s => [...s].sort((a, b) => a - b);
  try {
    for (const [fx, fy] of [[1.25, 1], [1.25, 1.25], [1.5, 1.25], [1.45, 1.3], [1.45, 1.35], [1.5, 1.5]]) {
      vistos = { retorno: new Set(), intermedio: new Set() };
      for (let s = 1; s <= 40; s++) generador.candidata(fx, fy, s, B);
      const txt = `${fx}×${fy}`;
      assert.deepEqual(orden(vistos.retorno), [1, generador.CABE.boca_monstruo(fx, fy) ? 5 : 15], `${txt}: retornos`);
      // v6: los caminos del catálogo (rampa recta, curva, en S, horquilla y los tres de alambre) son intermedios de peso
      // 6 × 0.25 en todos los tamaños; el desvío, 6 donde cabe
      assert.deepEqual(orden(vistos.intermedio), generador.CABE.desvio_rampa(fx, fy) ? [1.5, 6] : [1.5], `${txt}: intermedios`);
    }
  } finally { Object.assign(genCadenas, { construir }); }
  // con la boca ya puesta no cabe otra (TOPES), pero el tamaño es el mismo: el peso no cambia a mitad de mesa
  assert.ok(conBocaPuesta >= 1, 'ninguna salida sorteada con la boca ya puesta');
});

// Referencia guardada con el código anterior a la tarea 5 de flippers laterales: las 12 candidatas (semillas 1..4 en
// 1.00×1.00, 1.25×1.25 y 1.50×1.50, con laterales) y lo que `probar` decidió de cada una. Se prueban las mesas
// guardadas, sin regenerarlas, para que cambiar los parámetros de generación no rompa la prueba.
test('optimizar la prueba no cambia su resultado', () => {
  const ref = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'fixtures', 'prueba_v3.json'), 'utf8'));
  assert.equal(ref.length, 12);
  let probadas = 0;
  for (const { fx, fy, semilla, mesa, esperado } of ref) {
    if (!mesa) continue;
    const r = generador.probar(mesa, B), id = `${fx}x${fy} semilla ${semilla}`;
    assert.equal(r.ok, esperado.ok, id + ': ok');
    assert.equal(r.motivo, esperado.motivo, id + ': motivo');
    assert.deepEqual(r.tiros.map(t => t.ok), esperado.tiros, id + ': ok de cada tiro');
    assert.equal(r.lanzamientos.ok, esperado.lanzamientos.ok, id + ': lanzamientos.ok');
    assert.equal(r.lanzamientos.total, esperado.lanzamientos.total, id + ': lanzamientos.total');
    probadas++;
  }
  assert.ok(probadas >= 10, 'casi todas las candidatas guardadas se prueban');
});
