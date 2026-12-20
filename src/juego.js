// Estado de la partida sobre el mundo físico: lanzador, flippers, caída y reposición, atascos.
// No puntúa: reenvía los eventos de la física (y los suyos: reposicion, atasco) a quien escuche.
(function () {
  const PB = globalThis.PB = globalThis.PB || {};
  if (typeof module !== 'undefined' && module.exports) {
    require('./fisica.js'); require('./marco.js'); require('./ensamblar.js');
  }
  const SUBIDA_TENSION = 1.4;   // por segundo, hasta 1
  const CERCA_REPOSO = 0.03;    // la bola se lanza si está a menos de esto del reposo
  const T_REPOSICION = 0.8;     // s tras una caída o pérdida
  const V_ATASCO = 0.02, T_ATASCO = 5;
  const ZONA_FLIPPERS = { x: 0.17, y: 0.06 };   // zona de los flippers de abajo
  const FISICOS = ['paso', 'captura', 'giro', 'golpe'];   // eventos de la física que llevan v en modo partida
  const H = 0.01;               // avanzar() trocea el tiempo en pasos de 0.01 s como mucho

  function crear(mesa, biblioteca, opciones) {
    const partida = !!(opciones && opciones.partida);   // modo partida: lanzamiento, v en los eventos, terminar/reiniciar
    const ensamblado = PB.ensamblar.mundo(mesa, biblioteca);
    const mundo = ensamblado.mundo, reposo = ensamblado.marco.medidas.reposoBola;
    const oyentes = [];
    const pulsado = { izq: false, der: false, lanzar: false };
    let quieta = 0, reponerEn = null, emitido = false;
    // flippers de otros módulos (los de la zona baja usan el rectángulo): no cuenta para el atasco la bola que
    // está al alcance de su pala (PB.fisica.alAlcance, la misma regla que la prueba del generador)
    const palasExtra = Object.values(ensamblado.flippers).filter(f => f.instancia !== 'zb');
    const j = { mundo, ensamblado, estado: 'lanzador', tension: 0 };

    const enReposo = () => Math.hypot(mundo.bola.p[0] - reposo[0], mundo.bola.p[1] - reposo[1]) < CERCA_REPOSO;
    function reponer() {
      mundo.ponerBola(reposo, [0, 0, 0]);
      j.estado = 'lanzador'; j.tension = 0; quieta = 0; reponerEn = null; emitido = false;
    }
    reponer();

    j.pulsar = function (control, on) {
      if (!(control in pulsado)) throw new Error('control desconocido: ' + control);
      const antes = pulsado[control];
      pulsado[control] = !!on;
      if (control === 'lanzar') {
        if (j.estado === 'fin') { j.tension = 0; return; }
        if (antes && !on) {
          if (mundo.bola.activa && !mundo.bola.capturada && reponerEn === null && enReposo()) {
            mundo.bola.v = [0, PB.marco.velocidadLanzador(j.tension), 0];
            j.estado = 'juego';
          }
          j.tension = 0;
        }
      } else for (const f of ensamblado.porMando[control] || []) f.pulsar(on);
    };

    function paso(h) {
      if (j.estado === 'fin') return mundo.avanzar(h).slice();
      if (pulsado.lanzar) j.tension = Math.min(1, j.tension + SUBIDA_TENSION * h);
      const eventos = mundo.avanzar(h).slice();
      const b = mundo.bola;
      // si la bola deja el lanzador (o alguien la pone en otro sitio), la partida está en juego
      if (j.estado === 'lanzador' && b.activa && !enReposo()) j.estado = 'juego';
      if (partida) {
        for (const ev of eventos) if (FISICOS.includes(ev.tipo)) ev.v = b.v.slice();
        if (j.estado === 'juego' && !emitido) { emitido = true; eventos.unshift({ tipo: 'lanzamiento', t: mundo.t }); }
      }
      for (const ev of eventos) if ((ev.tipo === 'caida' || ev.tipo === 'perdida') && reponerEn === null) reponerEn = mundo.t + T_REPOSICION;
      if (reponerEn !== null) {
        if (mundo.t >= reponerEn - 1e-9) { reponer(); eventos.push({ tipo: 'reposicion', t: mundo.t }); }
        return eventos;
      }
      const v = b.v, p = b.p;
      const cercaFlipper = (Math.abs(p[0]) < ZONA_FLIPPERS.x && Math.abs(p[1]) < ZONA_FLIPPERS.y) || palasExtra.some(f => PB.fisica.alAlcance(f, p));
      const libre = b.activa && !b.capturada && !enReposo() && !cercaFlipper;
      quieta = libre && Math.hypot(v[0], v[1], v[2]) < V_ATASCO ? quieta + h : 0;
      if (quieta >= T_ATASCO - 1e-9) {
        eventos.push({ tipo: 'atasco', t: mundo.t, pos: p.slice() });
        reponer();
      }
      return eventos;
    }

    // fin de la partida: sin bola, sin reposición ni atasco, y Lanzar no hace nada hasta reiniciar()
    j.terminar = function () {
      mundo.quitarBola();
      reponerEn = null; quieta = 0; j.tension = 0; j.estado = 'fin';
    };
    j.reiniciar = reponer;

    j.avanzar = function (dt) {
      const todos = [];
      let resta = Math.min(Math.max(dt, 0), 0.1);
      while (resta > 1e-9) {
        const h = Math.min(H, resta);
        resta -= h;
        todos.push(...paso(h));
      }
      for (const ev of todos) for (const fn of oyentes) fn(ev);
      return todos;
    };
    j.alEvento = fn => { oyentes.push(fn); return () => { const i = oyentes.indexOf(fn); if (i >= 0) oyentes.splice(i, 1); }; };
    return j;
  }

  PB.juego = { crear, SUBIDA_TENSION, T_REPOSICION, T_ATASCO };
  if (typeof module !== 'undefined' && module.exports) module.exports = PB.juego;
})();
