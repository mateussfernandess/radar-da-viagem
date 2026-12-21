import {readFileSync,writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {roadForecast} from './estrada.mjs'
const route=createRequire(import.meta.url)('./public/route.json')
const code=['weather','avisos'].map(name=>readFileSync('public/'+name+'.js','utf8')).join('\n')
const {points,legs,forecasts,avFetch,report,mergeData}=Function('route',code+'\nreturn {points,legs,forecasts,avFetch,report,mergeData}')(route)
// A nova viagem deve descartar toda coleta do antigo corredor, inclusive alertas ainda vigentes.
const version=2
const region={DF:'53',GO:'52',MG:'31',SP:'35'}
for(const p of points){
 if(!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||!/^\d{7}$/.test(String(p.code))||
    String(p.code).slice(0,2)!==region[p.uf]||
    (p.codes!=null&&(!Array.isArray(p.codes)||!p.codes.every(c=>/^\d{7}$/.test(String(c)))))){
  throw Error('Ponto sem coordenadas ou município válido: '+p.id)
 }
}
if(!points.length||new Set(points.map(p=>p.id)).size!==points.length)throw Error('Pontos ausentes ou repetidos')
const now=Date.now()
const [wx,alerts]=await Promise.all([forecasts(16,points),avFetch(points)])
// Retente uma resposta incompleta sem estender a validade dos avisos já lidos.
if(!alerts.br.ok){
 console.warn('INMET sem confirmação. Repetindo a consulta.')
 await new Promise(r=>setTimeout(r,2300))
 const retry=await avFetch(points)
 alerts.br=mergeData({wx:{},br:alerts.br},retry).br
}
const missing=points.filter(p=>!wx[p.id]);
if(missing.length){
 console.log('Repetindo consulta para',missing.length,'pontos');
 await new Promise(r=>setTimeout(r,2300))
 Object.assign(wx,await forecasts(16,missing))
}
let data={v:version,at:now,wx,...alerts}
console.log('Previsão',Object.keys(wx).length,'de',points.length,'INMET',data.br.ok,data.br.items.length)
if(!data.br.ok||Object.keys(wx).length<points.length){
 try{
 const previous=await fetch('https://mateussfernandess.github.io/radar-da-viagem/dados.json',{signal:AbortSignal.timeout(8500),redirect:'error'})
 if(previous.ok){
  const old=await previous.json()
  if(old.v===version&&now-old.at<3*3600000&&old.at<=now)data={...data,...mergeData(old,data)}
 }
 }catch{ console.warn('Sem coleta anterior acessível') }
}
data.summary=legs.map((_,d)=>{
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

