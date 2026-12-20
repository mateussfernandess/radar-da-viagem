import base64,io
import inpe, gfm, sar, detail
from satellite import *
inpe.test()
gfm.test()
sar.test()
detail.main()
r=json.loads((OUT/'detail.json').read_text())
for site,rec in r['sites'].items():
    for k in ('inpe','gfm','sar','prior'):
        f=rec.get(k)
        if not f: continue
        print('FONTE',site,k,f)
        im=Image.open(OUT/f['file'])
        if k=='gfm':
            mat=np.asarray(im)
            print('FONTE',site,'center',mat[99:101,99:101].tolist(),'classes',np.unique(mat.reshape(-1,3),axis=0,return_counts=True)[1])
        b=io.BytesIO()
        im.resize((235,235)).save(b,format='JPEG',quality=84)
        print('IMG '+site+' '+k+' '+base64.b64encode(b.getvalue()).decode())
