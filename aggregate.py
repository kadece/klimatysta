"""Generate one JSON row per grid latitude. Values are indexed by longitude × 4."""
import calendar
import json
from datetime import date
from pathlib import Path
import numpy as np
from prepare import CACHE,chunk

config=json.loads(Path('points.json').read_text())
coords=np.array([list(map(int,p.split('_'))) for p in config['points']])
ys,xs=coords.T
def load(file):
    return np.load(file,mmap_mode='r')[ys-196,xs-56]

def daily(hourly):
    n=hourly.shape[1]//24
    arr=hourly[:,:n*24].reshape(len(ys),n,24)
    assert np.isfinite(arr).all() and (arr>=0).all()
    return np.rint(arr.sum(axis=2,dtype=np.float64)*10).astype(np.int32)

def climatology():
    total=np.zeros((len(ys),365),dtype=np.int32)
    prev=load(CACHE/'year_1990.npy')[:,-1:]
    for year in range(1991,2021):
        hourly=load(CACHE/f'year_{year}.npy')
        a=daily(np.concatenate((prev,hourly[:,:-1]),axis=1))
        prev=hourly[:,-1:]
        if calendar.isleap(year):
            a[:,58]+=a[:,59]
            a=np.delete(a,59,axis=1)
        assert a.shape==total.shape
        total+=a
    return total

def current():
    files=sorted(CACHE.glob('chunk_*.npy'))
    for i,f in enumerate(files):
        assert f.stem=='chunk_'+str(chunk(date(2026,1,1))-1+i)
    # Open-Meteo's fixed UTC+1 daily window starts at 23:00 UTC.
    start=(date(2026,1,1)-date(1970,1,1)).days*24-(chunk(date(2026,1,1))-1)*504-1
    a=np.concatenate([load(f) for f in files],axis=1)[:,start:start+365*24]
    usable=np.isfinite(a).all(axis=0)
    n=int(usable.sum())
    assert usable[:n].all() and not usable[n:].any()
    return daily(a[:,:n])/10

def write(file,data):
    file.write_text(json.dumps(data,ensure_ascii=False,allow_nan=False,separators=(',',':'))+'\n')

folder=Path('grid')
folder.mkdir(exist_ok=True)
rain=current()
norm=climatology()
print(len(ys),'points,',rain.shape[1],'days')
for y in sorted(set(ys)):
    row={}
    file=folder/f'{y}.json'
    if file.exists():
        previous=json.loads(file.read_text())
        assert rain.shape[1]>=max(len(v['rain']) for v in previous.values())
    for i in np.flatnonzero(ys==y):
        row[str(xs[i])]=dict(norm=norm[i].tolist(),rain=rain[i].tolist())
    write(file,row)

# Backwards compatibility for HTML copies that read data.json.
legacy=Path('data.json')
old=json.loads(legacy.read_text())
snapshot={}
for name,(lat,lon) in config['cities'].items():
    y,x=int(lat*4+.5),int(lon*4+.5)
    item=json.loads((folder/f'{y}.json').read_text())[str(x)]
    before=old[name]
    if item['rain'][:len(before['rain'])]!=before['rain']:
        print(name,'revised days',sum(a!=b for a,b in zip(item['rain'],before['rain'])))
    if item['norm']!=before['norm']:
        print(name,'changed historical days',sum(a!=b for a,b in zip(item['norm'],before['norm'])),sum(item['norm'])/300,sum(before['norm'])/300)
    assert len(item['rain'])>=len(before['rain'])
    snapshot[name]=dict(item,checked=date.today().isoformat())
write(legacy,snapshot)
