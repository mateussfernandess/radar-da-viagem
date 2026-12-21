import {readFileSync} from 'node:fs'
const route=JSON.parse(readFileSync('public/route.json','utf8'))
const code=['weather','avisos'].map(n=>readFileSync('public/'+n+'.js','utf8')).join('\n')
const {points,avBr}=Function('route',code+'\nreturn {points,avBr}')(route)
const start=Date.now()
try{
 const r=await fetch('https://apiprevmet3.inmet.gov.br/avisos/ativos',{signal:AbortSignal.timeout(25000),redirect:'manual',cache:'no-store'})
 console.log('HTTP',r.status,r.headers.get('content-length'),r.headers.get('content-type'),Date.now()-start,'ms')
 const raw=await r.text()
 console.log('body',raw.length,'chars',Date.now()-start,'ms',JSON.stringify(raw.slice(0,130)))
 const data=JSON.parse(raw)
 console.log('keys',Object.keys(data).slice(0,20),'hoje',data.hoje?.length,'futuro',data.futuro?.length)
 const result=avBr(data,points,start)
 console.log('INMET',result.ok,result.items.length)
 let count=0
 for(const item of [...data.hoje,...data.futuro||[]]){
  if(!avBr({hoje:[item]},points,start).ok&&count++<5){
   console.log('invalid',JSON.stringify(Object.fromEntries(Object.entries(item||{}).map(([k,v])=>[k,JSON.stringify(v)?.slice(0,90)]))).slice(0,2200))
  }
 }
}catch(e){console.log('INMET error',e.name,e.message,e.cause?.code,e.cause?.message,Date.now()-start,'ms')}
