import requests, fsspec, xml.etree.ElementTree as ET
from omfiles import OmFileReader
base='https://openmeteo.s3.us-west-2.amazonaws.com/'
prefix='data/copernicus_era5/precipitation/'
r=requests.get(base,params={'list-type':2,'prefix':prefix},timeout=30)
r.raise_for_status()
keys=[k.text for k in ET.fromstring(r.content).findall('.//{*}Key')]
print(len(keys),keys[:4],keys[-4:])
for key in [keys[0],keys[-1],next((k for k in keys if '1991' in k),keys[len(keys)//2])]:
    print(key)
    with OmFileReader(fsspec.open(base+key,block_size=32768)) as f:
        print(f.shape,dir(f))
        print(f[0:1,0:1,...].shape)
