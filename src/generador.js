// v7 (más raíles y mejor reparto): tres caminos más del catálogo como intermedios (alambre_curva, alambre_bajada y
// rampa_horquilla; TOPES 1, peso 0.25, velocidad mínima 1.9–2.0 m/s), y gen_adornos reparte los sólidos que no puntúan
// (decorado, postes, pentagrama) con un coste por estar a menos de 14 cm de otro. Medido con las 108 mesas, v6 → v7: mesas
// con un camino 21 → 30 (34 caminos: curva 11, S 8, recta 6, alambre curvo 4, horquilla 4, puente 1; la bajada de alambre
// aún no sale: cabe mal y apenas hay tiros con 1.9 m/s), tramos por mesa 2.56 → 2.52, rampas 112 → 100; todas pasan la
// prueba, ninguna mínima; tiempo medio 1.2 → 1.6 s. Sólidos (mesas 1–8): pares a menos de 10 cm 1.00 → 0.29 por mesa,
// distancia media al vecino 16 → 18 cm, celdas ocupadas de una rejilla 3 × 4 5.6 → 6.2.
//
// v6 (caminos del catálogo): rampa_recta, rampa_curva, rampa_s y puente_alambre son intermedios de cadena (entrada,
// y salida que baja) y el generador puede meter uno entre un blanco y su destino (TOPES 1 cada uno; en gen_cadenas,
// peso 0.25 y velocidad mínima en la boca del tiro de 1.8–1.9 m/s en vez de los 2.3 del desvío). Medido con las mismas
// 108 mesas, v5 → v6: mesas con un camino del catálogo 0 → 21, rampas 103 → 112, tramos por mesa 2.40 → 2.56; bloqueos
// 19 → 10 (se reparten las rampas); todas pasan la prueba, ninguna mínima; tiempo medio 1.8 → 1.2 s.
//
// v5 (más caminos): las mesas llevan más rampas y travesías. Un tiro más de base (TIROS_BASE 3: de 3 tiros en ×1 a 5 en
// ×1,5; si no caben, el generador quita tiros como antes), la rampa pesa 4 al elegir blanco (PESO_BLANCO) y puede haber
// 3 (TOPES), y el bloqueo elevado cabe desde 1.20×1.15 con peso 0.6 en las cadenas (antes, 1.45×1.20 y 0.25). El mismo
// código de mesa da otra mesa que la v4.
// Medido con 108 mesas (fx, fy ∈ {1, 1.25, 1.5} × semillas 1..12), v4 → v5: tiros por mesa 3.77 → 4.34, tramos 1.66 → 2.40,
// rampas 41 → 103, bloqueos elevados 1 → 19, desvío 1 → 2, boca 2 → 5; todas pasan la prueba, ninguna mínima; tiempo
// por mesa de media 1.2 → 1.8 s (máximo 5.4 s en las dos). En 1.50×1.00 no caben 5 tiros y se queda en 4, como antes.
//
// v4 (piezas nuevas): tras el relleno, gen_adornos.js llena la mesa con piezas que no cambian sus tiros ni sus rampas, y
// el bloqueo elevado puede recibir la bola de una rampa en las mesas grandes.
//
// v3 (flippers laterales, docs/superpowers/specs/2026-12-15-flippers-laterales-design.md §7.2–§7.3): tras los
// tiros de abajo y antes de las cadenas, con probabilidad P_LATERALES se pone un flipper lateral (módulo flipper_lateral)
// pegado a cada pared sin órbita, cada uno con su tiro propio y la cadena de ese tiro: primero se intenta compartir
// el blanco de un tiro de abajo (lateralCompartido, que lo mueve a donde llegan los dos); si no, un blanco nuevo
// (tiroDesde); y si no se le encuentra tiro, no se pone. En la prueba, un disparo pulsa todos los flippers de su
// mando, como el juego. El mismo código de mesa da otra mesa que la v2.
//
// Valores de la v3 (tarea 6d; medidos con 320 semillas en cada tamaño de la matriz):
//   - P_LATERALES: 0.95; 0.7 con fx de 1.2 a 1.4 y fy < 1.2 (1.25×1.00); 1 con fx ≥ 1.45 y fy de 1.2 a 1.3 (1.50×1.25);
//   - CABE.flipper_lateral: fx < 1.45 o fy ≥ 1.05; TOPES, 2; INTENTOS_LATERAL 8 e INTENTOS_COMPARTIR 60;
//   - PESO de las cadenas (gen_cadenas.js): el retorno al otro lado, 15 (5 donde cabe la boca), y el desvío, 6.
//   Resultado, en %: mesas con algún lateral | paredes sin órbita con lateral | mesas sin órbitas con los dos:
//     1.00×1.00  87 | 86 | 73     1.25×1.00  58 | 39 | 20     1.50×1.00  no cabe ninguno
//     1.00×1.25  64 | 96 | 96     1.25×1.25  75 | 71 | 48     1.50×1.25  91 | 61 | 31
//     1.00×1.50  53 | 93 | 91     1.25×1.50  50 | 97 | 82     1.50×1.50  70 | 44 | 18
//   Lo que ya había antes de los laterales sigue por encima del 10 % en todos los tamaños donde cabe: alambre que cruza
//   12–26 %, calles 14–79 %, desvío 14 %, boca 16 % y flipper superior 19 %.
//
// Generador de mesas (diseño §9, enfoque B): primero los recorridos (tiros y cadenas), después el
// relleno, y al final una prueba sin dibujar (tarea 13).
//
// v2 (travesías §8): desde la salida de cada blanco se construye una cadena (src/gen_cadenas.js) que
// puede entregar la bola en otra pieza (desvío, boca del monstruo, flipper superior) en vez de volver a
// la zona baja; la mesa lleva además `acoples` y `cadenas`. Los blancos se eligen por su clase (órbita,
// captura o rampa, según sus puertos) con TOPES y CABE. El mismo código de mesa da otra mesa que la v1.
//
// Valores de la v2 (tarea 13; matriz de tests/matriz.lento.js, fx, fy ∈ {1, 1.25, 1.5} × semillas 1..20):
//   - prueba (gen_prueba.js): cada tiro sigue sus cadenas a d y d ± 0.005, con T_TIRO 4 s más T_INTERMEDIO 2 s
//     por módulo intermedio y por el arco que cruza, y T_DESTINO 1.5 s en juego libre o en el flipper
//     superior; 20 lanzamientos (recorte (3) de travesías §8) con velocidadLanzador(0.2 + 0.8·i/19), tope
//     8·fy s; ninguna bola dentro de un macizo; se para en el primer fallo;
//   - candidata: hasta 4 rondas; tiro: hasta 80 intentos (40 desde un flipper superior), 6 propuestas
//     válidas ponderadas por altura, el portal con PESO_BLANCO; TOPES: 2 órbitas, 2 rampas, 3 scoops y uno de
//     cada módulo nuevo; CABE: desvío fx ≥ 1.4 y fy ≥ 1.3, boca fx ≥ 1.45 y fy ≥ 1.35, flipper superior
//     fx ≥ 1.4 y fy ≥ 1.3, spinner fx ≥ 1.2, calles fy ≥ 1.2; P_SPINNER 0.5, P_CALLES 0.9, P_OJO 0.8;
//   - cadenas (gen_cadenas.js): hasta 3 intermedios (en la práctica, 1); opciones de una salida por PESO
//     (retorno 1, al otro lado 5, caída 0.5, flipper superior 3, boca 3, desvío 3); receptor hacia el centro
//     de sus franjas (± 60°); solo se proponen las caídas, los retornos y las órbitas cruzadas que la física
//     cumple (la prueba de la cadena en la mesa tal como va, sin el relleno);
//   - rampas: perfil con pendiente inicial 0.3, curvatura convexa ≤ 1.2/m, meseta 0.11 (0.07 si cruza
//     otra rampa) y bajada 0.2 al alambre; paredes de 0.028; bajada de órbita retranqueada 4 mm;
//   - generar: 20 variantes por número de tiros, de n0 = 2 + round((fx − 1)/0.25) a 2.
//   Resultado (2026-12-12, tras la revisión final): 180/180 válidas, ninguna mínima, ninguna bola dentro de
//   un sólido, 100 % sin quitar tiros, tiempo por mesa mediana 0.51 s y máximo 2.94 s (INF-1.50x1.25-8, sin
//   flipper superior; 2.64 s en la pasada anterior: varía con la carga). Frecuencias, en mesas de 20 de cada
//   tamaño donde cabe (CABE y TRAVESIAS): ojo 5–18, portal 6–13, spinner 3–14, calles 2–17; solo en
//   1.50×1.50, flipper superior 4, desvío 5, boca 6 y entrega en otra pieza 13; alambre que cruza 2–7
//   (fx ≥ 1.2 y fy ≤ 1.3). Mínimo del 10 % (recorte (2) de §8): con el 15 %, las calles en
//   1.25×1.50 y el alambre que cruza en 1.50×1.00 se quedan en 2 de 20. Con 30 lanzamientos el máximo era
//   4.01 s (2.92 s antes de ajustar las frecuencias).
(function () {
  const PB = globalThis.PB = globalThis.PB || {};
  if (typeof module !== 'undefined' && module.exports) {
    require('./rng.js'); require('./geom.js'); require('./norma.js'); require('./fisica.js');
    require('./marco.js'); require('./tramos.js'); require('./ensamblar.js');
    require('./gen_trazados.js'); require('./gen_cadenas.js'); require('./gen_prueba.js'); require('./gen_adornos.js');
  }
  const G = PB.geom;
  // v8 (2026-12-21): el código del generador es el de la v7; cambia la física de la goma (docs/superpowers/specs/
  // 2026-12-21-rebote-goma.md), y con ella qué candidata pasa la prueba: un mismo código puede dar otra mesa. La
  // versión va en la clave de los récords (reglas.clave), para que no se mezclen con los de la mesa anterior.
  const VERSION = 8;
  const { angulo, normAng, puertoDe, interior } = PB.genTrazados;
  const { sueloBajoAire, libreConAire, tramosSobre } = PB.genCadenas;
  const ZB = { id: 'zb', modulo: 'zona_baja', pos: [0, 0], giro: 0, espejo: false };

  // ---------------------------------------------------------------- abanico de tiro
  // Para cada distancia d sobre la pala en reposo, la bola se apoya ahí, se pulsa y a los 0.15 s se
  // registra por dónde va. Solo depende de la zona baja, así que se calcula una vez por biblioteca.
  // Bola apoyada sobre la pala en reposo, a distancia d del eje.
  function bolaEnPala(f, d) {
    const R = PB.fisica.R_BOLA;
    const a = f.reposo * Math.PI / 180, u = [Math.cos(a), Math.sin(a)];
    const n = u[0] >= 0 ? [-u[1], u[0]] : [u[1], -u[0]]; // perpendicular hacia +Y (cara de arriba)
    const rd = f.r0 + (f.r1 - f.r0) * d / f.L;
    return [f.pivote[0] + u[0] * d + n[0] * (rd + R + 0.0005), f.pivote[1] + u[1] * d + n[1] * (rd + R + 0.0005), R];
  }
  const DISTANCIAS = Array.from({ length: 11 }, (_, i) => +(0.020 + 0.005 * i).toFixed(3));
  const memoAbanico = new WeakMap();
  const memoDe = biblioteca => { let m = memoAbanico.get(biblioteca); if (!m) { m = {}; memoAbanico.set(biblioteca, m); } return m; };
  const r5 = v => Math.round(v * 1e5) / 1e5;
  // La bola apoyada en la pala f en reposo, a distancia d, se golpea en t = 0. «origen», «dir» y
  // «velocidad» son los de t = 0.15 s; «traza» es la trayectoria simulada ([x, y, vx, vy] cada 0.01 s
  // desde t = 0.08 s) hasta que choca, deja de subir o pasa 1.2 s; «previa», los 7 puntos de antes, con el mismo
  // formato (de t = 0.01 a 0.07 s): desde un flipper lateral la bola ya recorre ahí 16–24 cm. Casi siempre es vuelo
  // libre; con d 0.020 y 0.025, la bola de un lateral choca en ese tramo con su propio módulo.
  function simularTiro(w, f, d) {
    w.ponerBola(bolaEnPala(f, d), [0, 0, 0]);
    f.pulsar(true);
    const traza = [], previa = [];
    let rayo = null, sigue = true;
    for (let k = 1; k <= 120; k++) {
      w.avanzar(0.01); // avanzar() limita cada llamada a DT_MAX
      const p = w.bola.p, v = w.bola.v;
      if (k === 15) {
        const vel = Math.hypot(v[0], v[1]);
        rayo = { d, origen: [p[0], p[1]], dir: [v[0] / (vel || 1), v[1] / (vel || 1)], velocidad: vel };
      }
      const punto = [r5(p[0]), r5(p[1]), r5(v[0]), r5(v[1])];
      if (k < 8) previa.push(punto);
      else if (sigue) {
        const q = traza[traza.length - 1];
        if (q && (Math.hypot(v[0] - q[2], v[1] - q[3]) > 0.05 || p[1] <= q[1])) sigue = false;
        else if (v[1] < 0.3) sigue = false;
        else traza.push(punto);
      }
      if (k >= 15 && !sigue) break;
    }
    return Object.assign(rayo, { previa, traza });
  }
  // Abanico de un flipper de la zona baja: se simula en el marco ×1,5 (la zona baja es la misma en todas
  // las mesas) para que la traza no se corte en las paredes de una mesa pequeña.
  function abanico(biblioteca, lado) {
    const memo = memoDe(biblioteca);
    if (memo[lado]) return memo[lado];
    const rayos = DISTANCIAS.map(d => {
      const e = PB.ensamblar.mundo({ fx: 1.5, fy: 1.5, orbitas: { izq: false, der: false }, instancias: [ZB], tramos: [] }, biblioteca);
      return simularTiro(e.mundo, e.flippers[lado], d);
    });
    memo[lado] = rayos;
    return rayos;
  }
  // Abanico del flipper de un módulo (el flipper superior, travesías §8.1) en el espacio del módulo:
  // relativo a su posición, con el giro y el espejo ya aplicados. Se simula una vez por (módulo, giro,
  // espejo) con el módulo solo en el marco ×1,5, lejos de las paredes; al colocarlo se traslada (rayosDe).
  // La bola va de 0.020 a L − 0.008 sobre la pala: más allá, en reposo, tocaría la pared del cajón (con
  // L 0.058, a 0.055 sale despedida de lado a 4.7 m/s; medido en la tarea 11).
  const POS_LOCAL = [0.024, 0.45];
  function abanicoLocal(biblioteca, modulo, giro, espejo) {
    const memo = memoDe(biblioteca), clave = ['local', modulo, giro, espejo ? 1 : 0].join('|');
    if (memo[clave]) return memo[clave];
    const ins = { id: 'm', modulo, pos: POS_LOCAL, giro, espejo };
    const menos = q => [r5(q[0] - POS_LOCAL[0]), r5(q[1] - POS_LOCAL[1])], local = puntos => puntos.map(q => menos(q).concat([q[2], q[3]]));
    const rayos = [];
    for (const a of biblioteca[modulo].ficha.activos.filter(x => x.tipo === 'flipper')) {
      for (const d of DISTANCIAS.filter(d => d <= a.L - 0.008 + 1e-9)) {
        const e = PB.ensamblar.mundo({ fx: 1.5, fy: 1.5, orbitas: { izq: false, der: false }, instancias: [ins], tramos: [] }, biblioteca);
        const k = simularTiro(e.mundo, e.flippers['m:' + a.id], d);
        rayos.push(Object.assign(k, { flipper: a.id, origen: menos(k.origen), previa: local(k.previa), traza: local(k.traza) }));
      }
    }
    memo[clave] = rayos;
    return rayos;
  }
  // El abanico de la instancia ins, trasladado a su posición.
  function rayosDe(biblioteca, ins) {
    const [x, y] = ins.pos, enMesa = puntos => puntos.map(q => [q[0] + x, q[1] + y, q[2], q[3]]);
    return abanicoLocal(biblioteca, ins.modulo, ins.giro, ins.espejo).map(k => Object.assign({}, k, {
      origen: [k.origen[0] + x, k.origen[1] + y], previa: enMesa(k.previa), traza: enMesa(k.traza) }));
  }

  // ---------------------------------------------------------------- caídas bajo el arco
  // Por dónde baja la bola que llega por el arco (travesías §6.1, §8.4), en la mesa vacía con las órbitas
  // de la mesa: trazas [x, y, vx, vy] cada 0.01 s hasta que, tras subir a la franja alta, baja de la
  // franja de tiros (como mucho 2.5 s).
  // 'lanzador': uno de cada CADA_LANZAMIENTO lanzamientos de la prueba (0, 4, …: 5 de 20), con su tensión
  // (PB.genPrueba.tensionLanzamiento, la única fuente); 'arco_izq' y 'arco_der': una
  // bola que pasa por lo alto del arco hacia ese extremo a 0.6–2.1 m/s, como la de un tiro de órbita que
  // sigue por el arco. Medido en la tarea 11: en el extremo izquierdo el deflector la lanza casi en
  // horizontal hacia la derecha; en el derecho entra en lo alto del carril del lanzador y la compuerta la
  // devuelve hacia la izquierda; en los dos casos acaba bajando en diagonal desde la derecha.
  const V_ARCO = [0.6, 0.9, 1.2, 1.5, 1.8, 2.1];
  const CADA_LANZAMIENTO = 4;
  function caidas(biblioteca, fx, fy, orbitas, fuente) {
    const memo = memoDe(biblioteca), clave = ['caida', fx, fy, !!orbitas.izq, !!orbitas.der, fuente].join('|');
    if (memo[clave]) return memo[clave];
    const M = PB.marco.construir(fx, fy, { orbitas }), med = M.medidas, R = PB.fisica.R_BOLA;
    const prueba = PB.genPrueba;
    const salidas = fuente === 'lanzador'
      ? Array.from({ length: Math.ceil(prueba.LANZAMIENTOS / CADA_LANZAMIENTO) }, (_, j) => ({ p: med.reposoBola, v: [0, PB.marco.velocidadLanzador(prueba.tensionLanzamiento(CADA_LANZAMIENTO * j)), 0] }))
      : V_ARCO.map(v => {
        const s = fuente === 'arco_der' ? 1 : -1, a = (90 + 5 * s) * Math.PI / 180, rr = med.r - R - 0.001;
        return { p: [med.centroArco[0] + rr * Math.cos(a), med.centroArco[1] + rr * Math.sin(a), R], v: [s * Math.sin(a) * v, -s * Math.cos(a) * v, 0] };
      });
    const trazas = salidas.map(({ p, v }) => {
      const w = PB.ensamblar.mundo({ fx, fy, orbitas, instancias: [], tramos: [] }, biblioteca).mundo;
      w.ponerBola(p, v);
      const t = [];
      let arriba = false;
      for (let k = 0; k < 250 && w.bola.activa; k++) {
        w.avanzar(0.01);
        const q = w.bola.p, u = w.bola.v;
        t.push([r5(q[0]), r5(q[1]), r5(u[0]), r5(u[1])]);
        arriba = arriba || q[1] > M.franjas.alta[0];
        if (arriba && q[1] < M.franjas.tiros[0]) break;
      }
      return t;
    });
    memo[clave] = trazas;
    return trazas;
  }
  // Punto de la traza a la altura y (o en la x dada, con eje = 0): {p, dir, vel, i} o null si no llega.
  function enTraza(traza, valor, eje = 1) {
    for (let i = 0; i + 1 < traza.length; i++) {
      const a = traza[i], b = traza[i + 1];
      const lo = Math.min(a[eje], b[eje]), hi = Math.max(a[eje], b[eje]);
      if (valor < lo || valor > hi || hi === lo) continue;
      const t = (valor - a[eje]) / (b[eje] - a[eje]);
      const q = a.map((v, k) => v + (b[k] - v) * t);
      const vel = Math.hypot(q[2], q[3]);
      return { p: [q[0], q[1]], dir: [q[2] / vel, q[3] / vel], vel, i };
    }
    return null;
  }

  // Dónde puede ir un blanco que reciba un rayo de un flipper de abajo (abajo) y otro de un flipper lateral (lats, con la
  // traza entera y el lateral en su pared a y = 0): puntos de cada rayo de abajo cada PASO_CRUCE, con la boca entre
  // boca[0] y boca[1], a los que llega un rayo del lateral puesto a una altura «y» entre alturas[0] y alturas[1], y con
  // no más de angMax grados entre los dos. Devuelve [{ k, l: los dos rayos, hk, hl: por dónde pasan (enTraza), y }].
  const PASO_CRUCE = 0.01;
  function crucesConLateral(abajo, lats, boca, alturas, angMax) {
    const cruces = [];
    for (const k of abajo) for (let yb = boca[0]; yb <= boca[1] + 1e-9; yb += PASO_CRUCE) {
      const hk = enTraza(k.traza, yb);
      if (!hk) continue;
      for (const l of lats) {
        const hl = enTraza(l.traza, hk.p[0], 0);
        if (!hl) continue;
        const y = hk.p[1] - hl.p[1];
        if (y >= alturas[0] && y <= alturas[1] && Math.abs(angulo(hk.dir) - angulo(hl.dir)) <= angMax) cruces.push({ k, l, hk, hl, y });
      }
    }
    return cruces;
  }

  // ---------------------------------------------------------------- utilidades
  // ¿todos los vértices de poly a ≥ inset dentro del polígono convexo antihorario zona?
  function dentroConvexo(poly, zona, inset) {
    return poly.every(p => zona.every((a, i) => {
      const b = zona[(i + 1) % zona.length], ex = b[0] - a[0], ey = b[1] - a[1];
      return (ex * (p[1] - a[1]) - ey * (p[0] - a[0])) / Math.hypot(ex, ey) >= inset - 1e-9;
    }));
  }
  function areaConvexa(poly) { return Math.abs(G.areaConSigno(poly)); }
  // recorte del polígono convexo por el semiplano y ≥ y0
  function recortarY(poly, y0) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], ia = a[1] >= y0, ib = b[1] >= y0;
      if (ia) out.push(a);
      if (ia !== ib) { const t = (y0 - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * t, y0]); }
    }
    return out;
  }
  const seLibre = (poly, obst) => obst.every(o => !G.capsulaCortaPoligono(o.a, o.b, o.r, poly));

  // ---------------------------------------------------------------- qué módulos y cuántos
  // Como mucho cuántos de cada módulo de tiro, de cadena o de relleno nuevo pone el generador (0 o
  // ausente: ninguno). Los módulos nuevos, uno como mucho. Tres scoops (tarea 13): en ×1.5 no caben órbitas
  // y los 4 tiros salían de 2 rampas, 2 scoops y el portal, así que el portal estaba en las 20 mesas. Flippers
  // laterales: dos, uno por pared (flippers laterales §7.2).
  const TIROS_BASE = 3;
  const TOPES = { orbita_entrada: 2, rampa_entrada: 3, scoop_calavera: 3, desvio_rampa: 1, boca_monstruo: 1, flipper_superior: 1,
    portal: 1, spinner: 1, calles_superiores: 1, ojo_foso: 1, flipper_lateral: 2, bloqueo_elevado: 1,
    rampa_recta: 1, rampa_curva: 1, rampa_s: 1, puente_alambre: 1, alambre_curva: 1, alambre_bajada: 1, rampa_horquilla: 1 };
  // En qué tamaños de mesa puede salir cada módulo nuevo. Medido con 40 candidatas por tamaño (tarea 10,
  // ronda 1): los receptores solo salen detrás de una rampa, y las rampas escasean en las mesas estrechas
  // (×1) y en las largas y no muy anchas; el desvío pide además unos 0.65 de mesa por encima de la salida
  // de la rampa, y la boca, una rampa que llegue a su entrada sin curvas rápidas. Donde se permite:
  // desvío 15–38 %, flipper superior 15–48 %, boca 12–17 % (por debajo del 15 %: para la tarea 13);
  // fuera, menos (desvío 9 % y boca 0 % a 1.5×1.25). Tarea 13 (matriz de 180 mesas): el flipper superior,
  // que necesita además un tiro propio, salía en 2 de 20 mesas 1.50×1.25 (solo en fy ≥ 1.3); el spinner, en
  // 0–3 de 20 en ×1 de ancho (la bola llega lenta o el pasillo se sale de la mesa); las calles, en ninguna
  // con fy = 1 (la franja alta es corta para su huella). Flippers laterales, tarea 6d: en las anchas con fy = 1, ninguno
  // en 21 candidatas (a la derecha no quedan alturas por debajo del muro del lanzador, y a la izquierda ningún blanco al
  // que llegue); con fx 1.5 y fy 1.05 ya salen, en 2 de 15.
  const CABE = {
    desvio_rampa: (fx, fy) => fx >= 1.4 - 1e-9 && fy >= 1.3 - 1e-9,
    boca_monstruo: (fx, fy) => fx >= 1.45 - 1e-9 && fy >= 1.35 - 1e-9,
    flipper_superior: (fx, fy) => fx >= 1.4 - 1e-9 && fy >= 1.3 - 1e-9,
    spinner: fx => fx >= 1.2 - 1e-9,
    calles_superiores: (fx, fy) => fy >= 1.2 - 1e-9,
    flipper_lateral: (fx, fy) => fx < 1.45 - 1e-9 || fy >= 1.05 - 1e-9,
    bloqueo_elevado: (fx, fy) => fx >= 1.2 - 1e-9 && fy >= 1.15 - 1e-9,
  };
  // Peso de un blanco al proponer un tiro (por el de su ficha), según el tamaño. El portal va arriba y la
  // propuesta más alta gana, así que salía en 15–20 de 20 mesas con fx ≥ 1.25 (tarea 13).
  const PESO_BLANCO = { portal: fx => (fx >= 1.4 - 1e-9 ? 0.15 : fx >= 1.2 - 1e-9 ? 0.4 : 1), rampa_entrada: () => 4 };
  // En qué tamaños puede salir cada tipo de travesía (travesías §8; la matriz mide su frecuencia ahí): una
  // entrega en otra pieza, donde cabe alguno de sus receptores; un desvío, donde cabe el desvío; un alambre
  // que cruza (de una rampa al retorno alto del otro lado), con fx ≥ 1.2 y fy ≤ 1.3. Medido en la tarea 13:
  // 0–1 de 20 en ×1 de ancho y 0–2 de 20 con fy = 1.5 (allí las rampas escasean: la bola llega lenta).
  const TRAVESIAS = {
    entrega: (fx, fy) => ['desvio_rampa', 'boca_monstruo', 'flipper_superior'].some(id => CABE[id](fx, fy)),
    desvio: CABE.desvio_rampa,
    cruce: (fx, fy) => fx >= 1.2 - 1e-9 && fy <= 1.3 + 1e-9,
  };
  // Clase de un blanco de tiro, por sus puertos: 'orbita' (la boca se usa en los dos sentidos), 'captura'
  // (la boca captura y expulsa, como el scoop y el portal) o 'rampa' (sale por una rampa); null si no es un
  // blanco por sí solo (el spinner, con entrada y salida de suelo, va acoplado delante de otro blanco).
  function claseBlanco(ficha) {
    const boca = ficha.puertos.find(q => q.cono_tiro && q.sentido !== 'salida');
    if (!boca || !ficha.franjas.includes('tiros')) return null;
    if (boca.sentido === 'ambos') return 'orbita';
    if (boca.tipo === 'captura') return 'captura';
    if (ficha.puertos.some(q => q.sentido === 'salida' && q.tipo === 'rampa')) return 'rampa';
    return null;
  }

  // ---------------------------------------------------------------- candidata
  const MAX_INTENTOS_TIRO = 80;
  const INTENTOS_FUENTE = 40;   // tiro de un flipper de módulo: menos intentos (va dentro de una cadena)
  const HUECO_MIN = 2 * PB.fisica.R_BOLA + 0.006;   // hueco entre un módulo y el marco por el que pasa la bola
  const FRAC_CONO = 0.6;       // se apunta dentro del 60 % del cono de la boca
  // Spinner (travesías §7): pasillo corto que se acopla delante de la boca de un blanco (rampa, scoop o
  // portal; nunca una órbita, cuya boca se usa en los dos sentidos). Su salida coincide con la boca, y su
  // entrada pasa a ser el blanco del tiro. P_SPINNER: probabilidad de ponerlo delante si cabe (0.35 hasta la
  // tarea 13: 3 de 20 mesas en 1.25×1.50).
  const P_SPINNER = 0.5;
  const LARGO_SPINNER = 0.1;   // de su entrada a su salida
  // Relleno nuevo: probabilidad de poner unas calles superiores (si una órbita no las ha puesto ya) y el ojo,
  // y cuántos sitios al azar se prueban para el ojo (casi todos caen fuera de la zona libre). Hasta la tarea
  // 13, 0.6, 0.5 y 30: calles en 0–1 de 20 mesas en seis tamaños y ojo en 0–2 en tres.
  const P_CALLES = 0.9, P_OJO = 0.8, INTENTOS_OJO = 200;
  // Flippers laterales (flippers laterales §7.2): probabilidad, según el tamaño, de intentar la pareja (si no, la mesa no
  // lleva laterales, para que haya variedad). Tarea 6d, con 320 semillas por tamaño: 0.95 salvo dos excepciones.
  //   - 0.7 en las de ancho medio y cortas, por el alambre que cruza (un lateral se lleva las rampas que irían al retorno
  //     del otro lado, y lo que ya había antes de los laterales no puede bajar del 10 %). En 1.25×1.00 el cruce sale en el
  //     16 % de las mesas sin laterales y, con el peso de PESO.cruza, en el 11 % con 0.95 y en el 13 % con 0.7; algún
  //     lateral, en el 82 y en el 58 %.
  //   - 1 en las anchas de largo medio, porque solo así llegan al 60 % de paredes con lateral de §2. En 1.50×1.25,
  //     61 % (con 0.95, 58 %); aun así, el 9 % de las mesas sale sin ninguno, y el cruce no peligra (26 %).
  const P_LATERALES = (fx, fy) => {
    if (fx >= 1.2 - 1e-9 && fx < 1.4 - 1e-9 && fy < 1.2 - 1e-9) return 0.7;
    if (fx >= 1.45 - 1e-9 && fy >= 1.2 - 1e-9 && fy < 1.3 - 1e-9) return 1;
    return 0.95;
  };
  // Cuántas alturas se prueban en cada pared y franja. Tarea 6: con 30 en vez de 8 (y 300 propuestas de tiro en vez de 40)
  // las paredes con lateral no pasan del 19 % en 1.00×1.00, del 32 % en 1.25×1.00, del 35 % en 1.50×1.25 ni del 38 % en
  // 1.50×1.50 (solo con blancos nuevos): falta sitio para el blanco, no intentos.
  const INTENTOS_LATERAL = 8;
  // Blanco compartido (tarea 6b): cuántas veces se prueba en cada pared a mover un blanco de abajo a un cruce, y en qué
  // parte de su cono tienen que entrar los dos rayos. Medido en 360 mesas (9 tamaños × semillas 1..40, en paralelo): con
  // 60 intentos, los dos laterales en 62 mesas y alguno en 240 (solo con blancos nuevos, 11 y 171), con 31 ms por mesa;
  // con 200, 63 y 243; con 600, 74 y 248, con 155 ms. FRAC_CONO_DOS: con 1 en vez de 0.8, y 200 intentos, 66 en vez de
  // 63. Al generar 180 mesas, la física no rechazó ninguno de los 181 que pasaron las huellas y los pasillos.
  const INTENTOS_COMPARTIR = 60, FRAC_CONO_DOS = 0.8;
  // La boca del blanco de un flipper de módulo (tiroDesde): a partir de BOCA_SOBRE_FLIPPER por encima de la huella del
  // flipper, y como mucho BOCA_SOBRE_ARCO por encima del arranque del arco: más arriba la mesa se estrecha y las huellas
  // no caben. De las dos sale hasta dónde puede subir un flipper lateral.
  const BOCA_SOBRE_FLIPPER = 0.06, BOCA_SOBRE_ARCO = 0.08;
  const OJO_BUMPER = 0.08;   // hueco mínimo entre el ojo del foso y un bumper
  // La entrada de las calles superiores, que reciben la bola que baja del arco (bajoCaida): semiancho 0.069
  // del puerto menos la bola y 4.5 mm, a ≤ 50° de frente y ≤ 2.2 m/s. En el relleno van donde caen las
  // bolas del lanzador: basta con que entre 1 de sus trazas, que son lanzamientos de la prueba (caidas)
  // y llegan por un pasillo que nada tapa (la prueba v2 pide que entre alguna; con 2, ninguna calle
  // en las mesas ×1.5). Detrás de una órbita, donde cae la bola de esa órbita: ≥ 5 de sus 6 trazas (con 3,
  // la bola del tiro de órbita, que llega arriba a 0.7–0.9 m/s, entraba en 10 de 15 cadenas; con 5, en 13).
  // GIRO_HOLGURA: si la bola baja más de lado de lo que gira la ficha (±45°), las calles se ponen con el giro
  // del borde siempre que la bola les entre a ≤ 35° de él (tarea 13: casi todas las bolas del lanzador
  // cruzan la franja alta a 60–85° de la vertical, y las calles no cabían en ninguna mesa de cinco tamaños).
  const GIRO_HOLGURA = 35;
  const CALLES = { puerto: 'entrada', semiancho: 0.051, angMax: 50, velMax: 2.2, minimos: { lanzador: 1, arco: 5 } };

  function codigo(mesa) { return 'INF-' + mesa.fx.toFixed(2) + 'x' + mesa.fy.toFixed(2) + '-' + mesa.semilla; }

  // Una candidata es la primera de hasta RONDAS colocaciones completas (tiros, retornos, relleno) que
  // pasa la comprobación geométrica; todas tiran del mismo generador, así que la semilla la reproduce.
  // Son baratas (milisegundos) frente a la prueba simulada de cada variante.
  const RONDAS = 4;
  function candidata(fx, fy, semilla, biblioteca, opciones = {}) {
    const r = PB.rng.crear(semilla);
    let m;
    for (let k = 0; k < RONDAS; k++) {
      m = ronda(fx, fy, semilla, biblioteca, opciones, r);
      if (!m.fallo) return m;
    }
    return m;
  }

  function ronda(fx, fy, semilla, biblioteca, opciones, r) {
    const anota = m => { if (opciones.registro) opciones.registro.push(m); };
    let M = PB.marco.construir(fx, fy, { orbitas: { izq: false, der: false } });
    const med = M.medidas, Y_BAJA = M.franjas.baja[1];
    const tirosF = M.franjas.tiros, altaF = M.franjas.alta;
    const nTiros = opciones.tiros !== undefined ? opciones.tiros : TIROS_BASE + Math.round((M.fx - 1) / 0.25);
    const colocar = (ins) => { const b = biblioteca[ins.modulo]; return PB.norma.colocar(b.ficha, b.info, ins, ins.id); };
    const instancias = [Object.assign({}, ZB)];
    const colocados = [colocar(ZB)];
    const zb = colocados[0];
    const pasillos = [];           // {a, b, r, instancia}
    const tiros = [];
    const velTiros = [];           // velocidad de la bola en la boca de cada blanco (para el constructor de cadenas)
    const acoples = [];            // puertos unidos sin tramo: {id, desde, hasta} (el spinner y la boca de su blanco)
    const tramosM = [];
    const cuenta = {};
    const orbitas = { izq: false, der: false };
    const murosMarco = () => M.colisionadores.filter(c => c.forma === 'muro');
    const R = PB.fisica.R_BOLA;

    // Un módulo en el aire (§6.2) solo pisa el suelo con sus apoyos: puede quedar sobre un módulo de suelo
    // que quepa debajo y sobre los pasillos de tiro.
    function huellaValida(c, { pegada = false, ignorar = [] } = {}) {
      const inset = pegada ? -0.001 : c.margen;
      if (!dentroConvexo(c.huella, M.zonaLibre, inset)) { anota('huella ' + c.modulo + ': fuera de la zona libre'); return false; }
      for (const o of colocados) {
        if (ignorar.includes(o.id)) continue;
        if ((c.nivel === 'aire') !== (o.nivel === 'aire')) {
          if (!(c.nivel === 'aire' ? sueloBajoAire(o, c) : sueloBajoAire(c, o))) { anota('huella ' + c.modulo + ': apoyos o altura libre con ' + o.modulo); return false; }
          continue;
        }
        if (G.distanciaPoligonos(c.huella, o.huella) < Math.max(c.margen, o.margen) - 1e-9) { anota('huella ' + c.modulo + ': solape con ' + o.modulo); return false; }
      }
      for (const w of murosMarco()) if (G.capsulaCortaPoligono(w.a, w.b, w.grosor / 2 - 0.0015, c.huella)) { anota('huella ' + c.modulo + ': muro del marco'); return false; }
      // ni un hueco más estrecho que la bola entre la huella y un muro del marco: la bola que baja se
      // queda quieta en él (medido en la tarea 10: rampa_entrada junto al muro de la salida del lanzador)
      if (!pegada && c.nivel !== 'aire') {
        for (const w of murosMarco()) {
          const hueco = G.distSegmentoPoligono(w.a, w.b, c.huella) - w.grosor / 2;
          if (hueco > 0.001 && hueco < HUECO_MIN) { anota('huella ' + c.modulo + ': hueco estrecho con el marco'); return false; }
        }
      }
      const libre = c.nivel === 'aire'
        ? c.apoyos.every(ap => pasillos.every(pa => G.distPuntoSegmento2(ap.c, pa.a, pa.b) >= pa.r + ap.r + 0.005))
        : seLibre(c.huella, pasillos);
      if (!libre) { anota('huella ' + c.modulo + ': pasillo'); return false; }
      return true;
    }
    // Obstáculos de suelo para lo que se coloca más tarde: pasillos, tramos por debajo de alturaMax + 0.008
    // y puntos de caída.
    function obstaculos(alturaMax) {
      const out = pasillos.slice();
      for (const t of tramosM) {
        const P = t.puntos;
        for (let i = 0; i + 1 < P.length; i++) if (Math.min(P[i][2], P[i + 1][2]) < alturaMax + 0.008) out.push({ a: [P[i][0], P[i][1]], b: [P[i + 1][0], P[i + 1][1]], r: 0.024 });
        if (t.hasta.caida) out.push({ a: t.hasta.caida, b: t.hasta.caida, r: 0.035 });
      }
      return out;
    }
    // Un módulo de suelo que se coloca cuando ya hay tramos: libre de ellos (por debajo, de los bajos; por
    // encima, con su altura libre).
    const libreDeTramos = c => !tramosM.length || (seLibre(c.huella, obstaculos(c.alturaMax)) && tramosSobre(c, tramosM));

    // Tiros (§9 paso 1): los blancos son los módulos con una clase de blanco y sitio en TOPES y CABE
    const clases = {};
    for (const id of Object.keys(biblioteca)) clases[id] = claseBlanco(biblioteca[id].ficha);
    const clase = id => clases[id] || null;
    const cabe = id => !!biblioteca[id] && (!CABE[id] || CABE[id](M.fx, M.fy));
    const puede = id => cabe(id) && (cuenta[id] || 0) < (TOPES[id] || 0);
    const tipos = Object.keys(biblioteca).filter(id => clase(id) && puede(id)).sort();
    // Si cabe un flipper superior, los flippers de abajo dejan libre un blanco que pueda ir por encima de
    // él (uno de la franja alta que no sea una órbita: el scoop o el portal) para su tiro propio (§8.1).
    const altos = tipos.filter(id => clase(id) !== 'orbita' && biblioteca[id].ficha.franjas.includes('alta'));
    const reserva = puede('flipper_superior') ? 1 : 0;
    const reservado = id => reserva > 0 && altos.includes(id) && altos.reduce((n, k) => n + Math.max(0, TOPES[k] - (cuenta[k] || 0)), 0) <= reserva;
    const primerLado = r.elegir(['izq', 'der']), otroLado = primerLado === 'izq' ? 'der' : 'izq';
    // ¿alguna traza llega a la pared de un lado libre dentro de la franja de tiros, del cono de la boca
    // y con la velocidad que pide la órbita?
    const xCanalDe = der => der ? med.caraLanzador - 0.020 : med.paredIzq + 0.020;
    const orbitaPosible = {};   // por módulo y lados ya ocupados: no cambia mientras no se ponga una órbita
    function hayOrbita(id) {
      const clave = id + '|' + orbitas.izq + '|' + orbitas.der;
      if (!(clave in orbitaPosible)) orbitaPosible[clave] = calculaOrbita(id);
      return orbitaPosible[clave];
    }
    function calculaOrbita(id) {
      const bo = biblioteca[id].ficha.puertos.find(q => q.cono_tiro);
      return ['izq', 'der'].some(l => abanico(biblioteca, l).some(k => {
        const der = k.dir[0] > 0;
        if (orbitas[der ? 'der' : 'izq']) return false;
        const h = enTraza(k.traza, xCanalDe(der), 0);
        if (!h || h.vel < (bo.vel_tiro || 0)) return false;
        const dl = normAng(angulo(h.dir) - 90);
        return h.p[1] >= tirosF[0] && h.p[1] <= tirosF[1] && dl >= bo.cono_tiro[0] && dl <= bo.cono_tiro[1];
      }));
    }
    // Pasillo de un tiro: la traza desde la franja baja hasta la boca, en cápsulas del radio de la bola. inicio: la
    // bola apoyada en la pala de un flipper lateral, donde empieza el pasillo (la traza empieza a los 0.08 s, y
    // desde una pala abierta a la mesa la bola ya ha recorrido 16–24 cm: tiroDesde, opción abierto).
    function pasilloDe(traza, hit, pb, instancia, inicio = null) {
      const pts = traza.slice(0, hit.i + 1).filter(q => q[1] >= Y_BAJA).filter((q, k, a) => k % 4 === 0 || k === a.length - 1).map(q => [q[0], q[1]]);
      if (inicio) pts.unshift([inicio[0], inicio[1]]);
      pts.push([pb[0], pb[1]]);
      if (pts.length < 2) pts.unshift([traza[0][0], traza[0][1]]);
      const segs = [];
      for (let k = 0; k + 1 < pts.length; k++) segs.push({ a: pts[k], b: pts[k + 1], r: R, instancia });
      return segs;
    }
    // ¿Qué tapa el pasillo? Huellas (salvo la zona baja y los módulos excluidos: el del que sale el tiro y, si ya está
    // puesto, su blanco), muros del marco y tramos a ras de suelo (z < 0.05) o guías; null si nada.
    function pasilloTapado(pasillo, ...excluidos) {
      if (pasillo.some(sg => colocados.some(o => o !== zb && !excluidos.includes(o.id) && G.capsulaCortaPoligono(sg.a, sg.b, sg.r, o.huella)))) return 'pasillo';
      if (pasillo.some(sg => murosMarco().some(w => G.distSegmentos2(sg.a, sg.b, w.a, w.b) < sg.r + w.grosor / 2))) return 'pasillo contra el marco';
      for (const t of tramosM) for (const p of t.puntos) {
        if ((t.tipo === 'guia_suelo' || p[2] < 0.05) && pasillo.some(sg => G.distPuntoSegmento2([p[0], p[1]], sg.a, sg.b) < sg.r + 0.022)) return 'pasillo bajo el tramo ' + t.id;
      }
      return null;
    }
    // Una propuesta de tiro desde la fuente f = { clave: el flipper, rayos: su abanico, rango(id): [y0, y1]
    // de la boca del blanco, orbitas: si puede apuntar a una órbita, excluir: el módulo del que sale, reserva: sin
    // el blanco reservado al flipper superior, inicio(d): en un flipper lateral, la bola apoyada en su pala }.
    // Con un spinner delante, el spinner recibe el tiro y el blanco va detrás, con la boca en su salida.
    function propuesta(f) {
      const nota = m => anota(f.excluir ? '[' + f.clave + '] ' + m : m);
      const libres = tipos.filter(id => puede(id) && (clase(id) !== 'orbita' || (f.orbitas && hayOrbita(id))) && f.rango(id)[0] <= f.rango(id)[1] && !(f.reserva && reservado(id)));
      if (!libres.length) { nota('tiro: ningún blanco libre'); return null; }
      const id = r.elegirPeso(libres, k => biblioteca[k].ficha.peso * (PESO_BLANCO[k] ? PESO_BLANCO[k](M.fx, M.fy) : 1));
      const ficha = biblioteca[id].ficha;
      const boca = ficha.puertos.find(q => q.cono_tiro && q.sentido !== 'salida');
      const rayo = r.elegir(f.rayos);
      let ins, hit, vel, sp = null, bf = boca;
      if (clase(id) === 'orbita') {
        // pegada a la pared del lado al que va la bola, con giro 0; solo «y» es libre
        const der = rayo.dir[0] > 0;
        if (orbitas[der ? 'der' : 'izq']) { nota('tiro órbita: lado ocupado'); return null; }
        const xCanal = xCanalDe(der);
        hit = enTraza(rayo.traza, xCanal, 0);
        if (!hit || !(hit.p[1] >= tirosF[0] && hit.p[1] <= tirosF[1])) { nota('tiro órbita: fuera de la franja'); return null; }
        const delta = normAng(angulo(hit.dir) - 90);
        if (delta < boca.cono_tiro[0] || delta > boca.cono_tiro[1]) { nota('tiro órbita: fuera del cono'); return null; }
        ins = { id: '', modulo: id, pos: [xCanal - (der ? -1 : 1) * boca.pos[0], hit.p[1] - boca.pos[1]], giro: 0, espejo: der };
        vel = hit.vel;
      } else {
        if (puede('spinner') && r.siguiente() < P_SPINNER) { sp = biblioteca.spinner.ficha; bf = sp.puertos.find(q => q.cono_tiro); }
        const fr = sp || ficha, [y0, y1] = f.rango(id), y1b = y1 - (sp ? LARGO_SPINNER : 0);
        if (y0 > y1b) { nota('tiro ' + id + ': no hay sitio por encima'); return null; }
        hit = enTraza(rayo.traza, r.entre(y0, y1b));
        if (!hit) { nota('tiro ' + id + ': no llega'); return null; }
        const espejo = fr.espejable ? r.siguiente() < 0.5 : false;
        const cono = espejo ? [-bf.cono_tiro[1], -bf.cono_tiro[0]] : bf.cono_tiro;
        const delta = r.entre(cono[0] * FRAC_CONO, cono[1] * FRAC_CONO);
        const dirL = espejo ? [-bf.dir[0], bf.dir[1]] : [bf.dir[0], bf.dir[1]];
        const giro = Math.round(normAng(angulo(hit.dir) + delta - angulo(dirL)));
        if (giro < fr.giro[0] || giro > fr.giro[1] || giro < ficha.giro[0] || giro > ficha.giro[1]) { nota('tiro ' + id + ': giro'); return null; }
        const posL = G.rot2(espejo ? [-bf.pos[0], bf.pos[1]] : [bf.pos[0], bf.pos[1]], giro);
        ins = { id: '', modulo: sp ? 'spinner' : id, pos: [hit.p[0] - posL[0], hit.p[1] - posL[1]], giro, espejo };
        vel = hit.vel;
        if (sp) {
          if (hit.vel < (bf.vel_tiro || 0)) { nota('tiro spinner: lento'); return null; }
          // a lo largo del spinner la bola sube LARGO_SPINNER (por la energía de una bola que rueda) y el
          // spinner la frena (PB.fisica.SPINNER.perdida)
          const sube = LARGO_SPINNER * Math.cos(giro * Math.PI / 180) * Math.sin(PB.fisica.PENDIENTE * Math.PI / 180);
          vel = Math.sqrt(Math.max(0, hit.vel * hit.vel - (10 / 7) * PB.fisica.G * sube)) * (1 - PB.fisica.SPINNER.perdida);
        }
      }
      if (vel < (boca.vel_tiro || 0)) { nota('tiro ' + id + ': lento'); return null; }
      ins.pos = ins.pos.map(v => Math.round(v * 1e5) / 1e5);
      ins.id = ins.modulo + '_' + ((cuenta[ins.modulo] || 0) + 1);
      const c = colocar(ins);
      const pb = puertoDe(c, bf.id).pos;
      let par = null;
      if (sp) {
        // el blanco, con la boca en la salida del spinner y el mismo giro
        const espejo = ficha.espejable ? r.siguiente() < 0.5 : false;
        const sal = puertoDe(c, 'salida').pos, pl = G.rot2(espejo ? [-boca.pos[0], boca.pos[1]] : [boca.pos[0], boca.pos[1]], ins.giro);
        const ins2 = { id: id + '_' + ((cuenta[id] || 0) + 1), modulo: id, pos: [sal[0] - pl[0], sal[1] - pl[1]].map(v => Math.round(v * 1e5) / 1e5), giro: ins.giro, espejo };
        par = { ins: ins2, c: colocar(ins2), acople: { id: 'ac_' + ins.id, desde: { instancia: ins.id, puerto: 'salida' }, hasta: { instancia: ins2.id, puerto: boca.id } } };
      }
      const pasillo = pasilloDe(rayo.traza, hit, pb, ins.id, f.inicio ? f.inicio(rayo.d) : null);
      // el spinner y su blanco se tocan a propósito: cada uno se comprueba contra lo que ya hay
      for (const k of par ? [c, par.c] : [c]) {
        if (!huellaValida(k, { pegada: clase(id) === 'orbita' })) { nota('tiro ' + id + ': huella'); return null; }
        if (!libreDeTramos(k)) { nota('tiro ' + id + ': bajo un tramo'); return null; }
      }
      const tapa = pasilloTapado(pasillo, f.excluir);
      if (tapa) { nota('tiro ' + id + ': ' + tapa); return null; }
      return { ins, c, par, pasillo, tiro: { instancia: ins.id, puerto: bf.id, flipper: f.clave, d: rayo.d }, y: pb[1], vel };
    }
    // Añade a la mesa una propuesta elegida; devuelve el índice del tiro.
    function anadirTiro(pr) {
      for (const [ins, c] of [[pr.ins, pr.c]].concat(pr.par ? [[pr.par.ins, pr.par.c]] : [])) {
        instancias.push(ins); colocados.push(c); cuenta[ins.modulo] = (cuenta[ins.modulo] || 0) + 1;
      }
      if (pr.par) acoples.push(pr.par.acople);
      pasillos.push(...pr.pasillo); tiros.push(pr.tiro); velTiros.push(pr.vel);
      if (clase(pr.ins.modulo) === 'orbita') orbitas[pr.ins.espejo ? 'der' : 'izq'] = true;
      return tiros.length - 1;
    }
    const bocaF = [tirosF[0] + 0.04, tirosF[1] - 0.02];   // la boca del blanco de un tiro de abajo, en la franja de tiros
    for (let i = 0; i < nTiros; i++) {
      const validas = [];
      for (let intento = 0; intento < MAX_INTENTOS_TIRO && validas.length < 6; intento++) {
        // flippers alternos en la primera mitad de los intentos; después, cualquiera, y sin la reserva para
        // el flipper superior si aún no hay ninguna propuesta
        const mitad = intento < MAX_INTENTOS_TIRO / 2;
        const lado = mitad ? (i % 2 === 0 ? primerLado : otroLado) : r.elegir(['izq', 'der']);
        const pr = propuesta({ clave: lado, rayos: abanico(biblioteca, lado), rango: () => bocaF, orbitas: true, excluir: null, reserva: mitad || validas.length > 0 });
        if (pr) validas.push(pr);
      }
      if (!validas.length) return { fallo: 'tiro ' + (i + 1) };
      anadirTiro(r.elegirPeso(validas, v => Math.pow(0.05 + v.y - tirosF[0], 2)));
    }
    // Tiro propio de un flipper de módulo (travesías §8.1): lo pide el constructor de cadenas al colocar un
    // flipper superior. Apunta a un blanco por encima del cajón (nunca a una órbita: el marco ya está
    // hecho), con la boca dentro de las franjas del blanco. Lo añade a la mesa y devuelve su índice, o −1.
    // reserva: sin quedarse el blanco reservado al flipper superior (reservado), como los tiros de abajo; la
    // piden los flippers laterales, que se colocan antes que él (flippers laterales §4). abierto: la pala está
    // abierta a la mesa (el flipper lateral) y el pasillo empieza en la bola apoyada en ella (pasilloDe; medido en
    // la tarea 2: sin ello, 12 de 43 tiros de laterales salían tapados por un blanco, el ojo o la diana). En el
    // flipper superior, no: su pala va en la jaula, junto al final de la rampa que la alimenta, y con el pasillo
    // desde la pala casi todos sus tiros quedaban «bajo un tramo» (ninguno en 40 candidatas ×1,5).
    function tiroDesde(c, { reserva = false, abierto = false } = {}) {
      const ins = instancias.find(x => x.id === c.id);
      const fl = biblioteca[ins.modulo].ficha.activos.find(a => a.tipo === 'flipper');
      const techo = Math.max(...c.huella.map(p => p[1]));
      const rango = id => {
        const ys = biblioteca[id].ficha.franjas.map(k => M.franjas[k]).flat();
        return [Math.max(techo + BOCA_SOBRE_FLIPPER, Math.min(...ys) + 0.04), Math.min(Math.max(...ys) - 0.02, med.centroArco[1] + BOCA_SOBRE_ARCO)];
      };
      const pala = c.flippers.find(x => x.id === fl.id);
      const f = { clave: c.id + ':' + fl.id, rayos: rayosDe(biblioteca, ins), rango, orbitas: false, excluir: c.id, reserva, inicio: abierto ? d => bolaEnPala(pala, d) : null };
      const validas = [];
      for (let intento = 0; intento < INTENTOS_FUENTE && validas.length < 3; intento++) {
        const pr = propuesta(f);
        if (pr) validas.push(pr);
      }
      if (!validas.length) { anota('tiro de ' + f.clave + ': ningún blanco'); return -1; }
      return anadirTiro(r.elegirPeso(validas, v => Math.pow(0.05 + v.y - techo, 2)));
    }

    // Coloca un módulo nuevo con la entrada `puerto` donde baja la bola que llega por el arco (travesías
    // §6.1, §8.4): en un punto de una traza del primer grupo en el que la bola baja, con la entrada girada
    // hacia ella. Vale si de cada grupo {trazas, minimo} entran al menos `minimo` trazas: cruzan la entrada
    // hacia dentro a menos de `semiancho` de su centro, a menos de `angMax` grados de su dirección y a no
    // más de `velMax`, y su recorrido por la mesa hasta allí no toca huellas ni tramos a ras de suelo.
    // Devuelve { ins, c, pasillo } (el pasillo: esos recorridos, para que nada se ponga luego en medio) sin
    // añadir nada a la mesa, o null.
    function bajoCaida(modulo, grupos, { puerto, semiancho, angMax, velMax, intentos = 30 }) {
      const ficha = biblioteca[modulo].ficha, ent = ficha.puertos.find(q => q.id === puerto);
      const ys = ficha.franjas.map(k => M.franjas[k]).flat(), yMin = Math.min(...ys), yMax = Math.max(...ys);
      const enMesa = (q, inset) => dentroConvexo([q], M.zonaLibre, inset);
      // giro con el que la entrada mira hacia la bola que llega con velocidad (vx, vy): el de la ficha más
      // cercano, si la bola entra a no más de GIRO_HOLGURA de frente; null si no
      function giroHacia(vx, vy, espejo) {
        const dirL = espejo ? [-ent.dir[0], ent.dir[1]] : [ent.dir[0], ent.dir[1]];
        const giro = Math.round(normAng(angulo([vx, vy]) - angulo(dirL)));
        const g = Math.min(ficha.giro[1], Math.max(ficha.giro[0], giro));
        return Math.abs(giro - g) > GIRO_HOLGURA ? null : g;
      }
      // recorrido de cada traza por la mesa (segmentos entre puntos dentro de la zona libre) y el primero
      // que toca una huella o un tramo bajo (hasta: el índice del primer punto que ya no vale)
      const bajos = tramosM.flatMap(t => t.puntos.filter(p => t.tipo === 'guia_suelo' || p[2] < 0.05));
      const vuelos = new Map();
      for (const g of grupos) for (const t of g.trazas) {
        const segs = [];
        for (let i = 1; i < t.length; i++) {
          const a = t[i - 1], b = t[i];
          if (!enMesa(a, R + 0.004) || !enMesa(b, R + 0.004)) continue;
          const sg = { a: [a[0], a[1]], b: [b[0], b[1]], r: R, i };
          const tapa = colocados.some(o => o !== zb && (o.nivel === 'aire'
            ? o.apoyos.some(ap => G.distPuntoSegmento2(ap.c, sg.a, sg.b) < ap.r + R + 0.003)
            : G.capsulaCortaPoligono(sg.a, sg.b, R + 0.002, o.huella))) || bajos.some(p => G.distPuntoSegmento2([p[0], p[1]], sg.a, sg.b) < R + 0.022);
          if (tapa) { sg.tapa = true; segs.push(sg); break; }
          segs.push(sg);
        }
        vuelos.set(t, { segs, hasta: segs.length && segs[segs.length - 1].tapa ? segs[segs.length - 1].i - 1 : t.length });
      }
      // puntos en los que la bola baja antes de tocar nada, con la huella del módulo (girado hacia ella) en
      // su franja y en la zona libre, y por donde pasan (en una celda de 3 cm o sus vecinas) al menos tantas
      // trazas libres del primer grupo como pide; se elige con peso el número de trazas al cuadrado
      const CELDA = 0.03, celda = q => Math.floor(q[0] / CELDA) + ',' + Math.floor(q[1] / CELDA);
      const pasan = new Map();
      grupos[0].trazas.forEach((t, j) => { for (let i = 0; i < vuelos.get(t).hasta; i++) {
        const k = celda(t[i]);
        if (!pasan.has(k)) pasan.set(k, new Set());
        pasan.get(k).add(j);
      } });
      const densidad = q => {
        const cx = Math.floor(q[0] / CELDA), cy = Math.floor(q[1] / CELDA), js = new Set();
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of pasan.get((cx + a) + ',' + (cy + b)) || []) js.add(j);
        return js.size;
      };
      const puntos = [];
      for (const t of grupos[0].trazas) for (let i = 0; i < vuelos.get(t).hasta; i++) {
        const q = t[i];
        if (!(q[3] < -0.1 && q[1] > yMin && q[1] < yMax && enMesa(q, 0.03))) continue;
        const giro = giroHacia(q[2], q[3], false);
        if (giro === null) continue;
        const hv = ficha.huella.poligono.map(v => G.add2([q[0], q[1]], G.rot2([v[0] - ent.pos[0], v[1] - ent.pos[1]], giro)));
        if (!hv.every(p => p[1] > yMin && p[1] < yMax) || !dentroConvexo(hv, M.zonaLibre, ficha.huella.margen)) continue;
        const n = densidad(q);
        if (n >= grupos[0].minimo) puntos.push({ q, n });
      }
      if (!puntos.length) { anota('bajo el arco: ' + modulo + ' no cabe'); return null; }
      // segmentos del recorrido de t hasta cruzar la entrada E (normal hacia dentro n), o null si no entra
      function entra(t, E, n) {
        const lat = [-n[1], n[0]], cos = Math.cos(angMax * Math.PI / 180);
        for (let i = 1; i < t.length; i++) {
          const a = t[i - 1], b = t[i];
          const sa = (a[0] - E[0]) * n[0] + (a[1] - E[1]) * n[1], sb = (b[0] - E[0]) * n[0] + (b[1] - E[1]) * n[1];
          if (!(sa < 0 && sb >= 0)) continue;
          const u = -sa / (sb - sa), x = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
          if (Math.abs((x[0] - E[0]) * lat[0] + (x[1] - E[1]) * lat[1]) > semiancho) continue;
          const v = Math.hypot(b[2], b[3]);
          if (v > velMax || (b[2] * n[0] + b[3] * n[1]) / v < cos) return null;
          const segs = vuelos.get(t).segs.filter(sg => sg.i < i);
          if (segs.some(sg => sg.tapa)) return null;
          // en cápsulas de unos 3 cm, cortadas donde la bola toca una pared
          const out = [];
          let ini = null;
          segs.forEach((sg, k) => {
            if (!ini) ini = sg.a;
            const sigue = k + 1 < segs.length && segs[k + 1].i === sg.i + 1;
            if (!sigue || Math.hypot(sg.b[0] - ini[0], sg.b[1] - ini[1]) >= 0.03) { out.push({ a: ini, b: sg.b, r: R }); ini = sigue ? sg.b : null; }
          });
          return out.concat([{ a: [a[0], a[1]], b: x, r: R }]);
        }
        return null;
      }
      for (let intento = 0; intento < intentos; intento++) {
        const q = r.elegirPeso(puntos, p => p.n * p.n).q;
        const espejo = ficha.espejable ? r.siguiente() < 0.5 : false;
        const giro = giroHacia(q[2], q[3], espejo);
        if (giro === null) { anota('bajo el arco ' + modulo + ': giro'); continue; }
        const pl = G.rot2(espejo ? [-ent.pos[0], ent.pos[1]] : [ent.pos[0], ent.pos[1]], giro);
        const ins = { id: modulo + '_' + ((cuenta[modulo] || 0) + 1), modulo, pos: [q[0] - pl[0], q[1] - pl[1]].map(v => Math.round(v * 1e5) / 1e5), giro, espejo };
        const c = colocar(ins);
        if (c.huella.some(p => p[1] < yMin - 1e-9 || p[1] > yMax + 1e-9)) { anota('bajo el arco ' + modulo + ': fuera de su franja'); continue; }
        if (!huellaValida(c) || !libreDeTramos(c)) continue;
        const E = puertoDe(c, puerto), n = G.norm2([E.dir[0], E.dir[1]]);
        const pasillo = [];
        const entran = grupos.map(g => g.trazas.filter(t => { const s = entra(t, E.pos, n); if (s) pasillo.push(...s); return !!s; }).length);
        if (grupos.every((g, k) => entran[k] >= g.minimo)) return { ins, c, pasillo: pasillo.map(sg => Object.assign(sg, { instancia: c.id })) };
        anota('bajo el arco ' + modulo + ': entran ' + entran.join('/'));
      }
      anota('bajo el arco: ' + modulo + ' no cabe');
      return null;
    }
    // Unas calles bajo el extremo del arco al que llega una órbita (lo usa el constructor de cadenas).
    const callesBajoArco = extremo => bajoCaida('calles_superiores', [{ trazas: caidas(biblioteca, M.fx, M.fy, orbitas, 'arco_' + extremo), minimo: CALLES.minimos.arco }], CALLES);

    // La cadena cad del tiro k, como la sigue la prueba, en la mesa tal como va (sin el relleno) con los tramos
    // extra: el constructor solo propone las caídas y las travesías por el arco que la física cumple (tarea 13).
    const cumple = (k, cad, extra, posiciones) => PB.genPrueba.probarTiro({ fx: M.fx, fy: M.fy, orbitas, instancias, tramos: tramosM.concat(extra), tiros, acoples,
      cadenas: [Object.assign({ tiro: k }, cad)] }, k, biblioteca, posiciones).ok;

    // Flippers laterales (flippers laterales §7.2, §7.3; tarea 6b). Guarda cómo está la mesa y devuelve cómo volver a ello.
    const listas = [instancias, colocados, tiros, velTiros, pasillos, acoples];
    function foto() {
      const copias = listas.map(l => l.slice()), cuentas = Object.assign({}, cuenta);
      return () => {
        listas.forEach((l, i) => l.splice(0, l.length, ...copias[i]));
        for (const k of Object.keys(cuenta)) delete cuenta[k];
        Object.assign(cuenta, cuentas);
      };
    }
    // Un lateral pegado a su pared (x = 0 de la ficha en paredIzq o, en espejo, en caraLanzador), a la altura y.
    const xPared = der => der ? med.caraLanzador : med.paredIzq;
    const lateralEn = (der, y) => ({ id: 'flipper_lateral_' + ((cuenta.flipper_lateral || 0) + 1), modulo: 'flipper_lateral',
      pos: [xPared(der), y].map(v => Math.round(v * 1e5) / 1e5), giro: 0, espejo: der });
    function ponLateral(ins, c) { instancias.push(ins); colocados.push(c); cuenta.flipper_lateral = (cuenta.flipper_lateral || 0) + 1; }

    // Un lateral que comparte el blanco de un tiro de abajo (tarea 6b): un agujero o un portal ya sorteado, sin spinner
    // delante y con un solo tiro, se mueve al cruce de un rayo del flipper de abajo del lado contrario y uno del
    // lateral, y recibe los dos. Conserva su módulo y su id; su tiro de abajo cambia de rayo y puede cambiar de flipper.
    // Sin moverlo casi nunca vale: el lateral tira siempre casi por la misma recta (65–71°) y solo le entra al 1 % de los
    // blancos. Las rampas no se comparten: sus rayos (≥ 2 m/s) se cruzan a 40.7° o más, y su cono es de 40° en total.
    // alturas: [y mínima, y máxima] del lateral. true si lo pone; si no, la mesa queda como estaba.
    function lateralCompartido(der, alturas) {
      const pieza = id => instancias.find(i => i.id === id), bocaDe = id => biblioteca[id].ficha.puertos.find(q => q.cono_tiro);
      const movibles = tiros.map((t, j) => j).filter(j => !tiros[j].flipper.includes(':') && clase(pieza(tiros[j].instancia).modulo) === 'captura'
        && tiros.filter(t => t.instancia === tiros[j].instancia).length === 1);
      if (!movibles.length) return false;
      const ladoAbajo = der ? 'izq' : 'der', conTraza = rayos => rayos.filter(k => k.traza.length);
      const lats = conTraza(rayosDe(biblioteca, { modulo: 'flipper_lateral', pos: [xPared(der), 0], giro: 0, espejo: der }))
        .map(l => Object.assign({}, l, { traza: l.previa.concat(l.traza) }));
      const medioCono = id => bocaDe(id).cono_tiro[1] * FRAC_CONO_DOS;   // el cono de un agujero o un portal es simétrico
      const angMax = 2 * Math.max(...movibles.map(j => medioCono(pieza(tiros[j].instancia).modulo)));
      const cruces = crucesConLateral(conTraza(abanico(biblioteca, ladoAbajo)), lats, bocaF, alturas, angMax);
      // El blanco llevado al cruce: la boca en él y un giro al azar con el que entran los dos rayos; null si no lo hay o si
      // alguno llega más lento de lo que pide la boca.
      function movido(viejo, { hk, hl }) {
        const ficha = biblioteca[viejo.modulo].ficha, boca = bocaDe(viejo.modulo), medio = medioCono(viejo.modulo);
        const angs = [hk, hl].map(h => angulo(h.dir) - angulo(boca.dir));
        const g0 = Math.max(ficha.giro[0], Math.max(...angs) - medio), g1 = Math.min(ficha.giro[1], Math.min(...angs) + medio);
        if (g0 > g1 || Math.min(hk.vel, hl.vel) < (boca.vel_tiro || 0)) return null;
        const giro = Math.round(r.entre(g0, g1)), espejo = ficha.espejable ? r.siguiente() < 0.5 : false;
        const pl = G.rot2(espejo ? [-boca.pos[0], boca.pos[1]] : [boca.pos[0], boca.pos[1]], giro);
        return { id: viejo.id, modulo: viejo.modulo, pos: [hk.p[0] - pl[0], hk.p[1] - pl[1]].map(v => Math.round(v * 1e5) / 1e5), giro, espejo };
      }
      // Pone el blanco del tiro j en su sitio nuevo y el lateral con su tiro; false si algo no cabe o la física no cumple
      // alguno de los dos (quien lo llama deshace lo hecho).
      function pon(j, blanco, { k, l, hk, hl, y }) {
        const cb = colocar(blanco), pb = puertoDe(cb, tiros[j].puerto).pos, ins = lateralEn(der, y), c = colocar(ins);
        for (const [lista, nuevo] of [[instancias, blanco], [colocados, cb]]) lista[lista.findIndex(o => o.id === blanco.id)] = nuevo;
        pasillos.splice(0, pasillos.length, ...pasillos.filter(p => p.instancia !== blanco.id));
        if (!huellaValida(cb, { ignorar: [cb.id] }) || !huellaValida(c, { pegada: true })) return false;
        ponLateral(ins, c);
        const traza = l.traza.map(q => [q[0], q[1] + ins.pos[1], q[2], q[3]]);
        const deAbajo = pasilloDe(k.traza, hk, pb, cb.id), suyo = pasilloDe(traza, hl, pb, cb.id, bolaEnPala(c.flippers[0], l.d));
        if (pasilloTapado(deAbajo, cb.id) || pasilloTapado(suyo, cb.id, c.id)) return false;
        pasillos.push(...deAbajo, ...suyo);
        tiros[j] = Object.assign({}, tiros[j], { flipper: ladoAbajo, d: k.d });
        velTiros[j] = hk.vel;
        tiros.push(Object.assign({}, tiros[j], { flipper: ins.id + ':' + l.flipper, d: l.d }));
        velTiros.push(hl.vel);
        return [tiros.length - 1, j].every(n => cumple(n, { pasos: [cb.id], destino: { expulsion: cb.id } }, [], null));
      }
      for (let intento = 0; intento < INTENTOS_COMPARTIR && cruces.length; intento++) {
        const j = r.elegir(movibles), cruce = r.elegir(cruces), blanco = movido(pieza(tiros[j].instancia), cruce);
        if (!blanco) continue;
        const deshacer = foto();
        if (pon(j, blanco, cruce)) return true;
        deshacer();
      }
      return false;
    }

    // Con probabilidad P_LATERALES (opciones.laterales: true, siempre; false, nunca), uno en cada pared sin órbita, en orden al
    // azar, con giro 0 y solo la «y» libre, como las órbitas: su huella, en sus franjas, a su margen por encima del
    // comienzo de la de tiros y de donde la zona libre llega a la pared (el embudo, si lo hay); a la derecha, además,
    // por debajo de ytopLanzador, donde acaba el muro del lanzador (más arriba no hay pared detrás de la guía: medido
    // en la tarea 2 en la 1.25×1.00, ytopLanzador 0.55, de 15 bolas que bajan por la pared llegan a la guía 15 con la
    // huella hasta 0.515, 3 hasta 0.57 y 0 hasta 0.585, sin ningún muro del marco que la corte).
    // Cada uno necesita su tiro propio. Primero, en cualquiera de esas alturas, a un blanco compartido
    // (lateralCompartido). Si no sale, a un blanco nuevo (tiroDesde, sin quedarse el blanco reservado al flipper
    // superior); si no lo hay, se quita todo lo del intento y se prueba otra altura: INTENTOS_LATERAL en la franja de
    // tiros y, si ninguna da tiro, otras tantas en el resto de sus franjas (la alta, por encima de la de tiros: medido en
    // la tarea 6, sin ella las paredes sin órbita con lateral bajan del 77 al 40 % en 1.00×1.25 y del 75 al 50 % en
    // 1.25×1.50). Los tiros quedan en `tiros`, así que el constructor de cadenas les hace la cadena con las de abajo.
    // Medido en la tarea 6b (matriz, 9 tamaños × semillas 1..20), solo con blancos nuevos → compartiendo: los dos
    // laterales en 6 → 26 mesas y alguno en 87 → 122. Las calles superiores de 1.00×1.25 y 1.00×1.50, con 40 semillas, en
    // 0 y 1 → 11 y 9 mesas (sin laterales, 13 y 8): el blanco nuevo de un lateral va arriba y les quita el sitio.
    // La franja alta, medida otra vez compartiendo (tarea 6d, 9 × 120 semillas): con ella, algún lateral en 733 mesas y los
    // dos en 200; sin ella, en 691 y 186. A cambio, las calles de 1.25×1.50 bajan del 18 al 13 %.
    // Ni la altura ni la guía del lateral derecho son distintas de las del izquierdo, aunque con órbita a la izquierda no
    // le llegue ninguno de los lanzamientos de la prueba (sin deflector en ese extremo del arco, bajan todos pegados a la
    // pared izquierda: 51 de 51 mesas): se alimenta de las rampas, los rebotes y los tiros fallados. En partidas simuladas
    // recibe la bola en el 26 % de las vueltas, y el izquierdo en el 27 % (tarea 6d, 240 mesas).
    if (puede('flipper_lateral') && opciones.laterales !== false && (opciones.laterales === true || r.siguiente() < P_LATERALES(M.fx, M.fy))) {
      const fl = biblioteca.flipper_lateral.ficha, hl = fl.huella, ys = hl.poligono.map(p => p[1]);
      const techoFranjas = Math.max(...fl.franjas.map(k => M.franjas[k][1]));
      for (const lado of r.elegir([['izq', 'der'], ['der', 'izq']])) {
        if (orbitas[lado] || !puede('flipper_lateral')) continue;
        const der = lado === 'der', x = xPared(der);
        const yPared = Math.min(...M.zonaLibre.filter(p => Math.abs(p[0] - x) < 1e-9).map(p => p[1]));
        const y0 = Math.max(tirosF[0] + hl.margen, yPared) - Math.min(...ys);
        // más arriba no cabe la boca del blanco de su tiro
        const techoTiro = med.centroArco[1] + BOCA_SOBRE_ARCO - BOCA_SOBRE_FLIPPER;
        const hasta = y => Math.min(der ? Math.min(y, med.ytopLanzador) : y, techoTiro) - Math.max(...ys);
        const y1 = hasta(tirosF[1]), y2 = hasta(techoFranjas), tramosY = [];
        if (y0 <= y1) tramosY.push([y0, y1]);
        if (y2 > Math.max(y0, y1) + 1e-9) tramosY.push([Math.max(y0, y1), y2]);
        if (!tramosY.length) continue;
        if (lateralCompartido(der, [tramosY[0][0], tramosY[tramosY.length - 1][1]])) {
          anota('flipper lateral ' + lado + ': comparte ' + tiros[tiros.length - 1].instancia);
          continue;
        }
        const conBlancoNuevo = ([ya, yb]) => {
          for (let intento = 0; intento < INTENTOS_LATERAL; intento++) {
            const ins = lateralEn(der, r.entre(ya, yb)), c = colocar(ins);
            if (!huellaValida(c, { pegada: true }) || !libreDeTramos(c)) continue;
            const deshacer = foto();
            ponLateral(ins, c);
            if (tiroDesde(c, { reserva: true, abierto: true }) >= 0) return true;
            deshacer();
          }
          return false;
        };
        tramosY.some((tramo, n) => {
          if (n > 0) anota('flipper lateral ' + lado + ': sin tiro en la franja de tiros, prueba la alta');
          return conBlancoNuevo(tramo);
        });
      }
    }

    if (orbitas.izq || orbitas.der) M = PB.marco.construir(fx, fy, { orbitas });

    // Cadenas (§9 paso 2; travesías §8.3)
    const altosLibres = ['retorno_izq_alto', 'retorno_der_alto'];
    const comprobar = t => PB.tramos.comprobar(t, { colocados, tramos: tramosM, marco: M });
    // Un tramo no se comprueba a menos de 0.10 de sus extremos, ni en los últimos FIN_LATERAL si acaba en la llegada
    // de un flipper lateral: va pegado a la pared hasta ella (medido en la tarea 3 de flippers laterales: con 0.10
    // fallaban todas; con 0.20 y CERCA_LATERAL en gen_cadenas, 5 cadenas en el lote y las 5 pasan la prueba).
    const FIN_LATERAL = 0.20;
    function sobreMarcoOk(t) {
      const P = t.puntos;
      const fin = t.hasta && instancias.some(i => i.id === t.hasta.instancia && i.modulo === 'flipper_lateral') ? FIN_LATERAL : 0.10;
      for (const p of P) {
        if (Math.hypot(p[0] - P[0][0], p[1] - P[0][1]) < 0.10 || Math.hypot(p[0] - P[P.length - 1][0], p[1] - P[P.length - 1][1]) < fin) continue;
        if (!interior(p, med, 0.028)) { anota('fuera de la mesa en ' + p.map(v => v.toFixed(3)).join(',')); return false; }
        for (const w of murosMarco()) {
          if (G.distPuntoSegmento2([p[0], p[1]], w.a, w.b) < 0.022 + w.grosor / 2 && p[2] - 0.003 < w.alto + 0.005) { anota('sobre muro ' + JSON.stringify(w.a) + ' en ' + p.map(v => v.toFixed(3)).join(',')); return false; }
        }
      }
      return true;
    }
    const ctx = { M, med, zb, r, anota, pasillos, comprobar, interior };
    // los flippers laterales colocados, con la llegada elevada libre para una cadena (flippers laterales §7.4)
    const lateralesLibres = instancias.filter(i => i.modulo === 'flipper_lateral').map(i => i.id);
    const est = { M, med, zb, r, anota, ctx, biblioteca, colocados, instancias, tramos: tramosM, pasillos, cuenta, altosLibres, lateralesLibres,
      huellaValida, obstaculos, comprobar, sobreMarcoOk, cabe, puede, clase, tiros, velTiros, acoples, tiroDesde, callesBajoArco, cumple };
    const hechas = PB.genCadenas.construir(est, tiros);
    if (hechas.fallo) return { fallo: hechas.fallo };

    // Relleno (§9 paso 3; travesías §8.4): bumpers y diana como en la v1, unas calles superiores donde
    // caen los lanzamientos (si una órbita no las ha puesto ya) y el ojo del foso.
    // las calles, antes que los bumpers, y con un pasillo por donde les llega la bola para que nada se
    // ponga en medio: tienen que recibir alguna bola del lanzador
    if (puede('calles_superiores') && r.siguiente() < P_CALLES) {
      const k = bajoCaida('calles_superiores', [{ trazas: caidas(biblioteca, M.fx, M.fy, orbitas, 'lanzador'), minimo: CALLES.minimos.lanzador }], CALLES);
      if (k) { instancias.push(k.ins); colocados.push(k.c); pasillos.push(...k.pasillo); cuenta.calles_superiores = (cuenta.calles_superiores || 0) + 1; }
    }
    const bumper = biblioteca.bumper ? biblioteca.bumper.ficha : null;
    const nBump = (() => {
      const area = f => areaConvexa(recortarY(PB.marco.construir(f[0], f[1], { orbitas }).zonaLibre, PB.marco.construir(f[0], f[1], {}).franjas.alta[0]));
      return Math.min(6, 3 + Math.max(0, Math.floor((area([M.fx, M.fy]) - area([1, 1])) / 0.04)));
    })();
    const grupos = nBump <= 3 ? [nBump] : nBump === 4 ? [2, 2] : nBump === 5 ? [3, 2] : [3, 3];
    const zonaAlta = recortarY(M.zonaLibre, altaF[0]);
    const bx = zonaAlta.map(p => p[0]), by = zonaAlta.map(p => p[1]);
    let nB = 0;
    function intentaColocar(ins, alturaMax) {
      const c = colocar(ins);
      if (!huellaValida(c)) return null;
      if (!seLibre(c.huella, obstaculos(alturaMax))) return null;
      return c;
    }
    for (const k of grupos) {
      let puestos = 0;
      for (let intento = 0; intento < 40 && puestos < k; intento++) {
        const centro = [r.entre(Math.min(...bx), Math.max(...bx)), r.entre(Math.min(...by), Math.max(...by))];
        if (!G.puntoEnPoligono(centro, zonaAlta)) continue;
        const rot = r.entre(0, 360), rho = k === 3 ? 0.065 : 0.066;
        const nuevos = [];
        for (let j = 0; j < k; j++) {
          const p = G.add2(centro, G.rot2([rho, 0], rot + j * 360 / k));
          const ins = { id: 'bumper_' + (nB + nuevos.length + 1), modulo: 'bumper', pos: p.map(v => Math.round(v * 1e5) / 1e5), giro: Math.round(r.entre(-180, 180)), espejo: false };
          const c = intentaColocar(ins, bumper.altura_max);
          if (!c) break;
          nuevos.push([ins, c]);
          colocados.push(c); // para que el siguiente del grupo respete su margen
        }
        if (nuevos.length === k || (intento >= 20 && nuevos.length >= 1)) {
          for (const [ins] of nuevos) instancias.push(ins);
          nB += nuevos.length; puestos += nuevos.length;
        } else {
          for (const [, c] of nuevos) colocados.splice(colocados.indexOf(c), 1);
        }
      }
    }
    if (nB < 3) return { fallo: 'relleno: ' + nB + ' bumpers' };
    if (biblioteca.diana) {
      const fd = biblioteca.diana.ficha;
      for (let intento = 0; intento < 30; intento++) {
        const ins = { id: 'diana_1', modulo: 'diana', pos: [r.entre(med.paredIzq, med.caraLanzador), r.entre(tirosF[0], tirosF[1])].map(v => Math.round(v * 1e5) / 1e5), giro: Math.round(r.entre(fd.giro[0], fd.giro[1])), espejo: false };
        const c = intentaColocar(ins, fd.altura_max);
        if (c) { instancias.push(ins); colocados.push(c); break; }
      }
    }
    // el ojo del foso: un obstáculo redondo en la franja de tiros, como la diana, y lejos de los bumpers.
    // Medido en la tarea 11: en la franja alta, entre los bumpers, la bola de algunos lanzamientos rebota
    // entre ellos y el ojo más de 8·fy s (tiempo agotado en la prueba).
    if (puede('ojo_foso') && r.siguiente() < P_OJO) {
      const fo = biblioteca.ojo_foso.ficha, bumpers = colocados.filter(c => c.modulo === 'bumper');
      for (let intento = 0; intento < INTENTOS_OJO; intento++) {
        const ins = { id: 'ojo_foso_1', modulo: 'ojo_foso', pos: [r.entre(med.paredIzq, med.caraLanzador), r.entre(tirosF[0], tirosF[1])].map(v => Math.round(v * 1e5) / 1e5), giro: Math.round(r.entre(fo.giro[0], fo.giro[1])), espejo: false };
        const c = intentaColocar(ins, fo.altura_max);
        if (c && bumpers.every(b => G.distanciaPoligonos(c.huella, b.huella) >= OJO_BUMPER)) { instancias.push(ins); colocados.push(c); cuenta.ojo_foso = 1; break; }
      }
    }
    // las piezas que llenan la mesa (gen_adornos.js), con su propio azar
    const adornos = opciones.adornos === false ? [] : PB.genAdornos.poner({ M, r: PB.rng.crear(PB.rng.derivar(semilla, 3000)), biblioteca, colocados, instancias, tramos: tramosM, colocar,
      valida: c => huellaValida(c) && seLibre(c.huella, obstaculos(c.alturaMax)), tramosBien: () => tramosM.every(t => !comprobar(t).length) });
    // los tramos se vuelven a comprobar con el relleno ya puesto
    const aires = colocados.filter(c => c.nivel === 'aire');
    for (const t of tramosM) if (comprobar(t).length || aires.some(a => libreConAire(t, a).length)) return { fallo: 'tramo ' + t.id + ' tras el relleno' };

    const mesa = { codigo: '', norma: PB.norma.VERSION, generador: VERSION, fx: M.fx, fy: M.fy, semilla, variante: 0, tirosQuitados: 0, minima: false, orbitas, instancias, tramos: tramosM, tiros, acoples, cadenas: hechas.cadenas, adornos };
    mesa.codigo = codigo(mesa);
    return mesa;
  }

  const probar = PB.genPrueba.probar;


  // Mesa mínima (§9 paso 5): zona baja y tres bumpers fijos en la franja alta, sin tiros.
  function minima(fx, fy, biblioteca) {
    const M = PB.marco.construir(fx, fy, { orbitas: { izq: false, der: false } });
    const xc = M.medidas.xc, a0 = M.franjas.alta[0];
    const pos = [[xc - 0.07, a0 + 0.12], [xc + 0.07, a0 + 0.12], [xc, a0 + 0.22]];
    const instancias = [Object.assign({}, ZB)].concat(biblioteca.bumper ? pos.map((p, i) => ({ id: 'bumper_' + (i + 1), modulo: 'bumper', pos: p.map(v => Math.round(v * 1e5) / 1e5), giro: 0, espejo: false })) : []);
    const mesa = { codigo: '', norma: PB.norma.VERSION, generador: VERSION, fx: M.fx, fy: M.fy, semilla: 0, variante: 0, tirosQuitados: 0, minima: true, orbitas: { izq: false, der: false }, instancias, tramos: [], tiros: [], acoples: [], cadenas: [], adornos: [] };
    mesa.codigo = codigo(mesa);
    return mesa;
  }

  // Cede el hilo: sin el recorte de 4 ms de setTimeout anidado en el navegador.
  function pausa() {
    if (typeof setImmediate === 'function') return new Promise(r => setImmediate(r));
    if (typeof MessageChannel === 'function') return new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
    return new Promise(r => setTimeout(r, 0));
  }

  // Generación completa (§9 pasos 4–5): variantes de la semilla, quitar tiros y, como red, la mínima.
  const VARIANTES = 20;
  async function pasa(m, biblioteca, solo = null) {
    const it = PB.genPrueba.pasos(m, biblioteca, solo);
    let r;
    while (!(r = it.next()).done) await pausa();
    return r.value;
  }
  // La primera mesa de PB.genAdornos.intentos que pasa la prueba, o null. Para no gastar tiempo:
  // - cada reparto simula antes los lanzamientos que ya han fallado en los anteriores, y solo si los supera pasa la
  //   prueba entera;
  // - en cuanto falla un tiro, o al segundo fallo, se mira la mesa sin adornos: si tampoco pasa, la culpa no es de
  //   ellos y se cambia de candidata.
  async function conAdornos(m, biblioteca) {
    const lista = PB.genAdornos.intentos(m), nada = lista[lista.length - 1], malos = new Set();
    let sinNada = null, fallos = 0;
    const prueba = async q => {
      for (const i of malos) { const r = await pasa(q, biblioteca, i); if (!r.ok) return r; }
      const r = await pasa(q, biblioteca), l = /^lanzamiento (\d+):/.exec(r.motivo || '');
      if (l) malos.add(l[1] - 1);
      return r;
    };
    for (const q of lista) {
      const r = q === nada && sinNada ? sinNada : await prueba(q);
      if (r.ok) return q;
      fallos++;
      if (q !== nada && !sinNada && (fallos >= 2 || /^tiro /.test(r.motivo || ''))) {
        sinNada = await prueba(nada);
        if (!sinNada.ok) return null;
      }
    }
    return null;
  }
  async function generar({ fx, fy, semilla, biblioteca, alProgreso }) {
    const FX = PB.marco.ajustar(fx), FY = PB.marco.ajustar(fy);
    let s = PB.rng.normalizarSemilla(semilla);
    if (s === null) s = Math.floor(Math.random() * 4294967296);
    const aviso = typeof alProgreso === 'function' ? alProgreso : () => {};
    const n0 = TIROS_BASE + Math.round((FX - 1) / 0.25);
    const total = (n0 - 1) * VARIANTES;
    let hechos = 0;
    for (let n = n0; n >= 2; n--) {
      for (let v = 0; v < VARIANTES; v++, hechos++) {
        aviso(hechos / total, n < n0 ? `Probando con ${n} tiros (variante ${v + 1})` : `Probando la variante ${v + 1}`);
        await pausa();
        let m = candidata(FX, FY, v === 0 ? s : PB.rng.derivar(s, v), biblioteca, { tiros: n });
        if (m.fallo) continue;
        m = await conAdornos(m, biblioteca);
        if (!m) continue;
        Object.assign(m, { semilla: s, variante: v, tirosQuitados: n0 - n });
        m.codigo = codigo(m);
        aviso(1, 'Mesa lista');
        return m;
      }
    }
    const m = minima(FX, FY, biblioteca);
    m.semilla = s;
    m.codigo = codigo(m);
    aviso(1, 'Mesa mínima');
    return m;
  }

  PB.generador = { VERSION, TOPES, CABE, TRAVESIAS, P_LATERALES, abanico, abanicoLocal, caidas, candidata, codigo, probar, minima, generar, bolaEnPala };
  if (typeof module !== 'undefined' && module.exports) module.exports = PB.generador;
})();
