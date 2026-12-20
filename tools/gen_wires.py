#!/usr/bin/env python3
"""Genera las rampas de alambre de INFERNUM y las escribe en pinball.sculta.

Sculta limita a 2048 las llamadas a macros por evaluación, y un raíl Bézier
desplazado definido con `def` lo supera enseguida. Este script calcula la curva
(Catmull-Rom uniforme por los puntos de control), desplaza cuatro raíles a lo
largo de la normal horizontal y coloca aros en U; el resultado se pega como
literales entre los marcadores `# >>> wires` y `# <<< wires`.

Uso: python3 tools/gen_wires.py   (lo llama build.sh antes de evaluar)
"""
import math
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "pinball.sculta"

# Puntos de control (x, y, z) de la rampa izquierda; la derecha es su espejo en x.
# index.html repite estos puntos (WIRE_L) para que la bola siga la misma curva.
LEFT = [(-0.150, 0.405, 0.100), (-0.212, 0.330, 0.096), (-0.222, 0.190, 0.085),
        (-0.222, 0.000, 0.066), (-0.212, -0.120, 0.042), (-0.186, -0.215, 0.008)]
RAILS = [(0.009, 0.0), (-0.009, 0.0), (0.0155, 0.012), (-0.0155, 0.012)]
SAMPLES = 60          # puntos por raíl
HOOPS = 9             # aros por rampa
R_RAIL = 0.0016


def catmull(pts, t):
    """Catmull-Rom uniforme (tensión 0.5) con extremos reflejados, como THREE.CatmullRomCurve3."""
    n = len(pts) - 1
    p = t * n
    i = min(int(p), n - 1)
    u = p - i
    ext = [tuple(2 * a - b for a, b in zip(pts[0], pts[1]))] + list(pts) + \
          [tuple(2 * a - b for a, b in zip(pts[-1], pts[-2]))]
    p0, p1, p2, p3 = ext[i], ext[i + 1], ext[i + 2], ext[i + 3]
    pos, tan = [], []
    for a, b, c, d in zip(p0, p1, p2, p3):
        pos.append(0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u
                          + (-a + 3 * b - 3 * c + d) * u ** 3))
        tan.append(0.5 * ((-a + c) + 2 * (2 * a - 5 * b + 4 * c - d) * u
                          + 3 * (-a + 3 * b - 3 * c + d) * u * u))
    return pos, tan


def f(v):
    return f"{v:.4f}".rstrip("0").rstrip(".") if abs(v) > 1e-9 else "0"


def side(pts):
    rails = []
    for s, dz in RAILS:
        coords = []
        for k in range(SAMPLES + 1):
            (x, y, z), (tx, ty, _) = catmull(pts, k / SAMPLES)
            l = math.hypot(tx, ty)
            nx, ny = -ty / l, tx / l
            coords.append(f"({f(x + s * nx)}, {f(y + s * ny)}, {f(z + dz)})")
        rails.append(f"tube([{', '.join(coords)}], r={R_RAIL}, segs=8)")
    hoops = []
    for k in range(HOOPS):
        (x, y, z), (tx, ty, _) = catmull(pts, (k + 0.5) / HOOPS)
        ang = math.degrees(math.atan2(ty, tx)) - 90
        hoops.append(f"arc_tube(center=(0, 0, 0), rx=0.0165, rz=0.016, start=-180, end=0, r=0.0012)"
                     f" | rot(0, 0, {ang:.1f}) | move({f(x)}, {f(y)}, {f(z + 0.016)})")
    return "[" + ", ".join(rails + hoops) + "]"


def main():
    right = [(-x, y, z) for x, y, z in LEFT]
    chrome = '  | mat("chrome", color=(0.86, 0.87, 0.90), metallic=1.0, roughness=0.15)'
    block = "\n".join([
        "# >>> wires (generado por tools/gen_wires.py: no editar a mano)",
        f"wire_left = {side(LEFT)}", chrome,
        f"wire_right = {side(right)}", chrome,
        "# <<< wires",
    ])
    text = SRC.read_text()
    new, n = re.subn(r"# >>> wires.*?# <<< wires", lambda _: block, text, flags=re.S)
    if n != 1:
        raise SystemExit("No encuentro los marcadores '# >>> wires' / '# <<< wires' en pinball.sculta")
    SRC.write_text(new)
    print(f"wires: {len(RAILS)} raíles x {SAMPLES + 1} puntos + {HOOPS} aros por lado")


if __name__ == "__main__":
    main()
