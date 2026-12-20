# Flippers laterales: dos flippers más, uno a cada lado — diseño

Fecha: 2026-12-15. Va antes del proyecto 2 (terreno) del plan «mesas menos planas» (2026-12-14).

## 1. Intención

El usuario quiere que las mesas generadas tengan **dos flippers más, uno a cada lado, y en más tamaños**. Hoy
solo hay los dos de abajo, y las mesas le parecen planas: le falta con qué jugar. Lo que le hace volver es
batir su récord en cada mesa y los retos complejos, así que un flipper nuevo tiene que **servir para
algo**: que la bola le llegue y que desde él haya un tiro que acierte.

Por qué no basta con el flipper superior que ya existe (medido el 2026-12-15, 12 mesas por cada uno de los 9
tamaños de la matriz). Se quitó su límite de tamaño (`CABE`) y se le dejó salir dos veces (`TOPES` 2). Salió
en 8 de 108 mesas, nunca dos en la misma y en ninguna de ×1 de ancho. Va en una jaula a la que solo se llega
por el final de una rampa, y en las mesas estrechas casi no hay rampas.

## 2. Objetivos

- Un módulo nuevo, **`flipper_lateral`**: un flipper abierto a la mesa y pegado a una pared lateral, a media
  altura, como los flippers superiores de las máquinas reales. Se puede reflejar: se diseña para la pared
  izquierda y el espejo da el de la derecha.
- El generador pone un lateral **en cada pared que no tenga órbita** (§7.3), en la mayoría de las mesas pero no
  en todas. «En más tamaños» se refiere a los tamaños de mesa: hay una sola medida de pala. Objetivos en la
  matriz (una decisión del constructor que la matriz ajusta):
  - en cada tamaño, al menos el 60 % de las paredes sin órbita llevan lateral;
  - la pareja sale en al menos el 50 % de las mesas sin órbitas, en los tamaños donde hay al menos 5 de 20 de
    esas mesas;
  - al menos un lateral en el 10 % de las mesas de cada tamaño (`FRECUENCIA_MIN` de la matriz), y en ningún
    tamaño en el 100 % de las mesas.

  Lo esperado, por las órbitas medidas hoy: la pareja sale a menudo en 1,00×1,00, 1,25×1,00, 1,25×1,25 y en las
  tres de ×1,5 de ancho, donde casi no hay órbitas. En 1,00×1,25, 1,00×1,50 y 1,25×1,50 hay órbita en 19–20 de
  20 mesas, así que la pareja sale casi nunca y un solo lateral en cerca de la mitad.
- Cada flipper lateral tiene **al menos un tiro propio que se prueba**, como el flipper superior. Si no se le
  encuentra ninguno, no se coloca.
- **La bola le llega** de dos maneras:
  - **en juego libre**, bajando por su pared: una guía corta encima de la pala recoge la bola que cae por el
    lateral y la deja en la base de la pala;
  - **por rampa**: el final de una cadena puede ser su llegada elevada, igual que hoy lo son los retornos de
    la zona baja.
- Entra en la capa de juego sin reglas nuevas. Los retos ya tratan los flippers de módulo de forma
  genérica: tienen una clave `instancia:id`, sus tiros suman +1 de dificultad, una cadena que acaba en ellos
  suma otro +1 y hace de combo verificado, y no cuentan como atasco si están al alcance de la pala.

## 3. Fuera de alcance

- El flipper superior actual no se toca: sigue con su jaula, sus límites y su frecuencia.
- No hay botones nuevos. Cada lateral se mueve con el mando de su lado: el izquierdo con el botón izquierdo y
  el derecho con el derecho.
- No se cambian la zona baja, el marco ni la física de los flippers.
- No hay puntuación ni retos específicos de los laterales, aparte de lo que ya sale de la capa genérica.
- ~~No hay blancos compartidos.~~ **Cambiado el 2026-12-15 (plan B de §7.5, decidido por el usuario):** el tiro de un
  lateral puede apuntar a un blanco ya colocado. Los flippers de abajo y el superior siguen colocando el suyo.

## 4. Lo que haría fracasar el proyecto aunque funcione

- Flippers que la bola casi nunca visita (de adorno).
- Mesas que tardan más en generarse de lo presupuestado. **El usuario sube el máximo de 3 s a 4 s** (2026-12-15)
  y la mediana sigue ≤ 1 s. El máximo ya rozaba los 3 s (2,97–3,3 s en la 1,50×1,25), y los laterales añaden
  dos tiros con cadena comprobada con física y dos tiros más en la prueba final. El plan incluye una tarea
  para intentar acelerar la prueba (por ejemplo, la de los tiros de los laterales o los lanzamientos) sin
  cambiar lo que comprueba.
- Que las demás piezas salgan menos. La matriz exige al menos el 10 % para calles, alambre que cruza, flipper
  superior, desvío y boca, y algunas ya están en 2 de 20. Si chocan con los laterales, ceden los laterales:
  se bajan `P_LATERALES` o `PESO.lateral` antes de que una pieza que ya existe quede por debajo de su mínimo.
  Los laterales tampoco se quedan el blanco reservado al flipper superior (`reserva`/`reservado` del
  generador). Esta prioridad es una decisión del constructor.
- Bolas que se quedan quietas en la guía o entre la pala y la pared sin que el juego las rescate.
- Que las mesas estrechas pierdan sin querer su tiro más interesante (las órbitas, ver §7.3).

## 5. Restricciones

- Norma v2 (`src/norma.js`): ficha `module.json` y modelo `.sculta` en `modules/flipper_lateral/`. Se
  construye con `python3 tools/build_modules.py --solo flipper_lateral` y se valida con
  `tools/validar_modulos.js`. Hay que tener en cuenta las trampas de Sculta (memoria `sculta-gotchas`).
- Física propia (`src/fisica.js`), sin cambios. El flipper usa `anadirFlipper` tal cual.
- Las pruebas tienen que pasar: la batería `node --test "tests/*.test.js"`, la matriz `tests/matriz.lento.js`
  (180 mesas) y los guiones de navegador `jugar`, `partida` y `modulos`.
- La generación sigue siendo determinista por semilla.
- El proyecto no usa git. El historial de esta etapa va en un `shadow.git` dentro de
  `.superpowers/sdd/<etapa>/`, como en las anteriores.

## 6. Enfoques considerados

1. **Ampliar el flipper superior actual** (quitar `CABE` y subir `TOPES` a 2). Es el más barato, pero las
   cifras de §1 dicen que no da la pareja ni sale en las mesas estrechas: el cuello de botella es cómo le
   llega la bola, no el sitio. Descartado.
2. **Flipper lateral abierto, con tiro probado.** Es el elegido por el usuario. Un módulo nuevo al que la bola
   llega en juego libre y por rampa, y del que sale al menos un tiro probado. Cuesta modelo, ficha, un paso
   nuevo en el generador y pruebas, y añade dos fuentes de tiros al presupuesto de tiempo.
3. **El mismo flipper lateral, sin exigirle tiro.** Más barato y rápido de generar, pero habría mesas con un
   flipper que no sirve para nada y los retos no podrían contar con él. Descartado por lo dicho en §1.

## 7. Diseño

### 7.1 El módulo `flipper_lateral`

- **Pala:** las mismas medidas que la del flipper superior (L 0.058, r0 0.0105, r1 0.006, alto 0.022), más
  pequeña que las de abajo (L 0.075). Se reutiliza su modelado (`flip`, `flipper_set`, `flipper_rub` de
  `flipper_superior.sculta`).
- **Orientación base (pared izquierda):** pivote junto a la pared, pala hacia el centro y hacia abajo, como el
  flipper izquierdo de la zona baja (reposo −28°, arriba 26.4°), con `"mando": "izq"`. En espejo, la norma ya
  cambia el mando a `der`.
- **Guía de entrada:** un raíl corto paralelo a la pared, por encima del pivote y abierto por arriba. Recoge la
  bola que baja pegada a la pared y la suelta en la base de la pala, como un inlane. Su suelo tiene un sensor
  de `paso` (nodo `zona_lat`) que marca la llegada.
- **Llegada elevada:** un puerto de entrada `alambre` con `"final": true` sobre la guía, como
  `retorno_izq_alto` de la zona baja (z 0.046, dir [0, −1, −0.2]). Es el destino de las cadenas que acaban en
  el lateral.
- **Por debajo de la pala queda abierto:** la bola que no se golpea sigue hacia los flippers de abajo.
- **Ficha:** `clase: "recorrido"`, `franjas: ["tiros"]` (§7.5 si hace falta también `alta`), `giro: [0, 0]`,
  `espejable: true` y `eventos: ["golpe", "paso"]`. La huella va de la pared a la punta de la pala en
  reposo, con la guía y el margen de la norma.

### 7.2 Dónde y cuándo los coloca el generador

Hay un paso nuevo en `ronda()` (`src/generador.js`), **después de los tiros de abajo y antes de las cadenas**:

1. Con probabilidad `P_LATERALES` (0.85, a ajustar con la matriz) se intenta poner la pareja. Si no, la
   mesa no lleva laterales, para que haya variedad.
2. Se prueban los dos lados en orden aleatorio. Para cada uno:
   - si ese lado tiene órbita, se salta (§7.3);
   - el módulo va pegado a su pared, con giro 0 y solo la `y` libre, igual que se colocan hoy las órbitas
     (`xCanalDe`). Se prueban varias `y` dentro de la franja de tiros, cada una con `huellaValida` y
     `libreDeTramos`;
   - con el módulo puesto, se le busca su tiro propio con el `tiroDesde(c)` que ya existe (abanico local del
     módulo, blanco por encima del cajón, nunca una órbita). Si no hay tiro, se quita el módulo y se prueba
     otra `y`;
   - `TOPES.flipper_lateral = 2`, uno por lado.
3. Como los tiros de los laterales ya están en `tiros` antes de `PB.genCadenas.construir`, sus cadenas se
   construyen con las de abajo, sin pasar por `fuenteNueva`.
4. `VERSION` del generador pasa a 3. El paso nuevo consume números de la semilla, así que el mismo código da
   otra mesa. Los récords van por `codigo` + `g<versión>` (`reglas.clave`), de modo que los antiguos no se
   mezclan con los nuevos.

### 7.3 Órbitas y laterales comparten pared: mandan las órbitas (decidido por el usuario, 2026-12-15)

Una órbita ocupa su pared entera: tiene el canal por encima de la boca y la bajada (`bajadaOrbita`, una guía
de suelo) desde la boca hasta el inlane. **En un lado con órbita no se pone flipper lateral.** Las órbitas se
deciden antes, con los tiros de abajo, así que las mesas estrechas no pierden órbitas.

Órbitas medidas con el generador v2 (20 semillas por tamaño): hay al menos una en 19/20 mesas de 1,00×1,25,
19/20 de 1,00×1,50, 20/20 de 1,25×1,50 y 12/20 de 1,25×1,25, y en las dos paredes en 8–10/20 de las tres
primeras. En ×1,5 de ancho y en 1,25×1,00 no hay órbitas.

Se descartó para este proyecto que la bajada de la órbita acabe en la guía del lateral, de modo que la órbita
alimente al flipper y convivan en la misma pared. Es mucho trabajo nuevo en `gen_trazados` y `gen_cadenas`.
Queda como siguiente paso si el usuario echa en falta la pareja en las mesas estrechas.

Una pared sin órbita también es por donde bajan los alambres a `retorno_*_alto` y las rampas al inlane. El
lateral se coloca antes de las cadenas, así que esos tramos lo esquivan con las comprobaciones de huella que
ya existen (`tramosSobre`, `obstaculos`).

### 7.4 Llegada por rampa

En `src/gen_cadenas.js`, la llegada elevada de un lateral ya colocado pasa a ser un destino final más de una
salida, junto a los retornos de la zona baja y la caída. Se traza con `rampaAPuerto`, se comprueba con la
física como los demás (`est.cumple`) y tiene peso `PESO.lateral` (3, como `final`, a ajustar). Una cadena
no acaba en el lateral que es fuente de su propio tiro.

### 7.5 Prueba y medidas

- **Tiros de un lateral:** se prueban desde su pala con el `disparo` de `gen_prueba.js`, como los del flipper
  superior.
- **Cadena que acaba en un lateral:** llega si la bola pasa por `zona_lat` y en algún momento queda al alcance
  de la pala (`PB.fisica.alAlcance`). No hace falta que se quede quieta: la pala está abierta y la bola
  sigue hacia abajo.
- **Juego libre:** en los 20 lanzamientos de la prueba se cuenta cuántos pasan al alcance de cada lateral. No
  es un filtro de cada mesa (los lanzamientos son sin flippers y cortos), sino una medida de la matriz. Si en
  algún tamaño la mediana baja del 10 % de los lanzamientos, se revisan la guía o la altura antes de cerrar.
- **Matriz (`tests/matriz.lento.js`):** `flipper_lateral` entra en `NUEVOS`, con columnas para «paredes libres
  con lateral», «los dos» y «al menos uno», y los objetivos de §2. El máximo de tiempo pasa a 4 s, la mediana
  sigue ≤ 1 s y se mantiene que el 90 % de las mesas conserven todos sus tiros.
- **Plan B si faltan blancos:** si la pareja falla sobre todo porque no hay sitio para dos blancos más (mesas
  ×1), se añade como segundo paso que el tiro de un lateral pueda apuntar a un blanco ya colocado. Las reglas
  identifican hoy el tiro por la instancia del blanco, así que eso pide revisar `reglas.js`. No entra si no
  hace falta. **Entra** (decisión del usuario, 2026-12-15): con un blanco nuevo por lateral, la pareja salió en 6
  de 180 mesas. Detalle en las tareas 6b–6d del plan: dos tiros a la misma instancia son un solo blanco para puntos,
  retos y lámparas.

### 7.6 Juego, vista y catálogo

- `ensamblar`, `juego.js` (mandos, atasco junto a la pala), `montaje.js` (nodos `anim_flipper_*`) y `retos.js`
  ya tratan los flippers de módulo de forma genérica. Hay que comprobarlo con pruebas, no suponerlo.
- `luces.js`: si no da luz a un módulo que no conoce, se le pone una lámpara en la guía que se enciende con el
  `paso`.
- `modulos.html` lo muestra en el catálogo como cualquier módulo nuevo.
- Al cerrar, se republican los dos artefactos privados: el juego (`index.html` = jugar.html + src + build/modules-lib.js) y el catálogo.

## 8. Lo que queda para el constructor

- La geometría fina de la guía (largo, separación de la pared, postes) y del cajón de la huella, medida con
  bolas que bajan por la pared.
- El rango de `y` en la franja de tiros y cuántas `y` probar sin pasarse del presupuesto de tiempo.
- `P_LATERALES` y `PESO.lateral`, ajustados con la matriz hasta cumplir los objetivos de §2.
- Si hace falta la franja `alta` en las mesas cortas (fy = 1).
- Cualquier número nuevo va en el código con un comentario que diga cómo se midió, como en el resto del
  generador.
