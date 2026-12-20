// Vectores 2D/3D, transformaciones de colocación y polígonos convexos.
(function () {
  const PB = globalThis.PB = globalThis.PB || {};
  const RAD = Math.PI / 180;

  const add2 = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];
  const len2 = a => Math.hypot(a[0], a[1]);
  const norm2 = a => { const l = len2(a) || 1; return [a[0] / l, a[1] / l]; };
  const rot2 = (p, grados) => {
    const c = Math.cos(grados * RAD), s = Math.sin(grados * RAD);
    return [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
  };
  const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const esc3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len3 = a => Math.hypot(a[0], a[1], a[2]);
  const norm3 = a => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  // Colocación: primero el espejo (x -> -x), luego el giro alrededor de Z, luego la traslación.
  function transformarDir2(d, col) {
    const e = col.espejo ? [-d[0], d[1]] : [d[0], d[1]];
    return rot2(e, col.giro || 0);
  }
  function transformar2(p, col) { return add2(transformarDir2(p, col), col.pos || [0, 0]); }
  function transformar3(p, col) { const q = transformar2(p, col); return [q[0], q[1], p[2]]; }
  function transformarDir3(d, col) { const q = transformarDir2(d, col); return [q[0], q[1], d[2]]; }

  function areaConSigno(poly) {
    let a = 0;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      a += p[0] * q[1] - q[0] * p[1];
    }
    return a / 2;
  }
  const antihorario = poly => (areaConSigno(poly) < 0 ? poly.slice().reverse() : poly);

  function puntoEnPoligono(p, poly) {
    let dentro = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) dentro = !dentro;
    }
    return dentro;
  }

  function distPuntoSegmento2(p, a, b) {
    const ab = sub2(b, a), l2 = dot2(ab, ab);
    const t = l2 ? Math.max(0, Math.min(1, dot2(sub2(p, a), ab) / l2)) : 0;
    return len2(sub2(p, add2(a, [ab[0] * t, ab[1] * t])));
  }

  const cruz2 = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  function segmentosCortan(a, b, c, d) {
    const d1 = cruz2(c, d, a), d2 = cruz2(c, d, b), d3 = cruz2(a, b, c), d4 = cruz2(a, b, d);
    return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0)) && d1 !== 0 && d2 !== 0 && d3 !== 0 && d4 !== 0;
  }
  function distSegmentos2(a, b, c, d) {
    if (segmentosCortan(a, b, c, d)) return 0;
    return Math.min(distPuntoSegmento2(a, c, d), distPuntoSegmento2(b, c, d), distPuntoSegmento2(c, a, b), distPuntoSegmento2(d, a, b));
  }

  // Polígonos convexos: separación por ejes; si se separan, la menor distancia entre aristas.
  function seSeparan(a, b) {
    for (const poly of [a, b]) {
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i], q = poly[(i + 1) % poly.length];
        const n = [q[1] - p[1], p[0] - q[0]];
        let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
        for (const v of a) { const k = dot2(v, n); amin = Math.min(amin, k); amax = Math.max(amax, k); }
        for (const v of b) { const k = dot2(v, n); bmin = Math.min(bmin, k); bmax = Math.max(bmax, k); }
        if (amax <= bmin || bmax <= amin) return true;
      }
    }
    return false;
  }
  function distanciaPoligonos(a, b) {
    if (!seSeparan(a, b)) return 0;
    let d = Infinity;
    for (let i = 0; i < a.length; i++) {
      for (let j = 0; j < b.length; j++) {
        d = Math.min(d, distSegmentos2(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length]));
      }
    }
    return d;
  }

  function distSegmentoPoligono(a, b, poly) {
    if (puntoEnPoligono(a, poly) || puntoEnPoligono(b, poly)) return 0;
    let d = Infinity;
    for (let i = 0; i < poly.length; i++) d = Math.min(d, distSegmentos2(a, b, poly[i], poly[(i + 1) % poly.length]));
    return d;
  }
  const capsulaCortaPoligono = (a, b, r, poly) => distSegmentoPoligono(a, b, poly) < r;

  function masCercanoSegmento3(p, a, b) {
    const ab = sub3(b, a), l2 = dot3(ab, ab);
    const t = l2 ? Math.max(0, Math.min(1, dot3(sub3(p, a), ab) / l2)) : 0;
    return add3(a, esc3(ab, t));
  }

  // Ericson, Real-Time Collision Detection, 5.1.5.
  function masCercanoTriangulo(p, a, b, c) {
    const ab = sub3(b, a), ac = sub3(c, a), ap = sub3(p, a);
    const d1 = dot3(ab, ap), d2 = dot3(ac, ap);
    if (d1 <= 0 && d2 <= 0) return a.slice();
    const bp = sub3(p, b), d3 = dot3(ab, bp), d4 = dot3(ac, bp);
    if (d3 >= 0 && d4 <= d3) return b.slice();
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) return add3(a, esc3(ab, d1 / (d1 - d3)));
    const cp = sub3(p, c), d5 = dot3(ab, cp), d6 = dot3(ac, cp);
    if (d6 >= 0 && d5 <= d6) return c.slice();
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) return add3(a, esc3(ac, d2 / (d2 - d6)));
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add3(b, esc3(sub3(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6))));
    const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
    return add3(a, add3(esc3(ab, v), esc3(ac, w)));
  }

  PB.geom = {
    RAD, add2, sub2, dot2, len2, norm2, rot2, add3, sub3, esc3, dot3, len3, norm3, cross3,
    transformar2, transformarDir2, transformar3, transformarDir3,
    areaConSigno, antihorario, puntoEnPoligono, distPuntoSegmento2, distSegmentos2,
    distanciaPoligonos, distSegmentoPoligono, capsulaCortaPoligono, masCercanoSegmento3, masCercanoTriangulo,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = PB.geom;
})();
