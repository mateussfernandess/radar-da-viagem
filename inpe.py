"""Small historical WPM panchromatic references. No interpolation of missing pixels."""
from datetime import datetime
import json
import re
from time import time
from urllib.parse import urlencode, urlsplit
import numpy as np
from PIL import Image
from satellite import SITES, get, utm_code

STAC = 'https://data.inpe.br/bdc/stac/v1'
COLLECTION = 'CB4A-WPM-L4-DN-1'
AWS = 'https://brazil-eosats.s3.us-west-2.amazonaws.com/CBERS4A/WPM/'


def scenes(items, now):
    available=[]
    for f in items:
        try:
            name = f['id']
            m = re.fullmatch(r'CBERS_4A_WPM_(\d{8})_(\d{3})_(\d{3})_L4', name)
            dt = datetime.fromisoformat(f['properties']['datetime'].replace('Z','+00:00'))
            at = int(dt.timestamp()*1000)
            href = f['assets']['BAND0']['href']
            if (not m or not dt.tzinfo or not 0<=now-at<3653*86400000 or f['collection']!=COLLECTION
                    or m[1]!=dt.strftime('%Y%m%d') or not href.endswith('/'+name+'_BAND0.tif')
                    or not re.fullmatch(r'https://data\.inpe\.br/bdc/data/CB4A-WPM-L4-DN/[\w./-]+',href)
                    or '..' in href):
                continue
            mirror = f'{AWS}{m[2]}/{m[3]}/{name}/{name}_BAND0.tif'
            available.append((at,name,href,mirror))
        except (KeyError,ValueError,TypeError,AttributeError):
            pass
    return sorted(available,reverse=True)


def contrast(a):
    if a.shape!=(250,250) or not np.all(np.isfinite(a) & (a>0)):
        raise ValueError('missing pixels')
    lo,hi=np.percentile(a,[1,99])
    if hi-lo<10:
        raise ValueError('flat image')
    return np.clip((a.astype('float32')-lo)*245/(hi-lo)+5,0,255).astype('uint8')


def crop_pan(href,point):
    import rasterio as rio
    from rasterio.windows import Window
    from rasterio.warp import transform
    with rio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_TIMEOUT='45',
                 GDAL_HTTP_CONNECTTIMEOUT='5',GDAL_HTTP_MAX_RETRY='0',
                 CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',GDAL_HTTP_MULTIRANGE='SERIAL'):
        with rio.open('/vsicurl/'+href,driver='GTiff') as src:
            # WGS84 / SIRGAS 2000 in the local or adjacent UTM zone.
            epsg = src.crs.to_epsg() if src.crs else None
            zone = utm_code(point[0])-32700
            if (epsg not in {base+z for base in (32700,31960) for z in (zone-1,zone,zone+1)}
                    or src.count!=1
                    or not np.allclose((src.transform.a,src.transform.b,src.transform.d,src.transform.e),
                                       (2,0,0,-2)) or src.width>65000):
                raise ValueError('unexpected grid')
            x,y=transform('EPSG:4326',src.crs,[point[0]],[point[1]])
            col,row=~src.transform*(x[0],y[0])
            a=src.read(1,window=Window(round(col)-125,round(row)-125,250,250),masked=True)
            return contrast(a.filled(0))


def fetch_inpe(site,point,out,old=None):
    if SITES.get(site)!=tuple(point):
        return None
    x,y=point
    args=urlencode(dict(collections=COLLECTION,bbox=f'{x-.0002},{y-.0002},{x+.0002},{y+.0002}',limit=20))
    items=json.loads(get(STAC+'/search?'+args,6_000_000))['features']
    for at,name,original,mirror in scenes(items,int(time()*1000))[:2]:
        if old and old['at']>=at:
            return old
        # Before Mar 2022, these scenes are available only at INPE.
        for href in ([mirror,original] if at>=1648339200000 else [original]):
            try:
                pixels=crop_pan(href,point)
                fname=f'{site}-inpe-{at}.jpg'
                Image.fromarray(pixels).save(out/fname,quality=96)
                return dict(at=at,file=fname,mode='pan',mirror=href==mirror,
                            source=f'{STAC}/collections/{COLLECTION}/items/{name}')
            except Exception as exc:
                print('SAT3',site,name,urlsplit(href).hostname,type(exc).__name__,flush=True)
    return None


def test():
    name='CBERS_4A_WPM_20260308_215_141_L4'
    url='https://data.inpe.br/bdc/data/CB4A-WPM-L4-DN/2026_03/'+name+'_BAND0.tif'
    item=dict(id=name,properties={'datetime':'2026-03-08T13:37:45Z'},collection=COLLECTION,
              assets={'BAND0':{'href':url}})
    assert scenes([item],1797790000000)[0][-1]==AWS+'215/141/'+name+'/'+name+'_BAND0.tif'
    assert not scenes([item],1000)
    item['assets']['BAND0']['href']=url.replace('data.inpe.br','example.org')
    assert not scenes([item],1797790000000)
    a=np.tile(np.arange(100,350),(250,1))
    assert contrast(a).shape==(250,250)
    a[75,81]=0
    try:
        contrast(a)
        raise AssertionError()
    except ValueError:
        pass
    print('INPE catálogo, data, contraste e pixels ausentes OK')
