import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {section,roadForecast} from './estrada.mjs'

const route=JSON.parse(readFileSync('public/route.json'))
const {points,plan,legs}=Function('route',readFileSync('public/weather.js','utf8')+'\nreturn {points,plan,legs}')(route)
const H=3600000, M=60000
const feed=(at)=>{
 const list=(n)=>Array(72).fill(n)
 const wx=Object.fromEntries(points.map(p=>[p.id,{at,start:Math.floor(at/H)*H-48*H,series:[0,0,0,0,25].map(list)}]))
 return {v:2,wx,br:{at,ok:true,items:[]}}
}
assert.equal(legs.length,7)
assert.ok(points.every(p=>p.offset===3))
assert.equal(new Set(plan(0).map(r=>r.p.id)).size,points.length)
for(const [when,day,label] of [
 ['2026-12-21T12:00Z',0,/Rota completa/],
 ['2026-12-27T03:00Z',1,/Brasília.*São Paulo/],
 ['2026-12-28T03:00Z',2,/São Paulo/],
 ['2026-12-29T03:00Z',3,/São Paulo.*Ouro Preto/],
 ['2026-12-30T03:00Z',4,/Ouro Preto/],
 ['2026-12-31T03:00Z',5,/Ouro Preto.*Santana/],
 ['2027-01-01T03:00Z',6,/Santana.*Brasília/],
 ['2027-01-02T03:10Z',6,/Santana.*Brasília/],
 ['2027-01-02T06:00Z',0,/Rota completa/]
]){
 const at=Date.parse(when),f=roadForecast(feed(at),at)
 assert.equal(section(at),day)
 assert.equal(f.v,1)
 assert.match(f.leg,label)
 assert.deepEqual(f.sources,['Open-Meteo (CC BY 4.0)','INMET'])
 assert.ok(f.points.length>0&&f.points.length<=128)
 assert.deepEqual(f.points,plan(day,at).map(({p})=>({name:p.name,lat:p.lat,lon:p.lon,score:0})))
 if(!day){
   assert.ok(f.path.length>f.points.length&&f.path.length<=256)
   assert.equal(f.path[0],f.path.at(-1))
   assert.deepEqual(f.path.map(j=>f.points[j].name),legs.slice(1).flatMap((_,i)=>plan(i+1,at))
      .filter(({p},i,arr)=>!i||p.id!==arr[i-1].p.id).map(({p})=>p.name))
 }else assert.equal(f.path,undefined)
 if(day===2||day===4)assert.ok(legs[day].walk)
 assert.equal(f.score,0)
 assert.equal(f.partial,false)
 assert.equal(f.window,'Próximas 3 h')
 assert.equal(f.until,at+90*M)
 assert.ok(f.points.every(p=>p.lat>=-25&&p.lat<=-14&&p.lon>=-58&&p.lon<=-42))
 if(when.endsWith('T03:00Z')||when.endsWith('T06:00Z')){
   const before=at-5*M
   assert.equal(section(before),day?day-1:6)
   assert.equal(roadForecast(feed(before),before).until,at)
 }
}
const at=Date.parse('2026-12-31T10:37Z'), data=feed(at)
const origin=plan(1,at)[0].p, local=plan(5,at)[0].p, stop=plan(5,at).at(-1).p
data.wx[origin.id].series[2][49]=120
assert.equal(roadForecast(data,at).score,0,'Ignorar pontos fora do trecho')
data.br.ok=false
assert.equal(roadForecast(data,at).score,null)
data.wx[stop.id].series[0][52]=null
data.wx[stop.id].series[2][52]=105
let f=roadForecast(data,at)
assert.equal(f.point,stop.name)
assert.equal(f.reason,'Rajadas')
assert.equal(f.level,'Muito alto')
assert.equal(f.partial,true)
assert.equal(f.score,Math.max(...f.points.map(x=>x.score)))
data.br.items=[{ids:[local.id],start:at-H,end:at+2*H,at:at-85*M,level:3,title:'Chuva'}]
assert.equal(roadForecast(data,at).until,at+5*M)
assert.equal(roadForecast(data,at+4*H).score,null)
assert.equal(roadForecast({},at).score,null)
console.log('Central OK, seis dias em BRT, visitas urbanas, volta, virada, ausência de dados e expiração')
