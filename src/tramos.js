// Tramos generados: rampas, alambres y guías de suelo que unen puertos (diseño §7.4).
// Un tramo es { id, tipo:'rampa'|'alambre'|'guia_suelo', desde, hasta, puntos:[[x,y,z]], cambio?, lado? }.
// z de un punto = altura de la superficie por la que rueda la bola (suelo de la rampa o eje de los
// raíles bajos); en una guía de suelo, 0.
(function () {
  const PB = globalThis.PB = globalThis.PB || {};
  if (typeof module !== 'undefined' && module.exports) require('./geom.js');
  const G = PB.geom;

  const RAILES = [[0.009, 0], [-0.009, 0], [0.0155, 0.012], [-0.0155, 0.012]];
  const R_RAIL = 0.0016;
  // paredes de 0.028 sobre el suelo (no 0.017 como el perfil de INFERNUM): con 0.017 el borde quedaba a
  // 3.5 mm del ecuador de la bola y en los giros la bola lo saltaba
  const PERFIL_RAMPA = { anchoInterior: 0.038, alturaPared: 0.028 };
  const ANCHO_GUIA = 0.036;
  const REGLAS = { subida: 20, bajada: 30, radio: 0.06, zMax: 0.135, libre: 0.035, cerca: 0.10, cruce: 0.05, sepCruce: 0.04, sepGuia: 0.05 };
  const COMPATIBLES = { rampa: ['rampa', 'alambre', 'suelo'], alambre: ['alambre', 'suelo'], suelo: ['suelo'] };

  // Catmull-Rom centrípeta (Barry-Goldman) entre p1 y p2.
  function crc(p0, p1, p2, p3, u) {
    const t01 = Math.pow(G.len3(G.sub3(p1, p0)), 0.5) || 1e-6;
    const t12 = Math.pow(G.len3(G.sub3(p2, p1)), 0.5) || 1e-6;
    const t23 = Math.pow(G.len3(G.sub3(p3, p2)), 0.5) || 1e-6;
    const t0 = 0, t1 = t01, t2 = t1 + t12, t3 = t2 + t23, t = t1 + u * t12;
    const mix = (a, b, ta, tb) => a.map((v, k) => ((tb - t) * v + (t - ta) * b[k]) / (tb - ta));
    const A1 = mix(p0, p1, t0, t1), A2 = mix(p1, p2, t1, t2), A3 = mix(p2, p3, t2, t3);
    const B1 = mix(A1, A2, t0, t2), B2 = mix(A2, A3, t1, t3);
    return mix(B1, B2, t1, t2);
  }

  function trazar({ desde, hasta, via = [], paso = 0.01 }) {
    const dd = G.norm3(desde.dir), dh = G.norm3(hasta.dir);
    const ctrl = [desde.pos, G.add3(desde.pos, G.esc3(dd, 0.03)), ...via, G.sub3(hasta.pos, G.esc3(dh, 0.03)), hasta.pos];
    const ext = [G.sub3(G.esc3(ctrl[0], 2), ctrl[1]), ...ctrl, G.sub3(G.esc3(ctrl[ctrl.length - 1], 2), ctrl[ctrl.length - 2])];
    const denso = [ctrl[0].slice()];
    for (let i = 1; i < ext.length - 2; i++) for (let k = 1; k <= 40; k++) denso.push(crc(ext[i - 1], ext[i], ext[i + 1], ext[i + 2], k / 40));
    const acum = [0];
    for (let i = 1; i < denso.length; i++) acum.push(acum[i - 1] + G.len3(G.sub3(denso[i], denso[i - 1])));
    const L = acum[acum.length - 1], n = Math.max(1, Math.round(L / paso));
    const out = [desde.pos.slice()];
    let j = 1;
    for (let i = 1; i < n; i++) {
      const s = L * i / n;
      while (acum[j] < s) j++;
      const f = (s - acum[j - 1]) / ((acum[j] - acum[j - 1]) || 1e-12);
      out.push(denso[j - 1].map((v, k) => v + (denso[j][k] - v) * f));
    }
    out.push(hasta.pos.slice());
    return out;
  }

  const h2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function radioCirc(a, b, c) {
    const ab = h2(a, b), bc = h2(b, c), ca = h2(c, a);
    const area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
    return area < 1e-12 ? Infinity : ab * bc * ca / (4 * area);
  }
  const puertoDe = (colocados, ref) => {
    if (!ref || !ref.instancia) return null;
    const c = colocados.find(k => k.id === ref.instancia);
    return c ? (c.puertos || []).find(p => p.id === ref.puerto) || null : null;
  };

  function comprobar(tramo, { colocados = [], tramos = [], marco } = {}) {
    const e = [], P = tramo.puntos, n = P.length, fmt = v => v.toFixed(3);
    if (!P || n < 2) return ['puntos: al menos 2'];
    const suelo = tramo.tipo === 'guia_suelo';
    // pendiente en el sentido de la marcha, sobre unos 3 cm
    if (!suelo) for (let i = 0; i + 1 < n; i += 3) {
      const j = Math.min(n - 1, i + 3), dh = h2(P[i], P[j]), dz = P[j][2] - P[i][2];
      const ang = Math.atan2(dz, dh) * 180 / Math.PI;
      if (ang > REGLAS.subida) { e.push(`pendiente de subida ${ang.toFixed(1)}° > ${REGLAS.subida}° en el punto ${i}`); break; }
      if (ang < -REGLAS.bajada) { e.push(`pendiente de bajada ${(-ang).toFixed(1)}° > ${REGLAS.bajada}° en el punto ${i}`); break; }
    }
    for (let i = 3; i + 3 < n; i++) {
      const r = radioCirc(P[i - 3], P[i], P[i + 3]);
      if (r < REGLAS.radio) { e.push(`radio de curva ${fmt(r)} < ${REGLAS.radio} en el punto ${i}`); break; }
    }
    const zmax = Math.max(...P.map(p => p[2]));
    if (zmax > REGLAS.zMax) e.push(`supera z = ${REGLAS.zMax} (llega a ${fmt(zmax)})`);
    // altura libre por debajo (lejos de los extremos)
    const lejos = p => h2(p, P[0]) > REGLAS.cerca && h2(p, P[n - 1]) > REGLAS.cerca;
    for (const p of P) {
      if (!lejos(p)) continue;
      const sobre = colocados.find(c => c.huella && c.huella.length >= 3 && G.puntoEnPoligono([p[0], p[1]], c.huella));
      if (suelo) {
        if (sobre) { e.push(`la guía cruza la huella de ${sobre.id}`); break; }
        continue;
      }
      const libre = p[2] - 0.003, hace = sobre ? Math.max(REGLAS.libre, (sobre.alturaMax || 0) + 0.005) : REGLAS.libre;
      if (libre < hace - 1e-9) { e.push(`parte inferior a ${fmt(libre)} sobre ${sobre ? sobre.id : 'el suelo'} (mínimo ${hace === REGLAS.libre ? '0.035' : fmt(hace)})`); break; }
    }
    // cruces con otros tramos
    for (const t of tramos) {
      if (!t || t === tramo || t.id === tramo.id) continue;
      // sobre una guía de suelo cuentan también sus muros (0.04 de alto)
      const sep = (suelo || t.tipo === 'guia_suelo') ? REGLAS.sepGuia : REGLAS.sepCruce;
      let malo = null;
      for (const p of P) { for (const q of t.puntos) if (h2(p, q) < REGLAS.cruce && Math.abs(p[2] - q[2]) < sep) { malo = Math.abs(p[2] - q[2]); break; } if (malo !== null) break; }
      if (malo !== null) e.push(`cruza el tramo ${t.id} con separación vertical ${fmt(malo)} < ${sep}`);
    }
    // tipos de los puertos que une
    const a = puertoDe(colocados, tramo.desde), b = puertoDe(colocados, tramo.hasta);
    if (a && b && !(COMPATIBLES[a.tipo] || []).includes(b.tipo)) e.push(`tipos incompatibles: ${a.tipo} → ${b.tipo}`);
    return e;
  }

  // normal horizontal (izquierda de la marcha) en cada punto
  function normales(P) {
    return P.map((p, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      const t = G.norm2([b[0] - a[0], b[1] - a[1]]);
      return [-t[1], t[0]];
    });
  }
  const desplaza = (p, nrm, s, dz) => [p[0] + nrm[0] * s, p[1] + nrm[1] * s, p[2] + dz];

  function colisionadores(tramo) {
    const P = tramo.puntos, N = normales(P), out = [], id = tramo.id, n = P.length;
    // embudo: tras el cambio de rampa a alambre, los raíles altos salen de las paredes de la U y
    // se cierran en EMBUDO puntos, para que una bola descentrada no choque de frente con ellos
    const EMBUDO = 5, sAncho = PERFIL_RAMPA.anchoInterior / 2 + R_RAIL;
    const railes = (i0) => {
      const ajuste = (i, s, dz) => {
        if (i0 === 0 || dz === 0) return [s, dz];
        const f = Math.min(1, (i - i0) / EMBUDO);
        return [Math.sign(s) * (sAncho + (Math.abs(s) - sAncho) * f), PERFIL_RAMPA.alturaPared + (dz - PERFIL_RAMPA.alturaPared) * f];
      };
      for (const [s, dz] of RAILES) for (let i = i0; i + 1 < n; i++) {
        const [sa, za] = ajuste(i, s, dz), [sb, zb] = ajuste(i + 1, s, dz);
        out.push({ forma: 'capsula', a: desplaza(P[i], N[i], sa, za), b: desplaza(P[i + 1], N[i + 1], sb, zb), r: R_RAIL, material: 'metal', instancia: id });
      }
    };
    if (tramo.tipo === 'rampa') {
      const fin = tramo.cambio === undefined || tramo.cambio === null ? n - 1 : Math.max(0, Math.min(n - 1, tramo.cambio));
      const w = PERFIL_RAMPA.anchoInterior / 2, h = PERFIL_RAMPA.alturaPared, tris = [];
      const quad = (a, b, c, d) => tris.push(...a, ...b, ...c, ...a, ...c, ...d);
      for (let i = 0; i < fin; i++) {
        const L0 = desplaza(P[i], N[i], w, 0), R0 = desplaza(P[i], N[i], -w, 0), L1 = desplaza(P[i + 1], N[i + 1], w, 0), R1 = desplaza(P[i + 1], N[i + 1], -w, 0);
        quad(L0, R0, R1, L1);
        quad(L0, L1, G.add3(L1, [0, 0, h]), G.add3(L0, [0, 0, h]));
        quad(R0, G.add3(R0, [0, 0, h]), G.add3(R1, [0, 0, h]), R1);
      }
      if (tris.length) out.push({ forma: 'triangulos', tris, material: 'plastico', instancia: id });
      if (fin < n - 1) railes(fin);
    } else if (tramo.tipo === 'alambre') {
      railes(0);
    } else if (tramo.tipo === 'guia_suelo') {
      const d = ANCHO_GUIA / 2 + 0.002, lado = tramo.lado || 'ambos';
      const lados = lado === 'ambos' ? [d, -d] : lado === 'izq' ? [d] : [-d];
      for (const s of lados) for (let i = 0; i + 1 < n; i++) {
        const a = desplaza(P[i], N[i], s, 0), b = desplaza(P[i + 1], N[i + 1], s, 0);
        out.push({ forma: 'muro', a: [a[0], a[1]], b: [b[0], b[1]], grosor: 0.004, z0: 0, alto: 0.04, material: 'metal', instancia: id });
      }
    } else {
      throw new Error('tipo de tramo desconocido: ' + tramo.tipo);
    }
    // Sensor de fin, orientado con el tramo. En una guía de suelo el canal es más ancho que la guía:
    // la bola puede ir pegada a la pared del otro lado (en una órbita, la del marco).
    const u = P[n - 1], tg = G.norm2([u[0] - P[n - 2][0], u[1] - P[n - 2][1]]);
    let c = [u[0], u[1]], ancho = 0.02;
    if (tramo.tipo === 'guia_suelo') {
      // de la guía (lado del muro) a 0.065 por el lado abierto
      const izq = [-tg[1], tg[0]], abierto = tramo.lado === 'izq' ? -1 : 1;
      c = [u[0] + izq[0] * abierto * 0.02, u[1] + izq[1] * abierto * 0.02];
      ancho = 0.045;
    }
    out.push({ forma: 'sensor', c: [c[0], c[1], u[2] + 0.0135], medias: [0.02, ancho, 0.02], giro: Math.atan2(tg[1], tg[0]) * 180 / Math.PI, evento: 'paso', instancia: id, nodo: 'fin' });
    return out;
  }

  PB.tramos = { RAILES, R_RAIL, PERFIL_RAMPA, ANCHO_GUIA, REGLAS, trazar, comprobar, colisionadores };
  if (typeof module !== 'undefined' && module.exports) module.exports = PB.tramos;
})();
