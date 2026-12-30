# -*- coding: utf-8 -*-
"""Generuje powiat-shapes.mjs i powiats.mjs z powiats.json.

powiats.json: {terc: [nazwa, parts]}, parts=[[outer,hole...],...], ring=[[lon,lat],...]
 Projekcja jak w generate.py: x=(lon-14)*60, y=(55-lat)*97, viewBox 620x590.
Uruchomienie: python generate-powiaty.py
"""
import json
from pathlib import Path
from shapely.geometry import Polygon, MultiPolygon

PROVINCES = ["dolnośląskie","kujawsko-pomorskie","lubelskie","lubuskie","łódzkie","małopolskie",
             "mazowieckie","opolskie","podkarpackie","podlaskie","pomorskie","śląskie",
             "świętokrzyskie","warmińsko-mazurskie","wielkopolskie","zachodniopomorskie"]

def woj_of(terc):
    return PROVINCES[int(terc[:2]) // 2 - 1]

def project(ring):
    coords = [(round((x - 14) * 60), round((55 - y) * 97)) for x, y in ring]
    return [c for i, c in enumerate(coords) if not i or coords[i - 1] != c]

def main():
    data = json.loads(Path('powiats.json').read_text(encoding='utf-8'))
    tercs = sorted(data)
    assert len(tercs) == 380, len(tercs)

    # etykiety: "powiat X" -> "pow. X"; duplikaty dostaja województwo w nawiasie
    raw = {t: data[t][0].replace('powiat ', 'pow. ', 1) for t in tercs}
    counts = {}
    for t in tercs:
        counts[raw[t]] = counts.get(raw[t], 0) + 1
    labels = {t: raw[t] + (' (' + woj_of(t) + ')' if counts[raw[t]] > 1 else '') for t in tercs}
    assert len(set(labels.values())) == 380
    dups = sorted(k for k, v in counts.items() if v > 1)
    print('etykiety z dopiskiem województwa:', dups)

    shapes = []
    total_area = 0.0
    for t in tercs:
        nazwa, parts = data[t]
        polys = [Polygon(p[0], p[1:]) for p in parts]
        mp = MultiPolygon(polys)
        total_area += mp.area
        biggest = max(polys, key=lambda p: p.area)
        rp = biggest.representative_point()
        cx, cy = round((rp.x - 14) * 60), round((55 - rp.y) * 97)
        path = ''
        for p in parts:
            for ring in p:
                pts = project(ring)
                if len(pts) >= 3:
                    path += 'M' + ' '.join('%d,%d' % c for c in pts) + 'Z'
        shapes.append([cx, cy, path])
    Path('powiat-shapes.mjs').write_text(
        '// Granice powiatow: PRG GUGiK (CC BY 4.0), uproszczone. Jeden powiat na linie.\n'
        'export const powiatShapes=[\n'
        + ',\n'.join(json.dumps(s, ensure_ascii=False, separators=(',', ':')) for s in shapes)
        + '\n]\n',
        encoding='utf-8', newline='\n')
    rows = [[t, labels[t], woj_of(t)] for t in tercs]
    Path('powiats.mjs').write_text(
        '// Powiaty: PRG GUGiK (CC BY 4.0). Kolejnosc zgodna z powiat-shapes.mjs. Jeden powiat na linie.\n'
        'export const powiats=[\n'
        + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows)
        + '\n]\n',
        encoding='utf-8', newline='\n')
    print('powiat-shapes.mjs: %.2f MB' % (Path('powiat-shapes.mjs').stat().st_size / 1e6))
    print('powiats.mjs: %.2f MB' % (Path('powiats.mjs').stat().st_size / 1e6))
    print('suma pol powiatow (stopnie^2, pogladowo): %.1f' % total_area)
    print('KONIEC')

main()
