import requests,xml.etree.ElementTree as ET
from grid import BASE
bucket=BASE.split('/data/')[0]
def listing(prefix):
    r=requests.get(bucket,params={'list-type':2,'prefix':'data/'+prefix,'delimiter':'/'},timeout=35)
    r.raise_for_status()
    root=ET.fromstring(r.content)
    return [k.text.split('data/')[1] for k in root.findall('.//{*}Prefix')+root.findall('.//{*}Key')]
from datetime import date,timedelta,datetime,timezone
from zoneinfo import ZoneInfo
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from snow_geometry import weights
import numpy as np,sys,json,time,calendar
import fsspec
from omfiles import OmFileReader

prefix='copernicus_era5_land/snow_depth/'
# ERA5-Land zaczyna się 1950-01-01. Godzina 0 tego dnia jest pusta, ale czytamy
# tylko godziny poranne (7:00 czasu polskiego), które są kompletne.
START_YEAR=1950
folder=Path('climate/snow')
folder.mkdir(exist_ok=True,parents=True)
cache=Path('snow-cache')
cache.mkdir(exist_ok=True)
zone=ZoneInfo('Europe/Warsaw')
def morning(d):
    return int(datetime(d.year,d.month,d.day,7,tzinfo=zone).astimezone(timezone.utc).hour)
def chunk(d):return (d-date(1970,1,1)).days//21
def read(key):
    yearly=key.startswith('year')
    first=date(int(key[5:]),1,1) if yearly else date(1970,1,1)+timedelta(days=int(key[6:])*21)
    n=365+calendar.isleap(first.year) if yearly else 21
    hours=[24*i+morning(first+timedelta(days=i)) for i in range(n)]
    backend=fsspec.open(bucket+'/data/'+prefix+key+'.om',skip_instance_cache=True)
    get=backend.fs.cat_file
    size=backend.fs.size(backend.path)
    spans=[]
    def cached(path,start,end):
        for offset,buf in reversed(spans):
            if offset<=start and end<=offset+len(buf):
                return buf[start-offset:end-offset]
        length=393216 if yearly else 49152
        buf=get(path,start=start,end=min(size,max(end,start+length)))
        spans.append((start,buf))
        return buf[:end-start]
    backend.fs.cat_file=cached
    with OmFileReader(backend) as f:
        print(key,f.shape,flush=True)
        assert f.shape[-1]==n*24
        if len(f.shape)==2:
            assert f.shape[0]==1801*3600
            return np.stack([f[3600*y+1940:3600*y+2046,:][:,hours] for y in range(1390,1451)])
        assert f.shape[:2]==(1801,3600)
        return np.concatenate([f[y:min(y+4,1451),1940:2046,:][:,:,hours] for y in range(1390,1451,4)])
def fetch(key):
    path=cache/(key+'.npy')
    if path.exists():return
    for attempt in range(4):
        try:
            a=read(key)
            print(key,a.shape,np.isfinite(a).sum(),np.nanmax(a),flush=True)
            np.save(path,a)
            return
        except Exception as e:
            print(key,str(e)[:200],flush=True)
            if attempt==3:raise
            time.sleep(3*(attempt+1))
def load(key):return np.load(cache/(key+'.npy'))
def write(path,data):path.write_text(json.dumps(data,separators=(',',':'),allow_nan=False)+'\n')

init=not (folder/'p0.json').exists() or '--rebuild' in sys.argv
end=min(chunk(date(2026,12,31)),max(int(k.split('chunk_')[1].split('.')[0]) for k in listing(prefix) if 'chunk_' in k))
keys=['chunk_'+str(i) for i in range(chunk(date(2023 if init else 2026,1,1)),end+1)]
for k in keys[-2:]:(cache/(k+'.npy')).unlink(missing_ok=True)
if init:keys+=['year_'+str(y) for y in range(START_YEAR,2023)]
fetch('chunk_974')
if init:fetch(f'year_{START_YEAR}')
with ThreadPoolExecutor(5) as pool:list(pool.map(fetch,keys))
points=json.load(open('snow-points.json'))
powiats=json.load(open('powiats.json'))
tercs=sorted(powiats)
pw=json.load(open('powiat-weights.json'))
W=np.zeros((len(tercs),61*106))
for r,t in enumerate(tercs):
    for i,wt in pw[t]:W[r,i]=wt
ids=points+['p'+str(i) for i in range(16)]+tercs
w=weights(10)
ys,xs=np.array([list(map(int,p.split('_'))) for p in points]).T
def calculate(year):
    if year<2023:a=load('year_'+str(year))
    else:
        start=date(year,1,1)
        offset=(start-date(1970,1,1)).days%21
        a=np.concatenate([load('chunk_'+str(i)) for i in range(chunk(start),min(chunk(date(year,12,31)),end)+1)],axis=2)[:,:,offset:offset+365+calendar.isleap(year)]
    usable=np.isfinite(a).mean(axis=(0,1))>.85
    n=int(usable.sum())
    print(year,n,a.shape,np.nanmax(a),flush=True)
    assert usable[:n].all() and not usable[n:].any()
    if year<2026:assert n==365+calendar.isleap(year)
    else:assert n>=350
    a=a[:,:,:n]
    valid=np.isfinite(a)
    assert np.nanmin(a)>=0 and np.nanmax(a)<20
    snow=(a>=.009999).astype(float)
    cover=w@valid.reshape(-1,n)
    assert cover.min()>.84,cover.min()
    region=(w@snow.reshape(-1,n))/cover
    pcover=W@valid.reshape(-1,n)
    pnum=W@snow.reshape(-1,n)
    pregion=np.where(pcover>0,pnum/np.maximum(pcover,1e-12),0.0)
    if pcover.min()<=0:print(year,'UWAGA: dni bez pokrycia powiatow:',int((pcover<=0).sum()),flush=True)
    city=snow[ys-490,xs-140]
    for i in np.flatnonzero(~valid[ys-490,xs-140].all(axis=1)):
        y,x=ys[i]-490,xs[i]-140
        yy,xx=np.where(valid.all(axis=2))
        dist=(yy-y)**2+((xx-x)*np.cos(np.radians(ys[i]/10)))**2
        j=np.argmin(dist)
        assert dist[j]<=5,points[i]
        city[i]=snow[yy[j],xx[j]]
    matrix=np.vstack([city,region,pregion])
    if calendar.isleap(year):
        matrix[:,58]+=matrix[:,59]
        matrix=np.delete(matrix,59,axis=1)
    print(year,'Warszawa',matrix[ids.index('522_210')].sum(),'regions',matrix[len(points):len(points)+16].sum(axis=1).round(1),flush=True)
    return np.rint(matrix*100).astype(int)
if init:
    past=np.stack([calculate(y) for y in range(START_YEAR,2026)],axis=1)
    for i,key in enumerate(ids):write(folder/(key+'.json'),past[i].tolist())
    # Tabela mapy powiatowej: sumy okresow (caly rok + 12 miesiecy) dla lat
    # START_YEAR..2025, normy i odchylenia std z lat 1991-2020 oraz dzienna
    # klimatologia (przegladarka liczy z niej dokladne normy za niepelne
    # okresy biezacego roku; wartosci dzienne 2026 sa w now.json).
    # Wartosci w setnych czesci dnia, jak w plikach climate/snow/.
    P=past[len(points)+16:]
    MLEN=[31,28,31,30,31,30,31,31,30,31,30,31]
    starts=[0]
    for L in MLEN[:-1]:starts.append(starts[-1]+L)
    periods=[(0,365)]+[(starts[m],MLEN[m]) for m in range(12)]
    ny=2026-START_YEAR
    A=np.zeros((len(tercs),ny,13),dtype=int)
    for p,(s,L) in enumerate(periods):A[:,:,p]=P[:,:,s:s+L].sum(axis=2)
    ref=A[:,1991-START_YEAR:2021-START_YEAR,:]
    N=np.rint(ref.mean(axis=1)).astype(int)
    S=np.rint(ref.std(axis=1)).astype(int)
    C=np.rint(P[:,1991-START_YEAR:2021-START_YEAR,:].mean(axis=1)).astype(int)
    tab={'start':START_YEAR,'years':ny,'data':{t:{'a':A[r].tolist(),'n':N[r].tolist(),'s':S[r].tolist(),'c':C[r].tolist()} for r,t in enumerate(tercs)}}
    write(folder/'powiat-map.json',tab)
    print('powiat-map.json bajtow:',(folder/'powiat-map.json').stat().st_size,flush=True)
now=calculate(2026)
latest=folder/'now.json'
if latest.exists():assert now.shape[1]>=len(next(iter(json.loads(latest.read_text()).values())))
write(latest,dict(zip(ids,now.tolist())))
