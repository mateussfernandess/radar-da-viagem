'use strict';
// A hub is a route waypoint, not the physical location of the lens.
const bridgeRoads={bri:'MS-162',dou:'MS-164'};
const cameraLinks={
 bsb:'https://opencctv.org/cameras/brazil/distrito-federal/brasilia/brasilia-combo-livre-brasil-21-parque-da-cidade-370113',
 gyn:'https://www.meteoblue.com/pt/tempo/webcams/goi%C3%A2nia_brasil_3462377',
 jat:'https://www.meteoblue.com/en/weather/webcams/jatai_brazil_3460064',
 cha:'https://www.fibernetms.com.br/servicos/fibercam',
 cgr:'https://www.meteoblue.com/pt/tempo/webcams/campo-grande_brasil_3467747',
 pon:'https://www.meteoblue.com/pt/tempo/webcams/pedro-juan-caballero_paraguai_3437547'
};
const bahamasCredit='https://opencctv.org/cameras/brazil/mato-grosso-do-sul/campo-grande/campo-grande-bahamas-suite-hotel-370257';
const cameras=[
 {hub:'bsb',title:'Parque da Cidade',view:'Panorama',cctv:370113,credit:cameraLinks.bsb},
 {hub:'gyn',title:'Mirante do Morro do Mendanha',view:'Panorama',windy:1632771444},
 {hub:'gyn',city:'Aparecida de Goiânia',title:'Cruzamento urbano',view:'Via urbana',windy:1613141987},
 {hub:'jat',title:'Aeroporto municipal · Norte',view:'Aeroporto',windy:1675855307},
 {hub:'jat',title:'Aeroporto municipal · Vista 2',view:'Aeroporto',windy:1675855230},
 {hub:'cha',title:'Viaduto',view:'Acesso urbano',live:'FiberCam',position:'Primeiro vídeo',url:cameraLinks.cha+'#:~:text=Viaduto'},
 {hub:'cha',title:'Av. Mato Grosso do Sul',view:'Via urbana',live:'FiberCam',position:'Segundo vídeo',url:cameraLinks.cha+'#:~:text=Av.%20Mato%20Grosso%20do%20Sul'},
 {hub:'cgr',title:'Sesc Camillo Boni',view:'Panorama',windy:1649001721},
 {hub:'cgr',title:'Bahamas Suíte Hotel',view:'Panorama',cctv:370257,credit:bahamasCredit,live:'Clima ao Vivo',url:'https://www.climaaovivo.com.br/ms/campo-grande'},
 {hub:'pon',title:'Escola Mappe · Noroeste',view:'Panorama',windy:1793920253}
];
const camerasAt=id=>cameras.filter(cam=>cam.hub===id);
const forRoute=rows=>rows.flatMap(r=>camerasAt(r.p.id));
const bridgePoints=rows=>rows.filter(r=>bridgeRoads[r.p.id]);
const camCount=n=>n+(n===1?' câmera':' câmeras');
const viewUrl=cam=>cam.windy?'https://webcams.windy.com/webcams/public/embed/player/'+cam.windy+'/day':cam.cctv?'https://opencctv.org/embed/'+cam.cctv:null;
const viewTitle=cam=>cam.city||points[indices[cam.hub]].name;
function cameraStations(rows){
 const groups=rows.filter(r=>camerasAt(r.p.id).length||bridgeRoads[r.p.id]);
 return '<div class="between sticky"><b>Imagens da rota</b><button class="action" data-hub="">Ver mosaico '+icon('out',15)+'</button></div><div class="list">'+groups.map(({p})=>{
  const count=camerasAt(p.id).length;
  return '<button class="cam-line" data-hub="'+p.id+'" aria-haspopup="dialog">'+icon(count?'camera':'alert',18)+'<span>'+p.name+'</span><small>'+(count?camCount(count):'Sem câmera')+'</small></button>'
 }).join('')+'</div>'
}
function cameraBrief(rows){
 // Match the cameras in this leg against the rolling 3 h, even on future tabs.
 const current=reports[0].rows,covered=rows.filter(r=>camerasAt(r.p.id).length).map(r=>current[r.ix]);
 const most=k=>covered.filter(r=>valid(r?.[k])).sort((a,b)=>b[k]-a[k])[0];
 const rain=most('rain'),low=covered.filter(r=>valid(r?.visibility)).sort((a,b)=>a.visibility-b.visibility)[0];
 const focus=covered.find(r=>r.warnings.length);
 const parts=[];
 if(focus)parts.push('Há aviso para '+focus.p.name+'.');
 if(rain?.rain>0)parts.push('O modelo prevê até '+fmt(rain.rain)+' mm em uma hora em '+rain.p.name+'.');
 if(low&&low.visibility<5000)parts.push('Visibilidade estimada de '+formatDistance(low.visibility)+' em '+low.p.name+'.');
 if(!parts.length)parts.push(rain?'Confira o céu e o movimento nas vias urbanas.':'Previsão parcial ou indisponível nos locais com câmera.');
 if(bridgePoints(rows).length)parts.push('As pontes dos rios Brilhante e Dourados não têm câmera de pista confirmada.');
 return 'Próximas 3 h · '+parts.join(' ')
}
function formatDistance(m){
 if(!valid(m))return '–';
 return m<1000?Math.round(m)+' m':fmt(m/1000)+' km'
}
function currentAt(id){return reports[0].rows[indices[id]]}
function stationWeather(id){
 const r=currentAt(id),alerts=r.warnings.length;
 const bits=[];
 if(valid(r.rain))bits.push(icon('rain',15)+' '+fmt(r.rain)+' mm/h');
 if(valid(r.visibility))bits.push('Visib. '+formatDistance(r.visibility));
 return '<span>'+(bits.join(' · ')||'Previsão indisponível')+'</span>'+
 (alerts?'<button data-cmd="alerts">'+icon('alert',14)+' Aviso</button>':'')
}
let viewerLoadedAt=0;
function frameElement(cam){
 const src=viewUrl(cam),city=viewTitle(cam);
 if(!src)return '<a class="cam-live" target="_blank" rel="noopener noreferrer" href="'+cam.url+'">'+icon('camera',32)+'<strong>Assistir na FiberCam '+icon('out',17)+'</strong><small>'+cam.position+' da página</small></a>';
 if(!navigator.onLine)return '<div class="cam-offline">Sem conexão para carregar imagens.</div>';
 return '<iframe src="'+src+'" title="'+esc(city+' · '+cam.title+(cam.windy?' · Windy':' · OpenCCTV'))+'" loading="lazy" allow="autoplay; fullscreen" allowfullscreen referrerpolicy="no-referrer-when-downgrade"></iframe>'
}
function cameraCard(cam){
 const p=points[indices[cam.hub]],city=viewTitle(cam);
 const credit=cam.cctv?link(cam.credit,'OpenCCTV · '+cam.title):cam.windy?link('https://www.windy.com/webcams/'+cam.windy,'Windy'):'FiberCam';
 const target=cam.url||cameraLinks[cam.hub];
 const action=cam.live?'Vídeo na fonte':cam.windy?'Ver foto e horário':'Abrir na fonte';
 return '<section class="cam-tile"><div class="cam-heading"><div><b>'+esc(city)+' · '+p.uf+'</b><h3>'+esc(cam.title)+'</h3></div><small>'+cam.view+'</small></div>'+
  '<div class="cam-image">'+frameElement(cam)+'</div>'+
  '<div class="cam-source"><span>'+credit+'</span><a href="'+target+'" target="_blank" rel="noopener noreferrer">'+action+' '+icon('out',13)+'</a></div>'+
  '<div class="cam-weather" data-weather="'+cam.hub+'">'+stationWeather(cam.hub)+'</div></section>'
}
function crossing(r){
 const road=bridgeRoads[r.p.id],km=r.p.id==='bri'?'156,4':'65,2';
 return '<section class="cam-crossing"><div>'+icon('alert',17)+'<strong>'+r.p.name+'</strong></div><p>'+road+' · km '+km+' · Sem câmera confirmada</p>'+
 '<div data-weather="'+r.p.id+'" class="cam-weather">'+stationWeather(r.p.id)+'</div><button class="action" data-satellite="'+r.p.id+'">'+icon('sat',16)+' Ver por satélite</button><button class="action" data-news="'+road+'">'+icon('news',15)+' Notícias da '+road+'</button></section>'
}
function roadSummary(rows){
 const ids=new Set(rows.map(r=>r.p.id));
 const roads=[...new Set(rows.flatMap(r=>bridgeRoads[r.p.id]?[bridgeRoads[r.p.id]]:({bsb:['BR-060','BR-153'],gyn:['BR-060','BR-153'],jat:['BR-060','BR-364','BR-158'],cha:['BR-060','BR-158'],cgr:['BR-060','BR-163','BR-262'],pon:['MS-164']})[r.p.id]||[]))];
 const recent=withinWeek(news).filter(x=>x.local&&x.at>=Date.now()-48*H&&relevant.test(x.title));
 const matches=roads.map(road=>[road,recent.filter(x=>x.roads.includes(road)).length]).filter(([,n])=>n);
 const particular=rows.length===1;
 const attention=rows.map(r=>currentAt(r.p.id)).filter(r=>r.warnings.length);
 const lead=particular?(attention.length?'Aviso vigente ou previsto para '+rows[0].p.name+'.':'Confira o horário na imagem ou na fonte antes de interpretar a cena.'):cameraBrief(rows);
 return '<div class="cam-broadcast"><span class="pig" aria-hidden="true" style="'+picStyle(briefing().index)+'"></span><div><strong>Leitão Repórter</strong><p>'+esc(lead)+'</p></div></div>'+
 '<div class="cam-actions"><button data-cmd="alerts">'+icon('bell',15)+' Avisos e vias</button>'+
 (ids.has('dou')||ids.has('bri')?link(channels.road,'Boletim BPMRv e Agesul'):'')+
 (matches.length?matches.map(([road,n])=>'<button data-news="'+road+'">'+icon('news',14)+' '+road+' · '+n+'</button>').join(''):'<button data-news="all">'+icon('news',14)+' Notícias</button>')+'</div>'+
 (matches.length?'<small class="cam-hint">Menções regionais nas últimas 48 h. Confira o km e o sentido.'+(!fresh(news,Date.now(),100*M)||!news?.ok?' Coleta parcial ou antiga.':'')+'</small>':'')
}
function chosenRows(value){
 if(value==='route')return reports[0].rows;
 if(!value||value==='leg')return reports[day].rows;
 return reports[0].rows.filter(r=>r.p.id===value)
}
function updateCameraWeather(){
 if(!$('camFilter')||modalKey!=='cameras')return;
 const rows=chosenRows($('camFilter').value);
 for(const node of document.querySelectorAll('[data-weather]'))node.innerHTML=stationWeather(node.dataset.weather);
 $('camContext').innerHTML=roadSummary(rows);
 // The iframe is cross-origin. Refresh it, but never call this time a capture time.
 if(Date.now()-viewerLoadedAt>=10*M&&!document.hidden&&!document.fullscreenElement&&navigator.onLine){
  const tiles=document.querySelectorAll('.cam-image');
  if([...tiles].some(tile=>tile.contains(document.activeElement)))return;
  const list=forRoute(rows);
  tiles.forEach((tile,i)=>{if(viewUrl(list[i]))tile.innerHTML=frameElement(list[i])});
  viewerLoadedAt=Date.now()
 }
}
function drawCameras(){
 const group=$('camFilter').value,rows=chosenRows(group),list=forRoute(rows),bridges=bridgePoints(rows);
 $('camTotal').textContent=list.length?camCount(list.length):'Sem cobertura';
 $('camContext').innerHTML=roadSummary(rows);
 $('camGrid').classList.toggle('cam-pair',list.length<3);
 $('camGrid').innerHTML=list.map(cameraCard).join('');
 viewerLoadedAt=Date.now();
 $('camCrossings').innerHTML=bridges.length?'<h3>Pontes sem câmera de pista</h3><div>'+bridges.map(crossing).join('')+'</div>':'';
 $('camCredits').hidden=!list.some(c=>c.windy);
 $('camReload').disabled=!list.some(viewUrl);
 $('camHint').hidden=!list.length;
 $('camNetwork').hidden=navigator.onLine;
 $('dialog').scrollTop=0
}
function openCameras(id){
 const options=points.filter(p=>camerasAt(p.id).length||bridgeRoads[p.id]);
 const filter=(day?'<option value="leg">'+legs[day].short+'</option>':'')+'<option value="route">Rota completa</option>'+
 options.map(p=>'<option value="'+p.id+'">'+p.name+(bridgeRoads[p.id]?' · sem câmera':'')+'</option>').join('');
 show('Câmeras da rota',
 '<div class="cam-bar"><select id="camFilter" aria-label="Local ou trecho">'+filter+'</select><b id="camTotal" role="status"></b><button class="icon" id="camReload" title="Recarregar imagens" aria-label="Recarregar imagens">'+icon('refresh',18)+'</button></div>'+
 '<div id="camNetwork" hidden>Sem conexão. As imagens podem estar desatualizadas.</div>'+
 '<div id="camContext"></div>'+
 '<div id="camHint">Confira a hora na imagem ou na fonte. O Windy permite rever as últimas 24 h. <strong>Desconsidere imagens sem horário ou com mais de 30 min.</strong> Se um visor falhar, use o link abaixo dele.</div>'+
 '<p class="cam-caption">Previsão local · próximas 3 h · chuva máxima em 1 h e visibilidade mínima estimadas pelo modelo</p>'+
 '<div id="camGrid"></div><div id="camCrossings"></div>'+
 '<div class="cam-end">Os marcadores agrupam câmeras pela cidade de referência. As imagens são de observação, mesmo ao consultar um dia futuro. Os visores ociosos são recarregados a cada 10 min com o painel aberto. Uma vista urbana não confirma as condições da rodovia. As imagens não alteram o índice. Nunca atravesse uma pista alagada.'+
 '<p id="camCredits">Webcams provided by '+link('https://www.windy.com/','windy.com')+' · '+link('https://www.windy.com/webcams/add','add a webcam')+'.</p></div>','cameras');
 if(options.some(p=>p.id===id))$('camFilter').value=id;
 $('camFilter').onchange=drawCameras;
 $('camReload').onclick=drawCameras;
 $('camContext').onclick=$('camGrid').onclick=$('camCrossings').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.cmd==='alerts')alerts();
  if(b.dataset.satellite)openSatellite(b.dataset.satellite);
  if(b.dataset.news)openRoad(b.dataset.news)
 };
 drawCameras()
}
$('openCameras').onclick=()=>openCameras();
window.addEventListener('offline',()=>{if(modalKey==='cameras')$('camNetwork').hidden=false});
window.addEventListener('online',()=>{if(modalKey==='cameras')drawCameras()});

