import requests,xml.etree.ElementTree as ET
from grid import BASE
bucket=BASE.split('/data/')[0]
def listing(prefix):
    r=requests.get(bucket,params={'list-type':2,'prefix':'data/copernicus_era5/'+prefix,'delimiter':'/'},timeout=35)
    r.raise_for_status()
    root=ET.fromstring(r.content)
    return [k.text.split('copernicus_era5/')[1] for k in root.findall('.//{*}Prefix')+root.findall('.//{*}Key')]
from grid import read_part
from geometry import weights
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from datetime import date
import numpy as np, time, sys, json, calendar

from extremes import monthly_records
metric=sys.argv[1]
# Archiwum od 1941 r. (jak w history.py): doba 1940-01-01 wymagałaby godziny
# 1939-12-31 23:00 UTC, której Open-Meteo nie udostępnia.
START_YEAR=1941
fields={'temp':['temperature_2m'],'wind':['wind_u_component_10m','wind_v_component_10m'],'sun':['direct_radiation']}[metric]
folder=Path('climate')/metric
folder.mkdir(parents=True,exist_ok=True)
cache=Path('source')/metric
cache.mkdir(parents=True,exist_ok=True)
points=json.load(open('points.json'))['points']
ys,xs=np.array([list(map(int,p.split('_'))) for p in points]).T
ids=points+['p'+str(i) for i in range(16)]
w=weights()
def write(f,obj):
    f.write_text(json.dumps(obj,allow_nan=False,separators=(',',':'))+'\n')

def fetch(key):
    path=cache/(key+'.npy')
    if path.exists():return
    for attempt in range(4):
        try:
            a=read_part(key,fields[0])
            if metric=='wind':
                a=np.hypot(a,read_part(key,fields[1]))*3.6
            assert a.shape[:2]==(25,42)
            np.save(path,a)
            return
        except Exception as e:
            print(key,e,flush=True)
            if attempt==3:raise
            time.sleep(3*(attempt+1))

def get(key):
    return np.load(cache/(key+'.npy'),mmap_mode='r')

def sunshine(a,year):
    # Approximate hourly mean direct normal irradiance using six solar elevations.
    lat=np.radians(49+np.arange(25)/4)[:,None,None]
    lon=(14+np.arange(42)/4)[None,:,None]
    for start in range(0,a.shape[2],24*15):
        block=a[:,:,start:start+24*15]
        # First timestamp is 23 UTC. Radiation covers the preceding hour.
        hour=np.arange(start,start+block.shape[2])-2
        g=2*np.pi*(hour/24-.5)/(365+calendar.isleap(year))
        eq=229.18*(.000075+.001868*np.cos(g)-.032077*np.sin(g)-.014615*np.cos(2*g)-.040849*np.sin(2*g))
        dec=.006918-.399912*np.cos(g)+.070257*np.sin(g)-.006758*np.cos(2*g)+.000907*np.sin(2*g)-.002697*np.cos(3*g)+.00148*np.sin(3*g)
        avg=np.zeros_like(block)
        daylight=np.zeros_like(block)
        for offset in (np.arange(6)+.5)/6:
            angle=np.radians((hour+offset-12)*15+lon+eq/4)
            elevation=np.sin(lat)*np.sin(dec)+np.cos(lat)*np.cos(dec)*np.cos(angle)
            avg+=np.maximum(0,elevation)/6
            daylight+=(elevation>0)/6
        block[:]=np.where((block>120*avg)&(avg>0),daylight,0)

extremes=folder/'records'
if metric=='temp':extremes.mkdir(exist_ok=True)
record_rows=[]
def calculate(year):
    if year<2022:
        a=np.concatenate([get('year_'+str(year-1))[:,:,-1:],get('year_'+str(year))[:,:,:-1]],axis=2)
    else:
        start=(date(year,1,1)-date(1970,1,1)).days*24-1
        length=24*(365+calendar.isleap(year))
        last=min((start+length-1)//504,end)
        a=np.concatenate([get('chunk_'+str(i)) for i in range(start//504,last+1)],axis=2)[:,:,start%504:start%504+length]
    usable=np.isfinite(a).all(axis=(0,1))
    n=int(usable.sum())
    assert usable[:n].all() and not usable[n:].any()
    if year<2026:assert n==(365+calendar.isleap(year))*24
    else:assert n>=357*24
    a=a[:,:,:n//24*24]
    if metric=='temp':
        if year<2022:
            evening=get('year_'+str(year-1))[:,:,-4:-1]
        else:
            offset=start-3
            evening=get('chunk_'+str(offset//504))[:,:,offset%504:offset%504+3]
        record_rows.append(monthly_records(year,a,evening,ys-196,xs-56,w))
    if metric=='sun':sunshine(a,year)
    h=a.reshape(25,42,-1,24)
    daily=h.sum(axis=3) if metric=='sun' else h.mean(axis=3)
    lo,hi={'sun':(-.01,19),'wind':(0,170),'temp':(-60,55)}[metric]
    assert lo<=daily.min() and daily.max()<=hi
    if calendar.isleap(year):
        daily[:,:,58]=(daily[:,:,58]+daily[:,:,59])/(1 if metric=='sun' else 2)
        daily=np.delete(daily,59,axis=2)
    matrix=np.vstack([daily[ys-196,xs-56],w @ daily.reshape(1050,-1)])
    print(year,matrix.shape,matrix.min(),matrix.mean(),matrix.max(),flush=True)
    return np.rint(matrix*100).astype(int)

end=min(991,max(int(f.split('chunk_')[1].split('.')[0]) for f in listing(fields[0]+'/') if 'chunk_' in f))
init=not (folder/'p0.json').exists() or '--rebuild' in sys.argv
if metric=='temp' and not (extremes/'p0.json').exists():init=True
keys=['chunk_'+str(i) for i in range(904 if init else 973,end+1)]
for k in keys[-2:]:
    (cache/(k+'.npy')).unlink(missing_ok=True)
if init:keys+=['year_'+str(y) for y in range(START_YEAR-1,2022)]
with ThreadPoolExecutor(5) as pool:list(pool.map(fetch,keys))
if init:
    past=np.stack([calculate(y) for y in range(START_YEAR,2026)],axis=1)
    for i,key in enumerate(ids):write(folder/(key+'.json'),past[i].tolist())
    if metric=='temp':
        table=np.stack(record_rows,axis=1)
        assert table.shape==(len(ids),85,20,9)
        for i,key in enumerate(ids):write(extremes/(key+'.json'),table[i].tolist())
        record_rows.clear()
for f in cache.glob('*.npy'):
    if f.name.startswith('year_') or int(f.stem.split('_')[1])<973:f.unlink()
now=calculate(2026)
latest=folder/'now.json'
if latest.exists():assert now.shape[1]>=len(next(iter(json.loads(latest.read_text()).values())))
write(latest,dict(zip(ids,now.tolist())))

if metric=='temp':
    assert record_rows[0].shape[1]==12+now.shape[1]-357
    write(extremes/'now.json',{'days':now.shape[1],'data':dict(zip(ids,record_rows[0].tolist()))})
