// La norma de módulos (v2; las fichas v1 siguen valiendo): constantes, validación de fichas y colocación en espacio de mesa.
(function () {
  const PB = globalThis.PB = globalThis.PB || {};
  if (typeof module !== 'undefined' && module.exports) require('./geom.js');
  const G = PB.geom;

  const VERSION = 2;
  const VERSIONES = [1, 2];
  const NIVELES = ['suelo', 'aire'];
  const MANDOS = ['izq', 'der'];
  const ALTURA_LIMITE = 0.135;
  const MARGEN_BOLA = 0.032;
  const CLASES = ['marco', 'recorrido', 'obstaculo', 'decorado'];
  const FRANJAS = ['baja', 'tiros', 'alta'];
  const TIPOS_PUERTO = ['suelo', 'rampa', 'alambre', 'captura'];
  const SENTIDOS = ['entrada', 'salida', 'ambos'];
  const FORMAS = ['muro', 'cilindro', 'caja', 'superficie', 'sensor'];
  const MATERIALES = ['madera', 'plastico', 'goma', 'metal'];
  const ACTIVOS = ['bumper', 'sling', 'diana', 'scoop', 'flipper', 'compuerta', 'desvio', 'spinner'];
  const EVENTOS = ['golpe', 'paso', 'captura', 'expulsion', 'caida', 'cambio', 'giro'];
  const TOL_BORDE = 0.005;

  const esNum = x => typeof x === 'number' && Number.isFinite(x);
  const esVec = (v, n) => Array.isArray(v) && v.length === n && v.every(esNum);
  const esPoligono = p => Array.isArray(p) && p.length >= 3 && p.every(v => esVec(v, 2));

  function distBorde(p, poly) {
    let d = Infinity;
    for (let i = 0; i < poly.length; i++) d = Math.min(d, G.distPuntoSegmento2(p, poly[i], poly[(i + 1) % poly.length]));
    return d;
  }

  // Caja envolvente (espacio local) de un colisionador sólido; null si no aplica.
  function cajaColisionador(c) {
    const z0 = c.z0 || 0;
    if (c.forma === 'muro') {
      const xs = c.linea.map(p => p[0]), ys = c.linea.map(p => p[1]), g = c.grosor / 2;
      return [[Math.min(...xs) - g, Math.min(...ys) - g, z0], [Math.max(...xs) + g, Math.max(...ys) + g, z0 + c.alto]];
    }
    if (c.forma === 'cilindro') return [[c.centro[0] - c.radio, c.centro[1] - c.radio, z0], [c.centro[0] + c.radio, c.centro[1] + c.radio, z0 + c.alto]];
    if (c.forma === 'caja') {
      const h = c.medidas.map(m => m / 2), r = Math.hypot(h[0], h[1]);
      return [[c.centro[0] - r, c.centro[1] - r, c.centro[2] - h[2]], [c.centro[0] + r, c.centro[1] + r, c.centro[2] + h[2]]];
    }
    return null;
  }

  // ¿Hay un colisionador sólido que cubra el punto p (en planta) a la altura z?
  function cubreTapa(cols, cajas, tris, p, z) {
    for (const c of cols) {
      if (c.forma === 'muro') {
        const z0 = c.z0 || 0;
        if (z < z0 || z > z0 + c.alto || !Array.isArray(c.linea)) continue;
        for (let k = 0; k + 1 < c.linea.length; k++) if (G.distPuntoSegmento2(p, c.linea[k], c.linea[k + 1]) <= c.grosor / 2) return true;
      } else if (c.forma === 'cilindro') {
        const z0 = c.z0 || 0;
        if (z >= z0 && z <= z0 + c.alto && Math.hypot(p[0] - c.centro[0], p[1] - c.centro[1]) <= c.radio) return true;
      } else if (c.forma === 'caja') {
        if (Math.abs(z - c.centro[2]) > c.medidas[2] / 2) continue;
        const g = -(c.giro || 0) * G.RAD, cs = Math.cos(g), sn = Math.sin(g);
        const dx = p[0] - c.centro[0], dy = p[1] - c.centro[1];
        if (Math.abs(dx * cs - dy * sn) <= c.medidas[0] / 2 && Math.abs(dx * sn + dy * cs) <= c.medidas[1] / 2) return true;
      } else if (c.forma === 'superficie') {
        const t = tris[c.nodo] || [];
        for (let k = 0; k + 8 < t.length; k += 9) {
          const a = [t[k], t[k + 1]], b = [t[k + 3], t[k + 4]], d = [t[k + 6], t[k + 7]];
          const den = (b[1] - d[1]) * (a[0] - d[0]) + (d[0] - b[0]) * (a[1] - d[1]);
          if (Math.abs(den) < 1e-12) continue;
          const l1 = ((b[1] - d[1]) * (p[0] - d[0]) + (d[0] - b[0]) * (p[1] - d[1])) / den;
          const l2 = ((d[1] - a[1]) * (p[0] - d[0]) + (a[0] - d[0]) * (p[1] - d[1])) / den;
          const l3 = 1 - l1 - l2;
          if (l1 < -1e-9 || l2 < -1e-9 || l3 < -1e-9) continue;
          if (Math.abs(l1 * t[k + 2] + l2 * t[k + 5] + l3 * t[k + 8] - z) <= 0.006) return true;
        }
      }
    }
    return false;
  }

  function validarMacizos(f, cols, info, e) {
    f.macizos.forEach((m, i) => {
      const r = `macizos[${i}]`;
      if (!m || !esPoligono(m.poligono) || !esNum(m.alto) || m.alto <= 0) { e.push(`${r}: {poligono ≥3 puntos [x,y], alto positivo}`); return; }
      if (!info) return;
      const top = (f.nivel === 'aire' && esNum(f.z_base) ? f.z_base : 0) + m.alto;
      const n = m.poligono.length;
      const cen = [m.poligono.reduce((s, v) => s + v[0], 0) / n, m.poligono.reduce((s, v) => s + v[1], 0) / n];
      const puntos = [cen].concat(m.poligono.map(v => [v[0] + (cen[0] - v[0]) * 0.3, v[1] + (cen[1] - v[1]) * 0.3]));
      const sin = puntos.find(p => !cubreTapa(cols, info.cajas || {}, info.colTris || {}, p, top - 0.003));
      if (sin) e.push(`${r}: sin tapa sólida a su altura (${top.toFixed(3)} m) en [${sin[0].toFixed(3)}, ${sin[1].toFixed(3)}]`);
    });
  }

  function validarDesvio(a, r, cols, e, vistos) {
    if (typeof a.id !== 'string' || !a.id) e.push(`${r}.id: falta`);
    else if (vistos.ids.has(a.id)) e.push(`${r}.id: «${a.id}» duplicado`);
    else vistos.ids.add(a.id);
    if (!['a', 'b'].includes(a.inicial)) e.push(`${r}.inicial: 'a' o 'b'`);
    for (const [k, forma] of [['a', 'muro'], ['b', 'muro'], ['cambia', 'sensor']]) {
      const l = a[k];
      if (!Array.isArray(l) || !l.length || !l.every(j => Number.isInteger(j) && cols[j] && cols[j].forma === forma)) {
        e.push(`${r}.${k}: lista no vacía de índices de ${forma === 'muro' ? 'muros' : 'sensores'}`);
        continue;
      }
      for (const j of l) {
        if (vistos.cols.has(j)) e.push(`${r}.${k}: el colisionador ${j} está repetido o ya lo usa otro desvío (o el otro lado)`);
        vistos.cols.add(j);
      }
    }
  }

  function validarFicha(f, info) {
    const e = [];
    if (!f || typeof f !== 'object') return ['ficha: no es un objeto'];
    if (!VERSIONES.includes(f.norma)) e.push(`norma: debe ser ${VERSIONES.join(' o ')} (es ${f.norma})`);
    if (typeof f.id !== 'string' || !f.id) e.push('id: falta');
    if (!CLASES.includes(f.clase)) e.push(`clase: «${f.clase}» no es una de ${CLASES.join(', ')}`);
    if (typeof f.estilo !== 'string') e.push('estilo: falta');
    if (!Array.isArray(f.franjas) || !f.franjas.every(x => FRANJAS.includes(x))) e.push('franjas: deben ser de ' + FRANJAS.join(', '));
    if (!esNum(f.peso) || f.peso <= 0) e.push('peso: número positivo');
    if (!esVec(f.giro, 2) || f.giro[0] > f.giro[1]) e.push('giro: [min, max] con min ≤ max');
    if (typeof f.espejable !== 'boolean') e.push('espejable: true o false');
    if (!esNum(f.altura_max) || f.altura_max <= 0 || f.altura_max > ALTURA_LIMITE) e.push(`altura_max: entre 0 y ${ALTURA_LIMITE}`);
    const huellaOk = f.huella && esPoligono(f.huella.poligono) && esNum(f.huella.margen) && f.huella.margen >= 0;
    if (!huellaOk) e.push('huella: {poligono: ≥3 puntos [x,y], margen ≥ 0}');
    if (!Array.isArray(f.agujeros) || !f.agujeros.every(esPoligono)) e.push('agujeros: lista de polígonos');
    // Contrato de z: en la ficha, la z de puertos y colisionadores es local absoluta (z = 0 es el suelo de la mesa);
    // el alto de un macizo se mide desde z_base (en colocar, macizo.z0 = zBase).
    if (f.nivel !== undefined && !NIVELES.includes(f.nivel)) e.push(`nivel: «${f.nivel}» no es uno de ${NIVELES.join(', ')}`);
    if (f.nivel === 'aire') {
      if (!esNum(f.z_base) || f.z_base <= 0 || f.z_base > ALTURA_LIMITE) e.push(`z_base: entre 0 y ${ALTURA_LIMITE} en un módulo en el aire`);
      if (!Array.isArray(f.apoyos) || !f.apoyos.length) e.push('apoyos: un módulo en el aire necesita al menos uno');
      else f.apoyos.forEach((a, i) => { if (!a || !esVec(a.centro, 2) || !esNum(a.radio) || a.radio <= 0) e.push(`apoyos[${i}]: {centro [x,y], radio positivo}`); });
    }

    if (!Array.isArray(f.puertos)) e.push('puertos: falta la lista');
    else {
      const ids = new Set();
      f.puertos.forEach((p, i) => {
        const r = `puertos[${i}]`;
        if (typeof p.id !== 'string' || ids.has(p.id)) e.push(`${r}.id: falta o repetido`);
        ids.add(p.id);
        if (!TIPOS_PUERTO.includes(p.tipo)) e.push(`${r}.tipo: «${p.tipo}»`);
        if (!SENTIDOS.includes(p.sentido)) e.push(`${r}.sentido: «${p.sentido}»`);
        if (!esVec(p.pos, 3)) e.push(`${r}.pos: [x,y,z]`);
        if (!esVec(p.dir, 3) || G.len3(p.dir) === 0) e.push(`${r}.dir: [x,y,z] no nulo`);
        if (!esNum(p.ancho) || p.ancho <= 0) e.push(`${r}.ancho: positivo`);
        if (p.final !== undefined && typeof p.final !== 'boolean') e.push(`${r}.final: true o false`);
        if (p.cono_tiro !== undefined && (!esVec(p.cono_tiro, 2) || p.cono_tiro[0] > p.cono_tiro[1])) e.push(`${r}.cono_tiro: [a0, a1]`);
        if (p.vel_tiro !== undefined && (!esNum(p.vel_tiro) || p.vel_tiro <= 0)) e.push(`${r}.vel_tiro: m/s, positivo`);
        if (huellaOk && esVec(p.pos, 3) && f.clase !== 'marco') {
          const d = distBorde([p.pos[0], p.pos[1]], f.huella.poligono);
          if (d > TOL_BORDE) e.push(`${r}.pos: fuera del borde de la huella (${d.toFixed(3)} m)`);
        }
      });
    }

    const cols = Array.isArray(f.colisionadores) ? f.colisionadores : (e.push('colisionadores: falta la lista'), []);
    cols.forEach((c, i) => {
      const r = `colisionadores[${i}]`;
      if (!FORMAS.includes(c.forma)) { e.push(`${r}.forma: «${c.forma}»`); return; }
      if (c.forma !== 'sensor' && !MATERIALES.includes(c.material)) e.push(`${r}.material: «${c.material}»`);
      if (c.forma === 'muro') {
        if (!Array.isArray(c.linea) || c.linea.length < 2 || !c.linea.every(v => esVec(v, 2))) e.push(`${r}.linea: ≥2 puntos`);
        if (!esNum(c.grosor) || c.grosor <= 0 || !esNum(c.alto) || c.alto <= 0) e.push(`${r}: grosor y alto positivos`);
        if (c.paso !== undefined && !esVec(c.paso, 2)) e.push(`${r}.paso: [nx, ny]`);
      } else if (c.forma === 'cilindro') {
        if (!esVec(c.centro, 2) || !esNum(c.radio) || c.radio <= 0 || !esNum(c.alto) || c.alto <= 0) e.push(`${r}: centro [x,y], radio y alto positivos`);
      } else if (c.forma === 'caja') {
        if (!esVec(c.centro, 3) || !esVec(c.medidas, 3)) e.push(`${r}: centro [x,y,z] y medidas [x,y,z]`);
      } else if (c.forma === 'superficie') {
        if (typeof c.nodo !== 'string' || !c.nodo.startsWith('col_')) e.push(`${r}.nodo: un nodo col_*`);
      } else if (c.forma === 'sensor') {
        if (!c.caja || !esVec(c.caja.centro, 3) || !esVec(c.caja.medidas, 3)) e.push(`${r}.caja: {centro, medidas}`);
        if (typeof c.evento !== 'string') e.push(`${r}.evento: falta`);
        if (c.captura) {
          const pu = Array.isArray(f.puertos) && f.puertos.find(p => p.id === c.captura.puerto);
          if (!pu || !esNum(c.captura.retener) || !esNum(c.captura.velocidad)) e.push(`${r}.captura: {retener, puerto existente, velocidad}`);
        }
      }
    });

    const activos = Array.isArray(f.activos) ? f.activos : (e.push('activos: falta la lista'), []);
    const vistosDesvio = { ids: new Set(), cols: new Set() };
    activos.forEach((a, i) => {
      const r = `activos[${i}]`;
      if (!ACTIVOS.includes(a.tipo)) e.push(`${r}.tipo: «${a.tipo}»`);
      if (a.tipo === 'flipper') {
        if (!esVec(a.pivote, 2) || !['L', 'r0', 'r1', 'alto', 'reposo', 'arriba'].every(k => esNum(a[k])) || typeof a.id !== 'string') {
          e.push(`${r}: flipper con id, pivote, L, r0, r1, alto, reposo y arriba`);
        }
        if (f.norma === 2 && !MANDOS.includes(a.mando)) e.push(`${r}.mando: «${a.mando}» debe ser ${MANDOS.join(' o ')}`);
        else if (a.mando !== undefined && !MANDOS.includes(a.mando)) e.push(`${r}.mando: «${a.mando}» debe ser ${MANDOS.join(' o ')}`);
      } else if (a.tipo === 'desvio') {
        validarDesvio(a, r, cols, e, vistosDesvio);
      } else if (a.tipo === 'spinner') {
        if (!Number.isInteger(a.colisionador) || !cols[a.colisionador] || cols[a.colisionador].forma !== 'sensor') e.push(`${r}.colisionador: índice ${a.colisionador} no es un sensor`);
        if (typeof a.nodo !== 'string' || !a.nodo) e.push(`${r}.nodo: falta`);
        if (a.perdida !== undefined && (!esNum(a.perdida) || a.perdida <= 0 || a.perdida >= 1)) e.push(`${r}.perdida: entre 0 y 1 sin incluirlos`);
      } else if (!Number.isInteger(a.colisionador) || a.colisionador < 0 || a.colisionador >= cols.length) {
        e.push(`${r}.colisionador: índice ${a.colisionador} no existe`);
      }
    });
    if (!Array.isArray(f.eventos) || !f.eventos.every(x => EVENTOS.includes(x))) e.push('eventos: deben ser de ' + EVENTOS.join(', '));

    if (f.macizos !== undefined) {
      if (!Array.isArray(f.macizos)) e.push('macizos: lista de {poligono, alto}');
      else validarMacizos(f, cols, info, e);
    }

    if (info) {
      if (info.estanco !== true) e.push('malla: no es estanca (WT=ok NM=0)');
      if (info.tieneTexto && f.espejable) e.push('espejable: debe ser false porque el módulo usa text3d');
      const cajas = info.cajas || {};
      for (const [n, c] of Object.entries(cajas)) {
        if (esNum(f.altura_max) && c[1][2] > f.altura_max + 0.001) e.push(`altura_max: el nodo ${n} llega a ${c[1][2].toFixed(3)}`);
      }
      const citados = [];
      cols.forEach(c => { if (c.forma === 'superficie') citados.push(c.nodo); });
      activos.forEach(a => { if (a.nodo) citados.push(a.nodo); });
      for (const n of citados) if (!cajas[n]) e.push(`nodos: ${n} no existe en el GLB`);
      const visibles = Object.entries(cajas).filter(([n]) => !n.startsWith('col_')).map(([, c]) => c);
      if (visibles.length) {
        const lo = [0, 1, 2].map(k => Math.min(...visibles.map(c => c[0][k])) - 0.01);
        const hi = [0, 1, 2].map(k => Math.max(...visibles.map(c => c[1][k])) + 0.01);
        cols.forEach((c, i) => {
          if (!FORMAS.includes(c.forma)) return;
          let b = null;
          try { b = cajaColisionador(c); } catch (_) { b = null; }
          if (b && [0, 1, 2].some(k => b[0][k] < lo[k] || b[1][k] > hi[k])) e.push(`colisionadores[${i}]: se sale de la malla visible`);
        });
      }
    }
    return e;
  }

  function anguloDe(d) { return Math.atan2(d[1], d[0]) / G.RAD; }

  function colocar(f, info, col, idInstancia) {
    const giro = col.giro || 0, espejo = !!col.espejo;
    const T2 = p => G.transformar2(p, col);
    const T3 = p => G.transformar3(p, col);
    const D3 = d => G.transformarDir3(d, col);
    const aire = f.nivel === 'aire';
    const zBase = aire ? f.z_base : 0;
    const angulo = a => (espejo ? 180 - a : a) + giro;

    const puertos = (f.puertos || []).map(p => {
      const dir = D3(p.dir);
      const out = { id: p.id, tipo: p.tipo, sentido: p.sentido, pos: T3(p.pos), dir, ancho: p.ancho };
      if (p.cono_tiro) {
        const base = anguloDe(dir);
        const c = espejo ? [-p.cono_tiro[1], -p.cono_tiro[0]] : p.cono_tiro;
        out.cono = [base + c[0], base + c[1]];
      }
      if (p.vel_tiro !== undefined) out.vel_tiro = p.vel_tiro;
      if (p.final) out.final = true;
      return out;
    });

    const porIndice = [];
    const colisionadores = [];
    (f.colisionadores || []).forEach((c, i) => {
      const base = { instancia: idInstancia };
      if (c.nodo && c.forma !== 'superficie') base.nodo = c.nodo;
      const hechos = [];
      if (c.forma === 'muro') {
        for (let k = 0; k + 1 < c.linea.length; k++) {
          const m = Object.assign({ forma: 'muro', a: T2(c.linea[k]), b: T2(c.linea[k + 1]), grosor: c.grosor, z0: c.z0 || 0, alto: c.alto, material: c.material }, base);
          if (c.paso) m.paso = G.norm2(G.transformarDir2(c.paso, col));
          hechos.push(m);
        }
      } else if (c.forma === 'cilindro') {
        hechos.push(Object.assign({ forma: 'cilindro', c: T2(c.centro), r: c.radio, z0: c.z0 || 0, alto: c.alto, material: c.material }, base));
      } else if (c.forma === 'caja') {
        hechos.push(Object.assign({ forma: 'caja', c: T3(c.centro), medias: c.medidas.map(m => m / 2), giro: (espejo ? -(c.giro || 0) : (c.giro || 0)) + giro, material: c.material }, base));
      } else if (c.forma === 'superficie') {
        const src = (info && info.colTris && info.colTris[c.nodo]) || [];
        const tris = new Array(src.length);
        for (let k = 0; k < src.length; k += 3) {
          const q = T3([src[k], src[k + 1], src[k + 2]]);
          tris[k] = q[0]; tris[k + 1] = q[1]; tris[k + 2] = q[2];
        }
        hechos.push(Object.assign({ forma: 'triangulos', tris, material: c.material }, base));
      } else if (c.forma === 'sensor') {
        const s = Object.assign({ forma: 'sensor', c: T3(c.caja.centro), medias: c.caja.medidas.map(m => m / 2), giro: (espejo ? -(c.caja.giro || 0) : (c.caja.giro || 0)) + giro, evento: c.evento }, base);
        if (c.captura) {
          const pu = puertos.find(p => p.id === c.captura.puerto);
          s.captura = { retener: c.captura.retener, pos: pu.pos.slice(), dir: G.norm3(pu.dir), velocidad: c.captura.velocidad };
        }
        hechos.push(s);
      }
      porIndice[i] = hechos;
      colisionadores.push(...hechos);
    });

    const flippers = [];
    const desvios = [];
    for (const a of f.activos || []) {
      if (a.tipo === 'flipper') {
        const fl = { id: a.id, pivote: T2(a.pivote), L: a.L, r0: a.r0, r1: a.r1, alto: a.alto, reposo: angulo(a.reposo), arriba: angulo(a.arriba), nodo: a.nodo, instancia: idInstancia };
        // Una ficha v1 sin mando usa su id (izq/der) como mando, antes de aplicar el espejo.
        const m0 = a.mando !== undefined ? a.mando : (MANDOS.includes(a.id) ? a.id : undefined);
        if (m0) fl.mando = espejo ? (m0 === 'izq' ? 'der' : 'izq') : m0;
        flippers.push(fl);
        continue;
      }
      if (a.tipo === 'desvio') {
        const id = `${idInstancia}:${a.id}`;
        desvios.push({ id, inicial: a.inicial });
        for (const [k, lado] of [['a', 'a'], ['b', 'b']]) for (const j of a[k]) for (const h of porIndice[j] || []) h.desvio = { id, lado };
        for (const j of a.cambia) for (const h of porIndice[j] || []) h.desvio = { id, cambia: true };
        continue;
      }
      for (const h of porIndice[a.colisionador] || []) {
        const act = { tipo: a.tipo };
        if (a.impulso !== undefined) act.impulso = a.impulso;
        if (a.perdida !== undefined) act.perdida = a.perdida;
        if (h.forma !== 'sensor' || a.tipo === 'spinner') h.activo = act;
        if (a.nodo) h.nodo = a.nodo;
      }
    }

    return {
      id: idInstancia,
      modulo: f.id,
      clase: f.clase,
      huella: G.antihorario(f.huella.poligono.map(T2)),
      margen: f.huella.margen,
      agujeros: (f.agujeros || []).map(a => G.antihorario(a.map(T2))),
      puertos,
      colisionadores,
      flippers,
      alturaMax: f.altura_max,
      nivel: aire ? 'aire' : 'suelo',
      zBase,
      apoyos: aire ? (f.apoyos || []).map(a => ({ c: T2(a.centro), r: a.radio })) : [],
      macizos: (f.macizos || []).map(m => ({ poligono: G.antihorario(m.poligono.map(T2)), alto: m.alto, z0: zBase })),
      desvios,
    };
  }

  PB.norma = { VERSION, VERSIONES, NIVELES, ALTURA_LIMITE, MARGEN_BOLA, CLASES, FRANJAS, TIPOS_PUERTO, SENTIDOS, FORMAS, MATERIALES, ACTIVOS, EVENTOS, validarFicha, colocar, cajaColisionador };
  if (typeof module !== 'undefined' && module.exports) module.exports = PB.norma;
})();
