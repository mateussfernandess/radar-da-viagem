import base64, io
from satellite import *
from concurrent.futures import ThreadPoolExecutor
import rasterio as rio
from rasterio.windows import Window
from rasterio.warp import transform
from urllib.error import HTTPError
def preview(a):
    b=io.BytesIO()
    a.resize((195,195)).save(b,format='JPEG',quality=76)
    return base64.b64encode(b.getvalue()).decode()
def test_source(pair):
    p,typ=pair
    lon,lat=SITES[p]
    bb=f'{lon-.0002},{lat-.0002},{lon+.0002},{lat+.0002}'
    url,collection={'fusion':('https://data.inpe.br/bdc/stac/v1','CB4A-WPM-PCA-FUSED-1'),'pan':('https://data.inpe.br/bdc/stac/v1','CB4A-WPM-L4-DN-1'),'GFM':('https://stac.eodc.eu/api/v1','GFM'),'AWS':('https://stac.scitekno.com.br/v100','CBERS4A-WPM')}[typ]
    st=monotonic()
    try:
        items=json.loads(get(url+'/search?'+urlencode({'bbox':bb,'collections':collection,'limit':20}),9_000_000))['features']
        items=sorted(items,key=lambda f:f['properties']['datetime'],reverse=True)
        print('FONTE',p,typ,len(items),[f['id'] for f in items[:3]])
        for f in items[:(2 if typ=='pan' and p=='bri' else 1)]:
            assets=f['assets']
            key={'pan':'BAND0','fusion':'tci','AWS':'B0','GFM':'ensemble_flood_extent'}[typ]
            if key not in assets:
                print('FONTE',p,typ,list(assets)[:17])
                break
            href=assets[key]['href']
            print('FONTE',p,typ,href.split('?')[0][:220],f['properties']['datetime'])
            if urlsplit(href).hostname not in ['data.inpe.br','brazil-eosats.s3.amazonaws.com','data.eodc.eu']:continue
            with rio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_TIMEOUT='11',GDAL_HTTP_MAX_RETRY='0',GDAL_HTTP_CONNECTTIMEOUT='5'):
                with rio.open('/vsicurl/'+href) as src:
                    x,y=transform('EPSG:4326',src.crs,[lon],[lat])
                    row,col=src.index(x[0],y[0])
                    print('FONTE',p,typ,'image',src.crs,src.res,src.block_shapes,src.shape,src.dtypes,src.colorinterp,row,col)
                    if typ=='GFM':continue
                    if src.block_shapes[0][1]*1000*2>85000000: continue
                    a=src.read(window=Window(col-500,row-500,1000,1000))
                    print('FONTE',p,typ,a.shape,np.percentile(a,[0,1,5,50,95,99,100]),round(monotonic()-st,1))
                    if len(a)==1:
                        a=a[0].astype(float)
                        lo,hi=np.percentile(a,[1,99])
                        a=np.clip((a-lo)*255/max(hi-lo,1),0,255).astype('uint8')
                    else:
                        a=a.transpose(1,2,0)
                    print('IMG',p,typ,f['id'],preview(Image.fromarray(a)))
    except Exception as e:
        print('FONTE',p,typ,type(e).__name__,str(e).split('?')[0][:120])
with ThreadPoolExecutor(5) as pool:
    list(pool.map(test_source,[(p,t) for t in ('GFM','fusion','AWS','pan') for p in SITES]))
