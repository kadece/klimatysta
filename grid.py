"""Read only the Polish latitude strips from the Open-Meteo public ERA5 archive."""
import fsspec, time, numpy as np
from omfiles import OmFileReader

BASE='https://openmeteo.s3.us-west-2.amazonaws.com/data/copernicus_era5/precipitation/'
def read_part(key,field="precipitation"):
    backend=fsspec.open(BASE.replace("/precipitation/","/"+field+"/")+key+'.om',skip_instance_cache=True)
    # omfiles uses the fsspec keyword 'path', HTTPFileSystem expects 'url'.
    read=backend.fs.cat_file
    spans=[]
    size=backend.fs.size(backend.path)
    def cached(path,start,end):
        for offset,buf in reversed(spans):
            if offset<=start and end<=offset+len(buf):
                return buf[start-offset:end-offset]
        length=196608 if key.startswith("year") else 32768
        buf=read(path,start=start,end=min(size,max(end,start+length)))
        spans.append((start,buf))
        return buf[:end-start]
    backend.fs.cat_file=cached
    with OmFileReader(backend) as f:
        print(key,f.shape,flush=True)
        if len(f.shape)==2:
            assert f.shape[0]==721*1440
            return np.stack([f[1440*y+776:1440*y+818,:] for y in range(556,581)])
        assert f.shape[:2]==(721,1440)
        return f[556:581,776:818,:]

