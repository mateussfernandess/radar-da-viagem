"""Dated optical references and radar passes. No classification feeds the road index."""
from concurrent.futures import ThreadPoolExecutor, as_completed
from io import BytesIO
import json
import sys
from PIL import Image
from satellite import DAY, NOW, OUT, PREVIOUS, SITES, get

# Revalidate radar several times a day and the historical optical source daily.
AGES = {'gfm':40, 'sar':45, 'inpe':3653}
SIZES = {'gfm':200, 'sar':400, 'inpe':250}


def previous_frame(site, kind, frame):
    at = frame['at']
    ext = 'png' if kind == 'gfm' else 'jpg'
    name = f'{site}-{kind}-{at}.{ext}'
    if (type(at) is not int or not 0 <= NOW-at < AGES[kind]*DAY or name != frame['file']):
        raise ValueError('date/file')
    raw = get(PREVIOUS+name, 400000)
    with Image.open(BytesIO(raw)) as img:
        if img.size != (SIZES[kind],)*2 or img.format != ('PNG' if ext == 'png' else 'JPEG'):
            raise ValueError('format')
        img.verify()
    (OUT/name).write_bytes(raw)
    return frame


def collect(site, kind, rec):
    point = SITES[site]
    old, checked = {}, 0
    if tuple(rec.get('point',[])) == point:
        try:
            for k in (('sar','prior') if kind=='sar' else (kind,)):
                if k in rec:
                    old[k]=previous_frame(site,kind,rec[k])
            checked = rec.get(kind+'Checked',0)
        except Exception:
            pass
    if kind not in old:
        old, checked = {}, 0
    if type(checked) is not int or not 0 <= NOW-checked < DAY:
        checked = 0
    if NOW-checked >= (DAY if kind=='inpe' else DAY//6):
        try:
            if kind=='sar':
                from sar import fetch_sar
                shots=fetch_sar(site,point,OUT)
                fresh={'sar':shots.get('latest')}
                if shots.get('prior'):
                    fresh['prior']=shots['prior']
            elif kind=='gfm':
                from gfm import fetch_gfm
                fresh={'gfm':fetch_gfm(site,point,OUT)}
            else:
                from inpe import fetch_inpe
                fresh={'inpe':fetch_inpe(site,point,OUT,old.get('inpe'))}
            if fresh[kind] and fresh[kind]['at']>=old.get(kind,{}).get('at',0):
                if kind=='sar' and 'prior' not in fresh and old.get('sar')==fresh[kind] and 'prior' in old:
                    fresh['prior']=old['prior']
                old,checked = fresh,NOW
        except Exception as exc:
            print('SAT3',site,kind,type(exc).__name__,flush=True)
    if old and checked:
        old[kind+'Checked']=checked
    return old


def main():
    OUT.mkdir(exist_ok=True)
    records={key:{'point':point} for key,point in SITES.items()}
    try:
        prev=json.loads(get(PREVIOUS+'detail.json',50000))
        saved=prev['sites'] if prev.get('v')==1 else {}
    except Exception:
        saved={}
    with ThreadPoolExecutor(5) as pool:
        jobs={pool.submit(collect,site,kind,saved.get(site,{})):(site,kind)
              for kind in AGES for site in SITES}
        for job in as_completed(jobs):
            site,kind=jobs[job]
            try:
                data=job.result()
                print('SAT3',site,kind,[v['file'] for v in data.values() if isinstance(v,dict)],flush=True)
                records[site].update(data)
                temp=OUT/'detail.tmp'
                temp.write_text(json.dumps({'v':1,'sites':records},separators=(',',':')),encoding='utf-8')
                temp.replace(OUT/'detail.json')
            except Exception as exc:
                print('SAT3',site,kind,'indisponível',type(exc).__name__)


if __name__=='__main__':
    main()
