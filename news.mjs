// Consulta RSS pública. O texto é usado somente para reconhecer menções, nunca arquivado.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

export const roads = ['BR-060','BR-153','BR-163','BR-267','MS-162','MS-164','GO-184','GO-206','GO-050','BR-364','BR-158','BR-262']
const day=86400000, maxAge=7*day
const escapeRe=s=>s.replace(/[.*+?^${()}|[\]\\]/g,'\\$&')
const normalize=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
const variants=roads.map(key=>{
  const [uf,n]=key.split('-')
  return [key,new RegExp('\\b'+uf+'\\s*[-–—‐‑‒.\\/−]?\\s*'+(n[0]==='0'?'0?'+n.slice(1):n)+'\\b','iu')]
})
export const mentions=s=>variants.filter(([,re])=>re.test(s)).map(([k])=>k)
const local=/\b(?:brasilia|distrito federal|recanto das emas|samambaia|santo antonio do descoberto|alexania|abadiania|anapolis|goiania|neropolis|abadia de goias|guapo|aragoiania|cezarina|cachoeira alta|indiara|acreuna|rio verde|jatai|serranopolis|itumirim|apore|chapadao (?:do sul|do ceu)|paraiso das aguas|camapua|bandeirantes|congonha|jaraguari|indubrasil|campo grande|sidrolandia|maracaju|vista alegre|copo sujo|itamarati|rio dourados|ponta pora|pedro juan(?: caballero)?)\b/
const entities={amp:'&',quot:'"',apos:"'",gt:'>',lt:'<',nbsp:' ',ndash:'–',mdash:'—',hellip:'…',ldquo:'“',rdquo:'”',lsquo:'‘',rsquo:'’'}
function decode(s){
  return s.replace(/&(#[xX][\da-fA-F]+|#\d+|[A-Za-z]+);/g,(token,k)=>{
    if(k[0]!=='#')return entities[k]??token
    const n=Number(k.slice(1).replace(/^x/i,'0x'))
    return n>0&&n<=0x10ffff?String.fromCodePoint(n):''
  })
}
function plain(s){
  return decode(decode(String(s??'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')))
    .replace(/<[^<>]*>|[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ')
    .replace(/\s+/g,' ').trim()
}
function field(xml,k){
  return plain(new RegExp('<'+k+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+k+'\\s*>','i').exec(xml)?.[1])
}
function link(input){
  try{
    const url=new URL(input)
    if(url.protocol!=='https:'||url.username||url.password||url.port||url.href.length>4000||
      !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname)||/\.(?:localhost|local|internal)$/.test(url.hostname))return null
    url.hash=''
    for(const key of [...url.searchParams.keys()])if(/^(utm_|fbclid|gclid|mc_)/i.test(key))url.searchParams.delete(key)
    return url.href
  }catch{return null}
}
function recent(at,now){return Number.isFinite(at)&&at<=now&&at>=now-maxAge}
function cleanTitle(s,source){
  const t=plain(s).replace(new RegExp('\\s+[–—|-]\\s+'+escapeRe(source)+'$','i'),'').trim()
  return t.length>240?t.slice(0,239)+'…':t
}
export function parseFeed(xml,feed,now=Date.now()){
  if(!/<rss\b/i.test(xml)||!/<channel\b/i.test(xml)||!/<\/channel>/i.test(xml)||/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('RSS inválido')
  const items=[]
  let count=0,dated=0
  for(const m of xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item\s*>/gi)){
    const raw=m[1];count++
    const at=Date.parse(field(raw,'pubDate')||field(raw,'dc:date'))
    if(Number.isFinite(at))dated++
    if(!recent(at,now))continue
    const source=(field(raw,'source')||feed.name).slice(0,100)
    const title=cleanTitle(field(raw,'title'),source)
    const url=link(field(raw,'link')||field(raw,'guid'))
    if(!title||!source||!url)continue
    if(feed.road&&new URL(url).hostname!=='news.google.com')continue
    // Notícias agrupadas do Google incluem outras manchetes na descrição.
    // Para elas, exigir a estrada no próprio título evita confundir reportagens.
    const context=feed.road?'':field(raw,'description')+' '+field(raw,'content:encoded')
    const text=title+' '+context, keys=mentions(text)
    if(!keys.length)continue
    items.push({title,source,url,at,roads:keys,local:local.test(normalize(text)),via:mentions(title).length?'título':'texto'})
  }
  if(count&&!dated)throw Error('Itens sem data válida')
  return {count,items}
}
function titleKey(title){
  return normalize(title).replace(/\b(br|ms|go)\s*[-–—‐‑‒.\/−]?\s*0?(\d{2,3})\b/g,'$1$2').replace(/[^a-z0-9]/g,'')
}
export function mergeNews(items,now=Date.now()){
  const byUrl=new Map(),byTitle=new Map(),out=[]
  for(const item of items){
    if(typeof item?.title!=='string'||typeof item.source!=='string'||!Array.isArray(item.roads)||!recent(item.at,now))continue
    const source=plain(item.source).slice(0,100),title=cleanTitle(item.title,source)
    const keys=roads.filter(k=>item.roads.includes(k)),url=link(item.url),key=titleKey(title)
    if(!source||!key||!url||!keys.length)continue
    const record={title,source,url,at:item.at,roads:keys,local:item.local===true,via:item.via==='texto'?'texto':'título'}
    const prev=byUrl.get(url)||byTitle.get(key)
    if(!prev)out.push(record)
    else{
      const direct=u=>new URL(u).hostname!=='news.google.com'
      const preferred=direct(url)>direct(prev.url)?record:prev
      const merged={...preferred,at:prev.url===url?Math.min(prev.at,record.at):preferred.at,
        roads:[...new Set([...prev.roads,...keys])],local:prev.local||record.local}
      Object.assign(prev,merged)
    }
    byTitle.set(key,prev||record);byUrl.set(url,prev||record)
  }
  return out.sort((a,b)=>b.at-a.at)
}
function search(road){
  const [uf,n]=road.split('-')
  const aliases=[road,uf+' '+n,uf+n]
  if(n.startsWith('0'))aliases.push(uf+'-'+Number(n))
  const q=aliases.map(a=>'"'+a+'"').join(' OR ')+' when:7d'
  return {road,name:'Google Notícias · '+road,url:'https://news.google.com/rss/search?'+new URLSearchParams({q,hl:'pt-BR',gl:'BR',ceid:'BR:pt-419'})}
}
export const feeds=[
  ...roads.map(search),
  {name:'Campo Grande News',url:'https://www.campograndenews.com.br/rss/rss.xml'},
  {name:'Ponta Porã Informa',url:'https://www.pontaporainforma.com.br/feed/'},
  {name:'g1 Goiás',url:'https://g1.globo.com/rss/g1/goias'},
  {name:'g1 Mato Grosso do Sul',url:'https://g1.globo.com/rss/g1/ms/mato-grosso-do-sul'},
  {name:'g1 Distrito Federal',url:'https://g1.globo.com/rss/g1/distrito-federal'}
]
export function retryUntil(header,now){
  const text=String(header??'').trim()
  const t=/^\d+$/.test(text)?now+Number(text)*1000:Date.parse(text)
  return Number.isSafeInteger(t)&&t>=now&&t<=8640000000000000?t:now+20*60000
}
async function get(url,signal,limit=4800000){
  const r=await fetch(url,{signal,cache:'no-store',headers:{Accept:'application/rss+xml,application/xml,text/xml,application/json;q=0.8,*/*;q=0.2'}})
  if(!r.ok||!link(r.url)||Number(r.headers.get('content-length'))>limit){
    const err=Error(r.ok?'Resposta inesperada':'HTTP '+r.status)
    if(r.status===429||r.status===503){
      err.pause=true
      err.after=r.headers.get('retry-after')
    }
    await r.body?.cancel().catch(()=>{})
    throw err
  }
  let size=0,buf=[]
  for await(const chunk of r.body){
    size+=chunk.length
    if(size>limit)throw Error('Limite de leitura')
    buf.push(chunk)
  }
  const bytes=Buffer.concat(buf),encoding=bytes.subarray(0,200).toString('ascii').match(/encoding=["']([\w-]+)/i)?.[1]
  return new TextDecoder(encoding||'utf-8').decode(bytes)
}
async function previous(signal){
  try{
    const p=JSON.parse(process.env.NEWS_PREVIOUS?
      await get(process.env.NEWS_PREVIOUS,signal,3500000):await readFile('public/noticias.json','utf8'))
    return Array.isArray(p?.items)?p:{}
  }catch{return {}}
}
export async function collect(now=Date.now(),options={}){
  // O teto inclui a leitura do histórico. Não prolongar a publicação do tempo.
  const stop=AbortSignal.timeout(options.budget??22000)
  const clock=options.clock??Date.now,wait=options.wait??sleep
  const origin=clock()
  const old=options.cache??await previous(AbortSignal.any([stop,AbortSignal.timeout(4000)]))
  const groups=Map.groupBy(feeds,f=>new URL(f.url).hostname)
  const cooldown={},cursor={},good=[]
  await Promise.all([...groups].map(async ([host,list])=>{
    const start=Number.isInteger(old.cursor?.[host])?Math.abs(old.cursor[host])%list.length:0
    const until=old.cooldown?.[host]
    cursor[host]=start
    if(Number.isSafeInteger(until)&&until>now){
      cooldown[host]=until
      console.warn(host,'· pausa solicitada pela fonte ainda vigente')
      return
    }
    const interval=host==='news.google.com'?1200:500
    let earliest=0,errors=0
    // Uma fila por domínio. Em caso de limite, retomar pela consulta pendente
    // apenas em outra execução, depois do prazo informado pela fonte.
    for(let i=0;i<list.length&&!stop.aborted;i++){
      const idx=(start+i)%list.length,feed=list[idx]
      cursor[host]=idx
      try{
        const remaining=earliest-clock()
        if(remaining>0)await wait(remaining,null,{signal:stop})
        stop.throwIfAborted()
        earliest=clock()+interval
        const text=await get(feed.url,AbortSignal.any([stop,AbortSignal.timeout(5000)]))
        const {count,items}=parseFeed(text,feed,now)
        good.push(items)
        errors=0
        console.log(feed.name,':',items.length,'menções em',count,'itens')
      }catch(err){
        console.warn(feed.name,': falhou ·',err.message)
        if(err.pause){
          cooldown[host]=retryUntil(err.after,now+clock()-origin)
          console.warn(host,'· consultas suspensas até outra execução, após',new Date(cooldown[host]).toISOString())
          break
        }
        if(stop.aborted||++errors>=2)break
      }
      cursor[host]=(idx+1)%list.length
    }
  }))
  const items=mergeNews([...good.flat(),...(old.items??[])],now)
  const last=Number.isFinite(old.at)&&old.at<=now?old.at:null
  console.log('Notícias:',good.length,'de',feeds.length,'consultas válidas ·',items.length,'títulos ·',items.filter(x=>x.local).length,'com indício local')
  return {at:good.length?now:last,attemptedAt:now,ok:good.length===feeds.length,
    feeds:good.length,totalFeeds:feeds.length,roads,items,cooldown,cursor}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const news=await collect()
    await mkdir('public',{recursive:true})
    await writeFile('public/noticias.json',JSON.stringify(news))
  }catch(error){
    // Notícias são opcionais. Não impedir a publicação do boletim meteorológico.
    console.warn('::warning::Agregador indisponível. Preservando a publicação meteorológica.',error.message)
  }
}
