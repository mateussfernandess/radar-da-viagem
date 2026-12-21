"""Validate approximate corridors against road geometry. Public city anchors only."""
from urllib.request import urlopen, Request
from urllib.parse import urlencode
import time,json,base64,zlib
def get(url):
    with urlopen(Request(url,headers={'User-Agent':'Radar-da-Viagem/1.1 (+https://github.com/mateussfernandess/radar-da-viagem)'}), timeout=18) as r:
        return json.load(r)
bsb=(-47.8825,-15.7975)
sp=(-46.6618,-23.6034)
op=(-43.5047,-20.3858)
stm=(-43.6949,-20.7868)
trips=[
    [bsb,(-47.77,-19.98),(-47.815,-21.185),sp],
    [sp,(-45.03,-21.267),(-44.26,-21.125),(-43.784,-20.68),(-43.69,-20.525),op],
    [op,(-43.69,-20.525),(-43.784,-20.68),stm],
    [stm,(-44.24,-19.47),(-45.25,-18.1886),bsb]]
trips[0][1]=(-47.785449,-19.98341)
def enc(k,v):
    raw=base64.b64encode(zlib.compress(json.dumps(v,separators=(',',':')).encode(),9)).decode()
    for j in range(0,len(raw),4500):
        print('GEOD '+k+' '+raw[j:j+4500])
for i,trip in enumerate(trips):
    args=';'.join(','.join(map(str,p)) for p in trip)
    for host in ('https://router.project-osrm.org','https://routing.openstreetmap.de/routed-car'):
        time.sleep(1.4)
        try:
            resp=get(host+'/route/v1/driving/'+args+'?geometries=geojson&overview=simplified&steps=true')
            r=resp['routes'][0]
            parts=[(round(l['distance']/1000,2),int(l['duration']/60),l.get('summary','')) for l in r['legs']]
            steps=[(round(s['distance']/1000,2),round(s['duration']/60,2),s.get('ref',''),s.get('name',''),s['maneuver']['location']) for l in r['legs'] for s in l['steps']]
            print('TRIP',i,host,round(r['distance']/1000),round(r['duration']/60),len(r['geometry']['coordinates']),parts)
            print('OBS',i,[s[:4] for s in steps if s[0]>12])
            enc(str(i),dict(xy=r['geometry']['coordinates'],steps=steps,km=r['distance']/1000,minutes=r['duration']/60))
            break
        except Exception as e:
            print('FAIL',i,host,type(e).__name__,str(e)[:100])
try:
    codes={}
    for state in ['GO','MG','SP']:
        for p in get('https://servicodados.ibge.gov.br/api/v1/localidades/estados/'+state+'/municipios'):
            codes[p['nome']]=p['id']
    enc('codes',codes)
except Exception as e:
    print('FAIL IBGE',str(e)[:80])
