"""Range les pages converties, les traductions et le texte de Tanzil dans public/coran, et inscrit leurs empreintes dans src/web/coran/empreintes.json.

Usage : python -I emballer.py <dossier des .svg> <dossier des traductions> <racine du projet> <quran-uthmani.xml de Tanzil>
Les traductions sont les réponses de https://quranenc.com/api/v1/translation/sura/<clé>/<sourate>, nommées <clé>-<sourate>.json.
"""
import gzip, hashlib, json, os, sys

pages, traductions, racine, tanzil = sys.argv[1:5]
empreintes = {}


def ranger(chemin, contenu):
    donnees = gzip.compress(contenu, 9, mtime=0)
    cible = os.path.join(racine, 'public', 'coran', chemin)
    os.makedirs(os.path.dirname(cible), exist_ok=True)
    with open(cible, 'wb') as f: f.write(donnees)
    return hashlib.sha256(donnees).hexdigest(), len(donnees)


sommes, total = [], 0
for n in range(1, 605):
    with open(os.path.join(pages, f'{n:03}.svg'), 'rb') as f: h, t = ranger(f'mushaf-1441h/{n:03}.page', f.read())
    sommes.append(h); total += t
empreintes['mushaf'] = {'octets': total, 'empreinte': hashlib.sha256('\n'.join(sommes).encode()).hexdigest(), 'pages': sommes}

for cle in ('french_rashid', 'french_hameedullah'):
    versets = []
    for s in range(1, 115):
        with open(os.path.join(traductions, f'{cle}-{s}.json'), encoding='utf-8') as f: r = json.load(f)['result']
        if [int(x['aya']) for x in r] != list(range(1, len(r) + 1)): sys.exit(f'{cle}, sourate {s} : versets manquants')
        # Texte et notes tels que reçus, sans aucune retouche.
        versets += [[x['translation'], x['footnotes'] or ''] for x in r]
    if len(versets) != 6236: sys.exit(f'{cle} : {len(versets)} versets')
    h, t = ranger(f'traductions/{cle}.page', json.dumps(versets, ensure_ascii=False, separators=(',', ':')).encode())
    empreintes[cle] = {'octets': t, 'empreinte': h}

# Fichier de Tanzil tel que reçu, notice comprise : sa licence interdit toute modification.
with open(tanzil, 'rb') as f: h, t = ranger('textes/tanzil-uthmani.page', f.read())
empreintes['tanzil'] = {'octets': t, 'empreinte': h}

with open(os.path.join(racine, 'src', 'web', 'coran', 'empreintes.json'), 'w', encoding='utf-8') as f: json.dump(empreintes, f, indent=0); f.write('\n')
print('pages :', round(total / 1e6, 1), 'Mo,', {k: v['octets'] for k, v in empreintes.items()})
