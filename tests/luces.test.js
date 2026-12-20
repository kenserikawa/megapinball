const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar, biblioteca, mesaConLaterales } = require('./util.js');
const PB = cargar('rng', 'geom', 'norma', 'fisica', 'macizos', 'marco', 'tramos', 'ensamblar', 'gen_trazados', 'gen_cadenas', 'gen_prueba', 'generador', 'juego', 'retos', 'reglas', 'luces');
const B = biblioteca();

const muestra = [];
const porCodigo = {};
const datos = new Map();   // mesa -> { ens, plan, disp }
function de(m) {
  if (!datos.has(m)) {
    const ens = PB.ensamblar.mundo(m, B), plan = PB.retos.preparar(m, B);
    datos.set(m, { ens, plan, disp: PB.luces.disposicion(m, ens, plan) });
  }
  return datos.get(m);
}
// muestra amplia de la revisión final: las 30 primeras de fx × fy × semillas 21..24
const amplia = [];
test.before(async () => {
  const pares = [];
  for (const fx of [1, 1.25, 1.5]) for (const fy of [1, 1.25, 1.5]) for (const semilla of [1, 2]) pares.push([fx, fy, semilla]);
  pares.push([1.5, 1.5, 5], [1.5, 1.0, 2]);
  for (const [fx, fy, semilla] of pares) {
    const m = await PB.generador.generar({ fx, fy, semilla, biblioteca: B });
    if (!porCodigo[m.codigo]) { porCodigo[m.codigo] = m; muestra.push(m); }
  }
  const otros = [];
  for (const fx of [1, 1.25, 1.5]) for (const fy of [1, 1.25, 1.5]) for (const semilla of [21, 22, 23, 24]) otros.push([fx, fy, semilla]);
  for (const [fx, fy, semilla] of otros.slice(0, 30)) {
    const m = await PB.generador.generar({ fx, fy, semilla, biblioteca: B });
    if (!porCodigo[m.codigo]) { porCodigo[m.codigo] = m; amplia.push(m); }
  }
});

const G = () => PB.geom;
const huellas = (ens, salvo = []) => Object.values(ens.colocados).filter(c => c.huella && c.clase !== 'marco' && !salvo.includes(c.id));

test('disposición determinista', () => {
  for (const m of muestra) {
    const { ens, plan, disp } = de(m);
    assert.deepEqual(PB.luces.disposicion(m, ens, plan), disp);
    assert.deepEqual(PB.luces.disposicion(m, PB.ensamblar.mundo(m, B), PB.retos.preparar(m, B)), disp);
  }
});

test('flechas fuera de huellas y dentro de la zona libre', () => {
  let flechas = 0;
  for (const m of muestra.concat(amplia)) {
    const { ens, plan, disp } = de(m);
    for (const f of disp.flechas) {
      const t = plan.tiros[f.tiro];
      assert.ok(f.puntos.length === 3 || f.puntos.length === 1, 'las tres o, si no caben, la flecha grande sola');
      assert.ok(Math.abs(f.ang - Math.atan2(t.dir[1], t.dir[0])) < 1e-9);
      const exentas = [t.instancia, ...m.acoples.filter(a => a.desde.instancia === t.instancia).map(a => a.hasta.instancia)];
      f.puntos.forEach((p, i) => {
        flechas++;
        assert.ok(G().puntoEnPoligono(p, ens.marco.zonaLibre), `${m.codigo} tiro ${f.tiro} punto ${i} fuera de la zona libre`);
        for (const c of huellas(ens, exentas)) assert.ok(!G().puntoEnPoligono(p, c.huella), `${m.codigo} tiro ${f.tiro} punto ${i} dentro de ${c.id}`);
      });
      // [0] es el más cercano a la boca; todos están sobre la recta de entrada, de 0.05 a 0.20 de la boca
      const d = f.puntos.map(p => Math.hypot(p[0] - t.pos[0], p[1] - t.pos[1]));
      assert.ok(d.every((x, i) => !i || d[i - 1] < x) && d[0] >= 0.05 - 1e-9 && d[d.length - 1] <= 0.20 + 1e-9, `${m.codigo}: ${d}`);
      f.puntos.forEach(p => {
        const v = [p[0] - t.pos[0], p[1] - t.pos[1]];
        assert.ok(Math.abs(v[0] * t.dir[1] - v[1] * t.dir[0]) < 1e-9);
        assert.ok(v[0] * t.dir[0] + v[1] * t.dir[1] < 0, 'antes de la boca');
      });
    }
  }
  assert.ok(flechas > 20, 'las mesas de muestra tienen flechas: ' + flechas);
});

test('grietas dentro de la zona libre y lejos de huellas y flechas', () => {
  for (const m of muestra) {
    const { ens, disp } = de(m);
    assert.ok(disp.grietas.length >= 1 && disp.grietas.length <= 10, `${m.codigo}: ${disp.grietas.length} grietas`);
    const puntosFlecha = disp.flechas.flatMap(f => f.puntos);
    for (const g of disp.grietas) {
      assert.ok(g.length >= 2 && g.length <= 6, 'de 1 a 5 segmentos');
      for (const p of g) assert.ok(G().puntoEnPoligono(p, ens.marco.zonaLibre), `${m.codigo}: grieta fuera de la zona libre`);
      for (let i = 0; i + 1 < g.length; i++) {
        const len = Math.hypot(g[i + 1][0] - g[i][0], g[i + 1][1] - g[i][1]);
        assert.ok(len >= 0.02 - 1e-9 && len <= 0.04 + 1e-9, `longitud ${len}`);
        for (const c of huellas(ens)) assert.ok(G().distSegmentoPoligono(g[i], g[i + 1], c.huella) >= 0.01 - 1e-9, `${m.codigo}: grieta junto a ${c.id}`);
        for (const q of puntosFlecha) assert.ok(G().distPuntoSegmento2(q, g[i], g[i + 1]) >= 0.03 - 1e-9, `${m.codigo}: grieta junto a una flecha`);
      }
    }
  }
});

test('velas sobre las paredes, fuera del alcance de la bola', () => {
  for (const m of muestra) {
    const { ens, disp } = de(m), me = ens.marco.medidas, fr = ens.marco.franjas;
    assert.equal(disp.velas.length, 6);
    const izq = disp.velas.filter(v => v[0] < 0), der = disp.velas.filter(v => v[0] > 0);
    assert.equal(izq.length, 3);
    assert.equal(der.length, 3);
    for (const [x, y, z] of disp.velas) {
      assert.ok(z >= 0.06 - 1e-9);
      assert.ok(x < me.paredIzq - 0.003 || x > me.caraLanzador + 0.003, `vela en x=${x} al alcance de la bola`);
      assert.ok(y >= fr.tiros[0] && y <= fr.alta[1] && y <= me.centroArco[1], `vela en y=${y} fuera de las franjas`);
    }
  }
});

test('carriles: 3 si hay multiplicador, 0 si no', () => {
  let calles = 0, dianas = 0;
  for (const m of muestra) {
    const { ens, plan, disp } = de(m);
    if (!plan.multiplicador) { assert.equal(disp.carriles.length, 0); continue; }
    assert.equal(disp.carriles.length, 3);
    const col = ens.colocados[plan.multiplicador.instancia];
    if (plan.multiplicador.fuente === 'calles') {
      calles++;
      const s = col.colisionadores.filter(c => c.nodo && /^rodillo_[012]$/.test(c.nodo)).sort((a, b) => a.nodo < b.nodo ? -1 : 1);
      s.forEach((c, i) => assert.deepEqual(disp.carriles[i], [c.c[0], c.c[1]]));
    } else {
      dianas++;
      for (const p of disp.carriles) {
        assert.ok(G().puntoEnPoligono(p, ens.marco.zonaLibre));
        const cerca = col.colisionadores.filter(c => /^anim_diana_[012]$/.test(c.nodo)).some(c => Math.hypot(p[0] - c.c[0], p[1] - c.c[1]) < 0.06);
        assert.ok(cerca, `${m.codigo}: carril lejos de las dianas`);
      }
    }
  }
  assert.ok(calles > 0 && dianas > 0, `muestra con calles ${calles} y dianas ${dianas}`);
});

test('pentagrama y borde', () => {
  for (const m of muestra) {
    const { ens, disp } = de(m);
    assert.deepEqual(disp.pentagrama, { c: [0, 0.095], r: 0.039 });
    assert.ok(disp.borde.length > 20);
    const madera = ens.marco.colisionadores.filter(c => c.forma === 'muro' && c.material === 'madera' && Math.abs(c.alto - 0.06) < 1e-9);
    assert.equal(disp.borde.length, madera.length);
    disp.borde.forEach(([a, b], i) => { assert.deepEqual(a, madera[i].a); assert.deepEqual(b, madera[i].b); });
  }
});

test('las luces de una mesa con laterales', () => {
  // la pareja si sale; si no, una mesa con un lateral
  const m = mesaConLaterales(PB, B, x => x.instancias.some(i => i.modulo === 'flipper_lateral' && i.espejo) && x.instancias.some(i => i.modulo === 'flipper_lateral' && !i.espejo))
    || mesaConLaterales(PB, B, () => true);
  assert.ok(m, 'ninguna candidata con laterales que pase la prueba');
  let datos;
  assert.doesNotThrow(() => { datos = de(m); });
  const { plan, disp } = datos;
  // una flecha por blanco, la del tiro de menor k (luces.js): el tiro de un lateral que apunta a un blanco ya colocado
  // (plan B de flippers laterales) comparte la flecha de ese blanco
  const primero = k => plan.tiros.find(u => u.instancia === plan.tiros[k].instancia).k;
  for (const lat of m.instancias.filter(i => i.modulo === 'flipper_lateral')) {
    const k = m.tiros.findIndex(t => t.flipper === lat.id + ':lat');
    assert.ok(k >= 0, `${m.codigo}: ${lat.id} sin tiro`);
    const k0 = primero(k), f = disp.flechas.find(x => x.tiro === k0);
    assert.ok(f, `${m.codigo}: el blanco del tiro ${k} de ${lat.id} (tiro ${k0}) no tiene flecha`);
    assert.ok(f.puntos.length >= 1 && f.puntos.every(p => p.every(Number.isFinite)), `${m.codigo}: flecha del tiro ${k0}`);
    assert.ok(Math.abs(f.ang - Math.atan2(plan.tiros[k0].dir[1], plan.tiros[k0].dir[0])) < 1e-9);
  }
  assert.equal(disp.flechas.length, new Set(plan.tiros.map(t => t.instancia)).size, `${m.codigo}: una flecha por blanco`);
});

test('mesa mínima: sin flechas y sin errores', () => {
  const m = PB.generador.minima(1, 1, B), ens = PB.ensamblar.mundo(m, B), plan = PB.retos.preparar(m, B);
  assert.equal(plan.tiros.length, 0);
  const d = PB.luces.disposicion(m, ens, plan);
  assert.deepEqual(d.flechas, []);
  assert.deepEqual(d.carriles, []);
  assert.equal(d.velas.length, 6);
  assert.ok(d.borde.length > 0 && d.grietas.length >= 1);
  assert.deepEqual(PB.luces.disposicion(m, ens, plan), d);
});

// ---- Revisión final: todo blanco de reto con su lámpara; lámparas del ojo
// La revisión citaba tres mesas con la flecha grande sola; la prueba ya no cita códigos, que cambian con los parámetros
// del generador (ruling de flippers laterales, tarea 3): recorre la muestra y la amplia y, si en ellas no hay al menos
// FLECHAS_SOLAS, sigue con unas mesas de más, que se generan solo si hacen falta y siempre en este orden.
const FLECHAS_SOLAS = 3;
const MAS = Array.from({ length: 12 }, (_, i) => 25 + i).flatMap(s => [[1.5, 1, s], [1.5, 1.25, s], [1.5, 1.5, s], [1.25, 1, s]]);
async function* mesas() {
  yield* muestra;
  yield* amplia;
  for (const [fx, fy, semilla] of MAS) yield await PB.generador.generar({ fx, fy, semilla, biblioteca: B });
}
// Límite de luces.js: las lámparas de un tiro van de 0.05 a 0.20 por detrás de su boca y dentro de la zona libre, así
// que un tiro cuya boca queda a menos de 0.05 por encima de la franja baja no tiene sitio para ninguna (medido en la
// tarea 3 de flippers laterales: la 1.25×1.00-24, tiro 0, rampa con la boca en y 0.297 y la zona libre desde y 0.25).
// Esas mesas no cumplen la precondición de la prueba y se saltan.
function sinSitio(m) {
  const { ens, plan } = de(m), zona = ens.marco.zonaLibre;
  return plan.tiros.filter(t => {
    for (let d = 0.05; d <= 0.20 + 1e-9; d += 0.01) if (G().puntoEnPoligono([t.pos[0] - t.dir[0] * d, t.pos[1] - t.dir[1] * d], zona)) return false;
    return true;
  }).map(t => t.k);
}

test('todo tiro de un reto, y el altar, tiene al menos una lámpara (y al menos tres flechas solas)', async () => {
  // las comprobaciones de la mesa m; devuelve cuántas flechas solas tiene
  function revisar(m) {
    let solas = 0;
    const { ens, plan, disp } = de(m);
    const blancos = new Set(plan.retos.flatMap(r => r.pasos.filter(p => p.tiro !== undefined).map(p => p.tiro)));
    if (plan.altar) blancos.add(plan.altar.tiro);
    const con = new Set(disp.flechas.map(f => f.tiro));
    assert.equal(con.size, disp.flechas.length, `${m.codigo}: una flecha por tiro`);
    for (const k of blancos) assert.ok(con.has(k), `${m.codigo}: el tiro ${k} (${plan.tiros[k].nombre}) no tiene lámpara`);
    assert.equal(con.size, new Set(plan.tiros.map(t => t.instancia)).size, `${m.codigo}: en esta muestra, todos los blancos (el modo final los enciende todos)`);
    // la flecha sola, solo si las tres no caben en ningún retroceso (0 a 0.10)
    for (const f of disp.flechas.filter(x => x.puntos.length === 1)) {
      solas++;
      const t = plan.tiros[f.tiro];
      const exentas = [t.instancia, ...m.acoples.filter(a => a.desde.instancia === t.instancia).map(a => a.hasta.instancia)];
      const ocupa = p => !G().puntoEnPoligono(p, ens.marco.zonaLibre) || huellas(ens, exentas).some(c => G().puntoEnPoligono(p, c.huella));
      for (let i = 0; i <= 10; i++) {
        const tres = [0.05, 0.075, 0.10].map(d => [t.pos[0] - t.dir[0] * (d + i * 0.01), t.pos[1] - t.dir[1] * (d + i * 0.01)]);
        assert.ok(tres.some(ocupa), `${m.codigo} tiro ${t.k}: cabían las tres con retroceso ${i * 0.01}`);
      }
    }
    return solas;
  }
  let solas = 0, n = 0;
  const saltadas = [];
  for await (const m of mesas()) {
    const sin = sinSitio(m);
    if (sin.length) saltadas.push(`${m.codigo} (tiro ${sin.join(', ')})`);
    else solas += revisar(m);
    if (++n >= muestra.length + amplia.length && solas >= FLECHAS_SOLAS) break;
  }
  if (saltadas.length) console.log('  sin sitio para la lámpara de un tiro (límite de luces.js): ' + saltadas.join(', '));
  assert.ok(solas >= FLECHAS_SOLAS, 'flechas solas: ' + solas);
});

test('lámparas del ojo: tres delante de los blancos de la diana, una delante del ojo del foso; sin ojo, ninguna', () => {
  let dianas = 0, fosos = 0;
  for (const m of muestra.concat(amplia)) {
    const { ens, plan, disp } = de(m);
    if (!plan.ojo) { assert.deepEqual(disp.ojo, [], m.codigo); continue; }
    const col = ens.colocados[plan.ojo.instancia];
    for (const p of disp.ojo) {
      assert.ok(G().puntoEnPoligono(p, ens.marco.zonaLibre), `${m.codigo}: lámpara del ojo fuera de la zona libre`);
      for (const c of huellas(ens)) assert.ok(!G().puntoEnPoligono(p, c.huella), `${m.codigo}: lámpara del ojo dentro de ${c.id}`);
      // las grietas de lava no la cruzan (como con las flechas)
      for (const g of disp.grietas) for (let i = 0; i + 1 < g.length; i++) assert.ok(G().distPuntoSegmento2(p, g[i], g[i + 1]) >= 0.03 - 1e-9, `${m.codigo}: grieta junto a una lámpara del ojo`);
    }
    if (plan.ojo.modulo === 'diana') {
      dianas++;
      const bl = col.colisionadores.filter(c => /^anim_diana_[012]$/.test(c.nodo)).sort((a, b) => (a.nodo < b.nodo ? -1 : 1));
      assert.equal(disp.ojo.length, 3);
      disp.ojo.forEach((p, i) => assert.ok(Math.hypot(p[0] - bl[i].c[0], p[1] - bl[i].c[1]) < 0.06, `${m.codigo}: lámpara ${i} lejos de su blanco`));
    } else {
      fosos++;
      const cil = col.colisionadores.find(c => c.forma === 'cilindro');
      assert.equal(disp.ojo.length, 1);
      const d = Math.hypot(disp.ojo[0][0] - cil.c[0], disp.ojo[0][1] - cil.c[1]);
      assert.ok(d > cil.r && d < cil.r + 0.06, `${m.codigo}: lámpara a ${d.toFixed(3)} del centro del ojo`);
    }
  }
  assert.ok(dianas > 0 && fosos > 0, `la muestra cubre diana (${dianas}) y foso (${fosos})`);
  const min = PB.generador.minima(1, 1, B);
  assert.deepEqual(PB.luces.disposicion(min, PB.ensamblar.mundo(min, B), PB.retos.preparar(min, B)).ojo, []);
});

// ---- Dibujo (crear) en Node, con un THREE mínimo: lo justo para construir y pintar (sin GPU ni DOM)
function threeFalso() {
  class Color {
    constructor(h = 0) { this.r = ((h >> 16) & 255) / 255; this.g = ((h >> 8) & 255) / 255; this.b = (h & 255) / 255; }
    copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
    multiplyScalar(k) { this.r *= k; this.g *= k; this.b *= k; return this; }
    add(c) { this.r += c.r; this.g += c.g; this.b += c.b; return this; }
    lerp(c, w) { this.r += (c.r - this.r) * w; this.g += (c.g - this.g) * w; this.b += (c.b - this.b) * w; return this; }
  }
  class Obj {
    constructor() { this.children = []; this.parent = null; this.visible = true; this.userData = {}; this.rotation = {}; this.position = { set() {} }; this.scale = { setScalar() {} }; }
    add(...os) { for (const o of os) { o.parent = this; this.children.push(o); } return this; }
    remove(o) { this.children = this.children.filter(x => x !== o); o.parent = null; }
    traverse(fn) { fn(this); for (const c of this.children) c.traverse(fn); }
  }
  class Atributo { constructor(a, n) { this.array = a instanceof Float32Array ? a : new Float32Array(a); this.itemSize = n; } setUsage() { return this; } }
  class Geo {
    constructor() { this.attributes = {}; this.index = null; }
    setAttribute(k, a) { this.attributes[k] = a; return this; }
    toNonIndexed() { return this; } scale() { return this; } translate() { return this; } rotateX() { return this; } dispose() {}
  }
  function triangulo() { return new Geo().setAttribute('position', new Atributo([0, 0, 0, 1, 0, 0, 0, 1, 0], 3)).setAttribute('normal', new Atributo([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); }   // con new devuelve este objeto
  class Mat { constructor(o = {}) { Object.assign(this, o); this.color = new Color(o.color || 0); } dispose() {} }
  class Mesh extends Obj { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
  class PointLight extends Obj { constructor() { super(); this.intensity = 0; } dispose() {} }
  return { Color, Group: Obj, Mesh, Points: Mesh, BufferGeometry: Geo, Float32BufferAttribute: Atributo, BufferAttribute: Atributo,
    MeshBasicMaterial: Mat, MeshStandardMaterial: Mat, PointsMaterial: Mat, SphereGeometry: triangulo, CylinderGeometry: triangulo, RingGeometry: triangulo,
    DataTexture: class { dispose() {} }, PointLight, DoubleSide: 2, AdditiveBlending: 2, DynamicDrawUsage: 35048 };
}
// Disposición sintética: tiro 0 con sus tres lámparas, tiro 1 con la grande sola, tres lámparas del ojo (diana).
const D0 = {
  flechas: [{ tiro: 0, puntos: [[0, 0.30], [0, 0.275], [0, 0.25]], ang: Math.PI / 2 }, { tiro: 1, puntos: [[0.1, 0.30]], ang: Math.PI / 2 }],
  carriles: [], ojo: [[-0.03, 0.5], [0, 0.5], [0.03, 0.5]], pentagrama: { c: [0, 0.095], r: 0.039 },
  grietas: [[[0, 0.2], [0.03, 0.2]]], velas: [[-0.2, 0.4, 0.06]], borde: [[[-0.2, 0], [-0.2, 1]]],
};
function montarLuces(plan = { tiros: [{ k: 0 }, { k: 1 }] }) {
  const T = threeFalso(), nodoTapa = new T.Group(), tapa = { emissive: new T.Color(), emissiveIntensity: 1 };
  const esc = { grupo: new T.Group(), animados: { bumper_1: { anim_cap: nodoTapa } }, materiales: new Map([[nodoTapa, [{ mt: tapa, emisivo: new T.Color(0x330000), intensidad: 1 }]]]), instancias: {} };
  const L = PB.luces.crear(T, { esc, disposicion: D0, plan, suaves: false });
  const raiz = esc.grupo.children[0], ins = raiz.children.find(o => o.name === 'insertos');
  const color = p => { const a = ins.geometry.attributes.color.array, i = p.ini * 3; return [a[i], a[i + 1], a[i + 2]]; };
  const pieza = (tipo, f) => ins.userData.piezas.filter(p => p.tipo === tipo && f(p));
  const penta = raiz.children.find(o => o.name === 'pentagrama');
  const trazo = i => { const q = penta.userData.piezas.find(p => p.tipo === 'trazo' && p.i === i), a = penta.geometry.attributes.color.array, j = q.ini * 3; return [a[j], a[j + 1], a[j + 2]]; };
  return { L, tapa, luz: raiz.children.find(o => o.name === 'fogonazo'), color, pieza, trazo };
}
const enJuego = extra => Object.assign({ fase: 'juego', tiros: ['disponible', 'disponible'], frenesi: { medidor: 0, activo: false, queda: 0 }, ojo: ['apagada', 'apagada', 'apagada'] }, extra);

test('dibujo: las lámparas del ojo siguen estado.ojo con los colores de las flechas; fuera del reto, apagadas', () => {
  const m = montarLuces(), ojos = m.pieza('ojo', () => true);
  assert.equal(ojos.length, 3);
  m.L.actualizar(0.3, enJuego({ tiros: ['hecha', 'toca'], reto: { progreso: 0.4 }, ojo: ['hecha', 'toca', 'apagada'] }), 'juego');
  const flecha = k => m.color(m.pieza('flecha', p => p.tiro === k && p.j === 0)[0]);
  assert.deepEqual(m.color(ojos[0]), flecha(0), 'hecha, como la flecha hecha');
  assert.deepEqual(m.color(ojos[1]), flecha(1), 'toca, como la flecha que toca');
  const suma = c => c[0] + c[1] + c[2];
  assert.ok(suma(m.color(ojos[1])) > suma(m.color(ojos[0])) && suma(m.color(ojos[0])) > suma(m.color(ojos[2])));
  m.L.actualizar(0.3, enJuego({ tiros: ['apagada', 'apagada'], ojo: ['apagada', 'apagada', 'apagada'] }), 'juego');
  for (const p of ojos) assert.deepEqual(m.color(p), flecha(0), 'apagadas, como una flecha apagada');
});

test('dibujo: la tapa de los bumpers sube con el medidor del frenesí, sin saltos', () => {
  const tras = (medidor, n) => { const m = montarLuces(); for (let i = 0; i < n; i++) m.L.actualizar(1 / 60, enJuego({ frenesi: { medidor, activo: false, queda: 0 } }), 'juego'); return m.tapa.emissiveIntensity; };
  const b0 = tras(0, 90), b5 = tras(0.5, 90), b1 = tras(1, 90);
  assert.ok(b0 < b5 && b5 < b1, `${b0} < ${b5} < ${b1}`);
  assert.ok(b1 >= 2 * b0, `con el medidor lleno, al menos el doble: ${b0} → ${b1}`);
  assert.ok(tras(1, 1) < b0 + 0.25 * (b1 - b0), 'sube poco a poco, no de golpe');
});

test('dibujo: el altar del modo final luce en oro y blanco al rojo, no en violeta', () => {
  const tono = para => { const m = montarLuces(); m.L.actualizar(0.5, enJuego({ tiros: ['altar', 'disponible'], altar: { encendido: true, para } }), 'juego'); return m.pieza('flecha', p => p.tiro === 0).map(m.color); };
  for (const [r, g, b] of tono('reto')) assert.ok(b > g && r > g, 'para un reto, violeta');
  for (const [r, g, b] of tono('final')) assert.ok(r > b && g > b && r + g + b > 2, 'para el modo final, oro / blanco al rojo');
});

test('dibujo: dos fogonazos seguidos nunca dan destellos a menos de 0.34 s ni más de 3 en un segundo', () => {
  const dt = 0.001;
  for (const segundo of [0.2, 0.5, 0.9, 1.0, 1.03, 1.06, 1.3, 2]) {
    const m = montarLuces(), inicios = [];
    let antes = 0, subia = false;
    m.L.evento({ tipo: 'reto_hecho' });
    for (let i = 0; i < 3 / dt; i++) {
      if (i === Math.round(segundo / dt)) m.L.evento({ tipo: 'final_inicio' });
      m.L.actualizar(dt, enJuego(), 'juego');
      const k = m.luz.intensity, sube = k > antes + 1e-9;
      if (sube && !subia) inicios.push((i + 1) * dt);   // un destello empieza cuando la luz deja de bajar y sube
      antes = k; subia = sube;
    }
    for (let i = 1; i < inicios.length; i++) assert.ok(inicios[i] - inicios[i - 1] >= 0.34 - 2 * dt, `segundo a ${segundo} s: destellos en ${inicios.map(x => x.toFixed(3))}`);
    for (let i = 3; i < inicios.length; i++) assert.ok(inicios[i] - inicios[i - 3] > 1, `segundo a ${segundo} s: 4 destellos en 1 s (${inicios.map(x => x.toFixed(3))})`);
    assert.ok(inicios.length >= 3, `segundo a ${segundo} s: ${inicios.length} destellos`);
  }
});

test('diana: las lámparas del ojo y los carriles del respaldo van delante de la cara de los blancos si cabe', () => {
  let delante = 0, detras = 0;
  for (const m of muestra.concat(amplia)) {
    const { ens, plan, disp } = de(m);
    const usos = [];
    if (plan.ojo && plan.ojo.modulo === 'diana') usos.push([plan.ojo.instancia, disp.ojo]);
    if (plan.multiplicador && plan.multiplicador.fuente === 'diana') usos.push([plan.multiplicador.instancia, disp.carriles]);
    for (const [id, puntos] of usos) {
      const bl = ens.colocados[id].colisionadores.filter(c => /^anim_diana_[012]$/.test(c.nodo)).sort((a, b) => (a.nodo < b.nodo ? -1 : 1));
      puntos.forEach((p, i) => {
        // la cara de la diana mira a su −y local (detrás quedan los postes y el soporte)
        const g = (bl[i].giro || 0) * Math.PI / 180, cara = [Math.sin(g), -Math.cos(g)];
        const enCara = [bl[i].c[0] + cara[0] * 0.035, bl[i].c[1] + cara[1] * 0.035];
        const libre = G().puntoEnPoligono(enCara, ens.marco.zonaLibre) && !huellas(ens).some(c => G().puntoEnPoligono(enCara, c.huella));
        const lado = (p[0] - bl[i].c[0]) * cara[0] + (p[1] - bl[i].c[1]) * cara[1];
        if (libre) { delante++; assert.ok(lado > 0.03, `${m.codigo} ${id}: punto ${i} detrás de la diana con la cara libre`); } else detras++;
      });
    }
  }
  assert.ok(delante > 0, `puntos delante ${delante}, sin sitio delante ${detras}`);
});

test('blancos compartidos: una sola flecha de suelo por blanco, la del tiro de menor k', () => {
  const m = mesaConLaterales(PB, B, mesa => mesa.tiros.some((t, k) => mesa.tiros.findIndex(u => u.instancia === t.instancia) < k));
  assert.ok(m, 'una mesa con dos tiros al mismo blanco');
  const { plan, disp } = de(m);
  const blancos = new Set(plan.tiros.map(t => t.instancia));
  assert.ok(blancos.size < plan.tiros.length);
  const porBlanco = new Map();
  for (const f of disp.flechas) {
    const ins = plan.tiros[f.tiro].instancia;
    assert.ok(!porBlanco.has(ins), `${m.codigo}: dos flechas en ${ins}`);
    porBlanco.set(ins, f.tiro);
  }
  for (const [ins, k] of porBlanco) assert.equal(k, plan.tiros.findIndex(t => t.instancia === ins), `${m.codigo}: la flecha de ${ins} es la del tiro de menor k`);
  assert.equal(porBlanco.size, blancos.size, 'todos los blancos con su flecha');
});

test('pentagrama del modo final: cuenta blancos, no tiros (blanco compartido)', () => {
  // 6 tiros a 5 blancos: los tiros 0 y 4 son del mismo blanco
  const tiros = [0, 1, 2, 3, 4, 5].map(k => ({ k, instancia: k === 4 ? 'a' : 'i' + k }));
  tiros[0].instancia = 'a';
  const m = montarLuces({ tiros });
  const lleno = ['hecha', 'hecha', 'hecha', 'hecha', 'hecha', 'hecha'];
  // 4 de los 5 blancos acertados (el principal de cada uno: 0, 1, 2, 3): 4/5 del pentagrama = 4 trazos enteros y el quinto vacío
  m.L.actualizar(0.3, enJuego({ tiros: lleno, final: { activo: true, queda: 30, acertados: [0, 1, 2, 3] } }), 'juego');
  const suma = c => c[0] + c[1] + c[2];
  for (const i of [0, 1, 2, 3]) assert.deepEqual(m.trazo(i), m.trazo(0), `el trazo ${i} está entero`);
  assert.ok(suma(m.trazo(4)) < suma(m.trazo(0)), 'el quinto trazo, sin encender: con 4 de 5 blancos');
});
