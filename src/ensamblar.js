// Mesa (descripción JSON) + biblioteca de módulos -> mundo físico listo para jugar o validar.
(function () {
  const PB = globalThis.PB = globalThis.PB || {};
  if (typeof module !== 'undefined' && module.exports) {
    require('./geom.js'); require('./norma.js'); require('./fisica.js'); require('./marco.js');
    try { require('./tramos.js'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
  }

  function mundo(mesa, biblioteca) {
    const marco = PB.marco.construir(mesa.fx, mesa.fy, { orbitas: mesa.orbitas || { izq: false, der: false } });
    const colocados = {};
    for (const ins of mesa.instancias) {
      const b = biblioteca[ins.modulo];
      if (!b) throw new Error('módulo desconocido: ' + ins.modulo);
      colocados[ins.id] = PB.norma.colocar(b.ficha, b.info, ins, ins.id);
    }
    const lista = Object.values(colocados);
    const m = PB.fisica.crearMundo({ limites: marco.limites, agujeros: lista.flatMap(c => c.agujeros) });
    for (const c of marco.colisionadores) m.anadir(c);
    for (const c of lista) for (const k of c.colisionadores) m.anadir(k);
    if (PB.tramos) for (const t of mesa.tramos || []) for (const k of PB.tramos.colisionadores(t)) m.anadir(k);
    for (const c of lista) for (const d of c.desvios || []) m.anadirDesvio(d);
    // clave del flipper: su id en la zona baja ('zb'); '<instancia>:<id>' en cualquier otro módulo
    const flippers = {}, porMando = { izq: [], der: [] };
    for (const c of lista) for (const f of c.flippers) {
      const clave = f.instancia === 'zb' ? f.id : `${f.instancia}:${f.id}`;
      const fl = m.anadirFlipper(f);
      fl.clave = clave;
      flippers[clave] = fl;
      if (fl.mando) porMando[fl.mando].push(fl);
    }
    return { mundo: m, marco, colocados, flippers, porMando };
  }

  PB.ensamblar = { mundo };
  if (typeof module !== 'undefined' && module.exports) module.exports = PB.ensamblar;
})();
