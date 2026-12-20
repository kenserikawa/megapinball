// Trazados del generador: la tortuga, los perfiles de altura y los trazados de los tramos (rampa a
// retorno, rampa a caída, rampa a la entrada elevada de otro módulo, guía de órbita y bajada de
// órbita). Cada trazado recibe el contexto de la ronda: ctx = { M, med, zb, r, anota, pasillos,
// comprobar, interior }.
// Las llamadas a ctx.r (el generador aleatorio) fijan la semilla: no cambiar su orden.
(function () {
  const PB = globalThis.PB = globalThis.PB || {};
  if (typeof module !== 'undefined' && module.exports) {
    require('./rng.js'); require('./geom.js'); require('./tramos.js');
  }
  const G = PB.geom;
  const RAD = Math.PI / 180;
  const angulo = v => Math.atan2(v[1], v[0]) / RAD;
  const normAng = a => { a = ((a + 180) % 360 + 360) % 360 - 180; return a === -180 ? 180 : a; };
  const puertoDe = (c, id) => c.puertos.find(q => q.id === id);
  function interior(p, med, inset) {
    if (p[0] < med.paredIzq + inset || p[0] > med.caraLanzador - inset) return false;
    if (p[1] > med.centroArco[1] && Math.hypot(p[0] - med.centroArco[0], p[1] - med.centroArco[1]) > med.r - inset) return false;
    return true;
  }

  const conCambio = puntos => { let k = 0; puntos.forEach((p, i) => { if (p[2] > puntos[k][2]) k = i; }); return k; };
  // Paso de rampa a alambre: en la cima. Si el tramo sale llano (de una salida del desvío, la cima es su
  // primer punto), al final del llano y como pronto a 8 puntos de la salida: la bola sale de la paleta
  // descentrada y, si los raíles empezaran enseguida, chocaría con la punta de uno y saltaría.
  function cambioAAlambre(puntos) {
    const k = conCambio(puntos);
    if (k > 0) return k;
    let fin = 0;
    while (fin + 1 < puntos.length && puntos[fin + 1][2] >= puntos[0][2] - 1e-6) fin++;
    return Math.min(puntos.length - 2, Math.max(fin, 8));
  }
  // Puntos de paso para trazar(): uno de cada dos, sin los que quedan a menos de 0.05 de los
  // extremos (trazar ya añade un punto de control a 0.03 de cada uno y se volvería sobre sí mismo).
  const viaUtil = (pts, a, b) => pts.filter((p, k) => k % 2 === 1 && Math.hypot(p[0] - a[0], p[1] - a[1]) > 0.05 && Math.hypot(p[0] - b[0], p[1] - b[1]) > 0.05);
  // Tortuga: camino 2D hecho de rectas y arcos de radio fijo, muestreado cada 0.02.
  function tortuga(p0, grados) {
    const t = { p: p0.slice(0, 2), h: grados, pts: [], largo: 0 };
    t.avanza = L => {
      const n = Math.max(1, Math.round(L / 0.02)), u = [Math.cos(t.h * RAD), Math.sin(t.h * RAD)];
      for (let k = 1; k <= n; k++) t.pts.push([t.p[0] + u[0] * L * k / n, t.p[1] + u[1] * L * k / n, t.largo + L * k / n]);
      t.p = [t.p[0] + u[0] * L, t.p[1] + u[1] * L]; t.largo += L; return t;
    };
    t.gira = (rho, delta) => {
      const sg = Math.sign(delta) || 1, h0 = t.h * RAD;
      const c = [t.p[0] - sg * rho * Math.sin(h0), t.p[1] + sg * rho * Math.cos(h0)];
      const L = rho * Math.abs(delta) * RAD, n = Math.max(1, Math.round(L / 0.02));
      for (let k = 1; k <= n; k++) {
        const a = h0 + delta * RAD * k / n;
        t.pts.push([c[0] + sg * rho * Math.sin(a), c[1] - sg * rho * Math.cos(a), t.largo + L * k / n]);
      }
      t.h += delta; t.p = t.pts[t.pts.length - 1].slice(0, 2); t.largo += L; return t;
    };
    return t;
  }
  // Perfil de altura de las rampas, función de la distancia horizontal recorrida. Empalma con la salida
  // del módulo (pendiente S0) y con el retorno de alambre (−S_FIN), y no se allana más deprisa que KC
  // (curvatura convexa, 1/m): una bola a 3 m/s se separa del suelo con κ > g/v² ≈ 1.1.
  const S0 = 0.3, S_FIN = 0.2, KC = 1.2;
  // Sube con pendiente s0, se allana a la meseta (ztop o menos), se curva y baja con pendiente sFin
  // hasta zEnd. Con s0 = S0 y sFin = S_FIN es el perfil de los retornos de la v1.
  function perfilSubeBaja(L, z0, s0, ztop, zEnd, sFin) {
    const b = s0 / KC, c = sFin / KC;
    // L = a + b + meseta + c + e; con meseta 0, la cima más alta posible es ztMax
    const ztMax = (L - b / 2 - c / 2 + z0 / s0 + zEnd / sFin) / (1 / s0 + 1 / sFin);
    const zt = Math.min(ztop, ztMax);
    const a = (zt - z0 - s0 * b / 2) / s0, e = (zt - zEnd - sFin * c / 2) / sFin;
    if (a < 0 || e < 0) return null;
    const l1 = a, l2 = a + b, l3 = L - c - e, l4 = L - e;
    return l => l <= l1 ? z0 + s0 * l
      : l <= l2 ? z0 + s0 * a + s0 * ((l - l1) - (l - l1) ** 2 / (2 * b))
        : l <= l3 ? zt
          : l <= l4 ? zt - sFin * (l - l3) ** 2 / (2 * c)
            : zt - sFin * c / 2 - sFin * (l - l4);
  }
  const perfilRetorno = (L, z0, ztop, zEnd) => perfilSubeBaja(L, z0, S0, ztop, zEnd, S_FIN);
  // Pendiente (dz por unidad horizontal) de la dirección de un puerto.
  const pendiente = d => d[2] / (Math.hypot(d[0], d[1]) || 1);
  // Perfil entre dos puertos: sale con la pendiente s0 de la salida y llega con la pendiente −sFin de la
  // entrada. Si s0 = 0 (una salida llana, como las del desvío) no sube: va llano a z0. Si sFin = 0 (una
  // entrada llana, como la del desvío) llega llano: sube hasta zEnd y sigue llano. La curvatura convexa
  // sigue acotada por KC. null si el tramo es demasiado corto.
  function perfilPuertos(L, z0, s0, ztop, zEnd, sFin) {
    const sube = s0 > 1e-6, baja = sFin > 1e-6;
    if (sube && baja) return perfilSubeBaja(L, z0, s0, ztop, zEnd, sFin);
    if (sube) {
      const b = s0 / KC, a = (zEnd - z0 - s0 * b / 2) / s0;
      if (a < 0 || a + b > L) return null;
      return l => l <= a ? z0 + s0 * l : l <= a + b ? z0 + s0 * a + s0 * ((l - a) - (l - a) ** 2 / (2 * b)) : zEnd;
    }
    if (baja) {
      const c = sFin / KC, e = (z0 - zEnd - sFin * c / 2) / sFin;
      if (e < 0 || c + e > L) return null;
      const l3 = L - c - e, l4 = L - e;
      return l => l <= l3 ? z0 : l <= l4 ? z0 - sFin * (l - l3) ** 2 / (2 * c) : z0 - sFin * c / 2 - sFin * (l - l4);
    }
    return Math.abs(z0 - zEnd) < 1e-6 ? () => z0 : null;
  }
  // Perfil de una rampa a caída: recta y después se allana (llana desde el principio si la salida es
  // llana); la bola sale por el final.
  function perfilCaida(z0, s0 = S0) {
    if (s0 <= 1e-6) return () => z0;
    const a = 0.04, b = s0 / KC;
    return l => l <= a ? z0 + s0 * l : z0 + s0 * a + s0 * (Math.min(l - a, b) - Math.min(l - a, b) ** 2 / (2 * b));
  }
  function conPerfil(puntos, zDe) {
    let l = 0;
    return puntos.map((p, i) => {
      if (i) l += Math.hypot(p[0] - puntos[i - 1][0], p[1] - puntos[i - 1][1]);
      return [p[0], p[1], Math.round(zDe(l) * 1e5) / 1e5];
    });
  }
  const largoXY = pts => pts.reduce((acc, p, i) => i ? acc + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0, 0);
  // Rampa de un tiro a un retorno elevado de la zona baja: sube recto, gira 90° hacia la pared del
  // retorno, la cruza, gira 90° hacia abajo, baja pegada a la pared y entra en el inlane con una S.
  const RHO = 0.075, RHO_S = 0.08;
  const GIRO_MAX = 240;
  function rampaARetorno(ctx, c, sal, puerto, ztop) {
    const { med, zb, r, anota } = ctx;
    const T = puertoDe(zb, puerto), lado = Math.sign(T.pos[0]);
    const S = sal.pos, ds = G.norm2([sal.dir[0], sal.dir[1]]);
    const xw = lado < 0 ? med.paredIzq + 0.04 : med.caraLanzador - 0.04;
    const tt = tortuga(S, angulo(ds)).avanza(r.entre(0.06, 0.14));
    let dirX = Math.sign(xw - tt.p[0]), xBaja = xw, iTop;
    if ((xw - dirX * 2 * RHO - tt.p[0]) * dirX >= 0) {
      // por fuera: gira hacia la pared del retorno, la cruza y baja pegada a ella
      tt.gira(RHO, normAng((dirX > 0 ? 0 : 180) - tt.h));
      tt.avanza(Math.max(0.001, (xw - dirX * RHO - tt.p[0]) * dirX));
      iTop = tt.pts.length - 1;
      tt.gira(RHO, normAng(270 - tt.h));
    } else {
      // demasiado cerca de esa pared: media vuelta hacia dentro y baja por el centro
      tt.gira(RHO, normAng(90 - tt.h));
      tt.gira(RHO, dirX > 0 ? 90 : -90);
      iTop = tt.pts.length - 1;
      tt.gira(RHO, dirX > 0 ? 90 : -90);
      xBaja = tt.p[0];
    }
    // S final: de la bajada (xBaja) a la x del retorno
    const dx = Math.abs(T.pos[0] - xBaja), alfa = Math.acos(Math.max(-1, 1 - dx / (2 * RHO_S))) / RAD;
    const altoS = dx < 0.002 ? 0 : 2 * RHO_S * Math.sin(alfa * RAD);
    const bajada = tt.p[1] - (T.pos[1] + 0.08) - altoS;
    if (bajada < 0.02) { anota('retorno ' + c.id + ': la bajada no cabe'); return null; }
    tt.avanza(bajada);
    if (dx > 2 * RHO_S) { anota('retorno ' + c.id + ': la S final no cabe'); return null; }
    // bajando (rumbo 270°), girar en sentido antihorario lleva hacia +X
    if (altoS > 0) { const sg = Math.sign(T.pos[0] - xBaja); tt.gira(RHO_S, sg * alfa).gira(RHO_S, -sg * alfa); }
    if (!tt.pts.every(p => interior(p, med, 0.035) || Math.hypot(p[0] - T.pos[0], p[1] - T.pos[1]) < 0.12)) { anota('retorno ' + c.id + ': la vuelta no cabe'); return null; }
    // z: perfil de retorno (sube, meseta a ztop o menos, baja al alambre del inlane); desde una salida
    // llana no sube
    const s0 = pendiente(sal.dir), sFin = -pendiente(T.dir);
    const z1 = perfilPuertos(tt.largo, S[2], s0, ztop, T.pos[2], sFin);
    if (!z1) { anota('retorno ' + c.id + ': demasiado corta para subir y bajar'); return null; }
    const via = tt.pts.map(([x, y, l]) => [x, y, z1(l)]);
    const xy = PB.tramos.trazar({ desde: { pos: S, dir: sal.dir }, hasta: { pos: T.pos, dir: T.dir }, via: viaUtil(via, S, T.pos) });
    const zDe = perfilPuertos(largoXY(xy), S[2], s0, ztop, T.pos[2], sFin);
    if (!zDe) { anota('retorno ' + c.id + ': demasiado corta para subir y bajar'); return null; }
    const puntos = conPerfil(xy, zDe);
    return { id: 'tr_' + c.id, tipo: 'rampa', desde: { instancia: c.id, puerto: sal.id }, hasta: { instancia: 'zb', puerto }, puntos, cambio: cambioAAlambre(puntos) };
  }
  function rampaACaida(ctx, c, sal) {
    const { M, med, r, anota } = ctx, altaF = M.franjas.alta;
    const S = sal.pos, ds = G.norm2([sal.dir[0], sal.dir[1]]);
    if (pendiente(sal.dir) <= 1e-6) {
      // desde una salida llana (el desvío, ya en alto): un tramo corto y recto, llano; la bola cae por el
      // final. Más largo, la bola, que sale despacio y cuesta arriba por la inclinación de la mesa, se para.
      const tt = tortuga(S, angulo(ds)).avanza(r.entre(0.12, 0.16));
      const fin = tt.pts[tt.pts.length - 1];
      if (!tt.pts.every(p => interior(p, med, 0.04))) { anota('retorno ' + c.id + ': la caída no cabe'); return null; }
      const E = [fin[0], fin[1], S[2]];
      const xy = PB.tramos.trazar({ desde: { pos: S, dir: sal.dir }, hasta: { pos: E, dir: [ds[0], ds[1], 0] } });
      return { id: 'tr_' + c.id, tipo: 'rampa', desde: { instancia: c.id, puerto: sal.id }, hasta: { caida: [E[0], E[1]] }, puntos: conPerfil(xy, () => S[2]) };
    }
    const yMin = altaF[0] + 0.03;
    const tt = tortuga(S, angulo(ds)).avanza(r.entre(0.04, 0.10)).gira(0.09, normAng(90 - angulo(ds)));
    const falta = Math.max(0.04, yMin - tt.p[1]) + r.entre(0, 0.06);
    tt.avanza(falta);
    const fin = tt.pts[tt.pts.length - 1];
    if (tt.largo < 0.14 || !tt.pts.every(p => interior(p, med, 0.04))) { anota('retorno ' + c.id + ': la caída no cabe'); return null; }
    const zDe = perfilCaida(S[2], pendiente(sal.dir));
    const E = [fin[0], fin[1], zDe(tt.largo)];
    const via = viaUtil(tt.pts.map(([x, y, l]) => [x, y, zDe(l)]), S, E);
    const xy = PB.tramos.trazar({ desde: { pos: S, dir: sal.dir }, hasta: { pos: E, dir: [0, 1, 0] }, via });
    const puntos = conPerfil(xy, zDe);
    return { id: 'tr_' + c.id, tipo: 'rampa', desde: { instancia: c.id, puerto: sal.id }, hasta: { caida: [E[0], E[1]] }, puntos, cambio: conCambio(puntos) };
  }
  // Caminos de Dubins con forma giro–recta–giro, de radio rho, de (p1, rumbo h1) a (p2, rumbo h2), en
  // grados, de menor a mayor largo. giros: grados con signo (+ antihorario), recta: largo del tramo recto.
  function dubins(p1, h1, p2, h2, rho) {
    const mod = a => ((a % 360) + 360) % 360;
    const lado = (h, g) => [Math.cos((h + 90 * g) * RAD), Math.sin((h + 90 * g) * RAD)];
    const out = [];
    for (const [g1, g2] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const n1 = lado(h1, g1), n2 = lado(h2, g2);
      const c1 = [p1[0] + rho * n1[0], p1[1] + rho * n1[1]], c2 = [p2[0] + rho * n2[0], p2[1] + rho * n2[1]];
      const dx = c2[0] - c1[0], dy = c2[1] - c1[1], D = Math.hypot(dx, dy), th = angulo([dx, dy]);
      let phi = th, recta = D;
      if (g1 !== g2) {
        // tangente interior: los centros, a 2·rho de la recta por lados opuestos
        if (D < 2 * rho) continue;
        recta = Math.sqrt(D * D - 4 * rho * rho);
        phi = th + g1 * Math.atan2(2 * rho, recta) / RAD;
      }
      const a1 = g1 > 0 ? mod(phi - h1) : mod(h1 - phi), a2 = g2 > 0 ? mod(h2 - phi) : mod(phi - h2);
      out.push({ giros: [g1 * a1, g2 * a2], recta, largo: rho * (a1 + a2) * RAD + recta });
    }
    return out.sort((a, b) => a.largo - b.largo);
  }
  // Rampa de una salida a la entrada elevada T de un módulo ya colocado (T es el puerto colocado y lleva
  // además `instancia`, el id del módulo): recto un poco, el camino de Dubins más corto que cabe en la
  // mesa (radio RHO) y un tramo recto hasta la entrada. Perfil acotado de la v1 que sale con la pendiente
  // de la salida y termina a T.pos[2] con la de la entrada (llano si es de rampa). Si la entrada es de
  // alambre, el recto final mide 0.12 y es de alambre: el cambio va en la cima o, si después de ella aún
  // gira, al acabar el último giro (en una curva de alambre de radio RHO una bola a más de 1 m/s se sale).
  // giroMax: lo más que puede girar en total (grados); cada vuelta frena la bola contra la pared. cerca: a menos de
  // esto de la entrada el camino puede pasar junto a las paredes de la mesa (lo pide la llegada de un flipper
  // lateral, pegada a su pared: gen_cadenas, CERCA_LATERAL).
  function rampaAPuerto(ctx, c, sal, T, ztop, { giroMax = GIRO_MAX, cerca = 0.12 } = {}) {
    const { med, r, anota } = ctx;
    const S = sal.pos, hs = angulo(sal.dir), hT = angulo(T.dir);
    const l0 = r.entre(0.04, 0.10), lf = T.tipo === 'alambre' ? 0.12 : 0.06;
    const p1 = [S[0] + l0 * Math.cos(hs * RAD), S[1] + l0 * Math.sin(hs * RAD)];
    const p2 = [T.pos[0] - lf * Math.cos(hT * RAD), T.pos[1] - lf * Math.sin(hT * RAD)];
    const s0 = pendiente(sal.dir), sFin = -pendiente(T.dir);
    for (const k of dubins(p1, hs, p2, hT, RHO)) {
      if (Math.abs(k.giros[0]) + Math.abs(k.giros[1]) > giroMax) continue;
      const tt = tortuga(S, hs).avanza(l0);
      if (Math.abs(k.giros[0]) > 1e-6) tt.gira(RHO, k.giros[0]);
      if (k.recta > 1e-6) tt.avanza(k.recta);
      if (Math.abs(k.giros[1]) > 1e-6) tt.gira(RHO, k.giros[1]);
      tt.avanza(lf);
      if (!tt.pts.every(p => interior(p, med, 0.035) || Math.hypot(p[0] - T.pos[0], p[1] - T.pos[1]) < cerca)) continue;
      const z1 = perfilPuertos(tt.largo, S[2], s0, ztop, T.pos[2], sFin);
      if (!z1) continue;
      const via = tt.pts.map(([x, y, l]) => [x, y, z1(l)]);
      const xy = PB.tramos.trazar({ desde: { pos: S, dir: sal.dir }, hasta: { pos: T.pos, dir: T.dir }, via: viaUtil(via, S, T.pos) });
      const zDe = perfilPuertos(largoXY(xy), S[2], s0, ztop, T.pos[2], sFin);
      if (!zDe) continue;
      const puntos = conPerfil(xy, zDe);
      const tr = { id: 'tr_' + c.id, tipo: 'rampa', desde: { instancia: c.id, puerto: sal.id }, hasta: { instancia: T.instancia, puerto: T.id }, puntos };
      if (T.tipo === 'alambre') {
        // índice del final del último giro (a lo largo, en proporción al de la tortuga)
        const lGiro = (tt.largo - lf) * largoXY(xy) / tt.largo;
        let iGiro = 0;
        for (let i = 1, l = 0; i < xy.length && l < lGiro; i++) { l += Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]); iGiro = i; }
        tr.cambio = Math.max(cambioAAlambre(puntos), iGiro);
      }
      return tr;
    }
    anota('tramo ' + c.id + ' a ' + T.instancia + ': no cabe');
    return null;
  }
  function guiaOrbita(ctx, c, sal) {
    const { med } = ctx;
    const der = sal.pos[0] > med.xc;
    const ca = med.centroArco, x0 = sal.pos[0], rho = Math.abs(x0 - ca[0]);
    const puntos = [];
    for (let y = sal.pos[1]; y < ca[1]; y += 0.01) puntos.push([x0, +y.toFixed(5), 0]);
    const a0 = der ? 0 : 180, sg = der ? 1 : -1, pasos = Math.ceil(40 * RAD * rho / 0.01);
    for (let k = 0; k <= pasos; k++) {
      const a = (a0 + sg * 40 * k / pasos) * RAD;
      puntos.push([ca[0] + rho * Math.cos(a), ca[1] + rho * Math.sin(a), 0]);
    }
    return { id: 'tr_' + c.id, tipo: 'guia_suelo', lado: der ? 'izq' : 'der', desde: { instancia: c.id, puerto: sal.id }, hasta: { arco: der ? 'der' : 'izq' }, puntos };
  }
  // Bajada de una órbita: la bola que baja por ella (de la otra órbita o del arco) sale por la boca
  // pegada a la pared y caería al outlane; una guía de suelo con el muro por fuera la lleva al
  // retorno lateral de su inlane. El muro no puede tocar ningún pasillo de tiro (tampoco el suyo).
  // La guía empieza RETRANQUEO_BAJADA más cerca de la pared que la boca: su muro (a 0.020 del eje, como la
  // boca de la cara de la pared, y de 4 mm de grueso) queda así dentro de la pared del marco y sale de ella
  // poco a poco. Empezando en la boca, la punta del muro asomaba 2 mm y la bola que baja pegada a la pared
  // chocaba con ella y se salía de la guía. Medido en la tarea 13 con las 180 candidatas de la matriz:
  // órbitas cruzadas que recorren su bajada, 44 de 58 → 58 de 58; que llegan a los flippers en el plazo,
  // 39 → 55.
  const RETRANQUEO_BAJADA = 0.004;
  function bajadaOrbita(ctx, c, boca) {
    const { med, zb, pasillos, anota, comprobar } = ctx;
    const der = boca.pos[0] > med.xc, puerto = der ? 'retorno_der_lateral' : 'retorno_izq_lateral';
    const T = puertoDe(zb, puerto), x0 = boca.pos[0] + (der ? 1 : -1) * RETRANQUEO_BAJADA;
    const puntos = PB.tramos.trazar({ desde: { pos: [x0, boca.pos[1], 0], dir: [-boca.dir[0], -boca.dir[1], 0] }, hasta: { pos: T.pos, dir: T.dir } })
      .map(p => [+p[0].toFixed(5), +p[1].toFixed(5), 0]);
    const tr = { id: 'tr_' + c.id + '_baja', tipo: 'guia_suelo', lado: der ? 'izq' : 'der', desde: { instancia: c.id, puerto: boca.id }, hasta: { instancia: 'zb', puerto }, puntos };
    const muro = PB.tramos.colisionadores(tr).filter(k => k.forma === 'muro');
    if (pasillos.some(pa => muro.some(w => G.distSegmentos2(pa.a, pa.b, w.a, w.b) < pa.r + w.grosor / 2 + 0.002))) { anota('bajada ' + c.id + ': corta un pasillo'); return null; }
    const errs = comprobar(tr);
    if (errs.length) { anota('bajada ' + c.id + ': ' + errs.join('; ')); return null; }
    return tr;
  }

  PB.genTrazados = { tortuga, perfilRetorno, perfilPuertos, perfilCaida, pendiente, conPerfil, largoXY, viaUtil, conCambio,
    cambioAAlambre, dubins, rampaARetorno, rampaACaida, rampaAPuerto, guiaOrbita, bajadaOrbita, RETRANQUEO_BAJADA, angulo, normAng, puertoDe, interior };
  if (typeof module !== 'undefined' && module.exports) module.exports = PB.genTrazados;
})();
