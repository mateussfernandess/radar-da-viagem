"""Validação manual de catálogos para as duas travessias."""
from satellite import *
from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError
API = 'https://data.inpe.br/bdc/stac/v1'
PC = 'https://planetarycomputer.microsoft.com/api/'
S = 'https://stac.scitekno.com.br/v100'
AWS = 'https://brazil-eosats.s3.us-west-2.amazonaws.com/'
def peek(url):
    try:
        r = Request(url,headers={'Range':'bytes=0-95'})
        with urlopen(r,timeout=9) as s:
            return str((s.status,s.read(6).hex()))
    except HTTPError as e:
        return 'HTTP '+str(e.code)
    except Exception as e:
        return type(e).__name__
def query(spec):
    server, col, site=spec
    x,y=SITES[site]
    msg = [server,col,site]
    try:
        args=dict(bbox=f'{x-.0002},{y-.0002},{x+.0002},{y+.0002}',limit=20)
        if col: args['collections']=col
        js=json.loads(get(server+'/search?'+urlencode(args),6000000))
        fs=js.get('features',[])
        msg.extend([len(fs),[f['id'] for f in fs[:5]]])
        if not fs: msg.append(str(js)[:150])
        if fs:
            f=next((f for f in fs if 'WPM' in f['id']),fs[0])
            assets=f['assets']
            msg.extend([list(assets)[:15], f['properties']['datetime'],f['properties'].get('eo:cloud_cover')])
            key=next((k for k in ['tci','rgb','BAND0','Gamma0_VV','vv','pan','B0','band0'] if k in assets),next(iter(assets)))
            href=assets[key]['href'].split('?')[0]
            msg.append(href)
            if server==PC+'stac/v1' and href.startswith('https://') and urlsplit(href).netloc.endswith('.blob.core.windows.net'):
                signed=json.loads(get(PC+'sas/v1/sign?'+urlencode({'href':href})))['href']
                msg.append(peek(signed))
            if server==API and urlsplit(href).netloc.endswith('.inpe.br'):
                msg.append(peek(href))
                if 'WPM' in col:
                    msg.append(peek(AWS+'CBERS4A/WPM/'+f['id'].split('_')[3]+'/'+f['id'].split('_')[4]+'/'+f['id']+'/'+f['id']+'_BAND0.tif'))
            if href.startswith('s3://sentinel-s1-l1c/'):
                msg.append(peek(href.replace('s3://sentinel-s1-l1c/','https://sentinel-s1-l1c.s3.eu-central-1.amazonaws.com/')))
            if href.startswith('s3://brazil-eosats/'):
                msg.append(peek(href.replace('s3://brazil-eosats/',AWS)))
    except HTTPError as e:
        msg.extend([e.code,e.read(140) if server!=PC+'stac/v1' else ''])
    except Exception as e:
        msg.append(type(e).__name__)
    print('FONTE',msg)
with ThreadPoolExecutor(4) as pool:
    list(pool.map(query,[(s,c,k) for s,c in [(API,'CB4A-WPM-L4-DN-1'),(API,'CB4A-WPM-PCA-FUSED-1'),(API,'sentinel-1-rtc-1'),(PC+'stac/v1','sentinel-1-rtc'),(EARTH,'sentinel-1-grd'),(S,'')] for k in SITES]))
try:
    g=get('https://geoserver.gfm.eodc.eu/geoserver/gfm/wms?service=WMS&version=1.1.1&request=GetCapabilities',10000000)
    print('FONTE GFM',re.findall(b'<Name>([^<]+)</Name>',g)[:75])
except Exception as e:
    print('FONTE GFM',str(e)[:100])
for u in ['https://br-eo-stac-1-0-0.s3.us-west-2.amazonaws.com/catalog.json',AWS+'?list-type=2&delimiter=/&max-keys=6',AWS+'?list-type=2&prefix=CBERS4A/WPM/&max-keys=2']:
    try:
        print('FONTE',get(u)[:1700])
    except Exception as e:
        print('FONTE',str(e)[:100])
