#!/usr/bin/env python3
"""Trae a modules/ los módulos de una biblioteca publicada (el build/modules-lib.js de un artefacto).

Para cada módulo que falta o cambia en local escribe modules/<id>/module.json (la ficha) y, si el módulo no tiene
fuente .sculta, su malla compilada modules/<id>/<id>.glb. Sin --escribir solo dice lo que haría.

Uso: python3 tools/traer_modulos.py <modules-lib.js> [--escribir]
"""
import base64
import json
import os
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREFIJO = 'window.PINBALL_MODULES = '


def leer_biblioteca(ruta):
    texto = open(ruta, encoding='utf-8').read().strip()
    if not texto.startswith(PREFIJO) or not texto.endswith(';'):
        raise ValueError('no parece una biblioteca de módulos: ' + ruta)
    return json.loads(texto[len(PREFIJO):-1])


def main():
    if len(sys.argv) < 2:
        print(__doc__, file=sys.stderr)
        sys.exit(2)
    escribir = '--escribir' in sys.argv
    lib = leer_biblioteca(sys.argv[1])
    for mid, m in lib['modulos'].items():
        carpeta = os.path.join(RAIZ, 'modules', mid)
        p_ficha = os.path.join(carpeta, 'module.json')
        p_glb = os.path.join(carpeta, mid + '.glb')
        con_sculta = os.path.exists(os.path.join(carpeta, mid + '.sculta'))
        ficha = json.dumps(m['ficha'], indent=2, ensure_ascii=False) + '\n'
        glb = base64.b64decode(m['glb'])
        cambios = []
        if not os.path.exists(p_ficha) or open(p_ficha, encoding='utf-8').read().rstrip('\n') != ficha.rstrip('\n'):
            cambios.append('module.json')
        if not con_sculta and (not os.path.exists(p_glb) or open(p_glb, 'rb').read() != glb):
            cambios.append(mid + '.glb')
        if not cambios:
            continue
        print('%s %-18s %s%s' % ('cambia' if os.path.isdir(carpeta) else 'nuevo ', mid, ', '.join(cambios),
                                 '  (tiene .sculta: la malla sale de ahí)' if con_sculta else ''))
        if not escribir:
            continue
        os.makedirs(carpeta, exist_ok=True)
        if 'module.json' in cambios:
            open(p_ficha, 'w', encoding='utf-8').write(ficha)
        if mid + '.glb' in cambios:
            open(p_glb, 'wb').write(glb)


if __name__ == '__main__':
    main()
