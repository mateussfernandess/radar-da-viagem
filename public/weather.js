// Model data in UTC. Intervals are identified by their ending timestamp.
const H=3600000, M=60000;
const points=[
['bsb','Brasília','DF',5300108,0],['ale','Alexânia','GO',5200308,21],['ana','Anápolis','GO',5201108,41],
['gyn','Goiânia','GO',5208707,54],['gua','Guapó','GO',5209200,63],['ind','Indiara','GO',5209952,78],
['acr','Acreúna','GO',5200134,90],['rio','Rio Verde','GO',5218805,102],['jat','Jataí','GO',5211909,116],
['ser','Serranópolis','GO',5220504,126],['cha','Chapadão do Sul','MS',5002951,149],['par','Paraíso das Águas','MS',5006275,156],
['cam','Camapuã','MS',5002605,175],['ban','Bandeirantes','MS',5001508,187],['cgr','Campo Grande','MS',5002704,200],
['sid','Sidrolândia','MS',5007901,216],['bri','Ponte do rio Brilhante','MS',5005400,219],['mar','Maracaju','MS',5005400,220],
['dou','Ponte do rio Dourados','MS',5006606,229],['ita','Nova Itamarati','MS',5006606,230],
['pon','Ponta Porã','MS',5006606,231],['pjc','Pedro Juan Caballero','PY','',232]
].map(([id,name,uf,code,idx])=>{
 const [lon,lat]=route.coordinates[idx];
 return {id,name,uf,code:String(code),idx,lon,lat,offset:uf==='MS'?4:3}
});
const indices=Object.fromEntries(points.map((p,i)=>[p.id,i]));
const legs=[
 {name:'Rota completa',short:'Agora',sub:'Próximas 3 h',pins:[0,3,7,8,10,14,20],start:0,times:points.map(()=>0)},
 {name:'Brasília a Jataí',short:'Brasília · Jataí',sub:'Via Guapó',pins:[0,3,4,7,8],start:0,times:[480,545,590,635,660,735,800,870,960]},
 {name:'Jataí a Ponta Porã',short:'Jataí · Ponta Porã',sub:'Via Chapadão do Sul',pins:[8,10,12,14,15,18,20],start:8,times:[360,410,570,640,765,820,870,960,1015,1030,1125,1140,1200]},
 {name:'Fronteira a pé',short:'Pedro Juan Caballero',sub:'Passeio a pé',pins:[20,21],start:20,times:[480,600],until:[1200,1080]},
 {name:'Ponta Porã a Campo Grande',short:'Ponta Porã · Campo Grande',sub:'Via Sidrolândia',pins:[20,19,18,17,16,15,14],start:20,rev:true,times:[360,425,435,490,505,555,660]},
 {name:'Campo Grande a Brasília',short:'Campo Grande · Brasília',sub:'Via Jataí',pins:[14,12,10,8,7,3,0],start:14,rev:true,times:[480,540,605,725,800,960,1020,1090,1160,1210,1260,1290,1340,1390,1450]}
];
const day0=Date.UTC(2026,11,28),daynames=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const pad=n=>String(n).padStart(2,'0');
function time(t,offset=3){const d=new Date(t-offset*H);return pad(d.getUTCHours())+':'+pad(d.getUTCMinutes())}
function date(t,offset=3){const d=new Date(t-offset*H);return pad(d.getUTCDate())+'/'+pad(1+d.getUTCMonth())}
function plan(day,now=Date.now(),shift=0){
 const l=legs[day],start=day0+24*H*(day-1);
 return l.times.map((minutes,i)=>{
   const ix=l.start+(l.rev?-i:i),p=points[ix];
   const eta=day?start+(minutes+shift)*M+p.offset*H:now;
   const from=day?(l.until?eta:eta-H):now;
   const to=day?(l.until?start+(l.until[i]+shift)*M+p.offset*H:eta+H):from+3*H;
   return {p,ix,eta,from,to}
 })
}
const valid=Number.isFinite;
const fields=['precipitation','precipitation_probability','wind_gusts_10m','weather_code','temperature_2m','visibility'];
const validVisibility=v=>valid(v)&&v>=0&&v<=200000;
function wxURL(list,days=16){
 const params=new URLSearchParams({latitude:list.map(p=>p.lat).join(','),longitude:list.map(p=>p.lon).join(','),hourly:fields.join(','),forecast_days:days,past_days:2,timeformat:'unixtime',timezone:'GMT',wind_speed_unit:'kmh',precipitation_unit:'mm'});
 return 'https://api.open-meteo.com/v1/forecast?'+params
}
function normalizeForecast(raw,list,at=Date.now()){
 let data=Array.isArray(raw)?raw:[raw];
 if(data.length!==list.length)throw Error('Quantidade de pontos inesperada');
 return Object.fromEntries(data.flatMap((r,i)=>{
  let h=r?.hourly,p=list[i],n=h?.time?.length;
  if(!n||!Array.isArray(h.time)||!valid(r.latitude)||!valid(r.longitude)||Math.abs(r.latitude-p.lat)>.6||Math.abs(r.longitude-p.lon)>.6||!h.time.every((t,j)=>valid(t)&&t===h.time[0]+j*3600))return [];
  let start=h.time[0]*1000;
  if(start>at-23*H||start+(n-1)*H<at+3*H)return [];
  // A missing or incompatible variable must not erase independent severe signals.
  const units=r.hourly_units||{};
  const series=fields.map((k,j)=>{
   if(k==='visibility'){
    const values=units[k]==='m'&&Array.isArray(h[k])?h[k]:[];
    return Array.from({length:n},(_,x)=>validVisibility(values[x])?values[x]:null)
   }
   const usable=Array.isArray(h[k])&&(j!==0||units[k]==='mm')&&(j!==2||['km/h','kmh'].includes(units[k]));
   return Array.from({length:n},(_,x)=>{let v=usable?h[k][x]:null;return valid(v)&&(j===4?v>=-80&&v<75:v>=0&&v<=[600,100,500,99][j])?v:null})
  });
  if(!series.slice(0,4).some(a=>a.some(valid)))return [];
  return [[p.id,{at,start,series}]]
 }))
}
async function forecasts(days=16,only=points){
 const jobs=[];
 for(let i=0;i<only.length;i+=10){
  const list=only.slice(i,i+10);
  jobs.push((async()=>{
    const response=await fetch(wxURL(list,days),{signal:AbortSignal.timeout(16500),cache:'no-store'});
    if(!response.ok)throw Error('Open-Meteo HTTP '+response.status);
    return normalizeForecast(await response.json(),list)
  })())
 }
 const result=await Promise.allSettled(jobs);
 for(const j of result)if(j.status==='rejected')console.warn('Tempo indisponível',String(j.reason));
 return Object.assign({},...result.map(j=>j.value||{}))
}
function piece(value,bins){
 if(!valid(value))return 0;
 for(let i=1;i<bins.length;i++){
  let [x,y]=bins[i-1],[u,v]=bins[i];
  if(value<=u)return Math.round(y+(value-x)/(u-x)*(v-y))
 }
 return bins.at(-1)[1]
}
const scales=[
 [[0,0],[1,15],[3,30],[10,55],[20,80],[40,100]],
 [[0,0],[10,15],[25,30],[50,55],[80,80],[120,100]],
 [[0,0],[30,12],[40,30],[60,55],[80,80],[110,100]],
 [[0,0],[60,12],[100,22]]
];
function risk(rain,accum,wind,prob,storm,warning){
 const reasons=['Chuva em 1 h','Acumulado em 24 h','Rajadas','Chance de chuva','Trovoadas','Aviso oficial'];
 const vals=[rain,accum,wind,prob].map((x,i)=>piece(x,scales[i])).concat(storm?65:0,[0,45,75,95][warning]||0);
 const score=Math.max(...vals);
 return {score,reason:score?reasons[vals.lastIndexOf(score)]:'Sem sinal relevante'}
}
const level=v=>!valid(v)?4:v>=80?3:v>=55?2:v>=30?1:0;
const classes=['Baixo','Moderado','Alto','Muito alto','Sem dados'],colors=['#50dfb6','#ffcd5c','#ff904d','#ff627a','#96aabe'];
const fresh=(item,now,age)=>item&&valid(item.at)&&now-item.at<=age&&now-item.at>=-5*M;
function liveWarnings(source,now=Date.now()){
 if(!fresh(source,now,90*M)||!Array.isArray(source.items))return [];
 return source.items.filter(a=>a.end>now&&fresh({at:a.at??source.at},now,90*M))
}
function inspect(slot,data,now=Date.now()){
 const {from,to,p}=slot,wx=data.wx?.[p.id],source=data[p.uf==='PY'?'py':'br'];
 const noticeOK=!!(fresh(source,now,90*M)&&source.ok&&Array.isArray(source.items));
 const warnings=liveWarnings(source,now).filter(a=>a.ids.includes(p.id)&&a.start<to&&a.end>from);
 const warning=Math.max(0,...warnings.map(m=>m.level)), hours=[];
 let missing=false;
 for(let t=Math.floor(from/H)*H+H;t-H<to;t+=H){
  if(!fresh(wx,now,3*H)){missing=true;continue}
  let i=(t-wx.start)/H,[rain,prob,wind,code,temp,vis]=wx.series.map(a=>a?.[i]);
  if(![rain,prob,wind,code].some(valid)){missing=true;continue}
  const total=i>=23?wx.series[0].slice(i-23,i+1):[];
  let accum=total.length===24&&total.every(valid)?Math.round(total.reduce((a,b)=>a+b,0)*10)/10:null;
  let storm=[95,96,99].includes(code);
  const result=risk(rain,accum,wind,prob,storm,0);
  if(![rain,wind,code,accum,prob].every(valid)){
   missing=true;
   if(result.score<30){result.score=null;result.reason='Cobertura insuficiente'}
  }
  hours.push({t,rain,prob,wind,temp,visibility:validVisibility(vis)?vis:null,accum,code,...result})
 }
 const max=k=>{let values=hours.map(h=>h[k]).filter(valid);return values.length?Math.max(...values):null};
 const [rain,prob,wind,accum]=['rain','prob','wind','accum'].map(max);
 // Visibility is instantaneous. Exclude the last sample if it falls beyond the window.
 const distances=hours.filter(h=>h.t<=to&&valid(h.visibility)).map(h=>h.visibility);
 const visibility=distances.length?Math.min(...distances):null;
 const worst=hours.slice().sort((a,b)=>b.score-a.score)[0];
 let calc=risk(rain,accum,wind,prob,hours.some(h=>[95,96,99].includes(h.code)),warning);
 if(!hours.length&&!warning){calc.score=null;calc.reason='Previsão indisponível'}
 if(missing&&valid(calc.score)&&calc.score<30){calc.score=null;calc.reason='Cobertura insuficiente'}
 return {...slot,...calc,rain,prob,wind,accum,visibility,temp:worst?.temp??null,peak:worst?.t,hours,warnings,noticeOK,missing,at:wx?.at}
}
function report(day,data,now=Date.now(),shift=0){
 const rows=plan(day,now,shift).map(slot=>inspect(slot,data,now));
 const best=rows.filter(r=>valid(r.score)).sort((a,b)=>b.score-a.score)[0];
 const count=rows.filter(r=>valid(r.score)).length;
 const partial=rows.some(x=>x.missing||!x.noticeOK||!valid(x.score));
 return {rows,best,count,partial,score:partial&&best?.score<30?null:best?.score??null}
}
// Only a complete collection can supersede earlier alerts before expiry.
// Each retained alert keeps its own observation time across cache round trips.
function mergeWarnings(a,b){
 if(!valid(a?.at))return b;
 if(!valid(b?.at))return a;
 if(a.at>b.at||(a.at===b.at&&a.ok&&!b.ok))[a,b]=[b,a];
 if(b.ok)return b;
 const items=new Map();
 for(const src of [a,b])for(const item of liveWarnings(src,b.at)){
  const key=JSON.stringify([[...item.ids].sort(),item.title,item.level,item.start,item.end]);
  const at=item.at??src.at;
  if(!items.has(key)||items.get(key).at<at)items.set(key,{...item,at})
 }
 return {...b,ok:false,items:[...items.values()].sort((x,y)=>y.level-x.level||x.start-y.start)}
}
function mergeData(a,b){
 const next={wx:{...a.wx}};
 for(let p of points){let w=b.wx?.[p.id];if(w&&w.at>(next.wx[p.id]?.at||0))next.wx[p.id]=w}
 for(let k of ['br','py'])next[k]=mergeWarnings(a[k],b[k]);
 return next
}

