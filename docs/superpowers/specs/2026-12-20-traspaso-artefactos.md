# Traspaso de los artefactos al proyecto y piezas en Sculta (2026-12-20)

## Qué se pidió
Traer al proyecto todo lo que se avanzó directamente en los artefactos «Infernum — mesas generadas» (a49189c0…) y
«Catálogo de módulos» (11a0972c…), publicados el 2026-12-19 desde otro entorno, y pasar a fuente Sculta las piezas
que solo existían como malla compilada.

## Qué traían los artefactos
Comparado con el proyecto local (que estaba como el 2026-12-18), por huella de cada fichero:

- `index.html` del juego = `jugar.html` + **modo móvil** (interruptor «Móvil»: en juego solo la mesa, una línea de
  marcador y dos zonas táctiles para los flippers, con Lanzar en medio).
- `src/generador.js` **v7** (el proyecto tenía la v4). Su cabecera explica v5–v7:
  - v5: un tiro más de base (`TIROS_BASE` 3), la rampa pesa 4 al elegir blanco y puede haber 3, y el bloqueo elevado
    cabe desde 1.20×1.15.
  - v6: `rampa_recta`, `rampa_curva`, `rampa_s` y `puente_alambre` pasan a ser intermedios de cadena.
  - v7: se añaden `alambre_curva`, `alambre_bajada` y `rampa_horquilla`, y se reparten los sólidos que no puntúan.
- `src/gen_cadenas.js`: velocidades mínimas propias de los caminos (`V_CAMINO`, 1.8–2.0 m/s) y sus pesos
  (`PESO_MODULO` 0.25; el del bloqueo sube a 0.6).
- `src/gen_adornos.js`: decorado y postes separados al menos 14 cm, o lo pagan en el coste.
- `src/reglas.js` **v2**: puntúan los caminos (250), el desvío (250), la compuerta (100), los cerrojos (bloqueo y
  boca, 2500) y el final de cada rampa o alambre generado (200). Los récords de la v1 van en otra clave.
- `build/modules-lib.js` con 34 módulos:
  - cuatro nuevos: `rampa_s`, `alambre_curva`, `alambre_bajada` y `rampa_horquilla`;
  - tres cambiados: `puente_alambre` (ficha y malla), `rampa_curva` y `rampa_recta` (ficha).
- El catálogo solo cambiaba en la biblioteca (su `index.html` es el `modulos.html` local).
- Los artefactos «… — piezas nuevas» (3e5ff4da…, fdaeba93…) son idénticos a lo que ya había en local.

Lo anterior al traspaso está en `.superpowers/sdd/2026-12-20-traspaso/antes/`, y lo descargado de los artefactos, en
`.superpowers/sdd/2026-12-20-traspaso/artefacto/`.

## Qué se hizo
- `tools/traer_modulos.py <modules-lib.js> [--escribir]`: crea o actualiza `modules/<id>/module.json` (y la malla, si el
  módulo no tiene fuente) a partir de una biblioteca publicada. Al recompilar, las fichas y las mallas salen idénticas a
  las publicadas. Solo cambia la triangulación de `col_suelo` en los cuatro caminos curvos: misma superficie (a menos
  de 0.006 mm) y misma área.
- **Las 17 piezas que no salían de Sculta**, todas hechas con un `build_extra.py` que no está en este equipo, tienen
  ahora su `modules/<id>/<id>.sculta`. Sus mallas antiguas quedan como referencia en `archivo/modulos-build_extra/`.
- `tools/comparar_malla.py <id> [--png]`: compila un `.sculta` y lo compara con su malla de referencia.
  - Mide: nodos, caja de cada nodo (≤ 3 mm), superficie de los `col_*` en los dos sentidos (≤ 0.5 mm), pivotes de los
    `anim_*` (≤ 0.3 mm), que cada parte sea estanca y la norma.
  - No toca `build/`.
- Pruebas puestas al día con la v7 y las reglas v2 (detalle abajo).

## Pruebas: qué cambió y por qué
Lo traído de los artefactos venía sin pruebas: 14 de las pruebas locales fallaban, además de `gen_division`, que ya
fallaba antes. Se pusieron al día así; lo anterior está en `.superpowers/sdd/2026-12-20-traspaso/antes/tests/`.

- **Versiones:** `VERSION es 7`; las cadenas llevan `generador.VERSION`; `reglas.VERSION` 2 y su clave `:r2`.
- **Número de tiros:** 3, 4 y 5 en ×1, ×1,25 y ×1,5 (`TIROS_BASE` 3).
- **Perfil de las rampas:** los caminos del catálogo salen bajando (−0.25) y el tramo sigue llano. Ese empalme es
  cóncavo y aprieta la bola contra el suelo, así que la prueba lo admite; la cota de las crestas convexas no cambia.
- **Pesos de los intermedios:** los caminos pesan 6 × 0.25 = 1.5 en todos los tamaños, y el desvío 6 donde cabe.
- **Luces con laterales:** `luces.js` pone una flecha por blanco, la del tiro de menor k. El tiro de un lateral que
  apunta a un blanco ya colocado (plan B de los flippers laterales) comparte esa flecha. La prueba antes daba con una
  mesa sin blancos compartidos; con la v7 ya no.
- **Desvío:** con la v7 casi no sale (ninguno en las 60 candidatas de siempre; en 1.50×1.50, 3 de 120 semillas). Las
  cinco pruebas que necesitan uno lo buscan también en más semillas de 1.50×1.50, generadas solo si hacen falta.
- **Candidatas que fallan:** en las mesas anchas fallan muchas más, porque llevan un tiro más. `generar()` prueba
  variantes y, si hace falta, quita un tiro. Se bajaron los mínimos de muestra:
  - número de tiros: de 10 a 6 válidas de 20;
  - adornos: de 30 a 25 de 40;
  - laterales `true`/`false`: 40 semillas y un mínimo de 4.

Candidatas válidas de 20 (semillas 1..20), v4 → v7:

| Tamaño | v4 | v7 |
|---|---|---|
| 1×1 | 20 | 19 |
| 1.25×1 | 19 | 3 |
| 1.25×1.25 | 20 | 16 |
| 1.5×1.25 | 17 | 2 |
| 1.5×1.5 | 19 | 8 |
| 1×1.5 | 20 | 20 |
| 1.5×1 | 13 | 0 |

## Las 17 piezas en Sculta
Cada una pasa `tools/comparar_malla.py`, y en todas los materiales coinciden con la referencia en nombre y color:

- **Colisión:** `col_suelo` a ≤ 0.004 mm de la referencia, con la misma área. La física no cambia.
- **Pivotes:** los de la compuerta, a 0.00 mm.
- **Cajas:** a ≤ 2.6 mm.
- **Tamaño:** la biblioteca pasa de 3.31 a 3.58 MB.

Vista: [2026-12-20-piezas-sculta.png](2026-12-20-piezas-sculta.png).

Concesiones y avisos de los que las hicieron:
- **Luces de `pentagrama_suelo`:** pasan de r 44.8 a 42.6 mm; en la referencia se salían 2 mm de la huella, que tiene
  margen 0.
- **Ancho de la compuerta:** ±20.2 mm en vez de ±21. En la referencia, en reposo, atravesaba los postes 0.4 mm.
- **Goma del sling:** baja hasta z 0.0115 para cubrir la altura a la que la toca la bola.
- **Atraviesa la bola (como ya pasaba en la referencia):** el sello de `puente_alambre` y las flechas de `alambre_bajada`
  quedan donde pasa la bola. Solo se ve, no tienen colisionador. Moverlos lo decide el usuario.

## Medido
- **Pruebas rápidas** (`node --test "tests/*.test.js"`): solo falla `gen_division`, que ya fallaba antes.
- **Navegador:** `comprobar.mjs` pasa `jugar`, `partida` y `modulos` (34 módulos, sin errores de norma).
  - `modulos`: esperaba 30 módulos y ahora espera 34.
  - `partida`: lee el id del segundo reto del plan, en vez de dar por hecho `combo-0-1`.
  - `partida`: el paso sintético ya no adelanta el reloj 100 000 s, que agotaba el plazo del reto. Con la v4 no se
    llegaba a usar ese camino.
- **Matriz** (`tests/matriz.lento.js`, 32 min; necesitó 1080 mesas para decidir): **falla**.
  - Lo que se cumple:
    - Las 1080 mesas pasan la prueba y ninguna es mínima.
    - La mediana es 0.96 s (≤ 1 s).
    - El desvío sale en 15 de 100 mesas de 1.50×1.50.
  - Lo que no:
    - **Tiros completos:** 156 de 180 (87 %, mínimo 90 %). En 1.50×1.00, 19 de 20 mesas quitan un tiro; en
      1.50×1.25, 23 de 200.
    - **Tiempo máximo:** 8.42 s en 1.50×1.50 y 6.43 s en 1.50×1.25. El tope es 4 s (decisión del usuario,
      2026-12-15); antes de la v5, el máximo era unos 2.9 s.
    - **Flippers laterales,** por debajo de su objetivo en cuatro tamaños. Por ejemplo, en 1.50×1.25 tienen lateral el
      37 % de las paredes (mínimo 60 %) y la pareja sale en el 12 % de las mesas (mínimo 20 %).
    - **Ojo del foso:** por debajo del 10 % en 1.00×1.00 (12 de 200) y en 1.25×1.00 (7 de 200).
  - Es el precio de la v5–v7 (más tiros y más rampas). Si se acepta así y se bajan los objetivos, o si se reajusta el
    generador, lo decide el usuario; mientras, la matriz queda en rojo.
