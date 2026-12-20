import {readFileSync} from 'node:fs'

// The web and car views deliberately share the exact same hourly risk model.
const route = JSON.parse(readFileSync(new URL('./public/route.json',import.meta.url)))
const code = readFileSync(new URL('./public/weather.js',import.meta.url),'utf8')
const {legs,plan,report,level,classes,day0,points} =
  Function('route',code+'\nreturn {legs,plan,report,level,classes,day0,points}')(route)
const M=60000, H=60*M
const boundaries=legs.slice(1).map((leg,i)=>day0+24*H*i+points[leg.start].offset*H)
// Include the overnight arrival after the long return leg.
boundaries.push(Date.UTC(2027,0,2,6))
export function section(at){
  return Math.max(0,boundaries.findIndex(t=>t>at))
}

export function roadForecast(data, at=Date.now()){
  const day=section(at)
  const slots=plan(day,at)
  const current=report(0,data,at)
  const rows=slots.map(s=>current.rows[s.ix])
  const best=rows.filter(x=>Number.isFinite(x.score)).sort((a,b)=>b.score-a.score)[0]
  let partial=false
  let until=Math.min(at+90*M,boundaries.find(t=>t>at)??Infinity)
  for(const row of rows){
    const source=data[row.p.uf==='PY'?'py':'br']
    if(row.missing||!row.noticeOK||!Number.isFinite(row.score)||!row.at||at-row.at>65*M)partial=true
    if(row.at+3*H>at)until=Math.min(until,row.at+3*H)
    if(row.noticeOK)until=Math.min(until,source.at+90*M)
    for(const alert of row.warnings)until=Math.min(until,alert.end,(alert.at??source.at)+90*M)
  }
  const known=!!best&&(!partial||best.score>=30)&&until>at
  const score=known?best.score:null
  return {
    v:1,at,until:until>at?until:at+M,leg:day?legs[day].short.replace(' · ',' → '):'Rota completa',
    window:'Próximas 3 h',score,level:classes[level(score)],point:known?best.p.name:'',
    reason:known?best.reason:'Cobertura insuficiente',partial:partial||!known,
    points:rows.map(({p,score})=>({name:p.name,lat:p.lat,lon:p.lon,score:known?score:null})),
    sources:['Open-Meteo (CC BY 4.0)','INMET','DMH Paraguay']
  }
}
