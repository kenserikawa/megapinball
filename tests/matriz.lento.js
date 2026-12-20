// Prueba lenta (no entra en "tests/*.test.js"): node --test tests/matriz.lento.js
// fx, fy ∈ {1, 1.25, 1.5} y semillas desde la 1: 20 por tamaño (180 mesas) y, donde hacen falta para decidir, más. Cada
// mesa debe pasar la prueba sin dibujar, ninguna cae en la mesa mínima, al menos el 90 % conserva todos sus tiros, y
// el tiempo por mesa cumple el presupuesto (§9.4): mediana ≤ 1 s (en las 180 de siempre) y máximo ≤ 4 s (en todas;
// decisión del usuario, 2026-12-15). Además (travesías §8 y §10): ninguna prueba hecha al generar (de una variante o
// de una cadena) encuentra la bola dentro de un sólido, y cada módulo nuevo y cada tipo de travesía sale en al menos
// FRECUENCIA_MIN de las mesas de cada tamaño donde cabe y se mide (CABE y TRAVESIAS del generador), y en ningún tamaño en
// todas. Flippers laterales (flippers laterales §2, §7.5): en cada tamaño, al menos el 60 % de las paredes sin órbita
// llevan lateral y, donde hay al menos 5 mesas sin órbitas, la pareja sale en al menos la mitad de ellas, salvo los
// tamaños con mínimo propio (LATERALES).
//
// Cuántas semillas (tarea 6d). Con 20, la matriz salía roja por azar el 85 % de las veces con las frecuencias de hoy, y
// dejaba pasar el 26 % de las veces algo que sale en el 5 % de las mesas:
//   - frecuencias: por escalones de 20 a 200, solo en el tamaño con una casilla justa (tests/muestreo.js);
//   - objetivos de los laterales: un número fijo por tamaño, porque parar al llegar sesga hacia el verde.
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar, biblioteca } = require('./util.js');
const { ESCALONES, porEscalones } = require('./muestreo.js');
const { generador, genPrueba, marco } = cargar('rng', 'geom', 'norma', 'fisica', 'macizos', 'marco', 'tramos', 'ensamblar', 'gen_trazados', 'gen_cadenas', 'gen_prueba', 'generador');
const B = biblioteca();
const TAMANOS = [1, 1.25, 1.5];
const BASE = ESCALONES[0];
// 10 % y no 15 %: recorte (2) del presupuesto de travesías §8 (tarea 13), que va antes del de los lanzamientos
// (3). Con el 15 %, las calles superiores en 1.00×1.50 y 1.25×1.50 y los alambres que cruzan en 1.25×1.00 y
// 1.50×1.00 se quedaban en 2 de 20.
const FRECUENCIA_MIN = 0.10;

// Qué tiene cada mesa: los módulos nuevos y los tipos de travesía (los mismos criterios que la prueba
// «hay entregas en otra pieza, desvíos y alambres que cruzan» de tests/generador.test.js).
const NUEVOS = ['ojo_foso', 'portal', 'spinner', 'calles_superiores', 'flipper_superior', 'desvio_rampa', 'boca_monstruo', 'flipper_lateral'];
const TIENE = Object.assign(Object.fromEntries(NUEVOS.map(id => [id, m => m.instancias.some(i => i.modulo === id)])), {
  entrega: m => m.tramos.some(t => t.hasta.instancia && t.hasta.instancia !== 'zb'),
  desvio: m => m.instancias.some(i => i.modulo === 'desvio_rampa'),
  // no cuenta un alambre que cruza y acaba en un flipper lateral: solo los que llegan al retorno alto del otro lado
  cruce: m => {
    const xc = marco.construir(m.fx, m.fy).medidas.xc;
    return m.tramos.some(t => /^retorno_(izq|der)_alto$/.test(t.hasta.puerto || '') && t.cambio < t.puntos.length - 1
      && Math.sign(t.puntos[0][0] - xc) !== Math.sign(t.puntos[t.puntos.length - 1][0] - xc));
  },
});
const CABE = id => generador.CABE[id] || generador.TRAVESIAS[id] || (() => true);
// Fuera de su tamaño, una cosa «no cabe» (el generador no la pone), salvo el alambre que cruza: con fx = 1 o
// fy = 1.5 el generador lo pone alguna vez (allí las rampas escasean), pero la medida no lo cuenta (TRAVESIAS).
const NO_SE_MIDE = new Set(['cruce']);
const COLUMNAS = { ojo_foso: 'ojo', portal: 'portal', spinner: 'spinner', calles_superiores: 'calles', flipper_superior: 'flip.sup',
  desvio_rampa: 'desvío', boca_monstruo: 'boca', flipper_lateral: 'lat.', entrega: 'entrega', desvio: 'desvío', cruce: 'cruce' };

// Flippers laterales: [mínimo, semillas] por tamaño. El objetivo de §2 (60 % de las paredes sin órbita y 50 % de las
// mesas sin órbitas con la pareja) se decide con 20 semillas donde lo medido lo supera en 15 puntos o más, y con 100
// donde hay menos margen. Los mínimos propios, con 100: son los tamaños donde no hay sitio para el blanco de cada lateral
// (tarea 6: ni con 30 alturas ni con 300 propuestas sale más), o donde los laterales ceden. Van por debajo del peor de
// tres bloques de 100 semillas. Al lado, lo medido con 320 semillas (tarea 6d).
const LATERALES_2 = { pared: [0.60, 20], pareja: [0.50, 20] };   // medido: paredes 86–97 %, pareja 73–96 %
const LATERALES = {
  // 39 % y 20 % (peor bloque, 36 y 17 %): los laterales ceden con P_LATERALES 0.7, para que el alambre que cruza no baje
  // del 10 % (con 1 las paredes llegarían al 59 %, y el cruce se quedaría en el 8 %)
  '1.25×1.00': { pared: [0.30, 100], pareja: [0.12, 100] },
  // 71 % y 48 % (68 y 41 %): las paredes cumplen §2 con 11 puntos de margen; la pareja se queda a 2 puntos, sin sitio para
  // el segundo blanco
  '1.25×1.25': { pared: [0.60, 100], pareja: [0.35, 100] },
  // 61 % y 31 % (59 y 28 %), con P_LATERALES 1: las paredes cumplen §2 por poco (con 0.95 se quedan en el 58 %), y por eso se
  // deciden con 200 semillas (61.5 %); para la pareja no hay sitio
  '1.50×1.25': { pared: [0.60, 200], pareja: [0.20, 100] },
  // 44 % y 18 % (38 y 10 %): sin órbitas, los 4 tiros de abajo llenan la mesa, y además van el flipper superior, el desvío y la boca
  '1.50×1.50': { pared: [0.33, 100], pareja: [0.08, 100] },
};
const PAREJA_DESDE = 5;
const lateralesDe = m => m.instancias.filter(i => i.modulo === 'flipper_lateral');
const suma = (a, f) => a.reduce((n, x) => n + f(x), 0);
const med = a => { const b = a.slice().sort((x, y) => x - y); return b[Math.floor((b.length - 1) / 2)]; };
const tamano = (fx, fy) => `${fx.toFixed(2)}×${fy.toFixed(2)}`;

// Genera una mesa, la prueba y apunta lo que se mide de ella. paredes: las que no tienen órbita; alcance: de cada
// lateral, la fracción de los lanzamientos de la prueba que pasan al alcance de su pala.
async function medir(fx, fy, semilla) {
  const t0 = performance.now();
  const mesa = await generador.generar({ fx, fy, semilla, biblioteca: B });
  const t = (performance.now() - t0) / 1000;
  const p = generador.probar(mesa, B), lats = lateralesDe(mesa);
  return { t, codigo: mesa.codigo, ok: p.ok, motivo: p.motivo, minima: mesa.minima, quitados: mesa.tirosQuitados > 0, variante: mesa.variante,
    hay: new Set(Object.keys(TIENE).filter(id => TIENE[id](mesa))),
    paredes: 2 - !!mesa.orbitas.izq - !!mesa.orbitas.der, laterales: lats.length,
    rampaLat: mesa.cadenas.some(c => lats.some(i => i.id === c.destino.instancia)),
    alcance: lats.map(i => (p.lanzamientos.alAlcance[i.id + ':lat'] || 0) / p.lanzamientos.total) };
}

// Con 180 mesas tardaba unos 4 minutos; con las añadidas, unas XX mesas y XX minutos. Si todos los tamaños llegaran a
// 200 semillas serían 1800 mesas.
test('matriz de 180 mesas, y más donde hacen falta', { timeout: 60 * 60 * 1000 }, async () => {
  const filas = [], dentro = [];
  // Espía las pruebas que hace el generador: las de cada variante (pasos) y las de cada cadena (probarTiro).
  const pasos = genPrueba.pasos, probarTiro = genPrueba.probarTiro;
  genPrueba.pasos = function* (mesa, b, ...resto) {
    const r = yield* pasos(mesa, b, ...resto);
    if (/^bola dentro de/.test(r.motivo || '')) dentro.push(`${mesa.codigo}: ${r.motivo}`);
    return r;
  };
  genPrueba.probarTiro = (mesa, k, ...resto) => {
    const r = probarTiro(mesa, k, ...resto);
    if (r.dentro) dentro.push(`${generador.codigo(Object.assign({ semilla: '?' }, mesa))} tiro ${k} (al generar): bola dentro de ${r.dentro}`);
    return r;
  };
  try {
    // la primera generación calcula el abanico (memoizado): fuera de la medida
    generador.abanico(B, 'izq'); generador.abanico(B, 'der');
    for (const fx of TAMANOS) for (const fy of TAMANOS) {
      const ms = [], tam = tamano(fx, fy);
      const primeras = async n => { while (ms.length < n) ms.push(await medir(fx, fy, ms.length + 1)); return ms.slice(0, n); };
      const frec = await porEscalones(Object.keys(TIENE).filter(id => CABE(id)(fx, fy)), FRECUENCIA_MIN, async (id, n) => suma(await primeras(n), m => +m.hay.has(id)));
      // pared: paredes con lateral de las que no tienen órbita; pareja: mesas con los dos de las que no tienen órbitas
      let lat = null;
      if (CABE('flipper_lateral')(fx, fy)) {
        const { pared, pareja } = LATERALES[tam] || LATERALES_2, deParedes = await primeras(pared[1]), dePareja = (await primeras(pareja[1])).filter(m => m.paredes === 2);
        lat = { pared: { k: suma(deParedes, m => m.laterales), n: suma(deParedes, m => m.paredes), min: pared[0], semillas: pared[1] },
          pareja: { k: suma(dePareja, m => +(m.laterales === 2)), n: dePareja.length, min: pareja[0], semillas: pareja[1] } };
      }
      filas.push({ fx, fy, tam, ms, frec, lat });
    }
  } finally {
    Object.assign(genPrueba, { pasos, probarTiro });
  }

  const todas = filas.flatMap(f => f.ms), base = filas.flatMap(f => f.ms.slice(0, BASE));
  const fallos = todas.flatMap(m => [...(m.ok ? [] : [`${m.codigo}: ${m.motivo}`]), ...(m.minima ? [`${m.codigo}: mesa mínima`] : [])]);
  const enteras = a => suma(a, m => +!m.quitados), tiempos = a => a.map(m => m.t), maximo = a => Math.max(...tiempos(a));
  const tabla = ['  tamaño     mesas    ok  mín  quitan  variante media  t mediana  t máx'];
  for (const { tam, ms } of filas) tabla.push(`  ${tam}  ${String(ms.length).padStart(6)}  ${String(suma(ms, m => +m.ok)).padStart(4)}  ${String(suma(ms, m => +m.minima)).padStart(3)}  ${String(ms.length - enteras(ms)).padStart(6)}  ${(suma(ms, m => m.variante) / ms.length).toFixed(2).padStart(14)}  ${med(tiempos(ms)).toFixed(2).padStart(9)}  ${maximo(ms).toFixed(2).padStart(5)}`);
  for (const [nombre, a] of [['las de siempre', base], ['con las añadidas', todas]]) tabla.push(`  ${nombre}: ${a.length} mesas, ${enteras(a)} con todos los tiros (${(100 * enteras(a) / a.length).toFixed(0)} %), mediana ${med(tiempos(a)).toFixed(2)} s, máximo ${maximo(a).toFixed(2)} s`);

  // Por qué se ha pasado de BASE semillas en cada tamaño
  tabla.push('', '  semillas usadas y por qué casillas se añadieron:');
  for (const { tam, ms, frec, lat } of filas) {
    const motivos = frec.subidas.map(({ n, por }) => `a ${ESCALONES[ESCALONES.indexOf(n) + 1]} por ${por.map(({ id, k }) => `${COLUMNAS[id]} (${k} de ${n})`).join(', ')}`);
    const fijas = lat ? Math.max(lat.pared.semillas, lat.pareja.semillas) : 0;
    if (fijas > BASE) motivos.push(`${fijas} fijas para los laterales`);
    tabla.push(`  ${tam}  ${String(ms.length).padStart(3)}${motivos.length ? ': ' + motivos.join('; ') : ''}`);
  }

  // Frecuencias: mesas con cada cosa, de las primeras con las que se decidió; «—» donde no cabe y «no se mide» donde no se cuenta.
  const ids = Object.keys(TIENE), raros = [], W = 11;
  tabla.push('', `  frecuencias: mesas con cada cosa (mínimo ${FRECUENCIA_MIN * 100} %, ninguna en todas; «—»: no cabe en ese tamaño;`,
    '  «no se mide»: el generador lo pone alguna vez, pero fuera de la medida)',
    '             ' + 'módulos nuevos'.padEnd(W * NUEVOS.length) + 'travesías');
  tabla.push('  tamaño   ' + ids.map(id => COLUMNAS[id].padStart(W)).join(''));
  for (const { tam, frec } of filas) tabla.push(`  ${tam}` + ids.map(id => {
    const c = frec.casillas[id];
    if (!c) return (NO_SE_MIDE.has(id) ? 'no se mide' : '—').padStart(W);
    if (c.que === 'rojo') raros.push(`${COLUMNAS[id]} (${id}) en ${tam}: ${c.k} de ${c.n}`);
    return `${c.k} de ${c.n}`.padStart(W);
  }).join(''));

  // Flippers laterales, por tamaño. `libre` es un dato, sin mínimo: solo mide la primera bajada de cada bola. En el lateral
  // derecho sale 0 si hay órbita a la izquierda (51 de 51 en 360 mesas): sin el deflector de ese extremo del arco, los 20
  // lanzamientos lo siguen y bajan pegados a la pared izquierda. No es que no reciba bola: le llega de las rampas, los
  // rebotes y los tiros fallados, y en partidas simuladas la recibe tanto como el izquierdo (26 y 27 % de las vueltas;
  // ninguno de 151 se quedó sin visitas). Por eso no se tocan ni su guía ni su altura (tarea 6d).
  const bajos = [];
  tabla.push('', '  flippers laterales: pared = paredes con lateral / paredes sin órbita; pareja = mesas con los dos / mesas sin órbitas',
    `  (se mira donde hay ${PAREJA_DESDE} o más), con su mínimo y las semillas con que se decide; rampa→lat = mesas con una cadena que acaba`,
    '  en un lateral; libre = mediana, entre los laterales, de la fracción de los lanzamientos que pasan al alcance de su pala',
    '  (al derecho, con órbita a la izquierda, ninguno: se alimenta de las rampas, los rebotes y los tiros fallados)',
    '  tamaño     ' + 'pared'.padEnd(34) + 'pareja'.padEnd(32) + 'rampa→lat  libre');
  for (const { tam, ms, lat } of filas) {
    if (!lat) { tabla.push(`  ${tam}  no cabe ninguno`); continue; }
    const celda = ({ k, n, min, semillas }) => `${k}/${n}`.padStart(7) + (n ? `${Math.round(100 * k / n)} %` : '—').padStart(6) + ` (≥ ${Math.round(100 * min)} %, ${semillas} sem.)`.padEnd(20);
    const alcance = ms.flatMap(m => m.alcance);
    tabla.push(`  ${tam}  ${celda(lat.pared)} ${celda(lat.pareja)} ${`${suma(ms, m => +m.rampaLat)} de ${ms.length}`.padStart(9)}  ${(alcance.length ? med(alcance).toFixed(2) : '—').padStart(5)}`);
    for (const [nombre, c, desde] of [['pared', lat.pared, 1], ['pareja', lat.pareja, PAREJA_DESDE]]) {
      if (c.n >= desde && c.k / c.n < c.min - 1e-9) bajos.push(`${nombre} en ${tam}: ${c.k}/${c.n} (mínimo ${Math.round(100 * c.min)} %)`);
    }
  }
  console.log(tabla.join('\n'));
  if (fallos.length) console.log('  ' + fallos.join('\n  '));
  if (dentro.length) console.log('  ' + dentro.join('\n  '));
  if (raros.length) console.log(`  frecuencias por debajo del ${FRECUENCIA_MIN * 100} % o en todas: ` + raros.join('; '));
  if (bajos.length) console.log('  flippers laterales por debajo de su objetivo: ' + bajos.join('; '));

  assert.deepEqual(fallos, []);
  assert.deepEqual(dentro, []);
  for (const a of [base, todas]) assert.ok(enteras(a) >= 0.9 * a.length, `${enteras(a)}/${a.length} con todos los tiros`);
  assert.ok(med(tiempos(base)) <= 1.0, `mediana ${med(tiempos(base)).toFixed(2)} s`);
  assert.ok(maximo(todas) <= 4.0, `máximo ${maximo(todas).toFixed(2)} s`);
  assert.deepEqual(raros, []);
  assert.deepEqual(bajos, []);
});
