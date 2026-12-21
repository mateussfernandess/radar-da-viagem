"""Dated Copernicus EMS flood classifications for the monitored crossings.

The 20 m cells describe the surrounding land, never road or bridge status.
Source: https://stac.eodc.eu/api/v1/collections/GFM
"""
from datetime import datetime, timezone
import json
import re
import sys
from time import monotonic, time
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

import numpy as np
from PIL import Image
from satellite import SITES, utm_code

API = 'https://stac.eodc.eu/api/v1'
ITEMS = API + '/collections/GFM/items/'
LAYERS = ('ensemble_flood_extent', 'reference_water_mask', 'exclusion_mask')
DAY = 86_400_000
SIZE = 200  # 4 km square, 20 m cells
PALETTE = np.array([
    [13, 25, 38],     # sem dados
    [98, 87, 105],    # área excluída
    [38, 63, 76],     # sem indicação de água
    [64, 190, 228],   # água de referência, incluindo sazonal
    [255, 172, 82],   # possível inundação
], dtype=np.uint8)


class _Direct(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def _asset(url):
    u = urlsplit(url)
    if (u.scheme != 'https' or u.netloc != 'data.eodc.eu' or u.query or u.fragment
            or '..' in u.path or not re.fullmatch(r'/collections/[a-zA-Z0-9_./+-]+\.tif', u.path, re.I)):
        raise ValueError('asset')
    return 'https://data.eodc.eu' + u.path


def _scenes(features, now):
    candidates = {}
    for item in features:
        try:
            key = item['id']
            if item['collection'] != 'GFM' or not re.fullmatch(r'[a-zA-Z0-9_+-]{1,220}', key):
                continue
            props = item['properties']
            stamp = props.get('datetime') or props['start_datetime']
            d = datetime.fromisoformat(stamp.replace('Z', '+00:00'))
            if d.tzinfo is None:
                continue
            at = int(d.timestamp()*1000)
            if not 0 <= now-at <= 40*DAY:
                continue
            layers = tuple(_asset(item['assets'][name]['href']) for name in LAYERS)
            if len(set(layers)) == len(LAYERS):
                candidates[(at, key)] = layers
        except (KeyError, AttributeError, TypeError, ValueError, OverflowError):
            continue
    return [(at, key, candidates[at, key]) for at, key in sorted(candidates, reverse=True)[:8]]


def _search(point, now):
    lon, lat = point
    def iso(t):
        return datetime.fromtimestamp(t/1000, timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    query = urlencode(dict(collections='GFM', limit=30, datetime=iso(now-40*DAY)+'/'+iso(now),
                           bbox=','.join(str(v) for v in (lon-.0001, lat-.0001, lon+.0001, lat+.0001))))
    req = Request(API + '/search?' + query, headers={'User-Agent': 'Radar-da-Viagem/1.0'})
    with build_opener(_Direct()).open(req, timeout=6) as response:
        data = response.read(3_000_001)
    if len(data) > 3_000_000:
        raise ValueError('catalog')
    items = json.loads(data)['features']
    scenes = _scenes(items, now)
    print('GFM', len(items), 'itens,', len(scenes), 'candidatos', flush=True)
    return scenes


def _grid(point):
    from rasterio.transform import from_origin
    from rasterio.warp import transform
    zone = 'EPSG:'+str(utm_code(point[0]))
    x, y = transform('EPSG:4326', zone, [point[0]], [point[1]])
    return zone, from_origin(x[0]-2000, y[0]+2000, 20, 20)


def _warp(src, grid):
    from rasterio.enums import Resampling
    from rasterio.vrt import WarpedVRT
    if (src.count != 1 or src.crs is None or not src.crs.is_projected
            or not np.allclose(src.res, (20, 20), atol=.01)):
        raise ValueError('grid')
    # Equi7 tiles must be resampled to the exact same UTM footprint for each layer.
    with WarpedVRT(src, crs=grid[0], transform=grid[1], width=SIZE, height=SIZE,
                   resampling=Resampling.nearest, src_nodata=255, nodata=255) as vrt:
        return vrt.read(1)


def _read(url, grid, deadline):
    import rasterio
    remaining = int(deadline-monotonic())
    if remaining < 1:
        raise TimeoutError()
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MAX_RETRY='0',
                      CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif,.TIF',
                      GDAL_HTTP_CONNECTTIMEOUT='3', GDAL_HTTP_TIMEOUT=str(min(5, remaining))):
        with rasterio.open('/vsicurl/' + _asset(url), driver='GTiff') as src:
            return _warp(src, grid)


def _classify(flood, reference, exclusion):
    if any(a.shape != (SIZE, SIZE) for a in (flood, reference, exclusion)):
        raise ValueError('shape')
    blocked = exclusion == 1
    valid = (exclusion == 0) & np.isin(flood, (0, 1)) & np.isin(reference, (0, 1))
    # Unknown or uncovered pixels must never look like a negative detection.
    labels = np.zeros(valid.shape, dtype=np.uint8)
    labels[blocked] = 1
    labels[valid] = 2
    labels[valid & (reference == 1)] = 3
    labels[valid & (flood == 1)] = 4
    covered = valid | blocked
    if not valid.any() or not covered[95:105, 95:105].any():
        raise ValueError('coverage')
    coverage = round(float(valid.mean())*100, 1)
    excluded = min(round(float(blocked.mean())*100, 1), round(100-coverage, 1))
    return Image.fromarray(PALETTE[labels]), coverage, excluded


def fetch_gfm(site, point, out):
    """Return a frame or None. Never infer missing flood observations or log remote URLs."""
    if SITES.get(site)!=tuple(point):
        return None
    deadline = monotonic()+24
    try:
        scenes = _search(point, int(time()*1000))
        grid = _grid(point)
    except Exception as exc:
        print(site, 'GFM catálogo indisponível', type(exc).__name__, getattr(exc, 'code', ''), flush=True)
        return None
    for at, key, layers in scenes:
        if monotonic() >= deadline:
            break
        step = 'raster'
        try:
            arrays = []
            for step, url in zip(LAYERS, layers):
                a = _read(url, grid, deadline)
                if not arrays and not np.isin(a, (0, 1)).any():
                    raise ValueError('nodata')
                arrays.append(a)
            step = 'coverage'
            image, coverage, excluded = _classify(*arrays)
            name = f'{site}-gfm-{at}.png'
            step = 'PNG'
            image.save(out/name, format='PNG')
            print(site, 'GFM', at, 'cobertura', coverage, 'exclusão', excluded, flush=True)
            return dict(at=at, file=name, source=ITEMS+key, coverage=coverage, excluded=excluded)
        except Exception as exc:
            print(site, 'GFM', at, step, type(exc).__name__, flush=True)
    return None


def test():
    root = 'https://data.eodc.eu/collections/GFM_ARCHIVE/'
    assets = {name: {'href': root+name+'/SA020M/tile.tif'} for name in LAYERS}
    now = int(datetime(2026, 12, 20, tzinfo=timezone.utc).timestamp()*1000)
    def mock(day):
        stamp = datetime.fromtimestamp((now-day*DAY)/1000, timezone.utc).isoformat()
        return dict(collection='GFM', id='GFM_'+str(day), properties={'datetime': stamp}, assets=assets)
    scenes = _scenes([mock(n) for n in [41, 40, 4, -1, 3, 0, 3, 1]], now)
    assert [s[0] for s in scenes] == [now, now-DAY, now-3*DAY, now-4*DAY, now-40*DAY]
    assert len(_scenes([mock(n) for n in range(12)], now)) == 8
    assert not _scenes([mock(-1), mock(41), dict(mock(0), collection='other')], now)
    for url in [root+'../test.tif', root+'x.tif?token=bad', 'https://evil.invalid/test.tif',
                'http://data.eodc.eu/collections/test.tif', root+'bad%2Fx.tif']:
        try:
            _asset(url)
            raise AssertionError()
        except ValueError:
            pass
    flood, ref, mask = np.zeros((3, SIZE, SIZE), dtype=np.uint8)
    flood[:40] = 255
    mask[40:80] = 1
    ref[120:160] = 1
    flood[160:] = 1
    img, valid, blocked = _classify(flood, ref, mask)
    assert (valid, blocked) == (60, 20)
    assert np.array_equal(np.asarray(img)[::40, 0], PALETTE)
    flood.fill(255)
    try:
        _classify(flood, ref, mask)
        raise AssertionError()
    except ValueError:
        pass
    try:
        from rasterio.io import MemoryFile
    except ImportError:
        print('GFM testes de catálogo e máscara OK. Projeção requer rasterio.')
        return
    grid = _grid((-45.25003,-18.18861))
    with MemoryFile() as mem:
        with mem.open(driver='GTiff', width=SIZE, height=SIZE, count=1, dtype='uint8',
                      crs=grid[0], transform=grid[1], nodata=255) as dst:
            dst.write(mask, 1)
        with mem.open() as src:
            assert np.array_equal(_warp(src, grid), mask)
    print('GFM catálogo, classes, cobertura e projeção OK')


if __name__ == '__main__' and '--test' in sys.argv:
    test()
