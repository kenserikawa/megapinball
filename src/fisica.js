// Motor físico propio: una bola contra formas simples, en espacio de mesa (Z arriba, +Y al fondo).
// Sin dependencias: sirve para jugar, para validar mesas sin dibujar y para las pruebas en Node.
(function () {
  const PB = globalThis.PB = globalThis.PB || {};
  if (typeof module !== 'undefined' && module.exports) require('./geom.js');
  const Gm = PB.geom;

  const G = 9.81, PENDIENTE = 6.5, PASO = 1 / 1200, VMAX = 6, DT_MAX = 0.05, R_BOLA = 0.0135, ROD = 5 / 7, CRISTAL = 0.162;
  // e: rebote de un choque lento. caida (m/s): velocidad normal a la que ese rebote se queda en la mitad; la goma
  // devuelve menos cuanto más fuerte la golpean (a 0,5 m/s, 0,74; a 3 m/s, 0,53). La pala del flipper lleva su
  // propia goma, sin caída: sus tiros son los que mide la prueba del generador.
  const MATERIALES = {
    madera: { e: 0.3, mu: 0.15 },
    plastico: { e: 0.55, mu: 0.12 },
    goma: { e: 0.8, mu: 0.25, caida: 6 },
    metal: { e: 0.45, mu: 0.08 },
    pala: { e: 0.8, mu: 0.25 },
  };
  const IMPULSO = { bumper: 1.0, sling: 0.8 }; // m/s a los que la patada saca la bola, en horizontal
  const SPINNER = { perdida: 0.04, vueltasPorMs: 4 }; // fracción de velocidad que frena; vueltas por m/s
  const FLIPPER = { subida: 30, bajada: 15 }; // rad/s
  const V_REPOSO = 0.05; // por debajo, un contacto no rebota ni roza
  const RASANTE = Math.tan(10 * Math.PI / 180);
  const TOL_ARISTA = 0.0008;
  const CELDA = 0.05;
  const RAD = Math.PI / 180;
  const GY = -G * Math.sin(PENDIENTE * RAD), GZ = -G * Math.cos(PENDIENTE * RAD);

  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

  function crearMundo(opciones) {
    const lim = opciones.limites;
    const agujeros = (opciones.agujeros || []).map(a => ({ poly: a, x0: Math.min(...a.map(p => p[0])), x1: Math.max(...a.map(p => p[0])), y0: Math.min(...a.map(p => p[1])), y1: Math.max(...a.map(p => p[1])) }));
    const gx0 = lim.xmin - 0.1, gy0 = lim.ymin - 0.1;
    const NX = Math.ceil((lim.xmax - lim.xmin + 0.2) / CELDA) + 1, NY = Math.ceil((lim.ymax - lim.ymin + 0.2) / CELDA) + 1;
    const rejilla = new Array(NX * NY);
    const prims = []; // primitivas internas (un triángulo de 'triangulos' es una primitiva)
    const sensores = []; // índices de prims que son sensores
    const flippers = [];
    let sello = 0;
    const vistos = [];

    const m = {
      t: 0,
      bola: { p: [0, 0, R_BOLA], v: [0, 0, 0], activa: false, capturada: false },
      flippers,
      desvios: {},
    };
    let acumulado = 0, eventos = [], contacto = null, captura = null;

    function celdaX(x) { return clamp(Math.floor((x - gx0) / CELDA), 0, NX - 1); }
    function celdaY(y) { return clamp(Math.floor((y - gy0) / CELDA), 0, NY - 1); }
    function insertar(idx, x0, y0, x1, y1) {
      for (let i = celdaX(x0); i <= celdaX(x1); i++) for (let j = celdaY(y0); j <= celdaY(y1); j++) {
        const k = i + j * NX; (rejilla[k] || (rejilla[k] = [])).push(idx);
      }
    }

    function anadirPrim(p, x0, y0, x1, y1) {
      const idx = prims.length;
      prims.push(p);
      vistos.push(0);
      insertar(idx, x0, y0, x1, y1);
      if (p.forma === 'sensor') sensores.push(idx);
      return idx;
    }

    m.anadir = function (c) {
      if (c.forma === 'muro') {
        const dx = c.b[0] - c.a[0], dy = c.b[1] - c.a[1], L = Math.hypot(dx, dy) || 1e-9;
        const p = Object.assign({}, c, { ux: dx / L, uy: dy / L, L, h: c.grosor / 2 });
        const g = c.grosor / 2;
        anadirPrim(p, Math.min(c.a[0], c.b[0]) - g, Math.min(c.a[1], c.b[1]) - g, Math.max(c.a[0], c.b[0]) + g, Math.max(c.a[1], c.b[1]) + g);
      } else if (c.forma === 'cilindro') {
        anadirPrim(Object.assign({}, c), c.c[0] - c.r, c.c[1] - c.r, c.c[0] + c.r, c.c[1] + c.r);
      } else if (c.forma === 'caja' || c.forma === 'sensor') {
        const cg = Math.cos((c.giro || 0) * RAD), sg = Math.sin((c.giro || 0) * RAD);
        const rr = Math.hypot(c.medias[0], c.medias[1]);
        const p = Object.assign({}, c, { cg, sg, dentro: false });
        anadirPrim(p, c.c[0] - rr, c.c[1] - rr, c.c[0] + rr, c.c[1] + rr);
      } else if (c.forma === 'capsula') {
        anadirPrim(Object.assign({}, c), Math.min(c.a[0], c.b[0]) - c.r, Math.min(c.a[1], c.b[1]) - c.r, Math.max(c.a[0], c.b[0]) + c.r, Math.max(c.a[1], c.b[1]) + c.r);
      } else if (c.forma === 'triangulos') {
        const t = c.tris;
        for (let k = 0; k + 8 < t.length; k += 9) {
          const a = [t[k], t[k + 1], t[k + 2]], b = [t[k + 3], t[k + 4], t[k + 5]], d = [t[k + 6], t[k + 7], t[k + 8]];
          const nf = Gm.norm3(Gm.cross3(Gm.sub3(b, a), Gm.sub3(d, a)));
          const p = { forma: 'tri', a, b, c: d, nf, material: c.material, instancia: c.instancia, nodo: c.nodo, activo: c.activo };
          anadirPrim(p, Math.min(a[0], b[0], d[0]), Math.min(a[1], b[1], d[1]), Math.max(a[0], b[0], d[0]), Math.max(a[1], b[1], d[1]));
        }
      } else {
        throw new Error('forma desconocida: ' + c.forma);
      }
    };

    // Flipper: pala cinemática (círculos r0 y r1 a distancia L) que gira entre reposo y arriba.
    m.anadirFlipper = function (cfg) {
      const f = Object.assign({}, cfg, { angulo: cfg.reposo, omega: 0, on: false });
      f.pulsar = on => { f.on = !!on; };
      f.mover = dt => {
        const meta = f.on ? f.arriba : f.reposo;
        const vel = (f.on ? FLIPPER.subida : FLIPPER.bajada) / RAD; // grados/s
        const dif = meta - f.angulo;
        const paso = Math.sign(dif) * Math.min(Math.abs(dif), vel * dt);
        f.angulo += paso;
        if (Math.abs(meta - f.angulo) < 1e-9) f.angulo = meta;
        f.omega = (paso * RAD) / dt;
      };
      f.contacto = () => {
        const p = m.bola.p;
        if (p[2] - R_BOLA > (f.z0 || 0) + f.alto) return;
        const a = f.angulo * RAD, ux = Math.cos(a), uy = Math.sin(a);
        const rx = p[0] - f.pivote[0], ry = p[1] - f.pivote[1];
        const t = clamp(rx * ux + ry * uy, 0, f.L);
        const r = f.r0 + (f.r1 - f.r0) * t / f.L;
        const ex = f.pivote[0] + ux * t, ey = f.pivote[1] + uy * t;
        let nx = p[0] - ex, ny = p[1] - ey;
        const d = Math.hypot(nx, ny);
        if (d - r >= R_BOLA || d < 1e-9) return;
        nx /= d; ny /= d;
        const cx = ex + nx * r - f.pivote[0], cy = ey + ny * r - f.pivote[1];
        const vc = [-f.omega * cy, f.omega * cx, 0];
        responder([nx, ny, 0], R_BOLA - (d - r), vc, 'pala', null, null);
      };
      flippers.push(f);
      return f;
    };

    m.anadirDesvio = function (d) { m.desvios[d.id] = { posicion: d.inicial }; };

    m.ponerBola = function (p, v) {
      m.bola.p = p.slice(); m.bola.v = v ? v.slice() : [0, 0, 0];
      m.bola.activa = true; m.bola.capturada = false; captura = null; contacto = null;
      for (const i of sensores) prims[i].dentro = false;
    };
    m.quitarBola = function () { m.bola.activa = false; m.bola.capturada = false; captura = null; };

    function emitir(tipo, prim, extra) {
      const e = { tipo, instancia: prim ? (prim.instancia === undefined ? null : prim.instancia) : null, t: m.t };
      if (prim && prim.nodo) e.nodo = prim.nodo;
      if (extra) Object.assign(e, extra);
      eventos.push(e);
    }

    function enAgujero(x, y) {
      for (const a of agujeros) if (x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1 && Gm.puntoEnPoligono([x, y], a.poly)) return true;
      return false;
    }

    // Punto más cercano de una primitiva al centro de la bola; devuelve [qx,qy,qz] o null si no aplica.
    function masCercano(pr, p) {
      switch (pr.forma) {
        case 'muro': {
          const rx = p[0] - pr.a[0], ry = p[1] - pr.a[1];
          let t = rx * pr.ux + ry * pr.uy, s = -rx * pr.uy + ry * pr.ux;
          t = clamp(t, 0, pr.L); s = clamp(s, -pr.h, pr.h);
          const z = clamp(p[2], pr.z0, pr.z0 + pr.alto);
          return [pr.a[0] + pr.ux * t - pr.uy * s, pr.a[1] + pr.uy * t + pr.ux * s, z];
        }
        case 'cilindro': {
          let dx = p[0] - pr.c[0], dy = p[1] - pr.c[1];
          const d = Math.hypot(dx, dy);
          if (d > pr.r) { dx *= pr.r / d; dy *= pr.r / d; }
          return [pr.c[0] + dx, pr.c[1] + dy, clamp(p[2], pr.z0, pr.z0 + pr.alto)];
        }
        case 'caja': {
          const dx = p[0] - pr.c[0], dy = p[1] - pr.c[1];
          const lx = clamp(dx * pr.cg + dy * pr.sg, -pr.medias[0], pr.medias[0]);
          const ly = clamp(-dx * pr.sg + dy * pr.cg, -pr.medias[1], pr.medias[1]);
          const lz = clamp(p[2] - pr.c[2], -pr.medias[2], pr.medias[2]);
          return [pr.c[0] + lx * pr.cg - ly * pr.sg, pr.c[1] + lx * pr.sg + ly * pr.cg, pr.c[2] + lz];
        }
        case 'capsula': return Gm.masCercanoSegmento3(p, pr.a, pr.b);
        case 'tri': return Gm.masCercanoTriangulo(p, pr.a, pr.b, pr.c);
        default: return null;
      }
    }
    const radioExtra = pr => (pr.forma === 'capsula' ? pr.r : 0);

    function dentroSensor(pr, p) {
      const dx = p[0] - pr.c[0], dy = p[1] - pr.c[1];
      const lx = dx * pr.cg + dy * pr.sg, ly = -dx * pr.sg + dy * pr.cg, lz = p[2] - pr.c[2];
      return Math.abs(lx) <= pr.medias[0] && Math.abs(ly) <= pr.medias[1] && Math.abs(lz) <= pr.medias[2];
    }

    // Respuesta a un contacto: normal n (unitaria), penetración pen, velocidad del colisionador vc.
    function responder(n, pen, vc, material, activo, prim) {
      const b = m.bola, v = b.v;
      const p = b.p;
      p[0] += n[0] * pen; p[1] += n[1] * pen; p[2] += n[2] * pen;
      const rx = v[0] - vc[0], ry = v[1] - vc[1], rz = v[2] - vc[2];
      const vn = rx * n[0] + ry * n[1] + rz * n[2];
      if (n[2] > 0.5) contacto = n;
      if (vn >= 0) return;
      const mat = MATERIALES[material] || MATERIALES.madera;
      const e = mat.caida ? mat.e / (1 + -vn / mat.caida) : mat.e;
      // Bumper y sling patean solo si la bola choca: a la que la goma solo sostiene (la gravedad la aprieta) no.
      const patada = activo && (activo.tipo === 'bumper' || activo.tipo === 'sling') && -vn >= V_REPOSO;
      let vnOut = e * -vn;
      let tx = rx - vn * n[0], ty = ry - vn * n[1], tz = rz - vn * n[2];
      // Sin rebote si el contacto es lento o rasante (menos de RASANTE respecto a la superficie): la bola
      // que rueda y encuentra una cara algo más inclinada la sigue, como hace una bola real; si no, cada
      // pliegue de una superficie de triángulos la haría botar.
      if (!patada) vnOut = (-vn < V_REPOSO || -vn < RASANTE * Math.hypot(tx, ty, tz)) ? 0 : e * -vn;
      if (-vn >= V_REPOSO) {
        const vt = Math.hypot(tx, ty, tz);
        if (vt > 0) { const k = Math.max(0, vt - mat.mu * (vnOut - vn)) / vt; tx *= k; ty *= k; tz *= k; }
      }
      v[0] = vc[0] + tx + vnOut * n[0];
      v[1] = vc[1] + ty + vnOut * n[1];
      v[2] = vc[2] + tz + vnOut * n[2];
      if (patada) {
        // La patada empuja en horizontal (el anillo o la goma), aunque la bola toque el borde de arriba, y lleva la
        // bola a la velocidad del impulso: no se suma al rebote, y a la que ya sale más rápida no le añade nada.
        const h = Math.hypot(n[0], n[1]), imp = activo.impulso !== undefined ? activo.impulso : IMPULSO[activo.tipo];
        if (h > 0.2) {
          const hx = n[0] / h, hy = n[1] / h, sale = (v[0] - vc[0]) * hx + (v[1] - vc[1]) * hy;
          if (sale < imp) { v[0] += (imp - sale) * hx; v[1] += (imp - sale) * hy; }
        }
      }
      if (activo && (patada || activo.tipo === 'diana' || -vn >= V_REPOSO)) emitir('golpe', prim);
    }

    function contactoPrim(pr) {
      const p = m.bola.p;
      const q = masCercano(pr, p);
      if (!q) return;
      if (pr.desvio && pr.desvio.lado) { const d = m.desvios[pr.desvio.id]; if (d && d.posicion !== pr.desvio.lado) return; }
      if (pr.forma === 'muro' && pr.paso) {
        const v = m.bola.v;
        if (v[0] * pr.paso[0] + v[1] * pr.paso[1] >= 0) return;
      }
      let nx = p[0] - q[0], ny = p[1] - q[1], nz = p[2] - q[2];
      let d = Math.hypot(nx, ny, nz);
      let lim = R_BOLA + radioExtra(pr);
      if (d >= lim) return;
      // Arista o vértice de un triángulo (la normal de contacto no es la de la cara): solo cuenta si la
      // bola entra TOL_ARISTA. En una superficie de triángulos más pequeños que la bola, las aristas de
      // las caras vecinas quedan a ~R y darían normales inclinadas («choques fantasma»).
      if (pr.forma === 'tri' && d > 1e-9 && Math.abs((nx * pr.nf[0] + ny * pr.nf[1] + nz * pr.nf[2]) / d) < 0.999) {
        lim -= TOL_ARISTA;
        if (d >= lim) return;
      }
      if (d < 1e-9) {
        // Centro dentro de la forma: empuja según la velocidad contraria (o hacia arriba).
        const v = m.bola.v, l = Math.hypot(v[0], v[1], v[2]);
        if (l > 1e-9) { nx = -v[0] / l; ny = -v[1] / l; nz = -v[2] / l; } else { nx = 0; ny = 0; nz = 1; }
        d = 0;
      } else { nx /= d; ny /= d; nz /= d; }
      responder([nx, ny, nz], lim - d, [0, 0, 0], pr.material, pr.activo, pr);
    }

    function candidatos(p, r) {
      sello++;
      const out = [];
      for (let i = celdaX(p[0] - r); i <= celdaX(p[0] + r); i++) for (let j = celdaY(p[1] - r); j <= celdaY(p[1] + r); j++) {
        const lista = rejilla[i + j * NX];
        if (!lista) continue;
        for (const idx of lista) if (vistos[idx] !== sello) { vistos[idx] = sello; out.push(idx); }
      }
      return out;
    }

    function pasoFijo() {
      const b = m.bola;
      m.t += PASO;
      for (const f of flippers) f.mover(PASO);
      if (!b.activa) return;
      if (b.capturada) {
        if (captura && m.t >= captura.hasta - 1e-9) {
          const c = captura.c;
          b.capturada = false; captura = null;
          b.p = c.pos.slice(); b.v = [c.dir[0] * c.velocidad, c.dir[1] * c.velocidad, c.dir[2] * c.velocidad];
          emitir('expulsion', c.prim);
        }
        return;
      }
      // Gravedad; sobre una superficie, la componente tangente se reduce como en una esfera que rueda.
      let gx = 0, gy = GY, gz = GZ;
      if (contacto) {
        const n = contacto, gn = gy * n[1] + gz * n[2] + gx * n[0];
        gx = gn * n[0] + ROD * (gx - gn * n[0]);
        gy = gn * n[1] + ROD * (gy - gn * n[1]);
        gz = gn * n[2] + ROD * (gz - gn * n[2]);
      }
      const v = b.v, p = b.p;
      v[0] += gx * PASO; v[1] += gy * PASO; v[2] += gz * PASO;
      const vel = Math.hypot(v[0], v[1], v[2]);
      if (vel > VMAX) { const k = VMAX / vel; v[0] *= k; v[1] *= k; v[2] *= k; }
      p[0] += v[0] * PASO; p[1] += v[1] * PASO; p[2] += v[2] * PASO;
      contacto = null;

      for (let it = 0; it < 2; it++) {
        // Suelo
        if (p[2] < R_BOLA && p[2] > -R_BOLA && p[0] >= lim.xmin && p[0] <= lim.xmax && p[1] >= lim.ymin && p[1] <= lim.ymax && !enAgujero(p[0], p[1])) {
          responder([0, 0, 1], R_BOLA - p[2], [0, 0, 0], 'madera', null, null);
        }
        for (const f of flippers) f.contacto();
        for (const idx of candidatos(p, R_BOLA + 0.01)) {
          const pr = prims[idx];
          if (pr.forma !== 'sensor') contactoPrim(pr);
        }
      }

      // Sensores (flanco de entrada)
      for (const idx of sensores) {
        const pr = prims[idx];
        const dentro = dentroSensor(pr, p);
        if (dentro && !pr.dentro) {
          if (pr.captura) {
            emitir('captura', pr);
            b.capturada = true; b.v = [0, 0, 0];
            captura = { hasta: m.t + pr.captura.retener, c: Object.assign({ prim: pr }, pr.captura) };
            pr.dentro = true;
            return;
          }
          emitir(pr.evento, pr);
          if (pr.desvio && pr.desvio.cambia) {
            const d = m.desvios[pr.desvio.id];
            if (d) { d.posicion = d.posicion === 'a' ? 'b' : 'a'; emitir('cambio', pr, { posicion: d.posicion }); }
          }
          if (pr.activo && pr.activo.tipo === 'spinner') {
            const rap = Math.hypot(b.v[0], b.v[1], b.v[2]);
            const k = 1 - (pr.activo.perdida !== undefined ? pr.activo.perdida : SPINNER.perdida);
            b.v[0] *= k; b.v[1] *= k; b.v[2] *= k;
            emitir('giro', pr, { vueltas: Math.max(1, Math.round(rap * SPINNER.vueltasPorMs)) });
          }
        }
        pr.dentro = dentro;
      }

      if (p[0] < lim.xmin - 0.05 || p[0] > lim.xmax + 0.05 || p[1] < lim.ymin - 0.05 || p[1] > lim.ymax + 0.05 || p[2] > CRISTAL || p[2] < -0.1) {
        b.activa = false;
        emitir('perdida', null);
      }
    }

    m.avanzar = function (dt) {
      acumulado += Math.min(Math.max(dt, 0), DT_MAX);
      eventos = [];
      while (acumulado >= PASO - 1e-12) { acumulado -= PASO; pasoFijo(); }
      return eventos;
    };

    m._interno = { prims, responder, emitir, get contacto() { return contacto; }, set contacto(n) { contacto = n; } };
    return m;
  }

  // Alcance de un flipper (revisión final de travesías, C1): la bola en p está al alcance de la pala f si, en
  // algún ángulo entre reposo y arriba (de grado en grado), la distancia de su centro al eje de la pala menos el
  // radio de la pala en ese punto (de r0 a r1, como en contacto()) es menor que R_BOLA + MARGEN_ALCANCE: la pala
  // la toca al subir o al bajar. Es la única regla: la usan el atasco del juego (juego.js) y la prueba del
  // generador (gen_prueba.js) para los flippers fuera de la zona baja.
  const MARGEN_ALCANCE = 0.005;
  function alAlcance(f, p) {
    const rx = p[0] - f.pivote[0], ry = p[1] - f.pivote[1];
    const n = Math.max(1, Math.ceil(Math.abs(f.arriba - f.reposo)));
    for (let k = 0; k <= n; k++) {
      const a = (f.reposo + (f.arriba - f.reposo) * k / n) * RAD, ux = Math.cos(a), uy = Math.sin(a);
      const t = clamp(rx * ux + ry * uy, 0, f.L);
      if (Math.hypot(rx - ux * t, ry - uy * t) - (f.r0 + (f.r1 - f.r0) * t / f.L) < R_BOLA + MARGEN_ALCANCE) return true;
    }
    return false;
  }

  PB.fisica = { G, PENDIENTE, PASO, VMAX, DT_MAX, R_BOLA, ROD, CRISTAL, MATERIALES, IMPULSO, FLIPPER, SPINNER, MARGEN_ALCANCE, crearMundo, alAlcance };
  if (typeof module !== 'undefined' && module.exports) module.exports = PB.fisica;
})();
