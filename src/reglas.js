// La partida: convierte los eventos de juego (física + lanzamiento/reposición/atasco) en puntos, bolas, bola
// salvada, bola extra, calles y multiplicador, frenesí, retos desde el altar, modo final, estrellas, fin de
// partida y récord por mesa. Sin three.js.
// Todos los plazos corren en tiempo de juego (el t de los eventos y de avanzar), nunca de reloj.
(function () {
  const PB = globalThis.PB = globalThis.PB || {};
  if (typeof module !== 'undefined' && module.exports) {
    require('./gen_prueba.js');
  }
  // v2: puntúan también las piezas de camino que se añadieron al catálogo después de la v1 (los caminos de rampa y
  // alambre, el desvío, la compuerta), los cerrojos que no son blanco de un tiro (bloqueo elevado y boca del monstruo)
  // y el final de cada rampa o alambre generado. Los récords de la v1 no se mezclan (van en otra clave).
  const VERSION = 2;
  const VALORES = {
    tiro: 1000, bumper: 100, caldero: 250, sling: 50, diana: 500, rodillo: 300, vuelta: 50, reto: 25000,
    camino: 250, desvio: 250, compuerta: 100, cerrojo: 2500, recorrido: 200,
    jackpot: 50000, subeJackpot: 25000, superJackpot: 500000,
    frenesiGolpes: 12, frenesiVentana: 10, frenesiDura: 15, frenesiPor: 5, salvabola: 10, multMax: 5,
  };
  const BOLAS = 3;
  const T_REPITE = 1;        // s: una misma entrada de tiro no cuenta dos aciertos en menos de esto
  const T_ANTIRREBOTE = 0.3; // s: golpes repetidos en una diana o el ojo cuentan uno
  const T_PERDIDA = 1;       // s: una caída y una pérdida así de seguidas son la misma bola
  const T_CADENA = 6;        // s: en una cadena, cada evento llega a menos de esto del anterior
  const T_FINAL = 45;        // s: lo que dura el modo final
  const ENTRADA = new Set(['paso', 'captura', 'giro']);   // la bola entra en una instancia (como gen_prueba)
  const ZONA_ZB = /^zona_(izq|der)$/;
  const SIN_GUARDADO = () => ({ record: 0, estrellas: [], final: false });
  // piezas de camino: su sensor de paso puntúa VALORES.camino (una vez por pasada, con T_REPITE)
  const CAMINOS = new Set(['rampa_recta', 'rampa_curva', 'rampa_s', 'rampa_horquilla', 'puente_alambre', 'alambre_curva', 'alambre_bajada']);
  const CERROJOS = new Set(['bloqueo_elevado', 'boca_monstruo']);
  const RANGO_LUZ = { apagada: 0, hecha: 1, disponible: 2, toca: 3 };   // si dos golpes comparten lámpara, manda el mayor

  const clave = mesa => 'infernum:' + mesa.codigo + ':g' + mesa.generador + ':r' + VERSION;

  function almacenNavegador() {
    try {
      const ls = globalThis.localStorage;
      if (ls) return {
        leer(k) { try { return ls.getItem(k); } catch (e) { return null; } },
        escribir(k, v) { try { ls.setItem(k, v); } catch (e) { /* sin espacio o bloqueado: se juega igual */ } },
      };
    } catch (e) { /* acceso denegado */ }
    return { leer() { return null; }, escribir() {} };
  }

  function crear({ mesa, plan, almacen }) {
    const k = clave(mesa);
    const tiros = (plan && plan.tiros) || [], retos = (plan && plan.retos) || [];
    const idsRetos = new Set(retos.map(x => x.id));
    const altarDef = plan && plan.altar && retos.length ? plan.altar : null;   // sin retos no hay altar
    const cadenas = (mesa && mesa.cadenas) || [];
    const elevados = new Set(((mesa && mesa.tramos) || []).filter(x => x.tipo === 'rampa' || x.tipo === 'alambre').map(x => x.id));
    const tramos = new Set(((mesa && mesa.tramos) || []).map(x => x.id)), acoples = new Set(((mesa && mesa.acoples) || []).map(x => x.id));
    const entradas = new Map();   // instancia → tiro (el de menor k)
    for (const t of tiros) if (!entradas.has(t.instancia)) entradas.set(t.instancia, t);
    const fuente = plan && plan.multiplicador ? plan.multiplicador : null;
    const bumpers = new Set(plan && plan.frenesi ? plan.frenesi.bumpers : []);
    const moduloDe = new Map(((mesa && mesa.instancias) || []).map(i => [i.id, i.modulo]));
    const spinner = plan && plan.frenesi ? plan.frenesi.spinner : null;
    const ojo = plan && plan.ojo ? plan.ojo : null;
    const nOjo = !ojo ? 0 : ojo.modulo === 'diana' ? 3 : 1;   // lámparas del ojo: una por blanco de la diana, una en el foso
    const oyentes = [];

    // ---- almacenamiento
    function leer() {
      const g = SIN_GUARDADO();
      try {
        const txt = almacen && almacen.leer(k);
        if (!txt) return g;
        const o = JSON.parse(txt);
        if (o && typeof o === 'object') {
          if (typeof o.record === 'number' && Number.isFinite(o.record) && o.record > 0) g.record = o.record;
          if (Array.isArray(o.estrellas)) g.estrellas = o.estrellas.filter(id => typeof id === 'string' && idsRetos.has(id));
          g.final = o.final === true;
          g.crudo = o;
        }
      } catch (e) { return SIN_GUARDADO(); }
      return g;
    }
    function escribir() {
      try {
        if (!almacen) return;
        const base = guardado.crudo && Array.isArray(guardado.crudo.estrellas) ? guardado.crudo : {};
        const previas = Array.isArray(base.estrellas) ? base.estrellas : [];
        const estrellas = previas.concat(guardado.estrellas.filter(id => !previas.includes(id)));
        almacen.escribir(k, JSON.stringify({ record: guardado.record, estrellas, final: guardado.final }));
      } catch (e) { /* se juega igual */ }
    }
    const guardado = leer();

    // ---- estado interno
    let fase = 'espera', puntos, bola, multiplicador, carriles, ventana, frenesiHasta, salvaHasta, salvaUsada, bolaExtra;
    let ahora = 0, ultimaPerdida = -Infinity, ultimoAcierto = new Map(), ultimoGolpe = new Map(), ultimoPaso = new Map(), sucio = true;
    // reto en curso: { def, i (paso), queda, presentando, tPaso (fin del paso anterior), sumadas (vueltas),
    // seg (cadenas que se siguen), rama (la del paso de cadena anterior) }; modo final: { presentando, queda,
    // acertados: Set de k (todos los tiros de cada blanco acertado), jackpots }; hechos: ids completados en la partida (se vacía al acabar el modo final)
    let reto, modoFinal, hechos, hechosPartida, enLanzador, nuevas;
    const cola = [];

    function reiniciar() {
      puntos = 0; bola = 1; multiplicador = 1; carriles = [false, false, false];
      ventana = []; frenesiHasta = null; salvaHasta = null; salvaUsada = false; bolaExtra = 'no';
      ultimoAcierto = new Map(); ultimoGolpe = new Map(); ultimoPaso = new Map(); ultimaPerdida = -Infinity;
      reto = null; modoFinal = null; hechos = new Set(); hechosPartida = 0; enLanzador = true; nuevas = [];
    }
    reiniciar();

    const emitir = (tipo, datos) => { cola.push(Object.assign({ tipo, t: ahora }, datos)); sucio = true; };
    const cuenta = () => ventana.reduce((s, x) => s + x.n, 0);
    function construir() {
      const activo = frenesiHasta !== null, sal = salvaHasta !== null;
      return {
        fase, puntos, record: guardado.record, bola, bolas: BOLAS, multiplicador, carriles: carriles.slice(),
        frenesi: { medidor: activo ? 1 : Math.min(1, cuenta() / VALORES.frenesiGolpes), activo, queda: activo ? Math.max(0, frenesiHasta - ahora) : 0 },
        salvabola: { activa: sal, queda: sal ? Math.max(0, salvaHasta - ahora) : 0 },
        bolaExtra, reto: estadoReto(), altar: altarDef ? { encendido: altarEncendido(), para: pendiente() ? 'reto' : 'final' } : null,
        final: modoFinal && { activo: !modoFinal.presentando, queda: Math.max(0, modoFinal.queda), acertados: [...modoFinal.acertados].filter(k => entradas.get(tiros[k].instancia).k === k).sort((a, b) => a - b) },   // blancos: su tiro de menor k
        tiros: flechas(), ojo: lamparasOjo(), estrellas: guardado.estrellas.slice(), estrellaFinal: guardado.final, nuevasEstrellas: nuevas.slice(),
      };
    }
    function estadoReto() {
      if (!reto) return null;
      const d = reto.def, p = d.pasos[reto.i], n = d.pasos.length;
      let fraccion = 0;   // del paso en curso: solo en vueltas y cadena
      if (p.clase === 'vueltas') fraccion = Math.min(1, reto.sumadas / p.cuantas);
      else if (p.clase === 'cadena' && reto.seg) fraccion = Math.max(0, ...reto.seg.map(s => (s.vivo ? s.n / s.largo : 0)));
      return { id: d.id, nombre: d.nombre, paso: reto.i, pasos: n, progreso: (reto.i + fraccion) / n, queda: Math.max(0, reto.queda),
        instruccion: instruccion(d, reto.i, reto.sumadas), presentando: reto.presentando };
    }
    // flechas de los tiros: con reto, el paso que toca y los siguientes; en el modo final, los que faltan. Los tiros
    // de un mismo blanco (misma instancia) llevan siempre el mismo estado.
    function flechas() {
      if (modoFinal) return tiros.map(t => (modoFinal.acertados.has(t.k) ? 'hecha' : 'toca'));
      if (reto) {
        const ps = reto.def.pasos, ks = p => tiros.filter(t => t.instancia === (p.tiro !== undefined ? tiros[p.tiro].instancia : p.instancia)).map(t => t.k);
        const toca = new Set(ks(ps[reto.i])), luego = new Set(ps.slice(reto.i + 1).flatMap(ks));
        return tiros.map(t => (toca.has(t.k) ? 'toca' : luego.has(t.k) ? 'disponible' : 'apagada'));
      }
      const altar = altarEncendido();
      return tiros.map(t => (altar && t.instancia === tiros[altarDef.tiro].instancia ? 'altar' : 'disponible'));
    }
    // lámparas del ojo, como las flechas: con un reto que golpea el ojo, la del golpe que toca, las de los golpes
    // siguientes y las de los ya dados; si no, apagadas. La lámpara de un golpe: su blanco (anim_diana_i) o la única.
    function lamparasOjo() {
      const s = Array(nOjo).fill('apagada');
      if (!reto || !nOjo) return s;
      reto.def.pasos.forEach((p, i) => {
        if (p.clase !== 'golpe' || p.instancia !== ojo.instancia) return;
        const m = /_(\d+)$/.exec(p.nodo || ''), j = m ? +m[1] : 0, e = i === reto.i ? 'toca' : i > reto.i ? 'disponible' : 'hecha';
        if (j < nOjo && RANGO_LUZ[e] > RANGO_LUZ[s[j]]) s[j] = e;
      });
      return s;
    }
    // La frase del paso que toca, para el marcador.
    function instruccion(d, i, sumadas) {
      const p = d.pasos[i], nombre = k => (tiros[k] && tiros[k].nombre) || 'el tiro';
      if (p.clase === 'tiro') return 'Acierta ' + nombre(p.tiro);
      if (p.clase === 'cadena') return ('Recorre la cadena de ' + nombre(p.tiro)).replace(/ de el /, ' del ') + (p.otraRama ? ': otra rama' : '');
      if (p.clase === 'vueltas') {
        const t = tiros.find(x => x.instancia === p.instancia);
        return 'Gira ' + (t ? t.nombre : 'el spinner') + ': ' + Math.min(p.cuantas, Math.floor(sumadas)) + '/' + p.cuantas;
      }
      if (p.clase === 'golpe') {
        const golpes = d.pasos.filter(q => q.clase === 'golpe').length, dados = d.pasos.slice(0, i).filter(q => q.clase === 'golpe').length;
        const m = /_(\d+)$/.exec(p.nodo || ''), pos = m && ojo && ojo.instancia === p.instancia && ojo.blancos && ojo.blancos[+m[1]];
        return (m ? 'Golpea el blanco ' + (pos || +m[1] + 1) + ' de la diana' : 'Golpea el ojo') + ' (' + dados + '/' + golpes + ')';
      }
      return '';
    }
    const r = { estado: construir() };
    function publicar() {
      if (sucio || frenesiHasta !== null || salvaHasta !== null) r.estado = construir();
      sucio = false;
      while (cola.length) { const e = cola.shift(); for (const fn of oyentes.slice()) fn(e); }
    }

    // ---- reglas
    function sumar(base, motivo, extra) {
      const cantidad = base * multiplicador;
      if (!cantidad) return 0;
      puntos += cantidad;
      emitir('puntos', Object.assign({ cantidad, motivo }, extra));
      return cantidad;
    }

    function tiempo(t) {   // procesa los plazos vencidos hasta t
      if (typeof t !== 'number' || !(t > ahora)) return;
      const dt = t - ahora;
      ahora = t;
      if (salvaHasta !== null && salvaHasta < t) { salvaHasta = null; sucio = true; }
      if (frenesiHasta !== null && frenesiHasta < t) { frenesiHasta = null; ventana = []; sucio = true; }
      const antes = ventana.length;
      ventana = ventana.filter(x => x.t >= t - VALORES.frenesiVentana);
      if (ventana.length !== antes) sucio = true;
      if (fase === 'juego') plazos(dt);
    }

    // Plazos del reto y del modo final: no corren en la presentación ni con la bola en el lanzador. Además, la
    // ventana del combo (vuelve al paso 0) y los 6 s entre eventos de una cadena (empieza de nuevo).
    function plazos(dt) {
      const corre = m => m && !m.presentando && !enLanzador;
      if (corre(reto)) { reto.queda -= dt; sucio = true; if (reto.queda <= 1e-9) fallarReto('plazo'); }
      if (corre(modoFinal)) { modoFinal.queda -= dt; sucio = true; if (modoFinal.queda <= 1e-9) acabarFinal(false); }
      if (reto && reto.i > 0 && reto.def.ventana != null && ahora - reto.tPaso > reto.def.ventana) { irAPaso(0); reto.rama = undefined; }
      if (reto && reto.seg) for (const s of reto.seg) if (s.vivo && ahora - s.t >= T_CADENA) { s.vivo = false; s.n = 0; sucio = true; }
    }

    function golpeFrenesi(n) {
      if (frenesiHasta !== null) return;
      ventana.push({ t: ahora, n }); sucio = true;
      if (cuenta() >= VALORES.frenesiGolpes) {
        frenesiHasta = ahora + VALORES.frenesiDura; ventana = [];
        emitir('frenesi', { activo: true });
      }
    }

    function carril(i) {
      if (carriles[i]) return;
      carriles[i] = true; sucio = true;
      if (carriles.every(Boolean)) {
        multiplicador = Math.min(VALORES.multMax, multiplicador + 1);
        carriles = [false, false, false];
        emitir('multiplicador', { valor: multiplicador });
      }
    }

    function perderBola() {
      if (ahora - ultimaPerdida < T_PERDIDA) return;
      ultimaPerdida = ahora;
      if (salvaHasta !== null && ahora <= salvaHasta) { salvaHasta = null; emitir('bola_salvada', {}); return; }   // una vez por bola
      emitir('bola_perdida', { bola });
      if (reto) fallarReto('bola');
      if (modoFinal) acabarFinal(false);
      multiplicador = 1; frenesiHasta = null; ventana = []; salvaHasta = null; salvaUsada = false;
      if (bolaExtra === 'encendida') { bolaExtra = 'usada'; emitir('bola_extra', { estado: 'usada' }); return; }
      if (bola < BOLAS) { bola++; return; }
      if (puntos > guardado.record) {
        guardado.record = puntos; escribir();
        emitir('record', { puntos });
      }
      fase = 'fin';
      emitir('fin_partida', { puntos });
    }

    function encenderExtra() {
      if (bolaExtra !== 'no') return;
      bolaExtra = 'encendida'; emitir('bola_extra', { estado: 'encendida' });
    }

    // Devuelve el tiro acertado (y lo puntúa) o null. Una sola decisión para puntos, pasos, altar y modo final.
    function acierto(ev) {
      const tiro = entradas.get(ev.instancia);
      if (!tiro) return null;
      const cuentaDir = ev.tipo === 'captura' || !ev.v || ev.v[0] * tiro.dir[0] + ev.v[1] * tiro.dir[1] > 0;
      if (!cuentaDir) return null;
      const ult = ultimoAcierto.get(ev.instancia);
      if (ult !== undefined && ahora - ult < T_REPITE) return null;
      ultimoAcierto.set(ev.instancia, ahora);
      sumar(VALORES.tiro * tiro.dificultad, 'tiro', { k: tiro.k });
      return tiro;
    }

    // ¿Es este golpe de diana/ojo uno nuevo? La física emite `golpe` en cada paso de contacto: los repetidos de la
    // misma (instancia, nodo) en menos de T_ANTIRREBOTE no cuentan. Una sola decisión para puntos, carriles y pasos.
    function golpeContado(ev) {
      const clave = ev.instancia + '|' + (ev.nodo || '');
      const ult = ultimoGolpe.get(clave);
      if (ult !== undefined && ahora - ult < T_ANTIRREBOTE) return false;
      ultimoGolpe.set(clave, ahora);
      return true;
    }

    // ¿Es esta pasada por un camino (o captura en un cerrojo) una nueva? Como acierto(): no dos en menos de T_REPITE.
    function pasoNuevo(ins) {
      const ult = ultimoPaso.get(ins);
      if (ult !== undefined && ahora - ult < T_REPITE) return false;
      ultimoPaso.set(ins, ahora);
      return true;
    }

    // ---- retos, altar y modo final
    function pendiente() { return retos.find(x => !hechos.has(x.id)) || null; }   // el siguiente: el primero sin completar
    function altarEncendido() { return !!altarDef && fase === 'juego' && !reto && !modoFinal; }
    const libre = D => !D.instancia && !D.expulsion;   // destino caída o juego libre: basta el último tramo

    function empezarReto(presentando) {
      const def = pendiente();
      reto = { def, i: 0, queda: def.plazo, presentando, tPaso: ahora, sumadas: 0, seg: null, rama: undefined };
      emitir('reto_inicio', { id: def.id, nombre: def.nombre, presentando });
    }
    function irAPaso(i) { reto.i = i; reto.tPaso = ahora; reto.sumadas = 0; reto.seg = null; sucio = true; }
    function fallarReto(motivo) { const id = reto.def.id; reto = null; sucio = true; emitir('reto_fallo', { id, motivo }); }
    function pasoHecho() {
      const d = reto.def;
      if (reto.i + 1 < d.pasos.length) { irAPaso(reto.i + 1); emitir('reto_paso', { id: d.id, paso: reto.i, pasos: d.pasos.length }); return; }
      reto = null; sucio = true;
      hechos.add(d.id); hechosPartida++;
      const cantidad = sumar(VALORES.reto * d.dificultad, 'reto', { id: d.id });
      emitir('reto_hecho', { id: d.id, puntos: cantidad });
      if (!guardado.estrellas.includes(d.id)) { guardado.estrellas.push(d.id); nuevas.push(d.id); escribir(); }   // al momento
      if (hechosPartida === (retos.length === 3 ? 2 : 3)) encenderExtra();   // una vez por partida
      if (!pendiente()) emitir('altar_final', {});   // todos hechos: el altar pasa a abrir el modo final
    }

    function empezarFinal(presentando) {
      modoFinal = { presentando, queda: T_FINAL, acertados: new Set(), jackpots: 0 };
      emitir('final_inicio', { presentando });
    }
    function acabarFinal(completo) { modoFinal = null; hechos.clear(); sucio = true; emitir('final_fin', { completo }); }
    function jackpot(tiro) {
      const cantidad = sumar(VALORES.jackpot + VALORES.subeJackpot * modoFinal.jackpots, 'jackpot', { k: tiro.k });
      modoFinal.jackpots++;
      emitir('jackpot', { k: tiro.k, puntos: cantidad });
      for (const t of tiros) if (t.instancia === tiro.instancia) modoFinal.acertados.add(t.k);
      sucio = true;
      if (modoFinal.acertados.size < tiros.length) return;
      emitir('super_jackpot', { puntos: sumar(VALORES.superJackpot, 'super_jackpot') });
      if (!guardado.final) { guardado.final = true; escribir(); }
      acabarFinal(true);
    }

    // Cadenas, como gen_prueba.seguidor sin lo que solo sabe la física: de una instancia, su entrada; de un tramo,
    // su fin; los acoples se saltan; después, el destino (en la pala de un flipper de módulo, su paso por un sensor
    // de llegada, PB.genPrueba.NODOS_LLEGADA). Se siguen a la vez todas las del tiro (una por rama).
    const esPaso = (id, ev) => ev.instancia === id && (tramos.has(id) ? ev.tipo === 'paso' && ev.nodo === 'fin' : ENTRADA.has(ev.tipo));
    function llega(D, ev) {
      if (D.instancia === 'zb') return ev.tipo === 'paso' && ev.instancia === 'zb' && ZONA_ZB.test(ev.nodo || '');
      if (D.instancia) return ev.tipo === 'paso' && ev.instancia === D.instancia && ev.nodo in PB.genPrueba.NODOS_LLEGADA;
      return !!D.expulsion && ev.tipo === 'expulsion' && ev.instancia === D.expulsion;
    }
    const salta = s => { while (s.i < s.c.pasos.length && acoples.has(s.c.pasos[s.i])) s.i++; };
    function seguirCadena(ev, tiro, p) {
      if (!reto.seg) reto.seg = cadenas.filter(c => c.tiro === p.tiro && (!p.otraRama || c.rama !== reto.rama)).map(c => ({
        c, i: 0, n: 0, t: 0, vivo: false, largo: c.pasos.filter(id => !acoples.has(id)).length + (libre(c.destino) ? 0 : 1) }));
      const empieza = !!tiro && !!tiros[p.tiro] && tiro.instancia === tiros[p.tiro].instancia;   // el acierto la (re)empieza
      for (const s of reto.seg) {
        if (empieza) { s.vivo = true; s.i = 0; s.n = 0; s.t = ahora; salta(s); sucio = true; }
        if (!s.vivo) continue;
        const P = s.c.pasos, D = s.c.destino;
        if (s.i < P.length && esPaso(P[s.i], ev)) { s.i++; s.n++; s.t = ahora; salta(s); sucio = true; }
        if (s.i === P.length && (libre(D) || llega(D, ev))) { reto.rama = s.c.rama; return true; }   // un evento cierra paso y destino
      }
      return false;
    }
    function cortarCadenas() { if (reto && reto.seg) { reto.seg = null; sucio = true; } }

    function jugarReto(ev, tiro, golpeNuevo) {
      const p = reto.def.pasos[reto.i];
      let hecho = false;
      if (p.clase === 'tiro') hecho = !!tiro && !!tiros[p.tiro] && tiro.instancia === tiros[p.tiro].instancia;
      else if (p.clase === 'golpe') hecho = ev.tipo === 'golpe' && golpeNuevo && ev.instancia === p.instancia && (p.nodo == null || ev.nodo === p.nodo);
      else if (p.clase === 'cadena') hecho = seguirCadena(ev, tiro, p);
      else if (p.clase === 'vueltas' && ev.tipo === 'giro' && ev.instancia === p.instancia) {
        reto.sumadas += Math.max(1, ev.vueltas || 1); sucio = true;
        hecho = reto.sumadas >= p.cuantas;
      }
      if (hecho) pasoHecho();
    }

    // Un evento sirve para una sola cosa: el paso del reto, el jackpot o el altar (el que arranca no es paso).
    function jugarRetos(ev, tiro, golpeNuevo) {
      const enCurso = reto || modoFinal;
      if (enCurso && enCurso.presentando) {   // la bola retenida en el altar: su expulsión arranca el plazo
        if (ev.tipo === 'expulsion' && ev.instancia === altarDef.instancia) { enCurso.presentando = false; sucio = true; }
        return;
      }
      if (reto) { jugarReto(ev, tiro, golpeNuevo); return; }
      if (modoFinal) { if (tiro) jackpot(tiro); return; }
      if (!altarDef) return;
      const arranca = altarDef.captura ? ev.tipo === 'captura' && ev.instancia === altarDef.instancia : !!tiro && tiro.instancia === altarDef.instancia;
      if (!arranca) return;
      if (pendiente()) empezarReto(altarDef.captura);
      else empezarFinal(altarDef.captura);
    }

    function procesar(ev) {
      tiempo(ev.t);
      if (fase !== 'juego') return;
      let tiro = null, golpeNuevo = true;
      switch (ev.tipo) {
        case 'lanzamiento':
          enLanzador = false;
          if (!salvaUsada) { salvaUsada = true; salvaHasta = ahora + VALORES.salvabola; sucio = true; }
          return;
        case 'reposicion': case 'atasco': enLanzador = true; cortarCadenas(); return;   // la bola vuelve al lanzador
        case 'caida': case 'perdida': cortarCadenas(); perderBola(); return;
        case 'paso': case 'captura': case 'giro': tiro = acierto(ev); break;
      }
      const ins = ev.instancia, nodo = ev.nodo || '';
      if (ev.tipo === 'giro') {
        const v = Math.max(1, ev.vueltas || 1);
        sumar(v * VALORES.vuelta, 'vuelta');
        if (ins === spinner) golpeFrenesi(v);
      } else if (ev.tipo === 'golpe') {
        if (ins === 'zb' || moduloDe.get(ins) === 'sling_lateral') sumar(VALORES.sling, 'sling');
        else if (bumpers.has(ins)) { sumar((moduloDe.get(ins) === 'bumper_caldero' ? VALORES.caldero : VALORES.bumper) * (frenesiHasta !== null ? VALORES.frenesiPor : 1), 'bumper'); golpeFrenesi(1); }
        else if (/^diana_/.test(ins) || /^ojo_foso_/.test(ins)) {
          golpeNuevo = golpeContado(ev);
          if (golpeNuevo) {
            sumar(VALORES.diana, 'diana');
            const m = /^anim_diana_([012])$/.exec(nodo);
            if (m && fuente && fuente.fuente === 'diana' && fuente.instancia === ins) carril(+m[1]);
          }
        }
      } else if (ev.tipo === 'paso') {
        const m = /^rodillo_([012])$/.exec(nodo), mod = moduloDe.get(ins);
        if (m) {
          sumar(VALORES.rodillo, 'rodillo');
          if (fuente && fuente.fuente === 'calles' && fuente.instancia === ins) carril(+m[1]);
        } else if (!tiro && (CAMINOS.has(mod) || mod === 'desvio_rampa' || mod === 'compuerta' || (elevados.has(ins) && nodo === 'fin')) && pasoNuevo(ins)) {
          const motivo = CAMINOS.has(mod) ? 'camino' : mod === 'desvio_rampa' ? 'desvio' : mod === 'compuerta' ? 'compuerta' : 'recorrido';
          sumar(VALORES[motivo], motivo);
        }
      } else if (ev.tipo === 'captura' && !tiro && CERROJOS.has(moduloDe.get(ins)) && pasoNuevo(ins)) {
        emitir('cerrojo', { instancia: ins, puntos: sumar(VALORES.cerrojo, 'cerrojo') });
      }
      jugarRetos(ev, tiro, golpeNuevo);
    }

    // ---- interfaz
    r.empezar = function () { reiniciar(); fase = 'juego'; sucio = true; publicar(); };
    r.eventos = function (lista) { for (const ev of lista) procesar(ev); publicar(); };
    r.avanzar = function (t) { tiempo(t); publicar(); };
    r.mando = function (lado) {
      if (fase !== 'juego' || !fuente || fuente.fuente !== 'calles') return;
      const [a, b, c] = carriles;
      if (lado === 'izq') carriles = [b, c, a];
      else if (lado === 'der') carriles = [c, a, b];
      else return;
      sucio = true; publicar();
    };
    // la bola extra (la enciende también el 3.er reto); se gasta en la siguiente bola perdida
    r.encenderBolaExtra = function () {
      if (fase !== 'juego') return;
      encenderExtra(); publicar();
    };
    r.alEvento = fn => { oyentes.push(fn); return () => { const i = oyentes.indexOf(fn); if (i >= 0) oyentes.splice(i, 1); }; };
    return r;
  }

  PB.reglas = { VERSION, VALORES, clave, almacenNavegador, crear };
  if (typeof module !== 'undefined' && module.exports) module.exports = PB.reglas;
})();
