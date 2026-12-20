#!/usr/bin/env python3
"""Compila modules/<id>/<id>.sculta y la compara con una malla de referencia (por defecto la de
archivo/modulos-build_extra/<id>.glb, si no modules/<id>/<id>.glb).

Comprueba, sin tocar build/modules-lib.*:
  - que Sculta compila en --strict y cada parte es estanca (WT=ok NM=0);
  - que están los mismos nodos (faltan / sobran);
  - la caja de cada nodo (diferencia máxima en mm);
  - los nodos col_*: distancia máxima entre superficies (en mm, en los dos sentidos) y área;
  - los pivotes (traslación de los nodos anim_*);
  - la norma (src/norma.js, validarFicha) con la ficha de modules/<id>/module.json.

Sale con 0 si todo cabe en las tolerancias (col_* ≤ 0.5 mm, pivotes ≤ 0.3 mm, cajas ≤ 3 mm, norma sin errores,
sin nodos que falten ni sobren).

Uso: python3 tools/comparar_malla.py <id> [--ref ruta.glb] [--png]
"""
import json
import math
import os
import re
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_modules import RAIZ, SCULTA, MODULOS, leer_glb, analizar, abiertas  # noqa: E402

TOL_COL, TOL_PIVOTE, TOL_CAJA = 0.5, 0.3, 3.0  # mm


def tris_de(v):
    return [(tuple(v[i:i + 3]), tuple(v[i + 3:i + 6]), tuple(v[i + 6:i + 9])) for i in range(0, len(v), 9)]


def resta(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def punto(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def mas(a, b, s):
    return (a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s)


def cercano(p, a, b, c):
    """Punto de un triángulo más cercano a p (Ericson, Real-Time Collision Detection 5.1.5)."""
    ab, ac, ap = resta(b, a), resta(c, a), resta(p, a)
    d1, d2 = punto(ab, ap), punto(ac, ap)
    if d1 <= 0 and d2 <= 0:
        return a
    bp = resta(p, b)
    d3, d4 = punto(ab, bp), punto(ac, bp)
    if d3 >= 0 and d4 <= d3:
        return b
    vc = d1 * d4 - d3 * d2
    if vc <= 0 and d1 >= 0 and d3 <= 0:
        return mas(a, ab, d1 / (d1 - d3))
    cp = resta(p, c)
    d5, d6 = punto(ab, cp), punto(ac, cp)
    if d6 >= 0 and d5 <= d6:
        return c
    vb = d5 * d2 - d1 * d6
    if vb <= 0 and d2 >= 0 and d6 <= 0:
        return mas(a, ac, d2 / (d2 - d6))
    va = d3 * d6 - d5 * d4
    if va <= 0 and (d4 - d3) >= 0 and (d5 - d6) >= 0:
        w = (d4 - d3) / ((d4 - d3) + (d5 - d6))
        return mas(b, resta(c, b), w)
    den = 1 / (va + vb + vc)
    v, w = vb * den, vc * den
    return mas(mas(a, ab, v), ac, w)


def muestras(tris):
    out = []
    for a, b, c in tris:
        out += [a, b, c, tuple((a[k] + b[k] + c[k]) / 3 for k in range(3))]
        out += [tuple((a[k] + b[k]) / 2 for k in range(3)), tuple((b[k] + c[k]) / 2 for k in range(3)), tuple((c[k] + a[k]) / 2 for k in range(3))]
    return out


def distancia(de, a):
    peor = 0.0
    for p in muestras(de):
        mejor = min(math.dist(p, cercano(p, *t)) for t in a)
        peor = max(peor, mejor)
    return peor


def area(tris):
    s = 0.0
    for a, b, c in tris:
        u, v = resta(b, a), resta(c, a)
        x = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
        s += math.sqrt(punto(x, x)) / 2
    return s


def pivotes(js):
    out = {}
    for n in js.get('nodes', []):
        if 'mesh' in n and n['name'].startswith('anim_'):
            t = n.get('translation', [0, 0, 0])
            out[n['name']] = (t[0], -t[2], t[1])
    return out


def ntris(js, nombre):
    t = 0
    for n in js.get('nodes', []):
        if n.get('name') == nombre and 'mesh' in n:
            for pr in js['meshes'][n['mesh']]['primitives']:
                t += js['accessors'][pr['indices'] if 'indices' in pr else pr['attributes']['POSITION']]['count'] // 3
    return t


def materiales(js):
    out = {}
    for n in js.get('nodes', []):
        if 'mesh' not in n:
            continue
        pr = js['meshes'][n['mesh']]['primitives'][0]
        m = js.get('materials', [])[pr['material']] if 'material' in pr else {}
        col = m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1, 1])
        out[n['name']] = (m.get('name', '?'), [round(c, 2) for c in col], bool(m.get('emissiveFactor')))
    return out


def main():
    if len(sys.argv) < 2:
        print(__doc__, file=sys.stderr)
        sys.exit(2)
    mid = sys.argv[1]
    carpeta = os.path.join(MODULOS, mid)
    fuente = os.path.join(carpeta, mid + '.sculta')
    ref = os.path.join(RAIZ, 'archivo', 'modulos-build_extra', mid + '.glb')
    if '--ref' in sys.argv:
        ref = sys.argv[sys.argv.index('--ref') + 1]
    elif not os.path.exists(ref):
        ref = os.path.join(carpeta, mid + '.glb')
    tmp = tempfile.mkdtemp(prefix='comparar-' + mid + '-')
    glb = os.path.join(tmp, mid + '.glb')
    salidas = ['--out', glb]
    if '--png' in sys.argv:
        salidas += ['--render', os.path.join(tmp, mid + '.png')]  # un segundo --out sustituye al primero
    r = subprocess.run([SCULTA, 'eval', '--strict', '--critique', '--scene'] + salidas + [fuente], capture_output=True, text=True)
    open(os.path.join(tmp, mid + '.log'), 'w').write(r.stdout + r.stderr)
    partes = [l for l in r.stdout.splitlines() if re.match(r'^- [A-Za-z_]\w*: V=', l)]
    malas = [l.split(':')[0][2:] for l in partes if 'WT=ok NM=0' not in l]
    if r.returncode != 0 or not partes:
        print('Sculta falló:\n' + (r.stdout + r.stderr)[-2500:])
        sys.exit(1)
    fallos = []
    if malas:
        fallos.append('partes no estancas: ' + ', '.join(malas))
    js_n, bin_n = leer_glb(glb)
    js_r, bin_r = leer_glb(ref)
    cajas_n, col_n = analizar(js_n, bin_n)
    cajas_r, col_r = analizar(js_r, bin_r)
    faltan = sorted(set(cajas_r) - set(cajas_n))
    sobran = sorted(set(cajas_n) - set(cajas_r))
    if faltan:
        fallos.append('faltan nodos: ' + ', '.join(faltan))
    if sobran:
        fallos.append('sobran nodos: ' + ', '.join(sobran))
    mat_n, mat_r = materiales(js_n), materiales(js_r)
    print('%-22s %9s %9s  %s' % ('nodo', 'caja(mm)', 'tris n/r', 'material nuevo / referencia'))
    for n in sorted(set(cajas_r) & set(cajas_n)):
        d = max(abs(cajas_n[n][i][k] - cajas_r[n][i][k]) for i in range(2) for k in range(3)) * 1000
        marca = '' if d <= TOL_CAJA else '  <-- caja'
        if d > TOL_CAJA:
            fallos.append('caja de %s: %.1f mm' % (n, d))
        print('%-22s %9.2f %9s  %s / %s%s' % (n, d, '%d/%d' % (ntris(js_n, n), ntris(js_r, n)), mat_n.get(n), mat_r.get(n), marca))
    for n in sorted(set(col_r) | set(col_n)):
        if n not in col_n or n not in col_r:
            continue
        tn, tr = tris_de(col_n[n]), tris_de(col_r[n])
        d1, d2 = distancia(tn, tr) * 1000, distancia(tr, tn) * 1000
        an, ar = area(tn), area(tr)
        print('%s: distancia nuevo→ref %.3f mm, ref→nuevo %.3f mm; área %.6f / %.6f m² (%d / %d tris)' % (n, d1, d2, an, ar, len(tn), len(tr)))
        if max(d1, d2) > TOL_COL:
            fallos.append('%s se aparta %.2f mm de la referencia' % (n, max(d1, d2)))
    pv_n, pv_r = pivotes(js_n), pivotes(js_r)
    for n, p in pv_r.items():
        q = pv_n.get(n)
        d = math.dist(p, q) * 1000 if q else float('inf')
        print('pivote %s: ref %s nuevo %s (%.2f mm)' % (n, [round(c, 4) for c in p], [round(c, 4) for c in q] if q else None, d))
        if d > TOL_PIVOTE:
            fallos.append('pivote de %s: %.2f mm' % (n, d))
    ficha = json.load(open(os.path.join(carpeta, 'module.json'), encoding='utf-8'))
    info = {'cajas': cajas_n, 'colTris': col_n, 'estanco': not malas, 'tieneTexto': 'text3d(' in open(fuente).read()}
    v = subprocess.run(['node', '-e', '''
      const path = require('path'); const R = process.argv[1];
      require(path.join(R, 'src/geom.js')); const norma = require(path.join(R, 'src/norma.js'));
      const d = JSON.parse(require('fs').readFileSync(0, 'utf8'));
      console.log(JSON.stringify(norma.validarFicha(d.ficha, d.info)));''', RAIZ],
        input=json.dumps({'ficha': ficha, 'info': info}), capture_output=True, text=True)
    if v.returncode != 0:
        fallos.append('norma: no se pudo validar: ' + v.stderr[-500:])
    else:
        for e in json.loads(v.stdout):
            fallos.append('norma: ' + e)
    print('GLB nuevo: %s (%d partes, %d bytes; referencia %d bytes)' % (glb, len(partes), os.path.getsize(glb), os.path.getsize(ref)))
    if '--png' in sys.argv:
        print('PNG: ' + os.path.join(tmp, mid + '.png'))
    if fallos:
        print('FALLA:\n  - ' + '\n  - '.join(fallos))
        sys.exit(1)
    print('OK')


if __name__ == '__main__':
    main()
