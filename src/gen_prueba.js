// Prueba sin dibujar del generador (§9 paso 4; travesías §8.5): tiros que siguen sus cadenas y lanzamientos
// simulados. pasos() cede (yield) cada 5 lanzamientos y tras cada tiro, para que generar() pueda pausar;
// probar() la recorre de una vez. tiro() juzga un tiro; también lo usa depurarTiro (jugar.html).
(function () {
  const PB = globalThis.PB = globalThis.PB || {};
  if (typeof module !== 'undefined' && module.exports) {
    require('./rng.js'); require('./geom.js'); require('./norma.js'); require('./fisica.js'); require('./macizos.js');
    require('./marco.js'); require('./tramos.js'); require('./ensamblar.js');
  }
  // 8 s por lanzamiento por cada ×1 de largo. 20 lanzamientos y no 30: recorte de presupuesto de travesías
  // §8 (tareas 12 y 13). Con la prueba que sigue las cadenas, la mesa más lenta de la matriz pasaba de 3 s: con
  // 30, 5.69 s en la tarea 12; en la 13, ya sin los dos defectos del generador, 2.92 s (sin margen) y, con las
  // frecuencias de §8 ajustadas, 4.01 s.
  const LANZAMIENTOS = 20, T_LANZAMIENTO = 8, T_QUIETA = 2, V_QUIETA = 0.02;
  // Tiros (travesías §8.5): T_TIRO s para recorrer la cadena y llegar a su destino, más T_INTERMEDIO s por
  // cada módulo intermedio. En un destino que no captura la bola, esta tiene que quedarse T_DESTINO s: en
  // juego libre, sin caer a la franja baja; en el flipper superior, al alcance de su pala. En un flipper lateral
  // basta con que pase a su alcance (NODOS_LLEGADA).
  const T_TIRO = 4, T_INTERMEDIO = 2, T_DESTINO = 1.5;
  // Llegada a la pala de un flipper de módulo, por el nodo del sensor que la marca: 'quieta', la bola se queda al
  // alcance de la pala T_DESTINO s (el flipper superior, con la pala en su jaula); 'pasa', queda al alcance de la
  // pala en algún momento de los T_DESTINO s (el flipper lateral, abierto a la mesa: medido en la tarea 1 de
  // flippers laterales, la bola que entra por la guía pasa por la pala entre 0.08 y 0.28 s y sigue hacia abajo).
  const NODOS_LLEGADA = { zona_sup: 'quieta', zona_lat: 'pasa' };
  const DT = 0.01; // avanzar() recorta cada llamada a DT_MAX: se avanza en trozos de 0.01 s
  // Tensión del lanzador en el lanzamiento i (0 … LANZAMIENTOS − 1), de 0.2 a 1. La única fuente: la usan
  // también las caídas del generador (calles del relleno), que tienen que ser lanzamientos de la prueba.
  const tensionLanzamiento = i => 0.2 + 0.8 * i / (LANZAMIENTOS - 1);
  const ENTRADA = new Set(['paso', 'captura', 'giro']);                 // la bola entra en una instancia
  const FUERA = new Set(['perdida', 'caida', 'atasco', 'reposicion']);  // la bola ya no sigue en juego
  const ZONA_ZB = /^zona_(izq|der)$/, RODILLO = /^rodillo_\d+$/;
  const detectores = new WeakMap();
  function detectorDe(e) {
    let d = detectores.get(e);
    if (!d) detectores.set(e, d = PB.macizos.detector(Object.values(e.colocados)));
    return d;
  }

  // Módulos intermedios de una cadena: sus instancias (los pasos pares) menos la primera (el blanco del tiro;
  // con un spinner delante, el spinner, y el blanco de detrás cuenta) y la del destino.
  function intermedios(cad) {
    const ins = cad.pasos.filter((_, i) => i % 2 === 0), fin = cad.destino.instancia || cad.destino.expulsion;
    return ins.length - 1 - (fin && ins.length > 1 && ins[ins.length - 1] === fin ? 1 : 0);
  }
  // Plazo de la cadena cad de la mesa: T_TIRO s, más T_INTERMEDIO s por cada módulo intermedio y por el arco si
  // la cadena lo cruza (la guía de una órbita llega al arco y la cadena sigue, hasta la otra órbita o unas
  // calles superiores). La guía y el arco son pasos de la cadena (§6.1; ruling de la tarea 13): medido en la
  // tarea 12, 13 de 58 órbitas cruzadas llegaban a los flippers entre 6.3 y 9.4 s.
  function plazo(cad, mesa) {
    const alArco = new Set((mesa.tramos || []).filter(t => t.hasta && t.hasta.arco).map(t => t.id));
    const arcos = cad.pasos.filter((id, i) => i + 1 < cad.pasos.length && alArco.has(id)).length;
    return T_TIRO + T_INTERMEDIO * (intermedios(cad) + arcos);
  }

  // Cadenas del tiro k en el orden en que se prueban, en disparos seguidos: las que pasan por un desvío,
  // primero la rama de su posición inicial y después la otra. colocados: los del ensamblado (id → colocado).
  function cadenasDelTiro(mesa, k, colocados) {
    const inicial = c => {
      const id = c.pasos.find(x => colocados[x] && colocados[x].desvios.length);
      return id ? colocados[id].desvios[0].inicial : undefined;
    };
    return (mesa.cadenas || []).filter(c => c.tiro === k).sort((a, b) => (b.rama === inicial(b)) - (a.rama === inicial(a)));
  }

  // Sigue la cadena cad en el mundo del ensamblado e. Recorre sus pasos en orden: de cada instancia, su
  // entrada (un paso, una captura o un giro suyos); de cada tramo, su `fin`; un acople no tiene sensor.
  // Después espera a su destino: la zona de los flippers de abajo; la pala de un flipper de módulo (pasa por un
  // sensor de NODOS_LLEGADA y, según su regla, se queda al alcance de la pala —PB.fisica.alAlcance, la regla del
  // atasco del juego— o queda a su alcance en algún momento); la expulsión de la captura; o, si el destino es el
  // juego libre (una caída, el arco o unas calles), T_DESTINO s en juego sin caer a la franja baja. Devuelve
  // (eventos, t) → true (llegó), false (falla) o null (sigue), con t el tiempo desde el disparo.
  function seguidor(mesa, cad, e) {
    const tramos = new Set((mesa.tramos || []).map(x => x.id)), acoples = new Set((mesa.acoples || []).map(a => a.id));
    const P = cad.pasos, D = cad.destino, bola = e.mundo.bola, yBaja = e.marco.franjas.baja[1], limite = plazo(cad, mesa);
    const pala = D.instancia && D.instancia !== 'zb' ? Object.values(e.flippers).find(f => f.instancia === D.instancia) : null;
    const libre = !D.instancia && !D.expulsion;
    const es = (id, ev) => ev.instancia === id && (tramos.has(id) ? ev.tipo === 'paso' && ev.nodo === 'fin' : ENTRADA.has(ev.tipo));
    const llega = ev => D.instancia === 'zb' ? ev.tipo === 'paso' && ev.instancia === 'zb' && ZONA_ZB.test(ev.nodo)
      : D.instancia ? ev.tipo === 'paso' && ev.instancia === D.instancia && ev.nodo in NODOS_LLEGADA
      : !!D.expulsion && ev.tipo === 'expulsion' && ev.instancia === D.expulsion;
    // desde: cuándo llegó al destino (en el juego libre, cuándo acabó el último paso); regla: la del sensor por el
    // que llegó a una pala
    let i = 0, desde = null, regla = null;
    const salta = () => { while (i < P.length && acoples.has(P[i])) i++; };
    salta();
    return (eventos, t) => {
      for (const ev of eventos) {
        if (FUERA.has(ev.tipo)) return false;
        if (i < P.length && es(P[i], ev)) { i++; salta(); if (i === P.length && libre) desde = t; }
        if (i === P.length && desde === null && llega(ev)) { if (!pala) return true; desde = t; regla = NODOS_LLEGADA[ev.nodo]; }
      }
      if (desde === null) return t < limite - 1e-9 ? null : false;
      const espera = t - desde < T_DESTINO - 1e-9;
      if (regla === 'pasa') return PB.fisica.alAlcance(pala, bola.p) ? true : espera ? null : false;
      if (libre ? bola.p[1] < yBaja : !PB.fisica.alAlcance(pala, bola.p)) return false;
      return espera ? null : true;
    };
  }

  // Un disparo desde la pala de clave a distancia d en la mesa de e, ya preparada, siguiendo la cadena cad.
  // Vigila los macizos (bola dentro de un sólido). Devuelve { ok, dentro?, eventos }.
  function disparo(mesa, cad, e, avanzar, clave, d, conEventos) {
    const w = e.mundo, f = e.flippers[clave], eventos = [], dentroDe = detectorDe(e);
    if (!f) return { ok: false, eventos };
    w.ponerBola(PB.generador.bolaEnPala(f, d), [0, 0, 0]);
    // se pulsan todos los flippers del mando de f, así se dispara como en el juego (juego.js:48): con uno de
    // abajo sube también el lateral de su lado (flippers laterales §7.2) y, con el derecho, el flipper superior;
    // con un lateral o el flipper superior, también los de abajo
    const mando = e.porMando[f.mando] || [f];
    for (const g of mando) g.pulsar(true);
    const sigue = seguidor(mesa, cad, e);
    for (let k = 0; ; k++) {
      if (k === 30) for (const g of mando) g.pulsar(false);
      const ins = dentroDe(w.bola.p);
      if (ins) return { ok: false, dentro: ins, eventos };
      const evs = avanzar(DT);
      if (conEventos) eventos.push(...evs);
      const r = sigue(evs, (k + 1) * DT);
      if (r !== null) return { ok: r, eventos };
    }
  }

  // Prueba el tiro k: un disparo desde la pala por cada cadena del tiro, en su orden (cadenasDelTiro), cada
  // uno a d y, si no sale, a d − 0.005 y d + 0.005. Un desvío no vuelve a su posición entre disparos: el
  // segundo empieza con la que dejó el primero, así que solo sigue la otra rama si el desvío cambió.
  // preparar() deja una mesa lista para un disparo (bola fuera, flippers sueltos, asentada) y devuelve
  // { e, avanzar }: su ensamblado y la función que avanza su tiempo. Devuelve { ok, cadenas: [{ rama, ok }],
  // eventos (los del último intento de cada disparo, si conEventos), dentro (el macizo en el que entró la
  // bola, si entró) }. Un tiro sin cadenas no vale. posiciones ({ id: 'a' | 'b' }), si se dan, sustituyen a las
  // posiciones iniciales de esos desvíos (el generador prueba así una sola rama).
  function tiro(mesa, k, preparar, conEventos = false, posiciones = null) {
    const t = mesa.tiros[k], res = { ok: false, cadenas: [], eventos: [], dentro: null };
    let listo = preparar();
    const cs = cadenasDelTiro(mesa, k, listo.e.colocados);
    let desvios = {};   // posiciones de los desvíos al empezar el disparo: al principio, las iniciales
    for (const c of Object.values(listo.e.colocados)) for (const d of c.desvios) desvios[d.id] = d.inicial;
    Object.assign(desvios, posiciones);
    for (const cad of cs) {
      let ok = false, evs = [];
      for (const d of [t.d, t.d - 0.005, t.d + 0.005]) {
        const { e, avanzar } = listo || preparar();
        listo = null;
        for (const id of Object.keys(desvios)) if (e.mundo.desvios[id]) e.mundo.desvios[id].posicion = desvios[id];
        const r = disparo(mesa, cad, e, avanzar, t.flipper, d, conEventos);
        evs = r.eventos;
        if (r.dentro) { res.dentro = r.dentro; break; }
        if (r.ok) { ok = true; desvios = Object.fromEntries(Object.entries(e.mundo.desvios).map(([id, x]) => [id, x.posicion])); break; }
      }
      res.eventos.push(...evs);
      res.cadenas.push({ rama: cad.rama, ok });
      if (!ok) break;
    }
    for (const cad of cs.slice(res.cadenas.length)) res.cadenas.push({ rama: cad.rama, ok: false });
    res.ok = cs.length > 0 && res.cadenas.every(c => c.ok);
    return res;
  }
  // preparar() de tiro() para el ensamblado e: quita la bola, suelta los flippers y deja asentar la mesa.
  function preparador(e) {
    const w = e.mundo;
    return () => {
      w.quitarBola();
      for (const f of Object.values(e.flippers)) f.pulsar(false);
      for (let k = 0; k < 20; k++) w.avanzar(DT);
      return { e, avanzar: dt => w.avanzar(dt) };
    };
  }
  // tiro() del tiro k en la mesa ensamblada con la biblioteca. El generador juzga así una cadena antes de
  // proponerla (tarea 13), en la mesa tal como va.
  const probarTiro = (mesa, k, biblioteca, posiciones = null) => tiro(mesa, k, preparador(PB.ensamblar.mundo(mesa, biblioteca)), false, posiciones);

  // Generador de la prueba: cede (yield) cada 5 lanzamientos y tras cada tiro, para que generar()
  // pueda pausar; probar() lo recorre de una vez. Se para en el primer fallo.
  // Con `solo` (índice), simula únicamente ese lanzamiento: un filtro rápido de generar(), no la prueba.
  function* pasos(mesa, biblioteca, solo = null) {
    const e = PB.ensamblar.mundo(mesa, biblioteca), w = e.mundo, med = e.marco.medidas;
    const dentroDe = detectorDe(e);
    const res = { ok: false, lanzamientos: { ok: 0, total: LANZAMIENTOS, enFlipper: 0, alAlcance: {} }, tiros: [] };
    const palas = Object.values(e.flippers).filter(f => f.instancia !== 'zb');
    // Juego libre en los flippers laterales (flippers laterales §7.5): alAlcance['<instancia>:lat'], cuántos
    // lanzamientos pasan al alcance de su pala (cada uno, como mucho una vez por pala). Es una medida para la matriz
    // (tests/matriz.lento.js), no un filtro: no cambia `ok`.
    const laterales = palas.filter(f => e.colocados[f.instancia].modulo === 'flipper_lateral');
    for (const f of laterales) res.lanzamientos.alAlcance[f.clave] = 0;
    const preparar = preparador(e);

    // Tiros: cada uno tiene que recorrer sus cadenas (tiro()).
    for (let k = 0; solo === null && k < mesa.tiros.length; k++) {
      const r = tiro(mesa, k, preparar);
      if (r.dentro) { res.motivo = 'bola dentro de ' + r.dentro; return res; }
      res.tiros.push({ instancia: mesa.tiros[k].instancia, ok: r.ok, cadenas: r.cadenas });
      if (!r.ok) { res.motivo = 'tiro ' + mesa.tiros[k].instancia; return res; }
      yield;
    }

    // Lanzamientos: deben bajar a la zona baja (fuera del carril), caer, entrar en un scoop o quedar
    // quietos al alcance de la pala de un flipper superior (PB.fisica.alAlcance, la regla del atasco del
    // juego). Si la mesa tiene calles superiores, alguno tiene que pasar por un rodillo suyo.
    const tMax = T_LANZAMIENTO * mesa.fy, yBaja = e.marco.franjas.baja[1];
    const calles = new Set(Object.values(e.colocados).filter(c => c.modulo === 'calles_superiores').map(c => c.id));
    let enCalles = false;
    for (let i = solo === null ? 0 : solo; i < (solo === null ? LANZAMIENTOS : solo + 1); i++) {
      preparar();
      w.ponerBola(med.reposoBola, [0, PB.marco.velocidadLanzador(tensionLanzamiento(i)), 0]);
      let fin = null, quieta = 0;
      const vistos = new Set();   // palas de laterales a cuyo alcance ya ha pasado este lanzamiento
      for (let k = 0; k < tMax / DT && !fin; k++) {
        const ins = dentroDe(w.bola.p);
        if (ins) { res.motivo = 'bola dentro de ' + ins; return res; }
        for (const ev of w.avanzar(DT)) {
          if (ev.tipo === 'perdida') fin = 'perdida';
          else if (ev.tipo === 'caida' || ev.tipo === 'captura' || (ev.tipo === 'paso' && ev.instancia === 'zb')) fin = fin || 'bien';
          else if (ev.tipo === 'paso' && calles.has(ev.instancia) && RODILLO.test(ev.nodo)) enCalles = true;
        }
        const v = w.bola.v, p = w.bola.p;
        for (const f of laterales) if (!vistos.has(f) && PB.fisica.alAlcance(f, p)) { vistos.add(f); res.lanzamientos.alAlcance[f.clave]++; }
        if (!fin && w.bola.activa && p[1] < yBaja && p[0] < med.caraLanzador) fin = 'bien';
        quieta = !w.bola.capturada && Math.hypot(v[0], v[1], v[2]) < V_QUIETA ? quieta + DT : 0;
        if (!fin && quieta > T_QUIETA) {
          if (palas.some(f => PB.fisica.alAlcance(f, p))) { fin = 'bien'; res.lanzamientos.enFlipper++; }
          else fin = 'quieta en ' + w.bola.p.slice(0, 2).map(x => x.toFixed(3)).join(',');
        }
      }
      if (fin !== 'bien') { res.motivo = 'lanzamiento ' + (i + 1) + ': ' + (fin || 'tiempo agotado'); return res; }
      res.lanzamientos.ok++;
      if (i % 5 === 4) yield;
    }
    if (solo === null && calles.size && !enCalles) { res.motivo = 'calles sin bola'; return res; }
    res.ok = true;
    return res;
  }

  function probar(mesa, biblioteca) {
    const it = pasos(mesa, biblioteca);
    let r;
    while (!(r = it.next()).done);
    return r.value;
  }

  PB.genPrueba = { LANZAMIENTOS, T_TIRO, T_INTERMEDIO, T_DESTINO, NODOS_LLEGADA, DT, tensionLanzamiento, intermedios, plazo, cadenasDelTiro, tiro, probarTiro, pasos, probar };
  if (typeof module !== 'undefined' && module.exports) module.exports = PB.genPrueba;
})();
