import regions as r
import numpy as np,json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor,as_completed
# NOAA CPC Unified (dobowe sumy opadów) zaczyna się 1979-01-01 (precip.1978.nc nie istnieje).
START_YEAR=1979
NORM_YEAR=1991  # norma liczona z 30 lat 1991–2020
years=range(START_YEAR,2026)
missing=[y for y in years if not (r.cache/f'{y}.npy').exists()]
print('Missing',missing,flush=True)
def fetch(year):
    import requests,time
    for attempt in range(8):
        try:
            name=f'cpc_global_precip/precip.{year}.nc'
            if attempt%3==0:
                # Request the Polish bounding box before trying the global files.
                res=requests.get('https://psl.noaa.gov/thredds/ncss/grid/Datasets/'+name,
                    params=dict(var='precip',north=56,south=48,west=13,east=25,time='all',accept='netcdf'),timeout=(10,45))
            else:
                base=['https://downloads.psl.noaa.gov/Datasets/','https://psl.noaa.gov/thredds/fileServer/Datasets/'][attempt%3-1]
                res=requests.get(base+name,timeout=(15,90))
            res.raise_for_status()
            if res.content[:3] not in (b'CDF',b'\x89HD'):raise ValueError(year)
            return res.content
        except Exception as e:
            print(year,e,flush=True)
            if attempt==7:raise
            time.sleep(5)
with ThreadPoolExecutor(3) as pool:
    tasks={pool.submit(fetch,y):y for y in missing}
    for future in as_completed(tasks):
        y=tasks[future]
        content=future.result()
        np.save(r.cache/f'{y}.npy',r.reduce_year(y,content))
        del tasks[future]
a=np.stack([np.load(r.cache/f'{y}.npy') for y in years],axis=1)
out=Path('archive')
out.mkdir(exist_ok=True)
n0=NORM_YEAR-START_YEAR
for i,n in enumerate(r.borders):
    assert np.allclose(np.nanmean(a[i,n0:n0+30],axis=0)*300,r.old[n]['norm'],atol=.00001)
    (out/f'province-{i}.json').write_text(json.dumps(a[i].round(5).tolist(),separators=(',',':')).replace('NaN','null'))
print(a.shape)
