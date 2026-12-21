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
  return /chuv|precipita|tempestad|torment|temporal|graniz|enxurr|alag|inunda|enchent|cheia|\braios?\b|eletric|rajad|\bvento|vendav|tornad|ciclon/.test(avNorm(value));
}
function avLevel(value) {
  const s = avNorm(value);
  if (/extreme|extremo|grande perigo|vermelh/.test(s)) return 3;
  if (/potencial|amarel|moderate|minor/.test(s)) return 1;
  if (/severe|perigo|laranja/.test(s)) return 2;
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
  if (g?.type==='FeatureCollection') return Array.isArray(g.features)?g.features.flatMap(avGeo):[];
  if (g?.type==='Feature') return avGeo(g.geometry);
  const polys = g?.type==='Polygon' ? [g.coordinates] : g?.type==='MultiPolygon' ? g.coordinates : [];
  return Array.isArray(polys)?polys.filter(p=>Array.isArray(p) && p.length && p.every(avValidRing)):[];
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
    // INMET pode listar códigos IBGE no campo geocodes ou entre os municípios.
    const areas=JSON.stringify([a.geocodes,a.municipios]);
    const codes=new Set(areas.match(/\b\d{7}\b/g)||[]);
    const polys = avGeo(a.poligono);
    if (!codes.size && !polys.length) {ok=false;continue;}
    // Um ponto na divisa pode receber o aviso de qualquer um dos municípios.
    // Um mesmo município pode incluir vários pontos da visita urbana.
    const ids=points.filter(p=>
      codes.has(String(p.code)) || (Array.isArray(p.codes)&&p.codes.some(c=>codes.has(String(c)))) ||
      polys.some(([outer,...holes])=>avInside(outer,p) && !holes.some(r=>avInside(r,p)))
    ).map(p=>p.id);
    if (!ids.length) continue;
    const level = avLevel(a.severidade)||avLevel(a.aviso_cor);
    if (!level) {ok=false;continue;}
    items.push({ids,title:title.slice(0,150),level,start,end});
  }
  return {ok,items};
}
async function avGet(url,signal,limit) {
  const r=await fetch(url,{signal,redirect:'error',credentials:'omit',cache:'no-store'});
  if (!r.ok || Number(r.headers?.get?.('content-length'))>limit) throw Error('Fonte');
  const s=await r.text();
  if (!s || s.length>limit) throw Error('Fonte');
  return s;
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
  const br=await avRequest(async signal=>{
    const body=await avGet('https://apiprevmet3.inmet.gov.br/avisos/ativos',signal,8000000);
    return avBr(JSON.parse(body),points,now);
  });
  return {br};
}
