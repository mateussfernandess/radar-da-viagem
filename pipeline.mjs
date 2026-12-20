import {readFileSync,writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {roadForecast} from './estrada.mjs'
const route=createRequire(import.meta.url)('./public/route.json')
const code=['weather','avisos'].map(name=>readFileSync('public/'+name+'.js','utf8')).join('\n')
const {points,forecasts,avFetch,report,mergeData}=Function('route',code+'\nreturn {points,forecasts,avFetch,report,mergeData}')(route)
const now=Date.now()
let [wx,alerts]=await Promise.all([forecasts(),avFetch(points)])
const missing=points.filter(p=>!wx[p.id]);
if(missing.length){
 console.log('Repetindo consulta para',missing.length,'pontos');
 await new Promise(r=>setTimeout(r,2300))
 Object.assign(wx,await forecasts(16,missing))
}
let data={v:1,at:now,wx,...alerts}
console.log('Previsão',Object.keys(wx).length,'de',points.length,'INMET',data.br.ok,data.br.items.length,'DMH',data.py.ok,data.py.items.length)
if(!data.br.ok||!data.py.ok||Object.keys(wx).length<points.length){
 try{
 const previous=await fetch('https://mateussfernandess.github.io/radar-da-viagem/dados.json',{signal:AbortSignal.timeout(8500),redirect:'error'})
 if(previous.ok){
  const old=await previous.json()
  if(old.v===1&&now-old.at<3*3600000&&old.at<=now)data={...data,...mergeData(old,data)}
 }
 }catch{ console.warn('Sem coleta anterior acessível') }
}
data.summary=Array.from({length:6},(_,d)=>{
 const r=report(d,data,now)
 return {day:d,score:r.score,count:r.count,partial:r.partial,point:r.best?.p.name}
})
console.table(data.summary)
if(!Object.keys(data.wx).length)console.log('::warning::Previsão indisponível. O navegador tentará a consulta direta.')
writeFileSync('public/dados.json',JSON.stringify(data))
const car=roadForecast(data,Date.now())
console.log('Android Auto',car.leg,car.points.length,'pontos',car.level,car.point,car.reason,'parcial',car.partial)
if(car.partial)console.warn('::warning::Cobertura parcial ou indisponível para a central')
writeFileSync('public/estrada.json',JSON.stringify(car))

