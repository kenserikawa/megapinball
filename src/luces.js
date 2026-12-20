// Luces de la mesa. Primera parte: disposición (función pura, sin three.js ni DOM). Decide dónde van las
// flechas de tiro, los carriles del multiplicador, las lámparas del ojo, el pentagrama, las grietas, las velas y el borde.
// Segunda parte: dibujo (crear, recibe THREE como parámetro), que sigue el estado de la partida.
(function () {
  const PB = globalThis.PB = globalThis.PB || {};
  if (typeof module !== 'undefined' && module.exports) { require('./rng.js'); require('./geom.js'); }

  const DIST_FLECHAS = [0.05, 0.075, 0.10];   // m desde la boca
  const PASO_RETROCESO = 0.01, MAX_RETROCESO = 0.10;   // las tres hacia atrás, hasta que la más lejana llegue a 0.20
  const MAX_SOLA = 0.20;                      // si no caben las tres, la grande sola, de 0.05 a esto de la boca
  const PENTAGRAMA = { c: [0, 0.095], r: 0.039 };
  const Z_VELA = 0.06, VELAS_POR_LADO = 3, MARGEN_VELA = 0.05;
  const DIST_GRIETA_HUELLA = 0.01, DIST_GRIETA_FLECHA = 0.03;
  const INTENTOS_GRIETA = 50;
  const DELANTE_DIANA = 0.035;   // m delante del blanco
  const DELANTE_FOSO = { min: 0.012, max: 0.05, paso: 0.004 }, GIRO_FOSO = { paso: 15, max: 90 };   // m más allá del borde; grados

  const enZona = (p, zona) => PB.geom.puntoEnPoligono(p, zona);

  function flechas(mesa, colocados, plan, zona) {
    const huellas = Object.values(colocados).filter(c => c.huella && c.clase !== 'marco');
    const salida = [];
    for (const t of plan.tiros) {
      if (plan.tiros.find(u => u.instancia === t.instancia) !== t) continue;   // una flecha por blanco: la del tiro de menor k
      const exentas = new Set([t.instancia]);
      for (const a of mesa.acoples || []) if (a.desde.instancia === t.instancia) exentas.add(a.hasta.instancia);
      const ocupa = p => !enZona(p, zona) || huellas.some(h => !exentas.has(h.id) && PB.geom.puntoEnPoligono(p, h.huella));
      const en = d => [t.pos[0] - t.dir[0] * d, t.pos[1] - t.dir[1] * d];
      let puntos = null;
      for (let s = 0; s <= MAX_RETROCESO + 1e-9 && !puntos; s += PASO_RETROCESO) {
        const tres = DIST_FLECHAS.map(d => en(d + s));
        if (!tres.some(ocupa)) puntos = tres;
      }
      // si no caben las tres (bocas al pie de la zona libre), la flecha grande sola, más atrás si hace falta
      for (let i = 0; !puntos && DIST_FLECHAS[0] + i * PASO_RETROCESO <= MAX_SOLA + 1e-9; i++) {
        const p = en(DIST_FLECHAS[0] + i * PASO_RETROCESO);
        if (!ocupa(p)) puntos = [p];
      }
      if (puntos) salida.push({ tiro: t.k, puntos, ang: Math.atan2(t.dir[1], t.dir[0]) });
    }
    return salida;
  }

  function carrilesCalles(colocados, plan) {
    const mu = plan.multiplicador, col = mu && colocados[mu.instancia];
    if (!col) return [];
    return col.colisionadores.filter(c => c.nodo && /^rodillo_[012]$/.test(c.nodo)).sort((a, b) => (a.nodo < b.nodo ? -1 : 1)).map(c => [c.c[0], c.c[1]]);
  }

  // Dianas: un punto delante de cada blanco (los carriles del multiplicador con su respaldo, o las lámparas del ojo):
  // del lado de la cara, el −y local (detrás quedan los postes y el soporte); si ahí no cabe, detrás.
  function delanteDiana(colocados, instancia, zona) {
    const col = colocados[instancia];
    const blancos = col.colisionadores.filter(c => c.nodo && /^anim_diana_[012]$/.test(c.nodo)).sort((a, b) => (a.nodo < b.nodo ? -1 : 1));
    const huellas = Object.values(colocados).filter(c => c.huella && c.clase !== 'marco');
    return blancos.map(c => {
      const g = (c.giro || 0) * Math.PI / 180, n = [-Math.sin(g), Math.cos(g)];
      const cand = [-1, 1].map(sg => [c.c[0] + sg * n[0] * DELANTE_DIANA, c.c[1] + sg * n[1] * DELANTE_DIANA]);
      const ok = cand.find(p => enZona(p, zona) && !huellas.some(h => PB.geom.puntoEnPoligono(p, h.huella)));
      return ok || [c.c[0], c.c[1]];
    });
  }

  // Ojo del foso: una lámpara junto a su borde, del lado de los flippers (de donde llega la bola); si ahí no cabe,
  // girando hasta 90° a cada lado y alejándose del borde, siempre en la zona libre y fuera de toda huella.
  function delanteFoso(colocados, instancia, zona) {
    const cil = colocados[instancia].colisionadores.find(c => c.forma === 'cilindro');
    const huellas = Object.values(colocados).filter(c => c.huella && c.clase !== 'marco');
    const libre = p => enZona(p, zona) && !huellas.some(h => PB.geom.puntoEnPoligono(p, h.huella));
    const a0 = Math.atan2(PENTAGRAMA.c[1] - cil.c[1], PENTAGRAMA.c[0] - cil.c[0]);
    for (let g = 0; g <= GIRO_FOSO.max; g += GIRO_FOSO.paso) {
      for (const sg of g ? [1, -1] : [1]) {
        const a = a0 + sg * g * Math.PI / 180;
        for (let d = cil.r + DELANTE_FOSO.min; d <= cil.r + DELANTE_FOSO.max + 1e-9; d += DELANTE_FOSO.paso) {
          const p = [cil.c[0] + Math.cos(a) * d, cil.c[1] + Math.sin(a) * d];
          if (libre(p)) return p;
        }
      }
    }
    return [cil.c[0] + Math.cos(a0) * (cil.r + DELANTE_FOSO.min), cil.c[1] + Math.sin(a0) * (cil.r + DELANTE_FOSO.min)];
  }

  function lamparasOjo(colocados, plan, zona) {
    const o = plan.ojo;
    if (!o || !colocados[o.instancia]) return [];
    return o.modulo === 'diana' ? delanteDiana(colocados, o.instancia, zona) : [delanteFoso(colocados, o.instancia, zona)];
  }

  // lamparas: puntos de las flechas y del ojo, que las grietas no cruzan
  function grietas(mesa, colocados, zona, lamparas) {
    const r = PB.rng.crear(PB.rng.derivar(mesa.semilla, 2000 + mesa.variante));
    const huellas = Object.values(colocados).filter(c => c.huella && c.clase !== 'marco').map(c => c.huella);
    const xs = zona.map(p => p[0]), ys = zona.map(p => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const valido = (a, b) => enZona(a, zona) && enZona(b, zona)
      && huellas.every(h => PB.geom.distSegmentoPoligono(a, b, h) >= DIST_GRIETA_HUELLA)
      && lamparas.every(q => PB.geom.distPuntoSegmento2(q, a, b) >= DIST_GRIETA_FLECHA);
    const salida = [];
    const cuantas = r.entero(6, 10);
    for (let n = 0; n < cuantas; n++) {
      const segs = r.entero(3, 5);
      for (let intento = 0; intento < INTENTOS_GRIETA; intento++) {
        const ini = [r.entre(x0, x1), r.entre(y0, y1)];
        let ang = r.entre(0, 2 * Math.PI);
        const linea = [ini];
        for (let s = 0; s < segs; s++) {
          const a = linea[linea.length - 1], l = r.entre(0.02, 0.04);
          const b = [a[0] + Math.cos(ang) * l, a[1] + Math.sin(ang) * l];
          if (!valido(a, b)) break;
          linea.push(b);
          ang += r.entre(-0.8, 0.8);
        }
        if (linea.length >= 2) { salida.push(linea); break; }
      }
    }
    return salida;
  }

  // Paredes rectas del marco (x constante, madera de alto 0.06): velas en lo alto, dentro de las franjas de tiros y alta.
  function velas(marco) {
    const paredes = marco.colisionadores.filter(c => c.forma === 'muro' && c.material === 'madera' && Math.abs(c.alto - Z_VELA) < 1e-9 && Math.abs(c.a[0] - c.b[0]) < 1e-9);
    const lo = marco.franjas.tiros[0], hi = Math.min(marco.franjas.alta[1], marco.medidas.centroArco[1]);
    const salida = [];
    for (const p of paredes) {
      const ya = Math.max(lo, Math.min(p.a[1], p.b[1])) + MARGEN_VELA, yb = Math.min(hi, Math.max(p.a[1], p.b[1])) - MARGEN_VELA;
      if (yb <= ya) continue;
      for (let i = 0; i < VELAS_POR_LADO; i++) salida.push([p.a[0], ya + (yb - ya) * (i + 0.5) / VELAS_POR_LADO, Z_VELA]);
    }
    return salida;
  }

  function borde(marco) {
    return marco.colisionadores.filter(c => c.forma === 'muro' && c.material === 'madera' && Math.abs(c.alto - Z_VELA) < 1e-9).map(c => [c.a, c.b]);
  }

  function disposicion(mesa, ensamblado, plan) {
    const { colocados, marco } = ensamblado, zona = marco.zonaLibre;
    const fl = flechas(mesa, colocados, plan, zona);
    const car = !plan.multiplicador ? [] : plan.multiplicador.fuente === 'diana' ? delanteDiana(colocados, plan.multiplicador.instancia, zona) : carrilesCalles(colocados, plan);
    const ojo = lamparasOjo(colocados, plan, zona);
    return {
      flechas: fl,
      carriles: car,
      ojo,
      pentagrama: { c: PENTAGRAMA.c.slice(), r: PENTAGRAMA.r },
      grietas: grietas(mesa, colocados, zona, fl.flatMap(f => f.puntos).concat(ojo)),
      velas: velas(marco),
      borde: borde(marco),
    };
  }

  // ================================================================ dibujo
  // crear(THREE, { esc, disposicion, plan, suaves }) → L. Recibe THREE como parámetro, como montaje.js. Todo
  // cuelga del grupo «luces» (en coordenadas de la mesa: Z arriba) dentro de esc.grupo, a z ≥ 0.0015 sobre el
  // suelo; nada es colisionador. Las piezas planas van en mallas con color por vértice (una llamada de dibujo).
  //   L.actualizar(dt, estado, estadoJuego): dt real (s); estado de reglas (fase 'espera' en la pantalla previa; lee
  //     tiros, ojo, altar, frenesi, reto, final…); estadoJuego = juego.estado ('lanzador' | 'juego' | 'fin'): con
  //     'lanzador' la mesa queda casi en reposo.
  //   L.evento(ev): eventos de reglas y de juego (golpe en un bumper → destello de su tapa).
  //   L.suaves(on): sin relampagueo y sin ciclos de más de 1 Hz.
  //   L.liberar(): quita el grupo y devuelve las tapas de los bumpers y shoot_again a como estaban.
  // Las tapas de los bumpers (anim_cap) son solo de luces.js: jugar.html no las destella.
  const HEX = { brasa: 0xff5a14, naranja: 0xff8a2a, oro: 0xe8b04a, oroClaro: 0xffcf6a, blanco: 0xfff6dc, violeta: 0xb03cff, apagado: 0x3b1709 };
  const CICLO = [[0, 'brasa'], [0.3, 'naranja'], [0.55, 'oroClaro'], [0.8, 'violeta'], [1, 'brasa']];   // como la maqueta
  const Z_INSERTO = 0.0015, Z_PENTA = 0.0017, Z_ANILLO = 0.0019, Z_BORDE = Z_VELA + 0.0005;
  const PERIODO = { secuencia: 1, toca: 0.8, altar: 2, grieta: 2.6, borde: 4, bordeLento: 8, bordeFrenesi: 1, tapa: 2.4, tapaLenta: 4.8, tapaFrenesi: 0.6, carriles: 0.5 };
  const SUAVE = 1;                                      // s: con «Luces suaves», ningún ciclo más corto
  const TITILEO = [1.3, 2.1, 2.9], LENTO_VELAS = 3;     // Hz del titileo de las velas; con suaves, 3 veces más lento (≤ 0.97 Hz)
  const T_DESTELLO = 0.3, ENTRE_DESTELLOS = 0.34;       // golpe en un bumper; la misma tapa, a ≤ 3 Hz
  const DESTELLOS = [0, 0.36, 0.72], T_FOGONAZO = 1, T_ANILLOS = 0.8;   // fogonazo: 3 destellos a ≥ 0.34 s, en < 1 s
  const T_APAGADO = 1.5, T_ENCENDIDO = 0.5, T_COMPLETO = 1.2, T_SEC_CARRILES = 1.5;
  const VEL_FACTOR = 2;                                 // /s: los factores de intensidad cambian así de rápido
  const RESTO_RETO = 0.3, LAVA_LANZADOR = 0.35;
  const TAPA_MEDIDOR = 1.5;                             // con el medidor del frenesí lleno, las tapas brillan × (1 + esto)
  const MAX_BRASAS = 60, VIDA_BRASA = 3, BRASAS_POR_S = 20;
  const AUREO = (1 + Math.sqrt(5)) / 2;                 // desfases entre piezas iguales
  const FLECHA = { largo: 0.028, ancho: 0.03 }, GALON = { largo: 0.018, ancho: 0.024 };
  const ANCHO = { grieta: 0.0025, borde: 0.007, trazo: 0.0045 }, R_CARRIL = 0.006, R_OJO = 0.007;
  const VELA = { r: 0.0034, alto: 0.012, llama: 0.0028 };
  // vértices del pentagrama a 90°, 18°, −54°, −126° y 162°; los trazos los unen de dos en dos
  const ORDEN_PENTA = [0, 2, 4, 1, 3, 0];

  const frac = x => x - Math.floor(x);
  const onda = u => 0.5 - 0.5 * Math.cos(2 * Math.PI * u);   // 0 → 1 → 0 en un periodo
  const acercar = (x, meta, paso) => (x < meta ? Math.min(meta, x + paso) : Math.max(meta, x - paso));
  const tri = (a, b, c, z) => [a[0], a[1], z, b[0], b[1], z, c[0], c[1], z];
  function banda(a, b, w, z, alarga = 0) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, nx = -uy * w / 2, ny = ux * w / 2;
    const a2 = [a[0] - ux * alarga, a[1] - uy * alarga], b2 = [b[0] + ux * alarga, b[1] + uy * alarga];
    const p = [[a2[0] + nx, a2[1] + ny], [b2[0] + nx, b2[1] + ny], [b2[0] - nx, b2[1] - ny], [a2[0] - nx, a2[1] - ny]];
    return tri(p[0], p[1], p[2], z).concat(tri(p[0], p[2], p[3], z));
  }
  function disco(c, r, z, n = 12) {
    const s = [], en = i => [c[0] + r * Math.cos(2 * Math.PI * i / n), c[1] + r * Math.sin(2 * Math.PI * i / n)];
    for (let i = 0; i < n; i++) s.push(...tri(c, en(i), en(i + 1), z));
    return s;
  }
  // flecha o galón centrado en c que apunta en ang: punta, dos alas y la muesca de atrás (como la maqueta)
  function flecha(c, ang, f, z) {
    const co = Math.cos(ang), si = Math.sin(ang), en = (u, v) => [c[0] + u * co - v * si, c[1] + u * si + v * co];
    const punta = en(f.largo / 2, 0), muesca = en(-f.largo / 4, 0);
    return tri(punta, en(-f.largo / 2, f.ancho / 2), muesca, z).concat(tri(punta, muesca, en(-f.largo / 2, -f.ancho / 2), z));
  }

  // Malla de piezas emisivas con color por vértice; pintar() pone el color (lineal, puede pasar de 1) de una pieza.
  function lienzo(THREE, nombre) {
    const pos = [], piezas = [];
    let col = null;
    const l = {
      pieza(tris, datos) { const p = Object.assign({ ini: pos.length / 3, n: tris.length / 3 }, datos); for (const v of tris) pos.push(v); piezas.push(p); return p; },
      cerrar() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        col = new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3).setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('color', col);
        l.malla = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
        l.malla.name = nombre;
        l.malla.userData.piezas = piezas;
        return l.malla;
      },
      pintar(p, c, k) {
        const a = col.array, r = c.r * k, g = c.g * k, b = c.b * k;
        for (let i = p.ini * 3, f = (p.ini + p.n) * 3; i < f; i += 3) { a[i] = r; a[i + 1] = g; a[i + 2] = b; }
      },
      listo() { col.needsUpdate = true; },
    };
    return l;
  }

  // Posiciones (y normales) de varias geometrías de three en una sola, sin índices.
  function juntar(THREE, geos) {
    const pos = [], nor = [];
    for (const g0 of geos) {
      const g = g0.index ? g0.toNonIndexed() : g0;
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
      g.dispose(); if (g !== g0) g0.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return g;
  }

  function crear(THREE, { esc, disposicion: D, plan, suaves }) {
    const C = {};
    for (const [k, h] of Object.entries(HEX)) C[k] = new THREE.Color(h);
    const c = new THREE.Color(), aux = new THREE.Color();
    const mezcla = (out, a, ka, b, kb, w) => out.copy(a).multiplyScalar(ka * (1 - w)).add(aux.copy(b).multiplyScalar(kb * w));
    function ciclo(u, out) {
      let i = 0;
      while (i < CICLO.length - 2 && u >= CICLO[i + 1][0]) i++;
      const [u0, a] = CICLO[i], [u1, b] = CICLO[i + 1];
      return out.copy(C[a]).lerp(C[b], (u - u0) / (u1 - u0));
    }

    const raiz = new THREE.Group();
    raiz.name = 'luces';
    raiz.rotation.x = -Math.PI / 2;   // (x, y, z) de la mesa → (x, z, −y) de three, como montaje.aThree
    const ins = lienzo(THREE, 'insertos'), penta = lienzo(THREE, 'pentagrama'), fuego = lienzo(THREE, 'llamas');

    // ---- piezas
    const lamparas = [];
    for (const f of D.flechas) f.puntos.forEach((p, j) => lamparas.push(ins.pieza(flecha(p, f.ang, j ? GALON : FLECHA, Z_INSERTO), { tipo: 'flecha', tiro: f.tiro, j })));
    const carriles = D.carriles.map((p, i) => ins.pieza(disco(p, R_CARRIL, Z_INSERTO), { tipo: 'carril', i }));
    const ojos = (D.ojo || []).map((p, i) => ins.pieza(disco(p, R_OJO, Z_INSERTO, 16), { tipo: 'ojo', i }));
    const grietas = D.grietas.map((g, i) => {
      const tris = [];
      for (let s = 0; s + 1 < g.length; s++) tris.push(...banda(g[s], g[s + 1], ANCHO.grieta, Z_INSERTO));
      for (let s = 1; s + 1 < g.length; s++) tris.push(...disco(g[s], ANCHO.grieta / 2, Z_INSERTO, 6));
      return ins.pieza(tris, { tipo: 'grieta', fase: frac(i / AUREO) });
    });
    const borde = D.borde.map(([a, b]) => ins.pieza(banda(a, b, ANCHO.borde, Z_BORDE), { tipo: 'borde' }));
    const llamas = D.velas.map((v, i) => {
      const g = new THREE.SphereGeometry(VELA.llama, 8, 6).toNonIndexed();
      g.scale(1, 1, 2); g.translate(v[0], v[1], v[2] + VELA.alto + 1.6 * VELA.llama);
      const p = fuego.pieza(Array.from(g.attributes.position.array), { tipo: 'vela', fase: i * 2 * Math.PI / AUREO });
      g.dispose();
      return p;
    });
    const pc = D.pentagrama.c, pr = D.pentagrama.r, vert = [90, 18, -54, -126, 162].map(a => [pc[0] + pr * Math.cos(a * Math.PI / 180), pc[1] + pr * Math.sin(a * Math.PI / 180)]);
    const trazos = [0, 1, 2, 3, 4].map(i => penta.pieza(banda(vert[ORDEN_PENTA[i]], vert[ORDEN_PENTA[i + 1]], ANCHO.trazo, Z_PENTA, 0.002), { tipo: 'trazo', i }));
    raiz.add(ins.cerrar(), penta.cerrar(), fuego.cerrar());
    penta.malla.visible = false;

    // velas: cuerpo de cera (con luz de la escena) bajo la llama
    if (D.velas.length) {
      const cera = new THREE.Mesh(juntar(THREE, D.velas.map(v => new THREE.CylinderGeometry(0.9 * VELA.r, VELA.r, VELA.alto, 10).rotateX(Math.PI / 2).translate(v[0], v[1], v[2] + VELA.alto / 2))),
        new THREE.MeshStandardMaterial({ color: 0xe8dcc8, roughness: 0.8 }));
      cera.name = 'velas';
      raiz.add(cera);
    }

    // brasas: puntos que suben desde las grietas (azar con semilla fija: sin Math.random)
    const azar = PB.rng.crear(0x62726173), segs = [];
    for (const g of D.grietas) for (let s = 0; s + 1 < g.length; s++) segs.push([g[s], g[s + 1]]);
    const brasas = Array.from({ length: MAX_BRASAS }, () => ({ vida: VIDA_BRASA, p: [0, 0, Z_INSERTO], v: [0, 0, 0] }));
    const gB = new THREE.BufferGeometry(), posB = new Float32Array(MAX_BRASAS * 3).fill(Z_INSERTO), colB = new Float32Array(MAX_BRASAS * 3);
    gB.setAttribute('position', new THREE.BufferAttribute(posB, 3).setUsage(THREE.DynamicDrawUsage));
    gB.setAttribute('color', new THREE.BufferAttribute(colB, 3).setUsage(THREE.DynamicDrawUsage));
    const TEX = 16, px = new Uint8Array(TEX * TEX * 4);
    for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) {
      const d = Math.hypot(x + 0.5 - TEX / 2, y + 0.5 - TEX / 2) / (TEX / 2), a = Math.max(0, 1 - d) ** 2 * 255, i = (y * TEX + x) * 4;
      px[i] = px[i + 1] = px[i + 2] = px[i + 3] = a;
    }
    const texBrasa = new THREE.DataTexture(px, TEX, TEX);
    texBrasa.needsUpdate = true;
    const puntos = new THREE.Points(gB, new THREE.PointsMaterial({ size: 0.016, map: texBrasa, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    puntos.name = 'brasas'; puntos.frustumCulled = false;
    raiz.add(puntos);

    // fogonazo: anillos que salen del pentagrama y una luz cálida sobre la mesa (siempre en la escena, a 0 si
    // no destella: encenderla y apagarla obligaría a recompilar los materiales)
    const anillos = new THREE.Group();
    anillos.name = 'anillos';
    for (let i = 0; i < 3; i++) {
      const a = new THREE.Mesh(new THREE.RingGeometry(pr - 0.0012, pr + 0.0012, 48), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      a.position.set(pc[0], pc[1], Z_ANILLO); a.visible = false;
      anillos.add(a);
    }
    raiz.add(anillos);
    const xs = D.borde.flatMap(s => [s[0][0], s[1][0]]), ys = D.borde.flatMap(s => [s[0][1], s[1][1]]);
    const centro = xs.length ? [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2] : [0, 0.35];
    const luz = new THREE.PointLight(HEX.oroClaro, 0, 0, 2);
    luz.name = 'fogonazo'; luz.position.set(centro[0], centro[1], 0.45);
    raiz.add(luz);
    esc.grupo.add(raiz);

    // ---- piezas de la mesa: tapas de los bumpers (material ya propio de cada instancia, montaje.js) y shoot_again
    const tapas = [], tapaDe = new Map();
    for (const [id, nodos] of Object.entries(esc.animados || {})) {
      if (!nodos.anim_cap) continue;
      const t = { entradas: (esc.materiales.get(nodos.anim_cap) || []).filter(e => e.mt.emissive), destello: 0, ultimo: -Infinity, fase: tapas.length / 3 };
      tapas.push(t); tapaDe.set(id, t);
    }
    const estrella = [];   // el GLB comparte su material entre mesas: se clona y se devuelve al liberar
    const nodoSA = esc.instancias && esc.instancias.zb && esc.instancias.zb.getObjectByName('shoot_again');
    if (nodoSA) nodoSA.traverse(o => { if (o.isMesh && o.material && o.material.emissive) { estrella.push({ o, antes: o.material }); o.material = o.material.clone(); } });

    // ---- estado de la animación
    let t = 0, libre = false, suave = !!suaves;
    let nivel = 1, lava = 1, resto = 1, bordeK = 1, tapaK = 1, faseBorde = 0, faseTapa = 0, tVelas = 0, acumBrasas = 0;
    let fog = null, completo = 0, secCarriles = 0, medK = 0;
    let tFog = -Infinity;   // cuándo empieza (o empezó) la serie de destellos del último fogonazo
    const lento = p => (suave ? Math.max(p, SUAVE) : p);
    const nTiros = plan && plan.tiros ? new Set(plan.tiros.map(t => (t.instancia !== undefined ? t.instancia : t.k))).size : 0;   // blancos: los tiros de una misma instancia son uno

    // Una lámpara de una secuencia en el instante u ∈ [0, 1) de su ciclo (maqueta: 10 % brasa, 20 % oro, 45 % apagada).
    function secuencia(u, out, pico) {
      if (u < 0.1) return mezcla(out, C.apagado, 1, C.brasa, 1.2 * pico, u / 0.1);
      if (u < 0.2) return mezcla(out, C.brasa, 1.2 * pico, C.oroClaro, 2 * pico, (u - 0.1) / 0.1);
      if (u < 0.45) return mezcla(out, C.oroClaro, 2 * pico, C.apagado, 1, (u - 0.2) / 0.25);
      return out.copy(C.apagado);
    }
    // Lámpara j de una flecha (0: la flecha grande, junto a la boca; 1 y 2: galones) en el estado s del tiro.
    function lampara(s, j, lanzador, out) {
      const corre = () => secuencia(frac(t / PERIODO.secuencia - (2 - j) * 0.15), out, 1);   // la más lejana primero
      if (s === 'toca') return j ? corre() : mezcla(out, C.naranja, 4.5, C.blanco, 8, onda(t / lento(PERIODO.toca)));
      if (s === 'disponible') return lanzador ? out.copy(C.apagado) : corre();
      if (s === 'hecha') return out.copy(C.oro).multiplyScalar(1.6);
      if (s === 'altar') return out.copy(C.violeta).multiplyScalar(2.5 + 2 * onda(t / PERIODO.altar));
      if (s === 'altarFinal') return mezcla(out, C.oroClaro, 2.5, C.blanco, 4.5, onda(t / PERIODO.altar));   // abre el modo final
      return out.copy(C.apagado);
    }
    // Envolvente de los destellos del fogonazo (0..1) a los x s de empezar.
    function destellos(x) {
      if (x >= T_FOGONAZO) return 0;
      let s = 0;
      for (const d of DESTELLOS) { const y = x - d; if (y >= 0) s = Math.max(s, y < 0.04 ? y / 0.04 : Math.exp(-(y - 0.04) / 0.07)); }
      return s;
    }
    function fogonazo(mayor) {
      completo = T_COMPLETO;
      // con uno en curso, solo vuelven a salir los anillos (mayores si toca): la luz no da más de 3 destellos ni sube de golpe
      if (fog && fog.luz < T_FOGONAZO) { fog.anillos = 0; fog.mayor = fog.mayor || mayor; return; }
      // y el primer destello de uno nuevo, a ≥ ENTRE_DESTELLOS del último del anterior: nunca más de 3 en un segundo
      const espera = Math.max(0, tFog + DESTELLOS[DESTELLOS.length - 1] + ENTRE_DESTELLOS - t);
      fog = { luz: -espera, anillos: 0, mayor, luzMayor: mayor };
      tFog = t + espera;
    }
    function brasa(b) {
      const [a, z] = segs[azar.entero(0, segs.length - 1)], u = azar.siguiente();
      b.vida = 0; b.dura = azar.entre(0.7, 1) * VIDA_BRASA;
      b.p = [a[0] + (z[0] - a[0]) * u, a[1] + (z[1] - a[1]) * u, Z_INSERTO];
      b.v = [azar.entre(-0.004, 0.004), azar.entre(-0.004, 0.004), azar.entre(0.012, 0.02)];
    }

    function actualizar(dt, estado, estadoJuego) {
      if (libre) return;
      dt = Math.min(Math.max(dt || 0, 0), 0.1);
      t += dt;
      const e = estado || {}, fase = e.fase || 'espera', enJuego = fase === 'juego';
      const lanzador = enJuego && estadoJuego === 'lanzador', reto = enJuego && !!e.reto, final = enJuego && !!e.final;
      const frenesi = enJuego && !!(e.frenesi && e.frenesi.activo);
      nivel = fase === 'fin' ? Math.max(0, nivel - dt / T_APAGADO) : Math.min(1, nivel + dt / T_ENCENDIDO);
      const paso = VEL_FACTOR * dt;
      lava = acercar(lava, lanzador ? LAVA_LANZADOR : 1, paso);
      resto = acercar(resto, reto ? RESTO_RETO : 1, paso);
      bordeK = acercar(bordeK, final ? 1.7 : lanzador ? 0.5 : 1, paso);
      tapaK = acercar(tapaK, lanzador ? 0.5 : 1, paso);
      medK = acercar(medK, enJuego && e.frenesi ? Math.min(1, Math.max(0, e.frenesi.medidor || 0)) : 0, paso);
      faseBorde += dt / lento(frenesi ? PERIODO.bordeFrenesi : lanzador ? PERIODO.bordeLento : PERIODO.borde);
      faseTapa += dt / lento(frenesi ? PERIODO.tapaFrenesi : lanzador ? PERIODO.tapaLenta : PERIODO.tapa);
      tVelas += suave ? dt / LENTO_VELAS : dt;
      completo = Math.max(0, completo - dt); secCarriles = Math.max(0, secCarriles - dt);
      if (fog) { fog.luz += dt; fog.anillos += dt; if (fog.luz >= T_FOGONAZO && fog.anillos >= T_ANILLOS) fog = null; }
      const kResto = resto * nivel, env = fog ? destellos(fog.luz) : 0;

      // flechas: las de los tiros son «del reto» (reglas ya apaga las que no lo son); destellan con el fogonazo
      const tiros = e.tiros || [], altarFinal = !!(e.altar && e.altar.para === 'final');
      for (const p of lamparas) {
        const s = fase === 'espera' ? 'disponible' : tiros[p.tiro] || 'apagada';
        lampara(s === 'altar' && altarFinal ? 'altarFinal' : s, p.j, lanzador, c);
        if (env && !suave) c.add(aux.copy(C.oroClaro).multiplyScalar(3 * env));
        ins.pintar(p, c, nivel);
      }
      // lámparas del ojo: los mismos estados que la flecha grande (reglas solo las enciende con el reto del ojo)
      const estOjo = e.ojo || [];
      for (const p of ojos) {
        lampara(estOjo[p.i] || 'apagada', 0, lanzador, c);
        if (env && !suave) c.add(aux.copy(C.oroClaro).multiplyScalar(3 * env));
        ins.pintar(p, c, nivel);
      }
      for (const p of carriles) {
        if (secCarriles > 0) secuencia(frac(t / lento(PERIODO.carriles) - p.i / 3), c, 1.2);
        else if (enJuego && e.carriles && e.carriles[p.i]) c.copy(C.oroClaro).multiplyScalar(2.2);
        else if (lanzador) c.copy(C.apagado);
        else secuencia(frac(t / PERIODO.secuencia - p.i / 3), c, 0.8);
        ins.pintar(p, c, kResto);
      }
      for (const p of grietas) ins.pintar(p, C.brasa, (1.5 + 3.5 * onda(t / PERIODO.grieta + p.fase)) * lava * kResto);
      ciclo(frac(faseBorde), c);
      for (const p of borde) ins.pintar(p, c, 1.8 * bordeK * kResto);
      // velas: titileo irregular de tres senos; con suaves, más lento (todas las componentes ≤ 1 Hz) y con la mitad de amplitud
      const amp = suave ? 0.5 : 1, tv = tVelas;
      for (const p of llamas) {
        const f = 0.5 * Math.sin(2 * Math.PI * TITILEO[0] * tv + p.fase) + 0.35 * Math.sin(2 * Math.PI * TITILEO[1] * tv + 2 * p.fase) + 0.25 * Math.sin(2 * Math.PI * TITILEO[2] * tv + 3 * p.fase);
        c.copy(C.naranja).lerp(C.oroClaro, 0.5 + 0.4 * Math.sin(2 * Math.PI * 0.7 * tv + p.fase));
        fuego.pintar(p, c, (3.5 + 1.2 * amp * f) * kResto);
      }
      ins.listo(); fuego.listo();
      fuego.malla.visible = nivel > 0;   // apagadas del todo, las velas no tienen llama

      // pentagrama: con reto, su avance (en el modo final, los blancos acertados); tras un fogonazo, entero
      let prog = null;
      if (reto) prog = e.reto.progreso || 0;
      else if (final && nTiros) prog = (e.final.acertados || []).length / nTiros;
      penta.malla.visible = prog !== null || completo > 0;
      if (penta.malla.visible) {
        for (const p of trazos) {
          const w = completo > 0 ? completo / T_COMPLETO : Math.min(1, Math.max(0, 5 * prog - p.i));
          penta.pintar(p, mezcla(c, C.apagado, 1, C.oroClaro, 3, w), nivel);
        }
        penta.listo();
      }

      // brasas
      if (segs.length) {
        acumBrasas = Math.min(MAX_BRASAS, acumBrasas + dt * BRASAS_POR_S * lava * resto * nivel);
        for (let i = 0; i < MAX_BRASAS; i++) {
          const b = brasas[i];
          if (b.vida >= VIDA_BRASA && acumBrasas >= 1) { acumBrasas--; brasa(b); }
          if (b.vida < VIDA_BRASA) {
            b.vida += dt;
            for (let k = 0; k < 3; k++) b.p[k] += b.v[k] * dt;
            if (b.vida >= b.dura) b.vida = VIDA_BRASA;
          }
          const u = b.vida / (b.dura || VIDA_BRASA), a = b.vida >= VIDA_BRASA ? 0 : Math.min(1, u / 0.1) * (1 - u) * 3 * nivel;
          posB.set(b.p, i * 3);
          colB[i * 3] = C.oroClaro.r * a; colB[i * 3 + 1] = C.oroClaro.g * a; colB[i * 3 + 2] = C.oroClaro.b * a;
        }
        gB.attributes.position.needsUpdate = true; gB.attributes.color.needsUpdate = true;
      }

      // tapas de los bumpers: recorren la paleta (desfasadas un tercio), más brillantes cuanto más lleno el medidor del
      // frenesí; destello blanco al rojo al golpe
      for (const tp of tapas) {
        tp.destello = Math.max(0, tp.destello - dt);
        const f = tp.destello / T_DESTELLO;
        ciclo(frac(faseTapa + tp.fase), c).lerp(C.blanco, f);
        for (const en of tp.entradas) { en.mt.emissive.copy(c); en.mt.emissiveIntensity = (0.9 * tapaK * (1 + TAPA_MEDIDOR * medK) + 3 * f) * kResto; }
      }
      // shoot again: con la bola salvada activa o la bola extra encendida
      const sa = enJuego && ((e.salvabola && e.salvabola.activa) || e.bolaExtra === 'encendida');
      const kSA = (sa ? (suave ? 3.5 : 2 + 1.75 * onda(t)) : 0.15) * kResto;
      for (const m of estrella) m.o.material.emissiveIntensity = kSA;

      // fogonazo
      luz.intensity = suave ? 0 : env * (fog && fog.luzMayor ? 0.9 : 0.55) * nivel;
      anillos.children.forEach((a, i) => {
        const ini = i * 0.12, u = fog && (i < 2 || fog.mayor) ? (fog.anillos - ini) / (T_ANILLOS - ini) : -1;
        a.visible = u >= 0 && u < 1;
        if (!a.visible) return;
        a.scale.setScalar(1 + (fog.mayor ? 10 : 7) * (1 - (1 - u) * (1 - u)));
        a.material.color.copy(C.oroClaro).multiplyScalar(3 * Math.pow(1 - u, 1.5) * nivel);
      });
    }

    function evento(ev) {
      if (libre || !ev) return;
      if (ev.tipo === 'golpe') {
        const tp = tapaDe.get(ev.instancia);
        if (tp && t - tp.ultimo >= (suave ? SUAVE : ENTRE_DESTELLOS)) { tp.destello = T_DESTELLO; tp.ultimo = t; }
      } else if (ev.tipo === 'reto_hecho') fogonazo(false);
      else if (ev.tipo === 'super_jackpot' || ev.tipo === 'final_inicio') fogonazo(true);
      else if (ev.tipo === 'multiplicador') secCarriles = T_SEC_CARRILES;
    }

    function liberar() {
      if (libre) return;
      libre = true;
      if (raiz.parent) raiz.parent.remove(raiz);
      raiz.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      texBrasa.dispose(); luz.dispose();
      for (const tp of tapas) for (const en of tp.entradas) { if (en.emisivo) en.mt.emissive.copy(en.emisivo); en.mt.emissiveIntensity = en.intensidad; }
      for (const m of estrella) { m.o.material.dispose(); m.o.material = m.antes; }
    }

    actualizar(0, { fase: 'espera' });
    return { actualizar, evento, suaves: on => { suave = !!on; }, liberar };
  }

  PB.luces = { disposicion, crear };
  if (typeof module !== 'undefined' && module.exports) module.exports = PB.luces;
})();
