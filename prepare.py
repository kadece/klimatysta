from pathlib import Path
import numpy as np
from datetime import date
import calendar, time, sys
from grid import read_part
from concurrent.futures import ThreadPoolExecutor

CACHE=Path('parts')
CACHE.mkdir(exist_ok=True)
def part(key):
    path=CACHE/(key+'.npy')
    if path.exists():return
    for attempt in range(4):
        try:
            a=read_part(key)
            assert a.shape[:2]==(25,42)
            # Archive precipitation is in millimetres. Keep hundredths for aggregation.
            if not np.isfinite(a).any() and key.startswith('chunk_'):return
            assert np.nanmin(a)>=0 and np.nanmax(a)<300
            np.save(path,a)
            print(key,'saved',a.shape,flush=True)
            return
        except Exception as e:
            print(key,str(e)[:250],flush=True)
            if attempt==3:raise
            time.sleep(2**(attempt+1))

def fetch(keys):
    with ThreadPoolExecutor(5) as pool:
        list(pool.map(part,keys))

def chunk(d):
    return (d-date(1970,1,1)).days//21
if __name__=='__main__':
    first,last=map(int,sys.argv[1:3])
    if first==2026:
        import requests, xml.etree.ElementTree as ET
        from grid import BASE
        base,prefix=BASE.split('/data/')
        response=requests.get(base,params={'list-type':2,'prefix':'data/'+prefix+'chunk_'},timeout=30)
        response.raise_for_status()
        available={int(k.text.split('_')[-1].split('.')[0]) for k in ET.fromstring(response.content).findall('.//{*}Key')}
        end=min(max(available),chunk(date(2026,12,31)))
        keys=['chunk_'+str(i) for i in range(chunk(date(2026,1,1))-1,end+1)]
        for key in keys[-2:]:
            (CACHE/(key+'.npy')).unlink(missing_ok=True)
    else:
        keys=['year_'+str(i) for i in range(first,last+1)]
    fetch(keys)
