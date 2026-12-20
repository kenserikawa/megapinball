# Norma modular de piezas y mesas generadas en el navegador — Diseño

Fecha: 2026-12-11 · Proyecto: `~/Desktop/html/pinball-3d-model` (mesa INFERNUM, Sculta + three.js)

## 1. Intención

Las 169 piezas de INFERNUM son decorado colocado a mano: coordenadas absolutas de la mesa, varias
unidades de juego mezcladas en una sola pieza (`bumper_caps` son los tres bumpers) y una bola que
recorre curvas fijas (`SHOTS` en `index.html`) atravesando lo que haya en medio. Con eso no se puede
generar nada.

El usuario quiere una **norma de modularidad**: que toda pieza sea un módulo con sus conexiones, sobre
todo las que la bola recorre, para que un generador monte mesas automáticamente y el juego pueda seguir
creciendo. Y quiere que los objetos sean **sólidos de verdad**: física real, no caminos pintados.

Lo que el jugador verá en esta primera etapa: antes de jugar elige el ancho y el largo de la mesa (del
tamaño actual a 1,5 veces más en cada eje), el navegador genera un mapa a partir de ahí, lo ve desde
arriba, puede pedir otro, y juega esa mesa con física real.

## 2. Objetivos, no objetivos y anti-objetivos

**Objetivos de esta etapa** (rebanada completa, de punta a punta):

1. La norma de módulos escrita y aplicada por un validador.
2. Un módulo de cada tipo, con estética INFERNUM: zona baja, bumper, diana, órbita, rampa y scoop.
3. Física propia en JavaScript (sin dibujar), usada tanto para jugar como para validar mesas.
4. El generador (enfoque B, abajo) con semilla.
5. La pantalla previa (ancho, largo, semilla, vista cenital, «Otra mesa», «Jugar») y el juego.
6. Un catálogo de módulos que muestre malla, colisionadores, huella y puertos de cada uno.

**No objetivos** (para etapas posteriores):

- Puntuación, reglas, misiones, multibola, sonido, tilt/empujar la mesa.
- Migrar las 169 piezas de INFERNUM. Se migran después, poco a poco, con esta norma.
- Colocar decorado sin función (torres, demonio, parca, velas…). La norma define la clase, pero el
  generador no lo coloca todavía.
- Más estilos que INFERNUM.
- Flipper superior y spinner (futuros módulos).

**Anti-objetivos** (aunque funcione técnicamente, sería un fracaso):

- Una mesa en la que la bola se atasca o en la que algún tiro no se puede hacer desde un flipper.
- Escalar módulos para que encajen.
- Que la bola atraviese algo sólido.
- Que generar deje la página colgada sin aviso (más de ~2 s sin respuesta).
- Romper lo que ya existe: el visor de INFERNUM (`index.html`) y su catálogo (`piezas.html`).

## 3. Restricciones

- **Sculta** (vendorizado en `vendor/sculta`, binario en `vendor/sculta/target/release/sculta`):
  - No admite metadatos propios en los nodos: su `extras.sculta` solo lleva lo suyo (tris,
    estanqueidad, pivote, anclas de calcomanía). Los datos de la norma viven en un JSON aparte.
  - No importa otros `.sculta` (solo mallas con `load`). Cada módulo es un fichero independiente.
  - Máximo 2048 llamadas a macros por evaluación; `mirror(x)` une la copia con el original;
    `sweep` lleva la `y` del perfil hacia -Z; `text3d` solo A-Z, 0-9, espacio y `- . _ :`.
- **Publicación como artefacto**: el servidor no sirve `.glb`; se publican en base64 dentro de un `.js`
  (como ya hace `build/pinball-data.js`).
- **Abrir con doble clic (file://)** debe seguir funcionando, como hoy. En file:// el navegador bloquea
  los `import` de módulos ES locales y los Web Workers. Por eso el código propio se carga con
  `<script src>` clásico y la validación corre en el hilo principal por tandas.
- **three.js 0.170** desde jsdelivr con importmap, igual que `index.html` y `piezas.html`.
- **Otra sesión** («Modelo de mesa de pinball en sculta») trabaja sobre `pinball.sculta`, `build.sh` e
  `index.html`. Esta etapa **no toca** esos ficheros ni `piezas.html`: todo lo nuevo va en ficheros
  nuevos.
- Bola de 27 mm de diámetro (`r = 0.0135`), cristal a `z = 0.162`.

## 4. Enfoques considerados

Tres decisiones; en las tres eligió el usuario.

**¿Dónde se genera la mesa?**

- *Al compilar*: un generador escribe un `.sculta` de mesa y Sculta lo compila. Sculta resuelve cortes y
  uniones y la mesa se ve en el catálogo, pero cada mesa nueva es recompilar.
- **En el navegador, al jugar (elegido)**: Sculta solo fabrica la biblioteca de módulos; el navegador
  genera, monta y simula. Mesa nueva en cada partida. El precio: los agujeros del suelo (scoops) los
  declara cada módulo y el suelo se recorta en el navegador.

**¿Con qué se hace la física?**

- *Rapier* (motor físico en WASM): probado, pero otra dependencia externa y menos control fino.
- **Propia, sobre three.js (elegido)**: el usuario respondió «con three js». three.js no trae física,
  así que se escribe un motor propio. Es un problema acotado: una esfera contra formas simples.

**¿Cómo genera el generador?**

- *A. Huecos fijos por franja*: sencillo, siempre parece un pinball, pero todas las mesas de un tamaño
  comparten esqueleto.
- **B. Recorridos primero, relleno después, y prueba sin dibujar (elegido)**: variedad real y cada mesa
  comprobada; más código y más ajuste.
- *Colocación libre* (descartado): muchas mesas que no parecen un pinball.

## 5. Decidido con el usuario

- Generación en el navegador, física propia con three.js, generador B.
- Alcance: la rebanada completa del apartado 2.
- Tamaño elegible antes de jugar: ancho y largo, cada uno de ×1,0 a ×1,5.
- Los módulos nunca se escalan; una mesa mayor tiene más módulos o más separados.
- El marco (suelo, paredes, arco, carril del lanzador, cristal, mueble) se genera en el navegador.
- La zona baja mantiene sus medidas. **Corregido tras la revisión**: se había aprobado que al ensanchar
  crecieran los outlanes, pero a ×1,5 cada outlane mediría unos 17 cm y se tragaría casi todas las bolas.
  Los outlanes conservan el ancho de INFERNUM (2,8 cm libres, entre la guía del inlane en ±0.208 y la
  pared en ±0.236) y el espacio sobrante lo ocupan paredes en
  embudo (ver 7.2). Así se hace en las mesas reales más anchas.
- Las conexiones entre módulos son tramos generados que se adaptan al tamaño.
- Puntuación fuera; los módulos emiten eventos para engancharla después.
- Solo estilo INFERNUM; cada módulo lleva su estilo anotado.
- Pantalla previa con vista cenital, «Otra mesa» y «Jugar».

## 6. La norma de módulos (v1)

### 6.1 Espacio local

- Metros, **Z arriba**, como en Sculta. El origen del módulo es su **punto de anclaje sobre el suelo**
  (`z = 0` es el playfield).
- El módulo «mira» hacia **-Y** (hacia el jugador), igual que la calavera de INFERNUM.
- El generador solo gira módulos alrededor de Z, dentro del rango que declara el módulo, y los refleja
  (en el navegador, nunca con `mirror` de Sculta) si el módulo lo permite.
- Nada del módulo supera `altura_max`, y ninguna `altura_max` supera `0.135` (cristal 0.162 menos bola y
  holgura).

### 6.2 Clases

| Clase | Qué es | Ejemplos |
|---|---|---|
| `marco` | Medidas fijas, posición fija respecto al marco | zona baja |
| `recorrido` | La bola entra y sale por puertos | entrada de rampa, entrada de órbita, scoop |
| `obstaculo` | La bola choca, no pasa a través; solo huella y margen | bumper, diana, poste |
| `decorado` | Sin colisionadores ni puertos | torres, estatuas (no se coloca en esta etapa) |

### 6.3 Ficheros de un módulo

```
modules/<id>/<id>.sculta     geometría, con el origen en el anclaje
modules/<id>/module.json     la ficha de la norma
```

En el `.sculta`, cada nodo exportado es una parte del módulo. Convenciones de nombre:

- `col_*`: malla de baja resolución que solo sirve de colisionador (no se dibuja). Para superficies que
  no se describen bien con formas simples, como el labio de una rampa.
- `anim_*`: parte animada; lleva `pivot(...)` en su eje.
- El resto: partes visibles.

### 6.4 La ficha (`module.json`)

Ejemplo, la entrada de rampa:

```json
{
  "norma": 1,
  "id": "rampa_entrada",
  "clase": "recorrido",
  "estilo": "infernum",
  "franjas": ["tiros"],
  "peso": 1.0,
  "giro": [-30, 30],
  "espejable": true,
  "altura_max": 0.07,
  "huella": { "poligono": [[-0.03, -0.04], [0.03, -0.04], [0.03, 0.09], [-0.03, 0.09]], "margen": 0.032 },
  "agujeros": [],
  "puertos": [
    { "id": "boca", "tipo": "suelo", "sentido": "entrada",
      "pos": [0, -0.04, 0], "dir": [0, 1, 0], "ancho": 0.044, "cono_tiro": [-20, 20] },
    { "id": "salida", "tipo": "rampa", "sentido": "salida",
      "pos": [0, 0.09, 0.03], "dir": [0, 1, 0.3], "ancho": 0.044 }
  ],
  "colisionadores": [
    { "forma": "muro", "linea": [[-0.022, -0.02], [-0.022, 0.09]], "grosor": 0.004, "alto": 0.05, "material": "plastico" },
    { "forma": "muro", "linea": [[0.022, -0.02], [0.022, 0.09]], "grosor": 0.004, "alto": 0.05, "material": "plastico" },
    { "forma": "superficie", "nodo": "col_labio", "material": "plastico" },
    { "forma": "sensor", "caja": { "centro": [0, 0.0, 0.01], "medidas": [0.04, 0.01, 0.02] }, "evento": "paso" }
  ],
  "activos": [],
  "eventos": ["paso"]
}
```

Campos:

- `franjas`: dónde puede colocarlo el generador (`baja`, `tiros`, `alta`).
- `peso`: probabilidad relativa de que lo elija.
- `giro`: grados permitidos alrededor de Z, respecto a mirar hacia -Y.
- `huella`: polígono 2D convexo en el suelo. `margen` es el hueco libre que exige alrededor; al menos un
  diámetro de bola más holgura (`0.032`) si la bola debe poder pasar por ahí.
- `agujeros`: polígonos que se recortan del suelo (el scoop).
- **Puertos**:
  - `tipo`: `suelo` (a ras del playfield), `rampa` (plástico elevado), `alambre` o `captura` (la bola
    desaparece, como en un scoop).
  - `sentido`: `entrada`, `salida` o `ambos`.
  - `pos` y `dir`: posición y dirección de la bola, en espacio local.
  - `ancho`: el ancho útil.
  - `cono_tiro` (solo entradas a ras de suelo): ángulos desde los que se puede tirar a la boca. El
    generador comprueba que algún flipper tiene línea libre dentro de ese cono.
- **Colisionadores**: formas analíticas en espacio local, más mallas `col_*` cuando hace falta.
  - `muro`: polilínea 2D con `grosor` y `alto` (paredes, gomas y guías). Con `"unidireccional": true`
    solo frena a la bola que viene por un lado (para compuertas).
  - `cilindro` (vertical): postes y bumpers.
  - `caja`: caja orientada.
  - `superficie`: triángulos de un nodo `col_*`.
  - `sensor`: no es sólido; emite `evento` cuando la bola lo cruza.
- **Materiales**: `madera` (suelo), `plastico`, `goma`, `metal`; cada uno con su restitución y
  rozamiento en una tabla común.
- `activos`: comportamientos.
  - `bumper`: impulso radial al tocar.
  - `sling`: impulso normal.
  - `diana`: emite golpe.
  - `scoop`: captura, retiene un tiempo y expulsa por un puerto de salida con una velocidad.
  - `flipper`: solo en la zona baja.
  - `compuerta`: aleta de un solo sentido (un muro unidireccional más su nodo animado).
  Cada uno referencia su colisionador y, si se mueve, su nodo `anim_*`.
- `eventos`: lo que el módulo puede emitir: `golpe`, `paso`, `captura`, `expulsion`.

### 6.5 Validación de la norma

Un validador comprueba cada ficha, al compilar la biblioteca y en el catálogo:

- El esquema es completo y `norma` coincide.
- Los puertos están en el borde de la huella.
- Los colisionadores quedan dentro de la caja de la malla visible, con tolerancia.
- Ninguna parte supera `altura_max` ni 0.135.
- La malla es estanca (`WT=ok NM=0`), como exige hoy `build.sh`.
- Si el módulo tiene `text3d`, entonces `espejable: false`.
- Todo nodo `col_*` y `anim_*` que nombra la ficha existe en el GLB.

## 7. La mesa generada

### 7.1 Espacio de mesa y medidas

- El **origen de mesa** es el punto medio entre los ejes de los flippers. En INFERNUM eso es
  `(0, -0.405)`, así que `y_mesa = y_infernum + 0.405`. +Y hacia el fondo, Z arriba.
- Al pasar a three.js se usa la conversión de siempre: `(x, y, z)` → `(x, z, -y)`.
- Con factores `fx`, `fy` ∈ [1.0, 1.5]: ancho total = `0.56 · fx`, largo total = `1.16 · fy`. El borde
  inferior queda fijo en `y = -0.175`; la mesa crece hacia el fondo y hacia los lados.
- Pendiente de 6,5° (mi decisión; las mesas reales van de 6 a 7°): la gravedad tiene una componente
  hacia -Y.

### 7.2 Marco generado en el navegador

- **Suelo**: un plano con los `agujeros` de los módulos recortados.
- **Paredes laterales**.
- **Arco superior**: semicircunferencia del ancho de la zona de juego. En mesas más largas el arco es el
  mismo y se alargan las paredes rectas. El arco es un **canal compartido**: lo usan la salida del
  lanzador y todas las órbitas. No es un tramo de nadie.
- **Carril del lanzador** pegado a la pared derecha. Desemboca en el arco por una **compuerta de un solo
  sentido**: la bola sale, pero una bola que baja por la derecha (una órbita) no entra en el carril.
- **Outlanes**: conservan el ancho de INFERNUM (un diámetro de bola más holgura). Por encima de ellos,
  dos paredes en embudo van desde las paredes laterales hasta la zona baja y ocupan el ancho que sobra
  con `fx > 1`. El ancho extra se aprovecha arriba, en las franjas de tiros y alta.
- **Cristal y mueble**: cajas con los materiales de INFERNUM.
- El marco genera también sus colisionadores.

### 7.3 Franjas

- **baja**: la zona baja (módulo fijo), de `y = -0.175` a `y = 0.25`.
- **tiros**: el primer 45 % del largo libre que queda por encima.
- **alta**: el 55 % restante, incluido el arco.

Los porcentajes son mi decisión, sacada de INFERNUM (entradas de rampa en `y ≈ 0.28`, scoop en `0.57`,
bumpers en `0.64–0.75`); el constructor puede afinarlos.

### 7.4 Tramos generados

Son las conexiones entre puertos. Se construyen con la misma curva que da la malla visible y el
colisionador:

- `rampa`: perfil en U de plástico como `_ramp_u` (44 mm de ancho útil).
- `alambre`: los cuatro raíles de `tools/gen_wires.py`; la bola va sobre los dos bajos.
- `guia_suelo`: dos muros a ras de suelo. Es como se forman la órbita y los carriles.

Reglas que todo tramo debe cumplir:

- Subida de 20° como máximo y bajada de 30° como máximo.
- Radio de curva de 0.06 o más.
- No supera `z = 0.135`.
- Donde pasa por encima de suelo accesible, su parte inferior queda a 0.035 o más.
- Dos tramos que se cruzan se separan 0.04 en vertical.
- Los puertos que une tienen tipos compatibles: `rampa → rampa|alambre|suelo` y `alambre → alambre|suelo`.

**Sin fusiones**: cada puerto se conecta a un solo tramo como mucho, así que la mesa es un conjunto de
parejas de puertos, no un grafo con cruces de caminos. Dos excepciones, que pertenecen al marco y no son
tramos:

- **El arco compartido** (7.2).
- **Las órbitas**: cada órbita es un módulo de entrada más una `guia_suelo` que sube pegada a la pared
  lateral hasta el arco. Puede haber una por lado. Con dos, la bola que entra por una da la vuelta al
  arco y baja por la otra, el bucle clásico. Con una sola, el otro extremo del arco termina en un
  deflector del marco que deja caer la bola en la franja alta.

## 8. Física propia

- Motor en JavaScript sin dependencias: sus propias operaciones de vectores, sin three.js. Así corre
  igual para jugar, para validar y en Node para las pruebas.
- **Mundo**: el espacio de mesa con la pendiente aplicada a la gravedad (9,81 m/s²).
- **Paso fijo de 1/1200 s** con varios subpasos por fotograma. A la velocidad máxima de la bola (topada
  en 6 m/s) avanza 5 mm por subpaso, menos de la mitad de su radio, así que no atraviesa muros de 4 mm.
- **Choques**: esfera contra muro (cápsula vertical), cilindro, caja, triángulo y suelo. Respuesta con
  restitución y rozamiento del material, y rodadura aproximada (sin giro completo de la bola).
- **Búsqueda de candidatos**: una rejilla uniforme sobre la mesa, para no probar todos los
  colisionadores en cada subpaso.
- **Flippers**: palas cinemáticas que giran (forma de `flip()`: dos círculos unidos). En el contacto, la
  velocidad de la pala es `ω × r`. Objetivo de ajuste: un golpe pleno de punta saca la bola a 3–4 m/s.
- **Activos**: bumper y sling suman un impulso; el scoop captura, retiene y expulsa.
- **Determinista**: misma mesa, mismas entradas y misma semilla dan el mismo resultado. La validación lo
  necesita.
- **Eventos**: un bus sencillo; cada evento lleva el id de la instancia del módulo.

## 9. Generador (enfoque B)

**Entrada**: `fx`, `fy` y `semilla` (generador pseudoaleatorio con semilla, por ejemplo mulberry32).
**Salida**: una descripción JSON de la mesa (marco, instancias con posición, giro y espejo, tramos). La
física y el dibujo se construyen a partir de esa descripción.

La mesa se identifica con un código legible, por ejemplo `INF-1.20x1.40-48213`. Incluye la versión de
la norma y del generador para que se pueda reproducir.

1. **Tiros**: 2 con ancho ×1,0, 3 con ×1,25 y 4 con ×1,5 (se redondea). Para cada uno:
   - elige un módulo `recorrido` de franja `tiros`;
   - lo coloca de modo que su boca quede dentro del `cono_tiro` de algún flipper y con línea libre (un
     pasillo del ancho de la bola sin huellas en medio).
2. **Retornos**: decide adónde devuelve la bola cada salida y traza el tramo con las reglas de 7.4. Los
   destinos posibles son:
   - uno de los cuatro puertos de retorno de la zona baja (por cada inlane, uno elevado para rampa o
     alambre y uno lateral a ras de suelo), cada uno usado una vez como mucho;
   - una caída en la franja alta;
   - el puerto de expulsión del scoop;
   - en las órbitas, el arco.
3. **Relleno**: coloca obstáculos (grupos de 2–3 bumpers en la franja alta, dianas en la de tiros)
   respetando huellas, márgenes, pasillos de tiro y tramos. Las cantidades dependen del área libre.
4. **Prueba sin dibujar**:
   - **Lanzamientos**: unas 30 bolas con fuerzas de lanzador distintas. Cada una, en 8 s simulados como
     mucho, debe llegar a la zona de flippers, caer por el hueco o entrar en un scoop. Falla si se queda
     casi quieta (< 0,02 m/s) más de 2 s fuera de una zona de reposo, sale de la mesa o toca el cristal.
   - **Tiros**: para cada entrada, se simulan golpes desde los flippers que la apuntan (varias posiciones
     de la bola en la pala). Al menos uno debe recorrer el tramo completo hasta su salida.
   - Antes de simular hay una **comprobación geométrica barata**: huellas solapadas, pasillos de tiro y
     reglas de 7.4. Una variante que falla ahí se descarta sin gastar simulación.
   - Se ejecuta por tandas para no congelar la página, con una barra de progreso.
   - **Presupuesto de tiempo**, en un ordenador de sobremesa: la generación completa, con reintentos
     incluidos, tarda 1 s o menos en la mediana y 3 s como máximo. En móvil debe funcionar, pero sin
     garantía de tiempo.
5. **Reintentos**: si falla, repite con variantes de la semilla, hasta 20. Si ninguna pasa, quita un tiro
   y vuelve a empezar. Si aun así no pasa, usa una mesa mínima ya comprobada (zona baja más bumpers). Nunca
   se ofrece para jugar una mesa sin comprobar. Quitar tiros y la mesa mínima son una red de seguridad,
   no el funcionamiento normal: las pruebas de 13 lo miden.

## 10. Pantalla previa y juego

```
┌ Nueva mesa ───────────────────────┐
│ Ancho   1.0 ──●─────── 1.5   1.2× │
│ Largo   1.0 ───────●── 1.5   1.4× │
│ Semilla [ 48213 ]  🎲              │
│     (vista cenital de la mesa)    │
│ [ Otra mesa ]          [ Jugar ]  │
└───────────────────────────────────┘
```

- Al soltar un deslizador o cambiar la semilla se regenera la mesa (con progreso). Mientras se arrastra
  no se regenera. Los deslizadores van en pasos de 0,05. «Otra mesa» sortea una semilla nueva.
- **Jugar** cambia a la cámara de juego. Controles como en el visor actual: `Z`/`←` flipper izquierdo,
  `M`/`→` derecho, `Espacio`/`↓` lanzador (mantén y suelta), más los botones en pantalla que ya tiene.
- Si la bola cae por el hueco, se repone en el lanzador. Hay una tecla para volver a la pantalla previa.

## 11. Módulos de esta etapa

Todos con geometría de INFERNUM, copiada a su fichero y recentrada en su anclaje. `pinball.sculta` no
se toca.

| Módulo | Clase | Notas |
|---|---|---|
| `zona_baja` | marco | Flippers, slings, guías de inlane, postes, apron. Cuatro puertos de retorno: por cada inlane, uno elevado (rampa o alambre, como donde acaban hoy los alambres, en `(±0.186, 0.19, 0.008)` del espacio de mesa) y uno lateral a ras de suelo. Activos: flippers y slings. |
| `bumper` | obstaculo | El bumper de púas con pentagrama. Activo `bumper`. Se anima la tapa. |
| `diana` | obstaculo | La diana de arco gótico (`standups`). Activo `diana`. |
| `orbita_entrada` | recorrido | Boca de la órbita con poste; el recorrido es un tramo `guia_suelo` pegado a la pared y al arco. |
| `rampa_entrada` | recorrido | Boca y labio de la rampa; el resto es un tramo `rampa` y luego `alambre` hasta un inlane. |
| `scoop_calavera` | recorrido | La calavera con su scoop: agujero, sensor de captura y puerto de expulsión. |

## 12. Ficheros y compilación

Todo nuevo; no se toca nada de lo que existe.

| Ruta | Qué es |
|---|---|
| `modules/<id>/` | Un módulo: `<id>.sculta` + `module.json` |
| `tools/build_modules.py` | Evalúa cada módulo con Sculta (`eval --strict --scene`), valida las fichas y escribe `build/modules/<id>.glb`, `build/modules-lib.js` y `build/modules-report.json` |
| `build/modules-lib.js` | `window.PINBALL_MODULES = { <id>: { ficha, glb_b64 } }`, para file:// y artefacto |
| `src/norma.js` | Validador de fichas (navegador y Node) |
| `src/fisica.js` | Motor físico, sin dependencias |
| `src/generador.js` | Generador y prueba sin dibujar |
| `src/montaje.js` | Construye la escena three.js a partir de la descripción de mesa |
| `jugar.html` | Pantalla previa y juego |
| `modulos.html` | Catálogo de módulos: malla, colisionadores en alambre, huella, margen, puertos como flechas y resultado de la validación |
| `tests/` | Pruebas en Node 22 |

Los ficheros de `src/` son scripts clásicos que cuelgan de un espacio de nombres global (por ejemplo
`window.PB`) y además exportan con `module.exports` cuando corren en Node. three.js sigue llegando por
importmap en el script principal de cada página.

## 13. Cómo sabremos que funciona

**Pruebas en Node:**

- **Física**: la bola rueda pendiente abajo con la aceleración esperada, rebota en un muro con la
  restitución del material, no atraviesa un muro de 4 mm a 6 m/s y un golpe pleno de flipper da 3–4 m/s.
- **Generador**:
  - la misma entrada da exactamente la misma mesa;
  - en los tamaños {1.0, 1.25, 1.5}² con 20 semillas cada uno (180 mesas), todas pasan la prueba sin
    dibujar y no hay huellas solapadas;
  - ninguna de las 180 cae en la mesa mínima, y al menos el 90 % conserva todos sus tiros (2, 3 o 4
    según el ancho) sin quitar ninguno;
  - el tiempo de generación cumple el presupuesto de 9.4 (mediana de 1 s o menos, máximo 3 s) en Node
    en este ordenador.
- **Norma**: el validador acepta los seis módulos y rechaza fichas rotas a propósito.

**En el navegador** (Chrome sin ventana, como ya se hizo con INFERNUM):

- `jugar.html` carga por file:// y por http, genera y juega sin errores en consola;
- un tiro guiado entra por una rampa y vuelve a un inlane;
- `modulos.html` muestra los seis módulos con su validación en verde.

**Para el usuario:** elige tamaño, ve la mesa, juega, y la bola choca con todo lo sólido.

## 14. Publicación

Al terminar se publican dos artefactos privados nuevos:

- «Infernum — mesas generadas»: `jugar.html` como `index.html`, más `src/` y `build/modules-lib.js`.
- «Catálogo de módulos»: `modulos.html` más lo mismo.

Los artefactos existentes del visor y del catálogo de piezas no se tocan.

## 15. Lo que queda a criterio del constructor

- El algoritmo de trazado de tramos (la curva y cómo esquiva huellas), siempre que cumpla 7.4.
- Los valores de materiales, impulsos y velocidad angular de los flippers, ajustados a los objetivos
  de 8.
- El reparto exacto de obstáculos por área y los porcentajes de franjas.
- El detalle visual del marco y del mueble generados.
- Cómo se reparte el código dentro de `src/`, si conviene más de un fichero por parte.

## 16. Riesgos

- **Afinar la física** es lo más incierto. Se mitiga con las pruebas de 13 y con objetivos numéricos
  explícitos.
- **Tiempo de validación**: si 30 bolas superan 1 s, se reduce el número o el tiempo por bola antes que
  saltarse la prueba.
- **Superficies `col_*` complejas** encarecen la física. Se pide que sean de pocos triángulos (menos de
  200 por módulo).

## 17. Siguiente etapa: puntos por dificultad y retos

Añadido el 2026-12-11 a petición del usuario: el juego tiene que construirse con el propósito de
**ganar más puntos cuanto más difícil es lo que se consigue**, y con **retos**. Esta etapa no lo hace
(la puntuación es un no objetivo, §2), pero deja preparado lo que esa capa necesita:

- **Qué ha pasado**: cada módulo emite eventos `{tipo, instancia, nodo, t}` (`paso`, `captura`,
  `expulsion`, `golpe`, `caida`, `perdida`) y el juego añade `reposicion` y `atasco`. Un tiro completo
  es el `paso`/`captura` de la boca seguido del `fin` de su tramo (o la `expulsion` del scoop): la
  misma regla que usa `generador.probar`.
- **Qué tiros tiene la mesa**: `mesa.tiros` (instancia, puerto, flipper, `d` en la pala) y
  `mesa.tramos`, enlazados por `desde.instancia`.
- **Cuánto cuesta cada tiro**, en la ficha de la boca: `vel_tiro` (velocidad mínima) y `cono_tiro`
  (ángulos que entran). La mesa se reproduce con su código, así que una medida de dificultad se puede
  calcular igual en el generador y en el juego.

Pendiente para esa etapa (propuesta, sin decidir con el usuario):

- Una medida de dificultad por tiro calculada por el generador: anchura de la ventana de `d` que entra
  (cuántos puntos de la pala aciertan), velocidad necesaria frente a la disponible, distancia y giro
  de la traza, si cruza otros pasillos. Se guardaría en `mesa.tiros[k].dificultad`.
- Una capa de reglas aparte (`src/reglas.js`) que escuche los eventos del juego y reparta puntos
  según esa dificultad, sin tocar la norma: los módulos siguen sin saber nada de puntos.
- Retos: secuencias de tiros (combos, tiros seguidos en un tiempo, completar todas las dianas, el
  mismo tiro desde el flipper difícil), elegidos según los tiros que tenga la mesa generada.
- Que el generador pueda equilibrar la dificultad: mesas con tiros fáciles y difíciles, y más retos
  en las mesas grandes.
