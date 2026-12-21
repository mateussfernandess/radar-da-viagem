"""Recortes GOES-19/ABI C13 (NOAA NODD). Temperatura de brilho, não imagem da pista."""

from datetime import datetime, timedelta, timezone
import math
from pathlib import Path
import re
import sys
from time import monotonic
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from xml.etree import ElementTree


_BUCKET = "https://noaa-goes19.s3.amazonaws.com/"
_MAX_BYTES = 64 * 1024 * 1024
_AGE = timedelta(minutes=90)
_NAME = re.compile(r"OR_ABI-L2-CMIPF-M6C13_G19_s([0-9]{14})_e[0-9]{14}_c[0-9]{14}\.nc")
_STOPS = [(-85, "B857CE"), (-70, "F0644D"), (-55, "FFD15A"), (-40, "41D5D2"),
          (-20, "CDE1E6"), (0, "758DA1"), (30, "162435")]


def _read(url, limit, seconds):
    deadline = monotonic() + seconds
    request = Request(url, headers={"User-Agent": "Radar-da-Viagem/1.0 (GOES-19)"})
    with urlopen(request, timeout=min(seconds, 15)) as response:
        expected = int(response.headers.get("Content-Length", 0))
        if expected > limit:
            raise ValueError("objeto muito grande")
        data = bytearray()
        while len(data) <= limit:
            if monotonic() > deadline:
                raise TimeoutError("tempo de leitura excedido")
            chunk = response.read(min(256 * 1024, limit + 1 - len(data)))
            if not chunk:
                if expected and len(data) != expected:
                    raise ValueError("objeto incompleto")
                return bytes(data)
            data.extend(chunk)
    raise ValueError("limite de bytes excedido")


def _candidates(xml, folder, now):
    for obj in ElementTree.fromstring(xml).findall("{*}Contents"):
        key = obj.findtext("{*}Key", "")
        match = _NAME.fullmatch(key[len(folder):]) if key.startswith(folder) else None
        if not match or not 0 < int(obj.findtext("{*}Size", "0")) <= _MAX_BYTES:
            continue
        start = datetime.strptime(match[1], "%Y%j%H%M%S%f").replace(tzinfo=timezone.utc)
        if timedelta(0) <= now - start <= _AGE:
            yield start, _BUCKET + key


def _scans(now):
    # Limita a listagem ao produto C13. Só consulta outras horas se necessário.
    hour = now.replace(minute=0, second=0, microsecond=0)
    while hour + timedelta(hours=1) > now - _AGE:
        folder = hour.strftime("ABI-L2-CMIPF/%Y/%j/%H/")
        query = urlencode({"list-type": 2, "prefix": folder + "OR_ABI-L2-CMIPF-M6C13_G19_s"})
        try:
            listing = _read(_BUCKET + "?" + query, 256 * 1024, 8)
            yield from sorted(_candidates(listing, folder, now), reverse=True)
        except Exception as exc:
            print(f"GOES-19: falha na listagem {folder} ({exc})", file=sys.stderr)
        hour -= timedelta(hours=1)


def _colors(celsius):
    import numpy as np
    from PIL import Image

    stops = [t for t, _ in _STOPS]
    colors = [bytes.fromhex(c) for _, c in _STOPS]
    valid = np.isfinite(celsius)
    values = np.where(valid, celsius, 0)
    rgba = np.zeros((*celsius.shape, 4), dtype=np.uint8)
    for channel in range(3):
        rgba[..., channel] = np.rint(np.interp(values, stops, [c[channel] for c in colors]))
    rgba[..., 3] = valid * 255
    return Image.fromarray(rgba)


def _project(proj, lon, lat):
    import numpy as np
    from pyproj import CRS, Transformer

    height = float(proj.perspective_point_height)
    geos = CRS.from_dict(dict(proj="geos", h=height, sweep=proj.sweep_angle_axis,
                              lon_0=float(proj.longitude_of_projection_origin),
                              a=float(proj.semi_major_axis), b=float(proj.semi_minor_axis),
                              units="m"))
    local_grid = 32701+int((lon+180)//6)
    to_utm = Transformer.from_crs(4326, local_grid, always_xy=True)
    cx, cy = to_utm.transform(lon, lat, errcheck=True)
    # Centros de pixels de 500 m. A grade de saída não aumenta a resolução do ABI.
    offsets = (np.arange(400) - 199.5) * 500
    east, north = np.meshgrid(cx + offsets, cy - offsets)
    x, y = Transformer.from_crs(local_grid, geos, always_xy=True).transform(east, north, errcheck=True)
    return x / height, y / height  # ângulos de varredura do ABI em radianos


def _indices(axis, angles):
    import numpy as np

    first, last = float(axis[0]), float(axis[-1])
    index = np.rint((angles - first) * (len(axis) - 1) / (last - first))
    if not np.isfinite(index).all() or index.min() < 0 or index.max() >= len(axis):
        raise ValueError("coordenadas fora do disco")
    return index.astype(np.int32)


def _sample(variables, x, y):
    import numpy as np

    col, row = _indices(variables["x"], x), _indices(variables["y"], y)
    left, top = int(col.min()), int(row.min())
    window = (slice(top, int(row.max()) + 1), slice(left, int(col.max()) + 1))
    # Ler só o retângulo de interesse. netCDF4 aplica scale_factor, offset e máscaras.
    k = np.ma.asarray(variables["CMI"][window], dtype=float).filled(np.nan)
    quality = np.ma.asarray(variables["DQF"][window], dtype=np.int16).filled(255)
    k[(quality != 0) | (k < 100) | (k > 400)] = np.nan
    celsius = k[row - top, col - left] - 273.15
    if np.isfinite(celsius).mean() < 0.8 or not np.isfinite(celsius[199:201, 199:201]).all():
        raise ValueError("dados insuficientes no recorte")
    return celsius


def _render(ds, sites):
    variables = ds.variables
    if (str(ds.platform_ID) != "G19" or int(variables["band_id"][...].item()) != 13
            or variables["CMI"].units != "K"):
        raise ValueError("produto GOES inesperado")
    frames = {}
    for name, (lon, lat) in sites.items():
        if (not re.fullmatch(r"[a-z0-9_-]+", name) or not math.isfinite(lon)
                or not math.isfinite(lat)):
            continue
        try:
            x, y = _project(variables["goes_imager_projection"], lon, lat)
            frames[name] = _colors(_sample(variables, x, y))
        except Exception as exc:
            print(f"GOES-19: recorte {name} indisponível ({exc})", file=sys.stderr)
    return frames


def fetch_goes(sites, out_dir):
    """Busca uma varredura recente para todos os locais. Não reutiliza imagens antigas."""
    result = {}
    try:
        from netCDF4 import Dataset

        out_dir = Path(out_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        for attempt, (start, url) in enumerate(_scans(datetime.now(timezone.utc)), 1):
            try:
                raw = _read(url, _MAX_BYTES, 38)
                with Dataset("ABI-C13.nc", mode="r", memory=raw) as ds:
                    frames = _render(ds, sites)
                if datetime.now(timezone.utc) - start > _AGE:
                    break
                for name, image in frames.items():
                    filename = f"{name}-goes.png"
                    temp = out_dir / (filename + ".tmp")
                    try:
                        image.save(temp, format="PNG")
                        temp.replace(out_dir / filename)
                    finally:
                        temp.unlink(missing_ok=True)
                    result[name] = {"file": filename, "at": round(start.timestamp() * 1000),
                                    "source": url}
            except Exception as exc:
                print(f"GOES-19: tentativa {attempt} sem sucesso ({exc})", file=sys.stderr)
            if result or attempt == 2:
                break
    except Exception as exc:
        print(f"GOES-19: indisponível ({exc})", file=sys.stderr)
    return result


def _test():
    import numpy as np

    now = datetime(2026, 12, 20, 12, 5, tzinfo=timezone.utc)
    folder = "ABI-L2-CMIPF/2026/354/11/"
    key = folder + "OR_ABI-L2-CMIPF-M6C13_G19_s20263541150023_e20263541159354_c20263541159425.nc"
    xml = (f'<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">'
           f'<Contents><Key>{key}</Key><Size>12432123</Size></Contents></ListBucketResult>')
    start, url = next(_candidates(xml, folder, now))
    assert url == _BUCKET + key and start.isoformat() == "2026-12-20T11:50:02.300000+00:00"
    assert not list(_candidates(xml, folder, now + timedelta(hours=2)))
    assert not list(_candidates(xml.replace("M6C13", "M6C14"), folder, now))
    t = np.arange(25).reshape((5, 5)) + 220
    grid = dict(x=np.arange(5), y=np.arange(4, -1, -1), CMI=t, DQF=np.zeros_like(t))
    x, y = np.meshgrid(np.arange(400) / 100, 4 - np.arange(400) / 100)
    np.testing.assert_allclose(_sample(grid, x, y)[::100, ::100], t[:4, :4] - 273.15)
    image = _colors(np.array([[-40., np.nan]]))
    assert image.getpixel((0, 0)) == (65, 213, 210, 255)
    assert image.getpixel((1, 0))[3] == 0
    try:
        import pyproj  # noqa: F401
    except ImportError:
        print("Sem pyproj, teste de projeção ignorado.")
    else:
        from types import SimpleNamespace
        proj = SimpleNamespace(perspective_point_height=35786023., sweep_angle_axis="x",
                               longitude_of_projection_origin=-75., semi_major_axis=6378137.,
                               semi_minor_axis=6356752.31414)
        for lon, lat in [(-47.78545,-19.98341),(-45.25003,-18.18861)]:
            x, y = _project(proj, lon, lat)
            assert x.shape == y.shape == (400, 400)
            assert 0 < x[200, 0] < x[200, -1] < 0.15 and -0.15 < y[-1, 200] < y[0, 200] < 0
    print("GOES-19: testes locais concluídos.")


if __name__ == "__main__" and sys.argv[1:] == ["--test"]:
    _test()
