// Macizos (§ travesías): volúmenes por los que la bola no puede pasar. El detector dice si el centro de la
// bola está dentro de alguno; la prueba sin dibujar lo usa para rechazar mesas con la bola metida en un módulo.
(function () {
  const PB = globalThis.PB = globalThis.PB || {};

  // colocados: lista de resultados de PB.norma.colocar. Devuelve (p: [x, y, z]) -> id de instancia | null.
  // Filtra por caja envolvente y no crea objetos al consultar (se llama en cada paso de la simulación).
  function detector(colocados) {
    const ms = [];
    for (const c of colocados) {
      for (const m of c.macizos || []) {
        const n = m.poligono.length, xs = new Float64Array(n), ys = new Float64Array(n);
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (let i = 0; i < n; i++) {
          const x = xs[i] = m.poligono[i][0], y = ys[i] = m.poligono[i][1];
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
        ms.push({ id: c.id, n, xs, ys, x0, x1, y0, y1, z0: m.z0, z1: m.z0 + m.alto });
      }
    }
    return function (p) {
      const x = p[0], y = p[1], z = p[2];
      for (let k = 0; k < ms.length; k++) {
        const m = ms[k];
        if (z <= m.z0 || z >= m.z1 || x < m.x0 || x > m.x1 || y < m.y0 || y > m.y1) continue;
        let dentro = false;
        for (let i = 0, j = m.n - 1; i < m.n; j = i++) {
          if ((m.ys[i] > y) !== (m.ys[j] > y) && x < (m.xs[j] - m.xs[i]) * (y - m.ys[i]) / (m.ys[j] - m.ys[i]) + m.xs[i]) dentro = !dentro;
        }
        if (dentro) return m.id;
      }
      return null;
    };
  }

  PB.macizos = { detector };
  if (typeof module !== 'undefined' && module.exports) module.exports = PB.macizos;
})();
