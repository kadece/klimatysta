import numpy as np
from regions import borders,Polygon,MultiPolygon,box,area

def weights():
    cells=[box(x-.125,y-.125,x+.125,y+.125) for y in 49+np.arange(25)/4 for x in 14+np.arange(42)/4]
    rows=[]
    for name,parts in borders.items():
        region=MultiPolygon([Polygon(p[0],p[1:]) for p in parts]).buffer(0)
        row=np.array([area(region.intersection(c)) if region.intersects(c) else 0 for c in cells])
        assert .995 < row.sum()/area(region) < 1.005,name
        rows.append(row/row.sum())
    return np.array(rows)
