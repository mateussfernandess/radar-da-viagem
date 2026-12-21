"""Small, dated satellite cutouts. Optional stage, independent of the weather index."""
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sys
from time import time, monotonic
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
import numpy as np
from PIL import Image

DAY = 86_400_000
OUT = Path('public/satellite')
PREVIOUS = 'https://mateussfernandess.github.io/radar-da-viagem/satellite/'
route = json.loads((Path(__file__).resolve().parent/'public/route.json').read_text(encoding='utf-8'))


def route_sites(geo):
    result = {}
    for key, value in geo.get('sites', {}).items():
        idx = value['idx']
        if not re.fullmatch('[a-z][a-z0-9]{1,24}', key) or type(idx) is not int or idx < 0:
            raise ValueError('invalid site')
        lon, lat = geo['coordinates'][idx]
        if not (-52 < lon < -42 and -25 < lat < -15):
            raise ValueError('site outside route corridor')
        result[key] = (lon, lat)
    return result


def utm_code(lon):
    # All sites are in the Southern Hemisphere. Use each point's local WGS 84 zone.
    return 32701+int((lon+180)//6)


SITES = route_sites(route)
BUCKETS = ('e84-earth-search-sentinel-data', 'sentinel-cogs')
NOW = int(time()*1000)
EARTH = 'https://earth-search.aws.element84.com/v1'
LIMIT = 58
LOOKBACK = 150  # keep searching for a reference if the wet season hides a crossing


def get(url, cap=4_000_000):
    with urlopen(Request(url, headers={'User-Agent': 'Radar-da-Viagem/1.0'}), timeout=8) as f:
        data = f.read(cap+1)
        if len(data) > cap:
            raise ValueError('response too large')
        return data


def object_url(href):
    u = urlsplit(href)
    for bucket in BUCKETS:
        if (u.scheme == 's3' and u.netloc == bucket) or (u.scheme == 'https' and
                u.netloc in (bucket+'.s3.amazonaws.com', bucket+'.s3.us-west-2.amazonaws.com')):
            if re.fullmatch(r'/[A-Za-z0-9/_.+-]+\.tif', u.path, re.I) and '..' not in u.path:
                return 'https://'+bucket+'.s3.us-west-2.amazonaws.com'+u.path
    raise ValueError('unexpected imagery URL')


def list_scenes(point, collection):
    lon, lat = point
    def iso(t):
        return datetime.fromtimestamp(t/1000, timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    query = urlencode(dict(collections=collection, limit=86,
                           bbox=','.join(map(str,[lon-.0002,lat-.0002,lon+.0002,lat+.0002])),
                           datetime=iso(NOW-LOOKBACK*DAY)+'/'+iso(NOW)))
    items = json.loads(get(EARTH+'/search?'+query, 10_000_000))['features']
    scenes = []
    for f in items:
        try:
            at = int(datetime.fromisoformat(f['properties']['datetime'].replace('Z','+00:00')).timestamp()*1000)
            if NOW-LOOKBACK*DAY < at <= NOW and f['collection']==collection:
                scenes.append((at,f['id'],object_url(f['assets']['visual']['href']),object_url(f['assets']['scl']['href'])))
        except (KeyError, ValueError, TypeError):
            continue
    print(collection, len(items), 'itens,', len(scenes), 'cenas utilizáveis', flush=True)
    return sorted(scenes, reverse=True)


def crop(url, point, mask=False):
    import rasterio
    from rasterio.windows import Window
    from rasterio.warp import transform
    size = 200 if mask else 400
    step = 4000/size
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_TIMEOUT='8',
                      GDAL_HTTP_CONNECTTIMEOUT='4', GDAL_HTTP_MAX_RETRY='0',
                      CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif,.TIF'):
        with rasterio.open('/vsicurl/'+url) as src:
            if src.crs is None or not src.crs.is_projected or not np.allclose(src.res,(step,step)):
                raise ValueError('unexpected image resolution')
            x,y = transform('EPSG:4326',src.crs,[point[0]],[point[1]])
            col,row = ~src.transform*(x[0],y[0])
            r,c = round(row)-size//2,round(col)-size//2
            if min(r,c)<0 or r+size>src.height or c+size>src.width:
                raise ValueError('tile edge')
            return src.read(1 if mask else [1,2,3],window=Window(c,r,size,size))


def quality(scl):
    # SCL codes are classifications, not observed water levels. Quality is local.
    if scl.shape != (200,200) or np.mean(scl<2)>.05 or np.any(scl[98:102,98:102]<2):
        raise ValueError('incomplete coverage')
    blocked = np.isin(scl, (3,8,9,10))
    return round(float(blocked.mean())*100,1), bool(blocked[95:105,95:105].any())


def optical(site, point, deadline):
    result = {}
    for collection in ['sentinel-2-c1-l2a','sentinel-2-l2a']:
        try:
            scenes = list_scenes(point,collection)
        except Exception as exc:
            print(site, 'catálogo', str(exc)[:175])
            continue
        days = set()
        failures = 0
        for at, key, visual, labels in scenes:
            if monotonic() > deadline or len(days)>=39 or failures>=4:
                break
            if at//DAY in days:
                continue
            try:
                obscured, center = quality(crop(labels,point,True))
                usable = obscured<=25 and not center
                if result and not usable:
                    days.add(at//DAY)
                    continue
                rgb = crop(visual,point)
                if rgb.dtype!=np.uint8 or rgb.shape!=(3,400,400) or np.mean(rgb.max(axis=0)==0)>.06:
                    raise ValueError('incomplete RGB image')
                fname = f'{site}-{at}.jpg'
                Image.fromarray(rgb.transpose(1,2,0)).save(OUT/fname,quality=93,subsampling=0)
                scene = {'at':at,'file':fname,'obscured':obscured,'center':center,
                         'source':EARTH+'/collections/'+collection+'/items/'+key}
                print(site, key, 'nuvem/sombra', obscured, 'centro coberto', center, flush=True)
                days.add(at//DAY)
                if not result:
                    result['latest']=scene
                if usable:
                    result['clear']=scene
                    break
            except Exception as exc:
                failures += 1
                print(site,key,'recorte indisponível',str(exc)[:175],flush=True)
        if result:
            break
    if result:
        result['checked']=int(time()*1000)
    return result


def previous(site):
    # Retain acquisition dates. Reuse small public JPEGs, never entire scenes.
    rec = json.loads(get(PREVIOUS+'bridges.json', 50000))['sites'][site]
    if tuple(rec['point'])!=SITES[site]:
        return {}
    old = {}
    for kind in ('latest','clear'):
        frame = rec.get(kind)
        if not frame or not NOW-LOOKBACK*DAY <= frame['at'] <= NOW:
            continue
        name = frame['file']
        if name != f"{site}-{int(frame['at'])}.jpg":
            continue
        if not (OUT/name).exists():
            raw = get(PREVIOUS+name,500000)
            if not raw.startswith(b'\xff\xd8') or not raw.endswith(b'\xff\xd9'):
                continue
            (OUT/name).write_bytes(raw)
        old[kind] = frame
    if 'latest' in old and 'checked' in rec and 0<=NOW-rec['checked']<DAY and rec.get('lookback')==LOOKBACK:
        old['checked']=rec['checked']
    return old


def acquire():
    OUT.mkdir(exist_ok=True)
    records={key:{'point':p,'lookback':LOOKBACK} for key,p in SITES.items()}
    def save():
        temp=OUT/'bridges.tmp'
        temp.write_text(json.dumps({'v':1,'sites':records},separators=(',',':')),encoding='utf-8')
        temp.replace(OUT/'bridges.json')
    try:
        from goes_bridge import fetch_goes
        for site,frame in fetch_goes(SITES,OUT).items():
            if 0<=int(time()*1000)-frame['at']<=5400000:
                records[site]['goes']=frame
                print(site,'GOES-19',frame['at'],flush=True)
    except Exception as exc:
        print('GOES-19 indisponível',str(exc)[:200],flush=True)
    save()
    for site,point in SITES.items():
        try:
            old=previous(site)
        except Exception as exc:
            print(site,'sem arquivo anterior',str(exc)[:150])
            old={}
        records[site].update(old)
        save()
        if NOW-old.get('checked',0)<6*3600000:
            print(site,'Sentinel-2 reutilizado com data de captura original')
            continue
        try:
            recent=optical(site,point,monotonic()+LIMIT)
            if recent and recent['latest']['at']>=old.get('latest',{}).get('at',0):
                records[site].update(recent)
                save()
        except Exception as exc:
            print(site,'sem atualização óptica',str(exc)[:180])
    for k,r in records.items():
        print('SAT',k,sorted(r.keys()),flush=True)


def test():
    assert set(SITES)=={'grande','francisco'} and len(set(SITES.values()))==len(SITES)
    assert utm_code(-48.1)==32722 and utm_code(-47.79)==32723
    for key,point in SITES.items():
        assert tuple(route['coordinates'][route['sites'][key]['idx']])==point
        assert utm_code(point[0]) in (32722,32723)
    assert object_url('s3://sentinel-cogs/21/K/test.tif').startswith('https://sentinel-cogs.s3.')
    for invalid in ['s3://wrong/test.tif','http://example.org/test.tif','s3://sentinel-cogs/../x.tif']:
        try:
            object_url(invalid)
            raise AssertionError()
        except ValueError:
            pass
    m=np.full((200,200),4,dtype='uint8')
    assert quality(m)==(0,False)
    m[:100,:]=9
    assert quality(m)==(50,True)
    m[100,100]=0
    try:
        quality(m)
        raise AssertionError()
    except ValueError:
        pass
    print('Coordenadas, origem e máscara de nuvens do Sentinel-2 OK')


if __name__=='__main__':
    test()
    if '--test' not in sys.argv:
        acquire()

