'use strict';
const $=id=>document.getElementById(id),fmt=n=>valid(n)?n.toLocaleString('pt-BR',{maximumFractionDigits:1}):'–';
const esc=x=>String(x??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
const paths={
 sat:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 1v6m0 10v6M1 12h6m10 0h6M12 12h.01',
 camera:'M3 6.5h4L9 4h6l2 2.5h4c1 0 1.5.7 1.5 1.5v10c0 1-.5 1.5-1.5 1.5H3c-1 0-1.5-.5-1.5-1.5V8C1.5 7 2 6.5 3 6.5Z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M19 9h.1',
 out:'M14 4h6v6m0-6L10 14M9 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
 refresh:'M20 10a8 8 0 1 0-1 6 M20 4v6h-6',help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M9 9a3 3 0 1 1 4 2.8q-1 .5-1 2 M12 17v.1',
 layers:'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',rain:'M5 14A4 4 0 0 1 5 6a6 6 0 0 1 11 1 4 4 0 1 1 2 8 M9 14l-2 5m7-5-3 8m6-4-1 3',
 wind:'M3 8h10a3 3 0 1 0-3-3M2 12h17a2.5 2.5 0 1 0-2.5-2.5M4 16h10a3 3 0 1 1-3 3',plus:'M5 12h14M12 5v14',minus:'M5 12h14',
 fit:'M3 9V4h5M16 4h5v5M21 15v5h-5M8 20H3v-5M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',alert:'M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3zM12 9v4m0 4v.1',
 bell:'M6 10a6 6 0 0 1 12 0q0 5 3 7H3q3-2 3-7 M10 21q2 2 4 0 M12 2v2',close:'M6 6l12 12M6 18 18 6',
 drop:'M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13Z M9 15q0 2 2 3',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 6v6l4 2',
 radar:'M20 8a9 9 0 1 1-4-4M17 11a5 5 0 1 1-4-4M12 12 21 3M12 12v.2',
 news:'M5 5V3h16v15a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V8h3v10 M9 7h8 M9 11h8M9 15h4',
 bars:'M4 19v-6M10 19V5M16 19V9M22 19V3'
};
const icon=(id,n=18)=>'<svg width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[id]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon,el.classList.contains('icon')?20:17));
const getStore=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('rdv-sudeste-1-'+key))??fallback}catch{return fallback}};
const setStore=(key,item)=>{try{localStorage.setItem('rdv-sudeste-1-'+key,JSON.stringify(item))}catch{}};
const link=(url,text)=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(text)+'</a>';
const channels={br:'https://avisos.inmet.gov.br/',road:'https://www.gov.br/prf/pt-br',safe:'https://www.gov.br/pt-br/noticias/transito-e-transportes/2022/07/conheca-medidas-de-autoprotecao-que-a-populacao-deve-tomar-em-casos-de-alagamento'};
let day=0,selected=-1,layer='risk',reports=[],drawMap=null,loading=false,failed=false,shifts=getStore('shifts',{}),data=getStore('data',{wx:{}}),news=getStore('news',null),last=0;
let modalKey='',currentRow;
function show(title,html,key){
 if(modalKey==='satellite'&&key!=='satellite')syncBridgeLink();
 $('dialog').classList.toggle('sat-dialog',key==='satellite');
 $('dialog').classList.toggle('visual-dialog',key==='cameras');
 modalKey=key;$('dialogTitle').textContent=title;$('content').innerHTML=html;
 if(!$('dialog').open)$('dialog').showModal();$('dialog').scrollTop=0
}
$('close').onclick=()=>$('dialog').close();$('dialog').onclick=e=>{if(e.target===$('dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close()}};
$('dialog').onclose=()=>{
 if($('dialog').open)return;
 if(modalKey==='cameras')$('content').replaceChildren();
 if(modalKey==='satellite')syncBridgeLink();
 modalKey=''
};
function makeGauge(v){
 const tone=colors[level(v)],svg='<svg viewBox="0 0 120 120" aria-hidden="true">'+
 Array.from({length:41},(_,j)=>'<path d="M60 6v10" transform="rotate('+(-135+6.75*j)+' 60 60)" stroke="'+(valid(v)&&j<=.4*v?tone:'#304458')+'" stroke-width="3.25" stroke-linecap="round"/>').join('')+'</svg>';
 return '<div class="dial">'+svg+'<div class="number">'+(v??'–')+'<small>de 100</small></div></div>'
}
function dates(){
 const sc=$('dates').scrollLeft;
 $('dates').innerHTML=legs.map((l,i)=>{
  const r=reports[i],v=r.score,t=day0+(i-1)*24*H,expired=i&&r.rows.every(x=>x.to<Date.now());
  return '<button data-day="'+i+'" aria-pressed="'+(day===i)+'" class="'+(day===i?'on':'')+'" title="'+l.name+' · '+(expired?'Período encerrado':classes[level(v)])+'"><div class="daytop"><span>'+
   (i?'<small>'+daynames[new Date(t).getUTCDay()]+'</small>'+date(t,0):icon('radar',19)+'Agora')+'</span><b style="--tone:'+colors[level(expired?null:v)]+'">'+(expired?'Fim':v??'–')+(r.partial&&valid(v)&&!expired?'*':'')+'</b></div><span class="trip">'+(i?l.short:'Rota completa')+'</span></button>'
 }).join('');
 $('dates').scrollLeft=sc;
}
function localRange(r){
 const o=r.p.offset;
 return (date(r.from,o)!==date(r.to,o)?date(r.from,o)+' ':'')+time(r.from,o)+'–'+time(r.to,o)+(date(r.from,o)!==date(r.to,o)?' '+date(r.to,o):'')
}
function metric(i,label,v,u){
 return '<div><span>'+icon(i,15)+label+'</span><b>'+fmt(v)+' <small>'+u+'</small></b></div>'
}
function newDay(d){
 day=d;selected=-1;$('panel').scrollTop=0;render(true);
 const el=$('dates').querySelector('.on');if(el)$('dates').scrollLeft=el.offsetLeft-($('dates').clientWidth-el.offsetWidth)/2;
}
$('dates').onclick=e=>{let b=e.target.closest('[data-day]');if(b)newDay(+b.dataset.day)};
function choose(i,open=false){
 selected=i;render();const el=$('stations').querySelector('.sel');
 if(el){const parent=el.parentElement;if(parent.scrollHeight>parent.clientHeight)parent.scrollTop=el.offsetTop-parent.offsetTop-parent.clientHeight/2+el.offsetHeight/2}
 if(open)detail(currentRow)
}
$('stations').onclick=e=>{
 const cam=e.target.closest('[data-hub]');if(cam)return openCameras(cam.dataset.hub);
 const b=e.target.closest('.row');if(b)choose(+b.dataset.i,true)
};
$('layers').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.id==='satOpen')return openSatellite(bridgeRoads[currentRow?.p.id]?currentRow.p.id:undefined);
 layer=b.dataset.layer;
 $('layers').querySelectorAll('[data-layer]').forEach(el=>el.setAttribute('aria-pressed',el===b));render()
};
function status(now){
 const stamps=points.map(p=>data.wx?.[p.id]?.at).filter(valid),latest=stamps.length?Math.max(...stamps):null;
 const ok=latest&&now-latest<=3*H,stale=!ok||now-latest>65*M;
 $('sync').style.setProperty('--dot',ok&&!stale&&!failed?'#50dfb6':loading?'#91b6c4':'#ffcd5c');
 $('sync').textContent=loading&&!ok?'Consultando…':!ok?(latest?'Dados vencidos':'Sem previsão'):(failed||stale?'Em cache · ':'Coleta ')+time(latest)+' BRT';
 $('refresh').classList.toggle('rot',loading);$('refresh').disabled=loading;
 const notices=['br'].flatMap(k=>liveWarnings(data[k],now).filter(a=>a.start<=now));
 $('alertLabel').textContent=notices.length?notices.length+(notices.length===1?' aviso':' avisos')+' · vias':'Avisos e vias';
}
function render(reset=false){
 const now=Date.now();reports=legs.map((_,i)=>report(i,data,now,shifts[i]||0));dates();status(now);
 const r=reports[day],l=legs[day],row=r.rows.find(x=>x.ix===selected)??r.best??r.rows[0];currentRow=row;
 const focus=row.ix,score=selected<0?r.score:row.score,tone=colors[level(score)],complete=!r.partial;
 const t1=r.rows[0],ended=day&&r.rows.every(x=>x.to<now);
 const atRisk=selected===-1?'Maior risco':'Ponto selecionado';
 const head=day?l.name:'Risco meteorológico';
 const missingSources=[...new Set((selected<0?r.rows:[row]).filter(x=>!x.noticeOK).map(x=>'INMET'))];
 const unknown=!valid(score),warning=missingSources.length?'Avisos '+missingSources.join(' e ')+' sem confirmação. ':'';
 const reason=unknown&&r.partial&&selected<0?'Cobertura insuficiente':row.reason;
 let message=ended?'Período encerrado. Valores de modelo, sem confirmação em campo.':day&&t1.eta-now>72*H?'Tendência de longo prazo. Confira novamente na véspera.':l.walk?'Horários de passeio estimados. Confira os avisos locais.':day?'Estimativa com paradas e sem trânsito em tempo real.':'Previsão por hora. Não indica alagamento confirmado.';
 const topic=['all','BR-050','São Paulo','BR-381','Ouro Preto','AMG-405','BR-040'][day];
 const endTime=Math.max(...r.rows.map(x=>l.walk?x.to:x.eta));
 const range=time(t1.eta)+'–'+time(endTime)+(date(endTime)!==date(t1.eta)?' ('+date(endTime)+')':'');
 const subtitle=day?(l.walk?'Passeio · ':'≈ '+l.km.toLocaleString('pt-BR')+' km · ')+range+' BRT · '+l.sub+(l.stayUntil?' · Virada até 01h':''):'Próximas 3 h · '+r.rows.length+' pontos monitorados';
 $('summary').innerHTML='<div class="mhead"><h2>'+head+'</h2>'+(day?'<button class="action" id="adjust">'+icon('clock',15)+'Horário</button>':'<button class="action" id="aboutScore">'+icon('help',16)+'Índice</button>')+'</div><p class="sub">'+subtitle+'</p>'+
 '<div class="gauge" style="--tone:'+tone+'">'+makeGauge(score)+'<div><div class="eyebrow">'+(ended?'Encerrado':!complete?'Cobertura parcial':atRisk)+'</div><h3>'+(unknown&&loading?'Consultando':classes[level(score)])+'</h3><p>'+row.p.name+(unknown&&!r.count?'':' · '+row.p.uf)+'</p><div class="sub">'+(unknown&&loading?'Buscando previsões':reason)+'</div></div></div>'+
 '<div class="met">'+metric('rain','Chuva 1 h',row.rain,'mm')+metric('drop','Acum. 24 h',row.accum,'mm')+metric('wind','Rajada',valid(row.wind)?Math.round(row.wind):null,'km/h')+'</div>'+
 '<div class="between" style="margin-top:7px"><button class="action" id="hourDetail">'+icon('bars',15)+'Ver por hora</button>'+(selected!==-1?'<button class="action" id="backMax">Maior risco · '+(r.score??'–')+'</button>':'<span class="sub">'+row.p.uf+' · '+localRange(row)+'</span>')+'</div>'+
 '<p class="note'+(r.partial||warning?' warn':'')+'">'+((r.partial&&!loading?'* '+r.count+' de '+r.rows.length+' índices. Dados incompletos. ':'')+(loading&&!r.count?'':warning)+message)+'</p>'+
 (row.warnings.length?'<p class="note warn"><button id="warnDetail">'+icon('alert',16)+' '+esc(row.warnings[0].title)+'</button></p>':'')+
 (day?'<p class="note"><button id="watchRoad">'+icon('news',15)+' Ver notícias · '+topic+'</button></p>':'');
 if($('watchRoad'))$('watchRoad').onclick=()=>openRoad(topic);
 $('hourDetail').onclick=()=>detail(row);if($('adjust'))$('adjust').onclick=adjust;if($('aboutScore'))$('aboutScore').onclick=help;
 if($('backMax'))$('backMax').onclick=()=>choose(-1);if($('warnDetail'))$('warnDetail').onclick=alerts;
 const scroll=reset?0:$('stations').querySelector('.list')?.scrollTop||0;
 $('stations').innerHTML=layer==='cameras'?cameraStations(r.rows):'<div class="between sticky"><b>Pontos do trecho</b><span class="sub">'+(day?'Hora local · ':'')+'Chuva 1 h · Índice</span></div><div class="list">'+r.rows.map(a=>
  '<button data-i="'+a.ix+'" class="row '+(a.ix===focus?'sel':'')+'" style="--tone:'+colors[level(a.score)]+'"><i class="track"></i><span><strong>'+a.p.name+'</strong><small>'+a.p.uf+' · '+(day?(l.walk?localRange(a):'~'+time(a.eta,a.p.offset)+(date(a.eta,a.p.offset)!==date(t1.eta,t1.p.offset)?' ('+date(a.eta,a.p.offset)+')':'')):classes[level(a.score)])+(a.warnings.length?' · Aviso':'')+'</small></span><span class="rain">'+fmt(a.rain)+' mm</span><span class="num">'+(a.score??'–')+'</span></button>').join('')+'</div>';
 $('stations').querySelector('.list').scrollTop=scroll;
 updateReporter();
 if(modalKey==='cameras')updateCameraWeather();
 if(modalKey==='satellite')tickBridges();
 if(drawMap)drawMap(r.rows,day,focus,layer,reset)
}
function detail(r){
 const off=r.p.offset,t=day?r.eta:Date.now(),now=Date.now(),start=Math.floor(t/H)*H-(day?3:0)*H;
 const hours=inspect({...r,from:start,to:start+24*H},data,now).hours;
 show(r.p.name+' · '+r.p.uf,
 '<p>'+date(t,off)+' · Hora local (UTC−'+off+'). '+(day?'Passagem prevista':'Janela atual')+' de <strong>'+localRange(r)+'</strong>.</p>'+
 (r.warnings.length?'<div class="notice">'+esc(r.warnings.map(a=>a.title).join(' · '))+'</div>':'')+
 (hours.length?'<h3>Previsão por hora</h3><p class="sub">Cada linha mostra a hora que termina no horário indicado. A faixa destacada entra no cálculo do trecho. O índice da tabela considera só o modelo meteorológico.</p>'+
 '<table><thead><tr><th>Fim</th><th>Chuva</th><th>Chance</th><th>Rajada</th><th>Índice</th></tr></thead><tbody>'+hours.map(h=>'<tr style="'+(h.t>r.from&&h.t-H<r.to?'background:#1e3c48':'')+'"><td>'+(time(h.t,off)==='00:00'?date(h.t,off)+' ':'')+time(h.t,off)+'</td><td>'+fmt(h.rain)+' mm</td><td>'+fmt(h.prob)+'%</td><td>'+(valid(h.wind)?Math.round(h.wind):'–')+' km/h</td><td style="color:'+colors[level(h.score)]+'">'+(h.score??'–')+'</td></tr>').join('')+'</tbody></table>':'<p>Sem previsão válida para esta janela. Tente atualizar os dados.</p>')+
 '<p class="note">Fonte · '+link('https://open-meteo.com/','Open-Meteo')+(r.at?' · '+date(r.at)+' às '+time(r.at)+' BRT':'')+'</p>','detail');
 {
  const site=route.sites[r.p.id],group=legs[day].roads;
  const options=[...(r.p.road||'').split(' · '),...(r.p.id==='sp'?['São Paulo']:r.p.id==='op'?['Ouro Preto']:[])];
  const road=site?.road||options.find(k=>group.includes(k)&&mainRoads.includes(k))||options.find(k=>mainRoads.includes(k))||group.find(k=>mainRoads.includes(k))||'all';
  const locality=site?'<p class="sub">'+link(site.ref,site.section)+'. O índice não mede o nível do rio nem confirma a situação da ponte.</p>':'';
  $('content').insertAdjacentHTML('afterbegin',locality+'<p><button class="action" id="related">'+icon('news',16)+' Notícias'+(road==='all'?' do percurso':' · '+esc(road))+'</button></p>');

  $('related').onclick=()=>openRoad(road)
 }
 if(camerasAt(r.p.id).length||bridgeRoads[r.p.id]){
  const bridge=bridgeRoads[r.p.id];
  $('content').insertAdjacentHTML('afterbegin','<button class="action" id="cameraHere">'+icon(bridge?'sat':'camera',16)+(bridge?'Ver a ponte por satélite':'Ver câmeras da cidade')+'</button>');
  $('cameraHere').onclick=()=>bridge?openSatellite(r.p.id):openCameras(r.p.id)
 }
}
function adjust(){
 const d=day,t=reports[d].rows[0],first=t.p,base=legs[d].times[0];
 show('Horário de saída','<p>Simule um novo horário para <strong>'+first.name+'</strong>, em '+date(t.eta,first.offset)+'. Os demais pontos mudam pelo mesmo intervalo.</p>'+
 (legs[d].walk?'<p>O início das visitas é uma referência ajustável.</p>':'<p>O cálculo inclui cerca de '+legs[d].stops+' minutos de paradas ao longo do trajeto. Confirme o horário no navegador do carro.</p>')+
 '<form id="timeForm"><div class="src"><label for="departure">Hora local de '+first.uf+'</label><input required id="departure" type="time" value="'+time(t.eta,first.offset)+'"></div><div class="between"><button type="button" class="action" id="resetTime">Restaurar previsão inicial</button><button class="apply">Recalcular</button></div></form><p class="note">A mudança fica apenas neste navegador. Horários de passagem são aproximações, sem previsão de trânsito. A simulação não altera os boletins agendados.</p>','adjust');
 const save=v=>{if(v===null)delete shifts[d];else shifts[d]=v;setStore('shifts',shifts);$('dialog').close();newDay(d)};
 $('timeForm').onsubmit=e=>{e.preventDefault();let [h,m]=$('departure').value.split(':').map(Number);save(h*60+m-base)};
 $('resetTime').onclick=()=>save(null)
}
function alerts(){
 const now=Date.now();let body='<p>Confirme a situação da via antes de sair e durante as paradas. Confira o quilômetro e o sentido de cada ocorrência.</p><p>'+link(channels.road,'Polícia Rodoviária Federal')+' · '+link('https://www.der.sp.gov.br/','DER-SP')+' · '+link('https://www.der.mg.gov.br/','DER-MG')+' · '+link('https://www.cgesp.org/','CGE São Paulo')+'</p><p>'+link(crossingSources.grande.url,'BR-050 · Ecovias Minas Goiás')+' · '+link('https://rodovias.motiva.com.br/minas-sp/','BR-381 · Motiva Fernão Dias')+' · '+link(crossingSources.francisco.url,'BR-040 · Via Cristais')+'</p>';
 for(let k of ['br']){
  let src=data[k],ok=fresh(src,now,90*M),items=liveWarnings(src,now);
  body+='<h3>'+link(channels[k],'INMET · Brasil')+'</h3><p class="sub">'+(ok&&src.ok?'Consulta '+date(src.at)+' às '+time(src.at)+' BRT':'Cobertura automática indisponível ou parcial. Consulte a fonte.')+'</p>';
  if(!items.length&&ok&&src.ok)body+='<p>Nenhum aviso de chuva ou vento identificado nos pontos consultados. A cobertura pode ser limitada.</p>';
  for(let a of items){let ps=a.ids.map(id=>points[indices[id]]).filter(Boolean),off=3;
    body+='<div style="margin-top:12px;border-left:3px solid '+colors[a.level]+';padding-left:13px"><strong>'+esc(a.title)+'</strong> · '+(a.start>now?'Previsto':'Em vigor')+'<br>'+esc(ps.map(p=>p.name).join(', '))+'<p class="sub">'+date(a.start,off)+' '+time(a.start,off)+' a '+date(a.end,off)+' '+time(a.end,off)+' (UTC−'+off+')</p></div>'
  }
 }
 body+='<h3>Se houver alagamento</h3><p>Não atravesse trechos ou pontes com água sobre a pista. Procure um local elevado e siga a sinalização e as orientações das autoridades.</p><p>'+link(channels.safe,'Defesa Civil Nacional')+'</p>';
 show('Avisos e rodovias',body,'alerts')
}
$('openAlerts').onclick=alerts;
function help(){
 show('Como ler o radar','<p>O índice de 0 a 100 resume o sinal meteorológico mais forte em cada ponto. Não é uma probabilidade de enchente, um radar de precipitação observada ou uma autorização de passagem.</p>'+
 '<h3>Como o índice é calculado</h3><p>A cor do trecho segue o maior valor entre os pontos com cobertura. Os limites abaixo são uma heurística deste painel. Dentro das faixas, o valor varia de forma linear.</p>'+
 '<table><tr><th>Faixa</th><th>Chuva 1 h</th><th>24 h</th><th>Rajada</th></tr>'+['0–29','30–54','55–79','80–100'].map((x,j)=>'<tr><td style="color:'+colors[j]+'">'+classes[j]+' '+x+'</td><td>'+['< 3','≥ 3','≥ 10','≥ 20'][j]+' mm</td><td>'+['< 25','≥ 25','≥ 50','≥ 80'][j]+' mm</td><td>'+['< 40','≥ 40','≥ 60','≥ 80'][j]+' km/h</td></tr>').join('')+'</table>'+
 '<p class="note">Chance de chuva contribui com até 22 pontos. Trovoadas elevam o índice para pelo menos 65. Avisos oficiais de chuva ou vento que coincidem com a janela estabelecem mínimos de 45, 75 ou 95 conforme a severidade. Os fatores não são somados.</p>'+
 '<h3>Horários e limites</h3><p>“Agora” considera as horas que coincidem com as próximas três horas, inclusive as frações da primeira e da última. Cada dia considera uma hora antes e depois da passagem estimada. Em 28 e 30/12 considera os períodos do passeio. A previsão para Santana dos Montes em 31/12 se estende até 1h do dia 1º. Cada indicador mostra seu máximo na janela. O acumulado soma as 24 horas anteriores a cada fim de hora, com dados de modelo.</p><p>Se faltar uma previsão ou a confirmação dos avisos, o resumo sinaliza a cobertura parcial. Nesse caso, índices gerais abaixo de 30 ficam ocultos. Os pontos individuais continuam disponíveis para consulta.</p>'+
 '<p>Todo o roteiro usa o horário de Brasília (UTC−3). As janelas de viagem incluem estimativas de parada e podem ser ajustadas no botão Horário. Os passeios começam às 9h por referência. Após 72 horas, trate a previsão como tendência.</p>'+
 '<p>Dados de previsão com mais de 3 horas e avisos consultados há mais de 90 minutos saem do cálculo. Um asterisco indica cobertura incompleta. Cinza indica ausência de índice. Mesmo um índice baixo não descarta alagamento, cheia a montante ou dano na estrada.</p>'+
 '<h3>Fontes e atualização</h3><p>Consulta programada a cada 30 minutos no GitHub Actions, sujeita a atrasos. O painel aberto verifica novas coletas a cada 10 minutos. Use o botão de atualizar para tentar uma consulta direta de previsão.</p>'+
 '<ul><li>'+link('https://open-meteo.com/en/docs','Open-Meteo')+' · previsões horárias, adaptadas sob '+link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')+'.</li><li>'+link(channels.br,'INMET')+' · municípios e polígonos de avisos brasileiros. Horas sem fuso interpretadas em BRT.</li><li>'+link('https://project-osrm.org/','OSRM')+' · traçado rodoviário. Cartografia de '+link('https://www.naturalearthdata.com/','Natural Earth')+' e '+link('https://www.openstreetmap.org/copyright','© colaboradores do OpenStreetMap')+'.</li><li>'+link('terrain.json','Viewfinder Panoramas e Jaanga Terrain')+' · relevo regional exagerado em altura. '+link('three-LICENSE.txt','Three.js')+'.</li></ul>'+
 '<p>Arraste o mapa ou use os botões de zoom. O traçado rodoviário é uma referência. As linhas tracejadas dos passeios ligam locais aproximados e não indicam caminhos transitáveis. Não use o radar para navegação.</p>','help')
}
$('help').onclick=$('credits').onclick=help;
async function readJSON(name){
 const r=await fetch(name+'.json?t='+Math.floor(Date.now()/60000),{signal:AbortSignal.timeout(12000),cache:'no-store'});
 if(!r.ok)throw Error(name);return r.json()
}
async function refresh(force=false){
 if(loading)return;loading=true;last=Date.now();failed=false;status(last);
 const more=readJSON('noticias').then(x=>{if(x?.itinerary==='sudeste-2627'&&Array.isArray(x.items)&&(valid(x.at)||x.at===null&&valid(x.attemptedAt))){news=x;setStore('news',x);newsCount();if(modalKey==='news')showNews()}}).catch(()=>{});
 try{
  const x=await readJSON('dados');
  if(x.v!==2||!x.wx)throw Error('formato');
  data=mergeData(data,x);render()
 }catch{failed=true}
 const now=Date.now(),needed=points.filter(p=>force||!fresh(data.wx?.[p.id],now,55*M));
 const todo=[];
 if(needed.length)todo.push(forecasts(16,needed).then(wx=>{data=mergeData(data,{wx});failed=Object.keys(wx).length<needed.length;render()}));
 if(force||['br'].some(k=>!fresh(data[k],now,55*M)||!data[k]?.ok))todo.push(avFetch(points).then(x=>{data=mergeData(data,x)}));
 await Promise.allSettled([...todo,more]);setStore('data',data);loading=false;render();if(modalKey==='alerts')alerts()
}
$('refresh').onclick=()=>refresh(true);
function start(){
 loading=true;render();loading=false;newsCount();
 function byLink(){
  if(location.hash==='#cameras')openCameras();
  const match=satHash.exec(location.hash);
  if(match)openSatellite(match[1],match[2]);
  else if(modalKey==='satellite')$('dialog').close()
 }
 byLink();window.addEventListener('hashchange',byLink);
 mountMap(i=>choose(i,true)).then(fn=>{drawMap=fn;render(true)}).catch(e=>{console.error(e);$('loader').hidden=false;$('loader').textContent='Mapa indisponível. Consulte a lista de pontos.'});
 refresh();setInterval(()=>{if(!document.hidden){if(Date.now()-last>595000)refresh();else render()}},60000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){render();if(Date.now()-last>300000)refresh()}});
 window.addEventListener('online',()=>refresh())
}

