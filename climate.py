import requests,xml.etree.ElementTree as ET
from grid import BASE
bucket=BASE.split('/data/')[0]
def listing(prefix):
    r=requests.get(bucket,params={'list-type':2,'prefix':'data/copernicus_era5/'+prefix,'delimiter':'/'},timeout=35)
    r.raise_for_status()
    root=ET.fromstring(r.content)
    return [k.text.split('copernicus_era5/')[1] for k in root.findall('.//{*}Prefix')+root.findall('.//{*}Key')]
if __name__=='__main__':
    names=listing('')
    print(names)
    for name in names:
        if name.endswith('/') and any(v in name for v in ['direct','wind','sunshine','temperature_2m']):
            keys=listing(name)
            print(name,len(keys),keys[:1],keys[-1:])
