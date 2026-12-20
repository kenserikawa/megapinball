# Flippers laterales: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** las mesas generadas llevan un flipper lateral abierto en cada pared sin órbita, en la mayoría de
las mesas de todos los tamaños. Cada lateral tiene un tiro propio probado y recibe la bola bajando por su pared
y al final de rampas.

**Arquitectura:**
- Un módulo nuevo `modules/flipper_lateral/` (norma v2).
- Un paso nuevo en `ronda()` de `src/generador.js`, entre los tiros de abajo y las cadenas, que coloca la
  pareja y le busca su tiro con el `tiroDesde` que ya existe.
- En `src/gen_cadenas.js`, un destino final más: la llegada elevada de un lateral.
- En `src/gen_prueba.js` y `src/reglas.js`, una regla de llegada para un flipper abierto.
- En `disparo`, se pulsan todos los flippers del mismo mando, como en el juego.
- Ningún fichero `src/` nuevo, así que el orden de carga no cambia.

**Tecnología:** la de siempre: Node 22 (`node --test`), Sculta 0.4.6 (`vendor/sculta/target/release/sculta`),
three.js por CDN y Chrome sin ventana (`tests/navegador/comprobar.mjs`).

**Diseño:** `docs/superpowers/specs/2026-12-15-flippers-laterales-design.md` (aquí, «§n»). Léelo entero antes
de empezar.

## Restricciones globales

- **No modificar** `src/fisica.js`, `src/marco.js`, `src/tramos.js`, `src/norma.js`, `src/ensamblar.js`,
  `modules/` (salvo la carpeta nueva `modules/flipper_lateral/`), `index.html`, `piezas.html`, `pinball.sculta`
  ni `build.sh`. El flipper superior no se toca.
- **Sin git.** Historial en `.superpowers/sdd/2026-12-15-flippers-laterales/shadow.git` y registro en
  `progress.md` de esa carpeta, como en `2026-12-14-objetivos-luces/`.
- **Cada tarea termina en verde:** `node --test "tests/*.test.js"`, con una línea en `progress.md`. Línea base
  del 2026-12-15: 255/256 en ≈72 s. El único fallo es `tests/gen_division.test.js`, que está pendiente de una
  decisión aparte del usuario: no se toca ni se cuenta como regresión.
- **Scripts clásicos,** con la cabecera y el pie de `src/juego.js`. `file://` tiene que seguir funcionando.
- **Orden de carga** sin cambios: `rng, geom, norma, fisica, macizos, marco, tramos, ensamblar, gen_trazados,
  gen_cadenas, gen_prueba, generador, juego, retos, reglas, montaje, luces`.
- **Determinismo:** mismo `{ fx, fy, semilla }` → misma mesa. Nada nuevo usa `Math.random`.
- **Versión:** `PB.generador.VERSION = 3`. Los récords van por `codigo + ':g' + generador` (`reglas.clave`),
  no se toca.
- **Tiempo por mesa en la matriz:** mediana ≤ 1 s y máximo ≤ **4 s** (lo decidió el usuario; antes 3 s).
- **Prioridad de frecuencias (§4):** si chocan, ceden los laterales. Se bajan `P_LATERALES` o `PESO.lateral`
  antes de que calles, cruce, flipper superior, desvío o boca queden por debajo de `FRECUENCIA_MIN` (10 %).
- **Números nuevos:** van con un comentario que diga cómo se midieron, como en el resto del generador.
- **Textos** en español.

## Review Focus

1. **El botón compartido tapa tiros.** El mismo botón mueve el flipper de abajo y el lateral de su lado, así
   que al tirar desde abajo la pala del lateral sube y puede cortar el tiro. Se espera que ningún tiro validado
   quede tapado en el juego. Lo cubren la huella con todo el barrido de la pala (tarea 1) y `disparo` pulsando
   todo el mando (tarea 2, prueba «disparo pulsa todos los flippers de su mando»).
2. **Una rampa entrega la bola rápida (hasta 1,5 m/s)** en la llegada elevada. Se espera que pase por
   `zona_lat` y llegue al alcance de la pala sin salir volando por encima de la pared. Tarea 1, prueba «la
   llegada alta a 0.3–1.5 m/s llega a la pala».
3. **Botón mantenido con la bola en la guía.** Se espera que la bola no quede pellizcada entre la pala subida y
   el raíl o la pared: al soltar sigue bajando. Tarea 1, prueba «con la pala arriba la bola no se queda en la
   guía».
4. **Bola que sube pegada a la pared** (un rebote, el tiro de un flipper de abajo) y choca con el lateral por
   debajo. Se espera que no quede encajada bajo la pala ni contra la pared. Tarea 1, prueba «una bola que sube
   por la pared no se encaja bajo el lateral».
5. **Mesas sin laterales** (el 15 % del sorteo, las dos paredes con órbita, la mesa mínima). Se espera que se
   generen, prueben y jueguen como en la v2, sin errores por listas vacías. Tarea 2, prueba «sin laterales la
   ronda sigue como antes».

---

### Tarea 1: módulo `flipper_lateral`

**Ficheros:**
- Crear: `modules/flipper_lateral/flipper_lateral.sculta`, `modules/flipper_lateral/module.json`.
- Modificar: `tests/modulos.test.js` (pruebas nuevas al final, junto a las de `flipper_superior`, con sus
  ayudas `mundoCon`, `bib`, `valida` y `norma.colocar`); `tests/navegador/comprobar.mjs:293-294` (13 → 14
  módulos); `README.md` (tabla de módulos y «13 módulos» → 14).
- Generar: `python3 tools/build_modules.py --solo flipper_lateral` (actualiza `build/modules-lib.json` y `.js`).

**Interfaces que produce** (las usan las tareas 2–5):
- Espacio local: **la pared en x = 0** y el módulo hacia +x (es el de la pared izquierda; el espejo da el de la
  derecha). y = 0 a la altura del pivote.
- Ficha: `id: "flipper_lateral"`, `norma: 2`, `clase: "recorrido"`, `estilo: "infernum"`,
  `franjas: ["tiros"]`, `giro: [0, 0]`, `espejable: true` y `eventos: ["golpe", "paso"]`.
- Activo: `{ tipo: "flipper", id: "lat", mando: "izq", L: 0.058, r0: 0.0105, r1: 0.006, alto: 0.022,
  reposo: -28, arriba: 26.4, nodo: "anim_flipper_lat", pivote: [≈ r0 + 0.002, 0] }`. El pivote va pegado a la
  pared para que la bola no pase entre los dos.
- Sensor `{ forma: "sensor", evento: "paso", nodo: "zona_lat" }` en el suelo de la guía, justo encima del
  pivote.
- Puerto `{ id: "llegada_alta", tipo: "alambre", sentido: "entrada", pos: [x de la guía, y alto de la guía,
  0.046], dir: [0, -1, -0.2], ancho: 0.03, final: true }`, como `retorno_izq_alto` de la zona baja.
- Huella: de x = 0 a la punta de la pala, y cubre **todo el barrido** de la pala (de reposo a arriba) además de
  la guía. Margen 0.032.

- [ ] **Paso 1: escribir las pruebas que fallan** en `tests/modulos.test.js`:
  - `flipper_lateral válido`: `valida('flipper_lateral')`.
  - `el flipper lateral golpea con su mando`: colocado en `{ pos: [-0.2, 0.4], giro: 0 }`, `c.flippers[0].mando`
    es `'izq'`. Con `espejo: true` es `'der'` y el pivote queda en x < pos.x.
  - `la huella cubre el barrido de la pala`: para ángulos de reposo a arriba en pasos de 5°, la punta de la pala
    (pivote + L·u, más r1) está dentro de `c.huella`, con y sin espejo.
  - `una bola que baja pegada a la pared llega a la pala`:
    - bola en x ∈ {R + 0.001, R + 0.008, R + 0.016}, 0.12 por encima del pivote;
    - velocidades hacia abajo ∈ {0.2, 0.6, 1.2} m/s y pala en reposo;
    - en < 2 s hay un `paso` de `zona_lat` de la instancia y `fisica.alAlcance(f, bola.p)` es cierto en algún
      paso;
    - con y sin espejo.
  - `la llegada alta a 0.3–1.5 m/s llega a la pala` (Review Focus 2):
    - desde `llegada_alta` (como `llegadaEnPala` del superior);
    - con vel ∈ {0.3, 0.6, 1.0, 1.5} y con y sin espejo;
    - hay `paso` de `zona_lat`, la bola queda al alcance de la pala en algún momento y nunca sale de la
      huella por el lado de la pared (x < pos.x − R, o x > pos.x + R en espejo).
  - `sin pala la bola no queda al alcance` (control): la misma llegada con `ficha.activos = []` cruza el
    sensor, pero `alAlcance` con un flipper ficticio del activo original nunca se cumple durante 0.3 s seguidos.
    Si en la práctica sí se cumple, se cambia por «la bola sale del módulo por debajo de la pala en < 2 s» y
    se anota en `progress.md`.
  - `con la pala arriba la bola no se queda en la guía` (Review Focus 3): la pala se pulsa y se mantiene 1 s
    mientras la bola baja por la guía, y luego se suelta. En < 3 s la bola está por debajo de la huella
    (y < min y de la huella − R) o al alcance de la pala en reposo y moviéndose.
  - `una bola que sube por la pared no se encaja bajo el lateral` (Review Focus 4):
    - bola 0.15 por debajo del pivote, en x ∈ {R + 0.001, R + 0.01};
    - velocidades hacia arriba ∈ {0.8, 1.6, 2.4} m/s y pala en reposo;
    - en < 4 s la bola no está quieta (|v| < 0.02 durante 1 s) dentro de la huella, salvo al alcance de la
      pala.

- [ ] **Paso 2: comprobar que fallan.**
  Ejecutar `node --test tests/modulos.test.js`. Se espera un fallo: `flipper_lateral` no está en la biblioteca.

- [ ] **Paso 3: escribir `module.json` y `flipper_lateral.sculta`.**
  - El modelo parte de `modules/flipper_superior/flipper_superior.sculta`: reutiliza `flip`, `flipper_set` y
    `flipper_rub`, y los materiales `flipper_white`, `rubber_red`, `chrome`, `gold` y `rubber_black`. No lleva
    cajón.
  - La guía es un raíl `chrome` paralelo a la pared, con un poste de oro arriba y una goma en su extremo bajo.
    Su suelo es la mesa.
  - La geometría fina (largo de la guía, separación, postes) es del constructor (§8): la ajusta hasta que pasen
    las pruebas del paso 1 y anota las medidas en un comentario de cabecera, como el del flipper superior.
  - Ten en cuenta las trampas de Sculta (memoria `sculta-gotchas`): `mirror` une, `pivot()` al final de la
    pala y `text3d` limitado.

- [ ] **Paso 4: compilar y validar.**
  Ejecutar `python3 tools/build_modules.py --solo flipper_lateral`. Se espera salida 0 y que
  `tools/validar_modulos.js` dé el módulo por válido.

- [ ] **Paso 5: comprobar que pasan.**
  Ejecutar `node --test tests/modulos.test.js` (todas en verde) y después `node --test "tests/*.test.js"`.
  Hasta la tarea 2, el generador no conoce el módulo. Si `opciones()` de `gen_cadenas` lo coge como receptor
  (por su `llegada_alta` final), pueden fallar pruebas del generador: en ese caso, adelantar aquí el paso de la
  tarea 2 que lo excluye.

- [ ] **Paso 6:** `node tests/navegador/comprobar.mjs file://$PWD/modulos.html modulos` en verde (14 módulos).
  Después, commit en el shadow y una línea en `progress.md`.

### Tarea 2: el generador coloca la pareja (v3)

**Ficheros:**
- Modificar: `src/generador.js`:
  - `TOPES` (≈207);
  - constantes nuevas junto a `P_CALLES` (≈263);
  - paso nuevo en `ronda()` entre el bucle de tiros (≈486-498) y `if (orbitas.izq || orbitas.der) M = …`
    (≈632);
  - `tiroDesde` (≈502);
  - `VERSION`;
  - cabecera.
- Modificar: `src/gen_cadenas.js`: en `opciones()` (≈213), `flipper_lateral` no es receptor.
- Modificar: `src/gen_prueba.js`: `disparo` (≈91) pulsa todos los flippers del mismo mando.
- Pruebas: `tests/generador.test.js`, sección nueva «flippers laterales».

**Interfaces:**
- Consume (tarea 1): la ficha y sus nombres (`lat`, `zona_lat`, `llegada_alta`) y la pared en x = 0.
- Produce:
  - `PB.generador.VERSION === 3`;
  - `PB.generador.TOPES.flipper_lateral === 2`;
  - `PB.generador.P_LATERALES` (exportado, 0.85);
  - `candidata(fx, fy, semilla, B, { laterales })`: `false` no los intenta y `true` los intenta sin sorteo
    (para pruebas), por defecto sortea con `P_LATERALES`;
  - instancia `{ id: 'flipper_lateral_<n>', modulo: 'flipper_lateral', pos: [x, y], giro: 0, espejo }`, con
    `espejo === true` si va en la pared derecha;
  - el tiro de un lateral: `{ instancia, puerto, flipper: '<instancia>:lat', d }` dentro de `mesa.tiros`, con
    su cadena con `fuente: '<instancia>:lat'` en `mesa.cadenas`.

- [ ] **Paso 1: escribir las pruebas que fallan** en `tests/generador.test.js`. Usan un lote de candidatas
  `{ laterales: true }`: semillas 1..10 en los 9 tamaños de la matriz, filtradas `!m.fallo` y calculadas una vez
  arriba, como `CANDIDATAS`.
  - `los laterales van pegados a su pared y solo donde no hay órbita`:
    - como mucho uno por pared;
    - el izquierdo con `espejo: false` y `pos[0] === medidas.paredIzq`;
    - el derecho con `espejo: true` y `pos[0] === medidas.caraLanzador`;
    - ninguno en un lado con `m.orbitas[lado]`;
    - en el lote hay mesas con dos.
  - `cada lateral es fuente de un tiro con cadena`:
    - existe `k` con `m.tiros[k].flipper === id + ':lat'`;
    - `0 < d < L`;
    - una cadena con `tiro === k` y `fuente === id + ':lat'`;
    - el blanco tiene `y` mayor que el techo de la huella del lateral;
    - el blanco no es una órbita.
  - `el tiro de un lateral sale de su pala`: la primera mesa del lote con lateral que pasa `generador.probar`
    tiene `p.tiros[k].ok` para el tiro del lateral.
  - `disparo pulsa todos los flippers de su mando`:
    - en una mesa con lateral izquierdo, espiar `pulsar` de los flippers de `e.porMando.izq`;
    - `PB.genPrueba.probarTiro` de un tiro con `flipper === 'izq'` los pulsa a los dos (true y después false).
  - `ningún pasillo de tiro cruza un lateral`: para cada tiro de abajo, `pasilloTapado` no da el lateral. Se
    comprueba directamente: ningún segmento del pasillo corta la huella del lateral
    (`geom.capsulaCortaPoligono`). Si el pasillo no se guarda en la mesa, se comprueba con la traza del rayo
    `d` del abanico hasta la boca.
  - `sin laterales la ronda sigue como antes` (Review Focus 5):
    - `candidata(…, { laterales: false })` nunca tiene `flipper_lateral`;
    - en 1.25×1.50 (casi siempre con órbitas) `generar` da mesas válidas;
    - `generador.minima(1, 1, B)` no tiene laterales.
  - `la generación con laterales es determinista`: dos `generar({ fx: 1.25, fy: 1.25, semilla: 7, biblioteca: B })`
    dan el mismo JSON.
  - `VERSION es 3`.

- [ ] **Paso 2: comprobar que fallan.**
  Ejecutar `node --test tests/generador.test.js`. Se espera que fallen las pruebas nuevas.

- [ ] **Paso 3: implementar en `src/generador.js`.**
  - `TOPES.flipper_lateral = 2`, `const P_LATERALES = 0.85` e `INTENTOS_LATERAL` (alturas por pared; empezar
    por 8). Comentarios «a medir en la tarea 6».
  - `tiroDesde(c, { reserva = false } = {})`: pasa `reserva` a la fuente `f`, para que `propuesta()` respete
    `reservado()`. El flipper superior la llama como hoy, sin opción.
  - Paso nuevo tras el bucle de tiros, solo si `puede('flipper_lateral')` y `opciones.laterales !== false` y
    (`opciones.laterales === true` o `r.siguiente() < P_LATERALES`). Para cada lado, en orden
    `r.elegir([['izq','der'],['der','izq']])`, si `!orbitas[lado]`:
    - probar hasta `INTENTOS_LATERAL` alturas `y = r.entre(tirosF[0] + margen, tirosF[1] − alto de la huella)`;
    - para cada una, `ins` pegada a su pared y `c = colocar(ins)`;
    - exigir `huellaValida(c, { pegada: true })` y `libreDeTramos(c)`;
    - añadir `instancias`, `colocados` y `cuenta`;
    - `tiroDesde(c, { reserva: true }) >= 0`; si no, deshacer (quitar de `instancias`, `colocados` y `cuenta`)
      y seguir.
  - `VERSION = 3`. Al principio de la cabecera, un párrafo «v3» que remita al diseño.

- [ ] **Paso 4: en `src/gen_cadenas.js`,** en el bucle de receptores de `opciones()`, saltar
  `id === 'flipper_lateral'`. Los laterales solo los coloca el paso de pared.

- [ ] **Paso 5: en `src/gen_prueba.js`, `disparo`.**
  Con `const mando = e.porMando[f.mando] || [f]`, pulsar `true` todos al empezar y `false` todos en `k === 30`.
  Comentario: así se dispara como en el juego (`juego.js:48`), y también con el flipper superior.

- [ ] **Paso 6: comprobar.**
  - `node --test tests/generador.test.js` en verde.
  - `node --test "tests/*.test.js"` en verde.
  - Si alguna prueba de frecuencia de antes (entregas, desvíos, cruces, flipper superior) cae por los laterales,
    se ajusta según la prioridad de las restricciones globales y se anota.
  - Commit en el shadow y una línea en `progress.md`.

### Tarea 3: rampas que acaban en un lateral y regla de llegada

**Ficheros:**
- Modificar: `src/gen_cadenas.js`: `PESO` (≈78), `marca`/`vuelve` (≈181), `opciones` (≈208), `seguir`
  (≈227) y `aDestino` (≈235).
- Modificar: `src/generador.js`: `est` (≈653), que gana `lateralesLibres`.
- Modificar: `src/gen_prueba.js`: `seguidor` (≈66) y la exportación.
- Modificar: `src/reglas.js`: `llega` (≈305).
- Pruebas: `tests/generador.test.js` y `tests/reglas.test.js`.

**Interfaces:**
- Consume: la tarea 2 (instancias de laterales y sus tiros).
- Produce:
  - `PB.genCadenas.PESO.lateral` (3);
  - `est.lateralesLibres`: ids de laterales con la llegada libre, que se restaura con `marca`/`vuelve`;
  - cola de cadena `{ pasos: [tramo, idLateral], destino: { instancia: idLateral, puerto: 'llegada_alta' } }`;
  - `PB.genPrueba.NODOS_LLEGADA = { zona_sup: 'quieta', zona_lat: 'pasa' }`.

- [ ] **Paso 1: escribir las pruebas que fallan.**
  - `generador.test.js`, `hay rampas que acaban en un lateral`: en el lote `{ laterales: true }` hay al menos
    una cadena con `destino.instancia` de un lateral y `destino.puerto === 'llegada_alta'`. Ninguna acaba en el
    lateral que es fuente de su tiro (`cad.fuente !== destino.instancia + ':lat'`). Cada lateral recibe como
    mucho una.
  - `generador.test.js`, `la prueba ve la bola llegar al lateral`:
    - la primera mesa del lote con una cadena a un lateral pasa `generador.probar`;
    - con `ciega('flipper_lateral', …)`, que renombra `zona_lat` a `otra_zona_lat`, `probar` falla con motivo
      `'tiro ' + instancia del blanco de ese tiro`;
    - es el mismo patrón que la prueba del flipper superior (`generador.test.js:504`).
  - `reglas.test.js`, `una cadena que acaba en un lateral se cierra con su zona_lat`: con el patrón de las
    pruebas de cadenas que ya hay, un reto de clase `cadena` con destino `{ instancia: 'flipper_lateral_1',
    puerto: 'llegada_alta' }` se cumple con el evento `{ tipo: 'paso', instancia: 'flipper_lateral_1', nodo:
    'zona_lat' }` y no con `nodo: 'otra'`.

- [ ] **Paso 2: comprobar que fallan.**
  Ejecutar `node --test tests/generador.test.js tests/reglas.test.js`.

- [ ] **Paso 3: implementar `gen_cadenas.js`.**
  - `PESO.lateral = 3`.
  - `lateralesLibres` en `marca`/`vuelve`, igual que `altosLibres`.
  - `opciones(sal, nInter, vel, k)`: `seguir` le pasa `k`. Si la salida no es llana, añade
    `{ tipo: 'lateral', instancia, peso: PESO.lateral }` por cada id libre cuyo tiro `k` no salga de él.
  - `aDestino`, para `tipo 'lateral'`:
    - el tramo es `rampaAPuerto(ctx, origen, sal, Object.assign({ instancia }, puertoDe(c, 'llegada_alta')), ztop)`;
    - la cola es la de las interfaces;
    - se usa el mismo `est.cumple`;
    - si sale bien, el id se quita de `lateralesLibres`.
  - En `generador.js`, `est.lateralesLibres` son los ids de los laterales colocados en la tarea 2.

- [ ] **Paso 4: implementar la llegada.**
  - En `gen_prueba.js`, dentro de `seguidor`, `llega` acepta para `D.instancia ≠ 'zb'` cualquier `nodo` que
    esté en `NODOS_LLEGADA`.
  - Si el nodo es `'pasa'`, llega en cuanto `PB.fisica.alAlcance(pala, bola.p)` se cumple en algún paso antes de
    `T_DESTINO` desde el sensor, y falla si no. Si es `'quieta'`, se queda como hoy.
  - Se exporta `NODOS_LLEGADA`.
  - En `reglas.js`, `llega` usa `nodo in PB.genPrueba.NODOS_LLEGADA` en vez de `=== 'zona_sup'`.

- [ ] **Paso 5: comprobar.**
  `node --test "tests/*.test.js"` en verde. Después, commit en el shadow y una línea en `progress.md`.

### Tarea 4: juego, retos, luces y vista con laterales

Lo más probable es que solo haga falta escribir pruebas (§7.6: todo esto es genérico). Si alguna falla, se
arregla en el fichero que toque.

**Ficheros:**
- Pruebas: `tests/juego.test.js`, `tests/retos.test.js`, `tests/luces.test.js`.
- Modificar: `tests/navegador/comprobar.mjs`, en el bloque del mando del flipper superior (≈262-285).
- Posibles: `src/juego.js`, `src/retos.js`, `src/luces.js`, `src/montaje.js`, `jugar.html`.

**Interfaces:**
- Consume: una mesa del lote `{ laterales: true }` de la tarea 2 que pasa `probar` y tiene un lateral en cada
  pared.

- [ ] **Paso 1: escribir las pruebas.**
  - `juego.test.js`, `el mando izquierdo mueve el flipper de abajo y el lateral`: `juego.pulsar('izq')` sube
    los flippers `zb:izq` y `<lateral izq>:lat` y no los `der`. Lo mismo con `der`.
  - `juego.test.js`, `una bola quieta al alcance de un lateral no es un atasco`: con el patrón de la prueba de
    atasco del flipper superior.
  - `retos.test.js`, `los tiros de un lateral suman dificultad y dan combos verificados`:
    - en el plan de esa mesa, el tiro de un lateral tiene `dificultad >=` la que tendría con `flipper: 'izq'`
      más 1, hasta 5;
    - si una cadena acaba en un lateral, `listaRetos` tiene algún combo con ventana `VENTANA_VERIFICADA`
      (6);
    - `maldito` no usa nunca un tiro de lateral.
  - `luces.test.js`, `las luces de una mesa con laterales`: `colocar` no lanza y da flechas para el tiro de cada
    lateral (al menos la flecha grande sola).
  - `comprobar.mjs`, el modo `jugar`:
    - si la mesa trae laterales, la tecla de su lado gira el nodo `anim_flipper_lat` de cada uno, como hoy con
      el superior;
    - el guion elige la mesa con laterales con `?codigo=`, o con el mismo mecanismo que usa hoy para el
      flipper superior.

- [ ] **Paso 2: ejecutar.**
  - `node --test tests/juego.test.js tests/retos.test.js tests/luces.test.js`.
  - `node tests/navegador/comprobar.mjs file://$PWD/jugar.html jugar`.
  - `node tests/navegador/comprobar.mjs file://$PWD/jugar.html partida`.
  - Se arregla lo que falle.

- [ ] **Paso 3: comprobar.**
  `node --test "tests/*.test.js"` en verde. Después, commit en el shadow y una línea en `progress.md`.

### Tarea 5: rendimiento de la prueba

**Ficheros:**
- Modificar: `src/gen_prueba.js` o `src/generador.js`, donde diga el perfil.
- Pruebas: `tests/generador.test.js`.

- [ ] **Paso 1: medir.**
  - `node --cpu-prof` sobre un guion del scratchpad que genere las 3 mesas más lentas de la matriz actual
    (1.50×1.25 y 1.50×1.50, semillas 1..20).
  - Anotar en `progress.md` la mediana y el máximo, y los 3 puntos más caros.

- [ ] **Paso 2: escribir la prueba de equivalencia,** `optimizar la prueba no cambia su resultado`:
  - antes de tocar nada, guardar en `tests/fixtures/prueba_v3.json` el `generador.probar(m, B)` de 12
    candidatas;
  - son las semillas 1..4 en 1.00×1.00, 1.25×1.25 y 1.50×1.50, con `{ laterales: true }`;
  - lo que se guarda: `ok`, `motivo`, `lanzamientos` y el `ok` de cada tiro;
  - la prueba compara con ese fichero.

- [ ] **Paso 3: optimizar** el punto más caro sin cambiar lo que se comprueba. Candidatos:
  - no volver a ensamblar el mundo entre disparos si `preparar()` basta;
  - no repetir los disparos `d ± 0.005` cuando el primero ya llegó.

  Una optimización que cambie un resultado del fichero no vale.

- [ ] **Paso 4: comprobar.**
  - La prueba de equivalencia y la batería en verde.
  - Volver a medir y anotar el antes y el después en `progress.md`.
  - Si no se gana más del 10 %, se deja anotado y se sigue: el tope ya es de 4 s.
  - Commit en el shadow.

### Tarea 6: matriz y ajuste de frecuencias

**Ficheros:**
- Modificar: `tests/matriz.lento.js`, `src/generador.js` (cabecera con los valores medidos y
  `P_LATERALES`/`INTENTOS_LATERAL`), `src/gen_cadenas.js` (`PESO.lateral`) y `src/gen_prueba.js` (la medida
  `alAlcance` de los lanzamientos).

- [ ] **Paso 1: ampliar la matriz.**
  - `flipper_lateral` entra en `NUEVOS`, con columna `lat.`: ≥ 10 % y en ningún tamaño en todas.
  - Columnas nuevas por tamaño:
    - `pared` = paredes con lateral / paredes sin órbita;
    - `pareja` = mesas con dos / mesas sin órbitas, y cuántas son esas mesas;
    - `rampa→lat` = mesas con una cadena que acaba en un lateral;
    - `libre` = mediana, entre los laterales de ese tamaño, de la fracción de los 20 lanzamientos que pasan al
      alcance de su pala (§7.5).
  - Para medir `libre`, `pasos()` de `src/gen_prueba.js` añade `res.lanzamientos.alAlcance = { '<inst>:lat': n }`.
    En cada lanzamiento, cada pala de un `flipper_lateral` cuenta como mucho una vez si
    `PB.fisica.alAlcance(f, p)` se cumple en algún paso. Es una medida, no un filtro: no cambia `ok`.
  - Afirmaciones nuevas:
    - `pared ≥ 0.6` en cada tamaño;
    - `pareja ≥ 0.5` en los tamaños con ≥ 5 de 20 mesas sin órbitas;
    - máximo de tiempo `<= 4.0`;
    - el comentario de cabecera cambia «≤ 3 s» por «≤ 4 s (decisión del usuario, 2026-12-15)».

- [ ] **Paso 2: ejecutar** `node --test tests/matriz.lento.js` (≈4–6 min) y guardar la tabla en
  `progress.md`.

- [ ] **Paso 3: ajustar** `P_LATERALES`, `INTENTOS_LATERAL` y `PESO.lateral` hasta cumplir todo. La prioridad
  es la de las restricciones globales.
  - Si el tiempo no cabe ni con `INTENTOS_LATERAL` bajo, parar y avisar con las cifras: no se sube el tope.
  - Si `libre` < 0.10 en algún tamaño, se revisan la guía o el rango de alturas del lateral (tareas 1 y 2) antes
    de cerrar, con las cifras en `progress.md`.
  - Si `pared` no llega al 60 % en las mesas ×1 porque faltan blancos (los registros dicen «ningún blanco»),
    es el plan B de §7.5. **No se hace sin preguntar al usuario.**

- [ ] **Paso 4: escribir los valores finales** en la cabecera de `src/generador.js`: frecuencias, tiempos y
  cómo se midieron. Batería y matriz en verde. Commit en el shadow.

### Tarea 6b: blancos compartidos en el generador (plan B, decidido por el usuario el 2026-12-15)

**Por qué:** en la tarea 6 la pareja salió en 6 de 180 mesas y al menos un lateral en 87 de 180. Cada lateral pide un
blanco nuevo y no queda sitio para dos más. Desde ahora el tiro de un lateral **puede apuntar a un blanco que ya está
en la mesa** (rampa, scoop o portal, con su spinner delante si lo tiene). Nunca a una órbita.

**Ficheros:** `src/generador.js`, `src/gen_cadenas.js`, `tests/generador.test.js`, `tests/gen_cadenas*.test.js` si hace
falta. `src/gen_prueba.js` solo si una cadena compartida lo exige. Retos, reglas y luces son de la tarea 6c.

**Qué es un tiro compartido** (contrato para la 6c): una entrada más de `mesa.tiros`, `{ instancia, puerto, flipper, d }`,
con la misma `instancia` y el mismo `puerto` que un tiro anterior y con `flipper: '<lateral>:lat'`. No lleva campos
nuevos: compartir se deduce de que dos tiros tienen la misma `instancia`. Sus cadenas son entradas propias de
`mesa.cadenas` (`tiro` y `fuente` suyos) con los mismos `pasos`, `destino` y `rama` que las del primer tiro a ese
blanco. No hay dos tiros con la misma pareja (flipper, instancia).

**Cuándo vale:**
- algún rayo del abanico del lateral entra en la boca: pasa a menos de `ancho/2` del puerto, con la dirección dentro de
  su cono y la velocidad ≥ `vel_tiro` (con spinner, las mismas cuentas que `propuesta`);
- el pasillo, que empieza en la bola apoyada en la pala, está libre (`pasilloTapado`, sin contar ni el lateral ni el
  propio blanco), y queda en `pasillos` como el de los demás tiros;
- la física cumple sus cadenas desde el lateral, como las de los demás tiros;
- ninguna cadena de ese blanco acaba en un lateral que sea fuente de un tiro a ese mismo blanco (§7.4, ampliada).

- [ ] **Paso 1: prototipo y medida, en una copia** (en tu scratchpad, nunca en el proyecto). Matriz entera (9 tamaños ×
  semillas 1..20, `generar` + `probar`) con cuatro variantes:
  - `N`: lo que hay en el proyecto (solo blancos nuevos), como referencia;
  - `NC`: primero un blanco nuevo; si en ninguna altura sale, uno compartido;
  - `CN`: primero compartido; si en ninguna altura sale, uno nuevo;
  - `C`: solo compartidos.

  Por variante y tamaño: `pared`, `pareja`, mesas con algún lateral, calles, cruce, desvío, flipper superior, boca,
  `rampa→lat`, `libre` por lado (izquierdo y derecho), mediana y máximo de tiempo, y candidatas fallidas con su motivo.
  Por variante: cuántos tiros de laterales son compartidos, a qué tipo de blanco, y cuántos se pierden por cada
  comprobación (rayo, cono, velocidad, pasillo, cadena).
  Escribe la tabla en el informe con tu recomendación y **para con NEEDS_CONTEXT**: el controlador elige la variante.
- [ ] **Paso 2: pruebas primero** (TDD), buscando mesas por propiedad y no por código:
  - hay tiros compartidos en el lote, y cada uno cumple el contrato de arriba;
  - ningún tiro compartido apunta a una órbita ni repite (flipper, instancia);
  - cada cadena de un tiro compartido tiene los mismos `pasos`, `destino` y `rama` que las del primer tiro al blanco;
  - ninguna cadena de un blanco acaba en un lateral que le tira;
  - las mesas del lote con tiros compartidos pasan `probar`, y el tiro compartido se prueba desde su pala;
  - si un lateral se quita al volver atrás, no queda rastro suyo (tiros, velocidades, pasillos, acoples, cuentas);
  - mismo `{ fx, fy, semilla }` → misma mesa.
- **Variante elegida por el controlador tras el paso 1: `RN` con 60 intentos por pared** (task-6b-report.md). Las cuatro del
  brief casi no ganaban nada (pareja 1–10 de 180) y `RN` da 26 de 180, con algún lateral en 122. Concreta lo de arriba así:
  - antes de buscar un blanco nuevo, se mueve un blanco de abajo ya sorteado (clase `captura`, sin spinner delante y con un
    solo tiro) al cruce de un rayo de su flipper de abajo con uno del lateral, y se comparte;
  - el blanco movido conserva módulo e id, y su tiro de abajo puede cambiar de flipper y de `d`;
  - se comprueban huellas, los dos pasillos y los dos tiros con la física antes de aceptarlo. Si algo falla, todo queda como
    estaba: instancia, colocado, tiro, velocidad, pasillo y cuentas;
  - si no sale en 60 intentos, blanco nuevo como hoy;
  - las rampas no se comparten (los rayos se cruzan a ≥ 40.7° y su cono es de 40°), así que no hace falta nada para dos
    velocidades ni para quitar laterales después.
  - Pruebas de más: el blanco movido sigue siendo válido (huella, zona, giro de su ficha, cono de los dos rayos); no quedan
    pasillos viejos del sitio anterior; si el intento falla no cambia nada; y nunca se mueve un blanco con spinner, con cadena
    ni con dos tiros.
- [ ] **Paso 3: implementar la variante elegida** y pasar la batería completa. Los números nuevos, con su medida al lado.
  No hace falta la matriz en verde: se ajusta en la 6d.

### Tarea 6c: retos, reglas y luces con blancos compartidos

**Ficheros:** `src/retos.js`, `src/reglas.js`, `src/luces.js`, `jugar.html`, y sus pruebas.

Dos tiros con la misma `instancia` son **un solo blanco** con dos formas de llegar a él. La física no dice qué flipper
golpeó la bola, así que para puntos, retos y lámparas cuenta el blanco y no el flipper.

- [ ] **Paso 1: pruebas y código de `retos.js`.**
  - Los tiros al mismo blanco llevan el mismo `nombre`, y el recuento para poner lado y altura es de blancos.
    La `dificultad` sigue siendo la de cada tiro.
  - La dificultad cuenta también los rayos que cruzan la boca antes de los 0.08 s: cada rayo del abanico lleva `previa`,
    7 puntos `[x, y, vx, vy]` de 0.01 a 0.07 s en las coordenadas de `traza`. `rayosDeFlipper` tiene que trasladarla como
    hace con `traza`, y `rayoPasa` mirarla. Sin eso, 17 de 119 tiros compartidos salían con un solo rayo. Los tiros de los
    flippers de abajo no cambian de dificultad (prueba de equivalencia).
  - En `listaRetos`, cada blanco entra una vez, con su tiro de menor k. Los combos y los rituales no repiten blanco por
    usar dos tiros distintos suyos. `n = min(6, blancos + 1)`.
  - Un combo está `verificado` si la cadena del primero deja la bola en **cualquiera** de los flippers que tiran al
    segundo blanco. Es lo que hace útil al lateral: una rampa que acaba en él y su tiro al blanco.
  - La regla de flippers distintos en los combos mira los conjuntos de flippers de los dos blancos.
  - Sin tiros compartidos, `preparar` da exactamente lo mismo que antes (prueba de equivalencia con las mesas de
    `tests/fixtures/prueba_v3.json`, guardando el resultado anterior antes de tocar nada).
- [ ] **Paso 2: `reglas.js`.** Las flechas de los tiros al mismo blanco llevan siempre el mismo estado (reto, altar y
  modo final). Acertar el blanco suma una sola vez, con la dificultad de su tiro de menor k, como hoy. En el modo final
  el blanco cuenta una vez, también en el marcador de `jugar.html` («Acierta todos los tiros: a/b» cuenta blancos).
- [ ] **Paso 3: `luces.js`.** Una sola flecha de suelo por blanco, la del tiro de menor k. El fogonazo del acierto sigue
  encendiéndola. Nada se dibuja dos veces en el mismo sitio.
- [ ] **Prueba con física** (`tests/reglas_fisica.test.js`): una mesa con un tiro compartido, jugada desde los dos
  flippers. Acertar el blanco desde cualquiera de los dos cumple el paso del reto y suma una vez. Cubre también el caso de
  que el altar y el tiro maldito caigan en el mismo blanco: hoy la prueba descarta esas mesas al elegir.
- [ ] **Paso 4:** batería completa y los guiones de navegador `jugar` y `partida` en una mesa con un tiro compartido, con
  una captura en la carpeta del plan.

### Tarea 6d: lateral derecho en juego libre y ajuste final de la matriz

**Ficheros:** `src/generador.js`, `src/gen_cadenas.js` (solo `PESO` y cómo se elige), `tests/matriz.lento.js`,
`tests/generador.test.js` y las pruebas que citen una mesa por código.

- [ ] **Paso 1: `libre` del lateral derecho** (§7.5). En las mesas de 1.00 y 1.25 de ancho casi ningún lanzamiento pasa
  al alcance de su pala. Medir por qué (por dónde bajan los lanzamientos, y también las bolas que suben desde los flippers
  de abajo y vuelven, que los lanzamientos no cuentan) y probar la altura y la guía. Si se puede llegar a 0.10, se hace.
  Si no, se deja escrito con las cifras que el derecho se alimenta de rampas y rebotes.
- [ ] **Flipper de abajo sin blanco:** al mover un blanco, su tiro puede cambiar de flipper de abajo, y nada impide que
  uno se quede sin ninguno (no pasa en 478 mesas medidas). Si se suben los intentos de compartir, se vuelve a medir.
- [ ] **Paso 2: prioridad** (§4). Calles, cruce, flipper superior, desvío y boca vuelven a su mínimo del 10 %: ceden los
  laterales, con una probabilidad por tamaño si hace falta. Para decidirlo se miden 40 semillas en los tamaños justos.
- [ ] **Paso 3: objetivos por tamaño.** Donde §2 se cumple, se queda. Donde no cabe ni con blancos compartidos, la matriz
  lleva un mínimo propio de ese tamaño, por debajo de lo medido, con el motivo al lado (en 1.50×1.00 no cabe ninguno).
  Nunca se baja un objetivo que se cumple ni se suben los topes de tiempo.
- [ ] **Paso 4:** valores finales en la cabecera de `src/generador.js` (lo que pedía el paso 4 de la tarea 6). Batería y
  matriz en verde, y la tabla final en el informe.

**Decidido tras el paso 1** (medidas en `task-6d-report.md`; manda sobre lo de arriba donde choque):

- **El lateral derecho no se toca:** ni módulo, ni guía, ni altura, ni franjas. `libre` es 0 por la órbita de la izquierda,
  y en partidas simuladas el derecho recibe la bola tanto como el izquierdo (26 % y 27 % de las vueltas). Se escribe en el
  comentario de la columna `libre` de la matriz y en el generador. La columna se queda, como dato y sin aserción.
- **`P_LATERALES` por tamaño:** 0.95 en general; 0.7 en 1.25×1.00 (fx de 1.2 a 1.4 y fy < 1.2), por el cruce (§4); **1 en
  1.50×1.25**, porque ahí con 1 se cumple el 60 % de paredes de §2 (62 %) y con 0.95 no (58 %), y aun así el 9 % de las mesas
  sale sin laterales.
- **`PESO.cruza`** 15 donde no cabe la boca y 5 donde cabe. **`PESO.intermedio`** 6.
- **`CABE.flipper_lateral`:** fx < 1.45 o fy ≥ 1.05.
- **No** se cuenta como cruce un alambre que acaba en un lateral: eso cambiaría lo que mide la matriz.
- **Matriz, frecuencias:** escalones 20 → 40 → 60 → 100 → 200 semillas, solo en el tamaño con una casilla justa. Verde en
  cuanto la pieza lleva el 10 % más 2 mesas; con 200 decide el 10 % justo (menos de 20 de 200 es rojo). «En todas» solo es
  rojo si sale también en todas las añadidas.
- **Matriz, objetivos de los laterales:** se deciden con un número fijo de semillas por tamaño, no parando al llegar. 20 donde
  lo medido supera el objetivo en 15 puntos o más; 100 donde hay mínimo propio o menos margen; 200 en las paredes de 1.50×1.25.
  Mínimos propios (paredes | pareja): 1.25×1.00 30 | 12 %; 1.25×1.25 60 (§2) | 35 %; 1.50×1.25 60 (§2) | 20 %; 1.50×1.50 33 |
  8 %; 1.50×1.00 no cabe. El resto, §2 (60 | 50 %). Cada mínimo propio lleva al lado lo medido y el motivo.
- **Las semillas añadidas** pasan las mismas comprobaciones que las 20 primeras: válida, no mínima, sin bola dentro de un
  sólido, tiros conservados y máximo ≤ 4 s. La mediana de tiempo se mide sobre las 180 de siempre.
- Si con el código final algo queda en rojo, no se mueve un umbral: se para y se trae la cifra.

### Tarea 7: cierre

- [ ] **Paso 1: actualizar los documentos.**
  - `README.md`: el módulo nuevo, la v3 y el tope de 4 s.
  - §8/«Lo que quedó» del diseño con lo medido.
  - Memoria del proyecto (`pinball-project.md`) con el estado.

- [ ] **Paso 2: comprobación final.**
  - `node --test "tests/*.test.js"`.
  - `node --test tests/matriz.lento.js`.
  - Los tres guiones de navegador (`jugar`, `partida`, `modulos`).
  - Una captura de una mesa con los dos laterales en `.superpowers/sdd/2026-12-15-flippers-laterales/`.

- [ ] **Paso 3: republicar los dos artefactos privados** con los slugs de la memoria `pinball-project`:
  - el juego: `index.html` = `jugar.html` + `build/modules-lib.js` + los 17 `src/*.js`;
  - el catálogo: `index.html` = `modulos.html` + `src/geom.js`, `norma.js`, `montaje.js` + `build/modules-lib.js`;
  - en los dos, `list_files` antes de `publish_files`.
