#!/usr/bin/env python3
# Baut js/sprachen/<code>.js aus den Tabellen in i18n/.
# basis.tsv: Nummer <TAB> Deutsch (= Schlüssel im Code) <TAB> Englisch (Vorlage)
# <code>.tsv: Nummer <TAB> Übersetzung      (\n = Zeilenumbruch)
import json, re, sys, glob, os
HIER = os.path.dirname(os.path.abspath(__file__))
basis = {}
for z in open(os.path.join(HIER, 'basis.tsv'), encoding='utf-8').read().split('\n'):
    if z: n, de, en = z.split('\t'); basis[int(n)] = de
platz = lambda s: sorted(re.findall(r'\{\w+\}', s))
fehler = 0
for datei in sorted(glob.glob(os.path.join(HIER, '*.tsv'))):
    code = os.path.basename(datei)[:-4]
    if code == 'basis': continue
    w = {}
    for z in open(datei, encoding='utf-8').read().split('\n'):
        if not z.strip(): continue
        n, text = z.split('\t', 1)
        n = int(n); de = basis[n]
        if platz(text) != platz(de):
            print(f'❌ {code} #{n}: Platzhalter passen nicht: {text}'); fehler += 1; continue
        w[de.replace('\\n', '\n')] = text.replace('\\n', '\n')
    fehlt = [n for n in basis if basis[n] not in w and basis[n].replace('\\n', '\n') not in w]
    if fehlt: print(f'⚠️  {code}: {len(fehlt)} fehlen (bleiben Deutsch): {fehlt[:10]}')
    with open(os.path.join(HIER, '..', 'js', 'sprachen', code + '.js'), 'w', encoding='utf-8') as f:
        f.write('// Automatisch erzeugt aus i18n/' + code + '.tsv – nicht von Hand ändern (python3 i18n/bauen.py)\n')
        f.write('spracheGeladen(' + json.dumps(w, ensure_ascii=False, indent=0) + ');\n')
    print(f'✅ {code}: {len(w)} Texte')
sys.exit(1 if fehler else 0)
