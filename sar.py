"""Dated VV backscatter views. Contrast is fixed across passes, without a water classifier."""
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import subprocess
import sys
from time import monotonic, time
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

import numpy as np
from PIL import Image
from satellite import SITES, utm_code

API = 'https://planetarycomputer.microsoft.com/api/'
STAC = API + 'stac/v1/'
COLLECTION = 'sentinel-1-rtc'
HOST = 'sentinel1euwestrtc.blob.core.windows.net'
DAY = 86_400_000


def _json(url, limit):
    with urlopen(Request(url, headers={'User-Agent': 'Radar-da-Viagem/1.0'}), timeout=7) as f:
        data = f.read(limit + 1)
    if len(data) > limit:
        raise ValueError('Oversized response')
    return json.loads(data)


def _allowed(href):
    u = urlsplit(href)
    return (u.scheme == 'https' and u.netloc == HOST and not u.fragment and not u.query
            and re.fullmatch(r'/sentinel1-grd-rtc/GRD/\d{4}/\d{1,2}/\d{1,2}/IW/[A-Z]{2}/'
                             r'S1[A-Z]_IW_[A-Z0-9_]+/measurement/iw-vv\.rtc\.tiff?', u.path))


def _scene(f, now):
    p, item = f['properties'], f['id']
    href = f['assets']['vv']['href']
    at = datetime.fromisoformat(p['datetime'].replace('Z', '+00:00'))
    if at.tzinfo is None:
        return None
    stamp = int(at.timestamp() * 1000)
    orbit, direction = int(p['sat:relative_orbit']), p['sat:orbit_state']
    if (not now - 45 * DAY <= stamp <= now or not 1 <= orbit <= 175
            or direction not in ('ascending', 'descending') or p['sar:instrument_mode'] != 'IW'
            or f['collection'] != COLLECTION or not _allowed(href)
            or not re.fullmatch(r'S1[A-Z]_IW_[A-Z0-9_]+_rtc', item)
            or '/' + item[:-4] + '_' not in href):
        return None
    return dict(at=stamp, orbit=orbit, href=href, track=(item[:3], orbit, direction, 'IW'),
                source=STAC + 'collections/' + COLLECTION + '/items/' + item)


def _catalog(point, now):
    x, y = point
    def iso(ms):
        return datetime.fromtimestamp(ms / 1000, timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    query = urlencode(dict(collections=COLLECTION, limit=20,
                           datetime=iso(now-45*DAY) + '/' + iso(now),
                           bbox=f'{x-.0002},{y-.0002},{x+.0002},{y+.0002}'))
    result = []
    for f in _json(STAC+'search?'+query, 1_000_000)['features']:
        try:
            scene = _scene(f, now)
            if scene:
                result.append(scene)
        except (KeyError, TypeError, ValueError, AttributeError):
            continue
    return sorted(result, key=lambda s: s['at'], reverse=True)


def _intensity(raw):
    # Gamma nought in linear power. Require complete coverage to avoid displaying
    # nodata, shadows or a partial swath as a dark (low backscatter) area.
    if raw.shape != (400, 400) or not np.all(np.isfinite(raw) & (raw > 0)):
        raise ValueError('Incomplete VV data')
    med = np.median(np.lib.stride_tricks.sliding_window_view(np.pad(raw, 1, 'edge'), (3, 3)),
                    axis=(-2, -1))
    db = 10 * np.log10(med)
    return np.clip(np.rint(255 * ((db + 18) / 18)), 0, 255).astype('uint8')


def _crop(src, point):
    from rasterio.transform import from_origin
    from rasterio.warp import Resampling, reproject, transform, transform_bounds
    from rasterio.windows import Window, from_bounds
    target = 'EPSG:'+str(utm_code(point[0]))
    if not src.crs or not src.crs.is_projected or not np.allclose(src.res, (10, 10)):
        raise ValueError('Unexpected grid')
    x, y = transform('EPSG:4326', target, [point[0]], [point[1]])
    x, y = x[0], y[0]
    bounds = transform_bounds(target, src.crs, x-2000, y-2000, x+2000, y+2000)
    box = from_bounds(*bounds, transform=src.transform)
    if not (380 <= box.width <= 470 and 380 <= box.height <= 470):
        raise ValueError('Wrong footprint')
    window = Window(int(box.col_off)-2, int(box.row_off)-2, int(box.width)+6, int(box.height)+6)
    if (min(window.col_off, window.row_off) < 0 or window.col_off + window.width > src.width
            or window.row_off + window.height > src.height):
        raise ValueError('Swath edge')
    field = src.read(1, window=window, masked=True).astype('float32').filled(np.nan)
    field[field <= 0] = np.nan
    vv = np.empty((400, 400), dtype='float32')
    reproject(field, vv, src_transform=src.window_transform(window), src_crs=src.crs,
              dst_crs=target, dst_transform=from_origin(x-2000, y+2000, 10, 10),
              src_nodata=np.nan, dst_nodata=np.nan, resampling=Resampling.bilinear)
    return _intensity(vv)


def _worker(href, point):
    # Only the isolated reader sees the short-lived signature. No signed URL
    # in command-line arguments, exceptions, logs, files or published metadata.
    import rasterio
    if not _allowed(href):
        raise ValueError('Unexpected host')
    signed = _json(API+'sas/v1/sign?'+urlencode({'href':href}), 20_000)['href']
    if not signed.startswith(href+'?'):
        raise ValueError('Unexpected response')
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_CONNECTTIMEOUT='4',
                      GDAL_HTTP_TIMEOUT='7', GDAL_HTTP_MAX_RETRY='0'):
        with rasterio.open('/vsicurl/'+signed) as src:
            return _crop(src, point)


def _fetch(site, point, out, scenes, deadline):
    frames, first, attempts = {}, None, 0
    for entry in scenes:
        if first and (first['track'] != entry['track'] or first['at'] - entry['at'] < DAY):
            continue
        left = deadline-monotonic()
        if left < 3 or attempts >= 4:
            break
        attempts += 1
        try:
            proc = subprocess.run([sys.executable, '-B', str(Path(__file__).resolve()), '--read'],
                                  input=json.dumps([entry['href'], point]).encode(),
                                  stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=min(18, left))
            if proc.returncode or len(proc.stdout) != 160_000:
                print(site, 'Sentinel-1 passagem indisponível', entry['at'], proc.returncode)
                continue
            frame = {key: entry[key] for key in ('at', 'orbit', 'source')}
            frame['file'] = f"{site}-sar-{entry['at']}.jpg"
            Image.frombytes('L', (400, 400), proc.stdout).save(out/frame['file'], quality=95)
            frames['prior' if first else 'latest'] = frame
            if first:
                break
            first = entry
        except (OSError, subprocess.TimeoutExpired):
            continue
    return frames


def fetch_sar(site, point, out):
    if SITES.get(site)!=tuple(point):
        return {}
    deadline = monotonic()+42
    try:
        scenes = _catalog(point, int(time()*1000))
        print(site, 'Sentinel-1 RTC', len(scenes), 'cenas compatíveis', flush=True)
        return _fetch(site, point, Path(out), scenes, deadline)
    except Exception as exc:
        print(site, 'Sentinel-1 indisponível', type(exc).__name__, flush=True)
        return {}


def test():
    from tempfile import TemporaryDirectory
    from unittest.mock import patch
    raw = np.full((400,400), 10**(-9/10), dtype='float32')
    raw[200,200] = 10
    display = _intensity(raw)
    assert 126 <= display.min() <= display.max() <= 129
    raw[200,200] = -32768
    try:
        _intensity(raw)
        raise AssertionError('Missing pixel passed validation')
    except ValueError:
        pass
    key = 'S1C_IW_GRDH_1SDV_20261219T091045_20261219T091110_010841_015B49'
    url = 'https://'+HOST+'/sentinel1-grd-rtc/GRD/2026/12/19/IW/DV/'+key+'_94DF/measurement/iw-vv.rtc.tiff'
    props = {'datetime':'2026-12-19T09:10:57.720658Z','sat:relative_orbit':100,
             'sat:orbit_state':'descending','sar:instrument_mode':'IW'}
    item = dict(collection=COLLECTION, id=key+'_rtc', properties=props, assets={'vv':{'href':url}})
    now = int(datetime(2026,12,20,tzinfo=timezone.utc).timestamp()*1000)
    first = _scene(item, now)
    assert first and not _scene(item, now-2*DAY) and not _scene(item, now+46*DAY)
    assert not _allowed(url+'?sample') and not _allowed(url.replace(HOST,'example.com'))
    last = dict(first, at=first['at']-12*DAY)
    scenes = [first, first, dict(first, track=('S1C',101,'descending','IW'), at=first['at']-DAY), last]
    with TemporaryDirectory() as d, patch('subprocess.run') as runner:
        runner.return_value = subprocess.CompletedProcess([], 0, display.tobytes())
        frames = _fetch('grande', (-47.78545,-19.98341), Path(d), scenes, monotonic()+30)
        assert frames['prior']['at'] == last['at'] and runner.call_count == 2
        assert 'href' not in json.dumps(frames)
        assert all((Path(d)/f['file']).exists() for f in frames.values())
    try:
        from rasterio.io import MemoryFile
        from rasterio.transform import from_origin
        from rasterio.warp import transform
    except ImportError:
        print('Teste da grade UTM depende do rasterio.')
    else:
        point = (-45.25003,-18.18861)
        xs,ys = transform('EPSG:4326','EPSG:32723',[point[0]],[point[1]])
        with MemoryFile() as mem:
            with mem.open(driver='GTiff',width=600,height=600,count=1,dtype='float32',crs='EPSG:32723',
                          transform=from_origin(xs[0]-3000,ys[0]+3000,10,10),nodata=-32768) as src:
                arr=np.full((600,600),.01,dtype='float32')
                arr[295:305,295:305]=1.1
                src.write(arr,1)
                crop=_crop(src,point)
                assert crop[199,199]==255 and np.sum(crop==255)==96
    print('Sentinel-1 VV, contraste fixo, cobertura e comparação da mesma órbita OK')


if __name__ == '__main__':
    if sys.argv[1:] == ['--read']:
        try:
            sys.stdout.buffer.write(_worker(*json.load(sys.stdin)).tobytes())
        except ValueError as exc:
            reasons = {'Incomplete VV data': 2, 'Unexpected grid': 3, 'Wrong footprint': 4,
                       'Swath edge': 5, 'Unexpected response': 6}
            sys.exit(reasons.get(str(exc), 1))
        except Exception:
            sys.exit(1)
    elif sys.argv[1:] == ['--test']:
        test()
