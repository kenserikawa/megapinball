# Objetivos y luces — diseño

Fecha: 2026-12-14. Primer proyecto de tres (1 objetivos y luces → 2 terreno → 3 detalle), en las mesas
generadas de `jugar.html`. Se apoya en la norma v2 y el generador v2
(`2026-12-11-norma-modular-design.md`, `2026-12-11-travesias-design.md`); nada de lo que hay allí cambia.

## 1. Intención

El usuario ve el juego «muy plano». Echa de menos **estimulación luminosa múltiple, detalle, objetivos y
complejidad en el terreno** que den una dinámica de juego más rica. Se acordó partirlo en tres proyectos y
empezar por **objetivos y luces**, porque en un pinball las luces son, sobre todo, la forma de enseñar los
objetivos (qué tiro toca, qué falta, cuánto llevas). Así, las piezas nuevas del terreno (proyecto 2) llegarán
ya con su objetivo y sus luces.

Lo que empuja al usuario a echar otra partida, en sus palabras: **batir su récord en cada mesa y completar
retos complejos**. Cada mesa tiene un código fijo (`INF-1.50x1.50-7`), así que el récord es de esa mesa y
volver a ella tiene sentido.

Hoy la mesa generada es un suelo liso de un color con módulos sueltos, sin puntos, sin bolas contadas (la
bola se repone siempre), sin récord y sin una sola luz que dependa del juego. `src/juego.js` ya emite todos los
eventos que hacen falta (`golpe`, `paso`, `captura`, `expulsion`, `giro`, `cambio`, `caida`, `perdida`,
`reposicion`, `atasco`) y la mesa trae sus tiros (`mesa.tiros`) y cadenas (`mesa.cadenas`).

## 2. Objetivos, no objetivos y anti-objetivos

**Objetivos**

- Una **partida** con final: 3 bolas, bola salvada al principio de cada bola, bola extra como premio, pantalla de
  fin, **récord por mesa** guardado en el navegador.
- **Puntos por dificultad**: cada tiro vale según lo difícil que es en esa mesa.
- **Retos uno a uno** que se empiezan en un **altar**, con tiempo límite, sacados de las piezas de cada mesa; al
  completarlos todos en la misma partida, un **modo final**.
- Dos cosas **siempre activas**: el **frenesí** (bumpers) y las **calles** (multiplicador).
- **Estrellas**: la mesa recuerda qué retos (y el modo final) se han completado alguna vez.
- **Luces** con el estilo elegido (espectáculo + ritual infernal, §10) que siguen el estado de la partida.

**No objetivos** (esta etapa)

- Piezas nuevas de terreno ni cambios del generador, la norma o los módulos (proyecto 2).
- Ilustración del suelo, vidrieras, figuras o cabecera (proyecto 3), salvo lo que forma parte de las luces
  (grietas de lava, velas, brasas).
- **Multibola**: la física mueve una sola bola (`mundo.bola`); ampliarla es otro trabajo.
- **Sonido**: se le ofreció al usuario y no lo pidió.
- Tablas de récords en línea, nombres de jugador, borrar récords desde la página, tilt.
- `index.html` (el visor de INFERNUM con bola guiada) no cambia.

**Anti-objetivos** (aunque funcione, sería un fracaso)

- Que con tanta luz no se vea la bola o no se sepa a qué tirar.
- Que un reto sea imposible en alguna mesa.
- Que el mismo código deje de dar la misma mesa, o la generación tarde más.
- Que la página vaya a tirones (la física es de paso fijo, pero el juego se siente peor).
- Destellos que puedan afectar a personas fotosensibles (§10.6).

## 3. Restricciones

- Sin paso de compilación: scripts sueltos con el patrón `globalThis.PB` y `require` en Node para las pruebas,
  como el resto de `src/`. three.js desde jsDelivr. `jugar.html` tiene que seguir abriéndose con doble clic
  (file://) y publicado como artefacto (index.html + `src/*.js` + `build/modules-lib.js`).
- El generador (`src/generador.js`, `gen_*.js`), la norma, las fichas y los `.sculta` de los módulos **no se
  tocan**. La matriz de 180 mesas no debe cambiar.
- La física no se toca salvo que sea imprescindible; las luces son solo visuales (no son colisionadores).
- Toda la batería actual sigue en verde (salvo `tests/gen_division.test.js`, pendiente de decisión aparte).
- El almacenamiento del navegador puede no estar disponible (artefacto en un iframe con restricciones, modo
  privado): si falla, se juega igual, sin récord ni estrellas, y sin errores en la consola.
- Textos en español, con el estilo de la página (Alegreya, paleta de brasas).

## 4. Enfoques considerados

1. **Capa encima de la mesa ya generada (elegido).** Retos, altar, dificultades y posición de las luces se
   calculan al empezar la partida a partir de `mesa` y la biblioteca. El generador no cambia: cada código da la
   misma mesa que hoy y el tiempo de generación no sube.
2. **El generador diseña también los retos.** Simularía cada reto completo al generar y los guardaría en la mesa.
   Más garantías, pero alarga una generación que ya roza los 3 s en el peor caso y obliga a subir la versión del
   generador (todos los códigos darían otra mesa). Descartado.
3. **Como la 1, con las luces pintadas en una textura del suelo** que se redibuja cada fotograma. Más fácil de
   colocar, pero plano y borroso: lo contrario de lo que pide el usuario. Descartado.

## 5. Decidido con el usuario

- Orden de los proyectos: 1 objetivos y luces → 2 terreno → 3 detalle.
- Motivo para volver a jugar: batir el récord en cada mesa y completar retos complejos.
- Retos, opción C: dentro de la partida dan puntos, y la mesa marca con estrella los completados alguna vez.
- Luces: la mezcla «espectáculo + ritual infernal» de la maqueta
  `.superpowers/brainstorm/3799469-1797277109/content/luces-v2.html`.
- Retos **uno a uno desde un altar**, con **frenesí y calles siempre activos**.
- Enfoque 1.
- Propuesto al usuario y aceptado sin objeciones: 3 bolas, bola salvada al empezar cada bola, bola extra como
  premio de un reto, récord ligado al código de la mesa y a la versión, pantalla de fin. Multibola fuera.

## 6. La partida

- **3 bolas.** `jugar.html` empieza la partida al pulsar Jugar; la bola 1 espera en el lanzador.
- **Bola salvada**: si la bola cae (`caida`) en los primeros **10 s** desde que sale del lanzador, se devuelve
  sin perderla, una vez por bola. La estrella `shoot_again` de la zona baja se enciende mientras dura.
- **Atasco** (`atasco` de `juego.js`): repone la bola sin perderla.
- **Bola extra**: al completar el **3.er reto** de la partida (el 2.º en mesas con 3 retos), una vez por partida;
  `shoot_again` se queda encendida hasta que se usa. La siguiente bola perdida no cuenta.
- **Fin de partida**: al perder la última bola. La bola no se repone y aparece la pantalla de fin (§11).
- Al perder una bola se acaban el reto en curso (sin completar), el frenesí y el multiplicador.

## 7. Puntos y dificultad

- **Dificultad de cada tiro**, de 1 a 5, calculada al empezar la partida a partir de la mesa y la biblioteca,
  determinista (mismo código → mismas dificultades) y en menos de 300 ms. Tiene que reflejar al menos:
  - la **tolerancia**: cuántos puntos de la pala aciertan el tiro (el abanico del flipper,
    `PB.generador.abanico` / `abanicoLocal`, ya simulado y memorizado por biblioteca, frente a la boca y su
    `cono_tiro`);
  - la **velocidad** que pide la boca (`vel_tiro`) frente a la que da el flipper;
  - lo que añade la cadena: módulos intermedios, spinner delante, entrega en otra pieza.
  La fórmula exacta queda al constructor (§14).
- **Valores de partida** (ajustables por el constructor; lo que manda es la proporción):
  - tiro acertado: 1.000 × dificultad;
  - bumper 100, sling 50, diana 500, rodillo de calle 300, vuelta de spinner 50;
  - reto completado: 25.000 × su dificultad (§9.3);
  - modo final: jackpot de 50.000 por tiro, que sube 25.000 cada vez; súper jackpot de 500.000 al acertar todos.
- **Multiplicador** (calles, §8.2): multiplica **todos** los puntos, de ×1 a ×5; vuelve a ×1 al perder la bola.
- **Qué cuenta como «tiro acertado»**: la misma regla que la prueba del generador (`PB.genPrueba`): la entrada
  en la boca del blanco (`paso`/`captura`/`giro` de su instancia; con spinner acoplado, el del spinner) seguida
  de su cadena (el `fin` del tramo, la `expulsion`, la llegada al destino). Para puntuar basta la entrada en la
  boca; los retos que piden «cadena» exigen la cadena entera.
- **Sentido de entrada (decisión del diseño, tras la revisión):** la boca de una órbita tiene un solo sensor que se
  usa en los dos sentidos, y una bola que baja por una órbita (las cadenas cruzadas lo hacen) lo dispararía. Una
  entrada solo cuenta como tiro si la bola entra **hacia dentro de la boca**: en el mismo paso del evento, la
  velocidad de la bola (`juego.mundo.bola.v`) apunta hacia el interior según la dirección del puerto colocado. Se
  lee del mundo; no hace falta tocar la física.
- La física no dice qué pala golpeó la bola, así que ningún reto exige un flipper concreto.

## 8. Siempre activos

### 8.1 Frenesí

- Cada golpe de bumper (y cada vuelta de spinner, si la mesa lo tiene) llena un medidor que se vacía con el
  tiempo. **12 golpes en 10 s** encienden el **frenesí**: 15 s con los bumpers valiendo ×5 y su espectáculo de
  luces (§10). Al acabar, el medidor vuelve a cero. Valores de partida, ajustables.
- El medidor se ve en las luces de los bumpers (intensidad que sube) y en el marcador.

### 8.2 Calles (y su respaldo, la diana)

- Si la mesa tiene `calles_superiores`: pasar por un rodillo (`paso` en `rodillo_0..2`) enciende su calle. Cada
  pulsación de flipper desplaza las calles encendidas un puesto (cambio de calle, como en las mesas reales).
  Las tres encendidas: **multiplicador +1** (hasta ×5), destello de las calles y se apagan.
- **Respaldo (decisión del diseño, no del usuario):** las calles solo salen con fy ≥ 1,2 (`CABE`), así que en
  muchas mesas no hay. Allí el multiplicador sube completando las **tres dianas** del módulo `diana`
  (`golpe` con nodo `anim_diana_0..2`), que salió en 24 de 24 mesas de una muestra, siempre que sea **alcanzable**
  (§9.2). Sin calles ni diana alcanzable, no hay multiplicador.

## 9. Retos

### 9.1 El altar

- Es la pieza donde se **empieza** cada reto. **Decisión del diseño:** la captura (`scoop_calavera`, `portal` o
  `boca_monstruo`) cuyo tiro es el **más fácil**; si la mesa no tiene ninguna (1 de 24 en la muestra), el tiro
  más fácil, y basta con acertarlo. Al usuario se le dijo en la conversación «el más difícil»; se cambia a «el
  más fácil» porque empezar un reto no debe ser la parte dura.
- Cuando hay un reto pendiente, su flecha luce en violeta («empieza reto»). Al acertarlo empieza el siguiente
  reto pendiente. **Decisión del diseño, tras la revisión:** la presentación (luces y nombre del reto) cabe en el
  segundo que la captura ya retiene la bola según su ficha (`retener: 1.0`); el texto con la instrucción sigue en
  pantalla con la bola ya en juego. El plazo del reto empieza en la expulsión (en el altar de respaldo, al
  acertarlo). Las fichas y la física no cambian.

### 9.2 Tipos de reto

Se generan con las piezas de cada mesa. Cada tipo dice qué necesita:

| Tipo | Qué pide | Necesita |
|---|---|---|
| **Combo** | Tiro X y después tiro Y en ≤ T s | 2 tiros |
| **Ritual** | 3 tiros encendidos, en orden (con 2 tiros: X, Y, X) | 2 tiros |
| **Tiro maldito** | El tiro más difícil de los que salen de los flippers de abajo, 3 veces | 1 tiro |
| **Cadena** | Recorrer una cadena entera: las dos ramas del desvío con la misma bola, o una entrega en otra pieza (boca, flipper superior) | desvío o cadena con intermedio |
| **Espiral** | N vueltas de spinner dentro del reto | spinner |
| **Ojo** | Con el ojo del foso: golpearlo 3 veces. Con la diana: sus tres blancos en orden | `ojo_foso` alcanzable, o diana alcanzable que no haga de respaldo del multiplicador |

- **Tiro maldito (decisión del diseño, tras la revisión):** sale solo de los tiros de los flippers de abajo. Si el
  más difícil fuera uno del flipper superior, cada intento exigiría llevar antes la bola hasta él, y 3 veces en el
  plazo sería casi imposible.
- **Alcanzable (decisión del diseño, tras la revisión):** el generador solo prueba con física los tiros y sus
  cadenas; el ojo del foso y la diana se colocan donde caben. Cuentan como alcanzables si alguna traza del abanico
  de los flippers de abajo (`PB.generador.abanico`, ya simulado y memorizado) pasa a menos de R_BOLA + 5 mm de su
  colisionador antes de tocar otra huella. Si no, no hay reto Ojo con esa pieza ni respaldo de la diana.

- **Combos (corrección a lo dicho en la conversación):** se le dijo al usuario que un combo solo une dos tiros si
  la cadena del primero devuelve la bola al flipper del segundo. Medido en 24 mesas: casi ninguna cadena hace eso
  (la mayoría acaban en una captura que expulsa la bola al juego libre o en una caída arriba). Por tanto: se
  prefieren esos pares cuando existen (plazo T de 6 s); si no, cualquier par de tiros de flippers distintos con
  plazo holgado (12 s). La garantía de que se puede hacer es **por tiro**: cada tiro de cada reto lo ha probado ya
  la física del generador desde su flipper.
- **Cuántos**: de 3 a 6 según los tiros de la mesa (3 con 2 tiros; uno más por tiro, hasta 6). Siempre al menos
  un combo, un ritual y un tiro maldito; el resto, de los tipos que la mesa permita, sin repetir tipo si se puede.
- **Determinista**: mismo código de mesa → mismos retos, en el mismo orden, con los mismos identificadores (las
  estrellas se guardan por identificador). Se sortean con `PB.rng` y una semilla derivada de la de la mesa.
- **Dificultad de un reto (decisión del diseño, tras la revisión)**, también de 1 a 5: la media de la dificultad de
  sus tiros por un factor del tipo (de partida: combo 1, ritual 1,3, cadena 1,2, tiro maldito 1,5, espiral y ojo 1),
  redondeada y limitada a 1–5. Así un reto vale de 25.000 a 125.000 puntos: varios retos pesan como un modo final,
  y el récord se puede batir por los dos caminos.
- **Orden**: de menor a mayor dificultad del reto.
- **Mesa mínima** (la de reserva, sin tiros): no tiene retos ni altar; sí partida, puntos y frenesí.

### 9.3 Cómo se juega un reto

- **Plazo**: entre 30 y 60 s según sus pasos (valor de partida). Un contador visible.
- **Durante el reto**, las luces enseñan solo lo suyo: el tiro que toca late en blanco al rojo, los siguientes
  corren hacia su boca, el resto de flechas se atenúa (§10.4); el pentagrama se traza con el avance.
- **Completado**: puntos del reto × multiplicador, fogonazo (§10.3) y estrella guardada **en ese momento** (no al
  final de la partida). El altar se enciende para el siguiente.
- **Fallado** (se acaba el tiempo o se pierde la bola): no da puntos; el altar se vuelve a encender y el siguiente
  intento es **el mismo reto** (decisión del diseño).
- Mientras no hay reto en curso, los tiros siguen puntuando normalmente.

### 9.4 Modo final

- **Decisión del diseño:** se abre al completar **todos los retos en la misma partida** (como en las mesas reales).
  El altar se enciende con su luz de modo final y, al acertarlo, empiezan 45 s con **todos los tiros encendidos**:
  cada acierto da el jackpot (que sube) y acertar todos al menos una vez da el súper jackpot. Al terminar, la
  partida sigue y los retos vuelven a empezar desde el primero.
- Completar el modo final (el súper jackpot) da su propia estrella.

### 9.5 Récord y estrellas

- Se guardan en `localStorage` con una clave por mesa que incluye el código, la versión del generador y la de las
  reglas (`PB.reglas.VERSION`): si cambia cualquiera de las dos, el mismo código podría dar otra mesa u otros retos.
- Por mesa: el récord y las estrellas (identificadores de los retos completados alguna vez y si se completó el modo
  final).
- Si el almacenamiento falla o no existe, se juega igual sin guardar y sin errores.

## 10. Luces

Estilo: la maqueta `luces-v2.html` (espectáculo + ritual infernal). Todas las luces son **visuales**: no son
colisionadores ni cambian la física.

### 10.1 Paleta

Brasa `#ff5a14`, naranja `#ff8a2a`, oro `#e8b04a`/`#ffcf6a`, blanco al rojo `#fff6dc` y un acento violeta
`#b03cff`. Nada de arcoíris.

### 10.2 Piezas

- **Flechas de tiro**: delante de la boca de cada tiro, una flecha grande y dos galones en línea con la llegada de
  la bola, a ras del suelo (insertos), sin quedar bajo la huella de ningún módulo. Estados: apagada · disponible
  (secuencia que corre hacia la boca) · **toca** (late en blanco al rojo, más fuerte que todo lo demás) · hecha
  (oro fijo) · altar (violeta).
- **Calles**: los insertos de `calles_superiores` (`arrows_lane`, lentes) se encienden con cada calle; secuencia al
  completarlas. Con el respaldo de la diana, tres puntos delante de ella.
- **Bumpers**: la tapa recorre la paleta de fuego despacio; destello blanco al golpe (ya existe uno en
  `jugar.html`); en frenesí, ciclo rápido.
- **Slings**: destello al golpe (ya existe).
- **Pentagrama del reto**: el de la zona baja (`pentagram_ring` / `pentagram_star`, centro (0, 0,095), radio
  0,039) recibe cinco trazos que se encienden con el avance del reto en curso.
- **Bola extra / bola salvada**: la estrella `shoot_again`.
- **Grietas de lava**: líneas que laten bajo el suelo, en el espacio libre de la mesa (fuera de huellas), distintas
  en cada mesa pero deterministas por su código.
- **Brasas**: partículas que suben desde las grietas.
- **Velas**: llamas que titilan, colocadas donde la bola no llega (sobre las barandillas, el delantal o encima de
  sólidos), para que la bola nunca parezca atravesarlas.
- **Luz ambiente del borde**: una franja que brilla en lo alto de paredes y arco y recorre despacio la paleta.

### 10.3 Fogonazo

Al completar un reto: anillos de fuego que salen del pentagrama, la mesa entera que relampaguea en menos de 1 s
y las flechas que destellan. En el modo final y en el súper jackpot, uno mayor.

### 10.4 Intensidad según el estado

| Estado | Qué hace la luz |
|---|---|
| Bola en el lanzador | Casi en reposo: lava tenue, borde lento, solo el altar encendido |
| Juego sin reto | Secuencias suaves hacia los tiros; lava y borde normales |
| Reto en curso | Solo los tiros del reto: el que toca en blanco al rojo, los siguientes corriendo; el resto ≤ 30 % |
| Frenesí | Bumpers y borde rápidos |
| Reto completado | Fogonazo |
| Modo final | Todos los tiros en «toca», borde al máximo |
| Fin de partida | Las luces se apagan despacio |

Regla de legibilidad: el tiro que toca siempre es lo más brillante de la mesa, y la bola tiene que verse en todo
momento.

### 10.5 Rendimiento

Insertos y piezas como mallas emisivas que aprovechan el resplandor (bloom) que ya tiene `jugar.html`; como mucho
cuatro luces dinámicas de three.js a la vez (fogonazo, frenesí). Sin resplandor (botón «Resplandor» apagado) las
luces tienen que seguir leyéndose. Donde la página ya va a 60 fps, no bajar de 50.

### 10.6 Fotosensibilidad

Ningún elemento parpadea más de 3 veces por segundo; el relampagueo de toda la mesa, como mucho 3 destellos por
fogonazo. Un botón **«Luces suaves»** en la barra de vista (y por defecto si el sistema pide menos movimiento,
`prefers-reduced-motion`) quita el relampagueo y los ciclos rápidos.

## 11. Pantallas

- **Menú** («Elige tu mesa»): bajo el código de la mesa, el récord y las estrellas (`★ 3/5`) y la lista de retos de
  esa mesa con su estrella si ya se completaron (y el modo final).
- **En juego** (marcador de arriba a la derecha, que ya existe): puntos, récord, bola (2/3), multiplicador; el reto
  en curso con su nombre, la instrucción del paso que toca y el tiempo que queda; el medidor de frenesí. Los avisos
  de siempre en `#msg`.
- **Fin de partida**: puntos, récord (destacado si es nuevo), estrellas ganadas en esta partida; botones «Otra
  partida» (misma mesa) y «Otra mesa».

## 12. Ficheros

| Fichero | Qué hace |
|---|---|
| `src/retos.js` (nuevo) | Dificultad de cada tiro, el altar y la lista de retos de una mesa. Sin three.js; se prueba en Node. |
| `src/reglas.js` (nuevo) | La partida: bolas, bola salvada, bola extra, puntos, multiplicador (calles o diana), frenesí, reto en curso, modo final, récord y estrellas (con el almacenamiento inyectado). Escucha los eventos de `juego` y las pulsaciones de flipper; da su estado para el marcador y las luces, y emite los suyos (`reto_inicio`, `reto_paso`, `reto_hecho`, `reto_fallo`, `frenesi`, `multiplicador`, `bola_extra`, `bola_salvada`, `fin_partida`, `record`). Sin three.js; se prueba en Node. |
| `src/luces.js` (nuevo) | La capa de luces en three.js, construida con la mesa, la escena de `montaje` y el marco; se actualiza cada fotograma con el estado de `reglas`. |
| `src/juego.js` | Solo lo imprescindible para que `reglas` pueda decidir el fin de partida (que la bola no se reponga tras la última) y distinguir la bola perdida del atasco; sus pruebas siguen valiendo. |
| `jugar.html` | Integración: marcador, menú, pantalla de fin, botón «Luces suaves». |

El orden de carga de `src/` y cómo se reparte el trabajo entre `jugar.html` y `luces.js` quedan al constructor.

## 13. Cómo sabremos que funciona

- **Node, retos**: para una muestra de mesas de todos los tamaños (al menos 12), la lista es determinista (dos
  llamadas dan lo mismo), tiene de 3 a 6 retos, solo nombra tiros y piezas que existen en la mesa, el altar es
  válido y las dificultades están entre 1 y 5.
- **Node, reglas**: secuencias de eventos sintéticas dan los puntos, bolas, bola salvada, bola extra,
  multiplicador, frenesí, inicio/paso/completado/fallo de reto, plazos, modo final, fin de partida, récord y
  estrellas esperados; con el almacenamiento roto, todo sigue funcionando.
- **Node, integración con física**: en varias mesas, se disparan los tiros de un reto con la maquinaria de la prueba
  del generador (`PB.genPrueba.tiro`) sobre el mundo real, y `reglas` tiene que contar el reto como completado (así
  se comprueba que los eventos se interpretan bien).
- **Navegador** (`tests/navegador/comprobar.mjs`, guion ampliado): se juega una partida, se completa un reto con
  `depurarTiro`, el marcador y la estrella cambian, 0 errores de consola, captura de pantalla.
- **Para el usuario**: en cualquier mesa hay puntos, 3 bolas y récord que se recuerda; el altar se enciende, el reto
  se juega con sus luces y deja estrella en el menú; las luces se parecen a la maqueta.

## 14. A criterio del constructor

- La fórmula de la dificultad (con los ingredientes de §7) y todos los valores de partida (puntos, plazos,
  umbrales del frenesí), mientras se mantengan las proporciones.
- La forma de los insertos, el número de brasas y velas y su colocación exacta, siempre fuera del alcance de la bola
  las velas.
- Cómo se generan las grietas de lava (deterministas por mesa y fuera de las huellas).
- La estructura interna de `reglas.js` y `luces.js`, y el reparto con `jugar.html`.
- El orden de carga.
- Si el plazo de un reto se para con la bola en el lanzador; el sentido del cambio de calle; si `perdida` (bola
  fuera de la mesa) cuenta como bola perdida; qué pasa con el récord al abandonar la partida a medias.

## 15. Riesgos

- **Demasiada luz**: se tapa la bola o lo que importa. Mitigación: la regla de legibilidad de §10.4, atenuar lo
  que no es del reto y «Luces suaves».
- **Rendimiento** en máquinas sin GPU buena: mallas emisivas, pocas luces dinámicas, medir los fps.
- **Retos que no se ven**: un reto con plazo corto en una mesa grande puede ser frustrante; los plazos son
  ajustables y la integración con física comprueba que cada paso se puede hacer.
- **Mesas pequeñas** (2 tiros, sin calles): pocos tipos de reto. El mínimo de 3 retos se cumple con variantes
  (combo, ritual X-Y-X, tiro maldito) y el multiplicador con la diana.
- **Almacenamiento** bloqueado en el artefacto: se juega sin guardar.
- **Defecto abierto** de la etapa anterior: la bola que baja por una órbita llega al inlane solo un 57 % de las
  veces. No afecta a contar aciertos, pero sí a los combos que dependen de que la bola vuelva a un flipper.

## 16. Siguiente

Proyecto 2, **terreno**: piezas nuevas (filas de dianas abatibles, dianas fijas, más calles, paredes guía, bucles)
y que el generador llene el espacio vacío; cada pieza nueva llega con su objetivo en `retos.js` y sus luces en
`luces.js`. Proyecto 3, **detalle**: ilustración del suelo generada a partir de la mesa, vidrieras, figuras y
cabecera.
