const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { cargar, cerca, biblioteca } = require('./util.js');
const { norma, geom } = cargar('geom', 'norma');

const buena = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/ficha-buena.json'), 'utf8'));
const info = () => ({
  cajas: { cuerpo: [[-0.03, -0.04, 0], [0.03, 0.09, 0.06]], col_labio: [[-0.02, -0.02, 0], [0.02, 0.09, 0.03]] },
  colTris: { col_labio: [-0.02, -0.02, 0, 0.02, -0.02, 0, 0.02, 0.09, 0.03] },
  estanco: true,
  tieneTexto: false,
});
const hay = (errores, re) => errores.some(e => re.test(e));

test('ficha de ejemplo válida', () => {
  assert.deepEqual(norma.validarFicha(buena()), []);
  assert.deepEqual(norma.validarFicha(buena(), info()), []);
});

test('rechaza fichas rotas', () => {
  let f = buena(); delete f.puertos;
  assert.ok(hay(norma.validarFicha(f), /puertos/));
  f = buena(); f.altura_max = 0.2;
  assert.ok(hay(norma.validarFicha(f), /altura_max/));
  f = buena(); f.puertos[0].pos = [0, -0.09, 0];
  assert.ok(hay(norma.validarFicha(f), /puertos\[0\]/));
  f = buena(); f.activos = [{ tipo: 'bumper', colisionador: 9 }];
  assert.ok(hay(norma.validarFicha(f), /activos\[0\]/));
  f = buena(); f.norma = 3;
  assert.ok(hay(norma.validarFicha(f), /norma/));
  const i = info(); i.tieneTexto = true;
  assert.ok(hay(norma.validarFicha(buena(), i), /espejable/));
  const j = info(); delete j.cajas.col_labio;
  assert.ok(hay(norma.validarFicha(buena(), j), /col_labio/));
  const k = info(); k.estanco = false;
  assert.ok(hay(norma.validarFicha(buena(), k), /estanc/));
  const l = info(); l.cajas.cuerpo[1][2] = 0.09;
  assert.ok(hay(norma.validarFicha(buena(), l), /altura_max/));
});

test('colocar traslada y gira', () => {
  const c = norma.colocar(buena(), info(), { pos: [0.1, 0.4], giro: 90, espejo: false }, 'r1');
  const boca = c.puertos.find(p => p.id === 'boca');
  assert.ok(cerca(boca.pos[0], 0.14, 1e-9) && cerca(boca.pos[1], 0.4, 1e-9) && boca.pos[2] === 0);
  assert.ok(cerca(boca.dir[0], -1, 1e-9) && cerca(boca.dir[1], 0, 1e-9));
  assert.equal(c.id, 'r1');
  assert.equal(c.modulo, 'rampa_entrada');
  const muros = c.colisionadores.filter(k => k.forma === 'muro');
  assert.equal(muros.length, 2);
  assert.ok(muros.every(m => m.instancia === 'r1'));
  const tri = c.colisionadores.find(k => k.forma === 'triangulos');
  assert.equal(tri.tris.length, 9);
  assert.ok(cerca(tri.tris[0], 0.12, 1e-9) && cerca(tri.tris[1], 0.38, 1e-9));
});

test('colocar con espejo (foco 3)', () => {
  const f = buena();
  f.colisionadores[0].paso = [1, 0];
  f.puertos[0].cono_tiro = [-20, 10];
  const c = norma.colocar(f, info(), { pos: [0, 0], giro: 0, espejo: true }, 'r2');
  const muro = c.colisionadores.find(k => k.forma === 'muro' && k.paso);
  assert.ok(cerca(muro.paso[0], -1, 1e-9) && cerca(muro.paso[1], 0, 1e-9));
  const boca = c.puertos.find(p => p.id === 'boca');
  assert.ok(cerca(boca.cono[0], 80, 1e-9) && cerca(boca.cono[1], 110, 1e-9));
  assert.ok(geom.areaConSigno(c.huella) > 0);
  const sin = norma.colocar(f, info(), { pos: [0, 0], giro: 0, espejo: false }, 'r3');
  const b2 = sin.puertos.find(p => p.id === 'boca');
  assert.ok(cerca(b2.cono[0], 70, 1e-9) && cerca(b2.cono[1], 100, 1e-9));
});

test('colocar convierte flippers, activos y capturas', () => {
  const f = buena();
  f.clase = 'marco';
  f.colisionadores.push({ forma: 'cilindro', centro: [0, 0.05], radio: 0.02, alto: 0.03, material: 'goma' });
  f.colisionadores.push({ forma: 'sensor', caja: { centro: [0, 0, -0.01], medidas: [0.02, 0.02, 0.03] }, evento: 'captura',
    captura: { retener: 1.0, puerto: 'boca', velocidad: 1.6 } });
  f.activos = [
    { tipo: 'bumper', colisionador: 4, impulso: 1.0, nodo: 'anim_cap' },
    { tipo: 'scoop', colisionador: 5 },
    { tipo: 'flipper', id: 'izq', pivote: [-0.09, 0], L: 0.075, r0: 0.0145, r1: 0.0088, alto: 0.024, reposo: -28, arriba: 26.4, nodo: 'anim_flipper_izq' },
  ];
  assert.deepEqual(norma.validarFicha(f), []);
  const c = norma.colocar(f, null, { pos: [0, 0], giro: 0, espejo: true }, 'z');
  const cil = c.colisionadores.find(k => k.forma === 'cilindro');
  assert.deepEqual(cil.activo, { tipo: 'bumper', impulso: 1.0 });
  assert.equal(cil.nodo, 'anim_cap');
  const sen = c.colisionadores.find(k => k.forma === 'sensor' && k.captura);
  assert.equal(sen.captura.velocidad, 1.6);
  assert.ok(cerca(sen.captura.pos[1], -0.04, 1e-9));
  assert.equal(c.flippers.length, 1);
  assert.ok(cerca(c.flippers[0].pivote[0], 0.09, 1e-9));
  assert.ok(cerca(c.flippers[0].reposo, 208, 1e-9) && cerca(c.flippers[0].arriba, 153.6, 1e-9));
});

test('vel_tiro opcional y positivo', () => {
  let f = buena(); f.puertos[0].vel_tiro = 2.0;
  assert.deepEqual(norma.validarFicha(f), []);
  f = buena(); f.puertos[0].vel_tiro = 0;
  assert.ok(hay(norma.validarFicha(f), /vel_tiro/));
  f = buena(); f.puertos[0].vel_tiro = '2';
  assert.ok(hay(norma.validarFicha(f), /vel_tiro/));
  // colocar lo conserva
  f = buena(); f.puertos[0].vel_tiro = 2.0;
  const c = norma.colocar(f, info(), { pos: [0, 0.4], giro: 30, espejo: true }, 'r1');
  assert.equal(c.puertos[0].vel_tiro, 2.0);
});

// ---- Norma v2 ----
const flipperV2 = (extra) => Object.assign({ tipo: 'flipper', id: 'izq', pivote: [-0.09, 0], L: 0.075, r0: 0.0145, r1: 0.0088, alto: 0.024, reposo: -28, arriba: 26.4 }, extra);
const v2 = () => { const f = buena(); f.norma = 2; return f; };
// Macizo cuadrado de 0.04 con un anillo de muros alrededor (sin tapa).
const conMacizo = () => {
  const f = v2();
  f.macizos = [{ poligono: [[-0.02, 0.02], [0.02, 0.02], [0.02, 0.06], [-0.02, 0.06]], alto: 0.05 }];
  f.colisionadores.push({ forma: 'muro', linea: [[-0.02, 0.02], [0.02, 0.02], [0.02, 0.06], [-0.02, 0.06], [-0.02, 0.02]], grosor: 0.004, alto: 0.05, material: 'madera' });
  return f;
};

test('v2: las fichas v1 siguen valiendo', () => {
  const lib = biblioteca();
  const ids = Object.keys(lib);
  assert.deepEqual(ids.filter(id => lib[id].ficha.norma === 1).sort(), ['orbita_entrada', 'rampa_entrada']);
  assert.deepEqual(norma.VERSIONES, [1, 2]);
  assert.equal(norma.VERSION, 2);
  for (const id of ids) {
    assert.equal(lib[id].ficha.norma, ['rampa_entrada', 'orbita_entrada'].includes(id) ? 1 : 2); // solo las dos fichas originales siguen en norma 1
    assert.deepEqual(norma.validarFicha(lib[id].ficha, lib[id].info), [], id);
  }
});

test('v2: un flipper de norma 2 sin mando no vale', () => {
  const f = v2(); f.activos = [flipperV2()];
  assert.ok(hay(norma.validarFicha(f), /mando/));
  f.activos = [flipperV2({ mando: 'centro' })];
  assert.ok(hay(norma.validarFicha(f), /mando/));
  f.activos = [flipperV2({ mando: 'izq' })];
  assert.deepEqual(norma.validarFicha(f), []);
  const g = buena(); g.activos = [flipperV2()];
  assert.deepEqual(norma.validarFicha(g), []);
});

test('v2: un módulo en el aire necesita z_base y apoyos', () => {
  const f = v2(); f.nivel = 'aire';
  assert.ok(hay(norma.validarFicha(f), /z_base/));
  assert.ok(hay(norma.validarFicha(f), /apoyos/));
  f.z_base = 0.2; f.apoyos = [{ centro: [0, 0], radio: 0.01 }];
  assert.ok(hay(norma.validarFicha(f), /z_base/));
  f.z_base = 0.05; f.apoyos = [];
  assert.ok(hay(norma.validarFicha(f), /apoyos/));
  f.apoyos = [{ centro: [0, 0] }];
  assert.ok(hay(norma.validarFicha(f), /apoyos\[0\]/));
  f.apoyos = [{ centro: [0, 0], radio: 0.01 }];
  assert.deepEqual(norma.validarFicha(f), []);
  f.nivel = 'cielo';
  assert.ok(hay(norma.validarFicha(f), /nivel/));
});

test('v2: un macizo sin tapa no vale', () => {
  const f = conMacizo();
  const i = info(); i.colTris = {};
  assert.ok(hay(norma.validarFicha(f, i), /macizos\[0\].*tapa/));
  assert.ok(!hay(norma.validarFicha(f), /tapa/));
  const g = conMacizo(); g.macizos[0].alto = 0;
  assert.ok(hay(norma.validarFicha(g), /macizos\[0\]/));
});

test('v2: un macizo con tapa sí vale', () => {
  const f = conMacizo();
  f.colisionadores.push({ forma: 'caja', centro: [0, 0.04, 0.0475], medidas: [0.06, 0.06, 0.01], material: 'madera' });
  const i = info(); i.colTris = {};
  i.cajas.cuerpo = [[-0.03, -0.04, 0], [0.03, 0.09, 0.06]];
  assert.ok(!hay(norma.validarFicha(f, i), /tapa/));
  // tapa por superficie a la altura del macizo
  const g = conMacizo();
  g.colisionadores.push({ forma: 'superficie', nodo: 'col_tapa', material: 'madera' });
  const j = info();
  j.cajas.col_tapa = [[-0.03, 0, 0.05], [0.03, 0.08, 0.05]];
  j.colTris = { col_tapa: [-0.03, 0, 0.05, 0.03, 0, 0.05, 0.03, 0.08, 0.05, -0.03, 0, 0.05, 0.03, 0.08, 0.05, -0.03, 0.08, 0.05] };
  assert.ok(!hay(norma.validarFicha(g, j), /tapa/));
  // superficie a otra altura: no es tapa
  j.colTris.col_tapa = j.colTris.col_tapa.map((v, k) => (k % 3 === 2 ? 0.03 : v));
  assert.ok(hay(norma.validarFicha(g, j), /tapa/));
});

const conDesvio = () => {
  const f = v2();
  f.colisionadores.push(
    { forma: 'muro', linea: [[-0.02, 0.0], [0.0, 0.03]], grosor: 0.004, alto: 0.02, material: 'madera' },
    { forma: 'muro', linea: [[0.02, 0.0], [0.0, 0.03]], grosor: 0.004, alto: 0.02, material: 'madera' },
    { forma: 'sensor', caja: { centro: [-0.01, 0.01, 0.01], medidas: [0.01, 0.01, 0.02] }, evento: 'cambio' },
    { forma: 'sensor', caja: { centro: [0.015, 0.045, 0.01], medidas: [0.01, 0.01, 0.02] }, evento: 'giro' });
  f.eventos = ['cambio', 'giro'];
  const n = f.colisionadores.length;
  f.activos = [
    { tipo: 'desvio', id: 'p', a: [n - 4], b: [n - 3], cambia: [n - 2], inicial: 'a' },
    { tipo: 'spinner', colisionador: n - 1, nodo: 'cuerpo', perdida: 0.3 },
  ];
  return f;
};

test('v2: un desvío con índices que no son muros o sensores no vale', () => {
  assert.deepEqual(norma.validarFicha(conDesvio(), info()), []);
  const n = conDesvio().colisionadores.length;
  let f = conDesvio(); f.activos[0].a = [n - 2];
  assert.ok(hay(norma.validarFicha(f), /activos\[0\]\.a/));
  f = conDesvio(); f.activos[0].b = [99];
  assert.ok(hay(norma.validarFicha(f), /activos\[0\]\.b/));
  f = conDesvio(); f.activos[0].cambia = [n - 4];
  assert.ok(hay(norma.validarFicha(f), /activos\[0\]\.cambia/));
  f = conDesvio(); f.activos[0].inicial = 'c';
  assert.ok(hay(norma.validarFicha(f), /inicial/));
  f = conDesvio(); f.activos[0].id = '';
  assert.ok(hay(norma.validarFicha(f), /activos\[0\]\.id/));
  f = conDesvio(); f.activos[1].colisionador = n - 4;
  assert.ok(hay(norma.validarFicha(f), /activos\[1\]/));
  f = conDesvio(); f.activos[1].perdida = 1;
  assert.ok(hay(norma.validarFicha(f), /perdida/));
  f = conDesvio(); f.activos[1].nodo = 'nada';
  assert.ok(hay(norma.validarFicha(f, info()), /nada/));
});

test('v2: colocar refleja mando, apoyos, macizos y desvío', () => {
  const f = conDesvio();
  f.nivel = 'aire'; f.z_base = 0.05; f.apoyos = [{ centro: [0.03, 0.01], radio: 0.008 }];
  f.macizos = [{ poligono: [[-0.02, 0.02], [-0.02, 0.06], [0.02, 0.06], [0.02, 0.02]], alto: 0.04 }];
  f.puertos[0].final = true;
  f.activos.push(flipperV2({ mando: 'izq' }));
  const n0 = norma.colocar(f, null, { pos: [0.1, 0.4], giro: 0, espejo: false }, 'a1');
  assert.equal(n0.nivel, 'aire');
  assert.equal(n0.zBase, 0.05);
  assert.ok(cerca(n0.apoyos[0].c[0], 0.13, 1e-9) && cerca(n0.apoyos[0].r, 0.008, 1e-12));
  assert.equal(n0.macizos[0].z0, 0.05);
  assert.equal(n0.macizos[0].alto, 0.04);
  assert.ok(geom.areaConSigno(n0.macizos[0].poligono) > 0);
  assert.equal(n0.flippers[0].mando, 'izq');
  assert.deepEqual(n0.desvios, [{ id: 'a1:p', inicial: 'a' }]);
  assert.equal(n0.puertos[0].final, true);

  const m = norma.colocar(f, null, { pos: [0, 0], giro: 0, espejo: true }, 'a2');
  assert.equal(m.flippers[0].mando, 'der');
  assert.ok(cerca(m.apoyos[0].c[0], -0.03, 1e-9));
  assert.ok(geom.areaConSigno(m.macizos[0].poligono) > 0);
  assert.deepEqual(m.desvios, [{ id: 'a2:p', inicial: 'a' }]);
  const muros = m.colisionadores.filter(k => k.desvio && !k.desvio.cambia);
  assert.equal(muros.length, 2);
  assert.deepEqual(muros.map(k => k.desvio.lado).sort(), ['a', 'b']);
  assert.ok(muros.every(k => k.desvio.id === 'a2:p' && k.forma === 'muro'));
  const sensores = m.colisionadores.filter(k => k.desvio && k.desvio.cambia);
  assert.equal(sensores.length, 1);
  assert.deepEqual(sensores[0].desvio, { id: 'a2:p', cambia: true });
  const sp = m.colisionadores.find(k => k.activo && k.activo.tipo === 'spinner');
  assert.equal(sp.forma, 'sensor');
  assert.equal(sp.activo.perdida, 0.3);

  const suelo = norma.colocar(buena(), info(), { pos: [0, 0], giro: 0, espejo: false }, 's');
  assert.equal(suelo.nivel, 'suelo');
  assert.equal(suelo.zBase, 0);
  assert.deepEqual(suelo.desvios, []);
});

test('v2: un flipper v1 reflejado recibe el mando de su lado', () => {
  const f = buena(); f.activos = [flipperV2()];
  assert.equal(norma.colocar(f, null, { pos: [0, 0], giro: 0, espejo: false }, 'v').flippers[0].mando, 'izq');
  assert.equal(norma.colocar(f, null, { pos: [0, 0], giro: 0, espejo: true }, 'v').flippers[0].mando, 'der');
});

test('v2: un desvío con muros repetidos o ids duplicados no vale', () => {
  const n = conDesvio().colisionadores.length;
  let f = conDesvio(); f.activos[0].b = [n - 4];
  assert.ok(hay(norma.validarFicha(f), /activos\[0\].*(repet|más de un)/));
  f = conDesvio(); f.activos[0].a = [n - 4, n - 4];
  assert.ok(hay(norma.validarFicha(f), /activos\[0\].*repet/));
  f = conDesvio(); f.activos.push(Object.assign({}, f.activos[0], { a: [n - 3], b: [n - 4] }));
  assert.ok(hay(norma.validarFicha(f), /activos\[2\].*(repet|más de un)/));
  f = conDesvio(); f.activos.push(Object.assign({}, f.activos[0], { a: [0], b: [1], cambia: [n - 1] }));
  assert.ok(hay(norma.validarFicha(f), /id.*duplicado/));
});
