import regions as r
import numpy as np,json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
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
            url=['https://downloads.psl.noaa.gov/Datasets/','https://psl.noaa.gov/thredds/fileServer/Datasets/'][attempt%2]
            res=requests.get(url+f'cpc_global_precip/precip.{year}.nc',timeout=(15,180))
            res.raise_for_status()
            if res.content[:3] not in (b'CDF',b'\x89HD'):raise ValueError(year)
            return res.content
        except Exception as e:
            print(year,e,flush=True)
            if attempt==7:raise
            time.sleep(5)
with ThreadPoolExecutor(2) as pool:
    for y,content in zip(missing,pool.map(fetch,missing)):
        np.save(r.cache/f'{y}.npy',r.reduce_year(y,content))
a=np.stack([np.load(r.cache/f'{y}.npy') for y in years],axis=1)
out=Path('archive')
out.mkdir(exist_ok=True)
n0=NORM_YEAR-START_YEAR
for i,n in enumerate(r.borders):
    assert np.allclose(np.nanmean(a[i,n0:n0+30],axis=0)*300,r.old[n]['norm'],atol=.00001)
    (out/f'province-{i}.json').write_text(json.dumps(a[i].round(5).tolist(),separators=(',',':')).replace('NaN','null'))
print(a.shape)
