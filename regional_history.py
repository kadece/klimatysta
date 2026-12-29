import regions as r
import numpy as np,json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
years=range(1991,2026)
missing=[y for y in years if not (r.cache/f'{y}.npy').exists()]
print('Missing',missing,flush=True)
with ThreadPoolExecutor(4) as pool:
    for y,content in zip(missing,pool.map(r.download,missing)):
        np.save(r.cache/f'{y}.npy',r.reduce_year(y,content))
a=np.stack([np.load(r.cache/f'{y}.npy') for y in years],axis=1)
out=Path('archive')
out.mkdir(exist_ok=True)
for i,n in enumerate(r.borders):
    assert np.allclose(np.nanmean(a[i,:30],axis=0)*300,r.old[n]['norm'],atol=.00001)
    (out/f'province-{i}.json').write_text(json.dumps(a[i].round(5).tolist(),separators=(',',':')).replace('NaN','null'))
print(a.shape)
