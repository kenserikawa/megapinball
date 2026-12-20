// Generador pseudoaleatorio con semilla (mulberry32), normalización y derivación de semillas.
(function () {
  const PB = globalThis.PB = globalThis.PB || {};

  function mulberry(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function crear(semilla) {
    const s = mulberry(semilla >>> 0);
    const api = {
      siguiente: s,
      entre: (a, b) => a + (b - a) * s(),
      entero: (a, b) => a + Math.floor(s() * (b - a + 1)),
      elegir: arr => arr[Math.floor(s() * arr.length)],
      elegirPeso(arr, fnPeso) {
        const pesos = arr.map(fnPeso);
        const total = pesos.reduce((x, y) => x + y, 0);
        let u = s() * total;
        for (let i = 0; i < arr.length; i++) { u -= pesos[i]; if (u < 0) return arr[i]; }
        return arr[arr.length - 1];
      },
    };
    return api;
  }

  function fnv1a(txt) {
    let h = 0x811C9DC5;
    for (let i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }

  // Número -> entero de 32 bits; texto numérico -> ese número; otro texto -> FNV-1a; vacío -> null.
  function normalizarSemilla(entrada) {
    if (entrada === undefined || entrada === null) return null;
    if (typeof entrada === 'number') {
      if (!Number.isFinite(entrada)) return null;
      return Math.floor(Math.abs(entrada)) % 4294967296;
    }
    const txt = String(entrada).trim();
    if (txt === '') return null;
    // texto numérico: su valor si es un entero exacto; si no (más de 15 cifras, o Infinity), el texto
    // entero va al hash, para que la misma semilla larga dé siempre la misma mesa
    if (/^[+-]?\d+(\.\d+)?$/.test(txt) && Math.abs(Number(txt)) <= Number.MAX_SAFE_INTEGER) return normalizarSemilla(Number(txt));
    return fnv1a(txt);
  }

  function derivar(semilla, k) {
    const s = mulberry(((semilla >>> 0) ^ Math.imul(k, 0x9E3779B9)) >>> 0);
    return Math.floor(s() * 4294967296) >>> 0;
  }

  PB.rng = { crear, normalizarSemilla, derivar };
  if (typeof module !== 'undefined' && module.exports) module.exports = PB.rng;
})();
