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
cristiano=(-43.803,-20.837)
trips=[
    [bsb,(-48.266144,-18.884344),(-47.758028,-21.241345),sp],
    [sp,(-44.978207,-21.269287),(-44.243485,-21.11327),(-43.962154,-20.626521),(-43.688475,-20.51499),op],
    [op,(-43.688475,-20.51499),(-43.790829,-20.687939),cristiano,stm],
    [stm,cristiano,(-44.229658,-19.57445),(-45.250247,-18.18914),(-47.828829,-16.363455),bsb]]
def slim(q):
    if len(q)<3: return q
    x,y=q[0]
    u,v=q[-1]
    dx,dy=u-x,v-y
    dist=dx*dx+dy*dy
    def away(p):
        a,b=p[0]-x,p[1]-y
        k=max(0,min(1,(a*dx+b*dy)/dist)) if dist else 0
        return (a-dx*k)**2+(b-dy*k)**2
    d,j=max((away(p),i) for i,p in enumerate(q))
    if d<0.00065**2:return [q[0],q[-1]]
    return slim(q[:j+1])[:-1]+slim(q[j:])
def enc(k,v):
    raw=base64.b64encode(zlib.compress(json.dumps(v,separators=(',',':')).encode(),9)).decode()
    for j in range(0,len(raw),4500):
        print('GEOD '+k+' '+raw[j:j+4500])
for i,trip in enumerate(trips):
    if i==2:continue
    args=';'.join(','.join(map(str,p)) for p in trip)
    for host in ('https://router.project-osrm.org','https://routing.openstreetmap.de/routed-car'):
        time.sleep(1.4)
        try:
            resp=get(host+'/route/v1/driving/'+args+'?geometries=geojson&overview=full&steps=true')
            r=resp['routes'][0]
            parts=[(round(l['distance']/1000,2),int(l['duration']/60),l.get('summary','')) for l in r['legs']]
            steps=[(round(s['distance']/1000,2),round(s['duration']/60,2),s.get('ref',''),s.get('name',''),s['maneuver']['location']) for l in r['legs'] for s in l['steps']]
            print('TRIP',i,host,round(r['distance']/1000),round(r['duration']/60),len(r['geometry']['coordinates']),parts)
            print('OBS',i,[s[:4] for s in steps if s[0]>12])
            xy=r['geometry']['coordinates']
            close=[min(xy,key=lambda p:(p[0]-a)**2+(p[1]-b)**2) for a,b in [(-47.785449,-19.98341),(-45.250031,-18.188614)]]
            enc(str(i),dict(xy=slim(xy),steps=steps,km=r['distance']/1000,minutes=r['duration']/60,close=close,
                            edges=[p for p in xy if min((p[0]-a)**2+(p[1]-b)**2 for a,b in close)<.009**2]))
            break
        except Exception as e:
            print('FAIL',i,host,type(e).__name__,str(e)[:100])
try:
    import csv,io
    url='https://dados.antt.gov.br/dataset/f9cdb7dc-549f-4bd3-97aa-a35bdff94c26/resource/80cd0864-b0ca-4ab5-bf5a-ffcbeec33235/download/pontes-e-similares-das-rodovias-concedidas.csv'
    with urlopen(url,timeout=15) as res:
        lines=res.read(24000000).decode('latin1').splitlines()
        print('OBS ANTT',lines[0][:260])
        for line in lines:
            if ('Delta' in line or 's Marias' in line or 'rio grande' in line.lower() and ('050' in line or 'Delta' in line)) and ('207' in line or '28' in line or 'rancisco' in line):
                print('OBS ANTT',line[:370])
except Exception as exc:print('FAIL ANTT',str(exc)[:100])
