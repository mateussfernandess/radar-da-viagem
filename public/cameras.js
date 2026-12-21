'use strict';
// A hub is a route waypoint, not the physical location of the lens.
const bridgeRoads=Object.fromEntries(Object.entries(route.sites).map(([id,s])=>[id,s.road]));
const crossingSources={
 grande:{url:'https://www.ecoviasminasgoias.com.br/',name:'Ecovias Minas Goiás'},
 francisco:{url:'https://viacristais.com.br/informacoes-de-transito/',name:'Via Cristais'}
};
const cetPortal='https://cameras.cetsp.com.br/';
const openCam='https://opencctv.org/cameras/brazil/';
const spCam=openCam+'sao-paulo/',mgCam=openCam+'minas-gerais/';
const cameras=[
 {hub:'bsb',title:'Parque da Cidade',view:'Panorama',cctv:370113,credit:openCam+'distrito-federal/brasilia/brasilia-combo-livre-brasil-21-parque-da-cidade-370113'},
 {hub:'uba',title:'Vista da ferrovia',view:'Ferrovia',live:'Live Lane',url:'https://livelane.info/camera/brazil-minas-gerais-uberaba-trens-ao-vivo-mg-brasil-trains-live-brasil'},
 {hub:'cam',title:'Pátio Boa Vista Velha',view:'Ferrovia',cctv:460596,credit:openCam+'campinas/boa-vista-velha-rail-yard-campinas-460596'},
 {hub:'jun',title:'Memorial Parque da Paz',view:'Panorama',cctv:370175,credit:spCam+'jundiai/jundiai-memorial-parque-da-paz-370175'},
 {hub:'sp',city:'São Paulo',title:'Av. Hélio Pellegrino × R. Diogo Jácome',view:'Via urbana',cet:222},
 {hub:'ibi',city:'São Paulo',title:'Av. Ibirapuera × R. Ipê',view:'Via urbana',cet:224},
 {hub:'pau',city:'São Paulo',title:'Av. Paulista × Av. Brigadeiro Luís Antônio',view:'Via urbana',cet:23},
 {hub:'pau',city:'São Paulo',title:'Paulista · vista para o MASP',view:'Panorama',cctv:370216,credit:spCam+'sao-paulo/sao-paulo-melia-paulista-leste-masp-370216'},
 {hub:'ati',title:'Vista urbana de Atibaia',view:'Panorama',cctv:370177,credit:spCam+'atibaia/atibaia-bourbon-atibaia-resort-370177'},
 {hub:'pou',title:'Vista urbana de Pouso Alegre',view:'Panorama',cctv:370133,credit:mgCam+'pouso-alegre/pouso-alegre-hotel-fernandao-370133'},
 {hub:'op',city:'Ouro Preto',title:'Vista da cidade',view:'Panorama',live:'Clima ao Vivo',url:'https://www.climaaovivo.com.br/cidades/brasil/mg/ouro-preto'},
 {hub:'bh',city:'Belo Horizonte',title:'Palmares · vista para o sul',view:'Via urbana',windy:1793904953,url:'https://www.meteoblue.com/pt/tempo/webcams/belo-horizonte_brasil_3470127'},
 {hub:'bh',city:'Belo Horizonte',title:'Vista urbana de Belo Horizonte',view:'Panorama',cctv:370262,credit:mgCam+'belo-horizonte/belo-horizonte-hotel-ouro-minas-370262'},
 {hub:'set',title:'Vista urbana de Sete Lagoas',view:'Panorama',cctv:370183,credit:mgCam+'sete-lagoas/sete-lagoas-hotel-tulip-inn-370183'}
].filter(cam=>Object.hasOwn(indices,cam.hub));
const camerasAt=id=>cameras.filter(cam=>cam.hub===id);
const uniqueHubs=rows=>[...new Map(rows.map(r=>[r.p.id,r])).values()];
const forRoute=rows=>uniqueHubs(rows).flatMap(r=>camerasAt(r.p.id));
const bridgePoints=rows=>uniqueHubs(rows).filter(r=>bridgeRoads[r.p.id]);
const camCount=n=>n+(n===1?' câmera':' câmeras');
const viewUrl=cam=>cam.cet?cetPortal+'Cams/'+cam.cet+'/1.jpg':cam.windy?'https://webcams.windy.com/webcams/public/embed/player/'+cam.windy+'/day':cam.cctv?'https://opencctv.org/embed/'+cam.cctv:null;
const viewTitle=cam=>cam.city||points[indices[cam.hub]].name;
function cameraStations(rows){
 const groups=uniqueHubs(rows).filter(r=>camerasAt(r.p.id).length||bridgeRoads[r.p.id]);
 return '<div class="between sticky"><b>Imagens da rota</b><button class="action" data-hub="">Ver mosaico '+icon('out',15)+'</button></div><div class="list">'+groups.map(({p})=>{
  const count=camerasAt(p.id).length;
  return '<button class="cam-line'+(count?'':' cam-noview')+'" data-hub="'+p.id+'" aria-haspopup="dialog">'+icon(count?'camera':'alert',18)+'<span>'+esc(p.name)+'</span><small>'+(count?camCount(count):'Sem câmera')+'</small></button>'
 }).join('')+'</div>'
}
function cameraBrief(rows){
 // Match the cameras in this leg against the rolling 3 h, even on future tabs.
 const covered=uniqueHubs(rows).filter(r=>camerasAt(r.p.id).length).map(r=>currentAt(r.p.id));
 const most=k=>covered.filter(r=>valid(r?.[k])).sort((a,b)=>b[k]-a[k])[0];
 const rain=most('rain'),low=covered.filter(r=>valid(r?.visibility)).sort((a,b)=>a.visibility-b.visibility)[0];
 const focus=covered.find(r=>r.warnings.length);
 const parts=[];
 if(focus)parts.push('Há aviso para '+focus.p.name+'.');
 if(rain?.rain>0)parts.push('O modelo prevê até '+fmt(rain.rain)+' mm em uma hora em '+rain.p.name+'.');
 if(low&&low.visibility<5000)parts.push('Visibilidade estimada de '+formatDistance(low.visibility)+' em '+low.p.name+'.');
 if(!parts.length)parts.push(!covered.length?'Nenhuma câmera pública confirmada neste trecho.':rain?'Confira o céu e o movimento nas vias urbanas.':'Previsão parcial ou indisponível nos locais com câmera.');
 const bridges=bridgePoints(rows);
 if(bridges.length)parts.push(bridges.length===1?'Sem câmera de pista confirmada nessa ponte.':'Sem câmera de pista confirmada nas pontes do trecho.');
 return 'Próximas 3 h · '+parts.join(' ')
}
function formatDistance(m){
 if(!valid(m))return '–';
 return m<1000?Math.round(m)+' m':fmt(m/1000)+' km'
}
function currentAt(id){return reports[0].rows.find(r=>r.p.id===id)}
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
 if(!navigator.onLine)return '<div class="cam-offline">Sem conexão para carregar imagens.</div>';
 if(!src)return '<a class="cam-live" target="_blank" rel="noopener noreferrer" href="'+esc(cam.url)+'">'+icon('camera',32)+'<strong>Consultar '+esc(cam.live)+' '+icon('out',17)+'</strong><small>Confirme a disponibilidade na fonte</small></a>';
 if(cam.cet)return '<a class="cam-still" target="_blank" rel="noopener noreferrer" href="'+src+'"><img loading="lazy" src="'+src+'?t='+Math.floor(Date.now()/M)+'" alt="CET · '+esc(cam.title)+' · Abra a foto na fonte"></a>';
 return '<iframe src="'+src+'" title="'+esc(city+' · '+cam.title+(cam.windy?' · Windy':' · OpenCCTV'))+'" loading="lazy" allow="autoplay; fullscreen" allowfullscreen referrerpolicy="no-referrer-when-downgrade"></iframe>'
}
function cameraCard(cam){
 const p=points[indices[cam.hub]],city=viewTitle(cam);
 const credit=cam.cet?link(cetPortal,'CET São Paulo'):cam.cctv?'OpenCCTV':cam.windy?link('https://www.windy.com/webcams/'+cam.windy,'Windy'):esc(cam.live);
 const target=cam.url||cam.credit||viewUrl(cam);
 const action=cam.cet?'Ampliar foto':cam.windy?'Ver foto e horário':'Abrir na fonte';
 return '<section class="cam-tile"><div class="cam-heading"><div><b>'+esc(city)+' · '+p.uf+'</b><h3>'+esc(cam.title)+'</h3></div><small>'+cam.view+'</small></div>'+
  '<div class="cam-image">'+frameElement(cam)+'</div>'+
  '<div class="cam-source"><span>'+credit+'</span><a href="'+esc(target)+'" target="_blank" rel="noopener noreferrer">'+action+' '+icon('out',13)+'</a></div>'+
  '<div class="cam-weather" data-weather="'+cam.hub+'">'+stationWeather(cam.hub)+'</div></section>'
}
function crossing(r){
 const road=bridgeRoads[r.p.id],river=r.p.id==='francisco';
 return '<section class="cam-crossing"><div>'+icon('alert',17)+'<strong>'+esc(r.p.name)+'</strong></div><p>'+esc(road)+' · Sem câmera confirmada na pista</p>'+
 '<div data-weather="'+r.p.id+'" class="cam-weather">'+stationWeather(r.p.id)+'</div><button class="action" data-satellite="'+r.p.id+'">'+icon('sat',16)+' Ver por satélite</button><button class="action" data-news="'+esc(road)+'">'+icon('news',15)+' Notícias da '+esc(road)+'</button>'+
 (river?'<p>'+link('https://pradoaqui.com.br/live','PradoAqui · rio em Três Marias')+'<br><small>A vista do rio não confirma a situação da ponte.</small></p>':'')+'</section>'
}
const cameraCorridors={
 'BR-040':['bsb','val','luz','cri','laf','cto','con','nova','bh','set','fel','francisco','jop','ptu'],
 'BR-050':['cri','cag','cat','ara','udi','uba','grande'],
 'SP-330':['grande','rib','pir','lim','cam','jun'],
 'SP-348':['lim','cam','jun'],
 'BR-381':['ati','ext','pou','tre','lav'],
 'BR-265':['lav','sjr'],'BR-383':['sjr','lag','ent','sbr','con'],'MG-030':['con'],'MG-443':['con','obr'],'MG-129':['laf','obr','op'],
 'BR-356':['op'],'AMG-405':['cto','stm'],
 'São Paulo':['sp','ibi','pau'],'Ouro Preto':['op','sfa','pil','casa']
};
function corridorLinks(rows){
 const ids=new Set(rows.map(r=>r.p.id));
 const links=bridgePoints(rows).map(r=>crossingSources[r.p.id]).filter(Boolean).map(s=>link(s.url,s.name));
 const any=(...names)=>names.some(id=>ids.has(id));
 if(any('sp','ibi','pau'))links.push(link(cetPortal,'Câmeras CET'));
 if(any('jun','lim','cam'))links.push(link('https://rodovias.motiva.com.br/autoban/','Motiva AutoBAn'));
 if(any('ati','ext','pou','tre'))links.push(link('https://rodovias.motiva.com.br/minas-sp/','Motiva Fernão Dias'));
 return links.join('')
}
function roadSummary(rows){
 const ids=new Set(rows.map(r=>r.p.id));
 const roads=Object.keys(cameraCorridors).filter(road=>cameraCorridors[road].some(id=>ids.has(id)));
 const recent=withinWeek(news).filter(x=>x.local&&x.at>=Date.now()-48*H&&relevant.test(x.title));
 const matches=roads.map(road=>[road,recent.filter(x=>(x.localRoads||x.roads).includes(road)).length]).filter(([,n])=>n);
 const particular=rows.length===1;
 const attention=rows.map(r=>currentAt(r.p.id)).filter(r=>r.warnings.length);
 const lead=particular?(attention.length?'Aviso vigente ou previsto para '+rows[0].p.name+'.':'Confira o horário na imagem ou na fonte antes de interpretar a cena.'):cameraBrief(rows);
 return '<div class="cam-broadcast"><span class="pig" aria-hidden="true" style="'+picStyle(briefing().index)+'"></span><div><strong>Leitão Repórter</strong><p>'+esc(lead)+'</p></div></div>'+
 '<div class="cam-actions"><button data-cmd="alerts">'+icon('bell',15)+' Avisos e vias</button>'+
 corridorLinks(rows)+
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
 '<div id="camHint">Confira a hora na imagem ou na fonte. <strong>Desconsidere imagens sem horário ou com mais de 30 min.</strong> Se um visor falhar, use o link abaixo dele.</div>'+
 '<p class="cam-caption">Previsão local · próximas 3 h · chuva máxima em 1 h e visibilidade mínima estimadas pelo modelo</p>'+
 '<div id="camGrid"></div><div id="camCrossings"></div>'+
 '<div class="cam-end">Os marcadores agrupam câmeras pela cidade de referência. Mesmo em dias futuros, as imagens mostram capturas já realizadas. Com o painel aberto, o radar tenta recarregar os visores ociosos a cada 10 min. A disponibilidade depende da fonte. Vistas urbanas e ferroviárias não confirmam as condições da rodovia. As imagens não alteram o índice. Nunca atravesse uma pista alagada.'+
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

