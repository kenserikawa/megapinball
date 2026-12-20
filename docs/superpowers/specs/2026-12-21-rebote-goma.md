# Rebote de la goma y patada de bumpers y slings (2026-12-21)

El usuario: «la bola rebota muy fuerte en ciertas partes, como los triángulos de abajo».

## Lo que pasaba

La física no creaba energía por error: medidos todos los pasos de 500 bolas en 20 mesas generadas, la bola solo
ganaba velocidad en las piezas que patean y al salir de un scoop. Lo fuerte venía del modelo:

- la goma devolvía siempre el 80 % de la velocidad normal, llegara a 0,3 o a 4 m/s;
- bumper y sling sumaban su impulso (0,8–1,25 m/s) a ese rebote, y pateaban con cualquier contacto, también con
  la bola que la gravedad solo apoyaba contra la goma.

Antes, en los slings de la zona baja, la mediana de la bola que salía era 1,36 veces la que llegaba, y en uno de
cada diez golpes, 1,9 veces. Una bola que llegaba a 2,6 m/s salía a 2,6 m/s.

## Lo que cambia (`src/fisica.js`)

- **Goma con caída**: e = 0,8 / (1 + v / 6), con v la velocidad normal del choque: 0,74 a 0,5 m/s, 0,69 a 1 m/s,
  0,53 a 3 m/s (`MATERIALES.goma.caida`).
- **Patada**: bumper y sling solo patean si la bola choca (velocidad normal ≥ `V_REPOSO`, 0,05 m/s). La patada lleva
  la velocidad horizontal de salida, en la normal, hasta el `impulso` de la ficha; no se suma al rebote, y a la bola
  que ya sale más rápida no le añade nada. El `impulso` de las fichas no cambia de valor; cambia su sentido: antes
  se sumaba, ahora es la velocidad de salida mínima.
- **Pala del flipper**: material propio `pala` (e = 0,8, sin caída). Los tiros de flipper no cambian (3–4 m/s en
  el golpe pleno), y son los que mide la prueba del generador.

## Medidas (mismas 12 mesas y 300 bolas)

| Golpe en el sling de la zona baja | Antes | Ahora |
|---|---|---|
| llega a 0,6 m/s (normal < 0,25) | sale a 1,02 | sale a 0,91 |
| llega a 0,8 m/s (normal 0,5–1) | 1,37 | 0,81 |
| llega a 1,9 m/s (normal 1,5–2) | 2,07 | 1,10 |
| llega a 2,6 m/s (normal 2–3) | 2,61 | 1,46 |

Bumpers: la bola que llega a 4,2 m/s sale a 2,0 (antes, igual de rápida).

Candidatas válidas del generador (7 tamaños × 36 semillas): 125 antes, 123 ahora; unos tamaños suben y otros
bajan: es ruido. Solo el cambio de la patada da exactamente las mismas candidatas; las diferencias vienen de la
goma pasiva (postes, esquinas del marco, entradas de órbita).

## Pruebas que cambian

- `fisica_activos`: bumper y sling, lenta y rápida; una bola apoyada no dispara el sling.
- `fisica`: cilindro de goma con la caída; la goma devuelve menos cuanto más fuerte llega.
- `modulos` «el bumper golpea»: la bola lenta sale a ≥ 1,0 m/s (antes ≥ 1,3).
- Semillas y referencias que dependían de la física anterior: `gen_adornos` (filtro: semilla 126 → 100),
  `generador` (llegada al lateral: busca también en las semillas 11..30; laterales true/false: 60 semillas),
  `fixtures/prueba_v3.json` (3 de 12 resultados recalculados; las mesas guardadas no cambian; copia de la anterior
  en `.superpowers/sdd/2026-12-21-fisica/antes/`).
