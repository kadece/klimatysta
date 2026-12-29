import numpy as np
from regions import borders,Polygon,MultiPolygon,box,area

def weights(scale=4):
    r=.5/scale
    cells=[box(x-r,y-r,x+r,y+r) for y in 49+np.arange(6*scale+1)/scale for x in 14+np.arange(int(10.5*scale)+1)/scale]
    rows=[]
    for name,parts in borders.items():
        region=MultiPolygon([Polygon(p[0],p[1:]) for p in parts]).buffer(0)
        row=np.array([area(region.intersection(c)) if region.intersects(c) else 0 for c in cells])
        assert .995 < row.sum()/area(region) < 1.005,name
        rows.append(row/row.sum())
    return np.array(rows)
