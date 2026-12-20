import assert from 'node:assert/strict'
import {parseFeed,mentions,mergeNews,collect,feeds} from './news.mjs'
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
const original=globalThis.fetch
globalThis.fetch=async(url)=>{
 if(url.includes('campograndenews'))throw Error('simulado')
 const r=new Response(rss(url.includes('news.google.com')?google:one))
 Object.defineProperty(r,'url',{value:url})
 return r
}
try{
 const result=await collect(now)
 assert.equal(result.ok,false)
 assert.equal(result.feeds,feeds.length-1)
 assert.equal(result.items.length,2)
}finally{globalThis.fetch=original}
console.log('Testes de menções, URLs, período, fontes parciais e agrupamento passaram.')
