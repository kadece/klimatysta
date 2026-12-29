import numpy as np,json
from pathlib import Path
from prepare import CACHE
points=json.load(open('points.json'))
old=json.load(open('data.json'))
files=sorted(CACHE.glob('chunk_*.npy'))
for i,f in enumerate(files):assert f.stem=='chunk_'+str(974+i)
a=np.concatenate([np.load(f) for f in files],axis=2)
print('available',a.shape,np.isfinite(a[10,12]).sum(),np.nanmax(a))
for name,(lat,lon) in points['cities'].items():
    y,x=int(lat*4+.5)-196,int(lon*4+.5)-56
    prev=np.array(old[name]['rain'])[1:-1]
    fits=[]
    for j in range(y-1,y+2):
        for k in range(x-1,x+2):
            for h in range(-3,3):
                z=a[j,k,24+h:24+h+len(prev)*24].reshape(-1,24).sum(axis=1)
                fits.append((float(abs(np.round(z,1)-prev).sum()),j-y,k-x,h))
    print(name,min(fits))
print('years',len(list(CACHE.glob('year*.npy'))))
