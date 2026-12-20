// Constructor de cadenas del generador v2 (travesías §6.1, §8.3). Desde la salida de cada blanco elige
// el siguiente paso —un destino final de la v1 (retorno alto de la zona baja, del mismo lado o del
// contrario, o una caída en la franja alta) o un receptor, un módulo con una entrada elevada (§6.6)—, lo
// coloca y traza el tramo. Según su entrada y sus salidas, el receptor termina la cadena (entrada
// `final`, como la llegada alta del flipper superior), la termina expulsando la bola (una captura, como
// la boca del monstruo) o es intermedio y cada salida abre una rama (el desvío: ramas a y b).
// Reglas de §6.1: cada puerto en un solo tramo, ningún módulo dos veces en una cadena (los receptores se
// colocan nuevos y la zona baja solo recibe, así que no hay ciclos) y como mucho MAX_INTERMEDIOS.
// Módulos en el aire (§6.2): sus apoyos son su huella en el suelo; su huella se comprueba contra los
// tramos (por encima como sobre cualquier módulo, por debajo con la separación de un cruce) y contra
// los otros módulos en el aire, y un módulo de suelo solo cabe debajo si deja la altura libre de un tramo.
// Tarea 11: un tiro puede ir a un spinner acoplado delante de su blanco (la cadena empieza por el spinner
// y el acople); la cadena de una órbita sigue por el arco (§6.1); y un módulo con flipper (el flipper
// superior) es fuente: al colocarlo se le busca un tiro propio con su cadena, o no se coloca.
(function () {
  const PB = globalThis.PB = globalThis.PB || {};
  if (typeof module !== 'undefined' && module.exports) {
    require('./rng.js'); require('./geom.js'); require('./norma.js'); require('./fisica.js'); require('./tramos.js'); require('./gen_trazados.js');
  }
  const G = PB.geom;
  const { rampaARetorno, rampaACaida, rampaAPuerto, guiaOrbita, bajadaOrbita, angulo, puertoDe, pendiente } = PB.genTrazados;
  const RAD = Math.PI / 180;
  const h2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  const MAX_INTERMEDIOS = 3;
  const INTENTOS_RECEPTOR = 14;      // colocaciones de un receptor para una salida
  const INTENTOS_INTERMEDIO = 4;     // de ellas, cuántas pueden llegar a probar las ramas de un intermedio
  const INTENTOS_TRAMO = 2;          // retorno o caída: con la meseta alta y, si ya hay rampas, la baja
  const GIRO_INTERMEDIO = 120;       // lo más que gira en total el tramo que lleva a un intermedio
  // Un receptor que termina la cadena (final o captura) se busca hacia el centro de sus franjas: la dirección
  // de la salida a ese punto ± HACIA_CENTRO grados. Tarea 13: en cualquier dirección, la mayoría de las
  // colocaciones caían fuera de la mesa (con 60 candidatas 1.5×1.5, la boca del monstruo salía en 6).
  const HACIA_CENTRO = 60;
  // Velocidad mínima de la bola en la boca del tiro para que la cadena pase por un intermedio: tiene que
  // subir a la altura del desvío, cruzarlo y seguir cuesta arriba por una de sus salidas. Medido con 41
  // desvíos (tarea 10): por debajo de 2.3 m/s la bola se queda en el desvío o en su salida a menudo; desde
  // 2.3 m/s lo cruza. Tras un intermedio la velocidad ya no se conoce y no se encadena otro.
  const V_INTERMEDIO = 2.3;
  // Caminos (rampa recta, curva, en S y puente de alambre): sin desvío que cruzar, basta con que la bola suba a 80–100 mm
  // y no se pare en ellos.
  const V_CAMINO = { rampa_recta: 1.8, rampa_curva: 1.8, rampa_s: 1.8, puente_alambre: 1.9, alambre_curva: 1.9, alambre_bajada: 1.9, rampa_horquilla: 2.0 };
  // Salida llana (las del desvío): la bola sale cuesta arriba por la mesa (inclinada 6.5°) y a veces
  // despacio; en un tramo largo se para, y si llega rápida a una curva trepa por la pared y sale volando.
  // De ella solo sale una caída (el recto corto de rampaACaida), y el tramo no puede subir, en altura
  // real, más de SUBIDA_LLANA: el recto más largo, 0.16 m cuesta arriba, sube 0.16·sin 6.5° ≈ 0.018 m.
  // Medido en la tarea 10 siguiendo las cadenas: desde el desvío llegan 8/8 caídas; 0/1 retornos, 0/3
  // llegadas al flipper superior y 1/3 capturas (la boca del monstruo).
  const SUBIDA_LLANA = 0.02;
  const llana = sal => pendiente(sal.dir) < 1e-6;
  function subidaReal(tr) {
    const a = PB.fisica.PENDIENTE * RAD, s = Math.sin(a), c = Math.cos(a);
    const h = p => p[1] * s + p[2] * c, h0 = h(tr.puntos[0]);
    return Math.max(...tr.puntos.map(p => h(p) - h0));
  }
  // Rampa que sale del blanco: la bola llega con la velocidad del tiro y, si entra muy rápida en una curva,
  // trepa por la pared y sale volando. Velocidad prevista por la energía (bola que rueda: v² = v0² −
  // (10/7)·g·Δh, con Δh la subida real con la mesa inclinada) y aceleración lateral v²·|dθ/ds| en cada
  // punto. Medido en la tarea 10 (395 tiros de rampa, mesas ×1.25 y ×1.5): hasta 175 m/s² el tiro de
  // prueba acierta el 97 % de las veces (264/272); por encima, el 73 % (90/123).
  const A_LATERAL_MAX = 175;
  function aceleracionLateral(tr, v0) {
    const a = PB.fisica.PENDIENTE * RAD, s = Math.sin(a), c = Math.cos(a), P = tr.puntos;
    const h = p => p[1] * s + p[2] * c;
    let max = 0;
    for (let i = 1; i + 1 < P.length; i++) {
      const v2 = v0 * v0 - (10 / 7) * PB.fisica.G * (h(P[i]) - h(P[0]));
      if (v2 <= 0) break;
      let da = Math.atan2(P[i + 1][1] - P[i][1], P[i + 1][0] - P[i][0]) - Math.atan2(P[i][1] - P[i - 1][1], P[i][0] - P[i - 1][0]);
      da = ((da + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
      const ds = (h2(P[i + 1], P[i]) + h2(P[i], P[i - 1])) / 2;
      if (ds > 1e-9) max = Math.max(max, v2 * Math.abs(da) / ds);
    }
    return max;
  }
  // Peso de cada clase de paso al ordenar las opciones de una salida (decisión del constructor, §11).
  // En el extremo del arco sin órbita: unas calles superiores o el deflector (la bola queda libre). Tarea 13,
  // para las frecuencias de §8: el retorno al otro lado (alambre que cruza) de 1 a 5, el receptor final
  // (flipper superior) de 1.2 a 3 y la captura (boca del monstruo) de 1.2 a 3. La llegada elevada de un flipper
  // lateral ya colocado (flippers laterales §7.4), como el receptor final: 3 (bajarlo a 1 o casi a 0 no devuelve
  // alambres que cruzan: 7 de 120 mesas 1.25×1.00, y con 3, 6).
  // Los laterales se llevan rampas que antes cruzaban o iban a un desvío, y estos dos pesos se lo devuelven (tarea 6d,
  // 320 semillas por tamaño): el retorno al otro lado, de 5 a 15 (en 1.25×1.25 cruza un alambre en el 12 % de las
  // mesas en vez del 10 %), y el intermedio (desvío), de 3 a 6 (en 1.50×1.50, en el 14 % en vez del 9.7 %).
  // Donde cabe la boca del monstruo, el retorno al otro lado se queda en 5: allí no hace falta, y con 15 la boca baja del
  // 16 al 13 % y el desvío del 14 al 11 %.
  // El bloqueo elevado es pequeño y cabe casi siempre: con el peso entero le quitaba el sitio al desvío de rampa
  // (en 1.5×1.5, de 21 a 8 mesas de cada 100).
  // v5 (más caminos): de 0.25 a 0.6, con el bloqueo permitido desde 1.20×1.15; en 108 mesas, bloqueos 9 → 19 y desvío 3 → 2.
  const PESO_MODULO = { bloqueo_elevado: 0.6, rampa_recta: 0.25, rampa_curva: 0.25, rampa_s: 0.25, puente_alambre: 0.25,
    alambre_curva: 0.25, alambre_bajada: 0.25, rampa_horquilla: 0.25 };
  const PESO = { retorno: 1, cruza: 15, cruza_con_boca: 5, caida: 0.5, final: 3, captura: 3, intermedio: 6, calles: 1.2, deflector: 1, lateral: 3 };
  // La llegada elevada de un flipper lateral está a 0.0225 de su pared y se llega a ella por una recta de alambre de
  // 0.12 paralela a la pared, precedida por un arco de radio 0.075 que baja pegado a ella. rampaAPuerto deja pasar
  // junto a las paredes solo los puntos a menos de `cerca` de la entrada (0.12 por defecto) y sobreMarcoOk del
  // generador no comprueba los últimos 0.10 del tramo: medido en la tarea 3 de flippers laterales (lote de las
  // pruebas, 9 tamaños × semillas 1..10, laterales siempre intentados), con 0.12/0.10 fallaban 56 de 56 llegadas (el
  // arco pasa a 0.025–0.034 de la pared y a 0.14–0.16 de la entrada); con 0.195 (la recta más el radio del arco) y
  // 0.20, 5 cadenas llegan a un lateral y las 5 mesas pasan la prueba.
  const CERCA_LATERAL = 0.195;
  const ANCHO_TRAMO = 0.022;         // medio ancho de una rampa con sus paredes, más holgura
  const ANCHO_GUIA = 0.06;           // de la guía de suelo al otro lado de su canal

  // ---------------------------------------------------------------- módulos en el aire
  // ¿Puede el módulo de suelo g estar junto a (o debajo de) el módulo en el aire a? Los apoyos de a, a la
  // distancia de paso de la bola de la huella de g; si las huellas se pisan, g cabe por debajo de a.
  function sueloBajoAire(g, a) {
    for (const ap of a.apoyos) if (G.distSegmentoPoligono(ap.c, ap.c, g.huella) < ap.r + g.margen - 1e-9) return false;
    if (G.distanciaPoligonos(a.huella, g.huella) < 0.005 && a.zBase - 0.003 < g.alturaMax + 0.005 - 1e-9) return false;
    return true;
  }
  // Errores del tramo t frente al módulo en el aire a: bajo su huella, por encima (como sobre cualquier
  // módulo) o por debajo con la separación vertical de un cruce; junto a un apoyo, por encima de él. No
  // cuenta el extremo por el que el tramo se une a a.
  function libreConAire(t, a) {
    const P = t.puntos, n = P.length, R = PB.tramos.REGLAS;
    const sep = t.tipo === 'guia_suelo' ? R.sepGuia : R.sepCruce;
    const unidos = [];
    if (t.desde && t.desde.instancia === a.id) unidos.push(P[0]);
    if (t.hasta && t.hasta.instancia === a.id) unidos.push(P[n - 1]);
    const ancho = t.tipo === 'guia_suelo' ? ANCHO_GUIA : ANCHO_TRAMO - 0.001;
    for (const p of P) {
      for (const ap of a.apoyos) {
        if (h2(p, ap.c) < ancho + ap.r + 0.003 && p[2] - 0.003 < a.zBase - 0.003 - 1e-9) return [`${t.id} choca con un apoyo de ${a.id}`];
      }
      if (unidos.some(q => h2(p, q) < R.cerca)) continue;
      if (G.distSegmentoPoligono(p, p, a.huella) >= ANCHO_TRAMO) continue;
      if (p[2] - 0.003 >= a.alturaMax + 0.005 - 1e-9 || a.zBase - p[2] >= sep - 1e-9) continue;
      return [`${t.id} pasa a z ${p[2].toFixed(3)} bajo ${a.id}`];
    }
    return [];
  }
  // Huella, o apoyos de un módulo en el aire, libres de los obstáculos de suelo (cápsulas {a, b, r}).
  const seLibre = (poly, obst) => obst.every(o => !G.capsulaCortaPoligono(o.a, o.b, o.r, poly));
  const apoyosLibres = (c, obst) => c.apoyos.every(ap => obst.every(o => G.distPuntoSegmento2(ap.c, o.a, o.b) >= o.r + ap.r + 0.003));
  // Tramos que ya estaban: la altura libre sobre un módulo recién colocado (la regla de PB.tramos.comprobar
  // para una sola huella) y, si está en el aire, libreConAire.
  function tramosSobre(c, tramos) {
    const R = PB.tramos.REGLAS;
    for (const t of tramos) {
      if (c.nivel === 'aire') { if (libreConAire(t, c).length) return false; continue; }
      const P = t.puntos, n = P.length, hace = Math.max(R.libre, (c.alturaMax || 0) + 0.005);
      for (const p of P) {
        if (h2(p, P[0]) <= R.cerca || h2(p, P[n - 1]) <= R.cerca || !G.puntoEnPoligono([p[0], p[1]], c.huella)) continue;
        if (t.tipo === 'guia_suelo' || p[2] - 0.003 < hace - 1e-9) return false;
      }
    }
    return true;
  }

  // ---------------------------------------------------------------- fuentes
  // Un módulo con flipper (el flipper superior) es fuente de tiros (travesías §8.1). Su giro va en pasos
  // de 10° dentro de los de su ficha, para que su abanico se simule una vez por giro (abanicoLocal).
  const esFuente = ficha => (ficha.activos || []).some(a => a.tipo === 'flipper');
  function girosFuente(ficha) {
    const out = [];
    for (let g = Math.ceil(ficha.giro[0] / 10) * 10; g <= ficha.giro[1]; g += 10) out.push(g);
    return out;
  }

  // ---------------------------------------------------------------- receptores
  // Papel de un módulo en una cadena, por su ficha: null si no recibe bolas de una rampa (§6.6: una
  // entrada elevada es una entrada de z > 0 de tipo rampa o alambre); 'final' si esa entrada es `final`;
  // 'captura' si captura la bola y la expulsa; 'intermedio' si sus salidas siguen la cadena.
  function papel(ficha) {
    if (ficha.clase === 'marco') return null;
    const e = entradaElevada(ficha);
    if (!e) return null;
    if (e.final) return 'final';
    if ((ficha.colisionadores || []).some(k => k.forma === 'sensor' && k.captura)) return 'captura';
    return ficha.puertos.some(q => q.sentido === 'salida') ? 'intermedio' : null;
  }
  const entradaElevada = ficha => ficha.puertos.find(q => q.sentido === 'entrada' && q.pos[2] > 0 && (q.tipo === 'rampa' || q.tipo === 'alambre'));
  // Rama de una salida de un módulo con desvío: la letra de la salida (salida_a → 'a').
  const ramaDe = (c, sal) => (c.desvios && c.desvios.length ? sal.id.replace(/^salida_/, '') : undefined);
  // Salidas por las que sigue la bola (en un intermedio, todas; ordenadas para que la semilla mande).
  const salidasDe = c => c.puertos.filter(q => q.sentido === 'salida').sort((a, b) => (a.id < b.id ? -1 : 1));
  // Pasillo de la expulsión de una captura: 0.2 desde su puerto de expulsión, en su dirección.
  const LARGO_EXPULSION = 0.2;
  function pasilloExpulsion(c) {
    const R = PB.fisica.R_BOLA;
    return c.colisionadores.filter(k => k.forma === 'sensor' && k.captura).slice(0, 1).map(k => {
      const d = G.norm2([k.captura.dir[0], k.captura.dir[1]]), a = [k.captura.pos[0], k.captura.pos[1]];
      return { a, b: [a[0] + d[0] * LARGO_EXPULSION, a[1] + d[1] * LARGO_EXPULSION], r: R, instancia: c.id };
    });
  }
  const idTramo = (c, sal) => 'tr_' + c.id + (salidasDe(c).length > 1 ? '_' + sal.id.replace(/^salida_/, '') : '');

  // ---------------------------------------------------------------- constructor
  // est: estado de la ronda del generador, que este constructor amplía (colocados, instancias, tramos,
  // cuenta, altosLibres, lateralesLibres): { M, med, zb, r, anota, ctx, biblioteca, colocados, instancias, tramos,
  // pasillos, cuenta, altosLibres, lateralesLibres, huellaValida, obstaculos, comprobar, sobreMarcoOk, cabe, puede,
  // clase, tiros, velTiros, acoples, tiroDesde, callesBajoArco }. lateralesLibres: los ids de los flippers laterales
  // colocados cuya llegada elevada no ha recibido aún ninguna cadena. cabe(modulo) dice si puede salir en una mesa de
  // este tamaño (CABE del generador), y puede(modulo), si además cabe uno más (TOPES);
  // clase(modulo), la clase de blanco; velTiros[k], la velocidad de la bola en la boca del blanco del tiro
  // k; acoples, los puertos unidos sin tramo (el spinner y su blanco). tiroDesde(c) añade un tiro desde el
  // flipper del módulo c y devuelve su índice (−1 si no hay ninguno); callesBajoArco(extremo) busca dónde
  // poner unas calles superiores bajo ese extremo del arco ({ ins, c, pasillo } o null); cumple(k, cadena,
  // extra, posiciones), si el tiro k recorre esa cadena ({ pasos, destino }) en la mesa tal como va, con los
  // tramos extra, como en la prueba (posiciones: las de los desvíos al empezar, { id: rama }). Devuelve
  // { cadenas } o { fallo }.
  function construir(est, tiros) {
    const { r, anota, ctx, colocados, instancias, tramos, cuenta, altosLibres, pasillos } = est;
    const velTiros = est.velTiros || [], acoples = est.acoples || [], lateralesLibres = est.lateralesLibres || [];
    const cadenas = [];
    const marca = () => ({ c: colocados.length, i: instancias.length, t: tramos.length, p: pasillos.length, cuenta: Object.assign({}, cuenta), altos: altosLibres.slice(),
      lats: lateralesLibres.slice(), k: tiros.length, v: velTiros.length, a: acoples.length, cad: cadenas.length });
    const vuelve = m => {
      colocados.length = m.c; instancias.length = m.i; tramos.length = m.t; pasillos.length = m.p;
      for (const k of Object.keys(cuenta)) delete cuenta[k];
      Object.assign(cuenta, m.cuenta);
      altosLibres.length = 0; altosLibres.push(...m.altos);
      lateralesLibres.length = 0; lateralesLibres.push(...m.lats);
      tiros.length = m.k; velTiros.length = m.v; acoples.length = m.a; cadenas.length = m.cad;
    };
    const aires = () => colocados.filter(c => c.nivel === 'aire');
    // Todas las comprobaciones de un tramo nuevo (las de la v1 más las de los módulos en el aire).
    // vel: la velocidad de la bola en la boca del tiro si el tramo sale del blanco; null si no se conoce.
    function tramoValido(tr, origen, vel = null) {
      if (tr.tipo !== 'guia_suelo' && !est.sobreMarcoOk(tr)) { anota('tramo ' + tr.id + ': fuera de la mesa o sobre un muro'); return false; }
      const errs = est.comprobar(tr);
      for (const a of aires()) errs.push(...libreConAire(tr, a));
      if (errs.length) { anota('tramo ' + tr.id + ': ' + errs.join('; ')); return false; }
      if (tr.tipo === 'rampa' && llana(puertoDe(origen, tr.desde.puerto)) && subidaReal(tr) > SUBIDA_LLANA) { anota('tramo ' + tr.id + ': sale llano y sube por la mesa'); return false; }
      if (vel && tr.tipo === 'rampa' && aceleracionLateral(tr, vel) > A_LATERAL_MAX) { anota('tramo ' + tr.id + ': la bola entra demasiado rápida en una curva'); return false; }
      const bajo = tr.puntos.filter(p => p[2] < 0.05);
      if (pasillos.some(pa => pa.instancia !== origen.id && bajo.some(p => G.distPuntoSegmento2([p[0], p[1]], pa.a, pa.b) < pa.r + 0.022))) { anota('tramo ' + tr.id + ': corta un pasillo'); return false; }
      return true;
    }
    const otraRampa = () => tramos.some(t => t.tipo === 'rampa');
    const pesoCruza = est.cabe('boca_monstruo') ? PESO.cruza_con_boca : PESO.cruza;

    // Opciones para una salida de rampa, en un orden al azar ponderado por PESO. vel: la velocidad de la
    // bola en la boca del tiro si la salida es la del blanco; null si no se conoce. k: el tiro de la cadena.
    function opciones(sal, nInter, vel, k) {
      const out = [], esLlana = llana(sal);
      const cerca = esLlana ? [] : altosLibres.slice().sort((a, b) => Math.abs(puertoDe(est.zb, a).pos[0] - sal.pos[0]) - Math.abs(puertoDe(est.zb, b).pos[0] - sal.pos[0]));
      cerca.forEach((pu, k) => out.push({ tipo: 'retorno', puerto: pu, peso: k === 0 ? PESO.retorno : pesoCruza }));
      out.push({ tipo: 'caida', peso: PESO.caida });
      // la llegada elevada de un flipper lateral libre (flippers laterales §7.4), salvo la del que dispara el tiro k
      // (su clave es '<id>:<flipper>')
      if (!esLlana) for (const id of lateralesLibres) if (tiros[k].flipper.split(':')[0] !== id) out.push({ tipo: 'lateral', instancia: id, peso: PESO.lateral });
      for (const id of Object.keys(est.biblioteca).sort()) {
        // los flippers laterales no son receptores: solo los coloca el generador, pegados a su pared (flippers
        // laterales §7.2)
        if (id === 'flipper_lateral') continue;
        const f = est.biblioteca[id].ficha, p = papel(f);
        if (!p || !est.puede(id) || esLlana) continue;
        if (p === 'intermedio' && (nInter >= MAX_INTERMEDIOS || !(vel >= (V_CAMINO[id] || V_INTERMEDIO)))) continue;
        out.push({ tipo: 'receptor', modulo: id, papel: p, peso: PESO[p] * (PESO_MODULO[id] || 1) });
      }
      const orden = [];
      while (out.length) { const o = r.elegirPeso(out, x => x.peso); orden.push(o); out.splice(out.indexOf(o), 1); }
      return orden;
    }

    // Sigue la cadena del tiro k desde la salida sal del módulo colocado origen; previos: los pasos de la cadena
    // hasta origen (incluido). Devuelve la lista de colas [{ pasos, destino, rama? }] (una por rama) o null; si
    // falla, deja el estado como estaba.
    function seguir(origen, sal, nInter, vel, k, previos) {
      for (const op of opciones(sal, nInter, vel, k)) {
        const res = op.tipo === 'receptor' ? conReceptor(origen, sal, nInter, op, vel, k, previos) : aDestino(origen, sal, op, vel, k, previos);
        if (res) return res;
      }
      anota('salida ' + origen.id + ':' + sal.id + ': ningún paso cabe');
      return null;
    }
    // Un destino final: un retorno alto de la zona baja, una caída o la llegada elevada de un flipper lateral ya
    // colocado (flippers laterales §7.4).
    function aDestino(origen, sal, op, vel, k, previos) {
      for (let intento = 0; intento < INTENTOS_TRAMO; intento++) {
        const ztop = otraRampa() && intento % 2 === 1 ? 0.07 : 0.11;
        let tr;
        if (op.tipo === 'retorno') tr = rampaARetorno(ctx, origen, sal, op.puerto, ztop);
        else if (op.tipo === 'lateral') tr = rampaAPuerto(ctx, origen, sal, Object.assign({ instancia: op.instancia }, puertoDe(colocados.find(x => x.id === op.instancia), 'llegada_alta')), ztop, { cerca: CERCA_LATERAL });
        else tr = rampaACaida(ctx, origen, sal);
        if (!tr) continue;
        tr.id = idTramo(origen, sal);
        if (!tramoValido(tr, origen, vel)) continue;
        // la bola que cae no puede caer encima de un módulo
        const E = tr.hasta.caida;
        if (E && colocados.some(o => o.id !== 'zb' && G.distSegmentoPoligono(E, E, o.huella) < 0.035)) { anota('caída de ' + tr.id + ': sobre un módulo'); continue; }
        // El tiro tiene que recorrer la cadena hasta su destino, como pide la prueba (en un desvío, por la rama
        // de esta salida): en una caída, hasta el final del tramo y quedar en juego; en un retorno, hasta los
        // flippers. Medido en la tarea 12: 20 de 53 caídas lanzaban la bola por encima del arco o de una pared,
        // porque la rampa aún sube donde acaba; en la 13, 5 de 21 retornos al otro lado no llegaban.
        const cola = op.tipo === 'retorno' ? { pasos: [tr.id, 'zb'], destino: { instancia: 'zb', puerto: op.puerto } }
          : op.tipo === 'lateral' ? { pasos: [tr.id, op.instancia], destino: { instancia: op.instancia, puerto: 'llegada_alta' } }
          : { pasos: [tr.id], destino: { caida: E } };
        if (est.cumple) {
          const d = origen.desvios && origen.desvios[0], posiciones = d ? { [d.id]: ramaDe(origen, sal) } : null;
          if (!est.cumple(k, { pasos: [...previos, ...cola.pasos], destino: cola.destino }, [tr], posiciones)) { anota('tramo ' + tr.id + ': la bola no llega o sale de la mesa'); continue; }
        }
        tramos.push(tr);
        if (op.tipo === 'retorno') altosLibres.splice(altosLibres.indexOf(op.puerto), 1);
        if (op.tipo === 'lateral') lateralesLibres.splice(lateralesLibres.indexOf(op.instancia), 1);
        return [cola];
      }
      return null;
    }
    // Coloca un receptor nuevo para la salida sal y traza el tramo hasta su entrada elevada.
    function conReceptor(origen, sal, nInter, op, vel, k, previos) {
      const { ficha, info } = est.biblioteca[op.modulo];
      const ent = entradaElevada(ficha);
      const { M, med } = est;
      const ys = ficha.franjas.map(k => M.franjas[k]).flat();
      const yMin = Math.min(...ys), yMax = Math.max(...ys);
      let ramas = 0;
      const hs = angulo(sal.dir);
      for (let intento = 0; intento < INTENTOS_RECEPTOR && ramas < INTENTOS_INTERMEDIO; intento++) {
        const espejo = ficha.espejable ? r.siguiente() < 0.5 : false;
        let giro, d, th;
        if (op.papel === 'intermedio') {
          // en línea: la entrada, delante de la salida y casi en su dirección, para que la bola llegue
          // con velocidad (tiene que cruzar el módulo y seguir por sus salidas)
          d = r.entre(0.3, 0.45); th = hs + r.entre(-40, 40);
          const dirL = espejo ? [-ent.dir[0], ent.dir[1]] : [ent.dir[0], ent.dir[1]];
          giro = Math.round(th + r.entre(-25, 25) - angulo(dirL));
          giro = ((giro + 180) % 360 + 360) % 360 - 180;
          if (giro < ficha.giro[0] || giro > ficha.giro[1]) continue;
        } else {
          // la entrada, a 0.18–0.55 de la salida, hacia el centro de sus franjas (HACIA_CENTRO); el giro, al
          // azar (en una fuente, en pasos de 10°)
          giro = esFuente(ficha) ? r.elegir(girosFuente(ficha)) : Math.round(r.entre(ficha.giro[0], ficha.giro[1]));
          d = r.entre(0.18, 0.55);
          th = angulo([med.xc - sal.pos[0], (yMin + yMax) / 2 - sal.pos[1]]) + r.entre(-HACIA_CENTRO, HACIA_CENTRO);
        }
        const T0 = [sal.pos[0] + d * Math.cos(th * RAD), sal.pos[1] + d * Math.sin(th * RAD)];
        const pl = G.rot2(espejo ? [-ent.pos[0], ent.pos[1]] : [ent.pos[0], ent.pos[1]], giro);
        const ins = { id: op.modulo + '_' + ((cuenta[op.modulo] || 0) + 1), modulo: op.modulo, pos: [T0[0] - pl[0], T0[1] - pl[1]].map(v => Math.round(v * 1e5) / 1e5), giro, espejo };
        if (ins.pos[1] < yMin || ins.pos[1] > yMax || ins.pos[0] < med.paredIzq || ins.pos[0] > med.caraLanzador) continue;
        const c = PB.norma.colocar(ficha, info, ins, ins.id);
        // huella en su franja, dentro de la mesa y libre (si está en el aire, sus apoyos)
        if (c.huella.some(p => p[1] < yMin - 1e-9 || p[1] > yMax + 1e-9)) continue;
        if (!est.huellaValida(c)) continue;
        if (c.nivel === 'aire' ? !apoyosLibres(c, est.obstaculos(c.zBase)) : !seLibre(c.huella, est.obstaculos(c.alturaMax))) { anota('receptor ' + c.id + ': sobre un tramo o un pasillo'); continue; }
        if (!tramosSobre(c, tramos)) { anota('receptor ' + c.id + ': bajo un tramo'); continue; }
        const m = marca();
        colocados.push(c); instancias.push(ins); cuenta[op.modulo] = (cuenta[op.modulo] || 0) + 1;
        const T = Object.assign({ instancia: c.id }, puertoDe(c, ent.id));
        const ztop = otraRampa() && intento % 2 === 1 ? 0.07 : 0.11;
        const tr = rampaAPuerto(ctx, origen, sal, T, ztop, op.papel === 'intermedio' ? { giroMax: GIRO_INTERMEDIO } : {});
        if (tr) tr.id = idTramo(origen, sal);
        if (!tr || !tramoValido(tr, origen, vel)) { vuelve(m); continue; }
        tramos.push(tr);
        if (op.papel === 'final') {
          // una fuente (el flipper superior) tiene que tener su tiro propio
          if (esFuente(ficha) && !fuenteNueva(c)) { vuelve(m); continue; }
          return [{ pasos: [tr.id, c.id], destino: { instancia: c.id, puerto: T.id } }];
        }
        if (op.papel === 'captura') {
          // la salida de la expulsión, libre: un pasillo para que el relleno no ponga delante nada que
          // devuelva la bola a la boca (la bola daría vueltas sola entre las dos piezas)
          const pasillo = pasilloExpulsion(c);
          if (colocados.some(o => o !== c && o.nivel !== 'aire' && o.id !== 'zb' && pasillo.some(pa => G.capsulaCortaPoligono(pa.a, pa.b, pa.r, o.huella)))) { anota('receptor ' + c.id + ': expulsión tapada'); vuelve(m); continue; }
          pasillos.push(...pasillo);
          return [{ pasos: [tr.id, c.id], destino: { expulsion: c.id } }];
        }
        // intermedio: cada salida, una rama
        ramas++;
        const colas = [];
        let bien = true;
        for (const s of salidasDe(c)) {
          const sub = seguir(c, s, nInter + 1, null, k, [...previos, tr.id, c.id]);
          if (!sub) { bien = false; break; }
          const rama = ramaDe(c, s);
          for (const k of sub) colas.push(Object.assign({ pasos: [tr.id, c.id, ...k.pasos], destino: k.destino }, k.rama || rama ? { rama: k.rama || rama } : {}));
        }
        if (bien) return colas;
        vuelve(m);
      }
      return null;
    }

    // La cadena (o dos, si pasa por un desvío) del tiro k; null si se pudo, o el motivo del fallo. Un tiro
    // a un spinner acoplado sigue por el acople hasta su blanco. Un tiro a un blanco que ya recibe otro (el de un flipper
    // lateral que lo comparte, tarea 6b) sigue las cadenas del primero: la salida del blanco es una sola.
    const porArco = [];   // cadenas de órbita, que siguen por el arco al final
    function cadenaDe(k) {
      const t = tiros[k], base = { tiro: k, fuente: t.flipper }, antes = [];
      const primero = tiros.findIndex(q => q.instancia === t.instancia);
      if (primero < k) { cadenas.push(...cadenas.filter(c => c.tiro === primero).map(c => Object.assign({}, c, base))); return null; }
      let c = colocados.find(x => x.id === t.instancia), boca = t.puerto;
      const ac = acoples.find(a => a.desde.instancia === c.id);
      if (ac) { antes.push(c.id, ac.id); c = colocados.find(x => x.id === ac.hasta.instancia); boca = ac.hasta.puerto; }
      if (est.clase(c.modulo) === 'orbita') {
        // la bajada (para la bola que baja por esta órbita) y la guía hasta el arco
        const baja = bajadaOrbita(ctx, c, puertoDe(c, boca));
        if (!baja || aires().some(a => libreConAire(baja, a).length)) return 'bajada de ' + c.id;
        tramos.push(baja);
        const sal = c.puertos.find(q => q.sentido === 'ambos' && q.id !== boca);
        const guia = guiaOrbita(ctx, c, sal);
        if (!tramoValido(guia, c)) return 'retorno de ' + c.id;
        tramos.push(guia);
        const cad = Object.assign(base, { pasos: [...antes, c.id, guia.id], destino: { libre: 'arco' } });
        cadenas.push(cad);
        porArco.push({ cad, guia });
        return null;
      }
      if (est.clase(c.modulo) === 'captura') {
        cadenas.push(Object.assign(base, { pasos: [...antes, c.id], destino: { expulsion: c.id } }));
        return null;
      }
      const sal = c.puertos.find(q => q.sentido === 'salida' && q.id !== boca);
      const colas = seguir(c, sal, 0, velTiros[k] === undefined ? null : velTiros[k], k, [...antes, c.id]);
      if (!colas) return 'retorno de ' + c.id;
      for (const cola of colas) cadenas.push(Object.assign({}, base, cola.rama ? { rama: cola.rama } : {}, { pasos: [...antes, c.id, ...cola.pasos], destino: cola.destino }));
      return null;
    }
    // El módulo c, recién colocado, es una fuente: su tiro propio y la cadena de ese tiro. false si no hay
    // (quien lo llama vuelve atrás).
    function fuenteNueva(c) {
      if (!est.tiroDesde) return true;
      const k = est.tiroDesde(c);
      if (k < 0) return false;
      const fallo = cadenaDe(k);
      if (fallo) { anota('fuente ' + c.id + ': ' + fallo); return false; }
      return true;
    }
    // La órbita sigue por el arco hasta el otro extremo (§6.1). Si allí hay otra órbita, la bola baja por
    // ella y por su bajada hasta el inlane. Si no, choca con el deflector y queda libre, salvo que debajo
    // se coloquen unas calles superiores (la cadena acaba en ellas, en juego libre). La llegada de suelo
    // del flipper superior no es destino: medido en la tarea 11, su boca de 0.024 no recoge la bola del
    // arco (0 de 100 candidatas sin límite de tamaño) y donde cabe el flipper (×1.4 o más) no hay órbitas.
    // Las dos, solo si la física las cumple (est.cumple): medido en la tarea 13, 3 de 58 órbitas cruzadas no
    // llegaban a los flippers (la bola sale de la bajada hacia dentro y rebota en la punta del tirachinas), y
    // 3 de 7 cadenas a unas calles bajo el arco no entraban en ellas. Devuelve el motivo del fallo o null.
    function seguirArco({ cad, guia }) {
      const otro = guia.hasta.arco === 'izq' ? 'der' : 'izq';
      const cumple = (pasos, destino) => !est.cumple || est.cumple(cad.tiro, { pasos, destino }, [], null);
      if (est.M.orbitas[otro]) {
        const baja = tramos.find(t => t.hasta.instancia === 'zb' && t.hasta.puerto === 'retorno_' + otro + '_lateral');
        const pasos = [...cad.pasos, baja.desde.instancia, baja.id, 'zb'], destino = { instancia: 'zb', puerto: baja.hasta.puerto };
        if (!cumple(pasos, destino)) { anota('órbita cruzada ' + cad.pasos[0] + ': la bola no llega'); return 'órbita cruzada ' + cad.pasos[0]; }
        Object.assign(cad, { pasos, destino });
        return null;
      }
      if (!est.callesBajoArco || !est.puede('calles_superiores')) return null;
      if (r.elegirPeso(['calles', 'deflector'], k => PESO[k]) === 'deflector') return null;
      const hecho = est.callesBajoArco(otro);
      if (!hecho) return null;
      const m = marca();
      colocados.push(hecho.c); instancias.push(hecho.ins); pasillos.push(...hecho.pasillo);
      cuenta.calles_superiores = (cuenta.calles_superiores || 0) + 1;
      const pasos = [...cad.pasos, hecho.c.id], destino = { libre: hecho.c.id };
      if (!cumple(pasos, destino)) { anota('calles bajo el arco: la bola de ' + cad.pasos[0] + ' no entra'); vuelve(m); return null; }
      Object.assign(cad, { pasos, destino });
      return null;
    }

    // Los tiros de los flippers de abajo (los de un flipper superior se añaden, con su cadena, al colocarlo).
    for (let k = 0, n = tiros.length; k < n; k++) {
      const fallo = cadenaDe(k);
      if (fallo) return { fallo };
    }
    for (const o of porArco) {
      const fallo = seguirArco(o);
      if (fallo) return { fallo };
    }
    return { cadenas };
  }

  PB.genCadenas = { MAX_INTERMEDIOS, V_INTERMEDIO, SUBIDA_LLANA, A_LATERAL_MAX, PESO, papel, aceleracionLateral, entradaElevada, sueloBajoAire, libreConAire, apoyosLibres,
    tramosSobre, esFuente, girosFuente, construir };
  if (typeof module !== 'undefined' && module.exports) module.exports = PB.genCadenas;
})();
