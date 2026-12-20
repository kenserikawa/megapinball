# Piezas nuevas en las mesas generadas (2026-12-17)

Hecho en la copia `pinball-3d-model-piezas`, sin fusionar. Base para fusionar: `.superpowers/sdd/2026-12-17-piezas/base/`.

## Qué se pidió
Saber si los 13 módulos publicados en el catálogo el 2026-12-16 encajan en el juego, y añadir más. El generador no usaba
ninguno: `TOPES` es una lista blanca.

## Qué se hizo
- **Importados** los 13, con su malla ya compilada (`modules/<id>/<id>.glb`): su fuente .sculta no está en este equipo.
  `tools/build_modules.py` acepta módulos sin .sculta y comprueba que la malla sea estanca.
- **Tres piezas nuevas**, con fuente: `cripta` (captura; misma boca y huella que `scoop_calavera`), `bumper_caldero` (misma
  huella que `bumper`, impulso 1.25, 250 puntos) y `diana_suelta` (ataúd, 500 puntos).
- **Corregido** `craneo_cuernos`: la bola atravesaba los huesos de la base.
- **`src/gen_adornos.js`**, último paso del generador (VERSION 4), con azar propio: no cambia tiros, rampas ni cadenas.
  Si la mesa no pasa la prueba, `generar()` intenta tres combinaciones con menos piezas y, al final, ninguna.
- `bloqueo_elevado` entra como receptor de rampa con fx ≥ 1.45 y fy ≥ 1.2.
  Con el peso normal le quitaba el sitio a `desvio_rampa` (en 1.5×1.5, de 21 a 8 mesas de cada 100); con `PESO_MODULO`
  0.25 en `gen_cadenas.js`, el desvío sale en 27 de 200, igual que en el proyecto sin cambios, y el bloqueo en 17 de 200.
- En cuanto falla un tiro, o al segundo fallo, `generar()` mira la mesa sin adornos: si tampoco pasa, cambia de candidata.
- Cada reintento simula antes, sueltos, los lanzamientos que ya fallaron (`genPrueba.pasos(mesa, biblioteca, i)`); la mesa
  que sale siempre pasa la prueba entera. En 1.5×1.25, la semilla 65 baja de 5.2 a 2.2 s.
- Puntos, nombres y avisos de las piezas nuevas en `reglas.js`, `retos.js` y `jugar.html`.

## Qué se dejó fuera
- `compuerta`: retiene la bola (73 de 312 caídas); solo sirve en un carril, y su hoja no está animada.
- `rampa_recta`, `rampa_curva`, `puente_alambre`: el generador ya traza sus rampas. Siguen en el catálogo.

## Medido
- 180 mesas con `generar()` (20 por tamaño): 175 llevan piezas nuevas, de 6 a 16 de media según el tamaño.
- 690 bolas simuladas con piezas y 690 sin ellas: 39.5 s y 41.0 s por bola; 0 y 3 atascos.
- Al subir VERSION, el récord guardado de cada mesa empieza de cero.
