// El marco de la mesa, generado según el ancho (fx) y el largo (fy): medidas, franjas,
// zona libre para módulos y colisionadores (paredes, arco, lanzador, compuerta, outlanes, embudos).
(function () {
  const PB = globalThis.PB = globalThis.PB || {};
  if (typeof module !== 'undefined' && module.exports) require('./geom.js');

  const R_BOLA = 0.0135;
  const XC = 0.024, YMIN = -0.175, ANCHO_BASE = 0.56, LARGO_BASE = 1.16;
  const Y_BAJA = 0.25;
  const X_OUTLANE = 0.240, Y_OUTLANE0 = -0.06, Y_OUTLANE1 = 0.215;
  const ANG_EMBUDO = 35;
  const RAD = Math.PI / 180;

  const ajustar = f => Math.min(1.5, Math.max(1, Math.round(f * 20) / 20));
  const velocidadLanzador = tension => 1.5 + 2.0 * tension;

  function construir(fx0, fy0, opciones) {
    const orbitas = (opciones && opciones.orbitas) || { izq: false, der: false };
    const fx = ajustar(fx0), fy = ajustar(fy0);
    const ancho = ANCHO_BASE * fx, largo = LARGO_BASE * fy;
    const xmin = XC - ancho / 2, xmax = XC + ancho / 2, ymin = YMIN, ymax = YMIN + largo;
    const r = ancho / 2 - 0.02;
    const cy = ymax - 0.02 - r;
    const centroArco = [XC, cy];
    const paredIzq = XC - r, caraLanzador = XC + r - 0.048;
    const ytopLanzador = cy - 0.085;
    const xMuroLanzador = XC + r - 0.043;
    const carril = { x0: XC + r - 0.038, x1: XC + r, xBola: XC + r - 0.019 };
    const reposoBola = [carril.xBola, -0.11, R_BOLA];
    const libre = ymax - Y_BAJA;
    const franjas = { baja: [YMIN, Y_BAJA], tiros: [Y_BAJA, Y_BAJA + 0.45 * libre], alta: [Y_BAJA + 0.45 * libre, ymax] };

    const cols = [];
    const muro = (a, b, grosor, alto, material, extra) => cols.push(Object.assign({ forma: 'muro', a, b, grosor, z0: 0, alto, material, instancia: 'marco' }, extra || {}));

    // Lanzador, tope del émbolo y compuerta de un solo sentido.
    muro([xMuroLanzador, ymin], [xMuroLanzador, ytopLanzador], 0.010, 0.05, 'madera');
    const yTope = reposoBola[1] - R_BOLA - 0.002;
    muro([carril.x0, yTope], [carril.x1, yTope], 0.004, 0.03, 'goma');
    const gx = XC + r - xMuroLanzador, gy = 0.04, gl = Math.hypot(gx, gy);
    muro([xMuroLanzador, ytopLanzador], [XC + r, ytopLanzador + 0.04], 0.003, 0.04, 'metal',
      { paso: [-gy / gl, gx / gl], activo: { tipo: 'compuerta' }, nodo: 'compuerta' });

    // Arco: muro de 1 cm cuya cara interior está en el radio r.
    const arco = [];
    for (let a = 0; a <= 180; a += 5) arco.push([XC + (r + 0.005) * Math.cos(a * RAD), cy + (r + 0.005) * Math.sin(a * RAD)]);
    for (let i = 0; i + 1 < arco.length; i++) muro(arco[i], arco[i + 1], 0.01, 0.06, 'madera');

    // Outlanes y embudos (solo si la mesa es más ancha que INFERNUM).
    let yEmbIzq = ymin, yEmbDer = null;
    const tan = Math.tan(ANG_EMBUDO * RAD);
    const embudos = [];
    if (fx > 1) {
      for (const s of [-1, 1]) {
        muro([s * X_OUTLANE, Y_OUTLANE0], [s * X_OUTLANE, Y_OUTLANE1], 0.008, 0.04, 'madera');
        const xPared = s < 0 ? paredIzq : caraLanzador;
        const y = Y_OUTLANE1 + Math.abs(xPared - s * X_OUTLANE) / tan;
        muro([s * X_OUTLANE, Y_OUTLANE1], [xPared, y], 0.008, 0.04, 'madera');
        embudos.push([[s * X_OUTLANE, Y_OUTLANE1], [xPared, y]]);
        if (s < 0) yEmbIzq = y; else yEmbDer = y;
      }
    }

    // Paredes rectas.
    muro([paredIzq - 0.005, yEmbIzq], [paredIzq - 0.005, cy], 0.01, 0.06, 'madera');
    muro([XC + r + 0.005, ymin], [XC + r + 0.005, cy], 0.01, 0.06, 'madera');

    // Deflectores en los extremos del arco sin órbita.
    const k = 0.06 * Math.SQRT1_2;
    if (!orbitas.izq) muro([paredIzq, cy], [paredIzq + k, cy - k], 0.006, 0.04, 'goma');
    if (!orbitas.der) muro([caraLanzador, cy], [caraLanzador - k, cy - k], 0.006, 0.04, 'goma');

    // Fondo: la bola que cae se queda en el fondo (dentro del sensor de caída) en vez de salirse.
    muro([xmin, ymin + 0.005], [XC + r, ymin + 0.005], 0.01, 0.05, 'madera');

    // Caída: todo lo que baja de y = -0.10 fuera del carril del lanzador.
    cols.push({ forma: 'sensor', c: [(xmin + caraLanzador) / 2, (ymin - 0.10) / 2, 0], medias: [(caraLanzador - xmin) / 2, (-0.10 - ymin) / 2, 0.05], giro: 0, evento: 'caida', instancia: 'marco' });

    // Zona libre (convexa, antihoraria): por encima de la franja baja, entre las paredes, sin embudos, hasta el arco.
    const xEnY = (emb, y, def) => (emb && y < emb[1][1] ? emb[0][0] + (emb[1][0] - emb[0][0]) * (y - emb[0][1]) / (emb[1][1] - emb[0][1]) : def);
    const embI = embudos[0], embD = embudos[1];
    const zona = [];
    zona.push([xEnY(embI, Y_BAJA, paredIzq), Y_BAJA]);
    zona.push([xEnY(embD, Y_BAJA, caraLanzador), Y_BAJA]);
    if (embD && embD[1][1] > Y_BAJA) zona.push([caraLanzador, embD[1][1]]);
    const a0 = Math.acos(Math.min(1, (caraLanzador - XC) / r)) / RAD;
    zona.push([caraLanzador, cy + r * Math.sin(a0 * RAD)]);
    for (let a = Math.ceil(a0 / 10) * 10; a < 180; a += 10) zona.push([XC + r * Math.cos(a * RAD), cy + r * Math.sin(a * RAD)]);
    zona.push([paredIzq, cy]);
    if (embI && embI[1][1] > Y_BAJA) zona.push([paredIzq, embI[1][1]]);

    return {
      fx, fy,
      limites: { xmin, xmax, ymin, ymax },
      franjas,
      zonaLibre: PB.geom.antihorario(zona),
      embudos,
      orbitas,
      medidas: { ancho, largo, xc: XC, xmin, xmax, ymin, ymax, r, centroArco, paredIzq, caraLanzador, ytopLanzador, xMuroLanzador, carril, reposoBola, yEmbudoDer: yEmbDer },
      colisionadores: cols,
    };
  }

  PB.marco = { construir, ajustar, velocidadLanzador };
  if (typeof module !== 'undefined' && module.exports) module.exports = PB.marco;
})();
