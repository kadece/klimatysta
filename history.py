from datetime import date
import numpy as np,json,calendar
from pathlib import Path
from prepare import CACHE,fetch,chunk
# Archiwum zaczyna się w 1941 r.: doba liczona od 23:00 UTC poprzedniego dnia
# dla 1940-01-01 wymagałaby godziny 1939-12-31 23:00 UTC, której Open-Meteo
# nie udostępnia (ERA5 zaczyna się 1940-01-01, brak pliku year_1939.om).
START_YEAR=1941
NORM_YEAR=1991  # norma liczona z 30 lat 1991–2020
out=Path('archive')
out.mkdir(exist_ok=True)
points=json.load(open('points.json'))['points']
ys,xs=np.array([list(map(int,p.split('_'))) for p in points]).T
def read(key):
    return np.load(CACHE/(key+'.npy'),mmap_mode='r')[ys-196,xs-56]
def write(name,obj):
    (out/(name+'.json')).write_text(json.dumps(obj,separators=(',',':'),ensure_ascii=False,allow_nan=False))
first=chunk(date(2022,1,1))
fetch([f'year_{y}' for y in range(START_YEAR-1,2022)]+[f'chunk_{i}' for i in range(first,974)])
prev=read(f'year_{START_YEAR-1}')[:,-1:]
series=[]
for year in range(START_YEAR,2026):
    if year<2022:
        a=read('year_'+str(year))
        full=np.concatenate([prev,a[:,:-1]],axis=1)
        prev=a[:,-1:]
    else:
        start=date(year,1,1)
        offset=(start-date(1970,1,1)).days*24-1
        length=24*(365+calendar.isleap(year))
        a=np.concatenate([read(f'chunk_{i}') for i in range(offset//504,(offset+length-1)//504+1)],axis=1)
        full=a[:,offset%504:offset%504+length]
    assert np.isfinite(full).all() and full.shape[1]==24*(365+calendar.isleap(year))
    daily=np.rint(full.reshape(len(points),-1,24).sum(axis=2,dtype=float)*10).astype(int)
    if daily.shape[1]==366:
        daily[:,58]+=daily[:,59]
        daily=np.delete(daily,59,axis=1)
    series.append(daily)
all_data=np.stack(series,axis=1)
n0=NORM_YEAR-START_YEAR
for y in set(ys):
    row=json.load(open(f'grid/{y}.json'))
    data={}
    for i in np.flatnonzero(ys==y):
        x=str(xs[i])
        assert all_data[i,n0:n0+30].sum(axis=0).tolist()==row[x]['norm']
        data[x]=all_data[i].tolist()
    write(str(y),data)
print(all_data.shape)
