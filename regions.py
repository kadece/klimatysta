"""Area-weighted daily estimates over Polish voivodeships, NOAA CPC Unified."""
import json, calendar, time, datetime as dt
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import requests
from netCDF4 import Dataset, num2date
from shapely.geometry import MultiPolygon, Polygon, box
from shapely.ops import transform
from pyproj import Transformer

borders=json.loads(Path('borders.json').read_text())
output=Path('regions.json')
old=json.loads(output.read_text()) if output.exists() else {}
project=Transformer.from_crs(4326,3035,always_xy=True).transform
def area(shape):
    return transform(project,shape).area

def weights(lat,lon):
    cells=[box(x-.25,y-.25,x+.25,y+.25) for y in lat for x in lon]
    rows=[]
    for name,parts in borders.items():
        region=MultiPolygon([Polygon(p[0],p[1:]) for p in parts]).buffer(0)
        row=np.array([area(region.intersection(cell)) for cell in cells])
        assert .995 < row.sum()/area(region) < 1.005, name
        rows.append(row/row.sum())
    return np.array(rows)

def download(year):
    filename=f'precip.{year}.nc'
    for attempt in range(4):
        try:
            if attempt<3:
                response=requests.get('https://psl.noaa.gov/thredds/ncss/grid/Datasets/cpc_global_precip/'+filename,
                    params=dict(var='precip',north=56,south=48,west=13,east=25,time='all',accept='netcdf'),timeout=55)
            else:
                response=requests.get('https://downloads.psl.noaa.gov/Datasets/cpc_global_precip/'+filename,timeout=100)
            response.raise_for_status()
            if response.content[:3] not in (b'CDF',b'\x89HD'):
                raise ValueError(response.content[:150])
            print(year,len(response.content),flush=True)
            return response.content
        except Exception as e:
            print(year,e,flush=True)
            if attempt==3: raise
            time.sleep(3*(attempt+1))

grid=None
def reduce_year(year,content):
    global grid
    with Dataset('grid.nc',memory=content) as ds:
        lat,lon=ds['lat'][:],ds['lon'][:]
        iy,ix=(lat>48)&(lat<56),(lon>13)&(lon<25)
        lat,lon=lat[iy],lon[ix]
        if grid is None:
            grid=(lat,lon,weights(lat,lon))
        assert np.array_equal(grid[0],lat) and np.array_equal(grid[1],lon)
        t=ds['time']
        dates=num2date(t[:],t.units)
        assert all((d.year,d.month,d.day)==(dt.date(year,1,1)+dt.timedelta(days=i)).timetuple()[:3] for i,d in enumerate(dates))
        values=ds['precip'][:,iy,ix].astype(float).filled(np.nan).reshape(len(dates),-1)
    valid=np.isfinite(values)&(values>=0)
    coverage=valid @ grid[2].T
    print(year,values.shape,coverage[0].min(),flush=True)
    if year==2026:
        while len(coverage) and coverage[-1].max()==0: coverage=coverage[:-1]
    n=len(coverage)
    assert n and coverage.min()>.84,(year,coverage.min(),coverage.argmin())
    result=(np.where(valid,values,0)[:n] @ grid[2].T)/coverage
    if year!=2026:
        assert n==365+calendar.isleap(year)
        if n==366:
            result[58]+=result[59]
            result=np.delete(result,59,axis=0)
    return result.T

rain=reduce_year(2026,download(2026))
if old and list(old)==list(borders):
    assert rain.shape[1]>=len(next(iter(old.values()))['rain'])
    norm=np.array([v['norm'] for v in old.values()])
else:
    years=range(1991,2021)
    with ThreadPoolExecutor(3) as pool:
        norm=sum(reduce_year(y,content) for y,content in zip(years,pool.map(download,years)))*10
data={name:dict(rain=rain[i].round(5).tolist(),norm=norm[i].round(5).tolist()) for i,name in enumerate(borders)}
output.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
