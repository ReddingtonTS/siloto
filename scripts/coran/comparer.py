"""Compare chaque page convertie à la page officielle, point par point, avec deux moteurs de rendu indépendants du convertisseur.

La page officielle est dessinée par MuPDF, la page convertie par resvg. Seul le lissage des contours peut différer.
Usage : python -I comparer.py <dossier des .ai> <dossier des .svg>     (dépendances : pymupdf, resvg-py, pillow, numpy)
"""
import glob, io, os, sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import pymupdf
import resvg_py
from PIL import Image

ZOOM, L, H = 3, 382 * 3, 546 * 3
SEUIL = 90  # sur 255 : un quart de point de décalage suffit à le dépasser


def une(args):
    ai, svg = args
    p = pymupdf.open(ai, filetype='pdf')[0].get_pixmap(matrix=pymupdf.Matrix(ZOOM, ZOOM), alpha=False)
    a = np.frombuffer(p.samples, np.uint8).reshape(p.height, p.width, 3)[:H, :L].astype(np.int16)
    with open(svg, encoding='ascii') as f: t = f.read()
    # Même échelle entière des deux côtés : sans cela, l'arrondi de la hauteur décale les contours.
    t = t.replace('viewBox="0 0 382.677 547.086"', f'viewBox="0 0 {L // ZOOM} {H // ZOOM}" width="{L}" height="{H}"', 1)
    b = np.asarray(Image.open(io.BytesIO(bytes(resvg_py.svg_to_bytes(svg_string=t, background='#ffffff')))).convert('RGB')).astype(np.int16)
    e = np.abs(a - b).max(axis=2)
    f = e > SEUIL
    return os.path.basename(svg)[:3], int(e.max()), float(e.mean()), int(f.sum()), int((a.min(axis=2) < 128).sum())


if __name__ == '__main__':
    ais, svgs = (sorted(glob.glob(os.path.join(d, m))) for d, m in ((sys.argv[1], '*.ai'), (sys.argv[2], '*.svg')))
    if len(ais) != 604 or len(svgs) != 604: sys.exit('il faut 604 pages de chaque côté')
    with ProcessPoolExecutor() as p: r = list(p.map(une, zip(ais, svgs), chunksize=8))
    print('pages comparées :', len(r), '| écart moyen le plus fort (sur 255) :', round(max(x[2] for x in r), 3))
    print('points au-dessus du seuil :', sum(x[3] for x in r), '| plus grand écart :', max(x[1] for x in r), '| plus petite quantité d’encre :', min(x[4] for x in r))
    for x in sorted(r, key=lambda x: -x[1])[:5]: print(*x)
    sys.exit(any(x[3] for x in r))
