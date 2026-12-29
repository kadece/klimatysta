import requests,xml.etree.ElementTree as ET
from grid import BASE
bucket=BASE.split('/data/')[0]
def listing(prefix):
    r=requests.get(bucket,params={'list-type':2,'prefix':'data/'+prefix,'delimiter':'/'},timeout=35)
    r.raise_for_status()
    root=ET.fromstring(r.content)
    return [k.text.split('data/')[1] for k in root.findall('.//{*}Prefix')+root.findall('.//{*}Key')]
for p in listing(''):
    if 'era5' in p and p.endswith('/'):
        print(p,flush=True)
        for q in listing(p):
            if 'snow' in q and q.endswith('/'):
                keys=listing(q)
                print(q,len(keys),keys[:2],keys[-4:],flush=True)
