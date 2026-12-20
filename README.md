# Megapinball

Pinball 3D en el navegador sobre mesas que se generan solas a partir de módulos, con física propia.
El primer escenario es INFERNUM, de temática infernal; vendrán otros.

- **Jugar**: https://kenserikawa.github.io/megapinball/ (la portada es `jugar.html`). Desde ahí se enlazan el
  catálogo de módulos (`modulos.html`) y la mesa INFERNUM modelada a mano (`visor.html`, que es el `index.html`
  de esta carpeta).
- La web se publica sola en cada push a `main` (`.github/workflows/pages.yml`): empaqueta la biblioteca de módulos y
  copia las páginas, `src/` y `build/`, sin compilar Sculta.
- Tras clonar, `python3 tools/build_modules.py --sin-sculta` rehace `build/modules-lib.js` y `.json` (los usan el juego,
  el catálogo y las pruebas) a partir de los `.glb` ya compilados de `build/modules/`. No van en el repositorio, como
  tampoco `build/pinball-data.js` (lo escribe `build.sh`; sin él, el visor se abre por `python3 -m http.server`).
- Sculta va como submódulo en `vendor/sculta`: `git clone --recursive https://github.com/kenserikawa/megapinball.git`
  (o `git submodule update --init` tras clonar) y `cargo build --release --manifest-path vendor/sculta/Cargo.toml`.
  Solo hace falta para regenerar modelos; para jugar y pasar las pruebas, no.

## Infernum — mesa de pinball 3D con Sculta

Mesa de pinball de temática infernal modelada con [Sculta](https://github.com/wrong-nebula/sculta)
(motor de modelado 3D en Rust, submódulo en `vendor/sculta`) y un visor web con three.js.
Diseño original inspirado en la imagen de referencia `pinball-hell.png`: demonio que asoma tras
una celosía gótica, torres, calavera y monstruo de fauces encendidas, bumpers con púas y
pentagramas, foso de lava con ojo ritual, parca, esqueletos, ángeles, caldero, esfera de
cristal, vidrieras y rampas de alambre de cuatro raíles.

## Ficheros

| Ruta | Qué es |
|---|---|
| `pinball.sculta` | El modelo completo en Sculta-Pipe (169 piezas, todas estancas, 3 prototipos instanciados). |
| `tools/gen_wires.py` | Genera las rampas de alambre y las pega en `pinball.sculta` entre `# >>> wires` y `# <<< wires`. |
| `build.sh` | Compila Sculta si hace falta, genera los alambres y regenera todo lo de `build/`. |
| `build/pinball.glb` | Escena glTF (Y arriba, metros), una pieza por nodo, con materiales PBR. |
| `build/pinball-data.js` | El mismo GLB en base64, para abrir `index.html` con doble clic (file://). |
| `build/preview_top.png`, `build/preview_iso.png` | Renders de estudio de Sculta. |
| `build/eval.log` | Informe por pieza (`WT=ok NM=0`) y avisos del lint. |
| `index.html` | Visor: cámaras, cristal, bloom, flippers, lanzador, bola guiada y luces animadas. |
| `archivo/` | La mesa anterior, Nebula Drift (modelo y visor), por si se quiere recuperar. |

## Uso

```bash
./build.sh                      # tras editar pinball.sculta o tools/gen_wires.py
xdg-open index.html             # o: python3 -m http.server y abrir localhost
```

Teclas: `Z`/`←` flipper izquierdo · `M`/`→` flippers derechos · `Espacio`/`↓` lanzador (mantén y suelta).
La bola sigue recorridos predefinidos (no hay simulación física). Cada flipper alterna dos tiros:

- izquierdo: rampa derecha → torre → alambre → inlane derecho · carril del spinner → órbita;
- derecho: rampa izquierda → torre → alambre → inlane izquierdo · boca de la calavera (la traga y la escupe).

El lanzamiento recorre la órbita y, a veces, cae entre los bumpers. El ojo del foso sigue a la bola.

## Notas de modelado

- Ejes de Sculta: Z arriba, +Y hacia el fondo de la mesa; el playfield está en z = 0 y el
  cristal en z = 0.162 (ninguna figura lo supera). El GLB se exporta en Y arriba:
  `(x, y, z)` de mesa → `(x, z, -y)` en three.js.
- Las figuras (calavera, demonio, monstruo) son uniones de primitivas fundidas con
  `remesh(voxel_size=…)`, talladas con `cut` y aligeradas con `decimate`; el color de hueso,
  piel o piedra es un degradado `vcolor` por altura.
- Sculta admite como mucho 2048 llamadas a macros por evaluación: por eso los raíles de
  alambre no son un `def` Bézier sino literales generados por `tools/gen_wires.py`.
- `mirror(x)` en Sculta **añade** la copia simétrica (no solo refleja); para una pieza
  única en el lado contrario se gira (p. ej. el flipper derecho usa `rot(0, 0, 208)`).
- Flippers, spinner y bola llevan `pivot(...)`; las instancias (`inst`) salen como nodos
  trasladados que comparten malla, así que las llamas se escalan desde su base.
- `text3d` solo admite A-Z, 0-9, espacio y `- . _ :`.

## Mesas generadas y norma de módulos

Además del visor de INFERNUM, el proyecto genera mesas nuevas a partir de **módulos** que cumplen
una norma común, y las juega con **física de cuerpos rígidos** (la bola choca y rueda; no sigue
caminos fijos). Se elige el ancho y el largo (de ×1 a ×1,5) y una semilla; el generador coloca los
módulos de tiro, construye sus **cadenas** (travesías encadenadas, ver más abajo), rellena y prueba la
mesa sin dibujarla antes de dejarla jugar. Diseño: la norma en
[docs/superpowers/specs/2026-12-11-norma-modular-design.md](docs/superpowers/specs/2026-12-11-norma-modular-design.md)
y las travesías (norma v2, generador v2) en
[docs/superpowers/specs/2026-12-11-travesias-design.md](docs/superpowers/specs/2026-12-11-travesias-design.md),
cuyo último apartado, «Lo que quedó», recoge dónde el código se aparta de lo previsto.

| Fichero | Qué hace |
|---|---|
| `modules/<id>/` | Un módulo: `<id>.sculta` (geometría, con el origen en el anclaje) y `module.json` (ficha de la norma). Desde el 2026-12-20 los 34 salen de Sculta; las mallas que se hicieron fuera (`build_extra.py`) quedan como referencia en `archivo/modulos-build_extra/`. |
| `tools/build_modules.py` | Compila cada módulo con Sculta y escribe `build/modules-lib.js` / `.json` (fichas, cajas de nodos y GLB en base64). Un módulo sin `.sculta` puede traer su `<id>.glb` ya compilado. |
| `tools/validar_modulos.js` | Valida las fichas contra la norma. |
| `tools/comparar_malla.py` | Compila un `.sculta` y lo compara con una malla de referencia: nodos, cajas, superficie de los `col_*`, pivotes de los `anim_*`, estanqueidad y norma (`--png` saca una vista). No toca `build/`. |
| `tools/traer_modulos.py` | Trae a `modules/` las fichas (y las mallas sin fuente) de una biblioteca publicada en un artefacto; sin `--escribir`, solo dice qué cambiaría. |
| `src/rng.js`, `src/geom.js` | Azar con semilla y geometría 2D/3D. |
| `src/norma.js` | La norma (versión 2; acepta fichas de la 1): validación de fichas y `colocar` (ficha → colisionadores, puertos, apoyos y huella en la mesa). |
| `src/fisica.js` | Física propia: bola, muros, cilindros, cajas, cápsulas, triángulos, flippers, activos (incluidos la paleta del desvío y el spinner), sensores y captura. Paso de 1/1200 s. La goma devuelve menos cuanto más fuerte llega la bola (e = 0,8 / (1 + v/6): 0,74 a 0,5 m/s, 0,53 a 3 m/s); bumper y sling solo patean con choque y sacan la bola a la velocidad de su `impulso`, sin sumarlo al rebote; la pala del flipper conserva e = 0,8 (2026-12-21). |
| `src/macizos.js` | Los sólidos de las fichas (`macizos`) y el detector de «bola dentro de un macizo». |
| `src/marco.js` | El marco según el tamaño: paredes, arco, lanzador, outlanes, franjas y zona libre. |
| `src/tramos.js` | Tramos entre módulos (rampas, alambres, guías de suelo): reglas y colisionadores. |
| `src/ensamblar.js` | Mesa + biblioteca → mundo físico (flippers por mando, desvíos, spinners, módulos en el aire). |
| `src/gen_trazados.js` | Trazados de los tramos: tortuga, perfiles de altura, rampa a retorno, caída o entrada elevada, guía y bajada de órbita. |
| `src/gen_cadenas.js` | Constructor de cadenas: desde la salida de un blanco elige destino final o módulo intermedio y traza el tramo. |
| `src/gen_prueba.js` | Prueba sin dibujar: cada tiro sigue su cadena entera, los lanzamientos y la comprobación de macizos. |
| `src/generador.js` | Qué módulos y cuántos, recorridos, relleno y `generar` con reintentos; escribe `mesa.cadenas` y `mesa.acoples`. VERSION 8: su cabecera explica qué cambió en cada versión desde la 5 (más tiros y rampas, caminos del catálogo como intermedios, reparto del decorado); la 8 solo sigue a la física nueva de la goma, que cambia qué mesa da cada código. |
| `src/gen_adornos.js` | Último paso del generador: cambia algún scoop por cripta y algún bumper por caldero, y llena los huecos con tirachinas, dianas sueltas, postes y decorado. No toca tiros, rampas ni cadenas; si la mesa no pasa la prueba, `generar` quita parte o todo. |
| `src/juego.js` | Estado de la partida: lanzador, flippers (por mando), caída, reposición, atascos. Solo emite eventos (no puntúa). Con `{ partida: true }` añade el evento `lanzamiento`, la velocidad `v` en los eventos, `terminar` y `reiniciar`. |
| `src/retos.js` | Plan de la mesa (sin three.js): tiros con su dificultad, altar, fuente del multiplicador, frenesí y lista de retos. |
| `src/reglas.js` | La partida (sin three.js): bolas, salvabolas, bola extra, puntos (también caminos, desvío, compuerta, cerrojos y final de rampa desde la v2), calles y multiplicador, frenesí, retos, modo final, récord y estrellas en `localStorage`. |
| `src/montaje.js` | Escena three.js de una mesa y vista de colisionadores; spinner, paleta del desvío y rodillos animados; apoyos de los módulos en el aire. |
| `src/luces.js` | Colocación de las luces (función pura) y su dibujo con three.js (recibido como parámetro): espectáculo y ritual infernal según el estado de la partida. |
| `jugar.html` | Elegir mesa (ancho, largo, semilla) y jugarla: marcador, menú de retos, pantalla final, «Luces suaves» y modo «Móvil» (solo la mesa, una línea de marcador y dos zonas táctiles para los flippers, con Lanzar en medio); mensajes de los eventos y `depurarTiro`, que sigue las cadenas. |
| `modulos.html` | Catálogo de los 34 módulos: modelo, colisionadores, puertos, huella, margen, validación, nivel, apoyos, mandos y macizos (capa propia). |
| `tests/*.test.js`, `tests/matriz.lento.js`, `tests/navegador/comprobar.mjs` | Pruebas de Node, matriz de 180 mesas y comprobación en Chrome sin ventana (`jugar`, `partida`, `modulos`). |

```bash
python3 tools/build_modules.py            # compila los módulos (o --solo <id>)
node --test "tests/*.test.js"             # pruebas rápidas
node --test tests/matriz.lento.js         # 180 mesas: fx, fy ∈ {1, 1.25, 1.5} × semillas 1..20: validez, tiempo y frecuencias
node tests/navegador/comprobar.mjs file://$PWD/jugar.html jugar
node tests/navegador/comprobar.mjs file://$PWD/jugar.html partida
node tests/navegador/comprobar.mjs file://$PWD/modulos.html modulos
```

`jugar.html` y `modulos.html` se abren tal cual (`xdg-open jugar.html`) o por
`python3 -m http.server`; three.js se carga desde jsDelivr. En `jugar.html`: ajusta **Ancho** y
**Largo**, escribe una semilla o pulsa 🎲, **Otra mesa** para sortear otra y **Jugar**. Mandos:
`Z`/`←`/`⇧ izq.` y `M`/`→`/`⇧ der.` para los flippers, `Espacio`/`↓` para el lanzador (mantén y
suelta), `Esc` para volver. El botón **Colisionadores** muestra lo que ve la física. Cada mesa tiene
un código (`INF-1.25x1.25-7`): el mismo código da la misma mesa.

### Módulos

Los 34 módulos de `modules/`. Los seis primeros son de la etapa anterior (norma 1 o 2; los de la
norma 1 siguen valiendo sin tocarlos); los siete siguientes son los de las travesías; después, el de los
flippers laterales, las piezas del 2026-12-17 y los caminos del 2026-12-19.

| Módulo | Qué es |
|---|---|
| `zona_baja` | Marco: flippers, slings y retornos (los cuatro llevan `final: true`). |
| `orbita_entrada`, `rampa_entrada` | Blancos de tiro: órbita (entrada y salida por la misma boca) y rampa de alambre. |
| `scoop_calavera` | Blanco de tiro que captura y expulsa. |
| `bumper`, `diana` | Relleno. |
| `desvio_rampa` | En el aire: una rampa entra, dos salen; una paleta (`desvio`) alterna de rama cada vez que la bola pasa por un sensor. |
| `boca_monstruo` | Entrada elevada que recibe una rampa o un alambre, captura y escupe la bola al juego libre. |
| `flipper_superior` | Flipper con mando y fuente de tiros propios; su llegada elevada (`llegada_alta`, desde una rampa) es destino final de cadena. La de suelo (`llegada`) está en la ficha, pero el generador no la usa. |
| `calles_superiores` | Tres calles con un rodillo cada una, bajo el arco; reciben la bola que baja por el arco (caídas `arco_izq` y `arco_der`, la de un tiro de órbita que sigue por el arco) o la del lanzador. |
| `spinner` | Pasillo con chapa que gira; se acopla delante de la boca de un blanco (rampa, scoop o portal; no órbita). |
| `ojo_foso` | Pilar con disco y ojo que mira a la bola; relleno con diana. |
| `portal` | Segundo scoop: blanco de tiro. |
| `flipper_lateral` | Flipper abierto pegado a una pared lateral (se diseña para la izquierda; el espejo da el de la derecha y cambia su mando), con una guía corta encima que deja en la pala la bola que baja por la pared. Su llegada elevada (`llegada_alta`, alambre con `final: true`) recibe la bola de una rampa sobre la guía. |
| `cripta` | Blanco que captura y expulsa; misma boca y huella que `scoop_calavera`. |
| `bumper_caldero` | Bumper más fuerte (impulso 1.25, 250 puntos), con la huella de `bumper`. |
| `diana_suelta`, `sling_lateral`, `poste_goma` | Relleno con rebote: diana ataúd (500 puntos), tirachinas (50 puntos) y poste. |
| `bloqueo_elevado` | En el aire: retiene un momento la bola de una rampa y la suelta; solo con ancho ≥ 1.2 y largo ≥ 1.15. |
| `pentagrama_suelo`, `lapida`, `brasero`, `candelabro`, `craneo_cuernos`, `obelisco` | Decorado (generador v7: separados al menos 14 cm entre sí, o lo pagan en el coste). |
| `rampa_recta`, `rampa_curva`, `rampa_s`, `rampa_horquilla` | Caminos de plástico en el aire: intermedios de cadena entre un blanco y su destino (generador v6–v7, uno de cada como mucho). Salen bajando (pendiente −0.25). |
| `puente_alambre`, `alambre_curva`, `alambre_bajada` | Caminos de alambre en el aire, igual que los de plástico. |
| `compuerta` | Solo en el catálogo: el generador no la usa (retiene la bola en el juego libre). |

### Norma v2 y travesías

`PB.norma.VERSION = 2` (acepta fichas con `norma` 1 o 2) y `PB.generador.VERSION = 2`: el mismo código
de mesa da otra mesa que con la versión 1. Lo nuevo de la norma, todo opcional salvo el mando:

- **Nivel** `"nivel": "aire"` con `z_base` y `apoyos` (círculos que son lo único que toca el suelo; también
  son colisionadores). La `z` de puertos y colisionadores es absoluta (0 = suelo de la mesa).
- **Macizos** `"macizos": [{poligono, alto}]`: lo sólido de arriba abajo; cada uno lleva una tapa y la
  prueba sin dibujar exige que la bola nunca esté dentro de uno.
- **Activos** `desvio` (paleta de dos posiciones, evento `cambio`) y `spinner` (evento `giro`).
- **Mando** en cada flipper (`izq` o `der`; el espejo lo intercambia); `juego.pulsar('izq')` mueve todos
  los de ese mando. Un flipper de ficha v1 deriva el mando de su id.
- **Puertos** de entrada elevada (`z > 0`, rampa o alambre) y `final: true` en las entradas que terminan una
  cadena.

Una **cadena** va del blanco de un tiro a un destino final (retorno de la zona baja, flipper superior, caída
en la franja alta o captura que devuelve la bola al juego libre), pasando por como mucho 3 módulos
intermedios (en la práctica, 1) y sin ciclos. La mesa generada trae `mesa.cadenas` (`{tiro, fuente, pasos,
destino}` y, en las que pasan por un desvío, `rama`: `'a'` o `'b'`, la salida del desvío que siguen) y
`mesa.acoples` (p. ej. el spinner delante de su blanco). La prueba sin dibujar exige que cada tiro recorra su
cadena entera, que un desvío reciba la bola por sus dos ramas en dos tiros seguidos y que el flipper superior
pueda tirar desde su pala. Los módulos nuevos solo salen en los tamaños donde caben
(`CABE` en `src/generador.js`).

### Partida, retos y luces

Las mesas de `jugar.html` se juegan como una partida de 3 bolas. Diseño:
[docs/superpowers/specs/2026-12-14-objetivos-luces-design.md](docs/superpowers/specs/2026-12-14-objetivos-luces-design.md).
Ficheros nuevos: `src/retos.js` (plan de la mesa), `src/reglas.js` (la partida), `src/luces.js` (luces) y las
pruebas `retos`, `reglas`, `reglas_fisica` y `luces` (más el guion `partida` de `comprobar.mjs`). `src/juego.js`
gana el modo `{ partida: true }` y `jugar.html` el marcador, el menú, la pantalla final y «Luces suaves»
(activo por defecto con `prefers-reduced-motion: reduce`).

Orden de carga (páginas y Node): primero `build/modules-lib.js` (en Node, `build/modules-lib.json`) y después
`rng, geom, norma, fisica, macizos, marco, tramos, ensamblar, gen_trazados, gen_cadenas, gen_prueba, gen_adornos,
generador, juego, retos, reglas, montaje, luces`. Mismo código de mesa, mismo plan, mismos retos y mismas luces. Todos los
plazos corren en tiempo de juego, no de reloj.

| Regla | Valor (`PB.reglas.VALORES`) |
|---|---|
| Bolas por partida | 3 |
| Tiro acertado | 1000 (por la dificultad del tiro) |
| Bumper · sling · diana · rodillo · vuelta de spinner | 100 · 50 · 500 · 300 · 50 |
| Multiplicador | hasta ×5, con las calles o, en las mesas sin calles, con los tres blancos de una diana alcanzable |
| Frenesí | 12 golpes en 10 s; dura 15 s; los bumpers valen ×5 |
| Salvabolas | 10 s |
| Camino del catálogo · desvío · compuerta · final de rampa o alambre generado | 250 · 250 · 100 · 200 (una vez por pasada) |
| Cerrojo (bloqueo elevado, boca del monstruo) que no es blanco de un tiro | 2500 |
| Reto superado | 25000 × dificultad del reto |
| Jackpot · sube el jackpot · súper jackpot | 50000 · 25000 · 500000 |
| Modo final | 45 s |

Retos: se activan de uno en uno desde el altar. Récord, estrellas y modo final se guardan por mesa en
`localStorage` (`infernum:<código>:g<generador>:r<VERSION>`; `PB.reglas.VERSION = 2`: súbela si cambian los
retos o los puntos de una mesa). Si el almacenamiento falla, se juega igual sin guardar.

Probar:

```bash
node --test tests/retos.test.js tests/reglas.test.js tests/reglas_fisica.test.js tests/luces.test.js
node tests/navegador/comprobar.mjs file://$PWD/jugar.html partida
```

`tests/gen_division.test.js` falla por memoria desde antes de este apartado (pendiente de decisión aparte).

### Añadir un módulo

1. Crea `modules/<id>/` con `<id>.sculta`. El origen del módulo es su **anclaje**: z = 0 es el
   suelo de la mesa y +Y apunta al fondo. Cada variable de nivel superior sale como un nodo del GLB;
   las que empiezan por `_` no se exportan, las que empiezan por `col_` se ocultan en el juego y las
   que empiezan por `anim_` se animan (flippers, dianas, tapas de bumper).
2. Escribe `modules/<id>/module.json`: clase, franjas, giro permitido, si es espejable, altura
   máxima, huella con margen, agujeros, puertos (posición, dirección, ancho, tipo, sentido y, en una
   boca de tiro, `cono_tiro` y `vel_tiro`), colisionadores, activos y eventos; si es macizo, `macizos` con
   su tapa; si va en el aire, `nivel`, `z_base` y `apoyos`; y `mando` en los flippers. Copia uno parecido
   de `modules/` como punto de partida.
3. `python3 tools/build_modules.py --solo <id>` compila y valida. Si rehaces en Sculta una pieza que ya tenía malla,
   `python3 tools/comparar_malla.py <id> --ref <malla.glb> --png` dice cuánto se aparta de ella.
4. Revísalo en `modulos.html`: los colisionadores tienen que tapar la malla y los puertos apuntar
   hacia fuera; la ficha tiene que decir «Cumple la norma».
5. `node --test "tests/*.test.js"` y, si el módulo es de tiro, `node --test tests/matriz.lento.js`.

### Traer lo hecho en un artefacto

Si se ha avanzado directamente en los artefactos publicados (otro equipo u otro entorno), antes de republicar desde
aquí hay que traerlo, o se pierde:

1. Descarga los ficheros del artefacto y compáralos por huella (`sha256sum`) con los locales.
2. `python3 tools/traer_modulos.py <modules-lib.js del artefacto>` dice qué módulos faltan o cambian; con
   `--escribir`, crea o actualiza sus `module.json` (y su malla, si el módulo no tiene `.sculta`).
3. Copia los `src/*.js` y la página que cambien (`index.html` del juego = `jugar.html`; el del catálogo =
   `modulos.html`), recompila con `python3 tools/build_modules.py` y pasa las pruebas.
4. Si un módulo llegó solo con su malla, pásalo a Sculta y compáralo con `tools/comparar_malla.py`.

El traspaso del 2026-12-20 está contado en
[docs/superpowers/specs/2026-12-20-traspaso-artefactos.md](docs/superpowers/specs/2026-12-20-traspaso-artefactos.md).
