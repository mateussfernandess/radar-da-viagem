import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const route=JSON.parse(readFileSync('public/route.json'))
const code=['weather','avisos'].map(n=>readFileSync('public/'+n+'.js','utf8')).join('\n')
const {points,legs,plan,report,inspect,risk,time,date,normalizeForecast,wxURL,avBr,mergeData,liveWarnings}=Function('route',code+'\nreturn {points,legs,plan,report,inspect,risk,time,date,normalizeForecast,wxURL,avBr,mergeData,liveWarnings}')(route)
const H=3600000,now=Date.parse('2026-12-20T12:00:00Z')
class Clock extends Date{static now(){return now}}
const ids=points.map(p=>p.id)
const bridges=['grande','francisco']
assert.equal(legs.length,7)
assert.ok(points.length>=30)
assert.equal(new Set(ids).size,points.length)
assert.deepEqual(Object.keys(route.sites).sort(),[...bridges].sort())
assert.deepEqual(Function(readFileSync('public/track.js','utf8')+'\nreturn route')(),route)
const terrain=JSON.parse(readFileSync('public/terrain.json'))
assert.deepEqual([terrain.width,terrain.height],[609,481])
assert.equal(readFileSync('public/terrain.bin').length,terrain.width*terrain.height*2)
const prefixes={DF:'53',GO:'52',MG:'31',SP:'35'}
assert.deepEqual(new Set(points.map(p=>p.uf)),new Set(Object.keys(prefixes)))
for(const p of points){
 assert.equal(p.offset,3)
 assert.match(String(p.code),/^\d{7}$/)
 for(const code of p.codes||[])assert.match(String(code),/^\d{7}$/)
 assert.equal(String(p.code).slice(0,2),prefixes[p.uf])
 assert.deepEqual([p.lon,p.lat],route.coordinates[p.idx])
 assert.ok(p.lon>=terrain.west && p.lon<=terrain.east && p.lat>=terrain.south && p.lat<=terrain.north,p.id)
}
for(const [id,code] of Object.entries({bsb:5300108,sp:3550308,op:3146107,stm:3159100})){
 assert.equal(Number(points[ids.indexOf(id)].code),code)
}
// Cross-check against independent city and crossing references, allowing route simplification.
for(const [id,lon,lat] of [['bsb',-47.883,-15.798],['sp',-46.662,-23.603],['op',-43.505,-20.386],
  ['stm',-43.695,-20.787],['grande',-47.78545,-19.98341],['francisco',-45.25003,-18.18861]]){
 const p=points[ids.indexOf(id)]
 const tolerance=bridges.includes(id)?0.01:0.1
 assert.ok(p&&Math.hypot(lon-p.lon,lat-p.lat)<tolerance,id)
}
for(const id of bridges){
 const p=points[ids.indexOf(id)]
 assert.equal(route.sites[id].idx,p.idx)
 assert.equal(route.sites[id].road,id==='grande'?'BR-050':'BR-040')
 assert.match(route.sites[id].ref,/^https:\/\//)
}
const departures=['2026-12-27T05:00','2026-12-28T09:00','2026-12-29T10:00','2026-12-30T09:00','2026-12-31T12:00','2027-01-01T07:00']
const origins=['bsb','sp','sp','op','op','stm']
const destinations=['sp',null,'op',null,'stm','bsb']
assert.deepEqual(plan(0,now).map(r=>r.p.id).sort(),[...ids].sort())
const visited=new Set()
for(let d=1;d<legs.length;d++){
 const rows=plan(d,now),shifted=plan(d,now,90),leg=legs[d]
 const walking=d===2||d===4
 assert.equal(!!leg.walk,walking)
 assert.equal(!!leg.until,walking)
 assert.equal(rows[0].p.id,origins[d-1])
 assert.equal(rows[0].eta,Date.parse(departures[d-1]+'-03:00'))
 if(!walking)assert.equal(rows.at(-1).p.id,destinations[d-1])
 assert.deepEqual(rows.map(r=>r.p.id),leg.ids)
 assert.equal(leg.times.length,rows.length)
 assert.ok(leg.pins.length>0)
 rows.forEach((row,i)=>{
  visited.add(row.p.id)
  assert.equal(row.p,points[row.ix])
  assert.equal(row.eta,Date.parse(departures[d-1].slice(0,10)+'T00:00-03:00')+leg.times[i]*60000)
  assert.ok(!i||row.eta>rows[i-1].eta)
  assert.ok(row.from<=row.eta && row.eta<row.to)
  if(walking){
   assert.equal(row.from,row.eta)
   assert.equal(row.to,Date.UTC(2026,11,26+d,3,leg.until[i]))
  }
  else {
   assert.equal(row.from,row.eta-H)
   assert.equal(row.to,d===5&&row.p.id==='stm'?Date.parse('2027-01-01T01:00:00-03:00'):row.eta+H)
  }
  for(const key of ['eta','from','to'])assert.equal(shifted[i][key],row[key]+(d===5&&row.p.id==='stm'&&key==='to'?0:90*60000))
 })
 assert.deepEqual(rows.filter(r=>bridges.includes(r.p.id)).map(r=>r.p.id),d===1?['grande']:d===6?['francisco']:[])
}
assert.deepEqual(visited,new Set(ids))
assert.equal(date(plan(6,now)[0].eta),'01/01')
assert.equal(time(plan(6,now,90)[0].eta),'08:30')
assert.equal(date(plan(6,now,16*60)[0].eta),'01/01')
assert.equal(date(plan(6,now,16*60).at(-1).eta),'02/01')
const here=t=>plan(0,t).find(r=>r.p.id==='bsb')
const s=here(now), arr=(v)=>Array(460).fill(v)
let wx={at:now,start:now-48*H,series:[arr(0),arr(0),arr(6),arr(0),arr(23)]},data={wx:{bsb:wx}}
assert.equal(report(0,{},now).score,null)
assert.equal(report(0,data,now).partial,true)
assert.equal(inspect(s,data,now).hours.length,3)
assert.equal(inspect(s,data,now).score,2)
{
 const old=inspect(s,data,now)
 assert.equal(old.visibility,null)
 assert.ok(old.hours.every(h=>h.visibility===null))
 const keys=new URL(wxURL([s.p])).searchParams.get('hourly').split(',')
 assert.equal(keys[5],'visibility')
 const raw={latitude:s.p.lat,longitude:s.p.lon,
  hourly_units:{precipitation:'mm',wind_gusts_10m:'km/h',visibility:'m'},
  hourly:{time:arr(0).map((_,i)=>(wx.start+i*H)/1000),precipitation:arr(0),precipitation_probability:arr(0),
   wind_gusts_10m:arr(6),weather_code:arr(0),temperature_2m:arr(23),visibility:arr(24000)}}
 raw.hourly.visibility.splice(49,4,16000,350,12000,0)
 const fromModel=()=>({wx:normalizeForecast(raw,[s.p],now)})
 const model=fromModel(),row=report(0,model,now).rows.find(r=>r.p.id==='bsb')
 assert.equal(model.wx.bsb.series.length,6)
 assert.equal(row.visibility,350)
 assert.deepEqual(row.hours.map(h=>h.visibility),[16000,350,12000])
 assert.equal(row.score,old.score)
 assert.equal(row.missing,false)
 assert.equal(inspect(here(now+30*60000),model,now).visibility,350)
 assert.equal(inspect(here(now+H),model,now).visibility,0)
 assert.equal(inspect(s,model,now+4*H).visibility,null)
 for(const unit of ['km',undefined]){
  raw.hourly_units.visibility=unit
  assert.deepEqual(inspect(s,fromModel(),now),old)
 }
 raw.hourly_units.visibility='m'
 for(const bad of [arr(-1),arr('500'),arr(Infinity),arr(1e9),[],undefined]){
  raw.hourly.visibility=bad
  assert.deepEqual(inspect(s,fromModel(),now),old)
 }
 console.log('Visibilidade estimada em metros, janelas e compatibilidade do índice OK')
}
wx.series[0][49]=20
assert.equal(inspect(s,data,now).score,80)
wx.series[0][49]=null
assert.equal(inspect(s,data,now).score,null)
wx.series[0][49]=0
assert.equal(inspect(s,data,now+4*H).score,null)
assert.equal(risk(1,82,0,40,false,0).score,81)
assert.equal(risk(1,0,0,0,true,0).score,65)
data.br={at:now,ok:true,items:[{ids:['bsb'],start:now-H,end:now+H,level:3}]}
assert.equal(inspect(s,data,now).score,95)
assert.equal(inspect(s,data,now+H).score,2)
assert.equal(inspect(plan(1)[0],data,now).score,2)
assert.equal(inspect(plan(0,now).find(r=>r.p.id!=='bsb'),data,now).score,null)
assert.throws(()=>normalizeForecast([],points,now))
assert.equal(mergeData(data,{wx:{bsb:{at:now-1}}}).wx.bsb.at,now)
{
 const minute=60000,late=now+59*minute,window=here(late)
 assert.equal(window.from,late)
 assert.equal(window.to-late,3*H)
 const model=structuredClone(wx)
 model.series[0][52]=20
 assert.equal(inspect(window,{wx:{bsb:model}},late).score,80)
 assert.equal(inspect(window,{wx:{bsb:model}},late).hours.length,4)
 assert.equal(inspect(s,{wx:{bsb:model}},now).score,2)
 const source={at:now,ok:true,items:[]}
 const all={br:source,wx:Object.fromEntries(points.map(p=>[p.id,structuredClone(wx)]))}
 assert.equal(report(0,all,now).score,2)
 for(const br of [{...source,ok:false},undefined]){
  const r=report(0,{...all,br},now)
  assert.equal(r.partial,true)
  assert.equal(r.best.score,2)
  assert.equal(r.score,null)
 }
 assert.equal(report(0,all,now+91*minute).score,null)
 const bridge=plan(0,now).find(x=>x.p.id==='grande')
 delete all.wx.grande
 assert.equal(report(0,all,now).count,points.length-1)
 assert.equal(report(0,all,now).score,null)
 all.wx.grande=structuredClone(wx)
 const series=all.wx.grande.series
 series[0][49]=null
 series[2][49]=105
 const gust=report(0,all,now)
 assert.equal(gust.partial,true)
 assert.equal(gust.best.p.id,'grande')
 assert.equal(gust.score,risk(null,null,105,0,false,0).score)
 series[2][49]=null
 series[3][49]=99
 assert.equal(report(0,all,now).score,65)
 series[3][49]=0
 assert.equal(inspect(bridge,all,now).score,null)
 assert.equal(inspect(bridge,all,now).hours[0].score,null)
 const raw={latitude:bridge.p.lat,longitude:bridge.p.lon,hourly_units:{wind_gusts_10m:'km/h'},
  hourly:{time:arr(0).map((_,i)=>(wx.start+i*H)/1000),wind_gusts_10m:arr(105)}}
 const noRain=normalizeForecast(raw,[bridge.p],now)
 assert.equal(inspect(bridge,{wx:noRain},now).score,gust.score)
 raw.hourly_units.wind_gusts_10m='mph'
 assert.deepEqual(normalizeForecast(raw,[bridge.p],now),{})
 raw.hourly.weather_code=arr(95)
 assert.equal(inspect(bridge,{wx:normalizeForecast(raw,[bridge.p],now)},now).score,65)
 const warning={ids:['grande'],title:'Chuva forte',level:3,start:now-H,end:now+4*H}
 const other={...warning,ids:['op'],level:1}
 const prior={br:{...source,items:[warning]}}
 const partial={br:{at:now+30*minute,ok:false,items:[other]}}
 const merged=mergeData(prior,partial)
 assert.equal(merged.br.ok,false)
 assert.equal(merged.br.items.length,2)
 assert.equal(merged.br.items[0].at,now)
 assert.equal(inspect(bridge,merged,now+30*minute).score,95)
 const replay=JSON.parse(JSON.stringify(merged))
 assert.deepEqual(mergeData(replay,replay).br,merged.br)
 const retry=mergeData(replay,{br:{at:now+75*minute,ok:false,items:[]}})
 assert.equal(liveWarnings(retry.br,now+90*minute).length,2)
 assert.deepEqual(liveWarnings(retry.br,now+91*minute).map(x=>x.level),[1])
 assert.equal(inspect(bridge,retry,now+91*minute).score,null)
 assert.equal(liveWarnings(retry.br,now+121*minute).length,0)
 assert.equal(mergeData(retry,{br:{...source,at:now+80*minute}}).br.items.length,0)
 console.log('Janela móvel, lacunas da previsão e validade individual dos avisos OK')
}
{
 const alert={id_aviso:101,descricao:'Chuvas intensas',data_inicio:'2026-12-20',hora_inicio:'08:00',data_fim:'2026-12-20',hora_fim:'11:00',geocodes:'5300108,3550308',severidade:'Perigo'}
 const a=avBr({hoje:[alert]},points,now)
 assert.equal(a.ok,true)
 const expected=points.filter(p=>[p.code,...p.codes||[]].some(c=>['5300108','3550308'].includes(String(c)))).map(p=>p.id)
 assert.deepEqual(a.items[0].ids,expected)
 assert.ok(['bsb','sp','ibi','pau'].every(id=>expected.includes(id)))
 assert.equal(a.items[0].level,2)
 assert.equal(a.items[0].end,now+2*H)
 assert.equal(avBr({hoje:[alert]},points,now+2*H).items.length,0)
 assert.equal(avBr({hoje:[{...alert,data_fim:'2026-02-30'}]},points,now).ok,false)
 assert.throws(()=>avBr({hoje:null},points,now))
 const samplePoints=[{id:'crossing',code:'3100000',codes:['3500000'],lat:-20,lon:-47},
  {id:'neighbor',code:'3100001',lat:-20.1,lon:-47.1}]
 const border=avBr({hoje:[],futuro:[{...alert,geocodes:null,municipios:[{codigo:3500000}]}]},samplePoints,now)
 assert.deepEqual(border.items[0].ids,['crossing'])
 const area={type:'Polygon',coordinates:[[[-47.2,-20.2],[-47.2,-19.9],[-46.9,-19.9],[-46.9,-20.2],[-47.2,-20.2]],
  [[-47.03,-20.03],[-46.97,-20.03],[-46.97,-19.97],[-47.03,-19.97],[-47.03,-20.03]]]}
 const geo=avBr({hoje:[{...alert,geocodes:'',poligono:area}]},samplePoints,now)
 assert.deepEqual(geo.items[0].ids,['neighbor'])
 assert.deepEqual(avBr({hoje:[{...alert,id_sequencia:2,encerrado:1},alert]},points,now),{ok:true,items:[]})
 const partial=avBr({hoje:[alert,{...alert,id_aviso:102,geocodes:'',poligono:{type:'MultiPolygon'}}]},points,now)
 assert.equal(partial.ok,false)
 assert.deepEqual(partial.items,a.items)
 const queries=[]
 const fake=async(url,opts)=>{
  queries.push(new URL(url).hostname)
  assert.equal(opts.redirect,'error')
  return new Response(JSON.stringify({hoje:[alert]}))
 }
 const collect=Function('route','fetch','Date',code+'\nreturn avFetch')(route,fake,Clock)
 assert.deepEqual(await collect(points),{br:{at:now,...a}})
 assert.deepEqual(queries,['apiprevmet3.inmet.gov.br'])
}
{
 // Exercise every coordinate in the forecast batches, including a single-location response.
 const batches=[]
 const hourlyTime=arr(0).map((_,i)=>(wx.start+i*H)/1000)
 const fake=async url=>{
  const {hostname,searchParams:q}=new URL(url)
  assert.equal(hostname,'api.open-meteo.com')
  assert.equal(q.get('timezone'),'GMT')
  const lat=q.get('latitude').split(',').map(Number),lon=q.get('longitude').split(',').map(Number)
  assert.equal(lat.length,lon.length)
  const list=lat.map((latitude,i)=>({latitude,longitude:lon[i],
    hourly_units:{wind_gusts_10m:'km/h',precipitation:'mm',visibility:'m'},
    hourly:{time:hourlyTime,precipitation:arr(0),precipitation_probability:arr(0),wind_gusts_10m:arr(6),
            weather_code:arr(0),temperature_2m:arr(24),visibility:arr(8000)}}))
  batches.push(list.map(r=>[r.longitude,r.latitude]))
  return new Response(JSON.stringify(list.length===1?list[0]:list))
 }
 const forecasts=Function('route','fetch','Date',code+'\nreturn forecasts')(route,fake,Clock)
 const wxByPoint=await forecasts()
 assert.equal(batches.length,Math.ceil(points.length/10))
 assert.ok(batches.every(list=>list.length>0&&list.length<=10))
 assert.deepEqual(batches.flat(),points.map(p=>[p.lon,p.lat]))
 assert.deepEqual(Object.keys(wxByPoint).sort(),[...ids].sort())
 assert.deepEqual(await forecasts(16,[points.at(-1)]),{[ids.at(-1)]:wxByPoint[ids.at(-1)]})
 for(let d=0;d<legs.length;d++){
  const r=report(d,{wx:wxByPoint,br:{at:now,ok:true,items:[]}},now)
  assert.equal(r.partial,false)
  assert.equal(r.count,plan(d,now).length)
  assert.equal(r.score,2)
 }
}
console.log('Roteiro, horários BRT, virada do ano, INMET, cobertura, risco e terreno OK')
const reporter=readFileSync('public/reporter.js','utf8')
const mood=Function('valid','H',reporter.slice(reporter.indexOf('function moodFor'),reporter.indexOf('function briefing'))+'\n;return moodFor')(Number.isFinite,H)
const sample={rows:[{noticeOK:true,to:now+H,eta:now+H}],partial:false,count:1}
for(let [score,expected] of [[0,0],[29,0],[30,1],[54,1],[55,2],[79,2],[80,3],[null,4]])assert.equal(mood({...sample,score},now,0,false),expected)
assert.equal(mood({...sample,score:20},now,0,true),1)
assert.equal(mood({...sample,score:10,count:0},now,0,false),4)
assert.equal(mood({...sample,score:20},now+2*H,1,false),5)
assert.equal(mood({...sample,score:20},now-90*H,1,false),1)
assert.equal(mood({...sample,score:95,count:0},now,1,true),3)
const sprite=readFileSync('public/leitao.png')
assert.equal(sprite.readUInt32BE(16),864)
assert.equal(sprite.readUInt32BE(20),576)
assert.equal(sprite[25],6)
console.log('Expressões do repórter e transparência do atlas OK')

// Render the same catalog and route choices as the browser without requesting any camera.
{
 const html=readFileSync('public/index.html','utf8')
 const scripts=[...html.matchAll(/<script src="([a-z0-9-]+)\.js\?/g)].map(m=>m[1])
 const elements={}
 const $=key=>elements[key]??={querySelectorAll:()=>[],querySelector:()=>null,style:{setProperty(){}},classList:{toggle(){}},children:[],replaceChildren(){this.innerHTML=''},showModal(){this.open=true}}
 const document={getElementById:$,querySelectorAll:()=>[]}
 const window={addEventListener(){}},navigator={onLine:true}
 const js=scripts.map(name=>readFileSync('public/'+name+'.js','utf8')).join('\n').replace(/\nstart\(\);\s*$/,'')
 const test=Function('document','window','navigator','Date',js+`
  reports=legs.map((_,d)=>report(d,{wx:{}},Date.now()));
  return {cameras,forRoute,camerasAt,viewUrl,openCameras,drawCameras,cameraBrief,formatDistance,frameElement,
   bridgeFrames,bridgeLinks,captureTime,syncBridgeLink,detailFrames,satHash,
   showLayer:(id,layer,frames,extras)=>{satData=frames;detailData=extras;satAttempt=Date.now();openSatellite(id,layer)},
   renderLayer:(mode,extra,choice='latest')=>{satLayer=mode;satChoice=choice;return groundHtml({},extra)},
   setDay:d=>{day=d},setFilter:v=>{$('camFilter').value=v;drawCameras()}}
 `)(document,window,navigator,Clock)
 const source=cam=>test.viewUrl(cam)||cam.url
 assert.ok(test.cameras.length>=10)
 assert.equal(new Set(test.cameras.map(source)).size,test.cameras.length)
 assert.ok(test.cameras.every(c=>ids.includes(c.hub)&&source(c).startsWith('https://')))
 assert.ok(test.cameras.some(c=>c.windy))
 assert.ok(test.cameras.some(c=>c.cctv))
 assert.deepEqual(test.cameras.filter(c=>c.cet).map(c=>c.hub).sort(),['ibi','pau','sp'])
 assert.ok(test.cameras.some(c=>!test.viewUrl(c)&&c.url))
 for(let d=0;d<legs.length;d++){
  const rows=plan(d,now),list=test.forRoute(rows)
  const expected=test.cameras.filter(cam=>rows.some(r=>r.p.id===cam.hub))
  assert.ok(list.length>0,'Câmera ausente no dia '+d)
  assert.deepEqual(list.map(source).sort(),expected.map(source).sort())
  test.setDay(d)
  test.openCameras()
  test.setFilter('leg')
  assert.equal(($('camGrid').innerHTML.match(/class="cam-tile"/g)||[]).length,expected.length)
  assert.equal(($('camCrossings').innerHTML.match(/class="cam-crossing"/g)||[]).length,d===0?2:d===1||d===6?1:0)
  assert.ok(!$('camGrid').innerHTML.includes('undefined'))
 }
 for(const id of bridges){
  test.openCameras(id)
  assert.equal($('camGrid').innerHTML,'')
  assert.match($('camCrossings').innerHTML,/Sem câmera confirmada/)
  assert.ok($('camCrossings').innerHTML.includes('data-satellite="'+id+'"'))
  assert.ok($('camCrossings').innerHTML.includes('data-news="'+route.sites[id].road+'"'))
  assert.match($('camContext').innerHTML,id==='grande'?/ecoviasminasgoias\.com\.br/:/viacristais\.com\.br/)
 }
 test.openCameras('bh')
 assert.match($('camGrid').innerHTML,/1793904953/)
 test.openCameras('sp')
 assert.match($('camGrid').innerHTML,/cetsp\.com\.br/)
 assert.match($('camGrid').innerHTML,/<img [^>]*?\/Cams\/222\/1\.jpg/)
 assert.equal(test.formatDistance(700),'700 m')
 navigator.onLine=false
 test.setFilter('route')
 assert.doesNotMatch($('camGrid').innerHTML,/<iframe|<img/)
 assert.match($('camGrid').innerHTML,/Sem conexão/)
 $('dialog').open=false
 $('dialog').onclose()
 assert.equal($('content').innerHTML,'')
 console.log('Mosaico, visores, ausência de imagem nas pontes e seleção nas sete abas OK')
 assert.equal(test.captureTime(now),'20/12/2026 às 09:00 BRT')
 assert.equal(test.captureTime(Date.parse('2027-01-01T02:59Z')),'31/12/2026 às 23:59 BRT')
 assert.equal(test.captureTime(Date.parse('2027-01-01T03:00Z')),'01/01/2027 às 00:00 BRT')
 window.location=new URL('https://example.com/radar/?v=2#satelite-grande')
 window.history={replaceState(state,title,url){window.location=new URL(url,window.location)}}
 test.syncBridgeLink('francisco')
 assert.equal(window.location.href,'https://example.com/radar/?v=2#satelite-francisco')
 test.syncBridgeLink()
 assert.equal(window.location.href,'https://example.com/radar/?v=2')
 window.location.hash='#cameras'
 test.syncBridgeLink()
 assert.equal(window.location.hash,'#cameras')
 assert.equal(test.satHash.test('#satelite-grande-undefined'),false)
 for(const id of bridges){
  const other=bridges.find(x=>x!==id)
  const point=route.coordinates[route.sites[id].idx]
  const coords=new URL(test.bridgeLinks(id).google).searchParams.get('center')
  assert.equal(coords,point[1]+','+point[0])
  const latest={at:now-H,file:id+'-'+(now-H)+'.jpg',obscured:38,center:true}
  const clear={at:now-96*H,file:id+'-'+(now-96*H)+'.jpg',obscured:1,center:false}
  const goes={at:now-80*60000,file:id+'-goes.png'}
  const site={point,latest,clear,goes}
  const sat={v:1,sites:{[id]:site,[other]:site}}
  assert.deepEqual(test.bridgeFrames(sat,id,now),{latest,clear,goes})
  assert.deepEqual(test.bridgeFrames(sat,other,now),{})
  assert.equal(test.bridgeFrames(sat,id,now+11*60000).goes,undefined)
  assert.equal(test.bridgeFrames(sat,id,now-2*H).latest,undefined)
  assert.equal(test.bridgeFrames(sat,id,now+151*24*H).clear,undefined)
  assert.deepEqual(test.bridgeFrames(null,id,now),{})
  const radarShot=(at)=>({at,orbit:89,file:id+'-sar-'+at+'.jpg'})
  const more={point,sar:radarShot(now-H),prior:radarShot(now-289*H),
    inpe:{at:now-2500*H,mode:'pan',file:id+'-inpe-'+(now-2500*H)+'.jpg'},
    gfm:{at:now-H,coverage:18.9,excluded:81.1,file:id+'-gfm-'+(now-H)+'.png'}}
  const details={v:1,sites:{[id]:more,[other]:more}}
  assert.deepEqual(test.detailFrames(details,other,now),{})
  const layers=test.detailFrames(details,id,now)
  assert.equal(Object.keys(layers).length,4)
  for(const mode of ['foto','inpe','sar','gfm']){
   test.showLayer(id,mode,sat,details)
   const rendered=$('satPictures').innerHTML
   assert.ok(rendered.includes((mode==='foto'?latest:layers[mode]).file))
   assert.ok(rendered.includes(goes.file))
   assert.doesNotMatch(rendered,/undefined/)
   assert.deepEqual(test.satHash.exec(window.location.hash).slice(1),[id,mode==='foto'?undefined:mode])
  }
  assert.match(test.renderLayer('gfm',layers),/18,9%/)
  assert.match(test.renderLayer('inpe',layers),/Referência histórica/)
  assert.match(test.renderLayer('sar',layers,'prior'),new RegExp(more.prior.file))
  assert.match(test.renderLayer('sar',{}),/Sem recorte disponível/)
  assert.deepEqual(Object.keys(test.detailFrames(details,id,now+46*24*H)),['inpe'])
  more.prior.orbit=88
  more.gfm.coverage=98
  more.inpe.file='../fora.jpg'
  assert.deepEqual(Object.keys(test.detailFrames(details,id,now)),['sar'])
  site.clear={...clear,center:true}
  assert.equal(test.bridgeFrames(sat,id,now).clear,undefined)
  site.latest={...latest,file:'../outro.jpg'}
  assert.equal(test.bridgeFrames(sat,id,now).latest,undefined)
 }
 console.log('Pontes, datas locais, oito links, filtro de nuvens e expiração do infravermelho OK')
}
