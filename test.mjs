import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const route=JSON.parse(readFileSync('public/route.json'))
const code=['weather','avisos'].map(n=>readFileSync('public/'+n+'.js','utf8')).join('\n')
const {points,plan,report,inspect,risk,time,date,normalizeForecast,avBr,avCap,mergeData,liveWarnings}=Function('route',code+'\nreturn {points,plan,report,inspect,risk,time,date,normalizeForecast,avBr,avCap,mergeData,liveWarnings}')(route)
const H=3600000,now=Date.parse('2026-12-20T12:00:00Z')
assert.equal(points.length,22)
assert.deepEqual(points.slice(-6).map(p=>p.id),['bri','mar','dou','ita','pon','pjc'])
assert.deepEqual(points.slice(-6).map(p=>p.lon),[-55.15981,-55.1678,-55.51122,-55.575,-55.7203,-55.7387])
assert.equal(readFileSync('public/track.js','utf8'),'const route='+JSON.stringify(route)+';')
assert.equal(plan(1)[0].eta,Date.parse('2026-12-28T11:00:00Z'))
assert.equal(plan(2).find(r=>r.p.id==='cha').eta,Date.parse('2026-12-29T13:30:00Z'))
assert.equal(plan(4).at(-1).p.id,'cgr')
assert.equal(plan(4)[0].eta,Date.parse('2026-12-31T10:00:00Z'))
assert.equal(plan(4).at(-1).eta,Date.parse('2026-12-31T15:00:00Z'))
assert.equal(plan(5)[0].p.id,'cgr')
assert.equal(plan(5,now,90)[0].eta,Date.parse('2027-01-01T13:30:00Z'))
assert.equal(date(plan(5).at(-1).eta),'02/01')
for(let d=1;d<=5;d++)plan(d).forEach((q,i,l)=>assert.ok(!i||q.eta>l[i-1].eta))
const s=plan(0,now)[0], arr=(v)=>Array(460).fill(v)
let wx={at:now,start:now-48*H,series:[arr(0),arr(0),arr(6),arr(0),arr(23)]},data={wx:{bsb:wx}}
assert.equal(report(0,{},now).score,null)
assert.equal(report(0,data,now).partial,true)
assert.equal(inspect(s,data,now).hours.length,3)
assert.equal(inspect(s,data,now).score,2)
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
assert.equal(inspect(plan(0,now)[1],data,now).score,null)
assert.throws(()=>normalizeForecast([],points,now))
assert.equal(mergeData(data,{wx:{bsb:{at:now-1}}}).wx.bsb.at,now)
{
 const minute=60000,late=now+59*minute,window=plan(0,late)[0]
 assert.equal(window.from,late)
 assert.equal(window.to-late,3*H)
 const model=structuredClone(wx)
 model.series[0][52]=20
 assert.equal(inspect(window,{wx:{bsb:model}},late).score,80)
 assert.equal(inspect(window,{wx:{bsb:model}},late).hours.length,4)
 assert.equal(inspect(s,{wx:{bsb:model}},now).score,2)
 const source={at:now,ok:true,items:[]}
 const all={br:source,py:source,wx:Object.fromEntries(points.map(p=>[p.id,structuredClone(wx)]))}
 assert.equal(report(0,all,now).score,2)
 for(const k of ['br','py']){
  const r=report(0,{...all,[k]:{...source,ok:false}},now)
  assert.equal(r.partial,true)
  assert.equal(r.best.score,2)
  assert.equal(r.score,null)
 }
 assert.equal(report(0,all,now+91*minute).score,null)
 const bridge=plan(0,now).find(x=>x.p.id==='dou')
 delete all.wx.dou
 assert.equal(report(0,all,now).count,21)
 assert.equal(report(0,all,now).score,null)
 all.wx.dou=structuredClone(wx)
 const series=all.wx.dou.series
 series[0][49]=null
 series[2][49]=105
 const gust=report(0,all,now)
 assert.equal(gust.partial,true)
 assert.equal(gust.best.p.id,'dou')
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
 const warning={ids:['dou'],title:'Chuva forte',level:3,start:now-H,end:now+4*H}
 const other={...warning,ids:['gyn'],level:1}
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
const a=avBr({hoje:[{id_aviso:101,descricao:'Chuvas intensas',data_inicio:'2026-12-20',hora_inicio:'08:00',data_fim:'2026-12-20',hora_fim:'11:00',geocodes:'5300108,5006606',severidade:'Perigo'}]},points,now)
assert.deepEqual(a.items[0].ids,['bsb','dou','ita','pon'])
assert.equal(a.items[0].level,2)
assert.equal(a.items[0].end,now+2*H)
assert.equal(readFileSync('public/terrain.bin').length,609*481*2)
console.log('Roteiro, fusos, virada do ano, avisos, cobertura, risco e terreno OK')
const mood=Function('valid','H',readFileSync('public/reporter.js','utf8').split("$('reporter').onclick")[0]+'\n;return moodFor')(Number.isFinite,H)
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
