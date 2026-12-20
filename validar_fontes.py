import base64,io
from satellite import *
from concurrent.futures import ThreadPoolExecutor
from gfm import test as test_gfm, fetch_gfm
import rasterio as rio
from rasterio.windows import Window
from rasterio.warp import transform
def preview(a):
    b=io.BytesIO()
    a.resize((235,235)).save(b,format='JPEG',quality=84)
    return base64.b64encode(b.getvalue()).decode()
def test_source(t):
    site,typ=t
    lon,lat=SITES[site]
    if typ=='gfm':
        res=fetch_gfm(site,SITES[site],OUT)
        print('FONTE',site,'GFM',res)
        if res:
            print('IMG '+site+' GFM '+preview(Image.open(OUT/res['file'])))
        return
    bb=f'{lon-.0002},{lat-.0002},{lon+.0002},{lat+.0002}'
    try:
        coll='CB4A-WPM-PCA-FUSED-1' if typ=='fusion' else 'CB4A-WPM-L4-DN-1'
        items=json.loads(get('https://data.inpe.br/bdc/stac/v1/search?'+urlencode({'bbox':bb,'collections':coll,'limit':5}),6000000))['features']
        for f in items[:(2 if typ=='fusion' or site=='bri' else 1)]:
            href=f['assets']['tci' if typ=='fusion' else 'BAND0']['href']
            if typ=='pan' and site=='dou':
                href='https://brazil-eosats.s3.us-west-2.amazonaws.com/CBERS4A/WPM/215/141/'+f['id']+'/'+f['id']+'_BAND0.tif'
            if urlsplit(href).hostname not in ['data.inpe.br','brazil-eosats.s3.us-west-2.amazonaws.com']: continue
            with rio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_TIMEOUT='14',GDAL_HTTP_MAX_RETRY='0',GDAL_HTTP_CONNECTTIMEOUT='6'):
                with rio.open('/vsicurl/'+href) as src:
                    x,y=transform('EPSG:4326',src.crs,[lon],[lat])
                    row,col=src.index(x[0],y[0])
                    n=250 if site=='bri' else 500
                    a=src.read(window=Window(col-n//2,row-n//2,n,n))
                    print('FONTE',site,typ,f['id'],a.shape,np.percentile(a,[0,1,5,50,95,99,100]),'missing',np.mean(a==0))
                    if len(a)==1:
                        a=a[0].astype(float)
                        lo,hi=np.percentile(a,[1,99])
                        a=np.clip((a-lo)*255/max(hi-lo,1),0,255).astype('uint8')
                    else:
                        a=a.transpose(1,2,0)
                    print('IMG '+site+' '+typ+' '+f['id']+' '+preview(Image.fromarray(a)))
    except Exception as e:
        print('FONTE',site,typ,type(e).__name__,str(e).split('?')[0][:150])
OUT.mkdir(exist_ok=True)
test_gfm()
with ThreadPoolExecutor(5) as pool:
    list(pool.map(test_source,[('bri','gfm'),('dou','gfm'),('dou','pan'),('dou','fusion'),('bri','pan')]))
