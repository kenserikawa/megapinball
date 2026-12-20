// Plan de la mesa para los retos: lee una mesa generada y su biblioteca y devuelve, por cada tiro, su
// entrada, su dificultad (1..5) y su nombre, el altar donde empiezan los retos, la fuente del multiplicador,
// los datos del frenesí, el ojo y la lista de retos (de 3 a 6, deterministas). Sin three.js.
(function () {
  const PB = globalThis.PB = globalThis.PB || {};
  if (typeof module !== 'undefined' && module.exports) {
    require('./geom.js'); require('./fisica.js'); require('./ensamblar.js'); require('./gen_prueba.js'); require('./generador.js');
  }
  const G = PB.geom;
  const MARGEN_ALCANCE = 0.005;   // la bola «alcanza» un colisionador si pasa a R_BOLA + esto

  const NOMBRES = { rampa_entrada: 'la rampa', orbita_entrada: 'la órbita', scoop_calavera: 'la calavera', cripta: 'la cripta', portal: 'el portal', spinner: 'el spinner' };

  // ---------------------------------------------------------------- rayos
  // Los 11 rayos del flipper de un tiro, en coordenadas de la mesa.
  function rayosDeFlipper(biblioteca, flipper, instancias) {
    if (flipper === 'izq' || flipper === 'der') return PB.generador.abanico(biblioteca, flipper);
    const [id, activo] = flipper.split(':');
    const ins = instancias.find(i => i.id === id);
    if (!ins) return [];
    const [x, y] = ins.pos;
    return PB.generador.abanicoLocal(biblioteca, ins.modulo, ins.giro, ins.espejo)
      .filter(k => k.flipper === activo)
      .map(k => Object.assign({}, k, {
        origen: [k.origen[0] + x, k.origen[1] + y], previa: k.previa.map(q => [q[0] + x, q[1] + y, q[2], q[3]]),
        traza: k.traza.map(q => [q[0] + x, q[1] + y, q[2], q[3]]) }));
  }

  // ---------------------------------------------------------------- dificultad
  const norm360 = a => ((a % 360) + 360) % 360;
  const enCono = (cono, vx, vy) => norm360(Math.atan2(vy, vx) / G.RAD - cono[0]) <= norm360(cono[1] - cono[0]) + 1e-9;

  // ¿Pasa el rayo a menos de ancho/2 de pos (y, si hay cono, con la velocidad dentro)? Cuenta también `previa`
  // (de 0.01 a 0.07 s): desde un flipper lateral la bola ya puede haber cruzado la boca antes de que empiece la traza.
  function rayoPasa(rayo, pu) {
    const p = [pu.pos[0], pu.pos[1]], t = (rayo.previa || []).concat(rayo.traza), lim = pu.ancho / 2;
    const ok = q => !pu.cono || enCono(pu.cono, q[2], q[3]);
    if (t.length === 1) return G.len2(G.sub2(p, t[0])) < lim && ok(t[0]);
    for (let i = 0; i + 1 < t.length; i++) {
      if (G.distPuntoSegmento2(p, t[i], t[i + 1]) >= lim) continue;
      const cerca = G.len2(G.sub2(p, t[i])) <= G.len2(G.sub2(p, t[i + 1])) ? t[i] : t[i + 1];
      if (ok(cerca)) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- alcanzable
  function distColisionador(p, c) {
    if (c.forma === 'muro') return G.distPuntoSegmento2(p, c.a, c.b) - c.grosor / 2;
    if (c.forma === 'cilindro') return G.len2(G.sub2(p, c.c)) - c.r;
    if (c.forma === 'caja') {
      const l = G.rot2(G.sub2(p, c.c), -(c.giro || 0));
      return Math.hypot(Math.max(Math.abs(l[0]) - c.medias[0], 0), Math.max(Math.abs(l[1]) - c.medias[1], 0));
    }
    if (c.forma === 'triangulos') {
      let mejor = Infinity;
      for (let k = 0; k + 8 < c.tris.length; k += 9) {
        const a = [c.tris[k], c.tris[k + 1]], b = [c.tris[k + 3], c.tris[k + 4]], d = [c.tris[k + 6], c.tris[k + 7]];
        if (G.puntoEnPoligono(p, [a, b, d])) return 0;
        mejor = Math.min(mejor, G.distPuntoSegmento2(p, a, b), G.distPuntoSegmento2(p, b, d), G.distPuntoSegmento2(p, d, a));
      }
      return mejor;
    }
    return Infinity;   // sensores y demás: no se tocan
  }

  // Algún punto de los abanicos de la zona baja pasa cerca de un colisionador de la instancia ins.
  function alcanzable(ins, colocados, biblioteca) {
    const lim = PB.fisica.R_BOLA + MARGEN_ALCANCE;
    const cols = colocados[ins.id].colisionadores;
    const otras = Object.keys(colocados).filter(id => id !== ins.id && id !== 'zb').map(id => colocados[id].huella);
    for (const lado of ['izq', 'der']) {
      for (const rayo of PB.generador.abanico(biblioteca, lado)) {
        for (const q of rayo.traza) {
          if (otras.some(h => G.puntoEnPoligono([q[0], q[1]], h))) break;   // recorta la traza
          if (cols.some(c => distColisionador([q[0], q[1]], c) < lim)) return true;
        }
      }
    }
    return false;
  }

  // ---------------------------------------------------------------- retos
  const NOMBRES_RETO = { combo: 'Combo infernal', ritual: 'Ritual', maldito: 'Tiro maldito', cadena: 'Cadena', espiral: 'Espiral', ojo: 'El ojo' };
  const FACTOR = { combo: 1, ritual: 1.3, cadena: 1.2, maldito: 1.5, espiral: 1, ojo: 1 };
  const VENTANA_VERIFICADA = 6, VENTANA_LIBRE = 12;
  const SUFIJOS = ['', ' II', ' III', ' IV', ' V', ' VI'];

  // ¿La cadena de a deja la bola donde recoge algún flipper que tire al blanco de b?
  function verificado(mesa, a, b) {
    const fbs = mesa.tiros.filter(t => t.instancia === mesa.tiros[b].instancia).map(t => t.flipper);
    return mesa.cadenas.some(c => {
      if (c.tiro !== a || !c.destino.instancia) return false;
      const { instancia, puerto } = c.destino;
      if (instancia === 'zb') return fbs.some(fb => (/^retorno_izq_/.test(puerto) && fb === 'izq') || (/^retorno_der_/.test(puerto) && fb === 'der'));
      return fbs.some(fb => fb.startsWith(instancia + ':'));
    });
  }

  // Dos tiros con la misma instancia son un solo blanco con dos formas de llegar a él: el principal es el de menor k.
  const principales = tiros => tiros.filter((t, i) => tiros.findIndex(u => u.instancia === t.instancia) === i);

  // Lista de retos de la mesa: n = min(6, blancos + 1), ordenados por dificultad y luego id. Cada blanco entra una
  // vez, con su tiro principal.
  function listaRetos(mesa, tiros, ojo, spinner) {
    if (!tiros.length) return [];
    const blancos = principales(tiros);
    const n = Math.min(6, blancos.length + 1);
    const rng = PB.rng.crear(PB.rng.derivar(mesa.semilla, 1000 + (mesa.variante || 0)));
    const ks = blancos.map(t => t.k);
    const flippersDe = k => tiros.filter(t => t.instancia === tiros[k].instancia).map(t => t.flipper);
    const paso = k => ({ clase: 'tiro', tiro: k });
    const reto = (tipo, id, pasos, ventana) => ({ id, tipo, nombre: NOMBRES_RETO[tipo], pasos, plazo: Math.min(60, 25 + 10 * pasos.length), ventana: ventana === undefined ? null : ventana, dificultad: 0 });
    const usados = new Set();

    // pares (a, b) en orden: flippers distintos (hay un flipper de a y otro de b que no son el mismo: entre los dos blancos hay más de un flipper), salvo que la mesa solo tenga un flipper con tiros
    const variosFlippers = new Set(tiros.map(t => t.flipper)).size > 1;
    const pares = [];
    for (const a of ks) for (const b of ks) if (a !== b && (!variosFlippers || new Set([...flippersDe(a), ...flippersDe(b)]).size > 1)) pares.push([a, b]);
    const nuevoCombo = () => {
      const libres = pares.filter(([a, b]) => !usados.has(`combo-${a}-${b}`));
      if (!libres.length) return null;
      const ver = libres.filter(([a, b]) => verificado(mesa, a, b));
      const [a, b] = rng.elegir(ver.length ? ver : libres);
      return reto('combo', `combo-${a}-${b}`, [paso(a), paso(b)], ver.length ? VENTANA_VERIFICADA : VENTANA_LIBRE);
    };

    const ternas = [];
    if (ks.length === 2) { ternas.push([ks[0], ks[1], ks[0]], [ks[1], ks[0], ks[1]]); }
    else for (const a of ks) for (const b of ks) for (const c of ks) if (a !== b && a !== c && b !== c) ternas.push([a, b, c]);
    const nuevoRitual = () => {
      const libres = ternas.filter(t => !usados.has(`ritual-${t.join('-')}`));
      if (!libres.length) return null;
      const t = rng.elegir(libres);
      return reto('ritual', `ritual-${t.join('-')}`, t.map(paso));
    };

    const abajo = blancos.filter(t => t.flipper === 'izq' || t.flipper === 'der');
    const nuevoMaldito = () => {
      if (!abajo.length) return null;
      const t = abajo.reduce((a, b) => (b.dificultad > a.dificultad ? b : a));   // empate: el primero (menor k)
      return reto('maldito', `maldito-${t.k}`, [paso(t.k), paso(t.k), paso(t.k)]);
    };

    const nuevaCadena = () => {
      const otraPieza = (c, t) => PB.genPrueba.intermedios(c) > 0 ||
        (c.destino.instancia && c.destino.instancia !== 'zb' && c.destino.instancia !== t.instancia) ||
        (c.destino.expulsion && c.destino.expulsion !== t.instancia);
      const conDesvio = blancos.filter(t => mesa.cadenas.some(c => c.tiro === t.k && c.rama));
      const sirven = conDesvio.length ? conDesvio : blancos.filter(t => mesa.cadenas.some(c => c.tiro === t.k && otraPieza(c, t)));
      if (!sirven.length) return null;
      const k = rng.elegir(sirven).k;
      const pasos = [{ clase: 'cadena', tiro: k, otraRama: false }];
      if (conDesvio.length) pasos.push({ clase: 'cadena', tiro: k, otraRama: true });
      return reto('cadena', `cadena-${k}`, pasos);
    };
    const nuevaEspiral = () => spinner ? reto('espiral', 'espiral', [{ clase: 'vueltas', instancia: spinner, cuantas: 20 }]) : null;
    const nuevoOjo = () => {
      if (!ojo) return null;
      const nodos = ojo.modulo === 'ojo_foso' ? [null, null, null] : [0, 1, 2].map(i => 'anim_diana_' + i);
      return reto('ojo', 'ojo', nodos.map(nodo => ({ clase: 'golpe', instancia: ojo.instancia, nodo })));
    };

    const sel = [];
    const meter = r => { if (r) { usados.add(r.id); sel.push(r); } return !!r; };
    // orden fijo de consumo del azar: combo, ritual, cadena, orden de los opcionales, combos y rituales extra
    meter(nuevoCombo());
    meter(nuevoRitual());
    meter(nuevoMaldito());
    const opcionales = [nuevaCadena(), nuevaEspiral(), nuevoOjo()].filter(Boolean);
    for (let i = opcionales.length - 1; i > 0; i--) { const j = Math.floor(rng.siguiente() * (i + 1)); [opcionales[i], opcionales[j]] = [opcionales[j], opcionales[i]]; }
    for (const r of opcionales) if (sel.length < n) meter(r);
    while (sel.length < n && meter(nuevoCombo()));
    while (sel.length < n && meter(nuevoRitual()));

    for (const r of sel) {
      const ts = r.pasos.filter(p => p.tiro !== undefined).map(p => tiros[p.tiro].dificultad);
      const media = ts.length ? ts.reduce((a, b) => a + b, 0) / ts.length : 2;
      r.dificultad = Math.max(1, Math.min(5, Math.round(media * FACTOR[r.tipo])));
    }
    sel.sort((a, b) => a.dificultad - b.dificultad || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    // II, III… en el orden de la lista ya ordenada (los id no cambian)
    const vistos = {};
    for (const r of sel) { const i = vistos[r.tipo] = (vistos[r.tipo] || 0) + 1; r.nombre += SUFIJOS[i - 1]; }
    return sel;
  }

  // ---------------------------------------------------------------- nombres
  // Nombres únicos por mesa, contados solo entre los tiros: el del módulo; con varios tiros del mismo módulo, su
  // lado (según x); si dos caen del mismo lado, su altura (de arriba abajo: alta/baja, alta/media/baja o 1, 2…).
  const ALTURAS = { 2: ['alta', 'baja'], 3: ['alta', 'media', 'baja'] };
  const MASCULINO = { alta: 'alto', baja: 'bajo', media: 'medio', izquierda: 'izquierdo', derecha: 'derecho' };
  function nombrar(tiros, xc) {
    const agrupar = (lista, clave) => { const g = new Map(); for (const t of lista) { const c = clave(t); if (!g.has(c)) g.set(c, []); g.get(c).push(t); } return g; };
    for (const [modulo, mismos] of agrupar(tiros, t => t.modulo)) {
      const base = NOMBRES[modulo] || 'el ' + modulo.replace(/_/g, ' ');
      const genero = w => (base.startsWith('la ') ? w : MASCULINO[w] || w);
      if (mismos.length === 1) { mismos[0].nombre = base; continue; }
      const lado = t => (t.pos[0] < xc - 0.05 ? 'izquierda' : t.pos[0] > xc + 0.05 ? 'derecha' : 'central');
      for (const [l, deSuLado] of agrupar(mismos, lado)) {
        if (deSuLado.length === 1) { deSuLado[0].nombre = base + ' ' + genero(l); continue; }
        const orden = deSuLado.slice().sort((a, b) => b.pos[1] - a.pos[1] || a.k - b.k), alt = ALTURAS[orden.length];
        orden.forEach((t, i) => { t.nombre = base + ' ' + genero(l) + ' ' + (alt ? genero(alt[i]) : String(i + 1)); });
      }
    }
  }

  // Cada blanco de la diana (anim_diana_0..2, por su índice) nombrado por su posición en la mesa, según x.
  function blancosDiana(col) {
    const cs = col.colisionadores.filter(c => c.nodo && /^anim_diana_[012]$/.test(c.nodo));
    const porX = cs.slice().sort((a, b) => a.c[0] - b.c[0]), nombres = ['izquierdo', 'central', 'derecho'], salida = [];
    for (const c of cs) salida[+c.nodo.slice(-1)] = nombres[porX.indexOf(c)];
    return salida;
  }

  // ---------------------------------------------------------------- plan
  function preparar(mesa, biblioteca) {
    const { colocados, marco } = PB.ensamblar.mundo(mesa, biblioteca);
    const xc = marco.medidas.xc;
    const instancias = mesa.instancias;
    const enMesa = id => instancias.find(i => i.id === id);
    const esFlipperMod = id => { const c = colocados[id]; return !!c && c.modulo !== 'zona_baja' && c.flippers.length > 0; };

    const tiros = mesa.tiros.map((t, k) => {
      const ins = enMesa(t.instancia), pu = colocados[t.instancia].puertos.find(p => p.id === t.puerto);
      const dir = G.norm2([pu.dir[0], pu.dir[1]]);
      const rayos = rayosDeFlipper(biblioteca, t.flipper, instancias);
      const tolerancia = Math.max(1, rayos.filter(r => rayoPasa(r, pu)).length);
      const cadenas = mesa.cadenas.filter(c => c.tiro === k);
      let dificultad = 5 - Math.min(4, tolerancia);
      if (cadenas.some(c => PB.genPrueba.intermedios(c) > 0 || (c.destino.instancia && esFlipperMod(c.destino.instancia)))) dificultad++;
      if (ins.modulo === 'spinner') dificultad++;
      if (t.flipper !== 'izq' && t.flipper !== 'der') dificultad++;
      return { k, instancia: t.instancia, modulo: ins.modulo, dir, pos: [pu.pos[0], pu.pos[1]], flipper: t.flipper,
        dificultad: Math.max(1, Math.min(5, dificultad)), nombre: '' };
    });
    // el recuento de lado y altura es de blancos: los tiros de un mismo blanco llevan el mismo nombre
    const blancos = principales(tiros);
    nombrar(blancos, xc);
    for (const t of tiros) t.nombre = blancos.find(b => b.instancia === t.instancia).nombre;

    const menor = lista => lista.reduce((a, b) => (b.dificultad < a.dificultad ? b : a));   // empate: el primero (menor k)
    const expulsion = t => { const c = mesa.cadenas.find(c => c.tiro === t.k && c.destino.expulsion); return c ? c.destino.expulsion : null; };
    let altar = null;
    if (tiros.length) {
      const capt = blancos.filter(expulsion);
      if (capt.length) { const t = menor(capt); altar = { tiro: t.k, instancia: expulsion(t), captura: true }; }
      else { const t = menor(blancos); altar = { tiro: t.k, instancia: t.instancia, captura: false }; }
    }

    const dianas = instancias.filter(i => i.modulo === 'diana' && alcanzable(i, colocados, biblioteca));
    const calles = instancias.find(i => i.modulo === 'calles_superiores');
    let multiplicador = null;
    if (calles) multiplicador = { fuente: 'calles', instancia: calles.id };
    else if (dianas.length) multiplicador = { fuente: 'diana', instancia: dianas[0].id };

    let ojo = null;
    const foso = instancias.find(i => i.modulo === 'ojo_foso' && alcanzable(i, colocados, biblioteca));
    if (foso) ojo = { instancia: foso.id, modulo: 'ojo_foso' };
    else {
      const d = dianas.find(i => !multiplicador || i.id !== multiplicador.instancia);
      if (d) ojo = { instancia: d.id, modulo: 'diana', blancos: blancosDiana(colocados[d.id]) };
    }

    const spinner = instancias.find(i => i.modulo === 'spinner');
    return {
      tiros, altar, multiplicador,
      frenesi: { bumpers: instancias.filter(i => i.modulo === 'bumper' || i.modulo === 'bumper_caldero').map(i => i.id), spinner: spinner ? spinner.id : null },
      ojo, retos: listaRetos(mesa, tiros, ojo, spinner ? spinner.id : null),
    };
  }

  PB.retos = { preparar, rayoPasa, rayosDeFlipper, alcanzable, FACTOR, NOMBRES: NOMBRES_RETO };
  if (typeof module !== 'undefined' && module.exports) module.exports = PB.retos;
})();
