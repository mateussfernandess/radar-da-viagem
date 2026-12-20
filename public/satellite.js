'use strict';
// Sources are separate on purpose: the optical frame and the IR scan have different dates.
const bridgeInfo={
 dou:{title:'Rio Dourados',km:'65,2',section:'Nova Itamarati · Copo Sujo',page:133},
 bri:{title:'Rio Brilhante',km:'156,4',section:'Sidrolândia · Maracaju',page:132}
};
const bridgeRegister='https://www.agesul.ms.gov.br/wp-content/uploads/2026/07/SRE_MS_2026_PE.pdf#page=';
const cloudLoop='https://www.cptec.inpe.br/dsat/';
let satData=null,satAttempt=0,satLoading=false,satPoint='dou',satWidth=2,satChoice='latest';
let detailData=null,satLayer='foto',detailWidth=500;
const satHash=/^#satelite(?:-(dou|bri)(?:-(inpe|sar|gfm))?)?$/;
function syncBridgeLink(id,layer='foto'){
 const {location,history}=window;
 if(!location||!history||(!id&&!satHash.test(location.hash)))return;
 const hash=id?'#satelite-'+id+(layer==='foto'?'':'-'+layer):'';
 if(location.hash===hash)return;
 try{history.replaceState(history.state,'',location.pathname+location.search+hash)}
 catch{/* Browsers may restrict history writes in embedded views. */}
}
function validCutout(frame,id,ir,now){
 if(!frame||!Number.isSafeInteger(frame.at)||frame.at>now)return false;
 if(ir)return now-frame.at<=90*M&&frame.file===id+'-goes.png';
 return now-frame.at<=150*24*H&&frame.file===id+'-'+frame.at+'.jpg'&&
   valid(frame.obscured)&&frame.obscured>=0&&frame.obscured<=100&&typeof frame.center==='boolean'
}
function bridgeFrames(source,id,now=Date.now()){
 const site=source?.sites?.[id],p=points[indices[id]];
 if(source?.v!==1||!p||site?.point?.[0]!==p.lon||site?.point?.[1]!==p.lat)return {};
 const out={};
 for(const key of ['latest','clear','goes']){
  const f=site[key];
  if(validCutout(f,id,key==='goes',now))out[key]=f
 }
 if(out.clear&&(out.clear.center||out.clear.obscured>25||out.clear.at>=out.latest?.at))delete out.clear;
 return out
}
function detailFrames(source,id,now=Date.now()){
 const rec=source?.sites?.[id],p=points[indices[id]],out={};
 if(source?.v!==1||!p||rec?.point?.[0]!==p.lon||rec?.point?.[1]!==p.lat)return out;
 for(const [key,days] of Object.entries({gfm:40,sar:45,prior:45,inpe:3653})){
  const f=rec[key],kind=key==='prior'?'sar':key;
  if(!Number.isSafeInteger(f?.at)||f.at>now||now-f.at>=days*24*H)continue;
  if(f.file!==id+'-'+kind+'-'+f.at+(key==='gfm'?'.png':'.jpg'))continue;
  if(kind==='sar'&&(!Number.isInteger(f.orbit)||f.orbit<1||f.orbit>175))continue;
  if(key==='prior'&&(!out.sar||f.at>=out.sar.at||f.orbit!==out.sar.orbit))continue;
  if(key==='gfm'&&(!valid(f.coverage)||!valid(f.excluded)||f.coverage<=0||f.excluded<0||f.coverage+f.excluded>100.01))continue;
  if(key==='inpe'&&!['pan','rgb'].includes(f.mode))continue;
  out[key]=f
 }
 return out
}
function captureTime(t){
 const year=new Date(t-4*H).getUTCFullYear();
 return date(t,4)+'/'+year+' às '+time(t,4)+' MS'
}
function satAge(t,now){
 const minutes=Math.floor((now-t)/M);
 return minutes<1?'menos de 1 min':minutes<60?minutes+' min':minutes<1440?Math.floor(minutes/60)+' h':minutes<2880?'1 dia':Math.floor(minutes/1440)+' dias'
}
function bridgeLinks(id){
 const p=points[indices[id]],ref=bridgeInfo[id];
 const coords='&lat='+p.lat+'&lng='+p.lon;
 return {google:'https://www.google.com/maps/@?api=1&map_action=map&center='+p.lat+'%2C'+p.lon+'&zoom=18&basemap=satellite',
   sentinel:'https://browser.dataspace.copernicus.eu/?zoom=14'+coords+'&datasetId=S2_L2A_CDAS&layerId=1_TRUE_COLOR&date=latest',
   register:bridgeRegister+ref.page}
}
function shot(frame,ir){
 const detail=!ir&&satLayer==='inpe',width=ir?200:satWidth,dist=detail?fmt(detailWidth/4)+' m':ir?'50 km':width===1?'250 m':width===2?'500 m':'1 km';
 const names={foto:'Imagem da região da ponte',inpe:'Referência histórica do INPE',sar:'Intensidade do radar Sentinel-1',gfm:'Mapa de possíveis inundações'};
 const label=(ir?'Nuvens e superfície no infravermelho':names[satLayer])+' · '+bridgeInfo[satPoint].title+' · '+captureTime(frame.at);
 return '<div class="sat-shot '+(ir?'sat-ir':'sat-optical sat-'+satLayer)+'" style="--mag:'+(ir?1:detail?500/detailWidth:4/width)+'">'+
  '<img src="satellite/'+frame.file+'?v='+frame.at+'" alt="'+esc(label)+'">'+
  (detail?'<span class="sat-archive">Arquivo · '+date(frame.at,4)+'/'+new Date(frame.at-4*H).getUTCFullYear()+'</span>':'')+
  '<span class="sat-compass" aria-hidden="true">↑ N</span><span class="sat-aim" aria-hidden="true"></span>'+
  '<span class="sat-scale">'+dist+'</span><span class="sat-width">'+(detail?detailWidth+' m':width+' km')+' de lado</span></div>'
}
function satSizes(detail=false){
 const unit=detail?' m':' km',values=detail?[250,500]:[1,2,4];
 return '<div class="sat-controls"><span>Área visível</span><div role="group" aria-label="Largura do recorte">'+values.map(w=>'<button data-km="'+w+'" aria-pressed="'+((detail?detailWidth:satWidth)===w)+'">'+w+unit+'</button>').join('')+'</div></div>'
}
function opticalHtml(site){
 const frame=site[satChoice]||site.latest||site.clear;
 if(!frame)return '<p class="sat-missing">'+(satLoading?'Consultando o Sentinel-2…':'Recorte óptico indisponível. Consulte o mapa de referência abaixo.')+'</p>';
 const history=frame===site.clear;
 const controls=site.clear&&site.latest?
  '<div class="sat-scenes" role="group" aria-label="Passagem do Sentinel-2">'+
   [['latest','Mais recente'],['clear','Menos nuvens']].map(([key,name])=>'<button data-scene="'+key+'" aria-pressed="'+(key===satChoice)+'">'+name+' · '+date(site[key].at,4)+'</button>').join('')+'</div>':'';
 return '<div class="sat-dateline"><b>Sentinel-2 · solo</b><span>'+captureTime(frame.at)+'</span></div>'+controls+
  '<div class="sat-timestamp '+(frame.center||history?'sat-amber':'')+'">'+(history?'Referência anterior':'Registro de satélite')+' · há '+satAge(frame.at,Date.now())+
  (frame.center?' · Nuvem ou sombra perto da ponte':'')+'</div>'+shot(frame,false)+
  satSizes()+
  '<p class="sat-quality">Nuvens e sombras estimadas em '+fmt(frame.obscured)+'% do quadro de 4 km. A ampliação mantém os 10 m por pixel da imagem original.</p>'
}
const satLayers={foto:'Foto',inpe:'Brasil · 2 m',sar:'Radar',gfm:'Cheias'};
function groundHtml(site,extra){
 const nav='<div class="sat-view" role="group" aria-label="Camada da ponte">'+Object.entries(satLayers).map(([id,name])=>'<button data-view="'+id+'" aria-pressed="'+(satLayer===id)+'">'+name+'</button>').join('')+'</div>';
 if(satLayer==='foto')return nav+opticalHtml(site);
 const kind=satLayer,f=(kind==='sar'&&satChoice==='prior'&&extra.prior)||extra[kind];
 const labels={inpe:'CBERS-4A · INPE',sar:'Sentinel-1 · radar',gfm:'Inundações · GFM'};
 if(!f)return nav+'<p class="sat-missing">'+(satLoading?'Consultando '+labels[kind]+'…':labels[kind]+' · Sem recorte disponível para esta ponte. Consulte as outras camadas.')+'</p>';
 const title='<div class="sat-dateline"><b>'+labels[kind]+'</b><span>'+captureTime(f.at)+'</span></div>';
 if(kind==='inpe'){
  const credit=f.mirror?link('https://registry.opendata.aws/cbers/','CBERS on AWS')+' · '+link('https://creativecommons.org/licenses/by-sa/3.0/','CC BY-SA 3.0'):link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0');
  return nav+title+'<div class="sat-timestamp sat-amber">Referência histórica dos acessos. O local pode ter mudado.</div>'+
   shot(f,false)+satSizes(true)+'<p class="sat-quality">Imagem pancromática de 2 m por pixel. Recorte com contraste ajustado. A mira pode ter pequeno desvio de posição.</p>'+
   '<p class="sat-credit">'+link('https://data.inpe.br/dados/cbers-4a/','INPE · CBERS-4A/WPM')+' · '+credit+'</p>'
 }
 const age='<div class="sat-timestamp sat-amber">Captura feita há '+satAge(f.at,Date.now())+' · sem atualização ao vivo</div>';
 if(kind==='sar'){
  const compare=extra.prior?'<div class="sat-scenes" role="group" aria-label="Passagens do radar">'+[['latest','Mais recente',extra.sar],['prior','Anterior',extra.prior]].map(([mode,title,scan])=>'<button data-scene="'+mode+'" aria-pressed="'+(f===scan)+'">'+title+' · '+date(scan.at,4)+'</button>').join('')+'</div>':'';
  return nav+title+compare+age+shot(f,false)+satSizes()+
   '<p class="sat-quality">O radar observa através das nuvens. Áreas escuras refletem menos sinal e podem ter várias causas. Para consultar possíveis inundações, toque em Cheias.</p>'+
   '<p class="sat-credit">'+link('https://planetarycomputer.microsoft.com/dataset/sentinel-1-rtc','Sentinel-1 RTC · Microsoft Planetary Computer')+' · órbita '+f.orbit+' · VV, contraste fixo · '+link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')+'</p>'
 }
 const legend=[['#ffac52','Possível inundação'],['#40bee4','Água de referência'],['#263f4c','Sem indicação de cheia'],['#625769','Área excluída'],['#0d1926','Sem dados']];
 return nav+title+age+
  '<p class="sat-coverage">Área avaliada no quadro de 4 km <b>'+fmt(f.coverage)+'%</b> · '+fmt(f.excluded)+'% excluída'+(100-f.coverage-f.excluded>.1?' · '+fmt(Math.round((100-f.coverage-f.excluded)*10)/10)+'% sem dados':'')+'</p>'+
  shot(f,false)+satSizes()+'<div class="sat-key">'+legend.map(([color,label])=>'<span><i style="background:'+color+'"></i>'+label+'</span>').join('')+'</div>'+
  '<p class="sat-quality">O radar compara a região com a água habitual do mês. Vegetação e construções podem impedir a análise. A ausência de marcação laranja não garante pista seca.</p>'+
  '<p class="sat-credit">'+link('https://stac.eodc.eu/api/v1/collections/GFM','Copernicus EMS · Global Flood Monitoring')+' · 20 m por pixel. Contains modified Copernicus Emergency Management Service information '+new Date(f.at).getUTCFullYear()+'.</p>'
}
function infraredHtml(site){
 const f=site.goes;
 if(!f)return '<p class="sat-missing">'+(satLoading?'Consultando o GOES-19…':'Sem imagem infravermelha dos últimos 90 minutos.')+'</p>';
 return '<div class="sat-dateline"><b>GOES-19 · região</b><span>há '+satAge(f.at,Date.now())+'</span></div>'+
  '<div class="sat-timestamp">Início da varredura · '+captureTime(f.at)+'</div>'+shot(f,true)+
  '<div class="sat-ramp"></div><div class="sat-degrees"><span>+30 °C</span><span>−20 °C</span><span>−55 °C</span><span>−85 °C</span></div>'+
  '<p class="sat-quality">Temperatura de brilho no infravermelho. Áreas mais frias podem indicar nuvens altas. As cores não medem chuva nem o nível do rio.</p>'
}
function paintBridge(){
 if(modalKey!=='satellite')return;
 const id=satPoint,ref=bridgeInfo[id],links=bridgeLinks(id),site=bridgeFrames(satData,id);
 const focus=document.activeElement?.dataset;
 const selector=focus?.km?'[data-km="'+Number(focus.km)+'"]':focus?.view?'[data-view="'+satLayer+'"]':focus?.scene?'[data-scene="'+satChoice+'"]':null;
 for(const b of $('satTabs').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.site===id));
 $('satInfo').textContent=bridgeRoads[id]+' · km '+ref.km+'   /   '+ref.section;
 $('satPictures').innerHTML='<section class="sat-ground">'+groundHtml(site,detailFrames(detailData,id))+'</section><section class="sat-sky">'+infraredHtml(site)+
   '<div class="sat-links">'+link(links.google,'Ampliar no Google Maps')+link(cloudLoop,'Animação do INPE')+'</div>'+
   '<p class="sat-quality">O mapa do Google serve de referência e pode mostrar uma imagem antiga.</p></section>';
 for(const img of $('satPictures').querySelectorAll('img')){
  img.onerror=()=>{const box=img.parentElement;if(box){box.className='sat-missing';box.textContent='Imagem indisponível nesta conexão.'}}
 }
 $('satNews').textContent='Notícias da '+bridgeRoads[id];
 const year=new Date((site.latest||site.clear)?.at||Date.now()).getUTCFullYear();
 $('satSources').innerHTML=link(links.register,'Coordenadas da Agesul')+' · '+link(links.sentinel,'Copernicus Browser')+' · '+link('https://registry.opendata.aws/noaa-goes/','NOAA GOES-19 / ABI C13')+'<br>Contains modified Copernicus Sentinel data '+year+' · '+link('https://registry.opendata.aws/sentinel-2-l2a-cogs/','Earth Search / AWS')+'.';
 if(selector)$('satPictures').querySelector(selector)?.focus({preventScroll:true})
}
async function loadBridges(){
 if(satLoading)return;
 satAttempt=Date.now();satLoading=true;paintBridge();
 try{
  await Promise.allSettled(['bridges','detail'].map(async name=>{
   const x=await readJSON('satellite/'+name);
   if(x?.v!==1||!x.sites)return;
   if(name==='bridges')satData=x;else detailData=x;
   paintBridge()
  }))
 }catch{/* Keep only frames that still pass the age checks. */}
 finally{satLoading=false;paintBridge()}
}
function tickBridges(){
 if(modalKey!=='satellite')return;
 if(Date.now()-satAttempt>10*M)loadBridges();
 else paintBridge()
}
function openSatellite(id='dou',layer='foto'){
 satLayer=Object.hasOwn(satLayers,layer)?layer:'foto';
 satPoint=id==='bri'?'bri':'dou';satWidth=2;satChoice='latest';detailWidth=500;
 show('Satélite das pontes',
  '<div id="satTabs" role="group" aria-label="Escolha a ponte">'+Object.entries(bridgeInfo).map(([k,v])=>'<button data-site="'+k+'">'+icon('sat',16)+v.title+'</button>').join('')+'</div>'+
  '<p id="satInfo" aria-live="polite"></p>'+
  '<p class="sat-limit">A mira marca a ponte. As imagens não confirmam se há água na pista ou se o trânsito está liberado.</p>'+
  '<div id="satPictures"></div>'+
  '<div class="sat-foot">'+link(channels.road,'Boletim BPMRv e Agesul')+'<button class="action" id="satNews"></button><button class="action" id="satAlerts">'+icon('bell',15)+' Avisos e vias</button></div>'+
  '<div id="satSources"></div>','satellite');
 syncBridgeLink(satPoint,satLayer);
 $('satTabs').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  satPoint=b.dataset.site;satChoice='latest';syncBridgeLink(satPoint,satLayer);paintBridge()
 };
 $('satPictures').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.view){
   satLayer=b.dataset.view;satChoice='latest';
   syncBridgeLink(satPoint,satLayer)
  }
  if(b.dataset.km){
   if(satLayer==='inpe')detailWidth=Number(b.dataset.km);
   else satWidth=Number(b.dataset.km)
  }
  if(b.dataset.scene)satChoice=b.dataset.scene;
  paintBridge()
 };
 $('satNews').onclick=()=>openRoad(bridgeRoads[satPoint]);
 $('satAlerts').onclick=alerts;
 if(Date.now()-satAttempt>2*M||!satData)loadBridges();
 else paintBridge()
}
