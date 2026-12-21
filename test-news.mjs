import assert from 'node:assert/strict'
import {parseFeed,mentions,mergeNews,collect,feeds,retryUntil} from './news.mjs'
const now=Date.parse('2026-12-20T12:00:00-03:00')
const sampleDate='Sat, 19 Dec 2026 10:00:00 -0300'
const feed={name:'Veículo'}
const rss=body=>'<rss><channel><title>Regional</title>'+body+'</channel></rss>'
const item=(title,body='',link='https://exemplo.org/chuva?utm_source=demo',dt=sampleDate)=>'<item><title><![CDATA['+title+']]></title><link>'+link+'</link><pubDate>'+dt+'</pubDate><content:encoded><![CDATA['+body+']]></content:encoded></item>'
assert.deepEqual(mentions('BR-40, BR/040, BR 040, BR040, BR 50, SP—330, sp‑348'),['BR-040','BR-050','SP-330','SP-348'])
assert.deepEqual(mentions('MMS-164, BR-400 BR0400 BR 500 SP-3302 SP-350 BR 163 MS-164 GO-184'),[])
assert.deepEqual(mentions('BR 381 BR265 MGC–383, MG 443, MG 129, BR-356, AMG 0405'),['BR-381','BR-265','BR-383','MG-443','MG-129','BR-356','AMG-405'])
assert.deepEqual(mentions('Rodovia Governador Aureliano Chaves'),['MG-443'])
assert.ok(feeds.some(f=>f.road==='MG-443'&&new URL(f.url).searchParams.get('q').includes('MG-443')))
assert.deepEqual(mentions('Rodovia Anhanguera, Rodovia dos Bandeirantes e Rodovia Fernão Dias'),['SP-330','SP-348','BR-381'])
assert.deepEqual(mentions('Faculdade Anhanguera e rádio Bandeirantes'),[])
assert.deepEqual(mentions('Sistema Anhanguera-Bandeirantes'),['SP-330','SP-348'])
assert.deepEqual(mentions('Interdição no acesso a Santana dos Montes'),['AMG-405'])
assert.deepEqual(mentions('Chuva na Bandeirantes, em Jundiaí'),['SP-348'])
assert.deepEqual(mentions('BR-040 em São Paulo, Cruzeiro e São Paulo FC'),['BR-040'])
assert.deepEqual(mentions('Acidente em Bandeirantes (MS) na BR-163'),[])
assert.deepEqual(mentions('Chuva no bairro Ouro Preto, em Belo Horizonte'),[])
assert.deepEqual(mentions('Chuvas em Ouro Preto do Oeste e temporal no interior de São Paulo'),[])
assert.deepEqual(mentions('Ouro Preto recebe estudantes em dezembro'),[])
assert.deepEqual(mentions('Risco de deslizamento em Ouro Preto, MG'),['Ouro Preto'])
assert.deepEqual(mentions('Alagamentos na capital paulista'),['São Paulo'])
assert.deepEqual(mentions('Avenida Paulista terá interdições no domingo'),['São Paulo'])
assert.deepEqual(mentions('Campinas e interior de São Paulo registram alagamentos'),[])
for(const [road,location] of [
 ['BR 040','Distrito Federal'],['BR-50','Catalão'],['BR050','Uberlândia'],['BR-050','Uberaba'],
 ['SP-330','Ribeirão Preto'],['SP 348','Campinas'],['BR-381','Extrema'],['BR 381','Pouso Alegre'],
 ['BR-265','Lavras'],['BR-265','São João del-Rei'],['MGC-383','Lagoa Dourada'],['MG-129','Ouro Branco'],
 ['BR-383','Entre Rios de Minas'],['BR383','São Brás do Suaçuí'],['MG-443','São Brás do Suaçuí'],
 ['MG-030','Congonhas'],['MG443','Congonhas'],['MG 443','Ouro Branco'],['BR-040','Cristiano Otoni'],['AMG-405','Cristiano Otoni'],
 ['BR-356','Ouro Preto'],['AMG-0405','Santana dos Montes'],['BR 40','Conselheiro Lafaiete'],
 ['BR-040','Belo Horizonte'],['BR040','Sete Lagoas'],['BR-040','Três Marias'],['BR-040','João Pinheiro'],
 ['BR-040','Paracatu'],['BR-040','Cristalina']
]){
 const [hit]=parseFeed(rss(item('Rodovia interditada',road+' em '+location)),feed,now).items
 assert.equal(hit.local,true,location)
}
for(const title of ['BR-040 em Petrópolis','Obras na BR-381 em João Monlevade','BR-040 em Juiz de Fora','Obras na MG-129 em Santa Bárbara','BR-381 em Vitória','SP-330 em Brasília','BR-265 em Barbacena','BR-383 em Conselheiro Lafaiete','MG-443 em Brasília']){
 const [hit]=parseFeed(rss(item(title)),feed,now).items
 assert.equal(hit.local,false,title)
}
const [mixed]=parseFeed(rss(item('Obras na BR-040 em Petrópolis e na BR-050 em Catalão')),feed,now).items
assert.deepEqual(mixed.localRoads,['BR-050'])
const [bridge]=parseFeed(rss(item('BR 040 na ponte sobre o Rio São Francisco')),feed,now).items
assert.deepEqual(bridge.localRoads,['BR-040'])
const [named]=parseFeed(rss(item('Acidente de trânsito','Na Rodovia Fernão Dias, em Atibaia')),feed,now).items
assert.deepEqual(named.localRoads,['BR-381'])
const [unrelated]=parseFeed(rss(item('Obras na BR-040 em Petrópolis','BR-040 no RJ'+' '.repeat(2)+'texto '.repeat(30)+'Brasília')),feed,now).items
assert.deepEqual(unrelated.localRoads,[])
const one=item('Chuva na serra','<p>Em Ouro Branco, a MG-129, perto da serra.</p>')
const two=item('Obra na BR-381 - Veículo','','https://jornal.org/obra')
const three=item('BR 040: Alerta em Paracatu &amp; Cristalina','','https://jornal.org/novo')
const items=parseFeed(rss(one+two+three),feed,now).items
assert.equal(items.length,3)
assert.equal(items[0].local,true)
assert.equal(items[0].via,'texto')
assert.equal(items[0].url,'https://exemplo.org/chuva')
assert.equal(items[1].local,false)
assert.equal(items[1].title,'Obra na BR-381')
assert.equal(items[2].title,'BR 040: Alerta em Paracatu & Cristalina')
const old=item('BR-040','','https://exemplo.com/1','2026-12-05')
const future=item('BR-040','','https://exemplo.com/2','2026-12-31')
const invalid=item('BR-040','','javascript:alert(1)')
assert.equal(parseFeed(rss(old+future+invalid),feed,now).items.length,0)
assert.throws(()=>parseFeed('<html>Bloqueado</html>',feed,now))
const google=item('BR-040: alerta em Paracatu &amp; Cristalina - Veículo','','https://news.google.com/rss/articles/ABCD').replace('</item>','<source url="https://jornal.org">Veículo</source></item>')
const g=parseFeed(rss(google),feeds[0],now).items
assert.equal(g[0].title,'BR-040: alerta em Paracatu & Cristalina')
assert.equal(mergeNews([...g,...items,...items],now).length,3)
assert.equal(mergeNews([...g,...items],now)[0].url,'https://jornal.org/novo')
assert.equal(mergeNews(items,now+7*86400000).length,0)
assert.equal(retryUntil('120',now),now+120000)
assert.equal(retryUntil(new Date(now+90000).toUTCString(),now),now+90000)
assert.equal(retryUntil(null,now),now+20*60000)
assert.equal(mergeNews([{...items[0],at:now},items[0]],now)[0].at,items[0].at)
const original=globalThis.fetch
const numSearch=feeds.filter(f=>f.road).length,numRegions=feeds.length-numSearch
const host='news.google.com',started=[],running=new Set()
let tick=0,mode='partial',peak=0,aborted=0
const options={cache:{},clock:()=>tick,wait:async ms=>{tick+=ms}}
globalThis.fetch=async(url,{signal})=>{
 const key=new URL(url).hostname
 if(mode==='offline')throw Error('offline simulado')
 if(mode==='slow')return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Prazo excedido no teste')),300)
   signal.addEventListener('abort',()=>{aborted++;clearTimeout(timer);reject(signal.reason)},{once:true})
 })
 if(mode==='partial'&&url.endsWith('distrito-federal'))throw Error('simulado')
 if(key===host){
   started.push({url,at:tick})
   running.add(url)
   peak=Math.max(peak,running.size)
   await Promise.resolve()
   running.delete(url)
   if(mode==='429'&&started.length===2)return new Response('',{status:429,headers:{'Retry-After':'3600'}})
 }
 const r=new Response(rss(key===host?google:one))
 Object.defineProperty(r,'url',{value:url})
 return r
}
try{
 const result=await collect(now,options)
 assert.equal(result.ok,false)
 assert.equal(result.feeds,feeds.length-1)
 assert.equal(result.items.length,2)
 assert.equal(peak,1)
 assert.equal(started.length,numSearch)
 assert.ok(started.every((x,i)=>!i||x.at-started[i-1].at>=1200))
 started.length=0
 mode='429'
 const limited=await collect(now,options)
 assert.equal(limited.ok,false)
 assert.equal(limited.feeds,numRegions+1)
 assert.equal(started.length,2)
 assert.ok(limited.cooldown[host]>=now+3600000)
 assert.ok(limited.items.some(i=>i.via==='texto'))
 mode='normal'
 const paused=await collect(now+1800000,{...options,cache:limited})
 assert.equal(paused.feeds,numRegions)
 assert.equal(started.length,2)
 assert.equal(paused.cooldown[host],limited.cooldown[host])
 const resumed=await collect(limited.cooldown[host]+1,{...options,cache:paused})
 assert.equal(resumed.ok,true)
 assert.equal(resumed.cooldown[host],undefined)
 assert.equal(started[2].url,started[1].url)
 mode='offline'
 const fallback=await collect(now+60000,{...options,cache:result})
 assert.equal(fallback.feeds,0)
 assert.equal(fallback.ok,false)
 assert.equal(fallback.at,now)
 assert.equal(fallback.attemptedAt,now+60000)
 assert.deepEqual(fallback.items,result.items)
 const oldTrip=await collect(now+60000,{...options,cache:{...result,itinerary:'outro-roteiro'}})
 assert.deepEqual(oldTrip.items,[])
 assert.equal(oldTrip.at,null)
 assert.equal(result.itinerary,'sudeste-2627')
 mode='slow'
 const expired=await collect(now,{...options,budget:15})
 assert.equal(aborted,new Set(feeds.map(f=>new URL(f.url).hostname)).size)
 assert.equal(expired.at,null)
 assert.equal(expired.ok,false)
 assert.equal(expired.feeds,0)
}finally{globalThis.fetch=original}
console.log('Testes de menções, URLs, período, cobertura, agrupamento, filas, 429, cache e timeout passaram.')
