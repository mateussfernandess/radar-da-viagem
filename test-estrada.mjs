import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {section,roadForecast} from './estrada.mjs'

const route=JSON.parse(readFileSync('public/route.json'))
const {points}=Function('route',readFileSync('public/weather.js','utf8')+'\nreturn {points}')(route)
const H=3600000, M=60000
const feed=(at)=>{
 const list=(n)=>Array(72).fill(n)
 const wx=Object.fromEntries(points.map(p=>[p.id,{at,start:Math.floor(at/H)*H-48*H,series:[0,0,0,0,25].map(list)}]))
 return {wx,br:{at,ok:true,items:[]},py:{at,ok:true,items:[]}}
}
for(const [when,day,n,first,last] of [
 ['2026-12-20T12:00Z',0,22,'Brasília','Pedro Juan Caballero'],
 ['2026-12-28T03:00Z',1,9,'Brasília','Jataí'],
 ['2026-12-29T09:00Z',2,13,'Jataí','Ponta Porã'],
 ['2026-12-30T12:00Z',3,2,'Ponta Porã','Pedro Juan Caballero'],
 ['2026-12-31T10:00Z',4,7,'Ponta Porã','Campo Grande'],
 ['2027-01-02T03:10Z',5,15,'Campo Grande','Brasília'],
 ['2027-01-02T06:00Z',0,22,'Brasília','Pedro Juan Caballero']
]){
 const at=Date.parse(when),f=roadForecast(feed(at),at)
 assert.equal(section(at),day)
 assert.equal(f.points.length,n)
 assert.equal(f.points[0].name,first)
 assert.equal(f.points.at(-1).name,last)
 assert.equal(f.score,0)
 assert.equal(f.partial,false)
 assert.equal(f.window,'Próximas 3 h')
 assert.equal(f.until,at+90*M)
 assert.ok(f.points.every(p=>p.lat>=-25&&p.lat<=-14&&p.lon>=-58&&p.lon<=-46))
}
const at=Date.parse('2026-12-31T10:37Z'), data=feed(at)
data.py.ok=false
data.wx.bsb.series[2][49]=120
assert.equal(roadForecast(data,at).score,0,'Ignorar pontos e fontes fora do trecho')
data.br.ok=false
assert.equal(roadForecast(data,at).score,null)
data.wx.dou.series[0][52]=null
data.wx.dou.series[2][52]=105
let f=roadForecast(data,at)
assert.equal(f.point,'Ponte do rio Dourados')
assert.equal(f.reason,'Rajadas')
assert.equal(f.level,'Muito alto')
assert.equal(f.partial,true)
assert.equal(f.score,Math.max(...f.points.map(x=>x.score)))
data.br.items=[{ids:['bri'],start:at-H,end:at+2*H,at:at-85*M,level:3,title:'Chuva'}]
assert.equal(roadForecast(data,at).until,at+5*M)
assert.equal(roadForecast(data,at+4*H).score,null)
assert.equal(roadForecast({},at).score,null)
const change=Date.parse('2026-12-31T03:55Z')
assert.equal(roadForecast(feed(change),change).until,change+5*M)
console.log('Central OK, trecho local, ponte, virada do ano, fonte ausente, expiração e hora parcial')
