"""Convertit les pages officielles du Mushaf (fichiers .ai du Complexe du Roi Fahd) en SVG, sans perte.

Les fichiers .ai sont des PDF qui ne contiennent que des tracés. Chaque coordonnée est reprise exactement :
calcul en décimal, aucun arrondi, aucun tracé ajouté, retiré ou simplifié. Tout élément imprévu arrête la conversion.

Usage : python -I convertir.py <dossier des .ai> <dossier de sortie>     (dépendance : pymupdf)
"""
import glob, os, re, sys
from concurrent.futures import ProcessPoolExecutor
from decimal import Decimal as D

import pymupdf

LARGEUR, HAUTEUR = D('382.677'), D('547.086')
JETON = re.compile(rb'<<.*?>>|\[[^\]]*\]|/[^\s/<>\[\]()]*|[^\s/<>\[\]()]+', re.S)
NOMBRE = re.compile(rb'^[-+]?(\d+\.?\d*|\.\d+)$')
ENCRE, CADRE, BLANC = 'encre', 'cadre', 'fond'
COULEUR = {ENCRE: '#231f20', CADRE: '#c0e2ca', BLANC: '#fff'}
EXPOSANT = 3  # Les tracés officiels ont au plus trois décimales ; une quatrième arrêterait la conversion.


def produit(a, b):
    return (a[0]*b[0]+a[1]*b[2], a[0]*b[1]+a[1]*b[3], a[2]*b[0]+a[3]*b[2], a[2]*b[1]+a[3]*b[3], a[4]*b[0]+a[5]*b[2]+b[4], a[4]*b[1]+a[5]*b[3]+b[5])


def entier(x):
    v = x.scaleb(EXPOSANT)
    if v != v.to_integral_value():
        raise ValueError(f'coordonnée trop précise : {x}')
    return int(v)


def ecrire(chiffres):
    r = ''
    for n in chiffres:
        s = str(n)
        r += s if not r or s[0] == '-' else ' ' + s
    return r


class Page:
    def __init__(self, fichier):
        self.doc = pymupdf.open(fichier, filetype='pdf')
        if len(self.doc) != 1:
            raise ValueError('une seule page attendue')
        self.page = self.doc[0]
        self.sortie, self.caches = [], 0

    def dict(self, xref, chemin):
        return self.doc.xref_get_key(xref, chemin)

    def lire(self):
        self.executer(self.page.read_contents(), self.page.xref, (D(1), D(0), D(0), D(1), D(0), D(0)), ENCRE)
        return self.sortie

    def executer(self, flux, xref, matrice, couleur, visible=True):
        pile, arg, trace, clip = [], [], [], False
        montre = visible
        for j in JETON.findall(flux):
            if NOMBRE.match(j):
                arg.append(D(j.decode())); continue
            if j[:1] in b'/<[':
                arg.append(j); continue
            op, a, arg = j.decode(), arg, []
            if op in ('m', 'l', 'c', 'v', 'y', 'h', 're'): trace.append((op, a))
            elif op == 'q': pile.append((matrice, couleur, montre))
            elif op == 'Q': matrice, couleur, montre = pile.pop()
            elif op == 'cm': matrice = produit(tuple(a), matrice)
            elif op in ('W', 'W*'): clip = True
            elif op == 'n':
                # Deux découpages admis : la page entière, qui ne masque rien, et le point vide du coin, qui masque tout (page 7).
                if not clip or len(trace) != 1 or trace[0][0] != 're': raise ValueError(f'découpage imprévu : {trace[:3]}')
                if trace[0][1] == [0, 0, D('0.01'), D('0.01')]: montre = False
                elif not self.entiere(trace[0][1], matrice): raise ValueError(f'découpage imprévu : {trace[:3]}')
                trace, clip = [], False
            elif op in ('f', 'f*'):
                if montre: self.sortie.append((couleur, op == 'f*', matrice, trace))
                else: self.caches += 1
                trace = []
            elif op == 'k':
                couleur = {(0, 0, 0, 1): ENCRE, (0, 0, 0, 0): BLANC}[tuple(a)]
            elif op == 'g':
                couleur = {0: ENCRE, 1: BLANC}[a[0]]
            elif op == 'cs':
                couleur = f'?{a[0].decode()[1:]}'
            elif op == 'scn':
                couleur = self.nuance(xref, couleur, a)
            elif op == 'Do' and not montre: self.caches += 1
            elif op == 'Do':
                nom = a[0].decode()[1:]
                genre, ref = self.dict(xref, f'Resources/XObject/{nom}')
                x = int(ref.split()[0])
                if self.dict(x, 'Subtype')[1] != '/Form': raise ValueError('image imprévue')
                m = self.dict(x, 'Matrix')
                interne = tuple(D(v) for v in m[1].strip('[]').split()) if m[0] == 'array' else (D(1), D(0), D(0), D(1), D(0), D(0))
                self.executer(self.doc.xref_stream(x), x, produit(interne, matrice), couleur, montre)
            elif op == 'gs':
                nom = a[0].decode()[1:]
                genre, ref = self.dict(xref, f'Resources/ExtGState/{nom}')
                t = self.doc.xref_object(int(ref.split()[0]), compressed=True) if genre == 'xref' else ref
                # « Assombrir » équivaut à « normal » pour une encre plus sombre que tout ce qui est dessous.
                if not re.search(r'/BM/(Darken|Normal)', t) or '/ca 1' not in t or '/SMask/None' not in t: raise ValueError(t)
            elif op in ('BDC', 'EMC'): pass  # repères de calque
            elif op == 'TL': pass  # interligne : sans effet, aucun texte ne suit
            else: raise ValueError(f'opérateur imprévu : {op}')
        if pile or trace: raise ValueError('flux incomplet')

    @staticmethod
    def entiere(r, m):
        x, y, l, h = r
        return m == (1, 0, 0, 1, 0, 0) and x <= 0 and x + l >= LARGEUR and min(y, y + h) <= 0 and max(y, y + h) >= HAUTEUR

    def nuance(self, xref, couleur, a):
        genre, ref = self.dict(xref, f'Resources/ColorSpace/{couleur[1:]}') if couleur[0] == '?' else ('', '')
        t = self.doc.xref_object(int(ref.split()[0]), compressed=True) if genre == 'xref' else ref
        if not t.startswith('[/Separation') and '/DeviceN' not in t: raise ValueError(f'couleur imprévue : {t[:80]}')
        if a != [1]: raise ValueError(f'teinte imprévue : {a}')
        return CADRE


def chemin(trace):
    """Écrit le tracé en coordonnées relatives entières (millièmes) : exact, et plus léger."""
    s, x, y, x0, y0 = [], 0, 0, 0, 0
    for op, a in trace:
        n = [entier(v) for v in a]
        if op == 'm': s.append('m' + ecrire([n[0]-x, n[1]-y])); x, y = x0, y0 = n[0], n[1]
        elif op == 'l': s.append('l' + ecrire([n[0]-x, n[1]-y])); x, y = n
        elif op in 'cvy':
            p = {'c': n, 'v': [x, y, *n], 'y': [*n, *n[2:]]}[op]
            s.append('c' + ecrire([v - (y if i % 2 else x) for i, v in enumerate(p)])); x, y = p[4:]
        elif op == 'h': s.append('z'); x, y = x0, y0
        else: s.append('m' + ecrire([n[0]-x, n[1]-y]) + f'h{n[2]}v{n[3]}h{-n[2]}z'); x, y = x0, y0 = n[0], n[1]
    return ''.join(s)


def nombre(v):
    s = format(v, 'f')
    return s.rstrip('0').rstrip('.') if '.' in s else s


def convertir(fichier):
    traces = Page(fichier).lire()
    r = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {LARGEUR} {HAUTEUR}">', f'<g transform="matrix(1 0 0 -1 0 {HAUTEUR})">']
    for couleur, pair, (a, b, c, d, e, f), trace in traces:
        m = ' '.join(nombre(v) for v in (a.scaleb(-EXPOSANT), b.scaleb(-EXPOSANT), c.scaleb(-EXPOSANT), d.scaleb(-EXPOSANT), e, f))
        r.append(f'<path class="{couleur}" fill="{COULEUR[couleur]}"{" fill-rule=\"evenodd\"" if pair else ""} transform="matrix({m})" d="{chemin(trace)}"/>')
    return '\n'.join([*r, '</g>', '</svg>', ''])


def une(args):
    fichier, sortie = args
    try:
        with open(sortie, 'w', encoding='ascii', newline='\n') as f: f.write(convertir(fichier))
    except Exception as e:
        return f'{os.path.basename(fichier)} : {e!r}'


if __name__ == '__main__':
    entree, sortie = sys.argv[1:3]
    os.makedirs(sortie, exist_ok=True)
    pages = sorted(glob.glob(os.path.join(entree, '*.ai')))
    if [int(os.path.basename(p)[:3]) for p in pages] != list(range(1, 605)): sys.exit('il faut exactement les pages 1 à 604')
    with ProcessPoolExecutor() as p:
        erreurs = [e for e in p.map(une, [(f, os.path.join(sortie, f'{os.path.basename(f)[:3]}.svg')) for f in pages], chunksize=8) if e]
    print(f'{604 - len(erreurs)} pages converties', *erreurs, sep='\n')
    sys.exit(bool(erreurs))
