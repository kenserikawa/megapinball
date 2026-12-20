// Escena three.js de una mesa generada: módulos (GLB de la biblioteca), marco, tramos, bola y las
// ayudas de depuración (colisionadores, puertos, huellas, macizos). Recibe THREE como parámetro y no lo importa:
// sirve igual con importmap, por file:// o por http. Ninguna prueba de Node carga este fichero.
(function () {
  const PB = globalThis.PB = globalThis.PB || {};
  const RAD = Math.PI / 180;
  const PALETA = { fondo: 0x120707, brasa: 0xff8a2a, oro: 0xe8b04a, mueble: 0x1d0907, suelo: 0x2a0c08 };

  // Mesa (Z arriba, +Y al fondo) -> three.js (Y arriba): (x, y, z) -> (x, z, -y).
  const aThree = (THREE, p) => new THREE.Vector3(p[0], p[2] || 0, -p[1]);

  function materialesBase(THREE) {
    return {
      madera: new THREE.MeshStandardMaterial({ color: 0x3b0d08, roughness: 0.55, metalness: 0.05 }),
      goma: new THREE.MeshStandardMaterial({ color: 0x0f0b0b, roughness: 0.9 }),
      metal: new THREE.MeshStandardMaterial({ color: 0xd9d6de, roughness: 0.3, metalness: 1 }),
      plastico: new THREE.MeshStandardMaterial({ color: 0x8a1a12, roughness: 0.4 }),
      suelo: new THREE.MeshStandardMaterial({ color: PALETA.suelo, roughness: 0.5, metalness: 0.1 }),
      mueble: new THREE.MeshStandardMaterial({ color: PALETA.mueble, roughness: 0.6 }),
      oro: new THREE.MeshStandardMaterial({ color: PALETA.oro, roughness: 0.38, metalness: 0.9, emissive: PALETA.brasa, emissiveIntensity: 0.06 }),
      rampa: new THREE.MeshPhysicalMaterial({ color: 0xb3150c, roughness: 0.25, transparent: true, opacity: 0.78, side: THREE.DoubleSide, emissive: 0x3a0402, emissiveIntensity: 0.6 }),
      cristal: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.07, depthWrite: false }),
      bola: new THREE.MeshStandardMaterial({ color: 0xe6e6ea, roughness: 0.12, metalness: 1 }),
    };
  }

  function sombra(o, recibe = true) { o.traverse(k => { if (k.isMesh) { k.castShadow = !k.material.transparent; k.receiveShadow = recibe; } }); return o; }

  // Caja entre dos puntos de la mesa (muros de marco y guías)
  function cajaMuro(THREE, w, mat) {
    const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], L = Math.hypot(dx, dy) || 1e-4;
    const m = new THREE.Mesh(new THREE.BoxGeometry(L + w.grosor, w.alto, w.grosor), mat);
    m.position.copy(aThree(THREE, [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2, (w.z0 || 0) + w.alto / 2]));
    m.rotation.y = Math.atan2(dy, dx);
    return m;
  }

  function mallaTriangulos(THREE, tris, mat) {
    const pos = new Float32Array(tris.length);
    for (let k = 0; k < tris.length; k += 3) { pos[k] = tris[k]; pos[k + 1] = tris[k + 2]; pos[k + 2] = -tris[k + 1]; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return new THREE.Mesh(g, mat);
  }

  // Cápsulas consecutivas (b de una = a de la siguiente) -> un tubo por raíl
  function tubos(THREE, capsulas, mat) {
    const grupo = new THREE.Group(), cadenas = [];
    for (const c of capsulas) {
      const ult = cadenas[cadenas.length - 1];
      if (ult && ult.r === c.r && Math.hypot(...[0, 1, 2].map(i => ult.pts[ult.pts.length - 1][i] - c.a[i])) < 1e-6) ult.pts.push(c.b);
      else cadenas.push({ r: c.r, pts: [c.a, c.b] });
    }
    for (const ch of cadenas) {
      const path = new THREE.CurvePath();
      for (let i = 0; i + 1 < ch.pts.length; i++) path.add(new THREE.LineCurve3(aThree(THREE, ch.pts[i]), aThree(THREE, ch.pts[i + 1])));
      grupo.add(new THREE.Mesh(new THREE.TubeGeometry(path, Math.max(2, (ch.pts.length - 1) * 2), ch.r, 6, false), mat));
    }
    return grupo;
  }

  function tramo3d(THREE, t, mats) {
    const g = new THREE.Group(), cols = PB.tramos.colisionadores(t);
    g.name = t.id;
    const caps = cols.filter(c => c.forma === 'capsula');
    for (const c of cols) {
      if (c.forma === 'triangulos') g.add(mallaTriangulos(THREE, c.tris, mats.rampa));
      else if (c.forma === 'muro') g.add(cajaMuro(THREE, c, mats.metal));
    }
    if (caps.length) g.add(tubos(THREE, caps, mats.metal));
    return sombra(g);
  }

  // Suelo con agujeros, muros, mueble, cristal y émbolo
  function marco3d(THREE, ens, mats) {
    const g = new THREE.Group(), M = ens.marco, md = M.medidas, L = M.limites;
    g.name = 'marco';
    const forma = new THREE.Shape([[L.xmin, L.ymin], [L.xmax, L.ymin], [L.xmax, L.ymax], [L.xmin, L.ymax]].map(([x, y]) => new THREE.Vector2(x, y)));
    for (const c of Object.values(ens.colocados)) for (const a of c.agujeros) forma.holes.push(new THREE.Path(a.map(([x, y]) => new THREE.Vector2(x, y))));
    const suelo = new THREE.Mesh(new THREE.ExtrudeGeometry(forma, { depth: 0.02, bevelEnabled: false, curveSegments: 16 }), mats.suelo);
    suelo.rotation.x = -Math.PI / 2; suelo.position.y = -0.02; suelo.receiveShadow = true;
    g.add(suelo);
    for (const c of M.colisionadores) if (c.forma === 'muro') g.add(cajaMuro(THREE, c, mats[c.material] || mats.madera));
    // mueble: base bajo el suelo y laterales con un filo de oro viejo
    const ancho = L.xmax - L.xmin + 0.06, largo = L.ymax - L.ymin + 0.06, xc = (L.xmin + L.xmax) / 2, yc = (L.ymin + L.ymax) / 2;
    const base = new THREE.Mesh(new THREE.BoxGeometry(ancho, 0.12, largo), mats.mueble);
    base.position.copy(aThree(THREE, [xc, yc, -0.08]));
    g.add(base);
    // el lateral delantero es más bajo para no tapar el delantal desde la vista de jugador
    const lado = (x0, y0, x1, y1, alto) => {
      const m = cajaMuro(THREE, { a: [x0, y0], b: [x1, y1], grosor: 0.03, alto: alto + 0.02, z0: -0.02 }, mats.mueble);
      const filo = cajaMuro(THREE, { a: [x0, y0], b: [x1, y1], grosor: 0.032, alto: 0.006, z0: alto }, mats.oro);
      g.add(m, filo);
    };
    const e = 0.015;
    lado(L.xmin - e, L.ymin - e, L.xmin - e, L.ymax + e, 0.08);
    lado(L.xmax + e, L.ymin - e, L.xmax + e, L.ymax + e, 0.08);
    lado(L.xmin - e, L.ymin - e, L.xmax + e, L.ymin - e, 0.025);
    lado(L.xmin - e, L.ymax + e, L.xmax + e, L.ymax + e, 0.08);
    const cristal = new THREE.Mesh(new THREE.BoxGeometry(ancho - 0.03, 0.004, largo - 0.03), mats.cristal);
    cristal.position.copy(aThree(THREE, [xc, yc, PB.fisica.CRISTAL + 0.002]));
    cristal.name = 'cristal'; cristal.visible = false;
    g.add(cristal);
    // émbolo: vástago y pomo en el carril, bajo el tope
    const yTope = md.reposoBola[1] - PB.fisica.R_BOLA - 0.004, largoV = yTope - (L.ymin + 0.01);
    const embolo = new THREE.Group();
    const vastago = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, largoV, 12), mats.metal);
    vastago.rotation.x = Math.PI / 2;
    vastago.position.copy(aThree(THREE, [md.carril.xBola, L.ymin + 0.01 + largoV / 2, 0.012]));
    const punta = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 16), mats.goma);
    punta.rotation.x = Math.PI / 2;
    punta.position.copy(aThree(THREE, [md.carril.xBola, yTope - 0.004, 0.012]));
    const pomo = new THREE.Mesh(new THREE.SphereGeometry(0.012, 16, 12), mats.oro);
    pomo.position.copy(aThree(THREE, [md.carril.xBola, L.ymin - 0.02, 0.012]));
    embolo.add(vastago, punta, pomo);
    embolo.name = 'embolo';
    g.add(embolo);
    return { grupo: sombra(g), cristal, embolo };
  }

  // Apoyos de un módulo en el aire (ficha.apoyos, espacio local del módulo): columnas del suelo a z_base.
  function apoyos3d(THREE, apoyos, zBase, mat) {
    const g = new THREE.Group();
    g.name = 'apoyos';
    for (const a of apoyos) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(a.radio, a.radio, zBase, 12), mat);
      m.position.copy(aThree(THREE, [a.centro[0], a.centro[1], zBase / 2]));
      g.add(m);
    }
    return g;
  }

  // Giro (alrededor de la vertical, en radianes) que lleva la paleta del desvío d de su posición a a la b. Cada
  // posición es el primer muro de su lista, que sale del eje de la paleta; el GLB modela la paleta en la a.
  function giroDesvio(ficha, d) {
    const dir = i => { const l = ficha.colisionadores[i].linea, f = l[l.length - 1]; return Math.atan2(f[1] - l[0][1], f[0] - l[0][0]); };
    const g = dir(d.b[0]) - dir(d.a[0]);
    return Math.atan2(Math.sin(g), Math.cos(g));
  }

  // gltfs: {modulo: Object3D} (escena del GLB del módulo, en coordenadas three del propio módulo);
  // biblioteca: {modulo: {ficha}} (PINBALL_MODULES.modulos), de la que salen los apoyos y los nodos animados.
  // Devuelve además, para que la página los anime: spinners ('<instancia>:<nodo>' → chapa, que gira sobre su
  // X local), paletas (id del desvío → { objeto, a, b }: su rotation.y en cada posición) y ojos (nodos anim_ojo*
  // que no cuelgan de otro anim_*; el iris es el casquete de arriba y gira con el pivote en el centro del ojo).
  function escena(THREE, mesa, ens, gltfs, biblioteca) {
    const mats = materialesBase(THREE), grupo = new THREE.Group(), animados = {}, materiales = new Map();
    const spinners = {}, paletas = {}, ojos = [];
    grupo.name = 'mesa:' + mesa.codigo;
    const m = marco3d(THREE, ens, mats);
    grupo.add(m.grupo);
    const instancias = {};
    for (const ins of mesa.instancias) {
      const base = gltfs[ins.modulo];
      if (!base) throw new Error('sin GLB para el módulo ' + ins.modulo);
      const o = base.clone(true);
      o.name = ins.id;
      o.position.copy(aThree(THREE, [ins.pos[0], ins.pos[1], 0]));
      o.rotation.y = (ins.giro || 0) * RAD;
      if (ins.espejo) o.scale.x = -1;
      animados[ins.id] = {};
      // un nodo con varios materiales llega como grupo con mallas hijas que también se llaman anim_*: cada
      // malla clona su material una sola vez, para que el grupo y sus hijas destellen con el que se dibuja
      const clonadas = new Set();
      o.traverse(k => {
        if (/^col_/.test(k.name)) k.visible = false;
        if (/^anim_/.test(k.name)) {
          animados[ins.id][k.name] = k;
          const propios = [];
          k.traverse(h => { if (h.isMesh) { if (!clonadas.has(h)) { h.material = h.material.clone(); clonadas.add(h); } propios.push(h.material); } });
          materiales.set(k, propios.map(mt => ({ mt, emisivo: mt.emissive ? mt.emissive.clone() : null, intensidad: mt.emissiveIntensity || 0 })));
        }
      });
      const ficha = biblioteca[ins.modulo].ficha;
      // en el aire: con sus apoyos (los del GLB, si los modela; si no, los de la ficha)
      if (ficha.nivel === 'aire' && !o.getObjectByName('apoyos')) o.add(apoyos3d(THREE, ficha.apoyos, ficha.z_base, mats.metal));
      for (const a of ficha.activos || []) {
        const n = animados[ins.id][a.nodo];
        if (!n) continue;
        if (a.tipo === 'spinner') spinners[`${ins.id}:${a.nodo}`] = n;
        else if (a.tipo === 'desvio') paletas[`${ins.id}:${a.id}`] = { objeto: n, a: n.rotation.y, b: n.rotation.y + giroDesvio(ficha, a) };
      }
      for (const [nombre, n] of Object.entries(animados[ins.id])) if (/^anim_ojo/.test(nombre) && !/^anim_/.test(n.parent.name)) ojos.push(n);
      instancias[ins.id] = sombra(o);
      grupo.add(o);
    }
    for (const t of mesa.tramos || []) grupo.add(tramo3d(THREE, t, mats));
    // flippers: los nodos anim_flipper_* giran alrededor de su pivote
    grupo.updateMatrixWorld(true);
    const flippers = {};
    for (const f of Object.values(ens.flippers)) {
      const piv = new THREE.Group();
      piv.name = 'pivote_' + f.clave;
      piv.position.copy(aThree(THREE, [f.pivote[0], f.pivote[1], 0]));
      grupo.add(piv);
      piv.updateMatrixWorld(true);
      const nodos = [];
      const o = instancias[f.instancia];
      if (o) o.traverse(k => { if (f.nodo && k.name.startsWith(f.nodo) && !nodos.some(n => n === k.parent)) nodos.push(k); });
      for (const n of nodos) piv.attach(n);
      flippers[f.clave] = piv;
    }
    const bola = new THREE.Mesh(new THREE.SphereGeometry(PB.fisica.R_BOLA, 32, 24), mats.bola);
    bola.name = 'bola'; bola.castShadow = true;
    grupo.add(bola);
    return { grupo, bola, flippers, animados, materiales, cristal: m.cristal, embolo: m.embolo, instancias, spinners, paletas, ojos };
  }

  // ---------------------------------------------------------------- depuración
  const COLOR = { muro: 0xffd23a, cilindro: 0x39d0ff, caja: 0xff8a2a, sensor: 0x4cff7a, capsula: 0xff4cf0, triangulos: 0xffffff, huella: 0x7fb2ff, margen: 0x3a5a99, macizo: 0xff3b1f };
  const COLOR_PUERTO = { suelo: 0x4cff7a, rampa: 0xff3b1f, alambre: 0xd9d6de, captura: 0xe8b04a };

  function etiqueta(THREE, texto, color) {
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d');
    cv.width = 256; cv.height = 64;
    ctx.font = '600 30px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(texto, 128, 32);
    ctx.fillStyle = '#' + color.toString(16).padStart(6, '0'); ctx.fillText(texto, 128, 32);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true }));
    s.scale.set(0.06, 0.015, 1); s.renderOrder = 10;
    return s;
  }
  function contorno(THREE, poly, z, color) {
    const pts = poly.map(p => aThree(THREE, [p[0], p[1], z]));
    return new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color }));
  }
  // Huella agrandada en «margen»: aristas desplazadas hacia fuera y arcos en los vértices convexos
  function agrandar(poly, d) {
    const n = poly.length, out = [], nor = [];
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      nor.push([(b[1] - a[1]) / L, -(b[0] - a[0]) / L]);
    }
    for (let i = 0; i < n; i++) {
      const p = poly[i], n0 = nor[(i - 1 + n) % n], n1 = nor[i];
      let a0 = Math.atan2(n0[1], n0[0]), a1 = Math.atan2(n1[1], n1[0]);
      const cruz = n0[0] * n1[1] - n0[1] * n1[0];
      if (cruz >= 0) {
        while (a1 < a0) a1 += 2 * Math.PI;
        const k = Math.max(1, Math.ceil((a1 - a0) / (15 * RAD)));
        for (let j = 0; j <= k; j++) { const a = a0 + (a1 - a0) * j / k; out.push([p[0] + d * Math.cos(a), p[1] + d * Math.sin(a)]); }
      } else out.push([p[0] + d * n0[0], p[1] + d * n0[1]], [p[0] + d * n1[0], p[1] + d * n1[1]]);
    }
    return out;
  }

  // Aristas de un prisma: el polígono a z0 y a z0 + alto, y las verticales.
  function prisma(THREE, poly, z0, alto) {
    const pts = [];
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length];
      for (const z of [z0, z0 + alto]) pts.push(aThree(THREE, [p[0], p[1], z]), aThree(THREE, [q[0], q[1], z]));
      pts.push(aThree(THREE, [p[0], p[1], z0]), aThree(THREE, [p[0], p[1], z0 + alto]));
    });
    return new THREE.BufferGeometry().setFromPoints(pts);
  }

  // Cada hijo lleva userData.capa: 'colisionadores', 'puertos', 'huella', 'margen' o 'macizos'.
  // macizos: los del colocado ([{ poligono, alto, z0 }], en la mesa).
  function depuracion(THREE, colisionadores, puertos, huella, margen, macizos) {
    const g = new THREE.Group();
    g.name = 'depuracion';
    const linea = color => new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, depthTest: false });
    const aristas = (geo, color) => { const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo), linea(color)); l.renderOrder = 5; return l; };
    for (const c of colisionadores || []) {
      let o = null;
      if (c.forma === 'muro') {
        const dx = c.b[0] - c.a[0], dy = c.b[1] - c.a[1], L = Math.hypot(dx, dy) || 1e-4;
        o = aristas(new THREE.BoxGeometry(L, c.alto, c.grosor), COLOR.muro);
        o.position.copy(aThree(THREE, [(c.a[0] + c.b[0]) / 2, (c.a[1] + c.b[1]) / 2, (c.z0 || 0) + c.alto / 2]));
        o.rotation.y = Math.atan2(dy, dx);
      } else if (c.forma === 'cilindro') {
        o = aristas(new THREE.CylinderGeometry(c.r, c.r, c.alto, 20), COLOR.cilindro);
        o.position.copy(aThree(THREE, [c.c[0], c.c[1], (c.z0 || 0) + c.alto / 2]));
      } else if (c.forma === 'caja' || c.forma === 'sensor') {
        o = aristas(new THREE.BoxGeometry(2 * c.medias[0], 2 * c.medias[2], 2 * c.medias[1]), c.forma === 'sensor' ? COLOR.sensor : COLOR.caja);
        o.position.copy(aThree(THREE, [c.c[0], c.c[1], c.c[2] || 0]));
        o.rotation.y = (c.giro || 0) * RAD;
      } else if (c.forma === 'capsula') {
        o = new THREE.Line(new THREE.BufferGeometry().setFromPoints([aThree(THREE, c.a), aThree(THREE, c.b)]), linea(COLOR.capsula));
        o.renderOrder = 5;
      } else if (c.forma === 'triangulos') {
        const pos = new Float32Array(c.tris.length);
        for (let k = 0; k < c.tris.length; k += 3) { pos[k] = c.tris[k]; pos[k + 1] = c.tris[k + 2]; pos[k + 2] = -c.tris[k + 1]; }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        o = new THREE.LineSegments(new THREE.WireframeGeometry(geo), linea(COLOR.triangulos));
        o.material.opacity = 0.35;
      }
      if (o) { o.userData.capa = 'colisionadores'; g.add(o); }
    }
    for (const p of puertos || []) {
      const color = COLOR_PUERTO[p.tipo] || 0xffffff;
      const dir = aThree(THREE, p.dir).normalize(), origen = aThree(THREE, p.pos);
      const flecha = new THREE.ArrowHelper(dir, origen, 0.045, color, 0.014, 0.009);
      flecha.traverse(k => { if (k.material) { k.material.depthTest = false; k.renderOrder = 6; } });
      const et = etiqueta(THREE, p.id, color);
      et.position.copy(origen).add(new THREE.Vector3(0, 0.02, 0));
      flecha.userData.capa = et.userData.capa = 'puertos';
      g.add(flecha, et);
    }
    if (huella) {
      const h = contorno(THREE, huella, 0.001, COLOR.huella);
      h.userData.capa = 'huella';
      g.add(h);
      if (margen) { const m = contorno(THREE, agrandar(huella, margen), 0.001, COLOR.margen); m.userData.capa = 'margen'; g.add(m); }
    }
    for (const mc of macizos || []) {
      const o = new THREE.LineSegments(prisma(THREE, mc.poligono, mc.z0 || 0, mc.alto), linea(COLOR.macizo));
      o.renderOrder = 5;
      o.userData.capa = 'macizos';
      g.add(o);
    }
    return g;
  }

  PB.montaje = { aThree, escena, depuracion, agrandar, PALETA };
})();
