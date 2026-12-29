"""Area-weighted daily estimates over Polish voivodeships, NOAA CPC Unified."""
import sys, json, calendar, time, datetime as dt
from pathlib import Path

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
            if (year==2026 and attempt==0) or attempt==2:
                response=requests.get('https://psl.noaa.gov/thredds/ncss/grid/Datasets/cpc_global_precip/'+filename,
                    params=dict(var='precip',north=56,south=48,west=13,east=25,time='all',accept='netcdf'),timeout=(7,15))
            else:
                response=requests.get('https://downloads.psl.noaa.gov/Datasets/cpc_global_precip/'+filename,timeout=(12,60))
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
    assert n
    if year==2026:
        assert coverage.min()>.84,(year,coverage.min(),coverage.argmin())
    # Keep missing historical days separate from dry days.
    result=(np.where(valid,values,0)[:n] @ grid[2].T)/np.where(coverage>.84,coverage,np.nan)
    if np.isnan(result).any():
        print('Missing dates:',[str(dates[i]) for i in np.where(np.isnan(result).any(axis=1))[0]])
    if year!=2026:
        assert n==365+calendar.isleap(year)
        if n==366:
            result[58]+=result[59]
            result=np.delete(result,59,axis=0)
    return result.T

cache=Path('daily')
cache.mkdir(exist_ok=True)
def prepare(year):
    f=cache/f'{year}.npy'
    if year==2026 or not f.exists():
        values=reduce_year(year,download(year))
        np.save(f,values)

def build():
    rain=np.load(cache/'2026.npy')
    if old and list(old)==list(borders):
        assert rain.shape[1]>=len(next(iter(old.values()))['rain'])
        norm=np.array([v['norm'] for v in old.values()])
        count=np.array([v['years'] for v in old.values()])
    else:
        series=np.stack([np.load(cache/f'{y}.npy') for y in range(1991,2021)])
        count=np.isfinite(series).sum(axis=0)
        assert count.min()>=25,count.min()
        norm=np.nanmean(series,axis=0)*300
    assert norm.shape==(16,365) and rain.shape[0]==16
    data={name:dict(years=count[i].tolist(),rain=rain[i].round(5).tolist(),norm=norm[i].round(5).tolist()) for i,name in enumerate(borders)}
    output.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n')

if __name__=='__main__':
    if len(sys.argv)==3:
        for year in range(int(sys.argv[1]),int(sys.argv[2])+1):
            prepare(year)
    else:
        if len(sys.argv)==1:
            prepare(2026)
            if not old:
                for year in range(1991,2021):
                    prepare(year)
        build()
