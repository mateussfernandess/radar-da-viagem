// Consulta RSS pública. O texto é usado somente para reconhecer menções, nunca arquivado.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

export const itinerary='sudeste-2627'
// Siglas e municípios por corredor. Uma referência a outro trecho da mesma
// rodovia continua pesquisável, mas não recebe o selo de referência local.
const corridors={
  'BR-040':/\b(?:brasilia|distrito federal|valparaiso de goias|cidade ocidental|luziania|cristalina|paracatu|lagoa grande|joao pinheiro|tres marias|ponte (?:sobre o |do )?rio sao francisco|felixlandia|curvelo|paraopeba|caetanopolis|sete lagoas|prudente de morais|capim branco|esmeraldas|ribeirao das neves|contagem|belo horizonte|nova lima|itabirito|moeda|belo vale|congonhas(?: do campo)?|conselheiro lafa[iy]ete|cristiano otoni|santana dos montes|serra da moeda|brumadinho)\b/,
  'BR-050':/\b(?:cristalina|campo alegre de goias|ipameri|catalao|davinopolis|ouvidor|cumari|anhanguera\W+go|araguari|uberlandia|uberaba|delta\W+mg|ponte (?:sobre o |do )?rio grande|triangulo mineiro)\b/,
  'SP-330':/\b(?:igarapava|ponte (?:sobre o |do )?rio grande|aramina|ituverava|guara|sao joaquim da barra|orlandia|sales oliveira|jardinopolis|ribeirao preto|cravinhos|sao simao|santa rita do passa quatro|porto ferreira|pirassununga|leme|araras|limeira|americana|nova odessa|sumare|campinas|valinhos|vinhedo|louveira|jundiai|cajamar|caieiras|perus|pirituba|marginal tiete|capital paulista)\b/,
  'SP-348':/\b(?:cordeiropolis|santa gertrudes|limeira|santa barbara d.oeste|nova odessa|sumare|hortolandia|campinas|valinhos|vinhedo|itarupeva|jundiai|cajamar|caieiras|perus|pirituba|marginal tiete|capital paulista)\b/,
  'BR-381':/\b(?:guarulhos|mairipora|serra da cantareira|terra preta|atibaia|braganca paulista|vargem\W+sp|extrema\W+mg|(?:em|de|a|perto de) extrema|camanducaia|cambui|corrego do bom jesus|estiva|pouso alegre|sao sebastiao da bela vista|sao goncalo do sapucai|campanha\W+mg|(?:em|de|perto de) campanha|tres coracoes|carmo da cachoeira|nepomuceno|lavras|ribeirao vermelho|perdoes)\b/,
  'BR-265':/\b(?:lavras|itumirim|ingai|ijaci|itutinga|nazareno|conceicao da barra de minas|sao joao del[ -]?rei|rio das mortes)\b/,
  'BR-383':/\b(?:sao joao del[ -]?rei|sao tiago|coronel xavier chaves|lagoa dourada|entre rios de minas|sao bra[sz] do suacui|jeceaba|congonhas)\b/,
  'MG-030':/\b(?:congonhas(?: do campo)?|jeceaba|ouro branco|lobo leite|alto maranhao)\b/,
  'MG-443':/\b(?:sao bra[sz] do suacui|jeceaba|congonhas(?: do campo)?|ouro branco|acominas)\b/,
  'MG-129':/\b(?:ouro branco|ouro preto|lavras novas|santa rita de ouro preto|serra de ouro branco|conselheiro lafa[iy]ete)\b/,
  'BR-356':/\b(?:ouro preto|cachoeira do campo|itabirito|moeda|nova lima|belo horizonte|serra da santa|amaranth?ina)\b/,
  'AMG-405':/\b(?:santana dos montes|conselheiro lafa[iy]ete|cristiano otoni|caranaiba)\b/
}
const urban=['São Paulo','Ouro Preto']
export const roads=[...Object.keys(corridors),...urban]
const day=86400000, maxAge=7*day
const escapeRe=s=>s.replace(/[.*+?^${()}|[\]\\]/g,'\\$&')
const normalize=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
const variants=Object.keys(corridors).map(key=>{
  const [uf,n]=key.split('-')
  const prefix=key==='BR-383'?'(?:br|mgc|mg)':key==='BR-265'?'(?:br|mgc)':uf
  const number=key==='AMG-405'?'0?405':n[0]==='0'?'0?'+n.slice(1):n
  return [key,new RegExp('\\b'+prefix+'\\s*[-–—‐‑‒.\\/−]?\\s*'+number+'\\b','iu')]
})
const nicknames={
  'BR-381':/\b(?:rodovia|autopista|arteris|na|da|pela|a)\s+fernao dias\b|\bfernao dias\b.{0,30}\b(?:km|pista|rodovia|bloque|interdi|transito|engarraf|acidente)/,
  'SP-330':/\b(?:rodovia|sistema|via|na|da|pela)\s+anhanguera\b|\banhanguera\b.{0,30}\b(?:km|pista|rodovia|bloque|interdi|transito|engarraf|acidente)/,
  'SP-348':/\b(?:rodovia|via|na|da|pela) dos bandeirantes\b|\b(?:na|pela) bandeirantes\b(?!\s*(?:\(|-|,|\/)\s*(?:pr|ms)\b)|\banhanguera\s*[-–—/]\s*bandeirantes\b/,
  'BR-356':/\brodovia dos inconfidentes\b/,
  'MG-443':/\brodovia (?:governador |gov\.? )?aureliano chaves\b/,
  'AMG-405':/\b(?:rodovia|estrada|acesso) (?:de |para |a )?santana dos montes\b/
}
const impact=/\b(?:chuva|temporal|temporais|tempestad|alag|enxurr|enchent|inund|interdi|bloque|desliz|desab|desmoron|queda de (?:arvore|barreira|muro|pedra)|rolamento de (?:rocha|pedra)|erosao|cratera|granizo|rajada|ventania|vendaval|raios?\b|transbord|transito|trafego|congestion|lentidao|desvio|restricao de circulacao|alerta (?:de|da defesa civil)|risco geologico|calor intenso|onda de calor)/
const metro=/\b(?:capital paulista|cidade de sao paulo|municipio de sao paulo|avenida paulista|av\.? paulista|ibirapuera|marginal (?:do )?(?:tiete|pinheiros)|zona (?:sul|norte|leste|oeste|central) de (?:sp|sao paulo)|centro de sao paulo)\b/
function cityKeys(t){
  if(!impact.test(t))return []
  const keys=[]
  if(metro.test(t)||/\b(?:em sao paulo|sao paulo (?:entra|tem|registra|enfrenta|recebe|sofre)|moema(?:,? (?:sp|sao paulo)| na zona sul))\b/.test(t)&&
    !/\b(?:litoral|interior|estado de sao paulo|sao paulo (?:fc|futebol)|tricolor paulista|morumbi|campeonato paulista)\b/.test(t))keys.push('São Paulo')
  if(/\b(?:ouro preto|lavras novas)\b/.test(t)&&!/\b(?:ouro preto (?:do oeste|d.oeste|ro\b)|bairro ouro preto|vila ouro preto|rondonia)\b/.test(t))keys.push('Ouro Preto')
  return keys
}
export function mentions(s){
  const t=normalize(s)
  return [...variants.filter(([k,re])=>re.test(t)||nicknames[k]?.test(t)).map(([k])=>k),...cityKeys(t)]
}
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
    // Limitar vínculos geográficos ao próprio título ou ao trecho adjacente à
    // citação no RSS regional. Um rodapé com uma lista de cidades não qualifica.
    const titleKeys=mentions(title),bodyKeys=context?mentions(context):[]
    const keys=roads.filter(k=>titleKeys.includes(k)||(!urban.includes(k)&&bodyKeys.includes(k)))
    if(!keys.length)continue
    const headline=normalize(title),body=normalize(context)
    const localRoads=keys.filter(k=>{
      if(urban.includes(k))return true
      if(titleKeys.includes(k)&&corridors[k].test(headline))return true
      if(!bodyKeys.includes(k))return false
      const pattern=variants.find(([id])=>k===id)[1]
      const matcher=nicknames[k]?new RegExp('(?:'+pattern.source+'|'+nicknames[k].source+')','gi'):new RegExp(pattern,'gi')
      for(const {index:pos} of body.matchAll(matcher)){
        if(corridors[k].test(body.slice(Math.max(0,pos-110),pos+120)))return true
      }
      return false
    })
    items.push({title,source,url,at,roads:keys,local:localRoads.length>0,localRoads,via:titleKeys.length?'título':'texto'})
  }
  if(count&&!dated)throw Error('Itens sem data válida')
  return {count,items}
}
function titleKey(title){
  return normalize(title).replace(/\b(br|sp|mg|mgc|amg)\s*[-–—‐‑‒.\/−]?\s*0?(\d{2,3})\b/g,'$1$2').replace(/[^a-z0-9]/g,'')
}
export function mergeNews(items,now=Date.now()){
  const byUrl=new Map(),byTitle=new Map(),out=[]
  for(const item of items){
    if(typeof item?.title!=='string'||typeof item.source!=='string'||!Array.isArray(item.roads)||!recent(item.at,now))continue
    const source=plain(item.source).slice(0,100),title=cleanTitle(item.title,source)
    const keys=roads.filter(k=>item.roads.includes(k)),url=link(item.url),key=titleKey(title)
    if(!source||!key||!url||!keys.length)continue
    const localRoads=keys.filter(k=>Array.isArray(item.localRoads)?item.localRoads.includes(k):item.local===true)
    const record={title,source,url,at:item.at,roads:keys,local:localRoads.length>0,localRoads,via:item.via==='texto'?'texto':'título'}
    const prev=byUrl.get(url)||byTitle.get(key)
    if(!prev)out.push(record)
    else{
      const direct=u=>new URL(u).hostname!=='news.google.com'
      const preferred=direct(url)>direct(prev.url)?record:prev
      const merged={...preferred,at:prev.url===url?Math.min(prev.at,record.at):preferred.at,
        roads:[...new Set([...prev.roads,...keys])],local:prev.local||record.local,localRoads:[...new Set([...prev.localRoads,...localRoads])]}
      Object.assign(prev,merged)
    }
    byTitle.set(key,prev||record);byUrl.set(url,prev||record)
  }
  return out.sort((a,b)=>b.at-a.at)
}
const lookup={
  'BR-381':['Fernão Dias'],
  'SP-330':['Rodovia Anhanguera'],
  'SP-348':['Rodovia dos Bandeirantes'],
  'BR-383':['MGC-383','MG-383'],
  'BR-265':['MGC-265'],
  'MG-030':[],
  'MG-443':['Rodovia Governador Aureliano Chaves'],
  'BR-356':['Rodovia dos Inconfidentes'],
  'AMG-405':['AMG-0405','AMG 0405','acesso a Santana dos Montes','estrada de Santana dos Montes']
}
function search(road){
  const [uf,n]=road.split('-')
  let terms
  if(urban.includes(road)){
    const city=road==='São Paulo'?'("cidade de São Paulo" OR "capital paulista" OR "Ibirapuera" OR "Avenida Paulista")':'"Ouro Preto" MG'
    terms=city+' (chuva OR alagamento OR interdição OR deslizamento OR trânsito OR temporal)'
  }else{
    const aliases=[road,uf+' '+n,uf+n,...(lookup[road]||[])]
    if(n.startsWith('0'))aliases.push(uf+'-'+Number(n))
    terms='('+aliases.map(a=>'"'+a+'"').join(' OR ')+')'
  }
  const q=terms+' when:7d'
  return {road,name:'Google Notícias · '+road,url:'https://news.google.com/rss/search?'+new URLSearchParams({q,hl:'pt-BR',gl:'BR',ceid:'BR:pt-419'})}
}
const g1=(name,path)=>({name:'g1 '+name,url:'https://g1.globo.com/rss/g1/'+path})
export const feeds=[
  ...roads.map(search),
  g1('Distrito Federal','distrito-federal'),g1('Goiás','goias'),
  g1('Triângulo Mineiro','mg/triangulo-mineiro'),g1('Minas Gerais','minas-gerais'),
  g1('São Paulo','sao-paulo'),g1('Sul de Minas','mg/sul-de-minas'),
  g1('Ribeirão Preto e Franca','sp/ribeirao-preto-franca'),g1('Campinas e região','sp/campinas-regiao'),
  g1('Zona da Mata e Campo das Vertentes','mg/zona-da-mata')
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
  const cache=options.cache??await previous(AbortSignal.any([stop,AbortSignal.timeout(4000)]))
  // A migração descarta matérias, datas e cursores antigos, preservando o
  // prazo de espera pedido por cada provedor.
  const old=cache?.itinerary===itinerary?cache:{cooldown:cache?.cooldown}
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
  return {itinerary,at:good.length?now:last,attemptedAt:now,ok:good.length===feeds.length,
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
