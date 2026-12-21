import {readFileSync} from 'node:fs'

// The web and car views deliberately share the exact same hourly risk model.
const route = JSON.parse(readFileSync(new URL('./public/route.json',import.meta.url)))
const code = readFileSync(new URL('./public/weather.js',import.meta.url),'utf8')
const {legs,plan,report,level,classes,day0} =
  Function('route',code+'\nreturn {legs,plan,report,level,classes,day0}')(route)
const M=60000, H=60*M
// All six days use Brasília time, including both city visits. Cover a late return until 03:00 BRT.
const boundaries=legs.slice(1).map((_,i)=>day0+(24*i+3)*H)
boundaries.push(boundaries.at(-1)+27*H)
export function section(at){
  return Math.max(0,boundaries.findIndex(t=>t>at))
}

export function roadForecast(data, at=Date.now()){
  const day=section(at)
  const slots=plan(day,at)
  // The return follows a different road. Look up the current window by point
  // identity, keeping the order of the selected leg and its repeated junctions.
  const current=new Map(report(0,data,at).rows.map(row=>[row.p.id,row]))
  const rows=slots.map(s=>current.get(s.p.id))
  const best=rows.filter(x=>Number.isFinite(x.score)).sort((a,b)=>b.score-a.score)[0]
  let partial=false
  let until=Math.min(at+90*M,boundaries.find(t=>t>at)??Infinity)
  for(const row of rows){
    const source=data.br
    if(row.missing||!row.noticeOK||!Number.isFinite(row.score)||!row.at||at-row.at>65*M)partial=true
    if(row.at+3*H>at)until=Math.min(until,row.at+3*H)
    if(row.noticeOK)until=Math.min(until,source.at+90*M)
    for(const alert of row.warnings)until=Math.min(until,alert.end,(alert.at??source.at)+90*M)
  }
  const known=!!best&&(!partial||best.score>=30)&&until>at
  const score=known?best.score:null
  // The full route reuses points. Keep weather records unique and pass only
  // the ordered indices to draw the loop, including the final leg to Brasília.
  const geometry={}
  if(!day){
    const positions=new Map(rows.map(({p},i)=>[p.id,i]))
    geometry.path=legs.slice(1).flatMap((_,i)=>plan(i+1,at))
      .map(({p})=>positions.get(p.id)).filter((j,i,path)=>!i||j!==path[i-1])
  }
  return {
    v:1,at,until:until>at?until:at+M,
    leg:legs[day].walk?legs[day].name:legs[day].name.replace(' a ',' → '),
    window:'Próximas 3 h',score,level:classes[level(score)],point:known?best.p.name:'',
    reason:known?best.reason:'Cobertura insuficiente',partial:partial||!known,
    points:rows.map(({p,score})=>({name:p.name,lat:p.lat,lon:p.lon,score:known?score:null})),
    ...geometry,
    sources:['Open-Meteo (CC BY 4.0)','INMET']
  }
}
