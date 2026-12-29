"""Read only the Polish latitude strips from the Open-Meteo public ERA5 archive."""
import fsspec, time, numpy as np
from omfiles import OmFileReader

BASE='https://openmeteo.s3.us-west-2.amazonaws.com/data/copernicus_era5/precipitation/'
def read_part(key):
    backend=fsspec.open(BASE+key+'.om',skip_instance_cache=True)
    # omfiles uses the fsspec keyword 'path', HTTPFileSystem expects 'url'.
    read=backend.fs.cat_file
    backend.fs.cat_file=lambda path,**kw:read(path,**kw)
    with OmFileReader(backend) as f:
        print(key,f.shape,flush=True)
        if len(f.shape)==2:
            assert f.shape[0]==721*1440
            return np.stack([f[1440*y+776:1440*y+818,:] for y in range(556,581)])
        assert f.shape[:2]==(721,1440)
        return f[556:581,776:818,:]

if __name__=='__main__':
    for key in ['chunk_990','year_1991']:
        start=time.time()
        a=read_part(key)
        print(a.shape,np.nanmean(a),np.nanmax(a),time.time()-start)
