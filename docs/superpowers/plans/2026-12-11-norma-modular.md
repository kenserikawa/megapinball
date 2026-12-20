# Norma modular y mesas generadas — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** Antes de jugar se elige el ancho y el largo de la mesa (×1,0–×1,5). El navegador genera
una mesa INFERNUM con módulos que cumplen una norma, la valida con física propia y se juega con bola
y flippers reales.

**Arquitectura:**
- Sculta fabrica una biblioteca de módulos de tamaño fijo, cada uno con su ficha `module.json`.
- `tools/build_modules.py` la empaqueta en `build/modules-lib.{json,js}`.
- En el navegador, scripts clásicos sin dependencias (`src/*.js`, espacio de nombres `globalThis.PB`)
  hacen el resto: validan fichas, construyen el marco, trazan tramos, simulan la física, generan y
  validan mesas, y llevan el estado del juego.
- `src/montaje.js` es lo único que toca three.js. Lo usan `jugar.html` y `modulos.html`.

**Tecnología:** Sculta 0.4.6 (`vendor/sculta/target/release/sculta`), Python 3.12 (solo biblioteca
estándar), Node 22 (`node --test`), three.js 0.170.0 por CDN, Chrome sin ventana para las
comprobaciones en navegador.

**Diseño:** `docs/superpowers/specs/2026-12-11-norma-modular-design.md`. Léelo antes de cada tarea; el
plan cita sus apartados como «§n».

## Restricciones globales

- **No modificar** `pinball.sculta`, `build.sh`, `index.html` ni `piezas.html`: otra sesión trabaja
  con ellos. Todo lo nuevo va en ficheros nuevos (y una sección nueva en `README.md`, tarea 17).
- La carpeta **no es un repositorio git** y el usuario no ha pedido commits. Cada tarea termina
  ejecutando la batería de pruebas, no con un commit.
- **`src/*.js`** son scripts clásicos con esta cabecera y este pie, y nada más los conecta entre sí:
  ```js
  (function () {
    const PB = globalThis.PB = globalThis.PB || {};
    if (typeof module !== 'undefined' && module.exports) { require('./geom.js'); /* sus dependencias */ }
    // ...
    PB.<nombre> = { /* API */ };
    if (typeof module !== 'undefined' && module.exports) module.exports = PB.<nombre>;
  })();
  ```
- **Sin three.js** en `rng`, `geom`, `norma`, `fisica`, `marco`, `tramos`, `ensamblar`, `generador` y
  `juego`. three.js solo en `montaje.js` y en las páginas.
- **file:// debe funcionar**: en el navegador nada de `import` de ficheros locales, Web Workers ni
  `fetch` de ficheros locales. La biblioteca llega por `<script src="build/modules-lib.js">`.
- **three.js**: el mismo importmap que `index.html`:
  `{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}`.
- **Espacio de mesa**: metros, Z arriba, +Y hacia el fondo. El origen es el punto medio entre los ejes
  de los flippers: `y_mesa = y_infernum + 0.405`, `x_mesa = x_infernum`. Conversión a three.js:
  `(x, y, z) → (x, z, -y)`. Un giro de mesa de θ grados alrededor de Z equivale a
  `rotation.y = θ·π/180` en three.js, y el espejo a `scale.x = -1` local.
- **Constantes**:
  - bola `R_BOLA = 0.0135`;
  - cristal `0.162`; `ALTURA_LIMITE = 0.135`; `MARGEN_BOLA = 0.032`;
  - pendiente `6.5`°, `G = 9.81`;
  - paso físico `1/1200` s, `VMAX = 6` m/s, `DT_MAX = 0.05` s por llamada.
- **Los módulos nunca se escalan.**
- **Determinismo**: nada en `src/` usa `Math.random`. Solo la página, al sortear una semilla nueva.
- Textos de la interfaz en español, con tildes correctas.
- **Sculta**: todo módulo debe pasar `eval --strict` con `WT=ok NM=0` en todas sus partes. No admite
  `import`, así que cada `.sculta` copia los helpers que use de `pinball.sculta` (líneas 9–31). Antes
  de modelar, lee la memoria [[sculta-gotchas]]: `mirror` une la copia, máximo 2048 macros, `text3d`
  limitado.
- **Puertos y procesos**: antes de abrir un puerto, `ccres comprobar puerto:<n>` y
  `ccres reservar puerto:<n> --hasta 2h --motivo "…"`; al acabar, `ccres liberar`. Detén solo los
  procesos que hayas lanzado tú, por su PID.
- **Pruebas**: `node --test "tests/*.test.js"` (rápidas) y `node --test tests/matriz.lento.js` (lenta).

## Foco de revisión

Fallos que el diseño implica, aunque no los nombra, y que más pueden afectar al jugador. Cada uno tiene
su prueba en la tarea indicada:

1. **Pestaña en segundo plano o un tirón de fotogramas** (`dt` enorme): la física no salta más de
   `DT_MAX` ni deja que la bola atraviese nada. Prueba en la tarea 3.
2. **La bola se escapa** por una junta entre el marco y un módulo: se emite `perdida` y la bola vuelve
   al lanzador; ninguna mesa generada la provoca. Pruebas en las tareas 13 y 14.
3. **Módulos reflejados**: huella, colisionadores, muro de un solo sentido y `cono_tiro` se reflejan
   bien. Prueba en la tarea 2.
4. **Semilla escrita a mano** (texto, vacía, negativa, decimal, enorme): se normaliza a un entero de 32
   bits, siempre igual para la misma entrada. Prueba en la tarea 1.
5. **Bola atascada durante la partida**, en un sitio que la validación no cubrió: a los 5 s quieta
   vuelve al lanzador. Prueba en la tarea 14.

---

## Mapa de ficheros

| Fichero | Responsabilidad |
|---|---|
| `src/rng.js` | Generador pseudoaleatorio con semilla, normalización y derivación de semillas |
| `src/geom.js` | Vectores 2D/3D, transformaciones de colocación y polígonos convexos |
| `src/norma.js` | Constantes de la norma, `validarFicha` y `colocar` (ficha → espacio de mesa) |
| `src/fisica.js` | Mundo físico: bola, colisionadores, flippers, activos, sensores y eventos |
| `src/marco.js` | Marco generado según `fx`, `fy`: medidas, franjas, zona libre y colisionadores |
| `src/tramos.js` | Trazado, reglas y colisionadores de los tramos |
| `src/ensamblar.js` | Mesa (JSON) + biblioteca → mundo físico listo |
| `src/generador.js` | Abanico de tiro, candidata, prueba sin dibujar, reintentos y mesa mínima |
| `src/juego.js` | Estado de la partida: lanzador, caída, atasco y reposición |
| `src/montaje.js` | Escena three.js de una mesa y vista de depuración de colisionadores y puertos |
| `modules/<id>/<id>.sculta` + `module.json` | Los seis módulos (§11) |
| `tools/build_modules.py` | Sculta → GLB por módulo → `build/modules-lib.{json,js}` |
| `tools/validar_modulos.js` | Pasa `validarFicha` a toda la biblioteca y escribe `build/modules-report.json` |
| `jugar.html` | Pantalla previa y juego |
| `modulos.html` | Catálogo de módulos |
| `tests/*.test.js`, `tests/matriz.lento.js`, `tests/navegador/comprobar.mjs` | Pruebas |

## Formatos compartidos

Todas las tareas usan estos formatos; están definidos una sola vez aquí.

**Colisionador en espacio de mesa.** Es lo que consume `fisica.js`; lo producen `norma.colocar`,
`marco.construir` y `tramos.colisionadores`. Todos llevan `instancia: string|null` y, opcionalmente,
`nodo: string` y `activo: {tipo, impulso?}`.

```
{forma:'muro',       a:[x,y], b:[x,y], grosor, z0, alto, material, paso?:[nx,ny]}   // paso: sentido en que deja pasar
{forma:'cilindro',   c:[x,y], r, z0, alto, material}
{forma:'caja',       c:[x,y,z], medias:[hx,hy,hz], giro, material}                  // giro en grados alrededor de Z
{forma:'capsula',    a:[x,y,z], b:[x,y,z], r, material}
{forma:'triangulos', tris:number[] /* 9 por triángulo */, material}
{forma:'sensor',     c:[x,y,z], medias:[hx,hy,hz], giro, evento, captura?:{retener, pos:[x,y,z], dir:[x,y,z], velocidad}}
```

**Evento:** `{tipo:'golpe'|'paso'|'captura'|'expulsion'|'caida'|'perdida'|'atasco', instancia, nodo?, t}`.
Un sensor emite `tipo = sensor.evento`. Un colisionador con `activo` emite `golpe`.

**Biblioteca:** `{ [id]: { ficha, info: { cajas:{[nodo]:[[minx,miny,minz],[maxx,maxy,maxz]]}, colTris:{[nodo]:number[]}, estanco:boolean, tieneTexto:boolean }, glb?: base64 } }`.
Todo en espacio de mesa, Z arriba.

**Colocado** (resultado de `norma.colocar`):

```
{ id, modulo, huella:[[x,y]] /* convexa, antihoraria */, margen, agujeros:[[[x,y]]],
  puertos:[{id, tipo, sentido, pos:[x,y,z], dir:[x,y,z], ancho, cono?:[a0,a1] /* grados absolutos de la dirección de llegada */}],
  colisionadores:Colisionador[], flippers:[{id, pivote:[x,y], L, r0, r1, alto, reposo, arriba, nodo}], alturaMax }
```

**Tramo:**
`{ id, tipo:'rampa'|'alambre'|'guia_suelo', desde:{instancia, puerto}, hasta:{instancia, puerto}|{caida:[x,y]}|{arco:'izq'|'der'}, puntos:[[x,y,z]], cambio?:int, lado?:'izq'|'der'|'ambos' }`.
- En una `rampa`, a partir del índice `cambio` el perfil pasa a alambre.
- En una `guia_suelo`, `lado` indica qué paredes se generan.

**Mesa:**
`{ codigo, norma:1, generador:1, fx, fy, semilla, variante, tirosQuitados, minima, orbitas:{izq,der}, instancias:[{id, modulo, pos:[x,y], giro, espejo}], tramos:Tramo[], tiros:[{instancia, puerto, flipper:'izq'|'der', d}] }`.

---

### Tarea 1: Base — `rng.js`, `geom.js` y utilidades de prueba

**Ficheros:**
- Crear: `src/rng.js`, `src/geom.js`, `tests/util.js`
- Prueba: `tests/rng.test.js`, `tests/geom.test.js`

**Interfaces:**
- Produce `PB.rng`:
  - `crear(semilla:uint32) → {siguiente():number∈[0,1), entre(a,b):number, entero(a,b):int (ambos incluidos), elegir(arr), elegirPeso(arr, fnPeso)}` (mulberry32);
  - `normalizarSemilla(entrada:string|number) → uint32|null`;
  - `derivar(semilla:uint32, k:int) → uint32`.
- Produce `PB.geom`:
  - vectores: `add2 sub2 dot2 len2 norm2 rot2(p, grados) add3 sub3 esc3 dot3 len3 norm3 cross3`;
  - colocación: `transformar2(p, col)`, `transformarDir2(d, col)`, `transformar3(p, col)`, con
    `col = {pos:[x,y], giro, espejo}` (primero el espejo x→-x, luego el giro, luego la traslación;
    `z` no cambia);
  - polígonos: `antihorario(poly) → poly`, `puntoEnPoligono(p, poly) → bool`,
    `distanciaPoligonos(a, b) → number` (0 si se solapan; convexos),
    `capsulaCortaPoligono(a:[x,y], b:[x,y], r, poly) → bool`;
  - distancias: `distPuntoSegmento2(p, a, b) → number`, `masCercanoSegmento3(p, a, b) → [x,y,z]`,
    `masCercanoTriangulo(p, a, b, c) → [x,y,z]`.
- Produce `tests/util.js`: `{ RAIZ, cargar(...nombres) → PB, biblioteca() → Biblioteca, cerca(a, b, tol) → bool }`.
  - `cargar` hace `require` de `src/<nombre>.js`.
  - `biblioteca` lee `build/modules-lib.json` y devuelve `{id: {ficha, info}}`.

- [ ] **Paso 1: escribe las pruebas que fallan**

```js
// tests/rng.test.js
const test = require('node:test'), assert = require('node:assert/strict');
const { cargar } = require('./util.js'); const { rng } = cargar('rng');
test('misma semilla, misma secuencia', () => {
  const a = rng.crear(48213), b = rng.crear(48213);
  for (let i = 0; i < 100; i++) assert.equal(a.siguiente(), b.siguiente());
});
test('normalizarSemilla', () => {
  assert.equal(rng.normalizarSemilla('48213'), 48213);
  assert.equal(rng.normalizarSemilla(48213.7), 48213);
  assert.equal(rng.normalizarSemilla(-5), 5);
  assert.equal(rng.normalizarSemilla(2 ** 40 + 3), 3);
  assert.equal(rng.normalizarSemilla('calavera'), rng.normalizarSemilla('calavera'));
  assert.ok(Number.isInteger(rng.normalizarSemilla('calavera')));
  assert.equal(rng.normalizarSemilla(''), null);
  assert.equal(rng.normalizarSemilla('   '), null);
});
test('derivar da semillas distintas y estables', () => {
  assert.notEqual(rng.derivar(7, 1), rng.derivar(7, 2));
  assert.equal(rng.derivar(7, 1), rng.derivar(7, 1));
});
```

```js
// tests/geom.test.js (aserciones clave)
// transformar2([0.01, 0], {pos:[1, 2], giro:90, espejo:false}) ≈ [1, 2.01]
// transformar2([0.01, 0], {pos:[0, 0], giro:0, espejo:true}) ≈ [-0.01, 0]
// distanciaPoligonos(cuadrado(0,0,1), cuadrado(1.5,0,1)) ≈ 0.5   (cuadrado(cx,cy,lado))
// distanciaPoligonos(cuadrado(0,0,1), cuadrado(0.5,0,1)) === 0
// capsulaCortaPoligono([-1,0],[1,0], 0.1, cuadrado(0,0.15,0.2)) === true
// capsulaCortaPoligono([-1,0],[1,0], 0.01, cuadrado(0,0.15,0.2)) === false
// antihorario(poligono horario) devuelve el orden inverso
// masCercanoTriangulo([0.2,0.2,1], [0,0,0],[1,0,0],[0,1,0]) ≈ [0.2,0.2,0]
```

- [ ] **Paso 2: ejecuta y comprueba que fallan**
  `node --test tests/rng.test.js tests/geom.test.js` → FAIL (`Cannot find module '../src/rng.js'`).
- [ ] **Paso 3: implementa `src/rng.js`, `src/geom.js` y `tests/util.js`** con la cabecera de las
  restricciones globales.
  - `normalizarSemilla`: texto recortado y vacío → `null`; texto numérico → número; número →
    `Math.floor(Math.abs(n)) % 2**32`; otro texto → FNV-1a de 32 bits.
  - `derivar`: mezcla `semilla ^ Math.imul(k, 0x9E3779B9)` con una ronda de mulberry32.
- [ ] **Paso 4: ejecuta y comprueba que pasan** → PASS.

### Tarea 2: La norma — `src/norma.js`

**Ficheros:**
- Crear: `src/norma.js`, `tests/fixtures/ficha-buena.json` (la ficha de ejemplo de §6.4)
- Prueba: `tests/norma.test.js`

**Interfaces:**
- Consume `PB.geom`.
- Produce `PB.norma`:
  - constantes: `{VERSION:1, ALTURA_LIMITE:0.135, MARGEN_BOLA:0.032, CLASES, FRANJAS, TIPOS_PUERTO, SENTIDOS, FORMAS, MATERIALES:['madera','plastico','goma','metal'], ACTIVOS:['bumper','sling','diana','scoop','flipper','compuerta'], EVENTOS}`;
  - `validarFicha(ficha, info?) → string[]` (vacía si es válida; cada mensaje empieza por la ruta del
    campo, p. ej. `"puertos[1].pos: …"`);
  - `colocar(ficha, info, col:{pos, giro, espejo}, idInstancia) → Colocado`.

Reglas de `validarFicha` (§6.4–§6.5):
- **Esquema**: campos obligatorios y tipos; `norma === 1`; `giro` es `[min, max]` con `min ≤ max`.
- **Puertos**: a 0.005 o menos del borde de la huella (en 2D).
- **Altura**: `altura_max ≤ 0.135`.
- **Con `info`**:
  - cada caja de `info.cajas` cumple `max.z ≤ altura_max + 0.001`;
  - los colisionadores caben en la unión de cajas de los nodos visibles, ampliada 0.01;
  - `info.estanco === true`;
  - `tieneTexto ⇒ espejable === false`;
  - todo `nodo` citado (`superficie.nodo`, `activos[].nodo`) existe en `info.cajas`.
- **Activos**: cada `activos[i].colisionador` es un índice válido.

Conversiones de `colocar` (de la ficha local al colisionador de mesa):
- `muro.linea` (polilínea) → un `muro` por segmento, con `z0: 0` salvo que la ficha diga otra cosa.
- `caja.centro/medidas` → `c/medias` (la mitad de las medidas).
- `superficie.nodo` → `triangulos` con `info.colTris[nodo]` transformados.
- `sensor.caja` → `sensor`; `captura.puerto` se resuelve al `pos/dir` del puerto colocado.
- `activos` → se copian a su colisionador como `activo:{tipo, impulso}` y `nodo`. Los de tipo
  `flipper` van a `Colocado.flippers`, con `pivote` transformado y `reposo/arriba` girados.
  - Con espejo, `reposo' = 180 - reposo` y `arriba' = 180 - arriba`, más el giro.
- **Espejo**:
  - la huella y los agujeros vuelven a orden antihorario;
  - `paso` se refleja;
  - `cono:[a0,a1]` se convierte en `[-a1, -a0]` antes de sumar el ángulo absoluto de la dirección del
    puerto. `cono_tiro` se mide respecto a `dir`, con 0 = la bola viaja exactamente según `dir`.

- [ ] **Paso 1: escribe las pruebas que fallan** — `tests/norma.test.js`:
  - `ficha de ejemplo válida`: `validarFicha(buena)` → `[]`.
  - `rechaza fichas rotas`, una aserción por caso, cada una con un mensaje que contiene el campo:
    - sin `puertos` → `/puertos/`;
    - `altura_max: 0.2` → `/altura_max/`;
    - puerto a 0.05 de la huella → `/puertos\[0\]/`;
    - `activos:[{tipo:'bumper', colisionador: 9}]` → `/activos\[0\]/`;
    - `norma: 2` → `/norma/`;
    - con `info.tieneTexto = true` y `espejable: true` → `/espejable/`;
    - `superficie` con un nodo que no existe en `info.cajas` → `/col_labio/`.
  - `colocar traslada y gira`: con `{pos:[0.1, 0.4], giro: 90, espejo:false}`, el puerto `boca` de la
    ficha buena queda en ≈ `[0.14, 0.4, 0]` con `dir ≈ [-1, 0, 0]`.
  - `colocar con espejo (foco 3)`:
    - un muro con `paso:[1,0]` queda con `paso ≈ [-1,0]`;
    - un `cono_tiro:[-20,10]` en un puerto con `dir:[0,1,0]` queda en `cono ≈ [80, 110]`;
    - la huella sigue antihoraria (área con signo > 0).
- [ ] **Paso 2:** `node --test tests/norma.test.js` → FAIL.
- [ ] **Paso 3: implementa `src/norma.js`** con las reglas y conversiones de arriba.
- [ ] **Paso 4:** `node --test "tests/*.test.js"` → PASS.

### Tarea 3: Física, núcleo — `src/fisica.js`

**Ficheros:**
- Crear: `src/fisica.js`
- Prueba: `tests/fisica.test.js`

**Interfaces:**
- Consume `PB.geom`.
- Produce `PB.fisica`:
  - constantes:
    `{G:9.81, PENDIENTE:6.5, PASO:1/1200, VMAX:6, DT_MAX:0.05, R_BOLA:0.0135, ROD:5/7, CRISTAL:0.162, MATERIALES:{madera:{e:0.3,mu:0.15}, plastico:{e:0.55,mu:0.12}, goma:{e:0.8,mu:0.25}, metal:{e:0.45,mu:0.08}}}`;
  - `crearMundo({limites:{xmin,xmax,ymin,ymax}, agujeros?:[[[x,y]]]}) → Mundo`.
- `Mundo`:
  - `{ t, bola:{p,v,activa,capturada}, anadir(col), ponerBola(p, v=[0,0,0]), quitarBola(), avanzar(dt) → Evento[] }`;
  - `anadirFlipper` llega en la tarea 4.

Comportamiento:
- **Gravedad** en espacio de mesa:
  `g = [0, -G·sin(6.5°), -G·cos(6.5°)]` = `[0, -1.1105, -9.7469]`.
- **Rodadura**: mientras la bola toca una superficie de normal `n` con `n.z > 0.5`, la componente de
  `g` tangente a esa superficie se multiplica por `ROD`.
- **Suelo**: el plano `z = 0` dentro de `limites`, salvo en los `agujeros`. Si el centro de la bola
  está dentro de un agujero, no hay suelo.
- **Choques**:
  - por formas: esfera contra muro (caja vertical de grosor `grosor`, de `z0` a `z0 + alto`),
    cilindro vertical, caja orientada, cápsula, triángulo (por las dos caras) y suelo;
  - respuesta: `v_n' = -e·v_n`, relativa a la velocidad del colisionador. La velocidad tangencial se
    reduce en `mu·|Δv_n|` sin cambiar de signo, y se separa la penetración.
- **Pasos**: `avanzar(dt)` recorta `dt` a `DT_MAX` y lo acumula; ejecuta pasos fijos de `PASO` y
  limita la velocidad a `VMAX`.
- **Rejilla**: celdas de 0.05 sobre `limites`; cada colisionador se inserta por su caja envolvente.
- **Orden**: los colisionadores se recorren en orden de inserción, para el determinismo.
- **`perdida`**: si la bola sale de `limites` ampliados 0.05, o `z > CRISTAL`, o `z < -0.1`; la bola
  queda inactiva.

- [ ] **Paso 1: escribe las pruebas que fallan** — `tests/fisica.test.js`. Mundo con
  `limites:{xmin:-1,xmax:1,ymin:-1,ymax:2}` salvo que se diga otra cosa.
  - `rueda pendiente abajo`: bola en `[0,0.5,R]` en reposo; tras 20 × `avanzar(0.05)`:
    - `|v_y + 0.7932| ≤ 0.016`;
    - `|z - R| ≤ 0.0005`.
  - `rebota en plástico`: muro de `[-0.1,0.3]` a `[0.1,0.3]`, grosor 0.004, alto 0.04, plástico. Bola
    en `[0,0.25,R]` con `v=[0,1,0]`; tras 0.1 s, `v_y ∈ [-0.62,-0.48]`.
  - `no atraviesa a 6 m/s`: el mismo muro, bola en `[0,0.2,R]` con `v=[0,6,0]`. Con 240 llamadas a
    `avanzar(PASO)`, en ninguna `p_y > 0.3`.
  - `dt enorme (foco 1)`: una sola llamada `avanzar(0.5)`:
    - `mundo.t ≤ 0.05 + 1e-9`;
    - la bola no cruza el muro.
  - `cilindro de goma`: cilindro `c:[0,0.3]`, `r:0.02`; bola de frente a 1 m/s → rebota a
    `0.8 ± 0.06` m/s.
  - `plataforma de triángulos`: dos triángulos forman un cuadrado de 0.2 a `z = 0.05`. La bola en
    `[0,0.5,0.05+R]` se mantiene a `|z - (0.05+R)| ≤ 0.001` mientras está encima, y cae (`z < 0.03`)
    al salir por el borde.
  - `raíles de cápsula`: dos cápsulas paralelas `r:0.0016` en `x = ±0.009`, de `[x,0.8,0.05]` a
    `[x,0.2,0.02]`. La bola puesta encima avanza sin caer: tras 0.3 s, `|x| < 0.003` y
    `z > 0.02 + 0.010`.
  - `agujero`: con `agujeros:[cuadrado(0,0.3,0.05)]`, una bola que rueda hacia él tiene `z < 0` en
    0.5 s.
  - `perdida`: `v=[0,0,3]` → un evento `perdida` y `bola.activa === false`.
  - `determinista`: dos mundos con la misma secuencia → posiciones idénticas (`deepEqual`) tras 2 s.
- [ ] **Paso 2:** `node --test tests/fisica.test.js` → FAIL.
- [ ] **Paso 3: implementa `src/fisica.js`** con lo descrito.
- [ ] **Paso 4:** `node --test "tests/*.test.js"` → PASS.

### Tarea 4: Física — flippers, activos, compuertas, sensores y captura

**Ficheros:**
- Modificar: `src/fisica.js`
- Prueba: `tests/fisica_activos.test.js`

**Interfaces:**
- `Mundo.anadirFlipper({id, pivote:[x,y], L, r0, r1, alto, reposo, arriba}) → Flipper`.
  - `Flipper = {id, angulo, pulsar(on:boolean)}`; ángulos en grados de mesa.
  - La pala es la forma de `flip()`: dos círculos `r0`, `r1` a distancia `L`, unidos por sus
    tangentes.
  - Sube a `30` rad/s y baja a `15` rad/s, entre `reposo` y `arriba`. La velocidad de la pala en el
    punto de contacto es `ω × r`.
- **Activos** sobre un colisionador:
  - `bumper`/`sling`: `v_n' = e·|v_n| + impulso` (por defecto 1.0 y 0.8);
  - `diana`: rebota normal.
  Todos emiten `golpe` con `instancia` y `nodo`.
- **Muro con `paso:[nx,ny]`**: solo choca si `dot(v, paso) < 0`.
- **Sensor**: emite al entrar el centro de la bola. Vuelve a emitir tras salir y entrar de nuevo.
- **Sensor con `captura`**: al entrar, emite `captura` y pone `bola.capturada = true`, con la bola
  quieta y oculta a la física. Tras `retener` s, emite `expulsion` y pone la bola en `pos` con
  `v = dir·velocidad`.

- [ ] **Paso 1: escribe las pruebas que fallan** — `tests/fisica_activos.test.js`. Flipper izquierdo
  de INFERNUM:
  `{id:'izq', pivote:[-0.09,0], L:0.075, r0:0.0145, r1:0.0088, alto:0.024, reposo:-28, arriba:26.4}`.
  - `golpe pleno`: bola en reposo apoyada sobre la pala a `d = 0.065` del pivote; `pulsar(true)` →
    en 0.1 s, `|v| ∈ [3, 4]` m/s.
  - `golpe flojo`: con `d = 0.03` → `|v| ≥ 1.5`.
  - `la pala no atraviesa la bola`: durante el golpe pleno, en cada paso, la distancia del centro de
    la bola al eje de la pala es `≥ R + radio_pala(d) − 0.001`.
  - `bumper`: impulso 1.0, goma. La bola llega de frente a 0.5 m/s → sale a `1.4 ± 0.07`, con un
    evento `golpe` de `instancia:'b1'`.
  - `sling`: impulso 0.8 → sale a `e·v + 0.8` con la misma tolerancia.
  - `compuerta`: un muro con `paso:[0,1]` deja pasar una bola que va a +Y y rebota la que va a −Y.
  - `sensor`: cruzar dos veces da dos eventos `paso`; quedarse dentro no da más.
  - `captura`: `retener 1.0`, `velocidad 1.6`, `dir [0,-1,0]`:
    - eventos `captura` y luego `expulsion` a `1.0 ± 0.01` s;
    - después, `v ≈ [0,-1.6,0]` y `p` igual a `pos`.
- [ ] **Paso 2:** `node --test tests/fisica_activos.test.js` → FAIL.
- [ ] **Paso 3: implementa** flippers, activos, paso, sensores y captura en `src/fisica.js`.
- [ ] **Paso 4:** `node --test "tests/*.test.js"` → PASS. Si el golpe pleno no da 3–4 m/s, ajusta
  solo las velocidades angulares (anótalas en `PB.fisica.FLIPPER = {subida, bajada}`).

### Tarea 5: El marco — `src/marco.js`

**Ficheros:**
- Crear: `src/marco.js`
- Prueba: `tests/marco.test.js`

**Interfaces:**
- Consume `PB.geom` y `PB.fisica` (solo en las pruebas).
- Produce `PB.marco.velocidadLanzador(tension:number∈[0,1]) → 1.5 + 2.0·tension` (m/s; el lanzador es del marco, y lo usan el generador y el juego).
- Produce `PB.marco.construir(fx, fy, {orbitas:{izq:boolean, der:boolean}} = {orbitas:{izq:false,der:false}}) → Marco`:

```
{ fx, fy, limites, franjas:{baja:[y0,y1], tiros:[y0,y1], alta:[y0,y1]}, zonaLibre:[[x,y]],
  medidas:{ancho, largo, xc, xmin, xmax, ymin, ymax, r, centroArco:[x,y], paredIzq, caraLanzador, ytopLanzador, carril:{x0,x1,xBola}, reposoBola:[x,y,z]},
  colisionadores:Colisionador[] }
```

Valores fijados (§7, §5; ver la corrección de outlanes):
- `fx`, `fy` se recortan a `[1, 1.5]` y se redondean a pasos de 0.05.
- **Medidas**:
  - `ancho = 0.56·fx`, `largo = 1.16·fy`, `xc = 0.024`;
  - `xmin/xmax = xc ∓ ancho/2`, `ymin = -0.175`, `ymax = ymin + largo`;
  - `r = ancho/2 - 0.02`, `centroArco = [xc, ymax - 0.02 - r]`;
  - `paredIzq = xc - r`, `caraLanzador = xc + r - 0.048`;
  - `limites = {xmin, xmax, ymin, ymax}`.
- **Franjas**: `baja = [-0.175, 0.25]`; con `libre = ymax - 0.25`, `tiros = [0.25, 0.25 + 0.45·libre]`
  y `alta = [tiros[1], ymax]`.
- **Lanzador**:
  - muro de madera centrado en `x = xc + r - 0.043`, grosor 0.010, alto 0.05, de `ymin` a
    `ytopLanzador = centroArco[1] - 0.085`;
  - `carril = {x0: xc + r - 0.038, x1: xc + r, xBola: xc + r - 0.019}`;
  - `reposoBola = [xBola, -0.11, 0.0135]`.
- **Compuerta**: muro de metal de `[xc + r - 0.043, ytopLanzador]` a `[xc + r, ytopLanzador + 0.04]`,
  grosor 0.003, alto 0.04, con `paso` = la normal del segmento que apunta a +Y. Lleva
  `activo:{tipo:'compuerta'}` y `nodo:'compuerta'`.
- **Arco**: muro de madera por la circunferencia `(centroArco, r + 0.005)`, de 0° a 180° en tramos de
  5°, grosor 0.01, alto 0.06.
- **Paredes rectas**:
  - izquierda: `x = paredIzq - 0.005`, desde lo alto del embudo izquierdo (o `ymin` si no hay embudo)
    hasta `centroArco[1]`;
  - derecha: `x = xc + r + 0.005`, de `ymin` a `centroArco[1]`.
- **Outlanes y embudos** (solo si `fx > 1`), por lado:
  - una guía exterior de outlane, centrada en `x = ∓0.240`, grosor 0.008, alto 0.04, de `y = -0.06`
    a `0.215`;
  - un embudo: muro de `[∓0.240, 0.215]` a la pared (`paredIzq` o `caraLanzador`), a 35° del eje +Y.
  Con `fx = 1`, las paredes hacen de cara exterior del outlane y queda en 0.028 libre, como en
  INFERNUM.
- **Deflector** en el extremo del arco de cada lado sin órbita: muro de goma de 0.06 a 45° hacia el
  interior, desde `[paredIzq, centroArco[1]]` (izquierda) o `[caraLanzador, centroArco[1]]` (derecha).
- **Caída**: sensor `evento:'caida'` que cubre `x ∈ [xmin, xmax]`, `y ∈ [ymin, -0.10]`,
  `z ∈ [-0.05, 0.05]`.
- **`zonaLibre`**: polígono convexo de la zona de juego, por encima de `0.25` y entre `paredIzq` y
  `caraLanzador`, menos los embudos (recórtalo a la altura del extremo superior de los embudos) y
  hasta `centroArco[1]` más el semicírculo del arco. Es una aproximación convexa: el generador también
  comprueba que la huella no corta ningún colisionador del marco.

- [ ] **Paso 1: escribe las pruebas que fallan** — `tests/marco.test.js`:
  - `medidas base`: `construir(1,1)`:
    - `r = 0.26` y `centroArco = [0.024, 0.705]`;
    - `ymax = 0.985`;
    - `franjas.tiros ≈ [0.25, 0.58075]`;
    - `reposoBola ≈ [0.265, -0.11, 0.0135]`;
    - `paredIzq ≈ -0.236` y `caraLanzador ≈ 0.236`.
  - `medidas ×1,5`: `construir(1.5,1.5)` → `r = 0.40`, `ymax = 1.565`, `paredIzq ≈ -0.376`,
    `caraLanzador ≈ 0.376`.
  - `recorta y redondea`: `construir(1.53, 0.9)` → `fx = 1.5`, `fy = 1`; `construir(1.123, 1)` →
    `fx = 1.1`.
  - `outlane de 0.028`: en `fx ∈ {1, 1.25, 1.5}`, el hueco libre entre `x = -0.208` y la cara más
    cercana del marco a la altura `y = 0.1` es `0.028 ± 0.001`.
  - `lanzamiento al arco`: mundo con solo el marco; bola en `reposoBola` con `v = [0, 3.5, 0]`:
    - pasa por encima de `ytopLanzador`;
    - en 3 s está en `x < caraLanzador`;
    - después nunca vuelve a estar a la vez en `x > caraLanzador + R` e `y < ytopLanzador`;
    - en 8 s emite `caida`.
  - `embudo lleva al outlane`: `construir(1.5,1)`; bola soltada en `[paredIzq + 0.02, 0.6, R]` →
    `caida` en 4 s, sin `perdida`.
- [ ] **Paso 2:** `node --test tests/marco.test.js` → FAIL.
- [ ] **Paso 3: implementa `src/marco.js`** con los valores de arriba.
- [ ] **Paso 4:** `node --test "tests/*.test.js"` → PASS.

### Tarea 6: Biblioteca de módulos y primer módulo, `bumper`

**Ficheros:**
- Crear: `tools/build_modules.py`, `tools/validar_modulos.js`, `modules/bumper/bumper.sculta`,
  `modules/bumper/module.json`
- Prueba: `tests/modulos.test.js`

**Interfaces:**
- **`python3 tools/build_modules.py [--solo <id>]`**: código de salida ≠ 0 si algo falla. Para cada
  `modules/<id>/`:
  1. ejecuta `vendor/sculta/target/release/sculta eval --strict --critique --scene --out build/modules/<id>.glb modules/<id>/<id>.sculta`,
     con la salida en `build/modules/<id>.log`. Falla si el código no es 0 o si alguna línea `- <parte>:`
     no contiene `WT=ok NM=0`;
  2. lee el GLB (trozo JSON y trozo BIN). Por nodo, calcula la caja con el `min/max` del accesor
     `POSITION` más su `translation`; para los nodos `col_*`, los triángulos (posiciones + índices);
     todo pasado de glTF a mesa con `(x, y, z) → (x, -z, y)`, redondeado a 5 decimales;
  3. `tieneTexto = 'text3d(' in fuente`; `estanco` = todas las partes con `WT=ok NM=0`;
  4. escribe `build/modules-lib.json` =
     `{"version":1, "modulos":{<id>:{"ficha":…, "info":{cajas, colTris, estanco, tieneTexto}, "glb":"<base64>"}}}`
     y `build/modules-lib.js` = `window.PINBALL_MODULES = <el mismo JSON>;`;
  5. ejecuta `node tools/validar_modulos.js` y propaga su código de salida.
- **`node tools/validar_modulos.js`**: carga `src/geom.js` y `src/norma.js`, pasa `validarFicha` a cada
  módulo, escribe `build/modules-report.json` (`{<id>: {errores:[…], partes:n}}`) e imprime una línea
  por módulo. Sale con 1 si hay errores.
- **Módulo `bumper`** (§11). Geometría de `pinball.sculta` líneas 251–263, recentrada en el origen:
  - **partes**: `skirt`, `body`, `ring`, `anim_cap` (con `pivot((0,0,0.031))`), `sigil` y `spikes`;
    con sus `mat()`;
  - **ficha**:
    - `clase:'obstaculo'`, `franjas:['alta','tiros']`, `giro:[-180,180]`, `espejable:true`,
      `altura_max:0.06`;
    - `huella`: octógono de radio 0.036, `margen:0.032`;
    - colisionadores:
      `[{forma:'cilindro', centro:[0,0], radio:0.0235, z0:0.006, alto:0.026, material:'goma'}]`;
    - `activos:[{tipo:'bumper', colisionador:0, impulso:1.0, nodo:'anim_cap'}]`;
    - `eventos:['golpe']`.

- [ ] **Paso 1: escribe la prueba que falla** — `tests/modulos.test.js`:
  - `biblioteca compilada`: `biblioteca()` contiene `bumper`, con `info.estanco === true` y
    `validarFicha(ficha, info)` vacío.
  - `el bumper golpea`: `colocar` el bumper en `[0, 0.6]` y añadirlo a un mundo. Una bola a 0.5 m/s
    hacia su centro sale a `≥ 1.3` m/s, con un evento `golpe` de `instancia` igual al id dado.
- [ ] **Paso 2:** `node --test tests/modulos.test.js` → FAIL (no existe `build/modules-lib.json`).
- [ ] **Paso 3: implementa** `tools/build_modules.py`, `tools/validar_modulos.js` y el módulo
  `bumper`.
- [ ] **Paso 4:** `python3 tools/build_modules.py` → sale con 0 y escribe `bumper: 0 errores`.
- [ ] **Paso 5:** `node --test "tests/*.test.js"` → PASS.

### Tarea 7: Módulo `zona_baja` y `src/ensamblar.js`

**Ficheros:**
- Crear: `modules/zona_baja/zona_baja.sculta`, `modules/zona_baja/module.json`, `src/ensamblar.js`
- Modificar: `tests/modulos.test.js`
- Prueba: `tests/ensamblar.test.js`

**Interfaces:**
- Consume `PB.norma.colocar`, `PB.marco.construir`, `PB.fisica.crearMundo` y `PB.tramos` (si existe;
  en esta tarea, con 0 tramos).
- Produce `PB.ensamblar.mundo(mesa, biblioteca) → { mundo, marco, colocados:{[instancia]:Colocado}, flippers:{izq:Flipper, der:Flipper} }`.
  - construye `marco.construir(mesa.fx, mesa.fy, {orbitas: mesa.orbitas})`;
  - crea el mundo con `limites` del marco y `agujeros` de todos los colocados;
  - añade los colisionadores del marco, de cada instancia y de cada tramo (`PB.tramos.colisionadores`,
    tarea 9);
  - añade los flippers de los colocados.
- **Módulo `zona_baja`**: `clase:'marco'`, anclaje en el origen de mesa y siempre en `pos [0,0]`,
  giro 0.
  - **Geometría**: la de `pinball.sculta` con `y + 0.405`:
    - inlanes, bloques y remates: líneas 163–171 (sin `shooter_wall` ni `orbit_guide`, que son del
      marco y de los tramos);
    - flippers y gomas: 383–396, sin `flipper_upper`;
    - slings, postes y gomas: 399–412;
    - apron y vidrieras: 452–473 (`text3d` de `apron_text` ⇒ `espejable:false`);
    - insertos `pentagram_*` y `shoot_again`: 428–434.
  - **Nodos animados**: `anim_flipper_izq` y `anim_flipper_der` (unión de la pala y su goma), con
    `pivot` en `(∓0.090, 0, 0)`.
  - **Colisionadores**:
    - muros de las guías de inlane (madera), de los bloques bajos (madera) y de las gomas de sling
      (goma);
    - la hipotenusa de cada sling con `activo sling` (impulso 0.8);
    - cilindros de los postes (goma).
  - **Activos `flipper`**:
    `{tipo:'flipper', id:'izq', pivote:[-0.09,0], L:0.075, r0:0.0145, r1:0.0088, alto:0.024, reposo:-28, arriba:26.4, nodo:'anim_flipper_izq'}`
    y el derecho con `pivote:[0.09,0]`, `reposo:208`, `arriba:153.6`.
  - **Sensores**:
    - `zona_izq` y `zona_der`: `evento:'paso'`, `centro [∓0.05, 0.02, 0.0135]`,
      `medidas [0.10, 0.06, 0.04]`;
    - `nodo` = su nombre.
  - **Puertos de retorno** (`sentido:'entrada'`):
    - `retorno_izq_alto` (`alambre`, `pos [-0.186, 0.19, 0.008]`, `dir [0,-1,-0.2]`);
    - `retorno_der_alto` (espejo en x);
    - `retorno_izq_lateral` (`suelo`, `pos [-0.186, 0.235, 0]`, `dir [0,-1,0]`, `ancho 0.03`);
    - `retorno_der_lateral` (espejo en x).
  - **Huella**: el rectángulo `x ∈ [-0.236, 0.236]`, `y ∈ [-0.175, 0.25]`, con `margen: 0`.
  - `franjas:['baja']`, `giro:[0,0]`.

- [ ] **Paso 1: escribe las pruebas que fallan** — `tests/ensamblar.test.js`, con
  `mesa = {fx:1, fy:1, orbitas:{izq:false,der:false}, instancias:[{id:'zb', modulo:'zona_baja', pos:[0,0], giro:0, espejo:false}], tramos:[]}`:
  - `llega al flipper`: bola soltada en `[-0.15, 0.5, R]` → evento `paso` con `nodo:'zona_izq'` en
    4 s.
  - `retiene con el flipper arriba`: con `flippers.izq.pulsar(true)`, una bola soltada en
    `[-0.20, 0.30, R]` baja por el inlane izquierdo y a los 3 s tiene `|v| < 0.05` e `y > 0`.
  - `golpe desde la zona baja`: tras retenerla, `pulsar(false)`, espera 0.3 s y `pulsar(true)` → la
    bola sale con `v_y > 1.5` en 0.2 s.
  - `sin flippers cae`: una bola soltada en `[0, 0.3, R]` sin pulsar nada → `caida` en 5 s.
  - En `tests/modulos.test.js`, `zona_baja válida`: `validarFicha` vacío y `info.estanco`.
- [ ] **Paso 2:** `python3 tools/build_modules.py` (falla hasta que exista el módulo) y
  `node --test tests/ensamblar.test.js` → FAIL.
- [ ] **Paso 3: implementa** el módulo `zona_baja` y `src/ensamblar.js`.
- [ ] **Paso 4:** `python3 tools/build_modules.py && node --test "tests/*.test.js"` → PASS.

### Tarea 8: Módulo `diana` (banco de tres)

**Ficheros:**
- Crear: `modules/diana/diana.sculta`, `modules/diana/module.json`
- Modificar: `tests/modulos.test.js`

**Interfaces:**
- El módulo `diana` es un **banco de 3 dianas** de arco gótico (`standups`, línea 424, y `archpoly`)
  separadas 0.024 en x, sobre un poste cada una. Así se evita que el generador tenga que juntar dianas
  sueltas violando su `margen`.
- **Partes** `anim_diana_0..2`, cada una con su `pivot`.
- **Colisionadores**: una `caja` de plástico por diana, `medidas [0.020, 0.006, 0.028]`, `z0 0`, con
  `activo diana` y `nodo:'anim_diana_<i>'`.
- `clase:'obstaculo'`, `franjas:['tiros','alta']`, `giro:[-60,60]`, `espejable:true`,
  `altura_max:0.04`, huella rectangular ajustada, `margen:0.032`, `eventos:['golpe']`.

- [ ] **Paso 1: escribe la prueba que falla** en `tests/modulos.test.js`: `la diana del centro avisa`.
  - La diana se coloca en `[0, 0.5]` con giro 0. Una bola a 1 m/s hacia `+Y` desde `[0, 0.40, R]`
    produce un evento `golpe` con `nodo:'anim_diana_1'` y rebota (`v_y < 0`).
  - `validarFicha` vacío.
- [ ] **Paso 2:** `node --test tests/modulos.test.js` → FAIL.
- [ ] **Paso 3: modela el módulo.**
- [ ] **Paso 4:** `python3 tools/build_modules.py && node --test "tests/*.test.js"` → PASS.

### Tarea 9: Tramos — `src/tramos.js`

**Ficheros:**
- Crear: `src/tramos.js`
- Prueba: `tests/tramos.test.js`

**Interfaces:**
- Consume `PB.geom`.
- Produce `PB.tramos`:
  - `RAILES = [[0.009,0],[-0.009,0],[0.0155,0.012],[-0.0155,0.012]]`, `R_RAIL = 0.0016` (los de
    `tools/gen_wires.py`); `PERFIL_RAMPA = {anchoInterior:0.038, alturaPared:0.017}`;
    `ANCHO_GUIA = 0.036`;
  - `trazar({desde:{pos,dir}, hasta:{pos,dir}, via=[], paso=0.01}) → [[x,y,z]]`. Catmull-Rom
    centrípeta por `[desde.pos, desde.pos + 0.03·desde.dir, ...via, hasta.pos − 0.03·hasta.dir, hasta.pos]`,
    remuestreada cada `paso` m de longitud de arco;
  - `comprobar(tramo, {colocados:Colocado[], tramos:Tramo[], marco}) → string[]`, con las reglas de §7.4:
    - pendiente en el sentido de la marcha ≤ 20° al subir y ≤ 30° al bajar (`guia_suelo` va siempre
      a `z = 0`);
    - radio de curvatura horizontal ≥ 0.06, medido con puntos separados unos 0.03;
    - `z ≤ 0.135`;
    - a más de 0.10 en horizontal de sus extremos: si pasa sobre una huella o sobre suelo, su parte de
      abajo (`z − 0.003`) está a 0.035 o más;
    - frente a otros tramos a menos de 0.05 en horizontal, la separación vertical es ≥ 0.04;
    - tipos compatibles: `rampa → rampa|alambre|suelo`, `alambre → alambre|suelo`;
  - `colisionadores(tramo) → Colisionador[]`:
    - `rampa`: `triangulos` para el suelo y las paredes del perfil, hasta `cambio`; desde ahí,
      cápsulas de los 4 raíles;
    - `alambre`: cápsulas de los 4 raíles (`r = R_RAIL`, segmentos entre puntos consecutivos);
    - `guia_suelo`: muros de metal, grosor 0.004, alto 0.04, a `±(ANCHO_GUIA/2 + 0.002)` según `lado`;
    - siempre, un sensor `evento:'paso'` con `instancia = tramo.id` y `nodo:'fin'` en el último punto
      (medias 0.02).

- [ ] **Paso 1: escribe las pruebas que fallan** — `tests/tramos.test.js`:
  - `trazar respeta extremos`: el primer y el último punto coinciden con `desde.pos` y `hasta.pos`;
    los puntos están separados `0.01 ± 0.002`.
  - `comprobar detecta`: un tramo que sube 0.1 en 0.2 (≈ 27°) → mensaje `/pendiente/`; uno que llega
    a `z = 0.15` → `/0.135/`; una curva de radio 0.03 → `/radio/`.
  - `una rampa válida pasa`: de `{pos:[0,0.28,0.03], dir:[0,1,0.3]}` a `{pos:[-0.186,0.19,0.008], dir:[0,-1,-0.2]}`
    con `via [[-0.03,0.70,0.10],[-0.20,0.62,0.09],[-0.205,0.35,0.04]]` y `cambio` en el punto más alto
    → `comprobar` vacío en el marco `(1,1)` sin colocados.
  - `la bola recorre la rampa`: un mundo con solo los colisionadores de esa rampa (y suelo). Una bola
    en el primer punto con `v = 1.8·desde.dir` → en 4 s, evento `paso` con `nodo:'fin'`.
- [ ] **Paso 2:** `node --test tests/tramos.test.js` → FAIL.
- [ ] **Paso 3: implementa `src/tramos.js`** y haz que `ensamblar.mundo` añada los colisionadores de
  `mesa.tramos`.
- [ ] **Paso 4:** `node --test "tests/*.test.js"` → PASS. Si la bola no completa la rampa, ajusta
  `via` en la prueba antes que las reglas de §7.4.

### Tarea 10: Módulos `rampa_entrada` y `orbita_entrada`

**Ficheros:**
- Crear: `modules/rampa_entrada/{rampa_entrada.sculta,module.json}`,
  `modules/orbita_entrada/{orbita_entrada.sculta,module.json}`
- Modificar: `tests/modulos.test.js`

**Interfaces:**
- **`rampa_entrada`**: la ficha de ejemplo de §6.4 tal cual (puertos `boca` y `salida`, muros
  laterales, `superficie` `col_labio`, sensor `paso`).
  - **Geometría**: el arranque de las rampas de INFERNUM (`_ramp_u`, `_lr` líneas 269–272, los
    primeros 0.13 m) y su arco de entrada (`ramp_arches`, línea 276), recentrados con la boca en
    `y = -0.04`.
  - `col_labio`: menos de 40 triángulos, de `z = 0` en `y = -0.02` a `z = 0.03` en `y = 0.09`.
- **`orbita_entrada`**: boca de órbita.
  - **Colisionadores**: un poste de goma (`cilindro r 0.0055`) en la esquina interior inferior y un
    muro guía en el lado interior.
  - **Geometría**: postes y chevrons de INFERNUM.
  - **Canal**: su lado exterior está en `x local = -0.020`. El generador lo pega a la pared izquierda;
    para la derecha lo refleja.
  - **Puertos**:
    - `boca`: `suelo`, `ambos`, `pos [0,-0.035,0]`, `dir [0,1,0]`, `ancho 0.036`, `cono_tiro [-25,25]`;
    - `salida`: `suelo`, `ambos`, `pos [0,0.035,0]`, `dir [0,1,0]`, `ancho 0.036`.
  - Sensor `paso` atravesando el canal.
  - `franjas:['tiros']`, `giro:[-10,10]`, `espejable:true`, `altura_max:0.05`.

- [ ] **Paso 1: escribe las pruebas que fallan** en `tests/modulos.test.js`:
  - `entra en la rampa`: `rampa_entrada` colocada en `[0,0.3]` más un tramo `rampa` recto de su
    `salida` a `[0,0.6,0.08]`. Una bola en `[0,0.20,R]` con `v=[0,2.5,0]` da `paso` del módulo y
    `paso`/`fin` del tramo en 3 s.
  - `entra en la órbita`: `orbita_entrada` colocada en `[-0.216, 0.45]`, giro 0, más un tramo
    `guia_suelo` con `lado:'der'` desde su `salida` hasta `[-0.216, 0.705, 0]`, con marco `(1,1)`. Una
    bola en `[-0.216, 0.36, R]` con `v=[0,2.5,0]` da `paso` del módulo y `fin` del tramo.
  - Ambas fichas válidas.
- [ ] **Paso 2:** `node --test tests/modulos.test.js` → FAIL.
- [ ] **Paso 3: modela los dos módulos.**
- [ ] **Paso 4:** `python3 tools/build_modules.py && node --test "tests/*.test.js"` → PASS.

### Tarea 11: Módulo `scoop_calavera`

**Ficheros:**
- Crear: `modules/scoop_calavera/{scoop_calavera.sculta,module.json}`
- Modificar: `tests/modulos.test.js`

**Interfaces:**
- **Geometría**:
  - calavera de `_skull_bone`, `_skull_teeth` y `_skull_eyes` (líneas 35–45), escala 0.06, mirando a
    −Y, con su centro en `[0, 0.055]`;
  - anillo y fondo del scoop (`skull_scoop*`, líneas 229–231) en el origen.
- **Agujero**: polígono de 16 lados de radio 0.016 en el origen.
- **Colisionadores**:
  - cilindro de hueso `r 0.032` en `[0, 0.055]`, alto 0.05, material `plastico`;
  - dos muros de goma que forman una U abierta hacia −Y alrededor del agujero;
  - sensor `captura`: centro `[0,0,-0.01]`, medidas `[0.02,0.02,0.03]`,
    `captura:{retener:1.0, puerto:'expulsion', velocidad:1.6}`.
- **Puertos**:
  - `boca`: `captura`, `entrada`, `pos [0,-0.016,0]`, `dir [0,1,0]`, `ancho 0.03`, `cono_tiro [-35,35]`;
  - `expulsion`: `suelo`, `salida`, `pos [0,-0.03,0.0135]`, `dir [0,-1,0]`.
- `activos:[{tipo:'scoop', colisionador:<índice del sensor>}]`, `eventos:['captura','expulsion']`.
- `franjas:['tiros','alta']`, `giro:[-60,60]`, `espejable:true`, `altura_max:0.09`, huella que cubre
  la calavera y la U, `margen:0.032`.

- [ ] **Paso 1: escribe la prueba que falla**: `el scoop captura y expulsa`. Colocado en `[0,0.5]`,
  giro 30. Una bola desde `[0,0.40,R]` hacia el agujero a 1 m/s:
  - da `captura` y, a `1.0 ± 0.02` s, `expulsion`;
  - la velocidad tras la expulsión es ≈ `1.6·rot2([0,-1], 30)`.
  - Ficha válida.
- [ ] **Paso 2:** `node --test tests/modulos.test.js` → FAIL.
- [ ] **Paso 3: modela el módulo.**
- [ ] **Paso 4:** `python3 tools/build_modules.py && node --test "tests/*.test.js"` → PASS.

### Tarea 12: Generador — abanico de tiro y candidata (§9, pasos 1–3)

**Ficheros:**
- Crear: `src/generador.js`
- Prueba: `tests/generador.test.js`

**Interfaces:**
- Consume `PB.rng`, `PB.geom`, `PB.norma`, `PB.marco`, `PB.tramos`, `PB.ensamblar` y `PB.fisica`.
- Produce `PB.generador`:
  - `VERSION = 1`;
  - `abanico(biblioteca, lado:'izq'|'der') → [{d, origen:[x,y], dir:[x,y], velocidad}]`, con
    memoria por biblioteca;
  - `candidata(fx, fy, semilla, biblioteca) → Mesa | {fallo:string}`;
  - `codigo(mesa) → string`.

Algoritmo:
- **Abanico**: para `d = 0.020, 0.025, …, 0.070` (11 valores), un mundo con solo la `zona_baja`. La
  bola, en reposo, se apoya sobre la pala en reposo a distancia `d`; se pulsa en `t = 0`. A los 0.15 s
  se registran `origen` (posición 2D) y `dir`/`velocidad` (de `v`). Es igual para todas las mesas
  porque la zona baja no cambia.
- **Candidata**, con `r = rng.crear(semilla)`:
  1. **Marco**: `marco.construir(fx, fy)`; con las órbitas ya decididas, se reconstruye con
     `{orbitas}`.
  2. **Tiros**: `n = 2 + Math.round((fx - 1) / 0.25)`. Para cada tiro:
     - elige por `peso` entre los módulos `recorrido` de franja `tiros`. Como mucho una
       `orbita_entrada` por lado y dos `scoop_calavera`;
     - elige un flipper y un rayo de su abanico, y una distancia sobre el rayo que deje la boca dentro
       de `franjas.tiros`;
     - fija `giro` para que la dirección del rayo entre en el `cono` de la boca, dentro de `giro` del
       módulo, y usa `espejo` con probabilidad 0.5 si es espejable;
     - **órbitas**: `x` pegada a la pared del lado (exterior del canal sobre `paredIzq` o
       `caraLanzador`) y solo `y` libre;
     - **comprobación geométrica**:
       - la huella no se solapa con otras (`distanciaPoligonos ≥ max(margen)`);
       - la huella está dentro de `zonaLibre`;
       - la huella no corta muros del marco;
       - el pasillo `capsulaCortaPoligono(origen, boca, R_BOLA)` está libre de otras huellas.
     - Si falla, prueba otro rayo o `y` (hasta 30 intentos por tiro). Si no lo consigue, devuelve
       `{fallo:'tiro <i>'}`.
  3. **Retornos** (§9, paso 2):
     - `rampa_entrada`: un tramo `rampa`, con `cambio` en su punto más alto (z ≤ 0.10), hasta un
       `retorno_*_alto` libre de la zona baja, por `via` pegadas a la pared de ese lado; o una
       `caida` en la franja alta;
     - `orbita_entrada`: un tramo `guia_suelo` hasta `{arco: lado}`, que sube por la pared hasta
       `centroArco[1]` y sigue el arco 40° a radio `r - 0.040`;
     - `scoop_calavera`: sin tramo; su retorno es su `expulsion`. Elige `giro` para que `expulsion`
       apunte hacia el flipper del tiro.
     - Cada tramo debe pasar `tramos.comprobar`; si no, prueba otra `via` u otro retorno (hasta 10
       veces) y, si no, falla.
  4. **Relleno** (§9, paso 3):
     - bumpers en grupos de 2–3 en `franjas.alta`: al menos 3, y uno más por cada 0.04 m² de área
       alta por encima de la de `(1,1)`, hasta 6;
     - un banco de `diana` en `franjas.tiros` si cabe;
     - mismas comprobaciones de huella; además, sin cortar ningún pasillo de tiro ni tramo con
       `z < 0.05`.
- **Resultado**: `Mesa` con `variante: 0`, `tirosQuitados: 0`, `minima: false` y
  `codigo = 'INF-' + fx.toFixed(2) + 'x' + fy.toFixed(2) + '-' + semilla`.

- [ ] **Paso 1: escribe las pruebas que fallan** — `tests/generador.test.js`:
  - `abanico`: 11 rayos por lado, todos con `velocidad ≥ 1.0` y `dir[1] > 0`.
  - `determinista`: `JSON.stringify(candidata(1.25,1.25,7,b)) === JSON.stringify(candidata(1.25,1.25,7,b))`.
  - `número de tiros`: para 20 semillas en `fx = 1`, `1.25` y `1.5`, toda candidata sin `fallo` tiene
    2, 3 y 4 tiros respectivamente. Al menos la mitad de las 20 no falla.
  - `sin solapes y dentro`: en cada candidata válida, ninguna pareja de huellas está a menos de su
    margen; todas las huellas, salvo la zona baja, están dentro de `zonaLibre`; todos los tramos pasan
    `comprobar`.
  - `código`: `/^INF-\d\.\d\dx\d\.\d\d-\d+$/`.
- [ ] **Paso 2:** `node --test tests/generador.test.js` → FAIL.
- [ ] **Paso 3: implementa** `abanico`, `candidata` y `codigo`.
- [ ] **Paso 4:** `node --test "tests/*.test.js"` → PASS.

### Tarea 13: Generador — prueba sin dibujar, reintentos y presupuesto (§9, pasos 4–5)

**Ficheros:**
- Modificar: `src/generador.js`
- Prueba: `tests/generador.test.js`, `tests/matriz.lento.js`

**Interfaces:**
- `probar(mesa, biblioteca) → {ok, motivo?, lanzamientos:{ok,total}, tiros:[{instancia, ok}]}`:
  - **Lanzamientos**: 30, con `v = PB.marco.velocidadLanzador(0.2 + 0.8·i/29)`.
    - Cada uno tiene 8 s como mucho y acaba bien con el primer `paso` de `zona_izq`/`zona_der`, con
      `caida` o con `captura`.
    - Falla con `perdida`, con `|v| < 0.02` durante más de 2 s fuera de una zona de reposo, o si se
      agotan los 8 s.
  - **Tiros**: para cada `mesa.tiros[k]`, una bola apoyada en la pala a `d` y `d ± 0.005`, y se pulsa.
    Basta con que una de las tres dé el `paso`/`captura` de la boca y luego el `fin` de su tramo (o la
    `expulsion` del scoop) en 4 s.
- `generar({fx, fy, semilla, biblioteca, alProgreso}) → Promise<Mesa>`, con
  `alProgreso(fraccion, texto)`:
  - **Variantes**: `variante = 0..19` con `semilla' = rng.derivar(semilla, variante)` (la variante 0
    usa la semilla tal cual). Por cada una: `candidata` (geometría barata) y, si sale, `probar`.
  - **Pausas**: hace `await` de una pausa de 0 ms entre variantes y cada 5 lanzamientos.
  - **Si no pasa ninguna**: repite con `n - 1` tiros (`tirosQuitados++`) hasta 2 tiros. Si aun así no,
    devuelve `minima(fx, fy, biblioteca)` con `minima: true`.
  - El `codigo` y la `semilla` del resultado son los de la entrada (la variante va en `variante`).
- `minima(fx, fy, biblioteca) → Mesa`: zona baja más 3 bumpers en posiciones fijas de la franja alta
  (`[xc - 0.07, alta0 + 0.12]`, `[xc + 0.07, alta0 + 0.12]`, `[xc, alta0 + 0.22]`), sin tiros.
  `probar(minima(…))` debe dar `ok`.

- [ ] **Paso 1: escribe las pruebas que fallan**:
  - En `tests/generador.test.js`:
    - `la mesa mínima pasa`: `probar(minima(1,1,b),b).ok === true`, y lo mismo con `(1.5,1.5)`.
    - `sin módulos de recorrido cae en la mínima`: `generar` con una biblioteca sin `recorrido` →
      `minima === true`.
    - `generar normaliza`: `generar({fx:1.53, fy:1, semilla:5, …})` → `mesa.fx === 1.5`.
    - `sin escapes (foco 2)`: en las mesas de `generar` para `(1,1,3)`, `(1.25,1.5,4)` y
      `(1.5,1.25,5)`, 200 bolas soltadas en puntos aleatorios de `zonaLibre` (con `rng.crear(99)`)
      no producen ningún `perdida` en 8 s.
  - En `tests/matriz.lento.js`, para `fx, fy ∈ {1, 1.25, 1.5}` y `semilla = 1..20`:
    - `generar` → `probar(mesa).ok`;
    - ninguna `minima`;
    - `≥ 90 %` con `tirosQuitados === 0`;
    - tiempo por mesa: mediana `≤ 1.0` s y máximo `≤ 3.0` s, medido con `performance.now()`.
    - Imprime una tabla resumen.
- [ ] **Paso 2:** `node --test tests/generador.test.js` → FAIL.
- [ ] **Paso 3: implementa** `probar`, `generar` y `minima`.
- [ ] **Paso 4:** `node --test "tests/*.test.js"` → PASS.
- [ ] **Paso 5:** `node --test tests/matriz.lento.js` → PASS.
  - Si no se cumple, ajusta por este orden: reglas de colocación del paso 3 de la tarea 12, valores
    de materiales e impulsos, y número o duración de los lanzamientos (§16).
  - Anota los valores finales en la cabecera de `src/generador.js`.

### Tarea 14: Estado de la partida — `src/juego.js`

**Ficheros:**
- Crear: `src/juego.js`
- Prueba: `tests/juego.test.js`

**Interfaces:**
- Consume `PB.ensamblar` y `PB.fisica`.
- Produce `PB.juego`:
  - `crear(mesa, biblioteca) → Juego`, con
    `Juego = { mundo, ensamblado, estado:'lanzador'|'juego', tension, pulsar(control:'izq'|'der'|'lanzar', on), avanzar(dt) → Evento[], alEvento(fn) }`.
- **Lanzador**: mientras se mantiene `lanzar`, `tension` sube a 1.4/s hasta 1. Al soltar, si la bola
  está a menos de 0.03 de `reposoBola`, recibe `v = [0, PB.marco.velocidadLanzador(tension), 0]` y `estado`
  pasa a `'juego'`.
- **`caida` o `perdida`**: a los 0.8 s, la bola vuelve a `reposoBola` y `estado` a `'lanzador'`.
- **Atasco**: `|v| < 0.02` durante 5 s, sin estar capturada ni dentro de `|x| < 0.17` y `|y| < 0.06`
  (zona de flippers) → evento `atasco` y la bola vuelve a `reposoBola`.

- [ ] **Paso 1: escribe las pruebas que fallan** — `tests/juego.test.js`, con
  `mesa = generador.minima(1,1,b)`:
  - `marco.velocidadLanzador(0) === 1.5` y `marco.velocidadLanzador(1) === 3.5`.
  - `lanzar`: `pulsar('lanzar', true)`, `avanzar(1.0)` en pasos de 0.05, `pulsar('lanzar', false)`,
    `avanzar(0.05)` → `bola.v[1] > 2.5` y `estado === 'juego'`.
  - `caída y reposición`: bola puesta en `[0,-0.15,R]` → `caida` y, a 0.8 s, la bola en `reposoBola`.
  - `atasco (foco 5)`: cuatro muros añadidos con `mundo.anadir` encierran la bola en `[0,0.6]` →
    evento `atasco` entre 5 y 5.1 s y la bola en `reposoBola`.
  - `escape (foco 2)`: bola con `v=[0,0,3]` → `perdida` y reposición a 0.8 s.
- [ ] **Paso 2:** `node --test tests/juego.test.js` → FAIL.
- [ ] **Paso 3: implementa `src/juego.js`.**
- [ ] **Paso 4:** `node --test "tests/*.test.js"` → PASS.

### Tarea 15: Escena y página de juego — `src/montaje.js` y `jugar.html`

**Ficheros:**
- Crear: `src/montaje.js`, `jugar.html`, `tests/navegador/comprobar.mjs`

**Interfaces:**
- **`PB.montaje`** (recibe `THREE` como parámetro, no lo importa):
  - `aThree(THREE, p) → Vector3` = `(x, z, -y)`;
  - `escena(THREE, mesa, ensamblado, gltfs:{[modulo]:Object3D}) → { grupo, bola, flippers:{izq:Object3D, der:Object3D}, animados:{[instancia]:{[nodo]:Object3D}}, materiales:Map }`.
    - **Instancias**: `gltfs[modulo].clone(true)`, `position = aThree(pos, 0)`, `rotation.y = giro`
      en radianes y `scale.x = -1` si hay espejo; los nodos `col_*` se ocultan.
    - **Marco**:
      - suelo con agujeros: `Shape` + `ExtrudeGeometry` de 0.02 hacia abajo;
      - muros del marco: cajas;
      - mueble y cristal: cajas con materiales de la paleta de INFERNUM (`#120707`, `#ff8a2a`,
        `#e8b04a`); cristal oculto por defecto;
      - émbolo sencillo.
    - **Tramos**: `rampa` con el perfil U barrido a lo largo de `puntos`, con «arriba» = +Z de mesa;
      `alambre` como `TubeGeometry` por raíl según `RAILES`/`R_RAIL`; `guia_suelo` como cajas.
  - `depuracion(THREE, colisionadores, puertos, huella, margen) → Group`: alambre de colisionadores,
    flechas de puertos y contornos de huella y margen.
- **`jugar.html`**:
  - **Carga**:
    - `<script src>` de `build/modules-lib.js` y de `src/` en orden de dependencias;
    - después, un `<script type="module">` con el importmap, que importa three, `GLTFLoader`,
      `OrbitControls`, `RoomEnvironment` y el bloom;
    - si falta `window.PINBALL_MODULES`, muestra «No se encuentra la biblioteca de módulos: ejecuta
      python3 tools/build_modules.py».
  - **Escena**: renderizador, luces, entorno y bloom, copiados de `index.html` líneas 116–175 y
    adaptados al tamaño de mesa. Estilo de la cabecera CSS de `index.html` líneas 11–54.
  - **Pantalla previa** (§10): deslizadores `Ancho` y `Largo` (1.0–1.5, paso 0.05), campo `Semilla`
    con botón 🎲, vista cenital, `Otra mesa` y `Jugar`.
    - Regenera al soltar (`change`, no `input`), con barra de progreso alimentada por `alProgreso`.
    - Muestra el `codigo` de la mesa.
    - Semilla vacía → se sortea una con `Math.random`.
  - **Juego**:
    - cámara de jugador ajustada a `marco.medidas`;
    - teclas `Z`/`←`/`ShiftLeft`, `M`/`→`/`ShiftRight` y `Espacio`/`↓` (las de `index.html`), y
      botones táctiles `◀ Flipper`, `Lanzar` y `Flipper ▶` con `pointerdown`/`pointerup`;
    - `Esc` vuelve a la pantalla previa;
    - por fotograma: `juego.avanzar(min(dt, 0.05))`; copia la bola y el ángulo de cada flipper (con
      su `reposo` como ángulo 0 del nodo) a three.js;
    - eventos `golpe` → destello del material del `nodo`.
    - Interruptor `Colisionadores` con `montaje.depuracion` para toda la mesa.
  - **Para las pruebas**, `window.PB.pagina = { estado:'cargando'|'lista', generar({fx,fy,semilla}) → Promise<Mesa>, jugar(), depurarTiro(k) → Promise<Evento[]> }`.
    `depurarTiro` repite el tiro `k` de `probar` dentro del juego y devuelve los eventos de 4 s.
- **`tests/navegador/comprobar.mjs`** (Node 22, cliente CDP con el `WebSocket` global):
  - **Uso**: `node tests/navegador/comprobar.mjs <url> <guion>`, con guion `jugar` o `modulos`.
  - **Preparación**: reserva `puerto:9333` con ccres, lanza
    `google-chrome --headless=new --use-angle=swiftshader --remote-debugging-port=9333 --user-data-dir=<scratchpad>/chrome-perfil`
    y abre la URL.
  - **Guion `jugar`**:
    - espera a `PB.pagina.estado === 'lista'` (20 s);
    - `generar({fx:1.25, fy:1.25, semilla:7})`, `jugar()` y `depurarTiro(0)`;
    - exige que los eventos contengan el `paso`/`captura` de la boca del tiro 0 y su `fin`/`expulsion`;
    - exige 0 errores de consola y guarda una captura en
      `/tmp/claude-1000/s/441116746816/scratchpad/jugar.png`.
  - **Al acabar**: cierra Chrome por su PID y libera el puerto. Sale con 0 si todo pasa.

- [ ] **Paso 1: escribe `tests/navegador/comprobar.mjs`** con el guion `jugar`.
- [ ] **Paso 2: ejecútalo y comprueba que falla.**
  `node tests/navegador/comprobar.mjs file://$PWD/jugar.html jugar` → falla (no existe `jugar.html`).
- [ ] **Paso 3: implementa** `src/montaje.js` y `jugar.html`.
- [ ] **Paso 4: comprueba por file://.**
  `node tests/navegador/comprobar.mjs file://$PWD/jugar.html jugar` → código 0. Mira la captura.
- [ ] **Paso 5: comprueba por http.**
  - reserva `puerto:8765` con ccres;
  - `python3 -m http.server 8765` en segundo plano;
  - `node tests/navegador/comprobar.mjs http://localhost:8765/jugar.html jugar` → código 0;
  - detén el servidor por su PID y libera el puerto.
- [ ] **Paso 6:** `node --test "tests/*.test.js"` → PASS. Ninguna prueba de Node carga
  `montaje.js`.

### Tarea 16: Catálogo de módulos — `modulos.html`

**Ficheros:**
- Crear: `modulos.html`
- Modificar: `tests/navegador/comprobar.mjs` (guion `modulos`)

**Interfaces:**
- Carga `build/modules-lib.js` y `src/geom.js`, `src/norma.js`, `src/montaje.js`.
- **Lista**: los módulos agrupados por `clase`.
- **Por módulo**: el GLB en una vista orbital y `montaje.depuracion` con colisionadores, puertos (con
  su `id`), huella y margen, cada uno conmutable. Junto a la vista, la ficha y el resultado de
  `validarFicha(ficha, info)`: «Cumple la norma» o la lista de errores.
- **Para las pruebas**: `window.PB.catalogo = { estado, resumen() → [{id, clase, errores:number}] }`.
- Puede reutilizar disposición y estilos de `piezas.html` copiándolos, sin modificar ese fichero.

- [ ] **Paso 1: añade el guion `modulos`.** Exige `resumen().length === 6`, todos con `errores === 0`,
  y 0 errores de consola; guarda la captura en `/tmp/claude-1000/s/441116746816/scratchpad/modulos.png`.
- [ ] **Paso 2:** `node tests/navegador/comprobar.mjs file://$PWD/modulos.html modulos` → falla.
- [ ] **Paso 3: implementa `modulos.html`.**
- [ ] **Paso 4:** el mismo comando → código 0. Mira la captura.

### Tarea 17: Documentación, publicación y memoria

**Ficheros:**
- Modificar: `README.md` (añade al final una sección «Mesas generadas y norma de módulos», sin tocar
  lo que hay)
- Memoria: `/home/ken/.claude/projects/-home-ken-Desktop-html-pinball-3d-model/memory/pinball-project.md`

- [ ] **Paso 1: escribe la sección del README.** Incluye:
  - una tabla con los ficheros nuevos;
  - los comandos `python3 tools/build_modules.py`, `node --test "tests/*.test.js"` y
    `node --test tests/matriz.lento.js`;
  - cómo abrir `jugar.html` y `modulos.html`;
  - un enlace al diseño;
  - la receta para añadir un módulo: carpeta, `.sculta` con el origen en el anclaje, `module.json`,
    `build_modules.py` y revisar en `modulos.html`.
- [ ] **Paso 2: verificación final.** `python3 tools/build_modules.py && node --test "tests/*.test.js" && node --test tests/matriz.lento.js`
  y los dos guiones de navegador → todo con código 0. Pega la tabla de la matriz en el informe final.
- [ ] **Paso 3: publica.** Lee antes `guide` con `topic: 'pages'`. Con `publish_files`, sin `slug`:
  - **«Infernum — mesas generadas»**, `icon: 'game'`: `index.html` ← `jugar.html`, `src/*.js` con sus
    rutas y `build/modules-lib.js`;
  - **«Catálogo de módulos»**, `icon: 'box'`: `index.html` ← `modulos.html`, más `src/geom.js`,
    `src/norma.js`, `src/montaje.js` y `build/modules-lib.js`.
  - Abre cada URL publicada con el guion correspondiente si el entorno lo permite; si no, indícalo.
  - No toques los artefactos existentes del visor y del catálogo de piezas.
- [ ] **Paso 4: actualiza la memoria** `pinball-project.md` con los dos slugs nuevos y el comando de
  compilación de módulos.
