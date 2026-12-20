# Travesías encadenadas y módulos nuevos — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** Las mesas generadas encadenan travesías (rampa → desvío → boca del monstruo, flipper
superior con tiros propios, calles superiores, spinner, alambres que cruzan) con 7 módulos nuevos, y la
prueba sin dibujar sigue cada cadena entera.

**Arquitectura:**
- La norma sube a v2: módulos en el aire, macizos, flippers con mando, activos `desvio` y `spinner`,
  puertos `final`. Las fichas v1 siguen valiendo.
- El generador se divide en tres ficheros y pasa a v2: además de parejas de puertos, construye cadenas
  (grafo dirigido sin ciclos) y las describe en `mesa.cadenas`.
- La física añade la paleta del desvío y el spinner; el juego mueve los flippers por mando.

**Tecnología:** la de la etapa anterior: Sculta 0.4.6 (`vendor/sculta/target/release/sculta`),
Python 3.12, Node 22 (`node --test`), three.js 0.170.0 por CDN, Chrome sin ventana.

**Diseño:** `docs/superpowers/specs/2026-12-11-travesias-design.md` (aquí «§n»), que continúa
`docs/superpowers/specs/2026-12-11-norma-modular-design.md` («v1 §n»). Lee los dos antes de empezar.

## Restricciones globales

- **No modificar** `pinball.sculta`, `build.sh`, `index.html` ni `piezas.html`. Los módulos nuevos copian
  a su `.sculta` los helpers (líneas 9–31 de `pinball.sculta`) y la geometría de los nodos que imitan.
- **Sin git**: cada tarea termina con `node --test "tests/*.test.js"` en verde; el ledger está en
  `.superpowers/sdd/2026-12-11-travesias/progress.md`.
- **Scripts clásicos** con la cabecera y el pie de siempre (ver `src/fisica.js`); nada de three.js fuera
  de `src/montaje.js` y las páginas; `file://` debe funcionar (sin `import` local, workers ni `fetch`).
- **Orden de carga** en las páginas y en Node: `rng, geom, norma, fisica, macizos, marco, tramos,
  ensamblar, gen_trazados, gen_prueba, generador, juego, montaje`.
- **Constantes que no cambian**: `R_BOLA 0.0135`, `CRISTAL 0.162`, `ALTURA_LIMITE 0.135`,
  `MARGEN_BOLA 0.032`, pendiente 6.5°, paso físico 1/1200 s, `DT_MAX 0.05`, reglas de tramo
  `PB.tramos.REGLAS`.
- **Versiones**: `PB.norma.VERSION = 2` (acepta fichas con `norma` 1 o 2); `PB.generador.VERSION = 2`.
- **Presupuesto** (§8): generar una mesa, mediana ≤ 1 s y máximo ≤ 3 s en la matriz de 180 mesas. Si no
  cabe, se recorta en este orden y se anota en el ledger: cadenas de hasta 2 intermedios (en vez de 3),
  frecuencia mínima 10 % (en vez de 15 %), 20 lanzamientos (en vez de 30).
- **Determinismo**: nada en `src/` usa `Math.random` salvo `generar` con semilla vacía.
- **Módulos**: nunca se escalan; cada uno pasa `eval --strict` con `WT=ok NM=0` (memoria
  [[sculta-gotchas]]); se compilan con `python3 tools/build_modules.py --solo <id>`.
- **Puertos y procesos**: `ccres comprobar/reservar/liberar puerto:<n>` antes y después de abrir uno;
  detén solo los procesos que lances tú, por su PID.
- Textos de interfaz en español con tildes.

## Foco de revisión

1. **Bola retenida en el flipper superior** más de 5 s: no es un atasco, igual que en los de abajo.
   Prueba en la tarea 8.
2. **Desvío con bola rápida** (3 m/s): la paleta sigue alternando y la bola nunca la atraviesa. Pruebas
   en las tareas 3 y 9.
3. **Una mesa v1 guardada** (sin `cadenas` ni `acoples`, flippers sin `mando`) se sigue montando y
   jugando. Prueba en la tarea 4.
4. **Módulo en el aire reflejado**: apoyos, salidas y paleta se reflejan y las dos ramas siguen
   alternando. Pruebas en las tareas 2 y 9.
5. **Bola parada encima de una tapa o de un módulo en el aire**: rueda fuera y no se queda. Pruebas en
   las tareas 5 y 9.

---

### Tarea 1: Dividir el generador sin cambiar ninguna mesa

`ronda()` mide 370 líneas y esta etapa casi la duplica. Se separan los trazados y la prueba antes de
tocar nada.

**Ficheros:**
- Crear: `src/gen_trazados.js`, `src/gen_prueba.js`, `tests/fixtures/generador_v1.json`,
  `tests/gen_division.test.js`, `tools/foto_generador.js`
- Modificar: `src/generador.js`, `jugar.html` (scripts), `tests/generador.test.js` y
  `tests/matriz.lento.js` (lista de `cargar`)

**Interfaces:**
- Produce `PB.genTrazados = { tortuga, perfilRetorno, perfilCaida, conPerfil, largoXY, viaUtil,
  conCambio, rampaARetorno(ctx, c, sal, puerto, ztop), rampaACaida(ctx, c, sal), guiaOrbita(ctx, c, sal),
  bajadaOrbita(ctx, c, boca) }`, con `ctx = { M, med, zb, r, anota, pasillos, comprobar, interior }`.
- Produce `PB.genPrueba = { LANZAMIENTOS, T_TIRO, T_ENTREGA, DT, pasos(mesa, biblioteca), probar(mesa,
  biblioteca) }` (`pasos` es el generador que hoy se llama `pruebaPasos`).
- `PB.generador` mantiene su API (`probar` reexporta `PB.genPrueba.probar`).

- [ ] **Paso 1: foto del generador actual.** `tools/foto_generador.js` escribe en
  `tests/fixtures/generador_v1.json`, para `fx, fy ∈ {1, 1.25, 1.5}` y semillas `{1, 2}`, la salida de
  `candidata(fx, fy, s, B)` y `{ok, motivo}` de `probar`. Ejecútalo con el código sin tocar.
- [ ] **Paso 2: prueba.** `tests/gen_division.test.js`, «la división del generador no cambia ninguna
  mesa»: recalcula las 18 y exige `deepStrictEqual` con la foto. Pásala: verde con el código actual (es
  la red, no un RED; anótalo en el ledger).
- [ ] **Paso 3:** mueve los trazados y la prueba a sus ficheros, pasando el contexto en `ctx`. No cambies
  ningún número ni el orden de las llamadas a `r` (la semilla depende de él).
- [ ] **Paso 4:** `node --test "tests/*.test.js"` → todo verde, incluida la foto. `comprobar.mjs …
  jugar` → 0 (la página carga los scripts nuevos).

### Tarea 2: Norma v2 — validador y colocación

**Ficheros:** Modificar `src/norma.js`; pruebas en `tests/norma.test.js`.

**Interfaces:**
- `PB.norma`: `VERSION = 2`, `VERSIONES = [1, 2]`, `NIVELES = ['suelo', 'aire']`, `ACTIVOS` +=
  `'desvio', 'spinner'`, `EVENTOS` += `'cambio', 'giro'`.
- Ficha (todo opcional salvo lo dicho): `nivel`; si es `aire`, `z_base` (0 < z ≤ 0.135) y
  `apoyos: [{centro: [x, y], radio}]` (≥ 1); `macizos: [{poligono, alto}]`; en un puerto, `final: true`;
  en un flipper de norma 2, `mando: 'izq' | 'der'` (obligatorio).
- Activo `desvio`: `{tipo, id, a: [i…], b: [i…], cambia: [i…], inicial: 'a'|'b', nodo?}`: `a` y `b` son
  índices de muros, `cambia` de sensores.
- Activo `spinner`: `{tipo, colisionador: i (sensor), nodo, perdida?}` con `0 < perdida < 1`.
- `colocar()` añade: `nivel`, `zBase`, `apoyos: [{c, r}]`, `macizos: [{poligono (antihorario), alto,
  z0}]` (`z0 = zBase` en el aire, 0 en el suelo), `mando` en cada flipper (cambiado si hay espejo),
  `desvios: [{id: '<inst>:<id>', inicial}]`; los muros de un desvío llevan `desvio: {id, lado}`, sus
  sensores `desvio: {id, cambia: true}` y el sensor del spinner `activo: {tipo: 'spinner', perdida}`.
- Un macizo tiene **tapa** si, en su centroide y en cada vértice acercado un 30 % al centroide, hay un
  colisionador sólido a la altura del macizo: muro, cilindro o caja que lo contenga en `alto − 0.003`, o
  un triángulo de una `superficie` cuya proyección lo contenga con `|z − alto| ≤ 0.006`. Solo se
  comprueba si hay `info`.

- [ ] **Paso 1: pruebas** (todas fallan hoy):
  - «v2: las fichas v1 siguen valiendo» (las 6 de la biblioteca, sin cambios, `validarFicha` → `[]`);
  - «v2: un flipper de norma 2 sin mando no vale» (error que contiene `mando`);
  - «v2: un módulo en el aire necesita z_base y apoyos»;
  - «v2: un macizo sin tapa no vale» (ficha de prueba con un anillo de muros y `info.colTris` vacío) y
    «…con tapa sí» (añadiendo una caja que lo cubre);
  - «v2: un desvío con índices que no son muros o sensores no vale»;
  - «v2: colocar refleja mando, apoyos, macizos y desvío» (espejo: `mando` izq↔der, `apoyos[0].c[0]`
    cambia de signo, macizo antihorario, los muros `a` siguen marcados `lado: 'a'`).
- [ ] **Paso 2:** `node --test tests/norma.test.js` → fallan por lo que falta.
- [ ] **Paso 3:** implementa en `src/norma.js`.
- [ ] **Paso 4:** batería completa en verde.

### Tarea 3: Física — desvío y spinner

**Ficheros:** Modificar `src/fisica.js`; pruebas en `tests/fisica_activos.test.js`.

**Interfaces:**
- `m.anadirDesvio({id, inicial})` y `m.desvios[id] = {posicion}`. Un muro con `desvio` solo choca si
  `m.desvios[id].posicion === lado`. Al entrar en un sensor con `desvio.cambia`, la posición cambia y se
  emite `cambio` con `{posicion}` (la nueva).
- Sensor con `activo.tipo === 'spinner'`: al entrar, `v *= 1 − perdida` (por defecto
  `SPINNER.perdida = 0.04`) y se emite `giro` con `{vueltas: max(1, round(|v| · SPINNER.vueltasPorMs))}`,
  `SPINNER.vueltasPorMs = 4`, con `|v|` antes de frenar.
- Exporta `PB.fisica.SPINNER`.

- [ ] **Paso 1: pruebas:**
  - «desvío: alterna y la bola sigue la rama abierta»: pasillo en Y con dos ramas, paleta de muros `a`
    (cierra la rama derecha) y `b` (cierra la izquierda), un sensor `cambia` en cada rama. Tres bolas a
    1 m/s: van izquierda, derecha, izquierda; los `cambio` dan `b`, `a`, `b`.
  - «desvío: una bola a 3 m/s no atraviesa la paleta» (misma rama esperada).
  - «spinner: la bola pasa, pierde poco y gira más cuanto más rápida»: a 2 m/s y a 0.5 m/s cruza el
    sensor, sale por el otro lado con `|v| ≥ 0.9 ·` la de llegada, y `vueltas(2) > vueltas(0.5)`.
- [ ] **Paso 2:** fallan.
- [ ] **Paso 3:** implementa.
- [ ] **Paso 4:** batería completa en verde.

### Tarea 4: Flippers con mando y mesas v1

**Ficheros:** Modificar `modules/zona_baja/module.json` (norma 2, `mando` en cada flipper),
`src/ensamblar.js`, `src/juego.js`, `src/montaje.js` (claves de flipper), `jugar.html` (bucle de
flippers); pruebas en `tests/ensamblar.test.js` y `tests/juego.test.js`.

**Interfaces:**
- `ensamblado.flippers`: clave `f.id` si `f.instancia === 'zb'`; si no, `'<instancia>:<id>'`.
  `ensamblado.porMando = {izq: [flipper…], der: [flipper…]}`. `ensamblar.mundo` llama a
  `m.anadirDesvio` por cada `colocado.desvios`. Acepta mesas sin `acoples` ni `cadenas`.
- `juego.pulsar('izq'|'der', on)` mueve todos los flippers de `porMando[control]`.
- `montaje.escena(...).flippers` usa las mismas claves que `ensamblado.flippers`.

- [ ] **Paso 1: pruebas:**
  - «el mando mueve todos los flippers de su lado»: biblioteca de prueba con un módulo v2 de un flipper
    `mando: 'der'` colocado sin espejo y otro igual con espejo; `pulsar('der', true)` sube el de la zona
    baja derecha y el primero; el reflejado sube con `izq`.
  - «una mesa v1 guardada se monta y se juega»: copia a `tests/fixtures/mesa_v1.json` (fichero
    permanente; la foto de la tarea 1 se borra en la 10) la mesa 1.25×1.25 de semilla 1 de la foto, sin
    `acoples` ni `cadenas`: `juego.crear` no lanza y un lanzamiento llega a la zona baja.
- [ ] **Paso 2:** fallan.
- [ ] **Paso 3:** implementa; recompila `zona_baja`.
- [ ] **Paso 4:** batería completa en verde (incluida la foto de la tarea 1).

### Tarea 5: Macizos

**Ficheros:**
- Crear: `src/macizos.js`, `tests/macizos.test.js`
- Modificar: fichas de `zona_baja`, `bumper`, `diana`, `scoop_calavera` (campo `macizos`, y tapas donde
  falten); `src/gen_prueba.js` (el detector se construye con `Object.values(ensamblado.colocados)`); `tests/modulos.test.js` (la prueba «la zona baja es maciza» pasa a leer
  los macizos de las fichas, para todos los módulos que los tengan).

**Interfaces:**
- `PB.macizos.detector(colocados) → (p: [x, y, z]) → idInstancia | null`. Cierto si el centro de la bola
  está en el polígono y `z0 < p[2] < z0 + alto`. Filtra antes por cajas envolventes.
- `gen_prueba`: en tiros y lanzamientos, si el detector da una instancia, la prueba falla con
  `motivo = 'bola dentro de <instancia>'`.
- Macizos de `zona_baja`: los bloques (`[[-0.208, 0.0781], [-0.093, 0.017], [-0.12, 0], [-0.12, -0.065],
  [-0.208, -0.065]]` y su reflejo, `alto 0.04`) y las slings (`[[-0.172, 0.2], [-0.172, 0.091],
  [-0.1, 0.059]]` y su reflejo, `alto 0.04`, la altura de su tapa de plástico).

- [ ] **Paso 1: pruebas:**
  - «detector: dentro, encima y al lado» (un cuadrado de `alto 0.04`: el centro a z 0.02 → dentro; a
    0.04 + R → fuera; al lado → fuera);
  - «una bola soltada encima de cualquier macizo no se queda dentro y rueda fuera en 2 s» (para todos los
    módulos con macizos; 12 bolas por macizo con semilla fija, como la prueba actual);
  - «la prueba sin dibujar falla si la bola entra en un macizo»: biblioteca copiada con el macizo del
    `bumper` agrandado a un cuadrado de 0.2 × 0.2; `probar(minima(1, 1, B'))` falla con un motivo que
    empieza por `bola dentro de bumper_`; con la biblioteca real, `probar(minima(1, 1, B)).ok`.
- [ ] **Paso 2:** fallan.
- [ ] **Paso 3:** implementa y recompila los cuatro módulos.
- [ ] **Paso 4:** batería completa en verde. La foto de la tarea 1 puede cambiar solo en `probar` (la
  prueba es más estricta): si cambia, actualízala y anota en el ledger qué mesas y por qué.

### Tarea 6: Módulos `ojo_foso` y `portal`

**Ficheros:** Crear `modules/ojo_foso/{ojo_foso.sculta, module.json}` y
`modules/portal/{portal.sculta, module.json}`; pruebas en `tests/modulos.test.js`.

**Interfaces** (fichas de norma 2):
- `ojo_foso`: clase `obstaculo`, franjas `['tiros', 'alta']`, sin puertos, un activo `diana` sobre el
  colisionador sólido del pilar o el disco, nodo `anim_ojo` (ojo, iris y pupila, que la página girará
  hacia la bola), `macizos` con tapa. Geometría de `eye_*` (`pinball.sculta` 303–316) sin el foso.
- `portal`: clase `recorrido`, franjas `['tiros', 'alta']`, puertos `boca` (captura, entrada,
  `cono_tiro`) y `expulsion` (suelo, salida); sensor de captura con los valores de `scoop_calavera`
  (`retener 1`, `velocidad 1.6`); geometría de `gate_*` (`pinball.sculta` 205–211 y vecinas).

- [ ] **Paso 1: pruebas:** «ojo_foso válido», «el ojo avisa desde cualquier lado» (8 bolas hacia el
  centro desde 8 direcciones a 1 m/s: cada una da `golpe` con `instancia` del ojo y ninguna entra en un
  macizo), «portal válido», «el portal captura y expulsa» (como la prueba del scoop).
- [ ] **Paso 2:** fallan (no existen).
- [ ] **Paso 3:** modela, escribe las fichas y compila.
- [ ] **Paso 4:** batería completa en verde.

### Tarea 7: Módulos `spinner` y `calles_superiores`

**Ficheros:** Crear `modules/spinner/…` y `modules/calles_superiores/…`; pruebas en
`tests/modulos.test.js`.

**Interfaces:**
- `spinner`: clase `recorrido`, franjas `['tiros']`, puertos `entrada` (suelo, entrada, `cono_tiro`,
  `vel_tiro`) y `salida` (suelo, salida), pasillo de 0.046 entre dos postes, activo `spinner` con nodo
  `anim_spinner`. Geometría de `spinner`, `spinner_posts`, `spinner_axle` (418–422).
- `calles_superiores`: clase `recorrido`, franjas `['alta']`, puertos `entrada` (suelo, entrada, arriba,
  `dir [0, -1, 0]`) y `salida` (suelo, salida, abajo); tres calles de ancho útil ≥ 0.034 separadas por
  postes con goma; un sensor `paso` por calle, nodos `rodillo_0`, `rodillo_1`, `rodillo_2`, con
  insertos `anim_rodillo_k`. Diseño nuevo con `lens_*` y `arrows_lane` (438–442).

- [ ] **Paso 1: pruebas:** «spinner válido», «el spinner deja pasar la bola y gira» (bola en `entrada`
  hacia dentro a 1.5 m/s: llega más allá de `salida` y hay un `giro`), «calles_superiores válido», «cada
  calle avisa» (bola a 0.5 m/s hacia abajo sobre cada calle: el `paso` de su `rodillo_k` y sale por
  abajo).
- [ ] **Paso 2–4:** fallan; modela y compila; batería en verde.

### Tarea 8: Módulo `flipper_superior`

**Ficheros:** Crear `modules/flipper_superior/…`; modificar `src/juego.js` (zona de flippers); pruebas
en `tests/modulos.test.js` y `tests/juego.test.js`.

**Interfaces:**
- Ficha: clase `recorrido`, franjas `['tiros', 'alta']`, `espejable: true`; activo `flipper`
  `{id: 'sup', mando: 'der', L: 0.058, r0: 0.0105, r1: 0.006, alto: 0.022, nodo: 'anim_flipper_sup'}`
  (medidas de `flipper_upper`, línea 394; ángulos de reposo y arriba como el derecho de la zona baja);
  puertos `llegada` (suelo, entrada, `final: true`) y `llegada_alta` (alambre, entrada, `final: true`,
  `z 0.046`, como los retornos altos); sensor `paso` con nodo `zona_sup` sobre la pala.
- `juego`: la bola no está «libre» (no cuenta para el atasco) si está a menos de `L + 0.03` del pivote
  de cualquier flipper, no solo en la zona de los de abajo.

- [ ] **Paso 1: pruebas:** «flipper_superior válido»; «la llegada deja la bola en la pala» (bola en
  `llegada` hacia dentro a 0.3 m/s: `paso` de `zona_sup` en 2 s; lo mismo desde `llegada_alta`);
  «el flipper superior golpea con su mando» (con `pulsar('der')` la bola apoyada en la pala sale con
  `|v| > 1.5`); **foco 1:** «una bola retenida en el flipper superior no es un atasco» (8 s con el
  flipper arriba y la bola encima: sin `atasco`).
- [ ] **Paso 2–4:** fallan; implementa; batería en verde.

### Tarea 9: Módulos `desvio_rampa` (en el aire) y `boca_monstruo`

**Ficheros:** Crear `modules/desvio_rampa/…` y `modules/boca_monstruo/…`; pruebas en
`tests/modulos.test.js`.

**Interfaces:**
- `desvio_rampa`: clase `recorrido`, `nivel: 'aire'`, `z_base: 0.08`, franjas `['tiros', 'alta']`,
  `espejable: true`; puertos `entrada` (rampa, entrada, `z 0.08`) y `salida_a`, `salida_b` (rampa,
  salida, `z 0.08`, abiertas unos ±25° a cada lado); suelo de colisión `col_suelo` a `z_base` con
  paredes como `PB.tramos.PERFIL_RAMPA`; paleta `anim_paleta` con activo `desvio` (`id 'paleta'`,
  `inicial 'a'`, sensores `cambia` justo pasada la paleta en cada salida, con nodos `salida_a` y
  `salida_b`); dos o más `apoyos`; plástico
  rojo como `_ramp_u`.
- `boca_monstruo`: clase `recorrido`, nivel suelo, franjas `['tiros', 'alta']`; puertos `entrada_alta`
  (alambre, entrada, `z 0.046`) y `expulsion` (suelo, salida); sensor de captura en la boca
  (`retener 1`, `velocidad 1.4`, puerto `expulsion`); geometría de `monster_*` (235–250); `macizos` de
  la cabeza con tapa.

- [ ] **Paso 1: pruebas:**
  - «desvio_rampa válido»; «el desvío alterna las salidas» (dos bolas desde `entrada` a 1 m/s: la
    primera pasa el sensor de `salida_a`, la segunda el de `salida_b`); **foco 2:** lo mismo a 3 m/s;
    **foco 4:** lo mismo con el módulo reflejado;
  - **foco 5:** «una bola parada sobre el desvío rueda fuera» (en reposo sobre `col_suelo`, en 3 s sale
    por una salida o la entrada);
  - «boca_monstruo válida»; «la boca recibe por su entrada alta y escupe» (bola en `entrada_alta` a
    0.5 m/s: `captura` y luego `expulsion`, y la bola rueda en el suelo en el sentido de `expulsion`).
- [ ] **Paso 2–4:** fallan; modela y compila; batería en verde.

### Tarea 10: Generador v2 — cadenas y trazado a puertos

**Ficheros:** Modificar `src/generador.js`, `src/gen_trazados.js`; borrar
`tests/gen_division.test.js` y la foto (anótalo: la v2 cambia las mesas a propósito); pruebas en
`tests/generador.test.js`.

**Interfaces:**
- `VERSION = 2`. Mesa v2 = la v1 más `norma: 2`, `acoples: [{desde, hasta}]` (puertos unidos sin
  tramo, para el spinner) y `cadenas: [{tiro: k, fuente, rama?: 'a'|'b', pasos: [id…], destino}]`.
  `pasos` alterna instancias y tramos (o acoples) en el orden de la bola. `destino`:
  `{instancia, puerto}` (puerto `final`), `{caida: [x, y]}`, `{expulsion: instancia}` o
  `{libre: instancia | 'arco'}`.
- `PB.genTrazados.rampaAPuerto(ctx, c, sal, T, ztop)`: tramo de rampa desde `sal` hasta el puerto de
  entrada elevada `T` (de un módulo ya colocado), con el perfil de altura acotado de la v1 que termina
  plano a `T.pos[2]`, y `cambio` a alambre si `T.tipo === 'alambre'`.
- Constructor de cadenas: desde la salida de cada blanco elige un destino final de la v1 o un receptor
  (`desvio_rampa`, `boca_monstruo`, `flipper_superior` por `llegada_alta`), lo coloca (huella en su
  franja; si es `aire`, sus apoyos como huella en el suelo y su huella contra tramos y otros módulos en
  el aire, con la altura libre de los tramos por debajo) y traza el tramo. Un desvío abre dos ramas.
  Respeta §6.1: sin ciclos, cada puerto una vez, como mucho 3 intermedios.
- `PB.generador.CABE = { <modulo>: (fx, fy) => boolean }` para cada módulo nuevo (en qué tamaños puede
  salir); `TOPES` por módulo (como mucho 1 de cada nuevo, salvo lo que se anote).
- Los alambres pueden ir al retorno alto del lado contrario (cruzando la mesa por el nivel alto).

- [ ] **Paso 1: pruebas** (sobre 60 candidatas, `fx, fy ∈ {1, 1.25, 1.5}`, semillas 1..20, como la prueba
  de perfiles actual):
  - «cadenas: sin ciclos, cada puerto una vez, ≤ 3 intermedios»;
  - «cada cadena termina en un destino final y sus pasos están unidos» (cada tramo de `pasos` va de la
    instancia anterior a la siguiente);
  - «un desvío da dos cadenas del mismo tiro, rama a y rama b»;
  - «módulos en el aire: apoyos fuera de huellas, altura libre debajo»;
  - «hay entregas en otra pieza, desvíos y alambres que cruzan» (cada tipo en ≥ 1 de las 60).
- [ ] **Paso 2:** fallan.
- [ ] **Paso 3:** implementa.
- [ ] **Paso 4:** batería en verde (las pruebas del generador v1 que fijaban valores de la v1 se ajustan
  con una línea de ledger cada una).

### Tarea 11: Generador v2 — fuentes y blancos nuevos, órbitas y relleno

**Ficheros:** Modificar `src/generador.js`; pruebas en `tests/generador.test.js`.

**Interfaces:**
- **Fuentes**: `tiros[k].flipper` es la clave de `ensamblado.flippers` (`'izq'`, `'der'` o
  `'<instancia>:sup'`). `abanicoLocal(biblioteca, modulo, giro, espejo)`: abanico del flipper de un
  módulo en su espacio local, simulado una vez por `(modulo, giro, espejo)` con el módulo solo en un
  marco ×1,5 lejos de las paredes (memorizado como el de la v1); al colocarlo se traslada. El giro del
  flipper superior se elige en pasos de 10° dentro de `ficha.giro`.
- **Blancos**: los de la v1 más `portal`, el spinner acoplado delante de la boca de un blanco (rampa,
  scoop, portal; nunca una órbita) y la `llegada` del flipper superior.
- **Órbitas** (§6.1): la cadena de una órbita sigue por el arco hasta la otra órbita y su bajada
  (`{instancia: 'zb', puerto}`), el deflector (`{libre: 'arco'}`) o unas `calles_superiores` colocadas
  bajo ese extremo del arco (`{libre: '<calles>'}`).
- **Relleno**: `ojo_foso` y `calles_superiores` (bajo el arco, donde caen los lanzamientos) además de
  bumpers y dianas.

- [ ] **Paso 1: pruebas:** «el flipper superior es fuente de tiros» (en las candidatas ×1,5 que lo
  tienen, algún tiro tiene `flipper` `'<inst>:sup'`); «el spinner va acoplado delante de un blanco que no
  es una órbita»; «la cadena de una órbita no termina en el arco».
- [ ] **Paso 2–4:** fallan; implementa; batería en verde.

### Tarea 12: Prueba v2 — seguir las cadenas

**Ficheros:** Modificar `src/gen_prueba.js`, `jugar.html` (`depurarTiro`); pruebas en
`tests/generador.test.js`.

**Interfaces:**
- Un tiro vale si, para cada una de sus cadenas, la bola recorre `pasos` en orden (la entrada de cada
  instancia: `paso`, `captura` o `giro`; cada tramo: su `fin`) y llega al `destino` (zona de los flippers
  de abajo, `zona_sup`, `expulsion` de esa instancia, o 1.5 s en juego libre sin caer en la franja
  baja). Tiempo: `T_TIRO + 2 s` por intermedio. Los macizos se vigilan como en la tarea 5.
- Desvío: el tiro se repite; la primera vez debe seguir la rama de la posición inicial y la segunda la
  otra (cada cadena se comprueba en su vez).
- Calles superiores (si la mesa las tiene): al menos uno de los lanzamientos da un `paso` de algún
  `rodillo_k`; si no, falla con `motivo = 'calles sin bola'`.
- `depurarTiro(k)` usa el mismo criterio y devuelve también `cadenas: [{rama, ok}]`.

- [ ] **Paso 1: pruebas** (cada una con una biblioteca «ciega», como la de la entrega a los flippers):
  - «un tiro con cadena solo vale si recorre todos sus pasos» (se renombra el sensor de un intermedio →
    `ok` falso con `motivo = 'tiro …'`);
  - «un desvío solo vale si cada rama recibe la bola» (desvío sin sensores `cambia` → falla);
  - «los tiros del flipper superior se prueban desde su pala» (renombrar `zona_sup` hace fallar las
    cadenas que acaban en su `llegada`);
  - «las calles superiores tienen que recibir alguna bola» (rodillos renombrados → `calles sin bola`).
- [ ] **Paso 2–4:** fallan; implementa; batería en verde.

### Tarea 13: Matriz v2 — frecuencias y presupuesto

**Ficheros:** Modificar `tests/matriz.lento.js` y la cabecera de `src/generador.js` (valores finales).

- [ ] **Paso 1:** la matriz (180 mesas) exige además: ninguna `bola dentro de`, cada módulo nuevo y cada
  tipo de travesía (entrega en otra pieza, desvío, alambre que cruza) en ≥ 15 % de las mesas de los
  tamaños donde `CABE`, y ninguno en el 100 %. Imprime una tabla de frecuencias por tamaño.
- [ ] **Paso 2:** ejecútala: `node --test tests/matriz.lento.js`.
- [ ] **Paso 3:** ajusta pesos y topes hasta cumplir. Si no cabe en el presupuesto, recorta en el orden
  de las restricciones globales, una cosa cada vez, anotando cada recorte.
- [ ] **Paso 4:** matriz y batería en verde; cabecera de `generador.js` con los valores y el resultado.

### Tarea 14: Montaje y página del juego

**Ficheros:** Modificar `src/montaje.js`, `jugar.html`, `tests/navegador/comprobar.mjs`.

**Interfaces:**
- `montaje.escena`: dibuja los apoyos de los módulos en el aire; devuelve además `spinners` (nodo →
  objeto a girar), `paletas` (id de desvío → objeto con sus dos ángulos), `ojos` (objetos que miran a
  la bola). `montaje.depuracion` añade la capa `macizos`.
- `jugar.html`: anima el spinner con `giro` (vueltas en ~0.6 s), la paleta con `cambio`, los rodillos
  con `paso` (destello como `golpe`), y el ojo mira a la bola en cada fotograma. Mensajes nuevos:
  «¡Spinner! ×n», «Desvío», «Calle k», «¡El monstruo te escupe!», «Portal».
- `comprobar.mjs jugar`: busca desde la semilla 7 la primera mesa ×1,5 con un desvío; juega con
  `depurarTiro` su tiro y exige las dos ramas (`cadenas` todas `ok`); comprueba el mando con el flipper
  superior si la mesa lo tiene; captura.

- [ ] **Paso 1:** amplía el guion (falla: `depurarTiro` aún no da `cadenas` en la página, o no hay
  animaciones que mirar).
- [ ] **Paso 2:** implementa.
- [ ] **Paso 3:** `node tests/navegador/comprobar.mjs file://$PWD/jugar.html jugar` → 0; mira la captura.
- [ ] **Paso 4:** batería en verde.

### Tarea 15: Catálogo de módulos

**Ficheros:** Modificar `modulos.html`, `tests/navegador/comprobar.mjs`.

- [ ] **Paso 1:** el guion `modulos` exige 13 módulos y 0 errores (falla con 6 o con alguno sin la capa
  nueva).
- [ ] **Paso 2:** capas nuevas `Macizos` y `Apoyos`; la ficha muestra nivel, `z_base`, mandos, desvíos y
  puertos `final`.
- [ ] **Paso 3:** `node tests/navegador/comprobar.mjs file://$PWD/modulos.html modulos` → 0; mira la
  captura.

### Tarea 16: Documentación, publicación y memoria

**Ficheros:** `README.md` (sección de mesas generadas: módulos nuevos, travesías, norma v2), el diseño
(§ nuevo «Lo que quedó» si hay desvíos de lo previsto), memoria `pinball-project.md`.

- [ ] **Paso 1:** verificación final: `python3 tools/build_modules.py` → 0 y 13 módulos sin errores;
  batería; matriz; los dos guiones de navegador.
- [ ] **Paso 2:** republica las dos páginas con `publish_files` (slugs y versiones en la memoria; lista
  los ficheros con `list_files` antes): juego `a49189c0-7611-4eaa-9bd0-4fb85f458a40`, catálogo
  `11a0972c-d4f2-47fa-a0d5-637e5422fad2`, incluyendo los `src/` nuevos.
- [ ] **Paso 3:** actualiza la memoria (versiones publicadas, norma v2, siguiente etapa: retos con
  `cadenas`).
