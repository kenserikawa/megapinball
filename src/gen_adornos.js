// Último paso del generador (v4): piezas que llenan la mesa sin tocar sus tiros ni sus rampas. Va con su propio azar
// (derivado de la semilla), así que lo demás sale igual que sin este paso.
//   - cambios: alguna calavera pasa a cripta y algún bumper a caldero; misma boca, cilindro y huella, mismo id;
//   - juego: tirachinas junto a las paredes, dianas sueltas que miran a los flippers y postes de goma en los huecos;
//   - decorado: candelabro, brasero, lápida, cráneo y obelisco cerca de los bordes, y un pentagrama en el suelo.
// Lo puesto queda en mesa.adornos ([{ id, antes? }]; antes: el módulo que había), y quitar(mesa) lo deshace: generar()
// lo usa si la mesa no pasa la prueba con ellas.
(function () {
  const PB = globalThis.PB = globalThis.PB || {};
  if (typeof module !== 'undefined' && module.exports) { require('./geom.js'); require('./fisica.js'); require('./rng.js'); require('./tramos.js'); }
  const G = PB.geom;
  const CAMBIOS = { cripta: { de: 'scoop_calavera', p: 0.5 }, bumper_caldero: { de: 'bumper', p: 0.8 } };
  const BUMPERS_POR_CALDERO = 3;   // como mucho un caldero por cada tres bumpers
  const FRENTE = 0.07;             // m libres delante de una diana: por ahí llega la bola y ahí va su lámpara
  const HUECO = 2 * PB.fisica.R_BOLA + 0.006;   // m hasta cualquier pared o guía: con menos, la bola se queda en la uve
  const INCLINADA = 10;
  // Reparto de los sólidos que no puntúan (decorado y postes, v6): ninguno a menos de SEPARA de otro sin pagarlo en el
  // coste (APINADO por metro que falta), para que no se amontonen en un rincón y llenen la mesa entera.
  const SEPARA = 0.14, APINADO = 3;
  const SOLIDOS = new Set(['candelabro', 'brasero', 'lapida', 'craneo_cuernos', 'obelisco', 'poste_goma', 'pentagrama_suelo']);            // grados: una cara plana de menos inclinación deja la bola quieta encima
  const DECORADO = {               // giro: [mínimo, máximo] en valor absoluto
    candelabro: [0, 180], brasero: [0, 180], lapida: [INCLINADA, 30], craneo_cuernos: [0, 20], obelisco: [INCLINADA, 35],
  };
  // Cuántas piezas de cada clase se intentan, según la superficie de la mesa (k = fx·fy, de 1 a 2.25).
  const cuantas = (fx, fy) => {
    const k = fx * fy;
    return { sling_lateral: fx >= 1.2 - 1e-9 ? 2 : 1, diana_suelta: k >= 1.5 - 1e-9 ? 2 : 1, poste_goma: Math.min(5, 2 + Math.round((k - 1) * 2)), decorado: Math.min(8, 3 + Math.round((k - 1) * 4)) };
  };
  const r5 = v => Math.round(v * 1e5) / 1e5;

  // est: { M, r, biblioteca, colocados, instancias, tramos, colocar(ins), valida(c), tramosBien() }, del generador. Añade a
  // colocados e instancias, y devuelve la lista de adornos.
  function poner(est) {
    const { M, r, biblioteca, colocados, instancias, tramos, colocar, valida, tramosBien } = est;
    const med = M.medidas, n = cuantas(M.fx, M.fy), adornos = [], cuenta = {}, frentes = [];
    const hay = id => !!biblioteca[id];

    // ---- cambios: el mismo sitio y el mismo id, con otro módulo
    for (const [nuevo, { de, p }] of Object.entries(CAMBIOS)) {
      if (!hay(nuevo)) continue;
      const iguales = instancias.filter(i => i.modulo === de);
      let quedan = nuevo === 'bumper_caldero' ? Math.floor(iguales.length / BUMPERS_POR_CALDERO) : iguales.length;
      for (const ins of iguales) {
        if (quedan <= 0) break;
        if (r.siguiente() >= p) continue;
        const i = colocados.findIndex(c => c.id === ins.id), antes = colocados[i];
        ins.modulo = nuevo;
        colocados[i] = colocar(ins);
        if (!tramosBien()) { ins.modulo = de; colocados[i] = antes; continue; }
        adornos.push({ id: ins.id, antes: de });
        quedan--;
      }
    }

    // ---- piezas nuevas
    // el frente de las dianas: de cada blanco, hacia su −Y local
    const frente = c => {
      for (const b of c.colisionadores) if (b.forma === 'caja' && b.activo && b.activo.tipo === 'diana') {
        const g = (b.giro || 0) * G.RAD;
        frentes.push({ a: [b.c[0], b.c[1]], b: [b.c[0] + Math.sin(g) * FRENTE, b.c[1] - Math.cos(g) * FRENTE], r: PB.fisica.R_BOLA, instancia: c.id });
      }
    };
    colocados.forEach(frente);
    const tapa = c => frentes.some(f => f.instancia !== c.id && G.capsulaCortaPoligono(f.a, f.b, f.r, c.huella));
    const paredes = M.colisionadores.concat(...tramos.map(t => PB.tramos.colisionadores(t))).filter(w => w.forma === 'muro' && (w.z0 || 0) < 2 * PB.fisica.R_BOLA);
    const pasaBola = c => paredes.every(w => G.distSegmentoPoligono(w.a, w.b, c.huella) - w.grosor / 2 >= HUECO);
    // De los candidatos que valen entre `intentos` propuestas, el de menos coste (o el primero, sin coste).
    function pon(modulo, intentos, propuesta, coste) {
      if (!hay(modulo)) return false;
      const ficha = biblioteca[modulo].ficha;
      let mejor = null;
      for (let i = 0; i < intentos; i++) {
        const q = propuesta(ficha);
        const giro = Math.round(Math.max(ficha.giro[0], Math.min(ficha.giro[1], q.giro)));
        const ins = { id: modulo + '_' + ((cuenta[modulo] || 0) + 1), modulo, pos: q.pos.map(r5), giro, espejo: !!q.espejo };
        const c = colocar(ins);
        if (!valida(c) || tapa(c) || (c.colisionadores.length && !pasaBola(c))) continue;
        const v = coste ? coste(c, ins) : 0;
        if (mejor && v >= mejor.v) continue;
        colocados.push(c);
        const bien = tramosBien();
        colocados.pop();
        if (!bien) continue;
        mejor = { ins, c, v };
        if (!coste) break;
      }
      if (!mejor) return false;
      instancias.push(mejor.ins); colocados.push(mejor.c); frente(mejor.c);
      if (SOLIDOS.has(modulo)) solidos.push(centro(mejor.c));
      cuenta[modulo] = (cuenta[modulo] || 0) + 1;
      adornos.push({ id: mejor.ins.id });
      return true;
    }
    const x0 = med.paredIzq, x1 = med.caraLanzador;
    const ys = ficha => { const l = ficha.franjas.filter(f => f !== 'baja').map(f => M.franjas[f]).flat(); return [Math.min(...l), Math.max(...l)]; };
    const enFranjas = ficha => { const [a, b] = ys(ficha); return [r.entre(x0, x1), r.entre(a, b)]; };
    const signo = () => (r.siguiente() < 0.5 ? -1 : 1);
    const centro = c => [c.huella.reduce((s, p) => s + p[0], 0) / c.huella.length, c.huella.reduce((s, p) => s + p[1], 0) / c.huella.length];
    const alBorde = c => { const q = centro(c); return Math.min(...M.zonaLibre.map((p, i) => G.distPuntoSegmento2(q, p, M.zonaLibre[(i + 1) % M.zonaLibre.length]))); };
    const solidos = [];
    const apinado = c => { const q = centro(c); return Math.max(0, SEPARA - Math.min(SEPARA, ...solidos.map(p => Math.hypot(p[0] - q[0], p[1] - q[1])))); };
    const hueco = c => Math.min(alBorde(c), ...colocados.filter(o => o.clase !== 'marco' && o.nivel !== 'aire').map(o => G.distanciaPoligonos(c.huella, o.huella)));

    // tirachinas: la espalda a la pared y la goma hacia dentro
    let derecha = r.siguiente() < 0.5;
    for (let i = 0; i < n.sling_lateral; i++, derecha = !derecha) {
      pon('sling_lateral', 60, ficha => {
        const [a, b] = ys(ficha), sep = HUECO + 0.026 + r.entre(0, 0.035);
        return { pos: [derecha ? x1 - sep : x0 + sep, r.entre(a, b)], giro: r.entre(-12, 12), espejo: derecha };
      });
    }
    // dianas sueltas: de cara a los flippers
    for (let i = 0; i < n.diana_suelta; i++) {
      pon('diana_suelta', 60, ficha => {
        const pos = enFranjas(ficha), g = Math.atan2(med.xc - pos[0], pos[1] - 0.08) / G.RAD;
        return { pos, giro: Math.abs(g) < INCLINADA ? INCLINADA * (g < 0 ? -1 : 1) : g };
      });
    }
    // decorado: variado (no se repite una pieza hasta haber puesto todas) y cerca de los bordes
    const bolsa = [];
    for (let i = 0; i < n.decorado; i++) {
      if (!bolsa.length) { const l = Object.keys(DECORADO); while (l.length) bolsa.push(l.splice(Math.floor(r.siguiente() * l.length), 1)[0]); }
      const id = bolsa.pop(), [g0, g1] = DECORADO[id];
      pon(id, 60, ficha => ({ pos: enFranjas(ficha), giro: signo() * r.entre(g0, g1), espejo: r.siguiente() < 0.5 }), c => alBorde(c) + APINADO * apinado(c));
    }
    pon('pentagrama_suelo', 80, ficha => ({ pos: enFranjas(ficha), giro: r.entre(-180, 180) }), c => Math.abs(centro(c)[0] - med.xc) + APINADO * apinado(c));
    // postes: en los huecos más grandes que queden
    for (let i = 0; i < n.poste_goma; i++) pon('poste_goma', 30, ficha => ({ pos: enFranjas(ficha), giro: 0 }), c => -hueco(c) + APINADO * apinado(c));
    return adornos;
  }

  // La mesa sin sus adornos, o sin los que cumplen cuales(adorno, i) (otra mesa; la dada no cambia).
  function quitar(mesa, cuales = () => true) {
    const fuera = (mesa.adornos || []).filter(cuales), antes = new Map(fuera.map(a => [a.id, a.antes || null]));
    return Object.assign({}, mesa, {
      adornos: (mesa.adornos || []).filter(a => !antes.has(a.id)),
      instancias: mesa.instancias.filter(i => antes.get(i.id) !== null).map(i => (antes.has(i.id) ? Object.assign({}, i, { modulo: antes.get(i.id) }) : i)),
    });
  }

  // Lo que prueba generar(), en orden, hasta que la mesa pasa: con todo; sin uno de cada tres (tres repartos, que cambian
  // los rebotes); y sin nada.
  const intentos = mesa => (mesa.adornos.length ? [mesa, ...[0, 1, 2].map(k => quitar(mesa, (a, i) => i % 3 === k)), quitar(mesa)] : [mesa]);

  PB.genAdornos = { CAMBIOS, DECORADO, HUECO, cuantas, poner, quitar, intentos };
  if (typeof module !== 'undefined' && module.exports) module.exports = PB.genAdornos;
})();
