import assert from 'node:assert/strict'
import {parseFeed,mentions,mergeNews,collect,feeds,retryUntil} from './news.mjs'
const now=Date.parse('2026-12-20T12:00:00-03:00')
const sampleDate='Sat, 19 Dec 2026 10:00:00 -0300'
const feed={name:'Veículo'}
const rss=body=>'<rss><channel><title>Regional</title>'+body+'</channel></rss>'
const item=(title,body='',link='https://exemplo.org/chuva?utm_source=demo',dt=sampleDate)=>'<item><title><![CDATA['+title+']]></title><link>'+link+'</link><pubDate>'+dt+'</pubDate><content:encoded><![CDATA['+body+']]></content:encoded></item>'
assert.deepEqual(mentions('BR-60, BR/060, BR 060, BR060, BR 153, MS—162, ms‑164'),['BR-060','BR-153','MS-162','MS-164'])
assert.deepEqual(mentions('MMS-164, RJ-060 BR6000 BR 600 MS-1642'),[])
assert.deepEqual(mentions('GO 184 GO206 GO–50, BR 364, BR-158, BR262'),['GO-184','GO-206','GO-050','BR-364','BR-158','BR-262'])
for(const location of ['Itumirim','Chapadão do Céu','Abadia de Goiás','Cezarina','Abadiânia','Congonha','Jaraguari','Indubrasil','trevo de Vista Alegre','Copo Sujo','Nova Itamarati','rio Dourados']){
 const [hit]=parseFeed(rss(item('Rodovia em '+location,'GO-050')),feed,now).items
 assert.equal(hit.local,true,location)
}
const one=item('Chuva na fronteira','<p>Em Ponta Porã, a MS-164, perto de Itamarati.</p>')
const two=item('Obra na BR-153 - Veículo','','https://jornal.org/obra')
const three=item('BR 060: Alerta em Jataí &amp; Rio Verde','','https://jornal.org/novo')
const items=parseFeed(rss(one+two+three),feed,now).items
assert.equal(items.length,3)
assert.equal(items[0].local,true)
assert.equal(items[0].via,'texto')
assert.equal(items[0].url,'https://exemplo.org/chuva')
assert.equal(items[1].local,false)
assert.equal(items[1].title,'Obra na BR-153')
assert.equal(items[2].title,'BR 060: Alerta em Jataí & Rio Verde')
const old=item('BR-060','','https://exemplo.com/1','2026-12-05')
const future=item('BR-060','','https://exemplo.com/2','2026-12-31')
const invalid=item('BR-060','','javascript:alert(1)')
assert.equal(parseFeed(rss(old+future+invalid),feed,now).items.length,0)
assert.throws(()=>parseFeed('<html>Bloqueado</html>',feed,now))
const google=item('BR-060: alerta em Jataí &amp; Rio Verde - Veículo','','https://news.google.com/rss/articles/ABCD').replace('</item>','<source url="https://jornal.org">Veículo</source></item>')
const g=parseFeed(rss(google),feeds[0],now).items
assert.equal(g[0].title,'BR-060: alerta em Jataí & Rio Verde')
assert.equal(mergeNews([...g,...items,...items],now).length,3)
assert.equal(mergeNews([...g,...items],now)[0].url,'https://jornal.org/novo')
assert.equal(mergeNews(items,now+7*86400000).length,0)
assert.equal(retryUntil('120',now),now+120000)
assert.equal(retryUntil(new Date(now+90000).toUTCString(),now),now+90000)
assert.equal(retryUntil(null,now),now+20*60000)
assert.equal(mergeNews([{...items[0],at:now},items[0]],now)[0].at,items[0].at)
const original=globalThis.fetch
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
 if(mode==='partial'&&url.includes('campograndenews'))throw Error('simulado')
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
 assert.equal(started.length,12)
 assert.ok(started.every((x,i)=>!i||x.at-started[i-1].at>=1200))
 started.length=0
 mode='429'
 const limited=await collect(now,options)
 assert.equal(limited.ok,false)
 assert.equal(limited.feeds,6)
 assert.equal(started.length,2)
 assert.ok(limited.cooldown[host]>=now+3600000)
 assert.ok(limited.items.some(i=>i.via==='texto'))
 mode='normal'
 const paused=await collect(now+1800000,{...options,cache:limited})
 assert.equal(paused.feeds,5)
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
 mode='slow'
 const expired=await collect(now,{...options,budget:15})
 assert.equal(aborted,4)
 assert.equal(expired.at,null)
 assert.equal(expired.ok,false)
 assert.equal(expired.feeds,0)
}finally{globalThis.fetch=original}
console.log('Testes de menções, URLs, período, cobertura, agrupamento, filas, 429, cache e timeout passaram.')
