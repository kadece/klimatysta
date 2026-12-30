# -*- coding: utf-8 -*-
"""Liczy rzadkie wagi powiat x komorka ERA5-Land 0.1 st. z powiats.json.

Siatka identyczna jak snow_geometry.weights(10): srodki komorek lat 49.0..55.0,
lon 14.0..24.5 (61x106), kazda komorka to box +-0.05 st. Indeks komorki
= yi*106+xi (kolejnosc C, zgodna z reshape w snow.py). Powierzchnie w EPSG:3035,
tak jak w regions.py / snow_geometry.py. Wagi znormalizowane do sumy 1 na powiat.
Uruchomienie: python powiat-weights.py
Wyjscie: powiat-weights.json {terc: [[idx, waga], ...]}
"""
import json
from pathlib import Path
import numpy as np
from shapely.geometry import Polygon, MultiPolygon, box
from shapely.ops import transform
from shapely.strtree import STRtree
from pyproj import Transformer

project = Transformer.from_crs(4326, 3035, always_xy=True).transform

def area(shape):
    return transform(project, shape).area

def main():
    data = json.loads(Path('powiats.json').read_text(encoding='utf-8'))
    cells = [box(14 + xi / 10 - .05, 49 + yi / 10 - .05, 14 + xi / 10 + .05, 49 + yi / 10 + .05)
             for yi in range(61) for xi in range(106)]
    tree = STRtree(cells)
    weights = {}
    covs, ncells = [], []
    for terc in sorted(data):
        nazwa, parts = data[terc]
        g = MultiPolygon([Polygon(p[0], p[1:]) for p in parts]).buffer(0)
        row = {}
        for i in tree.query(g):
            inter = g.intersection(cells[i])
            if not inter.is_empty:
                a = area(inter)
                if a > 0:
                    row[int(i)] = row.get(int(i), 0.0) + a
        s = sum(row.values())
        cov = s / area(g)
        covs.append(cov)
        ncells.append(len(row))
        assert .995 < cov < 1.005, (terc, cov)
        weights[terc] = [[i, round(v / s, 6)] for i, v in sorted(row.items()) if v / s > 1e-6]
    tercs = sorted(weights)
    lines = []
    for i, t in enumerate(tercs):
        entry = json.dumps(t, ensure_ascii=False) + ':' + json.dumps(weights[t], separators=(',', ':'))
        lines.append(('{' if i == 0 else '') + entry + (',' if i < len(tercs) - 1 else '}'))
    Path('powiat-weights.json').write_text('\n'.join(lines) + '\n', encoding='utf-8', newline='\n')
    print('powiat-weights.json: %.2f MB' % (Path('powiat-weights.json').stat().st_size / 1e6))
    print('pokrycie: min %.4f max %.4f' % (min(covs), max(covs)))
    print('komorek/powiat: min %d med %.0f max %d' % (min(ncells), float(np.median(ncells)), max(ncells)))
    print('KONIEC')

main()
