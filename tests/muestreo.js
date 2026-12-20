// Cuántas semillas hacen falta para decidir si algo sale lo bastante a menudo (lo usa tests/matriz.lento.js; su prueba
// rápida, tests/muestreo.test.js). Con 20 semillas fijas, algo que sale en el 14 % de las mesas da menos de 2 de 20 el
// 21 % de las veces, y algo que sale en el 5 % pasa el 26 %. Así que se empieza con 20 y solo se añaden, por
// escalones, donde el resultado es justo: con esta regla, lo del 14 % sale rojo el 3 % de las veces y lo del 5 %, el 97 %
// (tarea 6d de flippers laterales). No vale para comprobar si se llega a un objetivo alto (las paredes o la pareja de
// los laterales): parar al llegar sesga hacia el verde, y eso se decide con un número fijo de semillas.
const ESCALONES = [20, 40, 60, 100, 200];
const MARGEN = 2;   // mesas de más sobre el mínimo para decidir antes del último escalón

// Algo sale en k de las n primeras mesas y tiene que salir en al menos esa fracción (minimo), pero no en todas:
// 'verde', 'rojo' (solo en el último escalón) o 'sigue' (hacen falta más semillas).
function escalon(k, n, minimo) {
  const ultimo = n >= ESCALONES[ESCALONES.length - 1];
  if (k < n && k >= minimo * n + (ultimo ? 0 : MARGEN) - 1e-9) return 'verde';
  return ultimo ? 'rojo' : 'sigue';
}

// Decide varias casillas con las mismas mesas, cada una en el primer escalón que la decide (aunque después se añadan
// semillas por otra). cuenta(id, n): en cuántas de las n primeras mesas sale id (puede generar las que falten).
// Devuelve { casillas: { id: { k, n, que } }, subidas: [{ n, por: [{ id, k }] }] }: de qué escalones se subió y por qué.
async function porEscalones(ids, minimo, cuenta) {
  const casillas = {}, subidas = [];
  let quedan = ids;
  for (const n of ESCALONES) {
    const por = [];
    for (const id of quedan) {
      const k = await cuenta(id, n), que = escalon(k, n, minimo);
      if (que === 'sigue') por.push({ id, k }); else casillas[id] = { k, n, que };
    }
    if (!por.length) break;
    subidas.push({ n, por });
    quedan = por.map(x => x.id);
  }
  return { casillas, subidas };
}

module.exports = { ESCALONES, escalon, porEscalones };
