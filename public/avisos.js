// Avisos oficiais para os pontos da rota. Node 22+ / navegadores com fetch.
// A ausência de resposta, registros inválidos ou cobertura incompleta deixam ok=false.
function avPlain(value) {
  return String(value ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')
    .replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|gt|lt);/gi, (_,key) => {
      if(key[0]!=='#') return ({amp:'&',quot:'"',apos:"'",gt:'>',lt:'<'})[key.toLowerCase()];
      const n = Number(key.slice(1).replace(/^x/i,'0x'));
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    }).replace(/<[^>]*>|[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ')
    .replace(/\s+/g,' ').trim();
}
function avNorm(value) {
  return avPlain(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
}
function avHazard(value) {
  return /chuv|lluvi|precipita|tempestad|torment|temporal|graniz|enxurr|alag|inunda|enchent|cheia|crecida|desbord|\bra(io|yo)s?\b|eletric|electric|rajad|rafag|\bvie?nto|\bvento|vendav|tornad|ciclon|chubasco|turbonad/.test(avNorm(value));
}
function avLevel(value) {
  const s = avNorm(value);
  if (/extreme|extremo|grande perigo|vermelh|rojo/.test(s)) return 3;
  if (/potencial|amar[eil]|moderate|minor/.test(s)) return 1;
  if (/severe|perigo|laranja|naranja/.test(s)) return 2;
  return 0;
}
function avDate(iso) {
  const m = /^(\d{4}-\d\d-\d\d)T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/i.exec(iso);
  if (!m || !Number.isFinite(Date.parse(m[1])) || new Date(m[1]).toISOString().slice(0,10) !== m[1]) return NaN;
  return Date.parse(iso);
}
function avBrazilDate(d,t) {
  // O JSON separa a data civil da hora do aviso. Tratamos horas sem offset como Brasília.
  if (!t) return avDate(d);
  const h = String(t).trim();
  return avDate(String(d).slice(0,10)+'T'+h+(/Z$|[+-]\d\d:\d\d$/i.test(h)?'':'-03:00'));
}
function avInside(ring,point) {
  const x = point.lon, y = point.lat;
  let yes = false;
  for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const [a,b] = ring[i], [c,d] = ring[j];
    if (Math.abs((x-a)*(d-b)-(y-b)*(c-a))<1e-10 &&
        x>=Math.min(a,c) && x<=Math.max(a,c) && y>=Math.min(b,d) && y<=Math.max(b,d)) return true;
    if ((b>y)!==(d>y) && x < (c-a)*(y-b)/(d-b)+a) yes = !yes;
  }
  return yes;
}
function avValidRing(r) {
  return Array.isArray(r) && r.length>=3 && r.every(p=>Array.isArray(p) &&
    Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0])<=180 && Math.abs(p[1])<=90);
}
function avGeo(g) {
  if (typeof g==='string') { try { g=JSON.parse(g); } catch {return [];} }
  if (g?.type==='FeatureCollection') return g.features.flatMap(avGeo);
  if (g?.type==='Feature') return avGeo(g.geometry);
  const polys = g?.type==='Polygon' ? [g.coordinates] : g?.type==='MultiPolygon' ? g.coordinates : [];
  return polys.filter(p=>p?.length && p.every(avValidRing));
}
function avBr(data,points,now) {
  if (!Array.isArray(data?.hoje) || (data.futuro!=null && !Array.isArray(data.futuro))) throw Error('INMET');
  const byId = new Map(), items = [];
  let ok = true;
  for (const a of [...data.hoje,...(data.futuro||[])]) {
    if (!a || typeof a!=='object') { ok=false; continue; }
    const key = String(a.id_aviso??a.id??'') || Symbol();
    if (!byId.has(key) || Number(a.id_sequencia||0)>=Number(byId.get(key).id_sequencia||0)) byId.set(key,a);
  }
  for (const a of byId.values()) {
    if (/^(true|1|sim|s)$/i.test(String(a.encerrado))) continue;
    const title = avPlain(a.descricao||a.evento||a.aviso);
    if (!title) {ok=false;continue;}
    if (!avHazard(title)) continue;
    const start=avBrazilDate(a.data_inicio,a.hora_inicio), end=avBrazilDate(a.data_fim,a.hora_fim);
    if (!(end>start)) {ok=false;continue;}
    if (end<=now) continue;
    const codes = new Set((String(a.geocodes||'')+','+String(a.municipios||'')).match(/\b\d{7}\b/g)||[]);
    const polys = avGeo(a.poligono);
    if (!codes.size && !polys.length) {ok=false;continue;}
    const ids = points.filter(p=>p.code && (codes.has(String(p.code)) || (p.id==='bri'&&codes.has('5007901')) ||
      polys.some(([outer,...holes])=>avInside(outer,p) && !holes.some(r=>avInside(r,p))))).map(p=>p.id);
    if (!ids.length) continue;
    const level = avLevel(a.severidade)||avLevel(a.aviso_cor);
    if (!level) {ok=false;continue;}
    items.push({ids,title:title.slice(0,150),level,start,end});
  }
  return {ok,items};
}
// Leitura restrita aos campos do RSS e do CAP 1.2, com ou sem prefixo de namespace.
// Não avaliamos markup nem resolvemos DTDs, entidades externas ou links arbitrários.
function avTags(xml,key) {
  const tag='(?:[\\w.-]+:)?'+key;
  const re = new RegExp('<'+tag+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+tag+'\\s*>','gi');
  return Array.from(xml.matchAll(re),m=>m[1]);
}
function avField(xml,key) {
  return avPlain(avTags(xml,key)[0]);
}
function avXml(s) {
  if (/<!DOCTYPE|<!ENTITY/i.test(s)) throw Error('XML');
  return s.replace(/<!--[\s\S]*?-->/g,'');
}
function avCap(xml,points,now) {
  const alert = avTags(avXml(xml),'alert')[0];
  if (!alert) throw Error('CAP');
  const id=avField(alert,'identifier'), msg=avNorm(avField(alert,'msgType'));
  const status=avNorm(avField(alert,'status')), scope=avNorm(avField(alert,'scope'));
  if (!id || !status || !msg || !scope) throw Error('CAP');
  const result={id,refs:[],items:[],ok:true};
  if (status!=='actual' || scope!=='public' || !['alert','update','cancel'].includes(msg)) return result;
  if (msg!=='alert') {
    const refs = avField(alert,'references').split(/\s+/).map(s=>s.split(',')[1]).filter(Boolean);
    if (!refs.length) result.ok=false;
    result.refs=refs;
  }
  if (msg==='cancel') return result;
  const infos=avTags(alert,'info');
  if (!infos.length) throw Error('CAP');
  for (const info of infos) {
    const event=avField(info,'event'), headline=avField(info,'headline');
    if (!event && !headline) {result.ok=false;continue;}
    if (!avHazard([event,headline,avField(info,'description')].join(' '))) continue;
    const start=avDate(avField(info,'onset')||avField(info,'effective')||avField(alert,'sent'));
    const end=avDate(avField(info,'expires'));
    if (!(end>start)) {result.ok=false;continue;}
    if (end<=now) continue;
    const areas=avTags(info,'area');
    if (!areas.length) {result.ok=false;continue;}
    const ids=new Set(), colors=new Set();
    for (const area of areas) {
      // O CAP escreve latitude,longitude. O GeoJSON usa a ordem inversa.
      const rings=avTags(area,'polygon').map(s=>avPlain(s).split(/\s+/).map(pair=>{
        const p=pair.split(',');
        return p.length===2 && p.every(Boolean)?[Number(p[1]),Number(p[0])]:[];
      }));
      if (!rings.length || !rings.every(avValidRing)) result.ok=false;
      for (const r of rings.filter(avValidRing)) for (const p of points) if (!p.code && avInside(r,p)) {
        ids.add(p.id);
        colors.add(avLevel(avField(area,'areaDesc')));
      }
    }
    if (!ids.size) continue;
    const level=avLevel(avField(info,'severity'))||Math.max(...colors)||avLevel(event+' '+headline);
    if (!level) {result.ok=false;continue;}
    const title=(avHazard(event)?event:headline||event).slice(0,150);
    result.items.push({ids:[...ids],title,level,start,end});
  }
  return result;
}
async function avGet(url,signal,limit) {
  const r=await fetch(url,{signal,redirect:'error',credentials:'omit',cache:'no-store'});
  if (!r.ok || Number(r.headers?.get?.('content-length'))>limit) throw Error('Fonte');
  const s=await r.text();
  if (!s || s.length>limit) throw Error('Fonte');
  return s;
}
async function avPy(points,now,signal) {
  const base='https://cap-sources.s3.amazonaws.com/py-dmh-es/';
  const feed=avXml(await avGet(base+'rss.xml',signal,1200000));
  const channel=avTags(feed,'channel')[0];
  if (!channel || !avField(channel,'title')) throw Error('RSS');
  const urls=new Set(), parts=avTags(channel,'item');
  let ok=true;
  for (const part of parts) {
    const link=avField(part,'link')||avField(part,'guid');
    if (!link.startsWith(base) || !/^[a-z0-9_.-]+\.xml$/i.test(link.slice(base.length)) || link===base+'rss.xml') {
      ok=false; continue;
    }
    urls.add(link);
  }
  const queue=[...urls].slice(0,24), records=[], superseded=new Set();
  if (queue.length<urls.size) ok=false;
  async function avWorker() {
    while (queue.length && !signal.aborted) {
      try {
        const record=avCap(await avGet(queue.shift(),signal,550000),points,now);
        if (!record.ok) ok=false;
        for (const id of record.refs) superseded.add(id);
        records.push(record);
      } catch {ok=false;}
    }
  }
  await Promise.all(Array.from({length:Math.min(4,queue.length)},avWorker));
  const unique=new Map();
  for (const a of records) if (!superseded.has(a.id)) for (const item of a.items) unique.set(JSON.stringify(item),item);
  return {ok,items:[...unique.values()]};
}
async function avRequest(fn) {
  const controller=new AbortController();
  let timer;
  try {
    const timeout = new Promise((_,reject)=>{
      timer=setTimeout(()=>{controller.abort();reject(Error('Tempo esgotado'));},12000);
    });
    const {ok,items}=await Promise.race([fn(controller.signal),timeout]);
    const at=Date.now();
    return {at,ok,items:items.filter(a=>a.end>at).sort((a,b)=>b.level-a.level||a.start-b.start)};
  } catch {
    return {at:Date.now(),ok:false,items:[]};
  } finally {clearTimeout(timer);}
}
async function avFetch(points) {
  const now=Date.now();
  const [br,py]=await Promise.all([
    avRequest(async signal=>avBr(JSON.parse(await avGet('https://apiprevmet3.inmet.gov.br/avisos/ativos',signal,8000000)),points,now)),
    avRequest(signal=>avPy(points,now,signal))
  ]);
  return {br,py};
}
