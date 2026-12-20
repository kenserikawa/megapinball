#!/usr/bin/env python3
"""Compila la biblioteca de módulos.

Para cada carpeta modules/<id>/ (con <id>.sculta y module.json):
  1. evalúa el .sculta con Sculta (--strict) -> build/modules/<id>.glb y <id>.log;
  2. lee el GLB: caja de cada nodo y triángulos de los nodos col_*, en espacio de mesa (Z arriba);
  3. escribe build/modules-lib.json y build/modules-lib.js (window.PINBALL_MODULES = ...);
  4. ejecuta node tools/validar_modulos.js (la norma) y propaga su código de salida.

Un módulo sin .sculta puede traer su malla ya compilada (modules/<id>/<id>.glb): se usa tal cual, y que sea estanca
se comprueba aquí (cada arista, en dos triángulos).

Con --sin-sculta no se llama a Sculta: se empaquetan los build/modules/<id>.glb ya compilados (están en el repositorio)
y la estanqueidad se lee de su <id>.log. Así lo hace el despliegue de GitHub Pages, y así se rehace la biblioteca tras
clonar sin compilar Sculta: modules-lib.js y modules-lib.json no van en el repositorio.

Uso: python3 tools/build_modules.py [--solo <id>] [--sin-sculta]
"""
import base64
import json
import os
import re
import struct
import subprocess
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCULTA = os.path.join(RAIZ, 'vendor/sculta/target/release/sculta')
MODULOS = os.path.join(RAIZ, 'modules')
SALIDA = os.path.join(RAIZ, 'build')
SIN_SCULTA = '--sin-sculta' in sys.argv

FLOAT, U16, U32, U8 = 5126, 5123, 5125, 5121
FMT = {FLOAT: 'f', U16: 'H', U32: 'I', U8: 'B'}
TAM = {FLOAT: 4, U16: 2, U32: 4, U8: 1}
COMP = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def a_mesa(p):
    """glTF (Y arriba) -> mesa (Z arriba): (x, y, z) -> (x, -z, y)."""
    return (p[0], -p[2], p[1])


def leer_glb(ruta):
    datos = open(ruta, 'rb').read()
    magia, _version, _total = struct.unpack_from('<III', datos, 0)
    if magia != 0x46546C67:
        raise ValueError('no es un GLB: ' + ruta)
    off, js, binario = 12, None, b''
    while off < len(datos):
        largo, tipo = struct.unpack_from('<II', datos, off)
        trozo = datos[off + 8: off + 8 + largo]
        if tipo == 0x4E4F534A:
            js = json.loads(trozo)
        elif tipo == 0x004E4942:
            binario = trozo
        off += 8 + largo
    return js, binario


def accesor(js, binario, i):
    a = js['accessors'][i]
    vista = js['bufferViews'][a['bufferView']]
    n, comp = a['count'], COMP[a['type']]
    ct = a['componentType']
    base = vista.get('byteOffset', 0) + a.get('byteOffset', 0)
    paso = vista.get('byteStride') or TAM[ct] * comp
    out = []
    for k in range(n):
        vals = struct.unpack_from('<' + FMT[ct] * comp, binario, base + k * paso)
        out.append(vals if comp > 1 else vals[0])
    return out


def analizar(js, binario):
    cajas, col_tris = {}, {}
    for nodo in js.get('nodes', []):
        if 'mesh' not in nodo:
            continue
        if 'rotation' in nodo or 'scale' in nodo or 'matrix' in nodo:
            raise ValueError('nodo %s con rotación/escala: no soportado en módulos' % nodo.get('name'))
        t = nodo.get('translation', [0, 0, 0])
        nombre = nodo['name']
        lo, hi = [float('inf')] * 3, [float('-inf')] * 3
        tris = []
        for prim in js['meshes'][nodo['mesh']]['primitives']:
            pos = [a_mesa((p[0] + t[0], p[1] + t[1], p[2] + t[2])) for p in accesor(js, binario, prim['attributes']['POSITION'])]
            for p in pos:
                for k in range(3):
                    lo[k] = min(lo[k], p[k])
                    hi[k] = max(hi[k], p[k])
            if nombre.startswith('col_'):
                idx = accesor(js, binario, prim['indices']) if 'indices' in prim else list(range(len(pos)))
                for k in range(0, len(idx) - 2, 3):
                    for v in idx[k:k + 3]:
                        tris.extend(round(c, 5) for c in pos[v])
        cajas[nombre] = [[round(c, 5) for c in lo], [round(c, 5) for c in hi]]
        if nombre.startswith('col_'):
            col_tris[nombre] = tris
    return cajas, col_tris


def abiertas(js, binario):
    """Nodos con alguna arista que no comparten un número par de triángulos (los vértices se sueldan por posición)."""
    malas = []
    for nodo in js.get('nodes', []):
        if 'mesh' not in nodo:
            continue
        aristas = {}
        for prim in js['meshes'][nodo['mesh']]['primitives']:
            pos = [tuple(round(c, 6) for c in p) for p in accesor(js, binario, prim['attributes']['POSITION'])]
            idx = accesor(js, binario, prim['indices']) if 'indices' in prim else list(range(len(pos)))
            for k in range(0, len(idx) - 2, 3):
                t = [pos[v] for v in idx[k:k + 3]]
                if len(set(t)) < 3:
                    continue
                for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
                    clave = (a, b) if a < b else (b, a)
                    aristas[clave] = aristas.get(clave, 0) + 1
        if any(n % 2 for n in aristas.values()):
            malas.append(nodo['name'])
    return malas


def precompilado(mid, ficha, ruta):
    js, binario = leer_glb(ruta)
    cajas, col_tris = analizar(js, binario)
    malas = abiertas(js, binario)
    if malas:
        print('%s: partes no estancas: %s' % (mid, ', '.join(malas)))
    info = {'cajas': cajas, 'colTris': col_tris, 'estanco': not malas, 'tieneTexto': False}
    return {'ficha': ficha, 'info': info, 'glb': base64.b64encode(open(ruta, 'rb').read()).decode('ascii')}, len(cajas)


def compilar(mid):
    carpeta = os.path.join(MODULOS, mid)
    fuente = os.path.join(carpeta, mid + '.sculta')
    ficha = json.load(open(os.path.join(carpeta, 'module.json'), encoding='utf-8'))
    hecho = os.path.join(carpeta, mid + '.glb')
    if not os.path.exists(fuente) and os.path.exists(hecho):
        return precompilado(mid, ficha, hecho)
    glb = os.path.join(SALIDA, 'modules', mid + '.glb')
    log = os.path.join(SALIDA, 'modules', mid + '.log')
    if SIN_SCULTA:
        if not os.path.exists(glb) or not os.path.exists(log):
            raise RuntimeError('%s: sin %s o su .log (--sin-sculta usa lo ya compilado)' % (mid, glb))
        salida, codigo = open(log, encoding='utf-8').read(), 0
    else:
        r = subprocess.run([SCULTA, 'eval', '--strict', '--critique', '--scene', '--out', glb, fuente], capture_output=True, text=True)
        open(log, 'w', encoding='utf-8').write(r.stdout + r.stderr)
        salida, codigo = r.stdout + r.stderr, r.returncode
    partes = [l for l in salida.splitlines() if re.match(r'^- [A-Za-z_]\w*: V=', l)]
    malas = [l.split(':')[0][2:] for l in partes if 'WT=ok NM=0' not in l]
    if codigo != 0 or not partes:
        raise RuntimeError('%s: Sculta falló (ver %s)\n%s' % (mid, log, salida[-1500:]))
    js, binario = leer_glb(glb)
    cajas, col_tris = analizar(js, binario)
    texto = open(fuente, encoding='utf-8').read()
    info = {'cajas': cajas, 'colTris': col_tris, 'estanco': not malas, 'tieneTexto': 'text3d(' in texto}
    if malas:
        print('%s: partes no estancas: %s' % (mid, ', '.join(malas)))
    return {'ficha': ficha, 'info': info, 'glb': base64.b64encode(open(glb, 'rb').read()).decode('ascii')}, len(partes)


def main():
    if not SIN_SCULTA and not os.access(SCULTA, os.X_OK):
        subprocess.run(['cargo', 'build', '--release', '--manifest-path', os.path.join(RAIZ, 'vendor/sculta/Cargo.toml')], check=True)
    os.makedirs(os.path.join(SALIDA, 'modules'), exist_ok=True)
    ids = sorted(d for d in os.listdir(MODULOS) if os.path.isfile(os.path.join(MODULOS, d, 'module.json')))
    if '--solo' in sys.argv:
        ids = [sys.argv[sys.argv.index('--solo') + 1]]
    ruta_json = os.path.join(SALIDA, 'modules-lib.json')
    lib = {'version': 1, 'modulos': {}}
    if '--solo' in sys.argv and os.path.exists(ruta_json):
        lib = json.load(open(ruta_json, encoding='utf-8'))
    fallos = 0
    for mid in ids:
        try:
            lib['modulos'][mid], n = compilar(mid)
            print('%s: %d partes' % (mid, n))
        except Exception as e:  # noqa: BLE001 - se informa y se sigue con el resto
            fallos += 1
            print(str(e), file=sys.stderr)
    texto = json.dumps(lib, ensure_ascii=False, separators=(',', ':'))
    open(ruta_json, 'w', encoding='utf-8').write(texto)
    open(os.path.join(SALIDA, 'modules-lib.js'), 'w', encoding='utf-8').write('window.PINBALL_MODULES = ' + texto + ';\n')
    v = subprocess.run(['node', os.path.join(RAIZ, 'tools/validar_modulos.js')])
    sys.exit(1 if fallos or v.returncode else 0)


if __name__ == '__main__':
    main()
