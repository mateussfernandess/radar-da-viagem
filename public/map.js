// Orthographic relief, with layers projected onto the same geographic grid.
async function mountMap(pick){
 const box=$('map'),base=$('ground'),ink=$('roads'),c=ink.getContext('2d'),pins=$('pins');
 let [dem,limits,T]=await Promise.all([
   fetch('terrain.bin').then(r=>r.arrayBuffer()).then(b=>new Uint16Array(b)).catch(()=>null),
   fetch('limits.json').then(r=>r.json()).catch(()=>null),import('./three.js').catch(()=>null)]);
 let renderer,scene,camera,mesh,flat,rows=[],dots=[],markers=[],day=0,focus=-1,layer='risk',w=0,h=0,z=1,cx,cy,s,originY,cos,sin;
 const W=609,N=481,xstep=.944,thr=m=>Math.min(1,Math.max(0,m)),down=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const height=(x,y)=>dem?.[Math.max(0,Math.min(N-1,y))*W+Math.max(0,Math.min(W-1,x))]||0;
 function elev(lon,lat){
   let col=(lon+61)*32,row=(-12-lat)*32,x=Math.floor(col),y=Math.floor(row),f=col-x,g=row-y;
   return (height(x,y)*(1-f)+height(x+1,y)*f)*(1-g)+(height(x,y+1)*(1-f)+height(x+1,y+1)*f)*g
 }
 const alt=m=>m*.000185;
 // Street-scale views use actual height proportions instead of the regional exaggeration.
 const relief=()=>legs[day].walk?1/(111000*.000185):1;
 const mapHeight=(lon,lat)=>alt(elev(lon,lat))*relief();
 function segment(coords){
  if(!day)return coords;
  const [start,end]=legs[day].span;
  return coords.slice(start,end+1)
 }
 let tex=document.createElement('canvas');tex.width=2*W;tex.height=2*N;
 const tx=tex.getContext('2d'),pic=tx.createImageData(tex.width,tex.height);
 // Shade the measured slope. Vertical exaggeration is for readability only.
 for(let y=0;y<tex.height;y++)for(let x=0;x<tex.width;x++){
   const a=x>>1,b=y>>1,m=elev(-61+x/64,-12-y/64),dx=height(a+1,b)-height(a-1,b),dy=height(a,b+1)-height(a,b-1);
   const light=Math.tanh((dx*.8+dy*.62)/142),v=thr((m-40)/1150);
   const edge=Math.abs((m+50)%100-50)<4?1:0,k=(x+y*tex.width)*4,q=1+light*.58-edge*.08;
   const noise=1.5*Math.sin(x*22.133+y*y*.27);
   pic.data[k]=(10+v*23)*q+noise;pic.data[k+1]=(33+v*51)*q+noise;pic.data[k+2]=(43+v*45)*q+noise;pic.data[k+3]=255;
 }
 tx.putImageData(pic,0,0);
 try{
  if(!T||!dem?.length)throw Error();
  renderer=new T.WebGLRenderer({canvas:base,antialias:true,alpha:true,powerPreference:'low-power'});
  scene=new T.Scene();camera=new T.OrthographicCamera(-1,1,1,-1,.1,300);
  const g=new T.PlaneGeometry(19*xstep,15,W-1,N-1);g.rotateX(-Math.PI/2);
  for(let i=0;i<dem.length;i++)g.attributes.position.setY(i,alt(dem[i]));
  const map=new T.CanvasTexture(tex);map.colorSpace=T.SRGBColorSpace;map.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),4);
  mesh=new T.Mesh(g,new T.MeshBasicMaterial({map,side:T.DoubleSide}));scene.add(mesh)
 }catch(e){
  renderer=null;const repl=document.createElement('canvas');repl.id='ground';base.replaceWith(repl);flat=repl.getContext('2d');
 }
 let tilt=renderer?true:false, bounds,drag,redraw=true,anim,last=0,frame=0;
 $('loader').hidden=true;$('mode').hidden=!renderer;$('mode').textContent=tilt?'3D':'2D';
 if(!renderer)$('credits').textContent='Mapa 2D e fontes';
 const loc=(lon,lat)=>[(lon+51.5)*xstep,-19.5-lat];
 function screen(lon,lat){
  const [x,y]=loc(lon,lat);
  return [w/2+(x-cx)*s,originY+((y-cy)*cos-mapHeight(lon,lat)*sin)*s]
 }
 function fit(reset=true){
  if(!rows.length)return;
  cos=tilt?Math.cos(.64):1;sin=tilt?Math.sin(.64):0;
  const track=segment(route.coordinates),walk=legs[day].walk;
  let nx=Infinity,mx=-Infinity,ny=Infinity,my=-Infinity;
  // Enclose road bends as well as all stations, even on a return via the same city.
  for(const [lon,lat] of track.concat(rows.map(r=>[r.p.lon,r.p.lat]))){
   const [x,y]=loc(lon,lat),v=y-mapHeight(lon,lat)*sin/cos;
   nx=Math.min(nx,x);mx=Math.max(mx,x);ny=Math.min(ny,v);my=Math.max(my,v)
  }
  const spare=140,py=h<440?145:175,minSpan=walk ? .009 : .10;
  const unit=Math.max(15,Math.min((w-spare)/Math.max(mx-nx,minSpan),(h-py)/Math.max((my-ny)*cos,minSpan)));
  if(reset){cx=(mx+nx)/2;cy=(my+ny)/2;z=1}
  s=z*unit;originY=h*.52;
  redraw=true;draw();
 }
 function size(){
  w=box.clientWidth;h=box.clientHeight;const d=Math.min(2,devicePixelRatio||1);
  ink.width=w*d;ink.height=h*d;c.setTransform(d,0,0,d,0,0);
  if(renderer){renderer.setPixelRatio(d);renderer.setSize(w,h,false)}
  else{flat.canvas.width=w*d;flat.canvas.height=h*d;flat.setTransform(d,0,0,d,0,0)}
  fit(false)
 }
 function terrain(){
  if(renderer){
   mesh.scale.y=relief();
   const dy=(originY-h/2)/s;
   camera.left=-w/2/s;camera.right=w/2/s;camera.top=h/2/s;camera.bottom=-h/2/s;
   camera.position.set(cx,cos*80+dy*sin,cy+sin*80-dy*cos);
   camera.up.set(0,sin,-cos);camera.lookAt(cx,dy*sin,cy-dy*cos);camera.updateProjectionMatrix();
   renderer.render(scene,camera)
  }else{
   const [x,y]=screen(-61,-12);flat.clearRect(0,0,w,h);flat.drawImage(tex,x,y,19*xstep*s,15*s)
  }
 }
 const nameLat=[['DF',-47.66,-15.73],['GOIÁS',-49.22,-17.38],['MINAS GERAIS',-45.92,-19.32],['SÃO PAULO',-48.26,-22.46]];
 function stroke(pts,color,width,dash=[]){
  if(!pts?.length)return;
  c.beginPath();c.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)c.lineTo(...pts[i]);
  c.lineJoin='round';c.lineCap='round';c.setLineDash(dash);c.strokeStyle=color;c.lineWidth=width;c.stroke();c.setLineDash([])
 }
 function label(x,y,text){
  c.save();c.font='600 '+(w<600?10:12)+'px Segoe UI, sans-serif';c.fillStyle='rgba(191,225,230,.53)';c.textAlign='center';
  c.letterSpacing='2.5px';c.fillText(text,x,y);c.restore()
 }
 function field(){
  c.clearRect(0,0,w,h);
  if(limits&&!legs[day].walk)for(let [k,col,width,pattern] of [['rivers','#5baed364',1,[]],['states','#b2d9e286',1.1,[5,5]],['countries','#c7f0e8aa',1.5,[8,4]]]){
   for(let line of limits[k])stroke(line.map(v=>screen(...v)),col,width,pattern)
  }
  // Iterate only over visible grid intersections, including during pinch zoom.
  const step=2**Math.round(Math.log2(88/s)),left=cx-w/(2*s),top=cy-originY/(s*cos);
  for(let x=Math.ceil(left/step)*step;x<=left+w/s;x+=step)for(let y=Math.ceil(top/step)*step;y<=top+h/(s*cos);y+=step){
    const a=w/2+(x-cx)*s,b=originY+(y-cy)*s*cos;
    if(a<0||b<0||a>w||b>h)continue;
    c.fillStyle='#bcfbff36';c.fillRect(a-3,b,7,1);c.fillRect(a,b-3,1,7)
  }
  let grad=c.createRadialGradient(w*.5,h*.48,Math.min(w,h)*.21,w*.5,h*.48,Math.hypot(w,h)*.55);
  grad.addColorStop(0,'#03111704');grad.addColorStop(.64,'#03121e40');grad.addColorStop(1,'#06111cce');c.fillStyle=grad;c.fillRect(0,0,w,h);
  for(let [n,lon,lat] of nameLat){
   const [x,y]=screen(lon,lat);if(x>40&&x<w-40&&y>64&&y<h-50&&rows.every(r=>{let [a,b]=screen(r.p.lon,r.p.lat);return Math.abs(a-x)>88||Math.abs(b-y)>26}))label(x,y,n)
  }
  const walk=legs[day].walk,coords=route.coordinates.map(v=>screen(...v)),track=segment(coords);
  if(day&&!walk&&s<1500)stroke(coords,'#abcfca88',1.8,[3,6]);
  // A dashed connector indicates an approximate sequence of sights, not a routed path.
  const dash=walk?[6,8]:[];
  stroke(track,'#021826dd',8,dash);
  c.save();c.shadowColor='#24e6e0';c.shadowBlur=11;stroke(track,'#36dace',4.4,dash);c.restore();
  stroke(track,'#d6fff7',1.55,dash);
  const along=[0];for(let i=1;i<track.length;i++)along.push(along[i-1]+Math.hypot(track[i][0]-track[i-1][0],track[i][1]-track[i-1][1]));
  anim={track,along,total:along.at(-1)};
  const visual=layer==='cameras';
  for(const r of dots){
   let [x,y]=coords[r.p.idx],selected=!visual&&r.ix===focus,l=level(r.score),col=visual?cameraTone(r):colors[l],big=visual||legs[day].pins.includes(r.ix);
   if(selected||!visual&&(l===3||l===2)){
    const radius=selected?43:28,halo=c.createRadialGradient(x,y,0,x,y,radius);
    halo.addColorStop(0,col+'55');halo.addColorStop(1,col+'00');c.fillStyle=halo;c.fillRect(x-radius,y-radius,radius*2,radius*2)
   }
   const dot=(rad,fill,stroke,width)=>{c.beginPath();c.arc(x,y,rad,0,Math.PI*2);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}};
   if(selected)dot(14,'#fff1','#ffffffcc',1.4);
   dot(big||selected?8.2:5.2,'#0a1b29',big||selected?'#e7ffff':col,1.5);
   dot(big||selected?4.8:2.8,col);
  }
  place(coords)
 }
 function place(coords){
  const visual=layer==='cameras',coll=[],order=[...markers].sort((a,b)=>b.priority-a.priority);
  const anchors=dots.map(r=>coords[r.p.idx]);
  const origin=box.getBoundingClientRect();
  for(const id of ['reporter','layers','controls','legend','credits']){
   const rect=$(id).getBoundingClientRect();
   if(rect.width&&rect.height)coll.push([rect.left-origin.left,rect.top-origin.top,rect.right-origin.left,rect.bottom-origin.top])
  }
  for(let {node,r,priority} of order){
    let [x,y]=coords[r.p.idx];node.hidden=true;
    if(x<-1||x>w||y<0||y>h)continue;
    const selected=focus===r.ix;
    if(!priority&&z<1.7)continue;
    node.hidden=false;
    const name=visual&&node.querySelector('span');
    if(name){name.hidden=false;node.classList.remove('compact-pin')}
    let ww=node.offsetWidth,hh=node.offsetHeight;
    function position(){
     const side=x>w*.59?-1:1,choices=[];
     for(let delta of [0,-20,20,-38,38,-56,56])for(let k of [side,-side])choices.push([k===1?x+16:x-ww-16,y-hh/2+delta]);
     choices.push([x-ww/2,y+17],[x-ww/2,y-hh-17]);
     const fits=([a,b])=>a>5&&a+ww<w-5&&b>5&&b+hh<h-5&&coll.every(([l,t,v,f])=>l>a+ww+5||v<a-5||t>b+hh+3||f<b-3)&&anchors.every(([j,k])=>j<a-9||j>a+ww+9||k<b-9||k>b+hh+9);
     let p=choices.find(fits);
     if(!p&&(selected||priority>=8)){
      let best=Infinity;
      for(let dy=-100;dy<=100;dy+=8)for(let dx=-ww-58;dx<64;dx+=9){
       const cost=Math.hypot(Math.max(0,dx,-dx-ww),dy+hh/2);
       if(cost<best&&fits([x+dx,y+dy])){p=[x+dx,y+dy];best=cost}
      }
     }
     return p
    }
    let p=position();
    if(!p&&name){
     name.hidden=true;node.classList.add('compact-pin');
     ww=node.offsetWidth;hh=node.offsetHeight;p=position()
    }
    if(!p){node.hidden=true;continue}
    const [a,b]=p;
    coll.push([a,b,a+ww,b+hh]);node.style.transform='translate('+Math.round(a)+'px,'+Math.round(b)+'px)';
    if(visual||Math.abs(y-b-hh/2)>10)stroke([[x,y],[Math.max(a,Math.min(x,a+ww)),b+hh/2]],'#d7fbfca0',1)
  }
 }
 function draw(){
   if(!rows.length||!w||!h)return;
   if(redraw){terrain();redraw=false}
   field()
 }
 const bridge=r=>Object.hasOwn(route.sites,r.p.id);
 const pinName=r=>route.sites[r.p.id]?.name||r.p.name;
 const cameraTone=r=>bridge(r)?'#ffcd82':'#76f1da';
 function renderCameraPins(){
  let total=0;markers=[];
  for(const r of rows){
   const n=camerasAt(r.p.id).length;
   if(!n&&!bridge(r))continue;
   total+=n;
   const node=document.createElement('button'),name=document.createElement('span');
   node.className='marker '+(n?'camera-pin':'bridge-pin');
   node.style.setProperty('--tone',cameraTone(r));
   node.innerHTML=n?icon('camera',16):icon('sat',16);
   name.textContent=pinName(r);node.append(name);
   if(n>1){const number=document.createElement('b');number.textContent=n;node.append(number)}
   node.title=r.p.name+' · '+(n?n+(n===1?' câmera':' câmeras'):'Satélite e boletins · sem câmera na ponte');
   node.setAttribute('aria-label',node.title);node.setAttribute('aria-haspopup','dialog');
   node.onclick=()=>bridge(r)?openSatellite(r.p.id):openCameras(r.p.id);pins.append(node);
   markers.push({node,r,priority:n?10:8})
  }
  $('legend').innerHTML='<button id="mapCameras" aria-haspopup="dialog">'+icon('camera',17)+' Todas do trecho <b>'+total+'</b></button>';
  $('mapCameras').onclick=()=>openCameras()
 }
 function render(list,d,i,ly,reset=false){
  const changed=day!==d;
  // Preserve keyboard focus while the weather refreshes underneath the camera layer.
  if(!changed&&layer==='cameras'&&ly===layer&&!reset){draw();return}
  rows=list;day=d;focus=i;layer=ly;
  pins.replaceChildren();$('legend').classList.toggle('camera-legend',layer==='cameras');
  if(layer==='cameras')renderCameraPins();
  else{
  markers=rows.map((r,j)=>{
   const node=document.createElement('button'),sel=r.ix===i,key=legs[day].pins.includes(r.ix),val=layer==='rain'?r.rain:layer==='wind'?r.wind:r.score;
   node.className='marker'+(sel?' picked':'');node.style.setProperty('--tone',layer==='risk'?colors[level(r.score)]:'#88e5fa');
   node.textContent=pinName(r);
   let num=document.createElement('b');num.textContent=valid(val)?(layer==='risk'?val:layer==='rain'?fmt(val)+' mm':Math.round(val)+' km/h'):'–';
   node.append(num);node.onclick=()=>pick(r.ix);node.setAttribute('aria-label',r.p.name+' · '+classes[level(r.score)]);pins.append(node);
   return {node,r,priority:sel?20:j===0||j===rows.length-1&&day?9:['bsb','sp','op','stm'].includes(r.p.id)?8:key?3:0}
  });
  $('legend').innerHTML=layer==='risk'?classes.map((t,j)=>'<span><i style="background:'+colors[j]+'"></i>'+t+'</span>').join(''):layer==='rain'?'Maior chuva em 1 h · mm':'Rajada máxima · km/h';
  }
  dots=layer==='cameras'?markers.map(m=>m.r):rows;
  if(changed||reset||!s){fit(true)}else draw();
 }
 function zoom(f){z=Math.max(.84,Math.min(6,z*f));fit(false)}
 $('plus').onclick=()=>zoom(1.32);$('minus').onclick=()=>zoom(.76);$('fit').onclick=()=>fit(true);
 $('mode').onclick=()=>{tilt=!tilt;$('mode').textContent=tilt?'3D':'2D';fit(false)};
 ink.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-Math.sign(e.deltaY)*.13))},{passive:false});
 const touches=new Map();
 ink.onpointerdown=e=>{ink.setPointerCapture(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY]);drag={x:e.clientX,y:e.clientY,a:cx,b:cy,moved:false};if(touches.size===2){let [a,b]=[...touches.values()];drag.dist=Math.hypot(a[0]-b[0],a[1]-b[1]);drag.z=z}};
 ink.onpointermove=e=>{
  if(!drag||!touches.has(e.pointerId))return;touches.set(e.pointerId,[e.clientX,e.clientY]);
  if(touches.size===2){let [a,b]=[...touches.values()];z=Math.max(.84,Math.min(6,drag.z*Math.hypot(a[0]-b[0],a[1]-b[1])/Math.max(1,drag.dist)));drag.moved=true;fit(false);return}
  let dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.abs(dx)+Math.abs(dy)>4)drag.moved=true;
  if(!drag.moved)return;
  cx=Math.min(9.5*xstep,Math.max(-9.5*xstep,drag.a-dx/s));cy=Math.min(7.5,Math.max(-7.5,drag.b-dy/s/cos));redraw=true;draw()
 };
 ink.onpointerup=e=>{
  touches.delete(e.pointerId);
  if(drag&&!drag.moved){
   const rect=ink.getBoundingClientRect();let nearest,dist=18;
   for(const r of dots){let [x,y]=screen(r.p.lon,r.p.lat),d=Math.hypot(e.clientX-rect.left-x,e.clientY-rect.top-y);if(d<dist){nearest=r;dist=d}}
   if(nearest)layer==='cameras'?(bridge(nearest)?openSatellite(nearest.p.id):openCameras(nearest.p.id)):pick(nearest.ix)
  }
  drag=null
 };
 ink.onpointercancel=()=>{drag=null;touches.clear()};
 const pulse=document.createElement('div');pulse.className='pulse';box.append(pulse);
 function tick(t){
  if(!down&&!document.hidden&&anim&&t-last>33){
   const {along,track,total}=anim,p=(t/14800%1)*total,idx=along.findIndex(v=>v>=p);
   if(idx>0&&total>0){const f=(p-along[idx-1])/(along[idx]-along[idx-1]),[x,y]=track[idx].map((v,j)=>track[idx-1][j]*(1-f)+v*f);
    pulse.style.transform='translate('+(x-3)+'px,'+(y-3)+'px)'}
   last=t
  }
  if(!down)frame=requestAnimationFrame(tick)
 }
 size();new ResizeObserver(size).observe(box);tick(0);return render
}
