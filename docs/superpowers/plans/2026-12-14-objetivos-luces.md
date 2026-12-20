# Objetivos y luces — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** Las mesas generadas de `jugar.html` se juegan como una partida de 3 bolas con puntos por
dificultad, récord por mesa, retos uno a uno desde un altar (con modo final y estrellas), frenesí y calles
siempre activos, y luces de espectáculo + ritual infernal que siguen el estado de la partida.

**Arquitectura:**
- `src/retos.js` (sin three.js) lee la mesa y la biblioteca y devuelve el **plan de la mesa**: datos de cada
  tiro con su dificultad, altar, fuente del multiplicador y lista de retos.
- `src/reglas.js` (sin three.js) es la partida: consume los eventos de `juego` y da un estado inmutable por
  fotograma.
- `src/luces.js` coloca las luces (función pura) y las dibuja (recibe `THREE` como parámetro, como
  `src/montaje.js`).
- `src/juego.js` gana un modo `partida` opcional; el generador, la norma, la física y los módulos no se tocan.

**Tecnología:** la de siempre: Node 22 (`node --test`), three.js 0.170.0 por CDN, Chrome sin ventana
(`tests/navegador/comprobar.mjs`).

**Diseño:** `docs/superpowers/specs/2026-12-14-objetivos-luces-design.md` (aquí «§n»). Léelo entero antes de
empezar; la maqueta de las luces es `.superpowers/brainstorm/3799469-1797277109/content/luces-v2.html`.

## Restricciones globales

- **No modificar** `src/generador.js`, `src/gen_*.js`, `src/norma.js`, `src/fisica.js`, `src/tramos.js`,
  `src/marco.js`, `src/ensamblar.js`, `modules/`, `build/`, `index.html`, `piezas.html`, `pinball.sculta`,
  `build.sh`. `src/juego.js` solo como dice la tarea 1.
- **Sin git**: cada tarea termina con `node --test "tests/*.test.js"` en verde salvo
  `tests/gen_division.test.js` (falla por memoria; pendiente de una decisión aparte del usuario) y con una línea
  en el ledger `.superpowers/sdd/2026-12-14-objetivos-luces/progress.md`.
- **Scripts clásicos** con la cabecera y el pie de `src/juego.js`
  (`(function () { const PB = globalThis.PB = globalThis.PB || {}; … PB.x = …; if (typeof module !== 'undefined' && module.exports) module.exports = PB.x; })();`).
  three.js solo en `src/montaje.js`, `src/luces.js` (lo recibe como parámetro) y las páginas. `file://` debe
  funcionar: sin `import` local, workers ni `fetch`.
- **Orden de carga** en `jugar.html` y en Node: `rng, geom, norma, fisica, macizos, marco, tramos, ensamblar,
  gen_trazados, gen_cadenas, gen_prueba, generador, juego, retos, reglas, montaje, luces`.
- **Determinismo**: mismo código de mesa → mismo plan, mismos retos con los mismos `id`, mismas luces. Nada usa
  `Math.random` salvo `generar` con semilla vacía y el sorteo de semilla de `jugar.html`.
- **Tiempo**: todos los plazos de `reglas` corren en tiempo de juego (`juego.mundo.t`), nunca de reloj.
- **Versión**: `PB.reglas.VERSION = 1` (cubre reglas y retos; súbela si cambian los retos de una mesa).
  Clave de almacenamiento: `'infernum:' + mesa.codigo + ':g' + mesa.generador + ':r' + PB.reglas.VERSION`,
  valor JSON `{ record: number, estrellas: string[], final: boolean }`.
- **Paleta** (§10.1): brasa `#ff5a14`, naranja `#ff8a2a`, oro `#e8b04a`/`#ffcf6a`, blanco al rojo `#fff6dc`,
  violeta `#b03cff`. Nada de arcoíris.
- **Fotosensibilidad** (§10.6): ningún elemento parpadea a más de 3 Hz; relampagueo de toda la mesa, como mucho 3
  destellos por fogonazo. «Luces suaves» activo por defecto si `prefers-reduced-motion: reduce`.
- **Rendimiento** (§10.5): como mucho 4 luces dinámicas de three.js a la vez creadas por `luces.js`; donde la página
  va a 60 fps, no bajar de 50.
- **Textos** en español, con el estilo de la página.

## Review Focus

1. **Mesa mínima** (sin tiros, la de reserva): la partida se juega; no hay retos ni altar; ni `retos`, ni
   `reglas`, ni `luces`, ni el marcador fallan. Pruebas en las tareas 3, 5 y 7.
2. **Almacenamiento roto o corrupto**: `leer`/`escribir` que lanzan, JSON inválido, estrellas con `id` que ya no
   existen. Se juega igual, sin excepciones y con valores por defecto. Prueba en la tarea 4.
3. **Eventos tras el fin de partida**: la bola sigue rodando, había una reposición pendiente o se pulsa Lanzar. No
   suman puntos y la bola no vuelve. Pruebas en las tareas 1 y 4.
4. **Una entrada que dispara dos eventos**: el spinner acoplado da `paso` y `giro`; una bola que rebota en la boca.
   Cuenta un solo acierto. Prueba en la tarea 4.
5. **Pestaña oculta o fotogramas lentos durante un reto**: los plazos no corren si el tiempo de juego no avanza, y
   la bola en el lanzador los para. Prueba en la tarea 5.

---

### Task 1: `juego.js` en modo partida

**Files:**
- Modify: `src/juego.js` (`crear`, `paso`, `pulsar`)
- Test: `tests/juego.test.js` (añadir al final)

**Interfaces:**
- Produces: `PB.juego.crear(mesa, biblioteca, opciones?)` con `opciones.partida: boolean` (por defecto `false`:
  comportamiento de hoy, sin cambios). Con `partida: true`:
  - emite `{ tipo: 'lanzamiento', t }` una vez por bola, en el primer paso en que `j.estado` vale `'juego'`;
  - añade `v: [vx, vy, vz]` (copia de `mundo.bola.v` tras el paso) a cada evento `paso`, `captura`, `giro` y
    `golpe` de la física;
  - `j.terminar()`: quita la bola, cancela la reposición pendiente y pone `j.estado = 'fin'`; en `'fin'`,
    `pulsar('lanzar', …)` no hace nada y no hay reposiciones ni atascos;
  - `j.reiniciar()`: repone la bola en el lanzador (`j.estado = 'lanzador'`).

- [ ] **Step 1: Escribe las pruebas**

```js
test('partida: lanzamiento una vez por bola y v en los eventos', () => {
  const j = PB.juego.crear(generador.minima(1, 1, B), B, { partida: true });
  const evs = []; j.alEvento(e => evs.push(e));
  j.pulsar('lanzar', true); avanzar(j, 0.5); j.pulsar('lanzar', false); avanzar(j, 3);
  assert.equal(evs.filter(e => e.tipo === 'lanzamiento').length, 1);
  const fis = evs.filter(e => ['paso', 'captura', 'giro', 'golpe'].includes(e.tipo));
  assert.ok(fis.every(e => Array.isArray(e.v) && e.v.length === 3));
});
test('sin partida no hay lanzamiento ni v', () => { /* mismo guion con crear(mesa, B): ningún 'lanzamiento', ningún e.v */ });
test('terminar: sin reposición, sin lanzar, sin atasco', () => {
  // partida: true; lanzar, esperar la 'caida' (o forzar mundo.ponerBola bajo y = -0.12), llamar j.terminar()
  // en el oyente de la caída; avanzar 3 s: ningún evento 'reposicion' ni 'atasco', j.estado === 'fin',
  // j.mundo.bola.activa === false; pulsar('lanzar') true/false y avanzar: sigue igual.
});
test('reiniciar vuelve al lanzador', () => { /* tras terminar(), reiniciar(): estado 'lanzador', bola en reposo */ });
```

- [ ] **Step 2:** `node --test tests/juego.test.js` → las cuatro nuevas FALLAN; las de antes pasan.
- [ ] **Step 3:** Implementa en `src/juego.js` lo de *Interfaces* (un indicador `emitido` que se borra en
  `reponer()`; las anotaciones solo con `opciones.partida`).
- [ ] **Step 4:** `node --test tests/juego.test.js` → todas PASAN; `node --test "tests/*.test.js"` → verde (salvo
  `gen_division`).
- [ ] **Step 5:** Línea en el ledger.

### Task 2: `retos.js` — plan de la mesa (tiros, dificultad, altar, multiplicador)

**Files:**
- Create: `src/retos.js`
- Test: `tests/retos.test.js`

**Interfaces:**
- Consumes: `PB.generador.abanico(biblioteca, lado)` (rayos `{ d, origen, dir, velocidad, traza: [[x, y, vx, vy]…] }`),
  `PB.generador.abanicoLocal(biblioteca, modulo, giro, espejo)` (en espacio del módulo: súmale `ins.pos`),
  `PB.ensamblar.mundo(mesa, biblioteca).colocados`, `PB.genPrueba.intermedios(cadena)`, `PB.fisica.R_BOLA`.
- Produces: `PB.retos.preparar(mesa, biblioteca) → Plan` (los retos los añade la tarea 3):

```js
Plan = {
  tiros: [{ k, instancia, modulo, dir: [x, y], pos: [x, y], flipper, dificultad /* 1..5 */, nombre }],
  altar: { tiro: k, instancia, captura: boolean } | null,
  multiplicador: { fuente: 'calles' | 'diana', instancia } | null,
  frenesi: { bumpers: [ids], spinner: id | null },
  ojo: { instancia, modulo: 'ojo_foso' | 'diana' } | null,   // alcanzable y libre (§9.2)
  retos: [],
}
```

- Reglas (§7, §8.2, §9.1, §9.2):
  - `instancia`, `pos`, `dir`: los del puerto `mesa.tiros[k].puerto` de `colocados[mesa.tiros[k].instancia]`
    (con spinner acoplado es el spinner). `dir` es la dirección en que viaja la bola **al entrar** (norma v1 §:
    «`pos` y `dir`: posición y dirección de la bola»).
  - **Dificultad**: `tolerancia` = cuántos rayos del abanico del flipper del tiro (`'izq'`/`'der'` →
    `abanico`; `'<instancia>:<id>'` → `abanicoLocal` trasladado) tienen algún segmento de su `traza` a menos de
    `ancho/2` de `pos` y con su velocidad dentro de `cono` si el puerto lo tiene; mínimo 1. `base = 5 − min(4,
    tolerancia)`; `+1` si alguna cadena del tiro tiene `intermedios > 0` o termina en un flipper de módulo; `+1`
    si la entrada es un spinner; `+1` si el flipper es de módulo. Limitada a 1..5.
  - **Altar**: entre los tiros cuya cadena termina en `{ expulsion }`, el de menor dificultad (empate: menor `k`):
    `{ tiro: k, instancia: destino.expulsion, captura: true }`. Si no hay ninguno, el tiro de menor dificultad:
    `{ tiro: k, instancia: tiros[k].instancia, captura: false }`. Sin tiros: `null`.
  - **Alcanzable** (ojo y diana): algún punto de la traza de los rayos de `abanico(biblioteca, 'izq')` y `'der'`
    a menos de `R_BOLA + 0.005` de un colisionador de la instancia, recortando cada traza en el primer punto que
    cae dentro de la huella de otra instancia (salvo `zb`).
  - **Multiplicador**: `calles` si hay una instancia `calles_superiores`; si no, `diana` si hay una diana
    alcanzable; si no, `null`. **Ojo**: un `ojo_foso` alcanzable; si no, una diana alcanzable que no sea la del
    multiplicador; si no, `null`.
  - **Nombre del blanco** (para los textos): `rampa_entrada` «la rampa», `orbita_entrada` «la órbita»,
    `scoop_calavera` «la calavera», `portal` «el portal», `spinner` «el spinner»; si hay más de uno del mismo
    módulo, se añade «izquierda» / «central» / «derecha» según `pos[0]` frente a `marco.medidas.xc` (± 0.05).

- [ ] **Step 1: Escribe las pruebas** (en `tests/retos.test.js`, con las mesas de una muestra fija generada una vez
  por fichero: `fx, fy ∈ {1, 1.25, 1.5}` × semillas `{1, 2}` más `INF-1.50x1.50-5` (flipper superior) e
  `INF-1.50x1.00-2` (spinner acoplado))

```js
test('plan determinista', () => { for (const m of muestra) assert.deepEqual(PB.retos.preparar(m, B), PB.retos.preparar(m, B)); });
test('un dato por tiro, dificultad 1..5', () => { /* plan.tiros.length === m.tiros.length; cada dificultad entero en [1,5]; dir unitario */ });
test('spinner acoplado: la entrada es el spinner', () => { /* INF-1.50x1.00-2: tiro 0 → instancia 'spinner_1' y dificultad ≥ 2 */ });
test('altar: captura del tiro más fácil o, sin capturas, el tiro más fácil', () => { /* recomputa a mano el mínimo y compáralo */ });
test('multiplicador: calles si las hay; si no, diana alcanzable; ojo nunca es la diana del multiplicador', () => {});
test('mesa mínima: sin tiros ni altar', () => {
  const p = PB.retos.preparar(PB.generador.minima(1, 1, B), B);
  assert.deepEqual(p.tiros, []); assert.equal(p.altar, null); assert.deepEqual(p.retos, []);
});
test('preparar tarda menos de 300 ms con el abanico ya memorizado', () => {});
```

- [ ] **Step 2:** `node --test tests/retos.test.js` → FALLAN (no existe `src/retos.js`).
- [ ] **Step 3:** Implementa `PB.retos.preparar` en `src/retos.js` con las reglas de arriba (`retos: []` por ahora).
- [ ] **Step 4:** `node --test tests/retos.test.js` → PASAN; batería completa en verde.
- [ ] **Step 5:** Línea en el ledger con la distribución de dificultades de la muestra (cuántos 1, 2, …, 5).

### Task 3: `retos.js` — la lista de retos

**Files:**
- Modify: `src/retos.js`
- Test: `tests/retos.test.js`

**Interfaces:**
- Consumes: `Plan` de la tarea 2, `mesa.cadenas`, `PB.rng.crear`, `PB.rng.derivar`.
- Produces: `plan.retos: Reto[]`, ordenados, y `PB.retos.FACTOR`, `PB.retos.NOMBRES`:

```js
Reto = { id, tipo: 'combo' | 'ritual' | 'maldito' | 'cadena' | 'espiral' | 'ojo', nombre, pasos: Paso[],
         plazo /* s */, ventana /* s entre pasos seguidos, solo combo; si no, null */, dificultad /* 1..5 */ }
Paso = { clase: 'tiro', tiro: k }
     | { clase: 'cadena', tiro: k, otraRama: boolean }      // otraRama: rama distinta de la del paso anterior
     | { clase: 'vueltas', instancia, cuantas: 20 }
     | { clase: 'golpe', instancia, nodo: string | null }    // ojo: nodo null ×3; diana: anim_diana_0, _1, _2
```

- Reglas (§9.2):
  - Sin tiros: `retos = []`. Si no, `n = min(6, tiros + 1)`.
  - Azar: `PB.rng.crear(PB.rng.derivar(mesa.semilla, 1000 + mesa.variante))`.
  - **combo** `combo-a-b`: pasos `[tiro a, tiro b]` con flippers distintos (si la mesa solo tiene un flipper con
    tiros, cualquiera). Par **verificado** si la cadena de `a` termina en `zb` con puerto `retorno_izq_*` y `b`
    sale de `'izq'` (o `retorno_der_*` / `'der'`), o termina en un flipper de módulo y `b` sale de él: `ventana`
    6; si no, 12. Se prefieren los verificados.
  - **ritual** `ritual-a-b-c`: 3 tiros distintos al azar en orden; con 2 tiros, `a, b, a`.
  - **maldito** `maldito-k`: el tiro de mayor dificultad entre los de `'izq'`/`'der'` (empate: menor `k`) × 3.
  - **cadena** `cadena-k`: si alguna cadena del tiro `k` pasa por un desvío (`rama`): pasos
    `[{ cadena k, otraRama: false }, { cadena k, otraRama: true }]`; si no, una cadena con intermedios o que
    entrega en otra pieza: `[{ cadena k, otraRama: false }]`.
  - **espiral** `espiral`: si hay spinner: `[{ vueltas, instancia, cuantas: 20 }]`.
  - **ojo** `ojo`: si `plan.ojo`: con `ojo_foso`, tres `{ golpe, instancia, nodo: null }`; con diana,
    `anim_diana_0`, `_1`, `_2` en orden.
  - Selección: siempre un combo, un ritual y un maldito; luego, sin repetir tipo, los opcionales posibles
    (cadena, espiral, ojo) en orden del azar; si aún faltan, más combos (otros pares) y después más rituales.
    Nombres: `NOMBRES = { combo: 'Combo infernal', ritual: 'Ritual', maldito: 'Tiro maldito', cadena: 'Cadena',
    espiral: 'Espiral', ojo: 'El ojo' }`; repetidos, « II», « III».
  - `plazo = min(60, 25 + 10 × pasos.length)`.
  - `dificultad = clamp(round(media × FACTOR[tipo]), 1, 5)`, con `media` la de las dificultades de los tiros de
    sus pasos (2 si no tiene tiros) y `FACTOR = { combo: 1, ritual: 1.3, cadena: 1.2, maldito: 1.5, espiral: 1, ojo: 1 }`.
  - Orden: dificultad ascendente; empate, `id` ascendente.

- [ ] **Step 1: Escribe las pruebas**

```js
test('retos deterministas y con id estables', () => { /* dos preparar() dan los mismos retos (deepEqual) */ });
test('de 3 a 6 retos; siempre combo, ritual y maldito', () => { /* para toda la muestra */ });
test('los retos solo nombran tiros e instancias de la mesa', () => {});
test('maldito: el tiro más difícil de los flippers de abajo', () => { /* INF-1.50x1.50-5: nunca el tiro 4 (flipper superior) */ });
test('combo verificado: ventana 6; si no, 12', () => {});
test('orden por dificultad ascendente; dificultad 1..5; plazo 35..60', () => {});
test('con 2 tiros, el ritual es a-b-a', () => {});
test('mesa mínima: sin retos', () => {});
```

- [ ] **Step 2:** `node --test tests/retos.test.js` → las nuevas FALLAN.
- [ ] **Step 3:** Implementa la lista en `src/retos.js`.
- [ ] **Step 4:** `node --test tests/retos.test.js` → PASAN; batería en verde.
- [ ] **Step 5:** Línea en el ledger con cuántos retos de cada tipo salen en la muestra.

### Task 4: `reglas.js` — la partida

**Files:**
- Create: `src/reglas.js`
- Test: `tests/reglas.test.js`

**Interfaces:**
- Consumes: `Plan` (tareas 2–3); eventos de `juego` en modo partida (tarea 1).
- Produces:
  - `PB.reglas.VERSION = 1`, `PB.reglas.VALORES`, `PB.reglas.clave(mesa) → string` (Restricciones globales),
    `PB.reglas.almacenNavegador() → Almacen` (sobre `localStorage`, todo envuelto en `try/catch`; si no hay, uno
    que no guarda nada).
  - `Almacen = { leer(clave) → string | null, escribir(clave, texto) }`.
  - `PB.reglas.crear({ mesa, plan, almacen }) → r` con:
    - `r.empezar()` (puntos 0, bola 1, multiplicador 1);
    - `r.eventos(lista)`;
    - `r.mando('izq' | 'der')`;
    - `r.avanzar(t)` (`t` = `juego.mundo.t`);
    - `r.alEvento(fn) → quitar`;
    - `r.estado` (objeto nuevo en cada cambio).
  - `r.estado = { fase: 'espera' | 'juego' | 'fin', puntos, record, bola, bolas: 3, multiplicador, carriles: [bool, bool, bool] /* calles o dianas */, frenesi: { medidor /* 0..1 */, activo, queda }, salvabola: { activa, queda }, bolaExtra: 'no' | 'encendida' | 'usada', reto: null, altar: null, final: null, tiros: [], estrellas: [ids], estrellaFinal: boolean, nuevasEstrellas: [ids] }`.
    La tarea 5 rellena `reto`, `altar`, `final` y `tiros`.
  - Eventos propios: `{ tipo: 'puntos' | 'frenesi' | 'multiplicador' | 'bola_salvada' | 'bola_perdida' | 'bola_extra' | 'fin_partida' | 'record', … }`.
- Reglas (§6, §7, §8):
  - `VALORES = { tiro: 1000 /* × dificultad */, bumper: 100, sling: 50, diana: 500, rodillo: 300, vuelta: 50, reto: 25000 /* × dificultad del reto */, jackpot: 50000, subeJackpot: 25000, superJackpot: 500000, frenesiGolpes: 12, frenesiVentana: 10, frenesiDura: 15, frenesiPor: 5, salvabola: 10, multMax: 5 }`.
    Todo × `multiplicador`.
  - **Acierto de tiro**: evento `paso` | `captura` | `giro` cuya `instancia` es la entrada de un tiro. `captura`
    siempre cuenta; `paso`/`giro` cuentan si no traen `v` o si `v[0]·dir[0] + v[1]·dir[1] > 0`. Una misma
    instancia no cuenta dos aciertos en menos de 1 s.
  - **Golpes**: `golpe` en `zb` = sling; en un `bumper` = bumper (×5 en frenesí); en `diana` u `ojo_foso` = diana;
    `paso` con nodo `rodillo_i` en las calles = rodillo; `giro` = `vueltas × VALORES.vuelta`.
  - **Calles**: rodillo `i` → `carriles[i] = true`. `mando('izq')` rota a la izquierda (`[c1, c2, c0]`) y `'der'` a
    la derecha; solo con fuente `calles`. **Diana**: golpe con nodo `anim_diana_i` → `carriles[i] = true`. Con los
    tres encendidos: `multiplicador = min(5, m + 1)`, evento `multiplicador`, carriles apagados.
  - **Frenesí**: golpes de bumper y vueltas de spinner en los últimos 10 s; al llegar a 12 se enciende 15 s; al
    acabar, a cero. `medidor = min(1, cuenta / 12)`.
  - **Bola salvada**: `lanzamiento` arranca 10 s, solo en el primer lanzamiento de cada bola; `caida` | `perdida`
    dentro de ese plazo → `bola_salvada`, no se pierde la bola.
  - **Bola perdida** (`caida` | `perdida` sin salvar): `bola_perdida`; el frenesí y el multiplicador vuelven a
    cero/×1. Si `bolaExtra === 'encendida'`, pasa a `'usada'` y la bola no cuenta. Si no, `bola + 1`; pasada la 3,
    `fin_partida` y `fase = 'fin'`. Si `puntos > record`, se guarda y se emite `record` antes de `fin_partida`.
  - `atasco` no cuesta bola. En `fase !== 'juego'`, ningún evento suma ni cambia nada (`empezar()` pasa a `'juego'`).
  - **Almacenamiento**: se lee al crear (JSON inválido o excepción → `{ record: 0, estrellas: [], final: false }`) y
    se escribe con `try/catch`. Las estrellas se filtran a los `id` de `plan.retos`.
  - Abandonar a medias (no llamar más) no guarda el récord.

- [ ] **Step 1: Escribe las pruebas** (eventos sintéticos sobre un plan hecho a mano y sobre `preparar` de una mesa
  real; un `almacen` en memoria)

```js
test('acierto: 1000 × dificultad × multiplicador; un solo acierto por entrada en 1 s', () => {
  // r.eventos([{tipo:'paso', instancia:E, t:1, v:[0,1,0]}, {tipo:'giro', instancia:E, t:1.02, vueltas:3, v:[0,1,0]}])
  // → puntos === 1000*dif + 3*50
});
test('bola que sale de la boca no es acierto', () => { /* v opuesto a dir → solo 0 puntos de tiro */ });
test('calles: cambio de calle y multiplicador hasta ×5', () => {});
test('diana como respaldo del multiplicador', () => {});
test('frenesí: 12 golpes en 10 s → 15 s con bumpers ×5', () => {});
test('bola salvada solo en los 10 s del primer lanzamiento', () => {});
test('3 bolas, récord y fin de partida; sin eventos tras el fin', () => {
  // tras 'fin_partida', r.eventos([{tipo:'golpe', instancia:'bumper_1', t:99}]) no cambia los puntos
});
test('atasco no cuesta bola', () => {});
test('almacén roto o corrupto: se juega igual', () => {
  const roto = { leer() { throw new Error('x'); }, escribir() { throw new Error('x'); } };
  const corrupto = { leer: () => '{no json', escribir() {} };
  // crear con cada uno, jugar hasta fin_partida: sin excepciones, record 0 al empezar
});
test('clave incluye código, versión del generador y de las reglas', () => {});
```

- [ ] **Step 2:** `node --test tests/reglas.test.js` → FALLAN.
- [ ] **Step 3:** Implementa `src/reglas.js` con lo de arriba.
- [ ] **Step 4:** `node --test tests/reglas.test.js` → PASAN; batería en verde.
- [ ] **Step 5:** Línea en el ledger.

### Task 5: `reglas.js` — altar, retos, modo final y estrellas

**Files:**
- Modify: `src/reglas.js`
- Test: `tests/reglas.test.js`

**Interfaces:**
- Consumes: `Reto`, `Paso`, `plan.altar` (tarea 3); `mesa.cadenas`, `mesa.tramos`, `mesa.acoples`.
- Produces:
  - **En `r.estado`**:
    - `altar: { encendido, para: 'reto' | 'final' } | null`;
    - `reto: { id, nombre, paso, pasos, progreso /* 0..1 */, queda /* s */, instruccion, presentando } | null`;
    - `final: { activo, queda, acertados: [k] } | null`;
    - `tiros: ['apagada' | 'disponible' | 'toca' | 'hecha' | 'altar']` (uno por tiro, para las flechas).
  - **Eventos nuevos:** `reto_inicio`, `reto_paso`, `reto_hecho` (`{ id, puntos }`), `reto_fallo`, `final_inicio`,
    `jackpot`, `super_jackpot`, `final_fin`.
- Reglas (§9):
  - **Altar** encendido mientras haya retos pendientes en la partida y ningún reto o modo final en curso.
    - Con `captura`: la `captura` de su instancia arranca el reto (`presentando: true`) y su `expulsion` arranca el
      plazo.
    - Sin captura: el acierto de su tiro arranca reto y plazo a la vez.
    - El evento que arranca no cuenta como paso.
  - **Siguiente reto**: el primero de `plan.retos` no completado en esta partida. El fallido se repite.
  - **Pasos**:
    - `tiro`: el acierto de ese tiro (regla de la tarea 4).
    - `vueltas`: suma de `giro.vueltas` de esa instancia.
    - `golpe`: `golpe` de esa instancia (y ese `nodo` si no es `null`).
    - `cadena`: tras el acierto del tiro, los eventos de sus `pasos` en orden:
      - de una instancia, su entrada (`paso`/`captura`/`giro`);
      - de un tramo, `paso` con nodo `'fin'`;
      - los acoples se saltan.
      Después, su destino:
      - `expulsion` de esa instancia;
      - `paso` en `zb` con nodo `zona_izq` | `zona_der`;
      - `paso` con nodo `zona_sup` del flipper de módulo;
      - destino libre o caída: basta el último tramo.
      Cada evento debe llegar a menos de 6 s del anterior; si no, la cadena empieza de nuevo. `otraRama: true` exige
      una rama (`cadena.rama`) distinta de la del paso anterior.
  - **Ventana** (combo): si entre dos pasos seguidos pasan más de `ventana` s, el reto vuelve al paso 0 sin acabarse.
  - **Plazo**: corre con `r.avanzar(t)` solo en `fase 'juego'`, fuera de la presentación y no entre `reposicion` y el
    siguiente `lanzamiento`. A cero → `reto_fallo`. Perder la bola (no salvada) → `reto_fallo`.
  - **Completado**: `VALORES.reto × dificultad × multiplicador`, `reto_hecho`, estrella guardada al momento (si es
    nueva va a `nuevasEstrellas`). Al 3.er reto completado (2.º si `plan.retos.length === 3`), una vez por partida:
    `bolaExtra = 'encendida'`, `bola_extra`.
  - **Modo final**:
    - Con todos los retos completados en la partida, el altar pasa a `para: 'final'`.
    - Al acertarlo, 45 s con todos los tiros en `'toca'`.
    - Cada acierto da `jackpot + subeJackpot × jackpotsHechos`.
    - Acertar todos al menos una vez da `superJackpot`, `estrellaFinal` guardada y fin del modo.
    - Al acabar el modo, se vacían los retos completados de la partida (las estrellas guardadas se quedan).
  - **`tiros`** (flechas):
    - con reto: el tiro del paso actual `'toca'`, los de pasos siguientes `'disponible'`, el resto `'apagada'`;
    - sin reto: todos `'disponible'` salvo el del altar, `'altar'`;
    - en el modo final: `'toca'` los no acertados y `'hecha'` los acertados.

- [ ] **Step 1: Escribe las pruebas**

```js
test('altar con captura: presenta en la captura, el plazo empieza en la expulsión', () => {});
test('altar sin captura: el acierto arranca reto y plazo', () => {});
test('maldito ×3 completa, da puntos, estrella y altar del siguiente', () => {});
test('combo: fuera de ventana vuelve al paso 0', () => {});
test('cadena con desvío: la segunda vez exige la otra rama', () => {});
test('plazo agotado y bola perdida fallan; el siguiente intento es el mismo reto', () => {});
test('el plazo no corre sin avanzar el tiempo ni con la bola en el lanzador', () => {
  // r.avanzar(t) con el mismo t mil veces → queda igual; tras 'reposicion' y hasta 'lanzamiento', queda igual
});
test('bola extra al 3.er reto, una vez', () => {});
test('modo final: jackpots que suben, súper jackpot y estrella final', () => {});
test('estrellas guardadas al completar, aunque no se acabe la partida', () => {});
test('plan sin altar (mesa mínima): capturas y aciertos no arrancan nada', () => {});
```

- [ ] **Step 2:** `node --test tests/reglas.test.js` → las nuevas FALLAN.
- [ ] **Step 3:** Implementa en `src/reglas.js`.
- [ ] **Step 4:** `node --test tests/reglas.test.js` → PASAN; batería en verde.
- [ ] **Step 5:** Línea en el ledger.

### Task 6: Integración con la física

**Files:**
- Test: `tests/reglas_fisica.test.js`

**Interfaces:**
- Consumes: `PB.genPrueba.tiro(mesa, k, preparar, true)`; `PB.ensamblar.mundo`; `PB.reglas.crear`; `PB.retos.preparar`.

- [ ] **Step 1: Escribe la prueba.** Para 3 mesas (una de cada ancho, de la muestra de la tarea 2):
  - **preparar:**
    - quita la bola, suelta los flippers y avanza 20 × 0.01 s, como `preparador` en `gen_prueba.js`;
    - devuelve `avanzar: dt => w.avanzar(dt).map(ev => Object.assign({}, ev, ['paso', 'captura', 'giro', 'golpe'].includes(ev.tipo) ? { v: w.bola.v.slice() } : {}))`;
    - y además pasa esos eventos a `r.eventos`.
  - **reglas:** se crean con una copia del plan cuya lista de retos es solo el `maldito`
    (`Object.assign({}, plan, { retos: [maldito] })`), para que sea el siguiente reto.
  - **pasos:**
    1. `r.empezar()` y un evento sintético `{ tipo: 'lanzamiento', t: w.t }`.
    2. Se dispara el tiro del altar.
    3. Se dispara 3 veces el tiro del reto `maldito`.
    4. Se llama a `r.avanzar(w.t)` tras cada disparo.
  - **Se espera:**
    - `reto_hecho` con el `id` del maldito;
    - cada disparo, un solo acierto de su tiro.

```js
test('el maldito se completa con disparos reales', () => { /* assert eventos reglas incluye reto_hecho con id 'maldito-k' */ });
test('cada disparo real cuenta un solo acierto', () => {});
```

- [ ] **Step 2:** `node --test tests/reglas_fisica.test.js`. Si falla, el fallo está en cómo `reglas` interpreta los
  eventos reales: corrige `src/reglas.js` (no la prueba) y anota en el ledger qué evento real no se esperaba.
- [ ] **Step 3:** Batería en verde. Línea en el ledger con el tiempo de la prueba (objetivo < 30 s).

### Task 7: `luces.js` — disposición (sin three.js)

**Files:**
- Create: `src/luces.js` (primera parte)
- Test: `tests/luces.test.js`

**Interfaces:**
- Consumes: `Plan`; `ensamblado` (`colocados`, `marco`); `PB.geom`; `PB.rng`.
- Produces: `PB.luces.disposicion(mesa, ensamblado, plan) → Disposicion`:

```js
Disposicion = {
  flechas: [{ tiro: k, puntos: [[x, y], [x, y], [x, y]] /* [0] la grande, junto a la boca */, ang /* rad */ }],
  carriles: [[x, y]] /* 3: calles (posición de sus sensores rodillo_i) o dianas (delante de cada blanco) */,
  pentagrama: { c: [0, 0.095], r: 0.039 },
  grietas: [[[x, y], …]],
  velas: [[x, y, z]],
  borde: [[[x, y], [x, y]]] /* segmentos en lo alto de paredes y arco */,
}
```

- Reglas (§10.2):
  - **Flechas**: sobre la recta que llega a `pos` con dirección `dir`, a distancias de la boca 0.05, 0.075 y 0.10. Si
    un punto cae dentro de una huella (salvo la de la propia entrada) o fuera de `marco.zonaLibre`, se recorren las
    tres hacia atrás de 0.01 en 0.01 hasta 0.20; si no caben, el tiro queda sin flechas. Las flechas de los tiros
    del flipper superior también.
  - **Grietas**: azar `PB.rng.derivar(mesa.semilla, 2000 + mesa.variante)`. Entre 6 y 10 polilíneas de 3 a 5
    segmentos de 0.02 a 0.04. Todas dentro de `zonaLibre`, a ≥ 0.01 de toda huella y a ≥ 0.03 de las flechas; un
    segmento que no cumple termina la grieta.
  - **Velas**: 3 por lado, sobre las paredes rectas del marco (z = alto del muro, 0.06), en la franja de tiros y la
    alta.
  - **Borde**: los muros `madera` del marco con `alto` 0.06 (arco y paredes).

- [ ] **Step 1: Escribe las pruebas**

```js
test('disposición determinista', () => {});
test('flechas fuera de huellas y dentro de la zona libre', () => {});
test('grietas dentro de la zona libre y lejos de huellas y flechas', () => {});
test('velas sobre las paredes, fuera del alcance de la bola', () => { /* z ≥ 0.06 y x fuera de [paredIzq, caraLanzador] ± 0.003 */ });
test('carriles: 3 si hay multiplicador, 0 si no', () => {});
test('mesa mínima: sin flechas y sin errores', () => {});
```

- [ ] **Step 2:** `node --test tests/luces.test.js` → FALLAN.
- [ ] **Step 3:** Implementa `PB.luces.disposicion` en `src/luces.js` (`require` de `geom` y `rng` en Node; nada de
  three.js en esta parte).
- [ ] **Step 4:** `node --test tests/luces.test.js` → PASAN; batería en verde.
- [ ] **Step 5:** Línea en el ledger.

### Task 8: `luces.js` — dibujo, y la partida conectada en `jugar.html`

**Files:**
- Modify: `src/luces.js` (segunda parte), `jugar.html` (cargar `retos`, `reglas`, `luces`; `montar`, `jugar`,
  mandos y `fotograma`)

**Interfaces:**
- Consumes: `Disposicion`; `esc` de `PB.montaje.escena` (`grupo`, `animados`, `instancias`); `r.estado` y eventos de
  reglas.
- Produces: `PB.luces.crear(THREE, { esc, disposicion, plan, suaves }) → L` con:
  - `L.actualizar(dt, estado)`: `dt` real;
  - `L.evento(ev)`: eventos de reglas y de juego (`golpe` → destello);
  - `L.suaves(on)`;
  - `L.liberar()`.
  Todo cuelga de un `THREE.Group` añadido a `esc.grupo`, a z ≥ 0.0015 sobre el suelo (sin pelear con él), y nada es
  colisionador.
- Qué dibuja (§10.2–§10.4, maqueta `luces-v2.html`):
  - **Insertos** emisivos (flechas, carriles, cinco trazos del pentagrama sobre el de la zona baja, vértices a 90°,
    18°, −54°, −126° y 162°), con estados por `estado.tiros`:
    - `'disponible'`: secuencia que corre hacia la boca, 1 s;
    - `'toca'`: pulso blanco al rojo de 0.8 s, el elemento más brillante;
    - `'hecha'`: oro fijo;
    - `'altar'`: violeta;
    - `'apagada'`: tenue.
    Con reto en curso, lo que no es del reto a ≤ 30 %.
  - **Grietas**: emisivas que laten (2.6 s).
  - **Brasas**: puntos que suben desde las grietas, como mucho 60.
  - **Velas**: llama emisiva con titileo irregular.
  - **Borde**: franja emisiva que recorre la paleta en 4 s; en frenesí, en 1 s.
  - **Bumpers**: la tapa `animados[id].anim_cap` recorre la paleta en 2.4 s; en frenesí, en 0.6 s.
  - **Shoot again**: el nodo `shoot_again` de `esc.instancias.zb` (búscalo por nombre y clona su material) encendido
    con `salvabola.activa` o `bolaExtra === 'encendida'`.
  - **Fogonazo** en `reto_hecho`, `super_jackpot` y `final_inicio`:
    - anillos que salen del pentagrama (0.8 s);
    - una `PointLight` cálida sobre la mesa con 3 destellos espaciados ≥ 0.34 s (≤ 3 Hz);
    - con `suaves`, solo los anillos.
  - **Intensidad** por fase (tabla de §10.4); en `'fin'`, todo baja a 0 en 1.5 s.
  - **Suaves**: sin relampagueo; ciclos rápidos a ≤ 1 Hz.
- Cambios en `jugar.html` (la parte visible de la partida, marcador y pantallas, es la tarea 9):
  - cargar los scripts nuevos en el orden de las Restricciones globales;
  - en `montar(m)`:
    - `juego = PB.juego.crear(m, BIB, { partida: true })`;
    - `plan = PB.retos.preparar(m, BIB)`;
    - `reglas = PB.reglas.crear({ mesa: m, plan, almacen })` (con `almacen = PB.reglas.almacenNavegador()` creado
      una vez);
    - `luz = PB.luces.crear(THREE, { esc, disposicion: PB.luces.disposicion(m, juego.ensamblado, plan), plan, suaves })`;
    - liberar la `luz` anterior;
  - `alEvento(ev)` reenvía a `reglas.eventos([ev])` y a `luz.evento(ev)`, también en `depurarTiro`;
  - `reglas.alEvento(evR)`:
    - pasa `evR` a `luz.evento`;
    - con `fin_partida`, llama a `juego.terminar()`;
  - `jugar()` llama a `reglas.empezar()`;
  - cada pulsación de flipper llama también a `reglas.mando(c)`;
  - `fotograma`: tras `juego.avanzar(dt)`, `reglas.avanzar(juego.mundo.t)` y `luz.actualizar(dtReal, reglas.estado)`
    (también en `'previa'`, con `estado` de `fase 'espera'`);
  - para las pruebas, en `PB.pagina`: `get reglas`, `get plan` y `get luces` (la `L` actual).

- [ ] **Step 1:** Implementa `PB.luces.crear` y las conexiones.
- [ ] **Step 2:** `node tests/navegador/comprobar.mjs file://$PWD/jugar.html jugar` → `OK` (el guion de siempre
  sigue pasando con el modo partida).
- [ ] **Step 3:** Captura de una mesa ×1,5 en juego (con un reto en curso forzado desde la consola de CDP:
  `PB.pagina.reglas.eventos([...])`). Compárala con la maqueta: hay flechas, grietas, velas, borde y pentagrama, y
  el tiro que toca es lo más brillante.
- [ ] **Step 4:** Mide fps con `requestAnimationFrame` durante 5 s, con y sin `luz`, en el mismo Chrome sin ventana.
  Anota los dos en el ledger: con luces ≥ 0.83 × sin luces.
- [ ] **Step 5:** Batería de Node en verde. Línea en el ledger.

### Task 9: Pantallas — marcador, menú, fin de partida y «Luces suaves»

**Files:**
- Modify: `jugar.html`, `tests/navegador/comprobar.mjs` (guion nuevo `partida`)

**Interfaces:**
- Consumes: `r.estado`, eventos de reglas, `PB.reglas.clave`, `almacen`.
- Produces (para las pruebas):
  - en `PB.pagina`: `otraPartida()` (los getters `reglas`, `plan` y `luces` son de la tarea 8);
  - `PB.pagina.estado` sigue valiendo `'lista'` al cargar.
- Textos (§11):
  - **Menú**, bajo `#codigo`:
    - `#recordMesa` con «Récord: N · ★ k/n» (`n` = retos + 1 por el modo final);
    - `<ol id="listaRetos">` con «★ nombre» / «☆ nombre» y, al final, «Las puertas del infierno» (modo final).
  - **Marcador** (`aside.score`):
    - puntos (grande), récord, «Bola b/3», «×m»;
    - bloque del reto con `nombre`, `instruccion` y segundos que quedan, oculto si no hay;
    - medidor de frenesí;
    - `#msg` para los avisos:
      - `reto_inicio` «Reto: nombre»;
      - `reto_hecho` «¡Reto completado! +N»;
      - `reto_fallo` «Reto fallido»;
      - `frenesi` «¡FRENESÍ!»;
      - `multiplicador` «Multiplicador ×m»;
      - `bola_extra` «¡Bola extra!»;
      - `bola_salvada` «Bola salvada»;
      - `bola_perdida` «Bola perdida»;
      - `record` «¡Nuevo récord!»;
      - `final_inicio` «¡Las puertas del infierno!»;
      - `jackpot` «Jackpot +N»;
      - `super_jackpot` «¡SÚPER JACKPOT!».
    Los números van con `toLocaleString('es-ES')`.
  - **Fin**: `<section id="fin" hidden>` con puntos, récord (con «¡Nuevo!» si lo es), estrellas nuevas de la partida y
    los botones `#otraPartida` (`juego.reiniciar()` + `reglas.empezar()`) y `#otraMesa` (`volver()`).
  - **Barra de vista**:
    - botón `#tSuaves` «Luces suaves»;
    - `aria-pressed` inicial según `matchMedia('(prefers-reduced-motion: reduce)')`;
    - llama a `luz.suaves(on)` y se mantiene al cambiar de mesa.
- El menú relee el almacén al montar cada mesa y al volver de una partida.

- [ ] **Step 1: Añade el guion `partida` a `tests/navegador/comprobar.mjs`.**
  - **Pasos:**
    1. Genera `INF-1.25x1.25-1`.
    2. Comprueba que `#recordMesa` y `#listaRetos` aparecen.
    3. `jugar()`.
    4. Pulsa lanzar.
    5. Fuerza el altar con un evento sintético.
    6. Completa el primer reto con `depurarTiro` de sus tiros (o eventos sintéticos si no son de tipo `tiro`).
    7. Juega hasta el fin de partida con eventos `caida` sintéticos.
  - **Comprueba:**
    - el marcador muestra puntos > 0;
    - `#fin` está visible;
    - al volver, la lista tiene una ★;
    - `#tSuaves` cambia `aria-pressed`;
    - 0 errores de consola;
    - captura de pantalla.
- [ ] **Step 2:** `node tests/navegador/comprobar.mjs file://$PWD/jugar.html partida` → FALLA (no hay marcador
  nuevo).
- [ ] **Step 3:** Implementa las pantallas en `jugar.html`.
- [ ] **Step 4:** El guion `partida` → `OK`; `jugar` y `modulos` → `OK`.
- [ ] **Step 5:** Batería de Node en verde. Línea en el ledger con la ruta de las capturas.

### Task 10: Cierre

**Files:**
- Modify: `README.md` (apartado «Partida, retos y luces»: ficheros nuevos, reglas en una tabla corta, cómo probar)

- [ ] **Step 1:** Actualiza `README.md` (la tabla de ficheros y el orden de carga).
- [ ] **Step 2:** `node --test "tests/*.test.js"` → verde salvo `gen_division`.
- [ ] **Step 3:** `node --test tests/matriz.lento.js` → 180/180 válidas, como antes (el generador no ha cambiado).
- [ ] **Step 4:** Los tres guiones de navegador → `OK`.
- [ ] **Step 5:** Con el visto bueno del usuario, republica el artefacto privado «Infernum — mesas generadas»
  (`a49189c0-7611-4eaa-9bd0-4fb85f458a40`): `index.html` = `jugar.html`, `build/modules-lib.js` y los 17
  `src/*.js` en el orden de carga.
- [ ] **Step 6:** Cierra el ledger con lo que quedó (desviaciones del diseño, valores ajustados, menores aplazados).
