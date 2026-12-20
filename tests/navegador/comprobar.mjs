// Comprobación en un Chrome sin ventana, por CDP (Node 22: WebSocket global).
//   node tests/navegador/comprobar.mjs <url> <guion>      guion: jugar | modulos | partida | compartido
// Reserva puerto:9333 con ccres, lanza Chrome, abre la URL, ejecuta el guion, exige 0 errores de
// consola, guarda una captura y cierra Chrome por su PID. Sale con 0 si todo pasa.
import { spawn, spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const [url, guion] = process.argv.slice(2);
const PUERTO = Number(process.env.PUERTO_CDP) || 9333, RECURSO = 'puerto:' + PUERTO;
const SCRATCH = process.env.SCRATCH || '/tmp/claude-1000/s/441116746816/scratchpad';
const GUIONES = { jugar, modulos, partida, compartido };
if (!url || !GUIONES[guion]) { console.error('uso: node tests/navegador/comprobar.mjs <url> jugar|modulos|partida|compartido'); process.exit(2); }

const espera = ms => new Promise(r => setTimeout(r, ms));
const ccres = (...a) => spawnSync('ccres', a, { encoding: 'utf8' });

// ---------------------------------------------------------------- mesa con laterales (solo en jugar)
// Se busca en Node, antes de abrir Chrome, con el mismo generador que usa la página (misma mesa para el mismo
// { fx, fy, semilla }): de 1.50×1.25 con semillas 1..60, la primera con los dos flippers laterales y un blanco
// compartido (dos tiros a la misma instancia); si no sale, la primera con los dos; si no, la primera con uno solo (medido
// en la tarea 4: la pareja sale pronto, con la v3 de hoy en la semilla 6, y cada mesa tarda ≈1 s).
// El código de la mesa no se cita: cambia con los parámetros del generador.
async function buscarMesaConLaterales() {
  const requerir = createRequire(import.meta.url);
  const { cargar, biblioteca } = requerir('../util.js');
  const PB = cargar('rng', 'geom', 'norma', 'fisica', 'macizos', 'marco', 'tramos', 'ensamblar', 'gen_trazados', 'gen_cadenas', 'gen_prueba', 'generador');
  const B = biblioteca();
  let pareja = null, uno = null;
  for (let semilla = 1; semilla <= 60; semilla++) {
    const m = await PB.generador.generar({ fx: 1.5, fy: 1.25, semilla, biblioteca: B });
    const n = m.instancias.filter(i => i.modulo === 'flipper_lateral').length;
    const compartido = m.tiros.some((t, k) => m.tiros.findIndex(u => u.instancia === t.instancia) < k);
    const dato = { fx: 1.5, fy: 1.25, semilla, codigo: m.codigo, n, compartido };
    if (n === 2 && compartido) return dato;
    if (n === 2 && !pareja) pareja = dato;
    if (n === 1 && !uno) uno = dato;
  }
  if (!pareja && !uno) throw new Error('ninguna mesa 1,5 × 1,25 con semilla 1..60 tiene un flipper lateral');
  return pareja || uno;
}
const LATERALES = guion === 'jugar' || guion === 'compartido' ? await buscarMesaConLaterales() : null;
if (LATERALES) console.log(`mesa con laterales: ${LATERALES.codigo} (${LATERALES.n}${LATERALES.compartido ? ', con un blanco compartido' : ''})`);

// ---------------------------------------------------------------- CDP mínimo
function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pendientes = new Map(), oyentes = [];
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id && pendientes.has(d.id)) {
      const { ok, ko } = pendientes.get(d.id); pendientes.delete(d.id);
      d.error ? ko(new Error(d.error.message)) : ok(d.result);
    } else for (const fn of oyentes) fn(d);
  };
  const abierto = new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
  return {
    abierto,
    enviar: (method, params = {}) => new Promise((ok, ko) => { const k = ++id; pendientes.set(k, { ok, ko }); ws.send(JSON.stringify({ id: k, method, params })); }),
    al: fn => oyentes.push(fn),
    cerrar: () => ws.close(),
  };
}

async function evaluar(c, expresion, ms = 60000) {
  const r = await Promise.race([
    c.enviar('Runtime.evaluate', { expression: expresion, awaitPromise: true, returnByValue: true }),
    espera(ms).then(() => { throw new Error('tiempo agotado evaluando: ' + expresion.slice(0, 80)); }),
  ]);
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
  return r.result.value;
}
async function esperarA(c, expresion, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await evaluar(c, `(() => { try { return !!(${expresion}); } catch (e) { return false; } })()`)) return;
    await espera(200);
  }
  throw new Error(`no se cumple en ${ms / 1000} s: ${expresion}`);
}

// ---------------------------------------------------------------- guiones
// §13: un tiro guiado entra por una rampa y vuelve a un inlane. Se busca, desde la semilla 7 del plan,
// la primera mesa ×1,25 con un tiro a rampa_entrada cuyo tramo vuelve a la zona baja; se juega en la
// página y tiene que entrar por la boca, llegar al final del tramo y pasar luego por la zona de los flippers.
// Travesías §10: después, desde la semilla 7, la primera mesa ×1,5 con un desvío; su tiro tiene que seguir
// las dos ramas (cadenas todas ok). En esa mesa se miran las animaciones (la paleta sigue al desvío y tapa su
// muro, el spinner da vueltas enteras, el ojo mira a la bola), los mensajes nuevos, los apoyos del desvío, la
// capa de macizos y, si la mesa lo tiene, el mando del flipper superior. La captura es de esta mesa.
async function jugar(c) {
  await esperarA(c, "window.PB && PB.pagina && PB.pagina.estado === 'lista'", 20000);
  const r = await evaluar(c, `(async () => {
    for (let s = 7; s < 40; s++) {
      const mesa = await PB.pagina.generar({ fx: 1.25, fy: 1.25, semilla: s });
      const k = mesa.tiros.findIndex(t => mesa.instancias.find(i => i.id === t.instancia).modulo === 'rampa_entrada'
        && mesa.tramos.some(x => x.desde.instancia === t.instancia && x.desde.puerto !== t.puerto && x.hasta.instancia === 'zb'));
      if (k < 0) continue;
      PB.pagina.jugar();
      const t = mesa.tiros[k];
      const tramo = mesa.tramos.find(x => x.desde.instancia === t.instancia && x.desde.puerto !== t.puerto);
      const ev = await PB.pagina.depurarTiro(k);
      return { codigo: mesa.codigo, k, tiro: t, tramo: tramo.id, ev: ev.map(e => ({ tipo: e.tipo, instancia: e.instancia, nodo: e.nodo })) };
    }
    return { error: 'ninguna mesa 1,25 × 1,25 con semilla 7..39 tiene un tiro de rampa que vuelva a la zona baja' };
  })()`, 180000);
  if (r.error) throw new Error(r.error);
  const iEntra = r.ev.findIndex(e => (e.tipo === 'paso' || e.tipo === 'captura') && e.instancia === r.tiro.instancia);
  const iFin = r.ev.findIndex((e, i) => i > iEntra && e.tipo === 'paso' && e.instancia === r.tramo && e.nodo === 'fin');
  const iZona = r.ev.findIndex((e, i) => i > iFin && e.tipo === 'paso' && e.instancia === 'zb' && /^zona_(izq|der)$/.test(e.nodo));
  const iCae = r.ev.findIndex((e, i) => i > iFin && (e.tipo === 'caida' || e.tipo === 'perdida'));
  console.log(`mesa ${r.codigo}, tiro ${r.k} a ${r.tiro.instancia}: entra ${iEntra >= 0 ? 'sí' : 'no'}, fin de ${r.tramo} ${iFin >= 0 ? 'sí' : 'no'}, vuelve a los flippers ${iZona >= 0 && (iCae < 0 || iZona < iCae) ? 'sí' : 'no'}`);
  if (iEntra < 0 || iFin < 0 || iZona < 0 || (iCae >= 0 && iCae < iZona)) throw new Error('el tiro no se reproduce en la página: ' + JSON.stringify(r.ev.slice(0, 30)));

  await desvio(c);

  await laterales(c);

  // al perder el foco con una tecla pulsada, los mandos se sueltan
  const suelta = await evaluar(c, `(() => {
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ' }));
    dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    const antes = PB.pagina.juego.ensamblado.flippers.izq.on;
    dispatchEvent(new Event('blur'));
    return { antes, despues: PB.pagina.juego.ensamblado.flippers.izq.on, lanzador: document.getElementById('launch').classList.contains('armed') };
  })()`);
  console.log(`foco perdido: flipper pulsado ${suelta.antes} → ${suelta.despues}, lanzador armado ${suelta.lanzador}`);
  if (!suelta.antes || suelta.despues || suelta.lanzador) throw new Error('al perder el foco los mandos siguen pulsados');
  // la cámara llega a la vista de jugador; si no llega, se vuelca un diagnóstico (fotogramas y visibilidad)
  await evaluar(c, `(() => { const d = window.__diag = { t0: performance.now(), fotogramas: 0, maxDt: 0, ultimo: performance.now() };
    const f = t => { d.fotogramas++; d.maxDt = Math.max(d.maxDt, t - d.ultimo); d.ultimo = t; requestAnimationFrame(f); }; requestAnimationFrame(f); })()`);
  try { await esperarA(c, '!PB.pagina.animandoCamara', 15000); } catch (e) {
    const d = await evaluar(c, `({ ...window.__diag, ms: Math.round(performance.now() - window.__diag.t0), visibilidad: document.visibilityState, animando: PB.pagina.animandoCamara })`);
    throw new Error(e.message + ' | diagnóstico: ' + JSON.stringify(d));
  }
  await espera(500);
  return SCRATCH + '/jugar.png';
}

// Mensajes que tienen que salir en la página por los eventos ev de un tiro (modulos: instancia → módulo).
function mensajesEsperados(ev, modulos) {
  const m = new Set();
  for (const e of ev) {
    const mod = modulos[e.instancia], rodillo = /^rodillo_(\d+)$/.exec(e.nodo || '');
    if (e.tipo === 'giro') m.add(`¡Spinner! ×${e.vueltas}`);
    else if (e.tipo === 'cambio') m.add('Desvío');
    else if (e.tipo === 'paso' && mod === 'calles_superiores' && rodillo) m.add('Calle ' + (+rodillo[1] + 1));
    else if (e.tipo === 'expulsion' && mod === 'boca_monstruo') m.add('¡El monstruo te escupe!');
    else if (e.tipo === 'captura' && mod === 'portal') m.add('Portal');
  }
  return [...m];
}
function exigirMensajes(nombre, r, modulos) {
  const faltan = mensajesEsperados(r.ev, modulos).filter(t => !r.msgs.includes(t));
  if (faltan.length) throw new Error(`${nombre}: no salen los mensajes ${JSON.stringify(faltan)} (salieron ${JSON.stringify([...new Set(r.msgs)])})`);
  return mensajesEsperados(r.ev, modulos);
}

async function desvio(c) {
  // jugarTiro(k): depurarTiro(k) apuntando los mensajes que pasan por #msg; `ok` y `cadenas` se leen aquí,
  // porque se pierden al devolver el array por CDP. Después se quita la bola para que nada más se mueva.
  await evaluar(c, `(() => {
    window.__espera = ms => new Promise(r => setTimeout(r, ms));
    window.__jugarTiro = async k => {
      const msgs = [], apunta = rs => { for (const x of rs) for (const n of x.addedNodes) msgs.push(n.textContent); };
      const obs = new MutationObserver(apunta);
      obs.observe(document.getElementById('msg'), { childList: true });
      let r;
      try { r = await PB.pagina.depurarTiro(k); } finally { apunta(obs.takeRecords()); obs.disconnect(); }
      PB.pagina.juego.mundo.quitarBola();
      return { ok: r.ok, cadenas: r.cadenas, msgs, ev: r.map(e => ({ tipo: e.tipo, instancia: e.instancia, nodo: e.nodo, vueltas: e.vueltas, posicion: e.posicion })) };
    };
  })()`);
  const r = await evaluar(c, `(async () => {
    if (!PB.generador.CABE.desvio_rampa(1.5, 1.5)) return { error: 'el desvío no cabe en una mesa ×1,5 (PB.generador.CABE)' };
    for (let s = 7; s < 60; s++) {
      const mesa = await PB.pagina.generar({ fx: 1.5, fy: 1.5, semilla: s });
      const d = mesa.instancias.find(i => i.modulo === 'desvio_rampa');
      if (!d) continue;
      const cads = mesa.cadenas.filter(x => x.pasos.includes(d.id));
      if (!cads.length) return { error: mesa.codigo + ': el desvío ' + d.id + ' no está en ninguna cadena' };
      PB.pagina.jugar();
      const k = cads[0].tiro;
      return { codigo: mesa.codigo, desvio: d.id, espejo: !!d.espejo, k, ramas: cads.filter(x => x.tiro === k).map(x => x.rama),
        modulos: Object.fromEntries(mesa.instancias.map(i => [i.id, i.modulo])), ...(await window.__jugarTiro(k)) };
    }
    return { error: 'ninguna mesa 1,5 × 1,5 con semilla 7..59 tiene un desvío' };
  })()`, 180000);
  if (r.error) throw new Error(r.error);
  const cambios = r.ev.filter(e => e.tipo === 'cambio' && e.instancia === r.desvio);
  console.log(`mesa ${r.codigo}, desvío ${r.desvio}${r.espejo ? ' (reflejado)' : ''}, tiro ${r.k}: ramas ${r.cadenas.map(x => `${x.rama} ${x.ok ? 'ok' : 'falla'}`).join(', ')}; la paleta cambia a ${cambios.map(e => e.posicion).join(', ') || '—'}`);
  const ramas = new Set(r.cadenas.map(x => x.rama));
  if (!r.ok || r.cadenas.length < 2 || !ramas.has('a') || !ramas.has('b') || !r.cadenas.every(x => x.ok)) throw new Error('el tiro del desvío no sigue las dos ramas: ' + JSON.stringify({ ok: r.ok, cadenas: r.cadenas, ramasDeLaMesa: r.ramas }));
  if (cambios.length < 2) throw new Error('la paleta no cambia en cada rama: ' + JSON.stringify(cambios));
  console.log(`mensajes del tiro del desvío: ${exigirMensajes('tiro del desvío', r, r.modulos).join(', ')}`);

  // la paleta va a la posición del desvío y tapa el muro de esa posición (centro de la paleta sobre el
  // centro del muro), también reflejada
  const pal = await evaluar(c, `(async () => {
    const esc = PB.pagina.escena, j = PB.pagina.juego, col = j.ensamblado.colocados['${r.desvio}'], id = col.desvios[0].id;
    const p = esc && esc.paletas && esc.paletas[id];
    if (!p) return { error: 'la escena no tiene la paleta ' + id };
    let malla = null;
    p.objeto.traverse(k => { if (!malla && k.isMesh) malla = k; });
    const res = { a: p.a, b: p.b };
    for (const pos of ['b', 'a']) {
      j.mundo.desvios[id].posicion = pos;
      for (let t = 0; t < 50 && Math.abs(p.objeto.rotation.y - p[pos]) > 1e-9; t++) await __espera(100);
      malla.updateWorldMatrix(true, false);
      malla.geometry.computeBoundingBox();
      const v = malla.localToWorld(malla.geometry.boundingBox.getCenter(malla.position.clone()));
      const muro = col.colisionadores.find(k => k.forma === 'muro' && k.desvio && k.desvio.lado === pos);
      res[pos + 'Giro'] = p.objeto.rotation.y;
      res[pos + 'Dist'] = Math.hypot(v.x - (muro.a[0] + muro.b[0]) / 2, -v.z - (muro.a[1] + muro.b[1]) / 2);
    }
    return res;
  })()`, 30000);
  if (pal.error) throw new Error(pal.error);
  console.log(`paleta: giro a ${pal.aGiro.toFixed(3)} / b ${pal.bGiro.toFixed(3)} rad; del centro de la paleta al de su muro: a ${(pal.aDist * 1000).toFixed(2)} mm, b ${(pal.bDist * 1000).toFixed(2)} mm`);
  if (Math.abs(pal.aGiro - pal.a) > 1e-6 || Math.abs(pal.bGiro - pal.b) > 1e-6 || Math.abs(pal.a - pal.b) < 0.3) throw new Error('la paleta no gira a sus dos ángulos: ' + JSON.stringify(pal));
  if (pal.aDist > 0.002 || pal.bDist > 0.002) throw new Error('la paleta dibujada no está sobre su muro: ' + JSON.stringify(pal));

  // apoyos del desvío y capa de macizos
  const otros = await evaluar(c, `(async () => {
    const esc = PB.pagina.escena, ins = esc.instancias['${r.desvio}'], ap = ins.getObjectByName('apoyos');
    let mallas = 0;
    if (ap) ap.traverse(k => { if (k.isMesh && k.visible) mallas++; });
    const boton = document.getElementById('tCols');
    boton.click();
    const capas = {};
    if (PB.pagina.depuracion) PB.pagina.depuracion.traverse(k => { if (k.userData.capa) capas[k.userData.capa] = (capas[k.userData.capa] || 0) + 1; });
    boton.click();
    const macizos = Object.values(PB.pagina.juego.ensamblado.colocados).reduce((n, k) => n + (k.macizos || []).length, 0);
    return { apoyos: !!ap && ap.visible, mallas, macizos, capa: capas.macizos || 0 };
  })()`);
  console.log(`apoyos del desvío: ${otros.apoyos ? 'sí' : 'no'} (${otros.mallas} mallas); capa de macizos: ${otros.capa} de ${otros.macizos}`);
  if (!otros.apoyos || !otros.mallas) throw new Error('el desvío se dibuja sin apoyos');
  if (!otros.macizos || otros.capa !== otros.macizos) throw new Error(`la capa de macizos tiene ${otros.capa} de ${otros.macizos}`);

  // spinner: si la mesa tiene un tiro que empieza en un spinner, se juega; tiene que dar vueltas enteras
  const sp = await evaluar(c, `(async () => {
    const mesa = PB.pagina.mesa, esc = PB.pagina.escena, mod = id => (mesa.instancias.find(i => i.id === id) || {}).modulo;
    const cad = mesa.cadenas.find(x => mod(x.pasos[0]) === 'spinner');
    if (!cad) return { no: true };
    const clave = Object.keys(esc.spinners || {}).find(k => k.startsWith(cad.pasos[0] + ':'));
    if (!clave) return { error: 'la escena no tiene el spinner ' + cad.pasos[0] };
    const o = esc.spinners[clave], antes = o.rotation.x;
    const r = await window.__jugarTiro(cad.tiro);
    // sin ventana los fotogramas son lentos: se espera a que la chapa se mueva y luego a que se pare
    let ultimo = o.rotation.x, quieta = 0;
    for (let t = 0; t < 60 && quieta < 3; t++) { await __espera(300); quieta = o.rotation.x !== antes && o.rotation.x === ultimo ? quieta + 1 : 0; ultimo = o.rotation.x; }
    return { k: cad.tiro, instancia: cad.pasos[0], vueltas: (o.rotation.x - antes) / (2 * Math.PI), ...r };
  })()`, 60000);
  if (sp.error) throw new Error(sp.error);
  if (sp.no) console.log('spinner: la mesa no tiene un tiro al spinner, no se mira su animación');
  else {
    const giros = sp.ev.filter(e => e.tipo === 'giro');
    console.log(`spinner ${sp.instancia}, tiro ${sp.k}: ${sp.ok ? 'ok' : 'falla'}, giro ${giros.map(e => '×' + e.vueltas).join(' ') || '—'}; la chapa da ${sp.vueltas.toFixed(3)} vueltas; mensajes: ${exigirMensajes('tiro al spinner', sp, r.modulos).join(', ')}`);
    if (!sp.ok || !giros.length) throw new Error('el tiro al spinner no se reproduce: ' + JSON.stringify(sp.ev.slice(0, 30)));
    if (Math.abs(sp.vueltas) < 1 - 1e-6 || Math.abs(sp.vueltas - Math.round(sp.vueltas)) > 1e-6) throw new Error(`la chapa del spinner da ${sp.vueltas} vueltas (tienen que ser enteras, al menos una)`);
  }

  // ojo: sin física (vista previa), la bola se pone a 9 cm del ojo en tres direcciones; el iris (arriba del
  // ojo) se inclina hacia ella: mismo rumbo y entre 10° y 60° sobre el horizonte
  const ojo = await evaluar(c, `(async () => {
    const esc = PB.pagina.escena, j = PB.pagina.juego;
    const enMesa = PB.pagina.mesa.instancias.filter(i => i.modulo === 'ojo_foso').length;
    if (!esc.ojos || esc.ojos.length !== enMesa) return { error: \`la escena anima \${esc.ojos ? esc.ojos.length : 0} ojos y la mesa tiene \${enMesa}\` };
    if (!enMesa) return { no: true };
    PB.pagina.volver();
    const errores = [], alturas = [];
    for (const o of esc.ojos) for (const ang of [0, 120, 240]) {
      o.updateWorldMatrix(true, false);
      const c = o.getWorldPosition(o.position.clone()), a = ang * Math.PI / 180;
      j.mundo.ponerBola([c.x + 0.09 * Math.cos(a), -c.z + 0.09 * Math.sin(a), 0.0135], [0, 0, 0]);
      // se espera a que el ojo se pare (gira suavizado y sin ventana los fotogramas son lentos)
      let antes = null, quieto = 0;
      for (let t = 0; t < 60 && quieto < 2; t++) { await __espera(300); quieto = antes && o.quaternion.angleTo(antes) < 1e-5 ? quieto + 1 : 0; antes = o.quaternion.clone(); }
      o.updateWorldMatrix(true, false);
      const m = o.localToWorld(o.position.clone().set(0, 1, 0)).sub(o.getWorldPosition(o.position.clone()));
      const d = Math.atan2(-m.z, m.x) - a;
      errores.push(Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180 / Math.PI);
      alturas.push(Math.atan2(m.y, Math.hypot(m.x, m.z)) * 180 / Math.PI);
    }
    j.mundo.quitarBola();
    PB.pagina.jugar();
    return { errores, alturas, n: esc.ojos.length };
  })()`, 60000);
  if (ojo.error) throw new Error(ojo.error);
  if (ojo.no) console.log('ojo: la mesa no tiene ojo, no se mira');
  else {
    console.log(`ojo (${ojo.n}): mira a la bola con un error de rumbo máximo de ${Math.max(...ojo.errores).toFixed(2)}°, a ${ojo.alturas.map(h => h.toFixed(1) + '°').join(', ')} sobre el horizonte`);
    if (ojo.errores.some(e => !(e < 1)) || ojo.alturas.some(h => !(h > 10 && h < 60))) throw new Error('el ojo no mira a la bola: ' + JSON.stringify(ojo));
  }

  // flipper superior: el mando de su lado lo mueve (tecla), y la escena lo gira
  const sup = await evaluar(c, `(async () => {
    const j = PB.pagina.juego, esc = PB.pagina.escena, TECLA = { izq: 'KeyZ', der: 'KeyM' };
    const fs = Object.values(j.ensamblado.flippers).filter(f => f.instancia !== 'zb');
    const res = [];
    for (const f of fs) {
      dispatchEvent(new KeyboardEvent('keydown', { code: TECLA[f.mando] }));
      const on = f.on, piv = esc.flippers[f.clave];
      for (let t = 0; t < 30 && !(Math.abs(piv.rotation.y) > 0.1); t++) await __espera(100);
      const giro = piv.rotation.y;
      dispatchEvent(new KeyboardEvent('keyup', { code: TECLA[f.mando] }));
      res.push({ clave: f.clave, mando: f.mando, on, giro, suelto: !f.on });
    }
    return res;
  })()`, 30000);
  if (!sup.length) console.log('flipper superior: la mesa no tiene, no se comprueba su mando');
  for (const f of sup) {
    console.log(`flipper ${f.clave} (mando ${f.mando}): pulsado ${f.on}, la escena lo gira ${f.giro.toFixed(2)} rad, suelto ${f.suelto}`);
    if (!f.on || !(Math.abs(f.giro) > 0.1) || !f.suelto) throw new Error('el flipper superior no responde a su mando: ' + JSON.stringify(f));
  }
}

// Flippers laterales: en la mesa que eligió el guion, la tecla de su lado sube el flipper de abajo y el lateral de
// ese lado; la escena gira el nodo anim_flipper_lat de cada lateral y al soltar vuelve.
async function laterales(c) {
  const L = LATERALES;
  const r = await evaluar(c, `(async () => {
    const mesa = await PB.pagina.generar({ fx: ${L.fx}, fy: ${L.fy}, semilla: ${L.semilla} });
    if (mesa.codigo !== '${L.codigo}') return { error: 'la página generó ' + mesa.codigo + ' y el guion buscó ${L.codigo}' };
    PB.pagina.jugar();
    const j = PB.pagina.juego, esc = PB.pagina.escena, TECLA = { izq: 'KeyZ', der: 'KeyM' };
    const lat = Object.values(j.ensamblado.flippers).filter(f => /^flipper_lateral_\\d+:lat$/.test(f.clave));
    const res = [];
    for (const f of lat) {
      const piv = esc.flippers[f.clave], abajo = j.ensamblado.flippers[f.mando];
      const nodo = !!piv && piv.children.some(k => k.name.startsWith('anim_flipper_lat'));
      const reposo = piv ? piv.rotation.y : null;
      dispatchEvent(new KeyboardEvent('keydown', { code: TECLA[f.mando] }));
      const on = f.on, abajoOn = abajo.on;
      for (let t = 0; t < 30 && !(piv && Math.abs(piv.rotation.y - reposo) > 0.1); t++) await __espera(100);
      const giro = piv ? piv.rotation.y - reposo : 0;
      dispatchEvent(new KeyboardEvent('keyup', { code: TECLA[f.mando] }));
      res.push({ clave: f.clave, mando: f.mando, nodo, on, abajoOn, giro, suelto: !f.on && !abajo.on });
    }
    return { codigo: mesa.codigo, res };
  })()`, 60000);
  if (r.error) throw new Error(r.error);
  if (!r.res.length) throw new Error(`la mesa ${r.codigo} no monta ningún flipper lateral`);
  for (const f of r.res) {
    console.log(`flipper lateral ${f.clave} (mando ${f.mando}, mesa ${r.codigo}): nodo anim_flipper_lat ${f.nodo ? 'sí' : 'no'}, pulsado ${f.on} (el de abajo ${f.abajoOn}), la escena lo gira ${f.giro.toFixed(2)} rad, suelto ${f.suelto}`);
    if (!f.nodo || !f.on || !f.abajoOn || !(Math.abs(f.giro) > 0.1) || !f.suelto) throw new Error('el flipper lateral no responde a su mando: ' + JSON.stringify(f));
  }
}

async function modulos(c) {
  await esperarA(c, "window.PB && PB.catalogo && PB.catalogo.estado === 'lista'", 20000);
  const res = await evaluar(c, 'PB.catalogo.resumen()');
  for (const m of res) console.log(`${m.id.padEnd(16)} ${m.clase.padEnd(10)} errores ${m.errores}`);
  const esperados = readdirSync('modules').filter(d => existsSync(`modules/${d}/module.json`)).length;
  if (esperados !== 34) throw new Error(`se esperaban 34 módulos en modules/, hay ${esperados}`);
  if (res.length !== 34) throw new Error(`se esperaban 34 módulos, hay ${res.length}`);
  const malos = res.filter(m => m.errores !== 0);
  if (malos.length) throw new Error('módulos con errores: ' + malos.map(m => m.id).join(', '));
  // capas nuevas: Macizos y Apoyos dibujan algo en los módulos cuya ficha los tiene (y nada en los demás)
  const capas = await evaluar(c, `(async () => {
    const r = [];
    for (const id of PB.catalogo.ids) r.push(Object.assign({ id }, await PB.catalogo.capas(id)));
    return r;
  })()`, 60000);
  for (const m of capas) {
    console.log(`${m.id.padEnd(16)} nivel ${String(m.nivel).padEnd(5)} macizos ${m.macizos}/${m.fichaMacizos} apoyos ${m.apoyos}/${m.fichaApoyos} · ficha: ${m.campos.join(', ') || '—'}`);
    if (m.macizos !== m.fichaMacizos) throw new Error(`${m.id}: la capa Macizos dibuja ${m.macizos} y la ficha tiene ${m.fichaMacizos}`);
    if (m.apoyos !== m.fichaApoyos) throw new Error(`${m.id}: la capa Apoyos dibuja ${m.apoyos} y la ficha tiene ${m.fichaApoyos}`);
    for (const k of m.exigidos) if (!m.campos.includes(k)) throw new Error(`${m.id}: la ficha de pantalla no muestra «${k}»`);
  }
  if (!capas.some(m => m.fichaMacizos) || !capas.some(m => m.fichaApoyos)) throw new Error('ningún módulo con macizos o con apoyos: la comprobación no prueba nada');
  await evaluar(c, `PB.catalogo.elegir('desvio_rampa')`, 20000);
  await espera(1000);
  return SCRATCH + '/modulos.png';
}

// Partida (tarea 9): menú con récord y retos, marcador, reto completado, fin de partida, «Otra partida»,
// vuelta al menú con la ★ y «Luces suaves». Los eventos sintéticos van directos a las reglas con un reloj
// propio (los plazos de las reglas corren con el t de los eventos); el reto «combo» se juega con depurarTiro
// (bola de verdad, un juego nuevo por intento) y solo si no lo completa se recurre a eventos sintéticos.
const CAPTURAS = new URL('../../.superpowers/sdd/2026-12-14-objetivos-luces', import.meta.url).pathname;
async function foto(c, nombre) {
  const png = await c.enviar('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${CAPTURAS}/${nombre}`, Buffer.from(png.data, 'base64'));
  console.log('captura: ' + `${CAPTURAS}/${nombre}`);
}
async function partida(c) {
  const afirma = (ok, txt) => { if (!ok) throw new Error(txt); };
  await esperarA(c, "window.PB && PB.pagina && PB.pagina.estado === 'lista'", 20000);
  await evaluar(c, 'localStorage.clear()');
  // la primera mesa 1,25 × 1,25 cuyo plan empieza por «El ojo» (golpes) y sigue con un combo (tiros): qué mesa da cada
  // semilla cambia con el generador y con la física (con la goma de 2026-12-21, la semilla 1 empieza por «Cadena»)
  const codigo = await evaluar(c, `(async () => {
    for (let s = 1; s <= 40; s++) {
      const m = await PB.pagina.generar({ fx: 1.25, fy: 1.25, semilla: s }), r = PB.pagina.plan.retos;
      if (r.length >= 2 && r[0].id === 'ojo' && /^combo-/.test(r[1].id)) return m.codigo;
    }
    return null;
  })()`, 900000);
  afirma(codigo, 'ninguna mesa 1,25 × 1,25 con semilla 1..40 empieza por «El ojo» y un combo');
  console.log('mesa:', codigo);

  // menú
  const menu = await evaluar(c, `({ record: document.getElementById('recordMesa').textContent, hidden: [document.getElementById('recordMesa').hidden, document.getElementById('listaRetos').hidden],
    lista: [...document.querySelectorAll('#listaRetos li')].map(li => li.textContent), n: PB.pagina.plan.retos.length })`);
  console.log('menú:', menu.record, '|', menu.lista.join(' / '));
  afirma(!menu.hidden[0] && !menu.hidden[1], '#recordMesa y #listaRetos tienen que verse');
  afirma(menu.record === `Récord: 0 · ★ 0/${menu.n + 1}`, 'texto del récord: ' + menu.record);
  afirma(menu.lista.length === menu.n + 1 && menu.lista.every(t => t.startsWith('☆ ')) && menu.lista.at(-1) === '☆ Las puertas del infierno', 'lista de retos: ' + menu.lista);
  await foto(c, 'partida-1-menu.png');

  // jugar y lanzar (la bola de verdad)
  await evaluar(c, `PB.pagina.jugar()`);
  const suaves0 = await evaluar(c, `document.getElementById('tSuaves').getAttribute('aria-pressed')`);
  await evaluar(c, `PB.pagina.juego.pulsar('lanzar', true)`);
  await esperarA(c, 'PB.pagina.juego.tension > 0.9', 90000);
  await evaluar(c, `PB.pagina.juego.pulsar('lanzar', false)`);
  await esperarA(c, "PB.pagina.juego.estado === 'juego'", 20000);
  const ini = await evaluar(c, `({ bola: document.getElementById('bolaHud').textContent, partida: !document.getElementById('partida').hidden })`);
  afirma(ini.partida && ini.bola === 'Bola 1/3', 'marcador al empezar: ' + JSON.stringify(ini));

  // ayudantes en la página: reloj propio, entrada de tiro sintética, altar
  await evaluar(c, `window.__sim = {
    reloj: PB.pagina.juego.mundo.t + 10,
    enviar(evs, paso = 0.5) { for (const e of evs) { this.reloj += paso; PB.pagina.reglas.eventos([Object.assign({ t: this.reloj }, e)]); } },
    entrada(k) { const t = PB.pagina.plan.tiros[k]; return t.captura ? { tipo: 'captura', instancia: t.instancia } : { tipo: 'paso', instancia: t.instancia, nodo: 'entrada', v: t.dir.slice() }; },
    altar() {
      const a = PB.pagina.plan.altar, t = PB.pagina.plan.tiros[a.tiro];
      this.enviar([a.captura ? { tipo: 'captura', instancia: a.instancia } : this.entrada(a.tiro)]);
      if (a.captura) this.enviar([{ tipo: 'expulsion', instancia: a.instancia }]);
    },
    paso(p, n) {
      if (p.clase === 'golpe') this.enviar([{ tipo: 'golpe', instancia: p.instancia, nodo: p.nodo || '' }]);
      else if (p.clase === 'tiro') this.enviar([this.entrada(p.tiro)], 1.2);
      else if (p.clase === 'vueltas') this.enviar([{ tipo: 'giro', instancia: p.instancia, vueltas: p.cuantas }]);
      else throw new Error('paso sintético sin resolver: ' + p.clase);
    },
  }`);

  // primer reto, con eventos sintéticos (golpes al ojo): el altar lo arranca
  await evaluar(c, `__sim.altar()`);
  const r1 = await evaluar(c, `(() => { const r = PB.pagina.reglas.estado.reto; return r && { id: r.id, nombre: r.nombre, pasos: r.pasos }; })()`);
  afirma(r1 && r1.id === 'ojo', 'el altar no arrancó el primer reto: ' + JSON.stringify(r1));
  await evaluar(c, `__sim.paso(PB.pagina.plan.retos[0].pasos[0])`);
  await esperarA(c, "document.getElementById('retoNombre').textContent === 'El ojo' && /\\(1\\/3\\)/.test(document.getElementById('retoInstr').textContent)", 30000);
  console.log('reto en curso:', await evaluar(c, `document.getElementById('retoHud').innerText.replace(/\\n+/g, ' | ')`));
  await foto(c, 'partida-2-juego.png');
  await evaluar(c, `(() => { for (const p of PB.pagina.plan.retos[0].pasos.slice(1)) __sim.paso(p); })()`);
  const h1 = await evaluar(c, `({ estrellas: PB.pagina.reglas.estado.estrellas, msg: document.getElementById('msg').textContent })`);
  afirma(h1.estrellas.includes('ojo') && /^¡Reto completado! \+/.test(h1.msg), 'primer reto: ' + JSON.stringify(h1));

  // segundo reto con depurarTiro (bola de verdad); si un paso no avanza, se completa con eventos sintéticos
  await evaluar(c, `__sim.altar()`);
  // el id del segundo reto depende de la mesa (con el generador v7 es otro combo que con la v4): se lee del plan
  const id2 = await evaluar(c, `PB.pagina.plan.retos[1].id`);
  const r2 = await evaluar(c, `(() => { const r = PB.pagina.reglas.estado.reto; return r && r.id; })()`);
  afirma(/^combo-/.test(id2) && r2 === id2, `el segundo reto no arrancó: ${r2} (el plan dice ${id2})`);
  const pasos = await evaluar(c, `PB.pagina.plan.retos[1].pasos`);
  const how = [];
  for (let i = 0; i < pasos.length; i++) {
    const hecho = await evaluar(c, `(async () => {
      const antes = PB.pagina.reglas.estado.reto && PB.pagina.reglas.estado.reto.paso;
      await PB.pagina.depurarTiro(${pasos[i].tiro});
      const r = PB.pagina.reglas.estado.reto;
      return !r || r.paso > antes;
    })()`, 180000);
    how.push(hecho ? 'depurarTiro' : 'sintético');
    // el paso sintético va justo después de lo último simulado (depurarTiro mueve el reloj del mundo): un salto grande
    // agotaría el plazo del reto (≤ 60 s) y lo daría por fallado
    if (!hecho) await evaluar(c, `(() => { __sim.reloj = Math.max(__sim.reloj, PB.pagina.juego.mundo.t) + 0.5; __sim.paso(${JSON.stringify(pasos[i])}); })()`);
  }
  console.log('pasos del segundo reto:', how.join(', '));
  const h2 = await evaluar(c, `PB.pagina.reglas.estado.estrellas`);
  afirma(h2.includes(id2), 'el segundo reto no se completó: ' + h2);
  const pts = await evaluar(c, `document.getElementById('puntos').textContent`);
  console.log('puntos en el marcador:', pts);
  await esperarA(c, "document.getElementById('puntos').textContent !== '0'", 20000);

  // «Luces suaves»
  const suaves1 = await evaluar(c, `(() => { document.getElementById('tSuaves').click(); return document.getElementById('tSuaves').getAttribute('aria-pressed'); })()`);
  afirma(suaves1 !== suaves0, `#tSuaves no cambia aria-pressed (${suaves0} → ${suaves1})`);

  // hasta el fin de partida con caídas sintéticas
  await evaluar(c, `(() => { __sim.reloj += 1e5; for (let i = 0; i < 6 && PB.pagina.reglas.estado.fase !== 'fin'; i++) __sim.enviar([{ tipo: 'caida' }], 2); })()`);
  await esperarA(c, "!document.getElementById('fin').hidden", 10000);
  const fin = await evaluar(c, `({ puntos: document.getElementById('finPuntos').textContent, record: document.getElementById('finRecord').textContent,
    estrellas: [...document.querySelectorAll('#finEstrellas li')].map(li => li.textContent), fase: PB.pagina.reglas.estado.fase })`);
  console.log('fin:', JSON.stringify(fin));
  afirma(fin.fase === 'fin' && fin.puntos !== '0' && /¡Nuevo!/.test(fin.record), 'pantalla de fin: ' + JSON.stringify(fin));
  afirma(fin.estrellas.includes('★ El ojo') && fin.estrellas.includes('★ Combo infernal'), 'estrellas del fin: ' + fin.estrellas);
  await foto(c, 'partida-3-fin.png');

  // Otra partida: misma mesa, partida limpia
  await evaluar(c, `document.getElementById('otraPartida').click()`);
  const otra = await evaluar(c, `({ fin: document.getElementById('fin').hidden, fase: PB.pagina.reglas.estado.fase, puntos: PB.pagina.reglas.estado.puntos, bola: PB.pagina.reglas.estado.bola })`);
  afirma(otra.fin && otra.fase === 'juego' && otra.puntos === 0 && otra.bola === 1, 'otra partida: ' + JSON.stringify(otra));

  // Otra mesa: vuelve al menú, que relee el almacén y muestra las ★
  await evaluar(c, `document.getElementById('otraMesa').click()`);
  const vuelta = await evaluar(c, `({ record: document.getElementById('recordMesa').textContent, lista: [...document.querySelectorAll('#listaRetos li')].map(li => li.textContent),
    previa: !document.getElementById('previa').hidden, suaves: document.getElementById('tSuaves').getAttribute('aria-pressed') })`);
  console.log('menú al volver:', vuelta.record, '|', vuelta.lista.join(' / '));
  afirma(vuelta.previa && vuelta.lista.filter(t => t.startsWith('★ ')).length >= 1 && /· ★ [1-9]/.test(vuelta.record), 'menú al volver: ' + JSON.stringify(vuelta));
  afirma(vuelta.suaves === suaves1, '#tSuaves cambió al volver al menú');
  await espera(1000);
  await foto(c, 'partida-4-menu-estrella.png');
  return SCRATCH + '/partida.png';
}

// Blanco compartido (dos tiros a la misma instancia, uno de abajo y uno de un lateral), en la mesa que eligió el guion: las
// flechas de los dos tiros van siempre a la par, acertarlo desde cualquiera de los dos cumple el reto y, en el modo
// final, cuenta una vez en el marcador (a/b de blancos). La captura va a la carpeta del plan de flippers laterales.
async function compartido(c) {
  const L = LATERALES, afirma = (ok, txt) => { if (!ok) throw new Error(txt); };
  if (!L.compartido) throw new Error('el guion no encontró una mesa con un blanco compartido');
  await esperarA(c, "window.PB && PB.pagina && PB.pagina.estado === 'lista'", 20000);
  await evaluar(c, 'localStorage.clear()');
  const info = await evaluar(c, `(async () => {
    const mesa = await PB.pagina.generar({ fx: ${L.fx}, fy: ${L.fy}, semilla: ${L.semilla} });
    if (mesa.codigo !== '${L.codigo}') return { error: 'la página generó ' + mesa.codigo + ' y el guion buscó ${L.codigo}' };
    const plan = PB.pagina.plan, ts = plan.tiros;
    const kL = ts.findIndex((t, k) => ts.findIndex(u => u.instancia === t.instancia) < k), kA = ts.findIndex(t => t.instancia === ts[kL].instancia);
    // un reto de un paso al blanco compartido, con el altar en él (sin captura): lo arranca un tiro del lateral. Las reglas
    // de la página se crearon al generar y guardan el array de retos y el altar: se cambian en su sitio.
    plan.retos.splice(0, plan.retos.length, { id: 'combo-x', tipo: 'combo', nombre: 'Combo infernal', pasos: [{ clase: 'tiro', tiro: kA }], plazo: 35, ventana: null, dificultad: 2 });
    Object.assign(plan.altar, { tiro: kA, instancia: ts[kA].instancia, captura: false });   // en su sitio: las reglas ya guardan esos objetos
    return { codigo: mesa.codigo, kA, kL, blancos: new Set(ts.map(t => t.instancia)).size, tiros: ts.length, flipperA: ts[kA].flipper, flipperL: ts[kL].flipper };
  })()`, 180000);
  if (info.error) throw new Error(info.error);
  console.log(`mesa ${info.codigo}: blanco compartido por los tiros ${info.kA} (${info.flipperA}) y ${info.kL} (${info.flipperL}); ${info.blancos} blancos, ${info.tiros} tiros`);
  await evaluar(c, `PB.pagina.jugar()`);
  await evaluar(c, `PB.pagina.juego.pulsar('lanzar', true)`);
  await esperarA(c, 'PB.pagina.juego.tension > 0.9', 90000);
  await evaluar(c, `PB.pagina.juego.pulsar('lanzar', false)`);
  await esperarA(c, "PB.pagina.juego.estado === 'juego'", 20000);
  await evaluar(c, `window.__sim = { reloj: PB.pagina.juego.mundo.t + 10,
    entrada(k) { const t = PB.pagina.plan.tiros[k]; return { tipo: 'paso', instancia: t.instancia, nodo: 'entrada', v: t.dir.slice() }; },
    enviar(k) { this.reloj += 1.5; PB.pagina.reglas.eventos([Object.assign({ t: this.reloj }, this.entrada(k))]); } }`);
  const estado = () => evaluar(c, `({ tiros: PB.pagina.reglas.estado.tiros, reto: PB.pagina.reglas.estado.reto && PB.pagina.reglas.estado.reto.id, final: PB.pagina.reglas.estado.final, hud: document.getElementById('retoInstr').textContent })`);
  const iguales = (e, txt) => afirma(e.tiros[info.kA] === e.tiros[info.kL], `${txt}: las flechas de los dos tiros difieren (${e.tiros[info.kA]} / ${e.tiros[info.kL]})`);

  let e = await estado();
  iguales(e, 'con el altar');
  afirma(e.tiros[info.kA] === 'altar', 'el altar enciende las dos flechas del blanco: ' + e.tiros);
  await evaluar(c, `__sim.enviar(${info.kL})`);   // el tiro del lateral arranca el reto
  e = await estado();
  afirma(e.reto === 'combo-x', 'el tiro del lateral no arrancó el reto: ' + JSON.stringify(e));
  afirma(e.tiros[info.kA] === 'toca', 'el paso toca el blanco: ' + e.tiros);
  iguales(e, 'con el reto');
  await evaluar(c, `__sim.enviar(${info.kA})`);   // el de abajo lo cumple
  e = await estado();
  afirma(e.reto === null && (await evaluar(c, `PB.pagina.reglas.estado.estrellas.includes('combo-x')`)), 'el tiro de abajo no cumplió el reto: ' + JSON.stringify(e));
  await evaluar(c, `__sim.enviar(${info.kL})`);   // el altar abre el modo final
  e = await estado();
  afirma(e.final && e.final.acertados.length === 0, 'el modo final no empezó: ' + JSON.stringify(e));
  iguales(e, 'modo final');
  const hud = () => evaluar(c, `document.getElementById('retoInstr').textContent`);
  await esperarA(c, `document.getElementById('retoInstr').textContent === 'Acierta todos los tiros: 0/${info.blancos}'`, 10000);
  console.log('modo final:', await hud());
  await evaluar(c, `__sim.enviar(${info.kL})`);
  e = await estado();
  iguales(e, 'tras acertarlo');
  afirma(e.tiros[info.kA] === 'hecha' && e.final.acertados.length === 1, 'el blanco acertado cuenta una vez: ' + JSON.stringify(e));
  await esperarA(c, `document.getElementById('retoInstr').textContent === 'Acierta todos los tiros: 1/${info.blancos}'`, 10000);
  console.log('modo final:', await hud());
  await evaluar(c, `__sim.enviar(${info.kA})`);
  e = await estado();
  afirma(e.final.acertados.length === 1, 'acertarlo otra vez no suma: ' + JSON.stringify(e));
  await espera(1000);
  const destino = new URL('../../.superpowers/sdd/2026-12-15-flippers-laterales/task-6c-compartido.png', import.meta.url).pathname;
  return destino;
}

// ---------------------------------------------------------------- principal
let chrome = null, reservado = false, codigo = 1;
try {
  const comp = ccres('comprobar', RECURSO);
  if (comp.status !== 0) throw new Error(`${RECURSO} está ocupado por otra sesión: ${(comp.stdout + comp.stderr).trim()}`);
  const res = ccres('reservar', RECURSO, '--hasta', '1h', '--motivo', 'Chrome sin ventana para comprobar jugar.html/modulos.html');
  if (res.status !== 0) throw new Error('no se pudo reservar ' + RECURSO + ': ' + (res.stdout + res.stderr).trim());
  reservado = true;

  mkdirSync(SCRATCH + '/chrome-perfil', { recursive: true });
  chrome = spawn('google-chrome', ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PUERTO}`,
    `--user-data-dir=${SCRATCH}/chrome-perfil`, '--no-first-run', '--no-default-browser-check', '--window-size=1280,860', 'about:blank'], { stdio: 'ignore' });

  let version = null;
  for (let k = 0; k < 50 && !version; k++) {
    try { version = await (await fetch(`http://127.0.0.1:${PUERTO}/json/version`)).json(); } catch { await espera(200); }
  }
  if (!version) throw new Error('Chrome no responde en el puerto ' + PUERTO);
  const objetivo = await (await fetch(`http://127.0.0.1:${PUERTO}/json/new?about:blank`, { method: 'PUT' })).json();
  const c = cdp(objetivo.webSocketDebuggerUrl);
  await c.abierto;

  const errores = [];
  c.al(d => {
    if (d.method === 'Runtime.exceptionThrown') errores.push('excepción: ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errores.push('console.error: ' + d.params.args.map(a => a.value ?? a.description).join(' '));
    if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') errores.push('log: ' + d.params.entry.text + (d.params.entry.url ? ' (' + d.params.entry.url + ')' : ''));
  });
  await c.enviar('Runtime.enable'); await c.enviar('Log.enable'); await c.enviar('Page.enable');
  await c.enviar('Emulation.setDeviceMetricsOverride', { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false });
  await c.enviar('Page.navigate', { url });

  const captura = await GUIONES[guion](c);
  const png = await c.enviar('Page.captureScreenshot', { format: 'png' });
  writeFileSync(captura, Buffer.from(png.data, 'base64'));
  console.log('captura: ' + captura);
  c.cerrar();
  if (errores.length) throw new Error(`${errores.length} errores de consola:\n  ` + errores.join('\n  '));
  console.log('OK');
  codigo = 0;
} catch (e) {
  console.error('FALLO: ' + e.message);
} finally {
  if (chrome && chrome.exitCode === null) {
    chrome.kill('SIGTERM');
    await Promise.race([new Promise(r => chrome.once('exit', r)), espera(5000)]);
    if (chrome.exitCode === null && chrome.signalCode === null) chrome.kill('SIGKILL');
  }
  if (reservado) ccres('liberar', RECURSO);
  process.exit(codigo);
}
